// Mahnwesen: wer wird wann gemahnt, Gebühren, Verzugszinsen, Fristen, Mahnschreiben.
import { mahnUebersicht, mahnungErstellen, verzugszinsenCent, mahnungZuPdfDaten, mahnwesenConfig, mahnDateiname } from "../src/lib/kreislauf/mahnung.js";
import { festschreiben } from "../src/lib/kreislauf/documents.js";
import { beispielKontext, validateTemplate } from "../src/lib/kreislauf/placeholders.js";
import { mergeDocument } from "../src/lib/kreislauf/merge.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const c = beispielKontext();
const rechnung = (id, datum, extra = {}) => ({ ...festschreiben({ ...c.doc, id, datum, firma: c.firma, kunde: c.kunde, ...extra }, { nummer: `RE-${id}` }), id });
const r1 = rechnung("1", "2026-10-01");                  // fällig 15.10.
const r2 = rechnung("2", "2026-11-25");                  // fällig 09.12. (noch nicht fällig)
const r3 = { ...rechnung("3", "2026-09-01"), status: "storniert" };
const r4 = rechnung("4", "2026-09-01");                  // per Abgleich voll bezahlt
const ang = { ...rechnung("5", "2026-09-01"), art: "angebot" };
const matches = [{ zuordnungen: [{ postenId: "4", betragCent: r4.summen.offenCent }] }];
const docs = [r1, r2, r3, r4, ang];
const heute = "2026-11-29";

let u = mahnUebersicht(docs, matches, {}, heute);
ok(u.length === 2 && u.map((e) => e.doc.id).sort().join() === "1,2", "nur offene, festgeschriebene, nicht stornierte Rechnungen");
const e1 = u.find((e) => e.doc.id === "1");
ok(e1.faellig === "2026-10-15" && e1.tageUeberfaellig === 45, "Fälligkeit und Tage überfällig");
ok(e1.mahnbar && e1.naechste.stufe === 0 && e1.naechste.name === "Zahlungserinnerung", "zuerst Zahlungserinnerung");
ok(!u.find((e) => e.doc.id === "2").mahnbar, "noch nicht fällige Rechnung ist nicht mahnbar");

const m0 = mahnungErstellen(e1, {}, { heute, now: 1 });
ok(m0.stufe === 0 && m0.gebuehrCent === 0 && m0.frist === "2026-12-06" && m0.summeCent === e1.offenCent, "Erinnerung: keine Gebühr, Frist +7 Tage");

// nach Erinnerung: 1. Mahnung erst nach Ablauf der Frist
const r1b = { ...r1, mahnungen: [m0] };
u = mahnUebersicht([r1b], [], {}, heute);
ok(!u[0].mahnbar && u[0].mahnbarAb === "2026-12-07", "nächste Stufe erst nach Ablauf der Frist");
let fehler = ""; try { mahnungErstellen(u[0], {}, { heute }); } catch (e) { fehler = e.message; }
ok(/erst ab 07\.12\.2026/.test(fehler), "zu frühe Mahnung wird abgelehnt");
u = mahnUebersicht([r1b], [], {}, "2026-12-07");
const m1 = mahnungErstellen(u[0], {}, { heute: "2026-12-07" });
ok(m1.stufe === 1 && m1.name === "1. Mahnung" && m1.gebuehrCent === 500 && m1.summeCent === e1.offenCent + 500, "1. Mahnung mit 5 € Gebühr");
const r1c = { ...r1, mahnungen: [m0, m1] };
const m2 = mahnungErstellen(mahnUebersicht([r1c], [], {}, "2026-12-20")[0], {}, { heute: "2026-12-20" });
ok(m2.stufe === 2 && m2.fruehereGebuehrenCent === 500 && m2.summeCent === e1.offenCent + 500 + 1000, "2. Mahnung rechnet frühere Gebühren mit");
const ende = mahnUebersicht([{ ...r1, mahnungen: [m0, m1, m2] }], [], {}, "2027-02-01")[0];
ok(!ende.naechste && !ende.mahnbar, "nach der letzten Stufe keine weitere Mahnung");

// Teilzahlung: gemahnt wird nur der Rest
const teil = mahnUebersicht([r1], [{ zuordnungen: [{ postenId: "1", betragCent: 10000 }] }], {}, heute)[0];
ok(teil.offenCent === r1.summen.offenCent - 10000, "Teilzahlung: Mahnung nur über den Restbetrag");

// Verzugszinsen § 288 BGB
ok(verzugszinsenCent(100000, "2026-01-01", "2027-01-01", { basiszinssatz: "1,27", b2b: true }) === 10270, "B2B: Basiszins + 9 Punkte, taggenau");
ok(verzugszinsenCent(100000, "2026-01-01", "2026-07-02", { basiszinssatz: "1,27", b2b: false }) === 3126, "B2C: Basiszins + 5 Punkte");
ok(verzugszinsenCent(100000, "2026-01-01", "2026-01-01", { basiszinssatz: "1,27", b2b: true }) === 0, "keine Zinsen am Fälligkeitstag");
const company = { mahnwesen: { verzugszinsen: true, basiszinssatz: "1,27", pauschale40: true } };
const b2b = { ...e1, doc: { ...e1.doc, kunde: { ...c.kunde, typ: "B2B", firma: "Bau AG" } } };
const mz = mahnungErstellen(b2b, company, { heute });
ok(mz.zinsenCent > 0 && mz.pauschaleCent === 4000, "Zinsen und 40-€-Pauschale bei Firmenkunden");
ok(mahnungErstellen(e1, company, { heute }).pauschaleCent === 0, "keine Pauschale bei Privatkunden");
const mzFolge = mahnungErstellen(mahnUebersicht([{ ...b2b.doc, mahnungen: [mz] }], [], company, "2026-12-07")[0], company, { heute: "2026-12-07" });
ok(mzFolge.pauschaleCent === 0 && mzFolge.fruehereGebuehrenCent === 4000 && mzFolge.summeCent >= mzFolge.offenCent + 4000 + 500, "Pauschale nur einmal, bleibt aber in der Forderung");
ok(mahnungErstellen(e1, { mahnwesen: { verzugszinsen: true, basiszinssatz: "" } }, { heute }).zinsenCent === 0, "ohne eingetragenen Basiszinssatz keine Zinsen (nicht raten)");

// Texte und Mahnschreiben
ok(mahnwesenConfig({}).stufen.every((s) => validateTemplate(s.text).ok && validateTemplate(s.betreff).ok), "Standardtexte haben nur gültige Platzhalter");
const pdf = mahnungZuPdfDaten(r1b, m1, { heute: "2026-12-07" });
const info = Object.fromEntries(pdf.info);
ok(pdf.titel === "1. Mahnung" && info["Rechnung"] === "RE-1" && info["Neue Frist"] === "14.12.2026", "Mahnschreiben: Titel, Bezug, neue Frist");
ok(pdf.betreff === "1. Mahnung zu Rechnung RE-1", "Betreff mit Platzhaltern");
ok(pdf.textVor.startsWith("Sehr geehrte Frau Dr. Müller,") && pdf.textVor.includes("14.12.2026"), "Text mit Anrede und Frist");
ok(pdf.positionen.length === 2 && pdf.positionen[1].bez === "Mahngebühr 1. Mahnung", "Positionen: Rechnung + Gebühr");
ok(pdf.summen[0][0] === "Gesamtforderung" && pdf.hinweise[0].includes("nicht der Umsatzsteuer"), "Gesamtforderung + Hinweis keine USt auf Gebühren");
ok(pdf.layout.spalten.menge === false && pdf.layout.spalten.gesamt === true, "Tabelle nur mit Betrag");
ok(!JSON.stringify(pdf).includes("undefined"), "keine undefined im Modell");
ok(mahnDateiname(r1, m1) === "1. Mahnung RE-1 2026-12-07.pdf", "Dateiname");

// Sync: Versandvermerk geht nicht verloren, Mahnungen beider Geräte bleiben erhalten
const geraetA = { ...r1, mahnungen: [m0], updatedAt: 10 };
const geraetB = { ...r1, mahnungen: [{ ...m0, versand: { am: "2026-11-29", an: "x@y.de" }, updatedAt: 11 }, m1], updatedAt: 11 };
const merged = mergeDocument(geraetA, geraetB);
ok(merged.mahnungen.length === 2 && merged.mahnungen[0].versand?.an === "x@y.de", "Sync: Mahnungen vereinigt, Versandvermerk bleibt");
ok(mergeDocument(geraetB, geraetA).mahnungen[0].versand?.an === "x@y.de", "Sync: Reihenfolge egal");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
