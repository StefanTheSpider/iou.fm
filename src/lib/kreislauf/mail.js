// E-Mail-Versand von Belegen und Mahnungen über den Hub (Resend). Der Hub prüft Empfänger,
// Anhänge (nur PDF/XML) und ein Tageslimit; er speichert keine Inhalte.
import { HUB_URL } from "../../config.js";
import { bytesToBase64 } from "./pdf.js";

const FEHLER = {
  mail_not_configured: "Der E-Mail-Versand ist auf dem Server noch nicht eingerichtet.",
  bad_recipient: "Die E-Mail-Adresse des Kunden ist ungültig (höchstens 2 Empfänger).",
  bad_reply_to: "Die E-Mail-Adresse deiner Firma ist ungültig.",
  attachments_1_to_5: "Es muss mindestens ein PDF angehängt sein (höchstens 5).",
  only_pdf_or_xml: "Als Anhang sind nur PDF und XML erlaubt.",
  too_large: "Die Anhänge sind zusammen größer als 10 MB.",
  daily_limit: "Das Tageslimit für E-Mails ist erreicht. Bitte morgen erneut senden.",
  mail_failed: "Der Mail-Dienst hat die E-Mail abgelehnt. Bitte später erneut versuchen.",
};

/** @param attachments [{ filename, bytes (Uint8Array) }] */
export async function sendeMail(session, { to, replyTo, subject, text, attachments = [], art = "" }, fetchImpl = fetch) {
  const r = await fetchImpl(HUB_URL.replace(/\/+$/, "") + `/api/tenants/${session.tenantId}/mail/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to, replyTo: replyTo || undefined, subject, text, art,
      attachments: attachments.map((a) => ({ filename: a.filename, content: bytesToBase64(a.bytes) })) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(FEHLER[j.error] || `E-Mail konnte nicht gesendet werden (${r.status}).`);
  return { id: j.id, at: j.at || new Date().toISOString() };
}
