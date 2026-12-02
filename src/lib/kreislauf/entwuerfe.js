// Entwürfe (noch nicht festgeschriebene Belege) dürfen gelöscht werden; festgeschriebene
// Belege nie (GoBD: nur Storno). Gelöschte IDs landen in deletedIds, damit der Sync sie
// auf anderen Geräten nicht wieder einspielt (siehe mergeKreislauf).

export const istEntwurf = (doc) => !!doc && !doc.lockedAt && (doc.status || "entwurf") === "entwurf";

// „Leer" = nichts Eigenes eingetragen: kein Kunde, keine Positionen, kein Bezug.
export function istLeererEntwurf(doc) {
  if (!istEntwurf(doc)) return false;
  return !doc.kundeId && !doc.kunde && !(doc.positionen || []).length && !String(doc.bezug || "").trim();
}

// Entfernt die genannten Entwürfe aus den Daten. Festgeschriebene IDs werden ignoriert.
export function entwuerfeLoeschen(data, ids) {
  const weg = new Set((data.documents || []).filter((d) => ids.includes(d.id) && istEntwurf(d)).map((d) => d.id));
  if (!weg.size) return data;
  return {
    ...data,
    documents: (data.documents || []).filter((d) => !weg.has(d.id)),
    deletedIds: Array.from(new Set([...(data.deletedIds || []), ...weg])).slice(-10000),
  };
}

// Leere Entwürfe aufräumen (z. B. nach versehentlichem Doppelklick auf „Neue Rechnung").
export function leereEntwuerfeLoeschen(data, nurIds = null) {
  const ids = (data.documents || []).filter((d) => istLeererEntwurf(d) && (!nurIds || nurIds.includes(d.id))).map((d) => d.id);
  return entwuerfeLoeschen(data, ids);
}
