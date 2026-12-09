// Bestellungen-Ansicht und Testrechnungen: Kurzliste aus Shopify, Test-Nummernkreis,
// Testbelege zählen nirgends mit (Abgleich, Mahnwesen, DATEV, Start), Regel-Prüfung.
import { bestellungKurz, bestellungAusShopify, beispielBestellung, rechnungAusBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";
import { TEST_SERIE, mitTestSerie, testSerie, DEFAULT_SERIES, formatNumber, validateMuster } from "../src/lib/kreislauf/numbers.js";
import { validiereRegel, regelAusRezept, regelSatz, REZEPTE } from "../src/lib/kreislauf/regeln.js";
import { festschreiben, istTestbeleg } from "../src/lib/kreislauf/documents.js";
import { postenAusBelegen } from "../src/lib/matching.js";
import { mahnUebersicht } from "../src/lib/kreislauf/mahnung.js";
import { datevWarteschlange } from "../src/lib/kreislauf/datevOnline.js";
import { startZahlen } from "../src/lib/startKacheln.js";
import { bereiche, istErlaubt } from "../src/lib/navigation.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const firma = { name: "Falcon Merch GmbH", strasse: "Hafenstr. 1", plz: "20457", ort: "Hamburg", land: "DE", ustId: "DE123456789", email: "info@falcon.example", bank: { iban: "DE02120300000000202051" } };

// --- Kurzliste ---------------------------------------------------------------------
const k = bestellungKurz({ id: "gid://shopify/Order/55", name: "#1055", createdAt: "2026-12-01T10:00:00Z", displayFinancialStatus: "PENDING", displayFulfillmentStatus: "UNFULFILLED",
  paymentGatewayNames: ["bank_deposit"], totalPriceSet: { shopMoney: { amount: "19.90", currencyCode: "EUR" } }, totalOutstandingSet: { shopMoney: { amount: "19.90" } }, totalRefundedSet: { shopMoney: { amount: "0.00" } },
  subtotalLineItemsQuantity: 3, billingAddress: { firstName: "Anna", lastName: "Muster", city: "Wien", countryCodeV2: "AT" }, customer: { displayName: "A. Muster", email: "a@example.com" },
  lineItems: { edges: [{ node: { title: "Shirt", quantity: 2 } }, { node: { title: "Cap", quantity: 1 } }] } }, { shop: "x.myshopify.com" });
ok(k.id === "55" && k.nummer === "1055" && k.zahlstatus === "pending" && k.offenCent === 1990 && k.summeCent === 1990, "Kurzliste: ID, Nummer, Zahlstatus, Beträge");
ok(k.kunde === "Anna Muster" && k.ort === "Wien, AT" && k.artikel === 3 && k.vorschau[0] === "2× Shirt", "Kurzliste: Kunde, Ort mit Land, Artikelzahl, Vorschau");
const voll = bestellungAusShopify({ ...{ id: "gid://shopify/Order/1", name: "#1", lineItems: { edges: [] }, shippingLines: { edges: [] } }, transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "paypal", processedAt: "2026-12-01T10:00:00Z", amountSet: { shopMoney: { amount: "12.50" } } }] });
ok(voll.zahlungen?.[0]?.zahlart === "PayPal" && voll.zahlungen[0].betragCent === 1250 && voll.zahlungen[0].status === "success", "Details: Zahlungen mit Zahlart und Betrag");

// Shopify nennt 16 % (alter Satz aus 2020), berechnet aber 0,00 € Steuer → 0 %, mit Hinweis
const b16 = bestellungAusShopify({ id: "gid://shopify/Order/47463", name: "#47463", taxesIncluded: true, totalPriceSet: { shopMoney: { amount: "269.10" } }, totalTaxSet: { shopMoney: { amount: "0.00" } },
  lineItems: { edges: [{ node: { id: "gid://shopify/LineItem/1", title: "Ticket", quantity: 1, originalTotalSet: { shopMoney: { amount: "299.00" } }, discountAllocations: [{ allocatedAmountSet: { shopMoney: { amount: "29.90" } } }], taxLines: [{ rate: 0.16, priceSet: { shopMoney: { amount: "0.00" } } }] } }] },
  shippingLines: { edges: [] }, billingAddress: { address1: "Weg 1", city: "Heidelberg", countryCodeV2: "DE" } });
ok(b16.positionen[0].steuersatz === 0 && b16.positionen[0].satzOhneSteuer === 16, "Steuersatz ohne Steuerbetrag zählt als 0 % (16 % nur als Hinweis)");
const r16 = rechnungAusBestellung(b16, { firma });
ok(r16.abweichungCent === 0 && r16.warnungen.some((w) => /16 %.*keine Steuer/.test(w)), "Rechnung trifft den Shopify-Betrag und warnt vor dem Steuersatz ohne Betrag");

// --- Test-Nummernkreis ---------------------------------------------------------------
ok(mitTestSerie([]).some((s) => s.id === "test") && mitTestSerie(DEFAULT_SERIES).length === DEFAULT_SERIES.length + 1, "Test-Kreis wird ergänzt, wenn er fehlt");
ok(mitTestSerie([...DEFAULT_SERIES, { ...TEST_SERIE, muster: "T-{YYYY}-{Counter:3}" }]).filter((s) => s.id === "test").length === 1, "eigener Test-Kreis wird nicht doppelt ergänzt");
ok(testSerie([{ ...TEST_SERIE, muster: "T{Counter}" }]).muster === "T{Counter}" && testSerie([]).id === "test", "testSerie: eigener vor Standard");
ok(formatNumber(TEST_SERIE.muster, 7, "2026-12-09") === "TESTRECHNUNG-2026-00007" && !validateMuster(TEST_SERIE.muster, TEST_SERIE.reset).length, "Test-Kreis formatiert TESTRECHNUNG-2026-00007 und ist gültig");

// --- Testbelege zählen nirgends mit ----------------------------------------------------
const b = beispielBestellung();
const roh = rechnungAusBestellung({ ...b, zahlstatus: "pending", offenCent: b.summeCent }, { firma, zahlungszielTage: 7, datum: "2026-11-01" }).doc;
const echt = festschreiben({ ...roh, id: "echt" }, { nummer: "RE-2026-00001" });
const test = { ...festschreiben({ ...roh, id: "test", test: true }, { nummer: "TEST-2026-00001" }), blobs: { pdf: { plainHash: "h" } } };
const echtMitPdf = { ...echt, blobs: { pdf: { plainHash: "h2" } } };
ok(istTestbeleg(test) && !istTestbeleg(echt), "istTestbeleg");
ok(postenAusBelegen([echt, test]).map((p) => p.id).join() === "echt", "Zahlungsabgleich: nur die echte Rechnung ist offener Posten");
ok(mahnUebersicht([echt, test], [], {}, "2026-12-09").every((e) => e.doc.id !== "test"), "Mahnwesen: Testrechnung wird nie gemahnt");
ok(datevWarteschlange([echtMitPdf, test]).map((e) => e.doc.id).join() === "echt", "DATEV: Testrechnung geht nicht an die Kanzlei");
const z = startZahlen({ documents: [echt, test] }, "2026-12-09");
ok(z.ueberfaellig.anzahl + z.offen.anzahl === 1, "Startseite: Testrechnung zählt nicht bei offenen Beträgen");

// --- Regel: Testrechnung -------------------------------------------------------------
const r = regelAusRezept("shopify-testrechnung");
ok(REZEPTE[0].id === "shopify-testrechnung" && r.schritte[0].test === true && !validiereRegel(r).length, "Rezept „Testrechnung für jede Bestellung“ ist gültig");
ok(/Testrechnung erstellen \(Nummernkreis TEST, wird nicht versendet/.test(regelSatz(r)), "Regel liest sich verständlich: " + regelSatz(r));
const mitMail = { ...r, schritte: [...r.schritte, { typ: "mail.kunde", vorlageId: "v-rechnung" }] };
ok(validiereRegel(mitMail, { vorlagen: [{ id: "v-rechnung" }] }).some((f) => /Testrechnungen werden nie versendet/.test(f)), "Mail-Schritt nach Testrechnung wird beim Speichern abgelehnt");

// --- Testbetrieb im Paket und im PDF ---------------------------------------------------
const { paketBauen } = await import("../src/lib/kreislauf/automatik.js").catch(() => ({}));
if (paketBauen) { const pk = await paketBauen({ company: { testbetrieb: true } }); ok(pk.testbetrieb === true, "Paket für den Server enthält den Testbetrieb"); }
const { belegZuPdfDaten, pdfDateiname } = await import("../src/lib/kreislauf/pdfModel.js");
ok(belegZuPdfDaten({ ...test, texteGerendert: { titel: "Rechnung" } }, { firma }).titel === "Testrechnung", "PDF-Titel ist „Testrechnung“, auch wenn das Layout „Rechnung“ vorgibt");
ok(/^Testrechnung /.test(pdfDateiname(test)), "PDF-Dateiname beginnt mit „Testrechnung“");

// --- Navigation --------------------------------------------------------------------
ok(bereiche({}).find((g) => g.id === "shop").items[0].id === "bestellungen" && istErlaubt("bestellungen", {}), "Bereich „Bestellungen“ steht oben in der Shop-Gruppe");

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
