// Export für den Steuerberater: CSV-Inhalte, Zeiträume, DATEV-Erlöse, ZIP.
import { writeFileSync } from "node:fs";
import { rechnungenCsv, bestellungenCsv, zahlungseingaengeCsv, erstattungenCsv, ueberweisungenCsv, eingangsrechnungenCsv, belegeCsv, datevErloeseCsv, zeitraumFuer, eur, deDatum, landAusTitel, liesmich } from "../src/lib/steuerexport/export.js";
import { zipBauen, crc32 } from "../src/lib/steuerexport/zip.js";
import { bestellungKurz } from "../src/lib/kreislauf/shopifyBeleg.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const zeilen = (csv) => csv.replace(/^﻿/, "").trim().split("\r\n");

// Grundlagen
ok(eur(123456) === "1234,56" && eur(-5) === "-0,05" && eur(0) === "0,00", "Betrag im deutschen Format");
ok(deDatum("2026-03-07T10:00:00Z") === "07.03.2026", "Datum TT.MM.JJJJ");
const q1 = zeitraumFuer("quartal", "2026-Q1");
ok(q1.von === "2026-01-01" && q1.bis === "2026-03-31", "Quartal 1");
ok(zeitraumFuer("monat", "2024-02").bis === "2024-02-29", "Februar im Schaltjahr");
ok(zeitraumFuer("jahr", "2026").bis === "2026-12-31", "Jahr");
ok(landAusTitel("1× Act_Mailand_(IT) – Tribüne") === "IT" && landAusTitel("1× Act_(VIP)") === "", "Land aus Artikeltitel");

// Rechnungen
const kunde = { firma: "Muster GmbH", nr: "K-1", ustId: "DE123", land: "DE" };
const summen = (n19, n7) => ({ nettoCent: n19 + n7, steuerCent: Math.round(n19 * 0.19) + Math.round(n7 * 0.07), bruttoCent: n19 + n7 + Math.round(n19 * 0.19) + Math.round(n7 * 0.07),
  steuern: [n19 && { code: "S", rate: 19, fall: "S19", basisCent: n19, steuerCent: Math.round(n19 * 0.19) }, n7 && { code: "S", rate: 7, fall: "S7", basisCent: n7, steuerCent: Math.round(n7 * 0.07) }].filter(Boolean) });
const docs = [
  { id: "r1", art: "rechnung", nummer: "RE-1", datum: "2026-03-02", lockedAt: 1, status: "bezahlt", kunde, summen: summen(10000, 5000), faelligAm: "2026-03-16", bestellung: { id: "900", nummer: "1001" } },
  { id: "g1", art: "gutschrift", nummer: "GS-1", datum: "2026-03-05", lockedAt: 1, status: "festgeschrieben", kunde, summen: summen(1000, 0) },
  { id: "s1", art: "storno", nummer: "ST-1", datum: "2026-03-06", lockedAt: 1, status: "festgeschrieben", kunde, summen: { ...summen(-2000, 0), steuern: [{ code: "S", rate: 19, fall: "S19", basisCent: -2000, steuerCent: -380 }], nettoCent: -2000, steuerCent: -380, bruttoCent: -2380 } },
  { id: "e1", art: "rechnung", nummer: "RE-2", datum: "2026-03-07", status: "entwurf", kunde, summen: summen(1, 0) },          // Entwurf: nicht dabei
  { id: "t1", art: "rechnung", nummer: "TEST-1", datum: "2026-03-07", lockedAt: 1, test: true, kunde, summen: summen(1, 0) },   // Test: nicht dabei
  { id: "a1", art: "angebot", nummer: "AN-1", datum: "2026-03-07", lockedAt: 1, kunde, summen: summen(1, 0) },                // Angebot: nicht dabei
  { id: "r0", art: "rechnung", nummer: "RE-0", datum: "2026-04-01", lockedAt: 1, kunde, summen: summen(1, 0) },               // anderer Monat
];
const tx = [{ id: "tx1", buchung: "2026-03-10", valuta: "2026-03-10", betragCent: 16850, gegenName: "Muster GmbH", gegenIban: "DE02", zweck: "RE-1" },
  { id: "tx2", buchung: "2026-03-11", betragCent: -500, zweck: "Abbuchung" }];
const matches = [{ transactionId: "tx1", zuordnungen: [{ postenId: "r1", nummer: "RE-1", betragCent: 16850 }] }];
const z = zeitraumFuer("monat", "2026-03");
const re = rechnungenCsv(docs, matches, tx, z);
const rz = zeilen(re.inhalt);
ok(re.inhalt.startsWith("﻿") && rz[0].startsWith("Datum;Nummer;Art;"), "Rechnungen: BOM + Kopfzeile");
ok(re.anzahl === 3, "Rechnungen: nur festgeschriebene echte Rechnung/Gutschrift/Storno im Monat (3)");
ok(rz[1] === "02.03.2026;RE-1;Rechnung;;Muster GmbH;K-1;DE123;Deutschland;100,00;19,00;50,00;3,50;0,00;0,00;0,00;;150,00;22,50;172,50;16.03.2026;bezahlt;10.03.2026;1001", "Rechnungen: Zeile mit Steuer je Satz, bezahlt am, Bestellnummer");
ok(rz[2].includes(";GS-1;Gutschrift;") && rz[2].includes(";-10,00;-1,90;") && rz[2].includes(";-11,90;"), "Gutschrift mit Minus");
ok(rz[3].includes(";ST-1;Stornorechnung;") && rz[3].includes(";-23,80;"), "Storno bleibt Minus (nicht doppelt gedreht)");
ok(rz[rz.length - 1].startsWith("Summe;") && rz[rz.length - 1].includes(";136,80;"), "Rechnungen: Brutto-Summe 172,50 − 11,90 − 23,80 = 136,80");

// Bestellungen
const best = [{ id: "900", nummer: "1001", erstelltAm: "2026-03-01T09:00:00Z", kunde: "Anna", summeCent: 17250, erstattetCent: 0, offenCent: 0, zahlarten: ["PayPal"], zahlstatus: "paid", versandstatus: "fulfilled", vorschau: ["2× Act_Wien_(AT) – Stehplatz"], kategorie: "Österreich" },
  { id: "901", nummer: "1002", erstelltAm: "2026-02-28T09:00:00Z", summeCent: 100 }];
const b = bestellungenCsv(best, docs, z);
const bz = zeilen(b.inhalt);
ok(b.anzahl === 1 && bz[1] === "01.03.2026;1001;Anna;;Österreich;Österreich;2× Act_Wien_(AT) – Stehplatz;172,50;0,00;0,00;EUR;PayPal;bezahlt;versendet;;RE-1", "Bestellungen: Zeile mit Kategorie, Land, Status deutsch und Rechnungsnummer");
const bk = zeilen(bestellungenCsv([{ id: "902", nummer: "1005", erstelltAm: "2026-03-02T09:00:00Z", kategorie: "Konzerte DE", land: "IT", summeCent: 100, vorschau: ["1× Act_Mailand_(IT)"] }], [], z).inhalt);
ok(bk[0].includes(";Kategorie;Land;") && bk[1].includes(";Konzerte DE;Italien;"), "Bestellungen: Kategorie-Spalte (Konzert/Sport/Reise) und Land vom Hub");

// Zahlungseingänge
const zi = zeilen(zahlungseingaengeCsv(tx, matches, z).inhalt);
ok(zi.length === 4 && zi[1] === "10.03.2026;10.03.2026;168,50;EUR;Muster GmbH;DE02;RE-1;RE-1", "Zahlungseingänge: nur Eingänge, mit Zuordnung");

// Erstattungen
const feed = { refunds: [{ date: "2026-03-04T10:00:00Z", orderNumber: "1001", customer: "Anna", event: "Act Wien", category: "Österreich", country: "AT", amountCents: 5000, paidCents: 17250, paymentMethod: "PayPal" }],
  cancellations: [{ date: "2026-03-03T10:00:00Z", orderNumber: "1001", amountCents: 17250 }, { date: "2026-03-05T10:00:00Z", orderNumber: "1003", amountCents: 900, category: "Sport DE" }],
  appRefunds: [{ date: "2026-03-08", orderNumber: "1004", amountCents: 700, note: "Ausfall" }] };
const er = erstattungenCsv(feed, z);
const ez = zeilen(er.inhalt);
ok(er.anzahl === 3, "Erstattungen: Storno + Erstattung derselben Bestellung nur einmal");
ok(ez[1].startsWith("Storniert & erstattet;Act Wien;04.03.2026;Anna;1001;Österreich;Österreich;PayPal;"), "Erstattungen: Land aus Ländercode");
ok(ez[ez.length - 1] === "Summe;;;;;;;;;;66,00;", "Erstattungen: Summe 50 + 9 + 7");

// Überweisungen
const batches = [{ kind: "erstattung", execDate: "2026-03-09", accountLabel: "Hauptkonto", payments: [{ name: "Anna", iban: "DE1", amountCents: 5000, purpose: "Erstattung 1001" }] },
  { kind: "lohn", execDate: "2026-03-28", payments: [{ name: "Max", iban: "DE2", amountCents: 250000, purpose: "Lohn" }] }];
ok(ueberweisungenCsv(batches, z).anzahl === 1, "Überweisungen: Löhne standardmäßig nicht dabei");
ok(ueberweisungenCsv(batches, z, { mitLohn: true }).anzahl === 2, "Überweisungen: Löhne nur auf Wunsch");

// Eingangsrechnungen + Belege
const ein = zeilen(eingangsrechnungenCsv([{ createdAt: "2026-03-02", creditorName: "Lieferant AG", invoiceNumber: "L-9", amount: "119.00", status: "bezahlt", bankConfirmedAt: "2026-03-12" }, { createdAt: "2026-04-02", amount: "1" }], z).inhalt);
ok(ein[1] === "02.03.2026;Lieferant AG;L-9;119,00;;;bezahlt;12.03.2026;", "Eingangsrechnungen: Zeile");
const bel = belegeCsv({ a: { date: "2026-03-03", from: "shop@x.de", subject: "Bestellung; 5", files: [{ name: "a.pdf" }], hash: "abc", archivedAt: "2026-03-03T10:00:00Z" } }, z);
ok(zeilen(bel.inhalt)[1] === '03.03.2026;shop@x.de;"Bestellung; 5";a.pdf;abc;03.03.2026', "Belege: Semikolon im Text wird sauber eingeschlossen");

// DATEV-Erlöse
const dv = datevErloeseCsv(docs, z, { berater: "1001", mandant: "200" }, new Date("2026-04-01T10:00:00").getTime());
const dz = zeilen(dv.inhalt);
ok(dz[0].startsWith("EXTF;700;21;\"Buchungsstapel\";13;") && dz[0].includes(";1001;200;20260101;4;20260301;20260331;"), "DATEV: Kopf mit Berater, Mandant, Zeitraum");
ok(dv.anzahl === 4, "DATEV: eine Buchung je Beleg und Steuersatz (2 + 1 + 1)");
ok(dz[2] === '119,00;S;EUR;;;;10000;8400;;0203;"RE-1";;;"Rechnung Muster GmbH"', "DATEV: Rechnung 19 % auf 8400, Soll");
ok(dz[3].startsWith("53,50;S;EUR;;;;10000;8300;"), "DATEV: Rechnung 7 % auf 8300");
ok(dz[4].startsWith("11,90;H;") && dz[5].startsWith("23,80;H;"), "DATEV: Gutschrift und Storno im Haben");

const bh = zeilen(bestellungenCsv([{ id: "903", nummer: "1006", erstelltAm: "2025-01-02T09:00:00Z", summeCent: 100 }], [], {}, { 903: { rechnung: { nummer: "RE-77" } } }).inhalt);
ok(bh.length === 4 && bh[1].endsWith(";RE-77"), "Bestellungen-Knopf: ohne Zeitraum alle, Rechnungsnummer vom Hub");

// Kategorie und Land in der Bestellliste (gleiche Logik wie die Monats-Mail)
const TAGS = { sportDe: ["Sport"], konzertDe: ["Konzert"], reisen: ["Reise"], at: [] };
const knoten = (title, tags = [], productType = "") => ({ id: "gid://shopify/Order/1", name: "#1", tags, lineItems: { edges: [{ node: { title, quantity: 1, product: { productType, tags: [] } } }] } });
const k1 = bestellungKurz(knoten("Maffay_Leipzig_Fr. 30.04.2027_Tour_(DE) - Sitzplatz", ["Konzert"]), { tagCfg: TAGS });
ok(k1.kategorie === "Konzerte DE" && k1.land === "DE", "Liste: Konzert-Tag -> Konzerte DE, Land DE");
ok(bestellungKurz(knoten("Act_Wien_(AT) – Stehplatz", ["Sport"]), { tagCfg: TAGS }).kategorie === "Österreich", "Liste: (AT) -> Österreich");
ok(bestellungKurz(knoten("Rundreise Toskana_(IT)", [], "Reisen"), { tagCfg: TAGS }).kategorie === "Reisen", "Liste: Produkttyp Reisen -> Reisen");
ok(bestellungKurz(knoten("Act_Mailand_(IT)", ["Sport"]), { tagCfg: TAGS }).land === "IT", "Liste: Land IT aus Titel");

// ZIP
ok(crc32(new TextEncoder().encode("123456789")) === 0xCBF43926, "CRC32 Prüfwert");
const zip = zipBauen([{ name: "Rechnungen_Gutschriften.csv", inhalt: re.inhalt }, { name: "PDF/Rechnung RE-1.pdf", inhalt: new Uint8Array([37, 80, 68, 70]) }, { name: "LIESMICH.txt", inhalt: liesmich({ firma: "Muster", zeitraum: z, dateien: [re] }) }]);
ok(zip[0] === 0x50 && zip[1] === 0x4B, "ZIP: Signatur");
writeFileSync("/tmp/steuerexport-test.zip", zip);

console.log(`\nSteuerberater-Export: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
