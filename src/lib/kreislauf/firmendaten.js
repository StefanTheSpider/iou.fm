// Firmendaten mit den importierten Layouts abgleichen: Steht im Absender oder in der Fußzeile eines
// Layouts eine andere Adresse, Telefonnummer oder E-Mail als in den Firmendaten, schlagen wir sie vor.

const texteAus = (x, out = []) => {
  if (typeof x === "string") out.push(x);
  else if (Array.isArray(x)) x.forEach((y) => texteAus(y, out));
  else if (x && typeof x === "object") Object.entries(x).forEach(([k, v]) => { if (!/En$/.test(k)) texteAus(v, out); });
  return out;
};
const ohneLeer = (s) => String(s || "").toLowerCase().replace(/straße/g, "str").replace(/str\./g, "str").replace(/[^a-z0-9äöüß@.+]/g, "");
const nurZiffern = (s) => String(s || "").replace(/^\+49/, "0").replace(/\(0\)/g, "").replace(/\D/g, "");

/** Werte aus den Layout-Texten: { strasse, plz, ort, telefon, email } (nur gefundene). */
export function firmendatenAusLayouts(layouts = []) {
  const text = layouts.filter((l) => !l.deleted).flatMap((l) => texteAus(l.texte || {})).join("\n").replace(/\{[^}]*\}/g, " ");
  const w = {};
  const str = text.match(/([A-ZÄÖÜ][\wäöüß.-]*(?:str\.|straße|strasse|weg|platz|allee|damm|gasse|ring))\s+(\d+\s?[a-z]?)\b/i);
  if (str) w.strasse = `${str[1]} ${str[2]}`.trim();
  const ort = text.match(/\b(\d{5})\s+([A-ZÄÖÜ][a-zäöüß]+(?:[ -][A-ZÄÖÜ][a-zäöüß]+)?)/);
  if (ort) { w.plz = ort[1]; w.ort = ort[2]; }
  const tel = text.match(/(?:Tel(?:efon)?\.?|Fon|Phone)\s*:?\s*(\+?[\d][\d ()/-]{5,}\d)/i);
  if (tel) w.telefon = tel[1].trim();
  const mail = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  if (mail) w.email = mail[0];
  return w;
}

const FELDER = { strasse: "Straße", plz: "PLZ", ort: "Ort", telefon: "Telefon", email: "E-Mail" };

/** Abweichungen Firmendaten ↔ Layout: [{ feld, label, ist, vorschlag }]. Leer, wenn alles passt. */
export function firmendatenVorschlag(company = {}, layouts = []) {
  const w = firmendatenAusLayouts(layouts);
  return Object.entries(w).filter(([k, v]) => {
    const ist = company[k];
    return k === "telefon" ? nurZiffern(ist) !== nurZiffern(v) : ohneLeer(ist) !== ohneLeer(v);
  }).map(([feld, vorschlag]) => ({ feld, label: FELDER[feld], ist: company[feld] || "", vorschlag }));
}
