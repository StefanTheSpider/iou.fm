// Open Banking über finAPI in der App (Entscheidung E2, plan-kreislauf.md 5.6).
//
// Der Hub (server/finapi.mjs) tauscht nur das finAPI-User-Passwort gegen ein kurzlebiges Token.
// Das Passwort erzeugt die App einmalig und legt es Ende-zu-Ende verschlüsselt im Dokument ab
// (data.openBanking.password). Konten und Umsätze holt die App direkt bei finAPI (Tauri-HTTP-Plugin)
// und legt die Umsätze verschlüsselt in data.bankStatements ab, genau wie camt-Umsätze. Damit
// läuft der bestehende Zahlungsabgleich (matching.js) ohne Änderung über beide Quellen.
//
// Bankverbindungen (data.bankConnections) legt die Person über das finAPI-Web-Formular an; die
// Bank-PIN sieht iou.fm nie. finAPI aktualisiert die Konten selbst (bis 4× am Tag ohne Kunde,
// PSD2). Die App liest im eingestellten Intervall nur die neuen Umsätze bei finAPI ab.
import { HUB_URL } from "../../config.js";

const hub = (p) => HUB_URL.replace(/\/+$/, "") + p;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const neuesPasswort = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

const FEHLER = {
  finapi_not_configured: "Die Bankanbindung ist auf dem Server noch nicht eingerichtet (Zugangsdaten von finAPI fehlen).",
  not_set_up: "Die Bankanbindung ist für diese Firma noch nicht eingerichtet.",
  already_set_up: "Die Bankanbindung ist schon eingerichtet.",
  bad_credentials: "Der Zugang zur Bankanbindung passt nicht mehr. Bitte die Bankanbindung neu einrichten.",
  finapi_unreachable: "finAPI ist gerade nicht erreichbar. Bitte später erneut versuchen.",
  rate_limited: "Zu viele Anfragen. Bitte in ein paar Minuten erneut versuchen.",
  user_create_failed: "finAPI hat das Anlegen abgelehnt. Bitte später erneut versuchen.",
};
async function hubPost(session, path, body, fetchImpl) {
  const r = await fetchImpl(hub(`/api/tenants/${session.tenantId}/finapi/${path}`), {
    method: "POST", headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(FEHLER[j.error] || `Bankanbindung fehlgeschlagen (${r.status}).`); e.code = j.error; throw e; }
  return j;
}

export async function finapiStatus(fetchImpl = fetch) {
  try { const r = await fetchImpl(hub("/api/finapi/status")); return r.ok ? await r.json() : { configured: false }; } catch { return { configured: false, offline: true }; }
}

/** Einmalig einrichten: Passwort erzeugen, finAPI-User über den Hub anlegen. Ergebnis gehört nach data.openBanking. */
export async function einrichten(session, { erneuern = false, fetchImpl = fetch } = {}) {
  const password = neuesPasswort();
  const r = await hubPost(session, "user", { password, erneuern }, fetchImpl);
  return { userId: r.userId, password, sandbox: !!r.sandbox, accessUrl: r.accessUrl, prefix: r.prefix || "/api/v2", webformUrl: r.webformUrl, eingerichtetAm: new Date().toISOString() };
}

// User-Token nur im Arbeitsspeicher (nicht im Dokument): kurzlebig und auf jedem Gerät neu.
let cache = null; // { key, accessToken, refreshToken, exp }
export async function userToken(session, ob, { fetchImpl = fetch } = {}) {
  if (!ob?.password) throw new Error(FEHLER.not_set_up);
  const key = session.tenantId + "|" + ob.userId;
  if (cache?.key === key && cache.exp > Date.now()) return cache.accessToken;
  let t = null;
  if (cache?.key === key && cache.refreshToken) { try { t = await hubPost(session, "refresh", { refreshToken: cache.refreshToken }, fetchImpl); } catch { t = null; } }
  if (!t) t = await hubPost(session, "token", { password: ob.password }, fetchImpl);
  cache = { key, accessToken: t.access_token, refreshToken: t.refresh_token || cache?.refreshToken, exp: Date.now() + (Number(t.expires_in) || 600) * 1000 - 30000 };
  return cache.accessToken;
}
export const _resetTokenCache = () => { cache = null; };

async function apiFetch() {
  try { const mod = await import("@tauri-apps/plugin-http"); if (mod?.fetch) return mod.fetch; } catch { /* Browser */ }
  return fetch;
}
const api = (ob, p) => ob.accessUrl.replace(/\/+$/, "") + (ob.prefix || "/api/v2") + p;
async function getJson(f, url, token, what) {
  const r = await f(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  if (!r.ok) throw new Error(`${what} konnten nicht geladen werden (${r.status}).`);
  return r.json();
}

// --- Web-Formular: Bank verbinden bzw. Zustimmung erneuern -----------------------------------
/**
 * Öffnet das finAPI-Web-Formular im Browser und wartet, bis es abgeschlossen ist.
 * art: "import" (neue Bank) oder "update" (Zustimmung erneuern / Bank jetzt abfragen, mit bankConnectionId).
 * @returns { bankConnectionId }
 */
export async function webFormular(token, ob, open, { art = "import", bankConnectionId, fetchImpl, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), timeoutMs = 20 * 60 * 1000, signal } = {}) {
  const f = fetchImpl || (await apiFetch());
  const base = ob.webformUrl.replace(/\/+$/, "") + "/api/webForms";
  const body = art === "update" ? { bankConnectionId } : { accountTypes: ["CHECKING"] };
  const r = await f(`${base}/${art === "update" ? "bankConnectionUpdate" : "bankConnectionImport"}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Das Bank-Formular konnte nicht geöffnet werden (${r.status}).`);
  const wf = await r.json();
  await open(wf.url);
  const ende = Date.now() + timeoutMs;
  while (Date.now() < ende) {
    if (signal?.aborted) throw new Error("Abgebrochen.");
    await sleep(3000);
    const s = await (await f(`${base}/${encodeURIComponent(wf.id)}`, { headers: { Authorization: `Bearer ${token}` } })).json().catch(() => ({}));
    const st = String(s.status || "").toUpperCase();
    if (st === "COMPLETED") return { bankConnectionId: s.payload?.bankConnectionId ?? bankConnectionId ?? null };
    if (["ABORTED", "CANCELLED", "EXPIRED", "FAILED"].includes(st)) throw new Error(st === "ABORTED" || st === "CANCELLED" ? "Die Verbindung zur Bank wurde abgebrochen." : "Das Bank-Formular ist abgelaufen. Bitte noch einmal versuchen.");
  }
  throw new Error("Das Bank-Formular wurde nicht innerhalb von 20 Minuten abgeschlossen.");
}

// --- Bankverbindungen und Konten -------------------------------------------------------------
/** finAPI-Bankverbindung → Eintrag für data.bankConnections. */
export function verbindungAusFinapi(bc, konten = []) {
  const ifs = Array.isArray(bc.interfaces) ? bc.interfaces : [];
  const ablauf = ifs.map((i) => i.aisConsent?.expiresAt).filter(Boolean).sort()[0] || null;
  const eigene = konten.filter((k) => k.bankConnectionId === bc.id);
  return {
    id: `finapi-${bc.id}`, quelle: "openbanking", anbieter: "finapi", finapiId: bc.id,
    bank: bc.bank?.name || bc.name || "Bank",
    konten: eigene.map((k) => ({ finapiId: k.id, iban: (k.iban || "").replace(/\s+/g, ""), name: k.accountName || k.accountType || "", inhaber: k.accountHolderName || "" })),
    consentBis: ablauf ? String(ablauf).slice(0, 10) : null,
    status: bc.updateStatus || "",
    fehler: ifs.map((i) => i.lastUpdateErrorMessage || i.lastManualUpdate?.errorMessage).filter(Boolean)[0] || "",
    letzteAktualisierungBank: ifs.map((i) => i.lastSuccessfulUpdate || i.lastAutoUpdate?.timestamp).filter(Boolean).sort().pop() || null,
  };
}

export async function verbindungenLaden(token, ob, { fetchImpl } = {}) {
  const f = fetchImpl || (await apiFetch());
  const bcs = await getJson(f, api(ob, "/bankConnections"), token, "Bankverbindungen");
  const acc = await getJson(f, api(ob, "/accounts"), token, "Konten");
  const konten = acc.accounts || [];
  return (bcs.connections || bcs.bankConnections || []).map((bc) => verbindungAusFinapi(bc, konten));
}

// --- Umsätze ---------------------------------------------------------------------------------
/** finAPI-Umsatz → derselbe Datensatz wie aus camt (camt.js parseCamtEntries). */
export function umsatzAusFinapi(t, ibanByAccount = {}) {
  const amount = Number(t.amount) || 0;
  const zweck = String(t.purpose || t.sepaRemittanceInformation || "").replace(/\s+/g, " ").trim();
  const e2e = t.endToEndReference || t.sepaEndToEndReference || t.counterpartCustomerReference || "";
  return {
    id: `fa-${t.id}`, finapiId: t.id,
    konto: ibanByAccount[t.accountId] || "",
    buchung: String(t.bankBookingDate || t.finapiBookingDate || "").slice(0, 10),
    valuta: String(t.valueDate || t.bankBookingDate || "").slice(0, 10),
    betragCent: Math.sign(amount) * Math.round(Math.abs(amount) * 100 + 1e-6), waehrung: t.currency || "EUR", status: "BOOK", bankRef: "",
    zweck, e2eId: e2e === "NOTPROVIDED" ? "" : e2e,
    mandatsRef: t.counterpartMandateReference || "", glaeubigerId: t.counterpartCreditorId || "",
    gegenName: t.counterpartName || "", gegenIban: String(t.counterpartIban || "").replace(/\s+/g, ""),
    buchungstext: t.type || "", quelle: "finapi",
  };
}

/** Umsätze ab Datum laden (seitenweise). accountIds: finAPI-Konto-IDs. */
export async function umsaetzeLaden(token, ob, { accountIds = [], ab, fetchImpl, maxSeiten = 20 } = {}) {
  if (!accountIds.length) return [];
  const f = fetchImpl || (await apiFetch());
  const out = [];
  for (let page = 1; page <= maxSeiten; page++) {
    const q = new URLSearchParams({ view: "userView", accountIds: accountIds.join(","), perPage: "500", page: String(page), order: "bankBookingDate,asc" });
    if (ab) q.set("minBankBookingDate", ab);
    const j = await getJson(f, api(ob, "/transactions?" + q.toString()), token, "Umsätze");
    out.push(...(j.transactions || []));
    const pg = j.paging || {};
    if (!pg.pageCount || page >= pg.pageCount) break;
  }
  return out;
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const fingerprint = (t) => [t.konto, t.buchung, t.betragCent, norm(t.gegenIban), norm(t.zweck).slice(0, 40)].join("|");

/**
 * Nur wirklich neue Umsätze: gleiche finAPI-ID oder derselbe Umsatz schon per camt eingelesen
 * (Konto, Buchungstag, Betrag, Gegen-IBAN, Verwendungszweck) zählen als vorhanden.
 */
export function neueUmsaetze(vorhandene = [], kandidaten = []) {
  const ids = new Set(vorhandene.map((t) => t.id));
  const fps = new Set(vorhandene.map(fingerprint));
  const out = [];
  for (const t of kandidaten) {
    const fp = fingerprint(t);
    if (ids.has(t.id) || fps.has(fp)) continue;
    ids.add(t.id); fps.add(fp); out.push(t);
  }
  return out;
}

// --- Intervall und Zustimmung ----------------------------------------------------------------
export const INTERVALLE = [1, 2, 4]; // Abrufe pro Tag (PSD2: höchstens 4 ohne Kunde)
/** Ist ein automatischer Abruf fällig? */
export function abrufFaellig(ob, now = Date.now()) {
  if (!ob?.password || ob.auto === false) return false;
  const proTag = INTERVALLE.includes(Number(ob.abrufProTag)) ? Number(ob.abrufProTag) : 2;
  const letzter = ob.letzterAbruf ? Date.parse(ob.letzterAbruf) : 0;
  return !letzter || now - letzter >= (24 * 3600e3) / proTag;
}

/** Ab wann neu geladen wird: 3 Tage Überlappung (nachträgliche Buchungen), beim ersten Mal 90 Tage. */
export function abrufAb(ob, heute = new Date()) {
  const d = ob?.letzterAbruf ? new Date(Date.parse(ob.letzterAbruf) - 3 * 864e5) : new Date(heute.getTime() - 90 * 864e5);
  return d.toISOString().slice(0, 10);
}

/** Warnungen zur PSD2-Zustimmung (90/180 Tage): abgelaufen oder in höchstens `tage` Tagen. */
export function zustimmungsWarnungen(connections = [], heute = new Date(), tage = 14) {
  const h = heute.toISOString().slice(0, 10);
  return connections.filter((c) => c.quelle === "openbanking" && !c.deleted && c.consentBis).map((c) => {
    const rest = Math.round((Date.parse(c.consentBis) - Date.parse(h)) / 864e5);
    return { id: c.id, finapiId: c.finapiId, bank: c.bank, bis: c.consentBis, restTage: rest, abgelaufen: rest < 0 };
  }).filter((w) => w.restTage <= tage).sort((a, b) => a.restTage - b.restTage);
}

/**
 * Ein kompletter Abruf: Token, Verbindungen, neue Umsätze. Liefert, was ins Dokument gehört.
 * @returns { connections, neu, abgerufenAm }
 */
export async function abrufen(session, ob, vorhandeneUmsaetze = [], { fetchImpl, hubFetch = fetch, heute = new Date() } = {}) {
  const token = await userToken(session, ob, { fetchImpl: hubFetch });
  const connections = await verbindungenLaden(token, ob, { fetchImpl });
  const ibanByAccount = {}; const accountIds = [];
  for (const c of connections) for (const k of c.konten) { ibanByAccount[k.finapiId] = k.iban; accountIds.push(k.finapiId); }
  const roh = await umsaetzeLaden(token, ob, { accountIds, ab: abrufAb(ob, heute), fetchImpl });
  const neu = neueUmsaetze(vorhandeneUmsaetze, roh.map((t) => umsatzAusFinapi(t, ibanByAccount)));
  return { connections, neu, abgerufenAm: heute.toISOString() };
}

/** Ergebnis eines Abrufs ins Dokument schreiben (Verbindungen ersetzen, Umsätze anhängen). */
export function abrufUebernehmen(d, ergebnis, now = Date.now()) {
  const alt = d.bankConnections || [];
  const ids = new Set(ergebnis.connections.map((c) => c.id));
  const bankConnections = [
    ...alt.filter((c) => !ids.has(c.id)),
    ...ergebnis.connections.map((c) => ({ ...(alt.find((a) => a.id === c.id) || {}), ...c, updatedAt: now })),
  ];
  return {
    ...d,
    bankConnections,
    bankStatements: [...(d.bankStatements || []), ...ergebnis.neu.map((t) => ({ ...t, updatedAt: now }))],
    openBanking: { ...(d.openBanking || {}), letzterAbruf: ergebnis.abgerufenAm, letzterFehler: "", updatedAt: now },
  };
}

