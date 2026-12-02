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
for (const g of ["Firma", "Kunde", "Adressen", "Rechnung & Beleg", "Bestellung & Shop", "Beträge", "Zahlung", "Positionen", "Mahnung", "Daten & Fristen", "Links"]) ok(gruppen.has(g), `Gruppe ${g} vorhanden`);
const anleitung = readFileSync(new URL("../Bedienungsanleitung.md", import.meta.url), "utf8");
const html = readFileSync(new URL("../docs/anleitung.html", import.meta.url), "utf8");
const fehlt = REGISTRY.filter((e) => !anleitung.includes(`{${e.name}}`));
ok(fehlt.length === 0, "jeder Platzhalter steht in der Bedienungsanleitung" + (fehlt.length ? `: fehlt ${fehlt.slice(0, 5).map((e) => e.name).join(", ")}` : ""));
const fehltHtml = REGISTRY.filter((e) => !html.includes(`{${e.name}}`));
ok(fehltHtml.length === 0, "jeder Platzhalter steht in docs/anleitung.html" + (fehltHtml.length ? `: fehlt ${fehltHtml.slice(0, 5).map((e) => e.name).join(", ")}` : ""));
ok(placeholderDocsMarkdown().includes("| `{CustomerFirstName}` |"), "Doku wird aus der Registry erzeugt");
ok(findPlaceholder("rechnung.nummer")?.name === "DocumentNumber" && findPlaceholder("belegnummer")?.name === "DocumentNumber" && findPlaceholder("Beleg_Nummer")?.name === "DocumentNumber", "frühere Namen + Groß-/Kleinschreibung egal");
ok(REGISTRY.every((e) => /^[A-Z][A-Za-z0-9]*$/.test(e.name)), "alle Namen in CamelCase ohne Punkt und Unterstrich");

// --- Werte & Formate ---
ok(R("{CustomerSalutationFormal},") === "Sehr geehrte Frau Dr. Müller,", "förmliche Anrede");
ok(R("{CustomerCompanyOrName}") === "Anna Müller", "Firma oder Name (Privatkunde)");
ok(R("{DocumentNumber}") === "RE-2026-00042", "Alias {DocumentNumber}");
ok(R("{DocumentDate:DD.MM.YYYY}") === "29.11.2026", "Datumsformat TT.MM.JJJJ");
ok(R("{DocumentDate:T. MMMM YYYY}") === "29. November 2026", "Datum ausgeschrieben");
ok(R("KW {DocumentDate:KW}/{DocumentDate:YY}") === "KW 48/26", "Kalenderwoche");
ok(R("{DocumentDate+30d}") === "29.12.2026", "Datumsversatz +30T");
ok(R("{Today+14d}") === "13.12.2026" && R("{Today-1m}") === "29.10.2026", "{Today+14d} und {Today-1m}");
ok(shiftDate("2026-01-31", 1, "M") === "2026-02-28" && shiftDate("2028-01-31", 1, "M") === "2028-02-29", "Monatsende korrekt");
ok(shiftDate("2026-12-28", 1, "W") === "2027-01-04" && shiftDate("2026-02-28", 1, "J") === "2027-02-28", "Wochen/Jahre");
ok(fmtDate("2027-01-01", "KW") === "53", "ISO-KW über Jahreswechsel");
ok(R("{AmountGross}") === "1.117,11 €", `Betrag mit Währung (${R("{AmountGross}")})`);
ok(R("{AmountGross:noCurrency}") === "1.117,11" && R("{AmountGross:number}") === "1117.11", "Betrag ohne Währung / als Zahl");
ok(renderTemplate("{AmountGross}", { ...ctx, sprache: "en" }) === "€1,117.11", "Zahlenformat englisch");
ok(R("{AmountLaborCost35a}") === "523,60 €", "§ 35a-Anteil");
ok(R("{EarlyPaymentDiscountAmount} bis {EarlyPaymentDiscountUntil}") === "22,34 € bis 06.12.2026", "Skonto");

// --- Bedingungen ---
ok(R("{if CustomerCompany}Firma{else}Privat{/if}") === "Privat", "{wenn}…{else}");
ok(R("{if not CustomerCompany}ohne Firma{/if}") === "ohne Firma", "{wenn nicht …}");
ok(R("A{if HasDiscount} Rabatt!{/if}B") === "AB", "{if HasDiscount} ohne Rabatt leer");
ok(R("{if HasDifferentDeliveryAddress}Baustelle: {DeliveryStreet}{/if}") === "Baustelle: Gartenweg 5", "abweichende Baustellenadresse");
ok(R("{if IsPrivateCustomer}{if HasEarlyPaymentDiscount}beides{/if}{/if}") === "beides", "verschachtelte Bedingungen");

// --- Schleife ---
const loop = R("{Items}{ItemPosition}|{ItemTitle}|{ItemQuantity} {ItemUnit}|{ItemTotal}\n{/Items}");
const zeilen = loop.split("\n").filter(Boolean);
ok(zeilen[1] === "1|Fliesen 30×60|12,5 m²|498,75 €" && zeilen[3] === "2|Fliesenleger|8 Std.|440,00 €", "Schleife über Positionen mit Nummerierung");
ok(zeilen[0] === "|Material| |", "Titelzeilen erscheinen ohne Nummer");

// --- Leere Werte ---
ok(R("Hallo\nTel.: {CustomerPhone}\nTschüss") === "Hallo\nTschüss", "Zeile mit leerem Platzhalter entfällt");
ok(R("{CustomerCompany}\n{CustomerName}") === "Anna Müller", "leere Firmenzeile entfällt");
ok(R("{if HasDiscount}\nRabatt!\n{/if}\nEnde") === "Ende", "Zeilen mit Steuer-Tags hinterlassen keine Leerzeilen");
ok(!R("{CustomerPhone}").includes("{"), "kein {…} bleibt stehen");

// --- Sicherheit ---
const bose = { ...ctx, kunde: { ...ctx.kunde, nachname: "<script>alert(1)</script>", firma: "${process.exit(1)}" } };
ok(renderTemplate("{CustomerLastName}", bose, { mode: "html" }) === "&lt;script&gt;alert(1)&lt;/script&gt;", "HTML wird in E-Mails escaped");
ok(renderTemplate("{CustomerCompany}", bose) === "${process.exit(1)}", "kein Code wird ausgeführt");
ok(renderTemplate("{DocumentNumber}_{CustomerLastName}.pdf", { ...ctx, kunde: { nachname: "a/b:c*?" } }, { mode: "dateiname" }) === "RE-2026-00042_a-b-c-.pdf", "Dateiname wird bereinigt");
ok(R("{{CustomerName}") === "{CustomerName}", "{{ ergibt eine echte Klammer");

// --- Prüfen ---
let v = validateTemplate("Hallo {CustomerFirstNmae}");
ok(!v.ok && v.errors[0].vorschlag === "CustomerFirstName" && /Meintest du \{CustomerFirstName\}/.test(v.errors[0].message), "Tippfehler → Vorschlag „meintest du …“");
ok(v.errors[0].zeile === 1 && v.errors[0].spalte === 7, "Fehlerposition Zeile/Spalte");
v = validateTemplate("{if HasDiscount}x");
ok(!v.ok && /nicht mit \{\/if\}/.test(v.errors[0].message), "offenes {if} erkannt");
v = validateTemplate("{ItemQuantity}");
ok(!v.ok && /nur innerhalb/.test(v.errors[0].message), "{Pos.*} außerhalb der Schleife");
v = validateTemplate("{Items}{ItemTitle}{/Items}", "dateiname");
ok(!v.ok, "Schleife im Dateinamen verboten");
v = validateTemplate("{CustomerName+3d}");
ok(!v.ok && /Datumsversatz/.test(v.errors[0].message), "Versatz nur bei Datum");
v = validateTemplate("{AmountGross:euro}");
ok(!v.ok, "unbekanntes Betragsformat");
v = validateTemplate("{Counter}");
ok(!v.ok && /nicht erlaubt/.test(v.errors[0].message), "{Counter} nur im Nummernkreis");
v = validateTemplate("Sehr geehrte{if CustomerCompany} Damen und Herren{else} {CustomerSalutationFormal}{/if},\n{Items}{ItemPosition}. {ItemTitle}\n{/Items}Fällig am {DocumentDate+14d:DD.MM.YYYY}");
ok(v.ok, "komplexe gültige Vorlage ist ok " + v.errors.map((e) => e.message).join("; "));
ok(validateTemplate("{Kunde.Name").errors.length === 1, "nicht geschlossene Klammer");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
