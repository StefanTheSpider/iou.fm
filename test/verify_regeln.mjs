// Wenn-Dann-Regeln und Shopify-Übernahme: Bestellung → Kunde → Rechnung, Bedingungen,
// Warten, Probelauf, Rezepte, Zeitpläne.
import { bestellungAusShopify, kundeAusBestellung, rechnungAusBestellung, gutschriftAusErstattung, nettoFuerBrutto, beispielBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";
import { pruefeBedingungen, plane, fortsetzen, probelauf, regelSatz, validiereRegel, REZEPTE, STANDARD_VORLAGEN, regelAusRezept, zeitplanFaellig, formatFuerKunde, ausloeserPasst, BEDINGUNGEN } from "../src/lib/kreislauf/regeln.js";
import { berechne, festschreiben } from "../src/lib/kreislauf/documents.js";
import { renderTemplate, validateTemplate } from "../src/lib/kreislauf/placeholders.js";
import { buildEInvoice, pruefeEInvoice } from "../src/lib/einvoice/index.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const firma = { name: "Falcon Merch GmbH", strasse: "Hafenstr. 1", plz: "20457", ort: "Hamburg", land: "DE", ustId: "DE123456789", steuernummer: "12/345/67890", email: "info@falcon.example", telefon: "040 123456", bank: { iban: "DE02120300000000202051", bic: "BYLADEM1001", name: "Bank" } };

// --- Netto so, dass Netto + Steuer = Brutto -----------------------------------------
let unerreichbar = 0, schlecht = 0;
for (let g = 1; g <= 20000; g++) for (const r of [19, 7, 20]) { const n = nettoFuerBrutto(g, r); const d = n + Math.round(n * r / 100 + 1e-9) - g; if (d) unerreichbar++; if (Math.abs(d) > 1) schlecht++; }
ok(schlecht === 0, `nettoFuerBrutto: höchstens 1 Cent daneben (${unerreichbar} Beträge brauchen einen Rundungsbetrag)`);

// --- Beispielbestellung → Rechnung --------------------------------------------------
const b = beispielBestellung();
ok(b.nummer === "1001" && b.positionen.length === 1 && b.versand.length === 1, "Bestellung normalisiert (Nummer, Position, Versand)");
ok(b.positionen[0].titel === "Tour-Shirt – M / Schwarz" && b.positionen[0].steuersatz === 19, "Variantentitel und Steuersatz übernommen");
const { kunde, neu } = kundeAusBestellung(b, []);
ok(neu && kunde.email === "kundin@example.com" && kunde.ort === "Berlin" && kunde.typ === "B2C", "neuer Privatkunde aus Rechnungsadresse");
ok(kundeAusBestellung(b, [{ id: "k1", email: "KUNDIN@example.com" }]).kunde.id === "k1", "vorhandener Kunde per E-Mail gefunden (Groß/klein egal)");
ok(kundeAusBestellung(b, [{ id: "k2", shopifyId: "77" }, { id: "k1", email: "kundin@example.com" }]).kunde.id === "k2", "Shopify-Kunden-ID hat Vorrang");

const { doc, warnungen, abweichungCent } = rechnungAusBestellung(b, { firma, kunde, datum: "2026-11-30" });
const s = berechne(doc);
ok(abweichungCent === 0 && s.bruttoCent === 5489, `Rechnung auf den Cent gleich Shopify (${s.bruttoCent} = 5489)`);
ok(s.offenCent === 0, "bezahlte Bestellung: nichts mehr offen");
ok(doc.positionen.length === 2 && doc.positionen[0].menge === 2 && doc.positionen[1].bezeichnung === "DHL Paket", "Positionen mit Menge + Versand als Position");
ok(!warnungen.length, "keine Warnungen bei sauberer Bestellung");
const fest = festschreiben(doc, { nummer: "RE-2026-00001" });
ok(fest.status === "festgeschrieben", "Rechnung lässt sich festschreiben (Pflichtangaben vollständig)");
const pr = pruefeEInvoice(fest, "zugferd-en16931");
ok(!pr.errors?.length, "E-Rechnungs-Prüfung ohne Fehler" + (pr.errors?.length ? ": " + pr.errors.join("; ") : ""));
const xml = buildEInvoice(fest, "zugferd-en16931").xml;
ok(/54\.89/.test(xml) && /RE-2026-00001/.test(xml), "ZUGFeRD-XML enthält Nummer und Brutto 54.89");

// --- Mehrere Steuersätze, Rabatt, OSS (AT 20 %), netto-Shop --------------------------
const roh = (over) => ({
  id: "gid://shopify/Order/2002", name: "#2002", email: "x@y.at", createdAt: "2026-11-30T10:00:00Z", displayFinancialStatus: "PENDING", currencyCode: "EUR", taxesIncluded: true,
  totalPriceSet: { shopMoney: { amount: "0" } }, totalOutstandingSet: { shopMoney: { amount: "0" } },
  billingAddress: { firstName: "Max", lastName: "Wien", address1: "Ring 1", zip: "1010", city: "Wien", countryCodeV2: "AT" },
  lineItems: { edges: [] }, shippingLines: { edges: [] }, ...over,
});
const li = (id, total, rate, qty = 1, rabatt = 0) => ({ node: { id: "gid://shopify/LineItem/" + id, title: "Artikel " + id, sku: "SKU" + id, quantity: qty, originalTotalSet: { shopMoney: { amount: String(total) } }, discountAllocations: rabatt ? [{ allocatedAmountSet: { shopMoney: { amount: String(rabatt) } } }] : [], taxLines: rate == null ? [] : [{ rate }] } });
const b2 = bestellungAusShopify(roh({ totalPriceSet: { shopMoney: { amount: "57.47" } }, totalOutstandingSet: { shopMoney: { amount: "57.47" } },
  lineItems: { edges: [li(1, 29.99, 0.2, 1), li(2, 19.99, 0.2, 3, 2.50), li(3, 9.99, 0.1, 1)] } }));
const k2 = kundeAusBestellung(b2, []).kunde;
const r2 = rechnungAusBestellung(b2, { firma, kunde: k2, datum: "2026-11-30" });
const s2 = berechne(r2.doc);
ok(r2.abweichungCent === 0 && s2.bruttoCent === 5747, `zwei Steuersätze + Rabatt: Summe exakt (${s2.bruttoCent} = 5747)`);
ok(s2.steuern.map((x) => x.rate).join() === "20,10", "OSS: österreichische Sätze 20 % und 10 % übernommen");
ok(r2.doc.positionen[1].langtext.includes("2,50"), "Rabatt steht im Langtext");
ok(s2.offenCent === 5747, "offene Bestellung: voller Betrag offen");
const xml2 = buildEInvoice(festschreiben(r2.doc, { nummer: "RE-2" }), "xrechnung-cii").xml;
ok(/<ram:RateApplicablePercent>20<\/ram:RateApplicablePercent>|>20\.00</.test(xml2), "XRechnung mit 20 % Steuersatz");

// Brutto, das mit einem Steuersatz nicht exakt erreichbar ist → Rundungsbetrag (BT-114).
let gNicht = 100; while (nettoFuerBrutto(gNicht, 19) + Math.round(nettoFuerBrutto(gNicht, 19) * 0.19) === gNicht) gNicht++;
const bR = bestellungAusShopify(roh({ displayFinancialStatus: "PAID", billingAddress: { lastName: "R", address1: "Domplatz 1", zip: "50667", city: "Köln", countryCodeV2: "DE" }, totalPriceSet: { shopMoney: { amount: (gNicht / 100).toFixed(2) } }, totalOutstandingSet: { shopMoney: { amount: "0" } }, lineItems: { edges: [li(7, gNicht / 100, 0.19)] } }));
const rR = rechnungAusBestellung(bR, { firma, kunde: kundeAusBestellung(bR, []).kunde });
const sR = berechne(rR.doc);
ok(rR.abweichungCent === 0 && Math.abs(rR.doc.rundungCent) === 1 && sR.bruttoCent + sR.rundungCent === gNicht && sR.offenCent === 0, `${(gNicht / 100).toFixed(2)} €: Rundung ${rR.doc.rundungCent} Cent, Zahlbetrag passt, nichts offen`);
const xR = buildEInvoice(festschreiben(rR.doc, { nummer: "RE-R" }), "xrechnung-cii").xml;
ok(/<ram:RoundingAmount>-?0\.01<\/ram:RoundingAmount>/.test(xR) && /<ram:DuePayableAmount>0\.00</.test(xR), "XRechnung enthält Rundungsbetrag und Zahlbetrag 0,00");
const xU = buildEInvoice(festschreiben(rR.doc, { nummer: "RE-R" }), "xrechnung-ubl").xml;
ok(/<cbc:PayableRoundingAmount[^>]*>-?0\.01</.test(xU), "UBL enthält PayableRoundingAmount");

// Netto-Shop (taxesIncluded=false): Preise bleiben netto.
const b3 = bestellungAusShopify(roh({ taxesIncluded: false, totalPriceSet: { shopMoney: { amount: "11.90" } }, lineItems: { edges: [li(9, 10.0, 0.19)] } }));
const r3 = rechnungAusBestellung(b3, { firma, kunde: kundeAusBestellung(b3, []).kunde });
ok(berechne(r3.doc).nettoCent === 1000, "Netto-Shop: 10,00 € netto bleibt 10,00 €");

// Drittland ohne Steuer → Ausfuhr, fehlender Satz → Warnung.
const b4 = bestellungAusShopify(roh({ billingAddress: { lastName: "Smith", city: "Zürich", countryCodeV2: "CH" }, totalPriceSet: { shopMoney: { amount: "20.00" } }, lineItems: { edges: [li(4, 20, 0)] } }));
ok(rechnungAusBestellung(b4, { firma, kunde: kundeAusBestellung(b4, []).kunde }).doc.positionen[0].steuerfall === "G", "Schweiz mit 0 % → steuerfreie Ausfuhr");
const b5 = bestellungAusShopify(roh({ billingAddress: { lastName: "X", city: "Berlin", countryCodeV2: "DE" }, totalPriceSet: { shopMoney: { amount: "11.90" } }, lineItems: { edges: [li(5, 11.9, null)] } }));
ok(rechnungAusBestellung(b5, { firma, kunde: kundeAusBestellung(b5, []).kunde }).warnungen.some((w) => w.includes("keinen Steuersatz")), "fehlender Steuersatz wird gemeldet");
ok(rechnungAusBestellung(b5, { firma: { ...firma, kleinunternehmer: true }, kunde: kundeAusBestellung(b5, []).kunde }).doc.positionen[0].steuerfall === "KU", "Kleinunternehmer: keine Steuer");

// Erstattung → Gutschrift
const erst = { id: "55", summeCent: 2495 + 499, positionen: [{ positionId: "1", menge: 1, nettoCent: 2097, steuerCent: 398 }] };
const gs = gutschriftAusErstattung(b, erst, fest);
const sg = berechne(gs);
ok(gs.art === "gutschrift" && gs.bezugNummer === "RE-2026-00001", "Gutschrift verweist auf Rechnung");
ok(Math.abs(sg.bruttoCent + 2994) <= 1, `Gutschrift-Summe = erstatteter Betrag (${sg.bruttoCent})`);

// --- Platzhalter für Bestellungen ------------------------------------------------
const txt = renderTemplate("Bestellung {Bestellung.Nummer} vom {Bestellung.Datum} über {Bestellung.Zahlart} ({Bestellung.Shop})", { doc: fest, kunde, firma });
ok(txt === "Bestellung 1001 vom 30.11.2026 über PayPal (beispiel.myshopify.com)", "Bestell-Platzhalter: " + txt);
for (const v of STANDARD_VORLAGEN) {
  const f = [...validateTemplate(v.betreff, "email").errors || [], ...validateTemplate(v.text, "email").errors || []];
  ok(!f.length, `Vorlage „${v.name}“ hat gültige Platzhalter` + (f.length ? ": " + JSON.stringify(f) : ""));
}
const vortext = renderTemplate(fest.texte.nach, { doc: fest, kunde, firma });
ok(vortext.includes("bereits über PayPal bezahlt"), "Schlusstext erkennt bezahlte Bestellung: " + vortext);

// --- Bedingungen -------------------------------------------------------------------
const ctx = { bestellung: b, kunde, jetzt: new Date("2026-12-02T10:00:00Z") };
const p = (liste, modus = "alle") => pruefeBedingungen({ modus, liste }, ctx);
ok(p([{ feld: "zahlstatus", op: "istEinesVon", wert: "paid" }]).ok, "Zahlstatus bezahlt");
ok(!p([{ feld: "summe", op: "min", wert: 10000 }]).ok, "Summe mindestens 100 € greift nicht bei 54,89 €");
ok(p([{ feld: "summe", op: "min", wert: 10000 }, { feld: "tags", op: "enthaelt", wert: "merch" }], "eine").ok, "ODER: eine passt (Tag, Groß/klein egal)");
ok(p([{ feld: "liefergebiet", op: "istEinesVon", wert: "inland" }, { feld: "geschaeftsart", op: "istEinesVon", wert: "b2c" }]).ok, "Inland + Privatkunde");
ok(p([{ feld: "bestellalter", op: "max", wert: 3 }]).ok, "Bestellung höchstens 3 Tage alt");
ok(p([{ modus: "eine", liste: [{ feld: "zahlart", op: "enthaelt", wert: "paypal" }, { feld: "zahlart", op: "enthaelt", wert: "klarna" }] }, { feld: "artikel.text", op: "enthaelt", wert: "TS-M" }]).ok, "Gruppe (PayPal oder Klarna) und SKU enthält TS-M");
ok(!p([{ feld: "bestellnummer", op: "regex", wert: "^2" }]).ok && p([{ feld: "bestellnummer", op: "regex", wert: "^1\\d+" }]).ok, "Muster auf Bestellnummer");
const det = p([{ feld: "summe", op: "min", wert: 10000 }]).details[0];
ok(det.satz === "Bestellsumme (brutto) ist mindestens 100,00 €" && det.ist === "54,89 €", "Probelauf erklärt Bedingung: " + det.satz + " / ist " + det.ist);
ok(BEDINGUNGEN.every((x) => x.label && x.ops?.length), "jede Bedingung hat Text und Vergleiche");

// --- Regeln, Plan, Warten -----------------------------------------------------------
const rz = regelAusRezept("zahlungserinnerung");
ok(rz.aktiv === false && rz.schritte.length === 3, "Rezept wird als ausgeschaltete Regel angelegt");
ok(!validiereRegel(rz, { vorlagen: STANDARD_VORLAGEN }).length, "Rezept Zahlungserinnerung ist gültig");
for (const z of REZEPTE.filter((x) => x.id !== "kopie-buchhaltung")) ok(!validiereRegel(regelAusRezept(z.id), { vorlagen: STANDARD_VORLAGEN }).length, `Rezept „${z.titel}“ gültig`);
ok(validiereRegel(regelAusRezept("kopie-buchhaltung"), { vorlagen: STANDARD_VORLAGEN }).some((f) => f.includes("Adresse")), "Kopie an Buchhaltung verlangt eine Adresse");
ok(validiereRegel({ name: "", schritte: [] }).length >= 3, "leere Regel: Name, Auslöser, Schritt fehlen");

const rr = { ...regelAusRezept("shopify-rechnung-sofort"), aktiv: true };
ok(ausloeserPasst(rr, { typ: "bestellung.neu" }) && !ausloeserPasst(rr, { typ: "bestellung.bezahlt" }), "Auslöser passt nur zum richtigen Ereignis");
ok(!ausloeserPasst({ ...rr, aktiv: false }, { typ: "bestellung.neu" }), "ausgeschaltete Regel läuft nicht");
const satz = regelSatz(rr, { vorlagen: STANDARD_VORLAGEN });
ok(satz === "Wenn eine neue Shopify-Bestellung eingeht und Kunde hat E-Mail-Adresse: Rechnung erstellen (E-Rechnung passend zum Kunden), dann E-Mail „Rechnung an Kunden“ an den Kunden senden.", "Regel als Satz: " + satz);

const rechnungOffen = { ...fest, summen: { ...fest.summen, offenCent: 5489 }, status: "versendet", mahnungen: [] };
const rctx = { rechnung: rechnungOffen, kunde, jetzt: new Date("2026-12-10T08:00:00Z") };
const plan = plane({ ...rz, aktiv: true }, rctx);
ok(plan.passt && plan.jetzt.length === 1 && plan.jetzt[0].typ === "mahnung", "erst Mahnung sofort");
ok(plan.spaeter?.abSchritt === 2 && plan.spaeter.faelligAm.startsWith("2026-12-24"), "dann 14 Tage warten (24.12.)");
ok(fortsetzen(rz, plan.spaeter, { ...rctx, rechnung: { ...rechnungOffen, mahnungen: [{ stufe: 0 }] } }).jetzt.length === 1, "nach dem Warten: noch offen → nächste Mahnung");
ok(!fortsetzen(rz, plan.spaeter, { ...rctx, rechnung: { ...rechnungOffen, status: "bezahlt" } }).passt, "nach dem Warten: bezahlt → nichts mehr");
ok(!plane(rz, { ...rctx, rechnung: { ...rechnungOffen, mahnungen: [{ stufe: 0 }] } }).passt, "schon gemahnt → Regel greift nicht erneut");

const pl = probelauf(rr, [{ bestellung: b, kunde }, { bestellung: { ...b, nummer: "1002", email: "" }, kunde: { ...kunde, email: "" } }], { vorlagen: STANDARD_VORLAGEN });
ok(pl[0].passt && pl[0].wuerde.length === 2 && !pl[1].passt, "Probelauf: 1001 würde Rechnung + Mail bekommen, 1002 ohne E-Mail nicht");

// --- Format passend zum Kunden -----------------------------------------------------
ok(formatFuerKunde({ leitwegId: "991-1" }) === "xrechnung-cii" && formatFuerKunde({ firma: "X GmbH" }) === "zugferd-en16931" && formatFuerKunde({}) === "zugferd-en16931" && formatFuerKunde({}, "pdf") === "pdf" && formatFuerKunde({}, "xrechnung-ubl") === "xrechnung-ubl", "Format: Behörde XRechnung, Firma ZUGFeRD, privat auch ZUGFeRD (E-Rechnung als Standard)");

// --- Zeitplan ----------------------------------------------------------------------
const mo = new Date(2026, 11, 7, 8, 30); // Montag 7.12.2026 08:30 Ortszeit
ok(zeitplanFaellig({ rhythmus: "taeglich", uhrzeit: "08:00" }, null, mo), "täglich 08:00 → um 08:30 fällig");
ok(!zeitplanFaellig({ rhythmus: "taeglich", uhrzeit: "08:00" }, new Date(2026, 11, 7, 8, 1).getTime(), mo), "heute schon gelaufen → nicht erneut");
ok(zeitplanFaellig({ rhythmus: "woechentlich", wochentag: 1, uhrzeit: "08:00" }, null, mo) && !zeitplanFaellig({ rhythmus: "woechentlich", wochentag: 2 }, null, mo), "wöchentlich nur am richtigen Tag");
ok(zeitplanFaellig({ rhythmus: "monatlich", tag: 31, uhrzeit: "06:00" }, null, new Date(2026, 10, 30, 7, 0)), "monatlich am 31. → im November am 30.");


// --- Billbee-Extras ---
{
  const R = await import("../src/lib/kreislauf/regeln.js");
  const A = await import("../src/lib/kreislauf/automatik.js");
  const P = await import("../src/lib/kreislauf/placeholders.js");
  const T = await import("../src/lib/kreislauf/tax.js");
  const best = { positionen: [{ menge: 2, digital: false }, { menge: 3, digital: true }], versand: [{ summeCent: 490 }], zahlstatus: "partially_paid", summeCent: 5000, offenCent: 2000, bezahltAm: "2026-11-01" };
  const c = { bestellung: best };
  ok(R.bedingung("artikel.menge").get(c) === 5 && R.bedingung("versandkosten").get(c) === 490, "neue Bedingungen: Stückzahl und Versandkosten");
  ok(R.bedingung("teilbezahlt").get(c) === true && R.bedingung("hatZahldatum").get(c) === true && R.bedingung("physisch").get(c) === true, "neue Bedingungen: teilweise bezahlt, Zahldatum, physische Artikel");
  ok(R.sortiereRegeln([{ id: "b", pos: 1 }, { id: "a", pos: 0 }, { id: "c" }]).map((x) => x.id).join() === "a,b,c", "Regeln laufen in der festgelegten Reihenfolge");
  ok(R.brauchtZahlstand([R.regelAusRezept("zahlungserinnerung")].map((x) => ({ ...x, aktiv: true }))) && !R.brauchtZahlstand([{ ...R.regelAusRezept("shopify-rechnung-sofort"), aktiv: true }]), "Zahlungsstand wird nur für Mahn-Regeln übertragen");
  const eigene = { id: "v-x", name: "Meine", betreff: "B", text: "T" };
  const exp = R.regelnExport([{ ...R.regelAusRezept("shopify-rechnung-sofort"), schritte: [{ typ: "mail.kunde", vorlageId: "v-x" }], aktiv: true }], [eigene]);
  const imp = R.regelnImport(JSON.parse(JSON.stringify(exp)));
  ok(imp.regeln.length === 1 && imp.regeln[0].aktiv === false && imp.vorlagen.length === 1 && imp.regeln[0].schritte[0].vorlageId === imp.vorlagen[0].id && imp.vorlagen[0].id !== "v-x", "Regeln exportieren/importieren: ausgeschaltet, Vorlage mit neuer ID verknüpft");
  let fe = null; try { R.regelnImport({ foo: 1 }); } catch (e) { fe = e; } ok(/keine Regel-Datei/.test(fe?.message || ""), "fremde Datei wird abgelehnt");
  const rw = { name: "W", ausloeser: { typ: "bestellung.neu" }, bedingungen: { liste: [] }, schritte: [{ typ: "webhook", url: "http://x.de" }] };
  ok(R.validiereRegel(rw).some((f) => /https/.test(f)), "Webhook ohne https wird abgelehnt");
  ok(/Danach keine weiteren Regeln/.test(R.regelSatz({ ...rw, stopp: true, schritte: [] })), "Regel-Stopp steht im Satz");
  ok(P.renderTemplate("{BuyerLastname} {OrderRef} {InvoiceNumber}", { kunde: { nachname: "Muster" }, doc: { nummer: "RE-1", bestellung: { nummer: "1001" } } }) === "Muster 1001 RE-1", "Billbee-Platzhalter funktionieren");
  ok(T.steuerfall("R25").hinweis === "Sonderregelung für Reisebüros." && T.steuerfall("D25A").vatex === "VATEX-EU-F", "Steuerfälle § 25 und § 25a mit Pflichthinweis");
  {
    const SB = await import("../src/lib/kreislauf/shopifyBeleg.js");
    const D = await import("../src/lib/kreislauf/documents.js");
    const E = await import("../src/lib/einvoice/index.js");
    const firma = { name: "Tix & Travel GmbH", strasse: "Gertigstr. 4", plz: "22303", ort: "Hamburg", land: "DE", ustId: "DE327336243", telefon: "040 1", email: "info@example.com", bank: { iban: "DE02120300000000202051" } };
    const r = SB.rechnungAusBestellung(SB.beispielBestellung(), { firma, steuerfallFest: "R25", kunde: { id: "k", nachname: "Muster", strasse: "Weg 1", plz: "10115", ort: "Berlin", land: "DE", email: "k@example.com" } });
    const doc = D.festschreiben(r.doc, { nummer: "RE-1" });
    const x = E.buildEInvoice(doc, "xrechnung-cii").xml;
    ok(r.abweichungCent === 0 && doc.summen.steuerCent === 0 && /VATEX-EU-D/.test(x) && /Sonderregelung für Reisebüros/.test(x), "Reiseleistung § 25: Endpreis wie in Shopify, keine USt, Pflichthinweis auch in der E-Rechnung");
    const en = SB.rechnungAusBestellung(SB.beispielBestellung(), { firma, sprache: "en" }).doc;
    ok(en.sprache === "en" && /^Dear customer/.test(en.texte.vor) && en.bezug === "Order 1001", "englische Rechnung mit englischen Texten");
  }
  // App: Eingang mit Mahnung übernehmen
  const doc = { id: "re-1", nummer: "RE-1", art: "rechnung", lockedAt: 1, status: "festgeschrieben", mahnungen: [] };
  const put = async () => ({ hash: "h" });
  const v = await A.eingangVorbereiten([{ id: "e1", art: "mahnung", docId: "re-1", nummer: "RE-1", mahnung: { id: "m1", stufe: 0, name: "Zahlungserinnerung" }, pdf: "JVBERg==" }, { id: "e2", art: "mahnung", docId: "fehlt", mahnung: { id: "m2" } }], put, { documents: [doc] });
  const d2 = v.aendern({ documents: [doc] });
  ok(d2.documents[0].mahnungen[0]?.id === "m1" && d2.documents[0].mahnungen[0].blobs?.pdf && v.ids.join() === "e1", "Mahnung vom Server wird an die Rechnung gehängt; unbekannte Rechnung bleibt im Eingang");
  ok(v.aendern(d2).documents[0].mahnungen.length === 1, "doppelte Übernahme hängt nichts doppelt an");
  const posten = A.offenePosten({ documents: [{ ...doc, datum: "2026-10-01", zahlungszielTage: 14, summen: { bruttoCent: 1000, offenCent: 1000 }, blobs: { pdf: { hash: "x" } } }], matches: [] }, "2026-11-01");
  ok(posten.length === 1 && posten[0].offenCent === 1000 && !posten[0].doc.blobs && posten[0].faellig === "2026-10-15", "offene Posten für den Hub: ohne Archiv-Verweise, mit Fälligkeit");
}

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
