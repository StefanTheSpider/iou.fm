// Export für den Steuerberater: alle Daten eines Zeitraums als CSV-Dateien (eine je Bereich),
// zusammen in einer ZIP-Datei. Für Kunden ohne DATEV-Anschluss. Reine Funktionen (testbar).
//
// Format: Semikolon, deutsches Zahlenformat (1234,56), Datum TT.MM.JJJJ, UTF-8 mit BOM,
// Zeilenende CRLF. So öffnet Excel die Dateien direkt richtig, Buchhaltungsprogramme auch.
import { berechne, ARTEN } from "../kreislauf/documents.js";
import { steuerfall } from "../kreislauf/tax.js";
import { flatten, kindLabel } from "../datevExport.js";

// ---------------------------------------------------------------- Grundlagen ---
export const eur = (cents) => {
  const n = Math.round(Number(cents) || 0);
  const neg = n < 0, a = Math.abs(n);
  return `${neg ? "-" : ""}${Math.floor(a / 100)},${String(a % 100).padStart(2, "0")}`;
};
export const deDatum = (iso) => {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};
const isoTag = (v) => {
  if (!v) return "";
  if (typeof v === "number") return new Date(v).toISOString().slice(0, 10);
  return String(v).slice(0, 10);
};
const zelle = (v) => {
  const s = String(v ?? "");
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function csvDatei(kopf, zeilen) {
  return "﻿" + [kopf, ...zeilen].map((z) => z.map(zelle).join(";")).join("\r\n") + "\r\n";
}
/** Liegt ein Datum (ISO oder ms) im Zeitraum {von, bis} (beide inklusive, "JJJJ-MM-TT")? */
export const imZeitraum = (v, { von, bis } = {}) => {
  const d = isoTag(v);
  return !!d && (!von || d >= von) && (!bis || d <= bis);
};

// Zeiträume für die Auswahl.
const pad = (n) => String(n).padStart(2, "0");
const letzterTag = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12
export function zeitraumFuer(art, wert) {
  if (art === "monat") { const [y, m] = wert.split("-").map(Number); return { von: `${y}-${pad(m)}-01`, bis: `${y}-${pad(m)}-${pad(letzterTag(y, m))}`, name: `${y}-${pad(m)}` }; }
  if (art === "quartal") { const [y, q] = wert.split("-Q").map(Number); const m1 = (q - 1) * 3 + 1, m3 = m1 + 2; return { von: `${y}-${pad(m1)}-01`, bis: `${y}-${pad(m3)}-${pad(letzterTag(y, m3))}`, name: `${y}-Q${q}` }; }
  if (art === "jahr") return { von: `${wert}-01-01`, bis: `${wert}-12-31`, name: String(wert) };
  return null;
}

// Land aus dem Ländercode im Artikeltitel, z. B. „…_(AT) – Sitzplatz" (gleiche Regel wie im Hub).
const ALIAS = { GER: "DE", DEU: "DE", "ÖST": "AT", AUT: "AT", SUI: "CH", CHE: "CH", UK: "GB", ENG: "GB", GBR: "GB", NED: "NL", NLD: "NL", HOL: "NL", ITA: "IT", FRA: "FR", ESP: "ES", POL: "PL", CZE: "CZ", BEL: "BE", LUX: "LU", DEN: "DK", DNK: "DK", SWE: "SE", NOR: "NO", USA: "US" };
let regionen = null;
try { regionen = new Intl.DisplayNames(["de"], { type: "region", fallback: "none" }); } catch { regionen = null; }
export const landName = (code) => { const c = String(code || "").toUpperCase(); if (!c) return ""; try { return regionen?.of(c) || c; } catch { return c; } };
export function landAusTitel(titel) {
  const codes = [...String(titel || "").replace(/_/g, " ").matchAll(/\(\s*([A-Za-zÄÖÜäöü]{2,3})\s*\)/g)].map((m) => {
    const c = m[1].toUpperCase();
    if (ALIAS[c]) return ALIAS[c];
    try { return c.length === 2 && regionen?.of(c) ? c : ""; } catch { return ""; }
  }).filter(Boolean);
  return codes.length ? codes[codes.length - 1] : "";
}

const kundeName = (k) => (k ? (k.firma || [k.vorname, k.nachname].filter(Boolean).join(" ") || k.name || "") : "");
const echterBeleg = (d) => d && !d.deleted && !d.test && d.lockedAt && !/^TEST/i.test(String(d.nummer || ""));

// Zahlungen je Beleg: späteste zugeordnete Buchung aus dem Kontoauszug.
function bezahltAmIndex(matches = [], bankStatements = []) {
  const tx = new Map(bankStatements.map((t) => [t.id, t]));
  const m = new Map();
  for (const z of matches) {
    const t = tx.get(z.transactionId);
    const tag = t?.buchung || t?.valuta || isoTag(z.updatedAt);
    for (const zo of z.zuordnungen || []) if (tag && (!m.has(zo.postenId) || tag > m.get(zo.postenId))) m.set(zo.postenId, tag);
  }
  return m;
}

// ------------------------------------------------- Rechnungen, Gutschriften ---
// Eine Zeile je Beleg, Steuer nach Satz getrennt. Storno und Gutschrift mindern den Umsatz
// und stehen deshalb mit Minus da (auch wenn der Beleg selbst positive Beträge zeigt).
export function rechnungsZeilen(documents = [], zeitraum = {}) {
  return documents
    .filter((d) => echterBeleg(d) && ARTEN[d.art]?.istRechnung && imZeitraum(d.datum, zeitraum))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.nummer).localeCompare(String(b.nummer)))
    .map((d) => {
      const s = d.summen || berechne(d);
      const vz = d.art === "rechnung" ? 1 : (s.bruttoCent > 0 ? -1 : 1);
      const g = { n19: 0, m19: 0, n7: 0, m7: 0, nFrei: 0, nSonst: 0, mSonst: 0, faelle: [] };
      for (const st of s.steuern || []) {
        if (st.code === "S" && st.rate === 19) { g.n19 += st.basisCent; g.m19 += st.steuerCent; }
        else if (st.code === "S" && st.rate === 7) { g.n7 += st.basisCent; g.m7 += st.steuerCent; }
        else if (!st.steuerCent) { g.nFrei += st.basisCent; g.faelle.push(steuerfall(st.fall).label); }
        else { g.nSonst += st.basisCent; g.mSonst += st.steuerCent; g.faelle.push(steuerfall(st.fall).label); }
      }
      return { d, s, vz, g };
    });
}
export function rechnungenCsv(documents, matches, bankStatements, zeitraum) {
  const bezahlt = bezahltAmIndex(matches, bankStatements);
  const kopf = ["Datum", "Nummer", "Art", "Bezug", "Kunde", "Kundennummer", "USt-IdNr.", "Land", "Netto 19 %", "MwSt. 19 %", "Netto 7 %", "MwSt. 7 %",
    "Netto steuerfrei", "Netto andere Sätze", "MwSt. andere Sätze", "Steuerhinweis", "Netto gesamt", "MwSt. gesamt", "Brutto", "Fällig am", "Status", "Bezahlt am", "Bestellnummer"];
  const rows = rechnungsZeilen(documents, zeitraum);
  const sum = { n19: 0, m19: 0, n7: 0, m7: 0, nFrei: 0, nSonst: 0, mSonst: 0, netto: 0, mwst: 0, brutto: 0 };
  const zeilen = rows.map(({ d, s, vz, g }) => {
    const v = (c) => vz * (c || 0);
    for (const k of ["n19", "m19", "n7", "m7", "nFrei", "nSonst", "mSonst"]) sum[k] += v(g[k]);
    sum.netto += v(s.nettoCent); sum.mwst += v(s.steuerCent); sum.brutto += v(s.bruttoCent);
    return [deDatum(d.datum), d.nummer, ARTEN[d.art]?.label || d.art, d.bezugNummer || "", kundeName(d.kunde), d.kunde?.nr || "", d.kunde?.ustId || "",
      landName(d.kunde?.land || "DE"), eur(v(g.n19)), eur(v(g.m19)), eur(v(g.n7)), eur(v(g.m7)), eur(v(g.nFrei)), eur(v(g.nSonst)), eur(v(g.mSonst)),
      [...new Set(g.faelle)].join(", "), eur(v(s.nettoCent)), eur(v(s.steuerCent)), eur(v(s.bruttoCent)), deDatum(d.faelligAm), d.status || "",
      deDatum(bezahlt.get(d.id)), d.bestellung?.nummer || ""];
  });
  if (zeilen.length) zeilen.push([], ["Summe", "", "", "", "", "", "", "", eur(sum.n19), eur(sum.m19), eur(sum.n7), eur(sum.m7), eur(sum.nFrei), eur(sum.nSonst), eur(sum.mSonst), "", eur(sum.netto), eur(sum.mwst), eur(sum.brutto), "", "", "", ""]);
  return { name: "Rechnungen_Gutschriften.csv", inhalt: csvDatei(kopf, zeilen), anzahl: rows.length };
}

// ------------------------------------------------------------- Bestellungen ---
// bestellungen = Kurzfassungen aus dem Shop (bestellungKurz), documents = eigene Belege.
export const ZAHL = { paid: "bezahlt", pending: "offen", authorized: "autorisiert", partially_paid: "teilweise bezahlt", refunded: "erstattet", partially_refunded: "teilweise erstattet", voided: "storniert", expired: "abgelaufen" };
export const VERSAND = { fulfilled: "versendet", unfulfilled: "nicht versendet", partially_fulfilled: "teilweise versendet", in_progress: "in Arbeit", on_hold: "angehalten", scheduled: "geplant", restocked: "zurück im Lager" };
// hubBelege (optional): Rechnungen, die die Automatik auf dem Hub erstellt hat, { [id]: { rechnung: { nummer } } }.
// zeitraum leer = alle übergebenen Bestellungen (z. B. schon nach Zeitraum gefiltert geladen).
export function bestellungenCsv(bestellungen = [], documents = [], zeitraum = {}, hubBelege = {}) {
  const reNr = new Map();
  for (const [id, e] of Object.entries(hubBelege || {})) if (e?.rechnung?.nummer) reNr.set(String(id), e.rechnung.nummer);
  for (const d of documents) if (echterBeleg(d) && d.art === "rechnung" && d.bestellung?.id) reNr.set(String(d.bestellung.id), d.nummer);
  const liste = bestellungen.filter((b) => (!zeitraum?.von && !zeitraum?.bis) || imZeitraum(b.erstelltAm, zeitraum))
    .sort((a, b) => String(a.erstelltAm).localeCompare(String(b.erstelltAm)));
  const kopf = ["Datum", "Bestellnummer", "Kunde", "Firma", "Kategorie", "Land", "Artikel", "Brutto", "Erstattet", "Offen", "Währung", "Zahlart", "Zahlstatus", "Versandstatus", "Storniert am", "Rechnungsnummer"];
  let s = { brutto: 0, erst: 0, offen: 0 };
  const zeilen = liste.map((b) => {
    s.brutto += b.summeCent || 0; s.erst += b.erstattetCent || 0; s.offen += b.offenCent || 0;
    // Kategorie und Land liefert der Hub (gleiche Logik wie die Monats-Mail); fehlt das Land, aus dem Titel.
    const land = b.land || (b.vorschau || []).map(landAusTitel).find(Boolean) || "DE";
    return [deDatum(b.erstelltAm), b.nummer, b.kunde || b.name || "", b.firma || "", b.kategorie || "", landName(land), (b.vorschau || []).join(" | "),
      eur(b.summeCent), eur(b.erstattetCent), eur(b.offenCent), b.waehrung || "EUR", (b.zahlarten || []).join(", "),
      ZAHL[b.zahlstatus] || b.zahlstatus || "", VERSAND[b.versandstatus] || b.versandstatus || "", deDatum(b.storniertAm), reNr.get(String(b.id)) || ""];
  });
  if (zeilen.length) zeilen.push([], ["Summe", "", "", "", "", "", "", eur(s.brutto), eur(s.erst), eur(s.offen), "", "", "", "", "", ""]);
  return { name: "Bestellungen.csv", inhalt: csvDatei(kopf, zeilen), anzahl: liste.length };
}

// ------------------------------------------------------- Zahlungseingänge ---
export function zahlungseingaengeCsv(bankStatements = [], matches = [], zeitraum = {}) {
  const zu = new Map();
  for (const m of matches) zu.set(m.transactionId, (m.zuordnungen || []).map((z) => z.nummer).filter(Boolean).join(", "));
  const liste = bankStatements.filter((t) => (t.betragCent || 0) > 0 && imZeitraum(t.buchung || t.valuta, zeitraum))
    .sort((a, b) => String(a.buchung).localeCompare(String(b.buchung)));
  const kopf = ["Buchungstag", "Wertstellung", "Betrag", "Währung", "Zahler", "IBAN Zahler", "Verwendungszweck", "Zugeordnet zu"];
  let sum = 0;
  const zeilen = liste.map((t) => { sum += t.betragCent || 0; return [deDatum(t.buchung), deDatum(t.valuta), eur(t.betragCent), t.waehrung || "EUR", t.gegenName || "", t.gegenIban || "", t.zweck || "", zu.get(t.id) || ""]; });
  if (zeilen.length) zeilen.push([], ["Summe", "", eur(sum), "", "", "", "", ""]);
  return { name: "Zahlungseingaenge.csv", inhalt: csvDatei(kopf, zeilen), anzahl: liste.length };
}

// ---------------------------------------------------- Erstattungen, Stornos ---
// Gleiche Logik wie die Monats-Mail an den Steuerberater (server/accountant.mjs): eine Zeile
// je Vorgang, Storno + Erstattung derselben Bestellung nur einmal.
export function erstattungenCsv(feed = {}, zeitraum = {}) {
  const cancels = feed.cancellations || [], refunds = feed.refunds || [], app = feed.appRefunds || [];
  const storniert = new Set(cancels.map((c) => c.orderNumber)), erstattet = new Set(refunds.map((r) => r.orderNumber));
  const landNr = new Map();
  for (const e of [...refunds, ...cancels, ...(feed.fulfillments || [])]) if (e.country && !landNr.has(String(e.orderNumber))) landNr.set(String(e.orderNumber), e.country);
  const vz = (v, n, ev) => `${v} ${n || ""}${ev ? " " + ev : ""}`.trim();
  const alle = [
    ...refunds.map((r) => ({ ...r, art: storniert.has(r.orderNumber) ? "Storniert & erstattet" : "Erstattung", purpose: r.purpose || vz("Erstattung", r.orderNumber, r.event) })),
    ...cancels.filter((c) => !erstattet.has(c.orderNumber)).map((c) => ({ ...c, art: "Stornierung", paidCents: c.amountCents, purpose: vz("Stornierung", c.orderNumber, c.event) })),
    ...app.map((a) => ({ ...a, art: "Erstattung (App/SEPA)", purpose: a.purpose || vz("Erstattung", a.orderNumber, a.event) })),
  ].filter((r) => imZeitraum(r.date, zeitraum)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const land = (r) => r.country || landNr.get(String(r.orderNumber || "").replace(/^#/, "")) || (r.category === "Österreich" ? "AT" : "DE");
  const kopf = ["Art", "Veranstaltung", "Datum", "Kunde", "Bestellnummer", "Kategorie", "Land", "Zahlungsmethode", "Verwendungszweck", "Urspr. gezahlt", "Erstattet/Storniert", "Kommentar"];
  let sum = 0;
  const zeilen = alle.map((r) => { sum += r.amountCents || 0; return [r.art, r.event || "", deDatum(r.date), r.customer || "", r.orderNumber || "", r.category || "", landName(land(r)), r.paymentMethod || "", r.purpose || "", eur(r.paidCents ?? r.amountCents), eur(r.amountCents), r.note || ""]; });
  if (zeilen.length) zeilen.push([], ["Summe", "", "", "", "", "", "", "", "", "", eur(sum), ""]);
  return { name: "Erstattungen_Stornos.csv", inhalt: csvDatei(kopf, zeilen), anzahl: alle.length };
}

// ------------------------------------------------ Ausgezahlte Überweisungen ---
export function ueberweisungenCsv(batches = [], zeitraum = {}, { mitLohn = false } = {}) {
  const liste = flatten(batches).filter((r) => (mitLohn || r.kind !== "lohn") && imZeitraum(r.date, zeitraum))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const kopf = ["Ausführungsdatum", "Art", "Empfänger", "IBAN", "Betrag", "Verwendungszweck", "Auftraggeberkonto"];
  let sum = 0;
  const zeilen = liste.map((r) => { sum += r.amountCents || 0; return [deDatum(r.date), kindLabel(r.kind), r.name || "", r.iban || "", eur(r.amountCents), r.purpose || "", r.account || ""]; });
  if (zeilen.length) zeilen.push([], ["Summe", "", "", "", eur(sum), "", ""]);
  return { name: "Ueberweisungen.csv", inhalt: csvDatei(kopf, zeilen), anzahl: liste.length };
}

// ------------------------------------------------------- Eingangsrechnungen ---
const betragCent = (r) => (r.amountCents != null ? Number(r.amountCents) : Math.round((Number(String(r.amount || "0").replace(",", ".")) || 0) * 100));
export function eingangsrechnungenCsv(invoices = [], zeitraum = {}) {
  const liste = invoices.filter((r) => !r.deleted && imZeitraum(r.invoiceDate || r.createdAt, zeitraum))
    .sort((a, b) => String(a.invoiceDate || a.createdAt).localeCompare(String(b.invoiceDate || b.createdAt)));
  const kopf = ["Datum", "Lieferant", "Rechnungsnummer", "Betrag", "IBAN", "Fällig am", "Status", "Bezahlt am", "Datei"];
  let sum = 0;
  const zeilen = liste.map((r) => { const c = betragCent(r); sum += c; return [deDatum(r.invoiceDate || r.createdAt), r.creditorName || "", r.invoiceNumber || "", eur(c), r.iban || "", deDatum(r.dueDate), r.status || "", deDatum(r.bankConfirmedAt || r.paidAt), r.fileName || ""]; });
  if (zeilen.length) zeilen.push([], ["Summe", "", "", eur(sum), "", "", "", "", ""]);
  return { name: "Eingangsrechnungen.csv", inhalt: csvDatei(kopf, zeilen), anzahl: liste.length };
}

// ------------------------------------------------------------------- Belege ---
export function belegeListe(belegeArchive = {}, zeitraum = {}) {
  return Object.values(belegeArchive || {}).filter((b) => imZeitraum(b.date, zeitraum))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
export function belegeCsv(belegeArchive, zeitraum) {
  const liste = belegeListe(belegeArchive, zeitraum);
  const kopf = ["Datum", "Absender", "Betreff", "Dateien", "Prüfsumme (SHA-256)", "Archiviert am"];
  const zeilen = liste.map((b) => [deDatum(b.date), b.from || "", b.subject || "", (b.files || []).map((f) => f.name).join(" | "), b.hash || "", deDatum(b.archivedAt)]);
  return { name: "Belege.csv", inhalt: csvDatei(kopf, zeilen), anzahl: liste.length };
}

// ------------------------------------------- DATEV-Buchungsstapel (Erlöse) ---
// Für Kanzleien mit DATEV: Ausgangsrechnungen als Buchungsstapel (EXTF 700, Format 21) zum
// direkten Einlesen. Eine Buchung je Beleg und Steuersatz, Konten aus den DATEV-Einstellungen
// (Standard SKR03; bitte mit dem Steuerberater abstimmen).
export const DATEV_ERLOES_STANDARD = { debitor: "10000", erloes19: "8400", erloes7: "8300", erloesFrei: "8100", erloesEU: "8125", erloesDrittland: "8120" };
const ttmm = (iso) => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[3]}${m[2]}` : ""; };
const ymd = (iso) => String(iso || "").replace(/-/g, "");
function datevStempel(now) {
  const d = new Date(now), p = (n, l = 2) => String(n).padStart(l, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(d.getMilliseconds(), 3)}`;
}
const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
export function datevErloeseCsv(documents, zeitraum, cfg = {}, now = Date.now()) {
  const c = { berater: "", mandant: "", wjBeginn: `${String(zeitraum.von || "").slice(0, 4) || new Date(now).getFullYear()}0101`, ...DATEV_ERLOES_STANDARD, ...(cfg.erloese || {}), berater: cfg.berater || "", mandant: cfg.mandant || "" };
  const konto = (st) => {
    if (st.code === "S" && st.rate === 19) return c.erloes19;
    if (st.code === "S" && st.rate === 7) return c.erloes7;
    if (st.code === "K") return c.erloesEU;
    if (st.code === "G") return c.erloesDrittland;
    return c.erloesFrei;
  };
  const kopf = ["EXTF", "700", "21", q("Buchungsstapel"), "13", datevStempel(now), "", "", "", "", c.berater, c.mandant, c.wjBeginn, "4",
    ymd(zeitraum.von), ymd(zeitraum.bis), q("Ausgangsrechnungen"), "", "1", "", "0", q("EUR"), "", "", "", "", "", "", "", "", ""].join(";");
  const spalten = ["Umsatz (ohne Soll/Haben-Kz)", "Soll/Haben-Kennzeichen", "WKZ Umsatz", "Kurs", "Basis-Umsatz", "WKZ Basis-Umsatz", "Konto",
    "Gegenkonto (ohne BU-Schlüssel)", "BU-Schlüssel", "Belegdatum", "Belegfeld 1", "Belegfeld 2", "Skonto", "Buchungstext"].map(q).join(";");
  const zeilen = [];
  for (const { d, s, vz } of rechnungsZeilen(documents, zeitraum)) {
    for (const st of s.steuern || []) {
      const brutto = (st.basisCent || 0) + (st.steuerCent || 0);
      if (!brutto) continue;
      const betrag = vz * brutto;
      zeilen.push([eur(Math.abs(betrag)), betrag >= 0 ? "S" : "H", "EUR", "", "", "", c.debitor, konto(st), "", ttmm(d.datum),
        q(String(d.nummer || "").slice(0, 36)), "", "", q(`${ARTEN[d.art]?.label || ""} ${kundeName(d.kunde)}`.trim().slice(0, 60))].join(";"));
    }
  }
  return { name: "DATEV_Buchungsstapel_Ausgangsrechnungen.csv", inhalt: "﻿" + [kopf, spalten, ...zeilen].join("\r\n") + "\r\n", anzahl: zeilen.length };
}

// Liesmich für den Steuerberater (white-label: nur Firma und Zeitraum).
export function liesmich({ firma = "", zeitraum, dateien }) {
  return [
    `Export für den Steuerberater${firma ? ` – ${firma}` : ""}`,
    `Zeitraum: ${deDatum(zeitraum.von)} bis ${deDatum(zeitraum.bis)}`,
    `Erstellt am: ${deDatum(new Date().toISOString())}`,
    "",
    "Alle CSV-Dateien: Semikolon als Trenner, Beträge in Euro mit Komma (1234,56), Datum TT.MM.JJJJ, UTF-8.",
    "Gutschriften und Stornorechnungen stehen in Rechnungen_Gutschriften.csv mit Minus.",
    "",
    "Inhalt:",
    ...dateien.map((d) => `- ${d.name}${d.anzahl != null ? ` (${d.anzahl} Einträge)` : ""}`),
    "",
  ].join("\r\n");
}
