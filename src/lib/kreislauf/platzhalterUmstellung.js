// Einmalige Umstellung gespeicherter Texte auf die heutige Platzhalter-Schreibweise
// ({Beleg.Nummer} → {DocumentNumber}, {wenn …} → {if …}, {JJJJ}-{Zähler:5} → {YYYY}-{Counter:5}).
// Ältere Schreibweisen funktionieren weiter; die Umstellung sorgt nur dafür, dass Vorlagen, Layouts,
// Regeln und Nummernkreise überall die gleichen Namen zeigen. Festgeschriebene Belege bleiben unverändert.
import { platzhalterMigrierenTief } from "./placeholders.js";

const LISTEN = ["numberSeries", "layouts", "textblocks", "mailTemplates", "automatikRegeln"];

/** Liefert die umgestellten Daten oder null, wenn nichts umzustellen ist. */
export function platzhalterUmstellen(data, jetzt = Date.now()) {
  if (!data) return null;
  let geaendert = false;
  const out = { ...data };
  for (const k of LISTEN) {
    if (!Array.isArray(data[k])) continue;
    out[k] = data[k].map((x) => {
      const neu = x && !x.deleted ? platzhalterMigrierenTief(x) : null;
      if (!neu) return x;
      geaendert = true;
      return { ...neu, updatedAt: jetzt };
    });
  }
  if (data.company) {
    const neu = platzhalterMigrierenTief(data.company);
    if (neu) { geaendert = true; out.company = { ...neu, updatedAt: jetzt }; }
  }
  if (Array.isArray(data.documents)) {
    out.documents = data.documents.map((d) => {
      if (!d || d.lockedAt || d.deleted || !d.texte) return d;
      const texte = platzhalterMigrierenTief(d.texte);
      if (!texte) return d;
      geaendert = true;
      return { ...d, texte, updatedAt: jetzt };
    });
  }
  return geaendert ? out : null;
}
