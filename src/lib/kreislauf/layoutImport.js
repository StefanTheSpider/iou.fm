// Layouts als Datei austauschen (Export/Import), z. B. um fertige Vorlagen in ein Konto zu übernehmen.
// Format: { format: "iou.fm-layouts", version: 1, layouts: [...], mailTemplates?: [...] }
// Beim Import bekommt jedes Layout eine neue ID. Logo, Briefpapier, Farben und Schrift kommen vom
// aktuellen Standard-Layout des Kontos ("basis"), damit importierte Layouts sofort zum Konto passen.
// Was die Datei selbst angibt (Name, Belegart, Stil, Texte, Farben), gewinnt.
import { ARTEN } from "./documents.js";
import { validateTemplate, platzhalterMigrieren } from "./placeholders.js";

const FORMAT = "iou.fm-layouts";
const NICHT_UEBERNEHMEN = ["id", "name", "art", "texte", "istStandard", "deleted", "createdAt", "updatedAt", "anhaenge"];
const ERLAUBT = ["name", "art", "stil", "texte", "primary", "akzent", "textfarbe", "schrift", "schriftgroesse", "titelgroesse", "spalten", "tabelle", "faltmarken", "fusszeile", "randOben", "randLinks", "randRechts", "logoBreite", "logoPosition"];

const migriereTexte = (texte = {}) => Object.fromEntries(Object.entries(texte).map(([art, t]) => [art,
  Object.fromEntries(Object.entries(t || {}).map(([k, v]) => [k, typeof v === "string" ? platzhalterMigrieren(v) : v]))]));

/** Datei → { layouts, mailTemplates, warnungen }. Wirft bei falschem Format. */
export function layoutsImport(datei, { basis = null, vorhandeneNamen = [], jetzt = Date.now(), neueId = () => crypto.randomUUID() } = {}) {
  if (datei?.format !== FORMAT || !Array.isArray(datei.layouts)) throw new Error("Das ist keine Layout-Datei von iou.fm.");
  if (!datei.layouts.length) throw new Error("Die Datei enthält keine Layouts.");
  const grund = basis ? Object.fromEntries(Object.entries(basis).filter(([k]) => !NICHT_UEBERNEHMEN.includes(k))) : {};
  const namen = new Set(vorhandeneNamen.map((n) => String(n).trim().toLowerCase()));
  const warnungen = [];
  const layouts = datei.layouts.map((roh, i) => {
    const l = Object.fromEntries(Object.entries(roh || {}).filter(([k]) => ERLAUBT.includes(k)));
    let name = String(l.name || "").trim() || `Importiertes Layout ${i + 1}`;
    if (namen.has(name.toLowerCase())) { name = `${name} (Import)`; warnungen.push(`„${roh.name}“ gab es schon, neu heißt es „${name}“.`); }
    namen.add(name.toLowerCase());
    const art = l.art && (l.art === "alle" || ARTEN[l.art]) ? l.art : "alle";
    const texte = migriereTexte(l.texte);
    for (const [a, t] of Object.entries(texte)) for (const [k, v] of Object.entries(t || {})) {
      if (typeof v !== "string") continue;
      const r = validateTemplate(v, "dokument");
      if (!r.ok) warnungen.push(`${name}, ${k}: ${r.errors[0]?.message}`);
    }
    return { ...grund, ...l, id: neueId(), name, art, texte, istStandard: false, createdAt: jetzt, updatedAt: jetzt };
  });
  const mailTemplates = (Array.isArray(datei.mailTemplates) ? datei.mailTemplates : []).map((v) => ({
    id: `v-${neueId().slice(0, 8)}`, name: String(v.name || "Vorlage"), betreff: platzhalterMigrieren(v.betreff || ""), text: platzhalterMigrieren(v.text || ""),
    ...(v.betreffEn ? { betreffEn: platzhalterMigrieren(v.betreffEn) } : {}), ...(v.textEn ? { textEn: platzhalterMigrieren(v.textEn) } : {}),
    anhang: v.anhang || "beleg", createdAt: jetzt, updatedAt: jetzt,
  }));
  return { layouts, mailTemplates, warnungen };
}

/** Layouts eines Kontos → Datei (ohne Bilder, Logo/Briefpapier bleiben im Konto). */
export function layoutsExport(layouts = [], mailTemplates = []) {
  return {
    format: FORMAT, version: 1,
    layouts: layouts.filter((l) => !l.deleted).map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => ERLAUBT.includes(k)))),
    mailTemplates: mailTemplates.filter((v) => !v.deleted).map(({ name, betreff, text, betreffEn, textEn, anhang }) => ({ name, betreff, text, betreffEn, textEn, anhang })),
  };
}
