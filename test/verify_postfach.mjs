// Belegversand über das eigene Postfach: Aufteilen, Empfänger, DATEV-Weiterleitung eingehender Belege.
// node test/verify_postfach.mjs
import { aufteilen, belegeVersenden, eingangAnDatev, postfachAktiv, belegDateienWaehlen, istDatevAdresse, postfachVerbinden } from "../src/lib/postfach.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const b64 = (n) => "A".repeat(Math.ceil(n / 3) * 4);
const konto = { email: "buchhaltung@firma.de", passwort: "x", host: "smtp.ionos.de", port: 465, sicherheit: "ssl" };

// postfachAktiv
ok(postfachAktiv({ mailKonto: konto }, true), "Postfach aktiv mit Konto in der Desktop-App");
ok(!postfachAktiv({ mailKonto: konto }, false), "im Browser nie aktiv (kein SMTP)");
ok(!postfachAktiv({}, true), "ohne Konto nicht aktiv");

// aufteilen
const files = Array.from({ length: 23 }, (_, i) => ({ filename: `RE-${i}.pdf`, content: b64(1000) }));
ok(aufteilen(files).map((t) => t.length).join(",") === "10,10,3", "höchstens 10 Dateien je Mail");
ok(aufteilen([{ filename: "a.pdf", content: b64(9e6) }, { filename: "b.pdf", content: b64(9e6) }]).length === 2, "höchstens ~15 MB je Mail");

// belegeVersenden
let sent = [];
const fakeSend = async (k, m) => { sent.push(m); };
let r = await belegeVersenden({ konto, empfaenger: ["kanzlei@stb.de", "abc@uploadmail.datev.de", "", "kein-mail"], files: files.slice(0, 12) }, fakeSend);
ok(r.sent === 12 && r.to.length === 2, "an Steuerberater + DATEV, ungültige Adressen ignoriert");
ok(sent.length === 4 && sent.every((m) => m.an.length === 1), "je Empfänger eigene Mails (2 × 2 Teile)");
ok(sent[0].betreff.endsWith("(1/2)"), "Teilnummer im Betreff");

sent = [];
const halbKaputt = async (k, m) => { if (m.an[0].includes("datev")) throw Object.assign(new Error("550 sender not authorized"), {}); sent.push(m); };
r = await belegeVersenden({ konto, empfaenger: ["kanzlei@stb.de", "abc@uploadmail.datev.de"], files: files.slice(0, 1) }, halbKaputt);
ok(r.to.join() === "kanzlei@stb.de" && r.fehler.length === 1 && r.fehler[0].includes("datev"), "DATEV-Fehler blockiert Steuerberater nicht, wird gemeldet");

let threw = "";
try { await belegeVersenden({ konto, empfaenger: [], files }, fakeSend); } catch (e) { threw = e.message; }
ok(/Empfänger/.test(threw), "ohne Empfänger: klare Meldung (Rechnungen.jsx erkennt sie)");

// belegDateienWaehlen
ok(belegDateienWaehlen([{ name: "x_beleg.pdf" }, { name: "x_RE1.pdf" }, { name: "x.eml" }]).map((f) => f.name).join() === "x_RE1.pdf", "echter PDF-Anhang vor Body-PDF");
ok(belegDateienWaehlen([{ name: "x_beleg.pdf" }, { name: "x.eml" }]).map((f) => f.name).join() === "x_beleg.pdf", "sonst Body-PDF, nie .eml");

// eingangAnDatev
const belege = [
  { id: "alt", receivedAt: "2026-11-01T10:00:00Z", subject: "alt", from: "a@x.de" },
  { id: "b1", receivedAt: "2026-12-02T10:00:00Z", subject: "Rechnung 1", from: "lieferant@x.de" },
  { id: "b2", receivedAt: "2026-12-02T11:00:00Z", subject: "Newsletter", from: "n@x.de" },
  { id: "b3", receivedAt: "2026-12-02T12:00:00Z", subject: "Rechnung 3", from: "l@x.de" },
];
const filesBy = { b1: [{ name: "11111111-1111-1111-1111-111111111111_RE1.pdf" }, { name: "b1.eml" }], b2: [{ name: "b2.eml" }], b3: [{ name: "b3_beleg.pdf" }] };
const mailbox = { belege: async () => belege, files: async (id) => filesBy[id] || [], fileBytes: async () => new TextEncoder().encode("%PDF-1.7").buffer };
sent = [];
r = await eingangAnDatev({ konto, datevEmail: "abc@uploadmail.datev.de", since: "2026-12-01T00:00:00Z", sentIds: ["b3"], mailbox }, fakeSend);
ok(r.erledigt.join() === "b1,b2", "nur neue, noch nicht gesendete Belege (alt + b3 übersprungen)");
ok(sent.length === 1 && sent[0].files[0].filename === "RE1.pdf" && sent[0].files[0].content === btoa("%PDF-1.7"), "PDF-Anhang mit sauberem Namen gesendet");
ok(r.gesendet === 1, "Beleg ohne PDF wird als erledigt markiert, aber nicht gesendet");

sent = [];
const anmeldeFehler = async () => { throw Object.assign(new Error("Anmeldung abgelehnt"), { art: "anmeldung" }); };
r = await eingangAnDatev({ konto, datevEmail: "abc@uploadmail.datev.de", since: "2026-12-01T00:00:00Z", mailbox }, anmeldeFehler);
ok(r.erledigt.length === 0 && r.fehler.length === 1, "falsches Passwort: abbrechen, nichts als erledigt markieren");
r = await eingangAnDatev({ konto, datevEmail: "", since: "2026-12-01", mailbox }, fakeSend);
ok(r.erledigt.length === 0, "ohne DATEV-Adresse passiert nichts");

ok(istDatevAdresse("x1y2@uploadmail.datev.de") && !istDatevAdresse("x@datev.de"), "DATEV-Upload-Adresse erkannt");

// Rust-Fehlerobjekt wird zu lesbarer Meldung
threw = null;
try { await postfachVerbinden("a@b.de", "x", null, async () => { throw { art: "anmeldung", text: "Anmeldung abgelehnt." }; }); } catch (e) { threw = e; }
ok(threw?.message === "Anmeldung abgelehnt." && threw.art === "anmeldung", "Rust-Fehler { art, text } → Error mit art");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
