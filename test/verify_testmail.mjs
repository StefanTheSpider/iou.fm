// Test-E-Mails: eigene Adresse, [TEST]-Betreff, Kopfzeile, Vorlagenwahl, gültiges Test-PDF.
import assert from "node:assert/strict";
import { eigeneAdresse, testBetreff, testText, vorlageFuerBeleg, testPdf, testAdressen, mitTestEmpfaenger, ohneTestEmpfaenger } from "../src/lib/kreislauf/testMail.js";
import { warteAufZustellung, statusText } from "../src/lib/kreislauf/mail.js";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("✓", name); };

t("eigene Adresse: Firma vor Postfach, ungültige übersprungen", () => {
  assert.equal(eigeneAdresse({ company: { email: "chef@firma.de" }, mailKonto: { email: "pf@firma.de" } }), "chef@firma.de");
  assert.equal(eigeneAdresse({ company: { email: "kaputt" }, mailKonto: { email: "pf@firma.de" } }), "pf@firma.de");
  assert.equal(eigeneAdresse({}), "");
});
t("Betreff bekommt genau ein [TEST]", () => {
  assert.equal(testBetreff("Rechnung 1"), "[TEST] Rechnung 1");
  assert.equal(testBetreff("[TEST] Rechnung 1"), "[TEST] Rechnung 1");
});
t("Text nennt den echten Empfänger und behält den Inhalt", () => {
  const s = testText("Hallo Welt", "kunde@x.de");
  assert.match(s, /TEST-E-MAIL/); assert.match(s, /kunde@x\.de/); assert.ok(s.endsWith("Hallo Welt"));
});
t("Vorlage je Belegart", () => {
  assert.equal(vorlageFuerBeleg({}, "rechnung").id, "v-rechnung");
  assert.equal(vorlageFuerBeleg({}, "gutschrift").id, "v-gutschrift");
  assert.equal(vorlageFuerBeleg({}, "angebot").id, "v-beleg");
  assert.equal(vorlageFuerBeleg({ mailTemplates: [{ id: "v-rechnung", betreff: "Eigene", text: "x" }] }, "rechnung").betreff, "Eigene");
});
t("Test-PDF hat korrekte xref-Offsets", () => {
  const s = new TextDecoder().decode(testPdf("Testbeleg (1)"));
  assert.ok(s.startsWith("%PDF-1.4"));
  const start = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.ok(s.slice(start).startsWith("xref"));
  const offs = [...s.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj`)));
});
t("Test-Adressen: eigene + gespeicherte, ohne Dubletten", () => {
  let d = { company: { email: "support@firma.de" }, config: {} };
  d = mitTestEmpfaenger(d, "stefan@privat.de");
  d = mitTestEmpfaenger(d, "SUPPORT@firma.de");
  d = mitTestEmpfaenger(d, "kaputt");
  assert.deepEqual(testAdressen(d), ["support@firma.de", "stefan@privat.de"]);
  assert.deepEqual(testAdressen(ohneTestEmpfaenger(d, "stefan@privat.de")), ["support@firma.de"]);
});
const ss = { tenantId: "t1", accessKey: "k" };
const fake = (folge) => { let i = 0; return async () => ({ ok: true, json: async () => ({ status: folge[Math.min(i++, folge.length - 1)] }) }); };
const r1 = await warteAufZustellung(ss, "id1", { fetchImpl: fake(["sent", "delivered"]), sleep: async () => {} });
t("Zustellstatus: wartet bis zugestellt", () => assert.equal(r1.status, "delivered"));
const r2 = await warteAufZustellung(ss, "id1", { fetchImpl: fake(["bounced"]), sleep: async () => {} });
t("Zustellstatus: Bounce wird erkannt", () => { assert.equal(r2.status, "bounced"); assert.match(statusText("bounced"), /abgelehnt/); });
console.log(`\n${n} Tests ok`);
