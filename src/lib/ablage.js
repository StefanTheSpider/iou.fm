// Rechnungs-Ablage im eigenen Ordner des Kunden (Dropbox, Google Drive, OneDrive, iCloud, Netzlaufwerk).
//
// Der Admin wählt den Zielordner EINMAL (Stammdaten → Belege & Buchhaltung). Er liegt geräteunabhängig in
// data.config.ablage = { anbieter, relativ, absolut } und gilt für alle Rechner: jeder findet ihn in SEINEM
// Cloud-Ordner wieder (Rust: src-tauri/src/ablage.rs). Auf dem iou.fm-Server liegen keine Rechnungs-PDFs.
//
// Aufbau:  <Zielordner>/Eingang/…                         eingelesen, noch nicht bezahlt
//          <Zielordner>/2026/2026-12_Dezember/…          bezahlt (Monat = Zahlungsdatum)
// Dateiname: <Zahlungsdatum>_<Lieferant>_<Rechnungsnummer>.pdf – nur Unterstriche, keine Leerzeichen.

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** Teil eines Datei-/Ordnernamens: Buchstaben, Ziffern, Punkt, Bindestrich; alles andere wird "_". */
export function namensTeil(s) {
  return String(s ?? "").normalize("NFC").replace(/[^\p{L}\p{N}.\-]+/gu, "_").replace(/_+/g, "_").replace(/^[_.]+|[_.]+$/g, "").slice(0, 80);
}

/** ["2026", "2026-12_Dezember"] für ein ISO-Datum (YYYY-MM-DD). */
export function monatsTeile(datumIso) {
  const [j, m] = String(datumIso || "").slice(0, 10).split("-");
  const mi = Math.min(12, Math.max(1, Number(m) || 1));
  return [j || String(new Date().getFullYear()), `${j}-${String(mi).padStart(2, "0")}_${MONATE[mi - 1]}`];
}

const endungVon = (name) => (/\.xml$/i.test(String(name || "")) ? ".xml" : ".pdf");

/** Dateiname im Monatsordner. proformaNr: Nummer der Proforma, über die bezahlt wurde. */
export function ablageDateiname({ datum, lieferant, nummer, proforma = false, proformaNr = "", dateiName = "" }) {
  const teile = [String(datum || "").slice(0, 10), proforma ? "Proforma" : "", namensTeil(lieferant) || "Lieferant", namensTeil(nummer) || "ohne_Nr"];
  if (proformaNr) teile.push("ueber_Proforma", namensTeil(proformaNr));
  return teile.filter(Boolean).join("_") + endungVon(dateiName);
}

/** Pfad-Teile für eine bezahlte Rechnung: [Jahr, Monat, Dateiname]. */
export function ablageTeile(r, datum, proforma = null) {
  return [...monatsTeile(datum), ablageDateiname({ datum, lieferant: r.creditorName, nummer: r.invoiceNumber, proforma: !!r.proforma, proformaNr: proforma ? (proforma.invoiceNumber || proforma.fileName || "") : "", dateiName: r.fileName })];
}

/** Pfad-Teile im Eingang (noch nicht bezahlt). Die Kennung am Ende verhindert Namenskollisionen. */
export function eingangTeile(r, heute) {
  return ["Eingang", `${String(heute).slice(0, 10)}_${namensTeil(r.creditorName) || "Lieferant"}_${namensTeil(r.invoiceNumber) || "ohne_Nr"}_${String(r.id).slice(0, 6)}${endungVon(r.fileName)}`];
}

// ------------------------------------------------------------- Tauri-Aufrufe ---
const isTauri = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
async function invoke(cmd, args) {
  const { invoke: inv } = await import("@tauri-apps/api/core");
  return inv(cmd, args);
}
const ort = (cfg) => ({ anbieter: cfg.anbieter, relativ: cfg.relativ || "", absolut: cfg.absolut || "" });

/** Ist ein Ablage-Ordner eingerichtet (und wir in der Desktop-App)? */
export const ablageEingerichtet = (cfg) => !!(isTauri() && cfg && cfg.anbieter && (cfg.relativ || cfg.absolut));

export const ANBIETER = { dropbox: "Dropbox", gdrive: "Google Drive", onedrive: "OneDrive", icloud: "iCloud Drive", pfad: "Ordner" };

export async function ablageWaehlen() { return isTauri() ? invoke("ablage_waehlen") : null; }
export async function ablageAufloesen(cfg) { return ablageEingerichtet(cfg) ? invoke("ablage_aufloesen", ort(cfg)) : null; }

function b64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = ""; const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) bin += String.fromCharCode.apply(null, b.subarray(i, i + chunk));
  return btoa(bin);
}
/** Datei schreiben. Gibt den relativen Pfad zurück (bei gleichem Namen „_2“ …). */
export async function ablageSchreiben(cfg, teile, bytesOderB64) {
  const daten = typeof bytesOderB64 === "string" ? bytesOderB64 : b64(bytesOderB64);
  return invoke("ablage_schreiben", { ...ort(cfg), teile, daten });
}
export async function ablageVerschieben(cfg, von, nach) { return invoke("ablage_verschieben", { ...ort(cfg), von, nach }); }
export async function ablageOeffnen(cfg, datei) { return invoke("ablage_oeffnen", { ...ort(cfg), datei }); }
export async function ablageLesen(cfg, datei) {
  const s = await invoke("ablage_lesen", { ...ort(cfg), datei });
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
