// Einstellungen → Extras: freigeschaltete Kunden-Extras + „Extra beauftragen“ (Rückruf).
// Owner-Konto zusätzlich: Extras je Kunde freischalten und eingegangene Anfragen sehen.
import { useState, useEffect } from "react";
import { extraSchalten, extraAnfragen, ownerExtrasLaden, ownerExtraFreigeben, ownerAnfrageErledigt } from "../lib/extras/api.js";
import { toast } from "../lib/toast.js";

const deDatum = (iso) => (iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "");

function Beispiel({ b }) {
  if (!b) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", margin: "8px 0 0", fontSize: "0.9em" }}>
      <span className="muted">Vorher</span><span className="mono" style={{ wordBreak: "break-word" }}>{b.vorher}</span>
      <span className="muted">Nachher</span>
      <span>{b.nachher.map((z, i) => <div key={i} style={i === 0 ? { fontWeight: 600 } : i > 1 ? { opacity: 0.7 } : null}>{z}</div>)}</span>
    </div>
  );
}

export default function Extras({ session, license, refreshLicense, isOwner, firma = {}, userName = "" }) {
  const extras = license?.extras || [];
  const [busy, setBusy] = useState("");
  const [f, setF] = useState({ wunsch: "", name: userName || "", telefon: firma.telefon || "", email: firma.email || "" });
  const [gesendet, setGesendet] = useState(false);
  const [err, setErr] = useState("");

  async function schalten(e, an) {
    setBusy(e.id);
    try { await extraSchalten(session, e.id, an); await refreshLicense?.(); toast(`${e.name}: ${an ? "eingeschaltet" : "ausgeschaltet"}`); }
    catch (x) { toast(x.message, "error"); } finally { setBusy(""); }
  }

  async function anfragen(ev) {
    ev.preventDefault(); setErr("");
    if (f.wunsch.trim().length < 10) return setErr("Bitte beschreiben Sie Ihren Wunsch in ein paar Sätzen.");
    if (!f.telefon.trim() && !f.email.trim()) return setErr("Bitte eine Telefonnummer oder E-Mail-Adresse für den Rückruf angeben.");
    setBusy("anfrage");
    try { await extraAnfragen(session, f); setGesendet(true); toast("Danke! Wir melden uns für einen Rückruf."); }
    catch (x) { setErr(x.message); } finally { setBusy(""); }
  }

  if (!session) return <div className="card"><p className="muted">Im Demo-Modus nicht verfügbar.</p></div>;
  return (
    <div>
      {extras.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Ihre Extras</h2>
          <p className="note">Diese Funktionen wurden speziell für Ihr Unternehmen gebaut. Sie können sie hier ein- und ausschalten.</p>
          {extras.map((e) => (
            <label key={e.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 12 }}>
              <input type="checkbox" style={{ marginTop: 3 }} checked={e.an} disabled={busy === e.id} onChange={(x) => schalten(e, x.target.checked)} />
              <span><strong>{e.name}</strong><br />{e.text}<Beispiel b={e.beispiel} /></span>
            </label>
          ))}
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Extra beauftragen</h2>
        <p>Ihnen fehlt etwas, das genau zu Ihrem Unternehmen passt? Zum Beispiel eine besondere Darstellung auf Ihren Rechnungen, ein eigener Ablauf oder eine Anbindung an ein weiteres Programm.</p>
        <p>Solche Extras entwickeln wir <strong>individuell für Sie</strong>. Sie laufen danach ganz normal in Ihrer App mit, nur in Ihrem Konto. Beschreiben Sie kurz, was Sie sich wünschen. Wir rufen Sie zurück, besprechen die Details und machen Ihnen ein Angebot.</p>
        {gesendet ? (
          <div>
            <p><strong>Vielen Dank, Ihre Anfrage ist bei uns angekommen.</strong> Wir melden uns in Kürze für einen Rückruf.</p>
            <button className="btn ghost" onClick={() => { setGesendet(false); setF({ ...f, wunsch: "" }); }}>Weiteren Wunsch beschreiben</button>
          </div>
        ) : (
          <form onSubmit={anfragen}>
            <label className="field"><span>Ihr Wunsch</span>
              <textarea rows={5} value={f.wunsch} placeholder="z. B. Auf unseren Rechnungen soll bei jedem Ticket der Sitzplatz in einer eigenen Zeile stehen." onChange={(e) => setF({ ...f, wunsch: e.target.value })} />
            </label>
            <div className="row">
              <label className="field"><span>Ansprechpartner</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
              <label className="field"><span>Telefon für den Rückruf</span><input type="tel" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} /></label>
              <label className="field"><span>E-Mail</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
            </div>
            {err && <p className="error-text">{err}</p>}
            <div className="toolbar"><button className="btn" type="submit" disabled={busy === "anfrage"}>{busy === "anfrage" ? "Wird gesendet…" : "Rückruf anfragen"}</button></div>
          </form>
        )}
      </div>

      {isOwner && <OwnerExtras session={session} />}
    </div>
  );
}

// ---------------- Nur Owner-Konto: Freischalten + Anfragen ----------------
function OwnerExtras({ session }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [suche, setSuche] = useState("");
  const laden = () => ownerExtrasLaden(session).then(setD).catch((e) => setErr(e.message));
  useEffect(() => { laden(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function freigeben(m, extraId, frei) {
    setBusy(m.tenantId + extraId);
    try { await ownerExtraFreigeben(session, m.tenantId, extraId, frei); await laden(); }
    catch (e) { toast(e.message, "error"); } finally { setBusy(""); }
  }
  async function erledigt(a) {
    try { await ownerAnfrageErledigt(session, a.id, !a.erledigt); await laden(); } catch (e) { toast(e.message, "error"); }
  }

  if (err) return <div className="card"><p className="error-text">{err}</p></div>;
  if (!d) return <div className="card"><p className="muted">Owner-Bereich wird geladen…</p></div>;
  const q = suche.trim().toLowerCase();
  const mandanten = d.mandanten.filter((m) => !q || m.company.toLowerCase().includes(q) || m.tenantId.includes(q));
  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Owner: Extras freischalten</h2>
        <p className="note">Nur in deinem Owner-Konto sichtbar. Ein freigeschaltetes Extra erscheint beim Kunden unter Einstellungen → Extras und wirkt sofort.</p>
        <label className="field" style={{ maxWidth: 320 }}><span>Kunde suchen</span><input value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Firma oder Mandanten-ID" /></label>
        <div className="table-wrap"><table className="stack-table">
          <thead><tr><th>Kunde</th>{d.katalog.map((x) => <th key={x.id}>{x.name}<div className="muted" style={{ fontWeight: 400 }}>gebaut für {x.gebautFuer}</div></th>)}</tr></thead>
          <tbody>
            {mandanten.map((m) => (
              <tr key={m.tenantId}>
                <td><strong>{m.company || "(ohne Namen)"}</strong><div className="muted mono" style={{ fontSize: "0.8em" }}>{m.tenantId}</div></td>
                {d.katalog.map((x) => {
                  const e = m.extras.find((y) => y.id === x.id);
                  return (
                    <td key={x.id}>
                      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="checkbox" checked={!!e} disabled={busy === m.tenantId + x.id} onChange={(ev) => freigeben(m, x.id, ev.target.checked)} />
                        {e ? (e.an ? "frei · an" : "frei · vom Kunden aus") : "–"}
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Owner: Anfragen „Extra beauftragen“</h2>
        <p className="note">{d.mailAn?.length ? `Neue Anfragen gehen zusätzlich per E-Mail an ${d.mailAn.join(", ")}.` : "Noch keine E-Mail-Adresse hinterlegt (Railway-Variable EXTRAS_ANFRAGE_AN). Anfragen erscheinen nur hier."}</p>
        {!d.anfragen.length && <p className="muted">Noch keine Anfragen.</p>}
        {d.anfragen.map((a) => (
          <div key={a.id} className="card" style={{ opacity: a.erledigt ? 0.55 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <strong>{a.company || a.tenantId}</strong><span className="muted">{deDatum(a.at)}</span>
            </div>
            <div className="muted">{[a.name, a.telefon, a.email].filter(Boolean).join(" · ")}</div>
            <p style={{ whiteSpace: "pre-wrap" }}>{a.wunsch}</p>
            <button className="btn ghost small" onClick={() => erledigt(a)}>{a.erledigt ? "Wieder offen" : "Erledigt"}</button>
          </div>
        ))}
      </div>
    </>
  );
}
