// Nächste Belegnummer vom Hub holen (zentral, lückenlos, mehrgerätefähig – server/kreislauf.mjs).
import { HUB_URL } from "../../config.js";
import { counterScope, formatNumber, serieForArt, testSerie } from "./numbers.js";

export async function nextCounter(session, serie, scope, { start = 1, ref = "" } = {}, fetchImpl = fetch) {
  const r = await fetchImpl(HUB_URL.replace(/\/+$/, "") + `/api/tenants/${session.tenantId}/counters/${encodeURIComponent(serie)}/next`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ scope, start, ref }),
  });
  if (!r.ok) throw new Error(r.status === 0 ? "Keine Verbindung – Festschreiben braucht Internet." : `Nummer konnte nicht vergeben werden (${r.status}).`);
  return (await r.json()).value;
}

// Fertige Belegnummer für einen Beleg (Serie aus den Firmeneinstellungen).
export async function vergibNummer(session, doc, series, fetchImpl = fetch) {
  if (doc.test) {
    // Testrechnung: immer aus dem Test-Kreis, damit echte Nummern lückenlos bleiben.
    const t = testSerie(series);
    const v = await nextCounter(session, "test", counterScope(t, doc.datum), { start: Number(t.start) || 1, ref: doc.id }, fetchImpl);
    return formatNumber(t.muster, v, doc.datum);
  }
  const id = serieForArt(doc.art);
  const s = (series || []).find((x) => x.id === id);
  if (!s) throw new Error(`Kein Nummernkreis für „${id}“ eingerichtet.`);
  const scope = counterScope(s, doc.datum);
  const value = await nextCounter(session, id, scope, { start: Number(s.start) || 1, ref: doc.id }, fetchImpl);
  return formatNumber(s.muster, value, doc.datum);
}
