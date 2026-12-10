// Kunden-Extras: Sonderwünsche, die für einzelne Mandanten gebaut und nur dort
// freigeschaltet werden. Sie liegen im gemeinsamen Code, wirken aber nur, wenn
//   1. der Anbieter (Owner-Konto) das Extra für den Mandanten freigeschaltet hat und
//   2. der Admin des Mandanten es nicht ausgeschaltet hat.
// Gespeichert am Mandanten auf dem Hub: t.extras = { [id]: { frei: true, an: true } }.
// Andere Mandanten sehen weder die Extras noch die Einstellungs-Kachel.
import { titelAufschluesseln } from "./artikeltitel.js";

export const EXTRAS = [
  {
    id: "artikeltitel",
    name: "Artikeltitel aufschlüsseln",
    text: "Lange Shop-Titel wie „Künstler_Stadt_Datum_Tour_(DE) – Kategorie“ stehen auf der Rechnung lesbar in drei Zeilen: Künstler · Stadt, Datum · Tour, Kategorie. Titel, die nicht in dieses Muster passen, bleiben unverändert.",
    beispiel: { vorher: "KATSEYE_Hamburg_Di. 17.08.2027_Tourname_(DE) – Sitzplatz Kurve", nachher: ["KATSEYE · Hamburg", "Di. 17.08.2027 · Tourname", "Kategorie: Sitzplatz Kurve"] },
    gebautFuer: "Tix & Travel",
  },
];

export const extraInfo = (id) => EXTRAS.find((e) => e.id === id) || null;

/** Freigeschaltete Extras eines Mandanten mit An/Aus-Zustand (für App-Anzeige). */
export function extrasSicht(gespeichert) {
  const g = gespeichert && typeof gespeichert === "object" ? gespeichert : {};
  return EXTRAS.filter((e) => g[e.id]?.frei).map((e) => ({ id: e.id, name: e.name, text: e.text, beispiel: e.beispiel, an: g[e.id].an !== false }));
}

/** IDs der Extras, die gerade wirken (freigeschaltet und nicht ausgeschaltet). */
export const aktiveExtras = (gespeichert) => extrasSicht(gespeichert).filter((e) => e.an).map((e) => e.id);

/** Owner schaltet ein Extra für einen Mandanten frei oder nimmt es weg. Gibt das neue Objekt zurück. */
export function extraFreigeben(gespeichert, id, frei) {
  if (!extraInfo(id)) throw new Error("unbekanntes Extra");
  const g = { ...(gespeichert || {}) };
  if (frei) g[id] = { frei: true, an: g[id]?.an !== false };
  else delete g[id];
  return g;
}

/** Admin des Mandanten schaltet ein freigeschaltetes Extra an oder aus. */
export function extraSchalten(gespeichert, id, an) {
  const g = { ...(gespeichert || {}) };
  if (!g[id]?.frei) throw new Error("Extra ist für dieses Konto nicht freigeschaltet");
  g[id] = { ...g[id], an: !!an };
  return g;
}

/** Wendet Extras auf eine Rechnungsposition aus dem Shop an (bezeichnung/langtext). */
export function positionMitExtras(pos, extras = []) {
  if (!extras?.length || pos.quelle !== "artikel") return pos;
  let p = pos;
  if (extras.includes("artikeltitel")) {
    const t = titelAufschluesseln(p.bezeichnung);
    if (t) p = { ...p, bezeichnung: t.zeilen[0], langtext: [...t.zeilen.slice(1), p.langtext].filter(Boolean).join("\n") };
  }
  return p;
}
