// Nummernkreise mit Platzhaltern, z. B. "RE-{JJJJ}-{Zähler:5}" -> "RE-2026-00042".
// Die Zählerstände vergibt der Hub zentral (server/kreislauf.mjs); hier wird nur
// formatiert und der Zählbereich („scope") bestimmt: Jahreszähler beginnen jedes Jahr neu.
const pad = (n, w) => String(n).padStart(w, "0");

export const NUMMER_PLATZHALTER = ["{JJJJ}", "{JJ}", "{MM}", "{TT}", "{Zähler}", "{Zähler:N}"];

export function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  if (!m) throw new Error(`Ungültiges Datum: ${iso}`);
  return { y: +m[1], m: +m[2], d: +m[3] };
}

// Welcher Zählbereich gilt? jaehrlich -> "2026", monatlich -> "2026-03" (als "202603"), sonst "all".
export function counterScope(serie, isoDate) {
  const { y, m } = parseIsoDate(isoDate);
  if (serie.reset === "monatlich") return `${y}${pad(m, 2)}`;
  if (serie.reset === "jaehrlich") return String(y);
  return "all";
}

export function formatNumber(muster, zaehler, isoDate) {
  const { y, m, d } = parseIsoDate(isoDate);
  if (!/\{Z(ä|ae)hler(:\d+)?\}/.test(muster)) throw new Error("Nummernkreis braucht {Zähler}.");
  return String(muster)
    .replace(/\{JJJJ\}/g, String(y))
    .replace(/\{JJ\}/g, pad(y % 100, 2))
    .replace(/\{MM\}/g, pad(m, 2))
    .replace(/\{TT\}/g, pad(d, 2))
    .replace(/\{Z(?:ä|ae)hler(?::(\d+))?\}/g, (_, w) => pad(zaehler, w ? Math.min(+w, 12) : 1));
}

// Prüft ein Muster beim Speichern: muss {Zähler} enthalten, bei Jahres-Reset auch {JJJJ}/{JJ},
// sonst wären Nummern nach dem Jahreswechsel nicht mehr eindeutig.
export function validateMuster(muster, reset) {
  const errors = [];
  if (!/\{Z(ä|ae)hler(:\d+)?\}/.test(muster || "")) errors.push("Das Muster braucht den Platzhalter {Zähler}.");
  if (reset === "jaehrlich" && !/\{JJ(JJ)?\}/.test(muster || "")) errors.push("Bei jährlichem Neubeginn muss {JJJJ} oder {JJ} im Muster stehen, sonst wiederholen sich Nummern.");
  if (reset === "monatlich" && !(/\{JJ(JJ)?\}/.test(muster || "") && /\{MM\}/.test(muster || ""))) errors.push("Bei monatlichem Neubeginn müssen Jahr und {MM} im Muster stehen.");
  const rest = String(muster || "").replace(/\{(JJJJ|JJ|MM|TT|Z(ä|ae)hler(:\d+)?)\}/g, "");
  if (/[{}]/.test(rest)) errors.push("Unbekannter Platzhalter im Nummernkreis.");
  return errors;
}

export const DEFAULT_SERIES = [
  { id: "angebot", art: "angebot", muster: "AN-{JJJJ}-{Zähler:4}", reset: "jaehrlich" },
  { id: "auftrag", art: "auftrag", muster: "AB-{JJJJ}-{Zähler:4}", reset: "jaehrlich" },
  { id: "rechnung", art: "rechnung", muster: "RE-{JJJJ}-{Zähler:5}", reset: "jaehrlich" },
  { id: "gutschrift", art: "gutschrift", muster: "GS-{JJJJ}-{Zähler:4}", reset: "jaehrlich" },
];
// Storno, Abschlag, Teil- und Schlussrechnung laufen im Rechnungskreis mit (eine fortlaufende
// Folge für alle Rechnungsbelege).
export const serieForArt = (art) =>
  ({ angebot: "angebot", auftrag: "auftrag", gutschrift: "gutschrift" }[art] || "rechnung");
