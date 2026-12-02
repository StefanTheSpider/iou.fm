// Beleg → PDF-Darstellungsmodell (src/lib/kreislauf/pdfModel.js): Pflichtangaben sichtbar,
// Summen identisch mit berechne()/E-Rechnung, Positionstypen, Sprache, Layout-Grenzen.
import { belegZuPdfDaten, layoutFuer, STILE, pdfDateiname } from "../src/lib/kreislauf/pdfModel.js";
import { festschreiben, berechne } from "../src/lib/kreislauf/documents.js";
import { beispielKontext } from "../src/lib/kreislauf/placeholders.js";
import { buildEInvoice } from "../src/lib/einvoice/index.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const c = beispielKontext();
const base = { ...c.doc, firma: c.firma, kunde: c.kunde, texte: { vor: "{Kunde.AnredeFoermlich},", nach: "Bitte zahlen Sie {Betrag.Offen} bis {Zahlung.Faellig}." } };
base.positionen = [...base.positionen, { id: "zs", typ: "zwischensumme" }, { id: "alt", bezeichnung: "Silikonfuge", menge: 1, einheit: "LS", einzelpreisCent: 8000, alternativ: true }];
const doc = festschreiben(base, { nummer: "RE-2026-00042" });
const m = belegZuPdfDaten(doc, { heute: "2026-11-29" });
const info = Object.fromEntries(m.info);
const flat = JSON.stringify(m);

ok(m.titel === "Rechnung" && m.nummer === "RE-2026-00042", "Titel und Nummer");
ok(m.empfaenger.split("\n")[0] === "Dr. Anna Müller" && m.empfaenger.includes("20095 Hamburg"), "Empfänger-Anschrift");
ok(m.absenderzeile === "Muster Bau GmbH · Hauptstr. 1 · 10115 Berlin", "Absenderzeile (Rücksendeangabe)");
ok(info["Rechnungsdatum"] === "29.11.2026", "§14 Nr. 3: Rechnungsdatum");
ok(info["Leistungszeitraum"] === "20.11.2026 – 27.11.2026", "§14 Nr. 6: Leistungszeitraum");
ok(info["USt-IdNr."] === "DE123456789", "§14 Nr. 2: USt-IdNr. im Infoblock (auch bei Briefpapier sichtbar)");
ok(info["Fällig am"] === "13.12.2026", "Fälligkeit");
const s = berechne(doc);
const brutto = m.summen.find((z) => z[2] === true);
const eur = (c) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(c / 100).replace(/\s/g, " ");
ok(brutto && brutto[1].replace(/\s/g, " ") === eur(s.bruttoCent), `Gesamtbetrag = berechne() (${brutto?.[1]})`);
const xml = buildEInvoice(doc, "zugferd-en16931").xml;
ok(xml.includes(`<ram:GrandTotalAmount>${(s.bruttoCent / 100).toFixed(2)}</ram:GrandTotalAmount>`), "PDF-Summe und XML-Summe stammen aus denselben Zahlen");
ok(m.summen.some(([l]) => /^USt\. 19 % auf/.test(l)), "§14 Nr. 8: Steuersatz und Steuerbetrag");
const art = m.positionen.filter((p) => p.typ === "artikel");
ok(art.length === 3 && art[0].nr === "1" && art[1].nr === "2", "Positionsnummern laufen nur über Artikel");
ok(m.positionen.filter((p) => p.typ === "titel").length === 2, "Titelzeilen");
ok(art[0].einheit === "m²" && art[0].menge === "12,5" && art[0].einzel.includes("39,90"), "Menge, Einheit, Einzelpreis deutsch formatiert");
const zs = m.positionen.find((p) => p.typ === "zwischensumme");
ok(zs && zs.gesamt.includes("938,75"), `Zwischensumme (${zs?.gesamt})`);
ok(art[2].hinweis === "Alternativposition" && art[2].gesamt.includes("80,00"), "Alternativposition gekennzeichnet, nicht in Summe");
ok(m.textVor === "Sehr geehrte Frau Dr. Müller," && /bis 13\.12\.2026/.test(m.textNach), "Platzhalter in Texten ersetzt");
ok(m.hinweise.some((h) => h.includes("§ 35a")), "§ 35a-Hinweis für Privatkunden");
ok(!m.hinweise.some((h) => h.startsWith("Zahlbar bis")) || !/Zahlung\.Faellig/.test(base.texte.nach), "kein doppelter Zahlungshinweis, wenn der Text die Fälligkeit nennt");
ok(m.fuss.length === 4 && m.fuss[2].some((x) => x.startsWith("IBAN")), "Fußzeile mit Bankverbindung");
ok(!flat.includes("undefined") && !flat.includes("NaN"), "keine undefined/NaN im Modell");

// Grundstück B2C → Aufbewahrungshinweis
const g = belegZuPdfDaten(festschreiben({ ...base, grundstuecksleistung: true }, { nummer: "RE-1" }));
ok(g.hinweise.some((h) => h.includes("§ 14b")), "§ 14 Nr. 9: Aufbewahrungshinweis bei Grundstücksleistung an Privat");
// Reverse Charge → Pflichthinweis
const rc = { ...base, kunde: { ...c.kunde, typ: "B2B", firma: "Bau AG", ustId: "DE999999999" }, positionen: base.positionen.map((p) => (p.typ ? p : { ...p, steuerfall: "AE", istLohn: false })) };
const rm = belegZuPdfDaten(festschreiben(rc, { nummer: "RE-2" }));
ok(rm.hinweise.some((h) => h.includes("§ 13b")), "Reverse Charge: Hinweis § 13b");
ok(Object.fromEntries(rm.info)["Ihre USt-IdNr."] === "DE999999999", "Reverse Charge: USt-IdNr. des Kunden");
// Angebot (Entwurf, nicht festgeschrieben)
const a = belegZuPdfDaten({ ...base, art: "angebot", nummer: "" }, { heute: "2026-11-29" });
ok(a.titel === "Angebot" && Object.fromEntries(a.info)["Angebotsdatum"] === "29.11.2026", "Angebot ohne Nummer");
// Englisch
const en = belegZuPdfDaten(doc, { sprache: "en" });
ok(en.titel === "Invoice" && en.labels.einzel === "Unit price" && en.summen.some(([l]) => l.startsWith("VAT 19 %")), "englische Ausgabe");
// Layout
ok(Object.keys(STILE).length === 6, "6 Vorlagen");
const l = layoutFuer({ stil: "kompakt", primary: "javascript:alert(1)", schriftgroesse: 99, randLinks: -5 });
ok(l.primary === "#1f4e79" && l.schriftgroesse === 14 && l.randLinks === 10 && l.tabelle === "linien", "Layoutwerte werden geprüft und begrenzt");
ok(layoutFuer({ stil: "gibtsnicht" }).stil === "klassisch", "unbekannte Vorlage → klassisch");
ok(belegZuPdfDaten(doc, { layout: { fusszeile: false } }).fuss.length === 0, "Fußzeile abschaltbar");
ok(pdfDateiname({ art: "rechnung", nummer: "RE/2026:1" }) === "Rechnung RE-2026-1.pdf", "Dateiname ohne verbotene Zeichen");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
