// Nachbau des Fehlers vom 09.12.: Bestellungen #47497/#47498 (Überweisung, offen, „… Tickets“) bekamen
// keine Testrechnung, der Server meldete „keine Regel greift“. Weg wie in echt: Shopify-Daten → App-Daten
// (Start-Migration) → Paket wie es hochgeladen wird → Server-Ausführung. Außerdem: Nachholen, Firmendaten,
// kein „Billbee“ in sichtbaren Texten.
import fs from "node:fs";
import path from "node:path";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const { verarbeite, neueEreignisse, nachholen, nachholenNoetig } = await import("../automatik.mjs");
const { automatikVorbereiten, billbeeRegelnAnlegen } = await import("../../src/lib/kreislauf/billbeeRegeln.js");
const { regelAusRezept, bestellungErklaeren } = await import("../../src/lib/kreislauf/regeln.js");
const { paketBauen } = await import("../../src/lib/kreislauf/automatik.js");
const { bestellungAusShopify } = await import("../../src/lib/kreislauf/shopifyBeleg.js");
const { firmendatenVorschlag } = await import("../../src/lib/kreislauf/firmendaten.js");

const fx = JSON.parse(fs.readFileSync(new URL("../../test/fixtures/tix-travel-vorlagen.json", import.meta.url)));
const layouts = fx.layouts.map((l, i) => ({ ...l, id: `L${i}` }));
const ticketsVorkasse = layouts.find((l) => l.name === "Tickets – Vorkasse (7 Tage)").id;

// Shopify-Antworten von #47497 und #47498 (Admin-API, 09.12.2026; ohne Kundendaten).
const geld = (a) => ({ shopMoney: { amount: String(a), currencyCode: "EUR" } });
const node = (nr, gateways, tx, titel, beschreibung) => ({
  id: `gid://shopify/Order/${nr}`, name: `#${nr}`, createdAt: "2026-12-09T15:30:00Z", displayFinancialStatus: "PENDING", displayFulfillmentStatus: "UNFULFILLED",
  paymentGatewayNames: gateways, transactions: tx, shippingAddress: null, billingAddress: { firstName: "A", lastName: "B", address1: "X 1", zip: "20095", city: "Hamburg", countryCodeV2: "DE" },
  totalPriceSet: geld(200), totalTaxSet: geld(0), totalOutstandingSet: geld(200), taxesIncluded: true, email: "kunde@example.com", customerLocale: "de",
  lineItems: { edges: [{ node: { id: "gid://shopify/LineItem/1", title: titel, quantity: 2, vendor: "Tix & Travel by Kartenhaus", customAttributes: [{ key: "_description", value: beschreibung }], originalTotalSet: geld(200), taxLines: [], requiresShipping: false } }] },
});
const b97 = bestellungAusShopify(node(47497, ["Überweisung"], [{ kind: "SALE", status: "PENDING", gateway: "Überweisung" }], "Herbert Grönemeyer_München_So. 30.05.2027_Tour 2027_(DE)", "Herbert Grönemeyer München | So. 30.05.2027 Tickets"));
const b98 = bestellungAusShopify(node(47498, ["shopify_payments", "Überweisung"], [1, 2, 3].map(() => ({ kind: "SALE", status: "FAILURE", gateway: "shopify_payments" })).concat({ kind: "SALE", status: "PENDING", gateway: "Überweisung" }), "KATSEYE_Hamburg_Di. 17.08.2027_The Wildworld Open Air Tour 2027_(DE)", "KATSEYE Hamburg | Di. 17.08.2027 Tickets"));
ok(b97.zahlarten.join() === "Überweisung" && b98.zahlarten.join() === "Überweisung", `Zahlart aus Shopify: #47497 ${b97.zahlarten}, #47498 ${b98.zahlarten} (fehlgeschlagene Kartenzahlung zählt nicht)`);

// Belegter Stand auf dem Server (Protokoll ohne „greift nicht“-Liste): keine aktive Regel für neue Bestellungen.
// Nachbau: Regeln vorhanden, aber aus, wie sie angelegt wurden, als Layouts und Rechnungsvorlage fehlten
// (Layout leer, Rechnungsvorlage = leerer Platzhalter, nie von Hand geändert); die Testrechnung-Regel aus.
let n = 0; const neueId = () => `id-${++n}-abcdefgh`;
const alt = billbeeRegelnAnlegen({ vorlagen: [], layouts: [], neueId, jetzt: 1 });
const platz = { id: "v-platz", name: "Rechnung Per Email senden", betreff: "x", text: "leer", billbeePlatzhalter: true, createdAt: 1, updatedAt: 1 };
const kaputt = { company: { name: "Tix & Travel GmbH", strasse: "Gertigstr. 4", plz: "22303", ort: "Hamburg", land: "DE", ustId: "DE123456789" }, layouts, mailTemplates: [...alt.vorlagen, platz],
  automatikRegeln: [...alt.regeln.map((r) => ({ ...r, aktiv: false, schritte: r.schritte.map((x) => (x.vorlageId === "v-rechnung" ? { ...x, vorlageId: "v-platz" } : x)) })),
    { ...regelAusRezept("shopify-testrechnung"), aktiv: false, pos: -1, createdAt: 1, updatedAt: 1 }] };
const stand = (regeln) => Math.max(0, ...regeln.map((r) => Number(r.updatedAt) || 0));

const hub = async (paket, b) => {
  const st = { v: 1, aktiv: true, paket, protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, vorgaben: {}, zeitplanLetzter: {} };
  const mails = []; let z = 0;
  const deps = { jetzt: new Date("2026-12-09T15:31:00Z"), naechsteNummer: async () => ++z, renderPdf: async () => new Uint8Array(Buffer.from("%PDF-1.7")), sendeMail: async (k, m) => { mails.push(m); return { weg: "smtp" }; }, shopifySchreiben: async () => { mails.push("shopify"); } };
  for (const ev of neueEreignisse(st, b)) await verarbeite(st, ev, b, deps);
  return { st, mails, deps };
};

// 1) Vorher: genau die Meldung aus dem Server-Protokoll.
const vorher = await hub({ ...(await paketBauen(kaputt)), mailKonto: { email: "x@example.com" } }, b97);
ok(vorher.st.protokoll.some((p) => /Neue Shopify-Bestellung: keine Regel greift · Testbetrieb/.test(p.text)) && !vorher.st.belege[b97.id], "Nachbau: ausgeschaltete Regeln → „Neue Shopify-Bestellung: keine Regel greift“, keine Testrechnung (wie im Server-Log)");

// 2) Start-Migration repariert: Layout eingetragen, Rechnungsvorlage = eingebaute „Rechnung an Kunden“, Regeln an.
const neu = automatikVorbereiten(kaputt, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 5 });
const r = (id) => neu.automatikRegeln.find((x) => x.billbeeId === id);
ok(r(166819).aktiv && r(166819).schritte[0].layoutId === ticketsVorkasse, "„Layout Vorkasse Tickets“ repariert und an");
ok(r(166827).aktiv && r(166827).schritte[1].vorlageId === "v-rechnung", "„Rechnung bei Vorkasse“ an, mit der eingebauten Rechnungsvorlage");
ok(neu.automatikRegeln.find((x) => x.rezept === "shopify-testrechnung").aktiv, "Testrechnung-für-jede-Bestellung wieder an");
ok([171485, 126455, 163792, 163801, 162492].every((id) => !r(id).aktiv), "absichtlich ausgeschaltete Regeln bleiben aus");
ok(stand(neu.automatikRegeln) > stand(kaputt.automatikRegeln), "Regelstand steigt → App lädt das Paket hoch");
ok(automatikVorbereiten(neu, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 9 }) === neu, "zweiter Start: nichts zu tun (keine Schleife)");

// 3) Nachher: das hochgeladene Paket erzeugt für beide Bestellungen eine Testrechnung im Tickets-Layout, nichts geht raus.
const paket = { ...(await paketBauen(neu)), mailKonto: { email: "x@example.com" } };
for (const b of [b97, b98]) {
  const { st, mails } = await hub(paket, b);
  const doc = st.eingang.find((e) => e.art === "beleg")?.doc;
  ok(st.belege[b.id]?.test && !st.belege[b.id]?.rechnung, `#${b.nummer}: Testrechnung, keine echte Rechnung`);
  ok(doc?.layoutId === ticketsVorkasse, `#${b.nummer}: Layout „Tickets – Vorkasse (7 Tage)“ (${doc?.layoutId})`);
  ok(doc?.sprache !== "en", `#${b.nummer}: ohne Lieferadresse bleibt die Rechnung deutsch`);
  ok(mails.length === 0, `#${b.nummer}: keine E-Mail, nichts an Shopify`);
  ok(st.protokoll.some((p) => /greift: .*Layout Vorkasse Tickets.*Rechnung bei Vorkasse/.test(p.text)), `#${b.nummer}: Protokoll nennt die greifenden Regeln`);
}

// 4) In der App (Bestellansicht, „Testrechnung erstellen“): gleiches Layout.
const erkl = bestellungErklaeren(neu.automatikRegeln, { bestellung: b98, jetzt: new Date() }, { testbetrieb: true, vorlagen: neu.mailTemplates, layouts });
ok(erkl.layoutId === ticketsVorkasse && /Eine Rechnung entsteht automatisch/.test(erkl.text), "App: #47498 zeigt Layout Tickets – Vorkasse und „Eine Rechnung entsteht automatisch“");

// 5) Nachholen: einmal, nur Bestellungen seit Testbetrieb ohne Beleg, nichts versendet.
{
  const { st, mails, deps } = await hub(paket, b97);
  st.nachgeholt = undefined; st.freigegebenAm = "2026-12-09T14:12:00Z";
  const alt98 = { ...b98, erstelltAm: "2026-12-09T15:35:00Z" }, frueh = { ...b98, id: "1", nummer: "47000", erstelltAm: "2026-12-01T10:00:00Z" };
  for (const b of [alt98]) neueEreignisse(st, b); // vom Server schon gesehen, aber ohne Rechnung
  ok(!nachholenNoetig({ ...st, nachgeholt: undefined, paket: await paketBauen(kaputt) }), "Nachholen wartet, solange keine aktive Rechnungsregel da ist");
  ok(nachholenNoetig(st), "Nachholen nötig: Testbetrieb, Rechnungsregel aktiv, noch nicht nachgeholt");
  const nr = await nachholen(st, [b97, alt98, frueh], deps, "2026-12-09T14:16:00Z");
  ok(nr.join() === "47498" && st.belege[alt98.id]?.test, "nachgeholt: nur #47498 (#47497 hat schon eine, #47000 ist älter): " + nr.join());
  ok(!nachholenNoetig(st) && mails.length === 0, "nur einmal, nichts versendet");
}

// 6) Firmendaten-Vorschlag aus dem Layout.
const lay = [{ id: "x", texte: { alle: { absender: "Tix & Travel GmbH · Gertigstr. 4 · 22303 Hamburg", fuss2: "Tel. 040 2701169\nsupport@tix-and-travel.com" } } }];
const v = firmendatenVorschlag({ strasse: "Musterweg 1", plz: "20095", ort: "Hamburg", telefon: "040 1", email: "info@example.com" }, lay);
ok(v.map((x) => `${x.feld}=${x.vorschlag}`).join("|") === "strasse=Gertigstr. 4|plz=22303|telefon=040 2701169|email=support@tix-and-travel.com", "Firmendaten-Vorschlag: " + v.map((x) => `${x.feld}=${x.vorschlag}`).join(", "));
ok(firmendatenVorschlag({ strasse: "Gertigstraße 4", plz: "22303", ort: "Hamburg", telefon: "+49 40 2701169", email: "support@tix-and-travel.com" }, lay).length === 0, "keine Meldung, wenn alles passt (Schreibweisen egal)");

// 7) Alte Platzhalter in gespeicherten Vorlagen werden ersetzt.
const mitAlt = automatikVorbereiten({ ...neu, mailTemplates: [...neu.mailTemplates, { id: "q", name: "Q", betreff: "x", text: "Link: [LINK AUS " + "BILLBEE EINFÜGEN]" }] }, { jetzt: 7 });
ok(mitAlt.mailTemplates.find((t) => t.id === "q").text === "Link: [LINK HIER EINFÜGEN]", "gespeicherte Vorlage: alter Link-Platzhalter ersetzt");

// 8) Kein „Billbee“ in sichtbaren Texten: Strings/JSX-Texte in src, Server, Anleitung (Kommentare und interne Namen ausgenommen).
const wurzel = new URL("../../", import.meta.url).pathname;
const dateien = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : dateien(path.join(d, e.name))) : [path.join(d, e.name)]));
const funde = [];
for (const f of [...dateien(wurzel + "src"), ...dateien(wurzel + "server").filter((f) => !f.includes("/test/")), wurzel + "docs/anleitung.html", wurzel + "Bedienungsanleitung.md"]) {
  if (!/\.(jsx?|mjs|html|md)$/.test(f)) continue;
  fs.readFileSync(f, "utf8").split("\n").forEach((z, i) => {
    const ohne = z.replace(/\/\/.*$/, "").replace(/^\s*\*.*$/, "").replace(/billbee(Id|Platzhalter|RegelnAnlegen|Verfuegbar|Hinweise|Uebernehmen|Offen|Regeln\.js)|BILLBEE_[A-Z]+|setBillbeeHinweise/g, "");
    if (/billbee|bilby/i.test(ohne) && !/"BILLBEE EINFÜGEN\]"|" \+ "Billbee einfügen\."/.test(ohne)) funde.push(`${path.relative(wurzel, f)}:${i + 1}`);
  });
}
ok(!funde.length, "kein „Billbee“ in sichtbaren Texten: " + funde.join(", "));

// 9) Startablauf v0.2.93 nachgestellt: Nach dem Start lag in der App eine aktive Testrechnung-Regel (älterer Zeitstempel),
// auf dem Server ein Paket ohne aktive Regel, aber mit jüngerem Zeitstempel. Belegt: kein PUT …/automatik/paket.
{
  const { hochladenNoetig } = await import("../../src/lib/kreislauf/automatik.js");
  const { regelFingerabdruck } = await import("../../src/lib/kreislauf/regeln.js");
  const lokal = { company: {}, automatikRegeln: [{ ...regelAusRezept("shopify-testrechnung"), id: "t", aktiv: true, updatedAt: 100 }] };
  const serverRegeln = [{ ...regelAusRezept("shopify-testrechnung"), id: "t", aktiv: false, updatedAt: 200 }];
  const alterServer = { aktiv: true, testbetrieb: true, regelStand: 200 };
  const alteLogik = Math.max(0, ...lokal.automatikRegeln.map((r) => Number(r.updatedAt) || 0)) > alterServer.regelStand;
  ok(!alteLogik, "Nachbau: alte Zeitstempel-Logik lädt nicht hoch (Server-Stand jünger) → Server behält Regeln ohne aktive Regel");
  ok(hochladenNoetig({ ...alterServer, regelFp: regelFingerabdruck(serverRegeln) }, lokal), "neu: Inhalt unterscheidet sich → hochladen");
  ok(!hochladenNoetig({ ...alterServer, regelFp: regelFingerabdruck(lokal.automatikRegeln) }, lokal), "gleicher Inhalt → nichts hochladen");
  ok(!hochladenNoetig({ aktiv: false }, lokal), "Automatik aus → nichts hochladen (Zustimmung nötig)");
  ok(hochladenNoetig({ aktiv: true, testbetrieb: false, regelFp: regelFingerabdruck(lokal.automatikRegeln) }, lokal), "Testbetrieb unterschiedlich → hochladen");
  ok(regelFingerabdruck([{ id: "a", aktiv: true, updatedAt: 1 }, { id: "b", aktiv: false, updatedAt: 2 }]) === regelFingerabdruck([{ id: "b", updatedAt: 2, aktiv: false }, { aktiv: true, id: "a", updatedAt: 1 }]), "Fingerabdruck unabhängig von Reihenfolge");
}

// 10) Layoutnamen, die nicht genau passen, werden über Stichwörter gefunden.
{
  const andere = [{ id: "a", name: "Rechnung Tickets bezahlt" }, { id: "b", name: "Tickets Vorkasse sofort fällig" }, { id: "c", name: "Rechnung noch nicht bezahlt Tickets 7 Tage" }, { id: "d", name: "Reise Vorkasse" }];
  const x = automatikVorbereiten({ company: {}, layouts: andere, mailTemplates: [], automatikRegeln: [] }, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 3 });
  const lay = (id) => x.automatikRegeln.find((r) => r.billbeeId === id)?.schritte[0].layoutId;
  ok(lay(166819) === "c" && lay(166834) === "d" && lay("bezahlt-tickets") === "a", `Stichwort-Suche: Tickets Vorkasse → c, Reise → d, Tickets bezahlt → a (${lay(166819)}, ${lay(166834)}, ${lay("bezahlt-tickets")})`);
  ok(x.automatikRegeln.find((r) => r.billbeeId === 166819).aktiv, "damit ist „Layout Vorkasse Tickets“ an");
}

console.log(`\nRegeln-T&T-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
