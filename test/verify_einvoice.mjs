// E-Rechnung: Erzeugen (XRechnung CII/UBL, ZUGFeRD EN 16931), Zurücklesen aller EN-16931-
// Felder, Vollprüfung (Rechenregeln BR-CO, Steuerkategorien, BR-DE) und Manipulationen.
// Die XSD-Gültigkeit der CII-Ausgabe wurde zusätzlich mit dem offiziellen D16B-Schema geprüft;
// die Schematron-Prüfung übernimmt der KoSIT-Dienst (validator/).
import { buildEInvoice, pruefeEInvoice, FORMATE, amt } from "../src/lib/einvoice/index.js";
import { parseEInvoice, parseSkonto } from "../src/lib/einvoice/parse.js";
import { parseXml } from "../src/lib/einvoice/xml.js";
import { validateParsedEInvoice } from "../src/lib/einvoiceValidate.js";
import { stornieren, festschreiben } from "../src/lib/kreislauf/documents.js";
import * as fx from "./fixtures/kreislauf/belege.mjs";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const re = fx.rechnung();
const beh = fx.rechnung({ kunde: fx.kundeBehoerde, nummer: "RE-2026-00043", leistungBis: "" });
const rc = fx.rechnung({ nummer: "RE-2026-00044", rabattProzent: 0, positionen: [{ id: "x", bezeichnung: "Trockenbau", menge: 1, einheit: "LS", einzelpreisCent: 500000, steuerfall: "AE" }] });
const st = festschreiben(stornieren(re, { datum: "2026-12-01" }), { nummer: "RE-2026-00045", now: 1 });
const ku = fx.rechnung({ nummer: "RE-2026-00046", rabattProzent: 0, firma: { ...fx.firma, kleinunternehmer: true, ustId: "" }, positionen: [{ id: "k", bezeichnung: "Beratung", menge: 2, einheit: "HUR", einzelpreisCent: 8000, steuerfall: "KU" }] });
const gs = festschreiben({ ...re, id: "g", art: "gutschrift", lockedAt: undefined, status: "entwurf", vorgaengerIds: ["doc-1"], bezugNummer: "RE-2026-00042" }, { nummer: "GS-2026-0001", now: 2 });

for (const [label, d] of [["Rechnung", re], ["Behörde", beh], ["§ 13b", rc], ["Storno", st], ["Kleinunternehmer", ku], ["Gutschrift", gs]]) {
  for (const f of Object.keys(FORMATE)) {
    const { xml } = buildEInvoice(d, f);
    let p, v;
    try { p = parseEInvoice(xml); v = validateParsedEInvoice(p); } catch (e) { ok(false, `${label} ${f}: ${e.message}`); continue; }
    ok(v.ok, `${label} als ${f}: Rückprüfung EN 16931 grün` + (v.ok ? "" : " – " + v.errors.join(" | ")));
    const s = d.summen;
    ok(p.totals.grandCent === s.bruttoCent && p.totals.dueCent === s.offenCent && p.invoiceNumber === d.nummer, `${label} ${f}: Brutto/Zahlbetrag/Nummer identisch mit Beleg`);
  }
}

// Felder im Detail (CII)
let p = parseEInvoice(buildEInvoice(re, "xrechnung-cii").xml);
ok(p.profile === "xrechnung" && p.syntax === "cii" && p.typeCode === "380", "Profil XRechnung, Typ 380");
ok(p.seller.vatId === "DE123456789" && p.seller.taxNo === "12/345/67890" && p.seller.email && p.seller.phone, "Verkäufer: USt-IdNr., StNr., Kontakt");
ok(p.buyer.name === "Kunde AG" && p.buyer.vatId === "DE987654321" && p.buyer.endpoint === "einkauf@kunde.example", "Käufer inkl. elektronischer Adresse");
ok(p.lines.length === 3 && p.lines[0].unit === "MTK" && p.lines[0].quantity === 12.5 && p.lines[0].description.includes("& anthrazit <matt>"), "Positionen inkl. Sonderzeichen");
ok(p.taxes.length === 2 && p.taxes[0].rate === 19 && p.taxes[1].rate === 7, "Steueraufschlüsselung 19 % / 7 %");
ok(p.allowances.length === 2 && p.totals.allowanceCent === re.summen.rabattCent, "Belegrabatt je Steuersatz");
ok(p.payment.iban === "DE02120300000000202051" && p.payment.meansCode === "58" && p.payment.dueDate === "2026-12-13", "Zahlung: IBAN, SEPA, Fälligkeit");
ok(p.payment.skonto[0]?.tage === 7 && p.payment.skonto[0]?.prozent === 2, "Skonto im KoSIT-Format");
ok(p.period.from === "2026-11-20" && p.period.to === "2026-11-27", "Leistungszeitraum");
p = parseEInvoice(buildEInvoice(beh, "xrechnung-ubl").xml);
ok(p.buyerReference === "04011000-12345-34" && p.deliveryDate === "2026-11-20", "UBL: Leitweg-ID + Leistungsdatum");
p = parseEInvoice(buildEInvoice(rc, "xrechnung-ubl").xml);
ok(p.taxes[0].category === "AE" && p.taxes[0].exemptionCode === "VATEX-EU-AE" && p.totals.taxCent === 0, "§ 13b: Kategorie AE + VATEX-Code");
p = parseEInvoice(buildEInvoice(gs, "xrechnung-ubl").xml);
ok(p.typeCode === "381" && p.precedingInvoice === "RE-2026-00042", "Gutschrift als UBL-CreditNote mit Bezug");
p = parseEInvoice(buildEInvoice(st, "xrechnung-cii").xml);
ok(p.typeCode === "384" && p.totals.grandCent === -re.summen.bruttoCent && p.precedingInvoice === "RE-2026-00042", "Storno: Typ 384, negativ, Bezug");

// Manipulationen werden erkannt
const xml = buildEInvoice(re, "xrechnung-cii").xml;
let v = validateParsedEInvoice(parseEInvoice(xml.replace("<ram:GrandTotalAmount>1089.34", "<ram:GrandTotalAmount>1189.34")));
ok(!v.ok && v.errors.some((e) => e.startsWith("BR-CO-15")), "falsches Brutto → BR-CO-15");
v = validateParsedEInvoice(parseEInvoice(xml.replace("<ram:LineTotalAmount>498.75", "<ram:LineTotalAmount>398.75")));
ok(!v.ok && v.errors.some((e) => e.startsWith("BR-CO-10")), "Positionssumme passt nicht → BR-CO-10");
v = validateParsedEInvoice(parseEInvoice(xml.replace("<ram:CalculatedAmount>168.96", "<ram:CalculatedAmount>160.00")));
ok(!v.ok && v.errors.some((e) => e.startsWith("BR-S-09")), "falsche Steuer → BR-S-09");
v = validateParsedEInvoice(parseEInvoice(xml.replace(/<ram:BuyerReference>.*?<\/ram:BuyerReference>/, "")));
ok(!v.ok && v.errors.some((e) => e.startsWith("BR-DE-15")), "fehlende Leitweg-ID/Käuferreferenz → BR-DE-15");
v = validateParsedEInvoice(parseEInvoice(xml.replace("urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0", "urn:factur-x.eu:1p0:minimum")));
ok(!v.ok && v.errors.some((e) => e.startsWith("PROFIL")), "Profil MINIMUM wird als keine E-Rechnung abgelehnt");

// Vorabprüfung vor dem Erzeugen
ok(!pruefeEInvoice({ ...re, firma: { ...fx.firma, telefon: "" } }, "xrechnung-cii").ok, "XRechnung ohne Telefon (BR-DE-6) wird nicht erzeugt");
ok(pruefeEInvoice({ ...re, firma: { ...fx.firma, telefon: "" } }, "zugferd-en16931").ok, "ZUGFeRD braucht kein Telefon");
ok(!pruefeEInvoice({ ...re, lockedAt: undefined }).ok, "Entwurf kann keine E-Rechnung werden");
ok(!pruefeEInvoice(re, "basicwl").ok, "BASIC-WL wird nie ausgegeben");
let threw = false; try { buildEInvoice({ ...re, kunde: { ...fx.kundeB2B, email: "" } }, "xrechnung-ubl"); } catch { threw = true; }
ok(threw, "fehlende E-Mail des Kunden blockiert XRechnung");
ok(amt(-12345) === "-123.45" && amt(5) === "0.05", "Betragsformat");

// XML-Parser: Sicherheit
let e1 = ""; try { parseXml('<!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>'); } catch (e) { e1 = e.message; }
ok(/DTD/.test(e1), "DOCTYPE/Entities werden abgelehnt (XXE-Schutz)");
let e2 = ""; try { parseXml("<a><b></a>"); } catch (e) { e2 = e.message; }
ok(/passt nicht/.test(e2), "kaputtes XML wird erkannt");
ok(parseXml("<a x='1'>&#x20AC;<![CDATA[<b>]]></a>").text === "€<b>", "Entities + CDATA");
ok(parseSkonto("#SKONTO#TAGE=14#PROZENT=3.00#\n#SKONTO#TAGE=30#PROZENT=1.50#").length === 2, "mehrere Skontostufen");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
