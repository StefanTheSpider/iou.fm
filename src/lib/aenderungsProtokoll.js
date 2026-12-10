// Diagnose: wer hat „ungespeichert“ gesetzt und welche Bereiche haben sich geändert?
// Nur Bereichsnamen und Anzahlen – keine Inhalte, keine Löhne, keine Schlüssel.
// Ringpuffer (letzte 50) lokal; im Profilmenü unter „Diagnose kopieren“.
const KEY = "iou.aenderungsProtokoll";
const MAX = 50;

/** Oberste Bereiche, die sich geändert haben (Referenzvergleich), bei Listen mit Anzahl geänderter Einträge. */
export function geaenderteBereiche(alt = {}, neu = {}) {
  const out = [];
  for (const k of new Set([...Object.keys(alt || {}), ...Object.keys(neu || {})])) {
    const a = alt?.[k], b = neu?.[k];
    if (a === b) continue;
    if (Array.isArray(a) && Array.isArray(b)) {
      const vorher = new Set(a);
      out.push(`${k} (${b.filter((x) => !vorher.has(x)).length} neu/geändert, ${a.length} → ${b.length})`);
    } else out.push(k);
  }
  return out;
}

/** Aufrufer aus dem Stack (erste Zeile außerhalb von React/updateData) – im Build ggf. verkürzt. */
export function aufrufer(stack = new Error().stack || "") {
  const z = String(stack).split("\n").map((s) => s.trim()).filter((s) => s && !/^Error/.test(s) && !/aenderungsProtokoll|updateData|react-dom|chunk-/i.test(s));
  return (z[0] || "unbekannt").slice(0, 160);
}

export function merken(eintrag, speicher = globalThis.localStorage) {
  const e = { zeit: new Date().toISOString(), ...eintrag };
  try { console.info("[ungespeichert]", e.wer, e.bereiche.join(", ")); } catch { /* egal */ }
  try {
    const alt = JSON.parse(speicher?.getItem(KEY) || "[]");
    speicher?.setItem(KEY, JSON.stringify([...alt, e].slice(-MAX)));
  } catch { /* Speicher voll/gesperrt: Diagnose ist optional */ }
  return e;
}

export function protokollText(speicher = globalThis.localStorage) {
  let l = [];
  try { l = JSON.parse(speicher?.getItem(KEY) || "[]"); } catch { l = []; }
  return l.length ? l.map((e) => `${e.zeit} · ${e.wer} · ${e.bereiche.join(", ") || "–"}`).join("\n") : "Keine ungespeicherten Änderungen protokolliert.";
}
