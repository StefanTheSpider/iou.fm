// Navigation von iou.fm: EINE Liste aller Bereiche, aus der Seitenleiste (Desktop),
// schmale Leiste (Tablet), untere Leiste + „Mehr" (Handy) und die Kacheln der
// Startseite erzeugt werden. Reine Funktionen, damit sie testbar sind.
//
// ctx = { isAdmin, isOwner, kreislaufOn, rechnungOn, rechnungZahlungOn, payoutLabel }

// Unterseiten des Moduls „Angebote & Rechnungen" (Kreislauf.jsx) als eigene Bereiche.
export const KREISLAUF_SEITEN = {
  ar: "belege",
  zahlungen: "abgleich",
  mahnwesen: "mahnwesen",
  kunden: "kunden",
  artikel: "artikel",
  firma: "firma",
  gestaltung: "gestaltung",
  automatik: "automatik",
  datev: "datev",
};

// Kreislauf-intern benutzte Ziele (gehe("firma") usw.) → App-Bereich.
export function tabFuerKreislauf(sub) {
  if (sub === "start") return "start";
  if (sub === "belege") return "ar";
  if (sub === "abgleich") return "zahlungen";
  return KREISLAUF_SEITEN[sub] ? sub : "start";
}

// Gruppen der Seitenleiste, in fester Reihenfolge (nie automatisch umsortieren).
export function bereiche(ctx = {}) {
  const k = !!ctx.kreislaufOn;
  const gruppen = [
    {
      id: "verkauf", titel: "Verkaufen", items: [
        k && { id: "ar", label: "Rechnungen & Angebote", icon: "doc", text: "Schreiben, festschreiben, versenden" },
        k && { id: "zahlungen", label: "Zahlungseingänge", icon: "bank", text: "Kontoauszug den Rechnungen zuordnen" },
        k && { id: "mahnwesen", label: "Mahnungen", icon: "bell", text: "Überfällige Rechnungen erinnern" },
        k && { id: "kunden", label: "Kunden", icon: "user", text: "Adressen, Zahlungsziel, E-Rechnung" },
        k && { id: "artikel", label: "Leistungen & Artikel", icon: "box", text: "Preise und Steuersätze" },
      ],
    },
    {
      id: "ausgaben", titel: "Bezahlen", items: [
        ctx.rechnungZahlungOn && { id: "rechnungen", label: "Eingangsrechnungen", icon: "inbox", text: "Rechnungen von Lieferanten bezahlen" },
        ctx.rechnungOn && { id: "rechnung", label: "Rechnungsprüfung", icon: "check", text: "Rechnungen prüfen und freigeben" },
        { id: "erstattung", label: ctx.payoutLabel || "Erstattungen", icon: "back", text: "Geld an Kunden zurückzahlen" },
        { id: "belege", label: "Belege", icon: "camera", text: "Quittungen und Belege sammeln" },
      ],
    },
    {
      id: "personal", titel: "Personal", items: [
        ctx.isAdmin && { id: "lohn", label: "Löhne", icon: "people", text: "Gehälter per SEPA auszahlen" },
      ],
    },
    {
      id: "shop", titel: "Shop", items: [
        { id: "bestellungen", label: "Bestellungen", icon: "box", text: "Jede Bestellung mit Zahlstatus und Rechnung" },
        { id: "anfragen", label: "Rückbuchungen", icon: "undo", text: "Rückbuchungen aus dem Shop" },
        { id: "stornos", label: "Stornos", icon: "x", text: "Stornierte Bestellungen" },
        { id: "versand", label: "Versand-Archiv", icon: "truck", text: "Versendete Bestellungen" },
      ],
    },
    {
      id: "ablage", titel: "Ablage", items: [
        { id: "archiv", label: "Archiv", icon: "archive", text: "Erstattungen und Sammelüberweisungen" },
        ctx.rechnungZahlungOn && ctx.isAdmin && { id: "rechnungsarchiv", label: "Rechnungsarchiv", icon: "archive", text: "Bezahlte Eingangsrechnungen (SEPA-Dateien)" },
        ctx.isAdmin && { id: "steuerexport", label: "Export für Steuerberater", icon: "save", text: "Alles als CSV für die Kanzlei" },
      ],
    },
  ];
  const kurz = { ar: "Rechnungen", zahlungen: "Zahlungen", artikel: "Artikel", rechnungen: "Eingang", rechnung: "Prüfung", rechnungsarchiv: "Rg.-Archiv",
    erstattung: ctx.payoutLabel === "Sammelüberweisung" ? "Sammel" : "Erstattung", anfragen: "Rückbuchung", versand: "Versand", steuerexport: "Export" };
  return gruppen
    .map((g) => ({ ...g, items: g.items.filter(Boolean).map((it) => ({ ...it, kurz: kurz[it.id] || it.label, gruppe: g.id })) }))
    .filter((g) => g.items.length);
}

// Einstellungen (Seite mit Kacheln, ganz unten in der Leiste).
export function einstellungen(ctx = {}) {
  const k = !!ctx.kreislaufOn;
  return [
    k && { id: "firma", label: "Firma, Steuer & Nummern", icon: "building", text: "Steht auf jeder Rechnung" },
    k && { id: "gestaltung", label: "Rechnungs-Layout", icon: "brush", text: "Logo, Briefpapier, Texte" },
    k && { id: "automatik", label: "Automatik (Regeln)", icon: "bolt", text: "Wenn-Dann-Regeln, E-Mail-Vorlagen" },
    k && { id: "datev", label: "DATEV", icon: "cloud", text: "Belege an die Steuerkanzlei" },
    ctx.isAdmin && { id: "stammdaten", label: "Stammdaten", icon: "gear", text: "Bankkonten, Benutzer, Shop, Abo" },
    ctx.isAdmin && { id: "extras", label: "Extras", icon: "plus", text: "Sonderwünsche für Ihr Unternehmen" },
    ctx.isOwner && { id: "support", label: "Support", icon: "help", text: "Kundenkonten betreuen" },
  ].filter(Boolean);
}

// Alle Ziele, die man öffnen darf (für Prüfungen und Suche).
export function alleZiele(ctx = {}) {
  return [
    { id: "start", label: "Start", icon: "home" },
    ...bereiche(ctx).flatMap((g) => g.items),
    ...einstellungen(ctx),
  ];
}

export function istErlaubt(tab, ctx = {}) {
  if (tab === "einstellungen") return einstellungen(ctx).length > 0;
  return alleZiele(ctx).some((z) => z.id === tab);
}

// Zu welchem Leisten-Eintrag gehört ein Bereich (für die Markierung „aktiv")?
export function leistenEintrag(tab, ctx = {}) {
  if (einstellungen(ctx).some((z) => z.id === tab)) return "einstellungen";
  return tab;
}

// Die eine Hauptaktion der App (grüner Knopf). null, wenn es keine gibt.
export function hauptaktion(ctx = {}) {
  if (ctx.kreislaufOn) return { id: "neue-rechnung", label: "Neue Rechnung", ziel: "ar", art: "rechnung", taste: "n" };
  return null;
}

// Untere Leiste auf dem Handy: Start + bis zu 3 häufige Bereiche + „Mehr".
const HANDY_PRIO = ["ar", "zahlungen", "erstattung", "rechnungen", "belege", "lohn", "archiv"];
export function handyLeiste(ctx = {}) {
  const ziele = bereiche(ctx).flatMap((g) => g.items);
  const drei = HANDY_PRIO.map((id) => ziele.find((z) => z.id === id)).filter(Boolean).slice(0, 3)
    .map((z) => ({ ...z, label: z.kurz }));
  return [{ id: "start", label: "Start", icon: "home" }, ...drei, { id: "mehr", label: "Mehr", icon: "grid" }];
}
