// E-Rechnungs-Kernprüfung nach EN 16931 (Pflichtfelder + Rechen-Konsistenz).
// Kein vollständiges Schematron, aber die zentralen Geschäftsregeln (BR-*), die
// für die deutsche E-Rechnungspflicht praktisch entscheidend sind.
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function validateEInvoice(f = {}) {
  const errors = [], warnings = [];
  const need = (cond, code, msg) => { if (!cond) errors.push(`${code}: ${msg}`); };
  const warn = (cond, code, msg) => { if (!cond) warnings.push(`${code}: ${msg}`); };

  // Pflichtangaben
  need(!!f.invoiceNumber, "BR-2", "Rechnungsnummer fehlt");
  need(!!f.issueDate, "BR-3", "Rechnungsdatum fehlt");
  need(!!f.currency, "BR-5", "Währung fehlt");
  need(!!f.sellerName, "BR-6", "Name des Verkäufers fehlt");
  need(!!f.buyerName, "BR-7", "Name des Käufers fehlt");
  need((f.lineCount || 0) >= 1, "BR-16", "Mindestens eine Rechnungsposition erforderlich");
  warn(!!(f.sellerVatId || f.sellerTaxNo), "BR-CO-26", "USt-IdNr. oder Steuernummer des Verkäufers fehlt");

  // Rechen-Konsistenz (Beträge in Euro als Zahl)
  if (f.lineNetTotal != null && f.taxTotal != null && f.grandTotal != null) {
    need(round2(f.lineNetTotal + f.taxTotal) === round2(f.grandTotal),
      "BR-CO-15", `Netto (${round2(f.lineNetTotal)}) + Steuer (${round2(f.taxTotal)}) ≠ Brutto (${round2(f.grandTotal)})`);
  }
  if (f.grandTotal != null && f.duePayable != null) {
    need(round2(f.grandTotal) === round2(f.duePayable + (f.prepaid || 0)),
      "BR-CO-16", `Zahlbetrag (${round2(f.duePayable)}) passt nicht zum Bruttobetrag (${round2(f.grandTotal)})`);
  }

  // Zahlung
  warn(!!f.iban, "BR-DE-Pay", "Keine IBAN/Zahlungsverbindung gefunden");
  if (f.iban) need(f.ibanValid !== false, "BR-IBAN", "IBAN ungültig (Prüfsumme)");

  return { ok: errors.length === 0, errors, warnings, profile: f.profile || "" };
}

// Kurzlabel für die UI.
export function validationLabel(v) {
  if (!v) return "";
  if (v.ok && !v.warnings.length) return "E-Rechnung geprüft (EN 16931): gültig";
  if (v.ok) return `E-Rechnung gültig · ${v.warnings.length} Hinweis(e)`;
  return `E-Rechnung: ${v.errors.length} Fehler`;
}

// ---------------------------------------------------------------------------
// Vollprüfung einer gelesenen E-Rechnung (Struktur aus src/lib/einvoice/parse.js).
// Deckt die praktisch entscheidenden Geschäfts- und Rechenregeln der EN 16931 und der
// XRechnung (BR-DE) ab. Ersetzt NICHT den offiziellen KoSIT-Validator (Schematron), der
// für ausgehende Rechnungen zusätzlich läuft – für die Eingangsprüfung reicht diese Prüfung,
// um fehlerhafte oder unvollständige Rechnungen sofort zu erkennen.
const KATEGORIEN = new Set(["S", "Z", "E", "AE", "K", "G", "O", "L", "M", "B"]);
const TYPECODES = new Set(["380", "381", "383", "384", "386", "389", "326", "875", "876", "877", "751", "261", "262", "296", "308", "325", "382", "385", "387", "388", "390", "393", "394", "395", "456", "457", "527", "575", "623", "633", "780", "935"]);

export function validateParsedEInvoice(p = {}) {
  const errors = [], warnings = [];
  const need = (c, code, msg) => { if (!c) errors.push(`${code}: ${msg}`); };
  const warn = (c, code, msg) => { if (!c) warnings.push(`${code}: ${msg}`); };
  const T = p.totals || {}, pay = p.payment || {};
  const lines = p.lines || [], taxes = p.taxes || [], allow = p.allowances || [];
  const sumC = (arr) => arr.reduce((n, x) => n + (Number(x) || 0), 0);

  if (p.profile === "minimum" || p.profile === "basicwl")
    errors.push(`PROFIL: ZUGFeRD-Profil ${p.profile.toUpperCase()} ist keine E-Rechnung im Sinne des § 14 UStG – bitte beim Lieferanten eine Rechnung im Profil EN 16931 oder XRechnung anfordern.`);
  need(p.invoiceNumber, "BR-2", "Rechnungsnummer fehlt");
  need(p.issueDate, "BR-3", "Rechnungsdatum fehlt");
  need(TYPECODES.has(String(p.typeCode)), "BR-4", `Rechnungsart (Typcode „${p.typeCode || ""}“) fehlt oder ist unbekannt`);
  need(p.currency, "BR-5", "Währung fehlt");
  need(p.seller?.name, "BR-6", "Name des Verkäufers fehlt");
  need(p.buyer?.name, "BR-7", "Name des Käufers fehlt");
  need(p.seller?.country, "BR-9", "Land des Verkäufers fehlt");
  need(p.buyer?.country, "BR-11", "Land des Käufers fehlt");
  need(T.lineCent != null, "BR-12", "Summe der Positionen fehlt");
  need(T.taxBasisCent != null, "BR-13", "Gesamtbetrag ohne USt fehlt");
  need(T.grandCent != null, "BR-14", "Gesamtbetrag mit USt fehlt");
  need(T.dueCent != null, "BR-15", "Zahlbetrag fehlt");
  need(lines.length >= 1, "BR-16", "Mindestens eine Rechnungsposition erforderlich");
  lines.forEach((l, i) => {
    need(l.name, "BR-25", `Position ${i + 1}: Bezeichnung fehlt`);
    need(l.quantity != null, "BR-22", `Position ${i + 1}: Menge fehlt`);
    need(l.unit, "BR-23", `Position ${i + 1}: Mengeneinheit fehlt`);
    need(l.netAmountCent != null, "BR-24", `Position ${i + 1}: Nettobetrag fehlt`);
    need(l.netPriceCent == null || l.netPriceCent >= 0, "BR-27", `Position ${i + 1}: Einzelpreis darf nicht negativ sein`);
    need(KATEGORIEN.has(l.category), "BR-CO-4", `Position ${i + 1}: Steuerkategorie fehlt oder ist unbekannt`);
  });
  need(!!(p.seller?.vatId || p.seller?.taxNo || taxes.every((x) => x.category === "O")), "BR-CO-26", "USt-IdNr. oder Steuernummer des Verkäufers fehlt");

  // Rechenregeln
  const lineSum = sumC(lines.map((l) => l.netAmountCent));
  if (T.lineCent != null) need(lineSum === T.lineCent, "BR-CO-10", `Summe der Positionen (${eur(lineSum)}) ≠ ausgewiesene Positionssumme (${eur(T.lineCent)})`);
  const allowSum = sumC(allow.filter((a) => !a.charge).map((a) => a.amountCent));
  const chargeSum = sumC(allow.filter((a) => a.charge).map((a) => a.amountCent));
  if (allow.length) {
    need(allowSum === (T.allowanceCent || 0), "BR-CO-11", `Summe der Nachlässe (${eur(allowSum)}) ≠ ausgewiesen (${eur(T.allowanceCent)})`);
    need(chargeSum === (T.chargeCent || 0), "BR-CO-12", `Summe der Zuschläge (${eur(chargeSum)}) ≠ ausgewiesen (${eur(T.chargeCent)})`);
  }
  if (T.lineCent != null && T.taxBasisCent != null)
    need(T.lineCent - (T.allowanceCent || 0) + (T.chargeCent || 0) === T.taxBasisCent, "BR-CO-13", `Netto (${eur(T.taxBasisCent)}) ≠ Positionen − Nachlässe + Zuschläge`);
  if (taxes.length && T.taxCent != null)
    need(sumC(taxes.map((x) => x.taxCent)) === T.taxCent, "BR-CO-14", `Summe der Steuerbeträge je Satz ≠ Steuer gesamt (${eur(T.taxCent)})`);
  if (T.taxBasisCent != null && T.grandCent != null)
    need(T.taxBasisCent + (T.taxCent || 0) === T.grandCent, "BR-CO-15", `Netto (${eur(T.taxBasisCent)}) + Steuer (${eur(T.taxCent)}) ≠ Brutto (${eur(T.grandCent)})`);
  if (T.grandCent != null && T.dueCent != null)
    need(T.grandCent - (T.prepaidCent || 0) + (T.roundingCent || 0) === T.dueCent, "BR-CO-16", `Zahlbetrag (${eur(T.dueCent)}) ≠ Brutto − bereits gezahlt`);
  // Je Steuerkategorie/Satz: Basis = Positionen − Nachlässe + Zuschläge; Steuer = Basis × Satz.
  for (const x of taxes) {
    const key = (o) => o.category === x.category && Number(o.rate) === Number(x.rate);
    const basis = sumC(lines.filter(key).map((l) => l.netAmountCent)) - sumC(allow.filter((a) => !a.charge && key(a)).map((a) => a.amountCent)) + sumC(allow.filter((a) => a.charge && key(a)).map((a) => a.amountCent));
    need(basis === x.basisCent, `BR-${x.category}-08`, `Steuerbasis ${x.category} ${x.rate} % (${eur(x.basisCent)}) passt nicht zu den Positionen (${eur(basis)})`);
    const soll = Math.round((x.basisCent || 0) * x.rate / 100);
    const tol = ["HUF", "JPY", "KRW", "ISK", "CLP"].includes(p.currency) ? 100 : 1; // Währungen ohne Nachkommastellen
    need(Math.abs(soll - (x.taxCent || 0)) <= tol, `BR-${x.category}-09`, `Steuerbetrag ${x.rate} % (${eur(x.taxCent)}) ≠ Basis × Satz (${eur(soll)})`);
    if (["E", "AE", "K", "G", "O"].includes(x.category)) need(x.exemptionReason || x.exemptionCode, `BR-${x.category}-10`, `Befreiungsgrund für Kategorie ${x.category} fehlt`);
    if (x.category === "S") need(x.rate > 0, "BR-S-05", "Normalsatz mit 0 % ist unzulässig");
    if (["AE", "K", "G", "E", "Z"].includes(x.category)) need(!x.taxCent, `BR-${x.category}-09`, `Kategorie ${x.category} darf keine Steuer ausweisen`);
  }
  const cats = new Set(lines.map((l) => `${l.category}|${Number(l.rate)}`));
  for (const c of cats) need(taxes.some((x) => `${x.category}|${Number(x.rate)}` === c), "BR-CO-18", `Für Steuerkategorie ${c.replace("|", " ")} % fehlt die Steueraufschlüsselung`);
  if (taxes.some((x) => x.category === "K")) { need(p.seller?.vatId && p.buyer?.vatId, "BR-IC-02", "Bei innergemeinschaftlicher Lieferung fehlen USt-IdNr. von Verkäufer oder Käufer"); }
  if (taxes.some((x) => x.category === "AE")) need(p.seller?.vatId || p.seller?.taxNo, "BR-AE-02", "Bei § 13b fehlt die Steuer-ID des Verkäufers");

  // Zahlung
  if ((T.dueCent || 0) > 0) (String(p.typeCode) === "381" ? warn : need)(pay.dueDate || pay.terms, "BR-CO-25", "Bei offenem Betrag fehlen Fälligkeitsdatum oder Zahlungsbedingungen");
  if (["58", "30", "31", "42"].includes(pay.meansCode)) need(pay.iban, "BR-50", "Überweisung angegeben, aber keine IBAN");
  warn(!!pay.meansCode, "BR-49", "Zahlungsart fehlt");

  // XRechnung-spezifisch (BR-DE)
  if (p.profile === "xrechnung") {
    need(p.buyerReference, "BR-DE-15", "Leitweg-ID/Käuferreferenz fehlt");
    need(p.seller?.city && p.seller?.zip, "BR-DE-3/4", "Ort/PLZ des Verkäufers fehlen");
    need(p.seller?.contact, "BR-DE-5", "Ansprechpartner des Verkäufers fehlt");
    need(p.seller?.phone, "BR-DE-6", "Telefon des Verkäufers fehlt");
    need(p.seller?.email, "BR-DE-7", "E-Mail des Verkäufers fehlt");
    need(pay.meansCode, "BR-DE-13", "Zahlungsart fehlt");
    need(p.seller?.endpoint, "PEPPOL-EN16931-R020", "Elektronische Adresse des Verkäufers fehlt");
    need(p.buyer?.endpoint, "PEPPOL-EN16931-R010", "Elektronische Adresse des Käufers fehlt");
  }
  return { ok: errors.length === 0, errors, warnings, profile: p.profile || "" };
}
const eur = (c) => (c == null ? "–" : `${(c / 100).toFixed(2).replace(".", ",")} €`);
