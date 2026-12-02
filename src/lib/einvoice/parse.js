// Eingehende E-Rechnung vollständig lesen (EN 16931): ZUGFeRD/Factur-X und XRechnung (CII)
// sowie XRechnung/Peppol (UBL Invoice + CreditNote). Ergebnis ist ein einheitliches Objekt,
// Beträge in Cent. Das Original-XML bleibt unverändert erhalten – es ist das steuerliche
// Original (GoBD); diese Struktur dient nur der Anzeige, Prüfung und Zahlung.
import { parseXml, at, all, kid, kids, t, txt } from "./xml.js";

const cent = (s) => { const v = String(s ?? "").trim(); if (!v) return null; const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : null; };
const num = (s) => { const n = Number(String(s ?? "").trim()); return Number.isFinite(n) ? n : null; };
const d102 = (s) => { const v = String(s || "").trim(); return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : v.slice(0, 10); };

export function detectProfile(guideline = "") {
  const g = guideline.toLowerCase();
  if (g.includes("xrechnung")) return "xrechnung";
  if (g.includes("minimum")) return "minimum";
  if (g.includes("basicwl")) return "basicwl";
  if (g.includes("extended")) return "extended";
  if (g.includes("#compliant#urn:factur-x.eu:1p0:basic") || g.endsWith(":basic")) return "basic";
  if (g.includes("peppol")) return "peppol";
  if (g.includes("en16931")) return "en16931";
  return "unbekannt";
}

// Skonto nach KoSIT-Konvention: #SKONTO#TAGE=7#PROZENT=2.00#
export function parseSkonto(terms = "") {
  const out = [];
  for (const m of String(terms).matchAll(/#SKONTO#TAGE=(\d+)#PROZENT=(\d+(?:\.\d+)?)#(?:BASISBETRAG=(-?\d+(?:\.\d+)?)#)?/g))
    out.push({ tage: +m[1], prozent: +m[2], basisCent: m[3] ? cent(m[3]) : null });
  return out;
}

function party(p, syntax) {
  if (!p) return {};
  if (syntax === "cii") {
    const regs = kids(p, "SpecifiedTaxRegistration").map((r) => kid(r, "ID"));
    const addr = kid(p, "PostalTradeAddress");
    const contact = kid(p, "DefinedTradeContact");
    return {
      id: t(p, "ID"), name: t(p, "Name"),
      vatId: txt(regs.find((r) => r?.attrs.schemeID === "VA")), taxNo: txt(regs.find((r) => r?.attrs.schemeID === "FC")),
      legalId: t(p, "SpecifiedLegalOrganization/ID"),
      street: t(addr, "LineOne"), zip: t(addr, "PostcodeCode"), city: t(addr, "CityName"), country: t(addr, "CountryID"),
      endpoint: t(p, "URIUniversalCommunication/URIID"),
      contact: t(contact, "PersonName"), phone: t(contact, "TelephoneUniversalCommunication/CompleteNumber"), email: t(contact, "EmailURIUniversalCommunication/URIID"),
    };
  }
  const addr = kid(p, "PostalAddress");
  const schemes = kids(p, "PartyTaxScheme");
  const vat = schemes.find((s) => t(s, "TaxScheme/ID") === "VAT");
  const fc = schemes.find((s) => t(s, "TaxScheme/ID") !== "VAT");
  return {
    id: t(p, "PartyIdentification/ID"), name: t(p, "PartyLegalEntity/RegistrationName") || t(p, "PartyName/Name"),
    vatId: t(vat, "CompanyID"), taxNo: t(fc, "CompanyID"), legalId: t(p, "PartyLegalEntity/CompanyID"),
    street: t(addr, "StreetName"), zip: t(addr, "PostalZone"), city: t(addr, "CityName"), country: t(addr, "Country/IdentificationCode"),
    endpoint: t(p, "EndpointID"),
    contact: t(p, "Contact/Name"), phone: t(p, "Contact/Telephone"), email: t(p, "Contact/ElectronicMail"),
  };
}

function parseCii(root) {
  const ctx = kid(root, "ExchangedDocumentContext");
  const docEl = kid(root, "ExchangedDocument");
  const tx = kid(root, "SupplyChainTradeTransaction");
  const agr = kid(tx, "ApplicableHeaderTradeAgreement");
  const del = kid(tx, "ApplicableHeaderTradeDelivery");
  const set = kid(tx, "ApplicableHeaderTradeSettlement");
  const sum = kid(set, "SpecifiedTradeSettlementHeaderMonetarySummation");
  const guideline = t(ctx, "GuidelineSpecifiedDocumentContextParameter/ID");
  const terms = kids(set, "SpecifiedTradePaymentTerms");
  const pm = kids(set, "SpecifiedTradeSettlementPaymentMeans");
  const taxTotals = kids(sum, "TaxTotalAmount");
  const curr = t(set, "InvoiceCurrencyCode");
  const taxTot = taxTotals.find((x) => !x.attrs.currencyID || x.attrs.currencyID === curr) || taxTotals[0];
  return {
    syntax: "cii", guideline, profile: detectProfile(guideline),
    invoiceNumber: t(docEl, "ID"), typeCode: t(docEl, "TypeCode"), issueDate: d102(t(docEl, "IssueDateTime/DateTimeString")),
    notes: kids(docEl, "IncludedNote").map((n) => t(n, "Content")).filter(Boolean),
    currency: curr, buyerReference: t(agr, "BuyerReference"), orderReference: t(agr, "BuyerOrderReferencedDocument/IssuerAssignedID"),
    seller: party(kid(agr, "SellerTradeParty"), "cii"), buyer: party(kid(agr, "BuyerTradeParty"), "cii"),
    deliveryDate: d102(t(del, "ActualDeliverySupplyChainEvent/OccurrenceDateTime/DateTimeString")),
    period: { from: d102(t(set, "BillingSpecifiedPeriod/StartDateTime/DateTimeString")), to: d102(t(set, "BillingSpecifiedPeriod/EndDateTime/DateTimeString")) },
    precedingInvoice: t(set, "InvoiceReferencedDocument/IssuerAssignedID"),
    payment: {
      meansCode: t(pm[0], "TypeCode"), reference: t(set, "PaymentReference"),
      iban: (t(pm[0], "PayeePartyCreditorFinancialAccount/IBANID") || "").replace(/\s+/g, ""), accountName: t(pm[0], "PayeePartyCreditorFinancialAccount/AccountName"),
      bic: t(pm[0], "PayeeSpecifiedCreditorFinancialInstitution/BICID"), mandate: terms.map((x) => t(x, "DirectDebitMandateID")).find(Boolean) || "",
      terms: terms.map((x) => t(x, "Description")).filter(Boolean).join("\n"),
      dueDate: d102(terms.map((x) => t(x, "DueDateDateTime/DateTimeString")).find(Boolean) || ""),
    },
    taxes: kids(set, "ApplicableTradeTax").map((x) => ({ category: t(x, "CategoryCode"), rate: num(t(x, "RateApplicablePercent")) ?? 0, basisCent: cent(t(x, "BasisAmount")), taxCent: cent(t(x, "CalculatedAmount")), exemptionReason: t(x, "ExemptionReason"), exemptionCode: t(x, "ExemptionReasonCode") })),
    allowances: kids(set, "SpecifiedTradeAllowanceCharge").map((x) => ({ charge: t(x, "ChargeIndicator/Indicator") === "true", amountCent: cent(t(x, "ActualAmount")), reason: t(x, "Reason"), category: t(x, "CategoryTradeTax/CategoryCode"), rate: num(t(x, "CategoryTradeTax/RateApplicablePercent")) ?? 0 })),
    lines: kids(tx, "IncludedSupplyChainTradeLineItem").map((li) => {
      const lset = kid(li, "SpecifiedLineTradeSettlement");
      const q = at(li, "SpecifiedLineTradeDelivery/BilledQuantity");
      return { id: t(li, "AssociatedDocumentLineDocument/LineID"), name: t(li, "SpecifiedTradeProduct/Name"), description: t(li, "SpecifiedTradeProduct/Description"), sellerItemId: t(li, "SpecifiedTradeProduct/SellerAssignedID"),
        quantity: num(txt(q)), unit: q?.attrs.unitCode || "", netPriceCent: cent(t(li, "SpecifiedLineTradeAgreement/NetPriceProductTradePrice/ChargeAmount")),
        netAmountCent: cent(t(lset, "SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount")), category: t(lset, "ApplicableTradeTax/CategoryCode"), rate: num(t(lset, "ApplicableTradeTax/RateApplicablePercent")) ?? 0 };
    }),
    totals: { lineCent: cent(t(sum, "LineTotalAmount")), allowanceCent: cent(t(sum, "AllowanceTotalAmount")) ?? 0, chargeCent: cent(t(sum, "ChargeTotalAmount")) ?? 0,
      taxBasisCent: cent(t(sum, "TaxBasisTotalAmount")), taxCent: cent(txt(taxTot)), grandCent: cent(t(sum, "GrandTotalAmount")),
      prepaidCent: cent(t(sum, "TotalPrepaidAmount")) ?? 0, roundingCent: cent(t(sum, "RoundingAmount")) ?? 0, dueCent: cent(t(sum, "DuePayableAmount")) },
  };
}

function parseUbl(root) {
  const credit = root.local === "CreditNote";
  const lm = kid(root, "LegalMonetaryTotal");
  const pm = kids(root, "PaymentMeans");
  const taxTotal = kids(root, "TaxTotal").find((x) => kids(x, "TaxSubtotal").length) || kid(root, "TaxTotal");
  const lineTag = credit ? "CreditNoteLine" : "InvoiceLine";
  const qtyTag = credit ? "CreditedQuantity" : "InvoicedQuantity";
  const guideline = t(root, "CustomizationID");
  return {
    syntax: "ubl", guideline, profile: detectProfile(guideline),
    invoiceNumber: t(root, "ID"), typeCode: t(root, credit ? "CreditNoteTypeCode" : "InvoiceTypeCode"), issueDate: t(root, "IssueDate"),
    notes: kids(root, "Note").map(txt).filter(Boolean),
    currency: t(root, "DocumentCurrencyCode"), buyerReference: t(root, "BuyerReference"), orderReference: t(root, "OrderReference/ID"),
    seller: party(at(root, "AccountingSupplierParty/Party"), "ubl"), buyer: party(at(root, "AccountingCustomerParty/Party"), "ubl"),
    deliveryDate: t(root, "Delivery/ActualDeliveryDate") || t(root, "TaxPointDate"),
    period: { from: t(root, "InvoicePeriod/StartDate"), to: t(root, "InvoicePeriod/EndDate") },
    precedingInvoice: t(root, "BillingReference/InvoiceDocumentReference/ID"),
    payment: {
      meansCode: t(pm[0], "PaymentMeansCode"), reference: t(pm[0], "PaymentID"),
      iban: (t(pm[0], "PayeeFinancialAccount/ID") || "").replace(/\s+/g, ""), accountName: t(pm[0], "PayeeFinancialAccount/Name"),
      bic: t(pm[0], "PayeeFinancialAccount/FinancialInstitutionBranch/ID"), mandate: t(pm[0], "PaymentMandate/ID"),
      terms: kids(root, "PaymentTerms").map((x) => t(x, "Note")).filter(Boolean).join("\n"),
      dueDate: t(root, "DueDate") || t(pm[0], "PaymentDueDate"),
    },
    taxes: kids(taxTotal, "TaxSubtotal").map((x) => ({ category: t(x, "TaxCategory/ID"), rate: num(t(x, "TaxCategory/Percent")) ?? 0, basisCent: cent(t(x, "TaxableAmount")), taxCent: cent(t(x, "TaxAmount")), exemptionReason: t(x, "TaxCategory/TaxExemptionReason"), exemptionCode: t(x, "TaxCategory/TaxExemptionReasonCode") })),
    allowances: kids(root, "AllowanceCharge").map((x) => ({ charge: t(x, "ChargeIndicator") === "true", amountCent: cent(t(x, "Amount")), reason: t(x, "AllowanceChargeReason"), category: t(x, "TaxCategory/ID"), rate: num(t(x, "TaxCategory/Percent")) ?? 0 })),
    lines: kids(root, lineTag).map((li) => {
      const q = kid(li, qtyTag);
      return { id: t(li, "ID"), name: t(li, "Item/Name"), description: t(li, "Item/Description"), sellerItemId: t(li, "Item/SellersItemIdentification/ID"),
        quantity: num(txt(q)), unit: q?.attrs.unitCode || "", netPriceCent: cent(t(li, "Price/PriceAmount")),
        netAmountCent: cent(t(li, "LineExtensionAmount")), category: t(li, "Item/ClassifiedTaxCategory/ID"), rate: num(t(li, "Item/ClassifiedTaxCategory/Percent")) ?? 0 };
    }),
    totals: { lineCent: cent(t(lm, "LineExtensionAmount")), allowanceCent: cent(t(lm, "AllowanceTotalAmount")) ?? 0, chargeCent: cent(t(lm, "ChargeTotalAmount")) ?? 0,
      taxBasisCent: cent(t(lm, "TaxExclusiveAmount")), taxCent: cent(t(taxTotal, "TaxAmount")), grandCent: cent(t(lm, "TaxInclusiveAmount")),
      prepaidCent: cent(t(lm, "PrepaidAmount")) ?? 0, roundingCent: cent(t(lm, "PayableRoundingAmount")) ?? 0, dueCent: cent(t(lm, "PayableAmount")) },
  };
}

// Öffentlich: XML-Text -> strukturierte E-Rechnung (oder Fehler mit verständlicher Meldung).
export function parseEInvoice(xml) {
  const root = parseXml(xml);
  let r;
  if (root.local === "CrossIndustryInvoice") r = parseCii(root);
  else if (root.local === "Invoice" || root.local === "CreditNote") r = parseUbl(root);
  else throw new Error(`Kein bekanntes E-Rechnungsformat (Wurzelelement <${root.local}>).`);
  r.payment.skonto = parseSkonto(r.payment.terms);
  return r;
}
