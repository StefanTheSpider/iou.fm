import { buildAccountantCsv, buildFulfillmentsCsv, entriesForMonth, combinedEntries, prevMonthKey, thisMonthKey, isLastDayOfMonth } from "../accountant.mjs";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };

const feed = {
  cancellations: [
    { date: "2026-05-03T10:00:00Z", event: "BTS München", customer: "Max", orderNumber: "1001", category: "Konzerte DE", amountCents: 12900 }, // nur Storno
    { date: "2026-05-10T10:00:00Z", event: "Lady Gaga", customer: "Eva", orderNumber: "1005", category: "Konzerte DE", amountCents: 20000 },   // Storno + Refund
  ],
  refunds: [
    { date: "2026-05-20T09:00:00Z", event: "Sportevent Wien", customer: "Ali", orderNumber: "1003", category: "Österreich", amountCents: 7400, paidCents: 7400 }, // nur Refund
    { date: "2026-05-11T09:00:00Z", event: "Lady Gaga", customer: "Eva", orderNumber: "1005", category: "Konzerte DE", amountCents: 20000, paidCents: 20000 },    // Refund zu 1005
    { date: "2026-06-01T09:00:00Z", event: "X", customer: "Z", orderNumber: "1009", category: "X", amountCents: 5000, paidCents: 5000 },
  ],
};

// Dedup: 1005 nur EINE Zeile, markiert "Storniert & erstattet"
const comb = combinedEntries(feed);
const r1005 = comb.filter((r) => r.orderNumber === "1005");
ok(r1005.length === 1, "1005 nur eine Zeile (keine Doppelzählung)");
ok(r1005[0].art === "Storniert & erstattet", "1005 als 'Storniert & erstattet'");
ok(comb.find((r) => r.orderNumber === "1001").art === "Stornierung", "1001 reines Storno");
ok(comb.find((r) => r.orderNumber === "1003").art === "Erstattung", "1003 reine Erstattung");

const may = entriesForMonth(feed, "2026-05");
ok(may.length === 3, "Mai: 3 Zeilen (1001, 1003, 1005) – nicht 4");

const csv = buildAccountantCsv(feed, "2026-05");
ok(csv.charCodeAt(0) === 0xFEFF, "CSV: UTF-8-BOM für korrekte Umlaute in Excel");
const head = csv.replace(/^﻿/, "").split("\r\n")[0];
ok(head === "Art;Veranstaltung;Datum;Kunde;Bestellnummer;Kategorie;Land;Erstattungsart;Zahlungsmethode;Verwendungszweck;Urspr. gezahlt (EUR);Erstattet/Storniert (EUR);Kommentar", "CSV: Kopfzeile mit Erstattungsart- + Kommentar-Spalte");
ok(csv.includes("Storniert & erstattet;Lady Gaga;11.05.2026;Eva;1005;Konzerte DE;Deutschland;Voller Betrag;;Erstattung 1005 Lady Gaga;200,00;200,00;"), "CSV: 1005 eine Zeile, Erstattungsart (Voller Betrag), 200,00");
ok(comb.find((r) => r.orderNumber === "1001").purpose === "Stornierung 1001 BTS München", "Verwendungszweck auch bei reinem Storno gefüllt");
ok(/Summe;;;;;;;;;;;403,00/.test(csv), "CSV: Summe 129 + 74 + 200 = 403,00 (keine Doppelzählung)");
ok(!/Summe Deutschland|Gesamtsumme/.test(csv), "CSV: keine Länderblöcke, Reihenfolge und Summe wie bisher");
ok(/;1003;Österreich;Österreich;/.test(csv), "CSV: Land Österreich (aus Kategorie)");
// Land aus dem Feed-Eintrag (Ländercode im Titel) schlägt die Kategorie
const csvLand = buildAccountantCsv({ refunds: [
  { date: "2026-05-02T09:00:00Z", orderNumber: "4001", category: "Reisen", country: "AT", amountCents: 1000, paidCents: 1000 },
  { date: "2026-05-03T09:00:00Z", orderNumber: "4002", category: "Sport DE", country: "DE", amountCents: 2000, paidCents: 2000 },
] }, "2026-05", [{ orderNumber: "4001", date: "2026-05-04", amountCents: 500, paidCents: 1000 }]);
ok(/;4001;Reisen;Österreich;/.test(csvLand), "CSV: Reise mit (AT) im Titel -> Land Österreich");
ok(/Erstattung \(App\/SEPA\);;04\.05\.2026;;4001;;Österreich;/.test(csvLand), "CSV: App-Erstattung erbt Land der Bestellung aus dem Feed");

// Alle Länder ausgeschrieben, Reihenfolge bleibt nach Datum
const csvAlle = buildAccountantCsv({ refunds: [
  { date: "2026-05-01T09:00:00Z", orderNumber: "5001", country: "NL", amountCents: 100 },
  { date: "2026-05-02T09:00:00Z", orderNumber: "5002", country: "IT", amountCents: 200 },
  { date: "2026-05-03T09:00:00Z", orderNumber: "5003", country: "AT", amountCents: 300 },
] }, "2026-05");
ok(/;5002;;Italien;/.test(csvAlle) && /;5001;;Niederlande;/.test(csvAlle), "CSV: Land ausgeschrieben (Italien, Niederlande)");
ok(csvAlle.indexOf(";5001;") < csvAlle.indexOf(";5002;") && csvAlle.indexOf(";5002;") < csvAlle.indexOf(";5003;"), "CSV: Reihenfolge nach Datum wie bisher");

// App-/SEPA-Erstattung mit Verwendungszweck + urspr. Betrag + Erstattungsart + internem Kommentar
const app = [{ orderNumber: "29985", customer: "Melissa", event: "BTS", amountCents: 14990, paidCents: 149900, purpose: "Erstattung 29985 BTS", date: "2026-05-15", category: "", note: "Konzert abgesagt", refundMode: "fixed" }];
const csvApp = buildAccountantCsv(feed, "2026-05", app);
ok(csvApp.includes("Erstattung (App/SEPA);BTS;15.05.2026;Melissa;29985;;Deutschland;Fester Betrag;;Erstattung 29985 BTS;1499,00;149,90;Konzert abgesagt"), "CSV: App-Erstattung mit Erstattungsart (Fester Betrag) + Kommentar");

// Zahlungsmethode fließt in die CSV.
const csvPay = buildAccountantCsv({ refunds: [{ date: "2026-05-22T09:00:00Z", event: "E", customer: "C", orderNumber: "2001", category: "X", amountCents: 5000, paidCents: 8000, paymentMethod: "PayPal" }] }, "2026-05");
ok(csvPay.includes(";PayPal;"), "CSV: Zahlungsmethode (PayPal) in der Zeile");

// Versand-Archiv-CSV: nur Bestellungen des Monats (nach Versanddatum), leer -> ""
const vfeed = { fulfillments: [
  { date: "2026-06-05T08:00:00Z", customer: "Anna", orderNumber: "3001", amountCents: 79800, paymentMethod: "PayPal", event: "Metallica Berlin", eventDate: "2026-08-01", category: "Konzerte DE" },
  { date: "2026-05-30T08:00:00Z", customer: "Ben", orderNumber: "3002", amountCents: 12000, paymentMethod: "Kreditkarte", event: "BTS", eventDate: "2026-07-11", category: "Konzerte DE" },
] };
const vcsv = buildFulfillmentsCsv(vfeed, "2026-06");
ok(vcsv.charCodeAt(0) === 0xFEFF, "Versand-CSV: UTF-8-BOM");
const vhead = vcsv.replace(/^﻿/, "").split("\r\n")[0];
ok(vhead === "Kunde;Bestellnummer;Betrag (EUR);Zahlungsmethode;Veranstaltung;Veranstaltungsdatum;Ausführungsdatum;Kategorie;Land", "Versand-CSV: Kopfzeile");
ok(vcsv.includes("Anna;3001;798,00;PayPal;Metallica Berlin;01.08.2026;05.06.2026;Konzerte DE;Deutschland"), "Versand-CSV: Juni-Zeile korrekt");
ok(!vcsv.includes("3002"), "Versand-CSV: Mai-Bestellung nicht im Juni");
ok(buildFulfillmentsCsv({ fulfillments: [] }, "2026-06") === "", "Versand-CSV: leer wenn keine (nicht senden)");

// Monats-Helfer
ok(prevMonthKey(new Date("2026-01-15")) === "2025-12", "prevMonthKey Jahreswechsel");
ok(thisMonthKey(new Date("2026-06-10")) === "2026-06", "thisMonthKey");
ok(isLastDayOfMonth(new Date("2026-06-30T12:00:00")) === true, "letzter Tag 30.06");
ok(isLastDayOfMonth(new Date("2026-02-28T12:00:00")) === true, "letzter Tag 28.02 (kein Schaltjahr)");
ok(isLastDayOfMonth(new Date("2026-06-29T12:00:00")) === false, "29.06 nicht letzter Tag");

console.log(`\nBuchhalter-Versand-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
