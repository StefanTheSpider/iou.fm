// E-Rechnung ausstellen: XRechnung 3.0 (UBL 2.1 und UN/CEFACT CII D16B) sowie das
// CII-XML für ZUGFeRD 2.x / Factur-X Profil EN 16931.
//
// Grundsatz: Das XML entsteht IMMER aus den strukturierten Belegdaten (festgeschriebener
// Beleg mit eingefrorenen Summen), nie aus frei gestaltetem Layout-Text. Profile MINIMUM und
// BASIC-WL werden bewusst nicht angeboten – sie sind keine E-Rechnung im Sinne des § 14 UStG.
import { berechne, faelligAm, skontoBis, ARTEN, zaehltMit } from "../kreislauf/documents.js";
import { steuerfall } from "../kreislauf/tax.js";
import { renderTemplate } from "../kreislauf/placeholders.js";

// Freitexte (BT-22): Einleitung, Pflicht-/Steuerhinweise, Zahlart-Texte, Schlusstext – immer mit
// ersetzten Platzhaltern. Festgeschriebene Belege nutzen die beim Festschreiben eingefrorenen Texte.
export function belegNotizen(doc, s) {
  const tg = doc.texteGerendert || {};
  const ctx = { doc, firma: doc.firma || {}, kunde: doc.kunde || {}, heute: doc.datum, sprache: doc.sprache === "en" ? "en" : "de" };
  const r = (k) => (tg[k] != null ? tg[k] : doc.texte?.[k] ? renderTemplate(doc.texte[k], ctx) : "");
  return [r("vor"), ...(s.hinweise || []), ...(tg.zahlart || []), r("nach")].filter((t) => t && String(t).trim());
}
const bestellRef = (doc) => doc.bezugAuftrag || doc.bestellung?.nummer || "";

export const FORMATE = {
  "xrechnung-cii": { label: "XRechnung (CII)", syntax: "cii", guideline: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" },
  "xrechnung-ubl": { label: "XRechnung (UBL)", syntax: "ubl", guideline: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" },
  "zugferd-en16931": { label: "ZUGFeRD 2 / Factur-X (EN 16931)", syntax: "cii", guideline: "urn:cen.eu:en16931:2017" },
};
export const VERBOTENE_PROFILE = ["minimum", "basicwl", "basic-wl"];

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
export const x = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"']/g, (c) => ESC[c]);
export const amt = (cent) => { const c = Math.round(Number(cent) || 0); const s = c < 0 ? "-" : ""; const a = Math.abs(c); return `${s}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`; };
const qty = (n) => { const v = Number(String(n).replace(",", ".")) || 0; return String(Math.round(v * 10000) / 10000); };
const rate = (r) => (Number(r) || 0).toFixed(2);
const ymd = (iso) => String(iso || "").replace(/-/g, "").slice(0, 8);
const cleanIban = (s) => String(s || "").replace(/\s+/g, "").toUpperCase();
const name = (k = {}) => k.firma || [k.vorname, k.nachname].filter(Boolean).join(" ") || k.name || "";

// Skonto-Angabe im XRechnung-Format (KoSIT-Konvention im Freitext der Zahlungsbedingungen).
export function skontoText(doc, s) {
  if (!doc.skonto?.prozent || !doc.skonto?.tage) return "";
  const p = (Number(String(doc.skonto.prozent).replace(",", ".")) || 0).toFixed(2);
  return `#SKONTO#TAGE=${Number(doc.skonto.tage)}#PROZENT=${p}#BASISBETRAG=${amt(s.bruttoCent)}#\n`;
}
export function zahlungsbedingungen(doc, s) {
  const due = doc.faelligAm || faelligAm(doc);
  const lines = [];
  const de = (iso) => iso.split("-").reverse().join(".");
  if (doc.skonto?.prozent && doc.skonto?.tage) lines.push(`Bei Zahlung bis ${de(skontoBis(doc))} ${doc.skonto.prozent} % Skonto.`);
  if (due) lines.push(`Zahlbar bis ${de(due)} ohne Abzug.`);
  return skontoText(doc, s) + lines.join(" ");
}

// Vorabprüfung speziell für die E-Rechnung (zusätzlich zu § 14 UStG): Pflichtfelder der
// XRechnung (BR-DE-*) und der Steuerkategorien (BR-AE/-IC/-E).
export function pruefeEInvoice(doc, format = "xrechnung-cii") {
  const errors = [], warnings = [];
  const fmt = FORMATE[format];
  if (!fmt) errors.push(`Unbekanntes E-Rechnungsformat „${format}“.`);
  if (VERBOTENE_PROFILE.includes(String(format).toLowerCase())) errors.push("Die ZUGFeRD-Profile MINIMUM und BASIC-WL sind keine gültige E-Rechnung.");
  if (!ARTEN[doc.art]?.istRechnung) errors.push("Nur Rechnungen, Stornos und Gutschriften werden als E-Rechnung ausgegeben.");
  if (!doc.lockedAt) errors.push("Beleg ist noch nicht festgeschrieben.");
  const f = doc.firma || {}, k = doc.kunde || {};
  const xr = String(format).startsWith("xrechnung");
  if (xr) {
    if (!f.ort || !f.plz) errors.push("BR-DE-3/4: Ort und PLZ deiner Firma fehlen.");
    if (!(f.ansprechpartner || f.geschaeftsfuehrer || f.name)) errors.push("BR-DE-5: Ansprechpartner deiner Firma fehlt.");
    if (!f.telefon) errors.push("BR-DE-6: Telefonnummer deiner Firma fehlt (Pflicht in der XRechnung).");
    if (!f.email) errors.push("BR-DE-7: E-Mail-Adresse deiner Firma fehlt (Pflicht in der XRechnung).");
    if (!(k.eRechnungEmail || k.email)) errors.push("Elektronische Adresse des Kunden (BT-49) fehlt: bitte E-Mail für den E-Rechnungs-Empfang hinterlegen.");
    if (!k.ort || !k.plz) errors.push("BR-DE-8/9: Ort und PLZ des Kunden fehlen.");
  }
  if (!cleanIban(f.bank?.iban)) errors.push("BR-DE-1/BR-DE-23: IBAN für die Zahlung fehlt.");
  const kats = new Set((doc.positionen || []).filter(zaehltMit).map((p) => steuerfall(p.steuerfall).code));
  if (kats.has("AE") && !(k.ustId || k.steuernummer)) warnings.push("BR-AE-02: Für § 13b sollte die USt-IdNr. oder Steuernummer des Kunden angegeben sein.");
  if (kats.has("K") && !k.ustId) errors.push("BR-IC-02: USt-IdNr. des Kunden fehlt (innergemeinschaftlich).");
  if ((kats.has("AE") || kats.has("K")) && !f.ustId) errors.push("BR-AE-02/BR-IC-02: Für § 13b bzw. innergemeinschaftliche Leistungen braucht deine Firma eine USt-IdNr.");
  if (kats.has("K") && !(doc.leistungVon)) errors.push("BR-IC-11: Liefer- bzw. Leistungsdatum fehlt.");
  if (!f.ustId && !f.steuernummer) errors.push("BR-CO-26: USt-IdNr. oder Steuernummer deiner Firma fehlt.");
  return { ok: errors.length === 0, errors, warnings };
}

function summenFuer(doc) { return doc.summen ? { ...doc.summen, positionen: doc.positionen } : berechne(doc); }
const buyerRef = (doc) => doc.kunde?.leitwegId || doc.kunde?.nr || doc.nummer;
const typeCode = (doc) => ARTEN[doc.art].typeCode;

// ---------------------------------------------------------------- CII (D16B) ---
export function buildCii(doc, format = "xrechnung-cii") {
  const fmt = FORMATE[format];
  const s = summenFuer(doc);
  const f = doc.firma || {}, k = doc.kunde || {}, cur = doc.waehrung || "EUR";
  const lines = s.positionen.filter(zaehltMit);
  const fall = (p) => steuerfall(p.steuerfall);
  const out = [];
  const o = (l) => out.push(l);
  o('<?xml version="1.0" encoding="UTF-8"?>');
  o('<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">');
  o("  <rsm:ExchangedDocumentContext>");
  o("    <ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>");
  o(`    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${x(fmt.guideline)}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>`);
  o("  </rsm:ExchangedDocumentContext>");
  o("  <rsm:ExchangedDocument>");
  o(`    <ram:ID>${x(doc.nummer)}</ram:ID>`);
  o(`    <ram:TypeCode>${typeCode(doc)}</ram:TypeCode>`);
  o(`    <ram:IssueDateTime><udt:DateTimeString format="102">${ymd(doc.datum)}</udt:DateTimeString></ram:IssueDateTime>`);
  const notes = belegNotizen(doc, s);
  for (const n of notes) o(`    <ram:IncludedNote><ram:Content>${x(n)}</ram:Content></ram:IncludedNote>`);
  if (f.registergericht || f.hrb) o(`    <ram:IncludedNote><ram:Content>${x([f.registergericht, f.hrb, f.geschaeftsfuehrer ? "Geschäftsführer: " + f.geschaeftsfuehrer : ""].filter(Boolean).join(", "))}</ram:Content><ram:SubjectCode>REG</ram:SubjectCode></ram:IncludedNote>`);
  o("  </rsm:ExchangedDocument>");
  o("  <rsm:SupplyChainTradeTransaction>");
  lines.forEach((p, i) => {
    const c = fall(p);
    o("    <ram:IncludedSupplyChainTradeLineItem>");
    o(`      <ram:AssociatedDocumentLineDocument><ram:LineID>${i + 1}</ram:LineID></ram:AssociatedDocumentLineDocument>`);
    o("      <ram:SpecifiedTradeProduct>");
    if (p.artikelNr) o(`        <ram:SellerAssignedID>${x(p.artikelNr)}</ram:SellerAssignedID>`);
    o(`        <ram:Name>${x(p.bezeichnung)}</ram:Name>`);
    if (p.langtext) o(`        <ram:Description>${x(p.langtext)}</ram:Description>`);
    o("      </ram:SpecifiedTradeProduct>");
    o("      <ram:SpecifiedLineTradeAgreement>");
    o(`        <ram:NetPriceProductTradePrice><ram:ChargeAmount>${amt(Math.abs(p.einzelpreisCent))}</ram:ChargeAmount></ram:NetPriceProductTradePrice>`);
    o("      </ram:SpecifiedLineTradeAgreement>");
    const q = (Number(p.einzelpreisCent) || 0) < 0 ? -Math.abs(Number(String(p.menge).replace(",", "."))) : p.menge;
    o(`      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${x(p.einheit || "H87")}">${qty(q)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>`);
    o("      <ram:SpecifiedLineTradeSettlement>");
    o(`        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${c.code}</ram:CategoryCode><ram:RateApplicablePercent>${rate(c.rate)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>`);
    const brutto = Math.round((Number(String(q).replace(",", ".")) || 0) * Math.abs(Number(p.einzelpreisCent) || 0));
    const lineDisc = brutto - p.nettoCent;
    if (lineDisc) o(`        <ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>${amt(lineDisc)}</ram:ActualAmount><ram:Reason>Rabatt ${x(p.rabattProzent)} %</ram:Reason></ram:SpecifiedTradeAllowanceCharge>`);
    o(`        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${amt(p.nettoCent)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>`);
    o("      </ram:SpecifiedLineTradeSettlement>");
    o("    </ram:IncludedSupplyChainTradeLineItem>");
  });
  // Agreement (Verkäufer/Käufer)
  o("    <ram:ApplicableHeaderTradeAgreement>");
  o(`      <ram:BuyerReference>${x(buyerRef(doc))}</ram:BuyerReference>`);
  o("      <ram:SellerTradeParty>");
  o(`        <ram:Name>${x(f.name)}</ram:Name>`);
  if (f.registergericht || f.hrb) o(`        <ram:SpecifiedLegalOrganization><ram:ID>${x([f.hrb, f.registergericht].filter(Boolean).join(" "))}</ram:ID></ram:SpecifiedLegalOrganization>`);
  o(`        <ram:DefinedTradeContact><ram:PersonName>${x(f.ansprechpartner || f.geschaeftsfuehrer || f.name)}</ram:PersonName><ram:TelephoneUniversalCommunication><ram:CompleteNumber>${x(f.telefon)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication><ram:EmailURIUniversalCommunication><ram:URIID>${x(f.email)}</ram:URIID></ram:EmailURIUniversalCommunication></ram:DefinedTradeContact>`);
  o(`        <ram:PostalTradeAddress><ram:PostcodeCode>${x(f.plz)}</ram:PostcodeCode><ram:LineOne>${x(f.strasse)}</ram:LineOne><ram:CityName>${x(f.ort)}</ram:CityName><ram:CountryID>${x(f.land || "DE")}</ram:CountryID></ram:PostalTradeAddress>`);
  if (f.email) o(`        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(f.email)}</ram:URIID></ram:URIUniversalCommunication>`);
  if (f.ustId) o(`        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(f.ustId)}</ram:ID></ram:SpecifiedTaxRegistration>`);
  if (f.steuernummer) o(`        <ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${x(f.steuernummer)}</ram:ID></ram:SpecifiedTaxRegistration>`);
  o("      </ram:SellerTradeParty>");
  o("      <ram:BuyerTradeParty>");
  if (k.nr) o(`        <ram:ID>${x(k.nr)}</ram:ID>`);
  o(`        <ram:Name>${x(name(k))}</ram:Name>`);
  o(`        <ram:PostalTradeAddress><ram:PostcodeCode>${x(k.plz)}</ram:PostcodeCode><ram:LineOne>${x(k.strasse)}</ram:LineOne><ram:CityName>${x(k.ort)}</ram:CityName><ram:CountryID>${x(k.land || "DE")}</ram:CountryID></ram:PostalTradeAddress>`);
  const bmail = k.eRechnungEmail || k.email;
  if (bmail) o(`        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(bmail)}</ram:URIID></ram:URIUniversalCommunication>`);
  if (k.ustId) o(`        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(k.ustId)}</ram:ID></ram:SpecifiedTaxRegistration>`);
  o("      </ram:BuyerTradeParty>");
  if (bestellRef(doc)) o(`      <ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${x(bestellRef(doc))}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>`);
  o("    </ram:ApplicableHeaderTradeAgreement>");
  // Delivery
  o("    <ram:ApplicableHeaderTradeDelivery>");
  const l = doc.lieferadresse;
  if (l && (l.strasse || l.ort)) o(`      <ram:ShipToTradeParty><ram:Name>${x(l.name || name(k))}</ram:Name><ram:PostalTradeAddress><ram:PostcodeCode>${x(l.plz)}</ram:PostcodeCode><ram:LineOne>${x(l.strasse)}</ram:LineOne><ram:CityName>${x(l.ort)}</ram:CityName><ram:CountryID>${x(l.land || k.land || "DE")}</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>`);
  else if (s.steuern.some((t) => t.code === "K")) o(`      <ram:ShipToTradeParty><ram:PostalTradeAddress><ram:CountryID>${x(k.land || "DE")}</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>`);
  if (doc.leistungVon && !doc.leistungBis) o(`      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${ymd(doc.leistungVon)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>`);
  o("    </ram:ApplicableHeaderTradeDelivery>");
  // Settlement
  o("    <ram:ApplicableHeaderTradeSettlement>");
  o(`      <ram:PaymentReference>${x(doc.nummer)}</ram:PaymentReference>`);
  o(`      <ram:InvoiceCurrencyCode>${x(cur)}</ram:InvoiceCurrencyCode>`);
  o(`      <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${x(cleanIban(f.bank?.iban))}</ram:IBANID>${f.bank?.inhaber ? `<ram:AccountName>${x(f.bank.inhaber)}</ram:AccountName>` : ""}</ram:PayeePartyCreditorFinancialAccount>${f.bank?.bic ? `<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${x(f.bank.bic)}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>` : ""}</ram:SpecifiedTradeSettlementPaymentMeans>`);
  for (const t of s.steuern) {
    const c = steuerfall(t.fall);
    const reason = c.code !== "S" && c.code !== "Z" ? `<ram:ExemptionReason>${x(c.hinweis || c.label)}</ram:ExemptionReason>` : "";
    const reasonCode = c.vatex ? `<ram:ExemptionReasonCode>${c.vatex}</ram:ExemptionReasonCode>` : "";
    o(`      <ram:ApplicableTradeTax><ram:CalculatedAmount>${amt(t.steuerCent)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${reason}<ram:BasisAmount>${amt(t.basisCent)}</ram:BasisAmount><ram:CategoryCode>${t.code}</ram:CategoryCode>${reasonCode}<ram:RateApplicablePercent>${rate(t.rate)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>`);
  }
  if (doc.leistungVon && doc.leistungBis) o(`      <ram:BillingSpecifiedPeriod><ram:StartDateTime><udt:DateTimeString format="102">${ymd(doc.leistungVon)}</udt:DateTimeString></ram:StartDateTime><ram:EndDateTime><udt:DateTimeString format="102">${ymd(doc.leistungBis)}</udt:DateTimeString></ram:EndDateTime></ram:BillingSpecifiedPeriod>`);
  for (const t of s.steuern) if (t.rabattCent) o(`      <ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>${amt(t.rabattCent)}</ram:ActualAmount><ram:Reason>Rabatt ${x(doc.rabattProzent)} %</ram:Reason><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${t.code}</ram:CategoryCode><ram:RateApplicablePercent>${rate(t.rate)}</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`);
  const due = doc.faelligAm || faelligAm(doc);
  o(`      <ram:SpecifiedTradePaymentTerms><ram:Description>${x(zahlungsbedingungen(doc, s))}</ram:Description>${due ? `<ram:DueDateDateTime><udt:DateTimeString format="102">${ymd(due)}</udt:DateTimeString></ram:DueDateDateTime>` : ""}</ram:SpecifiedTradePaymentTerms>`);
  o("      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>");
  o(`        <ram:LineTotalAmount>${amt(s.summePositionenCent)}</ram:LineTotalAmount>`);
  o(`        <ram:AllowanceTotalAmount>${amt(s.rabattCent)}</ram:AllowanceTotalAmount>`);
  o(`        <ram:TaxBasisTotalAmount>${amt(s.nettoCent)}</ram:TaxBasisTotalAmount>`);
  o(`        <ram:TaxTotalAmount currencyID="${x(cur)}">${amt(s.steuerCent)}</ram:TaxTotalAmount>`);
  if (s.rundungCent) o(`        <ram:RoundingAmount>${amt(s.rundungCent)}</ram:RoundingAmount>`);
  o(`        <ram:GrandTotalAmount>${amt(s.bruttoCent)}</ram:GrandTotalAmount>`);
  o(`        <ram:TotalPrepaidAmount>${amt(s.bereitsGezahltCent)}</ram:TotalPrepaidAmount>`);
  o(`        <ram:DuePayableAmount>${amt(s.offenCent)}</ram:DuePayableAmount>`);
  o("      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>");
  if (doc.bezugNummer && (doc.art === "storno" || doc.art === "gutschrift")) o(`      <ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${x(doc.bezugNummer)}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>`);
  o("    </ram:ApplicableHeaderTradeSettlement>");
  o("  </rsm:SupplyChainTradeTransaction>");
  o("</rsm:CrossIndustryInvoice>");
  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------- UBL 2.1 ---
export function buildUbl(doc, format = "xrechnung-ubl") {
  const fmt = FORMATE[format];
  const s = summenFuer(doc);
  const f = doc.firma || {}, k = doc.kunde || {}, cur = doc.waehrung || "EUR";
  const credit = doc.art === "gutschrift";            // 381 -> UBL CreditNote
  const root = credit ? "CreditNote" : "Invoice";
  const lineTag = credit ? "CreditNoteLine" : "InvoiceLine";
  const qtyTag = credit ? "CreditedQuantity" : "InvoicedQuantity";
  const lines = s.positionen.filter(zaehltMit);
  const A = (cent) => `currencyID="${x(cur)}">${amt(cent)}`;
  const out = [];
  const o = (l) => out.push(l);
  const addr = (a, land) => `<cac:PostalAddress><cbc:StreetName>${x(a.strasse)}</cbc:StreetName><cbc:CityName>${x(a.ort)}</cbc:CityName><cbc:PostalZone>${x(a.plz)}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${x(a.land || land || "DE")}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>`;
  o('<?xml version="1.0" encoding="UTF-8"?>');
  o(`<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`);
  o(`  <cbc:CustomizationID>${x(fmt.guideline)}</cbc:CustomizationID>`);
  o("  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>");
  o(`  <cbc:ID>${x(doc.nummer)}</cbc:ID>`);
  o(`  <cbc:IssueDate>${x(doc.datum)}</cbc:IssueDate>`);
  const due = doc.faelligAm || faelligAm(doc);
  if (due && !credit) o(`  <cbc:DueDate>${x(due)}</cbc:DueDate>`);
  o(`  <cbc:${credit ? "CreditNoteTypeCode" : "InvoiceTypeCode"}>${typeCode(doc)}</cbc:${credit ? "CreditNoteTypeCode" : "InvoiceTypeCode"}>`);
  const notes = belegNotizen(doc, s);
  for (const n of notes) o(`  <cbc:Note>${x(n)}</cbc:Note>`);
  if (doc.leistungVon && !doc.leistungBis) o(`  <cbc:TaxPointDate>${x(doc.leistungVon)}</cbc:TaxPointDate>`);
  o(`  <cbc:DocumentCurrencyCode>${x(cur)}</cbc:DocumentCurrencyCode>`);
  o(`  <cbc:BuyerReference>${x(buyerRef(doc))}</cbc:BuyerReference>`);
  if (doc.leistungVon && doc.leistungBis) o(`  <cac:InvoicePeriod><cbc:StartDate>${x(doc.leistungVon)}</cbc:StartDate><cbc:EndDate>${x(doc.leistungBis)}</cbc:EndDate></cac:InvoicePeriod>`);
  if (bestellRef(doc)) o(`  <cac:OrderReference><cbc:ID>${x(bestellRef(doc))}</cbc:ID></cac:OrderReference>`);
  if (doc.bezugNummer && (doc.art === "storno" || credit)) o(`  <cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${x(doc.bezugNummer)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>`);
  // Verkäufer
  o("  <cac:AccountingSupplierParty><cac:Party>");
  if (f.email) o(`    <cbc:EndpointID schemeID="EM">${x(f.email)}</cbc:EndpointID>`);
  o(`    ${addr(f)}`);
  if (f.ustId) o(`    <cac:PartyTaxScheme><cbc:CompanyID>${x(f.ustId)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>`);
  if (f.steuernummer) o(`    <cac:PartyTaxScheme><cbc:CompanyID>${x(f.steuernummer)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>`);
  const reg = [f.registergericht, f.hrb, f.geschaeftsfuehrer ? "Geschäftsführer: " + f.geschaeftsfuehrer : ""].filter(Boolean).join(", ");
  o(`    <cac:PartyLegalEntity><cbc:RegistrationName>${x(f.name)}</cbc:RegistrationName>${f.hrb ? `<cbc:CompanyID>${x([f.hrb, f.registergericht].filter(Boolean).join(" "))}</cbc:CompanyID>` : ""}${reg ? `<cbc:CompanyLegalForm>${x(reg)}</cbc:CompanyLegalForm>` : ""}</cac:PartyLegalEntity>`);
  o(`    <cac:Contact><cbc:Name>${x(f.ansprechpartner || f.geschaeftsfuehrer || f.name)}</cbc:Name><cbc:Telephone>${x(f.telefon)}</cbc:Telephone><cbc:ElectronicMail>${x(f.email)}</cbc:ElectronicMail></cac:Contact>`);
  o("  </cac:Party></cac:AccountingSupplierParty>");
  // Käufer
  o("  <cac:AccountingCustomerParty><cac:Party>");
  const bmail = k.eRechnungEmail || k.email;
  if (bmail) o(`    <cbc:EndpointID schemeID="EM">${x(bmail)}</cbc:EndpointID>`);
  if (k.nr) o(`    <cac:PartyIdentification><cbc:ID>${x(k.nr)}</cbc:ID></cac:PartyIdentification>`);
  o(`    ${addr(k)}`);
  if (k.ustId) o(`    <cac:PartyTaxScheme><cbc:CompanyID>${x(k.ustId)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>`);
  o(`    <cac:PartyLegalEntity><cbc:RegistrationName>${x(name(k))}</cbc:RegistrationName></cac:PartyLegalEntity>`);
  o("  </cac:Party></cac:AccountingCustomerParty>");
  const l = doc.lieferadresse;
  if ((l && (l.strasse || l.ort)) || s.steuern.some((t) => t.code === "K")) {
    const la = l && (l.strasse || l.ort) ? l : { land: k.land };
    o(`  <cac:Delivery><cac:DeliveryLocation><cac:Address>${la.strasse ? `<cbc:StreetName>${x(la.strasse)}</cbc:StreetName><cbc:CityName>${x(la.ort)}</cbc:CityName><cbc:PostalZone>${x(la.plz)}</cbc:PostalZone>` : ""}<cac:Country><cbc:IdentificationCode>${x(la.land || k.land || "DE")}</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation>${la.name ? `<cac:DeliveryParty><cac:PartyName><cbc:Name>${x(la.name)}</cbc:Name></cac:PartyName></cac:DeliveryParty>` : ""}</cac:Delivery>`);
  }
  o(`  <cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cbc:PaymentID>${x(doc.nummer)}</cbc:PaymentID><cac:PayeeFinancialAccount><cbc:ID>${x(cleanIban(f.bank?.iban))}</cbc:ID>${f.bank?.inhaber ? `<cbc:Name>${x(f.bank.inhaber)}</cbc:Name>` : ""}${f.bank?.bic ? `<cac:FinancialInstitutionBranch><cbc:ID>${x(f.bank.bic)}</cbc:ID></cac:FinancialInstitutionBranch>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>`);
  o(`  <cac:PaymentTerms><cbc:Note>${x(zahlungsbedingungen(doc, s))}</cbc:Note></cac:PaymentTerms>`);
  const taxCat = (t) => { const c = steuerfall(t.fall); return `<cac:TaxCategory><cbc:ID>${c.code}</cbc:ID><cbc:Percent>${rate(c.rate)}</cbc:Percent>${c.vatex ? `<cbc:TaxExemptionReasonCode>${c.vatex}</cbc:TaxExemptionReasonCode>` : ""}${c.code !== "S" && c.code !== "Z" ? `<cbc:TaxExemptionReason>${x(c.hinweis || c.label)}</cbc:TaxExemptionReason>` : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>`; };
  for (const t of s.steuern) if (t.rabattCent) o(`  <cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReason>Rabatt ${x(doc.rabattProzent)} %</cbc:AllowanceChargeReason><cbc:Amount ${A(t.rabattCent)}</cbc:Amount><cac:TaxCategory><cbc:ID>${t.code}</cbc:ID><cbc:Percent>${rate(t.rate)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:AllowanceCharge>`);
  o(`  <cac:TaxTotal><cbc:TaxAmount ${A(s.steuerCent)}</cbc:TaxAmount>`);
  for (const t of s.steuern) o(`    <cac:TaxSubtotal><cbc:TaxableAmount ${A(t.basisCent)}</cbc:TaxableAmount><cbc:TaxAmount ${A(t.steuerCent)}</cbc:TaxAmount>${taxCat(t)}</cac:TaxSubtotal>`);
  o("  </cac:TaxTotal>");
  o(`  <cac:LegalMonetaryTotal><cbc:LineExtensionAmount ${A(s.summePositionenCent)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount ${A(s.nettoCent)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount ${A(s.bruttoCent)}</cbc:TaxInclusiveAmount><cbc:AllowanceTotalAmount ${A(s.rabattCent)}</cbc:AllowanceTotalAmount><cbc:PrepaidAmount ${A(s.bereitsGezahltCent)}</cbc:PrepaidAmount>${s.rundungCent ? `<cbc:PayableRoundingAmount ${A(s.rundungCent)}</cbc:PayableRoundingAmount>` : ""}<cbc:PayableAmount ${A(s.offenCent)}</cbc:PayableAmount></cac:LegalMonetaryTotal>`);
  lines.forEach((p, i) => {
    const c = steuerfall(p.steuerfall);
    const q = (Number(p.einzelpreisCent) || 0) < 0 ? -Math.abs(Number(String(p.menge).replace(",", "."))) : p.menge;
    const brutto = Math.round((Number(String(q).replace(",", ".")) || 0) * Math.abs(Number(p.einzelpreisCent) || 0));
    const disc = brutto - p.nettoCent;
    o(`  <cac:${lineTag}>`);
    o(`    <cbc:ID>${i + 1}</cbc:ID>`);
    o(`    <cbc:${qtyTag} unitCode="${x(p.einheit || "H87")}">${qty(q)}</cbc:${qtyTag}>`);
    o(`    <cbc:LineExtensionAmount ${A(p.nettoCent)}</cbc:LineExtensionAmount>`);
    if (disc) o(`    <cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReason>Rabatt ${x(p.rabattProzent)} %</cbc:AllowanceChargeReason><cbc:Amount ${A(disc)}</cbc:Amount></cac:AllowanceCharge>`);
    o(`    <cac:Item>${p.langtext ? `<cbc:Description>${x(p.langtext)}</cbc:Description>` : ""}<cbc:Name>${x(p.bezeichnung)}</cbc:Name>${p.artikelNr ? `<cac:SellersItemIdentification><cbc:ID>${x(p.artikelNr)}</cbc:ID></cac:SellersItemIdentification>` : ""}<cac:ClassifiedTaxCategory><cbc:ID>${c.code}</cbc:ID><cbc:Percent>${rate(c.rate)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>`);
    o(`    <cac:Price><cbc:PriceAmount ${A(Math.abs(p.einzelpreisCent))}</cbc:PriceAmount></cac:Price>`);
    o(`  </cac:${lineTag}>`);
  });
  o(`</${root}>`);
  return out.join("\n") + "\n";
}

export function buildEInvoice(doc, format = "xrechnung-cii") {
  const p = pruefeEInvoice(doc, format);
  if (!p.ok) { const e = new Error("E-Rechnung nicht möglich:\n- " + p.errors.join("\n- ")); e.errors = p.errors; throw e; }
  const xml = FORMATE[format].syntax === "ubl" ? buildUbl(doc, format) : buildCii(doc, format);
  const ext = format === "zugferd-en16931" ? "factur-x.xml" : `${doc.nummer}.xml`;
  return { xml, format, filename: ext, warnings: p.warnings };
}
