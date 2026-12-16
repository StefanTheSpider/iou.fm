// Layout-Import/-Export: Format, neue IDs, Logo/Farben vom Standard-Layout, Namenskonflikte,
// Platzhalter in heutiger Schreibweise, E-Mail-Vorlagen und die mitgelieferte Tix-&-Travel-Datei.
import { readFileSync } from "node:fs";
import { layoutsImport, layoutsExport, layoutsEinspielen, belegeUmhaengen, importKopienAufraeumen } from "../src/lib/kreislauf/layoutImport.js";
import { belegTexte, layoutTexte } from "../src/lib/kreislauf/pdfModel.js";
import { beispielKontext, validateTemplate } from "../src/lib/kreislauf/placeholders.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
let n = 0; const neueId = () => `id-${++n}-xxxxxxxx`;

const basis = { id: "std", name: "Modern", istStandard: true, art: "alle", stil: "modern", primary: "#41b083", logo: { hash: "abc" }, schrift: "Helvetica Neue", texte: { alle: { vor: "alt" } }, anhaenge: [{ id: "a" }] };
const datei = { format: "iou.fm-layouts", version: 1, layouts: [
  { name: "Modern", art: "rechnung", texte: { rechnung: { vor: "Bestellung {OrderRef} / {InvoiceNumber}" } }, id: "fremd", istStandard: true, boese: 1 },
  { name: "Storno", art: "storno", stil: "klassisch", texte: { storno: { vor: "RECHNUNG-Nr. {DocumentNumber}" } } },
  { name: "Kaputt", art: "gibtsnicht", texte: { alle: { nach: "{if HasDiscount}offen" } } },
], mailTemplates: [{ name: "Rechnung per E-Mail", betreff: "Rechnung {OrderRef}", text: "Hallo {BuyerLastname}" }] };

let threw = false; try { layoutsImport({ format: "x", layouts: [] }); } catch { threw = true; }
ok(threw, "Falsches Format wird abgelehnt");
const r = layoutsImport(datei, { basis, vorhandeneNamen: ["Modern"], neueId, jetzt: 1 }); // Name ohne vorhandenes Layout-Objekt → Zusatz „(Import)“
ok(r.layouts.length === 3, "3 Layouts importiert");
ok(r.layouts.every((l) => l.id.startsWith("id-")) && r.layouts.map((l) => !!l.istStandard).join() === "true,false,false", "Neue IDs, Standard nur wo die Datei es sagt");
ok(r.layouts[0].logo?.hash === "abc" && r.layouts[0].primary === "#41b083" && r.layouts[0].schrift === "Helvetica Neue", "Logo, Farbe, Schrift vom Standard-Layout");
ok(!r.layouts[0].anhaenge && !("boese" in r.layouts[0]), "Anhänge und fremde Felder werden nicht übernommen");
ok(r.layouts[0].name === "Modern (Import)" && r.warnungen.some((w) => w.includes("Modern (Import)")), "Namenskonflikt wird gelöst und gemeldet");
ok(r.layouts[0].texte.rechnung.vor === "Bestellung {OrderNumber} / {DocumentNumber}", "Alte Platzhalter werden auf heutige Namen umgeschrieben");
ok(r.layouts[1].stil === "klassisch" && r.layouts[1].art === "storno", "Stil und Belegart aus der Datei gewinnen");
ok(r.layouts[2].art === "alle", "Unbekannte Belegart → alle Belege");
ok(r.warnungen.some((w) => w.startsWith("Kaputt")), "Fehlerhafter Platzhalter-Text wird gemeldet");
ok(r.mailTemplates.length === 1 && r.mailTemplates[0].betreff === "Rechnung {OrderNumber}" && r.mailTemplates[0].text === "Hallo {CustomerLastName}", "E-Mail-Vorlage mit umgeschriebenen Platzhaltern");

const ex = layoutsExport([...r.layouts, { name: "weg", deleted: true }], r.mailTemplates);
ok(ex.format === "iou.fm-layouts" && ex.layouts.length === 3 && !ex.layouts[0].id && !ex.layouts[0].logo, "Export ohne IDs, Bilder und gelöschte Layouts");
const rund = layoutsImport(ex, { neueId });
ok(rund.layouts[1].texte.storno.vor === "RECHNUNG-Nr. {DocumentNumber}", "Export → Import ergibt dieselben Texte");

// Gleicher Name wie ein vorhandenes Layout → wird aktualisiert, Logo/Anhänge bleiben, Standard je Art eindeutig
const vorhanden = [{ ...basis }, { id: "t1", name: "Tickets", art: "rechnung", logo: { hash: "eigenes" }, anhaenge: [{ id: "agb" }], texte: { rechnung: { vor: "alt" } }, istStandard: true }];
const upd = layoutsImport({ format: "iou.fm-layouts", layouts: [{ name: "tickets", art: "rechnung", texte: { rechnung: { vor: "neu" } } }, { name: "Reise", art: "rechnung", istStandard: true, texte: { rechnung: { vor: "r" } } }] }, { basis, vorhandene: vorhanden, neueId });
ok(upd.aktualisiert.length === 1 && upd.layouts[0].id === "t1" && upd.layouts[0].name === "Tickets", "Vorhandenes Layout wird aktualisiert statt verdoppelt");
ok(upd.layouts[0].texte.rechnung.vor === "neu" && upd.layouts[0].logo.hash === "eigenes" && upd.layouts[0].anhaenge.length === 1, "Texte neu, eigenes Logo und Anhänge bleiben");
const liste = layoutsEinspielen(vorhanden, upd);
ok(liste.length === 3 && liste.filter((l) => l.istStandard && l.art === "rechnung").map((l) => l.name).join() === "Reise", "Standard je Belegart bleibt eindeutig");
ok(liste.find((l) => l.id === "std").istStandard, "Standard für alle Belege bleibt unberührt");

// Mitgelieferte Datei für Tix & Travel
const tix = JSON.parse(readFileSync(new URL("./fixtures/tix-travel-vorlagen.json", import.meta.url)));
const t = layoutsImport(tix, { basis, neueId });
ok(t.layouts.length === 14, "Tix & Travel: 14 Layouts");
ok(t.mailTemplates.length === 5, "Tix & Travel: 5 E-Mail-Vorlagen");
ok(!/\b(Sie|Ihnen|Ihr|Ihre|Ihren|Ihrer|Ihrem)\b/.test(JSON.stringify(tix)), "Tix & Travel: durchgehend du, kein Sie");
ok(t.warnungen.length === 0, "Tix & Travel: keine Warnungen " + JSON.stringify(t.warnungen));
ok(t.layouts.every((l) => l.stil === "modern" && l.schrift === "Poppins"), "Tix & Travel: alle im Stil Modern mit Poppins");
const alleTexte = JSON.stringify(tix);
ok(!/[{][A-Za-z]*[._][A-Za-z]*[}]/.test(alleTexte), "Tix & Travel: Platzhalter ohne Punkte/Unterstriche");
ok(!/bil{2}bee/i.test(alleTexte), "Tix & Travel: keine Fremdsoftware genannt");
for (const l of tix.layouts) for (const tt of Object.values(l.texte)) for (const v of Object.values(tt)) ok(validateTemplate(v, "dokument").ok, `${l.name}: gültige Platzhalter`);
const ctx = beispielKontext();
const doc = { ...ctx.doc, art: "rechnung", bestellung: { nummer: "1001", datum: "2026-11-30T10:00:00Z", shop: "tix" } };
const g = belegTexte(doc, t.layouts[1], { ...ctx, doc });
ok(!g.vor.includes("Verwendungszweck angeben") && /Verwendungszweck 1001 \/ /.test(g.nach) && !(g.vor + g.nach).includes("{"), "Gerendert: Verwendungszweck mit Bestellnummer im Zahlungstext (Zeile oben steht jetzt im Kasten), keine offenen Klammern");
ok(g.betreff === "", "Gerendert: keine erfundene Betreffzeile");
ok(g.absender === "Tix & Travel GmbH Gertigstr. 4 22303 Hamburg", "Gerendert: Absenderzeile aus dem Layout");
ok(g.info.some(([k, v]) => k === "Referenz" && v === "#1001") && g.info.some(([k]) => k === "Bestelldatum"), "Gerendert: Bestelldatum und Referenz im Infoblock");
ok(g.fuss.length === 3 && g.fuss[1].some((z) => z.includes("DE95 2004 0000 0343 8652 02")), "Gerendert: Fußspalten mit Bankdaten");
// Rechnung aus einer Bestellung nutzt die Layout-Texte, nichts Eingebautes, kein „Zahlbar bis“
const { rechnungAusBestellung, beispielBestellung } = await import("../src/lib/kreislauf/shopifyBeleg.js");
const { belegZuPdfDaten } = await import("../src/lib/kreislauf/pdfModel.js");
const best = { ...beispielBestellung(), zahlstatus: "paid", offenCent: 0 };
const re = rechnungAusBestellung(best, { firma: ctx.firma, kunde: ctx.kunde, zahlungszielTage: 0 });
ok(re.doc.texte === undefined, "Bestellung → Rechnung: keine eingebauten Ersatztexte");
const pdfd = belegZuPdfDaten({ ...re.doc, nummer: "2032783" }, { layout: t.layouts[0], heute: "2026-12-09" });
const alles = JSON.stringify(pdfd);
ok(pdfd.textVor.includes("erhältst du deine bereits bezahlte Rechnung"), "PDF-Daten: Einleitung aus dem Layout „Tickets – bezahlt“");
ok(pdfd.textNach.includes("Wir wünschen dir viel Spass") && pdfd.textNach.endsWith("Deine Tix & Travel GmbH"), "PDF-Daten: Schlusstext und Gruß aus dem Layout");
ok(!/Zahlbar bis|vielen Dank für Ihre Bestellung|Bitte überweisen Sie|Sehr geehrte Damen und Herren/.test(alles), "PDF-Daten: keine erfundenen Sätze");
ok(pdfd.absenderzeile === "Tix & Travel GmbH Gertigstr. 4 22303 Hamburg", "PDF-Daten: Absenderzeile wie im Layout");
ok(JSON.stringify(pdfd.fuss).includes("support@tix-and-travel.com") && JSON.stringify(pdfd.fuss).includes("Finanzamt:HH-Barmbek-Uhlenhorst"), "PDF-Daten: Firmen- und Bankblock aus dem Layout im Fuß");
const layStd = layoutsImport(tix, { basis, neueId }).layouts.filter((l) => l.istStandard).map((l) => l.art).sort().join();
ok(layStd === "rechnung,storno", "Standard für Rechnung und Storno gesetzt");
globalThis.__pdfd = pdfd;
ok(layoutTexte(t.layouts[12], "storno").vor.startsWith("RECHNUNG-Nr. {DocumentNumber}"), "Storno-Layout greift für Stornorechnungen");

// Aufräumen: Konto mit Originalen plus zwei Runden „(Import)“-Kopien (Zustand nach altem Import)
{
  const datei = JSON.parse(readFileSync(new URL("./fixtures/tix-travel-vorlagen.json", import.meta.url), "utf8"));
  const namen = datei.layouts.map((l) => l.name);
  let n = 0;
  const mk = (name, t) => ({ id: "L" + n++, name, art: "rechnung", logo: { hash: "LOGO" }, texte: {}, createdAt: t });
  const konto = [mk("Klassisch", 1), ...namen.map((x) => mk(x, 2)), ...namen.map((x) => mk(x + " (Import)", 3)), ...namen.map((x) => mk(x + " (Import)", 4)), mk("Nur Kopie (Import)", 5)];
  const kopie = konto.find((l) => l.name === namen[0] + " (Import)");
  const r = layoutsImport(datei, { vorhandene: konto });
  const neu = layoutsEinspielen(konto, r);
  const aktiv = neu.filter((l) => !l.deleted);
  ok(aktiv.length === namen.length + 2, `nach Import: ${aktiv.length} aktive Layouts (14 + Klassisch + fremde Kopie)`);
  ok(!aktiv.some((l) => namen.some((x) => l.name.startsWith(x + " (Import)"))), "keine „(Import)“-Kopien der Vorlagen mehr aktiv");
  ok(r.warnungen.every((w) => !/gab es schon/.test(w)), "keine Umbenennungs-Warnung");
  ok(namen.every((x) => aktiv.filter((l) => l.name === x).length === 1), "jede Vorlage genau einmal");
  ok(aktiv.filter((l) => namen.includes(l.name)).every((l) => l.logo?.hash === "LOGO" && Object.keys(l.texte || {}).length), "Originale behalten Logo und bekommen die Texte");
  ok(aktiv.some((l) => l.name === "Klassisch") && aktiv.some((l) => l.name === "Nur Kopie (Import)"), "fremde Layouts bleiben unberührt");
  const docs = belegeUmhaengen([{ id: "d1", layoutId: kopie.id }, { id: "d2", layoutId: kopie.id, lockedAt: 1 }], r.ersetzt);
  ok(docs[0].layoutId === konto.find((l) => l.name === namen[0]).id && docs[1].layoutId === kopie.id, "Entwurf auf Kopie wird umgehängt, festgeschriebener Beleg nicht");
  const r2 = layoutsImport(datei, { vorhandene: aktiv });
  ok(layoutsEinspielen(aktiv, r2).filter((l) => !l.deleted).length === aktiv.length && r2.aktualisiert.length === 14, "zweiter Import: nichts doppelt, alle 14 aktualisiert");
}

// Aufräumen beim Start (ohne erneuten Import)
{
  const datei = JSON.parse(readFileSync(new URL("./fixtures/tix-travel-vorlagen.json", import.meta.url), "utf8"));
  const namen = datei.layouts.map((l) => l.name);
  let n = 0;
  const mk = (name, t, texte = { rechnung: { vor: "alt" } }, extra = {}) => ({ id: "A" + n++, name, art: "rechnung", logo: { hash: "LOGO" }, texte, createdAt: t, updatedAt: t, ...extra });
  const orig = namen.map((x, i) => mk(x, 2, undefined, i === 0 ? { istStandard: true } : {}));
  const k1 = namen.map((x) => mk(x + " (Import)", 3, { rechnung: { vor: "neu" } }));
  const k2 = namen.map((x) => mk(x + " (Import)", 4, { rechnung: { vor: "neuer" } }));
  const fremd = mk("Klassisch", 1);
  const data = { layouts: [fremd, ...orig, ...k1, ...k2, mk("Solo (Import)", 5), mk("Solo (Import) (Import)", 6)], documents: [{ id: "e", layoutId: k2[3].id }, { id: "f", layoutId: k1[3].id, lockedAt: 1 }] };
  const sauber = importKopienAufraeumen(data);
  const aktiv = sauber.layouts.filter((l) => !l.deleted);
  ok(aktiv.length === 16 && !aktiv.some((l) => /\(Import\)/.test(l.name)), `Start-Aufräumen: ${aktiv.length} aktive Layouts, keine „(Import)“ mehr`);
  ok(namen.every((x) => aktiv.filter((l) => l.name === x).length === 1), "jede Vorlage genau einmal");
  ok(orig.every((o) => aktiv.some((l) => l.id === o.id && l.logo?.hash === "LOGO" && l.texte.rechnung.vor === "neuer")), "Originale bleiben (Logo, ID) und bekommen die neuesten Texte");
  ok(aktiv.filter((l) => l.istStandard).length === 1 && aktiv.find((l) => l.istStandard).id === orig[0].id, "Standard bleibt am Original");
  ok(aktiv.some((l) => l.name === "Solo") && aktiv.some((l) => l.id === fremd.id), "Kopie ohne Original heißt wieder wie die Vorlage; fremde Layouts unberührt");
  ok(sauber.documents[0].layoutId === orig[3].id && sauber.documents[1].layoutId === k1[3].id, "Entwurf auf Kopie umgehängt, festgeschriebener Beleg nicht");
  ok(importKopienAufraeumen(sauber) === sauber, "zweiter Lauf ändert nichts");
}

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
