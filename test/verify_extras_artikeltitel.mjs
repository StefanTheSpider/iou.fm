import assert from "node:assert/strict";
import { titelAufschluesseln } from "../src/lib/extras/artikeltitel.js";
import { titelAufschluesseln as f } from "../src/lib/extras/artikeltitel.js";

assert.deepEqual(f("KATSEYE_Hamburg_Di. 17.08.2027_The Wildworld Open Air Tour 2027_(DE) – Sitzplatz Kurve").zeilen,
  ["KATSEYE · Hamburg", "Di. 17.08.2027 · The Wildworld Open Air Tour 2027", "Kategorie: Sitzplatz Kurve"]);
assert.deepEqual(f("KATSEYE_Hamburg_Di. 17.08.2027_Tourname_(DE) - Sitzplatz Kurve").zeilen,
  ["KATSEYE · Hamburg", "Di. 17.08.2027 · Tourname", "Kategorie: Sitzplatz Kurve"]);
assert.deepEqual(f("Herbert Grönemeyer_München_So. 30.05.2027_Tour 2027_(DE)").zeilen,
  ["Herbert Grönemeyer · München", "So. 30.05.2027 · Tour 2027"]);
assert.deepEqual(f("Metallica_Berlin_Sa. 30.05.2026_(DE)").zeilen, ["Metallica · Berlin", "Sa. 30.05.2026"]);
assert.deepEqual(f("Die Toten Hosen_Nürnberg_Sa. 12.06.2027").zeilen, ["Die Toten Hosen · Nürnberg", "Sa. 12.06.2027"]);
assert.equal(f("Tour-Shirt – M / Schwarz"), null);
assert.equal(f("Versand"), null);
assert.equal(f(""), null);
console.log("extras/artikeltitel: ok");

// --- Katalog, Freischaltung, Rechnung ---------------------------------------------
import { extrasSicht, aktiveExtras, extraFreigeben, extraSchalten } from "../src/lib/extras/index.js";
import { rechnungAusBestellung, bestellungAusShopify, beispielBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";

assert.deepEqual(extrasSicht(undefined), [], "ohne Freischaltung keine Extras");
let g = extraFreigeben({}, "artikeltitel", true);
assert.deepEqual(aktiveExtras(g), ["artikeltitel"]);
g = extraSchalten(g, "artikeltitel", false);
assert.deepEqual(aktiveExtras(g), [], "Admin kann ausschalten");
assert.equal(extrasSicht(g)[0].an, false);
assert.throws(() => extraSchalten({}, "artikeltitel", true), "nicht freigeschaltet → Kunde kann nicht selbst einschalten");
assert.throws(() => extraFreigeben({}, "gibtsnicht", true));
assert.deepEqual(extraFreigeben(g, "artikeltitel", false), {}, "Owner nimmt Extra weg");

const b = beispielBestellung();
b.positionen = [
  { ...b.positionen[0], titel: "KATSEYE_Hamburg_Di. 17.08.2027_The Wildworld Open Air Tour 2027_(DE) – Sitzplatz Kurve", menge: 2, summeCent: 31800, rabattCent: 0 },
  { ...b.positionen[0], id: "2", titel: "Tour-Shirt – M / Schwarz" },
];
const ohne = rechnungAusBestellung(b, { firma: {} }).doc.positionen;
assert.equal(ohne[0].bezeichnung, b.positionen[0].titel, "ohne Extra bleibt der Titel unverändert (alle anderen Kunden)");
const mit = rechnungAusBestellung(b, { firma: {}, extras: ["artikeltitel"] }).doc.positionen;
assert.equal(mit[0].bezeichnung, "KATSEYE · Hamburg");
assert.equal(mit[0].langtext, "Di. 17.08.2027 · The Wildworld Open Air Tour 2027\nKategorie: Sitzplatz Kurve");
assert.equal(mit[1].bezeichnung, "Tour-Shirt – M / Schwarz", "Merch bleibt unverändert");
assert.ok(!mit.some((p) => p.quelle === "versand" && p.bezeichnung.includes("·")), "Versand bleibt unverändert");
// Shopify-Rohdaten: Titel und Variante getrennt
const roh = bestellungAusShopify({ id: "gid://shopify/Order/9", name: "#9", lineItems: { edges: [{ node: { id: "gid://shopify/LineItem/1", title: "Metallica_Berlin_Sa. 30.05.2026_(DE)", variantTitle: "Stehplatz", quantity: 1, originalTotalSet: { shopMoney: { amount: "80.00" } }, discountAllocations: [], taxLines: [] } }] }, shippingLines: { edges: [] } });
assert.deepEqual(titelAufschluesseln(roh.positionen[0].titel).zeilen, ["Metallica · Berlin", "Sa. 30.05.2026", "Kategorie: Stehplatz"]);
console.log("extras/katalog+rechnung: ok");
