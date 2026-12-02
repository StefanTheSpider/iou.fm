// Briefpapier hochladen: Typst kann im PDF/A-Modus keine fremden PDFs einbetten (Spike E5).
// Deshalb wird ein PDF-Briefpapier beim Hochladen einmalig mit pdf.js in 300 dpi gerastert.
// Seite 1 = erste Seite, Folgeseiten = zweite Seite des PDFs (falls vorhanden).
// PNG/JPEG werden unverändert übernommen. Das Ergebnis landet verschlüsselt im Blob-Speicher.
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const BRIEFPAPIER_DPI = 300;
const MAX_BYTES = 20 * 1024 * 1024;

async function canvasPng(canvas) {
  const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

async function seiteAlsPng(pdf, nr, dpi) {
  const page = await pdf.getPage(nr);
  const vp = page.getViewport({ scale: dpi / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); // keine Transparenz (PDF/A)
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const w = vp.width * 72 / dpi, h = vp.height * 72 / dpi; // in pt
  return { png: await canvasPng(canvas), istA4: Math.abs(w - 595.3) < 6 && Math.abs(h - 841.9) < 6 };
}

/**
 * @param {File} file  PDF, PNG oder JPEG
 * @returns {{ seite1: {bytes, mime}, folge: {bytes, mime}|null, hinweis: string }}
 */
export async function briefpapierAusDatei(file, dpi = BRIEFPAPIER_DPI) {
  if (file.size > MAX_BYTES) throw new Error("Das Briefpapier ist größer als 20 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const typ = file.type || "";
  if (typ === "image/png" || typ === "image/jpeg") {
    return { seite1: { bytes, mime: typ }, folge: null, hinweis: "Bild übernommen. Es sollte eine ganze A4-Seite zeigen (2480 × 3508 Pixel bei 300 dpi)." };
  }
  if (typ !== "application/pdf" && !/\.pdf$/i.test(file.name || "")) throw new Error("Bitte ein PDF, PNG oder JPEG wählen.");
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  const s1 = await seiteAlsPng(pdf, 1, dpi);
  const s2 = pdf.numPages > 1 ? await seiteAlsPng(pdf, 2, dpi) : null;
  return {
    seite1: { bytes: s1.png, mime: "image/png" },
    folge: s2 ? { bytes: s2.png, mime: "image/png" } : null,
    hinweis: s1.istA4 ? (s2 ? "Seite 1 und Folgeseite übernommen." : "Seite 1 übernommen; Folgeseiten nutzen dasselbe Briefpapier.") : "Achtung: Das Briefpapier ist nicht DIN A4 und wird auf A4 gestreckt.",
  };
}
