// Zentrales Zahlungs-Register je Mandant – die eine Wahrheit „diese Rechnung ist bezahlt".
//
// Problem vorher: Ob eine Rechnung bezahlt ist, stand nur im großen, verschlüsselten Sync-Dokument.
// Kam das nach dem Erstellen der SEPA-Datei nicht am Hub an (Speicherfehler, App geschlossen,
// Konflikt), standen die Rechnungen auf allen anderen Geräten weiter als „offen" da – und konnten
// ein zweites Mal überwiesen werden.
//
// Jetzt: BEVOR die App eine SEPA-Datei ausgibt, bucht sie den Lauf hier ein. Klappt das nicht,
// gibt es keine Datei. Ist eine Rechnung schon gebucht, lehnt der Hub ab (409) → keine Doppelzahlung.
// Alle Geräte lesen das Register regelmäßig und schieben gebuchte Rechnungen ins Archiv.
//
// Datenschutz (E2E bleibt): Der Hub sieht nur zufällige Rechnungs-IDs, Lauf-ID, Anzahl, Zeit,
// Benutzername und einen Fingerabdruck (HMAC mit einem Schlüssel, den nur die Geräte kennen) –
// keine Namen, IBANs oder Beträge.
import path from "node:path";
import { promises as fs } from "node:fs";

const MAX_ENTRIES = 50000;
const MAX_ITEMS = 2000;
const ID_RE = /^[A-Za-z0-9_.:-]{1,100}$/;
const FP_RE = /^[a-f0-9]{16,128}$/;

const file = (h, id) => path.join(h.DATA_DIR, "zahlregister", `${id}.json`);
// Verschlüsselter Lauf (inkl. SEPA-XML) – der Hub kann ihn nicht lesen, liefert ihn nur an die Geräte aus.
const batchFile = (h, id, batchId) => path.join(h.DATA_DIR, "zahlregister", id, `${batchId}.json`);
const MAX_BATCH_CHARS = 20 * 1024 * 1024;

/** { iv, data } (Base64) prüfen – sonst null. */
export function cleanBatchPayload(p) {
  if (!p || typeof p !== "object") return null;
  const iv = String(p.iv || ""); const data = String(p.data || "");
  if (!/^[A-Za-z0-9+/=]{8,64}$/.test(iv) || !/^[A-Za-z0-9+/=]+$/.test(data) || data.length > MAX_BATCH_CHARS) return null;
  return { iv, data };
}
export async function saveBatch(h, id, batchId, payload) {
  await fs.mkdir(path.join(h.DATA_DIR, "zahlregister", id), { recursive: true });
  await h.writeJson(batchFile(h, id, batchId), payload);
}
export async function loadBatch(h, id, batchId) {
  return h.readJson(batchFile(h, id, batchId));
}

export async function loadRegister(h, id) {
  return (await h.readJson(file(h, id))) || { entries: [] };
}

/** Eingaben prüfen und säubern. Gibt { batchId, items, source } oder { error } zurück. */
export function cleanRequest(b) {
  const batchId = String(b?.batchId || "");
  if (!ID_RE.test(batchId)) return { error: "bad_batch" };
  const raw = Array.isArray(b?.items) ? b.items : [];
  if (!raw.length || raw.length > MAX_ITEMS) return { error: "bad_items" };
  const items = [];
  const seen = new Set();
  for (const x of raw) {
    const invoiceId = String(x?.id || "");
    if (!ID_RE.test(invoiceId)) return { error: "bad_item" };
    if (seen.has(invoiceId)) continue;
    seen.add(invoiceId);
    const fp = x?.fp ? String(x.fp).toLowerCase() : "";
    if (fp && !FP_RE.test(fp)) return { error: "bad_item" };
    items.push({ id: invoiceId, fp });
  }
  const source = ["sepa", "manuell", "import"].includes(b?.source) ? b.source : "sepa";
  return { batchId, items, source };
}

/** Konflikte: Rechnungen, die schon in einem ANDEREN Lauf gebucht sind (per ID oder Fingerabdruck). */
export function findConflicts(reg, batchId, items) {
  const byId = new Map();
  const byFp = new Map();
  for (const e of reg.entries || []) {
    if (e.batchId === batchId) continue; // gleicher Lauf erneut gesendet → kein Konflikt (idempotent)
    byId.set(e.id, e);
    if (e.fp) byFp.set(e.fp, e);
  }
  const out = [];
  for (const it of items) {
    const hit = byId.get(it.id) || (it.fp ? byFp.get(it.fp) : null);
    if (hit) out.push({ id: it.id, paidIn: hit.batchId, at: hit.at, by: hit.by, source: hit.source });
  }
  return out;
}

/**
 * Lauf einbuchen. Wirft nie. Ergebnis:
 *  { ok: true, added } | { conflict: [...] }
 * force=true bucht trotz Konflikt NICHT – Doppelzahlungen werden hier grundsätzlich nicht erlaubt.
 */
export async function registerPaid(h, id, req, by, now = Date.now(), batchPayload = null) {
  return h.withLock("zahlregister:" + id, async () => {
    await fs.mkdir(path.dirname(file(h, id)), { recursive: true });
    const reg = await loadRegister(h, id);
    const conflict = findConflicts(reg, req.batchId, req.items);
    if (conflict.length) return { conflict };
    const have = new Set((reg.entries || []).filter((e) => e.batchId === req.batchId).map((e) => e.id));
    let added = 0;
    for (const it of req.items) {
      if (have.has(it.id)) continue;
      reg.entries.push({ id: it.id, fp: it.fp || undefined, batchId: req.batchId, at: now, by: String(by || "").slice(0, 80), source: req.source });
      added++;
    }
    if (reg.entries.length > MAX_ENTRIES) reg.entries = reg.entries.slice(-MAX_ENTRIES);
    if (batchPayload) {
      await saveBatch(h, id, req.batchId, batchPayload);
      reg.withBatch = Array.from(new Set([...(reg.withBatch || []), req.batchId])).slice(-MAX_ENTRIES);
    }
    await h.writeJson(file(h, id), reg);
    return { ok: true, added };
  });
}

/** Für die Geräte: nur was sie zum Archivieren brauchen. since = Zeitstempel (ms) für Teilabrufe. */
export function registerView(reg, since = 0) {
  const entries = (reg.entries || []).filter((e) => !since || e.at > since)
    .map((e) => ({ id: e.id, fp: e.fp || "", batchId: e.batchId, at: e.at, by: e.by, source: e.source }));
  return { entries, batches: Array.from(new Set(reg.withBatch || [])), now: Date.now() };
}

// Routen: GET/POST /api/tenants/:id/zahlregister
export async function handleZahlregister(req, res, parts, h) {
  if (!(parts[0] === "api" && parts[1] === "tenants" && parts[3] === "zahlregister")) return false;
  if (!(parts.length === 4 || (parts.length === 6 && parts[4] === "batch"))) return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }

  if (parts.length === 6) {
    const batchId = parts[5];
    if (req.method !== "GET" || !ID_RE.test(batchId)) { h.send(res, 404, { error: "not_found" }); return true; }
    const p = await loadBatch(h, id, batchId);
    if (!p) { h.send(res, 404, { error: "not_found" }); return true; }
    h.send(res, 200, { batchId, payload: p });
    return true;
  }
  if (req.method === "GET") {
    const u = new URL(req.url, "http://x");
    const since = Number(u.searchParams.get("since")) || 0;
    h.send(res, 200, registerView(await loadRegister(h, id), since));
    return true;
  }
  if (req.method === "POST") {
    const b = await h.body(req);
    if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }
    const r = cleanRequest(b);
    if (r.error) { h.send(res, 400, { error: r.error }); return true; }
    const batch = b.batch ? cleanBatchPayload(b.batch) : null;
    if (b.batch && !batch) { h.send(res, 400, { error: "bad_batch_payload" }); return true; }
    const out = await registerPaid(h, id, r, b.by, Date.now(), batch);
    if (out.conflict) { h.send(res, 409, { error: "already_paid", conflicts: out.conflict }); return true; }
    h.send(res, 200, out);
    return true;
  }
  h.send(res, 405, { error: "method_not_allowed" });
  return true;
}
