// Beleg → Darstellungsmodell für die PDF-Vorlage (src-tauri/kreislauf-pdf/templates/beleg.typ).
//
// Alle Texte und Beträge werden HIER fertig formatiert (deutsche bzw. englische Schreibweise,
// Platzhalter ersetzt). Die Typst-Vorlage setzt nur noch, rechnet nichts. Dadurch ist die
// Logik in Node testbar und PDF und E-Rechnungs-XML stammen aus denselben Zahlen (berechne()).
//
// Pflichtangaben (§ 14 Abs. 4 UStG) stehen bewusst im Infoblock bzw. in den Hinweisen und nicht
// nur in der Fußzeile, weil die Vorlage die Fußzeile ausblendet, sobald ein Briefpapier hinterlegt ist.
import { ARTEN, berechne, faelligAm, skontoBis, zaehltMit } from "./documents.js";
import { renderTemplate, fmtDate, fmtBetrag } from "./placeholders.js";
import { verwendungszweck, vzEinstellung, girocode } from "./verwendungszweck.js";
import { einheitLabel } from "./units.js";
import { steuerfall } from "./tax.js";

export const STILE = {
  klassisch: { label: "Klassisch", schrift: "Libertinus Serif", tabelle: "zebra" },
  modern: { label: "Modern", schrift: "Helvetica Neue", tabelle: "zebra" },
  handwerk: { label: "Handwerk", schrift: "Helvetica Neue", tabelle: "gitter" },
  elegant: { label: "Elegant", schrift: "Libertinus Serif", tabelle: "linien" },
  minimal: { label: "Minimal", schrift: "Helvetica Neue", tabelle: "linien" },
  kompakt: { label: "Kompakt", schrift: "Helvetica Neue", tabelle: "linien", schriftgroesse: 9 },
};

export const STANDARD_LAYOUT = {
  stil: "klassisch", primary: "#1f4e79", akzent: "#1f4e79", textfarbe: "#1a1a1a",
  schrift: "", schriftgroesse: 10, titelgroesse: 16,
  randOben: 25, randLinks: 25, randRechts: 20,
  logoBreite: 40, logoPosition: "rechts", faltmarken: true,
  spalten: { nr: true, menge: true, einheit: true, einzel: true, rabatt: false, steuer: false, gesamt: true },
  tabelle: "",
  fusszeile: true,
};

const LABELS = {
  de: {
    pos: "Pos.", bez: "Bezeichnung", menge: "Menge", einheit: "Einheit", einzel: "Einzelpreis", rabatt: "Rabatt", steuer: "USt.", gesamt: "Gesamt",
    nummer: "Nr.", seite: "Seite", von: "von", zwischensumme: "Zwischensumme",
    datum: { rechnung: "Rechnungsdatum", storno: "Datum", gutschrift: "Datum", angebot: "Angebotsdatum", auftrag: "Datum", mahnung: "Datum" },
    leistung: "Leistungsdatum", leistungszeitraum: "Leistungszeitraum", kundennr: "Kundennummer", bezug: "Ihr Zeichen", ansprechpartner: "Ansprechpartner",
    faellig: "Fällig am", gueltig: "Gültig bis", ustid: "USt-IdNr.", stnr: "Steuernummer", kundeUstid: "Ihre USt-IdNr.", leitweg: "Leitweg-ID", bezugRechnung: "zu Rechnung",
    summePositionen: "Summe Positionen", rabattGesamt: "Rabatt", netto: "Nettobetrag", ust: (r, b) => `USt. ${r} % auf ${b}`, steuerfrei: "Steuerfrei",
    brutto: "Gesamtbetrag", bezahlt: "abzüglich bereits gezahlt", rundung: "Rundung", offen: "Zahlbetrag",
    alternativ: "Alternativposition", bedarf: "Bedarfsposition",
    lohn35a: (b) => `Darin enthaltene Arbeitskosten (§ 35a EStG): ${b} inkl. USt.`,
    aufbewahrung: "Der Leistungsempfänger ist verpflichtet, diese Rechnung zwei Jahre lang aufzubewahren (§ 14b Abs. 1 Satz 5 UStG).",
    skonto: (p, d) => `Bei Zahlung bis ${d} gewähren wir ${p} % Skonto.`, zahlbar: (d) => `Zahlbar bis ${d} ohne Abzug.`,
    tel: "Tel.", gf: "Geschäftsführung", iban: "IBAN", bic: "BIC", verwendungszweck: "Verwendungszweck – bitte genau so angeben", girocode: "Mit Banking-App scannen",
  },
  en: {
    pos: "No.", bez: "Description", menge: "Qty", einheit: "Unit", einzel: "Unit price", rabatt: "Discount", steuer: "VAT", gesamt: "Amount",
    nummer: "No.", seite: "Page", von: "of", zwischensumme: "Subtotal",
    datum: { rechnung: "Invoice date", storno: "Date", gutschrift: "Date", angebot: "Quote date", auftrag: "Date", mahnung: "Date" },
    leistung: "Date of supply", leistungszeitraum: "Period of supply", kundennr: "Customer no.", bezug: "Your reference", ansprechpartner: "Contact",
    faellig: "Due date", gueltig: "Valid until", ustid: "VAT ID", stnr: "Tax number", kundeUstid: "Your VAT ID", leitweg: "Buyer reference", bezugRechnung: "re invoice",
    summePositionen: "Items total", rabattGesamt: "Discount", netto: "Net amount", ust: (r, b) => `VAT ${r} % on ${b}`, steuerfrei: "Tax exempt",
    brutto: "Total", bezahlt: "less amount paid", rundung: "Rounding", offen: "Amount due",
    alternativ: "alternative item", bedarf: "optional item",
    lohn35a: (b) => `Labour costs included (§ 35a EStG): ${b} incl. VAT.`,
    aufbewahrung: "The recipient is obliged to keep this invoice for two years (§ 14b (1) sentence 5 UStG).",
    skonto: (p, d) => `${p} % early payment discount if paid by ${d}.`, zahlbar: (d) => `Payable without deduction by ${d}.`,
    tel: "Phone", gf: "Managing director", iban: "IBAN", bic: "BIC", verwendungszweck: "Payment reference – please quote exactly", girocode: "Scan with your banking app",
  },
};

// Alte Layout-Sätze zum Verwendungszweck (z. B. aus importierten Layouts) auf den Verwendungszweck-Kasten umstellen:
// die Zeile „Bitte … als Verwendungszweck angeben“ entfällt (steht im Kasten), „unter Angabe der Rechnungsnummer“
// nennt jetzt den kompletten Verwendungszweck. Gilt nur für Rechnungen, die noch nicht festgeschrieben sind.
export function verwendungszweckTexte(t = "") {
  return String(t)
    .replace(/^[ \t]*Bitte [^\n]*als Verwendungszweck angeben\.?[ \t]*(\n[ \t]*)*/gim, "")
    .replace(/unter Angabe der Rechnungsnummer/g, "mit dem Verwendungszweck {PaymentReference}");
}
const TITEL_EN = { rechnung: "Invoice", storno: "Cancellation invoice", gutschrift: "Credit note", angebot: "Quotation", auftrag: "Order confirmation", mahnung: "Payment reminder" };

const nb = (s) => String(s ?? "").trim();
const join = (sep, ...xs) => xs.map(nb).filter(Boolean).join(sep);
const nameOf = (k = {}) => k.firma || join(" ", k.vorname, k.nachname) || k.name || "";
export const adresseZeilen = (a = {}) => [a.firma, join(" ", a.titel, a.vorname, a.nachname) || (a.firma ? "" : a.name), a.zusatz, a.strasse, join(" ", a.plz, a.ort), a.land && a.land !== "DE" ? a.land : ""].map(nb).filter(Boolean);
const zahl = (v, sprache) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".")) || 0;
  return new Intl.NumberFormat(sprache === "en" ? "en-GB" : "de-DE", { maximumFractionDigits: 4 }).format(n);
};
const pct = (v, sprache) => (Number(String(v ?? "").replace(",", ".")) ? `${zahl(v, sprache)} %` : "");

// Layout zusammensetzen: Standard ← Stil ← eigene Anpassungen.
export function layoutFuer(layout = {}) {
  const stil = STILE[layout.stil] ? layout.stil : STANDARD_LAYOUT.stil;
  const s = STILE[stil];
  const l = { ...STANDARD_LAYOUT, schrift: s.schrift, tabelle: s.tabelle, ...(s.schriftgroesse ? { schriftgroesse: s.schriftgroesse } : {}), ...layout, stil };
  l.spalten = { ...STANDARD_LAYOUT.spalten, ...(layout.spalten || {}) };
  if (!l.akzent) l.akzent = l.primary;
  for (const k of ["primary", "akzent", "textfarbe"]) if (!/^#[0-9a-f]{6}$/i.test(l[k] || "")) l[k] = STANDARD_LAYOUT[k === "akzent" ? "primary" : k];
  for (const [k, min, max] of [["schriftgroesse", 7, 14], ["titelgroesse", 10, 30], ["randOben", 10, 60], ["randLinks", 10, 40], ["randRechts", 10, 40], ["logoBreite", 10, 90]]) {
    const n = Number(l[k]); l[k] = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : STANDARD_LAYOUT[k];
  }
  return l;
}

// Positionen für die Tabelle: Titel, Text, Zwischensumme und Artikel.
function positionsZeilen(doc, s, ctx, L, sprache) {
  const out = [];
  let nr = 0, seitZwischensumme = 0;
  for (const p of s.positionen) {
    const typ = p.typ || "artikel";
    if (typ === "titel") { out.push({ typ: "titel", bez: nb(p.bezeichnung) }); continue; }
    if (typ === "text") { out.push({ typ: "text", bez: nb(p.bezeichnung || p.langtext) }); continue; }
    if (typ === "zwischensumme") { out.push({ typ: "zwischensumme", bez: nb(p.bezeichnung) || L.zwischensumme, gesamt: fmtBetrag(seitZwischensumme, "", ctx) }); seitZwischensumme = 0; continue; }
    const mit = zaehltMit(p);
    const netto = mit ? p.nettoCent : (() => { const b = Math.round((Number(String(p.menge).replace(",", ".")) || 0) * (Number(p.einzelpreisCent) || 0)); return b - Math.round(b * ((Number(String(p.rabattProzent ?? "").replace(",", ".")) || 0) / 100)); })();
    if (mit) seitZwischensumme += p.nettoCent;
    const f = steuerfall(p.steuerfall);
    out.push({
      typ: "artikel",
      nr: String(++nr),
      bez: nb(p.bezeichnung),
      lang: nb(p.langtext),
      menge: zahl(p.menge, sprache),
      einheit: einheitLabel(p.einheit),
      einzel: fmtBetrag(p.einzelpreisCent, "", ctx),
      rabatt: pct(p.rabattProzent, sprache),
      steuer: f.code === "S" ? `${f.rate} %` : f.code,
      gesamt: fmtBetrag(netto, "", ctx),
      hinweis: p.alternativ ? L.alternativ : p.bedarf ? L.bedarf : "",
    });
  }
  return out;
}

// --- Texte aus dem Layout ------------------------------------------------------
// Ein Layout kann je Belegart eigene Texte haben (layout.texte.rechnung, ….angebot, …),
// dazu „alle“ als Grundlage. Leere Felder fallen auf „alle“ zurück, dann auf den Standard.
// Ein Beleg mit eigenem Text (doc.texte.vor/nach gesetzt, auch "") behält seinen Text.
export const TEXT_ARTEN = { alle: "Alle Belege", rechnung: "Rechnung", angebot: "Angebot", auftrag: "Auftragsbestätigung", gutschrift: "Gutschrift", storno: "Stornorechnung" };
export const STANDARD_TEXTE = {
  de: {
    rechnung: { vor: "{CustomerSalutationFormal},\nfür unsere Leistungen erlauben wir uns zu berechnen:", nach: "{if AmountOpen}Bitte überweisen Sie {AmountOpen} bis {DueDate}.{else}Der Rechnungsbetrag ist bereits bezahlt. Vielen Dank!{/if}" },
    angebot: { vor: "{CustomerSalutationFormal},\nvielen Dank für Ihre Anfrage. Gerne bieten wir Ihnen an:", nach: "Dieses Angebot gilt bis {DocumentDate+30d}." },
  },
  en: {
    rechnung: { vor: "Dear customer,\nwe hereby invoice the following:", nach: "{if AmountOpen}Please transfer {AmountOpen} by {DueDate}.{else}This invoice has already been paid. Thank you!{/if}" },
    angebot: { vor: "Dear customer,\nthank you for your enquiry. We are pleased to offer:", nach: "This quotation is valid until {DocumentDate+30d}." },
  },
};
const voll = (x) => x != null && String(x).trim() !== "";

/** Texte eines Layouts für eine Belegart und Sprache (ohne Standard-Rückfall). */
export function layoutTexte(layout = {}, art = "rechnung", sprache = "de") {
  const t = layout?.texte || {};
  const en = sprache === "en";
  const feld = (k) => {
    for (const quelle of [t[art], t.alle]) {
      const v = quelle?.[en ? k + "En" : k];
      if (voll(v)) return v;
    }
    return undefined;
  };
  const zahlart = [...(t[art]?.zahlartTexte || []), ...(t.alle?.zahlartTexte || [])].filter((z) => voll(z?.text));
  return {
    titel: feld("titel"), betreff: feld("betreff"), vor: feld("vor"), nach: feld("nach"),
    fussSpalten: [1, 2, 3, 4].map((n) => feld("fuss" + n) ?? (n === 1 ? feld("fuss") : undefined)),
    infoZeilen: feld("infoZeilen"), dateiname: feld("dateiname"), absender: feld("absender"),
    zahlartTexte: zahlart, ustHinweise: { ...(t.alle?.ustHinweise || {}), ...(t[art]?.ustHinweise || {}) },
  };
}

/** Alle Texte eines Belegs fertig gerendert: Reihenfolge Beleg → Layout → Standard. */
export function belegTexte(doc, layout = {}, ctx = {}) {
  const art = doc.art || "rechnung";
  const lang = ctx.sprache || (doc.sprache === "en" ? "en" : "de");
  const lt = layoutTexte(layout, art, lang);
  const std = STANDARD_TEXTE[lang][art === "auftrag" ? "angebot" : art] || {};
  const roh = (k) => (doc.texte && doc.texte[k] != null ? doc.texte[k] : lt[k] ?? std[k] ?? "");
  const pick = (k) => (art === "rechnung" && (k === "vor" || k === "nach") ? verwendungszweckTexte(roh(k)) : roh(k));
  const zahlartIst = String(doc.bestellung?.zahlart || doc.zahlart || "").toLowerCase();
  const zahlart = lt.zahlartTexte.filter((z) => !voll(z.wenn) || zahlartIst.includes(String(z.wenn).toLowerCase())).map((z) => renderTemplate(z.text, ctx)).filter(voll);
  return {
    vor: renderTemplate(pick("vor"), ctx),
    nach: renderTemplate(pick("nach"), ctx),
    titel: doc.titel || (voll(lt.titel) ? renderTemplate(lt.titel, ctx).trim() : ""),
    betreff: voll(doc.betreff) ? doc.betreff : voll(lt.betreff) ? renderTemplate(lt.betreff, ctx).trim() : (voll(lt.vor) || voll(lt.nach) ? "" : doc.bezug || ""),
    zahlart,
    fuss: lt.fussSpalten.filter(voll).map((sp) => renderTemplate(sp, ctx).split("\n").map((x) => x.trim()).filter(Boolean)).filter((sp) => sp.length),
    info: voll(lt.infoZeilen) ? renderTemplate(lt.infoZeilen, ctx).split("\n").map((z) => { const i = z.indexOf(":"); return i > 0 ? [z.slice(0, i).trim(), z.slice(i + 1).trim()] : ["", z.trim()]; }).filter(([, v]) => v) : [],
    absender: voll(lt.absender) ? renderTemplate(lt.absender, ctx).trim() : "",
    dateiname: voll(lt.dateiname) ? renderTemplate(lt.dateiname, ctx).replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|\r\n]+/g, "-").trim() : "",
    ustHinweise: Object.fromEntries(Object.entries(lt.ustHinweise || {}).filter(([, v]) => voll(v)).map(([k, v]) => [k, renderTemplate(v, ctx)])),
  };
}

/**
 * @param {object} doc     Beleg (festgeschrieben oder Entwurf)
 * @param {object} opt     { firma, layout, sprache, heute, mahnung, links }
 * @returns {object}       Daten-JSON für beleg.typ
 */
export function belegZuPdfDaten(doc, { firma, layout = {}, sprache, heute, mahnung, links } = {}) {
  const f = doc.firma || firma || {};
  const k = doc.kunde || {};
  const lang = (sprache || doc.sprache || k.sprache || "de") === "en" ? "en" : "de";
  const L = LABELS[lang];
  const art = doc.art || "rechnung";
  const s = doc.summen?.positionen ? doc.summen : berechne(doc);
  const sumPos = doc.summen?.positionen ? doc.positionen : s.positionen;
  const calc = { ...s, positionen: sumPos || berechne(doc).positionen };
  const ctx = { doc, firma: f, kunde: k, heute, sprache: lang, mahnung, links };
  const d = (iso) => (iso ? fmtDate(iso, "TT.MM.JJJJ", lang) : "");
  const lay = layoutFuer(layout);

  const info = [];
  // Nummer immer zeigen; ein Entwurf hat noch keine (sie wird beim Festschreiben vergeben).
  info.push([lang === "en" ? TITEL_EN[art] ? `${TITEL_EN[art]} no.` : "No." : `${ARTEN[art]?.label || "Beleg"}-Nr.`, doc.nummer || (lang === "en" ? "Draft" : "Entwurf")]);
  info.push([L.datum[art] || L.datum.rechnung, d(doc.datum)]);
  if (ARTEN[art]?.istRechnung && doc.leistungVon) {
    info.push(doc.leistungBis && doc.leistungBis !== doc.leistungVon
      ? [L.leistungszeitraum, `${d(doc.leistungVon)} – ${d(doc.leistungBis)}`]
      : [L.leistung, d(doc.leistungVon)]);
  }
  if (k.nr) info.push([L.kundennr, k.nr]);
  if (doc.bezugNummer && (art === "storno" || art === "gutschrift")) info.push([L.bezugRechnung, doc.bezugNummer]);
  if (doc.ihrZeichen || doc.bestellnummer) info.push([L.bezug, doc.ihrZeichen || doc.bestellnummer]);
  if (k.typ === "Behoerde" && k.leitwegId) info.push([L.leitweg, k.leitwegId]);
  if (k.ustId && k.typ !== "B2C") info.push([L.kundeUstid, k.ustId]);
  if (f.ansprechpartner) info.push([L.ansprechpartner, f.ansprechpartner]);
  if (ARTEN[art]?.istRechnung) {
    // § 14 Abs. 4 Nr. 2 UStG: immer sichtbar, auch wenn ein Briefpapier die Fußzeile ersetzt.
    if (f.ustId) info.push([L.ustid, f.ustId]);
    else if (f.steuernummer) info.push([L.stnr, f.steuernummer]);
    const due = doc.faelligAm || faelligAm(doc);
    if (due && doc.zahlungszielTage !== "" && art === "rechnung") info.push([L.faellig, d(due)]);
  }
  if (art === "angebot" && doc.gueltigBis) info.push([L.gueltig, d(doc.gueltigBis)]);

  // Summenblock
  const summen = [];
  if (calc.rabattCent) {
    summen.push([L.summePositionen, fmtBetrag(calc.summePositionenCent, "", ctx)]);
    summen.push([`${L.rabattGesamt}${doc.rabattProzent ? ` ${pct(doc.rabattProzent, lang)}` : ""}`, fmtBetrag(-calc.rabattCent, "", ctx)]);
  }
  summen.push([L.netto, fmtBetrag(calc.nettoCent, "", ctx)]);
  for (const t of calc.steuern || []) {
    if (t.code === "S") summen.push([L.ust(zahl(t.rate, lang), fmtBetrag(t.basisCent, "", ctx)), fmtBetrag(t.steuerCent, "", ctx)]);
    else if (calc.steuern.length > 1) summen.push([`${L.steuerfrei} (${t.code})`, fmtBetrag(0, "", ctx)]);
  }
  summen.push([L.brutto, fmtBetrag(calc.bruttoCent, "", ctx), !calc.bereitsGezahltCent && !calc.rundungCent]);
  if (calc.rundungCent) summen.push([L.rundung, fmtBetrag(calc.rundungCent, "", ctx)]);
  if (calc.bereitsGezahltCent || calc.rundungCent) {
    if (calc.bereitsGezahltCent) summen.push([L.bezahlt, fmtBetrag(-calc.bereitsGezahltCent, "", ctx)]);
    summen.push([L.offen, fmtBetrag(calc.offenCent, "", ctx), true]);
  }

  // Hinweise: Steuerhinweise (Pflicht), § 35a, Aufbewahrung, Zahlungsbedingungen
  const hinweise = [...(calc.hinweise || [])];
  if (calc.lohnanteil35aCent > 0 && k.typ === "B2C") hinweise.push(L.lohn35a(fmtBetrag(calc.lohnanteil35aCent, "", ctx)));
  if (doc.grundstuecksleistung && k.typ === "B2C" && doc.aufbewahrungshinweis !== false) hinweise.push(L.aufbewahrung);
  if (art === "rechnung") {
    const due = doc.faelligAm || faelligAm(doc);
    if (doc.skonto?.prozent && doc.skonto?.tage) hinweise.push(L.skonto(zahl(doc.skonto.prozent, lang), d(skontoBis(doc))));
  }

  // Fußzeile (wird bei Briefpapier ausgeblendet)
  const b = f.bank || {};
  const fuss = lay.fusszeile === false ? [] : [
    [f.name, f.strasse, join(" ", f.plz, f.ort)],
    [f.telefon ? `${L.tel} ${f.telefon}` : "", f.email, f.web],
    [b.name, b.iban ? `${L.iban} ${b.iban}` : "", b.bic ? `${L.bic} ${b.bic}` : ""],
    [join(" ", f.registergericht, f.hrb), f.geschaeftsfuehrer ? `${L.gf}: ${f.geschaeftsfuehrer}` : "", f.ustId ? `${L.ustid} ${f.ustId}` : f.steuernummer ? `${L.stnr} ${f.steuernummer}` : ""],
  ].map((sp) => sp.map(nb).filter(Boolean)).filter((sp) => sp.length);

  // Festgeschriebene Belege nutzen die beim Festschreiben gerenderten Texte (unverändert),
  // Entwürfe und Vorschau rendern live aus Beleg + Layout.
  const live = belegTexte(doc, layout, ctx);
  const fest = doc.texteGerendert || {};
  const T = { ...live, ...Object.fromEntries(Object.entries(fest).filter(([, v]) => v != null)) };
  const textVor = T.vor;
  const textNach = T.nach;
  // Eigene USt-Hinweise ersetzen den Standardtext des Steuerfalls.
  for (const [fall, text] of Object.entries(T.ustHinweise || {})) {
    const std = steuerfall(fall)?.hinweis;
    if (!std) continue;
    for (let i = 0; i < hinweise.length; i++) if (hinweise[i] === std) hinweise[i] = text;
  }
  for (const z of T.zahlart || []) hinweise.push(z);
  // Automatischer Satz „Zahlbar bis … ohne Abzug.“ nur, wenn weder Beleg noch Layout einen eigenen Schlusstext haben:
  // Ein eigener Schlusstext regelt die Zahlungsbedingungen selbst, es kommt nichts dazu.
  if (art === "rechnung" && !(doc.skonto?.prozent && doc.skonto?.tage) && !voll(textNach)) {
    const due = doc.faelligAm || faelligAm(doc);
    if (due && doc.zahlungszielTage !== "") hinweise.push(L.zahlbar(d(due)));
  }
  // Eigene Fußspalten (1–4) ersetzen die automatische Fußzeile.
  if ((T.fuss || []).length && lay.fusszeile !== false) fuss.splice(0, fuss.length, ...T.fuss);
  for (const z of T.info || []) info.push(z);
  // Testrechnung: Titel immer „Testrechnung“, egal was das Layout vorgibt.
  const titel = doc.test ? (lang === "en" ? "Test invoice" : "Testrechnung") : T.titel || (lang === "en" ? TITEL_EN[art] || "Document" : ARTEN[art]?.label || (art === "mahnung" ? "Zahlungserinnerung" : "Beleg"));

  const { fusszeile: _fz, ...layoutOut } = lay;
  return {
    layout: { ...layoutOut, schrift: lay.schrift || STILE[lay.stil].schrift },
    sprache: lang,
    labels: Object.fromEntries(Object.entries(L).filter(([, v]) => typeof v === "string")),
    titel,
    nummer: doc.nummer || "",
    firma: f.name || "",
    absenderzeile: nb(T.absender) || join(" · ", f.name, f.strasse, join(" ", f.plz, f.ort)),
    empfaenger: adresseZeilen({ ...k, firma: k.firma, name: nameOf(k) }).join("\n"),
    info: info.filter(([, v]) => nb(v)),
    betreff: nb(T.betreff),
    // Kasten unter dem Titel und GiroCode: nur bei Rechnungen mit offenem Betrag (bezahlte brauchen keinen Verwendungszweck).
    ...zahlhilfe(doc, f, art, calc, lang, L),
    textVor,
    positionen: positionsZeilen(doc, calc, ctx, L, lang),
    summen,
    hinweise,
    textNach,
    fuss,
  };
}

function zahlhilfe(doc, f, art, calc, lang, L) {
  const offen = calc.offenCent ?? calc.bruttoCent;
  if (art !== "rechnung" || !(offen > 0)) return { verwendungszweck: "" };
  const e = vzEinstellung(f), vz = verwendungszweck(doc, lang, f);
  // Entwurf ohne Nummer: kein QR-Code (der Verwendungszweck ist noch nicht endgültig).
  const qr = e.girocode !== false && doc.nummer ? girocode({ name: f.bank?.inhaber || f.name, iban: f.bank?.iban, bic: f.bank?.bic, betragCent: offen, text: vz }) : "";
  return { verwendungszweck: e.kasten !== false ? vz : "", ...(qr ? { girocode: qr, qrCode: L.girocode } : {}) };
}

// Dateiname des PDFs, z. B. "Rechnung RE-2026-00042.pdf"
const pdfDateinameRoh = (doc) => (doc.texteGerendert?.dateiname ? `${doc.texteGerendert.dateiname}.pdf` : `${(doc.test ? "Testrechnung" : ARTEN[doc.art]?.label || "Beleg")} ${doc.nummer || "Entwurf"}`.replace(/[\\/:*?"<>|]+/g, "-").trim() + ".pdf");
// Testrechnungen sind schon am Dateinamen erkennbar.
export const pdfDateiname = (doc) => { const n = pdfDateinameRoh(doc); return doc.test && !/test/i.test(n) ? `Testrechnung ${n}` : n; };
