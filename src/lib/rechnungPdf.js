// PDF einer Eingangsrechnung wiederfinden – auf jedem Rechner.
// Quellen: der gemeinsame Ablage-Ordner des Kunden (ablagePfad, siehe lib/ablage.js), der Beleg aus dem
// Mail-Eingang (belegId) oder das im Speicher dieses Rechners liegende PDF. Auf dem iou.fm-Server liegen
// KEINE hineingezogenen Rechnungs-PDFs.

/** Was ein Archiv-Eintrag über eine Rechnung braucht, um ihr PDF später wieder zu laden. */
export function rechnungVerweis(r) {
  return {
    id: r.id, invoiceNumber: r.invoiceNumber || "", creditorName: r.creditorName || "", amount: r.amount || "",
    fileName: r.fileName || "", ...(r.ablagePfad ? { ablagePfad: r.ablagePfad } : {}), ...(r.belegId ? { belegId: r.belegId } : {}),
    ...(r.proforma ? { proforma: true } : {}),
  };
}

export const hatPdf = (r) => !!(r?.ablagePfad || r?.belegId);

/** Lädt das PDF. Gibt { bytes: Uint8Array, filename } zurück oder wirft mit verständlicher Meldung. */
export async function rechnungPdfLaden(r, { mailbox, lokal } = {}) {
  const name = r.fileName || "Rechnung.pdf";
  if (r.belegId && mailbox) {
    const files = await mailbox.files(r.belegId);
    const want = String(r.fileName || "").toLowerCase();
    const f = files.find((x) => want && String(x.name).toLowerCase().endsWith(want))
      || files.find((x) => /\.(pdf|xml)$/i.test(x.name) && !/_beleg\.pdf$/i.test(x.name))
      || files.find((x) => /_beleg\.pdf$/i.test(x.name));
    if (!f) throw new Error("Zu diesem Beleg ist keine PDF-Datei im Mail-Archiv.");
    return { bytes: new Uint8Array(await mailbox.fileBytes(r.belegId, f.name)), filename: name || String(f.name).replace(/^[0-9a-f-]{36}_/i, "") };
  }
  if (lokal) {
    const bin = atob(lokal.content);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, filename: lokal.filename || name };
  }
  throw new Error("Das PDF dieser Rechnung liegt nur auf dem Rechner, der sie eingelesen hat. Mit einem Ablage-Ordner (Stammdaten → Belege & Buchhaltung) ist es auf jedem Rechner verfügbar.");
}

/** Datei in „Downloads“ speichern (Tauri-sicher: Blob + <a download>, kein window.open). */
export function pdfSpeichern({ bytes, filename }) {
  const typ = /\.xml$/i.test(filename) ? "application/xml" : "application/pdf";
  const url = URL.createObjectURL(new Blob([bytes], { type: typ }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const normName = (s) => String(s || "").toLowerCase().replace(/[&+.,\-()]/g, " ").replace(/\b(gmbh|ug|ag|kg|ohg|gbr|ek|e k|und|haftungsbeschränkt|co)\b/g, " ").replace(/\s+/g, " ").trim();
const normIban = (s) => String(s || "").replace(/\s/g, "").toUpperCase();

/**
 * Mögliche Proforma-/Vorab-Rechnungen zu einer Rechnung: bereits bezahlte (erledigte) Rechnungen desselben
 * Lieferanten (gleiche IBAN oder gleicher Name), die noch keiner Endrechnung zugeordnet sind.
 * Sortiert: als Proforma erkannte und Betragstreffer zuerst, dann neueste.
 */
export function proformaKandidaten(r, alle = [], cents = (x) => Math.round(parseFloat(String(x.amount || "0").replace(",", ".")) * 100) || 0) {
  const iban = normIban(r.iban), name = normName(r.creditorName);
  const betrag = cents(r);
  return alle
    .filter((x) => x.id !== r.id && x.status === "erledigt" && !x.endrechnungId)
    .filter((x) => (iban && normIban(x.iban) === iban) || (name && normName(x.creditorName) === name))
    .map((x) => ({ r: x, gleicherBetrag: betrag > 0 && cents(x) === betrag, differenz: cents(x) - betrag }))
    .sort((a, b) => (Number(!!b.r.proforma) - Number(!!a.r.proforma)) || (Number(b.gleicherBetrag) - Number(a.gleicherBetrag))
      || String(b.r.erledigtAm || "").localeCompare(String(a.r.erledigtAm || "")));
}
