// Test-E-Mails: überall, wo iou.fm E-Mails verschickt, kann man sich dieselbe E-Mail vorher
// selbst schicken. Sie geht nur an die eigene Adresse, trägt „[TEST]“ im Betreff, ändert
// keinen Versandstatus und verbraucht keine Nummer.
import { alleVorlagen } from "./automatik.js";

const EMAIL = /^[^\s@<>"(),;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

/** Die eigene Adresse für Test-E-Mails: Firmen-E-Mail, sonst das verbundene Postfach. */
export function eigeneAdresse(data = {}) {
  for (const a of [data.company?.email, data.mailKonto?.email]) {
    const s = String(a || "").trim();
    if (EMAIL.test(s)) return s;
  }
  return "";
}

/** Alle Adressen, an die Test-E-Mails gehen können: eigene + gespeicherte Test-Empfänger. */
export function testAdressen(data = {}) {
  const alle = [data.company?.email, data.mailKonto?.email, ...(data.config?.testEmpfaenger || [])].map((x) => String(x || "").trim()).filter((x) => EMAIL.test(x));
  const gesehen = new Set();
  return alle.filter((x) => { const k = x.toLowerCase(); if (gesehen.has(k)) return false; gesehen.add(k); return true; });
}
export const gueltigeAdresse = (s) => EMAIL.test(String(s || "").trim());
/** Test-Empfänger in data.config.testEmpfaenger speichern (geräteübergreifend). */
export function mitTestEmpfaenger(d, adresse) {
  const a = String(adresse || "").trim();
  const liste = d.config?.testEmpfaenger || [];
  if (!EMAIL.test(a) || liste.some((x) => x.toLowerCase() === a.toLowerCase())) return d;
  return { ...d, config: { ...(d.config || {}), testEmpfaenger: [...liste, a].slice(-10) } };
}
export function ohneTestEmpfaenger(d, adresse) {
  return { ...d, config: { ...(d.config || {}), testEmpfaenger: (d.config?.testEmpfaenger || []).filter((x) => x.toLowerCase() !== String(adresse).toLowerCase()) } };
}

export const KEINE_EIGENE_ADRESSE = "Trag unter „Firma, Steuer & Nummern“ deine E-Mail-Adresse ein. Dorthin gehen die Test-E-Mails.";

export const testBetreff = (betreff) => `[TEST] ${String(betreff || "").replace(/^\[TEST\]\s*/i, "")}`.trim();

/** Kopfzeile, damit klar ist, dass es ein Test war und wer die echte E-Mail bekommen würde. */
export function testText(text, echterEmpfaenger = "") {
  const wer = echterEmpfaenger ? `Im Ernstfall geht diese E-Mail an: ${echterEmpfaenger}` : "Im Ernstfall geht diese E-Mail an den Empfänger, nicht an dich.";
  return `*** TEST-E-MAIL aus iou.fm – nur an dich gesendet, niemand sonst hat sie bekommen. ***\n${wer}\n\n------------------------------------------------------------\n\n${String(text || "")}`;
}

/** Die E-Mail-Vorlage, mit der ein Beleg dieser Art an den Kunden ginge. */
export function vorlageFuerBeleg(data = {}, art = "rechnung") {
  const v = alleVorlagen(data);
  const id = art === "gutschrift" || art === "storno" ? "v-gutschrift" : "v-rechnung";
  const treffer = v.find((x) => x.id === id);
  if (treffer && art !== "angebot") return treffer;
  return {
    id: "v-beleg", name: "Beleg an Kunden",
    betreff: "{DocumentType} {DocumentNumber}",
    text: "{CustomerSalutationFormal},\n\nim Anhang finden Sie {DocumentType} {DocumentNumber}.\n\nViele Grüße\n{CompanyName}",
  };
}

/** Kleines gültiges PDF („Testbeleg“), damit ein Test-Belegversand einen echten Anhang hat. */
export function testPdf(zeile = "Testbeleg von iou.fm") {
  const txt = String(zeile).replace(/[^\x20-\x7e]/g, "?").replace(/[()\\]/g, "\\$&");
  const stream = `BT /F1 18 Tf 72 760 Td (${txt}) Tj 0 -28 Td /F1 11 Tf (Diese Datei ist nur ein Test und kein echter Beleg.) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
