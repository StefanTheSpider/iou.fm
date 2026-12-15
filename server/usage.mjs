// Vorgangs-Zählung für das nutzungsbasierte Preismodell.
//
// Jeder abrechenbare Vorgang wird hier EINMAL gezählt (eindeutige Kennung) und – wenn der
// Mandant ein laufendes, zahlungspflichtiges Abo hat – als Zähler-Ereignis an Stripe gemeldet.
// Vorgänge: festgeschriebene Rechnung/Gutschrift/Storno (zentrale Nummernvergabe),
// Zahlungen in einer SEPA-Datei (die App meldet nur die ANZAHL, keine Namen/IBANs/Beträge)
// und per Mail eingegangene Belege.
//
// Eigene Datei je Mandant (DATA_DIR/usage/<id>.json) mit eigener Sperre – so kollidiert die
// Zählung nie mit dem Sync-Dokument des Mandanten.
import path from "node:path";
import { promises as fs } from "node:fs";
import { estimateVorgangCents, PRICING, USAGE_PLAN, isExemptTenant, usageModelReady, meterEventName } from "./billing.mjs";

const SEEN_MAX = 50000;
const PENDING_MAX = 2000;
const file = (h, id) => path.join(h.DATA_DIR, "usage", `${id}.json`);

// Kalendermonat in deutscher Zeit ("2026-12").
export function monthKey(d = new Date()) {
  const p = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(d);
  return `${p.find((x) => x.type === "year").value}-${p.find((x) => x.type === "month").value}`;
}

async function load(h, id) {
  return (await h.readJson(file(h, id))) || { months: {}, seen: [], pending: [] };
}

// Wird an Stripe gemeldet? Nur bei laufendem Nutzungs-Abo, nicht im Test, nicht befreit.
export function shouldReport(t, now = Date.now()) {
  if (!t || !usageModelReady() || !t.stripeCustomerId) return false;
  if (isExemptTenant(t, now)) return false;
  const lic = t.license || {};
  if (lic.plan !== USAGE_PLAN) return false;
  return lic.status === "active" || lic.status === "past_due";
}

/**
 * Vorgang zählen. kind: "rechnung" | "zahlung" | "beleg". value: Anzahl (z. B. Zahlungen einer SEPA-Datei).
 * deps: { readTenant(id), report({eventName, customerId, value, identifier, timestamp}) }
 * Gibt { duplicate } oder { counted, reported } zurück. Wirft nie (Zählung darf nichts blockieren).
 */
export async function countVorgang(h, id, { kind, identifier, value = 1 }, deps) {
  const v = Math.max(1, Math.min(100000, Math.floor(Number(value) || 1)));
  try {
    return await h.withLock("usage:" + id, async () => {
      await fs.mkdir(path.dirname(file(h, id)), { recursive: true });
      const u = await load(h, id);
      if (identifier && u.seen.includes(identifier)) return { duplicate: true };
      const mk = monthKey();
      const m = (u.months[mk] = u.months[mk] || { count: 0, byKind: {} });
      m.count += v;
      m.byKind[kind] = (m.byKind[kind] || 0) + v;
      if (identifier) { u.seen.push(identifier); if (u.seen.length > SEEN_MAX) u.seen = u.seen.slice(-SEEN_MAX); }

      let reported = false;
      const t = await deps.readTenant(id);
      if (shouldReport(t)) {
        const ev = { eventName: meterEventName(), customerId: t.stripeCustomerId, value: v, identifier: identifier || undefined, timestamp: Math.floor(Date.now() / 1000) };
        // Liegengebliebene Meldungen zuerst nachholen (Stripe nimmt bis 35 Tage rückwirkend).
        const still = [];
        for (const p of u.pending || []) {
          if (Date.now() / 1000 - p.timestamp > 34 * 86400) continue; // zu alt – verwerfen
          try { await deps.report({ ...p, customerId: t.stripeCustomerId }); } catch { still.push(p); }
        }
        try { await deps.report(ev); reported = true; } catch { still.push(ev); }
        u.pending = still.slice(-PENDING_MAX);
      }
      await h.writeJson(file(h, id), u);
      return { counted: v, reported };
    });
  } catch (e) {
    console.error("[usage] Zählung fehlgeschlagen", id, kind, e?.message);
    return { error: true };
  }
}

// Übersicht für die App: aktueller Kalendermonat + Schätzung (netto, Cent).
export async function usageSummary(h, id) {
  const u = await load(h, id);
  const mk = monthKey();
  const m = u.months[mk] || { count: 0, byKind: {} };
  return {
    month: mk,
    count: m.count,
    byKind: m.byKind,
    estimateCents: estimateVorgangCents(m.count),
    baseCents: PRICING.base.cents,
    pending: (u.pending || []).length,
  };
}
