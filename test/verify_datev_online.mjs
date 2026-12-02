// DATEV-Online in der App: PKCE, Verbinden (Polling), Token-Erneuerung, Upload, Warteschlange.
import { pkce, datevVerbinden, gueltigesToken, datevBelegHochladen, datevMandanten, datevWarteschlange, uploadVermerk } from "../src/lib/kreislauf/datevOnline.js";
import { mergeDocument } from "../src/lib/kreislauf/merge.js";
import { createHash } from "node:crypto";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const json = (status, body, headers = {}) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: (k) => headers[k.toLowerCase()] } });

const p = await pkce();
ok(/^[A-Za-z0-9_-]{64}$/.test(p.verifier) && p.challenge === createHash("sha256").update(p.verifier).digest("base64url"), "PKCE: Verifier + S256-Challenge");

// Verbinden: start → 2× pending → Tokens
const calls = [];
let polls = 0;
const hubFetch = async (url, opt) => {
  const body = JSON.parse(opt.body || "{}"); calls.push({ url, body });
  if (url.endsWith("/datev/start")) return json(200, { url: "https://login.example/authorize?x=1", state: "S1", documentsApi: "https://api.example/v2", sandbox: true });
  if (url.endsWith("/datev/token")) return ++polls < 3 ? json(202, { pending: true }) : json(200, { access_token: "AT", refresh_token: "RT", expires_in: 900 });
  if (url.endsWith("/datev/refresh")) return json(200, { access_token: "AT2", expires_in: 900 });
  return json(404, {});
};
const session = { tenantId: "t1", accessKey: "k" };
let geoeffnet = "";
const r = await datevVerbinden(session, (u) => { geoeffnet = u; }, { fetchImpl: hubFetch, sleep: async () => {} });
ok(geoeffnet.startsWith("https://login.example/authorize"), "Anmeldeseite wird im Browser geöffnet");
ok(calls[0].body.codeChallenge && !calls[0].body.codeVerifier, "an den Hub geht beim Start nur die Challenge");
ok(calls.filter((c) => c.url.endsWith("/token")).every((c) => c.body.state === "S1" && c.body.codeVerifier), "Polling mit state + Verifier");
ok(r.tokens.accessToken === "AT" && r.tokens.refreshToken === "RT" && r.documentsApi === "https://api.example/v2" && r.sandbox, "Tokens + API-Adresse übernommen");

// Erneuern
let gespeichert = null;
const t1 = await gueltigesToken(session, { accessToken: "ALT", refreshToken: "RT", expiresAt: Date.now() + 60000 }, (t) => (gespeichert = t), hubFetch);
ok(t1 === "ALT" && !gespeichert, "gültiges Token wird ohne Erneuerung genutzt");
const t2 = await gueltigesToken(session, { accessToken: "ALT", refreshToken: "RT", expiresAt: Date.now() - 1 }, (t) => (gespeichert = t), hubFetch);
ok(t2 === "AT2" && gespeichert.refreshToken === "RT", "abgelaufenes Token wird erneuert; alter Refresh-Token bleibt, wenn kein neuer kommt");

// Upload
let req = null;
const apiFetch = async (url, opt) => { req = { url, opt }; return json(201, { id: "doc-9" }); };
const up = await datevBelegHochladen({ token: "AT", api: "https://api.example/v2/", clientId: "cid", mandantId: "m 1", bytes: new Uint8Array([37, 80, 68, 70]), filename: "Rechnung RE-1.pdf", fetchImpl: apiFetch });
ok(req.url === "https://api.example/v2/clients/m%201/documents" && req.opt.method === "POST", "Upload an /clients/{id}/documents");
ok(req.opt.headers.Authorization === "Bearer AT" && req.opt.headers["X-DATEV-Client-Id"] === "cid", "Header Authorization + X-DATEV-Client-Id");
ok(req.opt.body instanceof FormData && req.opt.body.get("file").name === "Rechnung RE-1.pdf", "Datei als multipart/form-data");
ok(up.id === "doc-9", "DATEV-Dokument-ID zurück");
let fehler = ""; try { await datevBelegHochladen({ token: "AT", api: "x", mandantId: "m", bytes: new Uint8Array(1), filename: "a.pdf", fetchImpl: async () => json(415, { error: "unsupported" }) }); } catch (e) { fehler = e.message; }
ok(/abgelehnt \(415\)/.test(fehler), "Ablehnung durch DATEV wird verständlich gemeldet");
const mand = await datevMandanten({ token: "AT", api: "https://api.example/v2", fetchImpl: async () => json(200, [{ id: "c1", name: "Muster Bau", consultant_number: 1001, client_number: 42 }]) });
ok(mand[0].id === "c1" && mand[0].beraterNr === 1001 && mand[0].mandantNr === 42, "Mandantenliste");

// Warteschlange
const ref = (h) => ({ hash: "c" + h, plainHash: "p" + h });
const docs = [
  { id: "1", art: "rechnung", lockedAt: 1, datum: "2026-11-02", nummer: "RE-1", blobs: { pdf: ref(1) } },
  { id: "2", art: "rechnung", lockedAt: 1, datum: "2026-11-01", nummer: "RE-2", blobs: { pdf: ref(2) }, datevUpload: { status: "ok", hash: "p2" } },
  { id: "3", art: "rechnung", lockedAt: 1, datum: "2026-11-03", nummer: "RE-3" },
  { id: "4", art: "angebot", lockedAt: 1, datum: "2026-11-03", nummer: "AN-1", blobs: { pdf: ref(4) } },
  { id: "5", art: "rechnung", datum: "2026-11-03" },
  { id: "6", art: "storno", lockedAt: 1, datum: "2026-10-01", nummer: "RE-6", blobs: { pdf: ref(6) }, datevUpload: { status: "fehler", hash: "p6", meldung: "415" } },
  { id: "7", art: "rechnung", lockedAt: 1, datum: "2026-11-04", nummer: "RE-7", blobs: { pdf: ref(7), pdfZugferd: ref(8) }, datevUpload: { status: "ok", hash: "p7" } },
];
const q = datevWarteschlange(docs);
ok(q.map((e) => e.doc.id).join() === "6,1,3,7", "Warteschlange: nur festgeschriebene Rechnungen/Stornos, nach Datum, ohne bereits hochgeladene");
ok(q.find((e) => e.doc.id === "3").fehlt && q.find((e) => e.doc.id === "6").fehler === "415", "fehlendes PDF und letzter Fehler werden angezeigt");
ok(q.find((e) => e.doc.id === "7").ref.plainHash === "p8", "ZUGFeRD-PDF wird bevorzugt (neuer Inhalt → erneut hochladen)");
ok(datevWarteschlange(docs, { ab: "2026-11-02" }).map((e) => e.doc.id).join() === "1,3,7", "Filter „ab Datum“");
const v = uploadVermerk(ref(1), { ok: true, id: "d" });
ok(v.status === "ok" && v.hash === "p1", "Upload-Vermerk mit Inhalts-Hash");

// Sync: ok schlägt fehler
const a = { id: "x", lockedAt: 1, status: "festgeschrieben", datevUpload: { status: "fehler", am: "2026-11-29T10:00" } };
const b = { id: "x", lockedAt: 1, status: "festgeschrieben", datevUpload: { status: "ok", am: "2026-11-29T09:00" } };
ok(mergeDocument(a, b).datevUpload.status === "ok" && mergeDocument(b, a).datevUpload.status === "ok", "Sync: erfolgreicher Upload-Vermerk gewinnt");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
