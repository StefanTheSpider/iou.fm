// Automatik: Wenn-Dann-Regeln laufen auf dem Hub, z. B.
// „neue Shopify-Bestellung → Rechnung erstellen → per Mail an den Kunden“.
//
// WICHTIG – bewusste Ausnahme vom Ende-zu-Ende-Prinzip, nur nach ausdrücklicher Freigabe:
// Damit der Hub ohne laufende App Rechnungen bauen und senden kann, lädt die App ein
// „Automatik-Paket“ hoch (Firmendaten, Layouts mit Bildern, Nummernkreise, Vorlagen, Regeln,
// Kunden-Stammdaten, Postfach-Zugang). Es liegt auf dem Hub mit dem Server-Schlüssel
// verschlüsselt (AES-GCM, wie der Shopify-Token). Ausschalten löscht alles.
// Erzeugte Belege (Daten, PDF, XML) liegen im „Eingang“, bis die App sie in ihr E2E-Dokument
// übernommen und quittiert hat; danach bleibt nur das Protokoll.
//
// Regel-Logik, Shopify-Übernahme, Belege, E-Rechnung und Platzhalter sind DIESELBEN Module wie
// in der App (src/lib/…) – der Docker-Build kopiert sie mit (server/Dockerfile).
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { REZEPTE, STANDARD_VORLAGEN, AUSLOESER, ausloeserPasst, plane, probelauf, fortsetzen, zeitplanFaellig, formatFuerKunde, ausfuehrungsSchluessel, SCHRITTE, sortiereRegeln, regelFingerabdruck, warumKeinLayout } from "../src/lib/kreislauf/regeln.js";
import { ORDER_INVOICE_FIELDS, ORDER_LIST_FIELDS, bestellungKurz, shopifySuche, passtZurSuche, bestellungAusShopify, kundeAusBestellung, rechnungAusBestellung, gutschriftAusErstattung, beispielBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";
import { belegGesperrt, festschreiben, stornieren, faelligAm } from "../src/lib/kreislauf/documents.js";
import { mahnwesenConfig, mahnungErstellen, mahnungZuPdfDaten, mahnTextKontext, mahnDateiname } from "../src/lib/kreislauf/mahnung.js";
import { counterScope, formatNumber, serieForArt, DEFAULT_SERIES, testSerie } from "../src/lib/kreislauf/numbers.js";
import { renderTemplate } from "../src/lib/kreislauf/placeholders.js";
import { aktiveExtras } from "../src/lib/extras/index.js";
import { belegZuPdfDaten, pdfDateiname, layoutTexte, belegTexte } from "../src/lib/kreislauf/pdfModel.js";
import { buildEInvoice } from "../src/lib/einvoice/index.js";
import { sendeSmtp, pruefeSmtp } from "./smtp.mjs";
import { renderPdfCli, pdfVerfuegbar } from "./pdfcli.mjs";
import { categorize, normalizeOrder } from "./shopify.mjs";

const API_VERSION = "2024-10";
const MAX_PROTOKOLL = 2000;
const MAX_EINGANG = 500;
const EMAIL = /^[^\s@<>"(),;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const datei = (h, id) => path.join(h.DATA_DIR, "automatik", `${id}.json`);
const iso = () => new Date().toISOString();
const b64 = (u8) => Buffer.from(u8).toString("base64");
const TAG = 86400000;
// Mahnungen nur, wenn die App den Zahlungsstand (Bank/EBICS läuft nur in der App) vor höchstens so vielen Tagen geschickt hat.
export const ZAHLSTAND_MAX_TAGE = 3;
const heuteBerlin = (d = new Date()) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const stundeBerlin = (d = new Date()) => Number(new Date(d).toLocaleString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false })) % 24;
const tageZwischen = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / TAG);
const de = (isoTag) => (isoTag ? isoTag.split("-").reverse().join(".") : "");
const euro = (c) => (Number(c || 0) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

// ------------------------------------------------------------------ Speicher ---
export async function lade(h, id) {
  const roh = await h.readJson(datei(h, id));
  if (!roh) return null;
  if (roh.enc) { const t = h.dec(roh.enc); return t ? JSON.parse(t) : null; }
  return roh;
}
export async function speichere(h, id, st) {
  st.protokoll = (st.protokoll || []).slice(-MAX_PROTOKOLL);
  await fs.mkdir(path.dirname(datei(h, id)), { recursive: true });
  const text = JSON.stringify(st);
  const enc = h.enc(text);
  await h.writeJson(datei(h, id), enc && enc !== text ? { enc } : st);
}
const leer = () => ({ v: 1, aktiv: false, paket: null, protokoll: [], erledigt: {}, warteschlange: [], belege: {}, eingang: [], neueKunden: [], gesehen: {}, markierungen: {}, vorgaben: {}, zeitplanLetzter: {}, letzterAbruf: null, posten: null, mahnungen: {} });

function log(st, e) {
  st.protokoll.push({ at: iso(), ...e });
  const kurz = `${e.ergebnis} ${e.regelName || ""} ${e.objekt || ""} ${e.text || ""}`.slice(0, 200);
  console.log(`[automatik] ${kurz}`); // ohne Kundendaten: Objekt ist nur „Bestellung 1001“
}

// ------------------------------------------------------------------ Shopify ---
async function gql(zugang, query, variables, fetchImpl = fetch) {
  const r = await fetchImpl(`https://${zugang.domain}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": zugang.token },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`Shopify ${r.status}`);
  const j = await r.json();
  if (j.errors?.length) throw new Error(`Shopify: ${j.errors[0].message}`);
  return j.data;
}
export async function holeBestellung(zugang, orderId, fetchImpl, { tagCfg } = {}) {
  const gid = String(orderId).startsWith("gid://") ? orderId : `gid://shopify/Order/${orderId}`;
  const d = await gql(zugang, `query($id: ID!) { order(id: $id) { ${ORDER_INVOICE_FIELDS} } }`, { id: gid }, fetchImpl);
  if (!d?.order) return null;
  const b = bestellungAusShopify(d.order, { shop: zugang.domain });
  // Dieselbe Kategorie wie im Shopify-Abgleich und in der Steuerberater-Datei (Spalte „Kategorie“).
  if (tagCfg) b.kategorie = categorize(normalizeOrder(d.order), tagCfg);
  return b;
}
/** Alle Bestellungen zur Suche `q`, seitenweise (je 50) bis `maxSeiten`. */
async function holeAlle(zugang, q, sortKey, fetchImpl, maxSeiten = 20) {
  const alle = [];
  let nach = null;
  for (let i = 0; i < maxSeiten; i++) {
    const d = await gql(zugang, `query($q: String!, $nach: String) { orders(first: 50, after: $nach, query: $q, sortKey: ${sortKey}) { pageInfo { hasNextPage endCursor } edges { node { ${ORDER_INVOICE_FIELDS} } } } }`, { q, nach }, fetchImpl);
    alle.push(...(d?.orders?.edges || []).map((e) => bestellungAusShopify(e.node, { shop: zugang.domain })));
    if (!d?.orders?.pageInfo?.hasNextPage) break;
    nach = d.orders.pageInfo.endCursor;
  }
  return alle;
}
// Seitenweise: vorher kamen nur die ersten 50 – bei mehr Änderungen seit dem letzten Abruf fielen Bestellungen durch.
export const holeGeaenderte = (zugang, seitIso, fetchImpl) => holeAlle(zugang, `updated_at:>'${seitIso}'`, "UPDATED_AT", fetchImpl);
/** Alle seit `abIso` ANGELEGTEN Bestellungen (für das Nachholen im Testbetrieb). */
export const holeAngelegte = (zugang, abIso, fetchImpl) => holeAlle(zugang, `created_at:>='${abIso}'`, "CREATED_AT", fetchImpl, 40);
export async function holeNachNummern(zugang, nummern, fetchImpl) {
  const q = nummern.map((n) => `name:${String(n).replace(/[^0-9A-Za-z#-]/g, "")}`).join(" OR ");
  const d = await gql(zugang, `query($q: String!) { orders(first: 50, query: $q) { edges { node { ${ORDER_INVOICE_FIELDS} } } } }`, { q }, fetchImpl);
  return (d?.orders?.edges || []).map((e) => bestellungAusShopify(e.node, { shop: zugang.domain }));
}
/** Seite der Bestellliste (neueste zuerst). `suche` = Shopify-Suchsyntax oder freier Text. */
export async function holeListe(zugang, { nach = null, suche = "", filter = "", n = 50, tagCfg = {} } = {}, fetchImpl) {
  // Shopifys Freitextsuche findet zu viel (z. B. „#47473“ auch in fremden Bestellungen): Nummer und
  // E-Mail gezielt suchen, Freitext-Treffer nachfiltern.
  const s = shopifySuche(String(suche || "").slice(0, 200));
  const q = [String(filter || "").slice(0, 200), s.query].filter(Boolean).join(" ") || null;
  const d = await gql(zugang, `query($n: Int!, $nach: String, $q: String) { orders(first: $n, after: $nach, reverse: true, sortKey: CREATED_AT, query: $q) { pageInfo { hasNextPage endCursor } edges { node { ${ORDER_LIST_FIELDS} } } } }`,
    { n: Math.min(Math.max(Number(n) || 50, 1), 100), nach: nach || null, q }, fetchImpl);
  return {
    bestellungen: (d?.orders?.edges || []).map((e) => bestellungKurz(e.node, { shop: zugang.domain, tagCfg })).filter((k) => !s.frei || passtZurSuche(k, suche)),
    weiter: d?.orders?.pageInfo?.hasNextPage ? d.orders.pageInfo.endCursor : null,
  };
}
export async function holeLetzte(zugang, n = 20, fetchImpl) {
  const d = await gql(zugang, `query($n: Int!) { orders(first: $n, reverse: true, sortKey: CREATED_AT) { edges { node { ${ORDER_INVOICE_FIELDS} } } } }`, { n }, fetchImpl);
  return (d?.orders?.edges || []).map((e) => bestellungAusShopify(e.node, { shop: zugang.domain }));
}
/** Rechnungsnummer und -datum als Metafelder an die Bestellung schreiben (braucht write_orders). */
export async function rechnungAnBestellung(zugang, orderId, { nummer, datum }, fetchImpl) {
  const gid = String(orderId).startsWith("gid://") ? orderId : `gid://shopify/Order/${orderId}`;
  const m = `mutation($mf: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $mf) { userErrors { field message } } }`;
  const mf = [{ ownerId: gid, namespace: "iou_fm", key: "rechnungsnummer", type: "single_line_text_field", value: String(nummer) }];
  if (datum) mf.push({ ownerId: gid, namespace: "iou_fm", key: "rechnungsdatum", type: "date", value: String(datum) });
  let d;
  try { d = await gql(zugang, m, { mf }, fetchImpl); }
  catch (e) {
    if (/access|scope|write_orders|403/i.test(e.message)) throw new Error("Shopify erlaubt iou.fm noch nicht, Bestellungen zu ergänzen. Bitte Shopify in der App neu verbinden und dabei „Bestellungen bearbeiten“ erlauben.");
    throw e;
  }
  const ue = d?.metafieldsSet?.userErrors || [];
  if (ue.length) throw new Error(`Shopify: ${ue[0].message}`);
}

const WEBHOOK_THEMEN = ["ORDERS_CREATE", "ORDERS_PAID", "ORDERS_FULFILLED", "ORDERS_CANCELLED", "REFUNDS_CREATE"];
export async function webhooksEinrichten(zugang, url, fetchImpl) {
  const m = `mutation($t: WebhookSubscriptionTopic!, $u: URL!) { webhookSubscriptionCreate(topic: $t, webhookSubscription: { callbackUrl: $u, format: JSON }) { userErrors { message } } }`;
  const fehler = [];
  for (const t of WEBHOOK_THEMEN) {
    try {
      const d = await gql(zugang, m, { t, u: url }, fetchImpl);
      const ue = d?.webhookSubscriptionCreate?.userErrors || [];
      if (ue.length && !/taken|already/i.test(ue[0].message)) fehler.push(`${t}: ${ue[0].message}`);
    } catch (e) { fehler.push(`${t}: ${e.message}`); }
  }
  return fehler;
}

/** Welche Ereignisse sind für diese Bestellung neu? Merkt sie sich in st.gesehen. */
export function neueEreignisse(st, b) {
  const g = (st.gesehen[b.id] = st.gesehen[b.id] || { e: [], r: [] });
  const ev = [];
  const neu = (typ) => { if (!g.e.includes(typ)) { g.e.push(typ); ev.push({ typ }); } };
  const warNeu = !g.e.includes("bestellung.neu");
  neu("bestellung.neu");
  // „Neuer Kunde“: erste Bestellung einer Person, die es in den Kunden noch nicht gibt.
  if (warNeu) {
    const kunden = [...(st.paket?.kunden || []), ...(st.neueKunden || [])];
    const schluessel = b.kundeShopifyId || String(b.email || "").toLowerCase();
    st.gesehenKunden = st.gesehenKunden || {};
    if (schluessel && !st.gesehenKunden[schluessel] && kundeAusBestellung(b, kunden).neu) { st.gesehenKunden[schluessel] = iso(); ev.push({ typ: "kunde.neu" }); }
  }
  if (b.zahlstatus === "paid" || b.zahlstatus === "partially_refunded" || b.zahlstatus === "refunded") neu("bestellung.bezahlt");
  if (b.versandstatus === "fulfilled") neu("bestellung.versendet");
  if (b.storniertAm) neu("bestellung.storniert");
  if (b.geschlossenAm) neu("bestellung.abgeschlossen");
  for (const r of b.erstattungen || []) if (!g.r.includes(r.id)) { g.r.push(r.id); ev.push({ typ: "bestellung.erstattet", erstattung: r }); }
  return ev;
}

// ---------------------------------------------------------------- Ausführung ---
// deps: { naechsteNummer(serieId, scope, {start, ref}) → Zahl, renderPdf(args) → Uint8Array,
//         sendeMail(konto, nachricht) → { weg }, jetzt: Date }
/** Ist der Zahlungsstand aus der App frisch genug für Mahnungen? */
export function zahlstandFrisch(st, jetzt = new Date()) {
  return !!st.posten?.stand && jetzt - new Date(st.posten.stand) <= ZAHLSTAND_MAX_TAGE * TAG;
}

/**
 * Rechnung mit dem aktuellen Zahlungsstand: offener Betrag aus der App (Zahlungsabgleich),
 * Mahnungen aus der App plus die, die der Hub selbst schon geschickt hat.
 */
export function rechnungFuer(st, id) {
  if (!id) return null;
  const p = (st.posten?.liste || []).find((x) => x.doc?.id === id);
  const eigen = Object.values(st.belege || {}).map((e) => e.rechnung).find((r) => r?.id === id) || null;
  const basis = p?.doc || eigen;
  if (!basis) return null;
  const stand = st.posten?.stand ? Date.parse(st.posten.stand) : 0;
  // Nicht in der Liste offener Posten, obwohl die App die Rechnung schon kannte → bezahlt.
  const offenCent = p ? p.offenCent : !stand || (basis.lockedAt || 0) > stand ? basis.summen?.offenCent ?? 0 : 0;
  const hub = st.mahnungen?.[id] || [];
  const mahnungen = [...(basis.mahnungen || []), ...hub.filter((m) => !(basis.mahnungen || []).some((x) => x.id === m.id))];
  return { ...basis, summen: { ...(basis.summen || {}), offenCent }, mahnungen, faelligAm: p?.faellig || basis.faelligAm || faelligAm(basis) };
}

function kontext(st, b, extra = {}) {
  const p = st.paket || {};
  const kunden = [...(p.kunden || []), ...(st.neueKunden || [])];
  const { kunde } = b ? kundeAusBestellung(b, kunden) : { kunde: extra.kunde || extra.rechnung?.kunde || null };
  const tags = b ? [...new Set([...(b.tags || []), ...(st.markierungen[b.id] || [])])] : [];
  const rechnung = b ? rechnungFuer(st, st.belege[b.id]?.rechnung?.id) : extra.rechnung || null;
  // Kunden-Statistik: Bestellungen/Umsatz aus Shopify, offene Rechnungen aus dem Zahlungsstand der App.
  const mail = String(kunde?.email || b?.email || "").toLowerCase();
  const offene = (st.posten?.liste || []).filter((x) => x.offenCent > 0 && x.doc?.id !== rechnung?.id
    && ((kunde?.id && x.doc?.kundeId === kunde.id) || (mail && String(x.doc?.kunde?.email || "").toLowerCase() === mail))).length;
  const kundeStatistik = b?.kundeStatistik || st.posten ? { ...(b?.kundeStatistik || {}), offeneBestellungen: offene } : null;
  const vg = (b && st.vorgaben?.[b.id]) || {};
  return { bestellung: b ? { ...b, tags, ...(vg.sprache ? { sprache: vg.sprache } : {}) } : null, kunde, rechnung, kundeStatistik, jetzt: extra.jetzt || new Date(), ...extra };
}

async function nummerFuer(st, doc, deps, serieId = "") {
  const serien = st.paket?.numberSeries?.length ? st.paket.numberSeries : DEFAULT_SERIES;
  // Testrechnungen immer im Test-Kreis, nie in einem echten Rechnungskreis.
  if (doc.test) {
    const t = testSerie(serien);
    const value = await deps.naechsteNummer("test", counterScope(t, doc.datum), { start: Number(t.start) || 1, ref: doc.id });
    return formatNumber(t.muster, value, doc.datum);
  }
  const id = serieId && serien.some((x) => x.id === serieId) ? serieId : serieForArt(doc.art);
  const s = serien.find((x) => x.id === id) || DEFAULT_SERIES.find((x) => x.id === id);
  const value = await deps.naechsteNummer(id, counterScope(s, doc.datum), { start: Number(s.start) || 1, ref: doc.id });
  return formatNumber(s.muster, value, doc.datum);
}

function layoutFuer(st, doc, layoutId) {
  const ls = (st.paket?.layouts || []).filter((l) => !l.deleted);
  return ls.find((l) => l.id === (layoutId || doc.layoutId)) || ls.find((l) => l.istStandard && l.art === doc.art) || ls.find((l) => l.istStandard) || ls[0] || {};
}

async function pdfUndXml(st, doc, format, deps, layoutId) {
  const firma = st.paket?.firma || {};
  const layout = layoutFuer(st, doc, layoutId);
  let xml = null, fmt = format;
  if (format !== "pdf") {
    try { xml = buildEInvoice(doc, format).xml; }
    catch (e) { fmt = "pdf"; xml = null; log(st, { ergebnis: "hinweis", objekt: `Beleg ${doc.nummer}`, text: `Als normales PDF erstellt, E-Rechnung nicht möglich: ${e.message.replace(/\n/g, " ")}` }); }
  }
  const bilder = st.paket?.bilder || {};
  const bild = (ref) => (ref?.hash && bilder[ref.hash]) || undefined;
  const pdf = await deps.renderPdf({
    data: belegZuPdfDaten(doc, { firma, layout, heute: doc.datum }),
    xml: fmt === "zugferd-en16931" ? xml : undefined, profil: "EN 16931",
    logo: bild(layout.logo), briefpapier: bild(layout.briefpapier?.seite1), briefpapierFolge: bild(layout.briefpapier?.folge),
    zeit: new Date(doc.lockedAt || Date.now()).toISOString().slice(0, 19),
  });
  return { pdf, xml, format: fmt };
}

const anhaengeFuer = (beleg, mitAnhang) => {
  if (!mitAnhang || !beleg?.pdf) return [];
  const a = [{ dateiname: pdfDateiname(beleg.doc), bytes: beleg.pdf }];
  if (beleg.xml && beleg.format?.startsWith("xrechnung")) a.push({ dateiname: `${beleg.doc.nummer}.xml`, bytes: Buffer.from(beleg.xml, "utf8") });
  return a;
};

async function mailSchritt(st, s, ctx, deps, { an, test = false } = {}) {
  const p = st.paket || {};
  const v = [...(p.vorlagen || []), ...STANDARD_VORLAGEN].find((x) => x.id === s.vorlageId);
  if (!v) throw new Error("E-Mail-Vorlage nicht gefunden.");
  // Ohne Beleg (z. B. „Bestellung wurde bezahlt“): Bestelldaten trotzdem für {OrderNumber}, {TrackingNumber} … bereitstellen.
  const ob = ctx.bestellung;
  const doc = ctx.beleg?.doc || ctx.rechnung || (ob ? { bestellung: { quelle: "shopify", shop: ob.shop, id: ob.id, nummer: ob.nummer, datum: ob.erstelltAm, tags: ob.tags, zahlart: (ob.zahlarten || []).join(", "), tracking: ob.tracking || [] } } : null);
  const tctx = { doc, kunde: doc?.kunde || ctx.kunde, firma: p.firma || {}, heute: (ctx.jetzt || new Date()).toISOString().slice(0, 10) };
  // Englische Fassung der Vorlage, wenn Beleg bzw. Kunde Englisch ist.
  const en = (doc?.sprache || st.vorgaben?.[ctx.bestellung?.id]?.sprache || tctx.kunde?.sprache) === "en" && (v.betreffEn || v.textEn);
  if (en) tctx.sprache = "en";
  const betreff = (test ? "[TEST] " : "") + renderTemplate((en && v.betreffEn) || v.betreff || "", tctx).replace(/[\r\n]+/g, " ");
  const quelle = (en && v.textEn) || v.text || "";
  // „Text ist HTML“: HTML-Mail plus Klartext-Fassung ohne Tags.
  const html = v.istHtml ? renderTemplate(quelle, tctx, { mode: "html" }) : v.html ? renderTemplate(v.html, tctx, { mode: "html" }) : undefined;
  const text = v.istHtml ? renderTemplate(quelle, tctx).replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h\d|li|tr)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\n{3,}/g, "\n\n").trim() : renderTemplate(quelle, tctx);
  const bcc = String(s.bcc || "").split(/[,;\s]+/).filter(Boolean);
  const anhaenge = anhaengeFuer(ctx.beleg, v.anhang === "beleg");
  // Feste Anhänge des Layouts (AGB, Sicherungsschein …).
  if (anhaenge.length) {
    const layout = layoutFuer(st, ctx.beleg.doc, ctx.beleg.doc.layoutId);
    for (const a of (layout.anhaenge || []).filter((x) => x.mitEmail !== false)) {
      const b64daten = a.ref?.hash && p.bilder?.[a.ref.hash];
      if (b64daten) anhaenge.push({ dateiname: String(a.name || "Anhang.pdf").replace(/[\\/:*?"<>|]+/g, "-"), bytes: Buffer.from(b64daten, "base64") });
    }
  }
  return deps.sendeMail(p.mailKonto, { an, bcc, betreff, text, html, anhaenge, antwortAn: p.firma?.email });
}

// Ohne Layout aus den Regeln nie still das Standard-Layout: Grund ins Protokoll und an den Beleg.
function keinLayoutMelden(st, s, ctx) {
  if (s.layoutId && (st.paket?.layouts || []).some((l) => l.id === s.layoutId)) return;
  const grund = `Kein Layout aus den Regeln gefunden – Grund: ${warumKeinLayout(st.paket?.regeln || [], ctx, st.paket?.layouts || [])} Die Rechnung nutzt deshalb das Standard-Layout.`;
  log(st, { ergebnis: "hinweis", objekt: `Bestellung ${ctx.bestellung?.nummer}`, text: grund });
  ctx.testWarnungen = [...(ctx.testWarnungen || []), grund];
}

async function belegSchritt(st, s0, ctx, ereignis, deps) {
  const b = ctx.bestellung, p = st.paket || {};
  // Layout/Sprache, die eine frühere Regel für diese Bestellung festgelegt hat („Rechnungslayout festlegen“).
  const vg = st.vorgaben?.[b.id] || {};
  const s = { ...s0, layoutId: s0.layoutId || vg.layoutId || "", sprache: s0.sprache || vg.sprache || "" };
  const art = s.art || "rechnung";
  const eintrag = (st.belege[b.id] = st.belege[b.id] || { gutschriften: [] });
  let doc;
  // Testbetrieb (Schalter in der App): JEDE Rechnung ist eine Testrechnung, andere Belege entstehen nicht.
  const testbetrieb = !!p.testbetrieb;
  if (testbetrieb && art !== "rechnung") return { text: `Testbetrieb: ${art === "gutschrift" ? "Gutschrift" : "Storno"} wird nicht erstellt`, uebersprungen: true };
  const test = (!!s.test || testbetrieb) && art === "rechnung";
  if (test) {
    // Testrechnung: eigener Platz je Bestellung, blockiert die echte Rechnung nicht.
    if (eintrag.test) return { text: `Testrechnung ${eintrag.test.nummer} gibt es schon`, uebersprungen: true };
    const ziel = s.zahlungszielTage !== "" && s.zahlungszielTage != null ? Number(s.zahlungszielTage) : Number(ctx.kunde?.zahlungszielTage ?? p.zahlungszielTage) || 0;
    const r = rechnungAusBestellung(b, { firma: p.firma || {}, kunde: ctx.kunde, zahlungszielTage: ziel, layoutId: s.layoutId || "", sprache: s.sprache || "", steuerfallFest: ["R25", "D25A"].includes(s.steuerfall) ? s.steuerfall : "", texte: (() => { const t = layoutTexte(layoutFuer(st, { art: "rechnung" }, s.layoutId), "rechnung", (s.sprache || b.sprache) === "en" ? "en" : "de"); return t.vor != null || t.nach != null ? t : null; })(), now: Date.now(), datum: (ctx.jetzt || new Date()).toISOString().slice(0, 10), extras: deps.extras });
    // Abweichungen nicht als Entwurf parken, sondern als Hinweis am Testbeleg zeigen: genau dafür ist der Test da.
    doc = { ...r.doc, id: `shopify-test-${b.shop || "shop"}-${b.id}`, test: true, titel: r.doc.sprache === "en" ? "Test invoice" : "Testrechnung" };
    ctx.testWarnungen = r.warnungen;
    keinLayoutMelden(st, s, ctx);
  } else if (art === "rechnung") {
    if (eintrag.rechnung) return { text: `Rechnung ${eintrag.rechnung.nummer} gibt es schon`, uebersprungen: true };
    const ziel = s.zahlungszielTage !== "" && s.zahlungszielTage != null ? Number(s.zahlungszielTage) : Number(ctx.kunde?.zahlungszielTage ?? p.zahlungszielTage) || 0;
    const r = rechnungAusBestellung(b, { firma: p.firma || {}, kunde: ctx.kunde, zahlungszielTage: ziel, layoutId: s.layoutId || "", sprache: s.sprache || "", steuerfallFest: ["R25", "D25A"].includes(s.steuerfall) ? s.steuerfall : "", texte: (() => { const t = layoutTexte(layoutFuer(st, { art: "rechnung" }, s.layoutId), "rechnung", (s.sprache || b.sprache) === "en" ? "en" : "de"); return t.vor != null || t.nach != null ? t : null; })(), now: Date.now(), datum: (ctx.jetzt || new Date()).toISOString().slice(0, 10), extras: deps.extras });
    if (r.abweichungCent) {
      st.eingang.push({ id: crypto.randomUUID(), art: "entwurf", at: iso(), doc: r.doc, warnungen: r.warnungen });
      throw new Error(`Rechnung als Entwurf abgelegt, bitte prüfen: ${r.warnungen.join(" ")}`);
    }
    doc = r.doc;
    keinLayoutMelden(st, s, ctx);
  } else if (art === "gutschrift") {
    if (!eintrag.rechnung) throw new Error("Zu dieser Bestellung gibt es noch keine Rechnung.");
    if (!ereignis.erstattung) throw new Error("Gutschrift nur bei einer Erstattung möglich.");
    if (eintrag.gutschriften.some((g) => g.erstattungId === ereignis.erstattung.id)) return { text: "Gutschrift gibt es schon", uebersprungen: true };
    doc = gutschriftAusErstattung(b, ereignis.erstattung, eintrag.rechnung, { now: Date.now() });
  } else if (art === "storno") {
    if (!eintrag.rechnung) return { text: "keine Rechnung, nichts zu stornieren", uebersprungen: true };
    if (eintrag.storno) return { text: "schon storniert", uebersprungen: true };
    doc = stornieren(eintrag.rechnung, { now: Date.now() });
  } else throw new Error(`${art} kann die Automatik noch nicht erstellen.`);

  doc = festschreiben(doc, { nummer: await nummerFuer(st, doc, deps, s.serieId) });
  // Texte wie beim Festschreiben in der App einfrieren, damit spätere Layout-Änderungen den Beleg nicht verändern.
  { const lay = layoutFuer(st, doc, s.layoutId); const lang = doc.sprache === "en" ? "en" : "de"; doc = { ...doc, texteGerendert: belegTexte(doc, lay, { doc, firma: doc.firma || p.firma || {}, kunde: doc.kunde || {}, heute: doc.datum, sprache: lang }) }; }
  const format = formatFuerKunde(doc.kunde || ctx.kunde, s.format || "auto");
  const { pdf, xml, format: fmt } = await pdfUndXml(st, doc, format, deps, s.layoutId);
  const leicht = { ...doc, blobs: undefined };
  if (test) eintrag.test = { id: doc.id, nummer: doc.nummer, datum: doc.datum };
  else if (art === "rechnung") eintrag.rechnung = leicht;
  else if (art === "gutschrift") eintrag.gutschriften.push({ erstattungId: ereignis.erstattung.id, nummer: doc.nummer });
  else eintrag.storno = doc.nummer;
  const kundeNeu = ctx.kunde && !(p.kunden || []).some((k) => k.id === ctx.kunde.id) && !st.neueKunden.some((k) => k.id === ctx.kunde.id);
  if (kundeNeu) { st.neueKunden.push(ctx.kunde); st.eingang.push({ id: crypto.randomUUID(), art: "kunde", at: iso(), kunde: ctx.kunde }); }
  st.eingang.push({ id: crypto.randomUUID(), art: "beleg", at: iso(), doc, format: fmt, pdf: b64(pdf), xml, ...(test && ctx.testWarnungen?.length ? { warnungen: ctx.testWarnungen } : {}) });
  if (st.eingang.length > MAX_EINGANG) log(st, { ergebnis: "hinweis", text: `Der Eingang hat ${st.eingang.length} Belege. Bitte die App öffnen, damit sie übernommen werden.` });
  ctx.beleg = { doc, pdf, xml, format: fmt };
  if (test) return { text: `Testrechnung ${doc.nummer} erstellt (wird nicht versendet)${ctx.testWarnungen?.length ? ". Hinweis: " + ctx.testWarnungen.join(" ") : ""}`, neuerBeleg: null };
  if (art === "rechnung") ctx.rechnung = leicht;
  return { text: `${doc.nummer} erstellt (${fmt === "pdf" ? "PDF" : fmt.startsWith("xrechnung") ? "XRechnung" : "ZUGFeRD"})`, neuerBeleg: art === "rechnung" ? doc : null };
}

async function schritt(st, regel, s, ctx, ereignis, deps) {
  // Schutz, nicht abschaltbar: Test- und Entwurfsbelege verlassen nie den Hub (auch ohne Testbetrieb).
  if (belegGesperrt(ctx.beleg?.doc || ctx.rechnung) && ["mail.kunde", "mail.adresse", "shopify.anhaengen", "webhook", "mahnung"].includes(s.typ)) return { uebersprungen: true, text: "Schutz: Test- oder Entwurfsbeleg, wird nicht versendet" };
  // Testbetrieb: nichts verlässt den Hub, auch keine Mahnung und keine Mail ohne Beleg.
  if (st.paket?.testbetrieb && ["mail.kunde", "mail.adresse", "shopify.anhaengen", "webhook", "mahnung"].includes(s.typ)) return { uebersprungen: true, text: "Testbetrieb, wird nicht versendet" };
  switch (s.typ) {
    case "beleg.erstellen": return belegSchritt(st, s, ctx, ereignis, deps);
    case "mail.kunde": {
      const an = ctx.kunde?.email || ctx.bestellung?.email;
      if (!an || !EMAIL.test(an)) return { text: "Kunde hat keine E-Mail-Adresse", uebersprungen: true };
      if (!ctx.beleg && ctx.rechnung && !ctx.beleg?.pdf) ctx.beleg = await belegNeuLaden(st, ctx, deps);
      const r = await mailSchritt(st, s, ctx, deps, { an: [an] });
      return { text: `E-Mail an Kunden gesendet${r.weg === "resend" ? " (über iou.fm, dein Postfach war nicht erreichbar)" : ""}` };
    }
    case "mail.adresse": {
      if (!ctx.beleg && ctx.rechnung) ctx.beleg = await belegNeuLaden(st, ctx, deps);
      const r = await mailSchritt(st, s, ctx, deps, { an: [s.an] });
      return { text: `E-Mail an ${s.an} gesendet${r.weg === "resend" ? " (über iou.fm)" : ""}` };
    }
    case "tag.hinzu": case "tag.weg": {
      const id = ctx.bestellung?.id; if (!id) return { uebersprungen: true, text: "kein Objekt" };
      const m = new Set(st.markierungen[id] || []);
      s.typ === "tag.hinzu" ? m.add(s.tag) : m.delete(s.tag);
      st.markierungen[id] = [...m];
      return { text: `Tag „${s.tag}“ ${s.typ === "tag.hinzu" ? "gesetzt" : "entfernt"}` };
    }
    case "layout.festlegen": case "sprache.festlegen": {
      const id = ctx.bestellung?.id; if (!id) return { uebersprungen: true, text: "kein Objekt" };
      st.vorgaben = st.vorgaben || {};
      const k = s.typ === "layout.festlegen" ? "layoutId" : "sprache";
      st.vorgaben[id] = { ...(st.vorgaben[id] || {}), [k]: s[k] || "" };
      return { text: s.typ === "layout.festlegen" ? `Layout „${(st.paket?.layouts || []).find((l) => l.id === s.layoutId)?.name || s.layoutId}“ festgelegt` : `Sprache ${s.sprache === "en" ? "Englisch" : "Deutsch"} festgelegt` };
    }
    case "status.setzen": {
      const e = ctx.bestellung && st.belege[ctx.bestellung.id];
      if (e?.rechnung) e.rechnung.status = s.status;
      return { text: `Status „${s.status}“ gesetzt` };
    }
    case "mahnung": return mahnungSchritt(st, s, ctx, deps);
    case "webhook": {
      if (!webhookErlaubt(s.url)) throw new Error("Diese Webhook-Adresse ist nicht erlaubt (nur öffentliche https-Adressen).");
      const doc = ctx.beleg?.doc || ctx.rechnung;
      const daten = {
        ereignis: ereignis.typ, regel: regel.name, zeit: iso(),
        bestellung: ctx.bestellung ? { id: ctx.bestellung.id, nummer: ctx.bestellung.nummer, shop: ctx.bestellung.shop, zahlstatus: ctx.bestellung.zahlstatus, summeCent: ctx.bestellung.summeCent } : null,
        beleg: doc ? { art: doc.art, nummer: doc.nummer, datum: doc.datum, bruttoCent: doc.summen?.bruttoCent, offenCent: doc.summen?.offenCent } : null,
        kunde: ctx.kunde ? { nummer: ctx.kunde.nr || "", email: ctx.kunde.email || "" } : null,
      };
      const r = await (deps.fetch || fetch)(s.url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "iou.fm-Automatik" }, body: JSON.stringify(daten), signal: AbortSignal.timeout(10000), redirect: "error" });
      if (!r.ok) throw new Error(`Webhook antwortet mit ${r.status}.`);
      return { text: `Daten an ${new URL(s.url).host} gemeldet` };
    }
    case "shopify.anhaengen": {
      const b = ctx.bestellung, doc = ctx.beleg?.doc || ctx.rechnung;
      if (!b || !doc?.nummer) return { uebersprungen: true, text: "keine Bestellung oder noch keine Rechnung" };
      if (!deps.shopifySchreiben) throw new Error("Shopify ist nicht verbunden.");
      await deps.shopifySchreiben(b.id, { nummer: doc.nummer, datum: doc.datum });
      return { text: `Rechnungsnummer ${doc.nummer} an Bestellung ${b.nummer} gespeichert` };
    }
    default:
      return { uebersprungen: true, text: `„${SCHRITTE[s.typ]?.label || s.typ}“ läuft noch nicht auf dem Server` };
  }
}

/** Nur öffentliche https-Ziele (kein localhost, keine internen Netze), damit der Hub nichts Internes aufruft. */
export function webhookErlaubt(url) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || /\.(internal|local|localhost|lan|home|intranet)$/.test(h) || !h.includes(".") && !h.includes(":")) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":")) return false; // keine IP-Adressen, nur Namen
  return true;
}

// Nächste Mahnstufe (Einstellungen aus „Mahnwesen“) erstellen, als PDF rendern und mailen.
async function mahnungSchritt(st, s, ctx, deps) {
  const jetzt = ctx.jetzt || new Date();
  const doc = rechnungFuer(st, ctx.rechnung?.id) || ctx.rechnung;
  if (!doc || doc.art !== "rechnung" || !doc.lockedAt) return { uebersprungen: true, text: "keine festgeschriebene Rechnung" };
  if (["storniert", "bezahlt"].includes(doc.status) || !(doc.summen?.offenCent > 0)) return { uebersprungen: true, text: `Rechnung ${doc.nummer} ist bezahlt` };
  if (!zahlstandFrisch(st, jetzt)) return { nochmal: `Mahnung zu ${doc.nummer} angehalten: Der Zahlungsstand aus der App ist älter als ${ZAHLSTAND_MAX_TAGE} Tage. Bitte iou.fm öffnen und Kontoumsätze abrufen.` };
  if (doc.bestellung?.quelle === "shopify" && deps.holeBestellung) {
    const b = await deps.holeBestellung(doc.bestellung.id).catch(() => null);
    if (b && ["paid", "refunded", "partially_refunded", "voided"].includes(b.zahlstatus)) return { uebersprungen: true, text: `Bestellung ${b.nummer} ist in Shopify bezahlt` };
  }
  const firma = st.paket?.firma || {};
  const cfg = mahnwesenConfig(firma);
  const heute = heuteBerlin(jetzt);
  const bisher = [...(doc.mahnungen || [])].sort((a, b) => a.stufe - b.stufe);
  const letzte = bisher[bisher.length - 1] || null;
  const naechste = cfg.stufen[letzte ? letzte.stufe + 1 : 0];
  if (!naechste) return { uebersprungen: true, text: `Für ${doc.nummer} ist keine weitere Mahnstufe eingerichtet` };
  if (letzte?.frist && letzte.frist >= heute) return { uebersprungen: true, text: `Frist der ${letzte.name} zu ${doc.nummer} läuft noch bis ${de(letzte.frist)}` };
  const an = doc.kunde?.eRechnungEmail || doc.kunde?.email;
  if (!an || !EMAIL.test(an)) return { uebersprungen: true, text: "Kunde hat keine E-Mail-Adresse" };
  const faellig = doc.faelligAm || faelligAm(doc);
  const m = mahnungErstellen({ doc, offenCent: doc.summen.offenCent, faellig, tageUeberfaellig: tageZwischen(faellig, heute), letzte, naechste, mahnbarAb: heute, mahnbar: true }, firma, { heute, now: jetzt.getTime(), von: "Automatik" });
  const layout = layoutFuer(st, { ...doc, art: "mahnung" });
  const bilder = st.paket?.bilder || {};
  const bild = (ref) => (ref?.hash && bilder[ref.hash]) || undefined;
  const pdf = await deps.renderPdf({ data: mahnungZuPdfDaten({ ...doc, sprache: "de" }, m, { company: firma, layout, heute }), logo: bild(layout.logo), briefpapier: bild(layout.briefpapier?.seite1), briefpapierFolge: bild(layout.briefpapier?.folge), zeit: jetzt.toISOString().slice(0, 19) });
  const stufe = cfg.stufen[m.stufe] || {};
  const tctx = mahnTextKontext(doc, m, heute);
  const betreff = renderTemplate(stufe.betreff || `${m.name} zu Rechnung {DocumentNumber}`, tctx).replace(/[\r\n]+/g, " ");
  const text = renderTemplate(stufe.text || "", tctx) + `\n\nGesamtforderung: ${euro(m.summeCent)}, zahlbar bis ${de(m.frist)}.\n\nMit freundlichen Grüßen\n${firma.name || ""}`;
  const bcc = String(s.bcc || "").split(/[,;\s]+/).filter(Boolean);
  const r = await deps.sendeMail(st.paket?.mailKonto, { an: [an], bcc, betreff, text, anhaenge: [{ dateiname: mahnDateiname(doc, m), bytes: pdf }], antwortAn: firma.email });
  const fertig = { ...m, versand: { am: iso(), an, art: "email", weg: r.weg } };
  (st.mahnungen[doc.id] = st.mahnungen[doc.id] || []).push(fertig);
  st.eingang.push({ id: crypto.randomUUID(), art: "mahnung", at: iso(), docId: doc.id, nummer: doc.nummer, mahnung: fertig, pdf: b64(pdf) });
  ctx.rechnung = { ...doc, mahnungen: [...doc.mahnungen, fertig] };
  return { text: `${m.name} zu ${doc.nummer} an den Kunden gesendet${r.weg === "resend" ? " (über iou.fm)" : ""}` };
}

// Für Mail-Schritte ohne frisch erzeugten Beleg (z. B. „Kopie an Buchhaltung“): PDF neu rendern.
async function belegNeuLaden(st, ctx, deps) {
  const doc = ctx.rechnung;
  const imEingang = st.eingang.find((e) => e.art === "beleg" && e.doc?.id === doc.id);
  if (imEingang) return { doc: imEingang.doc, pdf: Buffer.from(imEingang.pdf, "base64"), xml: imEingang.xml, format: imEingang.format };
  const { pdf, xml, format } = await pdfUndXml(st, doc, formatFuerKunde(doc.kunde || {}, "auto"), deps);
  return { doc, pdf, xml, format };
}

/** Eine Regel für ein Objekt ausführen (ab Schritt `abSchritt`). */
async function fuehreRegelAus(st, regel, ctx, ereignis, deps, { abSchritt = 0, manuell = false, wartend = null } = {}) {
  const objektId = ctx.bestellung?.id || ctx.rechnung?.id || "zeitplan";
  const objekt = ctx.bestellung ? `Bestellung ${ctx.bestellung.nummer}` : ctx.rechnung ? `Rechnung ${ctx.rechnung.nummer}` : "Zeitplan";
  const plan = wartend ? fortsetzen(regel, wartend, ctx) : plane(regel, ctx, { abSchritt });
  if (!plan.passt) {
    if (manuell || wartend) log(st, { ergebnis: "uebersprungen", regelId: regel.id, regelName: regel.name, objekt, text: (plan.details.find((d) => !d.ok)?.satz || "Bedingung trifft nicht zu") + " trifft nicht zu" });
    return { neueBelege: [], passt: false };
  }
  const suffix = ereignis.erstattung ? `|${ereignis.erstattung.id}` : ereignis.typ === "zeitplan" ? `|${(ctx.jetzt || new Date()).toISOString().slice(0, 16)}` : "";
  const neueBelege = [];
  for (const s of plan.jetzt) {
    const key = ausfuehrungsSchluessel(regel.id, objektId + suffix, s.index);
    if (st.erledigt[key] && !manuell) continue;
    try {
      const r = await schritt(st, regel, s, ctx, ereignis, deps);
      if (r.nochmal) {
        // Später noch einmal versuchen (höchstens 14-mal, einmal am Tag), Folge-Schritte warten.
        const versuche = (wartend?.versuche || 0) + 1;
        if (versuche <= 14) {
          st.warteschlange.push({ regelId: regel.id, objektId, bestellungId: ctx.bestellung?.id || null, rechnungId: ctx.rechnung?.id || null, ereignis: { typ: ereignis.typ, erstattung: ereignis.erstattung || null }, abSchritt: s.index, faelligAm: new Date((ctx.jetzt || new Date()).getTime() + TAG).toISOString(), nurWenn: null, versuche });
          log(st, { ergebnis: "hinweis", regelId: regel.id, regelName: regel.name, objekt, schritt: s.index + 1, text: `${r.nochmal} Neuer Versuch morgen.` });
        } else log(st, { ergebnis: "fehler", regelId: regel.id, regelName: regel.name, objekt, schritt: s.index + 1, text: `${r.nochmal} Nach 14 Versuchen aufgegeben.` });
        return { neueBelege, passt: true };
      }
      st.erledigt[key] = iso();
      if (r.neuerBeleg) neueBelege.push(r.neuerBeleg);
      log(st, { ergebnis: r.uebersprungen ? "uebersprungen" : "ok", regelId: regel.id, regelName: regel.name, objekt, schritt: s.index + 1, text: r.text });
    } catch (e) {
      log(st, { ergebnis: "fehler", regelId: regel.id, regelName: regel.name, objekt, schritt: s.index + 1, text: e.message });
      return { neueBelege, fehler: e.message, passt: true }; // Folge-Schritte nicht ausführen
    }
  }
  if (plan.spaeter) {
    st.warteschlange.push({ regelId: regel.id, objektId, bestellungId: ctx.bestellung?.id || null, rechnungId: ctx.rechnung?.id || null, ereignis: { typ: ereignis.typ, erstattung: ereignis.erstattung || null }, ...plan.spaeter });
    log(st, { ergebnis: "ok", regelId: regel.id, regelName: regel.name, objekt, text: `wartet bis ${plan.spaeter.faelligAm.slice(0, 10).split("-").reverse().join(".")}` });
  }
  return { neueBelege, passt: true };
}

/** Ein Ereignis (z. B. neue Bestellung) gegen alle aktiven Regeln prüfen. */
export async function verarbeite(st, ereignis, b, deps, { nurRegelId = null } = {}) {
  const regeln = sortiereRegeln(st.paket?.regeln || []).filter((r) => (nurRegelId ? r.id === nurRegelId : ausloeserPasst(r, ereignis)));
  const ctx0 = kontext(st, b, { jetzt: deps.jetzt || new Date() });
  const greift = [], nicht = [];
  for (const regel of regeln) {
    const ctx = { ...ctx0, rechnung: b ? rechnungFuer(st, st.belege[b.id]?.rechnung?.id) : ctx0.rechnung };
    const { neueBelege, passt } = await fuehreRegelAus(st, nurRegelId ? { ...regel, aktiv: true } : regel, ctx, ereignis, deps, { manuell: !!nurRegelId });
    (passt ? greift : nicht).push(regel.name);
    // Folge-Ereignis „Rechnung erstellt“ (eine Ebene, keine Endlosschleifen).
    if (ereignis.typ !== "rechnung.erstellt") for (const doc of neueBelege) {
      for (const r2 of (st.paket?.regeln || []).filter((r) => ausloeserPasst(r, { typ: "rechnung.erstellt" }))) {
        const x = await fuehreRegelAus(st, r2, { ...kontext(st, b, { jetzt: ctx.jetzt }), rechnung: doc, beleg: null }, { typ: "rechnung.erstellt" }, deps);
        if (x.passt && r2.stopp) break;
      }
    }
    // „Danach keine weiteren Regeln“: nur wenn diese Regel gegriffen hat.
    if (passt && regel.stopp) break;
  }
  // Nachvollziehbar machen, was mit der Bestellung passiert ist (auch wenn keine Regel greift).
  if (b && !nurRegelId && ereignis.typ !== "rechnung.erstellt") {
    const name = AUSLOESER[ereignis.typ]?.label || ereignis.typ;
    log(st, { ergebnis: "hinweis", objekt: `Bestellung ${b.nummer}`, text: `${name}: ${greift.length ? `greift: ${greift.join(", ")}` : "keine Regel greift"}${nicht.length ? ` · greift nicht: ${nicht.join(", ")}` : ""}${st.paket?.testbetrieb !== false ? " · Testbetrieb: nichts wird versendet" : ""}` });
  }
}

/** Fällige Warte-Schritte und Zeitpläne abarbeiten. */
export async function takt(st, deps, { holeBestellung: hole } = {}) {
  const jetzt = deps.jetzt || new Date();
  const faellig = st.warteschlange.filter((w) => new Date(w.faelligAm) <= jetzt);
  st.warteschlange = st.warteschlange.filter((w) => new Date(w.faelligAm) > jetzt);
  for (const w of faellig) {
    const regel = (st.paket?.regeln || []).find((r) => r.id === w.regelId && r.aktiv);
    if (!regel) continue;
    let b = null;
    if (w.bestellungId && hole) { try { b = await hole(w.bestellungId); } catch { b = null; } }
    const ctx = kontext(st, b, { jetzt });
    if (w.rechnungId) { const r = rechnungFuer(st, w.rechnungId); if (r) { ctx.rechnung = r; if (!b) ctx.kunde = ctx.kunde || r.kunde || null; } }
    await fuehreRegelAus(st, regel, ctx, w.ereignis || { typ: regel.ausloeser.typ }, deps, { wartend: w });
  }
  for (const regel of (st.paket?.regeln || []).filter((r) => r.aktiv && r.ausloeser?.typ === "zeitplan")) {
    if (!zeitplanFaellig(regel.ausloeser, st.zeitplanLetzter[regel.id] || null, jetzt)) continue;
    st.zeitplanLetzter[regel.id] = jetzt.getTime();
    await fuehreRegelAus(st, regel, kontext(st, null, { jetzt }), { typ: "zeitplan" }, deps);
  }
  await ueberfaelligePruefen(st, deps);
}

/**
 * Auslöser „Rechnung X Tage überfällig“: einmal je Regel und Rechnung, tagsüber (8–20 Uhr),
 * höchstens 7 Tage nach dem Stichtag nachgeholt (sonst bekäme eine uralte Rechnung beim
 * Einschalten plötzlich eine Erinnerung).
 */
export async function ueberfaelligePruefen(st, deps) {
  const jetzt = deps.jetzt || new Date();
  const regeln = (st.paket?.regeln || []).filter((r) => r.aktiv && r.ausloeser?.typ === "rechnung.ueberfaellig");
  if (!regeln.length) return;
  const h = stundeBerlin(jetzt);
  if (h < 8 || h >= 20) return;
  const heute = heuteBerlin(jetzt);
  const ids = new Set([...(st.posten?.liste || []).map((p) => p.doc?.id), ...Object.values(st.belege || {}).map((e) => e.rechnung?.id)].filter(Boolean));
  for (const id of ids) {
    const doc = rechnungFuer(st, id);
    if (!doc || doc.art !== "rechnung" || !(doc.summen?.offenCent > 0) || !doc.faelligAm) continue;
    const ueber = tageZwischen(doc.faelligAm, heute);
    for (const regel of regeln) {
      const n = Number(regel.ausloeser.tage) || 1;
      if (ueber < n || ueber > n + 7) continue;
      const start = `${regel.id}|${id}|start`;
      if (st.erledigt[start] || st.warteschlange.some((w) => w.regelId === regel.id && w.objektId === id)) continue;
      const r = await fuehreRegelAus(st, regel, kontext(st, null, { jetzt, rechnung: doc }), { typ: "rechnung.ueberfaellig", tageUeberfaellig: ueber }, deps);
      if (r.passt) st.erledigt[start] = iso();
    }
  }
}

// ------------------------------------------------------------- Abhängigkeiten ---
function deps(h, id, t) {
  const zugang = h.shopifyZugang?.(t);
  return {
    holeBestellung: zugang ? (oid) => (h.holeBestellung || holeBestellung)(zugang, oid, h.fetch) : null,
    shopifySchreiben: zugang ? (oid, w) => (h.rechnungAnBestellung || rechnungAnBestellung)(zugang, oid, w, h.fetch) : null,
    jetzt: new Date(),
    naechsteNummer: (serie, scope, o) => h.zaehlerWeiter(id, serie, scope, o),
    renderPdf: (args) => (h.renderPdf || renderPdfCli)({ ...args, logo: args.logo, briefpapier: args.briefpapier, briefpapierFolge: args.briefpapierFolge }),
    sendeMail: (konto, n) => mailSenden(h, id, t, konto, n),
    fetch: h.fetch,
    extras: aktiveExtras(t?.extras), // Kunden-Extras dieses Mandanten (z. B. Artikeltitel aufschlüsseln)
  };
}

// Nur für automatische Tests: unverschlüsselter Fake-Mailserver auf localhost.
const smtpOpts = (h) => h.smtpOpts || (process.env.AUTOMATIK_SMTP_TEST_UNSICHER === "1" ? { unsicherFuerTests: true, timeoutMs: 5000 } : {});

// SMTP über das Postfach des Kunden; wenn der Hub SMTP nicht nutzen darf (Railway < Pro) oder
// der Server nicht erreichbar ist: Resend mit „Antwort an“ = Firmenadresse.
async function mailSenden(h, id, t, konto, n) {
  if (konto?.host && konto?.passwort) {
    try { await (h.smtp || sendeSmtp)(konto, n, smtpOpts(h)); return { weg: "smtp" }; }
    catch (e) { if (e.art !== "verbindung") throw new Error(e.art === "anmeldung" ? "Anmeldung am Postfach fehlgeschlagen. Bitte das Postfach in der App neu verbinden." : e.message); }
  }
  const m = h.mail || {};
  if (!m.apiKey) throw new Error("Kein Postfach verbunden und kein Ersatz-Versand eingerichtet.");
  if (!t.senderToken && m.ensureSender) await m.ensureSender(t);
  const r = await (h.fetch || fetch)(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${m.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: m.fromHeader(t), to: n.an, ...(n.bcc?.length ? { bcc: n.bcc } : {}), ...(n.antwortAn ? { reply_to: n.antwortAn } : {}), subject: n.betreff, text: n.text, ...(n.html ? { html: n.html } : {}),
      attachments: (n.anhaenge || []).map((a) => ({ filename: a.dateiname, content: Buffer.from(a.bytes).toString("base64") })) }),
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`Versand fehlgeschlagen (${r.status}).`);
  return { weg: "resend" };
}

// ------------------------------------------------------------------- Routen ---
// /api/tenants/:id/automatik[/…]
export async function handleAutomatik(req, res, parts, h) {
  if (parts[0] !== "api" || parts[1] !== "tenants" || parts[3] !== "automatik") return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }
  const sub = parts[4] || "";
  const lock = (fn) => h.withLock("automatik:" + id, fn);

  // GET /automatik – Status + Protokoll (ohne Passwort, ohne Belege)
  if (!sub && req.method === "GET") {
    const st = await lade(h, id);
    h.send(res, 200, st ? {
      aktiv: st.aktiv, freigegebenAm: st.freigegebenAm, regeln: (st.paket?.regeln || []).length,
      testbetrieb: st.paket?.testbetrieb !== false, regelStand: Math.max(0, ...(st.paket?.regeln || []).map((r) => Number(r.updatedAt) || 0)),
      regelFp: regelFingerabdruck(st.paket?.regeln || []), regelnAktiv: (st.paket?.regeln || []).filter((r) => r.aktiv).length, paketAm: st.paketAm || null, stammFp: st.paket?.stammFp ?? null,
      postfach: st.paket?.mailKonto ? { email: st.paket.mailKonto.email, host: st.paket.mailKonto.host } : null,
      protokoll: st.protokoll.slice(-300).reverse(), wartend: st.warteschlange.length, eingang: st.eingang.length,
      pdf: (h.pdfVerfuegbar || pdfVerfuegbar)(), webhooks: st.webhooks || null,
      zahlstand: st.posten?.stand || null, zahlstandFrisch: zahlstandFrisch(st), offenePosten: (st.posten?.liste || []).length,
    } : { aktiv: false, pdf: (h.pdfVerfuegbar || pdfVerfuegbar)() });
    return true;
  }
  // DELETE /automatik – ausschalten und alles auf dem Hub löschen
  if (!sub && req.method === "DELETE") {
    await lock(async () => { await fs.rm(datei(h, id), { force: true }); });
    h.send(res, 200, { ok: true });
    return true;
  }
  // PUT /automatik/paket { zustimmung: true, paket }
  if (sub === "paket" && req.method === "PUT") {
    const b = await h.body(req, 40 * 1024 * 1024);
    if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }
    if (b.zustimmung !== true) { h.send(res, 400, { error: "zustimmung_fehlt" }); return true; }
    if (h.enc("probe") === "probe") { h.send(res, 503, { error: "server_schluessel_fehlt", text: "Auf dem Server ist kein Schlüssel (HUB_SECRET) gesetzt. Ohne ihn speichert die Automatik nichts." }); return true; }
    const p = b.paket || {};
    if (!Array.isArray(p.regeln)) { h.send(res, 400, { error: "regeln_fehlen" }); return true; }
    let webhooks = null;
    await lock(async () => {
      const st = (await lade(h, id)) || leer();
      const alt = st.paket?.mailKonto;
      if (p.mailKonto && !p.mailKonto.passwort && alt?.email === p.mailKonto.email) p.mailKonto.passwort = alt.passwort;
      // Postfach liegt EINMAL auf dem Server für alle Geräte: Ein Gerät ohne eigenes Postfach (null/fehlt)
      // überschreibt es nicht. Nur ausdrückliches Trennen ({ getrennt: true }) entfernt es.
      if (p.mailKonto?.getrennt) p.mailKonto = null;
      else if (!p.mailKonto?.email) p.mailKonto = alt || null;
      st.paketAm = iso();
      st.nachgeholt = null; // neuer Regel-Stand: fehlende Testrechnungen erneut nachholen

      st.paket = { firma: p.firma || {}, layouts: p.layouts || [], bilder: p.bilder || {}, numberSeries: p.numberSeries || [], vorlagen: p.vorlagen || [], regeln: p.regeln, kunden: p.kunden || [], mailKonto: p.mailKonto || null, zahlungszielTage: p.zahlungszielTage ?? 0, testbetrieb: p.testbetrieb !== false, stammFp: p.stammFp || null };
      // Bereits von der App übernommene Kunden aus „neueKunden“ entfernen.
      st.neueKunden = st.neueKunden.filter((k) => !st.paket.kunden.some((x) => x.id === k.id));
      if (!st.aktiv) { st.aktiv = true; st.freigegebenAm = iso(); st.letzterAbruf = iso(); }
      const zugang = h.shopifyZugang?.(t);
      if (zugang?.oauth && h.publicUrl) { webhooks = await webhooksEinrichten(zugang, `${h.publicUrl}/api/shopify/webhook`, h.fetch).catch((e) => [e.message]); st.webhooks = { at: iso(), fehler: webhooks }; }
      await speichere(h, id, st);
    });
    console.log(`[automatik] tenant=${id} Regeln erhalten: ${p.regeln.length} (aktiv ${p.regeln.filter((r) => r.aktiv).length}), Testbetrieb ${p.testbetrieb !== false ? "an" : "aus"}`);
    h.send(res, 200, { ok: true, webhooks });
    return true;
  }
  // PUT /automatik/offene { posten: [{ doc, offenCent, faellig }] } – Zahlungsstand aus der App,
  // nur nötig für Mahn-Regeln. Ersetzt den vorigen Stand vollständig.
  if (sub === "offene" && req.method === "PUT") {
    const b = await h.body(req, 20 * 1024 * 1024);
    if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }
    if (!Array.isArray(b.posten)) { h.send(res, 400, { error: "posten_fehlen" }); return true; }
    let fehler = null;
    await lock(async () => {
      const st = await lade(h, id);
      if (!st?.aktiv) { fehler = "automatik_aus"; return; }
      st.mahnungen = st.mahnungen || {};
      st.posten = { stand: iso(), liste: b.posten.slice(0, 5000).filter((p) => p?.doc?.id).map((p) => ({ doc: p.doc, offenCent: Math.round(Number(p.offenCent) || 0), faellig: String(p.faellig || "") })) };
      // Mahnungen, die die App schon übernommen hat, nicht doppelt halten.
      for (const [docId, ms] of Object.entries(st.mahnungen)) {
        const p = st.posten.liste.find((x) => x.doc.id === docId);
        const rest = p ? ms.filter((m) => !(p.doc.mahnungen || []).some((x) => x.id === m.id)) : ms;
        if (rest.length) st.mahnungen[docId] = rest; else delete st.mahnungen[docId];
      }
      await speichere(h, id, st);
    });
    h.send(res, fehler ? 400 : 200, fehler ? { error: fehler } : { ok: true });
    return true;
  }
  // GET /automatik/eingang – erzeugte Belege/Kunden zum Übernehmen in die App
  if (sub === "eingang" && req.method === "GET") {
    const st = await lade(h, id);
    h.send(res, 200, { eingang: st?.eingang || [] });
    return true;
  }
  // POST /automatik/eingang/quittung { ids: [] }
  if (sub === "eingang" && parts[5] === "quittung" && req.method === "POST") {
    const b = await h.body(req);
    const ids = new Set(Array.isArray(b.ids) ? b.ids : []);
    await lock(async () => { const st = await lade(h, id); if (!st) return; st.eingang = st.eingang.filter((e) => !ids.has(e.id)); await speichere(h, id, st); });
    h.send(res, 200, { ok: true });
    return true;
  }
  // POST /automatik/test-mail { vorlage | vorlageId, an?, bestellnummer?, mitBeleg, paket? }
  if (sub === "test-mail" && req.method === "POST") {
    const b = await h.body(req, 40 * 1024 * 1024);
    if (b.__err) { h.send(res, 400, { error: b.__err }); return true; }
    try { h.send(res, 200, await testMail(h, id, t, b)); }
    catch (e) { h.send(res, 400, { error: "test_fehlgeschlagen", text: e.message }); }
    return true;
  }
  // POST /automatik/postfach-pruefen { konto }
  if (sub === "postfach-pruefen" && req.method === "POST") {
    const b = await h.body(req);
    try { await (h.smtpPruefen || pruefeSmtp)(b.konto || {}, smtpOpts(h)); h.send(res, 200, { ok: true }); }
    catch (e) { h.send(res, 200, { ok: false, art: e.art || "verbindung", text: e.message, railwayHinweis: e.art === "verbindung" }); }
    return true;
  }
  // POST /automatik/probelauf { regel, bestellnummern? } – zeigt, was passieren WÜRDE (ändert nichts)
  if (sub === "probelauf" && req.method === "POST") {
    const b = await h.body(req);
    if (!b.regel) { h.send(res, 400, { error: "regel_fehlt" }); return true; }
    const st = (await lade(h, id)) || leer();
    if (AUSLOESER[b.regel.ausloeser?.typ]?.objekt === "rechnung") {
      const jetzt = new Date();
      let faelle = (st.posten?.liste || []).map((p) => rechnungFuer(st, p.doc.id)).filter((d) => d && d.summen.offenCent > 0)
        .sort((a, c) => String(a.faelligAm).localeCompare(String(c.faelligAm))).slice(0, 20)
        .map((doc) => kontext(st, null, { jetzt, rechnung: doc }));
      const musterdaten = !faelle.length;
      if (musterdaten) faelle = [kontext(st, null, { jetzt, rechnung: beispielRechnung(st.paket?.firma || {}, jetzt) })];
      h.send(res, 200, { musterdaten, ergebnisse: probelauf({ ...b.regel, aktiv: true }, faelle, { vorlagen: [...(b.vorlagen || []), ...STANDARD_VORLAGEN] }) });
      return true;
    }
    const zugang = h.shopifyZugang?.(t);
    let liste = [];
    try {
      if (zugang) liste = Array.isArray(b.bestellnummern) && b.bestellnummern.length
        ? await (h.holeNachNummern || holeNachNummern)(zugang, b.bestellnummern.slice(0, 20), h.fetch)
        : await (h.holeLetzte || holeLetzte)(zugang, 20, h.fetch);
    } catch (e) { h.send(res, 502, { error: "shopify", text: `Shopify-Bestellungen konnten nicht geladen werden: ${e.message}` }); return true; }
    const musterdaten = !liste.length;
    if (musterdaten) liste = [beispielBestellung()];
    const p = { ...(st.paket || {}), kunden: b.kunden || st.paket?.kunden || [] };
    const faelle = liste.map((best) => kontext({ ...st, paket: p }, best, { jetzt: new Date() }));
    h.send(res, 200, { musterdaten, ergebnisse: probelauf({ ...b.regel, aktiv: true }, faelle, { vorlagen: [...(b.vorlagen || []), ...STANDARD_VORLAGEN] }) });
    return true;
  }
  // GET /automatik/bestellungen?nach=&suche= – Bestellliste für die Ansicht „Bestellungen“
  // GET /automatik/bestellungen/:id – eine Bestellung mit allen Details
  // Liest nur aus Shopify, braucht keine eingeschaltete Automatik. Belege der Automatik werden
  // mitgeliefert, damit die App sie auch vor der Übernahme zeigen kann.
  if (sub === "bestellungen" && req.method === "GET") {
    const zugang = h.shopifyZugang?.(t);
    if (!zugang) { h.send(res, 400, { error: "shopify_fehlt" }); return true; }
    const st = await lade(h, id);
    const belegeZu = (oid) => { const e = st?.belege?.[oid]; return e ? { rechnung: e.rechnung ? { id: e.rechnung.id, nummer: e.rechnung.nummer, datum: e.rechnung.datum } : null, test: e.test || null, gutschriften: e.gutschriften || [], storno: e.storno || null } : null; };
    try {
      if (parts[5]) {
        const b = await (h.holeBestellung || holeBestellung)(zugang, decodeURIComponent(parts[5]), h.fetch, { tagCfg: t.integration?.tags || {} });
        if (!b) { h.send(res, 404, { error: "not_found" }); return true; }
        h.send(res, 200, { bestellung: b, belege: belegeZu(b.id), protokoll: (st?.protokoll || []).filter((p) => p.objekt === `Bestellung ${b.nummer}`).slice(-30).reverse() });
        return true;
      }
      const q = new URL(req.url, "http://x").searchParams;
      const r = await (h.holeListe || holeListe)(zugang, { nach: q.get("nach"), suche: q.get("suche") || "", filter: q.get("filter") || "", n: q.get("n") || 50, tagCfg: t.integration?.tags || {} }, h.fetch);
      h.send(res, 200, { ...r, belege: Object.fromEntries(r.bestellungen.map((b) => [b.id, belegeZu(b.id)]).filter(([, v]) => v)) });
    } catch (e) { h.send(res, 502, { error: "shopify", text: `Shopify-Bestellungen konnten nicht geladen werden: ${e.message}` }); }
    return true;
  }
  // POST /automatik/manuell { regelId, bestellnummern: [] }
  if (sub === "manuell" && req.method === "POST") {
    const b = await h.body(req);
    const zugang = h.shopifyZugang?.(t);
    if (Array.isArray(b.rechnungsnummern) && b.rechnungsnummern.length) {
      let ergebnis = null;
      await lock(async () => {
        const st = await lade(h, id);
        if (!st?.aktiv) { ergebnis = { error: "automatik_aus" }; return; }
        const regel = (st.paket?.regeln || []).find((r) => r.id === b.regelId);
        if (!regel) { ergebnis = { error: "regel_fehlt" }; return; }
        const vorher = st.protokoll.length;
        const ids = new Set([...(st.posten?.liste || []).map((p) => p.doc?.id), ...Object.values(st.belege || {}).map((e) => e.rechnung?.id)].filter(Boolean));
        const docs = [...ids].map((x) => rechnungFuer(st, x)).filter((d) => d && b.rechnungsnummern.slice(0, 50).includes(d.nummer));
        for (const doc of docs) await fuehreRegelAus(st, { ...regel, aktiv: true }, kontext(st, null, { jetzt: new Date(), rechnung: doc }), { typ: "manuell" }, deps(h, id, t), { manuell: true });
        await speichere(h, id, st);
        ergebnis = { ok: true, gefunden: docs.map((d) => d.nummer), protokoll: st.protokoll.slice(vorher) };
      });
      h.send(res, ergebnis?.error ? 400 : 200, ergebnis);
      return true;
    }
    if (!zugang) { h.send(res, 400, { error: "shopify_fehlt" }); return true; }
    const nummern = (Array.isArray(b.bestellnummern) ? b.bestellnummern : []).slice(0, 50);
    let ergebnis = null;
    await lock(async () => {
      const st = await lade(h, id);
      if (!st?.aktiv) { ergebnis = { error: "automatik_aus" }; return; }
      const vorher = st.protokoll.length;
      const liste = await (h.holeNachNummern || holeNachNummern)(zugang, nummern, h.fetch);
      for (const best of liste) { neueEreignisse(st, best); await verarbeite(st, { typ: "manuell" }, best, deps(h, id, t), { nurRegelId: b.regelId }); }
      await speichere(h, id, st);
      ergebnis = { ok: true, gefunden: liste.map((x) => x.nummer), protokoll: st.protokoll.slice(vorher) };
    });
    h.send(res, ergebnis?.error ? 400 : 200, ergebnis);
    return true;
  }
  h.send(res, 405, { error: "method_not_allowed" });
  return true;
}

/** Nachholen nur im Testbetrieb, bis alles nachgeholt ist (nach jedem neuen Regel-Stand erneut), und erst wenn eine aktive Regel bei neuen Bestellungen einen Beleg erstellt. */
export const nachholenNoetig = (st) => !!st?.aktiv && st.paket?.testbetrieb !== false && !st.nachgeholt
  && (st.paket?.regeln || []).some((r) => r.aktiv && r.ausloeser?.typ === "bestellung.neu" && (r.schritte || []).some((x) => x.typ === "beleg.erstellen"));

/**
 * Bestellungen seit `ab`, die noch keinen Beleg haben, wie neu durchlaufen lassen (Testbetrieb: es entsteht
 * nur eine Testrechnung, nichts wird versendet). Liefert die nachgeholten Bestellnummern.
 * Höchstens `proLauf` Bestellungen je Takt; erst wenn keine mehr fehlt, gilt das Nachholen als erledigt.
 * Liefert { erledigt: Nummern, offen: noch fehlende nach diesem Lauf, gesamt: Bestellungen seit `ab` }.
 */
export async function nachholen(st, liste, deps, ab, proLauf = 100) {
  const fehlt = liste.filter((b) => b?.id && !(ab && b.erstelltAm && new Date(b.erstelltAm) < new Date(ab)) && !st.belege[b.id]?.test && !st.belege[b.id]?.rechnung);
  const erledigt = [];
  for (const b of fehlt.slice(0, proLauf)) {
    await verarbeite(st, { typ: "bestellung.neu" }, b, deps);
    if (["paid", "partially_refunded", "refunded"].includes(b.zahlstatus)) await verarbeite(st, { typ: "bestellung.bezahlt" }, b, deps);
    erledigt.push(b.nummer);
  }
  const offen = fehlt.length - erledigt.length;
  if (!offen) st.nachgeholt = iso();
  return { erledigt, offen, gesamt: liste.length };
}

/** Offene Beispiel-Rechnung (fällig vor 10 Tagen) für den Probelauf ohne echte Daten. */
function beispielRechnung(firma, jetzt = new Date()) {
  const datum = heuteBerlin(new Date(jetzt.getTime() - 24 * TAG));
  const r = rechnungAusBestellung({ ...beispielBestellung(), zahlstatus: "pending", offenCent: 0 }, { firma, zahlungszielTage: 14, datum, now: jetzt.getTime() });
  const doc = festschreiben({ ...r.doc, id: "beispiel-rechnung" }, { nummer: "RE-BEISPIEL" });
  return { ...doc, summen: { ...doc.summen, offenCent: doc.summen.bruttoCent }, faelligAm: faelligAm(doc), mahnungen: [] };
}

async function testMail(h, id, t, b) {
  const st = (await lade(h, id)) || leer();
  const p = { ...(st.paket || {}), ...(b.paket || {}) };
  if (b.paket?.mailKonto && !b.paket.mailKonto.passwort && st.paket?.mailKonto?.email === b.paket.mailKonto.email) p.mailKonto = { ...b.paket.mailKonto, passwort: st.paket.mailKonto.passwort };
  const an = String(b.an || p.firma?.email || p.mailKonto?.email || "").trim();
  // Test-Empfänger frei wählbar (z. B. eine zweite Test-Adresse); geht immer nur an genau diese eine Adresse.
  if (!EMAIL.test(an)) throw new Error("Bitte eine gültige E-Mail-Adresse für die Test-E-Mail wählen.");
  const vorlage = b.vorlage || [...(p.vorlagen || []), ...STANDARD_VORLAGEN].find((v) => v.id === b.vorlageId);
  if (!vorlage) throw new Error("Vorlage nicht gefunden.");
  const sim = { ...leer(), paket: { ...p, vorlagen: [{ ...vorlage, id: "__test" }] } };
  let best = beispielBestellung();
  if (b.bestellnummer) {
    const zugang = h.shopifyZugang?.(t);
    if (!zugang) throw new Error("Für eine echte Bestellung muss Shopify verbunden sein.");
    best = (await (h.holeNachNummern || holeNachNummern)(zugang, [b.bestellnummer], h.fetch))[0];
    if (!best) throw new Error(`Bestellung ${b.bestellnummer} nicht gefunden.`);
  }
  const d = deps(h, id, t);
  const ctx = kontext(sim, best, { jetzt: new Date() });
  if (b.mitBeleg !== false) {
    const r = rechnungAusBestellung(best, { firma: p.firma || {}, kunde: ctx.kunde, zahlungszielTage: Number(p.zahlungszielTage) || 0, extras: d.extras });
    // Testnummer: es wird KEINE echte Nummer gezogen und nichts archiviert.
    const doc = festschreiben({ ...r.doc, id: "test-" + crypto.randomUUID() }, { nummer: "TEST-0001" });
    const format = formatFuerKunde(ctx.kunde, b.format || "auto");
    const hatPdf = (h.pdfVerfuegbar || pdfVerfuegbar)();
    if (hatPdf) ctx.beleg = { doc, ...(await pdfUndXml(sim, doc, format, d)) };
    else ctx.beleg = { doc, pdf: null };
    ctx.rechnung = doc;
  }
  const r = await mailSchritt(sim, { vorlageId: "__test" }, ctx, d, { an: [an], test: true });
  return { ok: true, an, weg: r.weg, mitAnhang: !!ctx.beleg?.pdf, hinweis: ctx.beleg && !ctx.beleg.pdf ? "PDF-Erzeugung ist auf dem Server noch nicht eingerichtet, die Test-E-Mail kam ohne Anhang." : "" };
}

// ------------------------------------------------------------- Webhook + Takt ---
/** POST /api/shopify/webhook – öffentlich, per HMAC (App-Secret) geschützt. */
export async function handleShopifyWebhook(req, res, h) {
  const roh = await new Promise((ok, err) => { const c = []; let n = 0; req.on("data", (d) => { n += d.length; if (n > 2e6) req.destroy(); else c.push(d); }); req.on("end", () => ok(Buffer.concat(c))); req.on("error", err); });
  const secret = process.env.SHOPIFY_API_SECRET || "";
  const soll = crypto.createHmac("sha256", secret).update(roh).digest();
  const ist = Buffer.from(String(req.headers["x-shopify-hmac-sha256"] || ""), "base64");
  if (!secret || ist.length !== soll.length || !crypto.timingSafeEqual(ist, soll)) { h.send(res, 401, { error: "bad_hmac" }); return; }
  h.send(res, 200, { ok: true }); // Shopify erwartet schnell 200; Arbeit danach
  const shop = String(req.headers["x-shopify-shop-domain"] || "").toLowerCase();
  let j = {}; try { j = JSON.parse(roh.toString("utf8")); } catch {}
  const orderId = j.order_id || j.id;
  if (!shop || !orderId) return;
  const t = await h.findTenantByShop(shop);
  if (!t) return;
  await bestellungVerarbeiten(h, t, orderId).catch((e) => console.warn(`[automatik] webhook tenant=${t.tenantId}: ${e.message}`));
}

async function bestellungVerarbeiten(h, t, orderId) {
  const id = t.tenantId;
  const zugang = h.shopifyZugang(t);
  if (!zugang) return;
  await h.withLock("automatik:" + id, async () => {
    const st = await lade(h, id);
    if (!st?.aktiv) { console.log(`[automatik] tenant=${id} Bestellung ${orderId} gemeldet, aber Automatik ist nicht eingeschaltet (keine Zustimmung/kein Paket) – keine Regel läuft`); return; }
    const b = await (h.holeBestellung || holeBestellung)(zugang, orderId, h.fetch);
    if (!b) return;
    if (b.erstelltAm && st.freigegebenAm && new Date(b.erstelltAm) < new Date(st.freigegebenAm) && !st.gesehen[b.id]) {
      // Bestellungen von VOR dem Einschalten: nur merken, nichts automatisch tun (sonst Rechnungsflut).
      neueEreignisse(st, b); await speichere(h, id, st); return;
    }
    const d = deps(h, id, t);
    for (const ev of neueEreignisse(st, b)) await verarbeite(st, ev, b, d);
    await speichere(h, id, st);
  });
}

/** Minütlich: Warte-Schritte, Zeitpläne; alle 5 Minuten Shopify-Abgleich (falls Webhooks fehlen). */
export async function automatikTakt(h, { mitAbruf = false } = {}) {
  let files = [];
  try { files = (await fs.readdir(path.join(h.DATA_DIR, "automatik"))).filter((f) => f.endsWith(".json")); } catch { return; }
  for (const f of files) {
    const id = f.replace(/\.json$/, "");
    if (!h.validId(id)) continue;
    const t = await h.readTenant(id);
    if (!t) continue;
    try {
      await h.withLock("automatik:" + id, async () => {
        const st = await lade(h, id);
        if (!st?.aktiv) return;
        const zugang = h.shopifyZugang(t);
        const d = deps(h, id, t);
        if (mitAbruf && zugang) {
          const seit = st.letzterAbruf || st.freigegebenAm || iso();
          const start = iso();
          const liste = await (h.holeGeaenderte || holeGeaenderte)(zugang, seit, h.fetch);
          if (liste.length) console.log(`[automatik] tenant=${id} Abgleich: ${liste.length} geänderte Bestellung(en) seit ${seit}`);
          for (const b of liste) {
            if (b.erstelltAm && new Date(b.erstelltAm) < new Date(st.freigegebenAm) && !st.gesehen[b.id]) { neueEreignisse(st, b); continue; }
            for (const ev of neueEreignisse(st, b)) await verarbeite(st, ev, b, d);
          }
          st.letzterAbruf = start;
          // Einmal: Bestellungen seit Beginn des Testbetriebs nachholen, die noch keine (Test-)Rechnung haben.
          if (nachholenNoetig(st)) {
            const ab = st.paket.firma?.testbetriebSeit || st.freigegebenAm;
            const n = await nachholen(st, await (h.holeAngelegte || holeAngelegte)(zugang, ab, h.fetch), d, ab);
            console.log(`[automatik] tenant=${id} Nachgeholt: ${n.erledigt.length} (${n.erledigt.join(", ") || "keine"}), noch offen: ${n.offen}, Bestellungen seit ${ab}: ${n.gesamt}`);
          }
        }
        await takt(st, d, { holeBestellung: zugang ? (oid) => (h.holeBestellung || holeBestellung)(zugang, oid, h.fetch) : null });
        await speichere(h, id, st);
      });
    } catch (e) { console.warn(`[automatik] takt tenant=${id}: ${e.message}`); }
  }
}

export { REZEPTE };
