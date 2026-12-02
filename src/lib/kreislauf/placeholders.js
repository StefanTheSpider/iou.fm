// Platzhalter-System für Angebote, Rechnungen, Mahnungen, E-Mails und Dateinamen.
//
// EINZIGE Quelle der Wahrheit: die REGISTRY unten. Daraus entstehen automatisch das
// Auswahlmenü im Editor, die Autovervollständigung, die Hilfe-Seite in der App und der
// Abschnitt in der Bedienungsanleitung (placeholderDocsMarkdown). Ein Test prüft, dass
// jeder Platzhalter beschrieben und in der Anleitung erklärt ist.
//
// Syntax (deutsch lesbar):
//   {Kunde.Vorname}                     Wert
//   {Beleg.Datum:TT.MM.JJJJ}            Format (Datum: TT T MM M MMMM JJJJ JJ KW WT)
//   {Beleg.Datum+30T}  {Heute-1M}       Datumsversatz: T Tage, W Wochen, M Monate, J Jahre
//   {Betrag.Brutto:ohneWährung}         Betrag ohne €-Zeichen (oder :zahl für 1149.20)
//   {wenn Rabatt}…{sonst}…{/wenn}       Bedingung (auch {wenn nicht Kunde.Firma})
//   {Positionen}…{Pos.Bezeichnung}…{/Positionen}   Schleife über die Positionen
//   {{                                  ein echtes „{“
// Sicherheit: kein eval, keine Code-Ausführung; Ausgabe je nach Ziel escaped (HTML-Mail,
// Dateiname). Leere Werte verschwinden, Zeilen die nur aus leeren Platzhaltern bestehen
// ebenfalls.
import { berechne, faelligAm, skontoBis, ARTEN } from "./documents.js";
import { einheitLabel } from "./units.js";
import { steuerfall } from "./tax.js";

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
  P("Firma.Name", "Firma", "text", "Name deiner Firma", "Muster Bau GmbH", (c) => c.firma?.name),
  P("Firma.Strasse", "Firma", "text", "Straße und Hausnummer deiner Firma", "Hauptstr. 1", (c) => c.firma?.strasse),
  P("Firma.PLZ", "Firma", "text", "Postleitzahl deiner Firma", "10115", (c) => c.firma?.plz),
  P("Firma.Ort", "Firma", "text", "Ort deiner Firma", "Berlin", (c) => c.firma?.ort),
  P("Firma.Adresse", "Firma", "text", "Komplette Anschrift deiner Firma in einer Zeile", "Muster Bau GmbH, Hauptstr. 1, 10115 Berlin", (c) => [c.firma?.name, c.firma?.strasse, join(c.firma?.plz, c.firma?.ort)].filter(Boolean).join(", "), TEXTE),
  P("Firma.Telefon", "Firma", "text", "Telefonnummer deiner Firma", "030 123456", (c) => c.firma?.telefon, TEXTE),
  P("Firma.EMail", "Firma", "text", "E-Mail-Adresse deiner Firma", "info@musterbau.de", (c) => c.firma?.email, TEXTE),
  P("Firma.Web", "Firma", "text", "Internetseite deiner Firma", "www.musterbau.de", (c) => c.firma?.web, TEXTE),
  P("Firma.UStId", "Firma", "text", "Umsatzsteuer-Identifikationsnummer deiner Firma", "DE123456789", (c) => c.firma?.ustId, TEXTE),
  P("Firma.Steuernummer", "Firma", "text", "Steuernummer deiner Firma", "12/345/67890", (c) => c.firma?.steuernummer, TEXTE),
  P("Firma.Register", "Firma", "text", "Registergericht und Handelsregisternummer", "Amtsgericht Berlin HRB 12345", (c) => join(c.firma?.registergericht, c.firma?.hrb), TEXTE),
  P("Firma.Geschaeftsfuehrer", "Firma", "text", "Geschäftsführer bzw. Inhaber", "Max Muster", (c) => c.firma?.geschaeftsfuehrer, TEXTE),
  P("Firma.Bank", "Firma", "text", "Name deiner Bank", "Berliner Sparkasse", (c) => bank(c).name, TEXTE),
  P("Firma.IBAN", "Firma", "text", "IBAN deines Geschäftskontos", "DE02 1005 0000 0123 4567 89", (c) => bank(c).iban, TEXTE),
  P("Firma.BIC", "Firma", "text", "BIC deines Geschäftskontos", "BELADEBEXXX", (c) => bank(c).bic, TEXTE),

  // Kunde
  P("Kunde.Nummer", "Kunde", "text", "Kundennummer", "K-1001", (c) => c.kunde?.nr),
  P("Kunde.Firma", "Kunde", "text", "Firmenname des Kunden (leer bei Privatkunden)", "Kunde AG", (c) => c.kunde?.firma),
  P("Kunde.Anrede", "Kunde", "text", "Anrede: Frau oder Herr", "Frau", (c) => anrede(c.kunde), TEXTE),
  P("Kunde.AnredeFoermlich", "Kunde", "text", "Fertige Briefanrede, z. B. „Sehr geehrte Frau Dr. Müller“, sonst „Sehr geehrte Damen und Herren“", "Sehr geehrte Frau Dr. Müller", (c) => foermlich(c.kunde), TEXTE),
  P("Kunde.Titel", "Kunde", "text", "Titel, z. B. Dr.", "Dr.", (c) => c.kunde?.titel, TEXTE),
  P("Kunde.Vorname", "Kunde", "text", "Vorname des Kunden bzw. Ansprechpartners", "Anna", (c) => c.kunde?.vorname),
  P("Kunde.Nachname", "Kunde", "text", "Nachname des Kunden bzw. Ansprechpartners", "Müller", (c) => c.kunde?.nachname),
  P("Kunde.Name", "Kunde", "text", "Vor- und Nachname", "Anna Müller", (c) => join(c.kunde?.vorname, c.kunde?.nachname)),
  P("Kunde.FirmaOderName", "Kunde", "text", "Firmenname, sonst Vor- und Nachname", "Kunde AG", (c) => c.kunde?.firma || join(c.kunde?.vorname, c.kunde?.nachname)),
  P("Kunde.EMail", "Kunde", "text", "E-Mail-Adresse des Kunden", "anna@kunde.de", (c) => c.kunde?.email, TEXTE),
  P("Kunde.Telefon", "Kunde", "text", "Telefonnummer des Kunden", "040 987654", (c) => c.kunde?.telefon, TEXTE),
  P("Kunde.UStId", "Kunde", "text", "USt-IdNr. des Kunden", "DE987654321", (c) => c.kunde?.ustId, TEXTE),
  P("Kunde.LeitwegId", "Kunde", "text", "Leitweg-ID (nur bei Behörden)", "991-12345-67", (c) => c.kunde?.leitwegId, TEXTE),

  // Adressen
  P("Adresse.Rechnung", "Adressen", "text", "Komplette Rechnungsadresse (mehrzeilig)", "Kunde AG\nWeg 2\n20095 Hamburg", (c) => adresseZeilen(c.kunde), TEXTE),
  P("Adresse.Rechnung.Strasse", "Adressen", "text", "Straße der Rechnungsadresse", "Weg 2", (c) => c.kunde?.strasse, TEXTE),
  P("Adresse.Rechnung.PLZ", "Adressen", "text", "PLZ der Rechnungsadresse", "20095", (c) => c.kunde?.plz, TEXTE),
  P("Adresse.Rechnung.Ort", "Adressen", "text", "Ort der Rechnungsadresse", "Hamburg", (c) => c.kunde?.ort, ALLE),
  P("Adresse.Rechnung.Land", "Adressen", "text", "Land der Rechnungsadresse (Kürzel)", "DE", (c) => c.kunde?.land || "DE", TEXTE),
  P("Adresse.Lieferung", "Adressen", "text", "Komplette Liefer- bzw. Baustellenadresse (mehrzeilig)", "Baustelle Neubau\nGartenweg 5\n20095 Hamburg", (c) => (lief(c) ? adresseZeilen(lief(c)) : ""), TEXTE, ["Adresse.Baustelle"]),
  P("Adresse.Lieferung.Strasse", "Adressen", "text", "Straße der Liefer-/Baustellenadresse", "Gartenweg 5", (c) => lief(c)?.strasse, TEXTE),
  P("Adresse.Lieferung.PLZ", "Adressen", "text", "PLZ der Liefer-/Baustellenadresse", "20095", (c) => lief(c)?.plz, TEXTE),
  P("Adresse.Lieferung.Ort", "Adressen", "text", "Ort der Liefer-/Baustellenadresse", "Hamburg", (c) => lief(c)?.ort, ALLE),
  P("Adresse.Lieferung.Land", "Adressen", "text", "Land der Lieferadresse (Kürzel), sonst der Rechnungsadresse", "DE", (c) => lief(c)?.land || c.kunde?.land || "DE", TEXTE),
  P("Adresse.Lieferung.Name", "Adressen", "text", "Name in der Lieferadresse, sonst Kundenname", "Anna Müller", (c) => (lief(c) ? lief(c).name || join(lief(c).vorname, lief(c).nachname) || lief(c).firma : "") || join(c.kunde?.vorname, c.kunde?.nachname), TEXTE),

  // Beleg
  P("Beleg.Art", "Beleg", "text", "Art des Belegs, z. B. Rechnung oder Angebot", "Rechnung", (c) => ARTEN[c.doc?.art]?.label, ALLE),
  P("Beleg.Nummer", "Beleg", "text", "Nummer des Belegs", "RE-2026-00042", (c) => c.doc?.nummer, ALLE, ["Rechnung.Nummer", "Angebot.Nummer", "Gutschrift.Nummer"]),
  P("Beleg.Datum", "Beleg", "datum", "Belegdatum (Rechnungs- bzw. Angebotsdatum)", "29.11.2026", (c) => c.doc?.datum, ALLE, ["Rechnung.Datum", "Angebot.Datum"]),
  P("Beleg.LeistungVon", "Beleg", "datum", "Leistungsdatum bzw. Beginn des Leistungszeitraums", "20.11.2026", (c) => c.doc?.leistungVon, TEXTE),
  P("Beleg.LeistungBis", "Beleg", "datum", "Ende des Leistungszeitraums", "27.11.2026", (c) => c.doc?.leistungBis, TEXTE),
  P("Beleg.Leistungszeitraum", "Beleg", "text", "Leistungsdatum oder Zeitraum „20.11.2026 – 27.11.2026“", "20.11.2026 – 27.11.2026", (c) => { const v = c.doc?.leistungVon, b = c.doc?.leistungBis; return v && b && b !== v ? `${fmtDate(v, "TT.MM.JJJJ")} – ${fmtDate(b, "TT.MM.JJJJ")}` : v ? fmtDate(v, "TT.MM.JJJJ") : ""; }, TEXTE),
  P("Beleg.Bezug", "Beleg", "text", "Bezug bzw. Bauvorhaben", "Neubau EFH Gartenweg 5", (c) => c.doc?.bezug, ALLE, ["Beleg.Bauvorhaben"]),
  P("Beleg.Angebotsnummer", "Beleg", "text", "Nummer des zugehörigen Angebots", "AN-2026-0007", (c) => c.vorgaenger?.angebot || (c.doc?.art === "angebot" ? c.doc?.nummer : ""), TEXTE),
  P("Beleg.Auftragsnummer", "Beleg", "text", "Nummer der zugehörigen Auftragsbestätigung", "AB-2026-0005", (c) => c.vorgaenger?.auftrag || (c.doc?.art === "auftrag" ? c.doc?.nummer : ""), TEXTE),
  P("Beleg.Bezugsnummer", "Beleg", "text", "Nummer der ursprünglichen Rechnung (bei Storno/Gutschrift)", "RE-2026-00041", (c) => c.doc?.bezugNummer, TEXTE),
  P("Beleg.GueltigBis", "Beleg", "datum", "Angebot gültig bis", "13.12.2026", (c) => c.doc?.gueltigBis, TEXTE, ["Angebot.GueltigBis"]),
  P("Beleg.Bearbeiter", "Beleg", "text", "Wer den Beleg bearbeitet hat", "Max Muster", (c) => c.doc?.bearbeiter, TEXTE),
  // Bestellung (aus Shopify übernommene Belege)
  P("Bestellung.Nummer", "Bestellung", "text", "Shopify-Bestellnummer (ohne #)", "1001", (c) => c.doc?.bestellung?.nummer, ALLE),
  P("Bestellung.Datum", "Bestellung", "datum", "Datum der Bestellung", "30.11.2026", (c) => c.doc?.bestellung?.datum?.slice(0, 10), TEXTE),
  P("Bestellung.Shop", "Bestellung", "text", "Shop, aus dem die Bestellung kommt", "falcon-merch.myshopify.com", (c) => c.doc?.bestellung?.shop, TEXTE),
  P("Bestellung.Zahlart", "Bestellung", "text", "Zahlart der Bestellung, z. B. PayPal", "PayPal", (c) => zahlartName(c, c.doc?.bestellung?.zahlart), TEXTE),
  P("Bestellung.Tags", "Bestellung", "text", "Tags der Bestellung, mit Komma getrennt", "Merch, VIP", (c) => (c.doc?.bestellung?.tags || []).join(", "), TEXTE),
  P("Bestellung.Artikel", "Bestellung", "text", "Gekaufte Artikel mit Menge, z. B. „2 × Ticket Konzert“ (ohne Versand)", "2 × Ticket Konzert, 1 × Hotel", (c) => (c.doc?.positionen || []).filter((p) => (p.typ || "artikel") === "artikel" && p.quelle !== "versand" && p.bezeichnung).map((p) => `${String(p.menge ?? 1).replace(".", ",")} × ${p.bezeichnung}`).join(", "), TEXTE),
  P("Bestellung.ArtikelMitPreis", "Bestellung", "text", "Gekaufte Artikel mit Menge und Preis in einer Zeile", "2 × Ticket Konzert (49,90 €), 1 × Hotel (120,00 €)", (c) => artikelListe(c, { preis: true }), TEXTE),
  P("Bestellung.ArtikelMitPreisZeilen", "Bestellung", "text", "Gekaufte Artikel mit Menge und Preis, jeder in einer eigenen Zeile", "2 × Ticket Konzert – 49,90 €", (c) => artikelListe(c, { preis: true, zeilen: true }), TEXTE),
  P("Bestellung.ArtikelSku", "Bestellung", "text", "Gekaufte Artikel nur mit Artikelnummer und Menge", "2 × TK-01, 1 × HO-02", (c) => artikelListe(c, { sku: true }), TEXTE),
  P("Bestellung.ArtikelAnzahl", "Bestellung", "zahl", "Anzahl der Positionen der Bestellung (ohne Versand)", "2", (c) => artikel(c).length, TEXTE),
  P("Bestellung.Versandkosten", "Bestellung", "betrag", "Versandkosten der Bestellung (brutto)", "4,90 €", (c) => (c.doc?.positionen || []).filter((p) => p.typ === "versand" || p.art === "versand").reduce((n, p) => n + (Number(p.bruttoCent ?? p.summeCent ?? Math.round((Number(p.menge) || 1) * (Number(p.einzelpreisCent) || 0))) || 0), 0), TEXTE),
  P("Bestellung.Zahldatum", "Bestellung", "datum", "Datum, an dem die Bestellung bezahlt wurde", "30.11.2026", (c) => c.doc?.bestellung?.bezahltAm?.slice(0, 10), TEXTE),
  P("Bestellung.Versanddatum", "Bestellung", "datum", "Datum des Versands (sobald versendet)", "01.12.2026", (c) => c.doc?.bestellung?.versendetAm?.slice(0, 10), TEXTE),
  P("Bestellung.Sendungsnummer", "Bestellung", "text", "Sendungsnummer(n) des Versands", "00340434161234567890", (c) => (c.doc?.bestellung?.tracking || []).map((t) => t.nummer).filter(Boolean).join(", "), TEXTE),
  P("Bestellung.TrackingLink", "Bestellung", "text", "Link(s) zur Sendungsverfolgung", "https://…", (c) => (c.doc?.bestellung?.tracking || []).map((t) => t.link).filter(Boolean).join(", "), TEXTE),
  P("Bestellung.Versanddienstleister", "Bestellung", "text", "Versanddienstleister, z. B. DHL", "DHL", (c) => [...new Set((c.doc?.bestellung?.tracking || []).map((t) => t.firma).filter(Boolean))].join(", "), TEXTE),
  P("Bestellung.Notiz", "Bestellung", "text", "Notiz zur Bestellung aus Shopify", "Bitte als Geschenk verpacken", (c) => c.doc?.bestellung?.notiz, TEXTE),
  P("Bestellung.Id", "Bestellung", "text", "Interne Shopify-ID der Bestellung", "5550123456789", (c) => c.doc?.bestellung?.id, TEXTE),
  P("Bestellung.Plattform", "Bestellung", "text", "Verkaufsplattform, z. B. Shopify", "Shopify", (c) => (c.doc?.bestellung?.quelle === "shopify" ? "Shopify" : c.doc?.bestellung?.quelle || ""), TEXTE),
  P("Bestellung.Land", "Bestellung", "text", "Versandland der Bestellung (Kürzel)", "DE", (c) => lief(c)?.land || c.kunde?.land || "DE", TEXTE),

  // Beträge
  P("Betrag.Netto", "Beträge", "betrag", "Nettobetrag (nach Rabatt)", "968,74 €", (c) => summen(c).nettoCent, TEXTE, ["Rechnung.Netto"]),
  P("Betrag.Steuer", "Beträge", "betrag", "Umsatzsteuer gesamt", "180,46 €", (c) => summen(c).steuerCent, TEXTE, ["Rechnung.Steuer"]),
  P("Betrag.Brutto", "Beträge", "betrag", "Gesamtbetrag (brutto)", "1.149,20 €", (c) => summen(c).bruttoCent, ALLE, ["Rechnung.Brutto", "Rechnung.Betrag"]),
  P("Betrag.Rabatt", "Beträge", "betrag", "Rabatt auf den ganzen Beleg", "96,88 €", (c) => summen(c).rabattCent, TEXTE),
  P("Betrag.Bezahlt", "Beträge", "betrag", "Bereits gezahlt", "500,00 €", (c) => summen(c).bereitsGezahltCent + (c.bezahltCent || 0), TEXTE),
  P("Betrag.Offen", "Beträge", "betrag", "Noch offener Betrag", "649,20 €", (c) => summen(c).offenCent - (c.bezahltCent || 0), ALLE),
  P("Betrag.Lohnanteil35a", "Beträge", "betrag", "Lohnkostenanteil inkl. USt nach § 35a EStG (für Privatkunden)", "523,60 €", (c) => summen(c).lohnanteil35aCent, TEXTE),

  // Zahlung
  P("Zahlung.Art", "Zahlung", "text", "Zahlart, z. B. Überweisung", "Überweisung", (c) => zahlartName(c, c.doc?.bestellung?.zahlart || c.doc?.zahlart) || "Überweisung", TEXTE),
  P("Zahlung.ZielTage", "Zahlung", "zahl", "Zahlungsziel in Tagen", "14", (c) => c.doc?.zahlungszielTage, TEXTE),
  P("Zahlung.Faellig", "Zahlung", "datum", "Fälligkeitsdatum", "13.12.2026", (c) => c.doc?.faelligAm || faelligAm(c.doc || {}), TEXTE),
  P("Zahlung.SkontoProzent", "Zahlung", "zahl", "Skonto in Prozent", "2", (c) => c.doc?.skonto?.prozent, TEXTE),
  P("Zahlung.SkontoBetrag", "Zahlung", "betrag", "Skontobetrag in Euro", "22,98 €", (c) => summen(c).skontoCent, TEXTE),
  P("Zahlung.SkontoBis", "Zahlung", "datum", "Skonto gilt bis", "06.12.2026", (c) => skontoBis(c.doc || {}), TEXTE),
  P("Zahlung.IBAN", "Zahlung", "text", "IBAN, auf die gezahlt werden soll", "DE02 1005 0000 0123 4567 89", (c) => bank(c).iban, TEXTE),
  P("Zahlung.Verwendungszweck", "Zahlung", "text", "Verwendungszweck für die Überweisung (Belegnummer)", "RE-2026-00042", (c) => c.doc?.nummer, TEXTE),
  P("Zahlung.Link", "Zahlung", "text", "Zahlungslink (falls eingerichtet)", "https://…", (c) => c.links?.zahlung, TEXTE),

  // Positionen (nur in {Positionen}…{/Positionen})
  P("Pos.Nr", "Positionen", "text", "Positionsnummer", "1", (c) => c.pos?._nr, TEXTE),
  P("Pos.ArtikelNr", "Positionen", "text", "Artikelnummer", "FL-30", (c) => c.pos?.artikelNr, TEXTE),
  P("Pos.Bezeichnung", "Positionen", "text", "Bezeichnung der Position", "Fliesen 30×60", (c) => c.pos?.bezeichnung, TEXTE),
  P("Pos.Langtext", "Positionen", "text", "Langtext der Position", "Feinsteinzeug, anthrazit", (c) => c.pos?.langtext, TEXTE),
  P("Pos.Menge", "Positionen", "zahl", "Menge", "12,5", (c) => c.pos?.menge, TEXTE),
  P("Pos.Einheit", "Positionen", "text", "Einheit, z. B. Std. oder m²", "m²", (c) => einheitLabel(c.pos?.einheit), TEXTE),
  P("Pos.Einzelpreis", "Positionen", "betrag", "Einzelpreis (netto)", "39,90 €", (c) => c.pos?.einzelpreisCent, TEXTE),
  P("Pos.Rabatt", "Positionen", "zahl", "Rabatt der Position in Prozent", "5", (c) => c.pos?.rabattProzent, TEXTE),
  P("Pos.Steuersatz", "Positionen", "zahl", "Steuersatz in Prozent", "19", (c) => (c.pos ? steuerfall(c.pos.steuerfall).rate : ""), TEXTE),
  P("Pos.Gesamt", "Positionen", "betrag", "Gesamtpreis der Position (netto)", "498,75 €", (c) => c.pos?.nettoCent, TEXTE),

  // Mahnung
  P("Mahnung.Stufe", "Mahnung", "zahl", "Mahnstufe (0 = Zahlungserinnerung, 1 = 1. Mahnung, 2 = 2. Mahnung)", "1", (c) => c.mahnung?.stufe, TEXTE),
  P("Mahnung.Bezeichnung", "Mahnung", "text", "Name der Stufe, z. B. „1. Mahnung“", "1. Mahnung", (c) => c.mahnung?.name, TEXTE),
  P("Mahnung.Frist", "Mahnung", "datum", "Neue Zahlungsfrist dieser Mahnung", "16.12.2026", (c) => c.mahnung?.frist, TEXTE),
  P("Mahnung.Zinsen", "Mahnung", "betrag", "Verzugszinsen (falls eingeschaltet)", "3,40 €", (c) => c.mahnung?.zinsenCent, TEXTE),
  P("Mahnung.Summe", "Mahnung", "betrag", "Gesamtforderung: offener Betrag plus Gebühren und Zinsen", "1.125,51 €", (c) => c.mahnung?.summeCent, TEXTE),
  P("Mahnung.Gebuehr", "Mahnung", "betrag", "Mahngebühr", "5,00 €", (c) => c.mahnung?.gebuehrCent, TEXTE),
  P("Mahnung.UrspruenglichFaellig", "Mahnung", "datum", "Ursprüngliches Fälligkeitsdatum", "13.12.2026", (c) => c.doc?.faelligAm || faelligAm(c.doc || {}), TEXTE),
  P("Mahnung.TageUeberfaellig", "Mahnung", "zahl", "Wie viele Tage die Zahlung überfällig ist", "12", (c) => c.mahnung?.tageUeberfaellig, TEXTE),

  // Datum
  P("Heute", "Datum", "datum", "Heutiges Datum (auch mit Versatz, z. B. {Heute+14T})", "29.11.2026", (c) => c.heute, ALLE),

  // Links
  P("Link.AngebotAnnehmen", "Links", "text", "Link, über den der Kunde das Angebot annimmt", "https://…", (c) => c.links?.angebotAnnehmen, TEXTE),
  P("Link.RechnungHerunterladen", "Links", "text", "Link zum Herunterladen der Rechnung", "https://…", (c) => c.links?.rechnung, TEXTE),

  // Bedingungen (für {wenn …})
  P("Rabatt", "Bedingungen", "bool", "Wahr, wenn ein Rabatt gewährt wird", "ja", (c) => summen(c).rabattCent !== 0 || (c.doc?.positionen || []).some((p) => Number(p.rabattProzent)), ALLE),
  P("Skonto", "Bedingungen", "bool", "Wahr, wenn Skonto angeboten wird", "ja", (c) => !!Number(c.doc?.skonto?.prozent), ALLE),
  P("Abschlag", "Bedingungen", "bool", "Wahr, wenn Abschläge abgezogen werden", "nein", (c) => !!summen(c).bereitsGezahltCent, ALLE),
  P("Kleinunternehmer", "Bedingungen", "bool", "Wahr, wenn du Kleinunternehmer (§ 19 UStG) bist", "nein", (c) => !!c.firma?.kleinunternehmer, ALLE),
  P("ReverseCharge", "Bedingungen", "bool", "Wahr bei Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)", "nein", (c) => faelle(c).has("AE"), ALLE),
  P("Innergemeinschaftlich", "Bedingungen", "bool", "Wahr bei innergemeinschaftlicher Lieferung", "nein", (c) => faelle(c).has("K"), ALLE),
  P("Privatkunde", "Bedingungen", "bool", "Wahr bei Privatkunden", "nein", (c) => c.kunde?.typ === "B2C", ALLE),
  P("Firmenkunde", "Bedingungen", "bool", "Wahr bei Firmenkunden und Behörden", "ja", (c) => c.kunde?.typ !== "B2C", ALLE),
  P("Lieferadresse.Abweichend", "Bedingungen", "bool", "Wahr, wenn die Liefer-/Baustellenadresse von der Rechnungsadresse abweicht", "ja", lieferAbweichend, ALLE),

  // Nummernkreis (nur im Muster der Nummernkreise)
  P("JJJJ", "Nummernkreis", "text", "Jahr vierstellig (nur im Nummernkreis)", "2026", () => "", [N]),
  P("JJ", "Nummernkreis", "text", "Jahr zweistellig (nur im Nummernkreis)", "26", () => "", [N]),
  P("MM", "Nummernkreis", "text", "Monat zweistellig (nur im Nummernkreis)", "11", () => "", [N]),
  P("TT", "Nummernkreis", "text", "Tag zweistellig (nur im Nummernkreis)", "29", () => "", [N]),
  P("Zähler", "Nummernkreis", "text", "Fortlaufender Zähler; {Zähler:5} füllt auf 5 Stellen mit Nullen auf (nur im Nummernkreis)", "00042", () => "", [N], ["Zaehler"]),
];

// Billbee-Platzhalter als Zweitnamen: Vorlagen aus Billbee funktionieren nach dem Kopieren direkt.
export const BILLBEE_PLATZHALTER = {
  "Bestellung.Nummer": ["OrderRef", "OrderNumber", "ExternalOrderNumber"],
  "Bestellung.Datum": ["OrderDate"],
  "Bestellung.Shop": ["ShopName"],
  "Bestellung.Zahlart": ["PaymentMethod", "PayBy"],
  "Bestellung.Artikel": ["SoldArticles", "SoldArticlesWithoutSku"],
  "Bestellung.ArtikelMitPreis": ["SoldArticlesWithPrices"],
  "Bestellung.ArtikelMitPreisZeilen": ["SoldArticlesWithPricesMultiLine"],
  "Bestellung.ArtikelSku": ["SoldArticlesSkuOnly", "SoldArticlesSkuOnlyMultiline", "SoldArticlesSkuOnlyWithoutAmount"],
  "Bestellung.ArtikelAnzahl": ["OrderArticleCount"],
  "Bestellung.Versandkosten": ["ShipCost"],
  "Bestellung.Zahldatum": ["PayDate"],
  "Bestellung.Versanddatum": ["ShipDate"],
  "Bestellung.Sendungsnummer": ["TrackingNumber", "LatestTrackingNumber"],
  "Bestellung.TrackingLink": ["TrackingLink", "LatestTrackingLink"],
  "Bestellung.Versanddienstleister": ["CarrierName", "ShippingProviderName"],
  "Bestellung.Notiz": ["PrivateNote"],
  "Bestellung.Id": ["OrderId"],
  "Bestellung.Plattform": ["Platform"],
  "Bestellung.Land": ["DistributionCountry"],
  "Bestellung.Tags": ["Tags"],
  "Beleg.Nummer": ["InvoiceNumber"],
  "Beleg.Datum": ["InvoiceDate"],
  "Beleg.Art": ["DocType", "InvoiceOrCreditNote"],
  "Beleg.Angebotsnummer": ["OfferNumber"],
  "Beleg.Auftragsnummer": ["OrderCommitNumber"],
  "Beleg.Bearbeiter": ["EmployeeName"],
  "Kunde.Vorname": ["BuyerFirstname", "InvoiceFirstname", "DeliveryFirstname"],
  "Kunde.Nachname": ["BuyerLastname", "InvoiceLastname", "DeliveryLastname"],
  "Kunde.Name": ["BuyerName", "UserName", "BuyerNickname"],
  "Kunde.Firma": ["BuyerCompany", "InvoiceCompany", "Company"],
  "Kunde.FirmaOderName": ["CompanyOrBuyerName"],
  "Kunde.Nummer": ["CustomerNumber"],
  "Kunde.EMail": ["BuyerEmail", "BuyerMail", "Email", "DefaultEmail", "CommercialEmail", "StatusUpdatesEmail"],
  "Kunde.Telefon": ["Phone1", "OrderPhone1", "OrderOrCustomerPhone1"],
  "Kunde.UStId": ["VatId", "CustomerVatId"],
  "Kunde.Titel": ["DeliveryTitle", "InvoiceTitle"],
  "Kunde.Anrede": ["InvoiceSalutation", "DeliverySalutation"],
  "Kunde.AnredeFoermlich": ["InvoiceFormalSalutation", "DeliveryFormalSalutation"],
  "Adresse.Rechnung": ["InvoiceAddress"],
  "Adresse.Rechnung.Strasse": ["InvoiceFullStreet", "InvoiceStreet"],
  "Adresse.Rechnung.PLZ": ["InvoiceZip"],
  "Adresse.Rechnung.Ort": ["InvoiceCity"],
  "Adresse.Rechnung.Land": ["InvoiceCountry"],
  "Adresse.Lieferung": ["DeliveryAddress"],
  "Adresse.Lieferung.Strasse": ["DeliveryFullStreet", "DeliveryStreet"],
  "Adresse.Lieferung.PLZ": ["DeliveryZip"],
  "Adresse.Lieferung.Ort": ["DeliveryCity"],
  "Adresse.Lieferung.Land": ["DeliveryCountry"],
  "Adresse.Lieferung.Name": ["DeliveryName"],
  "Firma.UStId": ["MerchantVatId"],
  "Betrag.Brutto": ["OrderTotal", "TotalCost", "TotalSum"],
  "Betrag.Netto": ["OrderNetAmount"],
  "Betrag.Steuer": ["OrderVatAmount"],
  "Betrag.Rabatt": ["DiscountValue"],
  "Betrag.Bezahlt": ["PaidAmount", "PaidSum"],
  "Betrag.Offen": ["OpenAmount", "UnpaidSum"],
  "Zahlung.Art": ["PaymentTypeName"],
  "Zahlung.ZielTage": ["PaymentDueDays"],
  "Zahlung.Faellig": ["PaymentDueDate"],
  "Heute": ["CurrentDate"],
  "Pos.Bezeichnung": ["Title"],
  "Pos.Menge": ["Quantity"],
  "Pos.Einzelpreis": ["SinglePrice", "Price"],
  "Pos.Gesamt": ["TotalPrice"],
  "Pos.ArtikelNr": ["SKU"],
  "Pos.Nr": ["Index"],
  "Pos.Langtext": ["InvoiceText"],
};
const BILLBEE_ALLE = new Set(Object.values(BILLBEE_PLATZHALTER).flat());
const BILLBEE_ALLE_LC = new Set([...BILLBEE_ALLE].map((x) => x.toLowerCase()));
for (const [name, al] of Object.entries(BILLBEE_PLATZHALTER)) { const e = REGISTRY.find((x) => x.name === name); if (e) e.alias = [...e.alias, ...al]; }

const BY_NAME = new Map();
for (const e of REGISTRY) { BY_NAME.set(e.name.toLowerCase(), e); for (const a of e.alias) BY_NAME.set(a.toLowerCase(), e); }
export const findPlaceholder = (name) => BY_NAME.get(String(name || "").toLowerCase()) || null;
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
  return String(format).replace(/KW|MMMM|JJJJ|TT|MM|JJ|WT|T|M/g, (tok) => ({
    KW: String(isoWeek(d)), MMMM: (sprache === "en" ? MONTHS : MONATE)[m], JJJJ: String(y), TT: pad2(t), MM: pad2(m + 1),
    JJ: pad2(y % 100), WT: WT[d.getUTCDay()], T: String(t), M: String(m + 1),
  }[tok]));
}
const locale = (ctx) => (ctx.sprache === "en" ? "en-GB" : ({ AT: "de-AT", CH: "de-CH" }[ctx.kunde?.land] || "de-DE"));
export function fmtBetrag(cent, format = "", ctx = {}) {
  if (cent == null || cent === "") return "";
  const v = (Number(cent) || 0) / 100;
  if (/^zahl$/i.test(format)) return v.toFixed(2);
  const ohne = /^ohne(W(ä|ae)hrung)?$/i.test(format);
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
const EXPR = /^([A-Za-zÄÖÜäöüß][\wÄÖÜäöüß.]*)(?:([+-])(\d{1,4})([TWMJ]))?(?::(.+))?$/;

function lineCol(text, i) { const pre = text.slice(0, i).split("\n"); return { zeile: pre.length, spalte: pre[pre.length - 1].length + 1 }; }

// Billbee-Schreibweisen übersetzen: Bereichsmarker, Datumsformate (dd.MM.yyyy), Versatz (+1d).
const BILLBEE_BEREICHE = { discountavailable: "wenn Rabatt", trackingnumberavailable: "wenn Bestellung.Sendungsnummer", trackinglinkavailable: "wenn Bestellung.TrackingLink", shippingproductavailable: "wenn Bestellung.Versanddienstleister" };
const BILLBEE_FORMAT = { totalsumnocurrency: "Betrag.Brutto:ohneWährung" };
export function billbeeUebersetzen(text) {
  return String(text ?? "").replace(/\{(\/?)([A-Za-z]+(?:[+-]\d+[hd])*(?::[^{}\n]+)?)\}/g, (ganz, zu, inner) => {
    const name = inner.split(/[:+-]/)[0].toLowerCase();
    if (name === "soldarticlesloop") return zu ? "{/Positionen}" : "{Positionen}";
    if (BILLBEE_BEREICHE[name]) return zu ? "{/wenn}" : `{${BILLBEE_BEREICHE[name]}}`;
    if (zu) return ganz;
    if (BILLBEE_FORMAT[name]) return `{${BILLBEE_FORMAT[name]}}`;
    if (!BILLBEE_ALLE_LC.has(name)) return ganz;
    let [kopf, fmt] = inner.split(/:(.+)/);
    const tage = [...kopf.matchAll(/([+-])(\d+)d/g)].reduce((n, m) => n + (m[1] === "-" ? -1 : 1) * Number(m[2]), 0);
    kopf = kopf.replace(/[+-]\d+[hd]/g, "");
    if (tage) kopf += `${tage < 0 ? "-" : "+"}${Math.abs(tage)}T`;
    if (fmt) fmt = fmt.replace(/yyyy/g, "JJJJ").replace(/yy/g, "JJ").replace(/dd/g, "TT").replace(/\s*hh?:mm(:ss)?/gi, "");
    return `{${kopf}${fmt ? ":" + fmt : ""}}`;
  });
}

export function parseTemplate(text) {
  const src = billbeeUebersetzen(text);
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
    if ((m = /^wenn\s+(nicht\s+)?(.+)$/i.exec(inner))) {
      const node = { type: "if", not: !!m[1], expr: parseExpr(m[2].trim()), raw: m[2].trim(), pos: at, children: [], else: [], inElse: false };
      target().push(node); stack.push(node); continue;
    }
    if (/^sonst$/i.test(inner)) {
      if (cur().type !== "if" || cur().inElse) errors.push({ ...lineCol(src, at), pos: at, message: "{sonst} ohne passendes {wenn …}." });
      else cur().inElse = true;
      continue;
    }
    if (/^\/wenn$/i.test(inner)) {
      if (cur().type !== "if") errors.push({ ...lineCol(src, at), pos: at, message: "{/wenn} ohne passendes {wenn …}." });
      else stack.pop();
      continue;
    }
    if (/^positionen$/i.test(inner)) { const node = { type: "loop", pos: at, children: [] }; target().push(node); stack.push(node); continue; }
    if (/^\/positionen$/i.test(inner)) {
      if (cur().type !== "loop") errors.push({ ...lineCol(src, at), pos: at, message: "{/Positionen} ohne passendes {Positionen}." });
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
    errors.push({ ...lineCol(src, n.pos), pos: n.pos, message: n.type === "if" ? `{wenn ${n.raw}} wird nicht mit {/wenn} geschlossen.` : "{Positionen} wird nicht mit {/Positionen} geschlossen." });
  }
  return { ast: root, errors };
}

function parseExpr(s) {
  const m = EXPR.exec(s);
  if (!m) return null;
  return { name: m[1], shift: m[3] ? { n: (m[2] === "-" ? -1 : 1) * Number(m[3]), unit: m[4] } : null, format: m[5] ? m[5].trim() : "" };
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
    if (e.gruppe === "Positionen" && !inLoop) out.push({ ...lineCol(src, pos), pos, message: `{${e.name}} geht nur innerhalb von {Positionen}…{/Positionen}.` });
    if (expr.shift && e.typ !== "datum") out.push({ ...lineCol(src, pos), pos, message: `Datumsversatz geht nur bei Datumsfeldern, nicht bei {${e.name}}.` });
    if (expr.format && e.typ === "betrag" && !/^(ohne(W(ä|ae)hrung)?|zahl)$/i.test(expr.format)) out.push({ ...lineCol(src, pos), pos, message: `Unbekanntes Betragsformat „${expr.format}“ (erlaubt: ohneWährung, zahl).` });
    if (expr.format && e.typ === "datum" && !/^(KW|MMMM|JJJJ|TT|MM|JJ|WT|T|M|[\s.,/\-:]|\w*?)+$/.test(expr.format)) out.push({ ...lineCol(src, pos), pos, message: `Unbekanntes Datumsformat „${expr.format}“.` });
    if (asCondition && expr.format) out.push({ ...lineCol(src, pos), pos, message: "In {wenn …} ist kein Format erlaubt." });
  };
  const walk = (nodes, inLoop) => {
    for (const n of nodes) {
      if (n.type === "ph") check(n.expr, n.pos, inLoop, n.raw);
      else if (n.type === "if") { if (!n.expr) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: `„{wenn ${n.raw}}“ ist keine gültige Bedingung.` }); else check(n.expr, n.pos, inLoop, n.raw, true); walk(n.children, inLoop); walk(n.else, inLoop); }
      else if (n.type === "loop") { if (kontext === F) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: "{Positionen} ist im Dateinamen nicht erlaubt." }); if (inLoop) out.push({ ...lineCol(src, n.pos), pos: n.pos, message: "{Positionen} kann nicht verschachtelt werden." }); walk(n.children, true); }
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

// Abschnitt für Bedienungsanleitung/Hilfe – generiert aus der Registry.
export function placeholderDocsMarkdown() {
  const out = [];
  for (const g of GRUPPEN) {
    out.push(`#### ${g}`, "", "| Platzhalter | Bedeutung | Beispiel |", "|---|---|---|");
    for (const e of REGISTRY.filter((x) => x.gruppe === g)) {
      const eigene = e.alias.filter((a) => !BILLBEE_ALLE.has(a));
      const alias = eigene.length ? ` (auch ${eigene.map((a) => `\`{${a}}\``).join(", ")})` : "";
      out.push(`| \`{${e.name}}\`${alias} | ${e.beschreibung} | ${String(e.beispiel).replace(/\n/g, " / ")} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

/** Tabelle der Billbee-Platzhalter, die iou.fm versteht (für die Anleitung). */
export function billbeeDocsMarkdown() {
  return ["| Billbee | iou.fm |", "|---|---|", ...Object.entries(BILLBEE_PLATZHALTER).flatMap(([n, al]) => al.map((a) => `| \`{${a}}\` | \`{${n}}\` |`))].join("\n");
}
