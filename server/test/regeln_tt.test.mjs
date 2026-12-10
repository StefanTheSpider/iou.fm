// Nachbau des Fehlers vom 09.12.: Bestellungen #47497/#47498 (Überweisung, offen, „… Tickets“) bekamen
// keine Testrechnung, der Server meldete „keine Regel greift“. Weg wie in echt: Shopify-Daten → App-Daten
// (Start-Migration) → Paket wie es hochgeladen wird → Server-Ausführung. Außerdem: Nachholen, Firmendaten,
// kein „Billbee“ in sichtbaren Texten.
import fs from "node:fs";
import path from "node:path";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const { verarbeite, neueEreignisse, nachholen, nachholenNoetig, holeAngelegte } = await import("../automatik.mjs");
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
  ok(nr.erledigt.join() === "47498" && nr.offen === 0 && st.belege[alt98.id]?.test, "nachgeholt: nur #47498 (#47497 hat schon eine, #47000 ist älter): " + nr.erledigt.join());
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

// 11) Nie still „Standard-Layout“: Grund in der App und im Server-Protokoll.
{
  const ohne = bestellungErklaeren([], { bestellung: b97, jetzt: new Date() }, { testbetrieb: true, layouts });
  ok(!ohne.layout && /Keine deiner Regeln legt ein Rechnungslayout fest/.test(ohne.layoutGrund), "App ohne Layout-Regel: Grund statt „Standard-Layout“: " + ohne.layoutGrund);
  const aus = bestellungErklaeren(kaputt.automatikRegeln, { bestellung: b97, jetzt: new Date() }, { testbetrieb: true, layouts });
  ok(/ausgeschaltet: .*Layout Vorkasse Tickets/.test(aus.layoutGrund), "App: ausgeschaltete Layout-Regeln werden genannt");
  const nurTest = { ...(await paketBauen({ company: kaputt.company, layouts, automatikRegeln: [{ ...regelAusRezept("shopify-testrechnung"), aktiv: true }] })), mailKonto: { email: "x@example.com" } };
  const { st } = await hub(nurTest, b97);
  ok(st.belege[b97.id]?.test && st.protokoll.some((p) => /Kein Layout aus den Regeln gefunden – Grund: Keine deiner Regeln legt ein Rechnungslayout fest/.test(p.text)), "Server: Testrechnung entsteht, Protokoll nennt den Grund für das fehlende Layout");
  ok(st.eingang.find((e) => e.art === "beleg")?.warnungen?.some((w) => /Kein Layout aus den Regeln/.test(w)), "Hinweis hängt auch an der Testrechnung");
  const mit = await hub(paket, b97);
  ok(!mit.st.protokoll.some((p) => /Kein Layout aus den Regeln/.test(p.text)), "mit Layout-Regel: kein Hinweis");
}

// 12) Start nach dem Update, nachgestellt: Daten ohne Regeln, Abgleich läuft parallel (GET doc vor dem Speichern, dann 409).
{
  const { mergeShared } = await import("../../src/lib/vault.js");
  const { regelFingerabdruck } = await import("../../src/lib/kreislauf/regeln.js");
  const { hochladenNoetig } = await import("../../src/lib/kreislauf/automatik.js");
  const S0 = { company: { testbetrieb: true }, layouts, mailTemplates: [], automatikRegeln: [], documents: [] };
  const remote = { company: S0.company, layouts, mailTemplates: [], automatikRegeln: [], documents: [] }; // Hub-Stand beim Laden (noch ohne Regeln)
  const S1 = automatikVorbereiten(S0, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 1000 }); // Start-Migration, sofort gespeichert
  ok(S1.automatikRegeln.filter((r) => r.aktiv).length >= 10, `Start-Migration legt die Regeln an (${S1.automatikRegeln.filter((r) => r.aktiv).length} aktiv)`);
  const alt = mergeShared(S0, remote); // alte App: Ergebnis des Ladens auf den Stand vom Ladebeginn
  ok(!alt.automatikRegeln.length, "Nachbau: alter Abgleich überschreibt die gerade angelegten Regeln (Stand vom Ladebeginn gewinnt)");
  const neu = mergeShared(S1, remote); // neue App: in den aktuellen Stand mischen
  ok(regelFingerabdruck(neu.automatikRegeln) === regelFingerabdruck(S1.automatikRegeln), "neu: Abgleich behält die angelegten Regeln");
  ok(automatikVorbereiten(alt, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 2000 }).automatikRegeln.some((r) => r.id === "tt-regel-testrechnung" && r.aktiv), "und selbst wenn sie verloren gingen: die Prüfung nach jeder Änderung legt sie wieder an");
  // Zwei Geräte legen gleichzeitig an → feste IDs, nach dem Abgleich keine Doppelten.
  const S2 = automatikVorbereiten(S0, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 1500 });
  const beide = mergeShared(S1, S2);
  ok(beide.automatikRegeln.length === S1.automatikRegeln.length, `zwei Geräte gleichzeitig: keine doppelten Regeln (${beide.automatikRegeln.length})`);
  ok(automatikVorbereiten(beide, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 3000 }) === beide, "danach nichts mehr zu tun (keine Schleife)");
  // Server meldet 0 aktive Regeln → hochladen.
  ok(hochladenNoetig({ aktiv: true, testbetrieb: true, regelFp: regelFingerabdruck([]), regelnAktiv: 0 }, neu), "Server mit 0 aktiven Regeln → App lädt hoch");
  // Gelöschte Standardregel wird nicht wieder angelegt, gelöschte Testrechnung-Regel im Testbetrieb schon (ohne doppelte ID).
  const del = { ...neu, automatikRegeln: neu.automatikRegeln.map((r) => (r.billbeeId === 166944 || r.id === "tt-regel-testrechnung" ? { ...r, deleted: true, updatedAt: 4000 } : r)) };
  const nach = automatikVorbereiten(del, { testRegel: regelAusRezept("shopify-testrechnung"), jetzt: 5000 });
  ok(nach.automatikRegeln.filter((r) => r.billbeeId === 166944).every((r) => r.deleted), "von Hand gelöschte Standardregel bleibt gelöscht");
  ok(nach.automatikRegeln.filter((r) => r.id === "tt-regel-testrechnung").length === 1 && nach.automatikRegeln.find((r) => r.id === "tt-regel-testrechnung").aktiv, "Testrechnung-Regel im Testbetrieb wieder da, genau einmal");
}

// 13) Nachholen ALLER Bestellungen seit Testbetrieb-Beginn (vorher: nur die ersten 50 geänderten → 4 von über 50).
{
  // Shopify mit 130 Bestellungen seit Beginn, je Seite 50 – die Abfrage muss alle Seiten holen.
  const alle = Array.from({ length: 130 }, (_, i) => ({ ...node(47400 + i, ["Überweisung"], [{ kind: "SALE", status: "PENDING", gateway: "Überweisung" }], "Konzert_Hamburg_So. 30.05.2027_Tour_(DE)", "Konzert"), createdAt: "2026-12-09T13:00:00Z" }));
  const anfragen = [];
  const fakeFetch = async (_u, o) => {
    const { query, variables } = JSON.parse(o.body); anfragen.push({ query, variables });
    const ab = variables.nach ? Number(variables.nach) : 0, seite = alle.slice(ab, ab + 50);
    return { ok: true, json: async () => ({ data: { orders: { pageInfo: { hasNextPage: ab + 50 < alle.length, endCursor: String(ab + 50) }, edges: seite.map((n) => ({ node: n })) } } }) };
  };
  const liste = await holeAngelegte({ domain: "x.myshopify.com", token: "t" }, "2026-12-09T12:05:26Z", fakeFetch);
  ok(liste.length === 130 && anfragen.length === 3, `Shopify-Abfrage holt alle Seiten (${liste.length} Bestellungen, ${anfragen.length} Seiten)`);
  ok(/created_at:>='2026-12-09T12:05:26Z'/.test(anfragen[0].variables.q) && /CREATED_AT/.test(anfragen[0].query), "Nachholen fragt nach ANGELEGTEN Bestellungen (nicht geänderten)");
  const { st, mails, deps } = await hub(paket, b97);
  st.nachgeholt = undefined;
  for (const b of liste.slice(0, 60)) neueEreignisse(st, b); // vom Server schon gesehen (ohne Regeln), aber ohne Rechnung
  const r1 = await nachholen(st, liste, deps, "2026-12-09T12:05:26Z", 100);
  ok(r1.erledigt.length === 100 && r1.offen === 29 && nachholenNoetig(st), `1. Lauf: 100 nachgeholt, 29 offen (#47497 hatte schon eine), läuft weiter (${r1.erledigt.length}/${r1.offen})`);
  const r2 = await nachholen(st, liste, deps, "2026-12-09T12:05:26Z", 100);
  ok(r2.erledigt.length === 29 && r2.offen === 0 && !nachholenNoetig(st), "2. Lauf: Rest nachgeholt, dann fertig");
  ok(liste.every((b) => st.belege[b.id]?.test) && mails.length === 0, "alle 130 haben eine Testrechnung, nichts versendet");
  const r3 = await nachholen(st, liste, deps, "2026-12-09T12:05:26Z", 100);
  ok(r3.erledigt.length === 0, "erneuter Lauf: keine doppelten Testrechnungen");
}

// 14) Verwendungszweck auf allen Rechnungen: Kasten unter dem Titel + Zahlungstext, alte Layout-Sätze umgestellt.
{
  const { belegZuPdfDaten, verwendungszweckTexte } = await import("../../src/lib/kreislauf/pdfModel.js");
  const { verwendungszweck } = await import("../../src/lib/kreislauf/placeholders.js");
  const { rechnungAusBestellung } = await import("../../src/lib/kreislauf/shopifyBeleg.js");
  ok(verwendungszweck({ nummer: "TESTRECHNUNG-2026-00012", bestellung: { nummer: "#47542" } }) === "47542 / TESTRECHNUNG-2026-00012", "mit Bestellung: „Bestellnummer / Rechnungsnummer“");
  ok(verwendungszweck({ nummer: "RE-2026-00001" }) === "RE-2026-00001", "ohne Bestellung: nur die Rechnungsnummer, kein Schrägstrich");
  ok(verwendungszweck({ bestellung: { nummer: "47542" } }) === "47542", "Entwurf ohne Nummer: nur Bestellnummer (nie „47542 / “)");
  ok(verwendungszweck({}) === "wird bei Freigabe vergeben", "Entwurf ohne alles: Hinweis statt leerem Text");
  const vk = layouts.find((l) => l.name === "Tickets – Vorkasse (7 Tage)"), bz = layouts.find((l) => l.name === "Tickets – bezahlt");
  const firma = { name: "Tix & Travel GmbH", strasse: "Gertigstr. 4", plz: "22303", ort: "Hamburg", ustId: "DE1", bank: { iban: "DE95200400000343865202" } };
  const doc = { ...rechnungAusBestellung(b98, { firma, zahlungszielTage: 7 }).doc, nummer: "TESTRECHNUNG-2026-00012", test: true };
  const d = belegZuPdfDaten(doc, { firma, layout: vk, heute: doc.datum });
  ok(d.verwendungszweck === "47498 / TESTRECHNUNG-2026-00012" && /Verwendungszweck – bitte genau so angeben/.test(d.labels.verwendungszweck), "PDF: Kasten mit „47498 / TESTRECHNUNG-2026-00012“");
  ok(!/als Verwendungszweck angeben/.test(d.textVor), "alter Satz „Bitte … als Verwendungszweck angeben“ entfällt (steht im Kasten)");
  ok(/Rechnungsbetrag von 200,00 € mit dem Verwendungszweck 47498 \/ TESTRECHNUNG-2026-00012 innerhalb von 7 Werktagen/.test(d.textNach) && !/unter Angabe der Rechnungsnummer/.test(d.textNach), "Zahlungstext nennt den Verwendungszweck: " + d.textNach.split("\n")[0]);
  const ohne = { ...doc }; delete ohne.bestellung;
  ok(belegZuPdfDaten(ohne, { firma, layout: vk, heute: doc.datum }).verwendungszweck === "TESTRECHNUNG-2026-00012", "ohne Bestellung: Kasten nur mit Rechnungsnummer");
  const entw = belegZuPdfDaten({ ...doc, nummer: "" }, { firma, layout: vk, heute: doc.datum });
  ok(entw.verwendungszweck === "47498" && !/\/ *innerhalb|\/ *$/m.test(entw.textNach), "Entwurf: kein „47498 / “ mit leerer Nummer");
  const bezahlt = { ...doc, bereitsGezahltCent: 20000 };
  ok(belegZuPdfDaten(bezahlt, { firma, layout: bz, heute: doc.datum }).verwendungszweck === "", "bezahlte Rechnung: kein Verwendungszweck-Kasten");
  ok(belegZuPdfDaten({ ...doc, art: "gutschrift" }, { firma, layout: vk, heute: doc.datum }).verwendungszweck === "", "Gutschrift: kein Kasten");
  ok(verwendungszweckTexte(verwendungszweckTexte("Bitte {OrderNumber} / {DocumentNumber} als Verwendungszweck angeben\n\nHallo")) === "Hallo", "Umstellung ist idempotent");
  const fest = { ...doc, texteGerendert: { vor: "Bitte 1 / X als Verwendungszweck angeben", nach: "alt" } };
  ok(belegZuPdfDaten(fest, { firma, layout: vk, heute: doc.datum }).textNach === "alt", "festgeschriebene Texte bleiben unverändert");
}

// 15) Verwendungszweck white-label: Einstellung, Muster, eigene Referenz, GiroCode (EPC069-12).
{
  const V = await import("../../src/lib/kreislauf/verwendungszweck.js");
  const { belegZuPdfDaten } = await import("../../src/lib/kreislauf/pdfModel.js");
  const { hochladenNoetig, stammFingerabdruck, paketBauen: pb } = await import("../../src/lib/kreislauf/automatik.js");
  const { regelFingerabdruck } = await import("../../src/lib/kreislauf/regeln.js");
  const { rechnungAusBestellung } = await import("../../src/lib/kreislauf/shopifyBeleg.js");
  const fa = (vz) => ({ verwendungszweck: vz });
  const d0 = { nummer: "RE-2026-00042", kunde: { nr: "K-7", firma: "Muster GmbH" } };
  ok(V.verwendungszweck({ ...d0, bestellung: { nummer: "#1001" } }, "de", {}) === "1001 / RE-2026-00042", "Standard (Tix & Travel unverändert): Shop-Bestellnummer / Rechnungsnummer");
  ok(V.verwendungszweck({ ...d0, ihrZeichen: "PO-55" }, "de", {}) === "PO-55 / RE-2026-00042", "ohne Shop: „Ihr Zeichen / Bestellnr.“ von Hand als Referenz");
  ok(V.verwendungszweck(d0, "de", {}) === "RE-2026-00042", "ohne Shop und ohne Referenz: nur Rechnungsnummer");
  ok(V.verwendungszweck({ ...d0, ihrZeichen: "PO-55" }, "de", fa({ modus: "nummer" })) === "RE-2026-00042", "Einstellung „Nur Rechnungsnummer“");
  const m = fa({ modus: "muster", muster: "Kd {Kundennummer} - {Referenz} / {Rechnungsnummer}" });
  ok(V.verwendungszweck({ ...d0, ihrZeichen: "PO-55" }, "de", m) === "Kd K-7 - PO-55 / RE-2026-00042", "eigenes Muster, alles gefüllt");
  ok(V.verwendungszweck(d0, "de", m) === "Kd K-7 - RE-2026-00042", "eigenes Muster: leere Referenz fällt samt Trenner weg");
  ok(V.musterAnwenden("{Referenz} / {Rechnungsnummer}", { Rechnungsnummer: "R1" }) === "R1" && V.musterAnwenden("{Referenz} / {Rechnungsnummer}", { Referenz: "5" }) === "5", "Muster: Trenner nur zwischen gefüllten Teilen");
  ok(V.vzPruefen("x".repeat(141)).length === 1 && V.vzPruefen("Rechnung #5 & Co").length === 1 && V.vzPruefen("1001 / RE-2026-00042").length === 0, "Warnung bei > 140 Zeichen und Zeichen wie # &");
  // GiroCode nach EPC069-12
  const g = V.girocode({ name: "Tix + Travel GmbH", iban: "DE95 2004 0000 0343 8652 02", bic: "COBADEFFXXX", betragCent: 20000, text: "47542 / TESTRECHNUNG-2026-00012" });
  const z = g.split("\n");
  ok(z.length === 11 && z[0] === "BCD" && z[1] === "002" && z[2] === "1" && z[3] === "SCT", "GiroCode: Kopf BCD / 002 / 1 (UTF-8) / SCT");
  ok(z[4] === "COBADEFFXXX" && z[5] === "Tix + Travel GmbH" && z[6] === "DE95200400000343865202", "GiroCode: BIC, Name, IBAN ohne Leerzeichen");
  ok(z[7] === "EUR200.00" && /^EUR\d{1,9}\.\d{2}$/.test(z[7]), "GiroCode: Betrag im Format EUR200.00");
  ok(z[8] === "" && z[9] === "" && z[10] === "47542 / TESTRECHNUNG-2026-00012", "GiroCode: Zweck- und Referenzzeile leer, Verwendungszweck in Zeile 11");
  ok(new TextEncoder().encode(g).length <= 331 && z[5].length <= 70 && z[10].length <= 140, "GiroCode: Längen (gesamt ≤ 331 Byte, Name ≤ 70, Text ≤ 140)");
  ok(V.girocode({ name: "X", iban: "DE95200400000343865203", betragCent: 100 }) === "" && V.girocode({ name: "X", iban: "DE95200400000343865202", betragCent: 0 }) === "", "kein GiroCode bei ungültiger IBAN oder ohne offenen Betrag");
  ok(V.girocode({ name: "X", iban: "DE95200400000343865202", betragCent: 5 }).split("\n")[7] === "EUR0.05", "Cent-Beträge korrekt (EUR0.05)");
  // Im PDF
  const firma = { name: "Tix & Travel GmbH", strasse: "Gertigstr. 4", plz: "22303", ort: "Hamburg", ustId: "DE1", bank: { iban: "DE95200400000343865202", bic: "COBADEFFXXX", inhaber: "Tix + Travel GmbH" } };
  const doc = { ...rechnungAusBestellung(b98, { firma, zahlungszielTage: 7 }).doc, nummer: "TESTRECHNUNG-2026-00012", test: true };
  const p1 = belegZuPdfDaten(doc, { firma, layout: {}, heute: doc.datum });
  ok(p1.girocode?.split("\n")[10] === "47498 / TESTRECHNUNG-2026-00012" && p1.qrCode === "Mit Banking-App scannen", "PDF: GiroCode mit demselben Verwendungszweck, beschriftet");
  ok(!belegZuPdfDaten({ ...doc, nummer: "" }, { firma, layout: {}, heute: doc.datum }).girocode, "Entwurf ohne Nummer: kein GiroCode");
  ok(!belegZuPdfDaten({ ...doc, bereitsGezahltCent: 20000 }, { firma, layout: {}, heute: doc.datum }).girocode, "bezahlt: kein GiroCode");
  const aus = { ...firma, verwendungszweck: { kasten: false, girocode: false } };
  const p2 = belegZuPdfDaten({ ...doc, firma: aus }, { firma: aus, layout: {}, heute: doc.datum });
  ok(p2.verwendungszweck === "" && !p2.girocode, "Schalter aus: kein Kasten, kein GiroCode");
  // Einstellungen erreichen den Server
  const data = { company: { testbetrieb: true }, layouts, automatikRegeln: [] };
  const pk = await pb(data);
  const st = { aktiv: true, testbetrieb: true, regelFp: regelFingerabdruck([]), stammFp: pk.stammFp };
  ok(!hochladenNoetig(st, data), "nichts geändert: kein Hochladen");
  ok(hochladenNoetig(st, { ...data, company: { ...data.company, verwendungszweck: { modus: "nummer" } } }), "Verwendungszweck-Einstellung geändert → App lädt neu hoch");
  ok(hochladenNoetig({ ...st, stammFp: null }, data), "Server ohne Stand: einmal hochladen");
}

console.log(`\nRegeln-T&T-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
