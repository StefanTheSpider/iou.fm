// Mahnwesen: Zahlungserinnerung und Mahnstufen für offene Ausgangsrechnungen.
//
// Grundsätze
// - Gemahnt wird nur, was festgeschrieben, nicht storniert und nicht (voll) bezahlt ist.
// - Der offene Betrag kommt aus dem Zahlungsabgleich (matching.js → postenAusBelegen), damit
//   Teilzahlungen und Skonto korrekt berücksichtigt sind.
// - Jede Mahnung wird am Rechnungsbeleg festgehalten (doc.mahnungen[], nach dem Festschreiben
//   erlaubt) und ist danach unveränderbar. Die nächste Stufe gibt es erst, wenn die Frist der
//   vorigen abgelaufen ist.
// - Mahngebühren sind kein Entgelt für eine Leistung und deshalb nicht umsatzsteuerbar
//   (Abschn. 1.3 Abs. 6 UStAE). Verzugszinsen nach § 288 BGB: Basiszinssatz + 9 Prozentpunkte
//   (Unternehmer) bzw. + 5 Prozentpunkte (Verbraucher); Verzugspauschale 40 € nur gegenüber
//   Unternehmern (§ 288 Abs. 5 BGB). Den Basiszinssatz trägt der Nutzer selbst ein (die
//   Bundesbank veröffentlicht ihn zum 1.1. und 1.7.); die App rät ihn nicht.
import { ARTEN, faelligAm } from "./documents.js";
import { roundCent } from "./tax.js";
import { postenAusBelegen } from "../matching.js";
import { belegZuPdfDaten } from "./pdfModel.js";
import { renderTemplate, fmtBetrag, fmtDate } from "./placeholders.js";

export const STANDARD_MAHNWESEN = {
  aktiv: true,
  stufen: [
    { stufe: 0, name: "Zahlungserinnerung", tageNachFaelligkeit: 7, fristTage: 7, gebuehrCent: 0,
      betreff: "Zahlungserinnerung zu Rechnung {DocumentNumber}",
      text: "{CustomerSalutationFormal},\n\nsicher ist es Ihrer Aufmerksamkeit entgangen: Unsere Rechnung {DocumentNumber} vom {DocumentDate} über {AmountGross} ist seit dem {DueDate} fällig. Bitte überweisen Sie den offenen Betrag bis zum {ReminderDeadline} auf {CompanyIban}.\n\nSollten Sie bereits gezahlt haben, betrachten Sie dieses Schreiben bitte als gegenstandslos." },
    { stufe: 1, name: "1. Mahnung", tageNachFaelligkeit: 21, fristTage: 7, gebuehrCent: 500,
      betreff: "1. Mahnung zu Rechnung {DocumentNumber}",
      text: "{CustomerSalutationFormal},\n\nauf unsere Zahlungserinnerung haben wir leider noch keinen Zahlungseingang festgestellt. Bitte überweisen Sie den offenen Betrag einschließlich Mahngebühr bis zum {ReminderDeadline}." },
    { stufe: 2, name: "2. Mahnung", tageNachFaelligkeit: 35, fristTage: 7, gebuehrCent: 1000,
      betreff: "2. Mahnung zu Rechnung {DocumentNumber}",
      text: "{CustomerSalutationFormal},\n\ntrotz Zahlungserinnerung und Mahnung ist die Rechnung weiterhin offen. Bitte begleichen Sie den Gesamtbetrag bis zum {ReminderDeadline}. Danach müssen wir die Forderung ohne weitere Ankündigung an ein Inkassounternehmen bzw. das gerichtliche Mahnverfahren abgeben." },
  ],
  verzugszinsen: false,
  basiszinssatz: "",          // in Prozent, z. B. "1,27" – vom Nutzer einzutragen
  pauschale40: false,         // § 288 Abs. 5 BGB, nur B2B
};

const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const tage = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const plusTage = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function mahnwesenConfig(company = {}) {
  const c = company.mahnwesen || {};
  const stufen = (c.stufen?.length ? c.stufen : STANDARD_MAHNWESEN.stufen).map((s, i) => ({ ...STANDARD_MAHNWESEN.stufen[Math.min(i, 2)], ...s, stufe: i }));
  return { ...STANDARD_MAHNWESEN, ...c, stufen };
}

// Verzugszinsen (taggenau, Jahr = 365 Tage) auf den offenen Betrag ab dem Tag nach Fälligkeit.
export function verzugszinsenCent(offenCent, faellig, bis, { basiszinssatz, b2b }) {
  const t = tage(faellig, bis);
  if (t <= 0 || offenCent <= 0) return 0;
  const satz = num(basiszinssatz) + (b2b ? 9 : 5);
  if (satz <= 0) return 0;
  return roundCent(offenCent * satz / 100 * t / 365);
}

/**
 * Übersicht aller offenen Rechnungen mit Mahnstand.
 * @returns [{ doc, offenCent, faellig, tageUeberfaellig, letzte, naechste, mahnbarAb, mahnbar }]
 */
export function mahnUebersicht(documents = [], matches = [], company = {}, heute = new Date().toISOString().slice(0, 10)) {
  const cfg = mahnwesenConfig(company);
  const offen = new Map(postenAusBelegen(documents, matches).map((p) => [p.docId || p.id, p]));
  const out = [];
  for (const doc of documents) {
    if (doc.art !== "rechnung" || !doc.lockedAt || doc.test || ["storniert", "bezahlt"].includes(doc.status)) continue;
    const p = offen.get(doc.id);
    if (!p) continue;                       // laut Zahlungsabgleich bezahlt
    const offenCent = p.offenCent;
    if (!(offenCent > 0)) continue;
    const faellig = doc.faelligAm || faelligAm(doc);
    if (!faellig) continue;
    const tageUeberfaellig = tage(faellig, heute);
    const bisher = (doc.mahnungen || []).slice().sort((a, b) => a.stufe - b.stufe);
    const letzte = bisher[bisher.length - 1] || null;
    const naechsteNr = letzte ? letzte.stufe + 1 : 0;
    const naechste = cfg.stufen[naechsteNr] || null;
    let mahnbarAb = null;
    if (naechste) {
      const abFaelligkeit = plusTage(faellig, Number(naechste.tageNachFaelligkeit) || 0);
      const abFrist = letzte?.frist ? plusTage(letzte.frist, 1) : abFaelligkeit;
      mahnbarAb = abFaelligkeit > abFrist ? abFaelligkeit : abFrist;
    }
    out.push({ doc, offenCent, faellig, tageUeberfaellig, letzte, naechste, mahnbarAb, mahnbar: !!(cfg.aktiv && naechste && mahnbarAb && mahnbarAb <= heute) });
  }
  return out.sort((a, b) => b.tageUeberfaellig - a.tageUeberfaellig);
}

/** Neue Mahnung (Datensatz) für einen Eintrag aus mahnUebersicht(). */
export function mahnungErstellen(eintrag, company = {}, { heute = new Date().toISOString().slice(0, 10), now = Date.now(), von = "" } = {}) {
  const cfg = mahnwesenConfig(company);
  const st = eintrag.naechste;
  if (!st) throw new Error("Für diese Rechnung ist keine weitere Mahnstufe eingerichtet.");
  if (!eintrag.mahnbar && !(eintrag.mahnbarAb && eintrag.mahnbarAb <= heute)) throw new Error(`Die nächste Stufe ist erst ab ${eintrag.mahnbarAb?.split("-").reverse().join(".")} möglich.`);
  const b2b = (eintrag.doc.kunde?.typ || "B2B") !== "B2C";
  // frühere Gebühren und eine schon berechnete Verzugspauschale bleiben Teil der Forderung
  const bisherigeGebuehren = (eintrag.doc.mahnungen || []).reduce((s, m) => s + (m.gebuehrCent || 0) + (m.pauschaleCent || 0), 0);
  const zinsenCent = cfg.verzugszinsen && num(cfg.basiszinssatz) ? verzugszinsenCent(eintrag.offenCent, eintrag.faellig, heute, { basiszinssatz: cfg.basiszinssatz, b2b }) : 0;
  const pauschaleCent = cfg.pauschale40 && b2b && !(eintrag.doc.mahnungen || []).some((m) => m.pauschaleCent) ? 4000 : 0;
  const gebuehrCent = Number(st.gebuehrCent) || 0;
  return {
    id: crypto.randomUUID(),
    stufe: st.stufe,
    name: st.name,
    datum: heute,
    frist: plusTage(heute, Number(st.fristTage) || 7),
    offenCent: eintrag.offenCent,
    gebuehrCent,
    fruehereGebuehrenCent: bisherigeGebuehren,
    zinsenCent,
    pauschaleCent,
    summeCent: eintrag.offenCent + gebuehrCent + bisherigeGebuehren + zinsenCent + pauschaleCent,
    erstelltVon: von,
    createdAt: now,
    versand: null,
  };
}

// Kontext für Platzhalter in Mahntexten ({ReminderLevel}, {ReminderDeadline} …).
export const mahnKontext = (m) => ({ stufe: m.stufe, name: m.name, frist: m.frist, gebuehrCent: m.gebuehrCent, zinsenCent: m.zinsenCent, summeCent: m.summeCent, tageUeberfaellig: m.tageUeberfaellig });


// Platzhalter-Kontext für Mahntexte und Mahn-Mails.
export function mahnTextKontext(doc, m, heute) {
  const faellig = doc.faelligAm || faelligAm(doc);
  return { doc, firma: doc.firma || {}, kunde: doc.kunde || {}, heute: heute || m.datum, sprache: "de",
    mahnung: { ...m, tageUeberfaellig: faellig ? Math.max(0, tage(faellig, m.datum)) : 0 } };
}

/** Darstellungsmodell (wie belegZuPdfDaten) für das Mahnschreiben. */
export function mahnungZuPdfDaten(doc, m, { company, layout = {}, heute } = {}) {
  const cfg = mahnwesenConfig(company || doc.firma || {});
  const st = cfg.stufen[m.stufe] || {};
  const base = belegZuPdfDaten(doc, { layout, heute: heute || m.datum });
  const ctx = mahnTextKontext(doc, m, heute);
  const d = (iso) => (iso ? fmtDate(iso, "TT.MM.JJJJ") : "");
  const eur = (c) => fmtBetrag(c, "", ctx);
  const faellig = doc.faelligAm || faelligAm(doc);
  const pos = [
    { typ: "artikel", nr: "1", bez: `Rechnung ${doc.nummer} vom ${d(doc.datum)}`, lang: `fällig seit ${d(faellig)}${m.offenCent !== doc.summen?.bruttoCent ? ` · Rechnungsbetrag ${eur(doc.summen?.bruttoCent)}, offen` : ""}`, gesamt: eur(m.offenCent) },
  ];
  let nr = 1;
  if (m.fruehereGebuehrenCent) pos.push({ typ: "artikel", nr: String(++nr), bez: "Gebühren aus früheren Mahnschreiben", gesamt: eur(m.fruehereGebuehrenCent) });
  if (m.gebuehrCent) pos.push({ typ: "artikel", nr: String(++nr), bez: `Mahngebühr ${m.name}`, gesamt: eur(m.gebuehrCent) });
  if (m.zinsenCent) pos.push({ typ: "artikel", nr: String(++nr), bez: "Verzugszinsen (§ 288 BGB)", lang: `${(num(cfg.basiszinssatz) + ((doc.kunde?.typ || "B2B") !== "B2C" ? 9 : 5)).toLocaleString("de-DE")} % p. a. vom ${d(faellig)} bis ${d(m.datum)}`, gesamt: eur(m.zinsenCent) });
  if (m.pauschaleCent) pos.push({ typ: "artikel", nr: String(++nr), bez: "Verzugspauschale (§ 288 Abs. 5 BGB)", gesamt: eur(m.pauschaleCent) });
  const b = (doc.firma || {}).bank || {};
  return {
    ...base,
    titel: m.name,
    nummer: "",
    info: [["Datum", d(m.datum)], ...(doc.kunde?.nr ? [["Kundennummer", doc.kunde.nr]] : []), ["Rechnung", doc.nummer], ["Rechnungsdatum", d(doc.datum)], ["Fällig seit", d(faellig)], ["Neue Frist", d(m.frist)]],
    betreff: renderTemplate(st.betreff || `${m.name} zu Rechnung {DocumentNumber}`, ctx),
    textVor: renderTemplate(st.text || "", ctx),
    positionen: pos,
    summen: [["Gesamtforderung", eur(m.summeCent), true]],
    hinweise: [m.gebuehrCent || m.zinsenCent || m.fruehereGebuehrenCent || m.pauschaleCent ? "Mahngebühren, Verzugszinsen und Pauschalen unterliegen nicht der Umsatzsteuer." : ""].filter(Boolean),
    textNach: `Bitte überweisen Sie ${eur(m.summeCent)} bis zum ${d(m.frist)}${b.iban ? ` auf IBAN ${b.iban}${b.bic ? ` (BIC ${b.bic})` : ""}` : ""}. Verwendungszweck: ${doc.nummer}`,
    layout: { ...base.layout, spalten: { nr: true, menge: false, einheit: false, einzel: false, rabatt: false, steuer: false, gesamt: true } },
  };
}

export const mahnDateiname = (doc, m) => `${m.name} ${doc.nummer} ${m.datum}`.replace(/[\\/:*?"<>|]+/g, "-") + ".pdf";

export { ARTEN };
