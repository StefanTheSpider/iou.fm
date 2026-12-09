// E-Mail-Versand (Mahnungen/Belege) über den Hub: Prüfungen, Tageslimit, Weitergabe an Resend.
// Resend wird durch einen lokalen Fake-Server ersetzt (RESEND_API_URL).
import http from "node:http";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const got = [];
const fake = http.createServer((req, res) => {
  if (req.method === "GET") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ id: req.url.split("/").pop(), last_event: "bounced", to: ["kunde@example.com"] })); }
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    got.push({ auth: req.headers.authorization, body: JSON.parse(b) });
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ id: "re_123" }));
  });
});
await new Promise((r) => fake.listen(4581, "127.0.0.1", r));

const PORT = 4596;
const BASE = `http://127.0.0.1:${PORT}`;
process.env.PORT = String(PORT);
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-mail-"));
process.env.RESEND_API_KEY = "re_test";
process.env.RESEND_API_URL = "http://127.0.0.1:4581/emails";
process.env.MAIL_DAILY_LIMIT = "3";
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

try {
  const r0 = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "mail", salt: crypto.randomBytes(16).toString("base64"), authHash: "c".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Muster Bau GmbH" }) });
  const { tenantId, accessKey } = await r0.json();
  const pdf = Buffer.from("%PDF-1.7 test").toString("base64");
  const mail = (over = {}, auth = true) => fetch(`${BASE}/api/tenants/${tenantId}/mail/send`, {
    method: "POST", headers: { ...(auth ? { Authorization: `Bearer ${accessKey}` } : {}), "Content-Type": "application/json" },
    body: JSON.stringify({ to: "kunde@example.com", replyTo: "info@musterbau.de", subject: "1. Mahnung zu Rechnung RE-1", text: "Sehr geehrte …", art: "mahnung",
      attachments: [{ filename: "1. Mahnung RE-1.pdf", content: pdf }], ...over }) });

  ok((await mail({}, false)).status === 401, "ohne Schlüssel → 401");
  ok((await mail({ to: "kein-mail" })).status === 400, "ungültige Empfängeradresse → 400");
  ok((await mail({ to: ["a@x.de", "b@x.de", "c@x.de"] })).status === 400, "mehr als 2 Empfänger → 400");
  ok((await mail({ to: "a@x.de\r\nBcc: spam@x.de" })).status === 400, "Header-Injection im Empfänger → 400");
  ok((await mail({ attachments: [] })).status === 400, "ohne Anhang → 400");
  ok((await mail({ attachments: [{ filename: "virus.exe", content: pdf }] })).status === 400, "nur PDF/XML als Anhang");
  ok((await mail({ subject: "" })).status === 400, "Betreff ist Pflicht");
  // Schutz: Test- und Entwurfsbelege nie an Kunden (nur als Test-E-Mail)
  ok((await mail({ art: "rechnung", subject: "Ihre Rechnung", attachments: [{ filename: "Testrechnung TESTRECHNUNG-2026-00001.pdf", content: pdf }] })).status === 403, "Schutz: Testrechnung als Anhang an Kunden → 403");
  ok((await mail({ art: "rechnung", subject: "Ihre Rechnung", attachments: [{ filename: "Rechnung Entwurf.pdf", content: pdf }] })).status === 403, "Schutz: Entwurf als Anhang an Kunden → 403");
  ok((await mail({ art: "mahnung", subject: "Mahnung zu TESTRECHNUNG-2026-00001" })).status === 403, "Schutz: Betreff mit Testrechnung → 403");

  let r = await mail();
  const j = await r.json();
  ok(r.status === 200 && j.ok && j.id === "re_123", "gültige Mahnung wird an Resend übergeben");
  const sent = got[0]?.body || {};
  const st = (id) => fetch(`${BASE}/api/tenants/${tenantId}/mail/status/${id}`, { headers: { Authorization: `Bearer ${accessKey}` } });
  let rs = await st("re_123");
  const js = await rs.json();
  ok(rs.status === 200 && js.status === "bounced", `Zustellstatus der eigenen E-Mail abrufbar (${js.status})`);
  ok((await st("re_fremd99")).status === 404, "Status fremder E-Mail-IDs nicht abrufbar");
  ok(got[0]?.auth === "Bearer re_test", "Resend-Schlüssel aus der Server-Variable");
  ok(/^Muster Bau GmbH <belege-[^@]+@/.test(sent.from) && !sent.from.includes("undefined"), `Absender ist die Mandanten-Adresse (${sent.from})`);
  ok(sent.reply_to === "info@musterbau.de" && sent.to[0] === "kunde@example.com", "Antwort geht an die Firma");
  ok(sent.attachments?.[0]?.filename === "1. Mahnung RE-1.pdf", "Anhang übernommen");
  ok((await mail({ subject: "Zeile1\nBcc: x@y.de" })).status === 200 && got[1].body.subject === "Zeile1 Bcc: x@y.de", "Zeilenumbrüche im Betreff werden entfernt");
  await mail();
  r = await mail();
  ok(r.status === 429, "Tageslimit greift (429)");
  const files = await fs.readdir(path.join(process.env.DATA_DIR, "mail"));
  const stored = await fs.readFile(path.join(process.env.DATA_DIR, "mail", files[0]), "utf8");
  ok(!stored.includes("kunde@example.com") && !stored.includes("Mahnung"), "Hub speichert nur einen Zähler, keine Inhalte");
} finally {
  server.close(); fake.close();
}
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
