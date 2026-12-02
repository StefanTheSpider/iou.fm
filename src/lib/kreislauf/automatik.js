// App-Seite der Automatik (Wenn-Dann-Regeln auf dem Hub, server/automatik.mjs):
// Paket für den Hub bauen, hochladen, Status/Protokoll holen, Test-E-Mail, Eingang übernehmen.
import { HUB_URL } from "../../config.js";
import { STANDARD_VORLAGEN } from "./regeln.js";

const api = (s, p) => HUB_URL.replace(/\/+$/, "") + `/api/tenants/${s.tenantId}/automatik${p}`;
async function call(session, pfad, { method = "GET", body } = {}, fetchImpl = fetch) {
  const r = await fetchImpl(api(session, pfad), {
    method, headers: { Authorization: `Bearer ${session.accessKey}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.text || FEHLER[j.error] || `Server-Fehler (${r.status}).`);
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
export async function paketBauen(data = {}, getBlob) {
  const layouts = (data.layouts || []).filter((l) => !l.deleted);
  const bilder = {};
  for (const l of layouts) for (const ref of [l.logo, l.briefpapier?.seite1, l.briefpapier?.folge]) {
    if (ref?.hash && !bilder[ref.hash] && getBlob) { try { bilder[ref.hash] = b64(await getBlob(ref)); } catch { /* fehlt → ohne Bild */ } }
  }
  const K = ["id", "nr", "typ", "firma", "anrede", "titel", "vorname", "nachname", "strasse", "zusatz", "plz", "ort", "land", "email", "eRechnungEmail", "telefon", "ustId", "leitwegId", "sprache", "format", "zahlungszielTage", "shopifyId"];
  const kunden = (data.customers || []).filter((k) => !k.deleted).map((k) => Object.fromEntries(K.filter((f) => k[f] != null).map((f) => [f, k[f]])));
  return {
    firma: data.company || {}, layouts, bilder, numberSeries: data.numberSeries || [],
    vorlagen: alleVorlagen(data), regeln: (data.automatikRegeln || []).filter((r) => !r.deleted), kunden,
    mailKonto: data.mailKonto || null, zahlungszielTage: data.company?.zahlungszielTage ?? 0,
  };
}

export async function hochladen(session, data, getBlob, fetchImpl) {
  const paket = await paketBauen(data, getBlob);
  return call(session, "/paket", { method: "PUT", body: { zustimmung: true, paket } }, fetchImpl);
}

/**
 * Vom Hub erzeugte Belege und Kunden ins eigene (E2E-)Dokument übernehmen. PDFs/XML gehen
 * verschlüsselt in den Blob-Speicher. Liefert { aendern(data) → data, ids, anzahl }.
 */
export async function eingangVorbereiten(eingang = [], putBlob) {
  const docs = [], kunden = [], ids = [];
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
    }
  }
  const aendern = (d) => ({
    ...d,
    customers: [...(d.customers || []), ...kunden.filter((k) => !(d.customers || []).some((x) => x.id === k.id))],
    documents: [...(d.documents || []).filter((x) => !docs.some((n) => n.id === x.id && !x.lockedAt)), ...docs.filter((n) => !(d.documents || []).some((x) => x.id === n.id && x.lockedAt))],
  });
  return { aendern, ids, anzahl: docs.length };
}
