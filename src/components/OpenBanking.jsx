import { useEffect, useRef, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { openExternal } from "../lib/openExternal.js";
import { isTauri } from "../lib/kreislauf/pdf.js";
import { finapiStatus, einrichten, userToken, webFormular, abrufen, abrufFaellig, abrufUebernehmen, zustimmungsWarnungen, INTERVALLE } from "../lib/kreislauf/openBanking.js";

// Bankkonto per Open Banking (finAPI) verbinden; Umsätze landen in data.bankStatements wie camt.
// Der Hub vermittelt nur Tokens (server/finapi.mjs); Abruf und Speicherung laufen in der App.

const de = (iso) => (iso ? new Date(iso).toLocaleDateString("de-DE") : "–");
const deZeit = (iso) => (iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "noch nie");

/**
 * Automatischer Abruf im eingestellten Intervall, solange die installierte App offen ist.
 * Prüft beim Start und danach alle 15 Minuten, ob ein Abruf fällig ist.
 */
export function useOpenBankingAuto({ enabled, data, updateData, session }) {
  const ref = useRef({ data, session, busy: false });
  ref.current.data = data; ref.current.session = session;
  useEffect(() => {
    if (!enabled || !isTauri()) return undefined;
    const tick = async () => {
      const { data: d, session: s } = ref.current;
      const ob = d?.openBanking;
      if (ref.current.busy || !s?.tenantId || !abrufFaellig(ob)) return;
      ref.current.busy = true;
      try {
        const r = await abrufen(s, ob, d.bankStatements || []);
        // Hintergrund-Abruf sofort speichern (sonst „Änderung speichern“ ohne Nutzeraktion und der Abruf gilt beim nächsten Start wieder als fällig).
        updateData((x) => abrufUebernehmen(x, r), true);
        if (r.neu.length) toast(`${r.neu.length} neue Bankumsätze abgerufen.`);
      } catch (e) {
        updateData((x) => ({ ...x, openBanking: { ...(x.openBanking || {}), letzterAbruf: new Date().toISOString(), letzterFehler: String(e.message).slice(0, 200), updatedAt: Date.now() } }), true);
      } finally { ref.current.busy = false; }
    };
    const t = setTimeout(tick, 20000);
    const iv = setInterval(tick, 15 * 60 * 1000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [enabled, updateData]);
}

export default function OpenBanking({ data, updateData, session, canEdit, onNeu }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState("");
  const ob = data.openBanking || null;
  const eingerichtet = !!ob?.password;
  const conns = (data.bankConnections || []).filter((c) => c.quelle === "openbanking" && !c.deleted);
  const warnungen = zustimmungsWarnungen(conns);
  const app = isTauri();

  useEffect(() => { let alive = true; finapiStatus().then((s) => alive && setStatus(s)); return () => { alive = false; }; }, []);
  const setOb = (patch) => updateData((d) => ({ ...d, openBanking: { ...(d.openBanking || {}), ...patch, updatedAt: Date.now() } }));

  async function jetzt() {
    setBusy("abruf");
    try {
      const r = await abrufen(session, data.openBanking, data.bankStatements || []);
      updateData((d) => abrufUebernehmen(d, r));
      toast(r.neu.length ? `${r.neu.length} neue Umsätze abgerufen.` : "Keine neuen Umsätze.");
      onNeu?.(r.neu);
    } catch (e) { toastError(e.message); setOb({ letzterFehler: String(e.message).slice(0, 200) }); } finally { setBusy(""); }
  }
  async function setup(erneuern = false) {
    setBusy("setup");
    try {
      const r = await einrichten(session, { erneuern });
      updateData((d) => ({
        ...d,
        openBanking: { abrufProTag: 2, auto: true, ...(d.openBanking || {}), ...r, letzterAbruf: null, letzterFehler: "", updatedAt: Date.now() },
        // Beim Neu-Einrichten gehören die alten Verbindungen zum alten finAPI-User.
        bankConnections: erneuern ? (d.bankConnections || []).map((c) => (c.quelle === "openbanking" ? { ...c, deleted: true, updatedAt: Date.now() } : c)) : d.bankConnections,
      }));
      toast("Bankanbindung eingerichtet. Jetzt die Bank verbinden.");
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }
  async function formular(art, c) {
    setBusy(art + (c?.id || ""));
    try {
      const token = await userToken(session, ob);
      await webFormular(token, ob, openExternal, { art, bankConnectionId: c?.finapiId });
      toast(art === "update" ? "Zustimmung erneuert." : "Bank verbunden. Die Umsätze werden geladen …");
      setBusy("abruf");
      const r = await abrufen(session, ob, data.bankStatements || []);
      updateData((d) => abrufUebernehmen(d, r));
      if (r.neu.length) toast(`${r.neu.length} Umsätze abgerufen.`);
      onNeu?.(r.neu);
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Bankkonto verbinden (Open Banking)</h2>
      <p className="note">Statt Kontoauszüge hochzuladen, holt iou.fm die Umsätze direkt von deiner Bank. Die Verbindung läuft über finAPI (von der BaFin zugelassener Kontoinformationsdienst). Deine Bank-PIN gibst du nur im Formular von finAPI ein, iou.fm sieht sie nie. Die Umsätze speichert iou.fm verschlüsselt.</p>
      {status && !status.configured && <p className="note" style={{ color: "var(--red)" }}>{status.offline ? "Server nicht erreichbar." : "Noch nicht eingerichtet: Der Server braucht die Zugangsdaten von finAPI."}</p>}
      {status?.configured && status.sandbox && <p className="note">Testbetrieb (finAPI-Sandbox): nur Testbanken.</p>}
      {!app && <p className="note">Bankabruf geht nur in der installierten App.</p>}

      {!eingerichtet ? (
        canEdit && <button className="btn small" disabled={!status?.configured || !app || !!busy || !session} onClick={() => setup(false)}>{busy === "setup" ? "Richte ein …" : "Bankanbindung einrichten"}</button>
      ) : (
        <>
          {warnungen.map((w) => (
            <p key={w.id} className="note" style={{ color: w.abgelaufen ? "var(--red)" : "var(--amber, #b26a00)" }}>
              {w.abgelaufen ? `Die Freigabe für ${w.bank} ist am ${de(w.bis)} abgelaufen. Es kommen keine neuen Umsätze mehr.` : `Die Freigabe für ${w.bank} läuft am ${de(w.bis)} ab (in ${w.restTage} Tagen).`} Bitte mit „Freigabe erneuern" bestätigen.
            </p>
          ))}
          {conns.length === 0 && <p className="note">Noch keine Bank verbunden.</p>}
          {conns.map((c) => (
            <div key={c.id} className="toolbar" style={{ borderTop: "1px solid var(--border)", paddingTop: 8, flexWrap: "wrap" }}>
              <strong>{c.bank}</strong>
              <span className="note">{c.konten.map((k) => k.iban || k.name).join(", ") || "keine Konten"}</span>
              <span className="note">Freigabe bis {de(c.consentBis)}</span>
              {c.fehler && <span className="note" style={{ color: "var(--red)" }}>{c.fehler}</span>}
              <div className="spacer" />
              {canEdit && <button className="btn ghost small" disabled={!app || !!busy} onClick={() => formular("update", c)}>{busy === "update" + c.id ? "Warte auf Bank …" : "Freigabe erneuern"}</button>}
            </div>
          ))}
          <div className="toolbar">
            {canEdit && <button className="btn small" disabled={!app || !!busy} onClick={() => formular("import")}>{busy === "import" ? "Warte auf Bank …" : conns.length ? "Weitere Bank verbinden" : "Bank verbinden"}</button>}
            <button className="btn ghost small" disabled={!app || !!busy || !conns.length} onClick={jetzt}>{busy === "abruf" ? "Rufe ab …" : "Umsätze jetzt abrufen"}</button>
            <span className="note">Letzter Abruf: {deZeit(ob.letzterAbruf)}</span>
          </div>
          {ob.letzterFehler && <p className="note" style={{ color: "var(--red)" }}>Letzter Abruf fehlgeschlagen: {ob.letzterFehler}</p>}
          {canEdit && (
            <div className="row">
              <label className="field" style={{ maxWidth: 260 }}><span>Automatisch abrufen</span>
                <select value={ob.auto === false ? "0" : String(ob.abrufProTag || 2)} onChange={(e) => setOb(e.target.value === "0" ? { auto: false } : { auto: true, abrufProTag: Number(e.target.value) })}>
                  <option value="0">aus (nur von Hand)</option>
                  {INTERVALLE.map((n) => <option key={n} value={n}>{n}× am Tag</option>)}
                </select>
              </label>
              <p className="note" style={{ flex: 2 }}>Der automatische Abruf läuft, solange die App auf einem Gerät geöffnet ist. Banken erlauben ohne dich höchstens 4 Abfragen am Tag. Alle 90 bis 180 Tage musst du die Freigabe bei deiner Bank erneuern; iou.fm erinnert dich zwei Wochen vorher.</p>
            </div>
          )}
          {canEdit && <details><summary className="note">Bankanbindung zurücksetzen</summary>
            <p className="note">Nur nötig, wenn der Abruf dauerhaft mit „Zugang passt nicht mehr" scheitert. Danach musst du deine Banken neu verbinden.</p>
            <button className="btn ghost small" disabled={!app || !!busy} onClick={() => setup(true)}>Neu einrichten</button>
          </details>}
        </>
      )}
    </div>
  );
}
