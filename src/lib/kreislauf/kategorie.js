// Land und Kategorie einer Shop-Bestellung. Gemeinsam genutzt von Hub (Monats-Mail an den
// Steuerberater, Bestellliste) und App (Export für den Steuerberater), damit überall dieselbe
// Spalte „Kategorie“ und „Land“ steht.
//
// order = { title, productType, productTags: [], orderTags: [] }
// tagCfg = { reisen:[], sportDe:[], konzertDe:[], at:[] } (Stammdaten → Shop-Tags)
const lc = (s) => String(s || "").toLowerCase().trim();

// Land aus dem Produkt-Titel. Vorrang hat ein Ländercode in Klammern, egal wo er im Titel
// steht, z. B. „Act_Hamburg_Di. 17.08.2027_Tour_(DE) – Sitzplatz Kurve", „…_(AT)", „…_(IT)".
// Erkannt wird jedes Land (ISO-Code mit 2 oder 3 Buchstaben, dazu gängige Kürzel wie GER, ÖST,
// UK, SUI). Klammern ohne Länderbedeutung wie „(VIP)" werden ignoriert.
// Ohne Code: österreichische Städte/Stichworte -> AT, sonst DE (Inland).
const ALIAS = {
  GER: "DE", DEU: "DE", "ÖST": "AT", OST: "AT", AUT: "AT", SUI: "CH", CHE: "CH", UK: "GB", ENG: "GB", GBR: "GB",
  NED: "NL", NLD: "NL", HOL: "NL", ITA: "IT", FRA: "FR", ESP: "ES", POL: "PL", CZE: "CZ", BEL: "BE", LUX: "LU",
  DEN: "DK", DNK: "DK", SWE: "SE", NOR: "NO", FIN: "FI", POR: "PT", PRT: "PT", HUN: "HU", CRO: "HR", HRV: "HR",
  SLO: "SI", SVN: "SI", SVK: "SK", IRL: "IE", GRE: "GR", GRC: "GR", TUR: "TR", USA: "US",
};
const LAND_FEST = { DE: "Deutschland", AT: "Österreich", CH: "Schweiz", IT: "Italien", FR: "Frankreich", NL: "Niederlande",
  BE: "Belgien", LU: "Luxemburg", ES: "Spanien", PL: "Polen", CZ: "Tschechien", GB: "Vereinigtes Königreich", DK: "Dänemark" };
let regionNamen = null;
try { regionNamen = new Intl.DisplayNames(["de"], { type: "region", fallback: "none" }); } catch { regionNamen = null; }
export function countryName(code) {
  const c = String(code || "").toUpperCase();
  if (!c) return "";
  if (LAND_FEST[c]) return LAND_FEST[c];
  try { return regionNamen?.of(c) || c; } catch { return c; }
}
function landCode(raw) {
  const c = String(raw || "").toUpperCase();
  if (ALIAS[c]) return ALIAS[c];
  if (c.length !== 2 || !/^[A-Z]{2}$/.test(c)) return "";
  if (LAND_FEST[c]) return c;
  try { return regionNamen?.of(c) ? c : ""; } catch { return ""; }
}
const CODE_RE = /\(\s*([A-Za-zÄÖÜäöü]{2,3})\s*\)/g;
const AT_RE = /österreich|\bwien\b|salzburg|\bgraz\b|innsbruck|\blinz\b|klagenfurt|bregenz|\bwels\b|villach|st\.?\s?pölten/i;
export function countryFromTitle(title = "") {
  const t = String(title).replace(/_/g, " "); // Unterstriche -> Wortgrenzen
  const codes = [...t.matchAll(CODE_RE)].map((m) => landCode(m[1])).filter(Boolean);
  if (codes.length) return codes[codes.length - 1];
  if (AT_RE.test(t)) return "AT";
  return "DE"; // Default: Inland
}
// Land einer Bestellung: AT-Tag zählt wie „(AT)" im Titel.
export function orderCountry(order, tagCfg = {}) {
  const tags = [...(order.orderTags || []), ...(order.productTags || [])].map(lc);
  if ((tagCfg.at || []).some((t) => tags.includes(lc(t)))) return "AT";
  return countryFromTitle(order.title);
}

// Kategorie: Land aus Titel (DE/AT), Sport vs. Konzerte aus Tags (sobald gepflegt).
// tagCfg = { reisen:[], sportDe:[], konzertDe:[], at:[] }
export function categorize(order, tagCfg = {}) {
  const tags = [...(order.orderTags || []), ...(order.productTags || [])].map(lc);
  const has = (list) => (list || []).some((t) => tags.includes(lc(t)));
  if (lc(order.productType).includes("reise") || has(tagCfg.reisen)) return "Reisen";
  // Österreich: aus Titel ODER explizitem AT-Tag.
  if (orderCountry(order, tagCfg) === "AT") return "Österreich";
  // Deutschland: Sport vs. Konzerte über Tags; ohne Tag noch „Unzugeordnet".
  if (has(tagCfg.sportDe)) return "Sport DE";
  if (has(tagCfg.konzertDe)) return "Konzerte DE";
  return "Unzugeordnet";
}

