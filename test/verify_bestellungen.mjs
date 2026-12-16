// Bestellungen-Ansicht und Testrechnungen: Kurzliste aus Shopify, Test-Nummernkreis,
// Testbelege zählen nirgends mit (Abgleich, Mahnwesen, DATEV, Start), Regel-Prüfung.
import { bestellungKurz, bestellungAusShopify, shopifySuche, passtZurSuche, zahlartenAus, beispielBestellung, rechnungAusBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";
import { TEST_SERIE, mitTestSerie, testSerie, DEFAULT_SERIES, formatNumber, validateMuster } from "../src/lib/kreislauf/numbers.js";
import { validiereRegel, regelAusRezept, regelSatz, REZEPTE } from "../src/lib/kreislauf/regeln.js";
import { festschreiben, istTestbeleg } from "../src/lib/kreislauf/documents.js";
import { postenAusBelegen } from "../src/lib/matching.js";
import { mahnUebersicht } from "../src/lib/kreislauf/mahnung.js";
import { datevWarteschlange } from "../src/lib/kreislauf/datevOnline.js";
import { startZahlen } from "../src/lib/startKacheln.js";
import { bereiche, istErlaubt } from "../src/lib/navigation.js";
import { zeitraumFilter, bestellungenLaden, SERVER_WEG } from "../src/lib/kreislauf/automatik.js";
import fs from "node:fs";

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

// --- Suche: Nummer und E-Mail gezielt, Freitext nachgefiltert ------------------------
ok(shopifySuche("#47473").query === "name:#47473" && shopifySuche("47473").query === "name:#47473" && !shopifySuche("47473").frei, "Suche „#47473“ und „47473“ → name:#47473");
ok(shopifySuche(" kundin@example.com ").query === "email:kundin@example.com", "Suche mit @ → email:…");
ok(shopifySuche("Gillner").query === "Gillner" && shopifySuche("Gillner").frei, "sonstiger Text bleibt Freitext");
const k1 = { nummer: "47473", kunde: "Tix GmbH", name: "Max Muster", email: "max@example.com", firma: "Tix GmbH" }, k2 = { nummer: "15275", kunde: "Meike Gillner", email: "m@example.com" };
ok(passtZurSuche(k1, "muster") && passtZurSuche(k1, "#47473") && !passtZurSuche(k2, "muster") && passtZurSuche(k2, "gillner"), "Freitext-Treffer nur, wenn Text in Nummer, Name, E-Mail oder Firma steht");
{
  const { holeListe } = await import("../server/automatik.mjs");
  const gesendet = [];
  const node = (nr, nachname, email) => ({ id: `gid://shopify/Order/${nr}`, name: `#${nr}`, email, billingAddress: { firstName: "X", lastName: nachname }, totalPriceSet: { shopMoney: { amount: "1.00" } } });
  const fake = async (url, o) => { gesendet.push(JSON.parse(o.body).variables.q); return { ok: true, json: async () => ({ data: { orders: { edges: [{ node: node("47473", "Muster", "max@example.com") }, { node: node("15275", "Gillner", "m@example.com") }], pageInfo: {} } } }) }; };
  const z = { domain: "x.myshopify.com", token: "t" };
  await holeListe(z, { suche: "#47473", filter: "financial_status:pending" }, fake);
  ok(gesendet[0] === "financial_status:pending name:#47473", "Liste: Filter + name:#47473 an Shopify: " + gesendet[0]);
  const r = await holeListe(z, { suche: "Muster" }, fake);
  ok(r.bestellungen.length === 1 && r.bestellungen[0].nummer === "47473", "Freitext: fremde Bestellung #15275 wird aussortiert");
}

// --- Zahlart nur aus erfolgreichen bzw. offenen Transaktionen ----------------------------
const tx47473 = { paymentGatewayNames: ["shopify_payments", "Überweisung"], transactions: [{ status: "FAILURE", gateway: "shopify_payments" }, { status: "FAILURE", gateway: "shopify_payments" }, { status: "PENDING", gateway: "Überweisung" }] };
ok(zahlartenAus(tx47473).join() === "Überweisung", "Fehlgeschlagene Kreditkartenversuche zählen nicht: nur „Überweisung“");
ok(zahlartenAus({ paymentGatewayNames: ["paypal"] }).join() === "paypal", "ohne Transaktionen: Zahlarten der Bestellung");
ok(bestellungKurz({ id: "gid://shopify/Order/1", name: "#1", ...tx47473 }).zahlarten.join() === "Überweisung", "Liste zeigt die bereinigte Zahlart");
const bv = bestellungAusShopify({ id: "gid://shopify/Order/2", name: "#2", lineItems: { edges: [] }, ...tx47473 });
ok(bv.zahlarten.join() === "Überweisung", "Details/Regeln (Bedingung Zahlart, Altsystem Vorkasse) nutzen die bereinigte Zahlart");

// Zeitfilter der Bestellliste (Shopify created_at, Tage nach Ortszeit).
const h = new Date(2026, 11, 10, 14, 0);
ok(zeitraumFilter("", {}, h) === "", "Zeitraum: gesamt = kein Filter");
ok(zeitraumFilter("heute", {}, h) === "created_at:>='2026-12-10'", "Zeitraum: heute");
ok(zeitraumFilter("7", {}, h) === "created_at:>='2026-12-04'", "Zeitraum: letzte 7 Tage inkl. heute");
ok(zeitraumFilter("30", {}, h) === "created_at:>='2026-11-11'", "Zeitraum: letzte 30 Tage");
ok(zeitraumFilter("monat", {}, h) === "created_at:>='2026-12-01'", "Zeitraum: dieser Monat");
ok(zeitraumFilter("vormonat", {}, new Date(2026, 0, 15)) === "created_at:>='2025-12-01' created_at:<'2026-01-01'", "Zeitraum: letzter Monat über den Jahreswechsel");
ok(zeitraumFilter("eigen", { von: "2026-02-01", bis: "2026-02-28" }, h) === "created_at:>='2026-02-01' created_at:<'2026-03-01'", "Zeitraum: eigener von–bis, Bis-Tag eingeschlossen");
ok(zeitraumFilter("eigen", { von: "", bis: "x' OR 1" }, h) === "", "Zeitraum: ungültige Eingaben fließen nicht in die Shopify-Suche");

// Server weg: verständliche Meldung statt „Load failed“.
const sess = { tenantId: "t", accessKey: "k" };
const fehler = async (f) => { try { await bestellungenLaden(sess, {}, f); return ""; } catch (e) { return e.message; } };
ok(await fehler(async () => { throw new TypeError("Load failed"); }) === SERVER_WEG, "Netzfehler → „Server gerade nicht erreichbar“");
ok(await fehler(async () => new Response("<html>", { status: 502 })) === SERVER_WEG, "Railway-502 ohne Text → „Server gerade nicht erreichbar“");
ok(/Shopify-Bestellungen/.test(await fehler(async () => new Response(JSON.stringify({ error: "shopify", text: "Shopify-Bestellungen konnten nicht geladen werden: x" }), { status: 502 }))), "eigene Server-Meldung bleibt erhalten");

// Hintergrund-Änderungen (ohne Zutun des Nutzers) speichern sofort – sonst „Änderung speichern“, obwohl nichts geändert wurde.
for (const [f, muster] of [["src/components/AutomatikHintergrund.jsx", /updateData\(\(d\) => platzhalterUmstellen\(d\) \|\| d, true\)/], ["src/components/OpenBanking.jsx", /updateData\(\(x\) => abrufUebernehmen\(x, r\), true\)/]]) {
  ok(muster.test(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8")), `${f}: Hintergrund-Änderung wird sofort gespeichert`);
}
const ob = fs.readFileSync(new URL("../src/components/OpenBanking.jsx", import.meta.url), "utf8");
ok(/letzterFehler[^\n]*\}\), true\);/.test(ob), "Open Banking: Abruf-Fehler wird ebenfalls sofort gespeichert");

// Kategorie auf der Bestell-Detailseite = dieselbe Funktion wie Shopify-Abgleich / Steuerberater-Datei.
const { holeBestellung } = await import("../server/automatik.mjs");
const { categorize, normalizeOrder } = await import("../server/shopify.mjs");
const { ORDER_INVOICE_FIELDS } = await import("../src/lib/kreislauf/shopifyBeleg.js");
ok(/product \{ productType tags \}/.test(ORDER_INVOICE_FIELDS), "Detailabfrage holt Produkttyp und Produkt-Tags (Grundlage der Kategorie)");
const tagCfg = { reisen: ["reise"], sportDe: ["sport"], konzertDe: ["konzert"], at: ["at"] };
const knoten = (tags, productType = "", title = "Event Hamburg") => ({ id: "gid://shopify/Order/9", name: "#9", tags: [], createdAt: "2026-12-01T10:00:00Z", totalPriceSet: { shopMoney: { amount: "10.00", currencyCode: "EUR" } }, lineItems: { edges: [{ node: { id: "l1", title, quantity: 1, product: { productType, tags } } }] } });
const mitKnoten = (k) => async () => new Response(JSON.stringify({ data: { order: k } }), { status: 200 });
const zug = { domain: "x.myshopify.com", token: "t" };
for (const [k, erwartet] of [[knoten(["konzert"]), "Konzerte DE"], [knoten(["sport"]), "Sport DE"], [knoten([], "Reise"), "Reisen"], [knoten([], "", "Konzert Wien"), "Österreich"], [knoten([]), "Unzugeordnet"]]) {
  const b = await holeBestellung(zug, "9", mitKnoten(k), { tagCfg });
  ok(b.kategorie === erwartet && b.kategorie === categorize(normalizeOrder(k), tagCfg), `Detailseite zeigt Kategorie „${erwartet}“ – gleich wie Steuerberater-Spalte`);
}
ok((await holeBestellung(zug, "9", mitKnoten(knoten(["konzert"])))).kategorie === undefined, "ohne Tag-Einstellung keine erfundene Kategorie");
const bj = fs.readFileSync(new URL("../src/components/Bestellungen.jsx", import.meta.url), "utf8");
ok(bj.includes("Kategorie unbekannt") && bj.includes("b.kategorie !== \"Unzugeordnet\""), "Detailseite: ohne Zuordnung dezent „Kategorie unbekannt“");

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
