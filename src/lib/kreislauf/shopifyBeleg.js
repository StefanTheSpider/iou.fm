// Shopify-Bestellung → Kunde + Rechnungsentwurf für den Kreislauf.
//
// Läuft in der App (Vorschau, Probelauf) UND im Hub (Automatik-Regeln). Deshalb reines
// JavaScript ohne Abhängigkeiten und ohne Browser-APIs.
//
// Ablauf:
//   1. bestellungAusShopify(node)   GraphQL-Bestellung (Felder: ORDER_INVOICE_FIELDS) → neutrales
//                                   Bestell-Objekt, mit dem auch die Regeln arbeiten.
//   2. kundeAusBestellung(b, kunden) vorhandenen Kunden finden (Shopify-ID, E-Mail) oder neu anlegen.
//   3. rechnungAusBestellung(b, …)  Rechnungsentwurf: alle Positionen, Versand, Rabatte, Steuersätze.
//
// Shopify rechnet meist mit Bruttopreisen (taxesIncluded) und Steuer je Zeile, der Kreislauf
// (EN 16931) mit Nettopreisen und Steuer je Steuersatz. Damit die Rechnung auf den Cent genau
// zum Shopify-Betrag passt, wird das Netto je Steuersatz so bestimmt, dass
// Netto + gerundete Steuer = Shopify-Brutto ergibt, und dann auf die Zeilen verteilt.
import { categorize, orderCountry } from "./kategorie.js";
import { positionMitExtras } from "../extras/index.js";
import { berechne } from "./documents.js";
import { steuerfallFuerSatz, roundCent } from "./tax.js";

const EU = new Set(["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"]);
export const istEU = (land) => EU.has(String(land || "").toUpperCase());

// GraphQL-Felder, die der Hub für eine Rechnung abfragt (Admin API 2024-10+).
const MONEY = "shopMoney { amount currencyCode }";
const ADR = "company firstName lastName address1 address2 zip city countryCodeV2 phone";
export const ORDER_INVOICE_FIELDS = `
  id name email phone createdAt processedAt cancelledAt closedAt
  displayFinancialStatus displayFulfillmentStatus currencyCode taxesIncluded customerLocale
  tags note paymentGatewayNames
  fulfillments(first: 10) { createdAt trackingInfo(first: 5) { number url company } }
  totalPriceSet { ${MONEY} } totalTaxSet { ${MONEY} } totalOutstandingSet { ${MONEY} }
  billingAddress { ${ADR} } shippingAddress { ${ADR} }
  customer { id email firstName lastName displayName numberOfOrders amountSpent { amount } }
  lineItems(first: 250) { edges { node {
    id title variantTitle sku vendor quantity requiresShipping taxable customAttributes { key value }
    product { productType tags }
    originalUnitPriceSet { ${MONEY} } originalTotalSet { ${MONEY} }
    discountAllocations { allocatedAmountSet { ${MONEY} } }
    taxLines { rate priceSet { ${MONEY} } }
  } } }
  shippingLines(first: 10) { edges { node {
    title originalPriceSet { ${MONEY} }
    discountAllocations { allocatedAmountSet { ${MONEY} } }
    taxLines { rate priceSet { ${MONEY} } }
  } } }
  transactions(first: 20) { kind status gateway processedAt amountSet { ${MONEY} } }
  refunds { id createdAt note totalRefundedSet { ${MONEY} }
    refundLineItems(first: 100) { edges { node { quantity lineItem { id } subtotalSet { ${MONEY} } totalTaxSet { ${MONEY} } } } } }
`;

const cent = (set) => Math.round(parseFloat(set?.shopMoney?.amount ?? set?.amount ?? 0) * 100) || 0;
const edges = (x) => (x?.edges || []).map((e) => e.node).filter(Boolean);
const summe = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
// Steuersatz einer Zeile so, wie Shopify ihn tatsächlich berechnet hat. Shopify liefert Steuerzeilen
// auch dann mit einem Satz, wenn für das Produkt keine Steuer erhoben wird (Betrag 0,00), z. B. einen
// alten Satz wie 16 % aus 2020. Ein Satz ohne Steuerbetrag zählt deshalb als 0 %.
// Steuerbetrag ausdrücklich 0,00 (fehlt der Betrag, gilt der Satz).
const ohneBetrag = (l) => l.priceSet != null && cent(l.priceSet) === 0;
const satzAus = (taxLines = []) => {
  if (!taxLines.length) return null;
  const t = taxLines.find((l) => Number(l.rate) > 0 && !ohneBetrag(l));
  if (t) return Math.round(Number(t.rate) * 10000) / 100; // 0.19 → 19
  return taxLines.some((l) => Number(l.rate) > 0) ? 0 : Math.round(Number(taxLines[0].rate || 0) * 10000) / 100;
};
// Satz, den Shopify nennt, obwohl keine Steuer berechnet wurde (für einen Hinweis).
const nurGenannterSatz = (taxLines = []) => {
  const t = taxLines.find((l) => Number(l.rate) > 0);
  return t && !taxLines.some((l) => Number(l.rate) > 0 && !ohneBetrag(l)) ? Math.round(Number(t.rate) * 10000) / 100 : null;
};
const ZAHLARTEN = { paypal: "PayPal", shopify_payments: "Kreditkarte", klarna: "Klarna", manual: "Vorkasse", bank_deposit: "Vorkasse", "bank deposit": "Vorkasse", gift_card: "Gutschein", cash_on_delivery: "Nachnahme", sofort: "Sofortüberweisung", stripe: "Kreditkarte", mollie: "Mollie", amazon_payments: "Amazon Pay", apple_pay: "Apple Pay", google_pay: "Google Pay" };
export const zahlartText = (gateways = []) => [...new Set(gateways.map((g) => ZAHLARTEN[String(g).toLowerCase()] || String(g)))].join(", ");
const gid = (id) => String(id || "").split("/").pop();

function adresse(a) {
  if (!a) return null;
  return {
    firma: a.company || "", vorname: a.firstName || "", nachname: a.lastName || "",
    strasse: a.address1 || "", zusatz: a.address2 || "", plz: a.zip || "", ort: a.city || "",
    land: (a.countryCodeV2 || "DE").toUpperCase(), telefon: a.phone || "",
  };
}

/** GraphQL-Bestellung → neutrales Bestell-Objekt. `shop` = myshopify-Domain. */
export function bestellungAusShopify(node, { shop = "" } = {}) {
  const positionen = edges(node.lineItems).map((li) => ({
    id: gid(li.id),
    titel: [li.title, li.variantTitle && li.variantTitle !== "Default Title" ? li.variantTitle : ""].filter(Boolean).join(" – "),
    sku: li.sku || "",
    // Weitere Merkmale (Hersteller, Eigenschaften wie „… Tickets“) für Regeln „Artikel enthält …“.
    merkmale: [li.vendor, ...(li.customAttributes || []).map((a) => a.value)].filter(Boolean),
    menge: Number(li.quantity) || 0,
    summeCent: cent(li.originalTotalSet) - summe(li.discountAllocations || [], (d) => cent(d.allocatedAmountSet)),
    rabattCent: summe(li.discountAllocations || [], (d) => cent(d.allocatedAmountSet)),
    // taxable: false = „Steuern berechnen: Nein“ am Artikel → 0 %, egal welcher Satz in den Steuerzeilen steht.
    steuersatz: li.taxable === false ? 0 : satzAus(li.taxLines),
    satzOhneSteuer: li.taxable === false ? (li.taxLines || []).map((t) => Math.round(Number(t.rate) * 10000) / 100).find((r) => r > 0) || null : nurGenannterSatz(li.taxLines),
    steuerCent: summe(li.taxLines || [], (t) => cent(t.priceSet)),
    digital: li.requiresShipping === false,
  }));
  const versand = edges(node.shippingLines).map((s) => ({
    titel: s.title || "Versand",
    summeCent: cent(s.originalPriceSet) - summe(s.discountAllocations || [], (d) => cent(d.allocatedAmountSet)),
    steuersatz: satzAus(s.taxLines),
    steuerCent: summe(s.taxLines || [], (t) => cent(t.priceSet)),
  })).filter((s) => s.summeCent !== 0);
  const tx = (node.transactions || []).filter((t) => t.status === "SUCCESS" && (t.kind === "SALE" || t.kind === "CAPTURE"));
  const rechnung = adresse(node.billingAddress) || adresse(node.shippingAddress);
  const liefer = adresse(node.shippingAddress);
  return {
    quelle: "shopify",
    id: gid(node.id),
    shop,
    nummer: String(node.name || "").replace(/^#/, ""),
    erstelltAm: node.processedAt || node.createdAt || null,
    bezahltAm: tx.map((t) => t.processedAt).filter(Boolean).sort().pop() || null,
    storniertAm: node.cancelledAt || null,
    geschlossenAm: node.closedAt || null,
    zahlstatus: String(node.displayFinancialStatus || "").toLowerCase(),     // paid, pending, refunded, partially_refunded …
    versandstatus: String(node.displayFulfillmentStatus || "").toLowerCase(), // fulfilled, unfulfilled …
    zahlarten: zahlartenAus(node),
    waehrung: node.currencyCode || node.totalPriceSet?.shopMoney?.currencyCode || "EUR",
    preiseBrutto: node.taxesIncluded !== false,
    summeCent: cent(node.totalPriceSet),
    steuerCent: cent(node.totalTaxSet),
    offenCent: cent(node.totalOutstandingSet),
    email: node.email || node.customer?.email || "",
    telefon: node.phone || rechnung?.telefon || "",
    sprache: String(node.customerLocale || "de").slice(0, 2).toLowerCase(),
    tags: Array.isArray(node.tags) ? node.tags : String(node.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
    notiz: node.note || "",
    versendetAm: (node.fulfillments || []).map((f) => f.createdAt).filter(Boolean).sort().pop() || null,
    tracking: (node.fulfillments || []).flatMap((f) => f.trackingInfo || []).map((t) => ({ nummer: t.number || "", link: t.url || "", firma: t.company || "" })).filter((t) => t.nummer || t.link),
    kundeShopifyId: gid(node.customer?.id),
    kundeStatistik: node.customer ? { auftraege: Number(node.customer.numberOfOrders) || 0, umsatzCent: Math.round((Number(node.customer.amountSpent?.amount) || 0) * 100) } : null,
    rechnungsadresse: rechnung,
    lieferadresse: liefer,
    positionen,
    versand,
    zahlungen: (node.transactions || []).map((t) => ({ art: String(t.kind || "").toLowerCase(), status: String(t.status || "").toLowerCase(), zahlart: zahlartText([t.gateway].filter(Boolean)), am: t.processedAt || null, betragCent: cent(t.amountSet) })),
    erstattungen: (node.refunds || []).map((r) => ({
      id: gid(r.id), am: r.createdAt, notiz: r.note || "", summeCent: cent(r.totalRefundedSet),
      positionen: edges(r.refundLineItems).map((x) => ({ positionId: gid(x.lineItem?.id), menge: x.quantity, nettoCent: cent(x.subtotalSet), steuerCent: cent(x.totalTaxSet) })),
    })),
  };
}

// --- Bestellliste (leichte Abfrage für die Übersicht „Bestellungen“) ---------------
// Bewusst ohne alle Positionen: 50 Bestellungen mit je 250 Positionen sprengen die
// Abfrage-Kosten von Shopify. Details holt die App einzeln (ORDER_INVOICE_FIELDS).
export const ORDER_LIST_FIELDS = `
  id name email createdAt processedAt cancelledAt
  displayFinancialStatus displayFulfillmentStatus currencyCode paymentGatewayNames tags
  totalPriceSet { ${MONEY} } totalOutstandingSet { ${MONEY} } totalRefundedSet { ${MONEY} }
  subtotalLineItemsQuantity
  billingAddress { company firstName lastName city countryCodeV2 }
  shippingAddress { company firstName lastName city countryCodeV2 }
  customer { displayName email }
  lineItems(first: 3) { edges { node { title quantity product { productType tags } } } }
  transactions(first: 20) { status gateway }
`;

/** Zahlarten aus den Transaktionen ohne Fehlversuche (FAILURE/ERROR). Nur ohne Transaktionen
 *  die Zahlarten, die Shopify an der Bestellung führt (dort stehen auch fehlgeschlagene). */
export function zahlartenAus(node = {}) {
  const tx = (node.transactions || []).filter((t) => t.gateway); // ohne gateway-Feld abgefragt = keine Aussage
  if (!tx.length) return node.paymentGatewayNames || [];
  return [...new Set(tx.filter((t) => !["FAILURE", "ERROR"].includes(String(t.status || "").toUpperCase())).map((t) => t.gateway).filter(Boolean))];
}

/** Shopify-Suche aus der Eingabe: Bestellnummer (mit/ohne #) → name:#…, E-Mail → email:…, sonst Freitext. */
export function shopifySuche(text = "") {
  const t = String(text).trim();
  if (/^#?\d+$/.test(t)) return { query: `name:#${t.replace(/^#/, "")}`, frei: false };
  if (/^[^\s@"]+@[^\s@"]+$/.test(t)) return { query: `email:${t}`, frei: false };
  return { query: t.replace(/"/g, ""), frei: !!t };
}

/** Freitext-Treffer von Shopify nachfiltern: Text muss in Nummer, Kunde, E-Mail oder Firma stehen. */
export function passtZurSuche(k, text = "") {
  const w = String(text).trim().toLowerCase().replace(/^#/, "");
  if (!w) return true;
  return [k.nummer, k.kunde, k.email, k.name, k.firma].some((x) => String(x || "").toLowerCase().includes(w));
}

/** Kurzfassung einer Bestellung für die Liste. */
export function bestellungKurz(node, { shop = "", tagCfg = {} } = {}) {
  const a = node.billingAddress || node.shippingAddress || {};
  const name = [a.firstName, a.lastName].filter(Boolean).join(" ");
  const li = edges(node.lineItems)[0] || {};
  const tagListe = Array.isArray(node.tags) ? node.tags : String(node.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
  const fuerKategorie = { title: li.title || "", productType: li.product?.productType || "", productTags: li.product?.tags || [], orderTags: tagListe };
  return {
    kategorie: categorize(fuerKategorie, tagCfg),           // Konzerte DE / Sport DE / Österreich / Reisen / Unzugeordnet
    land: orderCountry(fuerKategorie, tagCfg),              // Ländercode aus dem Artikeltitel, z. B. "DE", "AT", "IT"
    id: gid(node.id), shop,
    nummer: String(node.name || "").replace(/^#/, ""),
    erstelltAm: node.processedAt || node.createdAt || null,
    storniertAm: node.cancelledAt || null,
    zahlstatus: String(node.displayFinancialStatus || "").toLowerCase(),
    versandstatus: String(node.displayFulfillmentStatus || "").toLowerCase(),
    zahlarten: zahlartenAus(node),
    waehrung: node.currencyCode || node.totalPriceSet?.shopMoney?.currencyCode || "EUR",
    summeCent: cent(node.totalPriceSet), offenCent: cent(node.totalOutstandingSet), erstattetCent: cent(node.totalRefundedSet),
    kunde: a.company || name || node.customer?.displayName || "",
    name: [name, node.customer?.displayName].filter(Boolean).join(" "), firma: a.company || "",
    email: node.email || node.customer?.email || "",
    ort: [a.city, a.countryCodeV2 && a.countryCodeV2 !== "DE" ? a.countryCodeV2 : ""].filter(Boolean).join(", "),
    artikel: Number(node.subtotalLineItemsQuantity) || 0,
    vorschau: edges(node.lineItems).map((li) => `${li.quantity}× ${li.title}`),
    tags: Array.isArray(node.tags) ? node.tags : String(node.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
  };
}

// Zahlstatus und Versandstatus auf Deutsch (für Liste, Details und Filter).
export const ZAHLSTATUS_TEXT = { paid: "bezahlt", pending: "offen", authorized: "autorisiert", partially_paid: "teilweise bezahlt", refunded: "erstattet", partially_refunded: "teilweise erstattet", voided: "storniert", expired: "abgelaufen" };
export const VERSANDSTATUS_TEXT = { fulfilled: "versendet", unfulfilled: "nicht versendet", partially_fulfilled: "teilweise versendet", in_progress: "in Arbeit", on_hold: "angehalten", scheduled: "geplant", restocked: "zurück im Lager" };

// --- Kunde -------------------------------------------------------------------
const norm = (s) => String(s || "").trim().toLowerCase();

/** Vorhandenen Kunden finden oder neuen anlegen. Liefert { kunde, neu }. */
export function kundeAusBestellung(b, kunden = [], { neueId = () => `k-shopify-${b.kundeShopifyId || b.id}` } = {}) {
  const treffer = kunden.find((k) => b.kundeShopifyId && k.shopifyId === b.kundeShopifyId)
    || kunden.find((k) => b.email && norm(k.email) === norm(b.email));
  if (treffer) return { kunde: treffer, neu: false };
  const a = b.rechnungsadresse || {};
  const kunde = {
    id: neueId(), nr: "", quelle: "shopify", shopifyId: b.kundeShopifyId || "",
    typ: a.firma ? "B2B" : "B2C",
    firma: a.firma || "", anrede: "", titel: "", vorname: a.vorname || "", nachname: a.nachname || "",
    strasse: a.strasse || "", zusatz: a.zusatz || "", plz: a.plz || "", ort: a.ort || "", land: a.land || "DE",
    email: b.email || "", telefon: b.telefon || "", ustId: "", leitwegId: "",
    sprache: b.sprache || "de", format: "", zahlungszielTage: 0,
    createdAt: Date.now(), updatedAt: Date.now(),
  };
  return { kunde, neu: true };
}

// --- Steuer: Netto je Satz so wählen, dass Netto + Steuer = Brutto ---------------
export function nettoFuerBrutto(bruttoCent, rate) {
  if (!rate) return bruttoCent;
  const basis = Math.round(bruttoCent / (1 + rate / 100));
  for (const d of [0, -1, 1, -2, 2, -3, 3]) {
    const n = basis + d;
    if (n + roundCent(n * rate / 100) === bruttoCent) return n;
  }
  return basis; // nicht exakt erreichbar → Abweichung wird gemeldet
}

// Betrag nach Gewichten aufteilen (größter Rest), Summe bleibt exakt.
function verteile(gesamt, gewichte) {
  const s = gewichte.reduce((a, g) => a + g, 0);
  if (!s) return gewichte.map((_, i) => (i === 0 ? gesamt : 0));
  const roh = gewichte.map((g) => (gesamt * g) / s);
  const teile = roh.map(Math.floor);
  let rest = gesamt - teile.reduce((a, x) => a + x, 0);
  roh.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { teile[i]++; rest--; } });
  return teile;
}

// Steuerfall für eine Zeile. 0 % ist bei Shopify-Bestellungen fast immer Ausfuhr bzw.
// innergemeinschaftliche Lieferung an Firmen; nur dann ist 0 % zulässig.
function fallFuer(rate, kunde) {
  if (rate == null) return null;
  if (rate > 0) return steuerfallFuerSatz(rate);
  const land = (kunde?.land || "DE").toUpperCase();
  if (!istEU(land)) return "G";
  if (land !== "DE" && kunde?.ustId) return "K";
  return "Z0";
}

/**
 * Rechnungsentwurf aus einer Bestellung.
 * @param opts.firma        eigene Firmendaten (company)
 * @param opts.kunde        Ergebnis von kundeAusBestellung().kunde
 * @param opts.standardSatz Steuersatz, wenn Shopify keine Steuerzeilen liefert (z. B. Kleinunternehmer: "KU")
 * Liefert { doc, warnungen[], abweichungCent }.
 */
export function rechnungAusBestellung(b, { firma = {}, kunde, datum, zahlungszielTage = 0, layoutId = "", now = Date.now(), standardFall = "", sprache = "", steuerfallFest = "", texte = null, extras = [] } = {}) {
  const en = (sprache || b.sprache) === "en";
  const warnungen = [];
  const zeilen = [
    ...b.positionen.filter((p) => p.menge > 0).map((p) => ({ ...p, art: "artikel" })),
    ...b.versand.map((v) => ({ ...v, art: "versand", menge: 1, sku: "", id: "versand-" + v.titel })),
  ];
  // Gruppen je Steuersatz bilden und Netto exakt bestimmen.
  const gruppen = new Map();
  for (const z of zeilen) {
    // steuerfallFest: Sonderregelung für die ganze Rechnung (z. B. Reiseleistung § 25 UStG), Preise sind dann Endpreise ohne ausgewiesene Steuer.
    const fall = firma.kleinunternehmer ? "KU" : steuerfallFest || (fallFuer(z.steuersatz, kunde) || standardFall || "S19");
    if (z.satzOhneSteuer && !firma.kleinunternehmer && !steuerfallFest) warnungen.push(`„${z.titel}“: Shopify nennt ${z.satzOhneSteuer} %, hat aber keine Steuer berechnet. Verwendet: ${fall}. Bitte Steuereinstellung des Produkts in Shopify prüfen.`);
    if (z.steuersatz == null && !firma.kleinunternehmer && !steuerfallFest) warnungen.push(`„${z.titel}“ hat in Shopify keinen Steuersatz, verwendet: ${fall}.`);
    if (!gruppen.has(fall)) gruppen.set(fall, []);
    gruppen.get(fall).push(z);
  }
  const positionen = [];
  for (const [fall, zs] of gruppen) {
    const rate = ["KU", "G", "K", "Z0", "R25", "D25A"].includes(fall) ? 0 : (zs[0].steuersatz ?? 19);
    let nettoZeilen;
    if (b.preiseBrutto) {
      const brutto = summe(zs, (z) => z.summeCent);
      nettoZeilen = verteile(nettoFuerBrutto(brutto, rate), zs.map((z) => Math.max(0, z.summeCent)));
    } else {
      nettoZeilen = zs.map((z) => z.summeCent);
    }
    zs.forEach((z, i) => {
      const n = nettoZeilen[i];
      positionen.push(positionMitExtras({
        id: `shopify-${b.id}-${z.id}`, typ: "artikel",
        bezeichnung: z.titel, langtext: z.rabattCent ? `inkl. Rabatt ${(z.rabattCent / 100).toFixed(2).replace(".", ",")} €` : "",
        artikelNr: z.sku || "", menge: z.menge, einheit: "H87",
        // Einzelpreis darf Bruchteile von Cent haben, damit Menge × Preis = Zeilennetto exakt ist.
        einzelpreisCent: z.menge ? n / z.menge : n, rabattProzent: "",
        steuerfall: fall, quelle: z.art,
      }, extras)); // Kunden-Extras (nur wenn für den Mandanten freigeschaltet)
    });
  }
  const d = datum || new Date(now).toISOString().slice(0, 10);
  const doc = {
    id: `shopify-re-${b.shop || "shop"}-${b.id}`, art: "rechnung", status: "entwurf", nummer: "",
    datum: d, leistungVon: (b.erstelltAm || d).slice(0, 10), leistungBis: "",
    kundeId: kunde?.id || "", kunde: kunde || null, firma,
    lieferadresse: b.lieferadresse && JSON.stringify(b.lieferadresse) !== JSON.stringify(b.rechnungsadresse) ? b.lieferadresse : null,
    positionen, rabattProzent: "", zahlungszielTage, skonto: { tage: "", prozent: "" },
    bereitsGezahltCent: b.zahlstatus === "paid" || b.zahlstatus === "partially_refunded" || b.zahlstatus === "refunded" ? b.summeCent - Math.max(0, b.offenCent) : 0,
    bezug: `${en ? "Order" : "Bestellung"} ${b.nummer}`, sprache: en ? "en" : "de", layoutId,
    // Ohne mitgegebene Texte gelten die Texte des Layouts (gewähltes oder Standard-Layout). Keine eingebauten Ersatztexte.
    texte: texte && (texte.vor != null || texte.nach != null) ? { vor: texte.vor ?? "", nach: texte.nach ?? "" } : undefined,
    bestellung: { quelle: "shopify", shop: b.shop, id: b.id, nummer: b.nummer, datum: b.erstelltAm, zahlart: zahlartText(b.zahlarten), tags: b.tags, notiz: b.notiz || "", bezahltAm: b.bezahltAm || null, versendetAm: b.versendetAm || null, tracking: b.tracking || [] },
    createdAt: now, updatedAt: now,
  };
  const s = berechne(doc);
  let abweichungCent = b.preiseBrutto ? s.bruttoCent - b.summeCent : 0;
  // Bis 2 Cent (Steuer je Zeile vs. je Satz) als Rundungsbetrag ausweisen, dann passt der
  // Zahlbetrag exakt zum Shopify-Betrag. Größere Abweichungen muss ein Mensch prüfen.
  if (abweichungCent && Math.abs(abweichungCent) <= 2) { doc.rundungCent = -abweichungCent; if (doc.bereitsGezahltCent) doc.bereitsGezahltCent = b.summeCent - Math.max(0, b.offenCent); abweichungCent = 0; }
  if (abweichungCent) warnungen.push(`Summe weicht um ${abweichungCent} Cent vom Shopify-Betrag ab.`);
  if (b.waehrung !== "EUR") warnungen.push(`Bestellung in ${b.waehrung}: bitte Währung prüfen.`);
  if (!b.rechnungsadresse?.strasse && !b.rechnungsadresse?.ort) warnungen.push("Bestellung hat keine Rechnungsadresse.");
  return { doc, warnungen, abweichungCent };
}

/** Erstattung (Shopify-Refund) → Gutschrift-Entwurf mit negativen Beträgen. */
export function gutschriftAusErstattung(b, erstattung, rechnung, { now = Date.now(), datum } = {}) {
  const posById = new Map((rechnung?.positionen || []).map((p) => [p.id, p]));
  const positionen = erstattung.positionen.map((r) => {
    const p = posById.get(`shopify-${b.id}-${r.positionId}`) || {};
    return { id: `refund-${erstattung.id}-${r.positionId}`, typ: "artikel", bezeichnung: p.bezeichnung || "Erstattung", artikelNr: p.artikelNr || "",
      menge: r.menge, einheit: "H87", einzelpreisCent: -(r.menge ? r.nettoCent / r.menge : r.nettoCent), steuerfall: p.steuerfall || "S19" };
  });
  const s = berechne({ positionen });
  const rest = -erstattung.summeCent - s.bruttoCent; // z. B. erstatteter Versand ohne Position
  if (Math.abs(rest) > 1) {
    const fall = rechnung?.positionen?.[0]?.steuerfall || "S19";
    const rate = fall.startsWith("S") ? (fall === "S7" ? 7 : fall === "S19" ? 19 : Number(fall.slice(2)) || 19) : 0;
    const netto = -nettoFuerBrutto(-rest, rate);
    positionen.push({ id: `refund-${erstattung.id}-rest`, typ: "artikel", bezeichnung: "Erstattung (Versand/Sonstiges)", menge: 1, einheit: "H87", einzelpreisCent: netto, steuerfall: fall });
  }
  const d = datum || new Date(now).toISOString().slice(0, 10);
  return {
    id: `shopify-gs-${b.shop || "shop"}-${erstattung.id}`, art: "gutschrift", status: "entwurf", nummer: "",
    datum: d, leistungVon: (rechnung?.leistungVon || d), kundeId: rechnung?.kundeId || "", kunde: rechnung?.kunde || null, firma: rechnung?.firma || {},
    positionen, zahlungszielTage: 0, bezug: `Erstattung zu Bestellung ${b.nummer}`, bezugNummer: rechnung?.nummer || "",
    vorgaengerIds: rechnung ? [rechnung.id] : [], sprache: rechnung?.sprache || "de",
    bestellung: rechnung?.bestellung || { quelle: "shopify", shop: b.shop, id: b.id, nummer: b.nummer },
    createdAt: now, updatedAt: now,
  };
}

// Musterbestellung für Test-E-Mails und Probeläufe ohne echte Daten.
export function beispielBestellung() {
  return bestellungAusShopify({
    id: "gid://shopify/Order/1001", name: "#1001", email: "kundin@example.com", createdAt: "2026-11-30T10:00:00Z",
    displayFinancialStatus: "PAID", displayFulfillmentStatus: "UNFULFILLED", currencyCode: "EUR", taxesIncluded: true,
    customerLocale: "de-DE", tags: ["Merch"], paymentGatewayNames: ["paypal"],
    totalPriceSet: { shopMoney: { amount: "54.89" } }, totalTaxSet: { shopMoney: { amount: "8.76" } }, totalOutstandingSet: { shopMoney: { amount: "0.00" } },
    billingAddress: { firstName: "Anna", lastName: "Muster", address1: "Musterweg 1", zip: "10115", city: "Berlin", countryCodeV2: "DE" },
    shippingAddress: { firstName: "Anna", lastName: "Muster", address1: "Musterweg 1", zip: "10115", city: "Berlin", countryCodeV2: "DE" },
    customer: { id: "gid://shopify/Customer/77", email: "kundin@example.com", numberOfOrders: "3", amountSpent: { amount: "112.40" } },
    lineItems: { edges: [
      { node: { id: "gid://shopify/LineItem/1", title: "Tour-Shirt", variantTitle: "M / Schwarz", sku: "TS-M-BLK", quantity: 2, requiresShipping: true, originalTotalSet: { shopMoney: { amount: "49.90" } }, discountAllocations: [], taxLines: [{ rate: 0.19, priceSet: { shopMoney: { amount: "7.97" } } }] } },
    ] },
    shippingLines: { edges: [{ node: { title: "DHL Paket", originalPriceSet: { shopMoney: { amount: "4.99" } }, discountAllocations: [], taxLines: [{ rate: 0.19, priceSet: { shopMoney: { amount: "0.80" } } }] } }] },
    transactions: [{ kind: "SALE", status: "SUCCESS", processedAt: "2026-11-30T10:00:05Z", amountSet: { shopMoney: { amount: "54.89" } } }],
    refunds: [],
  }, { shop: "beispiel.myshopify.com" });
}
