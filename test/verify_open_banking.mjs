// Open Banking (finAPI) in der App: Einrichten, Token, Web-Formular, Abruf, Dubletten, Intervall, Freigabe.
import { neuesPasswort, einrichten, userToken, _resetTokenCache, webFormular, verbindungAusFinapi, umsatzAusFinapi, neueUmsaetze, abrufFaellig, abrufAb, zustimmungsWarnungen, abrufen, abrufUebernehmen } from "../src/lib/kreislauf/openBanking.js";
import { mergeKreislauf } from "../src/lib/kreislauf/merge.js";
import { matchAll, postenAusBelegen } from "../src/lib/matching.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const session = { tenantId: "t1", accessKey: "K" };

ok(/^[A-Za-z0-9_-]{43}$/.test(neuesPasswort()) && neuesPasswort() !== neuesPasswort(), "Passwort: 32 Zufallsbytes, base64url");

// Einrichten
const hubCalls = [];
const hubFetch = async (url, opt) => {
  const body = JSON.parse(opt.body || "{}"); hubCalls.push({ url, body, auth: opt.headers.Authorization });
  if (url.endsWith("/finapi/user")) return json(200, { userId: "iouX", sandbox: true, accessUrl: "https://fa.example", prefix: "/api/v2", webformUrl: "https://wf.example" });
  if (url.endsWith("/finapi/token")) return json(200, { access_token: "UT1", refresh_token: "RT1", expires_in: 3600 });
  if (url.endsWith("/finapi/refresh")) return json(200, { access_token: "UT2", refresh_token: "RT2", expires_in: 3600 });
  return json(404, {});
};
const ob = await einrichten(session, { fetchImpl: hubFetch });
ok(ob.userId === "iouX" && ob.password.length === 43 && hubCalls[0].body.password === ob.password && hubCalls[0].auth === "Bearer K", "Einrichten: Passwort von der App, User-ID vom Hub");
ok(ob.accessUrl === "https://fa.example" && ob.webformUrl === "https://wf.example", "Einrichten: Hosts aus dem Hub übernommen");
const fehlerFetch = async () => json(503, { error: "finapi_not_configured" });
let msg = ""; try { await einrichten(session, { fetchImpl: fehlerFetch }); } catch (e) { msg = e.message; }
ok(/noch nicht eingerichtet/.test(msg), "Server ohne finAPI-Zugang → verständliche Meldung");

// Token: Cache, dann Refresh
_resetTokenCache();
ok(await userToken(session, ob, { fetchImpl: hubFetch }) === "UT1", "User-Token über den Hub");
const vor = hubCalls.length;
ok(await userToken(session, ob, { fetchImpl: hubFetch }) === "UT1" && hubCalls.length === vor, "User-Token wird im Speicher wiederverwendet");

// Web-Formular: anlegen, zweimal warten, fertig
let polls = 0; const opened = []; const wfCalls = [];
const wfFetch = async (url, opt = {}) => {
  wfCalls.push({ url, method: opt.method || "GET", body: opt.body });
  if (url === "https://wf.example/api/webForms/bankConnectionImport") return json(201, { id: "W1", url: "https://wf.example/wf/W1" });
  if (url === "https://wf.example/api/webForms/bankConnectionUpdate") return json(201, { id: "W2", url: "https://wf.example/wf/W2" });
  if (url === "https://wf.example/api/webForms/W1") return json(200, ++polls < 3 ? { status: "IN_PROGRESS" } : { status: "COMPLETED", payload: { bankConnectionId: 77 } });
  if (url === "https://wf.example/api/webForms/W2") return json(200, { status: "ABORTED" });
  return json(404, {});
};
const sleep = async () => {};
const wf = await webFormular("UT1", ob, (u) => opened.push(u), { fetchImpl: wfFetch, sleep });
ok(opened[0] === "https://wf.example/wf/W1" && wf.bankConnectionId === 77, "Web-Formular: im Browser geöffnet, Bankverbindung zurück");
ok(JSON.parse(wfCalls[0].body).accountTypes.join() === "CHECKING", "Web-Formular: nur Girokonten");
msg = ""; try { await webFormular("UT1", ob, () => {}, { art: "update", bankConnectionId: 77, fetchImpl: wfFetch, sleep }); } catch (e) { msg = e.message; }
ok(/abgebrochen/.test(msg) && JSON.parse(wfCalls.find((c) => c.url.endsWith("bankConnectionUpdate")).body).bankConnectionId === 77, "Freigabe erneuern: Abbruch wird gemeldet");

// Verbindung und Umsatz umwandeln
const bc = { id: 77, bank: { name: "Testbank" }, updateStatus: "READY", interfaces: [{ aisConsent: { expiresAt: "2027-02-10 00:00:00.000" }, lastSuccessfulUpdate: "2026-11-29 08:00:00.000" }] };
const accounts = [{ id: 501, bankConnectionId: 77, iban: "DE02 1203 0000 0000 2020 51", accountName: "Giro" }, { id: 502, bankConnectionId: 99, iban: "DE89370400440532013000" }];
const v = verbindungAusFinapi(bc, accounts);
ok(v.id === "finapi-77" && v.quelle === "openbanking" && v.bank === "Testbank" && v.konten.length === 1 && v.konten[0].iban === "DE02120300000000202051", "Bankverbindung: Bank, eigenes Konto, IBAN ohne Leerzeichen");
ok(v.consentBis === "2027-02-10", "Bankverbindung: Ablauf der Freigabe");
ok(!JSON.stringify(v).match(/password|pin/i), "Bankverbindung enthält keine Geheimnisse");
const tx = { id: 9001, accountId: 501, amount: 1190.0, bankBookingDate: "2026-11-27", valueDate: "2026-11-27", purpose: "Rechnung RE-2026-00042 danke", counterpartName: "Kunde GmbH", counterpartIban: "DE89 3704 0044 0532 0130 00", endToEndReference: "NOTPROVIDED", currency: "EUR" };
const u = umsatzAusFinapi(tx, { 501: "DE02120300000000202051" });
ok(u.id === "fa-9001" && u.betragCent === 119000 && u.konto === "DE02120300000000202051" && u.gegenIban === "DE89370400440532013000" && u.e2eId === "" && u.quelle === "finapi", "Umsatz: gleiches Format wie camt");
ok(umsatzAusFinapi({ ...tx, amount: -12.345 }, {}).betragCent === -1235, "Umsatz: Abbuchung negativ, auf Cent gerundet");

// Dubletten
const camt = { ...u, id: "camt-abc", quelle: "camt", zweck: "RECHNUNG RE-2026-00042 DANKE" };
ok(neueUmsaetze([camt], [u]).length === 0, "Schon per camt eingelesener Umsatz wird nicht doppelt angelegt");
ok(neueUmsaetze([u], [u]).length === 0, "Gleiche finAPI-ID wird nicht doppelt angelegt");
ok(neueUmsaetze([], [u, { ...u }]).length === 1, "Dublette innerhalb eines Abrufs");
ok(neueUmsaetze([camt], [{ ...u, id: "fa-2", betragCent: 5000 }]).length === 1, "Anderer Betrag ist ein neuer Umsatz");

// Intervall
const now = Date.parse("2026-11-29T12:00:00Z");
ok(abrufFaellig({ password: "x" }, now), "Noch nie abgerufen → fällig");
ok(!abrufFaellig({ password: "x", abrufProTag: 2, letzterAbruf: "2026-11-29T02:00:00Z" }, now), "2× am Tag: nach 10 h noch nicht fällig");
ok(abrufFaellig({ password: "x", abrufProTag: 4, letzterAbruf: "2026-11-29T05:00:00Z" }, now), "4× am Tag: nach 7 h fällig");
ok(!abrufFaellig({ password: "x", abrufProTag: 1, letzterAbruf: "2026-11-28T14:00:00Z" }, now), "1× am Tag: nach 22 h noch nicht fällig");
ok(!abrufFaellig({ password: "x", auto: false }, now) && !abrufFaellig(null, now), "Aus oder nicht eingerichtet → nie automatisch");
ok(abrufFaellig({ password: "x", abrufProTag: 9, letzterAbruf: "2026-11-28T23:30:00Z" }, now), "Ungültiges Intervall → 2× am Tag");
ok(abrufAb({ letzterAbruf: "2026-11-29T05:00:00Z" }) === "2026-11-26", "Abruf ab: 3 Tage Überlappung");
ok(abrufAb({}, new Date("2026-11-29T12:00:00Z")) === "2026-08-31", "Erster Abruf: 90 Tage zurück");

// Freigabe-Warnungen
const heute = new Date("2026-11-29T12:00:00Z");
const w = zustimmungsWarnungen([
  { id: "a", quelle: "openbanking", bank: "A", consentBis: "2026-12-05" },
  { id: "b", quelle: "openbanking", bank: "B", consentBis: "2026-11-20" },
  { id: "c", quelle: "openbanking", bank: "C", consentBis: "2027-03-01" },
  { id: "d", quelle: "ebics", bank: "D", consentBis: "2026-11-30" },
  { id: "e", quelle: "openbanking", bank: "E", consentBis: "2026-11-30", deleted: true },
], heute);
ok(w.length === 2 && w[0].id === "b" && w[0].abgelaufen && w[1].id === "a" && w[1].restTage === 6, "Freigabe: abgelaufen und bald fällig, sortiert; andere ignoriert");

// Kompletter Abruf mit Paging
_resetTokenCache();
const apiCalls = [];
const apiFetch = async (url) => {
  apiCalls.push(url);
  if (url === "https://fa.example/api/v2/bankConnections") return json(200, { connections: [bc] });
  if (url === "https://fa.example/api/v2/accounts") return json(200, { accounts });
  if (url.startsWith("https://fa.example/api/v2/transactions?")) {
    const p = new URL(url).searchParams;
    if (p.get("page") === "1") return json(200, { transactions: [tx], paging: { page: 1, pageCount: 2 } });
    return json(200, { transactions: [{ ...tx, id: 9002, amount: 50, purpose: "Sonstiges" }], paging: { page: 2, pageCount: 2 } });
  }
  return json(404, {});
};
const r = await abrufen(session, { ...ob, letzterAbruf: "2026-11-28T10:00:00Z" }, [camt], { fetchImpl: apiFetch, hubFetch, heute });
const tq = new URL(apiCalls.find((x) => x.includes("transactions"))).searchParams;
ok(tq.get("accountIds") === "501" && tq.get("minBankBookingDate") === "2026-11-25" && tq.get("perPage") === "500", "Abruf: nur eigene Konten, ab Datum, 500 je Seite");
ok(apiCalls.filter((x) => x.includes("transactions")).length === 2, "Abruf: alle Seiten geladen");
ok(r.neu.length === 1 && r.neu[0].id === "fa-9002" && r.connections.length === 1, "Abruf: camt-Dublette übersprungen, neuer Umsatz übernommen");

// Ins Dokument übernehmen + Sync-Merge
const d0 = { bankStatements: [camt], bankConnections: [{ id: "finapi-77", quelle: "openbanking", notiz: "x", updatedAt: 1 }, { id: "ebics-1", quelle: "ebics", updatedAt: 1 }], openBanking: { ...ob, updatedAt: 1 } };
const d1 = abrufUebernehmen(d0, r, 1000);
ok(d1.bankStatements.length === 2 && d1.bankStatements[1].updatedAt === 1000, "Übernehmen: Umsätze angehängt");
ok(d1.bankConnections.length === 2 && d1.bankConnections.find((c) => c.id === "finapi-77").notiz === "x" && d1.bankConnections.find((c) => c.id === "finapi-77").consentBis === "2027-02-10", "Übernehmen: Verbindung aktualisiert, andere bleiben");
ok(d1.openBanking.letzterAbruf === r.abgerufenAm && d1.openBanking.password === ob.password, "Übernehmen: letzter Abruf gesetzt, Zugang bleibt");
const m = mergeKreislauf({ openBanking: d1.openBanking }, { openBanking: { ...ob, letzterAbruf: null, updatedAt: 5 } });
ok(m.openBanking.letzterAbruf === r.abgerufenAm, "Sync: neuere Open-Banking-Einstellung gewinnt");

// Abgleich läuft über finAPI-Umsätze wie über camt
const doc = { id: "D1", art: "rechnung", nummer: "RE-2026-00042", lockedAt: "2026-11-01", datum: "2026-11-01", status: "offen", kunde: { name: "Kunde GmbH" }, summen: { bruttoCent: 119000, offenCent: 119000 }, positionen: [] };
const res = matchAll([u], postenAusBelegen([doc], []), {});
ok(res.auto.length + res.vorschlaege.length === 1, "Zahlungsabgleich erkennt den finAPI-Umsatz");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
