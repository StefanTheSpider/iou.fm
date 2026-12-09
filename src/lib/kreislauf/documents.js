// Belege des Kreislaufs: Angebot, Auftrag, Rechnung, Gutschrift, Storno (Abschlags-,
// Teil- und Schlussrechnung folgen, sobald das BMF-Schreiben zu Bauleistungen geklärt ist).
//
// Rechenregeln folgen EN 16931 (alle Beträge als ganze Cent):
//   Positionsnetto  = Menge × Einzelpreis − Positionsrabatt        (BT-131)
//   Summe Positionen                                                (BT-106)
//   Belegrabatt je Steuerkategorie (EN 16931 verlangt je Nachlass genau eine Kategorie) (BT-107)
//   Steuerbasis je Kategorie/Satz = Positionen − Rabatt              (BT-116)
//   Steuer je Kategorie = Basis × Satz, gerundet                     (BT-117)
//   Brutto = Netto + Steuer (BT-112), Zahlbetrag = Brutto − bereits gezahlt (BT-115)
import { steuerfall, roundCent } from "./tax.js";

export const ARTEN = {
  angebot: { label: "Angebot", typeCode: null, istRechnung: false },
  auftrag: { label: "Auftragsbestätigung", typeCode: null, istRechnung: false },
  rechnung: { label: "Rechnung", typeCode: "380", istRechnung: true },
  storno: { label: "Stornorechnung", typeCode: "384", istRechnung: true },
  gutschrift: { label: "Gutschrift", typeCode: "381", istRechnung: true },
};

export const STATUS_RANG = {
  entwurf: 0, festgeschrieben: 1, versendet: 2,
  angenommen: 3, abgelehnt: 3, teilbezahlt: 3, bezahlt: 4, storniert: 5,
};

const num = (v) => {
  if (typeof v === "number") return v;
  const n = parseFloat(String(v ?? "").replace(/\./g, "").replace(",", "."));
  return isFinite(n) ? n : 0;
};

// Zählt die Position in die Summen? Titel/Text/Zwischensumme nicht, Alternativ- und
// Bedarfspositionen im Angebot ebenfalls nicht.
export const zaehltMit = (p) => (p.typ || "artikel") === "artikel" && !p.alternativ && !p.bedarf;

export function positionNetto(p) {
  const brutto = roundCent(num(p.menge) * (Number(p.einzelpreisCent) || 0));
  const rabatt = roundCent(brutto * (num(p.rabattProzent) / 100));
  return brutto - rabatt;
}

export function berechne(doc) {
  const positionen = (doc.positionen || []).map((p) => ({ ...p, nettoCent: zaehltMit(p) ? positionNetto(p) : 0 }));
  const gruppen = new Map(); // key "S|19" -> { code, rate, fall, positionen }
  let summePositionen = 0, lohnNetto = 0;
  for (const p of positionen) {
    if (!zaehltMit(p)) continue;
    const f = steuerfall(p.steuerfall);
    const key = `${f.code}|${f.rate}`;
    if (!gruppen.has(key)) gruppen.set(key, { code: f.code, rate: f.rate, fall: p.steuerfall || "S19", positionenCent: 0 });
    gruppen.get(key).positionenCent += p.nettoCent;
    summePositionen += p.nettoCent;
    if (p.istLohn) lohnNetto += p.nettoCent;
  }
  const rabattPct = num(doc.rabattProzent) / 100;
  let rabattGesamt = 0, steuerGesamt = 0, lohnSteuer = 0;
  const steuern = [];
  for (const g of gruppen.values()) {
    const rabatt = roundCent(g.positionenCent * rabattPct);
    const basis = g.positionenCent - rabatt;
    const steuer = roundCent(basis * g.rate / 100);
    rabattGesamt += rabatt; steuerGesamt += steuer;
    steuern.push({ code: g.code, rate: g.rate, fall: g.fall, basisCent: basis, steuerCent: steuer, rabattCent: rabatt });
  }
  steuern.sort((a, b) => b.rate - a.rate || a.code.localeCompare(b.code));
  // § 35a EStG: Arbeitskosten inkl. USt (nach anteiligem Belegrabatt).
  if (lohnNetto) {
    const lohnBasis = lohnNetto - roundCent(lohnNetto * rabattPct);
    const lohnRate = positionen.filter((p) => p.istLohn && zaehltMit(p)).map((p) => steuerfall(p.steuerfall).rate)[0] || 0;
    lohnSteuer = roundCent(lohnBasis * lohnRate / 100);
    lohnNetto = lohnBasis;
  }
  const netto = summePositionen - rabattGesamt;
  const brutto = netto + steuerGesamt;
  const bezahlt = Number(doc.bereitsGezahltCent) || 0;
  // Rundungsbetrag (BT-114): z. B. wenn ein Shop mit Steuer je Zeile rechnet und das
  // Brutto nach EN 16931 um einen Cent abweicht. Zahlbetrag = Brutto + Rundung − gezahlt.
  const rundung = Number(doc.rundungCent) || 0;
  const skontoPct = num(doc.skonto?.prozent) / 100;
  return {
    positionen,
    summePositionenCent: summePositionen,
    rabattCent: rabattGesamt,
    nettoCent: netto,
    steuern,
    steuerCent: steuerGesamt,
    bruttoCent: brutto,
    bereitsGezahltCent: bezahlt,
    rundungCent: rundung,
    offenCent: brutto + rundung - bezahlt,
    skontoCent: skontoPct ? roundCent(brutto * skontoPct) : 0,
    lohnanteil35aCent: lohnNetto ? lohnNetto + lohnSteuer : 0,
    hinweise: [...new Set(steuern.map((s) => steuerfall(s.fall).hinweis).filter(Boolean))],
  };
}

const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const faelligAm = (doc) => (doc.datum ? addDays(doc.datum, Number(doc.zahlungszielTage) || 0) : "");
export const skontoBis = (doc) => (doc.datum && doc.skonto?.tage ? addDays(doc.datum, Number(doc.skonto.tage)) : "");

// Pflichtangaben nach § 14 Abs. 4 UStG (+ § 14a, § 33 UStDV). `ausgeblendet` = Felder, die
// das gewählte Layout nicht anzeigt – ein ausgeblendetes Pflichtfeld blockiert ebenfalls.
export const PFLICHTFELDER_LAYOUT = ["firma.adresse", "kunde.adresse", "firma.steuer", "beleg.datum", "beleg.nummer", "beleg.leistungszeitraum", "summen.steuer", "steuerhinweis"];

export function pruefePflichtangaben(doc, { ausgeblendet = [] } = {}) {
  const errors = [], warnings = [];
  const art = ARTEN[doc.art];
  if (!art?.istRechnung) return { ok: true, errors, warnings };
  const f = doc.firma || {}, k = doc.kunde || {};
  const s = berechne(doc);
  const kleinbetrag = Math.abs(s.bruttoCent) <= 25000; // § 33 UStDV: bis 250 € brutto
  const need = (c, m) => { if (!c) errors.push(m); };

  need(f.name && f.strasse && f.plz && f.ort, "Name und vollständige Anschrift deiner Firma fehlen (§ 14 Abs. 4 Nr. 1 UStG).");
  if (!kleinbetrag) need((k.firma || k.nachname) && k.strasse && k.plz && k.ort, "Name und Anschrift des Kunden fehlen (§ 14 Abs. 4 Nr. 1 UStG).");
  if (!kleinbetrag) need(f.ustId || f.steuernummer, "Steuernummer oder USt-IdNr. deiner Firma fehlt (§ 14 Abs. 4 Nr. 2 UStG).");
  need(doc.datum, "Rechnungsdatum fehlt (§ 14 Abs. 4 Nr. 3 UStG).");
  need(doc.nummer, "Rechnungsnummer fehlt (§ 14 Abs. 4 Nr. 4 UStG).");
  const zeilen = (doc.positionen || []).filter(zaehltMit);
  need(zeilen.length > 0, "Mindestens eine Position ist nötig.");
  zeilen.forEach((p, i) => need(String(p.bezeichnung || "").trim() && num(p.menge) !== 0, `Position ${i + 1}: Bezeichnung und Menge sind Pflicht (§ 14 Abs. 4 Nr. 5 UStG).`));
  need(doc.leistungVon, "Leistungsdatum oder Leistungszeitraum fehlt (§ 14 Abs. 4 Nr. 6 UStG).");
  if (doc.leistungBis && doc.leistungVon && doc.leistungBis < doc.leistungVon) errors.push("Leistungszeitraum: Ende liegt vor dem Beginn.");
  const faelle = new Set(zeilen.map((p) => p.steuerfall || "S19"));
  if (faelle.has("K")) need(k.ustId, "Innergemeinschaftliche Lieferung: USt-IdNr. des Kunden ist Pflicht (§ 14a Abs. 3 UStG).");
  if (faelle.has("K") && f.kleinunternehmer) errors.push("Kleinunternehmer können keine steuerfreie innergemeinschaftliche Lieferung ausweisen.");
  if (f.kleinunternehmer && [...faelle].some((x) => x !== "KU")) errors.push("Kleinunternehmer-Schalter ist an: alle Positionen müssen den Steuerfall „Kleinunternehmer (§ 19 UStG)“ haben.");
  if (!f.kleinunternehmer && faelle.has("KU")) errors.push("Steuerfall „Kleinunternehmer“ ist nur erlaubt, wenn der Kleinunternehmer-Schalter in den Firmendaten an ist.");
  if (doc.grundstuecksleistung && k.typ === "B2C")
    need(doc.aufbewahrungshinweis !== false, "Leistung am Grundstück für Privatkunden: Hinweis auf 2 Jahre Aufbewahrungspflicht ist Pflicht (§ 14 Abs. 4 Nr. 9 UStG).");
  if (doc.art === "storno" || doc.art === "gutschrift") need((doc.vorgaengerIds || []).length || doc.bezugNummer, "Storno/Gutschrift braucht den Bezug auf die ursprüngliche Rechnung.");

  for (const feld of ausgeblendet) {
    if (PFLICHTFELDER_LAYOUT.includes(feld)) errors.push(`Das Layout blendet die Pflichtangabe „${feld}“ aus. Bitte im Designer wieder einblenden.`);
  }
  if (k.typ === "Behoerde" && !k.leitwegId) errors.push("Rechnungen an Behörden brauchen die Leitweg-ID (BR-DE-15).");
  if (k.typ === "B2B" && !k.eRechnungEmail && !k.email) warnings.push("Keine E-Mail-Adresse für den E-Rechnungs-Empfang beim Kunden hinterlegt.");
  if (kleinbetrag) warnings.push("Kleinbetragsrechnung (bis 250 € brutto): vereinfachte Pflichtangaben nach § 33 UStDV.");
  return { ok: errors.length === 0, errors, warnings };
}

// Festschreiben: Summen und Stammdaten werden eingefroren, danach ist der Beleg
// unveränderbar (nur Storno). Die Nummer kommt vorher vom Hub (counters).
export function festschreiben(doc, { nummer, now = Date.now(), ausgeblendet = [] } = {}) {
  if (doc.lockedAt) throw new Error("Beleg ist bereits festgeschrieben.");
  const d = { ...doc, nummer: nummer || doc.nummer };
  const p = pruefePflichtangaben(d, { ausgeblendet });
  if (!p.ok) { const e = new Error("Pflichtangaben fehlen:\n- " + p.errors.join("\n- ")); e.errors = p.errors; throw e; }
  const s = berechne(d);
  return {
    ...d,
    positionen: s.positionen,
    summen: { ...s, positionen: undefined },
    faelligAm: faelligAm(d),
    status: "festgeschrieben",
    lockedAt: now,
    updatedAt: now,
  };
}

// Darf an einem festgeschriebenen Beleg noch etwas geändert werden? Nur Status (monoton)
// und Zahlungen/Versand-Infos.
export const NACH_FESTSCHREIBEN_ERLAUBT = ["status", "zahlungen", "versand", "datevUpload", "updatedAt", "blobs", "hash", "mahnungen"];
export function aendern(doc, patch, now = Date.now()) {
  if (!doc.lockedAt) return { ...doc, ...patch, updatedAt: now };
  const verboten = Object.keys(patch).filter((k) => !NACH_FESTSCHREIBEN_ERLAUBT.includes(k));
  if (verboten.length) throw new Error(`Festgeschriebener Beleg ist unveränderbar (${verboten.join(", ")}). Bitte stornieren.`);
  if (patch.status && (STATUS_RANG[patch.status] ?? 0) < (STATUS_RANG[doc.status] ?? 0) && !(doc.status === "teilbezahlt" && patch.status === "angenommen"))
    throw new Error("Status kann nicht zurückgesetzt werden.");
  return { ...doc, ...patch, updatedAt: now };
}

const neueId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const kopiePositionen = (pos, faktor = 1) => (pos || [])
  .filter((p) => !p.alternativ || p.gewaehlt)
  .filter((p) => !p.bedarf || p.gewaehlt)
  .map((p) => ({ ...p, id: neueId(), alternativ: false, bedarf: false, nettoCent: undefined,
    einzelpreisCent: (p.typ || "artikel") === "artikel" ? faktor * (Number(p.einzelpreisCent) || 0) : p.einzelpreisCent }));

// Angebot -> Auftrag/Rechnung (neuer Entwurf mit Verweis auf den Vorgänger).
export function umwandeln(doc, zielArt, { datum, now = Date.now() } = {}) {
  if (!ARTEN[zielArt]) throw new Error("Unbekannte Belegart.");
  return {
    id: neueId(), art: zielArt, status: "entwurf", nummer: "",
    datum: datum || new Date(now).toISOString().slice(0, 10),
    kundeId: doc.kundeId, kunde: doc.kunde, firma: doc.firma,
    positionen: kopiePositionen(doc.positionen),
    rabattProzent: doc.rabattProzent, zahlungszielTage: doc.zahlungszielTage, skonto: doc.skonto,
    leistungVon: doc.leistungVon || "", leistungBis: doc.leistungBis || "",
    bezug: doc.bezug || "", texte: { ...(doc.texte || {}) }, layoutId: "", sprache: doc.sprache || "de",
    vorgaengerIds: [doc.id], bezugNummer: doc.nummer || "",
    createdAt: now, updatedAt: now,
  };
}

// Storno einer festgeschriebenen Rechnung: neuer Beleg mit negativen Beträgen (Typ 384).
export function stornieren(doc, { datum, now = Date.now() } = {}) {
  if (!doc.lockedAt || !ARTEN[doc.art]?.istRechnung) throw new Error("Nur festgeschriebene Rechnungen können storniert werden.");
  if (doc.status === "storniert") throw new Error("Rechnung ist bereits storniert.");
  return {
    ...umwandeln({ ...doc, positionen: doc.positionen }, "storno", { datum, now }),
    positionen: kopiePositionen(doc.positionen, -1),
    leistungVon: doc.leistungVon, leistungBis: doc.leistungBis,
    texte: { vor: `Storno zur Rechnung ${doc.nummer} vom ${doc.datum}.`, nach: "" },
  };
}

/** Testrechnung (eigener Nummernkreis, wird nie versendet, zählt nirgends mit). */
export const istTestbeleg = (d) => !!d?.test;
// Schutz (nicht abschaltbar): Test- und Entwurfsbelege gehen nie an Kunden, Shopify, Webhooks oder DATEV.
export const belegGesperrt = (d) => !!d && (!!d.test || d.status === "entwurf" || /^TEST/i.test(String(d.nummer || "")) || /test|entwurf/i.test(String(d.titel || "")));
export const dateiGesperrt = (name) => /(^|[^a-zäöü])(test|entwurf)/i.test(String(name || ""));
