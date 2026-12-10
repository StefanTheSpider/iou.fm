// Verwendungszweck für Rechnungen und GiroCode (EPC069-12). Rein, ohne UI-Abhängigkeiten (läuft auch im Hub).
//
// Einstellung in company.verwendungszweck = { modus, muster, kasten, girocode }:
//   modus "auto"   (Standard): „Referenz / Rechnungsnummer“, ohne Referenz nur die Rechnungsnummer
//   modus "nummer": nur die Rechnungsnummer
//   modus "muster": eigenes Muster mit {Rechnungsnummer} {Referenz} {Kundennummer} {Kundenname}
// Referenz = Bestellnummer aus dem angebundenen Shop, sonst „Ihr Zeichen / Bestellnr.“ aus dem Rechnungseditor.

export const VZ_PLATZHALTER = ["Rechnungsnummer", "Referenz", "Kundennummer", "Kundenname"];
export const VZ_MAX = 140; // SEPA: unstrukturierter Verwendungszweck
const SEPA_ZEICHEN = /[^A-Za-z0-9/?:().,'+\- ]/g;

export const vzEinstellung = (firma = {}) => ({ modus: "auto", muster: "", kasten: true, girocode: true, ...(firma?.verwendungszweck || {}) });

const kundeName = (k = {}) => k.firma || [k.vorname, k.nachname].filter(Boolean).join(" ") || k.name || "";
export const vzReferenz = (doc = {}) => String(doc.bestellung?.nummer ?? doc.ihrZeichen ?? doc.bestellnummer ?? "").replace(/^#/, "").trim();

/**
 * Muster anwenden; leere Teile fallen samt Trenner weg. Text vor dem ersten und nach dem letzten Platzhalter
 * bleibt, Text zwischen zwei Platzhaltern ist Trenner und steht nur zwischen zwei gefüllten Teilen.
 */
export function musterAnwenden(muster, werte) {
  const teile = String(muster || "").split(/(\{[A-Za-zÄÖÜäöü]+\})/);
  const anfang = teile[0] || "", ende = teile.length > 1 ? teile[teile.length - 1] : "";
  if (teile.length === 1) return anfang.trim();
  let out = "", trenner = "";
  for (let i = 1; i < teile.length; i += 2) {
    const v = String(werte[teile[i].slice(1, -1)] ?? "").trim();
    if (v) { out += (out ? trenner : "") + v; trenner = ""; }
    if (i + 1 < teile.length - 1) trenner = trenner || teile[i + 1];
  }
  return out ? (anfang + out + ende).trim() : "";
}

/** Fertiger Verwendungszweck. Ein Entwurf ohne Nummer zeigt, was schon feststeht, sonst einen Hinweis. */
export function verwendungszweck(doc = {}, sprache = "de", firma = doc.firma) {
  const e = vzEinstellung(firma);
  const nr = String(doc.nummer || "").trim(), ref = vzReferenz(doc);
  let t;
  if (e.modus === "nummer") t = nr;
  else if (e.modus === "muster" && String(e.muster || "").trim()) t = musterAnwenden(e.muster, { Rechnungsnummer: nr, Referenz: ref, Kundennummer: doc.kunde?.nr || "", Kundenname: kundeName(doc.kunde || {}) });
  else t = nr ? (ref ? `${ref} / ${nr}` : nr) : ref;
  return t || (sprache === "en" ? "assigned when finalised" : "wird bei Freigabe vergeben");
}

/** Hinweise für die Einstellung: zu lang, Zeichen, die Banken ersetzen. */
export function vzPruefen(text) {
  const w = [];
  if (text.length > VZ_MAX) w.push(`Zu lang: ${text.length} von höchstens ${VZ_MAX} Zeichen. Banken schneiden den Rest ab.`);
  const bad = [...new Set(text.match(SEPA_ZEICHEN) || [])];
  if (bad.length) w.push(`Diese Zeichen ersetzen manche Banken: ${bad.join(" ")}`);
  return w;
}

const ibanOk = (raw) => {
  const i = String(raw || "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(i)) return "";
  const n = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
  let r = 0; for (const ch of n) r = (r * 10 + Number(ch)) % 97;
  return r === 1 ? i : "";
};

/**
 * GiroCode-Inhalt nach EPC069-12 (Version 002, UTF-8, SEPA-Überweisung). Leer, wenn nichts offen ist
 * oder die IBAN ungültig ist.
 */
export function girocode({ name, iban, bic = "", betragCent, text = "" }) {
  const i = ibanOk(iban);
  const n = String(name || "").trim().slice(0, 70);
  if (!i || !n || !(betragCent > 0) || betragCent > 99999999999) return "";
  const betrag = `EUR${Math.floor(betragCent / 100)}.${String(betragCent % 100).padStart(2, "0")}`;
  return ["BCD", "002", "1", "SCT", String(bic || "").replace(/\s+/g, "").toUpperCase(), n, i, betrag, "", "", String(text).slice(0, VZ_MAX)].join("\n");
}
