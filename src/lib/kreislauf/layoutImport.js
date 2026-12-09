// Layouts als Datei austauschen (Export/Import), z. B. um fertige Vorlagen in ein Konto zu übernehmen.
// Format: { format: "iou.fm-layouts", version: 1, layouts: [...], mailTemplates?: [...] }
// Beim Import bekommt jedes Layout eine neue ID. Logo, Briefpapier, Farben und Schrift kommen vom
// aktuellen Standard-Layout des Kontos ("basis"), damit importierte Layouts sofort zum Konto passen.
// Was die Datei selbst angibt (Name, Belegart, Stil, Texte, Farben), gewinnt.
// Gibt es ein Layout mit demselben Namen schon, wird es aktualisiert (Texte, Stil, Schrift …), statt doppelt
// angelegt zu werden. Logo, Briefpapier und Anhänge des vorhandenen Layouts bleiben dabei erhalten.
import { ARTEN } from "./documents.js";
import { validateTemplate, platzhalterMigrieren } from "./placeholders.js";

const FORMAT = "iou.fm-layouts";
const NICHT_UEBERNEHMEN = ["id", "name", "art", "texte", "istStandard", "deleted", "createdAt", "updatedAt", "anhaenge"];
const ERLAUBT = ["name", "art", "stil", "texte", "primary", "akzent", "textfarbe", "schrift", "schriftgroesse", "titelgroesse", "spalten", "tabelle", "faltmarken", "fusszeile", "randOben", "randLinks", "randRechts", "logoBreite", "logoPosition"];

const migriereTexte = (texte = {}) => Object.fromEntries(Object.entries(texte).map(([art, t]) => [art,
  Object.fromEntries(Object.entries(t || {}).map(([k, v]) => [k, typeof v === "string" ? platzhalterMigrieren(v) : v]))]));

/** Datei → { layouts, mailTemplates, warnungen }. Wirft bei falschem Format. */
export function layoutsImport(datei, { basis = null, vorhandene = [], vorhandeneVorlagen = [], vorhandeneNamen = [], jetzt = Date.now(), neueId = () => crypto.randomUUID() } = {}) {
  if (datei?.format !== FORMAT || !Array.isArray(datei.layouts)) throw new Error("Das ist keine Layout-Datei von iou.fm.");
  if (!datei.layouts.length) throw new Error("Die Datei enthält keine Layouts.");
  const grund = basis ? Object.fromEntries(Object.entries(basis).filter(([k]) => !NICHT_UEBERNEHMEN.includes(k))) : {};
  const key = (n) => String(n || "").trim().toLowerCase();
  const aktiv = (vorhandene || []).filter((l) => !l.deleted);
  const namen = new Set([...vorhandeneNamen, ...aktiv.map((l) => l.name)].map(key));
  const warnungen = [];
  const aktualisiert = [];
  // Kopien früherer Importe („Name (Import)“, auch mehrfach) gehören zum gleichnamigen Layout:
  // eines bleibt und wird aktualisiert, die übrigen werden entfernt.
  const grundname = (n) => key(n).replace(/(\s*\(import\))+$/, "").trim();
  const ersetzt = {}; // id der entfernten Kopie → id des behaltenen Layouts
  const layouts = datei.layouts.map((roh, i) => {
    const l = Object.fromEntries(Object.entries(roh || {}).filter(([k]) => ERLAUBT.includes(k)));
    let name = String(l.name || "").trim() || `Importiertes Layout ${i + 1}`;
    const familie = aktiv.filter((x) => grundname(x.name) === key(name) && !Object.values(ersetzt).includes(x.id) && !ersetzt[x.id]);
    const alt = familie.find((x) => key(x.name) === key(name)) || [...familie].sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0))[0];
    for (const x of familie) if (alt && x.id !== alt.id) ersetzt[x.id] = alt.id;
    if (!alt && namen.has(key(name))) { name = `${name} (Import)`; warnungen.push(`„${roh.name}“ gab es schon, neu heißt es „${name}“.`); }
    namen.add(key(name));
    const art = l.art && (l.art === "alle" || ARTEN[l.art]) ? l.art : "alle";
    const texte = migriereTexte(l.texte);
    for (const [a, t] of Object.entries(texte)) for (const [k, v] of Object.entries(t || {})) {
      if (typeof v !== "string") continue;
      const r = validateTemplate(v, "dokument");
      if (!r.ok) warnungen.push(`${name}, ${k}: ${r.errors[0]?.message}`);
    }
    const istStandard = roh?.istStandard === true;
    const std = istStandard ? { _std: true } : {};
    if (alt) { aktualisiert.push(alt.id); return { ...alt, ...l, name: key(alt.name) === key(name) ? alt.name : name, art, texte, istStandard: istStandard || !!alt.istStandard, ...std, updatedAt: jetzt }; }
    return { ...grund, ...l, id: neueId(), name, art, texte, istStandard, ...std, createdAt: jetzt, updatedAt: jetzt };
  });
  const mailTemplates = (Array.isArray(datei.mailTemplates) ? datei.mailTemplates : []).map((v) => ({
    id: (vorhandeneVorlagen.find((x) => !x.deleted && key(x.name) === key(v.name))?.id) || `v-${neueId().slice(0, 8)}`, name: String(v.name || "Vorlage"), betreff: platzhalterMigrieren(v.betreff || ""), text: platzhalterMigrieren(v.text || ""),
    ...(v.betreffEn ? { betreffEn: platzhalterMigrieren(v.betreffEn) } : {}), ...(v.textEn ? { textEn: platzhalterMigrieren(v.textEn) } : {}),
    anhang: v.anhang || "beleg", createdAt: jetzt, updatedAt: jetzt,
  }));
  return { layouts, mailTemplates, warnungen, aktualisiert, ersetzt };
}

/** Import in die Layout-Liste des Kontos einspielen: vorhandene ersetzen, neue anhängen,
 *  „Standard“ je Belegart eindeutig halten. */
export function layoutsEinspielen(liste = [], r) {
  const stdArten = new Set(r.layouts.filter((l) => l._std).map((l) => l.art || "alle"));
  const nachId = new Map(r.layouts.map((l) => [l.id, l]));
  const weg = r.ersetzt || {};
  const alle = [...liste.map((l) => nachId.get(l.id) || (weg[l.id] && !l.deleted ? { ...l, deleted: true, istStandard: false, updatedAt: Date.now() } : l)), ...r.layouts.filter((l) => !liste.some((x) => x.id === l.id))];
  return alle.map(({ _std, ...l }) => (l.istStandard && !_std && !l.deleted && stdArten.has(l.art || "alle") ? { ...l, istStandard: false, updatedAt: Date.now() } : l));
}

/** Layouts eines Kontos → Datei (ohne Bilder, Logo/Briefpapier bleiben im Konto). */
export function layoutsExport(layouts = [], mailTemplates = []) {
  return {
    format: FORMAT, version: 1,
    layouts: layouts.filter((l) => !l.deleted).map((l) => ({ ...Object.fromEntries(Object.entries(l).filter(([k]) => ERLAUBT.includes(k))), ...(l.istStandard ? { istStandard: true } : {}) })),
    mailTemplates: mailTemplates.filter((v) => !v.deleted).map(({ name, betreff, text, betreffEn, textEn, anhang }) => ({ name, betreff, text, betreffEn, textEn, anhang })),
  };
}

/** Entwürfe, die auf eine entfernte Import-Kopie zeigen, auf das behaltene Layout umstellen. */
export function belegeUmhaengen(documents = [], ersetzt = {}) {
  return documents.map((d) => (!d.lockedAt && ersetzt[d.layoutId] ? { ...d, layoutId: ersetzt[d.layoutId], updatedAt: Date.now() } : d));
}

/** Aufräumen beim Start: Kopien früherer Importe („Name (Import)“, auch mehrfach) entfernen.
 *  Je Name bleibt ein Layout (das Original mit Logo, sonst die älteste Kopie unter dem Namen ohne Zusatz).
 *  Es bekommt die Texte der neuesten Fassung. Entwürfe, die eine Kopie nutzen, zeigen danach aufs behaltene Layout.
 *  Gibt dasselbe data-Objekt zurück, wenn nichts zu tun ist. */
export function importKopienAufraeumen(data, jetzt = Date.now()) {
  const layouts = data?.layouts || [];
  const key = (n) => String(n || "").trim().toLowerCase();
  const istKopie = (n) => /\s*\(import\)\s*$/i.test(String(n || ""));
  const grund = (n) => String(n || "").replace(/(\s*\(Import\))+\s*$/i, "").trim();
  const aktiv = layouts.filter((l) => !l.deleted);
  if (!aktiv.some((l) => istKopie(l.name))) return data;
  const zeit = (l) => l.updatedAt || l.createdAt || 0;
  const familien = new Map();
  for (const l of aktiv) { const k = key(grund(l.name)); if (!familien.has(k)) familien.set(k, []); familien.get(k).push(l); }
  const neu = new Map(); // id → geändertes Layout
  const ersetzt = {};
  for (const fam of familien.values()) {
    if (!fam.some((l) => istKopie(l.name))) continue;
    const original = fam.find((l) => !istKopie(l.name)) || [...fam].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
    const neueste = [...fam].sort((a, b) => zeit(b) - zeit(a))[0];
    const std = fam.some((l) => l.istStandard);
    neu.set(original.id, { ...original, name: grund(original.name), texte: neueste.texte || original.texte, istStandard: std, updatedAt: jetzt });
    for (const l of fam) if (l.id !== original.id) { ersetzt[l.id] = original.id; neu.set(l.id, { ...l, deleted: true, istStandard: false, updatedAt: jetzt }); }
  }
  if (!neu.size) return data;
  return { ...data, layouts: layouts.map((l) => neu.get(l.id) || l), documents: belegeUmhaengen(data.documents || [], ersetzt) };
}
