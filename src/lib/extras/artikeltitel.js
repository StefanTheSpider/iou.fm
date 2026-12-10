// Extra „Artikeltitel aufschlüsseln“ (gebaut für Tix & Travel).
// Zerlegt Shopify-Titel wie
//   „KATSEYE_Hamburg_Di. 17.08.2027_The Wildworld Open Air Tour 2027_(DE) – Sitzplatz Kurve“
// in drei lesbare Zeilen:
//   „KATSEYE · Hamburg“, „Di. 17.08.2027 · The Wildworld Open Air Tour 2027“, „Kategorie: Sitzplatz Kurve“.
// Der Ländercode fällt weg. Passt ein Titel nicht ins Muster, kommt null zurück
// und der Titel bleibt unverändert.

const MUSTER = /^([^_]+)_([^_]+)_([A-Za-zÄÖÜäöü]{2}\.?\s*\d{1,2}\.\d{1,2}\.\d{4})(?:_(?!\()([^_]+?))?(?:_\(([A-Za-z]{2,3})\))?(?:\s+[–—-]\s+(.+))?$/;

export function titelAufschluesseln(titel) {
  const t = String(titel || "").trim().replace(/\s+/g, " ");
  const m = MUSTER.exec(t);
  if (!m) return null;
  const [, kuenstler, ort, datum, tour, , kategorie] = m.map((x) => (x == null ? x : x.trim()));
  if (!kuenstler || !ort) return null;
  const zeilen = [
    `${kuenstler} · ${ort}`,
    tour ? `${datum} · ${tour}` : datum,
  ];
  if (kategorie) zeilen.push(`Kategorie: ${kategorie}`);
  return { zeilen, kuenstler, ort, datum, tour: tour || "", kategorie: kategorie || "" };
}
