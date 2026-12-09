import { useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { testAdressen, gueltigeAdresse, mitTestEmpfaenger, ohneTestEmpfaenger } from "../lib/kreislauf/testMail.js";
import { warteAufZustellung, statusText } from "../lib/kreislauf/mail.js";

// Knopf „Test-E-Mail“ mit Empfängerwahl: gespeicherte Test-Adressen (eigene Firmen-E-Mail,
// Postfach, weitere gespeicherte) oder eine frei eingetippte Adresse, die man sich merken kann.
// onSenden(an) schickt die Test-E-Mail und liefert optional { id } zurück; mit `session` fragt
// der Knopf danach den Zustellstatus beim Mail-Dienst ab und zeigt ihn an.
export default function TestMailKnopf({ data, updateData, onSenden, session = null, warte = null, extra = [], label = "Test-E-Mail an mich", title = "", disabled = false, small = true }) {
  const liste = testAdressen({ ...data, config: { ...(data?.config || {}), testEmpfaenger: [...extra, ...(data?.config?.testEmpfaenger || [])] } });
  const [offen, setOffen] = useState(false);
  const [wahl, setWahl] = useState(liste[0] || "");
  const [frei, setFrei] = useState("");
  const [merken, setMerken] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ergebnis, setErgebnis] = useState(null); // { an, status, text, ok }
  const gespeichert = data?.config?.testEmpfaenger || [];
  const an = (wahl === "__frei" ? frei : wahl).trim();

  async function senden() {
    if (!gueltigeAdresse(an)) return toastError("Bitte eine gültige E-Mail-Adresse wählen oder eintragen.");
    setBusy(true); setErgebnis(null);
    try {
      if (wahl === "__frei" && merken && updateData) { updateData((d) => mitTestEmpfaenger(d, an)); setWahl(an); setFrei(""); }
      const r = (await onSenden(an)) || {};
      toast(`Test-E-Mail an ${an} gesendet`);
      const warteFn = warte || (session ? (id) => warteAufZustellung(session, id) : null);
      if (r.id && warteFn) {
        setErgebnis({ an, text: "wird zugestellt …", ok: null });
        const s = await warteFn(r.id);
        const st = s?.status || "unbekannt";
        const ok = ["delivered", "opened", "clicked"].includes(st) ? true : ["bounced", "complained", "failed", "canceled"].includes(st) ? false : null;
        setErgebnis({ an, status: st, text: statusText(st), ok });
        if (ok === false) toastError(`Test-E-Mail an ${an}: ${statusText(st)}`);
      } else setErgebnis({ an, text: r.weg === "postfach" ? "über dein Postfach gesendet" : "gesendet", ok: null });
    } catch (e) { toastError(e?.message || String(e)); setErgebnis({ an, text: e?.message || "fehlgeschlagen", ok: false }); }
    finally { setBusy(false); }
  }

  const cls = `btn ghost${small ? " small" : ""}`;
  if (!offen) return <button className={cls} disabled={disabled} title={title} onClick={() => { setOffen(true); if (!wahl) setWahl(liste[0] || "__frei"); }}>{label}</button>;
  return (
    <div className="card" style={{ margin: "6px 0", padding: 10, display: "flex", flexDirection: "column", gap: 6, minWidth: 260, textAlign: "left" }}>
      <label className="field" style={{ margin: 0 }}><span>Test-E-Mail senden an</span>
        <select value={wahl} onChange={(e) => setWahl(e.target.value)}>
          {liste.map((a) => <option key={a} value={a}>{a}</option>)}
          <option value="__frei">Andere Adresse eintragen …</option>
        </select></label>
      {wahl === "__frei" && <>
        <input type="email" autoFocus placeholder="test@beispiel.de" value={frei} onChange={(e) => setFrei(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") senden(); }} />
        {updateData && <label className="note" style={{ display: "flex", gap: 6, alignItems: "center", margin: 0 }}><input type="checkbox" checked={merken} onChange={(e) => setMerken(e.target.checked)} />Adresse für weitere Tests merken</label>}
      </>}
      {updateData && gespeichert.includes(wahl) && <button className="btn ghost small" style={{ alignSelf: "flex-start" }} onClick={() => { updateData((d) => ohneTestEmpfaenger(d, wahl)); setWahl(liste.find((x) => x !== wahl) || "__frei"); }}>Diese Adresse aus der Liste entfernen</button>}
      <div style={{ display: "flex", gap: 6 }}>
        <button className={`btn${small ? " small" : ""}`} disabled={busy || disabled} onClick={senden}>{busy ? "Wird gesendet …" : "Senden"}</button>
        <button className={cls} disabled={busy} onClick={() => { setOffen(false); setErgebnis(null); }}>Schließen</button>
      </div>
      {ergebnis && <p className="note" style={{ margin: 0, color: ergebnis.ok === false ? "var(--red)" : ergebnis.ok ? "var(--green)" : undefined }}>An {ergebnis.an}: {ergebnis.text}</p>}
      <p className="note" style={{ margin: 0, fontSize: 12 }}>Nur an die gewählte Adresse, mit [TEST] im Betreff. Am Beleg ändert sich nichts.</p>
    </div>
  );
}
