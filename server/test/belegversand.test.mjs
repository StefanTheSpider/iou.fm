// Tests: Belegversand vom Server über das Kunden-Postfach (an Steuerberater + DATEV) bzw. Resend-Fallback.
const V = await import("../belegversand.mjs");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };
const t = { tenantId: "t1", inbox: { belegEmail: "kanzlei@example.de", datevEmail: "abc@uploadmail.datev.de" } };
const konto = { email: "support@firma.de", host: "smtp.example.de", port: 465, passwort: "x" };
const pdf = { filename: "R1.pdf", content: Buffer.from("%PDF-1.4 test").toString("base64") };

// Mit Postfach: an beide, Absender = Postfach
const gesendet = [];
let r = await V.versendeBelege({}, t, { files: [pdf], betreff: "B" }, { konto, sendeSmtp: async (k, m) => { gesendet.push({ von: k.email, an: m.an[0], n: m.anhaenge.length }); } });
ok(r.ok && r.weg === "postfach", "über Postfach gesendet");
ok(gesendet.length === 2 && gesendet.every((g) => g.von === "support@firma.de"), "beide Mails vom Kunden-Postfach");
ok(gesendet.some((g) => g.an === "abc@uploadmail.datev.de") && gesendet.some((g) => g.an === "kanzlei@example.de"), "Steuerberater und DATEV erhalten den Beleg");
ok(gesendet[0].n === 1 && r.sent === 1, "Anhang dabei");

// Ohne Steuerberater, nur DATEV
r = await V.versendeBelege({}, { tenantId: "t1", inbox: { datevEmail: "abc@uploadmail.datev.de" } }, { files: [pdf] }, { konto, sendeSmtp: async () => {} });
ok(r.ok && r.to.length === 1 && r.to[0] === "abc@uploadmail.datev.de", "nur DATEV, wenn kein Steuerberater eingetragen");

// Ohne Postfach: Resend nur an Steuerberater (DATEV würde Resend ablehnen)
let resendAn = null;
r = await V.versendeBelege({}, t, { files: [pdf] }, { konto: null, resend: async (to) => { resendAn = to; } });
ok(r.ok && r.weg === "iou" && resendAn.length === 1 && resendAn[0] === "kanzlei@example.de", "ohne Postfach: Resend, nur Steuerberater");

// Ohne Postfach und ohne Steuerberater → kein Empfänger
r = await V.versendeBelege({}, { tenantId: "t1", inbox: { datevEmail: "abc@uploadmail.datev.de" } }, { files: [pdf] }, { konto: null, resend: async () => {} });
ok(!r.ok && r.keinEmpfaenger, "kein Empfänger erkannt");

// Fehler eines Empfängers stoppt den anderen nicht
r = await V.versendeBelege({}, t, { files: [pdf] }, { konto, sendeSmtp: async (k, m) => { if (m.an[0].includes("datev")) throw Object.assign(new Error("Absender nicht freigegeben"), { art: "versand" }); } });
ok(r.ok && r.to.length === 1 && r.fehler.length === 1 && /freigegeben/.test(r.fehler[0]), "Teil-Fehler wird gemeldet, Rest geht raus");

// Aufteilen nach Anzahl
const viele = Array.from({ length: 23 }, (_, i) => ({ filename: `R${i}.pdf`, content: "QQ==" }));
ok(V.aufteilen(viele).length === 3, "23 Dateien → 3 Mails (max. 10 je Mail)");

console.log(`belegversand: ${pass} ok, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
