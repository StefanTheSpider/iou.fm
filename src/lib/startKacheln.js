// Zahlen für die Kacheln der Startseite. Reine Funktion, damit sie testbar ist.
import { ARTEN, berechne, faelligAm } from "./kreislauf/documents.js";

const OFFEN_STATUS = ["festgeschrieben", "versendet", "teilbezahlt"];

function offenCent(d) {
  try {
    const s = d.summen || berechne(d);
    return Number(s.offenCent ?? s.bruttoCent) || 0;
  } catch { return 0; }
}

export function startZahlen(data = {}, heute = new Date().toISOString().slice(0, 10)) {
  const docs = (data.documents || []).filter((d) => !d.deleted && !d.test);
  const rechnungen = docs.filter((d) => d.art === "rechnung" && ARTEN[d.art]?.istRechnung && OFFEN_STATUS.includes(d.status));
  const ueber = rechnungen.filter((d) => { const f = d.faelligAm || faelligAm(d); return f && f < heute; });
  const nochNicht = rechnungen.filter((d) => !ueber.includes(d));
  const summe = (l) => l.reduce((a, d) => a + offenCent(d), 0);
  const aeltesteTage = ueber.reduce((max, d) => {
    const f = d.faelligAm || faelligAm(d);
    const tage = Math.round((Date.parse(heute) - Date.parse(f)) / 86400000);
    return Math.max(max, tage || 0);
  }, 0);

  const zugeordnet = new Set((data.matches || []).map((m) => m.transactionId));
  const zahlungen = (data.bankStatements || []).filter((t) => !t.deleted && !zugeordnet.has(t.id) && (!t.status || t.status === "BOOK") && Number(t.betragCent) > 0);

  const entwuerfe = docs.filter((d) => d.status === "entwurf" && !d.lockedAt && (d.kundeId || d.kunde || (d.positionen || []).length))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 3);

  const kunden = [];
  for (const d of [...docs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))) {
    const id = d.kundeId || d.kunde?.id;
    if (!id || kunden.some((k) => k.id === id)) continue;
    const k = (data.customers || []).find((c) => c.id === id) || d.kunde;
    const name = k?.firma || [k?.vorname, k?.nachname].filter(Boolean).join(" ");
    if (name) kunden.push({ id, name });
    if (kunden.length >= 3) break;
  }

  return {
    ueberfaellig: { anzahl: ueber.length, cent: summe(ueber), aeltesteTage },
    offen: { anzahl: nochNicht.length, cent: summe(nochNicht) },
    zahlungenZuordnen: zahlungen.length,
    eingangOffen: (data.invoices || []).filter((r) => !r.deleted && r.status === "offen").length,
    erstattungenOffen: (data.refunds || []).filter((r) => !r.deleted && r.status === "offen").length,
    entwuerfe,
    zuletztKunden: kunden,
  };
}
