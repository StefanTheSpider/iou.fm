// Ende-zu-Ende-Test: App-XML → Hub (/einvoice/validate) → echter KoSIT-Prüfdienst.
// Läuft nur, wenn ein Prüfdienst erreichbar ist:
//   KOSIT_URL=http://127.0.0.1:8080 node server/test/kosit-live.test.mjs
// (Prüfdienst lokal starten: siehe validator/README.md). Ohne KOSIT_URL wird übersprungen.
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

if (!process.env.KOSIT_URL) { console.log("übersprungen: KOSIT_URL nicht gesetzt"); process.exit(0); }

const PORT = 4597;
const BASE = `http://127.0.0.1:${PORT}`;
process.env.PORT = String(PORT);
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-kosit-"));
const { server } = await import("../index.mjs");
const { beispielKontext } = await import("../../src/lib/kreislauf/placeholders.js");
const { festschreiben } = await import("../../src/lib/kreislauf/documents.js");
const { buildEInvoice } = await import("../../src/lib/einvoice/index.js");
const { kositMeldungen, kositUrteil } = await import("../../src/lib/einvoice/kosit.js");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

try {
  const r0 = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "kosit", salt: crypto.randomBytes(16).toString("base64"), authHash: "b".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Prüf GmbH" }) });
  const { tenantId, accessKey } = await r0.json();
  const pruefe = async (xml) => {
    const r = await fetch(`${BASE}/api/tenants/${tenantId}/einvoice/validate`, { method: "POST", headers: { Authorization: `Bearer ${accessKey}`, "Content-Type": "application/xml" }, body: xml });
    const j = await r.json();
    return { status: r.status, ...j, meldungen: kositMeldungen(j.report || ""), urteil: kositUrteil(j.report || "") };
  };

  const c = beispielKontext();
  const firma = { ...c.firma, ansprechpartner: "Max Muster", bank: { ...c.firma.bank, iban: "DE02120300000000202051", bic: "BYLADEM1001" } };
  const kunde = { ...c.kunde, eRechnungEmail: "anna@kunde.de" };
  const doc = festschreiben({ ...c.doc, firma, kunde }, { nummer: "RE-2026-00042" });

  for (const f of ["xrechnung-cii", "xrechnung-ubl", "zugferd-en16931"]) {
    const r = await pruefe(buildEInvoice(doc, f).xml);
    ok(r.status === 200 && r.valid === true && r.urteil === "accept", `${f}: vom KoSIT-Validator angenommen`);
    ok(!r.meldungen.some((m) => m.level === "error"), `${f}: keine Fehler` + (r.meldungen.length ? ` (${r.meldungen.map((m) => m.code).join(", ")})` : ""));
  }

  const falscheIban = buildEInvoice(festschreiben({ ...c.doc, firma: { ...firma, bank: { ...firma.bank, iban: "DE02100500000123456789" } }, kunde }, { nummer: "RE-2026-00043" }), "xrechnung-cii").xml;
  const w = await pruefe(falscheIban);
  ok(w.meldungen.some((m) => m.code === "BR-DE-19" && m.level === "warning"), "ungültige IBAN wird als BR-DE-19 gemeldet");

  const kaputt = await pruefe("<Invoice/>");
  ok(kaputt.status === 200 && kaputt.valid === false, "kein gültiges XML → nicht annehmbar");
} finally {
  server.close();
}
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
