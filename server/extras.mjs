// Kunden-Extras auf dem Hub (siehe src/lib/extras/index.js).
//   GET  /api/tenants/:id/extras                 → freigeschaltete Extras des Mandanten
//   POST /api/tenants/:id/extras/schalten        { id, an }   Admin schaltet ein freigeschaltetes Extra an/aus
//   POST /api/tenants/:id/extras/anfrage         { wunsch, name, telefon, email }  „Extra beauftragen“ / Rückruf
//   GET  /api/tenants/:id/owner/extras           → alle Mandanten mit Extras + Anfragen (NUR Owner-Konto)
//   POST /api/tenants/:id/owner/extras           { tenantId, extraId, frei }  Owner schaltet frei/weg
//   POST /api/tenants/:id/owner/extras/erledigt  { anfrageId, erledigt }
// Anfragen landen in DATA_DIR/extras-anfragen.json und zusätzlich per E-Mail an
// EXTRAS_ANFRAGE_AN (Railway-Variable, kommagetrennt), falls gesetzt.
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { EXTRAS, extrasSicht, extraFreigeben, extraSchalten } from "../src/lib/extras/index.js";

const MAX_PRO_TAG = 5;
const kurz = (s, n) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const anfragenDatei = (h) => path.join(h.DATA_DIR, "extras-anfragen.json");
async function ladeAnfragen(h) { return (await h.readJson(anfragenDatei(h)))?.anfragen || []; }
async function speichereAnfragen(h, liste) { await h.writeJson(anfragenDatei(h), { anfragen: liste.slice(-500) }); }

export function anfrageEmpfaenger() {
  return String(process.env.EXTRAS_ANFRAGE_AN || "").split(",").map((s) => s.trim()).filter((s) => EMAIL.test(s));
}

async function anfrageMailen(h, a) {
  const an = anfrageEmpfaenger();
  if (!an.length || !h.resend?.apiKey) return false;
  const text = [
    `Neue Anfrage „Extra beauftragen“ aus iou.fm`,
    ``,
    `Firma: ${a.company || "–"} (Mandant ${a.tenantId})`,
    `Ansprechpartner: ${a.name || "–"}`,
    `Telefon: ${a.telefon || "–"}`,
    `E-Mail: ${a.email || "–"}`,
    ``,
    `Wunsch:`,
    a.wunsch,
  ].join("\n");
  const r = await (h.fetch || fetch)(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${h.resend.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: h.resend.from, to: an, ...(EMAIL.test(a.email) ? { reply_to: a.email } : {}), subject: `Extra-Anfrage: ${a.company || a.tenantId} bittet um Rückruf`, text }),
  });
  return r.ok;
}

async function alleMandanten(h) {
  let files = [];
  try { files = (await fs.readdir(h.TENANT_DIR)).filter((f) => f.endsWith(".json")); } catch { return []; }
  const out = [];
  for (const f of files) {
    const t = await h.readJson(path.join(h.TENANT_DIR, f));
    if (!t?.tenantId) continue;
    out.push({ tenantId: t.tenantId, company: t.company || "", extras: extrasSicht(t.extras) });
  }
  return out.sort((a, b) => (b.extras.length - a.extras.length) || a.company.localeCompare(b.company, "de"));
}

export async function handleExtras(req, res, parts, h) {
  if (parts[0] !== "api" || parts[1] !== "tenants") return false;
  const istOwnerRoute = parts[3] === "owner" && parts[4] === "extras";
  if (parts[3] !== "extras" && !istOwnerRoute) return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }

  // ---------------- Owner (Anbieter) ----------------
  if (istOwnerRoute) {
    if (!t.isOwnerTenant) { h.send(res, 403, { error: "owner_only" }); return true; }
    if (req.method === "GET" && !parts[5]) {
      h.send(res, 200, { katalog: EXTRAS, mandanten: await alleMandanten(h), anfragen: (await ladeAnfragen(h)).slice().reverse(), mailAn: anfrageEmpfaenger() });
      return true;
    }
    if (req.method !== "POST") { h.send(res, 405, { error: "method_not_allowed" }); return true; }
    const b = await h.body(req); if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }
    if (parts[5] === "erledigt") {
      const liste = await ladeAnfragen(h);
      const a = liste.find((x) => x.id === b.anfrageId);
      if (!a) { h.send(res, 404, { error: "not_found" }); return true; }
      a.erledigt = b.erledigt === false ? null : new Date().toISOString();
      await speichereAnfragen(h, liste);
      h.send(res, 200, { ok: true });
      return true;
    }
    if (!h.validId(String(b.tenantId || ""))) { h.send(res, 400, { error: "bad_tenant" }); return true; }
    const ok = await h.withLock(b.tenantId, async () => {
      const ziel = await h.readTenant(b.tenantId);
      if (!ziel) return null;
      ziel.extras = extraFreigeben(ziel.extras, String(b.extraId || ""), !!b.frei);
      await h.writeTenant(ziel);
      return extrasSicht(ziel.extras);
    }).catch((e) => ({ fehler: e.message }));
    if (!ok) { h.send(res, 404, { error: "not_found" }); return true; }
    if (ok.fehler) { h.send(res, 400, { error: ok.fehler }); return true; }
    h.send(res, 200, { ok: true, extras: ok });
    return true;
  }

  // ---------------- Mandant ----------------
  if (req.method === "GET" && !parts[4]) { h.send(res, 200, { extras: extrasSicht(t.extras) }); return true; }
  if (req.method !== "POST") { h.send(res, 405, { error: "method_not_allowed" }); return true; }
  const b = await h.body(req); if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }

  if (parts[4] === "schalten") {
    try { t.extras = extraSchalten(t.extras, String(b.id || ""), !!b.an); }
    catch (e) { h.send(res, 400, { error: e.message }); return true; }
    await h.writeTenant(t);
    h.send(res, 200, { ok: true, extras: extrasSicht(t.extras) });
    return true;
  }

  if (parts[4] === "anfrage") {
    const wunsch = kurz(b.wunsch, 4000);
    const telefon = kurz(b.telefon, 40);
    const email = kurz(b.email, 200);
    if (wunsch.length < 10) { h.send(res, 400, { error: "Bitte beschreiben Sie Ihren Wunsch in ein paar Sätzen." }); return true; }
    if (!telefon && !EMAIL.test(email)) { h.send(res, 400, { error: "Bitte eine Telefonnummer oder E-Mail-Adresse für den Rückruf angeben." }); return true; }
    const liste = await ladeAnfragen(h);
    const seit = Date.now() - 86400000;
    if (liste.filter((a) => a.tenantId === id && Date.parse(a.at) > seit).length >= MAX_PRO_TAG) { h.send(res, 429, { error: "Heute wurden schon mehrere Anfragen gesendet. Wir melden uns." }); return true; }
    const a = { id: crypto.randomUUID(), at: new Date().toISOString(), tenantId: id, company: t.company || "", name: kurz(b.name, 120), telefon, email, wunsch, erledigt: null };
    liste.push(a);
    await speichereAnfragen(h, liste);
    let gemailt = false;
    try { gemailt = await anfrageMailen(h, a); } catch { /* bleibt gespeichert, Owner sieht sie im Owner-Bereich */ }
    h.send(res, 200, { ok: true, gemailt });
    return true;
  }

  h.send(res, 404, { error: "not_found" });
  return true;
}
