// Steuerfälle für Angebote/Rechnungen. Codes nach UNTDID 5305 (EN 16931, BT-151/BT-118),
// Befreiungsgründe nach VATEX-Codeliste (BT-121). Die Hinweistexte sind Pflichtangaben
// nach § 14 Abs. 4 UStG bzw. § 14a UStG und werden automatisch auf die Rechnung gesetzt.
export const STEUERFAELLE = {
  S19: { code: "S", rate: 19, label: "19 % USt" },
  S7: { code: "S", rate: 7, label: "7 % USt" },
  Z0: { code: "Z", rate: 0, label: "0 % USt (Nullsatz, z. B. Photovoltaik § 12 Abs. 3 UStG)" },
  AE: { code: "AE", rate: 0, label: "Reverse Charge (§ 13b UStG)", vatex: "VATEX-EU-AE",
    hinweis: "Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)." },
  K: { code: "K", rate: 0, label: "Innergemeinschaftliche Lieferung/Leistung", vatex: "VATEX-EU-IC",
    hinweis: "Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b UStG)." },
  G: { code: "G", rate: 0, label: "Ausfuhr (Drittland)", vatex: "VATEX-EU-G",
    hinweis: "Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a UStG)." },
  KU: { code: "E", rate: 0, label: "Kleinunternehmer (§ 19 UStG)",
    hinweis: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet." },
  // § 14a Abs. 6 UStG schreibt genau diese Angaben vor; die Steuer steckt in der Marge und wird nicht ausgewiesen.
  R25: { code: "E", rate: 0, label: "Reiseleistung (§ 25 UStG, Margenbesteuerung)", vatex: "VATEX-EU-D",
    hinweis: "Sonderregelung für Reisebüros." },
  D25A: { code: "E", rate: 0, label: "Differenzbesteuerung (§ 25a UStG)", vatex: "VATEX-EU-F",
    hinweis: "Gebrauchtgegenstände/Sonderregelung." },
};

// Zusätzlich: frei wählbarer Normalsatz „S:20“ (z. B. OSS-Verkäufe in andere EU-Länder,
// Steuersatz des Bestimmungslands). Wird von der Shopify-Übernahme genutzt.
const FREI = new Map();
export function steuerfall(key) {
  if (STEUERFAELLE[key]) return STEUERFAELLE[key];
  const m = /^S:(\d{1,2}(?:\.\d{1,2})?)$/.exec(String(key || ""));
  if (m) {
    if (!FREI.has(key)) FREI.set(key, { code: "S", rate: Number(m[1]), label: `${String(Number(m[1])).replace(".", ",")} % USt` });
    return FREI.get(key);
  }
  return STEUERFAELLE.S19;
}
// Passender Steuerfall-Schlüssel zu einem Satz: 19 → S19, 7 → S7, sonst „S:20“.
export const steuerfallFuerSatz = (rate) => (rate === 19 ? "S19" : rate === 7 ? "S7" : `S:${Math.round(rate * 100) / 100}`);

// Kaufmännisch runden (auch für negative Beträge symmetrisch), Ergebnis in ganzen Cent.
export function roundCent(x) {
  const n = Number(x) || 0;
  const r = Math.round(Math.abs(n) + 1e-9);
  return n < 0 ? -r : r;
}
