import { useEffect, useRef, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { automatikVorbereiten } from "../lib/kreislauf/standardRegeln.js";
import { regelAusRezept } from "../lib/kreislauf/regeln.js";
import * as A from "../lib/kreislauf/automatik.js";
import { platzhalterUmstellen } from "../lib/kreislauf/platzhalterUmstellung.js";

// Läuft unsichtbar, solange die App offen ist (egal welcher Bereich): holt Belege und Mahnungen,
// die die Automatik auf dem Server erstellt hat, ins eigene verschlüsselte Archiv und schickt
// den Zahlungsstand für Mahn-Regeln. Tut nichts, wenn die Automatik aus ist.
// Außerdem: Standardregeln und die Testrechnung-für-jede-Bestellung einmal anlegen und das Paket
// hochladen, sobald es vom Stand auf dem Server abweicht. Fehlt die Zustimmung, fragt ein Banner danach.
export default function AutomatikHintergrund({ session, data, updateData, blobs }) {
  const ref = useRef({ data, updateData, blobs });
  ref.current = { data, updateData, blobs };
  const tenantId = session?.tenantId;
  const [serverAus, setServerAus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uebertragFehler, setUebertragFehler] = useState("");
  const regelnDa = (data?.automatikRegeln || []).some((r) => !r.deleted && r.aktiv);
  useEffect(() => {
    if (!data) return;
    const testRegel = () => regelAusRezept("shopify-testrechnung");
    // Sofort speichern (nicht erst über „Änderungen speichern“), sonst gingen die Regeln beim Schließen verloren.
    if (automatikVorbereiten(data, { testRegel: testRegel() }) !== data) updateData((d) => automatikVorbereiten(d, { testRegel: testRegel() }), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // Bei JEDER Änderung prüfen (auch nach dem Abgleich mit anderen Geräten); ohne Änderung tut es nichts.
  }, [tenantId, data?.automatikRegeln, data?.layouts, data?.mailTemplates, data?.company?.testbetrieb]);
  // Gespeicherte Texte einmal auf die heutige Platzhalter-Schreibweise umstellen (danach nichts mehr zu tun).
  useEffect(() => {
    if (!data || !platzhalterUmstellen(data)) return;
    // Sofort speichern: der Nutzer hat nichts geändert, also darf kein „Änderung speichern“ erscheinen.
    updateData((d) => platzhalterUmstellen(d) || d, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, !!data]);
  useEffect(() => {
    if (!tenantId) return;
    let aus = false;
    const lauf = async () => {
      try {
        const s = await A.status(session);
        if (aus) return;
        setServerAus(!s?.aktiv);
        if (!s?.aktiv) return;
        const d = ref.current.data;
        if (A.hochladenNoetig(s, d)) {
          // Fehler sichtbar machen, nicht nur in der Konsole: sonst laufen auf dem Server still alte Regeln.
          try { await A.hochladen(session, d, ref.current.blobs?.get); setUebertragFehler(""); }
          catch (e) { setUebertragFehler(e?.message || String(e)); throw e; }
        }
        const v = await A.eingangUebernehmen(session, ref.current);
        if (v.anzahl) toast(`${v.anzahl} Beleg${v.anzahl === 1 ? "" : "e"} von der Automatik übernommen`);
        if (v.mahnungen) toast(`${v.mahnungen} Mahnung${v.mahnungen === 1 ? "" : "en"} von der Automatik übernommen`);
        await A.zahlstandSenden(session, ref.current.data);
      } catch (e) { console.warn("[automatik] Hintergrund:", e?.message || e); }
    };
    ref.current.lauf = lauf;
    const t0 = setTimeout(lauf, 8000);
    const t = setInterval(lauf, 5 * 60000);
    return () => { aus = true; clearTimeout(t0); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);
  if (uebertragFehler && !serverAus) return (
    <div className="card" style={{ borderColor: "var(--red)" }}>
      <b>Deine Regeln konnten nicht an die Automatik übertragen werden.</b>
      <p className="note" style={{ margin: "6px 0" }}>Auf dem Server laufen deshalb noch die alten Regeln. Grund: {uebertragFehler}</p>
      <button className="btn small" disabled={busy} onClick={async () => { setBusy(true); try { await ref.current.lauf?.(); } finally { setBusy(false); } }}>{busy ? "Wird übertragen …" : "Erneut übertragen"}</button>
    </div>
  );
  if (!serverAus || !regelnDa) return null;
  const starten = async () => {
    setBusy(true);
    try { await A.hochladen(session, ref.current.data, ref.current.blobs?.get); toast("Automatik läuft im Testbetrieb: jede neue Bestellung bekommt eine Testrechnung, nichts wird versendet"); setServerAus(false); ref.current.lauf?.(); }
    catch (e) { toastError(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card" style={{ borderColor: "var(--amber)" }}>
      <b>Deine Regeln laufen noch nicht.</b>
      <p className="note" style={{ margin: "6px 0" }}>Damit neue Bestellungen automatisch Rechnungen bekommen, muss die Automatik auf dem iou.fm-Server laufen. Dafür bekommt der Server eine Kopie deiner Firmendaten, Layouts, Vorlagen, Regeln und Kundenadressen. Solange der Testbetrieb läuft, entstehen nur Testrechnungen und <b>nichts wird an Kunden versendet</b>.</p>
      <button className="btn small" disabled={busy} onClick={starten}>{busy ? "Wird gestartet …" : "Zustimmen und Automatik starten"}</button>
    </div>
  );
}
