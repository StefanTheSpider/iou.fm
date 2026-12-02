// Brücke zu den Typst-Befehlen der Tauri-App (src-tauri/src/lib.rs: pdf_render, pdf_preview,
// pdf_fonts). Im Browser (Dev ohne Tauri) gibt es keine PDF-Erzeugung: die Funktionen werfen
// dann eine verständliche Meldung.
import { invoke } from "@tauri-apps/api/core";
import { belegZuPdfDaten } from "./pdfModel.js";

export const isTauri = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);

export function bytesToBase64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

function needTauri() {
  if (!isTauri()) throw new Error("PDF-Erzeugung gibt es nur in der installierten App (Mac/Windows).");
}

// Bilder (Uint8Array) → Base64-Felder für den Rust-Befehl.
function args({ data, xml, profil, bilder = {}, zeit }) {
  const b = (x) => (x ? bytesToBase64(x) : undefined);
  return {
    data: typeof data === "string" ? data : JSON.stringify(data),
    xml: xml || undefined,
    profil: profil || undefined,
    logo: b(bilder.logo),
    briefpapier: b(bilder.briefpapier),
    briefpapierFolge: b(bilder.briefpapierFolge),
    qr: b(bilder.qr),
    zeit: zeit || undefined,
  };
}

/** PDF als Uint8Array. Mit `xml` entsteht PDF/A-3b mit eingebetteter factur-x.xml. */
export async function renderPdf(opts) {
  needTauri();
  const buf = await invoke("pdf_render", { args: args(opts) });
  return new Uint8Array(buf);
}

/** Vorschau-Bild einer Seite (ab 0) als data:-URL plus Seitenzahl. */
export async function renderPreview(opts, seite = 0, dpi = 110) {
  needTauri();
  const r = await invoke("pdf_preview", { args: args(opts), seite, dpi });
  return { src: `data:image/png;base64,${r.png}`, seiten: r.seiten };
}

export async function fontFamilies() {
  if (!isTauri()) return [];
  try { return await invoke("pdf_fonts"); } catch { return []; }
}

/** Komfort: Beleg + Layout → PDF. `xml` nur bei ZUGFeRD (CII EN 16931). */
export async function belegPdf(doc, { firma, layout, bilder, xml, profil = "EN 16931", heute } = {}) {
  const data = belegZuPdfDaten(doc, { firma, layout, heute });
  const ts = new Date(doc.lockedAt || Date.now()).toISOString().slice(0, 19);
  return renderPdf({ data, xml, profil, bilder, zeit: ts });
}

// --- Layouts und ihre Bilder ---------------------------------------------------
// Ein Layout verweist auf Logo/Briefpapier per BlobRef ({ hash, plainHash, mime, … }).
// Bilder werden einmal pro Sitzung geladen und im Speicher gehalten.
const bildCache = new Map();
export async function bilderFuerLayout(layout = {}, getBlob) {
  const lade = async (ref) => {
    if (!ref?.hash || !getBlob) return null;
    if (!bildCache.has(ref.hash)) bildCache.set(ref.hash, getBlob(ref).catch((e) => { bildCache.delete(ref.hash); throw e; }));
    return bildCache.get(ref.hash);
  };
  const [logo, briefpapier, briefpapierFolge] = await Promise.all([lade(layout.logo), lade(layout.briefpapier?.seite1), lade(layout.briefpapier?.folge)]);
  return { logo, briefpapier, briefpapierFolge };
}
export const merkeBild = (ref, bytes) => { if (ref?.hash) bildCache.set(ref.hash, Promise.resolve(bytes)); };

// Passendes Layout für einen Beleg: ausdrücklich gewählt → Standard für die Belegart →
// allgemeiner Standard → erstes Layout → eingebautes Standard-Layout.
export function layoutFuerBeleg(doc, layouts = []) {
  const aktiv = (layouts || []).filter((l) => !l.deleted);
  return aktiv.find((l) => l.id === doc.layoutId)
    || aktiv.find((l) => l.istStandard && l.art === doc.art)
    || aktiv.find((l) => l.istStandard && (!l.art || l.art === "alle"))
    || aktiv[0] || {};
}
