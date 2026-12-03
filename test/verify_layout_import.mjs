// Layout-Import/-Export: Format, neue IDs, Logo/Farben vom Standard-Layout, Namenskonflikte,
// Platzhalter in heutiger Schreibweise, E-Mail-Vorlagen und die mitgelieferte Tix-&-Travel-Datei.
import { readFileSync } from "node:fs";
import { layoutsImport, layoutsExport } from "../src/lib/kreislauf/layoutImport.js";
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
const r = layoutsImport(datei, { basis, vorhandeneNamen: ["Modern"], neueId, jetzt: 1 });
ok(r.layouts.length === 3, "3 Layouts importiert");
ok(r.layouts.every((l) => l.id.startsWith("id-") && !l.istStandard), "Neue IDs, keines wird Standard");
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

// Mitgelieferte Datei für Tix & Travel
const tix = JSON.parse(readFileSync(new URL("./fixtures/tix-travel-vorlagen.json", import.meta.url)));
const t = layoutsImport(tix, { basis, neueId });
ok(t.layouts.length === 14, "Tix & Travel: 14 Layouts");
ok(t.warnungen.length === 0, "Tix & Travel: keine Warnungen " + JSON.stringify(t.warnungen));
ok(t.layouts.every((l) => l.stil === "modern" && l.schrift === "Poppins"), "Tix & Travel: alle im Stil Modern mit Poppins");
const alleTexte = JSON.stringify(tix);
ok(!/[{][A-Za-z]*[._][A-Za-z]*[}]/.test(alleTexte), "Tix & Travel: Platzhalter ohne Punkte/Unterstriche");
ok(!/billbee/i.test(alleTexte), "Tix & Travel: keine Fremdsoftware genannt");
for (const l of tix.layouts) for (const tt of Object.values(l.texte)) for (const v of Object.values(tt)) ok(validateTemplate(v, "dokument").ok, `${l.name}: gültige Platzhalter`);
const ctx = beispielKontext();
const doc = { ...ctx.doc, art: "rechnung", bestellung: { nummer: "1001", datum: "2026-11-30T10:00:00Z", shop: "tix" } };
const g = belegTexte(doc, t.layouts[1], { ...ctx, doc });
ok(g.vor.includes("Bitte 1001 /") && !g.vor.includes("{"), "Gerendert: Verwendungszweck mit Bestellnummer, keine offenen Klammern");
ok(g.fuss.length === 3 && g.fuss[1].some((z) => z.includes("DE95 2004 0000 0343 8652 02")), "Gerendert: Fußspalten mit Bankdaten");
ok(layoutTexte(t.layouts[12], "storno").vor === "RECHNUNG-Nr. {DocumentNumber}", "Storno-Layout greift für Stornorechnungen");

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
