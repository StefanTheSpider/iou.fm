// PDF eines Belegs holen: archivierte Datei (GoBD: festgeschriebene Belege werden einmal erzeugt
// und danach immer genau so ausgegeben), sonst neu erzeugen. Genutzt von „Bestellungen“.
import { belegPdf, bilderFuerLayout, layoutFuerBeleg } from "./pdf.js";
import { pdfDateiname } from "./pdfModel.js";

/** Liefert { bytes, dateiname, archiv } – `archiv` ist der neue Blob-Verweis, falls frisch erzeugt und festgeschrieben. */
export async function belegPdfHolen(doc, { layouts = [], blobs = null } = {}) {
  const dateiname = (doc.test && !/^TEST/i.test(doc.nummer || "") ? "TEST " : "") + pdfDateiname(doc);
  const ref = doc.blobs?.pdfZugferd || doc.blobs?.pdf;
  if (ref && blobs) return { bytes: await blobs.get(ref), dateiname, archiv: null };
  const layout = layoutFuerBeleg(doc, layouts);
  const bilder = await bilderFuerLayout(layout, blobs?.get);
  const bytes = await belegPdf(doc.lockedAt ? doc : { ...doc, titel: doc.titel || "Entwurf" }, { firma: doc.firma, layout, bilder, heute: doc.datum });
  const archiv = doc.lockedAt && blobs ? await blobs.put(bytes, { mime: "application/pdf", name: dateiname }) : null;
  return { bytes, dateiname, archiv };
}
