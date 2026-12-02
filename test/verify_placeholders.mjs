// Platzhalter: Registry vollständig dokumentiert, Syntax (Format, Datumsversatz, Bedingung,
// Schleife), Sicherheit (Escaping, keine Code-Ausführung), Fehlermeldungen mit Vorschlag.
import { readFileSync } from "node:fs";
import { REGISTRY, renderTemplate, validateTemplate, beispielKontext, shiftDate, fmtDate, placeholderDocsMarkdown, findPlaceholder } from "../src/lib/kreislauf/placeholders.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const ctx = beispielKontext();
const R = (t, o) => renderTemplate(t, ctx, o);

// --- Registry ---
const names = REGISTRY.flatMap((e) => [e.name, ...e.alias]);
ok(new Set(names.map((n) => n.toLowerCase())).size === names.length, "keine doppelten Namen/Aliasse");
ok(REGISTRY.every((e) => e.beschreibung && e.beispiel !== undefined && e.gruppe && e.erlaubt.length && typeof e.get === "function"), "jeder Platzhalter hat Beschreibung, Beispiel, Gruppe, Kontext");
const gruppen = new Set(REGISTRY.map((e) => e.gruppe));
for (const g of ["Firma", "Kunde", "Adressen", "Beleg", "Beträge", "Zahlung", "Positionen", "Mahnung", "Datum", "Links"]) ok(gruppen.has(g), `Gruppe ${g} vorhanden`);
const anleitung = readFileSync(new URL("../Bedienungsanleitung.md", import.meta.url), "utf8");
const html = readFileSync(new URL("../docs/anleitung.html", import.meta.url), "utf8");
const fehlt = REGISTRY.filter((e) => !anleitung.includes(`{${e.name}}`));
ok(fehlt.length === 0, "jeder Platzhalter steht in der Bedienungsanleitung" + (fehlt.length ? `: fehlt ${fehlt.slice(0, 5).map((e) => e.name).join(", ")}` : ""));
const fehltHtml = REGISTRY.filter((e) => !html.includes(`{${e.name}}`));
ok(fehltHtml.length === 0, "jeder Platzhalter steht in docs/anleitung.html" + (fehltHtml.length ? `: fehlt ${fehltHtml.slice(0, 5).map((e) => e.name).join(", ")}` : ""));
ok(placeholderDocsMarkdown().includes("| `{Kunde.Vorname}` |"), "Doku wird aus der Registry erzeugt");
ok(findPlaceholder("rechnung.nummer")?.name === "Beleg.Nummer", "Alias + Groß-/Kleinschreibung egal");

// --- Werte & Formate ---
ok(R("{Kunde.AnredeFoermlich},") === "Sehr geehrte Frau Dr. Müller,", "förmliche Anrede");
ok(R("{Kunde.FirmaOderName}") === "Anna Müller", "Firma oder Name (Privatkunde)");
ok(R("{Rechnung.Nummer}") === "RE-2026-00042", "Alias {Rechnung.Nummer}");
ok(R("{Rechnung.Datum:TT.MM.JJJJ}") === "29.11.2026", "Datumsformat TT.MM.JJJJ");
ok(R("{Beleg.Datum:T. MMMM JJJJ}") === "29. November 2026", "Datum ausgeschrieben");
ok(R("KW {Beleg.Datum:KW}/{Beleg.Datum:JJ}") === "KW 48/26", "Kalenderwoche");
ok(R("{Rechnung.Datum+30T}") === "29.12.2026", "Datumsversatz +30T");
ok(R("{Heute+14T}") === "13.12.2026" && R("{Heute-1M}") === "29.10.2026", "{Heute+14T} und {Heute-1M}");
ok(shiftDate("2026-01-31", 1, "M") === "2026-02-28" && shiftDate("2028-01-31", 1, "M") === "2028-02-29", "Monatsende korrekt");
ok(shiftDate("2026-12-28", 1, "W") === "2027-01-04" && shiftDate("2026-02-28", 1, "J") === "2027-02-28", "Wochen/Jahre");
ok(fmtDate("2027-01-01", "KW") === "53", "ISO-KW über Jahreswechsel");
ok(R("{Betrag.Brutto}") === "1.117,11 €", `Betrag mit Währung (${R("{Betrag.Brutto}")})`);
ok(R("{Betrag.Brutto:ohneWährung}") === "1.117,11" && R("{Betrag.Brutto:zahl}") === "1117.11", "Betrag ohne Währung / als Zahl");
ok(renderTemplate("{Betrag.Brutto}", { ...ctx, sprache: "en" }) === "€1,117.11", "Zahlenformat englisch");
ok(R("{Betrag.Lohnanteil35a}") === "523,60 €", "§ 35a-Anteil");
ok(R("{Zahlung.SkontoBetrag} bis {Zahlung.SkontoBis}") === "22,34 € bis 06.12.2026", "Skonto");

// --- Bedingungen ---
ok(R("{wenn Kunde.Firma}Firma{sonst}Privat{/wenn}") === "Privat", "{wenn}…{sonst}");
ok(R("{wenn nicht Kunde.Firma}ohne Firma{/wenn}") === "ohne Firma", "{wenn nicht …}");
ok(R("A{wenn Rabatt} Rabatt!{/wenn}B") === "AB", "{wenn Rabatt} ohne Rabatt leer");
ok(R("{wenn Lieferadresse.Abweichend}Baustelle: {Adresse.Lieferung.Strasse}{/wenn}") === "Baustelle: Gartenweg 5", "abweichende Baustellenadresse");
ok(R("{wenn Privatkunde}{wenn Skonto}beides{/wenn}{/wenn}") === "beides", "verschachtelte Bedingungen");

// --- Schleife ---
const loop = R("{Positionen}{Pos.Nr}|{Pos.Bezeichnung}|{Pos.Menge} {Pos.Einheit}|{Pos.Gesamt}\n{/Positionen}");
const zeilen = loop.split("\n").filter(Boolean);
ok(zeilen[1] === "1|Fliesen 30×60|12,5 m²|498,75 €" && zeilen[3] === "2|Fliesenleger|8 Std.|440,00 €", "Schleife über Positionen mit Nummerierung");
ok(zeilen[0] === "|Material| |", "Titelzeilen erscheinen ohne Nummer");

// --- Leere Werte ---
ok(R("Hallo\nTel.: {Kunde.Telefon}\nTschüss") === "Hallo\nTschüss", "Zeile mit leerem Platzhalter entfällt");
ok(R("{Kunde.Firma}\n{Kunde.Name}") === "Anna Müller", "leere Firmenzeile entfällt");
ok(R("{wenn Rabatt}\nRabatt!\n{/wenn}\nEnde") === "Ende", "Zeilen mit Steuer-Tags hinterlassen keine Leerzeilen");
ok(!R("{Kunde.Telefon}").includes("{"), "kein {…} bleibt stehen");

// --- Sicherheit ---
const bose = { ...ctx, kunde: { ...ctx.kunde, nachname: "<script>alert(1)</script>", firma: "${process.exit(1)}" } };
ok(renderTemplate("{Kunde.Nachname}", bose, { mode: "html" }) === "&lt;script&gt;alert(1)&lt;/script&gt;", "HTML wird in E-Mails escaped");
ok(renderTemplate("{Kunde.Firma}", bose) === "${process.exit(1)}", "kein Code wird ausgeführt");
ok(renderTemplate("{Beleg.Nummer}_{Kunde.Nachname}.pdf", { ...ctx, kunde: { nachname: "a/b:c*?" } }, { mode: "dateiname" }) === "RE-2026-00042_a-b-c-.pdf", "Dateiname wird bereinigt");
ok(R("{{Kunde.Name}") === "{Kunde.Name}", "{{ ergibt eine echte Klammer");

// --- Prüfen ---
let v = validateTemplate("Hallo {Kunde.Vornmae}");
ok(!v.ok && v.errors[0].vorschlag === "Kunde.Vorname" && /Meintest du \{Kunde.Vorname\}/.test(v.errors[0].message), "Tippfehler → Vorschlag „meintest du …“");
ok(v.errors[0].zeile === 1 && v.errors[0].spalte === 7, "Fehlerposition Zeile/Spalte");
v = validateTemplate("{wenn Rabatt}x");
ok(!v.ok && /nicht mit \{\/wenn\}/.test(v.errors[0].message), "offenes {wenn} erkannt");
v = validateTemplate("{Pos.Menge}");
ok(!v.ok && /nur innerhalb/.test(v.errors[0].message), "{Pos.*} außerhalb der Schleife");
v = validateTemplate("{Positionen}{Pos.Bezeichnung}{/Positionen}", "dateiname");
ok(!v.ok, "Schleife im Dateinamen verboten");
v = validateTemplate("{Kunde.Name+3T}");
ok(!v.ok && /Datumsversatz/.test(v.errors[0].message), "Versatz nur bei Datum");
v = validateTemplate("{Betrag.Brutto:euro}");
ok(!v.ok, "unbekanntes Betragsformat");
v = validateTemplate("{Zähler}");
ok(!v.ok && /nicht erlaubt/.test(v.errors[0].message), "{Zähler} nur im Nummernkreis");
v = validateTemplate("Sehr geehrte{wenn Kunde.Firma} Damen und Herren{sonst} {Kunde.AnredeFoermlich}{/wenn},\n{Positionen}{Pos.Nr}. {Pos.Bezeichnung}\n{/Positionen}Fällig am {Rechnung.Datum+14T:TT.MM.JJJJ}");
ok(v.ok, "komplexe gültige Vorlage ist ok " + v.errors.map((e) => e.message).join("; "));
ok(validateTemplate("{Kunde.Name").errors.length === 1, "nicht geschlossene Klammer");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
