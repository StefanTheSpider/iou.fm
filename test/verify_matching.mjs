// camt-Buchungen vollständig lesen + automatischer Zahlungsabgleich (Billbee-Prinzip).
import { readFileSync } from "node:fs";
import { parseCamtEntries, parseCamtBalance } from "../src/lib/ebics/camt.js";
import { matchAll, matchTransaction, postenAusBelegen, statusNachZahlung, nameAehnlich, nummerImZweck, AUTO } from "../src/lib/matching.js";
import { aendern } from "../src/lib/kreislauf/documents.js";
import * as fx from "./fixtures/kreislauf/belege.mjs";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const xml = readFileSync(new URL("./fixtures/kreislauf/camt053.xml", import.meta.url), "utf8");
const tx = await parseCamtEntries(xml);
ok(tx.length === 8, `8 Einzelumsätze (Sammelbuchung aufgelöst), gelesen: ${tx.length}`);
ok(parseCamtBalance(xml).signed === 5000, "Saldo weiterhin lesbar");
const t1 = tx[0];
ok(t1.betragCent === 108934 && t1.buchung === "2026-12-03" && t1.valuta === "2026-12-03" && t1.gegenName === "Kunde AG" && t1.gegenIban === "DE89370400440532013000" && t1.e2eId === "" && t1.zweck.includes("RE 2026 00042"), "Felder: Betrag, Datum, Gegenpartei, IBAN, Zweck, NOTPROVIDED → leer");
const deb = tx.filter((x) => x.betragCent < 0);
ok(deb.length === 3 && deb[0].betragCent === -100000 && deb[1].betragCent === -25000 && deb[0].e2eId === "IOU-E2E-LIEF1" && deb[0].gegenName === "Fliesen Großhandel KG", "Ausgänge mit Soll-Vorzeichen, Sammelbuchung je Teilbetrag");
ok(deb[2].mandatsRef === "MANDAT-7", "Mandatsreferenz");
ok(tx[7].status === "PDNG", "vorgemerkte Buchung erkannt");
const again = await parseCamtEntries(xml);
ok(again.every((x, i) => x.id === tx[i].id) && new Set(tx.map((x) => x.id)).size === tx.length, "stabile, eindeutige IDs (kein Doppelimport)");

// Offene Posten
const re42 = fx.rechnung();                                      // 1.089,34 €
const re50 = fx.rechnung({ id: "d50", nummer: "RE-2026-00050", datum: "2026-12-01" }); // 1.089,34 €, 2 % Skonto 7 Tage
const re51 = fx.rechnung({ id: "d51", nummer: "RE-2026-00051", kunde: { ...fx.kundeB2B, firma: "", vorname: "Erika", nachname: "Beispiel" } });
const hv = { ...fx.kundeB2B, firma: "Hausverwaltung Nord GmbH", iban: "DE75512108001245126199" };
const mk = (id, nr, cent) => ({ ...fx.rechnung({ id, nummer: nr, kunde: hv, kundeId: "hv", rabattProzent: 0, skonto: null, positionen: [{ id: "x", bezeichnung: "Hausmeister", menge: 1, einheit: "LS", einzelpreisCent: cent, steuerfall: "S19" }] }) });
const h1 = mk("h1", "RE-2026-00060", 20000), h2 = mk("h2", "RE-2026-00061", 40000), h3 = mk("h3", "RE-2026-00062", 30000);
const posten = [...postenAusBelegen([re42, re50, re51, h1, h2, h3]),
  { id: "k1", art: "kreditor", nummer: "4711", offenCent: 100000, name: "Fliesen Großhandel KG", e2eIds: ["IOU-E2E-LIEF1"] },
  { id: "k2", art: "kreditor", nummer: "0815", offenCent: 25000, name: "Werkzeug Müller", e2eIds: ["IOU-E2E-LIEF2"] }];
ok(posten.find((p) => p.id === "d50").skonto.cent === 2179 && posten.find((p) => p.id === "d50").skonto.bis === "2026-12-08", "Skonto-Betrag und -Frist am offenen Posten");

const r = matchAll(tx, posten);
const by = (txId) => [...r.auto, ...r.vorschlaege].find((m) => m.transactionId === txId);
ok(by(tx[0].id)?.zuordnungen[0].postenId === "doc-1" && by(tx[0].id).score >= AUTO, "Nummer (mit Leerzeichen) + Betrag → automatisch");
ok(by(tx[1].id)?.art === "skonto" && by(tx[1].id).score >= AUTO, "Skontozahlung in der Frist → automatisch");
ok(by(tx[2].id)?.art === "teil" && by(tx[2].id).score < AUTO, "Teilzahlung → nur Vorschlag");
const sammel = by(tx[3].id);
ok(sammel?.art === "sammel" && sammel.zuordnungen.map((z) => z.postenId).sort().join() === "h1,h2", "Sammelzahlung: 238 € + 476 € = 714 € desselben Kunden erkannt");
ok(by(deb[0].id)?.score === 1 && by(deb[0].id).zuordnungen[0].postenId === "k1" && by(deb[1].id)?.zuordnungen[0].postenId === "k2", "Ausgänge per EndToEndId → Eingangsrechnungen bezahlt");
ok(r.offen.some((o) => o.transactionId === deb[2].id), "unbekannte Lastschrift landet in „manuell zuordnen“");
ok(!r.auto.concat(r.vorschlaege).some((m) => m.transactionId === tx[7].id), "vorgemerkte Buchung wird nicht zugeordnet");

// Bereits zugeordnet → nicht erneut
const r2 = matchAll(tx, posten, { matches: r.auto });
ok(!r2.auto.length, "zweiter Lauf ordnet nichts doppelt zu");

// Mehrdeutig: zwei offene Posten mit gleichem Betrag, ohne Nummer/IBAN
const amb = matchTransaction({ id: "x", betragCent: 5000, zweck: "Danke", gegenName: "Unbekannt" }, [
  { id: "a", art: "debitor", nummer: "RE-1", offenCent: 5000, name: "A" }, { id: "b", art: "debitor", nummer: "RE-2", offenCent: 5000, name: "B" }]);
ok(!amb || amb.score < 0.6, "gleicher Betrag mehrfach → keine Automatik");
// Skonto nach Fristablauf → Vorschlag
const late = matchTransaction({ id: "y", betragCent: 106755, buchung: "2026-12-20", zweck: "RE-2026-00050" }, posten);
ok(late.art === "skonto" && late.score < AUTO, "Skonto nach Fristablauf → nur Vorschlag");
// Überzahlung
const ueber = matchTransaction({ id: "z", betragCent: 110000, zweck: "RE-2026-00042" }, posten);
ok(ueber.art === "ueber", "Überzahlung erkannt");

// Status des Belegs
ok(statusNachZahlung(re42, r.auto) === "bezahlt", "voll bezahlt → bezahlt");
ok(statusNachZahlung(re50, r.auto) === "bezahlt", "mit Skonto bezahlt → bezahlt");
ok(statusNachZahlung(re51, [{ zuordnungen: [{ postenId: "d51", betragCent: 30000 }] }]) === "teilbezahlt", "Teilzahlung → teilbezahlt");
ok(aendern(re42, { status: "bezahlt", zahlungen: [{ id: r.auto[0].id }] }).status === "bezahlt", "festgeschriebener Beleg nimmt Zahlstatus an");

ok(nameAehnlich("Kunde AG", "KUNDE A.G.") >= 0.5 && nummerImZweck("RE-2026-00042", "re2026 00042") && !nummerImZweck("RE-1", "RE-12"), "Hilfsfunktionen Name/Nummer");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
