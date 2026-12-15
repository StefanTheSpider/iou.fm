// Zentrales Zahlungs-Register (Hub: server/zahlregister.mjs).
//
// Regel: Eine SEPA-Datei gibt es NUR, wenn der Lauf vorher am Hub eingebucht ist. Dadurch
//  - wissen sofort ALLE Geräte, dass die Rechnungen bezahlt sind (unabhängig vom Sync-Dokument),
//  - lehnt der Hub eine zweite Zahlung derselben Rechnung ab (auch von einem anderen Gerät).
//
// Der Hub sieht nur Rechnungs-IDs und einen Fingerabdruck. Der Fingerabdruck ist ein HMAC über
// IBAN + Betrag + Rechnungsnummer mit einem Schlüssel aus dem Mandanten-Datenschlüssel (DEK) –
// nur die Geräte des Mandanten können ihn bilden, der Hub kann daraus nichts zurückrechnen.
import { HUB_URL } from "../config.js";
import { parseAmount } from "./money.js";
import { syncEncrypt, syncDecryptRaw } from "./vault.js";

const api = (p) => HUB_URL.replace(/\/+$/, "") + p;
const auth = (s) => ({ Authorization: `Bearer ${s.accessKey}` });
const timeout = (ms) => (typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export class BereitsBezahltError extends Error {
  constructor(conflicts) {
    super("Mindestens eine Rechnung ist bereits bezahlt.");
    this.name = "BereitsBezahltError";
    this.conflicts = conflicts || [];
  }
}
export class RegisterOfflineError extends Error {
  constructor(msg) { super(msg || "Server nicht erreichbar."); this.name = "RegisterOfflineError"; }
}

const keyCache = new WeakMap();
async function hmacKey(session) {
  if (keyCache.has(session.dek)) return keyCache.get(session.dek);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", session.dek));
  const tag = enc.encode("iou-zahlregister-v1");
  const mix = new Uint8Array(raw.length + tag.length); mix.set(raw); mix.set(tag, raw.length);
  const material = await crypto.subtle.digest("SHA-256", mix);
  const key = await crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  keyCache.set(session.dek, key);
  return key;
}

const normNr = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, "").trim();
const normIban = (s) => String(s ?? "").replace(/\s+/g, "").toUpperCase();

/** Rechnungsbetrag (Brutto laut Rechnung, ohne Skonto) – stabil für den Fingerabdruck. */
export const rechnungsCents = (r) => parseAmount(r?.amount).cents;

/** Fingerabdruck einer Rechnung – nur mit Rechnungsnummer (sonst wären Monatsmieten gleicher Höhe „gleich"). */
export async function fingerprint(session, { iban, amountCents, invoiceNumber }) {
  const nr = normNr(invoiceNumber);
  if (!session?.dek || !nr || !iban || !amountCents) return "";
  const key = await hmacKey(session);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${normIban(iban)}|${Math.round(amountCents)}|${nr}`)));
}

/**
 * Lauf einbuchen. items: [{ id, iban, amountCents, invoiceNumber }].
 * Wirft BereitsBezahltError (409) oder RegisterOfflineError (Netz/Server).
 */
export async function registerPaid(session, { batchId, items, source = "sepa", batch = null }) {
  const payload = [];
  for (const it of items) payload.push({ id: it.id, fp: await fingerprint(session, it) || undefined });
  // Der komplette Lauf (inkl. SEPA-XML) geht Ende-zu-Ende verschlüsselt mit – so steht er auf JEDEM Gerät im Archiv.
  const batchEnc = batch && session?.dek ? await syncEncrypt(session, batch) : undefined;
  let r;
  try {
    r = await fetch(api(`/api/tenants/${session.tenantId}/zahlregister`), {
      method: "POST", signal: timeout(15000),
      headers: { ...auth(session), "Content-Type": "application/json" },
      body: JSON.stringify({ batchId, items: payload, source, by: session.currentUser?.username || "", batch: batchEnc }),
    });
  } catch { throw new RegisterOfflineError("Keine Verbindung zum iou.fm-Server."); }
  if (r.status === 409) { const j = await r.json().catch(() => ({})); throw new BereitsBezahltError(j.conflicts); }
  if (r.status === 404) throw new RegisterOfflineError("Der iou.fm-Server ist noch nicht aktualisiert (Zahlungs-Register fehlt).");
  if (!r.ok) throw new RegisterOfflineError(`Server-Fehler (${r.status}).`);
  return r.json();
}

/** Register holen: { entries, batches } (batches = IDs der zentral abgelegten Läufe). */
export async function fetchRegister(session) {
  const r = await fetch(api(`/api/tenants/${session.tenantId}/zahlregister`), { headers: auth(session), signal: timeout(10000) });
  if (!r.ok) throw new Error(`Zahlungs-Register nicht ladbar (${r.status}).`);
  const j = await r.json();
  return { entries: j.entries || [], batches: j.batches || [] };
}

/** Läufe, die auf diesem Gerät im Archiv fehlen, laden und entschlüsseln. */
export async function fetchMissingBatches(session, data, batchIds) {
  const have = new Set([...(data.batches || []).map((b) => b.id), ...(data.deletedIds || [])]);
  const out = [];
  for (const id of batchIds) {
    if (have.has(id)) continue;
    try {
      const r = await fetch(api(`/api/tenants/${session.tenantId}/zahlregister/batch/${encodeURIComponent(id)}`), { headers: auth(session), signal: timeout(15000) });
      if (!r.ok) continue;
      const b = await syncDecryptRaw(session, (await r.json()).payload);
      if (b && b.id === id) out.push(b);
    } catch { /* nächster Versuch beim nächsten Abgleich */ }
  }
  return out;
}

const deDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Register auf die Daten anwenden: jede offene Rechnung, deren ID oder Fingerabdruck gebucht ist,
 * wird „erledigt" (Archiv). Gibt die neuen Daten zurück – oder dieselben, wenn sich nichts ändert.
 */
// Schritt 1 (async): Treffer ermitteln → Map(rechnungsId → Registereintrag).
export async function registerHits(session, data, entries) {
  const hits = new Map();
  if (!entries?.length) return hits;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const byFp = new Map(entries.filter((e) => e.fp).map((e) => [e.fp, e]));
  for (const r of data.invoices || []) {
    if (r.status === "erledigt") continue;
    let hit = byId.get(r.id);
    if (!hit && byFp.size) {
      const fp = await fingerprint(session, { iban: r.iban, amountCents: parseAmount(r.amount).cents, invoiceNumber: r.invoiceNumber });
      if (fp) hit = byFp.get(fp);
    }
    if (hit) hits.set(r.id, hit);
  }
  for (const x of data.refunds || []) {
    const hit = x.status !== "erledigt" && byId.get(x.id);
    if (hit) hits.set(x.id, hit);
  }
  return hits;
}

// Schritt 2 (sync, für updateData): Treffer anwenden. Gibt dieselben Daten zurück, wenn nichts zu tun ist.
export function applyHits(data, hits) {
  if (!hits?.size) return data;
  let changed = false;
  const mark = (x) => {
    const hit = x.status !== "erledigt" && hits.get(x.id);
    if (!hit) return x;
    changed = true;
    return { ...x, status: "erledigt", selected: false, erledigtAm: x.erledigtAm || deDay(hit.at), batchId: x.batchId || hit.batchId, bezahltVon: hit.by || "", updatedAt: Date.now() };
  };
  const invoices = (data.invoices || []).map(mark);
  const refunds = (data.refunds || []).map(mark);
  return changed ? { ...data, invoices, refunds } : data;
}

/** Lesbarer Hinweis für Konflikte. rows: Rechnungen (für Namen/Beträge in der Meldung). */
export function konfliktText(conflicts, rows = []) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const teile = conflicts.slice(0, 5).map((c) => {
    const r = byId.get(c.id);
    const wer = c.by ? ` von ${c.by}` : "";
    const wann = c.at ? ` am ${new Date(c.at).toLocaleDateString("de-DE")}` : "";
    return `${r?.creditorName || "Rechnung"}${r?.invoiceNumber ? " " + r.invoiceNumber : ""} (SEPA-Datei schon erstellt${wer}${wann})`;
  });
  const mehr = conflicts.length > 5 ? ` und ${conflicts.length - 5} weitere` : "";
  return `Keine zweite SEPA-Datei erstellt – sonst würde doppelt gezahlt: ${teile.join(", ")}${mehr}. Diese Rechnungen liegen jetzt im Rechnungsarchiv; die vorhandene Datei kannst du dort erneut herunterladen.`;
}
