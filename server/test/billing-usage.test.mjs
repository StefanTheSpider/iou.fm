// Tests: nutzungsbasiertes Modell, befristete Befreiung (T&T bis 1.1.2027), Zählung + Stripe-Meldung.
import os from "node:os";
import path from "node:path";
import { promises as fs } from "node:fs";

process.env.STRIPE_PRICE_BASE = "price_base";
process.env.STRIPE_PRICE_VORGANG = "price_vorgang";
process.env.STRIPE_PRICE_EBICS = "price_ebics";
process.env.STRIPE_PRICE_BANKFEED = "price_feed";
process.env.EXEMPT_TENANTS = "tt123@2027-01-01,forever1";
process.env.PAID_FROM = "ttflag@2027-01-01";
delete process.env.EXEMPT_TENANTS_UNTIL;

const B = await import("../billing.mjs");
const U = await import("../usage.mjs");

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };

// Staffel exakt wie in Stripe
ok(B.estimateVorgangCents(0) === 0, "0 Vorgänge = 0");
ok(B.estimateVorgangCents(100) === 3000, "100 × 0,30 = 30 €");
ok(B.estimateVorgangCents(500) === 3000 + 8000, "500 = 30 + 80 €");
ok(B.estimateVorgangCents(2000) === 3000 + 8000 + 15000, "2000 = 260 €");
ok(B.estimateVorgangCents(6000) === 3000 + 8000 + 15000 + 18000 + 4000, "6000 = 480 €");

// Befristete Befreiung
const tt = { tenantId: "tt123" };
const vor = Date.parse("2026-12-31T22:59:00Z"), nach = Date.parse("2026-12-31T23:00:00Z");
ok(B.isExemptTenant(tt, vor) === true, "T&T am 31.12. 23:59 (DE) noch befreit");
ok(B.isExemptTenant(tt, nach) === false, "T&T ab 1.1.2027 00:00 (DE) zahlungspflichtig");
ok(B.exemptUntilMs(tt) === nach, "Stichtag = 1.1.2027 00:00 deutscher Zeit");
ok(B.isExemptTenant({ tenantId: "forever1" }) === true, "Eintrag ohne Datum: dauerhaft befreit");
ok(B.isExemptTenant({ tenantId: "x", billingExempt: true }) === true, "Owner-Flag: dauerhaft befreit");
ok(B.exemptUntilMs({ tenantId: "x", billingExempt: true }) === null, "Owner hat kein Ablaufdatum");
ok(B.isExemptTenant({ tenantId: "fremd" }) === false, "nicht gelisteter Mandant zahlt");

// PAID_FROM beendet auch eine Befreiung per Flag (so ist T&T tatsächlich freigeschaltet)
const ttf = { tenantId: "ttflag", billingExempt: true };
ok(B.isExemptTenant(ttf, vor) === true && B.isExemptTenant(ttf, nach) === false, "PAID_FROM: Flag-Befreiung endet am 1.1.2027");
ok(B.exemptUntilMs(ttf) === nach, "PAID_FROM: Stichtag sichtbar");
ok(B.licenseView(ttf).needsPaymentMethod === (Date.now() < nach), "PAID_FROM: Hinweis 'Lastschrift hinterlegen'");
ok(B.paidFromMs({ tenantId: "anders", billingExempt: true }) === null && B.isExemptTenant({ tenantId: "anders", billingExempt: true }, nach), "andere Flag-Konten bleiben dauerhaft frei");

// licenseView: T&T ohne Lastschrift -> Hinweis nötig; mit Stripe-Testzeitraum -> aktiv
const lvTT = B.licenseView({ tenantId: "tt123", license: { status: "trialing" } });
ok(Date.now() < nach ? lvTT.needsPaymentMethod === true : true, "T&T ohne Abo: needsPaymentMethod");
const lvTrial = B.licenseView({ tenantId: "z", stripeSubscriptionId: "sub_1", license: { plan: "usage", status: "trialing" }, trialEndsAt: "2020-01-01T00:00:00Z" });
ok(lvTrial.active === true, "Stripe-Testzeitraum mit Abo = aktiv (auch nach App-Testphase)");
ok(lvTrial.seatsAllowed === B.UNLIMITED_SEATS, "Nutzungsmodell: unbegrenzt Nutzer");
const lvLegacy = B.licenseView({ tenantId: "z", license: { plan: "pro", status: "active", seats: 3 } });
ok(lvLegacy.seatsAllowed === 3 && lvLegacy.model === "legacy", "Alt-Tarif behält Plätze");

// planAllows / Zusatzmodule
ok(B.planAllows("usage", "lohn") && B.planAllows("usage", "rechnungen"), "Nutzungsmodell: alles inklusive");
ok(!B.planAllows("usage", "ebics") && B.planAllows("usage", "ebics", { ebics: true }), "EBICS nur mit Zusatzmodul");
ok(B.planForPriceId("price_base") === "usage" && B.isIouPrice("price_vorgang") && !B.isIouPrice("price_fremd"), "Preis-Zuordnung + Foreign-Filter");
const sub = { items: { data: [{ price: { id: "price_base" } }, { price: { id: "price_vorgang" } }, { price: { id: "price_ebics" }, quantity: 1 }, { price: { id: "price_feed" }, quantity: 2 }] } };
const ad = B.addonsFromSubscription(sub);
ok(ad.ebics === true && ad.bankfeed === 2, "Zusatzmodule aus Subscription");

// applyStripeEvent: 0-€-Testrechnung darf trialing nicht auf active setzen
const t1 = { license: { status: "trialing" } };
B.applyStripeEvent(t1, { type: "invoice.paid", data: { object: { amount_paid: 0 } } });
ok(t1.license.status === "trialing", "invoice.paid im Test lässt trialing stehen");
const t2 = { license: { status: "trialing" } };
B.applyStripeEvent(t2, { type: "checkout.session.completed", data: { object: { customer: "cus_1", subscription: "sub_1", metadata: { plan: "usage" } } } });
ok(t2.license.status === "trialing" && t2.license.plan === "usage" && t2.stripeCustomerId === "cus_1", "checkout.completed überschreibt Stripe-Status nicht");
B.applyStripeEvent(t2, { type: "customer.subscription.updated", data: { object: { id: "sub_1", customer: "cus_1", status: "active", items: sub.items } } });
ok(t2.license.status === "active" && t2.license.addons.ebics === true, "subscription.updated: aktiv + Zusatzmodule");

// Zählung + Meldung
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "iou-usage-"));
const locks = new Map();
const h = {
  DATA_DIR: dir,
  readJson: async (f) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return null; } },
  writeJson: async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(v)); },
  withLock: async (k, fn) => { const prev = locks.get(k) || Promise.resolve(); let rel; const p = new Promise((r) => (rel = r)); locks.set(k, prev.then(() => p)); await prev; try { return await fn(); } finally { rel(); } },
};
const tenants = {
  zahlt: { tenantId: "zahlt", stripeCustomerId: "cus_z", license: { plan: "usage", status: "active" } },
  test: { tenantId: "test", stripeCustomerId: "cus_t", license: { plan: "usage", status: "trialing" } },
  tt123: { tenantId: "tt123", stripeCustomerId: "cus_tt", license: { plan: "usage", status: "active" } },
};
const reported = [];
const deps = { readTenant: async (id) => tenants[id], report: async (ev) => { reported.push(ev); } };

let r = await U.countVorgang(h, "zahlt", { kind: "rechnung", identifier: "nr:rechnung:2026:1" }, deps);
ok(r.counted === 1 && r.reported === true, "zahlender Kunde: gezählt + gemeldet");
r = await U.countVorgang(h, "zahlt", { kind: "rechnung", identifier: "nr:rechnung:2026:1" }, deps);
ok(r.duplicate === true && reported.length === 1, "gleiche Kennung: nicht doppelt");
r = await U.countVorgang(h, "zahlt", { kind: "zahlung", identifier: "sepa:batch123456", value: 7 }, deps);
ok(r.counted === 7 && reported[1].value === 7 && reported[1].customerId === "cus_z", "SEPA-Lauf: Anzahl als Wert gemeldet");
const sum = await U.usageSummary(h, "zahlt");
ok(sum.count === 8 && sum.byKind.zahlung === 7 && sum.estimateCents === 240, "Übersicht: 8 Vorgänge ≈ 2,40 €");

r = await U.countVorgang(h, "test", { kind: "beleg", identifier: "mail:abc" }, deps);
ok(r.counted === 1 && r.reported === false, "Stripe-Testzeitraum: zählen, aber nicht melden");
if (Date.now() < nach) {
  r = await U.countVorgang(h, "tt123", { kind: "rechnung", identifier: "nr:rechnung:2026:9" }, deps);
  ok(r.counted === 1 && r.reported === false, "T&T vor dem 1.1.: zählen, aber nicht melden");
}

// Stripe nicht erreichbar -> wird beim nächsten Vorgang nachgemeldet
let down = true;
const depsDown = { readTenant: deps.readTenant, report: async (ev) => { if (down) throw new Error("offline"); reported.push(ev); } };
const before = reported.length;
r = await U.countVorgang(h, "zahlt", { kind: "rechnung", identifier: "nr:rechnung:2026:2" }, depsDown);
ok(r.reported === false && (await U.usageSummary(h, "zahlt")).pending === 1, "Stripe offline: Meldung vorgemerkt");
down = false;
r = await U.countVorgang(h, "zahlt", { kind: "rechnung", identifier: "nr:rechnung:2026:3" }, depsDown);
ok(reported.length === before + 2 && (await U.usageSummary(h, "zahlt")).pending === 0, "nachgeholt beim nächsten Vorgang");

await fs.rm(dir, { recursive: true, force: true });
console.log(`\nBilling/Usage-Tests: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
