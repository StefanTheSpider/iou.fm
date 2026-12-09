// Nummernkreise mit Platzhaltern, z. B. "RE-{YYYY}-{Counter:5}" -> "RE-2026-00042".
// Die Zählerstände vergibt der Hub zentral (server/kreislauf.mjs); hier wird nur
// formatiert und der Zählbereich („scope") bestimmt: Jahreszähler beginnen jedes Jahr neu.
const pad = (n, w) => String(n).padStart(w, "0");

export const NUMMER_PLATZHALTER = ["{YYYY}", "{YY}", "{MM}", "{DD}", "{Counter}", "{Counter:N}"];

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
  if (!/\{(?:Counter|Z(?:ä|ae)hler)(:\d+)?\}/i.test(muster)) throw new Error("Nummernkreis braucht {Counter}.");
  return String(muster)
    .replace(/\{(?:YYYY|JJJJ)\}/g, String(y))
    .replace(/\{(?:YY|JJ)\}/g, pad(y % 100, 2))
    .replace(/\{MM\}/g, pad(m, 2))
    .replace(/\{(?:DD|TT)\}/g, pad(d, 2))
    .replace(/\{(?:Counter|Z(?:ä|ae)hler)(?::(\d+))?\}/gi, (_, w) => pad(zaehler, w ? Math.min(+w, 12) : 1));
}

// Prüft ein Muster beim Speichern: muss {Counter} enthalten, bei Jahres-Reset auch {YYYY}/{YY},
// sonst wären Nummern nach dem Jahreswechsel nicht mehr eindeutig.
export function validateMuster(muster, reset) {
  const errors = [];
  if (!/\{(?:Counter|Z(?:ä|ae)hler)(:\d+)?\}/i.test(muster || "")) errors.push("Das Muster braucht den Platzhalter {Counter}.");
  if (reset === "jaehrlich" && !/\{(YY|JJ)(YY|JJ)?\}/.test(muster || "")) errors.push("Bei jährlichem Neubeginn muss {YYYY} oder {YY} im Muster stehen, sonst wiederholen sich Nummern.");
  if (reset === "monatlich" && !(/\{(YY|JJ)(YY|JJ)?\}/.test(muster || "") && /\{MM\}/.test(muster || ""))) errors.push("Bei monatlichem Neubeginn müssen Jahr und {MM} im Muster stehen.");
  const rest = String(muster || "").replace(/\{(YYYY|JJJJ|YY|JJ|MM|DD|TT|(Counter|Z(ä|ae)hler)(:\d+)?)\}/gi, "");
  if (/[{}]/.test(rest)) errors.push("Unbekannter Platzhalter im Nummernkreis.");
  return errors;
}

export const DEFAULT_SERIES = [
  { id: "angebot", art: "angebot", muster: "AN-{YYYY}-{Counter:4}", reset: "jaehrlich" },
  { id: "auftrag", art: "auftrag", muster: "AB-{YYYY}-{Counter:4}", reset: "jaehrlich" },
  { id: "rechnung", art: "rechnung", muster: "RE-{YYYY}-{Counter:5}", reset: "jaehrlich" },
  { id: "gutschrift", art: "gutschrift", muster: "GS-{YYYY}-{Counter:4}", reset: "jaehrlich" },
];
// Testrechnungen: eigener Kreis, damit echte Rechnungsnummern lückenlos bleiben. Testbelege
// werden nie versendet, nicht gemahnt, nicht abgeglichen und nicht an DATEV übergeben.
export const TEST_SERIE = { id: "test", art: "rechnung", test: true, name: "Testrechnungen", muster: "TESTRECHNUNG-{YYYY}-{Counter:5}", reset: "jaehrlich" };
/** Nummernkreise inklusive Test-Kreis (falls noch nicht angelegt). */
export const mitTestSerie = (series) => {
  const cur = series?.length ? series : DEFAULT_SERIES;
  return cur.some((s) => s.id === "test") ? cur : [...cur, TEST_SERIE];
};
/** Der Test-Kreis aus den eigenen Nummernkreisen (oder der Standard). */
export const testSerie = (series) => (series || []).find((s) => s.id === "test" && !s.deleted) || TEST_SERIE;

// Storno, Abschlag, Teil- und Schlussrechnung laufen im Rechnungskreis mit (eine fortlaufende
// Folge für alle Rechnungsbelege).
export const serieForArt = (art) =>
  ({ angebot: "angebot", auftrag: "auftrag", gutschrift: "gutschrift" }[art] || "rechnung");
