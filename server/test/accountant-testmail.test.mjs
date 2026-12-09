// Steuerberater-Monatsversand: „Test an mich“ geht nur an die CC-Adresse und zählt nicht als Versand.
// Resend (api.resend.com) wird über einen globalen fetch-Stub abgefangen.
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const got = [];
const echtesFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  if (String(url).startsWith("https://api.resend.com/")) {
    got.push(JSON.parse(opts.body));
    return new Response(JSON.stringify({ id: "re_acc" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return echtesFetch(url, opts);
};

const PORT = 4597;
const BASE = `http://127.0.0.1:${PORT}`;
process.env.PORT = String(PORT);
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-acc-"));
process.env.RESEND_API_KEY = "re_test";
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

try {
  const r0 = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "acc", salt: crypto.randomBytes(16).toString("base64"), authHash: "d".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Muster Bau GmbH" }) });
  const { tenantId, accessKey } = await r0.json();
  const H = { Authorization: `Bearer ${accessKey}`, "Content-Type": "application/json" };
  const url = `${BASE}/api/tenants/${tenantId}/accountant`;
  const sendNow = (b) => fetch(`${url}/send-now`, { method: "POST", headers: H, body: JSON.stringify(b) });

  await fetch(url, { method: "PUT", headers: H, body: JSON.stringify({ email: "kanzlei@example.de", cc: "", enabled: false }) });
  let r = await sendNow({ month: "2026-11", test: true });
  ok(r.status === 400 && (await r.json()).error === "no_cc", "Test ohne eigene CC-Adresse → 400 no_cc");

  await fetch(url, { method: "PUT", headers: H, body: JSON.stringify({ email: "kanzlei@example.de", cc: "chef@musterbau.de", enabled: false }) });
  r = await sendNow({ month: "2026-11", test: true });
  const j = await r.json();
  ok(r.status === 200 && j.test === true && j.to === "chef@musterbau.de", "Test geht auch bei ausgeschaltetem Monatsversand raus");
  const m = got.at(-1) || {};
  ok(JSON.stringify(m.to) === JSON.stringify(["chef@musterbau.de"]) && !m.cc, "nur an die CC-Adresse, Steuerberater nicht in to/cc");
  ok(/^\[TEST\] /.test(m.subject) && /kanzlei@example\.de/.test(m.text), "Betreff mit [TEST], Text nennt den echten Empfänger");
  const a = await (await fetch(url, { headers: H })).json();
  ok(!a.lastSentAt, "Test zählt nicht als Versand (lastSentAt bleibt leer)");
} catch (e) { fail++; console.error(e); }
finally { server.close(); }
console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
