// Kreislauf-Fundament im Hub: verschlüsselter Blob-Speicher + zentrale Nummernkreise.
//
// Blob-Speicher: PDFs, E-Rechnungs-XML, Logos, Briefpapier und Kontoumsatz-Pakete liegen
// NICHT im Sync-Dokument (das wird bei jedem Push komplett übertragen), sondern einzeln.
// Der Client verschlüsselt jede Datei mit dem Mandanten-Schlüssel (AES-GCM) und benennt sie
// nach dem SHA-256 des CHIFFRATS. Der Hub prüft nur diesen Hash (Integrität), kann den
// Inhalt aber nicht lesen. Write-once: einmal gespeichert, nie überschrieben (GoBD-freundlich).
//
// Nummernkreise: lückenlos und fortlaufend auch bei mehreren Geräten/Mitarbeitern. Der Hub
// zählt atomar (Schreibsperre pro Mandant) und protokolliert jede Vergabe. Er sieht nur
// Serien-Kennung, Zeitraum und Zählerstand – keine Rechnungsinhalte.
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { dateiGesperrt } from "../src/lib/kreislauf/documents.js";

export const MAX_BLOB = 25 * 1024 * 1024; // 25 MB je Datei (Chiffrat)
const validHash = (h) => /^[0-9a-f]{64}$/.test(h || "");
const validSerie = (s) => /^[a-z0-9_-]{1,40}$/i.test(s || "");
const validScope = (s) => /^[0-9a-z_-]{1,20}$/i.test(s || "");

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too_large")); req.destroy(); return; } chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Liefert true, wenn die Route behandelt wurde.
export async function handleKreislauf(req, res, parts, h) {
  if (parts[0] !== "api" || parts[1] !== "tenants") return false;
  const area = parts[3];
  if (area !== "blobs" && area !== "counters" && area !== "einvoice" && area !== "mail") return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }

  if (area === "blobs") { await blobs(req, res, parts, id, h); return true; }
  if (area === "einvoice") { await kositValidate(req, res, parts, h); return true; }
  if (area === "mail") { await sendMail(req, res, parts, id, t, h); return true; }
  await counters(req, res, parts, id, h);
  return true;
}

async function blobs(req, res, parts, id, h) {
  const hash = parts[4];
  if (!validHash(hash) || parts.length !== 5) return h.send(res, 400, { error: "bad_hash" });
  const dir = path.join(h.DATA_DIR, "blobs", id);
  const file = path.join(dir, hash);
  if (req.method === "GET" || req.method === "HEAD") {
    let buf;
    try { buf = await fs.readFile(file); } catch { return h.send(res, 404, { error: "not_found" }); }
    if (req.method === "HEAD") { res.writeHead(200, { "Content-Length": buf.length }); return res.end(); }
    return h.sendRaw(res, 200, buf, "application/octet-stream", hash);
  }
  if (req.method === "PUT") {
    let buf;
    try { buf = await readRaw(req, MAX_BLOB); }
    catch (e) { return h.send(res, e.message === "too_large" ? 413 : 400, { error: e.message }); }
    if (!buf.length) return h.send(res, 400, { error: "empty" });
    const actual = crypto.createHash("sha256").update(buf).digest("hex");
    if (actual !== hash) return h.send(res, 422, { error: "hash_mismatch" });
    await fs.mkdir(dir, { recursive: true });
    try { await fs.writeFile(file, buf, { flag: "wx" }); }
    catch (e) {
      if (e.code === "EEXIST") return h.send(res, 200, { ok: true, hash, existed: true }); // inhaltsgleich -> idempotent
      throw e;
    }
    return h.send(res, 201, { ok: true, hash, size: buf.length });
  }
  return h.send(res, 405, { error: "method_not_allowed" });
}

const counterFile = (h, id) => path.join(h.DATA_DIR, "counters", `${id}.json`);
async function readCounters(h, id) {
  return (await h.readJson(counterFile(h, id))) || { series: {}, log: [] };
}

// Nächsten Zählerstand atomar vergeben – auch für die Automatik (server/automatik.mjs).
// Nicht abrechenbare Kreise: Angebote, Auftragsbestätigungen, Testrechnungen.
const NICHT_ABRECHENBAR = new Set(["angebot", "auftrag", "test"]);

export async function zaehlerWeiter(h, id, serie, scope, opts = {}) {
  const r = await zaehlerWeiterIntern(h, id, serie, scope, opts);
  // Festgeschriebene Rechnung/Gutschrift/Storno = ein abrechenbarer Vorgang. countVorgang wirft
  // nie – ein Zählfehler kann die Nummernvergabe also nicht verhindern.
  if (h.onVorgang && !NICHT_ABRECHENBAR.has(String(serie).toLowerCase()) && !/^test/i.test(serie)) {
    try { await h.onVorgang(id, { kind: "rechnung", identifier: `nr:${serie}:${scope}:${r.value}` }); } catch { /* egal */ }
  }
  return r;
}

async function zaehlerWeiterIntern(h, id, serie, scope, { start = 1, ref = "" } = {}) {
  if (!validSerie(serie) || !validScope(scope)) throw new Error("Ungültiger Nummernkreis.");
  return h.withLock("counters:" + id, async () => {
    await fs.mkdir(path.dirname(counterFile(h, id)), { recursive: true });
    const c = await readCounters(h, id);
    const s = (c.series[serie] = c.series[serie] || {});
    const value = s[scope] == null ? start : s[scope] + 1;
    s[scope] = value;
    const at = new Date().toISOString();
    c.log.push({ serie, scope, value, at, ref: String(ref || "").slice(0, 64) });
    if (c.log.length > 100000) c.log = c.log.slice(-100000);
    await h.writeJson(counterFile(h, id), c);
    return { value, serie, scope, at };
  });
}

async function counters(req, res, parts, id, h) {
  // GET /counters -> Zählerstände + Vergabeprotokoll
  if (parts.length === 4 && req.method === "GET") {
    const c = await readCounters(h, id);
    return h.send(res, 200, c);
  }
  // POST /counters/:serie/next  { scope: "2026" }  -> { value, serie, scope, at }
  const serie = parts[4];
  if (parts.length === 6 && parts[5] === "next" && req.method === "POST") {
    if (!validSerie(serie)) return h.send(res, 400, { error: "bad_serie" });
    const b = await h.body(req);
    if (b.__err) return h.send(res, 400, { error: b.__err });
    const scope = b.scope == null || b.scope === "" ? "all" : String(b.scope);
    if (!validScope(scope)) return h.send(res, 400, { error: "bad_scope" });
    const start = Number.isInteger(b.start) && b.start > 0 ? b.start : 1;
    const ref = typeof b.ref === "string" ? b.ref.slice(0, 64) : "";
    const r = await zaehlerWeiter(h, id, serie, scope, { start, ref });
    return h.send(res, 200, r);
  }
  return h.send(res, 405, { error: "method_not_allowed" });
}

// KoSIT-Prüfung durchreichen (validator/ als eigener Railway-Service im privaten Netz).
// Das XML wird nur weitergeleitet, weder gespeichert noch geloggt.
async function kositValidate(req, res, parts, h) {
  if (parts[4] !== "validate" || req.method !== "POST") return h.send(res, 405, { error: "method_not_allowed" });
  const base = process.env.KOSIT_URL;
  if (!base) return h.send(res, 503, { error: "validator_not_configured" });
  let xml;
  try { xml = await readRaw(req, 10 * 1024 * 1024); } catch (e) { return h.send(res, e.message === "too_large" ? 413 : 400, { error: e.message }); }
  if (!xml.length) return h.send(res, 400, { error: "empty" });
  try {
    const r = await (h.fetch || fetch)(base.replace(/\/+$/, "") + "/", { method: "POST", headers: { "Content-Type": "application/xml" }, body: xml, signal: AbortSignal.timeout(30000) });
    const report = await r.text();
    // KoSIT-Daemon: 200 = annehmbar, 406 = nicht annehmbar
    if (r.status !== 200 && r.status !== 406) return h.send(res, 502, { error: "validator_error", status: r.status });
    return h.send(res, 200, { valid: r.status === 200, report: report.slice(0, 2 * 1024 * 1024) });
  } catch {
    return h.send(res, 502, { error: "validator_unreachable" });
  }
}

// ---------------------------------------------------------------------------------------------
// E-Mail-Versand für Belege und Mahnungen (Resend). Der Hub sieht Empfänger, Text und Anhang
// nur flüchtig im Arbeitsspeicher; gespeichert wird lediglich ein Tageszähler je Mandant.
// Schutz gegen Missbrauch der verifizierten Absender-Domain: höchstens 2 Empfänger, nur PDF/XML
// als Anhang, mindestens ein Anhang, Tageslimit (MAIL_DAILY_LIMIT, Standard 200), Absender ist
// immer die Mandanten-Adresse, Antworten gehen an die Firmen-E-Mail (reply_to).
const EMAIL = /^[^\s@<>"(),;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const MAIL_MAX_BYTES = 10 * 1024 * 1024;
const oneLine = (s, n) => String(s || "").replace(/[\r\n]+/g, " ").trim().slice(0, n);

// Zustellstatus einer gesendeten E-Mail bei Resend abfragen (nur für E-Mails dieses Mandanten).
const RESEND_ID = /^[A-Za-z0-9_-]{4,64}$/;
async function mailStatus(res, parts, id, h) {
  const m = h.mail || {};
  if (!m.apiKey) return h.send(res, 503, { error: "mail_not_configured" });
  const mid = parts[5];
  if (!RESEND_ID.test(mid || "")) return h.send(res, 400, { error: "bad_id" });
  const c = (await h.readJson(path.join(h.DATA_DIR, "mail", `${id}.json`), null)) || {};
  if (!(c.ids || []).includes(mid)) return h.send(res, 404, { error: "not_found" });
  try {
    const base = (process.env.RESEND_API_URL || "https://api.resend.com/emails").replace(/\/+$/, "");
    const r = await (h.fetch || fetch)(`${base}/${mid}`, { headers: { Authorization: `Bearer ${m.apiKey}` }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return h.send(res, 502, { error: "status_failed", status: r.status });
    console.log(`[mail] status tenant=${id} id=${mid} last_event=${j.last_event || "-"}`);
    return h.send(res, 200, { id: mid, status: j.last_event || "unbekannt", to: j.to || [] });
  } catch { return h.send(res, 502, { error: "status_failed" }); }
}

async function sendMail(req, res, parts, id, t, h) {
  if (parts[4] === "status" && parts.length === 6 && req.method === "GET") return mailStatus(res, parts, id, h);
  if (parts[4] !== "send" || parts.length !== 5 || req.method !== "POST") return h.send(res, 405, { error: "method_not_allowed" });
  const m = h.mail || {};
  if (!m.apiKey) return h.send(res, 503, { error: "mail_not_configured" });
  let b;
  try { b = JSON.parse((await readRaw(req, 15 * 1024 * 1024)).toString("utf8")); } catch (e) { return h.send(res, e.message === "too_large" ? 413 : 400, { error: e.message === "too_large" ? "too_large" : "bad_json" }); }
  const to = (Array.isArray(b.to) ? b.to : [b.to]).map((x) => String(x || "").trim()).filter(Boolean);
  if (!to.length || to.length > 2 || !to.every((x) => EMAIL.test(x))) return h.send(res, 400, { error: "bad_recipient" });
  const replyTo = String(b.replyTo || "").trim();
  if (replyTo && !EMAIL.test(replyTo)) return h.send(res, 400, { error: "bad_reply_to" });
  const subject = oneLine(b.subject, 200);
  const text = String(b.text || "").slice(0, 20000);
  if (!subject || !text.trim()) return h.send(res, 400, { error: "subject_and_text_required" });
  const atts = Array.isArray(b.attachments) ? b.attachments : [];
  if (!atts.length || atts.length > 5) return h.send(res, 400, { error: "attachments_1_to_5" });
  let total = 0;
  const attachments = [];
  for (const a of atts) {
    const filename = oneLine(a?.filename, 120).replace(/[\\/:*?"<>|]+/g, "-");
    if (!/\.(pdf|xml)$/i.test(filename)) return h.send(res, 400, { error: "only_pdf_or_xml" });
    const content = String(a?.content || "");
    if (!/^[A-Za-z0-9+/]+=*$/.test(content)) return h.send(res, 400, { error: "bad_attachment" });
    total += Math.floor(content.length * 3 / 4);
    attachments.push({ filename, content });
  }
  if (total > MAIL_MAX_BYTES) return h.send(res, 413, { error: "too_large" });
  // Schutz, nicht abschaltbar: Test- und Entwurfsbelege nur als Test-E-Mail (an eigene Adressen).
  if (b.art !== "test" && (attachments.some((a) => dateiGesperrt(a.filename)) || /testrechnung|entwurf/i.test(subject))) { console.log(`[mail] tenant=${id} blockiert: Test-/Entwurfsbeleg`); return h.send(res, 403, { error: "beleg_gesperrt" }); }

  // Tageslimit je Mandant (nur Zähler, keine Inhalte)
  const limit = Number(process.env.MAIL_DAILY_LIMIT) || 200;
  const day = new Date().toISOString().slice(0, 10);
  const file = path.join(h.DATA_DIR, "mail", `${id}.json`);
  let allowed = false;
  await h.withLock(`mail-${id}`, async () => {
    const c = (await h.readJson(file, null)) || {};
    const count = c.day === day ? c.count || 0 : 0;
    if (count >= limit) return;
    allowed = true;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await h.writeJson(file, { ...c, day, count: count + 1 });
  });
  if (!allowed) return h.send(res, 429, { error: "daily_limit", limit });

  try {
    if (!t.senderToken && m.ensureSender) await m.ensureSender(t);
    const r = await (h.fetch || fetch)(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${m.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: m.fromHeader(t), to, ...(replyTo ? { reply_to: replyTo } : {}), subject, text, attachments }),
      signal: AbortSignal.timeout(30000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error(`[mail] tenant=${id} resend=${r.status}`); return h.send(res, 502, { error: "mail_failed", status: r.status }); }
    const domains = [...new Set(to.map((x) => x.split("@")[1]))].join(",");
    console.log(`[mail] tenant=${id} art=${oneLine(b.art, 20) || "-"} anhaenge=${attachments.length} id=${j.id || "-"} an=@${domains}`);
    // Zustellstatus nach 30 s und 3 min ins Log schreiben (Diagnose ohne App: „[mail] zustellung …“).
    if (j.id && !h.fetch) for (const ms of [30000, 180000]) {
      const tm = setTimeout(async () => {
        try {
          const base = (process.env.RESEND_API_URL || "https://api.resend.com/emails").replace(/\/+$/, "");
          const r2 = await fetch(`${base}/${j.id}`, { headers: { Authorization: `Bearer ${m.apiKey}` }, signal: AbortSignal.timeout(15000) });
          const s2 = await r2.json().catch(() => ({}));
          console.log(`[mail] zustellung tenant=${id} id=${j.id} nach=${ms / 1000}s http=${r2.status} last_event=${s2.last_event || "-"} an=@${domains}`);
        } catch (e) { console.log(`[mail] zustellung tenant=${id} id=${j.id} fehler=${e.message}`); }
      }, ms);
      tm.unref?.();
    }
    // Die letzten Resend-IDs merken, damit der Mandant den Zustellstatus seiner E-Mails abfragen kann.
    if (j.id) await h.withLock(`mail-${id}`, async () => {
      const c = (await h.readJson(file, null)) || {};
      await h.writeJson(file, { ...c, ids: [...(c.ids || []), j.id].slice(-50) });
    });
    return h.send(res, 200, { ok: true, id: j.id || null, at: new Date().toISOString() });
  } catch {
    return h.send(res, 502, { error: "mail_failed" });
  }
}
