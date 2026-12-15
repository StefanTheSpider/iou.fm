// Lizenz-/Tarifmodell für iou.fm. Drei Tarife, 7 Tage kostenloser Test.
// Die echten Stripe-Preis-IDs kommen aus ENV (du legst die Produkte in Stripe an).
//
// Sanfter Rollout: Erst wenn BILLING_ENFORCE=1 gesetzt ist, sperrt die App nach
// Ablauf wirklich. Bis dahin nur Hinweis – so sperrst du dich beim Testen nicht aus.

import { extrasSicht } from "../src/lib/extras/index.js";
export const TRIAL_DAYS = 7;

// Sitzplätze (Mitarbeiter-Logins): Inklusiv-Plätze gestaffelt nach Tarif.
// Basis 2, Pro 3, Bank 5 – weitere in 3er-Paketen (je 19,99 € netto) nachkaufbar.
export const BASE_SEATS_BY_PLAN = { basis: 2, pro: 3, bank: 5 };
export const BASE_SEATS_FALLBACK = 2; // z. B. während der Testphase ohne gewählten Tarif
export function baseSeatsForPlan(plan) { return BASE_SEATS_BY_PLAN[plan] ?? BASE_SEATS_FALLBACK; }
export const SEAT_PACK = 3;
export const SEAT_PACK_PRICE = "19,99 €";
export function seatPriceId() { return process.env.STRIPE_PRICE_SEATS || ""; }

// Sitzplätze aus den Subscription-Items berechnen:
// Inklusiv-Plätze des gebuchten Tarifs + nachgekaufte 3er-Pakete.
export function seatsFromSubscription(sub) {
  const items = sub?.items?.data || [];
  const seatId = seatPriceId();
  let packs = 0;
  let plan = null;
  for (const it of items) {
    const p = planForPriceId(it?.price?.id);
    if (p) plan = p;
    if (seatId && it?.price?.id === seatId) packs += Number(it.quantity || 0);
  }
  return baseSeatsForPlan(plan) + packs * SEAT_PACK;
}

export const PLANS = {
  basis: {
    key: "basis", label: "Basis", price: "49,99 €", period: "/ Monat", priceEnv: "STRIPE_PRICE_BASIS",
    features: [
      "SEPA-Sammelüberweisungen (pain.001)",
      "Erstattungen & Stornos",
      "Shop-Anbindung (Shopify, WooCommerce, Shopware)",
      "DATEV-/CSV-Export + Archiv",
    ],
  },
  pro: {
    key: "pro", label: "Pro", price: "99,99 €", period: "/ Monat", priceEnv: "STRIPE_PRICE_PRO", popular: true,
    features: [
      "Alles aus Basis",
      "Lohnläufe (DATEV-PDF-Import)",
      "Rechnungen & E-Rechnungen (ZUGFeRD/XRechnung)",
      "Mehrere Benutzer + Buchhalter-Monatsversand",
    ],
  },
  bank: {
    key: "bank", label: "Bank", price: "169,99 €", period: "/ Monat", priceEnv: "STRIPE_PRICE_BANK",
    features: [
      "Alles aus Pro",
      "EBICS-Direktversand an die Bank",
      "Freigabe über die App deiner Bank",
      "Vier-Augen-Freigabe",
    ],
  },
};

export const PLAN_ORDER = ["basis", "pro", "bank"];

export function planExists(plan) { return Object.prototype.hasOwnProperty.call(PLANS, plan); }
export function priceIdForPlan(plan) { return process.env[PLANS[plan]?.priceEnv] || ""; }

// ===== Nutzungsbasiertes Modell (ab Dez. 2026) =================================
// Grundgebühr + gestaffelter Preis pro „Vorgang“ (Stripe-Zähler) + optionale Zusatzmodule.
// Vorgang = festgeschriebene Rechnung/Gutschrift/Storno, Zahlung in SEPA-Datei/EBICS,
// per Mail eingegangener Beleg. Alle Funktionen inklusive, unbegrenzt viele Nutzer.
export const USAGE_PLAN = "usage";
export const UNLIMITED_SEATS = 9999;
export const PRICING = {
  base: { cents: 999, label: "9,99 €" },
  // Stufen (graduated): jede Stufe gilt nur für die Vorgänge in ihrem Bereich.
  tiers: [
    { upTo: 100, cents: 30 }, { upTo: 500, cents: 20 }, { upTo: 2000, cents: 10 },
    { upTo: 5000, cents: 6 }, { upTo: Infinity, cents: 4 },
  ],
  ebics: { cents: 1999, label: "19,99 €" },
  bankfeed: { cents: 499, label: "4,99 €" },
};
export const basePriceId = () => (process.env.STRIPE_PRICE_BASE || "").trim();
export const vorgangPriceId = () => (process.env.STRIPE_PRICE_VORGANG || "").trim();
export const ebicsPriceId = () => (process.env.STRIPE_PRICE_EBICS || "").trim();
export const bankfeedPriceId = () => (process.env.STRIPE_PRICE_BANKFEED || "").trim();
export const meterEventName = () => (process.env.STRIPE_METER_EVENT || "iou_vorgang").trim();
export const usageModelReady = () => Boolean(basePriceId() && vorgangPriceId());

// Geschätzte Vorgangskosten (Cent, netto) für n Vorgänge im Monat – exakt wie die Stripe-Staffel.
export function estimateVorgangCents(n) {
  let rest = Math.max(0, Math.floor(Number(n) || 0)), prev = 0, sum = 0;
  for (const t of PRICING.tiers) {
    const k = Math.min(rest, t.upTo - prev);
    if (k <= 0) break;
    sum += k * t.cents; rest -= k; prev = t.upTo;
  }
  return sum;
}

// Zusatzmodule aus den Subscription-Items ablesen.
export function addonsFromSubscription(sub) {
  const out = { ebics: false, bankfeed: 0 };
  for (const it of sub?.items?.data || []) {
    const id = it?.price?.id;
    if (id && id === ebicsPriceId()) out.ebics = true;
    if (id && id === bankfeedPriceId()) out.bankfeed += Number(it.quantity || 1);
  }
  return out;
}

// Stripe-Preis-ID -> Tarif-Key (für Webhook-Events). Neues Modell: Grundgebühr = "usage".
export function planForPriceId(priceId) {
  if (priceId && priceId === basePriceId()) return USAGE_PLAN;
  for (const k of PLAN_ORDER) if (priceIdForPlan(k) && priceIdForPlan(k) === priceId) return k;
  return null;
}
// Gehört der Preis zu iou.fm (Foreign-Filter, das Stripe-Konto teilen sich mehrere Apps)?
export function isIouPrice(priceId) {
  if (!priceId) return false;
  return Boolean(planForPriceId(priceId)) || [vorgangPriceId(), ebicsPriceId(), bankfeedPriceId(), seatPriceId()].includes(priceId);
}

export function billingEnforced() { return process.env.BILLING_ENFORCE === "1"; }

// Sonderstatus: der Anbieter (Owner) und seine eigenen Mandanten (z. B. Tix & Travel)
// zahlen nie. Freigeschaltet wird einmalig per Owner-ID (Secret) – siehe claim-owner-Route.
// Danach trägt der Mandant das Flag t.billingExempt. Zusätzlich optional über ENV:
//   EXEMPT_TENANTS = kommagetrennte Tenant-IDs
//
// Befristete Befreiung (z. B. Tix & Travel nur bis 31.12.2026):
//   EXEMPT_TENANTS = "tenantA@2027-01-01,tenantB"   (Datum = erster zahlungspflichtiger Tag)
//   EXEMPT_TENANTS_UNTIL = 2027-01-01               (gilt für alle Einträge OHNE eigenes Datum)
// Der Owner-Mandant (t.billingExempt, per OWNER_ID) bleibt immer dauerhaft befreit.
function parseDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  // Mitternacht deutscher Zeit (Winter, +01:00) – der Stichtag 1.1. beginnt um 00:00 in DE.
  return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00+01:00`) : null;
}
export function exemptEntry(t) {
  if (!t) return null;
  const globalUntil = parseDay(process.env.EXEMPT_TENANTS_UNTIL);
  for (const raw of (process.env.EXEMPT_TENANTS || "").split(",")) {
    const [id, day] = raw.trim().split("@");
    if (id && id === t.tenantId) return { until: day ? parseDay(day) : globalUntil };
  }
  return null;
}
// Ende einer Befreiung – egal woher sie kommt (Flag oder EXEMPT_TENANTS):
//   PAID_FROM = "tenantId@2027-01-01,…"   → ab diesem Tag zahlungspflichtig.
// So lässt sich z. B. Tix & Travel befristen, ohne die bestehende Befreiung anzufassen.
export function paidFromMs(t) {
  if (!t) return null;
  for (const raw of (process.env.PAID_FROM || "").split(",")) {
    const [id, day] = raw.trim().split("@");
    if (id && id === t.tenantId && day) return parseDay(day);
  }
  return null;
}
// Bis wann ist der Mandant befreit? null = dauerhaft bzw. gar nicht befristet.
export function exemptUntilMs(t) {
  if (!t) return null;
  const pf = paidFromMs(t);
  if (pf != null && (t.billingExempt || exemptEntry(t))) return pf;
  if (t.billingExempt) return null;
  return exemptEntry(t)?.until ?? null;
}
export function isExemptTenant(t, now = Date.now()) {
  if (!t) return false;
  const pf = paidFromMs(t);
  if (pf != null && now >= pf) return false; // Befreiung abgelaufen
  if (t.billingExempt) return true;
  const e = exemptEntry(t);
  if (!e) return false;
  return e.until == null || now < e.until;
}

// Welche Funktion ist im Tarif enthalten? (für Feature-Gating in der App)
// Neues Modell: alle Funktionen inklusive, EBICS nur mit Zusatzmodul.
export function planAllows(plan, feature, addons = {}) {
  if (plan === USAGE_PLAN) return feature === "ebics" ? !!addons.ebics : true;
  const rank = { basis: 1, pro: 2, bank: 3 }[plan] || 0;
  if (feature === "ebics") return rank >= 3 || !!addons.ebics;
  if (feature === "lohn" || feature === "rechnungen") return rank >= 2; // ab Pro
  return rank >= 1;
}

// Lizenz-Sicht für einen Mandanten berechnen.
export function licenseView(t, usage = null) {
  const lic = t.license || {};
  const now = Date.now();
  const trialEndsAt = t.trialEndsAt ? Date.parse(t.trialEndsAt) : null;
  const exempt = isExemptTenant(t, now); // Owner dauerhaft, befristet befreite Mandanten bis Stichtag
  const exemptUntil = exemptUntilMs(t);
  const hasSub = !!t.stripeSubscriptionId && lic.status !== "canceled";

  let status = lic.status || (trialEndsAt ? "trialing" : "none");
  let active = false;

  if (exempt) { status = "exempt"; active = true; }
  else if (lic.status === "active") active = true;
  else if (lic.status === "past_due") active = true;           // Kulanz im Zahlungsverzug
  // Stripe-Testzeitraum (z. B. Lastschrift hinterlegt, erste Abbuchung erst ab Stichtag) zählt als aktiv.
  else if (lic.status === "trialing" && hasSub) active = true;
  else if ((lic.status || "trialing") === "trialing" && trialEndsAt && now < trialEndsAt) active = true;

  const trialDaysLeft = trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt - now) / 86400000)) : 0;
  const plan = lic.plan || null;
  const addons = lic.addons || { ebics: false, bankfeed: 0 };
  // Neues Modell (oder noch kein Tarif): unbegrenzt viele Nutzer. Alt-Tarife behalten ihre Plätze.
  const legacy = plan && plan !== USAGE_PLAN;
  const seatsAllowed = legacy ? (lic.seats || baseSeatsForPlan(plan)) : UNLIMITED_SEATS;

  return {
    plan,
    model: legacy ? "legacy" : "usage",
    status,
    active,
    enforce: billingEnforced(),
    trialEndsAt: t.trialEndsAt || null,
    trialDaysLeft,
    currentPeriodEnd: lic.currentPeriodEnd || null,
    hasCustomer: !!t.stripeCustomerId,
    hasSubscription: hasSub,
    addons,
    // Befristete Befreiung: bis wann kostenlos, und ob schon eine Lastschrift hinterlegt ist.
    exemptUntil: exemptUntil ? new Date(exemptUntil).toISOString() : null,
    needsPaymentMethod: Boolean(exempt && exemptUntil && !hasSub),
    seatsAllowed,
    usage: usage || null,             // { month, count, estimateCents, baseCents }
    isOwnerTenant: !!t.isOwnerTenant, // Vendor-Owner-Konto (per OWNER_ID freigeschaltet)
    extras: extrasSicht(t.extras),    // Kunden-Extras, nur die für diesen Mandanten freigeschalteten
  };
}

// Webhook-Event auf den Mandanten anwenden (mutiert t.license / Stripe-IDs).
export function applyStripeEvent(t, event) {
  const type = event?.type || "";
  const obj = event?.data?.object || {};
  t.license = t.license || {};

  if (type === "checkout.session.completed") {
    if (obj.customer) t.stripeCustomerId = obj.customer;
    if (obj.subscription) t.stripeSubscriptionId = obj.subscription;
    const plan = obj.metadata?.plan || t.license.plan || null;
    t.license.plan = plan;
    // Den Status setzen die Subscription-Events (active / trialing). Nur ohne Subscription
    // (Altfall) hier direkt freischalten – sonst würde ein Stripe-Testzeitraum überschrieben.
    if (!obj.subscription) t.license.status = "active";
    return true;
  }
  if (type === "customer.subscription.created" || type === "customer.subscription.updated") {
    t.stripeSubscriptionId = obj.id || t.stripeSubscriptionId;
    if (obj.customer) t.stripeCustomerId = obj.customer;
    // Tarif aus dem Plan-Item ableiten (Seat-/Vorgangs-/Zusatz-Items ignorieren).
    const items = obj.items?.data || [];
    let plan = obj.metadata?.plan || t.license.plan || null;
    for (const it of items) { const p = planForPriceId(it?.price?.id); if (p) plan = p; }
    t.license.plan = plan;
    t.license.seats = seatsFromSubscription(obj);
    t.license.addons = addonsFromSubscription(obj);
    // Stripe-Status direkt übernehmen (active/trialing/past_due/canceled/unpaid/incomplete)
    t.license.status = obj.status || t.license.status;
    // Ab Stripe-API 2025-04-30 sitzt current_period_end auf dem Item, nicht mehr auf der Sub.
    const cpe = obj.current_period_end || obj.items?.data?.[0]?.current_period_end;
    if (cpe) t.license.currentPeriodEnd = new Date(cpe * 1000).toISOString();
    return true;
  }
  if (type === "customer.subscription.deleted") {
    t.license.status = "canceled";
    return true;
  }
  if (type === "invoice.paid") {
    // Auch die 0-€-Rechnung zu Beginn eines Testzeitraums ist „paid“ – dann NICHT auf active
    // springen (sonst würden Vorgänge schon im Test gemeldet). Den Wechsel trialing → active
    // meldet Stripe per customer.subscription.updated.
    if (t.license.status !== "trialing") t.license.status = "active";
    return true;
  }
  if (type === "invoice.payment_failed") {
    t.license.status = "past_due";
    return true;
  }
  return false;
}
