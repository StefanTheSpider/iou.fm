// Navigation (Seitenleiste, Handy-Leiste, Kacheln) und Startseiten-Zahlen.
import { bereiche, einstellungen, handyLeiste, hauptaktion, istErlaubt, leistenEintrag, tabFuerKreislauf, KREISLAUF_SEITEN, alleZiele } from "../src/lib/navigation.js";
import { startZahlen } from "../src/lib/startKacheln.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const admin = { isAdmin: true, isOwner: false, kreislaufOn: true, rechnungOn: true, rechnungZahlungOn: true, payoutLabel: "Erstattungen" };
const user = { isAdmin: false, isOwner: false, kreislaufOn: false, rechnungOn: false, rechnungZahlungOn: false, payoutLabel: "Sammelüberweisung" };

// --- Bereiche --------------------------------------------------------------------------
const ids = (ctx) => bereiche(ctx).flatMap((g) => g.items.map((i) => i.id));
const a = ids(admin);
ok(new Set(a).size === a.length, "keine doppelten Bereiche");
for (const id of ["ar", "zahlungen", "mahnwesen", "kunden", "artikel", "rechnungen", "rechnung", "erstattung", "belege", "lohn", "anfragen", "stornos", "versand", "archiv"])
  ok(a.includes(id), `Admin mit allen Modulen sieht „${id}"`);
ok(bereiche(admin).every((g) => g.items.every((i) => i.label && i.icon && i.kurz)), "jeder Bereich hat Beschriftung, Kurzname und Symbol");
ok(bereiche(admin).flatMap((g) => g.items).every((i) => i.kurz.length <= 12), "Kurznamen passen in die schmale Leiste (≤ 12 Zeichen)");
const u = ids(user);
ok(!u.includes("lohn"), "Mitarbeiter sieht keine Löhne");
ok(!u.some((id) => KREISLAUF_SEITEN[id]), "ohne Modul „Angebote & Rechnungen“ keine Rechnungs-Bereiche");
ok(!u.includes("rechnungen") && !u.includes("rechnung"), "ausgeschaltete Module sind ausgeblendet");
ok(bereiche(user).find((g) => g.id === "ausgaben").items.find((i) => i.id === "erstattung").label === "Sammelüberweisung", "Auszahlungs-Bereich heißt wie der gewählte Modus");
ok(bereiche(user).every((g) => g.items.length > 0), "leere Gruppen werden weggelassen");
ok(JSON.stringify(bereiche(admin)) === JSON.stringify(bereiche(admin)), "Reihenfolge ist fest (nie automatisch umsortiert)");

// --- Einstellungen ---------------------------------------------------------------------
const e = einstellungen(admin).map((x) => x.id);
ok(["firma", "gestaltung", "automatik", "datev", "stammdaten"].every((id) => e.includes(id)), "Einstellungen bündeln Firma, Layout, Automatik, DATEV, Stammdaten");
ok(!einstellungen(admin).some((x) => x.id === "support"), "Support nur für den Owner");
ok(e.includes("extras") && !einstellungen({ ...admin, isAdmin: false }).some((x) => x.id === "extras"), "Extras-Kachel für Admins, nicht für Mitarbeiter");
ok(einstellungen({ ...admin, isOwner: true }).some((x) => x.id === "support"), "Owner sieht Support");
ok(einstellungen(user).length === 0 && !istErlaubt("einstellungen", user), "Mitarbeiter ohne Rechnungs-Modul: keine Einstellungen");
ok(leistenEintrag("firma", admin) === "einstellungen" && leistenEintrag("ar", admin) === "ar", "Einstellungs-Seiten markieren „Einstellungen“ in der Leiste");

// --- Erlaubte Ziele -------------------------------------------------------------------
ok(istErlaubt("start", user) && istErlaubt("erstattung", user), "Start und Erstattungen immer erlaubt");
ok(!istErlaubt("lohn", user) && istErlaubt("lohn", admin), "Löhne nur für Admins erlaubt");
ok(!istErlaubt("stammdaten", user) && istErlaubt("stammdaten", admin), "Stammdaten nur für Admins erlaubt");
ok(!istErlaubt("ar", user) && istErlaubt("ar", admin), "Rechnungen nur mit eingeschaltetem Modul");
ok(!istErlaubt("gibtsnicht", admin), "unbekannte Ziele sind nicht erlaubt");
ok(alleZiele(admin)[0].id === "start", "Start ist das erste Ziel");

// --- Kreislauf-Unterseiten ------------------------------------------------------------
ok(tabFuerKreislauf("belege") === "ar" && tabFuerKreislauf("abgleich") === "zahlungen", "Kreislauf-Ziele werden auf App-Bereiche übersetzt");
ok(tabFuerKreislauf("firma") === "firma" && tabFuerKreislauf("start") === "start" && tabFuerKreislauf("quatsch") === "start", "Firma, Start und Unbekanntes landen richtig");
ok(Object.entries(KREISLAUF_SEITEN).every(([tab, sub]) => tabFuerKreislauf(sub) === tab), "Hin- und Rückweg Kreislauf ↔ Bereich passen zusammen");

// --- Hauptaktion ----------------------------------------------------------------------
ok(hauptaktion(admin)?.label === "Neue Rechnung" && hauptaktion(admin).ziel === "ar", "Hauptaktion „Neue Rechnung“ öffnet Rechnungen");
ok(hauptaktion(user) === null, "ohne Rechnungs-Modul kein grüner Knopf");

// --- Handy-Leiste ---------------------------------------------------------------------
const h = handyLeiste(admin);
ok(h.length === 5 && h[0].id === "start" && h[4].id === "mehr", "Handy-Leiste: Start + 3 + Mehr");
ok(h.map((x) => x.id).join() === "start,ar,zahlungen,erstattung,mehr", "Handy-Leiste: Start, Rechnungen, Zahlungen, Erstattung, Mehr");
ok(h.every((x) => x.label.length <= 12), "Handy-Beschriftungen sind kurz");
const hu = handyLeiste(user);
ok(hu.length === 5 && hu[1].id === "erstattung" && hu[1].label === "Sammel", "Handy-Leiste ohne Rechnungs-Modul nutzt die vorhandenen Bereiche");

// --- Startseiten-Zahlen ---------------------------------------------------------------
const heute = "2026-12-02";
const d = (id, status, datum, cent, extra = {}) => ({ id, art: "rechnung", status, datum, zahlungszielTage: 14, summen: { bruttoCent: cent, offenCent: cent }, kundeId: extra.k || "", createdAt: Date.parse(datum), updatedAt: Date.parse(datum), ...extra });
const data = {
  customers: [{ id: "k1", firma: "Müller GmbH" }, { id: "k2", vorname: "Eva", nachname: "Schmidt" }],
  documents: [
    d("1", "versendet", "2026-11-01", 84000, { k: "k1" }),        // fällig 15.11. → überfällig
    d("2", "teilbezahlt", "2026-11-10", 40000, { summen: { bruttoCent: 60000, offenCent: 40000 }, k: "k2" }), // fällig 24.11.
    d("3", "festgeschrieben", "2026-11-30", 119000),               // fällig 14.12. → offen
    d("4", "bezahlt", "2026-11-01", 5000),
    d("5", "storniert", "2026-10-01", 7000),
    d("6", "entwurf", "2026-12-01", 0, { k: "k1" }),
    { ...d("7", "versendet", "2026-10-01", 999), art: "angebot" },
    { ...d("8", "versendet", "2026-10-01", 999), deleted: true },
  ],
  bankStatements: [
    { id: "t1", betragCent: 84000, status: "BOOK" },
    { id: "t2", betragCent: 5000, status: "BOOK" },
    { id: "t3", betragCent: -2000, status: "BOOK" },
    { id: "t4", betragCent: 1000, status: "PDNG" },
  ],
  matches: [{ transactionId: "t2" }],
  invoices: [{ id: "i1", status: "offen" }, { id: "i2", status: "erledigt" }],
  refunds: [{ id: "r1", status: "offen" }, { id: "r2", status: "offen", deleted: true }],
};
const z = startZahlen(data, heute);
ok(z.ueberfaellig.anzahl === 2 && z.ueberfaellig.cent === 124000, `überfällig: 2 Rechnungen, 1.240 € (${z.ueberfaellig.anzahl}, ${z.ueberfaellig.cent})`);
ok(z.ueberfaellig.aeltesteTage === 17, `älteste seit 17 Tagen (${z.ueberfaellig.aeltesteTage})`);
ok(z.offen.anzahl === 1 && z.offen.cent === 119000, "offen, noch nicht fällig: 1 Rechnung, 1.190 €");
ok(z.zahlungenZuordnen === 1, "nur gebuchte, nicht zugeordnete Zahlungseingänge zählen");
ok(z.eingangOffen === 1 && z.erstattungenOffen === 1, "offene Eingangsrechnungen und Erstattungen gezählt (gelöschte nicht)");
ok(z.entwuerfe.length === 1 && z.entwuerfe[0].id === "6", "Entwurf für „Weiter, wo du aufgehört hast“");
ok(z.zuletztKunden.map((k) => k.name).join() === "Müller GmbH,Eva Schmidt", "zuletzt verwendete Kunden ohne Doppelte, neueste zuerst");
const leer = startZahlen({}, heute);
ok(leer.ueberfaellig.anzahl === 0 && leer.offen.anzahl === 0 && leer.zahlungenZuordnen === 0 && !leer.entwuerfe.length, "leere Daten: alles 0, kein Absturz");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
