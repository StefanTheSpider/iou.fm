// DATEV-Online-Anbindung in der App (Entscheidung E9): Verbindung per OAuth (Hub tauscht nur
// Tokens, server/datev.mjs), Upload der Beleg-PDFs direkt von der App an DATEV
// (Belegbilderservice / accounting-documents). Tokens liegen Ende-zu-Ende verschlüsselt im
// Mandanten-Dokument (data.datev.tokens), der Hub kennt sie nicht.
//
// Die Upload-Warteschlange ist eine reine Funktion über die Belege (testbar): ein Beleg gilt als
// hochgeladen, wenn doc.datevUpload.hash dem Inhalts-Hash des archivierten PDFs entspricht.
// So lädt kein Gerät denselben Beleg doppelt hoch, auch wenn mehrere Geräte die Liste abarbeiten.
import { HUB_URL } from "../../config.js";
import { ARTEN } from "./documents.js";

const hub = (p) => HUB_URL.replace(/\/+$/, "") + p;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function pkce() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}

const FEHLER = {
  datev_not_configured: "Die DATEV-Anbindung ist auf dem Server noch nicht eingerichtet (Zugangsdaten aus dem DATEV-Developer-Portal fehlen).",
  login_denied: "Die Anmeldung bei DATEV wurde abgebrochen oder abgelehnt.",
  unknown_state: "Die Anmeldung ist abgelaufen. Bitte noch einmal verbinden.",
  datev_unreachable: "DATEV ist gerade nicht erreichbar. Bitte später erneut versuchen.",
  discovery_failed: "Der DATEV-Anmeldedienst antwortet nicht.",
};
async function hubPost(session, path, body, fetchImpl) {
  const r = await fetchImpl(hub(`/api/tenants/${session.tenantId}/datev/${path}`), {
    method: "POST", headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 202) return { pending: true };
  if (!r.ok) throw new Error(FEHLER[j.error] || `DATEV-Verbindung fehlgeschlagen (${r.status}).`);
  return j;
}

export async function datevStatus(fetchImpl = fetch) {
  try { const r = await fetchImpl(hub("/api/datev/status")); return r.ok ? await r.json() : { configured: false }; } catch { return { configured: false, offline: true }; }
}

const tokenRecord = (t) => ({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + (Number(t.expires_in) || 900) * 1000 - 30000, scope: t.scope || "" });

/**
 * Verbinden: öffnet die DATEV-Anmeldung im Browser und wartet, bis der Hub den Rücksprung meldet.
 * @param open  (url) => void  – z. B. openExternal
 * @returns { tokens, documentsApi, sandbox }
 */
export async function datevVerbinden(session, open, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), timeoutMs = 10 * 60 * 1000, signal } = {}) {
  const { verifier, challenge } = await pkce();
  const s = await hubPost(session, "start", { codeChallenge: challenge }, fetchImpl);
  await open(s.url);
  const ende = Date.now() + timeoutMs;
  while (Date.now() < ende) {
    if (signal?.aborted) throw new Error("Verbindung abgebrochen.");
    await sleep(2000);
    const r = await hubPost(session, "token", { state: s.state, codeVerifier: verifier }, fetchImpl);
    if (!r.pending) return { tokens: tokenRecord(r), documentsApi: s.documentsApi, sandbox: !!s.sandbox };
  }
  throw new Error("Keine Anmeldung bei DATEV innerhalb von 10 Minuten.");
}

/** Gültiges Access-Token; erneuert bei Bedarf. onNew(tokens) speichert das neue Paar. */
export async function gueltigesToken(session, tokens, onNew, fetchImpl = fetch) {
  if (!tokens?.refreshToken) throw new Error("Keine DATEV-Verbindung. Bitte zuerst verbinden.");
  if (tokens.accessToken && tokens.expiresAt > Date.now()) return tokens.accessToken;
  const t = tokenRecord(await hubPost(session, "refresh", { refreshToken: tokens.refreshToken }, fetchImpl));
  if (!t.refreshToken) t.refreshToken = tokens.refreshToken;
  await onNew?.(t);
  return t.accessToken;
}

// --- DATEV-API (direkt aus der App, über das Tauri-HTTP-Plugin ohne CORS) -----------------------
async function apiFetch() {
  try { const mod = await import("@tauri-apps/plugin-http"); if (mod?.fetch) return mod.fetch; } catch { /* Browser */ }
  return fetch;
}
const apiHeaders = (token, clientId) => ({ Authorization: `Bearer ${token}`, ...(clientId ? { "X-DATEV-Client-Id": clientId } : {}) });

/** Mandanten, auf die der angemeldete Nutzer Zugriff hat (für die Auswahl im Assistenten). */
export async function datevMandanten({ token, api, clientId, fetchImpl }) {
  const f = fetchImpl || (await apiFetch());
  const r = await f(`${api.replace(/\/+$/, "")}/clients`, { headers: apiHeaders(token, clientId) });
  if (!r.ok) throw new Error(`DATEV-Mandanten konnten nicht geladen werden (${r.status}). Ist „DATEV Unternehmen online“ für den Mandanten eingerichtet?`);
  const list = await r.json();
  return (Array.isArray(list) ? list : list.clients || []).map((c) => ({ id: c.id || c.client_id, name: c.name, beraterNr: c.consultant_number ?? c.consultantNumber, mandantNr: c.client_number ?? c.clientNumber }));
}

/** Ein Beleg-PDF hochladen (multipart/form-data). Liefert die DATEV-Dokument-ID, falls vorhanden. */
export async function datevBelegHochladen({ token, api, clientId, mandantId, bytes, filename, belegtyp = "Rechnungsausgang", fetchImpl }) {
  const f = fetchImpl || (await apiFetch());
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "application/pdf" }), filename);
  form.append("metadata", new Blob([JSON.stringify({ document_type: belegtyp })], { type: "application/json" }));
  const r = await f(`${api.replace(/\/+$/, "")}/clients/${encodeURIComponent(mandantId)}/documents`, { method: "POST", headers: apiHeaders(token, clientId), body: form });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`DATEV hat den Beleg „${filename}“ abgelehnt (${r.status})${t ? `: ${t.slice(0, 160)}` : ""}.`);
  }
  const loc = r.headers?.get?.("location") || "";
  const j = await r.json().catch(() => ({}));
  return { id: j.id || loc.split("/").pop() || null };
}

// --- Warteschlange --------------------------------------------------------------------------
const BELEGTYP = { rechnung: "Rechnungsausgang", storno: "Rechnungsausgang", gutschrift: "Rechnungsausgang" };

/** Belege, die noch zu DATEV müssen (festgeschrieben, PDF archiviert, nicht mit gleichem Inhalt hochgeladen). */
export function datevWarteschlange(documents = [], { ab = "" } = {}) {
  return documents
    .filter((d) => d.lockedAt && !d.test && ARTEN[d.art]?.istRechnung && BELEGTYP[d.art])
    .filter((d) => !ab || String(d.datum) >= ab)
    .map((d) => {
      const ref = d.blobs?.pdfZugferd || d.blobs?.pdf || null;
      const erledigt = !!(ref && d.datevUpload?.status === "ok" && d.datevUpload.hash === ref.plainHash);
      return { doc: d, ref, belegtyp: BELEGTYP[d.art], erledigt, fehlt: !ref, fehler: d.datevUpload?.status === "fehler" ? d.datevUpload.meldung : "" };
    })
    .filter((e) => !e.erledigt)
    .sort((a, b) => String(a.doc.datum).localeCompare(String(b.doc.datum)));
}

/** Upload-Vermerk am Beleg (nach dem Festschreiben erlaubt: datevUpload). */
export const uploadVermerk = (ref, ergebnis) => (ergebnis.ok
  ? { status: "ok", hash: ref.plainHash, am: new Date().toISOString(), id: ergebnis.id || null }
  : { status: "fehler", hash: ref?.plainHash || "", am: new Date().toISOString(), meldung: String(ergebnis.meldung || "").slice(0, 300) });
