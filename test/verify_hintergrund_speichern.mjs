// „Änderungen speichern“ darf nur nach echter Nutzereingabe erscheinen. Hintergrund-Abläufe
// (Belege der Automatik, Bankabruf, Platzhalter-Umstellung) speichern sofort; der Abgleich mit
// dem Server (Pull/Push) setzt nie „ungespeichert“.
import fs from "node:fs";
import { eingangUebernehmen } from "../src/lib/kreislauf/automatik.js";
import { geaenderteBereiche, merken, protokollText } from "../src/lib/aenderungsProtokoll.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// 1) Testrechnungen der Automatik übernehmen (läuft 8 s nach dem Start und alle 5 Minuten).
const aufrufe = [];
const fetchImpl = async (url, opt = {}) => {
  aufrufe.push(`${opt.method || "GET"} ${String(url).replace(/^.*\/automatik/, "")}`);
  if (String(url).endsWith("/eingang")) return new Response(JSON.stringify({ eingang: [{ id: "e1", art: "beleg", doc: { id: "d1", art: "rechnung", nummer: "TESTRECHNUNG-2026-00001", test: true } }] }));
  return new Response("{}");
};
const updates = [];
let data = { documents: [] };
const v = await eingangUebernehmen({ tenantId: "t", accessKey: "k" }, { data, updateData: (fn, sofort) => { updates.push(!!sofort); data = fn(data); }, blobs: null }, fetchImpl);
ok(v.anzahl === 1 && data.documents.length === 1, "Testrechnung vom Server wird übernommen");
ok(updates.length === 1 && updates[0] === true, "… und SOFORT gespeichert (kein „Änderungen speichern“ ohne Zutun)");
ok(aufrufe.includes("POST /eingang/quittung"), "… und danach quittiert");

// 2) Nur updateData setzt „ungespeichert“ – Pull/Push/Merge vom Server nie.
const app = src("src/App.jsx");
ok((app.match(/setDirty\(true\)/g) || []).length === 1, "„ungespeichert“ wird an genau einer Stelle gesetzt (updateData ohne sofort)");
const pull = app.slice(app.indexOf("const pullQuiet"), app.indexOf("// Shopify-Feed (Stornos"));
const push = app.slice(app.indexOf("const pushQuiet"), app.indexOf("const pullQuiet"));
ok(pull && !/updateData|setDirty\(true\)/.test(pull) && /applyMerged/.test(pull), "Server-Stand ziehen/zusammenführen gilt nicht als Nutzeränderung");
ok(push && !/updateData|setDirty\(true\)/.test(push), "Hochladen/Konflikt-Merge gilt nicht als Nutzeränderung");

// 3) Alle Hintergrund-Abläufe speichern sofort.
for (const [f, re, was] of [
  ["src/lib/kreislauf/automatik.js", /updateData\(\(d\) => v\.aendern\(d\), true\)/, "Belege/Mahnungen der Automatik"],
  ["src/components/AutomatikHintergrund.jsx", /platzhalterUmstellen\(d\) \|\| d, true\)/, "Platzhalter-Umstellung beim Start"],
  ["src/components/AutomatikHintergrund.jsx", /updateData\(\(d\) => automatikVorbereiten\(d, \{ testRegel: testRegel\(\) \}\), true\)/, "Standardregeln anlegen"],
  ["src/components/OpenBanking.jsx", /abrufUebernehmen\(x, r\), true\)/, "automatischer Bankabruf"],
  ["src/App.jsx", /invoiceMailSeen[\s\S]{0,80}\}\), true\);/, "Rechnungen per E-Mail"],
  ["src/App.jsx", /importKopienAufraeumen\(d\), true\)/, "Aufräumen von Import-Kopien"],
]) ok(re.test(src(f)), `${was}: speichert sofort`);

// 4) Diagnose: nur Bereichsnamen und Anzahlen, keine Inhalte.
const alt = { documents: [{ id: 1 }], company: { name: "A" }, payroll: [{ iban: "DE00", lohn: 5000 }] };
const neu = { ...alt, documents: [...alt.documents, { id: 2, betrag: 999 }] };
const b = geaenderteBereiche(alt, neu);
ok(b.length === 1 && /^documents \(1 neu\/geändert, 1 → 2\)$/.test(b[0]), "Diagnose nennt nur den geänderten Bereich mit Anzahl");
const mem = new Map(); const speicher = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
for (let i = 0; i < 60; i++) merken({ wer: `lauf${i}`, bereiche: b }, speicher);
const text = protokollText(speicher);
ok(text.split("\n").length === 50 && text.includes("lauf59") && !text.includes("lauf9 "), "Ringpuffer hält die letzten 50 Einträge");
ok(!/999|DE00|5000/.test(text), "keine Inhalte/Löhne/IBAN im Protokoll");

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
