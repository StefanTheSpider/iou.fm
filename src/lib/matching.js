// Automatischer Zahlungsabgleich (wie Billbee): Bankumsätze → offene Posten.
//
// Reihenfolge der Regeln (jeder Treffer mit Sicherheitswert 0–1):
//   1. eigene EndToEndId (iou.fm setzt sie bei eigenen Überweisungen)        1,00
//   2. Belegnummer im Verwendungszweck, Betrag passt                         0,97
//      … Betrag = Brutto − Skonto innerhalb der Skontofrist                  0,93
//      … Betrag kleiner/größer → Teil- bzw. Überzahlung                       0,80
//   3. Betrag exakt + Gegen-IBAN aus dem Kundenstamm                          0,88
//      Betrag exakt + Name ähnlich                                            0,75
//   4. Sammelzahlung: mehrere offene Posten desselben Kunden ergeben den Betrag 0,70
// Ab AUTO (0,9) wird automatisch zugeordnet, ab VORSCHLAG (0,6) vorgeschlagen, der Rest
// landet in der Liste „manuell zuordnen“. Reine Funktionen, keine Seiteneffekte.
export const AUTO = 0.9, VORSCHLAG = 0.6;

const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const normName = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(gmbh|ug|ag|kg|ohg|gbr|e\.?k|mbh|co|haftungsbeschrankt|und|&)\b/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
export function nameAehnlich(a, b) {
  const A = new Set(normName(a).split(" ").filter((w) => w.length > 2)), B = new Set(normName(b).split(" ").filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}
// Belegnummer im Verwendungszweck – tolerant gegen Leerzeichen, Bindestriche, führende Nullen nicht.
export function nummerImZweck(nummer, zweck) {
  const n = norm(nummer); if (n.length < 4) return false;
  return norm(zweck).includes(n);
}

// Offener Posten: { id, art: "debitor"|"kreditor", nummer, offenCent (>0), bruttoCent, kundeId, iban (Kunde/Lieferant), name, e2eIds[], skonto: { bis, cent } }
// Umsatz: { id, betragCent (±), buchung, zweck, e2eId, gegenName, gegenIban }
export function matchTransaction(tx, posten, { customersById = {} } = {}) {
  const betrag = Math.abs(tx.betragCent);
  const richtung = tx.betragCent >= 0 ? "debitor" : "kreditor"; // Eingang bezahlt Ausgangsrechnung
  const kandidaten = posten.filter((p) => p.art === richtung && p.offenCent > 0);
  const hits = [];
  const add = (p, score, art, cent = betrag, grund = "") => hits.push({ postenId: p.id, nummer: p.nummer, score, art, betragCent: cent, grund });

  // 1. EndToEndId
  if (tx.e2eId) for (const p of kandidaten) if ((p.e2eIds || []).includes(tx.e2eId)) add(p, 1, betrag === p.offenCent ? "voll" : betrag < p.offenCent ? "teil" : "ueber", betrag, "eigene EndToEndId");
  if (hits.length) return best(hits);

  // 2. Belegnummer im Verwendungszweck
  const mitNummer = kandidaten.filter((p) => p.nummer && nummerImZweck(p.nummer, `${tx.zweck} ${tx.e2eId || ""}`));
  if (mitNummer.length === 1) {
    const p = mitNummer[0];
    if (betrag === p.offenCent) add(p, 0.97, "voll", betrag, "Nummer + Betrag");
    else if (p.skonto?.cent && betrag === p.offenCent - p.skonto.cent && (!p.skonto.bis || tx.buchung <= p.skonto.bis)) add(p, 0.93, "skonto", betrag, "Nummer + Betrag mit Skonto");
    else if (p.skonto?.cent && betrag === p.offenCent - p.skonto.cent) add(p, 0.7, "skonto", betrag, "Skonto nach Ablauf der Frist abgezogen");
    else add(p, 0.8, betrag < p.offenCent ? "teil" : "ueber", betrag, betrag < p.offenCent ? "Teilzahlung" : "Überzahlung");
    return best(hits);
  }
  if (mitNummer.length > 1) {
    // Sammelzahlung mit mehreren Nummern im Zweck
    const sum = mitNummer.reduce((n, p) => n + p.offenCent, 0);
    if (sum === betrag) return { score: 0.95, art: "sammel", zuordnungen: mitNummer.map((p) => ({ postenId: p.id, nummer: p.nummer, betragCent: p.offenCent })), grund: "mehrere Nummern im Zweck" };
    for (const p of mitNummer) add(p, 0.6, "teil", Math.min(betrag, p.offenCent), "mehrere Nummern, Summe passt nicht");
  }

  // 3. Betrag + IBAN/Name
  for (const p of kandidaten) {
    if (p.offenCent !== betrag && !(p.skonto?.cent && betrag === p.offenCent - p.skonto.cent)) continue;
    const ibanOk = tx.gegenIban && p.iban && norm(tx.gegenIban) === norm(p.iban);
    const sim = nameAehnlich(tx.gegenName, p.name || customersById[p.kundeId]?.firma || "");
    if (ibanOk) add(p, 0.88, p.offenCent === betrag ? "voll" : "skonto", betrag, "Betrag + IBAN");
    else if (sim >= 0.5) add(p, 0.75, p.offenCent === betrag ? "voll" : "skonto", betrag, "Betrag + Name");
    else add(p, 0.4, "voll", betrag, "nur Betrag");
  }
  // Mehrdeutig (gleicher Betrag mehrfach): Sicherheit senken.
  const top = hits.filter((h) => h.score === Math.max(0, ...hits.map((x) => x.score)));
  if (top.length > 1) for (const h of top) h.score = Math.min(h.score, 0.55);
  if (hits.some((h) => h.score >= VORSCHLAG)) return best(hits);

  // 4. Sammelzahlung desselben Kunden (Teilmengen-Summe, begrenzt)
  const byKey = new Map();
  for (const p of kandidaten) {
    const key = (tx.gegenIban && p.iban && norm(p.iban) === norm(tx.gegenIban)) || nameAehnlich(tx.gegenName, p.name) >= 0.5 ? p.kundeId || p.name : null;
    if (key) (byKey.get(key) || byKey.set(key, []).get(key)).push(p);
  }
  for (const list of byKey.values()) {
    const combo = subsetSum(list.slice(0, 18), betrag);
    if (combo && combo.length > 1) return { score: 0.7, art: "sammel", zuordnungen: combo.map((p) => ({ postenId: p.id, nummer: p.nummer, betragCent: p.offenCent })), grund: "Summe mehrerer offener Posten" };
  }
  return hits.length ? best(hits) : null;
}

function best(hits) {
  hits.sort((a, b) => b.score - a.score);
  const h = hits[0];
  return { score: h.score, art: h.art, zuordnungen: [{ postenId: h.postenId, nummer: h.nummer, betragCent: h.betragCent }], grund: h.grund, alternativen: hits.slice(1, 4) };
}

function subsetSum(items, target) {
  const n = items.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let s = 0; for (let i = 0; i < n; i++) if (mask & (1 << i)) s += items[i].offenCent;
    if (s === target) return items.filter((_, i) => mask & (1 << i));
  }
  return null;
}

// Alle neuen Umsätze abgleichen. Bereits zugeordnete Umsätze (matches) werden übersprungen;
// Beträge einer Zuordnung mindern den offenen Betrag für die folgenden Umsätze.
export function matchAll(transactions, posten, { matches = [], customersById = {}, now = Date.now() } = {}) {
  const used = new Set(matches.map((m) => m.transactionId));
  const offen = new Map(posten.map((p) => [p.id, { ...p }]));
  for (const m of matches) for (const z of m.zuordnungen || []) { const p = offen.get(z.postenId); if (p) p.offenCent -= z.betragCent; }
  const auto = [], vorschlaege = [], offenListe = [];
  for (const tx of [...transactions].sort((a, b) => String(a.buchung).localeCompare(String(b.buchung)))) {
    if (used.has(tx.id) || (tx.status && tx.status !== "BOOK")) continue;
    const r = matchTransaction(tx, [...offen.values()], { customersById });
    if (r && r.score >= AUTO) {
      for (const z of r.zuordnungen) { const p = offen.get(z.postenId); if (p) p.offenCent -= z.betragCent; }
      auto.push({ id: `m-${tx.id}`, transactionId: tx.id, ...r, bestaetigtVon: "auto", updatedAt: now });
    } else if (r && r.score >= VORSCHLAG) vorschlaege.push({ transactionId: tx.id, ...r });
    else offenListe.push({ transactionId: tx.id, bestePasser: r });
  }
  return { auto, vorschlaege, offen: offenListe, restOffen: Object.fromEntries([...offen.values()].map((p) => [p.id, p.offenCent])) };
}

// Ausgangsbelege -> offene Posten (Debitoren).
export function postenAusBelegen(documents = [], matches = []) {
  const bezahlt = new Map();
  for (const m of matches) for (const z of m.zuordnungen || []) bezahlt.set(z.postenId, (bezahlt.get(z.postenId) || 0) + z.betragCent);
  return documents
    .filter((d) => d.lockedAt && ["rechnung"].includes(d.art) && !["storniert", "bezahlt"].includes(d.status))
    .map((d) => ({
      id: d.id, art: "debitor", nummer: d.nummer, bruttoCent: d.summen.bruttoCent,
      offenCent: d.summen.offenCent - (bezahlt.get(d.id) || 0), kundeId: d.kundeId,
      iban: d.kunde?.iban || "", name: d.kunde?.firma || [d.kunde?.vorname, d.kunde?.nachname].filter(Boolean).join(" "),
      e2eIds: [], skonto: d.summen.skontoCent ? { cent: d.summen.skontoCent, bis: d.skonto?.tage ? shift(d.datum, d.skonto.tage) : "" } : null,
    }))
    .filter((p) => p.offenCent > 0);
}
// Eingangsrechnungen (Kreditoren), die per SEPA/EBICS bezahlt werden.
export function postenAusEingang(invoices = [], batches = []) {
  const e2eByInvoice = new Map();
  for (const b of batches) for (const p of b.payments || []) if (p.invoiceId && p.endToEndId) (e2eByInvoice.get(p.invoiceId) || e2eByInvoice.set(p.invoiceId, []).get(p.invoiceId)).push(p.endToEndId);
  return invoices.filter((r) => r.status !== "bezahlt" && r.bankConfirmed !== true).map((r) => ({
    id: r.id, art: "kreditor", nummer: r.invoiceNumber, offenCent: Math.round((Number(String(r.amount || "0").replace(",", ".")) || 0) * 100),
    iban: r.iban, name: r.creditorName, e2eIds: e2eByInvoice.get(r.id) || [],
  })).filter((p) => p.offenCent > 0);
}
const shift = (iso, d) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + Number(d)); return x.toISOString().slice(0, 10); };

// Status eines Belegs aus der Summe seiner Zuordnungen.
export function statusNachZahlung(doc, matches) {
  const sum = matches.flatMap((m) => m.zuordnungen || []).filter((z) => z.postenId === doc.id).reduce((n, z) => n + z.betragCent, 0);
  if (!sum) return doc.status;
  const skontoOk = matches.some((m) => m.art === "skonto" && (m.zuordnungen || []).some((z) => z.postenId === doc.id));
  if (sum >= doc.summen.offenCent || skontoOk) return "bezahlt";
  return "teilbezahlt";
}
