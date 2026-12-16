// Standardregeln übernehmen: alle 17 Regeln, Namen, An/Aus, Vorlagen/Layouts zugeordnet, kein Doppel-Import.
import { standardRegelnAnlegen, standardRegelnVerfuegbar, STANDARD_REGELN, automatikVorbereiten } from "../src/lib/kreislauf/standardRegeln.js";
import { validiereRegel, regelSatz, bestellungErklaeren, regelAusRezept } from "../src/lib/kreislauf/regeln.js";
import { belegGesperrt, dateiGesperrt } from "../src/lib/kreislauf/documents.js";
import { sendeMail } from "../src/lib/kreislauf/mail.js";
import { testbetriebAn } from "../src/lib/kreislauf/automatik.js";
import { validateTemplate, renderTemplate } from "../src/lib/kreislauf/placeholders.js";
import fs from "node:fs";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const fx = JSON.parse(fs.readFileSync(new URL("./fixtures/tix-travel-vorlagen.json", import.meta.url)));
const layouts = fx.layouts.map((l, i) => ({ ...l, id: `L${i}` }));
const vorlagen = fx.mailTemplates.map((v, i) => ({ ...v, id: `V${i}` }));
let n = 0; const neueId = () => `id-${++n}-abcdefgh`;

ok(standardRegelnVerfuegbar(layouts) && !standardRegelnVerfuegbar([{ name: "Standard" }]), "Knopf nur, wenn die Tix-&-Travel-Layouts importiert sind");
const r = standardRegelnAnlegen({ vorlagen, layouts, neueId });
ok(r.regeln.length === 19 && new Set(STANDARD_REGELN.map((d) => d.standardId)).size === 19, `17 Standardregeln + 2 Layout-Regeln für bezahlte Rechnungen angelegt (163799/163800 nur einmal): ${r.regeln.length}`);
const alleV = [...vorlagen, ...r.vorlagen];
const fehler = r.regeln.flatMap((x) => validiereRegel({ ...x, aktiv: true }, { vorlagen: alleV, layouts }).map((f) => `${x.name}: ${f}`));
ok(!fehler.length, "jede Regel ist gültig: " + fehler.join(" | "));
const byId = (id) => r.regeln.find((x) => x.standardId === id);
ok(byId(166827).schritte[1].vorlageId === "V0" && byId(126456).schritte[0].vorlageId === "V0", "„Rechnung Per Email senden“ → importierte Vorlage „Rechnung per E-Mail“");
ok(byId(126457).schritte[0].vorlageId === "V1", "„Auftragsbestätigung Per Email senden“ → importierte Vorlage");
ok(byId(166834).schritte[0].layoutId === layouts.find((l) => l.name === "Reise – Vorkasse (§25 UStG)").id, "Layout Reise Vorkasse zugeordnet");
ok(byId(166819).schritte[0].layoutId === layouts.find((l) => l.name === "Tickets – Vorkasse (7 Tage)").id && byId(171673).schritte[0].layoutId === byId(166819).schritte[0].layoutId, "Layout Tickets Vorkasse zugeordnet");
ok(r.vorlagen.length === 6 && !r.vorlagen.some((v) => v.vorlagePlatzhalter), `fehlende bisherige Mailvorlagen mit Originaltext angelegt: ${r.vorlagen.map((v) => v.name).join(", ")}`);
const vf = r.vorlagen.flatMap((v) => [v.betreff, v.text].map((t) => validateTemplate(t, "email")).filter((x) => !x.ok).map((x) => `${v.name}: ${x.errors[0]?.message}`));
ok(!vf.length, "alle bisherigen Vorlagen sind gültige Vorlagen: " + vf.join(" | "));
ok(!r.vorlagen.some((v) => /\{(DeliveryTitle|BuyerLastname|OrderRef|TrackingNumberAvailable)\}/.test(v.text + v.betreff)), "keine Altsystem-Platzhalter mehr im Text");
ok(r.vorlagen.filter((v) => v.text.includes("[LINK HIER EINFÜGEN]")).map((v) => v.name).sort().join() === "1. Datenabfrage,3. Googlebewertung Anfrage" && r.hinweise.some((h) => /LINK HIER EINFÜGEN/.test(h)), "fehlende Links deutlich markiert, mit Hinweis");
const versendet = r.vorlagen.find((v) => v.name === "Bestellung wurde versendet");
const mitT = renderTemplate(versendet.text, { doc: { bestellung: { nummer: "5001", tracking: [{ nummer: "00340", link: "https://track.example/00340" }] } }, kunde: { anrede: "Frau", nachname: "Müller" } });
const ohneT = renderTemplate(versendet.text, { doc: { bestellung: { nummer: "5001", tracking: [] } }, kunde: {} });
ok(/5001/.test(mitT) && /00340/.test(mitT) && /track\.example/.test(mitT) && !/Sendungsnummer/.test(ohneT) && /5001/.test(ohneT), "Versandmail: Bestellnummer, Sendungsnummer nur wenn vorhanden");
ok(byId(178853).aktiv && byId(126454).aktiv && byId(162573).aktiv, "126454, 178853, 162573 sind wie in Altsystem an");
ok(byId(166827).aktiv && byId(171672).aktiv && byId(166944).aktiv && byId(138685).aktiv && byId(126456).aktiv, "in Altsystem aktive Regeln sind an");
ok([171485, 126455, 163792, 163801, 162492].every((id) => byId(id).aktiv === false), "in Altsystem ausgeschaltete Regeln sind aus");
ok(byId(138685).pos < byId(166827).pos && byId(166834).pos < byId(166827).pos && byId(166827).pos < -1, "Sprache und Layout laufen vor der Rechnung (und vor „Rechnung für jede Bestellung“)");
ok(/Layout „Reise – Vorkasse/.test(regelSatz(byId(166834), { vorlagen: alleV, layouts })), "Regelsatz nennt das Layout");
ok(byId(166827).bedingungen.liste[0].wert.split(",")[0] === "Überweisung", "Vorkasse = Shopify-Zahlart „Überweisung“");

// Mit Vorlagen gleichen Namens: Regel wird an, keine Platzhalter
const voll = [...vorlagen, ...r.vorlagen];
const r2 = standardRegelnAnlegen({ vorlagen: voll, layouts, neueId });
ok(r2.vorlagen.length === 0 && r2.regeln.find((x) => x.standardId === 178853).aktiv, "vorhandene Vorlagen werden per Name gefunden, Regel ist an");
// Kein Doppel-Import
const r3 = standardRegelnAnlegen({ regeln: r.regeln, vorlagen: alleV, layouts, neueId });
ok(r3.regeln.length === 0, "zweites Übernehmen legt nichts doppelt an");
// Ohne Layouts: Layout-Regeln aus, mit Hinweis
const r4 = standardRegelnAnlegen({ vorlagen, layouts: [], neueId });
ok(r4.regeln.find((x) => x.standardId === 166834).aktiv === false && r4.hinweise.some((h) => /Layout/.test(h)), "fehlendes Layout → Regel aus, Hinweis");

// --- Was passiert mit #47485 (Kreditkarte, bezahlt, Tickets) und einer Vorkasse-Bestellung? ---
const regelnT = [...r.regeln, { ...regelAusRezept("shopify-testrechnung"), aktiv: true, pos: -1 }];
const pos = (titel, extra) => ({ titel, sku: "Sitzplatz Kurve", merkmale: ["Tix & Travel by Kartenhaus", `${titel} Tickets`], menge: 1, ...extra });
const b47485 = { nummer: "47485", zahlstatus: "paid", versandstatus: "unfulfilled", zahlarten: ["shopify_payments"], positionen: [pos("Die Toten Hosen_Nürnberg_Sa. 12.06.2027")], lieferadresse: { land: "DE" }, email: "j@example.com" };
const e1 = bestellungErklaeren(regelnT, { bestellung: b47485, kunde: { email: "j@example.com" } }, { testbetrieb: true, vorlagen: alleV, layouts });
ok(e1.layout === "Tickets – bezahlt", "#47485 (Kreditkarte, bezahlt): Layout „Tickets – bezahlt“ wie bei Altsystem: " + e1.layout);
ok(/Keine deiner Regeln erstellt hierfür eine echte Rechnung/.test(e1.text) && /Testrechnung/.test(e1.text), "#47485: keine echte Rechnung (wie Altsystem), aber Testrechnung im Testbetrieb");
ok(e1.zeilen.some((z) => z.greift && z.regel === "Tag Tickets") && e1.zeilen.some((z) => z.greift && z.regel === "Testrechnung für jede Bestellung"), "#47485: Tag Tickets (aus Artikel-Eigenschaft) und Testrechnung greifen");
const bVk = { nummer: "47482", zahlstatus: "pending", zahlarten: ["Überweisung"], positionen: [pos("Herbert Grönemeyer_Klam")], lieferadresse: { land: "AT" } };
const e2 = bestellungErklaeren(regelnT, { bestellung: bVk, kunde: { email: "k@example.com" } }, { testbetrieb: true, vorlagen: alleV, layouts });
ok(e2.layout === "Tickets – Vorkasse (7 Tage)" && /entsteht automatisch und geht sofort per E-Mail/.test(e2.text) && /Versand ist gesperrt/.test(e2.text), "Vorkasse: Layout Tickets Vorkasse, Rechnung + Mail, im Testbetrieb gesperrt: " + e2.text);
const bReise = { nummer: "9", zahlstatus: "pending", zahlarten: ["Überweisung"], positionen: [{ titel: "Reise Hamburg Musical", sku: "", merkmale: [] }], lieferadresse: { land: "NL" } };
const e3 = bestellungErklaeren(regelnT, { bestellung: bReise, kunde: {} }, { testbetrieb: true, vorlagen: alleV, layouts });
ok(e3.layout === "Reise – Vorkasse (§25 UStG)" && e3.sprache === "en", "Vorkasse Reise ins Ausland: Layout Reise Vorkasse, Englisch");

// --- Beim Start: Regeln automatisch, nur einmal; Testbetrieb an, bis er beendet wird ----------
const d0 = { layouts, mailTemplates: vorlagen, automatikRegeln: [], company: {} };
const d1 = automatikVorbereiten(d0, { neueId, testRegel: regelAusRezept("shopify-testrechnung") });
ok(d1.automatikRegeln.length === 20 && d1.automatikRegeln.some((x) => x.rezept === "shopify-testrechnung" && x.aktiv), "Start: 19 Regeln + Testrechnung für jede Bestellung automatisch angelegt");
ok(automatikVorbereiten(d1, { neueId, testRegel: regelAusRezept("shopify-testrechnung") }) === d1, "zweiter Start: nichts doppelt, keine Änderung");
ok(testbetriebAn({}) && testbetriebAn(undefined) && !testbetriebAn({ testbetrieb: false }), "Testbetrieb ist an, bis er ausdrücklich beendet wird");

// --- Schutz: Test und Entwürfe gehen nie raus -------------------------------------------------
ok(belegGesperrt({ test: true }) && belegGesperrt({ status: "entwurf" }) && belegGesperrt({ nummer: "TESTRECHNUNG-2026-1" }) && belegGesperrt({ titel: "Rechnungsentwurf" }) && !belegGesperrt({ nummer: "RE-2026-1", status: "festgeschrieben", titel: "Rechnung" }), "Schutz erkennt Test, Entwurf, TEST-Nummer und Titel");
ok(dateiGesperrt("Testrechnung TESTRECHNUNG-1.pdf") && dateiGesperrt("Entwurf.pdf") && !dateiGesperrt("Rechnung RE-2026-00001.pdf"), "Schutz erkennt Test-/Entwurfs-Dateien");
let gerufen = 0, mailFehler = "";
try { await sendeMail({ tenantId: "t", accessKey: "k" }, { to: "kunde@example.com", subject: "Mahnung", text: "x", art: "mahnung", doc: { test: true }, attachments: [] }, async () => { gerufen++; return { ok: true, json: async () => ({}) }; }); } catch (e) { mailFehler = e.message; }
ok(gerufen === 0 && /nie an Kunden/.test(mailFehler), "Schutz in der App: manueller Versand eines Testbelegs wird abgelehnt, bevor etwas rausgeht");

// Alte Feldnamen aus früheren Versionen werden umgestellt (keine doppelten Regeln, Platzhalter-Merker bleibt)
{
  const { altFelderUmstellen } = await import("../src/lib/kreislauf/standardRegeln.js");
  const K = ["bill", "bee"].join("");
  const alt = { automatikRegeln: [{ id: "tt-regel-126454", [K + "Id"]: 126454, name: "x" }], mailTemplates: [{ id: "v1", [K + "Platzhalter"]: true }, { id: "v2" }] };
  const neu = altFelderUmstellen(alt);
  ok(neu.automatikRegeln[0].standardId === 126454 && !((K + "Id") in neu.automatikRegeln[0]), "altes Regel-Feld umgestellt");
  ok(neu.mailTemplates[0].vorlagePlatzhalter === true && !((K + "Platzhalter") in neu.mailTemplates[0]) && neu.mailTemplates[1] === alt.mailTemplates[1], "altes Vorlagen-Feld umgestellt");
  ok(altFelderUmstellen(neu) === neu, "zweiter Durchlauf ändert nichts");
  const r = automatikVorbereiten({ ...alt, layouts });
  ok(r.automatikRegeln.filter((x) => x.standardId === 126454).length === 1, "vorhandene Regel wird nach der Umstellung nicht doppelt angelegt");
}
console.log(`\nStandardregeln: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
