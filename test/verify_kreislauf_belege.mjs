// Kreislauf: Rechenlogik (EN 16931), Steuerfälle, § 14-Pflichtangaben, Festschreiben,
// Umwandeln, Storno, Nummernkreise.
import { berechne, pruefePflichtangaben, festschreiben, aendern, umwandeln, stornieren, faelligAm } from "../src/lib/kreislauf/documents.js";
import { formatNumber, counterScope, validateMuster } from "../src/lib/kreislauf/numbers.js";
import { roundCent } from "../src/lib/kreislauf/tax.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const throws = (fn, re, m) => { try { fn(); ok(false, m + " (kein Fehler)"); } catch (e) { ok(re.test(e.message), m + (re.test(e.message) ? "" : ` – ${e.message}`)); } };

const firma = { name: "Muster Bau GmbH", strasse: "Hauptstr. 1", plz: "10115", ort: "Berlin", ustId: "DE123456789" };
const kunde = { typ: "B2B", firma: "Kunde AG", strasse: "Weg 2", plz: "20095", ort: "Hamburg", email: "k@example.com" };
const basis = (extra = {}) => ({
  id: "d1", art: "rechnung", status: "entwurf", datum: "2026-11-29", leistungVon: "2026-11-20", firma, kunde,
  zahlungszielTage: 14,
  positionen: [
    { id: "p1", bezeichnung: "Fliesen", menge: 12.5, einheit: "MTK", einzelpreisCent: 3990, steuerfall: "S19" },
    { id: "p2", bezeichnung: "Fliesenleger", menge: 8, einheit: "HUR", einzelpreisCent: 5500, steuerfall: "S19", istLohn: true },
    { id: "p3", bezeichnung: "Fachbuch", menge: 1, einheit: "H87", einzelpreisCent: 2999, steuerfall: "S7" },
    { id: "t1", typ: "titel", bezeichnung: "Material" },
  ], ...extra,
});

// --- Rechnen ---
let s = berechne(basis());
ok(s.summePositionenCent === 49875 + 44000 + 2999, `Summe Positionen ${s.summePositionenCent}`);
ok(s.steuern.length === 2 && s.steuern[0].rate === 19 && s.steuern[0].basisCent === 93875 && s.steuern[0].steuerCent === 17836, "19 %: Basis 938,75 → Steuer 178,36");
ok(s.steuern[1].steuerCent === 210, "7 %: 29,99 → 2,10");
ok(s.bruttoCent === s.nettoCent + s.steuerCent && s.bruttoCent === 96874 + 18046, `Brutto ${s.bruttoCent}`);
ok(s.lohnanteil35aCent === 44000 + 8360, "§ 35a: Lohnanteil inkl. USt 523,60");
s = berechne(basis({ rabattProzent: 10 }));
ok(s.rabattCent === 9388 + 300 && s.steuern[0].basisCent === 93875 - 9388, "Belegrabatt je Steuerkategorie (BR-CO / EN 16931)");
ok(s.lohnanteil35aCent === (44000 - 4400) + roundCent((44000 - 4400) * 0.19), "§ 35a berücksichtigt Belegrabatt");
s = berechne(basis({ positionen: [{ bezeichnung: "A", menge: 3, einzelpreisCent: 333, rabattProzent: 10 }, { bezeichnung: "Alt", menge: 1, einzelpreisCent: 99999, alternativ: true }] }));
ok(s.summePositionenCent === 999 - 100, "Positionsrabatt + Alternativposition zählt nicht");
s = berechne(basis({ positionen: [{ bezeichnung: "Bau", menge: 1, einzelpreisCent: 100000, steuerfall: "AE" }] }));
ok(s.steuerCent === 0 && s.hinweise[0].includes("13b"), "§ 13b: 0 € Steuer + Pflichthinweis");
ok(roundCent(-2.5) === -3 && roundCent(2.5) === 3, "kaufmännisch runden symmetrisch");
ok(faelligAm(basis()) === "2026-12-13", "Fälligkeit = Datum + 14 Tage");

// --- Pflichtangaben ---
let p = pruefePflichtangaben(basis({ nummer: "RE-2026-00001" }));
ok(p.ok, "vollständige Rechnung ist ok " + p.errors.join("; "));
p = pruefePflichtangaben(basis({ nummer: "X", leistungVon: "" }));
ok(!p.ok && p.errors.some((e) => e.includes("Nr. 6")), "fehlender Leistungszeitraum blockiert");
p = pruefePflichtangaben(basis({ nummer: "X", firma: { ...firma, ustId: "" } }));
ok(!p.ok && p.errors.some((e) => e.includes("Steuernummer")), "fehlende Steuernummer blockiert");
p = pruefePflichtangaben(basis({ nummer: "X", positionen: [{ bezeichnung: "W", menge: 1, einzelpreisCent: 50000, steuerfall: "K" }] }));
ok(!p.ok && p.errors.some((e) => e.includes("14a")), "igL ohne USt-IdNr. des Kunden blockiert");
p = pruefePflichtangaben(basis({ nummer: "X" }), { ausgeblendet: ["beleg.leistungszeitraum"] });
ok(!p.ok && p.errors.some((e) => e.includes("Layout")), "Layout darf Pflichtfeld nicht ausblenden");
p = pruefePflichtangaben(basis({ nummer: "X", firma: { ...firma, kleinunternehmer: true } }));
ok(!p.ok && p.errors.some((e) => e.includes("Kleinunternehmer")), "Kleinunternehmer mit 19 %-Positionen blockiert");
p = pruefePflichtangaben(basis({ nummer: "X", kunde: { ...kunde, typ: "Behoerde" } }));
ok(!p.ok && p.errors.some((e) => e.includes("Leitweg")), "Behörde ohne Leitweg-ID blockiert");
p = pruefePflichtangaben(basis({ nummer: "X", kunde: { typ: "B2C" }, firma: { ...firma, ustId: "" }, positionen: [{ bezeichnung: "Kleinkram", menge: 1, einzelpreisCent: 10000 }] }));
ok(p.ok && p.warnings.some((w) => w.includes("250")), "Kleinbetragsrechnung bis 250 €");
ok(pruefePflichtangaben({ art: "angebot" }).ok, "Angebot unterliegt nicht § 14");

// --- Festschreiben / Unveränderbarkeit ---
throws(() => festschreiben(basis({ leistungVon: "" }), { nummer: "RE-1" }), /Pflichtangaben/, "Festschreiben blockiert bei Fehlern");
const fest = festschreiben(basis(), { nummer: "RE-2026-00001", now: 1000 });
ok(fest.lockedAt === 1000 && fest.status === "festgeschrieben" && fest.summen.bruttoCent === 114920 && fest.faelligAm === "2026-12-13", "Festschreiben friert Summen ein");
throws(() => aendern(fest, { positionen: [] }), /unveränderbar/, "Positionen nach Festschreiben gesperrt");
throws(() => aendern(fest, { status: "entwurf" }), /zurückgesetzt/, "Status fällt nicht zurück");
ok(aendern(fest, { status: "bezahlt", zahlungen: [{ id: "z1" }] }).status === "bezahlt", "Status/Zahlungen dürfen sich ändern");
throws(() => festschreiben(fest, { nummer: "RE-2" }), /bereits/, "doppeltes Festschreiben verhindert");

// --- Umwandeln / Storno ---
const an = { ...basis({ art: "angebot", nummer: "AN-2026-0001" }), positionen: [...basis().positionen, { id: "b1", bezeichnung: "Bedarf", menge: 1, einzelpreisCent: 100, bedarf: true }, { id: "b2", bezeichnung: "Gewählt", menge: 1, einzelpreisCent: 100, alternativ: true, gewaehlt: true }] };
const re = umwandeln(an, "rechnung", { datum: "2026-12-01" });
ok(re.art === "rechnung" && re.status === "entwurf" && re.vorgaengerIds[0] === "d1" && re.bezugNummer === "AN-2026-0001", "Angebot → Rechnung mit Verweis");
ok(re.positionen.length === 5 && !re.positionen.some((x) => x.bezeichnung === "Bedarf") && re.positionen.some((x) => x.bezeichnung === "Gewählt" && !x.alternativ), "nur gewählte Alternativ-/Bedarfspositionen übernommen");
const st = stornieren(fest, { datum: "2026-12-02" });
const sst = berechne(st);
ok(st.art === "storno" && sst.bruttoCent === -114920, "Storno = exakt negativer Betrag");
ok(pruefePflichtangaben({ ...st, nummer: "RE-2026-00002" }).ok, "Storno erfüllt Pflichtangaben (mit Bezug)");
throws(() => stornieren(basis()), /festgeschriebene/, "Entwurf kann nicht storniert werden");

// --- Nummernkreise ---
ok(formatNumber("RE-{YYYY}-{Counter:5}", 42, "2026-03-07") === "RE-2026-00042", "Muster RE-{YYYY}-{Counter:5}");
ok(formatNumber("{YY}{MM}-{Zaehler}", 7, "2026-03-07") === "2603-7", "Muster {YY}{MM}-{Zaehler}");
ok(counterScope({ reset: "jaehrlich" }, "2026-03-07") === "2026" && counterScope({}, "2026-03-07") === "all" && counterScope({ reset: "monatlich" }, "2026-03-07") === "202603", "Zählbereich");
ok(validateMuster("RE-{Counter}", "jaehrlich").length === 1, "Jahres-Reset ohne Jahr wird abgelehnt");
ok(validateMuster("RE-{YYYY}-{Counter:5}", "jaehrlich").length === 0, "gültiges Muster");
ok(validateMuster("RE-{Kunde}-{Counter}", "").length === 1, "unbekannter Platzhalter im Muster");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
