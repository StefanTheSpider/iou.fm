import { useEffect, useRef } from "react";
import { toast } from "../lib/toast.js";
import * as A from "../lib/kreislauf/automatik.js";
import { platzhalterUmstellen } from "../lib/kreislauf/platzhalterUmstellung.js";

// Läuft unsichtbar, solange die App offen ist (egal welcher Bereich): holt Belege und Mahnungen,
// die die Automatik auf dem Server erstellt hat, ins eigene verschlüsselte Archiv und schickt
// den Zahlungsstand für Mahn-Regeln. Tut nichts, wenn die Automatik aus ist.
export default function AutomatikHintergrund({ session, data, updateData, blobs }) {
  const ref = useRef({ data, updateData, blobs });
  ref.current = { data, updateData, blobs };
  const tenantId = session?.tenantId;
  // Gespeicherte Texte einmal auf die heutige Platzhalter-Schreibweise umstellen (danach nichts mehr zu tun).
  useEffect(() => {
    if (!data || !platzhalterUmstellen(data)) return;
    updateData((d) => platzhalterUmstellen(d) || d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, !!data]);
  useEffect(() => {
    if (!tenantId) return;
    let aus = false;
    const lauf = async () => {
      try {
        const s = await A.status(session);
        if (aus || !s?.aktiv) return;
        const v = await A.eingangUebernehmen(session, ref.current);
        if (v.anzahl) toast(`${v.anzahl} Beleg${v.anzahl === 1 ? "" : "e"} von der Automatik übernommen`);
        if (v.mahnungen) toast(`${v.mahnungen} Mahnung${v.mahnungen === 1 ? "" : "en"} von der Automatik übernommen`);
        await A.zahlstandSenden(session, ref.current.data);
      } catch (e) { console.warn("[automatik] Hintergrund:", e?.message || e); }
    };
    const t0 = setTimeout(lauf, 8000);
    const t = setInterval(lauf, 5 * 60000);
    return () => { aus = true; clearTimeout(t0); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);
  return null;
}
