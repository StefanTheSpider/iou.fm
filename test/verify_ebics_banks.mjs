// Offline-Prüfung der Bank-Vorlagen und der INI-Brief-Frist.
import { EBICS_BANKS, getEbicsBank, guessEbicsBankId, applyEbicsBankPreset, iniLetterDeadline, daysLeft } from "../src/lib/ebics/banks.js";
import { generateEbicsKeys } from "../src/lib/ebics/keys.js";
import { buildIniLetterHtml } from "../src/lib/ebics/iniLetter.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

ok(new Set(EBICS_BANKS.map((b) => b.id)).size === EBICS_BANKS.length, "Bank-IDs eindeutig");
ok(EBICS_BANKS.every((b) => b.unsupported || b.iniLetter), "Jede unterstützte Bank verlangt einen INI-Brief");
ok(getEbicsBank("qonto").unsupported && getEbicsBank("ing").unsupported, "Qonto und ING als nicht unterstützt markiert");

const vb = applyEbicsBankPreset({}, "volksbank");
ok(vb.hostId === "MULTIVIA" && vb.ebicsUrl === "https://ebics.multivia-suite.de/ebicsweb/ebicsweb", "Volksbank: Host-ID + URL vorbelegt");
const cb = applyEbicsBankPreset({ hostId: "CBKEBIX1", ebicsUrl: "https://x" }, "commerzbank");
ok(!("hostId" in cb) && !("ebicsUrl" in cb) && cb.bankName === "Commerzbank", "Commerzbank: eingetippte Werte bleiben erhalten");

ok(guessEbicsBankId({ hostId: "CBKEBIX1" }) === "commerzbank", "Erkennung Commerzbank über Host-ID");
ok(guessEbicsBankId({ ebicsUrl: "https://ebics.fiducia.de/ebicsweb" }) === "volksbank", "Erkennung Volksbank über alte Fiducia-URL");
ok(guessEbicsBankId({ hostId: "G83-ELKO" }) === "sparkasse", "Erkennung Sparkasse über -ELKO");
ok(guessEbicsBankId({ hostId: "D88-ELKO" }) === "dkb", "DKB vor Sparkasse erkannt");
ok(guessEbicsBankId({ bankId: "hvb", hostId: "CBKEBIX1" }) === "hvb", "Gespeicherte bankId hat Vorrang");

const dl = iniLetterDeadline("2026-12-02T10:00:00Z");
ok(dl.toISOString().startsWith("2026-12-12"), "Frist = Einreichen + 10 Kalendertage");
ok(daysLeft(dl, new Date("2026-12-05T10:00:00Z")) === 7, "Resttage korrekt");
ok(iniLetterDeadline(null) === null && iniLetterDeadline("quatsch") === null, "Keine Frist ohne gültiges Datum");

const keys = await generateEbicsKeys();
const html = buildIniLetterHtml({ bankId: "commerzbank", hostId: "CBKEBIX1", partnerId: "K1", userId: "U1", iniSentAt: "2026-12-02T10:00:00Z" }, keys);
ok(html.includes("40565 2785") && html.includes("DARWIN Scanning"), "INI-Brief: Commerzbank-Empfänger (Fax + Post) aufgedruckt");
ok(html.includes("Hier unterschreiben"), "INI-Brief: Unterschriftsstelle markiert");
ok(html.includes(dl.toLocaleDateString("de-DE")), "INI-Brief: Frist-Datum aufgedruckt");
const html2 = buildIniLetterHtml({ hostId: "X", partnerId: "K1", userId: "U1" }, keys);
ok(!html2.includes("Commerzbank"), "INI-Brief: keine Commerzbank als Standard bei unbekannter Bank");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
