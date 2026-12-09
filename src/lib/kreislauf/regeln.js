// Wenn-Dann-Regeln („Automatik“) – gemeinsames Modul für App (Editor, Probelauf) und Hub
// (echte Ausführung). Reines JavaScript, keine Abhängigkeiten, keine Browser-APIs.
//
// Eine Regel ist EIN Ablauf (statt getrennter Regeln, bei denen Rechnung erzeugen und Rechnung mailen
// zwei verkettete Regeln sind):
//   { id, name, aktiv, ausloeser: { typ, …Parameter },
//     bedingungen: { modus: "alle"|"eine", liste: [ { feld, op, wert } | Gruppe ] },
//     schritte: [ { typ, …Parameter } ] }
// Warten ist ein normaler Schritt („warte 7 Tage, dann nur wenn noch unbezahlt …“).
//
// Kontext für Bedingungen (vom Aufrufer zusammengestellt):
//   { bestellung (aus shopifyBeleg.bestellungAusShopify), kunde, rechnung, kundeStatistik:
//     { auftraege, umsatzCent, offeneBestellungen }, jetzt: Date }

import { istEU } from "./shopifyBeleg.js";

const TAG = 86400000;
const lower = (s) => String(s ?? "").toLowerCase();
const euro = (c) => `${(Number(c || 0) / 100).toFixed(2).replace(".", ",")} €`;
const liste = (v) => (Array.isArray(v) ? v : String(v ?? "").split(",").map((x) => x.trim()).filter(Boolean));

// ------------------------------------------------------------------ Auslöser ---
export const AUSLOESER = {
  "bestellung.neu": { label: "Neue Shopify-Bestellung", satz: () => "eine neue Shopify-Bestellung eingeht", objekt: "bestellung" },
  "bestellung.bezahlt": { label: "Bestellung bezahlt", satz: () => "eine Shopify-Bestellung bezahlt ist", objekt: "bestellung" },
  "bestellung.versendet": { label: "Bestellung versendet", satz: () => "eine Shopify-Bestellung versendet wurde", objekt: "bestellung" },
  "bestellung.abgeschlossen": { label: "Bestellung abgeschlossen", satz: () => "eine Shopify-Bestellung abgeschlossen (archiviert) wird", objekt: "bestellung" },
  "bestellung.storniert": { label: "Bestellung storniert", satz: () => "eine Shopify-Bestellung storniert wird", objekt: "bestellung" },
  "bestellung.erstattet": { label: "Geld erstattet", satz: () => "in Shopify Geld erstattet wird", objekt: "bestellung" },
  "rechnung.ueberfaellig": { label: "Rechnung überfällig", satz: (a) => `eine Rechnung ${a.tage || 1} Tag${(a.tage || 1) == 1 ? "" : "e"} überfällig ist`, objekt: "rechnung" },
  "rechnung.erstellt": { label: "Rechnung erstellt", satz: () => "eine Rechnung erstellt wurde", objekt: "rechnung" },
  "kunde.neu": { label: "Neuer Kunde", satz: () => "ein neuer Kunde angelegt wird", objekt: "kunde" },
  zeitplan: { label: "Zeitplan", satz: (a) => zeitplanSatz(a), objekt: "keins" },
  manuell: { label: "Von Hand", satz: () => "du die Regel für ausgewählte Bestellungen startest", objekt: "bestellung" },
};

const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
function zeitplanSatz(a = {}) {
  const uhr = a.uhrzeit || "08:00";
  if (a.rhythmus === "woechentlich") return `jeden ${WOCHENTAGE[a.wochentag ?? 1]} um ${uhr} Uhr`;
  if (a.rhythmus === "monatlich") return `am ${a.tag || 1}. jedes Monats um ${uhr} Uhr`;
  return `täglich um ${uhr} Uhr`;
}

/** Ist ein Zeitplan jetzt fällig? `letzterLauf` = ms oder null. Uhrzeit in Ortszeit des Hubs (Europe/Berlin). */
export function zeitplanFaellig(a = {}, letzterLauf, jetzt = new Date()) {
  const [h, m] = String(a.uhrzeit || "08:00").split(":").map(Number);
  const soll = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate(), h || 0, m || 0, 0, 0);
  if (jetzt < soll) return false;
  if (a.rhythmus === "woechentlich" && jetzt.getDay() !== (a.wochentag ?? 1)) return false;
  if (a.rhythmus === "monatlich") {
    const letzterTag = new Date(jetzt.getFullYear(), jetzt.getMonth() + 1, 0).getDate();
    if (jetzt.getDate() !== Math.min(a.tag || 1, letzterTag)) return false;
  }
  return !letzterLauf || letzterLauf < soll.getTime();
}

// --------------------------------------------------------------- Bedingungen ---
// typ bestimmt die Operatoren im Editor: text | zahl | betrag | tage | auswahl | ja | liste
const OPS = {
  text: ["ist", "istNicht", "enthaelt", "enthaeltNicht", "beginntMit", "regex", "leer", "nichtLeer"],
  liste: ["enthaelt", "enthaeltNicht", "leer", "nichtLeer"],
  auswahl: ["istEinesVon", "istKeinesVon"],
  zahl: ["min", "max", "gleich"], betrag: ["min", "max", "gleich"], tage: ["max", "min"],
  ja: ["ja", "nein"],
};
export const OP_TEXT = {
  ist: "ist", istNicht: "ist nicht", enthaelt: "enthält", enthaeltNicht: "enthält nicht", beginntMit: "beginnt mit",
  regex: "passt zum Muster", leer: "ist leer", nichtLeer: "ist nicht leer", istEinesVon: "ist", istKeinesVon: "ist nicht",
  min: "ist mindestens", max: "ist höchstens", gleich: "ist genau", ja: "", nein: "nicht",
};

const B = (feld, label, typ, get, extra = {}) => ({ feld, label, typ, get, ops: OPS[typ], ...extra });
const b = (c) => c.bestellung || {};
const kontextLand = (c) => b(c).lieferadresse?.land || b(c).rechnungsadresse?.land || c.kunde?.land || "DE";

export const BEDINGUNGEN = [
  // Bestellung
  B("shop", "Shop", "auswahl", (c) => b(c).shop),
  B("bestellnummer", "Bestellnummer", "text", (c) => b(c).nummer),
  B("zahlstatus", "Zahlstatus", "auswahl", (c) => b(c).zahlstatus, { werte: { paid: "bezahlt", pending: "offen", authorized: "autorisiert", partially_paid: "teilweise bezahlt", refunded: "erstattet", partially_refunded: "teilweise erstattet", voided: "storniert" } }),
  B("versandstatus", "Versandstatus", "auswahl", (c) => b(c).versandstatus, { werte: { fulfilled: "versendet", unfulfilled: "nicht versendet", partially_fulfilled: "teilweise versendet" } }),
  B("zahlart", "Zahlart", "liste", (c) => b(c).zahlarten),
  B("summe", "Bestellsumme (brutto)", "betrag", (c) => b(c).summeCent),
  B("bestellalter", "Alter der Bestellung (Tage)", "tage", (c) => (b(c).erstelltAm ? Math.floor(((c.jetzt || new Date()) - new Date(b(c).erstelltAm)) / TAG) : null)),
  B("tags", "Tags der Bestellung", "liste", (c) => b(c).tags),
  B("positionen.anzahl", "Anzahl Positionen", "zahl", (c) => (b(c).positionen || []).length),
  B("artikel.menge", "Anzahl Artikel (Stückzahl)", "zahl", (c) => (b(c).positionen || []).reduce((n, p) => n + (Number(p.menge) || 0), 0)),
  B("versandkosten", "Versandkosten (brutto)", "betrag", (c) => (b(c).versand ? b(c).versand.reduce((n, v) => n + (Number(v.bruttoCent ?? v.summeCent ?? v.preisCent) || 0), 0) : null)),
  B("teilbezahlt", "Bestellung ist nur teilweise bezahlt", "ja", (c) => b(c).zahlstatus === "partially_paid" || (b(c).offenCent > 0 && b(c).offenCent < b(c).summeCent && b(c).zahlstatus !== "pending")),
  B("hatZahldatum", "Bestellung hat ein Zahldatum", "ja", (c) => !!b(c).bezahltAm),
  B("physisch", "Bestellung enthält physische Artikel", "ja", (c) => (b(c).positionen || []).some((p) => !p.digital)),
  B("artikel.text", "Ein Artikel (Titel, SKU oder Eigenschaft)", "liste", (c) => (b(c).positionen || []).flatMap((p) => [p.titel, p.sku, ...(p.merkmale || [])])),
  B("nurDigital", "Bestellung enthält nur digitale Artikel", "ja", (c) => (b(c).positionen || []).length > 0 && b(c).positionen.every((p) => p.digital)),
  B("waehrung", "Währung", "auswahl", (c) => b(c).waehrung),
  // Adresse / Land
  B("land.rechnung", "Land der Rechnungsadresse", "auswahl", (c) => b(c).rechnungsadresse?.land || c.kunde?.land || "DE"),
  B("land.liefer", "Lieferland", "auswahl", (c) => kontextLand(c)),
  B("liefergebiet", "Liefergebiet", "auswahl", (c) => { const l = kontextLand(c); return l === "DE" ? "inland" : istEU(l) ? "eu" : "drittland"; }, { werte: { inland: "Deutschland", eu: "anderes EU-Land", drittland: "außerhalb der EU" } }),
  B("adressenGleich", "Liefer- und Rechnungsadresse sind gleich", "ja", (c) => !b(c).lieferadresse || JSON.stringify(b(c).lieferadresse) === JSON.stringify(b(c).rechnungsadresse)),
  B("adresse.text", "Adresse", "text", (c) => [b(c).rechnungsadresse, b(c).lieferadresse].filter(Boolean).map((a) => Object.values(a).join(" ")).join(" | ")),
  // Kunde
  B("geschaeftsart", "Kundenart", "auswahl", (c) => (c.kunde?.ustId || c.kunde?.firma || b(c).rechnungsadresse?.firma ? "b2b" : "b2c"), { werte: { b2b: "Firmenkunde", b2c: "Privatkunde" } }),
  B("kunde.eRechnung", "Kunde möchte E-Rechnung", "ja", (c) => !!(c.kunde?.leitwegId || /xrechnung|zugferd/.test(c.kunde?.format || ""))),
  B("kunde.leitwegId", "Kunde hat Leitweg-ID (Behörde)", "ja", (c) => !!c.kunde?.leitwegId),
  B("kunde.sprache", "Sprache des Kunden", "auswahl", (c) => c.kunde?.sprache || b(c).sprache || "de"),
  B("kunde.auftraege", "Anzahl Bestellungen des Kunden", "zahl", (c) => c.kundeStatistik?.auftraege ?? null),
  B("kunde.umsatz", "Umsatz des Kunden (brutto)", "betrag", (c) => c.kundeStatistik?.umsatzCent ?? null),
  B("kunde.offen", "Kunde hat weitere offene Rechnungen", "ja", (c) => (c.kundeStatistik?.offeneBestellungen || 0) > 0),
  B("kunde.email", "Kunde hat E-Mail-Adresse", "ja", (c) => !!(c.kunde?.email || b(c).email)),
  // Rechnung
  B("rechnung.vorhanden", "Rechnung wurde schon erstellt", "ja", (c) => !!c.rechnung),
  B("rechnung.offen", "Rechnung ist noch offen", "ja", (c) => !!c.rechnung && (c.rechnung.summen?.offenCent ?? 0) > 0 && !["bezahlt", "storniert"].includes(c.rechnung.status)),
  B("rechnung.alter", "Alter der Rechnung (Tage)", "tage", (c) => (c.rechnung?.datum ? Math.floor(((c.jetzt || new Date()) - new Date(c.rechnung.datum + "T00:00:00")) / TAG) : null)),
  B("rechnung.mahnstufe", "Erreichte Mahnstufe", "zahl", (c) => (c.rechnung?.mahnungen?.length ? Math.max(...c.rechnung.mahnungen.map((m) => m.stufe)) + 1 : 0)),
];
const BED = new Map(BEDINGUNGEN.map((x) => [x.feld, x]));
export const bedingung = (feld) => BED.get(feld) || null;

function vergleiche(def, op, wert, ist) {
  switch (op) {
    case "ja": return ist === true;
    case "nein": return ist === false;
    case "leer": return ist == null || ist === "" || (Array.isArray(ist) && !ist.length);
    case "nichtLeer": return !(ist == null || ist === "" || (Array.isArray(ist) && !ist.length));
  }
  if (ist == null) return false;
  if (def.typ === "liste") {
    const xs = (Array.isArray(ist) ? ist : [ist]).map(lower);
    const ws = liste(wert).map(lower);
    const hit = ws.some((w) => xs.some((x) => x.includes(w)));
    return op === "enthaeltNicht" ? !hit : hit;
  }
  if (def.typ === "auswahl") {
    const hit = liste(wert).map(lower).includes(lower(ist));
    return op === "istKeinesVon" ? !hit : hit;
  }
  if (def.typ === "zahl" || def.typ === "betrag" || def.typ === "tage") {
    const n = Number(ist), w = Number(wert);
    return op === "min" ? n >= w : op === "max" ? n <= w : n === w;
  }
  const s = lower(ist), w = lower(wert);
  switch (op) {
    case "ist": return s === w;
    case "istNicht": return s !== w;
    case "enthaelt": return liste(wert).some((x) => s.includes(lower(x)));
    case "enthaeltNicht": return !liste(wert).some((x) => s.includes(lower(x)));
    case "beginntMit": return s.startsWith(w);
    case "regex": try { return new RegExp(String(wert), "i").test(String(ist)); } catch { return false; }
  }
  return false;
}

const wertText = (def, wert) => {
  if (def.typ === "betrag") return euro(wert);
  if (def.typ === "tage") return `${wert} Tage`;
  if (def.werte) return liste(wert).map((w) => def.werte[w] || w).join(" oder ");
  if (def.typ === "liste" || def.typ === "auswahl") return liste(wert).map((w) => `„${w}“`).join(" oder ");
  return `„${wert}“`;
};

/** Bedingung als deutscher Satzteil, z. B. „Zahlstatus ist bezahlt“. */
export function bedingungSatz(x) {
  if (x.liste) return `(${x.liste.map(bedingungSatz).join(x.modus === "eine" ? " oder " : " und ")})`;
  const def = bedingung(x.feld);
  if (!def) return `unbekannte Bedingung „${x.feld}“`;
  if (def.typ === "ja") return x.op === "nein" ? `nicht: ${def.label}` : def.label;
  if (x.op === "leer" || x.op === "nichtLeer") return `${def.label} ${OP_TEXT[x.op]}`;
  return `${def.label} ${OP_TEXT[x.op] || x.op} ${wertText(def, x.wert)}`;
}

/**
 * Bedingungen prüfen. Liefert { ok, details: [{ satz, ok, ist }] } – details erklären im
 * Probelauf, warum eine Regel (nicht) greift.
 */
export function pruefeBedingungen(gruppe, ctx) {
  const g = gruppe || { modus: "alle", liste: [] };
  const details = [];
  const ergebnisse = (g.liste || []).map((x) => {
    if (x.liste) {
      const r = pruefeBedingungen(x, ctx);
      details.push({ satz: bedingungSatz(x), ok: r.ok, unter: r.details });
      return r.ok;
    }
    const def = bedingung(x.feld);
    const ist = def ? def.get(ctx) : undefined;
    const ok = def ? vergleiche(def, x.op, x.wert, ist) : false;
    details.push({ satz: bedingungSatz(x), ok, ist: istText(def, ist) });
    return ok;
  });
  const ok = !ergebnisse.length || (g.modus === "eine" ? ergebnisse.some(Boolean) : ergebnisse.every(Boolean));
  return { ok, details };
}
function istText(def, ist) {
  if (!def) return "";
  if (ist == null || ist === "") return "(leer)";
  if (def.typ === "ja") return ist ? "ja" : "nein";
  if (def.typ === "betrag") return euro(ist);
  if (def.werte) return def.werte[ist] || ist;
  return Array.isArray(ist) ? ist.join(", ") || "(leer)" : String(ist);
}

// ------------------------------------------------------------------- Schritte ---
export const FORMATE_TEXT = { auto: "E-Rechnung passend zum Kunden", pdf: "nur PDF (keine E-Rechnung)", "zugferd-en16931": "ZUGFeRD", "xrechnung-cii": "XRechnung", "xrechnung-ubl": "XRechnung (UBL)" };
export const SCHRITTE = {
  "beleg.erstellen": { label: "Beleg erstellen", satz: (s) => s.test ? `Testrechnung erstellen (Nummernkreis TEST, wird nicht versendet${s.sprache === "en" ? ", auf Englisch" : ""})` : `${{ rechnung: "Rechnung", gutschrift: "Gutschrift", storno: "Stornorechnung", auftrag: "Auftragsbestätigung" }[s.art || "rechnung"]} erstellen (${[FORMATE_TEXT[s.format || "auto"], s.sprache === "en" ? "auf Englisch" : "", s.steuerfall === "R25" ? "als Reiseleistung § 25" : s.steuerfall === "D25A" ? "differenzbesteuert § 25a" : "", s.zahlungszielTage !== "" && s.zahlungszielTage != null ? `zahlbar in ${s.zahlungszielTage} Tagen` : "", s.serieId ? `Nummernkreis ${s.serieId}` : ""].filter(Boolean).join(", ")})` },
  "mail.kunde": { label: "E-Mail an Kunden", satz: (s, v) => `E-Mail „${vorlageName(v, s.vorlageId)}“ an den Kunden senden${s.bcc ? ` (Kopie an ${s.bcc})` : ""}` },
  "mail.adresse": { label: "E-Mail an Adresse", satz: (s, v) => `E-Mail „${vorlageName(v, s.vorlageId)}“ an ${s.an || "?"} senden` },
  webhook: { label: "Andere Adresse benachrichtigen (Webhook)", satz: (s) => `Daten an ${s.url || "?"} melden` },
  "status.setzen": { label: "Status ändern", satz: (s) => `Status auf „${s.status}“ setzen` },
  "layout.festlegen": { label: "Rechnungslayout festlegen", satz: (s, v, l) => `für spätere Rechnungen dieser Bestellung das Layout „${(l || []).find((x) => x.id === s.layoutId)?.name || "?"}“ verwenden` },
  "sprache.festlegen": { label: "Sprache festlegen", satz: (s) => `Rechnungen und E-Mails zu dieser Bestellung auf ${s.sprache === "en" ? "Englisch" : "Deutsch"}` },
  "tag.hinzu": { label: "Tag setzen", satz: (s) => `Tag „${s.tag}“ setzen` },
  "tag.weg": { label: "Tag entfernen", satz: (s) => `Tag „${s.tag}“ entfernen` },
  warten: { label: "Warten", satz: (s) => `${s.tage || 0} Tag${s.tage == 1 ? "" : "e"} warten${s.nurWenn?.liste?.length ? `, dann nur weiter, wenn ${s.nurWenn.liste.map(bedingungSatz).join(s.nurWenn.modus === "eine" ? " oder " : " und ")}` : ""}` },
  mahnung: { label: "Mahnung senden", satz: (s) => `nächste Mahnstufe (Erinnerung, 1. Mahnung …) erstellen und an den Kunden mailen${s.bcc ? ` (Kopie an ${s.bcc})` : ""}` },
  "shopify.anhaengen": { label: "Rechnungsnummer in Shopify speichern", satz: () => "Rechnungsnummer und -datum an der Shopify-Bestellung speichern" },
};
const vorlageName = (vorlagen = [], id) => vorlagen.find((v) => v.id === id)?.name || "?";

/** Format für die Rechnung, wenn „passend zum Kunden“ gewählt ist. */
export function formatFuerKunde(kunde = {}, gewaehlt = "auto") {
  if (gewaehlt && gewaehlt !== "auto") return gewaehlt;
  if (kunde.format) return kunde.format;
  if (kunde.leitwegId) return "xrechnung-cii";
  // Standard ist immer die E-Rechnung: ZUGFeRD ist ein PDF mit eingebettetem XML, also für
  // Privatkunden lesbar wie ein normales PDF und für Firmen maschinell auswertbar.
  return "zugferd-en16931";
}

// --------------------------------------------------------- Satz, Prüfung, Plan ---
/** Die ganze Regel als lesbarer Satz – so steht sie in der Liste. */
export function regelSatz(r, { vorlagen = [], layouts = [] } = {}) {
  const a = AUSLOESER[r.ausloeser?.typ];
  const wenn = a ? a.satz(r.ausloeser || {}) : "?";
  const bed = (r.bedingungen?.liste || []).length ? ` und ${r.bedingungen.liste.map(bedingungSatz).join(r.bedingungen.modus === "eine" ? " oder " : " und ")}` : "";
  const dann = (r.schritte || []).map((s) => SCHRITTE[s.typ]?.satz(s, vorlagen, layouts) || s.typ).join(", dann ");
  return `Wenn ${wenn}${bed}: ${dann}.${r.stopp ? " Danach keine weiteren Regeln." : ""}`;
}

/** Fehler, die das Speichern verhindern (deutsch, für den Editor). */
export function validiereRegel(r, { vorlagen = [], layouts = [] } = {}) {
  const fehler = [];
  if (!String(r.name || "").trim()) fehler.push("Bitte gib der Regel einen Namen.");
  if (!AUSLOESER[r.ausloeser?.typ]) fehler.push("Bitte wähle aus, wann die Regel starten soll.");
  if (r.ausloeser?.typ === "rechnung.ueberfaellig" && !(Number(r.ausloeser.tage) >= 1)) fehler.push("Gib an, nach wie vielen Tagen Überfälligkeit die Regel starten soll.");
  const pruefe = (g) => (g?.liste || []).forEach((x) => {
    if (x.liste) return pruefe(x);
    const def = bedingung(x.feld);
    if (!def) return fehler.push(`Unbekannte Bedingung „${x.feld}“.`);
    if (!def.ops.includes(x.op)) fehler.push(`„${def.label}“: Vergleich „${x.op}“ passt nicht.`);
    if (!["ja", "nein", "leer", "nichtLeer"].includes(x.op) && (x.wert == null || x.wert === "")) fehler.push(`„${def.label}“: Bitte einen Wert eintragen.`);
    if (x.op === "regex") { try { new RegExp(x.wert); } catch { fehler.push(`„${def.label}“: Das Muster ist ungültig.`); } }
  });
  pruefe(r.bedingungen);
  if (!(r.schritte || []).length) fehler.push("Die Regel braucht mindestens einen Schritt.");
  let belegDa = false, testDa = false;
  (r.schritte || []).forEach((s, i) => {
    const n = `Schritt ${i + 1}`;
    if (!SCHRITTE[s.typ]) return fehler.push(`${n}: unbekannte Aktion.`);
    if (s.typ === "beleg.erstellen") { belegDa = true; testDa = testDa || !!s.test; }
    if (testDa && ["mail.kunde", "mail.adresse", "shopify.anhaengen", "webhook"].includes(s.typ)) fehler.push(`${n}: Testrechnungen werden nie versendet oder weitergegeben. Bitte diesen Schritt entfernen.`);
    if ((s.typ === "mail.kunde" || s.typ === "mail.adresse") && !vorlagen.some((v) => v.id === s.vorlageId)) fehler.push(`${n}: Bitte eine E-Mail-Vorlage wählen.`);
    if (s.typ === "mail.adresse" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.an || "")) fehler.push(`${n}: Die E-Mail-Adresse ist ungültig.`);
    if (s.bcc && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.bcc)) fehler.push(`${n}: Die Kopie-Adresse ist ungültig.`);
    if (s.typ === "warten" && !(Number(s.tage) > 0 || Number(s.stunden) > 0)) fehler.push(`${n}: Wie lange soll gewartet werden?`);
    if ((s.typ === "tag.hinzu" || s.typ === "tag.weg") && !String(s.tag || "").trim()) fehler.push(`${n}: Welcher Tag?`);
    if ((s.typ === "beleg.erstellen" || s.typ === "layout.festlegen") && s.layoutId && !layouts.some((l) => l.id === s.layoutId)) fehler.push(`${n}: Das gewählte Layout gibt es nicht mehr.`);
    if (s.typ === "layout.festlegen" && !s.layoutId) fehler.push(`${n}: Bitte ein Layout wählen.`);
    if (s.typ === "webhook" && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(s.url || "")) fehler.push(`${n}: Bitte eine Internetadresse mit https:// eintragen.`);
    if (s.typ === "beleg.erstellen" && s.zahlungszielTage !== "" && s.zahlungszielTage != null && !(Number(s.zahlungszielTage) >= 0 && Number(s.zahlungszielTage) <= 365)) fehler.push(`${n}: Das Zahlungsziel muss zwischen 0 und 365 Tagen liegen.`);
    if (s.typ === "shopify.anhaengen" && !belegDa && AUSLOESER[r.ausloeser?.typ]?.objekt === "bestellung") fehler.push(`${n}: Vorher muss ein Beleg erstellt werden.`);
  });
  return fehler;
}

/** Passt ein Ereignis zum Auslöser der Regel? */
export function ausloeserPasst(r, ereignis = {}) {
  if (!r.aktiv) return false;
  const t = r.ausloeser?.typ;
  if (t !== ereignis.typ) return false;
  if (t === "rechnung.ueberfaellig") return Number(ereignis.tageUeberfaellig) === Number(r.ausloeser.tage);
  return true;
}

/** Eindeutiger Schlüssel gegen Doppelausführung (Shopify schickt Webhooks mehrfach). */
export const ausfuehrungsSchluessel = (regelId, objektId, schrittIndex = 0) => `${regelId}|${objektId}|${schrittIndex}`;

/**
 * Was würde passieren? Für Probelauf UND Ausführung. Liefert
 *   { passt, details, jetzt: [Schritte], spaeter: { abSchritt, faelligAm, nurWenn } | null }
 * Schritte nach einem „warten“ werden nicht sofort ausgeführt, sondern eingeplant.
 */
export function plane(r, ctx, { abSchritt = 0, jetzt = ctx?.jetzt || new Date() } = {}) {
  const pruef = abSchritt === 0 ? pruefeBedingungen(r.bedingungen, ctx) : { ok: true, details: [] };
  if (!pruef.ok) return { passt: false, details: pruef.details, jetzt: [], spaeter: null };
  const schritte = r.schritte || [];
  const sofort = [];
  for (let i = abSchritt; i < schritte.length; i++) {
    const s = schritte[i];
    if (s.typ === "warten") {
      const ms = (Number(s.tage) || 0) * TAG + (Number(s.stunden) || 0) * 3600000;
      return { passt: true, details: pruef.details, jetzt: sofort, spaeter: { abSchritt: i + 1, faelligAm: new Date(jetzt.getTime() + ms).toISOString(), nurWenn: s.nurWenn || null } };
    }
    sofort.push({ index: i, ...s });
  }
  return { passt: true, details: pruef.details, jetzt: sofort, spaeter: null };
}

/** Nach dem Warten: weiter nur, wenn die „nur wenn“-Bedingung (mit frischen Daten) zutrifft. */
export function fortsetzen(r, wartend, ctx) {
  if (wartend.nurWenn?.liste?.length) {
    const p = pruefeBedingungen(wartend.nurWenn, ctx);
    if (!p.ok) return { passt: false, details: p.details, jetzt: [], spaeter: null };
  }
  return plane(r, ctx, { abSchritt: wartend.abSchritt });
}

/** Probelauf über mehrere Fälle, ohne etwas zu tun. */
export function probelauf(r, faelle = [], opts = {}) {
  return faelle.map((ctx) => {
    const p = plane(r, ctx);
    return {
      objekt: ctx.bestellung ? `Bestellung ${ctx.bestellung.nummer}` : ctx.rechnung ? `Rechnung ${ctx.rechnung.nummer}` : ctx.kunde ? `Kunde ${ctx.kunde.firma || ctx.kunde.nachname}` : "",
      passt: p.passt,
      details: p.details,
      wuerde: p.jetzt.map((s) => SCHRITTE[s.typ]?.satz(s, opts.vorlagen) || s.typ),
      danach: p.spaeter ? `ab ${p.spaeter.faelligAm.slice(0, 10).split("-").reverse().join(".")} weiter` : "",
    };
  });
}

// --------------------------------------------------------------- Rezepte ---
// Fertige Regeln zum Einschalten. vorlageId verweist auf STANDARD_VORLAGEN.
export const STANDARD_VORLAGEN = [
  { id: "v-rechnung", name: "Rechnung an Kunden", betreff: "Ihre Rechnung {DocumentNumber} zu Bestellung {OrderNumber}",
    text: "{CustomerSalutationFormal},\n\nvielen Dank für Ihre Bestellung {OrderNumber} bei {CompanyName}. Im Anhang finden Sie Ihre Rechnung {DocumentNumber}.\n\n{if AmountOpen}Bitte überweisen Sie {AmountOpen} bis {DueDate}.{else}Der Betrag ist bereits bezahlt.{/if}\n\nViele Grüße\n{CompanyName}", anhang: "beleg" },
  { id: "v-gutschrift", name: "Gutschrift an Kunden", betreff: "Ihre Gutschrift {DocumentNumber}",
    text: "{CustomerSalutationFormal},\n\nwir haben Ihnen {AmountGross} erstattet. Die Gutschrift {DocumentNumber} zu Rechnung {OriginalInvoiceNumber} finden Sie im Anhang.\n\nViele Grüße\n{CompanyName}", anhang: "beleg" },
  { id: "v-erinnerung", name: "Zahlungserinnerung", betreff: "Zahlungserinnerung zu Rechnung {DocumentNumber}",
    text: "{CustomerSalutationFormal},\n\nsicher ist es Ihnen entgangen: Die Rechnung {DocumentNumber} vom {DocumentDate} über {AmountOpen} ist seit {DueDate} fällig. Bitte überweisen Sie den Betrag bis {Today+7d}.\n\nFalls Sie bereits gezahlt haben, betrachten Sie diese E-Mail bitte als gegenstandslos.\n\nViele Grüße\n{CompanyName}", anhang: "beleg" },
  { id: "v-buchhaltung", name: "Kopie an Buchhaltung", betreff: "{DocumentType} {DocumentNumber} – {CustomerCompanyOrName}", text: "Automatisch erstellt von iou.fm.", anhang: "beleg" },
];

export const REZEPTE = [
  { id: "shopify-testrechnung", titel: "Testbetrieb: Testrechnung für jede Bestellung", text: "Jede neue Bestellung bekommt eine Rechnung im eigenen Nummernkreis TEST. Sie wird nicht versendet, nicht gemahnt und nicht an DATEV gegeben. So prüfst du alles in Ruhe, bevor echte Rechnungen rausgehen.",
    regel: { name: "Testrechnung für jede Bestellung", ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [] },
      schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto", test: true }] } },
  { id: "shopify-rechnung-sofort", titel: "Shopify-Bestellung: Rechnung sofort mailen", text: "Jede neue Bestellung bekommt sofort eine Rechnung per E-Mail.",
    regel: { name: "Rechnung sofort mailen", ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [{ feld: "kunde.email", op: "ja" }] },
      schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto" }, { typ: "mail.kunde", vorlageId: "v-rechnung" }] } },
  { id: "shopify-rechnung-bezahlt", titel: "Shopify-Bestellung: Rechnung erst nach Zahlung", text: "Die Rechnung geht raus, sobald die Bestellung bezahlt ist (z. B. bei Vorkasse).",
    regel: { name: "Rechnung nach Zahlung", ausloeser: { typ: "bestellung.bezahlt" }, bedingungen: { modus: "alle", liste: [{ feld: "rechnung.vorhanden", op: "nein" }] },
      schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto" }, { typ: "mail.kunde", vorlageId: "v-rechnung" }] } },
  { id: "b2b-xrechnung", titel: "Firmen und Behörden bekommen E-Rechnung", text: "Kunden mit Leitweg-ID bekommen XRechnung, andere Firmen ZUGFeRD, Privatkunden ein PDF.",
    regel: { name: "E-Rechnung für Firmen", ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [{ feld: "geschaeftsart", op: "istEinesVon", wert: "b2b" }] },
      schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto" }, { typ: "mail.kunde", vorlageId: "v-rechnung" }] } },
  { id: "erstattung-gutschrift", titel: "Erstattung in Shopify: Gutschrift mailen", text: "Wenn du in Shopify Geld erstattest, entsteht automatisch eine Gutschrift.",
    regel: { name: "Gutschrift bei Erstattung", ausloeser: { typ: "bestellung.erstattet" }, bedingungen: { modus: "alle", liste: [{ feld: "rechnung.vorhanden", op: "ja" }] },
      schritte: [{ typ: "beleg.erstellen", art: "gutschrift", format: "auto" }, { typ: "mail.kunde", vorlageId: "v-gutschrift" }] } },
  { id: "zahlungserinnerung", titel: "Zahlungserinnerung nach 7 Tagen", text: "7 Tage nach Fälligkeit geht eine freundliche Erinnerung raus, 14 Tage später die 1. Mahnung, falls immer noch offen.",
    regel: { name: "Zahlungserinnerung", ausloeser: { typ: "rechnung.ueberfaellig", tage: 7 }, bedingungen: { modus: "alle", liste: [{ feld: "rechnung.offen", op: "ja" }, { feld: "rechnung.mahnstufe", op: "gleich", wert: 0 }] },
      schritte: [{ typ: "mahnung" }, { typ: "warten", tage: 14, nurWenn: { modus: "alle", liste: [{ feld: "rechnung.offen", op: "ja" }] } }, { typ: "mahnung" }] } },
  { id: "kopie-buchhaltung", titel: "Jede Rechnung an die Buchhaltung", text: "Jede neue Rechnung geht zusätzlich an eine Adresse deiner Wahl, z. B. die DATEV-Belegadresse.",
    regel: { name: "Kopie an Buchhaltung", ausloeser: { typ: "rechnung.erstellt" }, bedingungen: { modus: "alle", liste: [] },
      schritte: [{ typ: "mail.adresse", vorlageId: "v-buchhaltung", an: "" }] } },
];

/** Regeln in der festgelegten Reihenfolge (pos, sonst Anlagedatum). */
export const sortiereRegeln = (regeln = []) => [...regeln].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || (a.createdAt || 0) - (b.createdAt || 0));

/** Regeln als Datei (ohne IDs der Umgebung): Export/Import zwischen Konten oder als Sicherung. */
export function regelnExport(regeln = [], vorlagen = []) {
  const genutzt = new Set(regeln.flatMap((r) => (r.schritte || []).map((s) => s.vorlageId)).filter(Boolean));
  return { format: "iou.fm-regeln", version: 1, regeln: regeln.map(({ deleted, updatedAt, ...r }) => r), vorlagen: vorlagen.filter((v) => genutzt.has(v.id) && !STANDARD_VORLAGEN.some((x) => x.id === v.id)) };
}
export function regelnImport(datei, { jetzt = Date.now(), neueId = () => `r-${Math.random().toString(36).slice(2, 10)}` } = {}) {
  if (datei?.format !== "iou.fm-regeln" || !Array.isArray(datei.regeln)) throw new Error("Das ist keine Regel-Datei von iou.fm.");
  const vMap = new Map();
  const vorlagen = (datei.vorlagen || []).map((v) => { const id = `v-${Math.random().toString(36).slice(2, 10)}`; vMap.set(v.id, id); return { ...v, id, createdAt: jetzt, updatedAt: jetzt }; });
  const regeln = datei.regeln.map((r) => ({ ...r, id: neueId(), aktiv: false, createdAt: jetzt, updatedAt: jetzt,
    schritte: (r.schritte || []).map((s) => (s.vorlageId && vMap.has(s.vorlageId) ? { ...s, vorlageId: vMap.get(s.vorlageId) } : s)) }));
  return { regeln, vorlagen };
}

/** Braucht eine der aktiven Regeln den Zahlungsstand aus der App (Mahnungen, „Rechnung offen“)? */
export function brauchtZahlstand(regeln = []) {
  const nutzt = (g) => (g?.liste || []).some((x) => (x.liste ? nutzt(x) : /^rechnung\.(offen|mahnstufe)$|^kunde\.offen$/.test(x.feld)));
  return regeln.some((r) => r.aktiv && !r.deleted && (r.ausloeser?.typ === "rechnung.ueberfaellig" || (r.schritte || []).some((s) => s.typ === "mahnung" || nutzt(s.nurWenn)) || nutzt(r.bedingungen)));
}

/** Rezept → neue Regel (aus). */
export function regelAusRezept(rezeptId, { id = `r-${rezeptId}-${Date.now().toString(36)}` } = {}) {
  const z = REZEPTE.find((x) => x.id === rezeptId);
  if (!z) throw new Error("Unbekanntes Rezept.");
  return { id, rezept: z.id, aktiv: false, ...JSON.parse(JSON.stringify(z.regel)), createdAt: Date.now(), updatedAt: Date.now() };
}

/**
 * Was passiert mit dieser Bestellung? Prüft alle aktiven Regeln gegen die Ereignisse, die die
 * Bestellung schon hatte (neu, bezahlt, versendet …), ohne etwas zu tun. Liefert die Zeilen für die
 * Bestellansicht, das festgelegte Layout und die Sprache (auch für Rechnungen von Hand) und einen Satz,
 * was mit der Rechnung passiert.
 */
export function bestellungErklaeren(regeln = [], ctx, { testbetrieb = true, vorlagen = [], layouts = [] } = {}) {
  const b = ctx.bestellung || {};
  const ereignisse = ["bestellung.neu", ...(["paid", "partially_refunded", "refunded"].includes(b.zahlstatus) ? ["bestellung.bezahlt"] : []),
    ...(b.versandstatus === "fulfilled" ? ["bestellung.versendet"] : []), ...(b.storniertAm ? ["bestellung.storniert"] : []), ...(b.geschlossenAm ? ["bestellung.abgeschlossen"] : [])];
  const zeilen = [];
  let layoutId = "", sprache = "", echt = false, test = false, mail = false;
  for (const ev of ereignisse) for (const r of sortiereRegeln(regeln).filter((x) => x.aktiv && !x.deleted && x.ausloeser?.typ === ev)) {
    const p = plane(r, ctx);
    zeilen.push({ regel: r.name, wann: AUSLOESER[ev].label, greift: p.passt, warum: p.passt ? "" : p.details.find((d) => !d.ok)?.satz || "",
      schritte: p.jetzt.map((s) => SCHRITTE[s.typ]?.satz(s, vorlagen, layouts) || s.typ) });
    if (!p.passt) continue;
    for (const s of p.jetzt) {
      if (s.typ === "layout.festlegen" && s.layoutId) layoutId = s.layoutId;
      if (s.typ === "sprache.festlegen") sprache = s.sprache || "";
      if (s.typ === "beleg.erstellen" && (s.art || "rechnung") === "rechnung") { if (s.test) test = true; else echt = true; if (s.layoutId) layoutId = s.layoutId; }
      if (s.typ === "mail.kunde" && echt) mail = true;
    }
  }
  const layout = layouts.find((l) => l.id === layoutId)?.name || "";
  const layoutGrund = layout ? "" : warumKeinLayout(regeln, ctx, layouts);
  const text = echt
    ? `Eine Rechnung entsteht automatisch${mail ? " und geht sofort per E-Mail an den Kunden" : ""}.${testbetrieb ? " Im Testbetrieb nur als Testrechnung, der Versand ist gesperrt." : ""}`
    : test || testbetrieb ? "Keine deiner Regeln erstellt hierfür eine echte Rechnung. Im Testbetrieb bekommt die Bestellung eine Testrechnung, die nie versendet wird."
      : "Keine Regel erstellt hierfür automatisch eine Rechnung. Du kannst sie unten von Hand erstellen.";
  return { zeilen, layoutId, layout, layoutGrund, sprache, text };
}

/**
 * Warum legt keine Regel ein Layout fest? Ein Satz für Bestellansicht und Protokoll, statt still
 * das Standard-Layout zu nennen.
 */
export function warumKeinLayout(regeln = [], ctx = {}, layouts = []) {
  const mit = sortiereRegeln(regeln).filter((r) => !r.deleted && (r.schritte || []).some((s) => s.typ === "layout.festlegen"));
  if (!mit.length) return "Keine deiner Regeln legt ein Rechnungslayout fest.";
  const an = mit.filter((r) => r.aktiv);
  if (!an.length) return `Die Layout-Regeln sind ausgeschaltet: ${mit.map((r) => `„${r.name}“`).join(", ")}.`;
  const gruende = [];
  for (const r of an) {
    const p = plane(r, ctx);
    if (!p.passt) { gruende.push(`„${r.name}“: ${p.details.find((d) => !d.ok)?.satz || "Bedingung"} trifft nicht zu`); continue; }
    const s = (r.schritte || []).find((x) => x.typ === "layout.festlegen");
    if (!layouts.some((l) => l.id === s?.layoutId)) gruende.push(`„${r.name}“: das gewählte Layout gibt es nicht (mehr)`);
  }
  return gruende.length ? `${gruende.join(" · ")}.` : "Keine Layout-Regel passt auf diese Bestellung.";
}

/**
 * Fingerabdruck der Regeln (ohne gelöschte): ändert sich, sobald eine Regel dazukommt, wegfällt,
 * an/aus geht oder bearbeitet wird. App und Server vergleichen ihn, statt sich auf Zeitstempel zu verlassen.
 */
export function regelFingerabdruck(regeln = []) {
  const s = regeln.filter((r) => r && !r.deleted).map((r) => `${r.id}:${r.aktiv ? 1 : 0}:${Number(r.updatedAt) || 0}`).sort().join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${regeln.filter((r) => r && !r.deleted).length}-${h.toString(36)}`;
}
