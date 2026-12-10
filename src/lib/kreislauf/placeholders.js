// Platzhalter-System für Angebote, Rechnungen, Mahnungen, E-Mails und Dateinamen.
//
// EINZIGE Quelle der Wahrheit: die REGISTRY unten. Daraus entstehen automatisch das
// Auswahlmenü im Editor, die Autovervollständigung, die Hilfe-Seite in der App und der
// Abschnitt in der Bedienungsanleitung (placeholderDocsMarkdown). Ein Test prüft, dass
// jeder Platzhalter beschrieben und in der Anleitung erklärt ist.
//
// Syntax (Platzhalternamen englisch in CamelCase, ohne Punkte oder Unterstriche):
//   {CustomerFirstName}                     Wert
//   {DocumentDate:DD.MM.YYYY}               Format (Datum: DD D MM M MMMM YYYY YY KW WT)
//   {DocumentDate+30d}  {Today-1m}          Datumsversatz: d Tage, w Wochen, m Monate, y Jahre
//   {AmountGross:noCurrency}                Betrag ohne €-Zeichen (oder :number für 1149.20)
//   {if HasDiscount}…{else}…{/if}           Bedingung (auch {if not CustomerCompany})
//   {Items}…{ItemTitle}…{/Items}            Schleife über die Positionen
//   {{                                      ein echtes „{“
// Ältere Schreibweisen (deutsche Namen, Punkte, {wenn …}, TT.MM.JJJJ, +30T) werden weiter
// verstanden; platzhalterMigrieren() schreibt sie auf die heutige Form um.
// Sicherheit: kein eval, keine Code-Ausführung; Ausgabe je nach Ziel escaped (HTML-Mail,
// Dateiname). Leere Werte verschwinden, Zeilen die nur aus leeren Platzhaltern bestehen
// ebenfalls.
import { berechne, faelligAm, skontoBis, ARTEN } from "./documents.js";
import { einheitLabel } from "./units.js";
import { steuerfall } from "./tax.js";

import { verwendungszweck } from "./verwendungszweck.js";
export { verwendungszweck };

const D = "dokument", E = "email", F = "dateiname", N = "nummer";
const ALLE = [D, E, F];
const TEXTE = [D, E];

// --- Hilfen für die Werte ----------------------------------------------------
const join = (...xs) => xs.filter((x) => x != null && String(x).trim() !== "").join(" ");
const adresseZeilen = (a = {}) => [a.firma, join(a.titel, a.vorname, a.nachname) || a.name, a.zusatz, a.strasse, join(a.plz, a.ort), a.land && a.land !== "DE" ? a.land : ""].filter((x) => x && String(x).trim()).join("\n");
const anrede = (k = {}) => (k.anrede === "Frau" ? "Frau" : k.anrede === "Herr" ? "Herr" : "");
const foermlich = (k = {}) => {
  const n = join(k.titel, k.nachname);
  if (k.anrede === "Frau" && k.nachname) return `Sehr geehrte Frau ${n}`;
  if (k.anrede === "Herr" && k.nachname) return `Sehr geehrter Herr ${n}`;
  // Shopify kennt keine Anrede: Name bekannt → persönlich statt „Damen und Herren“.
  if (k.nachname && !k.firma) return `Guten Tag ${join(k.vorname, n)}`;
  return "Sehr geehrte Damen und Herren";
};
const summen = (ctx) => ctx._summen || (ctx._summen = ctx.doc?.summen || berechne(ctx.doc || {}));
const bank = (ctx) => ctx.firma?.bank || {};
const lief = (ctx) => ctx.doc?.lieferadresse || ctx.kunde?.adressen?.liefer || null;
const lieferAbweichend = (ctx) => { const l = lief(ctx); return !!(l && (l.strasse || l.ort) && adresseZeilen(l) !== adresseZeilen(ctx.kunde)); };
const faelle = (ctx) => new Set((ctx.doc?.positionen || []).map((p) => p.steuerfall || "S19"));

// typ: text | datum | betrag | zahl | bool | liste
const P = (name, gruppe, typ, beschreibung, beispiel, get, erlaubt = ALLE, alias = []) => ({ name, gruppe, typ, beschreibung, beispiel, get, erlaubt, alias });

const zahlartName = (c, roh) => { if (!roh) return ""; const m = c.firma?.zahlartNamen || {}; const k = Object.keys(m).find((x) => x.toLowerCase() === String(roh).toLowerCase()); return k ? m[k] : roh; };
const artikel = (c) => (c.doc?.positionen || []).filter((p) => (p.typ || p.art || "artikel") !== "versand" && p.typ !== "titel" && Number(p.menge));
const geld = (cent, c) => new Intl.NumberFormat(c.sprache === "en" ? "en-GB" : "de-DE", { style: "currency", currency: c.doc?.waehrung || "EUR" }).format((Number(cent) || 0) / 100).replace(/ /g, " ");
const mengeText = (m) => String(Number(m)).replace(".", ",");
function artikelListe(c, { preis = false, zeilen = false, sku = false } = {}) {
  const xs = artikel(c).map((p) => {
    const name = sku ? (p.artikelNr || p.sku || p.bezeichnung) : p.bezeichnung || p.titel;
    const gesamt = p.bruttoCent ?? p.summeCent ?? Math.round((Number(p.menge) || 0) * (Number(p.einzelpreisCent) || 0) * (1 - (Number(p.rabattProzent) || 0) / 100));
    return `${mengeText(p.menge)} × ${name}${preis ? (zeilen ? ` – ${geld(gesamt, c)}` : ` (${geld(gesamt, c)})`) : ""}`;
  });
  return xs.join(zeilen ? "\n" : ", ");
}

export const REGISTRY = [
  // Firma
  P("CompanyName", "Firma", "text", "Name deiner Firma", "Muster Bau GmbH", (c) => c.firma?.name),
  P("CompanyStreet", "Firma", "text", "Straße und Hausnummer deiner Firma", "Hauptstr. 1", (c) => c.firma?.strasse),
  P("CompanyZip", "Firma", "text", "Postleitzahl deiner Firma", "10115", (c) => c.firma?.plz),
  P("CompanyCity", "Firma", "text", "Ort deiner Firma", "Berlin", (c) => c.firma?.ort),
  P("CompanyAddress", "Firma", "text", "Komplette Anschrift deiner Firma in einer Zeile", "Muster Bau GmbH, Hauptstr. 1, 10115 Berlin", (c) => [c.firma?.name, c.firma?.strasse, join(c.firma?.plz, c.firma?.ort)].filter(Boolean).join(", "), TEXTE),
  P("CompanyPhone", "Firma", "text", "Telefonnummer deiner Firma", "030 123456", (c) => c.firma?.telefon, TEXTE),
  P("CompanyEmail", "Firma", "text", "E-Mail-Adresse deiner Firma", "info@musterbau.de", (c) => c.firma?.email, TEXTE),
  P("CompanyWebsite", "Firma", "text", "Internetseite deiner Firma", "www.musterbau.de", (c) => c.firma?.web, TEXTE),
  P("CompanyVatId", "Firma", "text", "Umsatzsteuer-Identifikationsnummer deiner Firma", "DE123456789", (c) => c.firma?.ustId, TEXTE),
  P("CompanyTaxNumber", "Firma", "text", "Steuernummer deiner Firma", "12/345/67890", (c) => c.firma?.steuernummer, TEXTE),
  P("CompanyRegister", "Firma", "text", "Registergericht und Handelsregisternummer", "Amtsgericht Berlin HRB 12345", (c) => join(c.firma?.registergericht, c.firma?.hrb), TEXTE),
  P("CompanyManagingDirector", "Firma", "text", "Geschäftsführer bzw. Inhaber", "Max Muster", (c) => c.firma?.geschaeftsfuehrer, TEXTE),
  P("CompanyBank", "Firma", "text", "Name deiner Bank", "Berliner Sparkasse", (c) => bank(c).name, TEXTE),
  P("CompanyIban", "Firma", "text", "IBAN deines Geschäftskontos", "DE02 1005 0000 0123 4567 89", (c) => bank(c).iban, TEXTE),
  P("CompanyBic", "Firma", "text", "BIC deines Geschäftskontos", "BELADEBEXXX", (c) => bank(c).bic, TEXTE),

  // Kunde
  P("CustomerNumber", "Kunde", "text", "Die Kundennummer aus deinen Kundendaten", "K-1001", (c) => c.kunde?.nr),
  P("CustomerCompany", "Kunde", "text", "Firmenname des Kunden (leer bei Privatkunden)", "Kunde AG", (c) => c.kunde?.firma),
  P("CustomerSalutation", "Kunde", "text", "Nur das Wort „Frau“ oder „Herr“ (leer, wenn nichts hinterlegt ist)", "Frau", (c) => anrede(c.kunde), TEXTE),
  P("CustomerSalutationFormal", "Kunde", "text", "Fertige Briefanrede, z. B. „Sehr geehrte Frau Dr. Müller“, sonst „Sehr geehrte Damen und Herren“", "Sehr geehrte Frau Dr. Müller", (c) => foermlich(c.kunde), TEXTE),
  P("CustomerTitle", "Kunde", "text", "Akademischer Titel des Kunden, z. B. „Dr.“ (leer, wenn keiner hinterlegt ist)", "Dr.", (c) => c.kunde?.titel, TEXTE),
  P("CustomerFirstName", "Kunde", "text", "Vorname des Kunden bzw. Ansprechpartners", "Anna", (c) => c.kunde?.vorname),
  P("CustomerLastName", "Kunde", "text", "Nachname des Kunden bzw. Ansprechpartners", "Müller", (c) => c.kunde?.nachname),
  P("CustomerName", "Kunde", "text", "Vor- und Nachname des Kunden bzw. Ansprechpartners", "Anna Müller", (c) => join(c.kunde?.vorname, c.kunde?.nachname)),
  P("CustomerCompanyOrName", "Kunde", "text", "Firmenname, sonst Vor- und Nachname", "Kunde AG", (c) => c.kunde?.firma || join(c.kunde?.vorname, c.kunde?.nachname)),
  P("CustomerEmail", "Kunde", "text", "E-Mail-Adresse des Kunden", "anna@kunde.de", (c) => c.kunde?.email, TEXTE),
  P("CustomerPhone", "Kunde", "text", "Telefonnummer des Kunden", "040 987654", (c) => c.kunde?.telefon, TEXTE),
  P("CustomerVatId", "Kunde", "text", "USt-IdNr. des Kunden", "DE987654321", (c) => c.kunde?.ustId, TEXTE),
  P("CustomerLeitwegId", "Kunde", "text", "Leitweg-ID (nur bei Behörden)", "991-12345-67", (c) => c.kunde?.leitwegId, TEXTE),

  // Adressen
  P("InvoiceAddress", "Adressen", "text", "Komplette Rechnungsadresse (mehrzeilig)", "Kunde AG\nWeg 2\n20095 Hamburg", (c) => adresseZeilen(c.kunde), TEXTE),
  P("InvoiceStreet", "Adressen", "text", "Straße der Rechnungsadresse", "Weg 2", (c) => c.kunde?.strasse, TEXTE),
  P("InvoiceZip", "Adressen", "text", "PLZ der Rechnungsadresse", "20095", (c) => c.kunde?.plz, TEXTE),
  P("InvoiceCity", "Adressen", "text", "Ort der Rechnungsadresse", "Hamburg", (c) => c.kunde?.ort, ALLE),
  P("InvoiceCountry", "Adressen", "text", "Land der Rechnungsadresse (Kürzel)", "DE", (c) => c.kunde?.land || "DE", TEXTE),
  P("DeliveryAddress", "Adressen", "text", "Komplette Liefer- bzw. Baustellenadresse (mehrzeilig)", "Baustelle Neubau\nGartenweg 5\n20095 Hamburg", (c) => (lief(c) ? adresseZeilen(lief(c)) : ""), TEXTE, ["Adresse.Baustelle"]),
  P("DeliveryStreet", "Adressen", "text", "Straße der Liefer-/Baustellenadresse", "Gartenweg 5", (c) => lief(c)?.strasse, TEXTE),
  P("DeliveryZip", "Adressen", "text", "PLZ der Liefer-/Baustellenadresse", "20095", (c) => lief(c)?.plz, TEXTE),
  P("DeliveryCity", "Adressen", "text", "Ort der Liefer-/Baustellenadresse", "Hamburg", (c) => lief(c)?.ort, ALLE),
  P("DeliveryCountry", "Adressen", "text", "Land der Lieferadresse (Kürzel), sonst der Rechnungsadresse", "DE", (c) => lief(c)?.land || c.kunde?.land || "DE", TEXTE),
  P("DeliveryName", "Adressen", "text", "Name in der Lieferadresse, sonst Kundenname", "Anna Müller", (c) => (lief(c) ? lief(c).name || join(lief(c).vorname, lief(c).nachname) || lief(c).firma : "") || join(c.kunde?.vorname, c.kunde?.nachname), TEXTE),

  // Beleg
  P("DocumentType", "Rechnung & Beleg", "text", "Art des Belegs, z. B. Rechnung oder Angebot", "Rechnung", (c) => ARTEN[c.doc?.art]?.label, ALLE),
  P("DocumentNumber", "Rechnung & Beleg", "text", "Die vergebene Nummer der Rechnung bzw. des Angebots oder der Gutschrift", "RE-2026-00042", (c) => c.doc?.nummer, ALLE, ["Rechnung.Nummer", "Angebot.Nummer", "Gutschrift.Nummer"]),
  P("DocumentDate", "Rechnung & Beleg", "datum", "Belegdatum (Rechnungs- bzw. Angebotsdatum)", "29.11.2026", (c) => c.doc?.datum, ALLE, ["Rechnung.Datum", "Angebot.Datum"]),
  P("ServiceDateFrom", "Rechnung & Beleg", "datum", "Leistungsdatum bzw. Beginn des Leistungszeitraums", "20.11.2026", (c) => c.doc?.leistungVon, TEXTE),
  P("ServiceDateTo", "Rechnung & Beleg", "datum", "Letzter Tag des Leistungszeitraums", "27.11.2026", (c) => c.doc?.leistungBis, TEXTE),
  P("ServicePeriod", "Rechnung & Beleg", "text", "Leistungsdatum oder Zeitraum „20.11.2026 – 27.11.2026“", "20.11.2026 – 27.11.2026", (c) => { const v = c.doc?.leistungVon, b = c.doc?.leistungBis; return v && b && b !== v ? `${fmtDate(v, "TT.MM.JJJJ")} – ${fmtDate(b, "TT.MM.JJJJ")}` : v ? fmtDate(v, "TT.MM.JJJJ") : ""; }, TEXTE),
  P("DocumentSubject", "Rechnung & Beleg", "text", "Der Betreff bzw. das Bauvorhaben, das am Beleg eingetragen ist", "Neubau EFH Gartenweg 5", (c) => c.doc?.bezug, ALLE, ["Beleg.Bauvorhaben"]),
  P("QuoteNumber", "Rechnung & Beleg", "text", "Nummer des zugehörigen Angebots", "AN-2026-0007", (c) => c.vorgaenger?.angebot || (c.doc?.art === "angebot" ? c.doc?.nummer : ""), TEXTE),
  P("OrderConfirmationNumber", "Rechnung & Beleg", "text", "Nummer der zugehörigen Auftragsbestätigung", "AB-2026-0005", (c) => c.vorgaenger?.auftrag || (c.doc?.art === "auftrag" ? c.doc?.nummer : ""), TEXTE),
  P("OriginalInvoiceNumber", "Rechnung & Beleg", "text", "Nummer der ursprünglichen Rechnung (bei Storno/Gutschrift)", "RE-2026-00041", (c) => c.doc?.bezugNummer, TEXTE),
  P("ValidUntil", "Rechnung & Beleg", "datum", "Datum, bis zu dem das Angebot gilt", "13.12.2026", (c) => c.doc?.gueltigBis, TEXTE, ["Angebot.GueltigBis"]),
  P("EmployeeName", "Rechnung & Beleg", "text", "Name der Person, die den Beleg erstellt bzw. bearbeitet hat", "Max Muster", (c) => c.doc?.bearbeiter, TEXTE),
  // Bestellung (aus Shopify übernommene Belege)
  P("OrderNumber", "Bestellung & Shop", "text", "Die Bestellnummer aus dem Shop, ohne #-Zeichen", "1001", (c) => c.doc?.bestellung?.nummer, ALLE),
  P("OrderDate", "Bestellung & Shop", "datum", "Datum, an dem der Kunde im Shop bestellt hat", "30.11.2026", (c) => c.doc?.bestellung?.datum?.slice(0, 10), TEXTE),
  P("ShopName", "Bestellung & Shop", "text", "Shop, aus dem die Bestellung kommt", "falcon-merch.myshopify.com", (c) => c.doc?.bestellung?.shop, TEXTE),
  P("OrderPaymentMethod", "Bestellung & Shop", "text", "Zahlart der Bestellung, z. B. PayPal", "PayPal", (c) => zahlartName(c, c.doc?.bestellung?.zahlart), TEXTE),
  P("OrderTags", "Bestellung & Shop", "text", "Tags der Bestellung, mit Komma getrennt", "Merch, VIP", (c) => (c.doc?.bestellung?.tags || []).join(", "), TEXTE),
  P("OrderItems", "Bestellung & Shop", "text", "Gekaufte Artikel mit Menge, z. B. „2 × Ticket Konzert“ (ohne Versand)", "2 × Ticket Konzert, 1 × Hotel", (c) => (c.doc?.positionen || []).filter((p) => (p.typ || "artikel") === "artikel" && p.quelle !== "versand" && p.bezeichnung).map((p) => `${String(p.menge ?? 1).replace(".", ",")} × ${p.bezeichnung}`).join(", "), TEXTE),
  P("OrderItemsWithPrices", "Bestellung & Shop", "text", "Gekaufte Artikel mit Menge und Preis in einer Zeile", "2 × Ticket Konzert (49,90 €), 1 × Hotel (120,00 €)", (c) => artikelListe(c, { preis: true }), TEXTE),
  P("OrderItemsWithPricesMultiLine", "Bestellung & Shop", "text", "Gekaufte Artikel mit Menge und Preis, jeder in einer eigenen Zeile", "2 × Ticket Konzert – 49,90 €", (c) => artikelListe(c, { preis: true, zeilen: true }), TEXTE),
  P("OrderItemsSku", "Bestellung & Shop", "text", "Gekaufte Artikel nur mit Artikelnummer und Menge", "2 × TK-01, 1 × HO-02", (c) => artikelListe(c, { sku: true }), TEXTE),
  P("OrderItemCount", "Bestellung & Shop", "zahl", "Anzahl der Positionen der Bestellung (ohne Versand)", "2", (c) => artikel(c).length, TEXTE),
  P("ShippingCost", "Bestellung & Shop", "betrag", "Versandkosten der Bestellung (brutto)", "4,90 €", (c) => (c.doc?.positionen || []).filter((p) => p.typ === "versand" || p.art === "versand").reduce((n, p) => n + (Number(p.bruttoCent ?? p.summeCent ?? Math.round((Number(p.menge) || 1) * (Number(p.einzelpreisCent) || 0))) || 0), 0), TEXTE),
  P("PaidDate", "Bestellung & Shop", "datum", "Datum, an dem die Bestellung bezahlt wurde", "30.11.2026", (c) => c.doc?.bestellung?.bezahltAm?.slice(0, 10), TEXTE),
  P("ShippedDate", "Bestellung & Shop", "datum", "Datum des Versands (sobald versendet)", "01.12.2026", (c) => c.doc?.bestellung?.versendetAm?.slice(0, 10), TEXTE),
  P("TrackingNumber", "Bestellung & Shop", "text", "Sendungsnummer(n) des Versands", "00340434161234567890", (c) => (c.doc?.bestellung?.tracking || []).map((t) => t.nummer).filter(Boolean).join(", "), TEXTE),
  P("TrackingLink", "Bestellung & Shop", "text", "Link(s) zur Sendungsverfolgung", "https://…", (c) => (c.doc?.bestellung?.tracking || []).map((t) => t.link).filter(Boolean).join(", "), TEXTE),
  P("ShippingCarrier", "Bestellung & Shop", "text", "Versanddienstleister, z. B. DHL", "DHL", (c) => [...new Set((c.doc?.bestellung?.tracking || []).map((t) => t.firma).filter(Boolean))].join(", "), TEXTE),
  P("OrderNote", "Bestellung & Shop", "text", "Notiz zur Bestellung aus Shopify", "Bitte als Geschenk verpacken", (c) => c.doc?.bestellung?.notiz, TEXTE),
  P("OrderId", "Bestellung & Shop", "text", "Interne Shopify-ID der Bestellung", "5550123456789", (c) => c.doc?.bestellung?.id, TEXTE),
  P("SalesChannel", "Bestellung & Shop", "text", "Verkaufsplattform, z. B. Shopify", "Shopify", (c) => (c.doc?.bestellung?.quelle === "shopify" ? "Shopify" : c.doc?.bestellung?.quelle || ""), TEXTE),
  P("ShippingCountry", "Bestellung & Shop", "text", "Versandland der Bestellung (Kürzel)", "DE", (c) => lief(c)?.land || c.kunde?.land || "DE", TEXTE),

  // Beträge
  P("AmountNet", "Beträge", "betrag", "Summe aller Positionen ohne Umsatzsteuer, nach Abzug von Rabatten", "968,74 €", (c) => summen(c).nettoCent, TEXTE, ["Rechnung.Netto"]),
  P("AmountTax", "Beträge", "betrag", "Die gesamte Umsatzsteuer des Belegs", "180,46 €", (c) => summen(c).steuerCent, TEXTE, ["Rechnung.Steuer"]),
  P("AmountGross", "Beträge", "betrag", "Der Gesamtbetrag inklusive Umsatzsteuer, den der Kunde zahlen muss", "1.149,20 €", (c) => summen(c).bruttoCent, ALLE, ["Rechnung.Brutto", "Rechnung.Betrag"]),
  P("AmountDiscount", "Beträge", "betrag", "Höhe des Rabatts auf den ganzen Beleg", "96,88 €", (c) => summen(c).rabattCent, TEXTE),
  P("AmountPaid", "Beträge", "betrag", "Was der Kunde bereits gezahlt hat (aus dem Zahlungsabgleich)", "500,00 €", (c) => summen(c).bereitsGezahltCent + (c.bezahltCent || 0), TEXTE),
  P("AmountOpen", "Beträge", "betrag", "Was noch zu zahlen ist: Gesamtbetrag minus bereits Gezahltes (leer, wenn alles bezahlt ist)", "649,20 €", (c) => summen(c).offenCent - (c.bezahltCent || 0), ALLE),
  P("AmountLaborCost35a", "Beträge", "betrag", "Lohnkostenanteil inkl. USt nach § 35a EStG (für Privatkunden)", "523,60 €", (c) => summen(c).lohnanteil35aCent, TEXTE),

  // Zahlung
  P("PaymentMethod", "Zahlung", "text", "Zahlart des Belegs, z. B. Überweisung, PayPal oder Vorkasse (mit deinem eigenen Namen für die Zahlart)", "Überweisung", (c) => zahlartName(c, c.doc?.bestellung?.zahlart || c.doc?.zahlart) || "Überweisung", TEXTE),
  P("PaymentTermDays", "Zahlung", "zahl", "Zahlungsziel als Zahl der Tage, z. B. 14", "14", (c) => c.doc?.zahlungszielTage, TEXTE),
  P("DueDate", "Zahlung", "datum", "Datum, bis zu dem die Rechnung bezahlt sein muss (Belegdatum plus Zahlungsziel)", "13.12.2026", (c) => c.doc?.faelligAm || faelligAm(c.doc || {}), TEXTE),
  P("EarlyPaymentDiscountPercent", "Zahlung", "zahl", "Skonto in Prozent, z. B. 2", "2", (c) => c.doc?.skonto?.prozent, TEXTE),
  P("EarlyPaymentDiscountAmount", "Zahlung", "betrag", "Betrag, den der Kunde bei Zahlung mit Skonto spart", "22,98 €", (c) => summen(c).skontoCent, TEXTE),
  P("EarlyPaymentDiscountUntil", "Zahlung", "datum", "Letzter Tag, an dem der Kunde mit Skonto zahlen darf", "06.12.2026", (c) => skontoBis(c.doc || {}), TEXTE),
  P("PaymentIban", "Zahlung", "text", "IBAN, auf die gezahlt werden soll", "DE02 1005 0000 0123 4567 89", (c) => bank(c).iban, TEXTE),
  P("PaymentReference", "Zahlung", "text", "Verwendungszweck für die Überweisung, wie unter Firma → Verwendungszweck eingestellt (Standard: Bestellnummer / Rechnungsnummer, ohne Bestellung nur die Rechnungsnummer)", "1001 / RE-2026-00042", (c) => verwendungszweck(c.doc || {}, c.sprache, c.doc?.firma || c.firma), TEXTE),
  P("PaymentLink", "Zahlung", "text", "Zahlungslink (falls eingerichtet)", "https://…", (c) => c.links?.zahlung, TEXTE),

  // Positionen (nur in {Items}…{/Items})
  P("ItemPosition", "Positionen", "text", "Laufende Nummer der Position (1, 2, 3 …), nur innerhalb von {Items}", "1", (c) => c.pos?._nr, TEXTE),
  P("ItemSku", "Positionen", "text", "Artikelnummer der Position, nur innerhalb von {Items}", "FL-30", (c) => c.pos?.artikelNr, TEXTE),
  P("ItemTitle", "Positionen", "text", "Bezeichnung der Position, nur innerhalb von {Items}", "Fliesen 30×60", (c) => c.pos?.bezeichnung, TEXTE),
  P("ItemDescription", "Positionen", "text", "Langtext bzw. Beschreibung der Position, nur innerhalb von {Items}", "Feinsteinzeug, anthrazit", (c) => c.pos?.langtext, TEXTE),
  P("ItemQuantity", "Positionen", "zahl", "Menge der Position, nur innerhalb von {Items}", "12,5", (c) => c.pos?.menge, TEXTE),
  P("ItemUnit", "Positionen", "text", "Einheit der Position, z. B. Std., Stk. oder m², nur innerhalb von {Items}", "m²", (c) => einheitLabel(c.pos?.einheit), TEXTE),
  P("ItemUnitPrice", "Positionen", "betrag", "Einzelpreis ohne Umsatzsteuer, nur innerhalb von {Items}", "39,90 €", (c) => c.pos?.einzelpreisCent, TEXTE),
  P("ItemDiscountPercent", "Positionen", "zahl", "Rabatt der Position in Prozent, nur innerhalb von {Items}", "5", (c) => c.pos?.rabattProzent, TEXTE),
  P("ItemTaxRate", "Positionen", "zahl", "Steuersatz der Position in Prozent, nur innerhalb von {Items}", "19", (c) => (c.pos ? steuerfall(c.pos.steuerfall).rate : ""), TEXTE),
  P("ItemTotal", "Positionen", "betrag", "Menge × Einzelpreis abzüglich Rabatt, ohne Umsatzsteuer, nur innerhalb von {Items}", "498,75 €", (c) => c.pos?.nettoCent, TEXTE),

  // Mahnung
  P("ReminderLevel", "Mahnung", "zahl", "Mahnstufe (0 = Zahlungserinnerung, 1 = 1. Mahnung, 2 = 2. Mahnung)", "1", (c) => c.mahnung?.stufe, TEXTE),
  P("ReminderName", "Mahnung", "text", "Name der Stufe, z. B. „1. Mahnung“", "1. Mahnung", (c) => c.mahnung?.name, TEXTE),
  P("ReminderDeadline", "Mahnung", "datum", "Neue Zahlungsfrist dieser Mahnung", "16.12.2026", (c) => c.mahnung?.frist, TEXTE),
  P("ReminderInterest", "Mahnung", "betrag", "Verzugszinsen (falls eingeschaltet)", "3,40 €", (c) => c.mahnung?.zinsenCent, TEXTE),
  P("ReminderTotal", "Mahnung", "betrag", "Gesamtforderung: offener Betrag plus Gebühren und Zinsen", "1.125,51 €", (c) => c.mahnung?.summeCent, TEXTE),
  P("ReminderFee", "Mahnung", "betrag", "Mahngebühr dieser Mahnstufe", "5,00 €", (c) => c.mahnung?.gebuehrCent, TEXTE),
  P("ReminderOriginalDueDate", "Mahnung", "datum", "Ursprüngliches Fälligkeitsdatum der Rechnung, bevor gemahnt wurde", "13.12.2026", (c) => c.doc?.faelligAm || faelligAm(c.doc || {}), TEXTE),
  P("ReminderDaysOverdue", "Mahnung", "zahl", "Wie viele Tage die Zahlung überfällig ist", "12", (c) => c.mahnung?.tageUeberfaellig, TEXTE),

  // Datum
  P("Today", "Daten & Fristen", "datum", "Heutiges Datum (auch mit Versatz, z. B. {Today+14d})", "29.11.2026", (c) => c.heute, ALLE),

  // Links
  P("QuoteAcceptLink", "Links", "text", "Link, über den der Kunde das Angebot annimmt", "https://…", (c) => c.links?.angebotAnnehmen, TEXTE),
  P("InvoiceDownloadLink", "Links", "text", "Link zum Herunterladen der Rechnung", "https://…", (c) => c.links?.rechnung, TEXTE),

  // Bedingungen (für {if …})
  P("HasDiscount", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn auf dem Beleg ein Rabatt gewährt wird", "ja", (c) => summen(c).rabattCent !== 0 || (c.doc?.positionen || []).some((p) => Number(p.rabattProzent)), ALLE),
  P("HasEarlyPaymentDiscount", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn Skonto angeboten wird", "ja", (c) => !!Number(c.doc?.skonto?.prozent), ALLE),
  P("HasDownPayment", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn bereits gezahlte Abschläge abgezogen werden", "nein", (c) => !!summen(c).bereitsGezahltCent, ALLE),
  P("IsSmallBusiness", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn du Kleinunternehmer (§ 19 UStG) bist", "nein", (c) => !!c.firma?.kleinunternehmer, ALLE),
  P("IsReverseCharge", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn der Kunde die Steuer schuldet (§ 13b UStG)", "nein", (c) => faelle(c).has("AE"), ALLE),
  P("IsIntraCommunity", "Bedingungen", "bool", "Für {if …}: trifft zu bei steuerfreier Lieferung in ein anderes EU-Land", "nein", (c) => faelle(c).has("K"), ALLE),
  P("IsPrivateCustomer", "Bedingungen", "bool", "Für {if …}: trifft zu bei Privatkunden", "nein", (c) => c.kunde?.typ === "B2C", ALLE),
  P("IsBusinessCustomer", "Bedingungen", "bool", "Für {if …}: trifft zu bei Firmenkunden und Behörden", "ja", (c) => c.kunde?.typ !== "B2C", ALLE),
  P("HasDifferentDeliveryAddress", "Bedingungen", "bool", "Für {if …}: trifft zu, wenn Liefer- bzw. Baustellenadresse und Rechnungsadresse verschieden sind", "ja", lieferAbweichend, ALLE),

  // Nummernkreis (nur im Muster der Nummernkreise)
  P("YYYY", "Nummernkreis", "text", "Jahr vierstellig (nur im Nummernkreis)", "2026", () => "", [N]),
  P("YY", "Nummernkreis", "text", "Jahr zweistellig (nur im Nummernkreis)", "26", () => "", [N]),
  P("MM", "Nummernkreis", "text", "Monat zweistellig (nur im Nummernkreis)", "11", () => "", [N]),
  P("DD", "Nummernkreis", "text", "Tag zweistellig (nur im Nummernkreis)", "29", () => "", [N]),
  P("Counter", "Nummernkreis", "text", "Fortlaufender Zähler; {Counter:5} füllt auf 5 Stellen mit Nullen auf (nur im Nummernkreis)", "00042", () => "", [N], ["Zaehler"]),
];

// Englische Zweitnamen: {OrderNumber} wirkt wie {BestellungNummer}, {InvoiceDate} wie {BelegDatum} usw.
// Frühere deutsche Namen, damit ältere Vorlagen weiter funktionieren und umgeschrieben werden können.
const FRUEHERE_NAMEN = {
  "CompanyName": ["FirmaName"],
  "CompanyStreet": ["FirmaStrasse"],
  "CompanyZip": ["FirmaPLZ"],
  "CompanyCity": ["FirmaOrt"],
  "CompanyAddress": ["FirmaAdresse"],
  "CompanyPhone": ["FirmaTelefon"],
  "CompanyEmail": ["FirmaEMail"],
  "CompanyWebsite": ["FirmaWeb"],
  "CompanyVatId": ["FirmaUStId"],
  "CompanyTaxNumber": ["FirmaSteuernummer"],
  "CompanyRegister": ["FirmaRegister"],
  "CompanyManagingDirector": ["FirmaGeschaeftsfuehrer"],
  "CompanyBank": ["FirmaBank"],
  "CompanyIban": ["FirmaIBAN"],
  "CompanyBic": ["FirmaBIC"],
  "CustomerNumber": ["KundeNummer"],
  "CustomerCompany": ["KundeFirma"],
  "CustomerSalutation": ["KundeAnrede"],
  "CustomerSalutationFormal": ["KundeAnredeFoermlich"],
  "CustomerTitle": ["KundeTitel"],
  "CustomerFirstName": ["KundeVorname"],
  "CustomerLastName": ["KundeNachname"],
  "CustomerName": ["KundeName"],
  "CustomerCompanyOrName": ["KundeFirmaOderName"],
  "CustomerEmail": ["KundeEMail"],
  "CustomerPhone": ["KundeTelefon"],
  "CustomerVatId": ["KundeUStId"],
  "CustomerLeitwegId": ["KundeLeitwegId"],
  "InvoiceAddress": ["AdresseRechnung"],
  "InvoiceStreet": ["AdresseRechnungStrasse"],
  "InvoiceZip": ["AdresseRechnungPLZ"],
  "InvoiceCity": ["AdresseRechnungOrt"],
  "InvoiceCountry": ["AdresseRechnungLand"],
  "DeliveryAddress": ["AdresseLieferung"],
  "DeliveryStreet": ["AdresseLieferungStrasse"],
  "DeliveryZip": ["AdresseLieferungPLZ"],
  "DeliveryCity": ["AdresseLieferungOrt"],
  "DeliveryCountry": ["AdresseLieferungLand"],
  "DeliveryName": ["AdresseLieferungName"],
  "DocumentType": ["BelegArt"],
  "DocumentNumber": ["BelegNummer"],
  "DocumentDate": ["BelegDatum"],
  "ServiceDateFrom": ["BelegLeistungVon"],
  "ServiceDateTo": ["BelegLeistungBis"],
  "ServicePeriod": ["BelegLeistungszeitraum"],
  "DocumentSubject": ["BelegBezug"],
  "QuoteNumber": ["BelegAngebotsnummer"],
  "OrderConfirmationNumber": ["BelegAuftragsnummer"],
  "OriginalInvoiceNumber": ["BelegBezugsnummer"],
  "ValidUntil": ["BelegGueltigBis"],
  "EmployeeName": ["BelegBearbeiter"],
  "OrderNumber": ["BestellungNummer"],
  "OrderDate": ["BestellungDatum"],
  "ShopName": ["BestellungShop"],
  "OrderPaymentMethod": ["BestellungZahlart"],
  "OrderTags": ["BestellungTags"],
  "OrderItems": ["BestellungArtikel"],
  "OrderItemsWithPrices": ["BestellungArtikelMitPreis"],
  "OrderItemsWithPricesMultiLine": ["BestellungArtikelMitPreisZeilen"],
  "OrderItemsSku": ["BestellungArtikelSku"],
  "OrderItemCount": ["BestellungArtikelAnzahl"],
  "ShippingCost": ["BestellungVersandkosten"],
  "PaidDate": ["BestellungZahldatum"],
  "ShippedDate": ["BestellungVersanddatum"],
  "TrackingNumber": ["BestellungSendungsnummer"],
  "TrackingLink": ["BestellungTrackingLink"],
  "ShippingCarrier": ["BestellungVersanddienstleister"],
  "OrderNote": ["BestellungNotiz"],
  "OrderId": ["BestellungId"],
  "SalesChannel": ["BestellungPlattform"],
  "ShippingCountry": ["BestellungLand"],
  "AmountNet": ["BetragNetto"],
  "AmountTax": ["BetragSteuer"],
  "AmountGross": ["BetragBrutto"],
  "AmountDiscount": ["BetragRabatt"],
  "AmountPaid": ["BetragBezahlt"],
  "AmountOpen": ["BetragOffen"],
  "AmountLaborCost35a": ["BetragLohnanteil35a"],
  "PaymentMethod": ["ZahlungArt"],
  "PaymentTermDays": ["ZahlungZielTage"],
  "DueDate": ["ZahlungFaellig"],
  "EarlyPaymentDiscountPercent": ["ZahlungSkontoProzent"],
  "EarlyPaymentDiscountAmount": ["ZahlungSkontoBetrag"],
  "EarlyPaymentDiscountUntil": ["ZahlungSkontoBis"],
  "PaymentIban": ["ZahlungIBAN"],
  "PaymentReference": ["ZahlungVerwendungszweck"],
  "PaymentLink": ["ZahlungLink"],
  "ItemPosition": ["PosNr"],
  "ItemSku": ["PosArtikelNr"],
  "ItemTitle": ["PosBezeichnung"],
  "ItemDescription": ["PosLangtext"],
  "ItemQuantity": ["PosMenge"],
  "ItemUnit": ["PosEinheit"],
  "ItemUnitPrice": ["PosEinzelpreis"],
  "ItemDiscountPercent": ["PosRabatt"],
  "ItemTaxRate": ["PosSteuersatz"],
  "ItemTotal": ["PosGesamt"],
  "ReminderLevel": ["MahnungStufe"],
  "ReminderName": ["MahnungBezeichnung"],
  "ReminderDeadline": ["MahnungFrist"],
  "ReminderInterest": ["MahnungZinsen"],
  "ReminderTotal": ["MahnungSumme"],
  "ReminderFee": ["MahnungGebuehr"],
  "ReminderOriginalDueDate": ["MahnungUrspruenglichFaellig"],
  "ReminderDaysOverdue": ["MahnungTageUeberfaellig"],
  "Today": ["Heute"],
  "QuoteAcceptLink": ["LinkAngebotAnnehmen"],
  "InvoiceDownloadLink": ["LinkRechnungHerunterladen"],
  "HasDiscount": ["Rabatt"],
  "HasEarlyPaymentDiscount": ["Skonto"],
  "HasDownPayment": ["Abschlag"],
  "IsSmallBusiness": ["Kleinunternehmer"],
  "IsReverseCharge": ["ReverseCharge"],
  "IsIntraCommunity": ["Innergemeinschaftlich"],
  "IsPrivateCustomer": ["Privatkunde"],
  "IsBusinessCustomer": ["Firmenkunde"],
  "HasDifferentDeliveryAddress": ["LieferadresseAbweichend"],
  "YYYY": ["JJJJ"],
  "YY": ["JJ"],
  "DD": ["TT"],
  "Counter": ["Z\u00e4hler"],
};
for (const [name, al] of Object.entries(FRUEHERE_NAMEN)) { const e = REGISTRY.find((x) => x.name === name); if (e) e.alias = [...e.alias, ...al]; }

export const ENGLISCHE_NAMEN = {
  "OrderNumber": ["OrderRef", "OrderNumber", "ExternalOrderNumber"],
  "OrderDate": ["OrderDate"],
  "ShopName": ["ShopName"],
  "OrderPaymentMethod": ["PayBy"],
  "OrderItems": ["SoldArticles", "SoldArticlesWithoutSku"],
  "OrderItemsWithPrices": ["SoldArticlesWithPrices"],
  "OrderItemsWithPricesMultiLine": ["SoldArticlesWithPricesMultiLine"],
  "OrderItemsSku": ["SoldArticlesSkuOnly", "SoldArticlesSkuOnlyMultiline", "SoldArticlesSkuOnlyWithoutAmount"],
  "OrderItemCount": ["OrderArticleCount"],
  "ShippingCost": ["ShipCost"],
  "PaidDate": ["PayDate"],
  "ShippedDate": ["ShipDate"],
  "TrackingNumber": ["TrackingNumber", "LatestTrackingNumber"],
  "TrackingLink": ["TrackingLink", "LatestTrackingLink"],
  "ShippingCarrier": ["CarrierName", "ShippingProviderName"],
  "OrderNote": ["PrivateNote"],
  "OrderId": ["OrderId"],
  "SalesChannel": ["Platform"],
  "ShippingCountry": ["DistributionCountry"],
  "OrderTags": ["Tags"],
  "DocumentNumber": ["InvoiceNumber"],
  "DocumentDate": ["InvoiceDate"],
  "DocumentType": ["DocType", "InvoiceOrCreditNote"],
  "QuoteNumber": ["OfferNumber"],
  "OrderConfirmationNumber": ["OrderCommitNumber"],
  "EmployeeName": ["EmployeeName"],
  "CustomerFirstName": ["BuyerFirstname", "InvoiceFirstname", "DeliveryFirstname"],
  "CustomerLastName": ["BuyerLastname", "InvoiceLastname", "DeliveryLastname"],
  "CustomerName": ["BuyerName", "UserName", "BuyerNickname"],
  "CustomerCompany": ["BuyerCompany", "InvoiceCompany", "Company"],
  "CustomerCompanyOrName": ["CompanyOrBuyerName"],
  "CustomerNumber": ["CustomerNumber"],
  "CustomerEmail": ["BuyerEmail", "BuyerMail", "Email", "DefaultEmail", "CommercialEmail", "StatusUpdatesEmail"],
  "CustomerPhone": ["Phone1", "OrderPhone1", "OrderOrCustomerPhone1"],
  "CustomerVatId": ["VatId", "CustomerVatId"],
  "CustomerTitle": ["DeliveryTitle", "InvoiceTitle"],
  "CustomerSalutation": ["InvoiceSalutation", "DeliverySalutation"],
  "CustomerSalutationFormal": ["InvoiceFormalSalutation", "DeliveryFormalSalutation"],
  "InvoiceAddress": ["InvoiceAddress"],
  "InvoiceStreet": ["InvoiceFullStreet", "InvoiceStreet"],
  "InvoiceZip": ["InvoiceZip"],
  "InvoiceCity": ["InvoiceCity"],
  "InvoiceCountry": ["InvoiceCountry"],
  "DeliveryAddress": ["DeliveryAddress"],
  "DeliveryStreet": ["DeliveryFullStreet", "DeliveryStreet"],
  "DeliveryZip": ["DeliveryZip"],
  "DeliveryCity": ["DeliveryCity"],
  "DeliveryCountry": ["DeliveryCountry"],
  "DeliveryName": ["DeliveryName"],
  "CompanyVatId": ["MerchantVatId"],
  "AmountGross": ["OrderTotal", "TotalCost", "TotalSum"],
  "AmountNet": ["OrderNetAmount"],
  "AmountTax": ["OrderVatAmount"],
  "AmountDiscount": ["DiscountValue"],
  "AmountPaid": ["PaidAmount", "PaidSum"],
  "AmountOpen": ["OpenAmount", "UnpaidSum"],
  "PaymentMethod": ["PaymentTypeName"],
  "PaymentTermDays": ["PaymentDueDays"],
  "DueDate": ["PaymentDueDate"],
  "Today": ["CurrentDate"],
  "ItemTitle": ["Title"],
  "ItemQuantity": ["Quantity"],
  "ItemUnitPrice": ["SinglePrice", "Price"],
  "ItemTotal": ["TotalPrice"],
  "ItemSku": ["SKU"],
  "ItemPosition": ["Index"],
  "ItemDescription": ["InvoiceText"],
};
const ENGLISCH_LC = new Set(Object.values(ENGLISCHE_NAMEN).flat().map((x) => x.toLowerCase()));
for (const [name, al] of Object.entries(ENGLISCHE_NAMEN)) { const e = REGISTRY.find((x) => x.name === name); if (e) e.alias = [...e.alias, ...al]; }

const BY_NAME = new Map();

// Platzhalter schreiben sich in CamelCase: {BelegNummer}. Groß-/Kleinschreibung und Trenner sind beim
// Nachschlagen egal, damit ältere Texte ({Beleg.Nummer}, {Beleg_Nummer}) weiter funktionieren.
export const platzhalterSchluessel = (name) => String(name || "").toLowerCase().replace(/[._]/g, "");
for (const e of REGISTRY) { const seen = new Set([platzhalterSchluessel(e.name)]); e.alias = e.alias.filter((a) => { const x = platzhalterSchluessel(a); if (seen.has(x)) return false; seen.add(x); return true; }); }
for (const e of REGISTRY) { BY_NAME.set(platzhalterSchluessel(e.name), e); for (const a of e.alias) BY_NAME.set(platzhalterSchluessel(a), e); }
export const findPlaceholder = (name) => BY_NAME.get(platzhalterSchluessel(name)) || null;

/** Schreibt Platzhalter in älterer Schreibweise auf die heutige um:
 *  {Beleg.Nummer} / {BelegNummer} → {DocumentNumber}, {wenn nicht X}…{sonst}…{/wenn} → {if not X}…{else}…{/if},
 *  {Positionen} → {Items}, {Heute+14T:TT.MM.JJJJ} → {Today+14d:DD.MM.YYYY}, :ohneWährung → :noCurrency. */
export function platzhalterMigrieren(text) {
  if (typeof text !== "string" || !text.includes("{")) return text;
  const datum = (f) => f.replace(/JJJJ/g, "YYYY").replace(/TT/g, "DD").replace(/JJ/g, "YY");
  return schreibweiseVereinheitlichen(text).replace(/(?<![{$])\{([^{}\n]+)\}/g, (ganz, inner) => {
    const t = inner.trim();
    if (/^sonst$/i.test(t)) return `{else}`;
    if (/^\/wenn$/i.test(t)) return `{/if}`;
    if (/^positionen$/i.test(t)) return `{Items}`;
    if (/^\/positionen$/i.test(t)) return `{/Items}`;
    let kopf = "", rest = t, m;
    if ((m = /^(?:wenn|if)\s+((?:nicht|not)\s+)?(.+)$/i.exec(t))) { kopf = "if " + (m[1] ? "not " : ""); rest = m[2].trim(); }
    const x = EXPR.exec(rest);
    if (!x) return ganz;
    const e = findPlaceholder(x[1]);
    if (!e) return ganz;
    const einheit = { T: "d", W: "w", M: "m", J: "y" }[x[4]] || x[4];
    let fmt = x[5] ? x[5].trim() : "";
    if (fmt) fmt = e.typ === "betrag" ? (/^ohne/i.test(fmt) ? "noCurrency" : /^zahl$/i.test(fmt) ? "number" : fmt) : e.typ === "datum" ? datum(fmt) : fmt;
    if (e.gruppe === "Nummernkreis") return `{${e.name}${fmt ? ":" + fmt : ""}}`;
    return `{${kopf}${e.name}${x[3] ? x[2] + x[3] + einheit : ""}${fmt ? ":" + fmt : ""}}`;
  });
}
/** Wendet platzhalterMigrieren auf alle Texte in einem Objekt an (Layouts, Vorlagen, Regeln …). Gibt null zurück, wenn sich nichts ändert. */
export function platzhalterMigrierenTief(obj) {
  let geaendert = false;
  const geh = (v) => {
    if (typeof v === "string") { const n = platzhalterMigrieren(v); if (n !== v) geaendert = true; return n; }
    if (Array.isArray(v)) return v.map(geh);
    if (v && typeof v === "object" && !(v instanceof Uint8Array)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, geh(x)]));
    return v;
  };
  const r = geh(obj);
  return geaendert ? r : null;
}
export const placeholdersFor = (kontext) => REGISTRY.filter((e) => e.erlaubt.includes(kontext));
export const GRUPPEN = [...new Set(REGISTRY.map((e) => e.gruppe))];

// --- Formatierung -------------------------------------------------------------
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WT = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const pad2 = (n) => String(n).padStart(2, "0");
const toDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null; };
const isoWeek = (d) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 86400000 + 1) / 7); };

export function shiftDate(iso, n, unit) {
  const d = toDate(iso); if (!d) return "";
  if (unit === "T") d.setUTCDate(d.getUTCDate() + n);
  else if (unit === "W") d.setUTCDate(d.getUTCDate() + 7 * n);
  else {
    const months = unit === "M" ? n : 12 * n;
    const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));   // 31.01. + 1M = 28./29.02.
  }
  return d.toISOString().slice(0, 10);
}

export function fmtDate(iso, format = "TT.MM.JJJJ", sprache = "de") {
  const d = toDate(iso); if (!d) return "";
  const y = d.getUTCFullYear(), m = d.getUTCMonth(), t = d.getUTCDate();
  return String(format).replace(/KW|MMMM|YYYY|yyyy|JJJJ|DD|dd|TT|MM|YY|yy|JJ|WT|D|T|M/g, (tok) => ({
    KW: String(isoWeek(d)), MMMM: (sprache === "en" ? MONTHS : MONATE)[m], YYYY: String(y), yyyy: String(y), JJJJ: String(y), DD: pad2(t), dd: pad2(t), TT: pad2(t), MM: pad2(m + 1),
    YY: pad2(y % 100), yy: pad2(y % 100), JJ: pad2(y % 100), WT: WT[d.getUTCDay()], D: String(t), T: String(t), M: String(m + 1),
  }[tok]));
}
const locale = (ctx) => (ctx.sprache === "en" ? "en-GB" : ({ AT: "de-AT", CH: "de-CH" }[ctx.kunde?.land] || "de-DE"));
export function fmtBetrag(cent, format = "", ctx = {}) {
  if (cent == null || cent === "") return "";
  const v = (Number(cent) || 0) / 100;
  if (/^(zahl|number)$/i.test(format)) return v.toFixed(2);
  const ohne = /^(ohne(W(ä|ae)hrung)?|noCurrency)$/i.test(format);
  return new Intl.NumberFormat(locale(ctx), ohne ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { style: "currency", currency: ctx.doc?.waehrung || "EUR" }).format(v).replace(/ /g, " ");
}
const fmtZahl = (v, ctx) => (v == null || v === "" ? "" : new Intl.NumberFormat(locale(ctx), { maximumFractionDigits: 4 }).format(Number(String(v).replace(",", ".")) || 0));

function formatValue(entry, raw, expr, ctx) {
  let v = raw;
  if (entry.typ === "datum") {
    if (expr.shift) v = shiftDate(v, expr.shift.n, expr.shift.unit);
    return v ? fmtDate(v, expr.format || "TT.MM.JJJJ", ctx.sprache) : "";
  }
  if (entry.typ === "betrag") return fmtBetrag(v, expr.format, ctx);
  if (entry.typ === "zahl") return fmtZahl(v, ctx);
  if (entry.typ === "bool") return v ? (ctx.sprache === "en" ? "yes" : "ja") : "";
  return v == null ? "" : String(v);
}

// --- Parser -------------------------------------------------------------------
const EXPR = /^([A-Za-zÄÖÜäöüß][\wÄÖÜäöüß.]*)(?:([+-])(\d{1,4})([TWMJdwmy]))?(?::(.+))?$/;

function lineCol(text, i) { const pre = text.slice(0, i).split("\n"); return { zeile: pre.length, spalte: pre[pre.length - 1].length + 1 }; }

// Kurzformen für Schleife, Bereiche und Formate: {SoldArticlesLoop}…{/SoldArticlesLoop} = {Items}…{/Items},
// {DiscountAvailable}…{/DiscountAvailable} = {if HasDiscount}…{/if}, {TotalSumNoCurrency} = {AmountGross:noCurrency}.
const KURZ_BEREICHE = { discountavailable: "if HasDiscount", trackingnumberavailable: "if TrackingNumber", trackinglinkavailable: "if TrackingLink", shippingproductavailable: "if ShippingCarrier" };
const KURZ_FORMATE = { totalsumnocurrency: "AmountGross:noCurrency" };
export function schreibweiseVereinheitlichen(text) {
  return String(text ?? "").replace(/\{(\/?)([A-Za-z]+)\}/g, (ganz, zu, name) => {
    const n = name.toLowerCase();
    if (n === "soldarticlesloop") return zu ? "{/Items}" : "{Items}";
    if (KURZ_BEREICHE[n]) return zu ? "{/if}" : `{${KURZ_BEREICHE[n]}}`;
    if (!zu && KURZ_FORMATE[n]) return `{${KURZ_FORMATE[n]}}`;
    return ganz;
  });
}

export function parseTemplate(text) {
  const src = schreibweiseVereinheitlichen(text);
  const root = { type: "root", children: [] };
  const stack = [root];
  const errors = [];
  let i = 0, buf = "";
  const cur = () => stack[stack.length - 1];
  const target = () => { const n = cur(); return n.type === "if" ? (n.inElse ? n.else : n.children) : n.children; };
  while (i < src.length) {
    const ch = src[i];
    if (ch === "{" && src[i + 1] === "{") { buf += "{"; i += 2; continue; }
    if (ch !== "{") { buf += ch; i++; continue; }
    const end = src.indexOf("}", i);
    const nl = src.indexOf("\n", i);
    if (end < 0 || (nl >= 0 && nl < end)) { errors.push({ ...lineCol(src, i), pos: i, message: "Geschweifte Klammer „{“ wird nicht geschlossen." }); buf += ch; i++; continue; }
    const inner = src.slice(i + 1, end).trim();
    const at = i; i = end + 1;
    if (buf) { target().push({ type: "text", value: buf }); buf = ""; }
    let m;
    if ((m = /^(?:wenn|if)\s+((?:nicht|not)\s+)?(.+)$/i.exec(inner))) {
      const node = { type: "if", not: !!m[1], expr: parseExpr(m[2].trim()), raw: m[2].trim(), pos: at, children: [], else: [], inElse: false };
      target().push(node); stack.push(node); continue;
    }
    if (/^(sonst|else)$/i.test(inner)) {
      if (cur().type !== "if" || cur().inElse) errors.push({ ...lineCol(src, at), pos: at, message: "{else} ohne passendes {if …}." });
      else cur().inElse = true;
      continue;
    }
    if (/^\/(wenn|if)$/i.test(inner)) {
      if (cur().type !== "if") errors.push({ ...lineCol(src, at), pos: at, message: "{/if} ohne passendes {if …}." });
      else stack.pop();
      continue;
    }
    if (/^(positionen|items)$/i.test(inner)) { const node = { type: "loop", pos: at, children: [] }; target().push(node); stack.push(node); continue; }
    if (/^\/(positionen|items)$/i.test(inner)) {
      if (cur().type !== "loop") errors.push({ ...lineCol(src, at), pos: at, message: "{/Items} ohne passendes {Items}." });
      else stack.pop();
      continue;
    }
    const expr = parseExpr(inner);
    if (!expr) { errors.push({ ...lineCol(src, at), pos: at, message: `„{${inner}}“ ist kein gültiger Platzhalter.` }); continue; }
    target().push({ type: "ph", expr, raw: inner, pos: at });
  }
  if (buf) target().push({ type: "text", value: buf });
  while (stack.length > 1) {
    const n = stack.pop();
    errors.push({ ...lineCol(src, n.pos), pos: n.pos, message: n.type === "if" ? `{if ${n.raw}} wird nicht mit {/if} geschlossen.` : "{Items} wird nicht mit {/Items} geschlossen." });
  }
  return { ast: root, errors };
}

function parseExpr(s) {
  const m = EXPR.exec(s);
  if (!m) return null;
  const einheit = { d: "T", w: "W", m: "M", y: "J" }[m[4]] || m[4];
  return { name: m[1], shift: m[3] ? { n: (m[2] === "-" ? -1 : 1) * Number(m[3]), unit: einheit } : null, format: m[5] ? m[5].trim() : "" };
}

// --- Prüfen (beim Speichern) ----------------------------------------------------
function levenshtein(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function suggest(name, kontext = D) {
  let best = null, bestD = Infinity;
  for (const e of placeholdersFor(kontext)) for (const n of [e.name, ...e.alias]) {
    const dist = levenshtein(name, n); if (dist < bestD) { bestD = dist; best = e.name; }
  }
  return bestD <= Math.max(2, Math.floor(String(name).length / 3)) ? best : null;
}

export function validateTemplate(text, kontext = D) {
  const { ast, errors } = parseTemplate(text);
  const src = String(text ?? "");
  const out = errors.map((e) => ({ ...e }));
  const check = (expr, pos, inLoop, raw, asCondition) => {
    const e = findPlaceholder(expr.name);
    if (!e) { const s = suggest(expr.name, kontext); out.push({ ...lineCol(src, pos), pos, message: `Unbekannter Platzhalter „{${raw}}“.` + (s ? ` Meintest du {${s}}?` : ""), vorschlag: s }); return; }
    if (!e.erlaubt.includes(kontext)) out.push({ ...lineCol(src, pos), pos, message: `{${e.name}} ist hier nicht erlaubt (${kontext}).` });
    if (e.gruppe === "Positionen" && !inLoop) out.push({ ...lineCol(src, pos), pos, message: `{${e.name}} geht nur innerhalb von {Items}…{/Items}.` });
    if (expr.shift && e.typ !== "datum") out.push({ ...lineCol(src, pos), pos, message: `Datumsversatz geht nur bei Datumsfeldern, nicht bei {${e.name}}.` });
    if (expr.format && e.typ === "betrag" && !/^(ohne(W(ä|ae)hrung)?|zahl|noCurrency|number)$/i.test(expr.format)) out.push({ ...lineCol(src, pos), pos, message: `Unbekanntes Betragsformat „${expr.format}“ (erlaubt: noCurrency, number).` });
    if (expr.format && e.typ === "datum" && !/^(KW|MMMM|YYYY|yyyy|JJJJ|DD|dd|TT|MM|YY|yy|JJ|WT|D|T|M|[\s.,/\-:]|\w*?)+$/.test(expr.format)) out.push({ ...lineCol(src, pos), pos, message: `Unbekanntes Datumsformat „${expr.format}“.` });
    if (asCondition && expr.format) out.push({ ...lineCol(src, pos), pos, message: "In {if …} ist kein Format erlaubt." });
  };
  const walk = (nodes, inLoop) => {
    for (const n of nodes) {
      if (n.type === "ph") check(n.expr, n.pos, inLoop, n.raw);
      else if (n.type === "if") { if (!n.expr) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: `„{if ${n.raw}}“ ist keine gültige Bedingung.` }); else check(n.expr, n.pos, inLoop, n.raw, true); walk(n.children, inLoop); walk(n.else, inLoop); }
      else if (n.type === "loop") { if (kontext === F) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: "{Items} ist im Dateinamen nicht erlaubt." }); if (inLoop) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: "{Items} kann nicht verschachtelt werden." }); walk(n.children, true); }
    }
  };
  walk(ast.children, false);
  out.sort((a, b) => a.pos - b.pos);
  return { ok: out.length === 0, errors: out };
}

// --- Rendern --------------------------------------------------------------------
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (s, mode) => {
  const v = String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  if (mode === "html") return v.replace(/[&<>"']/g, (c) => ESC[c]);
  if (mode === "dateiname") return v.replace(/[\\/:*?"<>|\r\n\t]+/g, "-");
  return v;
};

// ctx: { doc, firma, kunde, heute (ISO), sprache, links, mahnung, vorgaenger }
// opts.mode: "text" (PDF), "html" (E-Mail), "dateiname"
export function renderTemplate(text, ctx = {}, { mode = "text" } = {}) {
  const { ast } = parseTemplate(text);
  const c = { ...ctx, heute: ctx.heute || new Date().toISOString().slice(0, 10) };
  const segs = []; // { t, kind: "lit" | "ph" | "tag", empty }
  const value = (expr, cx) => {
    const e = findPlaceholder(expr.name);
    if (!e) return "";
    return formatValue(e, e.get(cx), expr, cx);
  };
  const truthy = (expr, cx) => {
    const e = findPlaceholder(expr?.name); if (!e) return false;
    const v = e.get(cx);
    return !(v == null || v === false || v === "" || v === 0 || (Array.isArray(v) && !v.length));
  };
  const walk = (nodes, cx) => {
    for (const n of nodes) {
      if (n.type === "text") segs.push({ t: escape(n.value, mode === "dateiname" ? "dateiname" : mode === "html" ? "html" : "text"), kind: "lit" });
      else if (n.type === "ph") { const v = value(n.expr, cx); segs.push({ t: escape(v, mode), kind: "ph", empty: !String(v).trim() }); }
      else if (n.type === "if") { segs.push({ t: "", kind: "tag" }); const yes = truthy(n.expr, cx) !== n.not; walk(yes ? n.children : n.else, cx); segs.push({ t: "", kind: "tag" }); }
      else if (n.type === "loop") {
        segs.push({ t: "", kind: "tag" });
        const s = cx.doc?.summen?.positionen ? cx.doc.positionen : berechne(cx.doc || {}).positionen;
        let nr = 0;
        for (const p of s || []) {
          const isItem = (p.typ || "artikel") === "artikel";
          walk(n.children, { ...cx, pos: isItem ? { ...p, _nr: String(++nr) } : { ...p, _nr: "", nettoCent: undefined, einzelpreisCent: undefined } });
        }
        segs.push({ t: "", kind: "tag" });
      }
    }
  };
  walk(ast.children, c);
  // Zeilen zusammensetzen; Zeilen, die nur aus leeren Platzhaltern/Steuer-Tags bestehen, entfallen.
  const lines = [[]];
  for (const s of segs) {
    const parts = s.t.split("\n");
    parts.forEach((part, idx) => { if (idx > 0) lines.push([]); lines[lines.length - 1].push({ ...s, t: part }); });
  }
  const keep = lines.filter((ln) => {
    const hasPhOrTag = ln.some((s) => s.kind !== "lit");
    if (!hasPhOrTag) return true;
    const content = ln.filter((s) => s.kind === "ph" && !s.empty).length;
    const lit = ln.filter((s) => s.kind === "lit").map((s) => s.t).join("");
    if (content > 0) return true;
    // Alle Platzhalter der Zeile sind leer: Zeile entfällt, wenn der restliche Text nur
    // Satzzeichen ist oder ein kurzes Etikett wie „Tel.: “ (sonst bliebe „Tel.:“ ohne Wert stehen).
    const t = lit.trim();
    return !(t === "" || /^[\s,;:·|–\-/()]+$/.test(t) || /^[^:\n]{1,30}:\s*[,;·|–\-/()]*$/.test(t));
  });
  let out = keep.map((ln) => ln.map((s) => s.t).join("")).join("\n");
  if (mode === "dateiname") out = out.replace(/\s+/g, " ").trim().slice(0, 180);
  return out;
}

// Beispiel-Kontext (für die Live-Vorschau mit Beispieldaten und die Hilfe-Seite).
export function beispielKontext() {
  const firma = { name: "Muster Bau GmbH", strasse: "Hauptstr. 1", plz: "10115", ort: "Berlin", telefon: "030 123456", email: "info@musterbau.de", web: "www.musterbau.de", ustId: "DE123456789", steuernummer: "12/345/67890", registergericht: "Amtsgericht Berlin", hrb: "HRB 12345", geschaeftsfuehrer: "Max Muster", bank: { name: "Berliner Sparkasse", iban: "DE02 1005 0000 0123 4567 89", bic: "BELADEBEXXX" } };
  const kunde = { nr: "K-1001", typ: "B2C", anrede: "Frau", titel: "Dr.", vorname: "Anna", nachname: "Müller", strasse: "Weg 2", plz: "20095", ort: "Hamburg", email: "anna@kunde.de", land: "DE" };
  const doc = { art: "rechnung", nummer: "RE-2026-00042", datum: "2026-11-29", leistungVon: "2026-11-20", leistungBis: "2026-11-27", bezug: "Badsanierung", zahlungszielTage: 14, skonto: { tage: 7, prozent: 2 },
    lieferadresse: { name: "Baustelle", strasse: "Gartenweg 5", plz: "20095", ort: "Hamburg" },
    positionen: [
      { id: "1", typ: "titel", bezeichnung: "Material" },
      { id: "2", artikelNr: "FL-30", bezeichnung: "Fliesen 30×60", langtext: "Feinsteinzeug, anthrazit", menge: 12.5, einheit: "MTK", einzelpreisCent: 3990, steuerfall: "S19" },
      { id: "3", typ: "titel", bezeichnung: "Arbeitslohn" },
      { id: "4", bezeichnung: "Fliesenleger", menge: 8, einheit: "HUR", einzelpreisCent: 5500, steuerfall: "S19", istLohn: true },
    ] };
  return { firma, kunde, doc, heute: "2026-11-29", sprache: "de", links: { angebotAnnehmen: "https://iou.fm/a/beispiel", rechnung: "https://iou.fm/r/beispiel" }, mahnung: { stufe: 1, name: "1. Mahnung", frist: "2026-12-16", gebuehrCent: 500, zinsenCent: 340, summeCent: 112551, tageUeberfaellig: 12 } };
}

// Glossar für Bedienungsanleitung/Hilfe – generiert aus der Registry, je Kategorie alphabetisch.
export function placeholderDocsMarkdown() {
  const out = [];
  for (const g of GRUPPEN) {
    out.push(`#### ${g}`, "", "| Platzhalter | Was eingesetzt wird | Beispiel |", "|---|---|---|");
    for (const e of REGISTRY.filter((x) => x.gruppe === g).sort((x, y) => x.name.localeCompare(y.name))) {
      out.push(`| \`{${e.name}}\` | ${e.beschreibung} | ${String(e.beispiel).replace(/\n/g, " / ")} |`);
    }
    out.push("");
  }
  return out.join("\n");
}
