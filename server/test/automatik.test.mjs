// Automatik auf dem Hub: SMTP-Client, Regel-Ausführung (Shopify-Bestellung → Rechnung → Mail),
// Doppelschutz, Gutschrift, Warten, Freigabe, Test-E-Mail, Webhook-Signatur.
import net from "node:net";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

// --- Fake-SMTP-Server ---------------------------------------------------------------
const smtpPost = [];
const fakeSmtp = net.createServer((sock) => {
  const sitzung = { befehle: [], daten: "" };
  let imData = false, puffer = "";
  sock.write("220 fake ESMTP\r\n");
  sock.on("data", (d) => {
    puffer += d.toString("utf8");
    while (true) {
      if (imData) {
        const i = puffer.indexOf("\r\n.\r\n");
        if (i < 0) return;
        sitzung.daten = puffer.slice(0, i); puffer = puffer.slice(i + 5); imData = false;
        smtpPost.push(sitzung); sock.write("250 OK queued\r\n"); continue;
      }
      const i = puffer.indexOf("\r\n"); if (i < 0) return;
      const z = puffer.slice(0, i); puffer = puffer.slice(i + 2);
      sitzung.befehle.push(z);
      if (/^EHLO/i.test(z)) sock.write("250-fake\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10000000\r\n");
      else if (/^AUTH PLAIN/i.test(z)) sock.write(Buffer.from(z.slice(11), "base64").toString().endsWith("\0richtig") ? "235 ok\r\n" : "535 5.7.8 Authentication failed\r\n");
      else if (/^MAIL FROM|^RCPT TO/i.test(z)) sock.write("250 ok\r\n");
      else if (/^DATA/i.test(z)) { imData = true; sock.write("354 go\r\n"); }
      else if (/^QUIT/i.test(z)) { sock.write("221 bye\r\n"); sock.end(); }
      else sock.write("500 ?\r\n");
    }
  });
});
await new Promise((r) => fakeSmtp.listen(4625, "127.0.0.1", r));
const konto = { email: "rechnung@falcon.example", passwort: "richtig", host: "127.0.0.1", port: 4625, sicherheit: "keine", name: "Falcon Merch" };

const { sendeSmtp, pruefeSmtp } = await import("../smtp.mjs");
await sendeSmtp(konto, { an: ["kundin@example.com"], bcc: ["archiv@falcon.example"], betreff: "Ihre Rechnung Nr. 1 – Größe", text: "Hallo\n.Punkt am Zeilenanfang", anhaenge: [{ dateiname: "Rechnung RE-1.pdf", bytes: Buffer.from("%PDF-1.7 test") }] }, { unsicherFuerTests: true });
const m0 = smtpPost.at(-1);
ok(m0.befehle.includes("MAIL FROM:<rechnung@falcon.example>"), "Umschlag-Absender ist die Postfach-Adresse (wichtig für DATEV)");
ok(m0.befehle.includes("RCPT TO:<kundin@example.com>") && m0.befehle.includes("RCPT TO:<archiv@falcon.example>"), "Empfänger und Blindkopie im Umschlag");
ok(!/archiv@falcon/.test(m0.daten.split("\r\n\r\n")[0]), "Blindkopie steht nicht im Mail-Kopf");
ok(/Subject: =\?UTF-8\?B\?/.test(m0.daten) && /filename="Rechnung RE-1.pdf"/.test(m0.daten), "Betreff UTF-8-kodiert, PDF als Anhang");
ok(/\r\n\.\./.test(m0.daten) || !/\r\n\.Punkt/.test(m0.daten), "Punkt am Zeilenanfang wird verdoppelt (Dot-Stuffing)");
let e1 = null; try { await pruefeSmtp({ ...konto, passwort: "falsch" }, { unsicherFuerTests: true }); } catch (e) { e1 = e; }
ok(e1?.art === "anmeldung", "falsches Passwort → Fehlerart „anmeldung“");
let e2 = null; try { await pruefeSmtp(konto); } catch (e) { e2 = e; }
ok(e2?.art === "eingabe", "unverschlüsselte Verbindung wird im Normalbetrieb abgelehnt");
let e3 = null; try { await pruefeSmtp({ ...konto, port: 4999, sicherheit: "ssl" }, { timeoutMs: 3000 }); } catch (e) { e3 = e; }
ok(e3?.art === "verbindung", "nicht erreichbarer Server → „verbindung“ (z. B. Railway ohne Pro-Plan)");

// --- Regel-Ausführung ohne HTTP -----------------------------------------------------
const { verarbeite, neueEreignisse, takt } = await import("../automatik.mjs");
const { regelAusRezept, STANDARD_VORLAGEN } = await import("../../src/lib/kreislauf/regeln.js");
const { beispielBestellung } = await import("../../src/lib/kreislauf/shopifyBeleg.js");
const firma = { name: "Falcon Merch GmbH", strasse: "Hafenstr. 1", plz: "20457", ort: "Hamburg", land: "DE", ustId: "DE123456789", telefon: "040 1", email: "info@falcon.example", bank: { iban: "DE02120300000000202051" } };
const an = (id, extra = {}) => ({ ...regelAusRezept(id), aktiv: true, ...extra });
const regeln = [an("shopify-rechnung-sofort"), an("erstattung-gutschrift"), { ...an("kopie-buchhaltung"), schritte: [{ typ: "mail.adresse", vorlageId: "v-buchhaltung", an: "belege@datev.example" }] }];
const st = { v: 1, aktiv: true, paket: { firma, regeln, vorlagen: [], kunden: [], mailKonto: konto, numberSeries: [] }, protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
let zaehler = 0; const mails = [];
const deps = { jetzt: new Date("2026-11-30T12:00:00Z"), naechsteNummer: async () => ++zaehler, renderPdf: async () => new Uint8Array(Buffer.from("%PDF-1.7 fake")), sendeMail: async (k, n) => { mails.push(n); return { weg: "smtp" }; } };
const b = beispielBestellung();
for (const ev of neueEreignisse(st, b)) await verarbeite(st, ev, b, deps);
const re = st.belege[b.id]?.rechnung;
ok(re?.nummer === "RE-2026-00001" && re.status === "festgeschrieben", "neue Bestellung → Rechnung RE-2026-00001 festgeschrieben");
ok(mails[0]?.an[0] === "kundin@example.com" && /RE-2026-00001\.pdf$/.test(mails[0].anhaenge[0]?.dateiname || ""), "Rechnung per Mail mit PDF an die Kundin: " + mails[0]?.anhaenge[0]?.dateiname);
ok(mails[0].betreff === "Ihre Rechnung RE-2026-00001 zu Bestellung 1001", "Betreff mit Platzhaltern: " + mails[0].betreff);
ok(mails[1]?.an[0] === "belege@datev.example", "Folge-Regel „Rechnung erstellt“: Kopie an die Buchhaltung");
ok(st.eingang.some((e) => e.art === "beleg" && e.pdf) && st.eingang.some((e) => e.art === "kunde"), "Beleg (mit PDF) und neuer Kunde liegen zum Übernehmen bereit");
const vorher = mails.length;
for (const ev of neueEreignisse(st, b)) await verarbeite(st, ev, b, deps);
await verarbeite(st, { typ: "bestellung.neu" }, b, deps);
ok(mails.length === vorher && zaehler === 1, "Webhook doppelt → keine zweite Rechnung, keine zweite Mail");
// Erstattung → Gutschrift
const b2 = { ...b, zahlstatus: "partially_refunded", erstattungen: [{ id: "r1", am: "2026-12-01", summeCent: 2495, positionen: [{ positionId: "1", menge: 1, nettoCent: 2097, steuerCent: 398 }] }] };
for (const ev of neueEreignisse(st, b2)) await verarbeite(st, ev, b2, deps);
ok(st.belege[b.id].gutschriften[0]?.nummer === "GS-2026-0002" && mails.at(-1).betreff.startsWith("Ihre Gutschrift GS-2026-0002"), "Erstattung → Gutschrift GS-2026-0002 per Mail");
ok(st.protokoll.every((p) => !/kundin@|Muster/.test(JSON.stringify(p.objekt))), "Protokoll-Objekte ohne Kundendaten");
// Fehler beim Versand → Protokoll „fehler“, Folge-Schritte nicht
const st2 = JSON.parse(JSON.stringify({ ...st, belege: {}, erledigt: {}, gesehen: {}, eingang: [], protokoll: [] }));
await verarbeite(st2, { typ: "bestellung.neu" }, { ...b, id: "999", nummer: "1999" }, { ...deps, sendeMail: async () => { throw new Error("Anmeldung am Postfach fehlgeschlagen."); } });
ok(st2.protokoll.some((p) => p.ergebnis === "fehler" && /Anmeldung/.test(p.text)), "Versandfehler landet verständlich im Protokoll");
// Warten
const st3 = { ...JSON.parse(JSON.stringify(st2)), paket: { ...st.paket, regeln: [{ id: "w", name: "Danke", aktiv: true, ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [] }, schritte: [{ typ: "warten", tage: 3 }, { typ: "tag.hinzu", tag: "nachgefasst" }] }] }, warteschlange: [], erledigt: {}, protokoll: [] };
await verarbeite(st3, { typ: "bestellung.neu" }, b, deps);
ok(st3.warteschlange.length === 1 && st3.warteschlange[0].faelligAm.startsWith("2026-12-03"), "Warten: Schritt für in 3 Tagen eingeplant");
await takt(st3, { ...deps, jetzt: new Date("2026-12-02T12:00:00Z") }, { holeBestellung: async () => b });
ok(!(st3.markierungen[b.id] || []).length, "vor Ablauf passiert nichts");
await takt(st3, { ...deps, jetzt: new Date("2026-12-04T12:00:00Z") }, { holeBestellung: async () => b });
ok((st3.markierungen[b.id] || []).includes("nachgefasst") && !st3.warteschlange.length, "nach Ablauf: Tag gesetzt, Warteschlange leer");

// --- Mahnung auf dem Server ------------------------------------------------------
{
  const { rechnungFuer, zahlstandFrisch, ueberfaelligePruefen, webhookErlaubt } = await import("../automatik.mjs");
  const reDoc = st.belege[b.id].rechnung;
  // Rechnung von vor 40 Tagen, 14 Tage Ziel → seit 26 Tagen fällig; App meldet 57,47 € offen.
  const alt = { ...reDoc, id: "re-alt", nummer: "RE-2026-00077", datum: "2026-10-21", zahlungszielTage: 14, kunde: { ...reDoc.kunde, email: "kundin@example.com" }, mahnungen: [], bestellung: null };
  const stM = { ...JSON.parse(JSON.stringify(st)), paket: { ...st.paket, regeln: [an("zahlungserinnerung", { tage: undefined })] }, protokoll: [], erledigt: {}, warteschlange: [], eingang: [], mahnungen: {}, posten: null };
  stM.paket.regeln[0].ausloeser = { typ: "rechnung.ueberfaellig", tage: 20 };
  const mm = []; const dM = { ...deps, jetzt: new Date("2026-11-30T10:00:00Z"), sendeMail: async (k, n) => { mm.push(n); return { weg: "smtp" }; } };
  stM.posten = { stand: "2026-11-15T10:00:00Z", liste: [{ doc: alt, offenCent: 5747, faellig: "2026-11-04" }] };
  ok(!zahlstandFrisch(stM, dM.jetzt), "Zahlungsstand von vor 15 Tagen gilt als veraltet");
  await ueberfaelligePruefen(stM, dM);
  ok(!mm.length && stM.warteschlange.length === 1 && stM.protokoll.some((p) => p.ergebnis === "hinweis" && /älter als 3 Tage/.test(p.text)), "veralteter Zahlungsstand → keine Mahnung, Hinweis und neuer Versuch morgen");
  await ueberfaelligePruefen(stM, dM);
  ok(stM.warteschlange.length === 1, "kein doppelter Start, solange ein Versuch wartet");
  stM.posten.stand = "2026-11-30T08:00:00Z";
  await takt(stM, { ...dM, jetzt: new Date("2026-12-01T10:00:00Z") });
  ok(mm.length === 1 && /^Zahlungserinnerung zu Rechnung RE-2026-00077/.test(mm[0].betreff) && /\.pdf$/.test(mm[0].anhaenge[0].dateiname), "frischer Zahlungsstand → Zahlungserinnerung mit PDF: " + mm[0]?.betreff);
  ok(stM.eingang.some((e) => e.art === "mahnung" && e.docId === "re-alt" && e.pdf), "Mahnung liegt zum Übernehmen in der App bereit");
  ok(rechnungFuer(stM, "re-alt").mahnungen.length === 1, "Hub merkt sich die gesendete Stufe");
  ok(stM.warteschlange.length === 1 && stM.warteschlange[0].faelligAm.startsWith("2026-12-15"), "zweite Stufe in 14 Tagen eingeplant");
  // bezahlt laut App (nicht mehr in der Liste) → zweite Stufe entfällt
  stM.posten = { stand: "2026-12-15T07:00:00Z", liste: [] };
  await takt(stM, { ...dM, jetzt: new Date("2026-12-15T10:00:00Z") });
  ok(mm.length === 1 && stM.protokoll.some((p) => /trifft nicht zu/.test(p.text || "")), "inzwischen bezahlt → keine 1. Mahnung");
  // noch offen → 1. Mahnung
  const stM2 = JSON.parse(JSON.stringify(stM)); stM2.protokoll = [];
  stM2.posten = { stand: "2026-12-15T07:00:00Z", liste: [{ doc: alt, offenCent: 5747, faellig: "2026-11-04" }] };
  stM2.warteschlange = [{ regelId: stM.paket.regeln[0].id, objektId: "re-alt", rechnungId: "re-alt", bestellungId: null, ereignis: { typ: "rechnung.ueberfaellig" }, abSchritt: 2, faelligAm: "2026-12-15T09:00:00Z", nurWenn: { modus: "alle", liste: [{ feld: "rechnung.offen", op: "ja" }] } }];
  await takt(stM2, { ...dM, jetzt: new Date("2026-12-15T10:00:00Z") });
  ok(mm.length === 2 && /^1\. Mahnung/.test(mm[1].betreff), "noch offen → 1. Mahnung: " + mm[1]?.betreff);
  ok(/Gesamtforderung: 62,47/.test(mm[1].text.replace(/ /g, " ")), "1. Mahnung enthält Mahngebühr 5 € in der Gesamtforderung");
  // Nachts nichts
  const stN = JSON.parse(JSON.stringify(stM)); stN.erledigt = {}; stN.warteschlange = []; stN.posten = { stand: "2026-11-30T08:00:00Z", liste: [{ doc: alt, offenCent: 5747, faellig: "2026-11-04" }] };
  const vorN = mm.length;
  await ueberfaelligePruefen(stN, { ...dM, jetzt: new Date("2026-11-30T02:00:00Z") });
  ok(mm.length === vorN, "nachts (3 Uhr) gehen keine Mahnungen raus");
  // uralte Rechnung beim Einschalten: nicht plötzlich mahnen
  await ueberfaelligePruefen(stN, { ...dM, jetzt: new Date("2027-02-01T10:00:00Z") });
  ok(mm.length === vorN, "Rechnung weit über dem Stichtag (+7 Tage) wird nicht nachträglich gemahnt");
  ok(webhookErlaubt("https://hooks.zapier.com/x") && !webhookErlaubt("http://example.com") && !webhookErlaubt("https://localhost/x") && !webhookErlaubt("https://10.0.0.1/x") && !webhookErlaubt("https://ioufm.railway.internal/x"), "Webhook nur an öffentliche https-Adressen");
}

// --- Weitere Funktionen: Reihenfolge + Stopp, Beleg-Optionen, Webhook, Shopify, neuer Kunde -----
{
  const stB = { v: 1, aktiv: true, paket: { firma, vorlagen: [], kunden: [], mailKonto: konto, numberSeries: [...(await import("../../src/lib/kreislauf/numbers.js")).DEFAULT_SERIES, { id: "rechnung-reise", art: "rechnung", muster: "REISE-{YYYY}-{Counter:3}", reset: "jaehrlich" }],
    layouts: [{ id: "l1", istStandard: true, anhaenge: [{ id: "a1", name: "Sicherungsschein.pdf", ref: { hash: "h1" }, mitEmail: true }] }], bilder: { h1: Buffer.from("%PDF-1.4 sicherungsschein").toString("base64") },
    regeln: [
      { id: "z2", pos: 1, name: "Zweite", aktiv: true, ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [] }, schritte: [{ typ: "tag.hinzu", tag: "zweite" }] },
      { id: "z1", pos: 0, name: "Erste", aktiv: true, stopp: true, ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [{ feld: "kunde.auftraege", op: "min", wert: 2 }] },
        schritte: [{ typ: "beleg.erstellen", art: "rechnung", sprache: "en", zahlungszielTage: 30, serieId: "rechnung-reise" }, { typ: "mail.kunde", vorlageId: "v-rechnung" }, { typ: "shopify.anhaengen" }, { typ: "webhook", url: "https://hooks.example.com/iou" }] },
      { id: "k1", name: "Willkommen", aktiv: true, ausloeser: { typ: "kunde.neu" }, bedingungen: { modus: "alle", liste: [] }, schritte: [{ typ: "tag.hinzu", tag: "neukunde" }] },
    ] }, protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
  const mB = [], hooks = [], meta = [];
  const dB = { ...deps, sendeMail: async (k, n) => { mB.push(n); return { weg: "smtp" }; }, shopifySchreiben: async (id, w) => { meta.push([id, w]); },
    fetch: async (url, o) => { hooks.push([url, JSON.parse(o.body)]); return { ok: true, status: 200 }; } };
  const bb = { ...beispielBestellung(), id: "5001", nummer: "5001" };
  for (const ev of neueEreignisse(stB, bb)) await verarbeite(stB, ev, bb, dB);
  const rb = stB.belege[bb.id]?.rechnung;
  ok(rb?.nummer?.startsWith("REISE-2026-") && rb.sprache === "en" && rb.zahlungszielTage === 30, "Beleg-Optionen: eigener Nummernkreis, Englisch, 30 Tage Ziel: " + rb?.nummer);
  ok(!(stB.markierungen[bb.id] || []).includes("zweite"), "„Danach keine weiteren Regeln“ stoppt die nächste Regel (Reihenfolge nach pos)");
  ok(mB[0]?.anhaenge.some((a) => a.dateiname === "Sicherungsschein.pdf"), "fester Layout-Anhang (Sicherungsschein) geht mit der Rechnung raus");
  ok(meta[0]?.[0] === "5001" && meta[0][1].nummer === rb.nummer, "Rechnungsnummer an Shopify-Bestellung geschrieben");
  ok(hooks[0]?.[0] === "https://hooks.example.com/iou" && hooks[0][1].beleg.nummer === rb.nummer && hooks[0][1].bestellung.nummer === "5001", "Webhook bekommt Bestellung und Rechnungsnummer");
  ok((stB.markierungen[bb.id] || []).includes("neukunde"), "Auslöser „Neuer Kunde“ greift bei der ersten Bestellung");
  // Bedingung Kunden-Statistik greift nicht → nächste Regel läuft
  const bb2 = { ...beispielBestellung(), id: "5002", nummer: "5002", kundeStatistik: { auftraege: 1, umsatzCent: 100 }, email: "neu@example.com", kundeShopifyId: "88" };
  for (const ev of neueEreignisse(stB, bb2)) await verarbeite(stB, ev, bb2, dB);
  ok((stB.markierungen[bb2.id] || []).includes("zweite") && !stB.belege[bb2.id], "Kunden-Statistik: erste Bestellung → Regel 1 greift nicht, Regel 2 läuft");
}

// --- Testrechnungen: eigener Kreis, nie versendet, blockieren die echte Rechnung nicht -----
{
  const { regelAusRezept: rz } = await import("../../src/lib/kreislauf/regeln.js");
  const serienT = [];
  const stT = { v: 1, aktiv: true, paket: { firma, vorlagen: [], kunden: [], mailKonto: konto, numberSeries: [],
    regeln: [
      { ...rz("shopify-testrechnung"), id: "t1", aktiv: true, schritte: [{ typ: "beleg.erstellen", art: "rechnung", test: true }, { typ: "mail.kunde", vorlageId: "v-rechnung" }, { typ: "shopify.anhaengen" }] },
      { ...rz("kopie-buchhaltung"), id: "t2", aktiv: true, schritte: [{ typ: "mail.adresse", vorlageId: "v-buchhaltung", an: "belege@datev.example" }] },
    ] }, protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
  const mT = [], metaT = [];
  let zT = 0;
  const dT = { ...deps, naechsteNummer: async (serie) => { serienT.push(serie); return ++zT; }, sendeMail: async (k, n) => { mT.push(n); return { weg: "smtp" }; }, shopifySchreiben: async (id, w) => { metaT.push([id, w]); } };
  const bt = { ...beispielBestellung(), id: "7001", nummer: "7001" };
  for (const ev of neueEreignisse(stT, bt)) await verarbeite(stT, ev, bt, dT);
  const e = stT.belege[bt.id];
  ok(e?.test?.nummer === "TESTRECHNUNG-2026-00001" && serienT[0] === "test", "neue Bestellung → Testrechnung TESTRECHNUNG-2026-00001 aus dem Zähler „test“: " + e?.test?.nummer);
  ok(!e?.rechnung, "Testrechnung belegt nicht den Platz der echten Rechnung");
  ok(mT.length === 0 && metaT.length === 0, "Testrechnung: keine E-Mail an Kunden, nichts an Shopify, keine „Rechnung erstellt“-Folgeregel");
  ok(stT.protokoll.some((p) => p.ergebnis === "uebersprungen" && /Test- oder Entwurfsbeleg, wird nicht versendet/.test(p.text)), "Protokoll zeigt den übersprungenen Versand");
  const eb = stT.eingang.find((x) => x.art === "beleg");
  ok(eb?.doc?.test === true && eb.doc.titel === "Testrechnung" && eb.pdf, "Testbeleg mit PDF liegt zum Übernehmen bereit, als Testrechnung markiert");
  // Danach echte Rechnung für dieselbe Bestellung: klappt weiterhin im echten Kreis.
  stT.paket.regeln = [{ ...rz("shopify-rechnung-sofort"), id: "echt", aktiv: true }];
  await verarbeite(stT, { typ: "manuell" }, bt, dT, { nurRegelId: "echt" });
  ok(stT.belege[bt.id]?.rechnung?.nummer === "RE-2026-00002" && mT.length === 1, "echte Rechnung danach im Kreis RE, Mail an Kunden: " + stT.belege[bt.id]?.rechnung?.nummer);
}

// --- Testbetrieb (Schalter): jede Rechnung wird Testrechnung, nichts geht raus -------------
{
  const { regelAusRezept: rz } = await import("../../src/lib/kreislauf/regeln.js");
  const stB = { v: 1, aktiv: true, paket: { firma, vorlagen: [], kunden: [], mailKonto: konto, numberSeries: [], testbetrieb: true,
    regeln: [{ ...rz("shopify-rechnung-sofort"), id: "echt", aktiv: true }, { ...rz("erstattung-gutschrift"), id: "gs", aktiv: true }] },
    protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
  const mB = []; const serienB = []; let zB = 0;
  const dB = { ...deps, naechsteNummer: async (serie) => { serienB.push(serie); return ++zB; }, sendeMail: async (k, n) => { mB.push(n); return { weg: "smtp" }; } };
  const bb = { ...beispielBestellung(), id: "8001", nummer: "8001" };
  for (const ev of neueEreignisse(stB, bb)) await verarbeite(stB, ev, bb, dB);
  ok(stB.belege[bb.id]?.test?.nummer === "TESTRECHNUNG-2026-00001" && !stB.belege[bb.id]?.rechnung && serienB.join() === "test", "Testbetrieb: normale Rechnungsregel erzeugt TESTRECHNUNG-2026-00001: " + stB.belege[bb.id]?.test?.nummer);
  ok(mB.length === 0, "Testbetrieb: keine E-Mail an den Kunden");
  const eb = stB.eingang.find((x) => x.art === "beleg");
  ok(eb?.doc?.test && eb.doc.titel === "Testrechnung", "Testbetrieb: Beleg heißt „Testrechnung“");
}

// --- Standardregeln im Testbetrieb: Sprache und Layout landen auf der Testrechnung --------
{
  const { standardRegelnAnlegen } = await import("../../src/lib/kreislauf/standardRegeln.js");
  const layouts = [{ id: "L-reise", name: "Reise – Vorkasse (§25 UStG)", art: "rechnung" }, { id: "L-tickets", name: "Tickets – Vorkasse (7 Tage)", art: "rechnung" }];
  const vorlagen = [{ id: "v-re", name: "Rechnung per E-Mail", betreff: "Rechnung", text: "x", anhang: "beleg" }];
  const bb = standardRegelnAnlegen({ vorlagen, layouts, neueId: (() => { let i = 0; return () => `id-${++i}-xxxxxxxx`; })() });
  const stC = { v: 1, aktiv: true, paket: { firma, vorlagen: [...vorlagen, ...bb.vorlagen], layouts, kunden: [], mailKonto: konto, numberSeries: [], testbetrieb: true, regeln: bb.regeln },
    protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
  const mC = []; let zC = 0;
  const dC = { ...deps, naechsteNummer: async () => ++zC, sendeMail: async (k, n) => { mC.push(n); return { weg: "smtp" }; } };
  const b0 = beispielBestellung();
  const bc = { ...b0, id: "9001", nummer: "9001", zahlarten: ["Vorkasse"], positionen: b0.positionen.map((p) => ({ ...p, titel: "Reise Hamburg" })), lieferadresse: { ...(b0.lieferadresse || b0.rechnungsadresse), land: "NL" } };
  for (const ev of neueEreignisse(stC, bc)) await verarbeite(stC, ev, bc, dC);
  const doc = stC.eingang.find((x) => x.art === "beleg")?.doc;
  ok(stC.belege[bc.id]?.test && !stC.belege[bc.id]?.rechnung, "Standardregeln im Testbetrieb: Testrechnung, keine echte Rechnung");
  ok(doc?.layoutId === "L-reise", "Standardregel „Layout Vorkasse Reise“ landet auf der Rechnung: " + doc?.layoutId);
  ok(doc?.sprache === "en", "Standardregel „Kundensprache Englisch“ (Lieferland NL) macht die Rechnung englisch");
  ok(mC.length === 0, "Standardregeln im Testbetrieb: keine E-Mail");
  ok(!(stC.markierungen[bc.id] || []).includes("Tickets"), "kein Tag „Tickets“ ohne Ticket-Artikel");
  // Ohne Testbetrieb: Mail ohne Rechnung kennt trotzdem die Bestellnummer
  stC.paket.testbetrieb = false;
  const bez = stC.paket.regeln.find((r) => r.standardId === 126454);
  await verarbeite(stC, { typ: "manuell" }, bc, dC, { nurRegelId: bez.id });
  ok(mC.length === 1 && /9001/.test(mC[0].text) && mC[0].betreff === "Zahlung eingegangen", "„Bestellung wurde bezahlt“: Mail ohne Rechnung nennt die Bestellnummer");
  const ev2 = neueEreignisse(stC, { ...bc, geschlossenAm: "2026-12-01T00:00:00Z" });
  ok(ev2.some((e) => e.typ === "bestellung.abgeschlossen"), "abgeschlossene Bestellung löst „Bestellung abgeschlossen“ aus");
}

// --- Schutz (nicht abschaltbar): Test-/Entwurfsbelege gehen nie raus, auch ohne Testbetrieb ------
{
  const regelS = { id: "s1", name: "Test und dann versenden", aktiv: true, ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [] },
    schritte: [{ typ: "beleg.erstellen", art: "rechnung", test: true }, { typ: "mail.kunde", vorlageId: "v-rechnung" }, { typ: "mail.adresse", vorlageId: "v-buchhaltung", an: "belege@datev.example" }, { typ: "webhook", url: "https://hook.example/x" }, { typ: "shopify.anhaengen" }, { typ: "mahnung" }] };
  const stS = { v: 1, aktiv: true, paket: { firma, vorlagen: [], kunden: [], mailKonto: konto, numberSeries: [], testbetrieb: false, regeln: [regelS] },
    protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, zeitplanLetzter: {} };
  const mS = []; let rufe = 0;
  const dS = { ...deps, sendeMail: async (k, n) => { mS.push(n); return { weg: "smtp" }; } };
  const altFetch = globalThis.fetch; globalThis.fetch = async () => { rufe++; return { ok: true, json: async () => ({}) }; };
  const bs = { ...beispielBestellung(), id: "7001", nummer: "7001" };
  for (const ev of neueEreignisse(stS, bs)) await verarbeite(stS, ev, bs, dS);
  globalThis.fetch = altFetch;
  ok(stS.belege[bs.id]?.test && mS.length === 0 && rufe === 0, "Schutz ohne Testbetrieb: Testrechnung, aber keine Kundenmail, keine DATEV-Mail, kein Webhook, nichts an Shopify");
  ok(stS.protokoll.filter((p) => /Schutz/.test(p.text)).length === 5, "Schutz: alle 5 Versand-Schritte als gesperrt protokolliert");
  ok(stS.protokoll.some((p) => p.objekt === "Bestellung 7001" && /greift: Test und dann versenden/.test(p.text)), "Protokoll erklärt je Bestellung, welche Regel gegriffen hat");
}

// --- HTTP: Freigabe, Status, Test-E-Mail, Webhook ---------------------------------
const PORT = 4626, BASE = `http://127.0.0.1:${PORT}`;
process.env.PORT = String(PORT);
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-auto-"));
process.env.AUTOMATIK_SMTP_TEST_UNSICHER = "1";
process.env.AUTOMATIK_AUS = "1";
process.env.SHOPIFY_API_SECRET = "geheim";
process.env.HUB_SECRET = crypto.randomBytes(32).toString("hex");
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));
const salt = crypto.randomBytes(16).toString("base64");
let r = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "auto", salt, authHash: "a".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Falcon" }) });
const { tenantId, accessKey } = await r.json();
const H = { Authorization: `Bearer ${accessKey}`, "Content-Type": "application/json" };
const T = `${BASE}/api/tenants/${tenantId}/automatik`;
r = await fetch(T, { headers: H }); ok(r.status === 200 && (await r.json()).aktiv === false, "Automatik ist anfangs aus");
r = await fetch(`${T}/paket`, { method: "PUT", headers: H, body: JSON.stringify({ paket: { regeln: [] } }) });
ok(r.status === 400 && (await r.json()).error === "zustimmung_fehlt", "ohne ausdrückliche Zustimmung kein Hochladen");
r = await fetch(`${T}/paket`, { method: "PUT", headers: H, body: JSON.stringify({ zustimmung: true, paket: { firma, regeln, mailKonto: konto } }) });
ok(r.status === 200, "Paket mit Zustimmung gespeichert");
const roh = await fs.readFile(path.join(process.env.DATA_DIR, "automatik", `${tenantId}.json`), "utf8");
ok(!roh.includes("richtig") && !roh.includes("Hafenstr"), "auf der Platte verschlüsselt (kein Passwort, keine Adresse im Klartext)");
r = await fetch(T, { headers: H }); let s = await r.json();
ok(s.aktiv && s.regeln === 3 && s.postfach?.email === konto.email && !JSON.stringify(s).includes("richtig"), "Status zeigt Postfach ohne Passwort");
{ const { regelFingerabdruck } = await import("../../src/lib/kreislauf/regeln.js"); const { hochladenNoetig } = await import("../../src/lib/kreislauf/automatik.js");
  ok(s.regelFp === regelFingerabdruck(regeln) && s.regelnAktiv === 3 && s.paketAm, "Status liefert Fingerabdruck der Regeln wie die App ihn berechnet");
  // stammFp: dieses Test-Paket kommt nicht aus paketBauen, also den Stand der App einsetzen.
  const { stammFingerabdruck } = await import("../../src/lib/kreislauf/automatik.js"); const s2 = { ...s, stammFp: stammFingerabdruck({ automatikRegeln: regeln }) };
  ok(!hochladenNoetig(s2, { automatikRegeln: regeln }) && hochladenNoetig(s2, { automatikRegeln: [...regeln, { id: "neu", aktiv: true, updatedAt: 1 }] }), "App lädt nur hoch, wenn ihre Regeln anders sind als auf dem Server");
  ok(hochladenNoetig(s, { automatikRegeln: regeln }), "Server ohne Stammdaten-Stand: App lädt einmal hoch"); }
r = await fetch(`${T}/paket`, { method: "PUT", headers: H, body: JSON.stringify({ zustimmung: true, paket: { firma, regeln, mailKonto: { ...konto, passwort: "" } } }) });
r = await fetch(`${T}/test-mail`, { method: "POST", headers: H, body: JSON.stringify({ vorlageId: "v-rechnung", an: "keine-adresse" }) });
ok(r.status === 400, "Test-E-Mail an ungültige Adresse wird abgelehnt");
const n0 = smtpPost.length;
r = await fetch(`${T}/test-mail`, { method: "POST", headers: H, body: JSON.stringify({ vorlage: { betreff: "Rechnung {DocumentNumber} für {CustomerName}", text: "Hallo {CustomerFirstName}", anhang: "beleg" } }) });
s = await r.json();
const tm = smtpPost.at(-1);
ok(r.status === 200 && s.ok && smtpPost.length === n0 + 1 && tm.befehle.includes("RCPT TO:<info@falcon.example>"), "Test-E-Mail an die eigene Firmenadresse über das Postfach (Passwort blieb erhalten)");
const betreffZeile = /Subject: =\?UTF-8\?B\?([^?]+)\?=/.exec(tm.daten);
ok(betreffZeile && Buffer.from(betreffZeile[1], "base64").toString() === "[TEST] Rechnung TEST-0001 für Anna Muster", "Betreff mit [TEST] und Testnummer, Musterdaten eingesetzt");
r = await fetch(`${BASE}/api/tenants/${tenantId}/counters`, { headers: H }); const cnt = await r.json();
ok(!Object.keys(cnt.series || {}).length, "Test-E-Mail zieht keine echte Rechnungsnummer");
r = await fetch(`${T}/postfach-pruefen`, { method: "POST", headers: H, body: JSON.stringify({ konto: { ...konto, passwort: "falsch" } }) });
s = await r.json(); ok(s.ok === false && s.art === "anmeldung", "Postfach prüfen meldet falsches Passwort");
r = await fetch(`${T}/probelauf`, { method: "POST", headers: H, body: JSON.stringify({ regel: regeln[0] }) });
s = await r.json();
ok(r.status === 200 && s.musterdaten && s.ergebnisse[0].passt && s.ergebnisse[0].wuerde.length === 2, "Probelauf ohne Shopify: mit Musterbestellung, zeigt 2 Schritte");
{
  const regelR = { ...an("zahlungserinnerung") };
  r = await fetch(`${T}/probelauf`, { method: "POST", headers: H, body: JSON.stringify({ regel: regelR }) }); s = await r.json();
  ok(r.status === 200 && s.musterdaten && s.ergebnisse[0].objekt === "Rechnung RE-BEISPIEL" && s.ergebnisse[0].passt, "Probelauf für Mahn-Regel ohne Zahlungsstand: Musterrechnung");
  const offen = { id: "re-x", art: "rechnung", nummer: "RE-2026-00099", datum: "2026-10-01", zahlungszielTage: 14, lockedAt: 1, status: "festgeschrieben", summen: { bruttoCent: 1190, offenCent: 1190 }, kunde: { email: "k@example.com" }, positionen: [] };
  r = await fetch(`${T}/offene`, { method: "PUT", headers: H, body: JSON.stringify({ posten: [{ doc: offen, offenCent: 1190, faellig: "2026-10-15" }] }) });
  ok(r.status === 200, "Zahlungsstand aus der App angenommen");
  r = await fetch(T, { headers: H }); s = await r.json();
  ok(s.zahlstandFrisch === true && s.offenePosten === 1 && s.zahlstand, "Status zeigt frischen Zahlungsstand mit 1 offenen Rechnung");
  r = await fetch(`${T}/probelauf`, { method: "POST", headers: H, body: JSON.stringify({ regel: regelR }) }); s = await r.json();
  ok(!s.musterdaten && s.ergebnisse[0].objekt === "Rechnung RE-2026-00099", "Probelauf nutzt die echten offenen Rechnungen");
  const roh2 = await fs.readFile(path.join(process.env.DATA_DIR, "automatik", `${tenantId}.json`), "utf8");
  ok(!roh2.includes("RE-2026-00099"), "offene Rechnungen liegen verschlüsselt auf der Platte");
}
r = await fetch(`${BASE}/api/shopify/webhook`, { method: "POST", headers: { "X-Shopify-Hmac-Sha256": "AAAA", "X-Shopify-Shop-Domain": "x.myshopify.com" }, body: "{}" });
ok(r.status === 401, "Webhook mit falscher Signatur → 401");
const wb = JSON.stringify({ id: 1 });
r = await fetch(`${BASE}/api/shopify/webhook`, { method: "POST", headers: { "X-Shopify-Hmac-Sha256": crypto.createHmac("sha256", "geheim").update(wb).digest("base64"), "X-Shopify-Shop-Domain": "unbekannt.myshopify.com" }, body: wb });
ok(r.status === 200, "Webhook mit richtiger Signatur → 200 (unbekannter Shop wird still ignoriert)");
r = await fetch(T, { method: "DELETE", headers: H });
r = await fetch(T, { headers: H }); ok((await r.json()).aktiv === false, "Ausschalten löscht alles auf dem Hub");

server.close(); fakeSmtp.close();
console.log(`\nAutomatik-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
