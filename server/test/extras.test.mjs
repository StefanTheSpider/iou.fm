// Kunden-Extras im Hub: Owner schaltet frei, Kunde sieht/schaltet nur Eigenes, andere sehen nichts,
// „Extra beauftragen“ speichert die Anfrage und mailt sie an EXTRAS_ANFRAGE_AN.
import http from "node:http";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const mails = [];
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { mails.push(JSON.parse(b || "{}")); res.writeHead(200, { "Content-Type": "application/json" }); res.end('{"id":"m1"}'); });
});
await new Promise((r) => fake.listen(4587, "127.0.0.1", r));

const PORT = 4597, BASE = `http://127.0.0.1:${PORT}`;
Object.assign(process.env, { PORT: String(PORT), OWNER_ID: "owner-geheim", RESEND_API_KEY: "re_test", RESEND_API_URL: "http://127.0.0.1:4587/emails", EXTRAS_ANFRAGE_AN: "vertrieb@example.com", AUTOMATIK_AUS: "1" });
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-extras-"));
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
async function konto(name, company) {
  const r = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: name, salt: crypto.randomBytes(16).toString("base64"), authHash: "f".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company }) });
  const { tenantId, accessKey } = await r.json();
  const call = async (p, body) => {
    const r = await fetch(`${BASE}/api/tenants/${tenantId}${p}`, body === undefined ? { headers: { Authorization: `Bearer ${accessKey}` } } : { method: "POST", headers: { Authorization: `Bearer ${accessKey}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, j: await r.json().catch(() => ({})) };
  };
  return { tenantId, call };
}
try {
  const owner = await konto("owner", "iou.fm");
  const tt = await konto("tix", "Tix & Travel GmbH");
  const andere = await konto("andere", "Andere GmbH");
  ok((await owner.call("/claim-owner", { ownerId: "owner-geheim" })).status === 200, "Owner-Konto freigeschaltet");

  ok((await tt.call("/owner/extras")).status === 403, "Kunde kommt nicht in den Owner-Bereich");
  ok((await tt.call("/owner/extras", { tenantId: tt.tenantId, extraId: "artikeltitel", frei: true })).status === 403, "Kunde kann sich nicht selbst freischalten");
  ok((await tt.call("/extras/schalten", { id: "artikeltitel", an: true })).status === 400, "nicht freigeschaltetes Extra lässt sich nicht einschalten");

  let r = await owner.call("/owner/extras", { tenantId: tt.tenantId, extraId: "artikeltitel", frei: true });
  ok(r.status === 200 && r.j.extras[0]?.an === true, "Owner schaltet „Artikeltitel aufschlüsseln“ für Tix & Travel frei");
  r = await tt.call("/license");
  ok(r.j.extras?.length === 1 && r.j.extras[0].id === "artikeltitel" && r.j.extras[0].an, "Tix & Travel sieht das Extra");
  r = await andere.call("/license");
  ok(Array.isArray(r.j.extras) && r.j.extras.length === 0, "anderer Kunde sieht kein Extra");
  ok(!JSON.stringify(r.j).includes("Tix"), "anderer Kunde erfährt nichts über Tix & Travel");

  r = await tt.call("/extras/schalten", { id: "artikeltitel", an: false });
  ok(r.status === 200 && r.j.extras[0].an === false, "Admin von Tix & Travel kann das Extra ausschalten");
  r = await owner.call("/owner/extras");
  const zeile = r.j.mandanten.find((m) => m.tenantId === tt.tenantId);
  ok(zeile?.extras[0]?.an === false && zeile.company === "Tix & Travel GmbH", "Owner sieht Freischaltung und Zustand je Kunde");
  await tt.call("/extras/schalten", { id: "artikeltitel", an: true });

  ok((await andere.call("/extras/anfrage", { wunsch: "kurz", telefon: "1" })).status === 400, "zu kurze Anfrage abgelehnt");
  ok((await andere.call("/extras/anfrage", { wunsch: "Bitte eigene Spalte für den Sitzplatz." })).status === 400, "ohne Telefon/E-Mail abgelehnt");
  r = await andere.call("/extras/anfrage", { wunsch: "Bitte eigene Spalte für den Sitzplatz.", name: "Frau Test", telefon: "030 123", email: "kunde@example.com" });
  ok(r.status === 200 && r.j.gemailt === true, "Anfrage gespeichert und gemailt");
  ok(mails.length === 1 && mails[0].to[0] === "vertrieb@example.com" && mails[0].reply_to === "kunde@example.com" && mails[0].text.includes("Andere GmbH") && mails[0].text.includes("030 123"), "Mail an Vertrieb mit Firma, Telefon, Antwort-an Kunde");
  r = await owner.call("/owner/extras");
  ok(r.j.anfragen.length === 1 && r.j.anfragen[0].wunsch.includes("Sitzplatz"), "Owner sieht die Anfrage");
  ok((await owner.call("/owner/extras/erledigt", { anfrageId: r.j.anfragen[0].id, erledigt: true })).status === 200, "Owner markiert Anfrage als erledigt");
  for (let i = 0; i < 4; i++) await andere.call("/extras/anfrage", { wunsch: "Noch ein Wunsch Nummer " + i, telefon: "1" });
  ok((await andere.call("/extras/anfrage", { wunsch: "Sechster Wunsch heute", telefon: "1" })).status === 429, "höchstens 5 Anfragen pro Tag");
} catch (e) { fail++; console.error(e); }
finally { server.close(); fake.close(); }
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
