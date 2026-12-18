// App-Seite der Automatik (Wenn-Dann-Regeln auf dem Hub, server/automatik.mjs):
// Paket für den Hub bauen, hochladen, Status/Protokoll holen, Test-E-Mail, Eingang übernehmen.
import { HUB_URL } from "../../config.js";
import { STANDARD_VORLAGEN, brauchtZahlstand, regelFingerabdruck } from "./regeln.js";
export { brauchtZahlstand };
import { mahnUebersicht } from "./mahnung.js";
import { aendern as belegAendern } from "./documents.js";

const api = (s, p) => HUB_URL.replace(/\/+$/, "") + `/api/tenants/${s.tenantId}/automatik${p}`;
export const SERVER_WEG = "Server gerade nicht erreichbar – bitte gleich noch einmal versuchen.";
async function call(session, pfad, { method = "GET", body } = {}, fetchImpl = fetch) {
  let r;
  // Netzfehler kommen sonst als „Load failed“ (Safari/Tauri) bzw. „Failed to fetch“ an.
  try {
    r = await fetchImpl(api(session, pfad), {
      method, headers: { Authorization: `Bearer ${session.accessKey}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error(SERVER_WEG); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.text || FEHLER[j.error] || ([502, 503, 504].includes(r.status) ? SERVER_WEG : `Server-Fehler (${r.status}).`));
  return j;
}
const FEHLER = {
  zustimmung_fehlt: "Bitte bestätige zuerst, dass die Automatik auf dem Server laufen darf.",
  shopify_fehlt: "Shopify ist nicht verbunden.",
  automatik_aus: "Die Automatik ist ausgeschaltet.",
  server_schluessel_fehlt: "Auf dem Server fehlt der Schlüssel (HUB_SECRET).",
};

export const status = (s, f) => call(s, "", {}, f);
export const ausschalten = (s, f) => call(s, "", { method: "DELETE" }, f);
export const testMail = (s, body, f) => call(s, "/test-mail", { method: "POST", body }, f);
export const postfachPruefen = (s, konto, f) => call(s, "/postfach-pruefen", { method: "POST", body: { konto } }, f);
export const probelaufServer = (s, regel, extra = {}, f) => call(s, "/probelauf", { method: "POST", body: { regel, ...extra } }, f);
export const manuell = (s, regelId, bestellnummern, f) => call(s, "/manuell", { method: "POST", body: { regelId, bestellnummern } }, f);
export const holeEingang = (s, f) => call(s, "/eingang", {}, f);
export const quittieren = (s, ids, f) => call(s, "/eingang/quittung", { method: "POST", body: { ids } }, f);
export const offeneSenden = (s, posten, f) => call(s, "/offene", { method: "PUT", body: { posten } }, f);
// Bestellungen aus Shopify (über den Hub, der den Shopify-Zugang hält).
export const bestellungenLaden = (s, { nach = "", suche = "", filter = "" } = {}, f) =>
  call(s, `/bestellungen?${new URLSearchParams({ ...(nach ? { nach } : {}), ...(suche ? { suche } : {}), ...(filter ? { filter } : {}) })}`, {}, f);

/** Zeitraum der Bestellliste als Shopify-Suchfilter (created_at), Tage nach Ortszeit. */
export const ZEITRAEUME = [["", "Gesamter Zeitraum"], ["heute", "Heute"], ["7", "Letzte 7 Tage"], ["30", "Letzte 30 Tage"], ["monat", "Dieser Monat"], ["vormonat", "Letzter Monat"], ["eigen", "Eigener Zeitraum …"]];
const isoTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const tagPlus = (iso, n) => { const [y, m, t] = iso.split("-").map(Number); return isoTag(new Date(y, m - 1, t + n)); };
export function zeitraumFilter(zeitraum, { von = "", bis = "" } = {}, heute = new Date()) {
  const h = isoTag(heute), j = heute.getFullYear(), m = heute.getMonth();
  const ab = (x) => `created_at:>='${x}'`, vor = (x) => `created_at:<'${x}'`;
  const gueltig = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
  switch (zeitraum) {
    case "heute": return ab(h);
    case "7": return ab(tagPlus(h, -6));
    case "30": return ab(tagPlus(h, -29));
    case "monat": return ab(isoTag(new Date(j, m, 1)));
    case "vormonat": return `${ab(isoTag(new Date(j, m - 1, 1)))} ${vor(isoTag(new Date(j, m, 1)))}`;
    case "eigen": return [gueltig(von) ? ab(von) : "", gueltig(bis) ? vor(tagPlus(bis, 1)) : ""].filter(Boolean).join(" ");
    default: return "";
  }
}
export const bestellungLaden = (s, id, f) => call(s, `/bestellungen/${encodeURIComponent(id)}`, {}, f);
export const manuellRechnungen = (s, regelId, rechnungsnummern, f) => call(s, "/manuell", { method: "POST", body: { regelId, rechnungsnummern } }, f);

/**
 * Offene Rechnungen mit Zahlungsstand aus dem Zahlungsabgleich – nur das, was der Hub für
 * Mahnungen braucht (Beleg ohne Archiv-Verweise, offener Betrag, Fälligkeit).
 */
export function offenePosten(data = {}, heute) {
  return mahnUebersicht(data.documents || [], data.matches || [], data.company || {}, heute)
    .map((e) => ({ doc: { ...e.doc, blobs: undefined, mahnungen: (e.doc.mahnungen || []).map((m) => ({ ...m, blobs: undefined })) }, offenCent: e.offenCent, faellig: e.faellig }));
}

let letzterStand = { hash: "", at: 0 };
/** Zahlungsstand an den Hub, wenn eine Regel ihn braucht und er sich geändert hat (sonst alle 6 Stunden). */
export async function zahlstandSenden(session, data = {}, { erzwingen = false } = {}, fetchImpl) {
  if (!brauchtZahlstand((data.automatikRegeln || []).filter((r) => !r.deleted))) return false;
  const posten = offenePosten(data);
  const hash = JSON.stringify(posten.map((p) => [p.doc.id, p.offenCent, (p.doc.mahnungen || []).length, p.doc.status]));
  if (!erzwingen && hash === letzterStand.hash && Date.now() - letzterStand.at < 6 * 3600000) return false;
  await offeneSenden(session, posten, fetchImpl);
  letzterStand = { hash, at: Date.now() };
  return true;
}

let laeuft = null;
/**
 * Eingang abholen, ins eigene Dokument übernehmen und quittieren. Läuft nie doppelt (Hintergrund
 * und Automatik-Tab teilen sich das). Liefert { anzahl, mahnungen }.
 */
export function eingangUebernehmen(session, { data, updateData, blobs }, fetchImpl) {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    const { eingang } = await holeEingang(session, fetchImpl);
    if (!eingang?.length) return { anzahl: 0, mahnungen: 0 };
    const v = await eingangVorbereiten(eingang, blobs?.put, data);
    // Sofort speichern: kommt vom Server, nicht vom Nutzer (sonst „Änderungen speichern“ ohne Zutun –
    // und nach der Quittung gingen die Belege verloren, wenn die App ungespeichert geschlossen wird).
    updateData((d) => v.aendern(d), true);
    if (v.ids.length) await quittieren(session, v.ids, fetchImpl);
    return { anzahl: v.anzahl, mahnungen: v.mahnungen };
  })().finally(() => { laeuft = null; });
  return laeuft;
}

const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Alle Vorlagen: eigene + mitgelieferte (eigene mit gleicher ID gewinnen). */
export function alleVorlagen(data = {}) {
  const eigene = (data.mailTemplates || []).filter((v) => !v.deleted);
  return [...eigene, ...STANDARD_VORLAGEN.filter((s) => !eigene.some((e) => e.id === s.id))];
}

/**
 * Was der Hub braucht – und nur das. `getBlob(ref)` liefert Klartext-Bytes (Logo/Briefpapier).
 * Kunden nur mit den Feldern, die eine Rechnung braucht.
 */
/**
 * Fingerabdruck von allem, was der Server zum Rechnungsbau nutzt außer den Regeln (Firma inkl. Einstellungen wie
 * Verwendungszweck, Layouts, Vorlagen, Nummernkreise). Ändert sich etwas davon, lädt die App neu hoch.
 */
export function stammFingerabdruck(data = {}) {
  const st = (l) => (l || []).filter((x) => x && !x.deleted).map((x) => `${x.id}:${Number(x.updatedAt) || 0}`).sort().join(",");
  const s = JSON.stringify([data.company || {}, st(data.layouts), st(data.mailTemplates), data.numberSeries || []]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export async function paketBauen(data = {}, getBlob) {
  const layouts = (data.layouts || []).filter((l) => !l.deleted);
  const bilder = {};
  for (const l of layouts) for (const ref of [l.logo, l.briefpapier?.seite1, l.briefpapier?.folge, ...(l.anhaenge || []).filter((a) => a.mitEmail !== false).map((a) => a.ref)]) {
    if (ref?.hash && !bilder[ref.hash] && getBlob) { try { bilder[ref.hash] = b64(await getBlob(ref)); } catch { /* fehlt → ohne Bild */ } }
  }
  const K = ["id", "nr", "typ", "firma", "anrede", "titel", "vorname", "nachname", "strasse", "zusatz", "plz", "ort", "land", "email", "eRechnungEmail", "telefon", "ustId", "leitwegId", "sprache", "format", "zahlungszielTage", "shopifyId"];
  const kunden = (data.customers || []).filter((k) => !k.deleted).map((k) => Object.fromEntries(K.filter((f) => k[f] != null).map((f) => [f, k[f]])));
  return {
    firma: data.company || {}, layouts, bilder, numberSeries: data.numberSeries || [],
    vorlagen: alleVorlagen(data), regeln: (data.automatikRegeln || []).filter((r) => !r.deleted), kunden,
    // Postfach nur mitschicken, wenn dieses Gerät eins hat (oder es getrennt wurde) – sonst behält der Server seins.
    ...(data.mailKonto ? { mailKonto: data.mailKonto } : {}), zahlungszielTage: data.company?.zahlungszielTage ?? 0,
    testbetrieb: testbetriebAn(data.company), stammFp: stammFingerabdruck(data),
  };
}

/**
 * Muss die App ihre Regeln an den Server schicken? Ja, sobald sich die Regeln (Inhalt, nicht nur Zeitstempel)
 * oder der Testbetrieb unterscheiden. Die App ist die Quelle der Regeln.
 */
export function hochladenNoetig(status, data = {}) {
  if (!status?.aktiv) return false;
  if (status.testbetrieb !== testbetriebAn(data.company)) return true;
  const lokal = data.automatikRegeln || [];
  // Firma/Layouts/Vorlagen geändert (z. B. Verwendungszweck-Einstellung)? Nur prüfen, wenn der Server den Wert kennt.
  if (status.stammFp !== undefined && status.stammFp !== stammFingerabdruck(data)) return true;
  // Postfach auf diesem Gerät neu verbunden oder getrennt, Server kennt es anders → hochladen.
  const pf = data.mailKonto;
  if (pf?.getrennt && status.postfach) return true;
  if (pf?.email && pf?.passwort && String(status.postfach?.email || "").toLowerCase() !== String(pf.email).toLowerCase()) return true;
  if (status.regelFp) return regelFingerabdruck(lokal) !== status.regelFp;
  // Älterer Server ohne Fingerabdruck: nach Zeitstempel.
  return Math.max(0, ...lokal.map((r) => Number(r.updatedAt) || 0)) > (Number(status.regelStand) || 0);
}

/** Testbetrieb ist an, bis er ausdrücklich beendet wird (company.testbetrieb === false). */
export const testbetriebAn = (company) => company?.testbetrieb !== false;

export async function hochladen(session, data, getBlob, fetchImpl) {
  const paket = await paketBauen(data, getBlob);
  return call(session, "/paket", { method: "PUT", body: { zustimmung: true, paket } }, fetchImpl);
}

/**
 * Vom Hub erzeugte Belege und Kunden ins eigene (E2E-)Dokument übernehmen. PDFs/XML gehen
 * verschlüsselt in den Blob-Speicher. Liefert { aendern(data) → data, ids, anzahl }.
 */
export async function eingangVorbereiten(eingang = [], putBlob, data = null) {
  const docs = [], kunden = [], ids = [], mahnungen = [];
  const bekannt = new Set((data?.documents || []).map((d) => d.id));
  for (const e of eingang) {
    if (e.art === "kunde" && e.kunde) { kunden.push(e.kunde); ids.push(e.id); continue; }
    if ((e.art === "beleg" || e.art === "entwurf") && e.doc) {
      let doc = { ...e.doc, quelle: "automatik", automatikHinweise: e.warnungen || undefined };
      if (e.pdf && putBlob) {
        const key = e.format === "zugferd-en16931" ? "pdfZugferd" : "pdf";
        const blobs = { [key]: await putBlob(unb64(e.pdf), { mime: "application/pdf", name: `${doc.nummer}.pdf` }) };
        if (e.xml) blobs.xml = await putBlob(new TextEncoder().encode(e.xml), { mime: "application/xml", name: `${doc.nummer}.xml` });
        doc = { ...doc, blobs };
      }
      docs.push(doc); ids.push(e.id);
      continue;
    }
    if (e.art === "mahnung" && e.docId && e.mahnung) {
      // Nur quittieren, wenn die Rechnung in der App existiert (oder gerade mitkommt).
      const da = !data || bekannt.has(e.docId) || docs.some((d) => d.id === e.docId);
      let m = { ...e.mahnung };
      if (e.pdf && putBlob) m.blobs = { pdf: await putBlob(unb64(e.pdf), { mime: "application/pdf", name: `${m.name} ${e.nummer || ""}.pdf`.trim() }) };
      mahnungen.push({ docId: e.docId, m });
      if (da) ids.push(e.id);
    }
  }
  const aendern = (d) => ({
    ...d,
    customers: [...(d.customers || []), ...kunden.filter((k) => !(d.customers || []).some((x) => x.id === k.id))],
    documents: [...(d.documents || []).filter((x) => !docs.some((n) => n.id === x.id && !x.lockedAt)), ...docs.filter((n) => !(d.documents || []).some((x) => x.id === n.id && x.lockedAt))]
      .map((x) => {
        const neu = mahnungen.filter((n) => n.docId === x.id && !(x.mahnungen || []).some((y) => y.id === n.m.id)).map((n) => n.m);
        return neu.length ? belegAendern(x, { mahnungen: [...(x.mahnungen || []), ...neu] }) : x;
      }),
  });
  return { aendern, ids, anzahl: docs.length, mahnungen: mahnungen.length };
}
