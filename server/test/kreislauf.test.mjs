// Tests für das Kreislauf-Fundament im Hub: Blob-Speicher + Nummernkreise.
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const PORT = 4598;
const BASE = `http://127.0.0.1:${PORT}`;
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "hub-kr-"));
process.env.PORT = String(PORT);
process.env.DATA_DIR = tmp;

const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

try {
  const salt = crypto.randomBytes(16).toString("base64");
  let r = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "kreis", salt, authHash: "a".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Kreis GmbH" }) });
  const reg = await r.json();
  ok(r.status === 201 && reg.tenantId, "Mandant angelegt");
  const { tenantId, accessKey } = reg;
  const auth = { Authorization: `Bearer ${accessKey}` };
  const T = `${BASE}/api/tenants/${tenantId}`;

  // --- Blobs ---
  const blob = crypto.randomBytes(5000);
  const h = sha(blob);
  r = await fetch(`${T}/blobs/${h}`, { method: "PUT", body: blob });
  ok(r.status === 401, "Blob ohne Schlüssel -> 401");
  r = await fetch(`${T}/blobs/${h}`, { method: "PUT", headers: auth, body: blob });
  ok(r.status === 201, "Blob speichern -> 201");
  r = await fetch(`${T}/blobs/${h}`, { method: "PUT", headers: auth, body: blob });
  ok(r.status === 200 && (await r.json()).existed, "Blob erneut speichern ist idempotent");
  r = await fetch(`${T}/blobs/${h}`, { method: "PUT", headers: auth, body: crypto.randomBytes(10) });
  ok(r.status === 422, "Falscher Hash -> 422 (kein Überschreiben)");
  r = await fetch(`${T}/blobs/${h}`, { headers: auth });
  const back = Buffer.from(await r.arrayBuffer());
  ok(r.status === 200 && back.equals(blob), "Blob laden liefert identische Bytes");
  r = await fetch(`${T}/blobs/${"0".repeat(64)}`, { headers: auth });
  ok(r.status === 404, "Unbekannter Blob -> 404");
  r = await fetch(`${T}/blobs/..%2F..%2Fx`, { headers: auth });
  ok(r.status === 400, "Pfad-Trick wird abgewiesen");
  const stored = await fs.readFile(path.join(tmp, "blobs", tenantId, h));
  ok(stored.equals(blob), "Blob liegt unverändert (nur Chiffrat) auf der Platte");

  // --- Nummernkreise ---
  const next = (serie, body) => fetch(`${T}/counters/${serie}/next`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).then((x) => x.json());
  let a = await next("rechnung", { scope: "2026" });
  ok(a.value === 1, "erste Nummer = 1");
  // 40 parallele Vergaben -> lückenlos und eindeutig
  const many = await Promise.all(Array.from({ length: 40 }, () => next("rechnung", { scope: "2026" })));
  const vals = many.map((x) => x.value).sort((x, y) => x - y);
  ok(vals.length === 40 && vals[0] === 2 && vals[39] === 41 && new Set(vals).size === 40, "parallel: 2..41 lückenlos, keine Doppelten");
  a = await next("rechnung", { scope: "2027" });
  ok(a.value === 1, "neues Jahr beginnt wieder bei 1");
  a = await next("angebot", { start: 1000 });
  ok(a.value === 1000 && a.scope === "all", "Startwert für neue Serie");
  a = await next("angebot", { start: 5 });
  ok(a.value === 1001, "Startwert wirkt nur beim ersten Mal");
  r = await fetch(`${T}/counters/bad serie/next`, { method: "POST", headers: auth });
  ok(r.status === 400 || r.status === 404, "ungültige Serie abgewiesen");
  const all = await fetch(`${T}/counters`, { headers: auth }).then((x) => x.json());
  ok(all.series.rechnung["2026"] === 41 && all.log.length === 44, "Protokoll enthält jede Vergabe");

  // --- KoSIT-Prüfung durchreichen ---
  r = await fetch(`${T}/einvoice/validate`, { method: "POST", headers: auth, body: "<x/>" });
  ok(r.status === 503, "ohne KOSIT_URL -> 503 (nicht eingerichtet)");
  const http = await import("node:http");
  let gespeichert = null;
  const fake = http.createServer((q, s2) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { gespeichert = b; s2.writeHead(b.includes("BAD") ? 406 : 200, { "Content-Type": "application/xml" }); s2.end("<rep:report valid='" + !b.includes("BAD") + "'/>"); }); });
  await new Promise((res2) => fake.listen(4597, res2));
  process.env.KOSIT_URL = "http://127.0.0.1:4597";
  r = await fetch(`${T}/einvoice/validate`, { method: "POST", headers: auth, body: "<Invoice>OK</Invoice>" });
  let v = await r.json();
  ok(r.status === 200 && v.valid === true && v.report.includes("report"), "gültige Rechnung -> valid");
  r = await fetch(`${T}/einvoice/validate`, { method: "POST", headers: auth, body: "<Invoice>BAD</Invoice>" });
  v = await r.json();
  ok(v.valid === false, "ungültige Rechnung -> valid=false (406 vom Validator)");
  ok(gespeichert === "<Invoice>BAD</Invoice>", "XML wird unverändert durchgereicht");
  r = await fetch(`${T}/einvoice/validate`, { method: "POST", body: "<x/>" });
  ok(r.status === 401, "Prüfung nur mit Mandanten-Schlüssel");
  fake.close();
} catch (e) {
  fail++; console.error(e);
} finally {
  server.close();
  await fs.rm(tmp, { recursive: true, force: true });
}
console.log(`\nKreislauf-Hub-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
