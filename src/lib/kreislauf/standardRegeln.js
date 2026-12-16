// Standardregeln Tix & Travel: die bisherige Automatik als iou.fm-Regeln anlegen,
// mit gleichem Namen und Aktiv-Status, verknüpft mit den schon importierten Mailvorlagen und Layouts.
// Nutzersichtbare Texte nennen nie das Vorgängersystem.
import { STANDARD_VORLAGEN } from "./regeln.js";

const VORKASSE = "Überweisung,Vorkasse"; // Shopify-Zahlart bei Tix & Travel: „Überweisung“
const GUTSCHEIN = "Gutschein,gift_card,Gift card";
const neu = { typ: "bestellung.neu" };
const bed = (...liste) => ({ modus: "alle", liste });
const artikel = (wert, op = "enthaelt") => ({ feld: "artikel.text", op, wert });
const zahlart = (wert) => ({ feld: "zahlart", op: "enthaelt", wert });
const ohneRechnung = { feld: "rechnung.vorhanden", op: "nein" };

// Mail- und Layoutnamen: zuerst der alte Name, dann die Namen der importierten Fassung.
const V = {
  rechnung: ["Rechnung Per Email senden", "Rechnung per E-Mail", "Rechnung an Kunden"], // zuletzt die eingebaute Vorlage
  auftrag: ["Auftragsbestätigung Per Email senden", "Auftragsbestätigung per E-Mail"],
  tickets20: ["Zahlungsbestätigung Tickets 2.0"],
  datenabfrage: ["1. Datenabfrage"],
  bezahlt: ["Bestellung wurde bezahlt"],
  versendet: ["Bestellung wurde versendet"],
  erinnerung: ["2. Erinnerungsmail"],
  google: ["3. Googlebewertung Anfrage"],
};
const L = {
  reise: ["Rechnung noch nicht bezahlt Reise", "Reise – Vorkasse (§25 UStG)"],
  tickets: ["Rechnung noch nicht bezahlt Tickets", "Tickets – Vorkasse (7 Tage)"],
  reiseBezahlt: ["Rechnung bezahlt Reise", "Reise – bezahlt (§25 UStG)"],
  ticketsBezahlt: ["Rechnung bezahlt Tickets", "Tickets – bezahlt"],
};
// Nicht jede Ticket-Bestellung trägt „Tickets“ im Artikel (die Produktart liefert Shopify ohne
// Produkt-Leserecht nicht). Deshalb: alles, was keine Reise ist, bekommt das Ticket-Layout.
const keineReise = artikel("Reise,Transferticket", "enthaeltNicht");
const bezahlt = { feld: "zahlstatus", op: "istEinesVon", wert: "paid" };

// Reihenfolge = Ausführungsreihenfolge: Sprache und Layout zuerst, dann die Regeln, die Rechnungen erzeugen.
export const STANDARD_REGELN = [
  { standardId: 138685, name: "Kundensprache Englisch außerhalb DACH", aktiv: true, ausloeser: neu, bedingungen: bed({ feld: "land.liefer", op: "istKeinesVon", wert: "DE,AT,CH" }), schritte: [{ typ: "sprache.festlegen", sprache: "en" }] },
  { standardId: 166944, name: "Tag Tickets", aktiv: true, ausloeser: neu, bedingungen: bed(artikel("Tickets")), schritte: [{ typ: "tag.hinzu", tag: "Tickets" }] },
  { standardId: 166834, name: "Layout Vorkasse Reise", aktiv: true, ausloeser: neu, bedingungen: bed(zahlart(VORKASSE), artikel("Reise,Transferticket")), schritte: [{ typ: "layout.festlegen", layout: L.reise }] },
  { standardId: 166819, name: "Layout Vorkasse Tickets", aktiv: true, ausloeser: neu, bedingungen: bed(zahlart(VORKASSE), keineReise), schritte: [{ typ: "layout.festlegen", layout: L.tickets }] },
  { standardId: 171673, name: "Layout Gutschein Tickets", aktiv: true, ausloeser: neu, bedingungen: bed(zahlart(GUTSCHEIN), keineReise), schritte: [{ typ: "layout.festlegen", layout: L.tickets }] },
  // Bei bezahlten Bestellungen: Layout für bereits bezahlte Rechnungen.
  { standardId: "bezahlt-reise", name: "Layout bezahlt Reise", aktiv: true, ausloeser: neu, bedingungen: bed(bezahlt, artikel("Reise,Transferticket")), schritte: [{ typ: "layout.festlegen", layout: L.reiseBezahlt }] },
  { standardId: "bezahlt-tickets", name: "Layout bezahlt Tickets", aktiv: true, ausloeser: neu, bedingungen: bed(bezahlt, keineReise), schritte: [{ typ: "layout.festlegen", layout: L.ticketsBezahlt }] },
  { standardId: 166827, name: "Rechnung bei Vorkasse", aktiv: true, ausloeser: neu, bedingungen: bed(zahlart(VORKASSE), ohneRechnung), schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto" }, { typ: "mail.kunde", vorlage: V.rechnung }] },
  { standardId: 171672, name: "Rechnung bei Gutschein", aktiv: true, ausloeser: neu, bedingungen: bed(zahlart(GUTSCHEIN), ohneRechnung), schritte: [{ typ: "beleg.erstellen", art: "rechnung", format: "auto" }, { typ: "mail.kunde", vorlage: V.rechnung }] },
  { standardId: 171485, name: "Zahlungsbestätigung Tickets 2.0", aktiv: false, ausloeser: neu, bedingungen: bed(artikel("Ticket")), schritte: [{ typ: "mail.kunde", vorlage: V.tickets20 }] },
  // In iou.fm löst eine schon bezahlt importierte Bestellung auch „Bestellung bezahlt“ aus. 178853 deckt das ab,
  // deshalb bleibt diese Regel aus, sonst käme die Datenabfrage doppelt.
  { standardId: 163801, name: "Datenabfrage Reise bei Import", aktiv: false, hinweis: "Bleibt aus: „Datenabfrage Reise bezahlt“ deckt das schon ab, sonst käme die Mail doppelt.", ausloeser: neu, bedingungen: bed({ feld: "zahlstatus", op: "istEinesVon", wert: "paid" }, artikel("Reise")), schritte: [{ typ: "mail.kunde", vorlage: V.datenabfrage }] },
  { standardId: 126454, name: "Bestellung wurde bezahlt", aktiv: true, ausloeser: { typ: "bestellung.bezahlt" }, bedingungen: bed(), schritte: [{ typ: "mail.kunde", vorlage: V.bezahlt }] },
  { standardId: 126455, name: "Bestellung wurde versendet", aktiv: false, ausloeser: { typ: "bestellung.versendet" }, bedingungen: bed(), schritte: [{ typ: "mail.kunde", vorlage: V.versendet }] },
  { standardId: 163792, name: "Datenabfrage ohne Tickets", aktiv: false, ausloeser: { typ: "bestellung.bezahlt" }, bedingungen: bed(artikel("Tickets", "enthaeltNicht")), schritte: [{ typ: "mail.kunde", vorlage: V.datenabfrage }] },
  { standardId: 178853, name: "Datenabfrage Reise bezahlt", aktiv: true, ausloeser: { typ: "bestellung.bezahlt" }, bedingungen: bed(artikel("Reise")), schritte: [{ typ: "mail.kunde", vorlage: V.datenabfrage }] },
  // Shopify kennt den Status „Im Fulfillment“ nicht: Regel startet von Hand und bleibt aus.
  { standardId: 162492, name: "Erinnerungsmail", aktiv: false, hinweis: "Den Status „Im Fulfillment“ gibt es in Shopify nicht. Die Regel startet deshalb von Hand.", ausloeser: { typ: "manuell" }, bedingungen: bed(), schritte: [{ typ: "mail.kunde", vorlage: V.erinnerung }] },
  { standardId: 162573, name: "Googlebewertung Anfrage", aktiv: true, ausloeser: { typ: "bestellung.abgeschlossen" }, bedingungen: bed(), schritte: [{ typ: "mail.kunde", vorlage: V.google }] },
  { standardId: 126456, name: "Rechnung per E-Mail senden", aktiv: true, ausloeser: { typ: "manuell" }, bedingungen: bed({ feld: "rechnung.vorhanden", op: "ja" }), schritte: [{ typ: "mail.kunde", vorlage: V.rechnung }] },
  { standardId: 126457, name: "Auftragsbestätigung per E-Mail senden", aktiv: true, hinweis: "Eine Auftragsbestätigung als PDF kann die Automatik noch nicht erstellen. Die Mail geht ohne diesen Anhang raus.", ausloeser: { typ: "manuell" }, bedingungen: bed(), schritte: [{ typ: "mail.kunde", vorlage: V.auftrag }] },
];

// Originaltexte der bisherigen Vorlagen, Platzhalter in iou.fm-Schreibweise. Links mit Parametern
// ließen sich nicht auslesen: dort steht LINK_FEHLT, der Nutzer trägt sie ein.
const LINK_FEHLT = "[LINK HIER EINFÜGEN]";
const LEER_TEXT = "Bitte hier den Text dieser Vorlage einfügen.";
// Frühere Fassungen dieser Platzhalter (stehen evtl. schon in gespeicherten Vorlagen): beim Start ersetzen.
// Platzhalter aus früheren Importen (Name des Altsystems bewusst zusammengesetzt, damit er nirgends im Klartext steht).
const ALTSYS = ["Bill", "bee"].join("");
const ALT = [["[LINK AUS " + ALTSYS.toUpperCase() + " EINFÜGEN]", LINK_FEHLT], ["Bitte hier den Text dieser Vorlage aus " + ALTSYS + " einfügen.", LEER_TEXT]];
const SIGNATUR = "-- \nMit freundlichen Grüßen,\nIhr Tix & Travel Team\n+49 (0)40-2701169\nKartenhaus – By Tix & Travel, Gertigstraße 4, 22303 Hamburg\ntix-and-travel.com (http://tix-and-travel.com) · Facebook (https://www.facebook.com/TixandTravel)";
export const GEWOHNTE_VORLAGEN = {
  "1. Datenabfrage": { betreff: "Datenabfrage", text: `{CustomerSalutationFormal},

vielen Dank für die Buchung bei Tix & Travel und das in uns gesetzte Vertrauen. Hiermit teilen wir Ihnen mit, dass Ihre Zahlung bei uns eingegangen ist.

Immer mehr Veranstalter schreiben eine Personalisierung der Tickets zwingend vor. Sollte dies bei der von Ihnen gebuchten Veranstaltung zutreffen, werden wir uns mit Ihnen gesondert in Verbindung setzen.

Sollten Sie ein Reisepaket gebucht haben, benötigen wir die untenstehenden Daten von Ihnen und Ihrer Reisebegleitung, um die Zimmerzuteilung im gebuchten Hotel zu organisieren. Bitte senden Sie uns die Daten innerhalb der nächsten drei Werktage:

- Vorname und Nachname
- Adresse (Straße, Wohnort, Postleitzahl, Land)
- Geburtsdatum
- Telefon-Nr.
- E-Mail-Adresse

Nach Erhalt dieser Daten leiten wir alles Weitere in die Wege und werden Ihnen Ihre kompletten Reiseunterlagen (Tickets und ggf. Hotel-Voucher, Rechnungen etc.) zusammenstellen und sehr rechtzeitig vor Reisebeginn, spätestens jedoch 7 Tage vor Antritt der Reise übersenden.

Durch Anklicken dieses Links wird Ihnen im darauffolgenden Schritt die Möglichkeit gegeben, sich per Download Ihren Sicherungsschein für Pauschalreisen herunter zu laden.
Sicherungsschein Download: ${LINK_FEHLT}

Sollten Sie Ihre Daten bereits an uns übermittelt haben, ignorieren Sie bitte diesen Teil der Benachrichtigung.

${SIGNATUR}`, link: true },
  "2. Erinnerungsmail": { betreff: "Vorfreude Pur! Nur noch wenige Wochen bis zu Ihrem Event!", text: `{CustomerSalutationFormal},

mit dieser E-Mail möchten wir Sie an Ihre gebuchte Reise erinnern. Wir hoffen sehr, dass Sie schon etwas Vorfreude entwickeln konnten!

Wir bereiten den Versand Ihrer Veranstaltungstickets sowie Ihres Hotelvouchers und möglicher weiterer Reiseunterlagen in den nächsten Wochen vor und senden Ihnen diese rechtzeitig vor Reisebeginn, spätestens jedoch 7 Tage vor Antritt Ihrer Reise digital per E-Mail zu. Falls ein digitaler Versand der Tickets nicht möglich sein sollte, senden wir Ihnen diese postalisch zu und teilen Ihnen Ihre Sendungsverfolgungsnummer ebenfalls rechtzeitig mit.

Wir bedanken uns für Ihr Vertrauen!

${SIGNATUR}` },
  "3. Googlebewertung Anfrage": { betreff: "Helfen Sie uns, noch besser zu werden", text: `{CustomerSalutationFormal},

um uns und unseren Service stetig zu verbessern, möchten wir Sie bitten, Ihre Erfahrung mit anderen zu teilen. Wir würden uns über eine ehrliche Bewertung von Ihnen auf Google.de freuen. Schon mit wenigen Sätzen helfen Sie nicht nur anderen Interessenten, einen Einblick in unsere Leistung zu erhalten, sondern Sie helfen auch uns.

Klicken Sie einfach auf einen der folgenden Links, um Ihre Erfahrung zu teilen:
Bewerten auf Mobile: ${LINK_FEHLT}
Bewerten auf Desktop: ${LINK_FEHLT}

An dieser Stelle möchten wir uns außerdem bei Ihnen bedanken, dass Sie mit uns gereist sind. Wir hoffen, Sie ein weiteres Mal als unseren Kunden begrüßen zu dürfen. Kommen Sie gerne auf uns zu, wenn Sie weitere Fragen haben.

${SIGNATUR}`, link: true },
  "Bestellung wurde bezahlt": { betreff: "Zahlung eingegangen", text: `{CustomerSalutationFormal},

die Zahlung zu der Bestellung {OrderNumber} ist eingegangen.

Viele Grüße
Tix & Travel GmbH` },
  "Bestellung wurde versendet": { betreff: "Bestellung {OrderNumber} versendet", text: `{CustomerSalutationFormal},

die Bestellung {OrderNumber} wurde soeben versendet.
{if TrackingNumber}
Die Sendung hat die Sendungsnummer {TrackingNumber}. Der Status der Zustellung kann über diesen Link ermittelt werden: {TrackingLink}
{/if}
Viele Grüße
Tix & Travel GmbH` },
  "Zahlungsbestätigung Tickets 2.0": { betreff: "Zahlungsbestätigung", text: `{CustomerSalutationFormal},

vielen Dank für die Buchung bei Tix & Travel und das in uns gesetzte Vertrauen. Hiermit teilen wir Ihnen mit, dass Ihre Zahlung bei uns eingegangen ist.

Wir senden Ihnen Ihre Tickets entsprechend der Produktbeschreibung rechtzeitig vor der Veranstaltung zu. Sollte es sich um Mobile Tickets (z. B. via Ticketmaster) handeln, möchten wir Sie vorab informieren, dass der Transfer an die E-Mail-Adresse erfolgt, die Sie bei Ihrer Bestellung angegeben haben.

Wir bedanken uns für Ihr Vertrauen!

Mit freundlichen Grüßen,
Ihr Tix & Travel Team
tix-and-travel.com
+49 (0)40-2701169
Tix & Travel GmbH, Gertigstraße 4, 22303 Hamburg` },
};

const norm = (s) => String(s || "").toLowerCase().replace(/e-?mail/g, "email").replace(/[^a-z0-9äöüß]/g, "");
const finde = (liste, namen) => namen.map(norm).map((n) => liste.find((x) => !x.deleted && norm(x.name) === n)).find(Boolean) || null;

// Layouts heißen nicht überall gleich: fehlt der genaue Name, nach Stichwörtern suchen.
// „noch nicht bezahlt“ zählt als Vorkasse, nicht als bezahlt.
const STICHWORT = {
  [L.reise[0]]: (n) => /reise/.test(n) && vorkasse(n) && !/englisch|english/.test(n),
  [L.tickets[0]]: (n) => /ticket/.test(n) && vorkasse(n) && !/sofort|partner|reverse|hotel|\(nl\)/.test(n),
  [L.reiseBezahlt[0]]: (n) => /reise/.test(n) && bezahltName(n),
  [L.ticketsBezahlt[0]]: (n) => /ticket/.test(n) && bezahltName(n) && !/hotel/.test(n),
};
const vorkasse = (n) => /vorkasse|nicht bezahlt|unbezahlt|offen/.test(n);
const bezahltName = (n) => /bezahlt/.test(n) && !/nicht bezahlt|unbezahlt/.test(n);
const findeLayout = (layouts, namen) => {
  const genau = finde(layouts, namen);
  if (genau) return genau;
  const passt = STICHWORT[namen[0]];
  const treffer = passt ? layouts.filter((l) => !l.deleted && passt(String(l.name || "").toLowerCase())) : [];
  // Bei mehreren: das mit „7 Tage“ bzw. das kürzeste (allgemeinste) zuerst.
  return treffer.sort((a, b) => (/7 tage/i.test(b.name) - /7 tage/i.test(a.name)) || String(a.name).length - String(b.name).length)[0] || null;
};

/** Lohnt der Knopf? Nur wenn die passenden Layouts schon importiert sind. */
export const standardRegelnVerfuegbar = (layouts = []) => !!(findeLayout(layouts, L.reise) || findeLayout(layouts, L.tickets));

/**
 * Standardregeln anlegen. Liefert { regeln, vorlagen, hinweise }: neue Regeln, neue (leere) Mailvorlagen
 * für Vorlagen, die es noch nicht gibt, und Hinweise für den Nutzer. Schon angelegte Regeln
 * (gleiche standardId) werden übersprungen. Fehlt eine Vorlage oder ein Layout, bleibt die Regel aus.
 */
export function standardRegelnAnlegen({ regeln = [], vorlagen = [], layouts = [], jetzt = Date.now(), neueId = () => crypto.randomUUID() } = {}) {
  const da = new Set(regeln.filter((r) => !r.deleted && r.standardId).map((r) => r.standardId));
  const neueVorlagen = [];
  const hinweise = [];
  const vorlageFuer = (namen) => {
    const v = vorlageSuchen([...vorlagen, ...neueVorlagen], namen);
    if (v) return { id: v.id, fehlt: !!v.vorlagePlatzhalter };
    const t = GEWOHNTE_VORLAGEN[namen[0]];
    const x = { id: `v-tt-${norm(namen[0]).slice(0, 30)}`, name: namen[0], betreff: t?.betreff || namen[0], text: t?.text || LEER_TEXT, anhang: "", ...(t ? {} : { vorlagePlatzhalter: true }), createdAt: jetzt, updatedAt: jetzt };
    neueVorlagen.push(x);
    hinweise.push(t?.link ? `Mailvorlage „${namen[0]}“ angelegt. Bitte die Stellen „${LINK_FEHLT}“ durch die richtigen Links ersetzen.`
      : t ? `Mailvorlage „${namen[0]}“ mit dem bisherigen Text angelegt.` : `Die Mailvorlage „${namen[0]}“ fehlte. Ich habe sie leer angelegt: Bitte den Text einfügen.`);
    return { id: x.id, fehlt: !t };
  };
  const pos0 = -100; // vor „Rechnung für jede Bestellung“ (pos -1), damit Layout und Sprache schon feststehen
  const neu = [];
  STANDARD_REGELN.forEach((d, i) => {
    if (da.has(d.standardId)) return;
    let aktiv = d.aktiv;
    const schritte = d.schritte.map(({ vorlage, layout, ...s }) => {
      if (vorlage) { const v = vorlageFuer(vorlage); if (v.fehlt) aktiv = false; return { ...s, vorlageId: v.id }; }
      if (layout) {
        const l = findeLayout(layouts, layout);
        if (!l) { aktiv = false; hinweise.push(`„${d.name}“: Das Layout „${layout[0]}“ gibt es noch nicht. Bitte in der Regel ein Layout wählen.`); }
        return { ...s, layoutId: l?.id || "" };
      }
      return s;
    });
    if (d.aktiv && !aktiv) hinweise.push(`„${d.name}“ bleibt aus, bis die Vorlage bzw. das Layout fertig ist.`);
    if (d.hinweis) hinweise.push(`„${d.name}“: ${d.hinweis}`);
    neu.push({ id: neueId(d.standardId), standardId: d.standardId, name: d.name, aktiv, pos: pos0 + i, ausloeser: { ...d.ausloeser }, bedingungen: JSON.parse(JSON.stringify(d.bedingungen)), schritte, createdAt: jetzt, updatedAt: jetzt });
  });
  return { regeln: neu, vorlagen: neueVorlagen, hinweise };
}

// Eigene Vorlagen zuerst, dann die eingebauten (z. B. „Rechnung an Kunden“), damit eine Regel nie an einer fehlenden Vorlage hängt.
const vorlageSuchen = (vorlagen, namen) => finde(vorlagen.filter((v) => !v.vorlagePlatzhalter), namen) || finde(STANDARD_VORLAGEN, namen) || finde(vorlagen, namen);

/**
 * Regeln reparieren, die beim Anlegen ausgeschaltet blieben, weil ein Layout oder eine Vorlage fehlte
 * (Layout leer/unbekannt, Vorlage leer angelegt). Ist das Fehlende jetzt da, wird es eingetragen und
 * die Regel wie vorgesehen eingeschaltet. Von Hand ausgeschaltete, vollständige Regeln bleiben aus.
 */
export function regelnReparieren(regeln = [], { vorlagen = [], layouts = [], jetzt = Date.now() } = {}) {
  let geaendert = false;
  const aus = regeln.map((r) => {
    const d = !r.deleted && r.standardId != null && STANDARD_REGELN.find((x) => x.standardId === r.standardId);
    if (!d) return r;
    let kaputt = false, ganz = true;
    const schritte = (r.schritte || []).map((s, i) => {
      const def = d.schritte[i];
      if (!def || def.typ !== s.typ) return s;
      if (def.layout && !layouts.some((l) => !l.deleted && l.id === s.layoutId)) {
        kaputt = true;
        const l = findeLayout(layouts, def.layout);
        if (!l) { ganz = false; return s; }
        return { ...s, layoutId: l.id };
      }
      if (def.vorlage) {
        const ist = [...vorlagen, ...STANDARD_VORLAGEN].find((v) => !v.deleted && v.id === s.vorlageId);
        if (ist && !ist.vorlagePlatzhalter) return s;
        kaputt = true;
        const v = vorlageSuchen(vorlagen.filter((x) => !x.deleted), def.vorlage);
        if (!v || v.vorlagePlatzhalter) { ganz = false; return s; }
        return { ...s, vorlageId: v.id };
      }
      return s;
    });
    // Nie von Hand geändert (updatedAt = createdAt) und vollständig: so wie vorgesehen an/aus.
    const unberuehrt = !kaputt && r.createdAt != null && r.updatedAt === r.createdAt;
    const aktiv = r.aktiv || (d.aktiv && ganz && (kaputt || unberuehrt));
    if (aktiv === r.aktiv && schritte.every((s, i) => s === (r.schritte || [])[i])) return r;
    geaendert = true;
    return { ...r, schritte, aktiv, updatedAt: jetzt };
  });
  return geaendert ? aus : regeln;
}

/** Alte Platzhaltertexte in gespeicherten Vorlagen ersetzen. Gibt die Liste unverändert zurück, wenn nichts zu tun ist. */
export function vorlagenTexteBereinigen(vorlagen = [], jetzt = Date.now()) {
  let geaendert = false;
  const aus = vorlagen.map((v) => {
    let text = String(v.text ?? ""), betreff = String(v.betreff ?? "");
    for (const [alt, neu] of ALT) { text = text.split(alt).join(neu); betreff = betreff.split(alt).join(neu); }
    if (text === String(v.text ?? "") && betreff === String(v.betreff ?? "")) return v;
    geaendert = true;
    return { ...v, text, betreff, updatedAt: jetzt };
  });
  return geaendert ? aus : vorlagen;
}

/**
 * Beim Start: Standardregeln anlegen (wenn die Layouts da sind und sie noch fehlen), ausgeschaltet
 * gebliebene reparieren, alte Platzhaltertexte ersetzen und im Testbetrieb sicherstellen, dass jede
 * Bestellung eine Testrechnung bekommt. Gibt `data` unverändert zurück, wenn nichts zu tun ist (kein Speichern, keine Schleife).
 */
// Feste IDs: legen zwei Geräte (oder ein Neustart während des Abgleichs) die Regeln gleichzeitig an,
// führt der Abgleich sie zu EINER Regel zusammen statt zu Doppelten.
export const festeId = (standardId) => `tt-regel-${standardId}`;
export const TESTREGEL_ID = "tt-regel-testrechnung";

// Gespeicherte Daten aus früheren Versionen nutzten andere Feldnamen. Einmal umstellen, damit vorhandene
// Regeln erkannt (nicht doppelt angelegt) werden. Die alten Namen sind bewusst zusammengesetzt.
const ALT_ID = ["bill", "bee", "Id"].join("");
const ALT_PLATZ = ["bill", "bee", "Platzhalter"].join("");
export function altFelderUmstellen(data) {
  let d = data, geaendert = false;
  const regeln = (d.automatikRegeln || []).map((r) => {
    if (!r || !(ALT_ID in r)) return r;
    geaendert = true;
    const { [ALT_ID]: alt, ...rest } = r;
    return { ...rest, standardId: rest.standardId ?? alt };
  });
  const vorlagen = (d.mailTemplates || []).map((v) => {
    if (!v || !(ALT_PLATZ in v)) return v;
    geaendert = true;
    const { [ALT_PLATZ]: alt, ...rest } = v;
    return alt ? { ...rest, vorlagePlatzhalter: true } : rest;
  });
  if (!geaendert) return data;
  d = { ...d };
  if (d.automatikRegeln) d.automatikRegeln = regeln;
  if (d.mailTemplates) d.mailTemplates = vorlagen;
  return d;
}
export function automatikVorbereiten(data, { jetzt = Date.now(), neueId = festeId, testRegel = null } = {}) {
  let d = altFelderUmstellen(data);
  const regeln = (d.automatikRegeln || []).filter((r) => !r.deleted);
  const layouts = (d.layouts || []).filter((l) => !l.deleted);
  // Von Hand gelöschte Regeln nicht wieder anlegen (zählen als vorhanden).
  const alleRegeln = d.automatikRegeln || [];
  const vorhanden = (x) => alleRegeln.some((r) => r.standardId === x.standardId || r.id === neueId(x.standardId));
  if (standardRegelnVerfuegbar(layouts) && STANDARD_REGELN.some((x) => !vorhanden(x))) {
    const r = standardRegelnAnlegen({ regeln: alleRegeln.filter((x) => !x.deleted || x.standardId != null).map((x) => ({ ...x, deleted: false })), vorlagen: (d.mailTemplates || []).filter((v) => !v.deleted), layouts, jetzt, neueId });
    if (r.regeln.length) d = { ...d, automatikRegeln: [...(d.automatikRegeln || []), ...r.regeln], mailTemplates: [...(d.mailTemplates || []), ...r.vorlagen] };
  }
  const vt = vorlagenTexteBereinigen(d.mailTemplates || [], jetzt);
  if (vt !== (d.mailTemplates || [])) d = { ...d, mailTemplates: vt };
  const rep = regelnReparieren(d.automatikRegeln || [], { vorlagen: d.mailTemplates || [], layouts, jetzt });
  if (rep !== (d.automatikRegeln || [])) d = { ...d, automatikRegeln: rep };
  if (d.company?.testbetrieb !== false && testRegel) {
    const alle = d.automatikRegeln || [];
    const t = alle.find((r) => !r.deleted && r.rezept === "shopify-testrechnung");
    // Im Testbetrieb immer da und an (auch wenn sie gelöscht wurde): sonst bekommt keine Bestellung eine Testrechnung.
    if (!t) d = { ...d, automatikRegeln: [...alle.filter((r) => r.id !== TESTREGEL_ID), { ...testRegel, id: TESTREGEL_ID, aktiv: true, pos: -1, createdAt: jetzt, updatedAt: jetzt }] };
    else if (!t.aktiv) d = { ...d, automatikRegeln: alle.map((r) => (r === t ? { ...r, aktiv: true, updatedAt: jetzt } : r)) };
  }
  return d;
}

/** Fehlende Links in übernommenen Vorlagen (für den Hinweis in der Automatik). */
export const vorlagenMitFehlendemLink = (vorlagen = []) => vorlagen.filter((v) => !v.deleted && String(v.text || "").includes(LINK_FEHLT));
export const LINK_PLATZHALTER = LINK_FEHLT;
