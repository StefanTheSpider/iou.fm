// Mengeneinheiten nach UN/ECE Recommendation 20 (Pflicht in der E-Rechnung, BT-130),
// mit verständlichen Anzeigenamen für das Handwerk.
export const EINHEITEN = {
  H87: "Stk.", C62: "Stk.", HUR: "Std.", MIN: "Min.", DAY: "Tag(e)", WEE: "Woche(n)", MON: "Monat(e)",
  MTR: "m", MTK: "m²", MTQ: "m³", KGM: "kg", TNE: "t", LTR: "l", KMT: "km",
  LS: "pauschal", SET: "Satz", PR: "Paar", PA: "Paket", XRO: "Rolle",
};
export const einheitLabel = (code) => EINHEITEN[code] || code || "";
