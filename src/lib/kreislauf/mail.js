// E-Mail-Versand von Belegen und Mahnungen über den Hub (Resend). Der Hub prüft Empfänger,
// Anhänge (nur PDF/XML) und ein Tageslimit; er speichert keine Inhalte.
import { HUB_URL } from "../../config.js";
import { bytesToBase64 } from "./pdf.js";
import { belegGesperrt } from "./documents.js";

const FEHLER = {
  mail_not_configured: "Der E-Mail-Versand ist auf dem Server noch nicht eingerichtet.",
  bad_recipient: "Die E-Mail-Adresse des Kunden ist ungültig (höchstens 2 Empfänger).",
  bad_reply_to: "Die E-Mail-Adresse deiner Firma ist ungültig.",
  attachments_1_to_5: "Es muss mindestens ein PDF angehängt sein (höchstens 5).",
  only_pdf_or_xml: "Als Anhang sind nur PDF und XML erlaubt.",
  too_large: "Die Anhänge sind zusammen größer als 10 MB.",
  beleg_gesperrt: "Test- und Entwurfsbelege werden nie an Kunden geschickt, nur als Test-E-Mail an dich.",
  daily_limit: "Das Tageslimit für E-Mails ist erreicht. Bitte morgen erneut senden.",
  mail_failed: "Der Mail-Dienst hat die E-Mail abgelehnt. Bitte später erneut versuchen.",
};

/** @param attachments [{ filename, bytes (Uint8Array) }] */
export async function sendeMail(session, { to, replyTo, subject, text, attachments = [], art = "", doc = null }, fetchImpl = fetch) {
  if (art !== "test" && belegGesperrt(doc)) throw new Error(FEHLER.beleg_gesperrt);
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

const STATUS_TEXT = {
  delivered: "zugestellt", sent: "an den Empfänger-Server übergeben", queued: "in der Warteschlange", scheduled: "geplant",
  bounced: "abgelehnt (Bounce): die Adresse oder der Empfänger-Server nimmt sie nicht an", complained: "als Spam markiert",
  delivery_delayed: "verzögert, der Empfänger-Server nimmt gerade nicht an", opened: "zugestellt und geöffnet", clicked: "zugestellt und geöffnet",
  failed: "fehlgeschlagen", canceled: "abgebrochen",
};
export const statusText = (s) => STATUS_TEXT[s] || s || "unbekannt";

/** Zustellstatus einer über den Hub gesendeten E-Mail (Resend). */
export async function mailStatus(session, id, fetchImpl = fetch) {
  const r = await fetchImpl(HUB_URL.replace(/\/+$/, "") + `/api/tenants/${session.tenantId}/mail/status/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${session.accessKey}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Status nicht abrufbar (${r.status}).`);
  return j;
}

/** Status nach dem Senden einige Sekunden lang abfragen, bis er feststeht. */
export async function warteAufZustellung(session, id, { versuche = 6, pauseMs = 3000, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let letzte = null;
  for (let i = 0; i < versuche; i++) {
    await sleep(pauseMs);
    try { letzte = await mailStatus(session, id, fetchImpl); } catch { continue; }
    if (!["queued", "scheduled", "sent", "unbekannt"].includes(letzte.status)) return letzte;
  }
  return letzte;
}
