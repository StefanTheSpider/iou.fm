// Lizenz/Abo gegen den Hub (Stripe SEPA-Abo). Zahlungsdaten gibt der Kunde nur bei
// Stripe ein – die App öffnet nur die gehostete Bezahlseite.
import { HUB_URL } from "../config.js";

const api = (p) => HUB_URL.replace(/\/+$/, "") + p;
const auth = (s) => ({ Authorization: `Bearer ${s.accessKey}` });

// Anzeige-Infos des Preismodells (müssen zu server/billing.mjs passen). Alle Preise NETTO (B2B).
export const PRICE_NOTE = "Alle Preise netto, zzgl. USt. Monatlich kündbar.";
export const PRICING_INFO = {
  base: "9,99 €",
  tiers: [
    { label: "1 – 100", price: "0,30 €" },
    { label: "101 – 500", price: "0,20 €" },
    { label: "501 – 2.000", price: "0,10 €" },
    { label: "2.001 – 5.000", price: "0,06 €" },
    { label: "ab 5.001", price: "0,04 €" },
  ],
  vorgang: "festgeschriebene Rechnung, Gutschrift oder Storno · Zahlung in einer SEPA-Datei · per Mail eingegangener Beleg",
  frei: "Angebote, Entwürfe, Testrechnungen, Mahnungen, E-Mails, Zahlungsabgleich, Exporte",
  ebics: "19,99 €",
  bankfeed: "4,99 €",
  included: [
    "Alle Funktionen inklusive",
    "Unbegrenzt viele Nutzer",
    "Rechnungen & E-Rechnungen, Automatik, Mahnwesen",
    "SEPA-Auszahlungen: Erstattungen, Löhne, Lieferanten",
    "Belege revisionssicher + Steuerberater-Versand",
  ],
};
// Alt-Tarife (nur noch zur Anzeige bestehender Abos).
export const PLAN_INFO = [
  { key: "usage", label: "Nutzungsbasiert" },
  { key: "basis", label: "Basis (alt)" },
  { key: "pro", label: "Pro (alt)" },
  { key: "bank", label: "Bank (alt)" },
];
export const SEAT_INFO = { baseByPlan: { basis: 2, pro: 3, bank: 5 }, baseFallback: 9999, pack: 3, packPrice: "19,99 €" };
export function baseSeatsForPlan(plan) { return SEAT_INFO.baseByPlan[plan] ?? SEAT_INFO.baseFallback; }

export const euro = (cents) => (Number(cents || 0) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

// Darf dieser Lizenzstatus EBICS nutzen? Zusatzmodul EBICS, Alt-Tarif „Bank" oder Sonderstatus.
export function licenseAllowsEbics(license) {
  if (!license) return false;
  if (license.status === "exempt") return true;
  if (!license.active) return false;
  return license.plan === "bank" || !!license.addons?.ebics;
}

export async function getLicense(session) {
  if (!session?.tenantId) return null;
  const r = await fetch(api(`/api/tenants/${session.tenantId}/license`), { headers: auth(session) });
  return r.ok ? r.json() : null;
}

async function postBilling(session, sub, payload) {
  const r = await fetch(api(`/api/tenants/${session.tenantId}/billing/${sub}`), {
    method: "POST", headers: { ...auth(session), "Content-Type": "application/json" }, body: JSON.stringify(payload || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "billing_not_configured") throw new Error("Abo-Funktion ist serverseitig noch nicht eingerichtet.");
    if (j.error === "price_missing") throw new Error("Für diesen Tarif ist in Stripe noch kein Preis hinterlegt.");
    if (j.error === "no_subscription") throw new Error("Es ist noch kein Abo vorhanden.");
    if (j.error === "seats_not_configured") throw new Error("Sitzplatz-Paket ist in Stripe noch nicht eingerichtet.");
    if (j.error === "already_subscribed") throw new Error("Für dieses Konto ist bereits ein Abo hinterlegt – über »Abo verwalten« änderst du es.");
    throw new Error(j.detail || `Fehler (${r.status}).`);
  }
  return j;
}

// Kundenliste aus Stripe (nur Owner-Konto). Liefert { customers, count, mrr } oder null.
export async function getOwnerCustomers(session) {
  if (!session?.tenantId) return null;
  const r = await fetch(api(`/api/tenants/${session.tenantId}/owner/customers`), { headers: auth(session) });
  if (!r.ok) {
    if (r.status === 403) throw new Error("Nur im Owner-Konto verfügbar.");
    if (r.status === 503) throw new Error("Stripe ist serverseitig noch nicht eingerichtet.");
    throw new Error(`Laden fehlgeschlagen (${r.status}).`);
  }
  return r.json();
}

export const startCheckout = (session, plan, email, addons) => postBilling(session, "checkout", { plan, email, addons });
export const setAddons = (session, addons) => postBilling(session, "addons", addons);

// Anzahl Zahlungen eines SEPA-Laufs als Vorgänge melden (nur die Zahl – keine Namen/IBANs/Beträge).
// Die Komponenten feuern dafür das Ereignis „iou:sepa-created", App.jsx meldet es an den Hub.
export async function reportSepaUsage(session, batchId, count) {
  if (!session?.tenantId || !batchId || !(count > 0)) return null;
  const r = await fetch(api(`/api/tenants/${session.tenantId}/usage/sepa`), {
    method: "POST", headers: { ...auth(session), "Content-Type": "application/json" },
    body: JSON.stringify({ batchId: String(batchId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80), count }),
  });
  return r.ok ? r.json() : null;
}
export function announceSepaCreated(batchId, count) {
  try { window.dispatchEvent(new CustomEvent("iou:sepa-created", { detail: { batchId, count } })); } catch { /* ohne Fenster (Tests) */ }
}
export const openPortal = (session) => postBilling(session, "portal", {});
export const setSeatPacks = (session, packs) => postBilling(session, "seats", { packs });

// Owner-Status per Owner-ID (Secret) freischalten – einmalig.
export async function claimOwner(session, ownerId) {
  const r = await fetch(api(`/api/tenants/${session.tenantId}/claim-owner`), {
    method: "POST", headers: { ...auth(session), "Content-Type": "application/json" }, body: JSON.stringify({ ownerId }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "owner_id_not_set") throw new Error("Auf dem Server ist keine Owner-ID hinterlegt (Railway-Variable OWNER_ID fehlt).");
    if (j.error === "bad_owner_id") throw new Error("Owner-ID stimmt nicht.");
    throw new Error(j.detail || `Fehler (${r.status}).`);
  }
  return j;
}
