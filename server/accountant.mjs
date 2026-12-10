// Monatlicher Buchhaltungs-Versand: baut aus dem Shopify-Feed eine CSV
// (Stornos + Erstattungen, nach Kategorie) und mailt sie per Resend-API.
import { countryFromTitle, countryName } from "./shopify.mjs";

const eur = (cents) => (Number(cents || 0) / 100).toFixed(2).replace(".", ",");
const deDate = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join(".") : "");
const csvCell = (s) => {
  const v = String(s ?? "");
  return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

// Kombiniert Stornos + Shopify-Erstattungen + App-/SEPA-Erstattungen zu EINER
// Zeile pro Vorgang – ohne Doppelzählung: ist eine Bestellung storniert UND
// erstattet, erscheint nur die Erstattung (das echte Geldereignis), markiert als
// „Storniert & erstattet". Reines Storno (ohne Refund) bleibt als „Stornierung".
const vz = (verb, orderNumber, event) => `${verb} ${orderNumber || ""}${event ? " " + event : ""}`.trim();
export function combinedEntries(feed, appRefunds = []) {
  const cancels = feed?.cancellations || [];
  const refunds = feed?.refunds || [];
  const cancelledOrders = new Set(cancels.map((c) => c.orderNumber));
  const refundedOrders = new Set(refunds.map((r) => r.orderNumber));
  const rows = [];
  for (const r of refunds) {
    rows.push({
      art: cancelledOrders.has(r.orderNumber) ? "Storniert & erstattet" : "Erstattung",
      event: r.event, date: r.date, customer: r.customer, orderNumber: r.orderNumber,
      category: r.category, amountCents: r.amountCents, paidCents: r.paidCents ?? r.amountCents,
      paymentMethod: r.paymentMethod || "",
      purpose: r.purpose || vz("Erstattung", r.orderNumber, r.event),
    });
  }
  for (const c of cancels) {
    if (refundedOrders.has(c.orderNumber)) continue; // schon über die Erstattung abgebildet
    rows.push({
      art: "Stornierung", event: c.event, date: c.date, customer: c.customer, orderNumber: c.orderNumber,
      category: c.category, amountCents: c.amountCents, paidCents: c.amountCents,
      paymentMethod: c.paymentMethod || "",
      purpose: vz("Stornierung", c.orderNumber, c.event),
    });
  }
  for (const a of (appRefunds || [])) {
    rows.push({
      art: "Erstattung (App/SEPA)", event: a.event, date: a.date, customer: a.customer, orderNumber: a.orderNumber,
      category: a.category || "", amountCents: a.amountCents, paidCents: a.paidCents ?? a.amountCents,
      paymentMethod: a.paymentMethod || "",
      purpose: a.purpose || vz("Erstattung", a.orderNumber, a.event),
      note: a.note || "", refundMode: a.refundMode || "", feePct: a.feePct || "",
    });
  }
  return rows;
}

// Erstattungsart lesbar: aus dem App-Modus (full/fee/fixed) oder – fehlt der – aus den Beträgen
// abgeleitet (Teil vs. voller Betrag), damit die Buchhalterin Teilbetrag/Vollbetrag sofort sieht.
export function erstattungsartLabel(r) {
  if (r.refundMode === "full") return "Voll (100 %)";
  if (r.refundMode === "fee") return `Teil${r.feePct ? ` (${r.feePct} % Gebühr)` : ""}`;
  if (r.refundMode === "fixed") return "Fester Betrag";
  if (/Stornierung/i.test(r.art || "") && !/erstattet/i.test(r.art || "")) return "Storno";
  const paid = r.paidCents ?? r.amountCents;
  if (paid > 0 && r.amountCents != null) return r.amountCents < paid ? "Teilbetrag" : "Voller Betrag";
  return "";
}
export function entriesForMonth(feed, ym, appRefunds = []) {
  return combinedEntries(feed, appRefunds)
    .filter((r) => String(r.date || "").slice(0, 7) === ym)
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

// Land je Zeile (DE/AT/…): aus dem Feed-Eintrag (Ländercode im Artikeltitel), sonst aus einem
// anderen Feed-Eintrag derselben Bestellung, sonst aus Kategorie/Veranstaltung, sonst Inland.
export function landLookup(feed) {
  const m = new Map();
  for (const k of ["refunds", "cancellations", "fulfillments"]) {
    for (const e of feed?.[k] || []) if (e?.country && e.orderNumber && !m.has(String(e.orderNumber))) m.set(String(e.orderNumber), e.country);
  }
  return (r) => r.country || m.get(String(r.orderNumber || "").replace(/^#/, "")) ||
    (r.category === "Österreich" ? "AT" : countryFromTitle(r.event || ""));
}
// Reihenfolge: Deutschland, Österreich, danach alle anderen Länder alphabetisch.
// CSV (deutsch: ; getrennt, Komma als Dezimal) für die Buchhaltung.
// Spalte „Land“: das Land jeder Zeile aus dem Ländercode im Artikeltitel (alle Länder, nicht nur DE/AT).
export function buildAccountantCsv(feed, ym, appRefunds = []) {
  const head = ["Art", "Veranstaltung", "Datum", "Kunde", "Bestellnummer", "Kategorie", "Land", "Erstattungsart", "Zahlungsmethode", "Verwendungszweck", "Urspr. gezahlt (EUR)", "Erstattet/Storniert (EUR)", "Kommentar"];
  const entries = entriesForMonth(feed, ym, appRefunds);
  const land = landLookup(feed);
  const rows = entries.map((r) => [
    r.art, r.event || "", deDate(r.date), r.customer || "", r.orderNumber || "", r.category || "", countryName(land(r)),
    erstattungsartLabel(r), r.paymentMethod || "", r.purpose || "", eur(r.paidCents), eur(r.amountCents), r.note || "",
  ]);
  const sum = entries.reduce((s, r) => s + (r.amountCents || 0), 0);
  rows.push([]);
  rows.push(["Summe", "", "", "", "", "", "", "", "", "", "", eur(sum), ""]);
  // UTF-8-BOM voranstellen, damit Excel ä/ö/ü korrekt anzeigt (sonst „Ã¤").
  return "\uFEFF" + [head, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
}

// --- Versand-Archiv (ausgeführte Bestellungen) ------------------------------
export function fulfillmentsForMonth(feed, ym) {
  return (feed?.fulfillments || [])
    .filter((f) => String(f.date || "").slice(0, 7) === ym)
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}
// CSV der in einem Monat ausgeführten Bestellungen (mit Spalte „Land“). Keine -> "" (dann nicht versenden).
export function buildFulfillmentsCsv(feed, ym) {
  const entries = fulfillmentsForMonth(feed, ym);
  if (!entries.length) return "";
  const head = ["Kunde", "Bestellnummer", "Betrag (EUR)", "Zahlungsmethode", "Veranstaltung", "Veranstaltungsdatum", "Ausführungsdatum", "Kategorie", "Land"];
  const land = landLookup(feed);
  const rows = entries.map((f) => [
    f.customer || "", f.orderNumber || "", eur(f.amountCents), f.paymentMethod || "",
    f.event || "", deDate(f.eventDate), deDate(f.date), f.category || "", countryName(land(f)),
  ]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
}

// Vormonat als "YYYY-MM" relativ zu einem Stichtag (Standard: heute).
export function prevMonthKey(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth(); // 0-basiert
  const pm = m === 0 ? 12 : m;                  // Vormonat 1-12
  const py = m === 0 ? y - 1 : y;
  return `${py}-${String(pm).padStart(2, "0")}`;
}
// Aktueller Monat als "YYYY-MM".
export function thisMonthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Ist d der letzte Tag des Monats? (für den Monatsend-Versand)
export function isLastDayOfMonth(d = new Date()) {
  const t = new Date(d);
  t.setDate(t.getDate() + 1);
  return t.getDate() === 1;
}

// Allgemeiner Versand mit beliebigen (Base64-)Anhängen – z. B. Rechnungs-PDFs an
// Steuerberater oder die DATEV-Belegtransfer-Adresse.
export async function sendAttachmentsViaResend({ apiKey, from, to, cc, subject, text, attachments }) {
  const body = {
    from, to: Array.isArray(to) ? to : [to],
    ...(cc ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
    subject, text,
    attachments: (attachments || []).map((a) => ({ filename: a.filename, content: a.content })),
  };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json().catch(() => ({}));
}

// Versand über Resend (HTTP-API, keine Abhängigkeit nötig).
export async function sendViaResend({ apiKey, from, to, cc, subject, text, filename, csv }) {
  const body = {
    from, to: Array.isArray(to) ? to : [to],
    ...(cc ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
    subject, text,
    attachments: [{ filename, content: Buffer.from(csv, "utf8").toString("base64") }],
  };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json().catch(() => ({}));
}
