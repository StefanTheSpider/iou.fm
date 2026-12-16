import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { AUSLOESER, BEDINGUNGEN, SCHRITTE, OP_TEXT, FORMATE_TEXT, REZEPTE, bedingung, regelSatz, validiereRegel, regelAusRezept, sortiereRegeln, regelnExport, regelnImport, regelFingerabdruck } from "../lib/kreislauf/regeln.js";
import { validateTemplate } from "../lib/kreislauf/placeholders.js";
import * as A from "../lib/kreislauf/automatik.js";
import { standardRegelnAnlegen, standardRegelnVerfuegbar, STANDARD_REGELN, vorlagenMitFehlendemLink, LINK_PLATZHALTER } from "../lib/kreislauf/standardRegeln.js";
import { RegelnErklaert, Tipp, PlatzhalterHilfe } from "./AutomatikHilfe.jsx";
import TestMailKnopf from "./TestMailKnopf.jsx";

// Automatik: Wenn-Dann-Regeln als EIN Ablauf pro Regel, in ganzen Sätzen,
// mit fertigen Rezepten, Probelauf, Protokoll und Test-E-Mail. Die Regeln laufen auf dem Server
// (server/automatik.mjs), damit Rechnungen auch rausgehen, wenn die App zu ist.

const uid = () => crypto.randomUUID();
const zeit = (iso) => (iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "");
const ERGEBNIS = { ok: ["✓", "var(--green)"], fehler: ["✗", "var(--red)"], uebersprungen: ["–", "var(--muted)"], hinweis: ["i", "var(--amber)"] };

export default function Automatik({ data, updateData, canEdit, session, blobs }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState("");
  const [edit, setEdit] = useState(null);       // Regel im Editor
  const [vorlage, setVorlage] = useState(null); // Vorlage im Editor
  const [ok, setOk] = useState(false);          // Zustimmung
  const [standardHinweise, setStandardHinweise] = useState(null);
  const regeln = sortiereRegeln((data.automatikRegeln || []).filter((r) => !r.deleted));
  const vorlagen = A.alleVorlagen(data);
  const offline = !session?.tenantId;

  const laden = useCallback(async () => {
    if (offline) return;
    try { setSt(await A.status(session)); } catch (e) { setSt({ fehler: e.message }); }
  }, [session, offline]);

  // Vom Server erzeugte Belege übernehmen (verschlüsselt ins eigene Archiv) und quittieren.
  const uebernehmen = useCallback(async () => {
    if (offline) return;
    try {
      const v = await A.eingangUebernehmen(session, { data, updateData, blobs });
      if (v.anzahl) toast(`${v.anzahl} Beleg${v.anzahl === 1 ? "" : "e"} von der Automatik übernommen`);
      if (v.mahnungen) toast(`${v.mahnungen} Mahnung${v.mahnungen === 1 ? "" : "en"} von der Automatik übernommen`);
      await A.zahlstandSenden(session, data);
    } catch (e) { console.warn("[automatik] Übernahme:", e.message); }
  }, [session, blobs, updateData, offline, data]);

  const uebernehmenRef = useRef(uebernehmen); uebernehmenRef.current = uebernehmen;
  useEffect(() => { laden(); uebernehmenRef.current(); const t = setInterval(() => { laden(); uebernehmenRef.current(); }, 120000); return () => clearInterval(t); }, [laden]);

  // Nach jeder Änderung an Regeln/Vorlagen: Paket neu auf den Server (nur wenn eingeschaltet).
  const senden = async (d = data) => {
    if (!st?.aktiv) return;
    try { await A.hochladen(session, d, blobs?.get); await A.zahlstandSenden(session, d, { erzwingen: true }); await laden(); } catch (e) { toastError("Server konnte nicht aktualisiert werden: " + e.message); }
  };
  const aendernUndSenden = (fn) => {
    let neu;
    updateData((d) => (neu = fn(d)), true);
    setTimeout(() => senden(neu), 50);
  };

  async function einschalten() {
    setBusy("an");
    try {
      const r = await A.hochladen(session, data, blobs?.get);
      toast("Automatik eingeschaltet");
      if (r.webhooks?.length) toastError("Shopify-Benachrichtigungen konnten nicht eingerichtet werden. Die Automatik prüft deshalb alle 5 Minuten selbst.");
      await laden();
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }
  // Testbetrieb: für jede neue Bestellung automatisch eine Testrechnung, nichts wird versendet.
  const testbetrieb = A.testbetriebAn(data.company);
  async function testbetriebSetzen(an) {
    if (!an && !window.confirm("Testbetrieb beenden? Ab jetzt entstehen echte Rechnungen mit echten Nummern, und deine Regeln versenden E-Mails wieder.")) return;
    setBusy("test");
    try {
      const neu = (d) => {
        const company = { ...(d.company || {}), testbetrieb: an, testbetriebSeit: an ? new Date().toISOString() : null, updatedAt: Date.now() };
        let automatikRegeln = d.automatikRegeln || [];
        // Beim Start: sicherstellen, dass eine aktive Regel jede neue Bestellung in eine Rechnung verwandelt.
        if (an && !automatikRegeln.some((r) => !r.deleted && r.rezept === "shopify-testrechnung")) {
          automatikRegeln = [...automatikRegeln, { ...regelAusRezept("shopify-testrechnung"), aktiv: true, pos: -1 }];
        }
        // Beim Beenden: die reine Test-Regel ausschalten, ab jetzt gelten nur deine echten Regeln.
        if (!an) automatikRegeln = automatikRegeln.map((r) => (r.rezept === "shopify-testrechnung" && (r.schritte || []).every((x) => x.test) ? { ...r, aktiv: false, updatedAt: Date.now() } : r));
        return { ...d, company, automatikRegeln };
      };
      let n;
      updateData((d) => (n = neu(d)), true);
      await new Promise((r) => setTimeout(r, 50));
      await A.hochladen(session, n || neu(data), blobs?.get);
      toast(an ? "Testbetrieb läuft: jede neue Bestellung bekommt eine Testrechnung, nichts wird versendet" : "Testbetrieb beendet");
      await laden();
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }
  async function ausschalten() {
    if (!window.confirm("Automatik ausschalten? Alle Daten der Automatik werden auf dem Server gelöscht. Noch nicht übernommene Belege holt die App vorher ab.")) return;
    setBusy("aus");
    try { await uebernehmen(); await A.ausschalten(session); toast("Automatik ausgeschaltet, Daten auf dem Server gelöscht"); await laden(); }
    catch (e) { toastError(e.message); } finally { setBusy(""); }
  }

  const speichereRegel = (r) => aendernUndSenden((d) => ({ ...d, automatikRegeln: [...(d.automatikRegeln || []).filter((x) => x.id !== r.id), { ...r, updatedAt: Date.now() }] }));
  const loescheRegel = (r) => { if (window.confirm(`Regel „${r.name}“ löschen?`)) aendernUndSenden((d) => ({ ...d, automatikRegeln: (d.automatikRegeln || []).map((x) => (x.id === r.id ? { ...x, deleted: true, updatedAt: Date.now() } : x)) })); };
  // Reihenfolge: Regeln laufen von oben nach unten.
  const verschiebe = (i, d) => aendernUndSenden((x) => {
    const liste = sortiereRegeln((x.automatikRegeln || []).filter((r) => !r.deleted));
    const [r] = liste.splice(i, 1); liste.splice(i + d, 0, r);
    const pos = new Map(liste.map((y, k) => [y.id, k]));
    return { ...x, automatikRegeln: (x.automatikRegeln || []).map((y) => (pos.has(y.id) ? { ...y, pos: pos.get(y.id), updatedAt: Date.now() } : y)) };
  });
  const exportieren = () => {
    const blob = new Blob([JSON.stringify(regelnExport(regeln, vorlagen), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const el = document.createElement("a");
    el.href = url; el.download = `iou-regeln-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(el); el.click(); el.remove(); URL.revokeObjectURL(url);
    toast("Regeln exportiert · Ordner „Downloads“");
  };
  const importieren = async (file) => {
    try {
      const { regeln: neu, vorlagen: nv } = regelnImport(JSON.parse(await file.text()));
      aendernUndSenden((x) => ({ ...x, automatikRegeln: [...(x.automatikRegeln || []), ...neu], mailTemplates: [...(x.mailTemplates || []), ...nv] }));
      toast(`${neu.length} Regel${neu.length === 1 ? "" : "n"} importiert (ausgeschaltet)`);
    } catch (e) { toastError(e.message); }
  };
  const standardUebernehmen = () => {
    const r = standardRegelnAnlegen({ regeln: data.automatikRegeln || [], vorlagen, layouts: data.layouts || [] });
    if (!r.regeln.length) return toast("Die Standardregeln sind schon alle angelegt");
    aendernUndSenden((x) => ({ ...x, automatikRegeln: [...(x.automatikRegeln || []), ...r.regeln], mailTemplates: [...(x.mailTemplates || []), ...r.vorlagen] }));
    setStandardHinweise(r.hinweise);
    toast(`${r.regeln.length} Standardregeln angelegt`);
  };
  const standardOffen = STANDARD_REGELN.some((d) => !regeln.some((r) => r.standardId === d.standardId));
  const speichereVorlage = ({ vorlagePlatzhalter, ...v }) => aendernUndSenden((d) => ({ ...d, mailTemplates: [...(d.mailTemplates || []).filter((x) => x.id !== v.id), { ...v, updatedAt: Date.now() }] }));

  if (offline) return <div className="card"><h2 style={{ marginTop: 0 }}>Automatik</h2><p>Die Automatik braucht ein Konto mit Cloud-Sync.</p></div>;
  if (edit) return <RegelEditor regel={edit} vorlagen={vorlagen} layouts={data.layouts || []} serien={data.numberSeries || []} session={session} kunden={data.customers || []} onClose={() => setEdit(null)} onSave={(r) => { speichereRegel(r); setEdit(null); toast("Regel gespeichert"); }} />;
  if (vorlage) return <VorlageEditor vorlage={vorlage} session={session} data={data} updateData={updateData} aktiv={!!st?.aktiv} onClose={() => setVorlage(null)} onSave={(v) => { speichereVorlage(v); setVorlage(null); toast("Vorlage gespeichert"); }} />;

  return (
    <>
      <div className="card">
        <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>Automatik</h2>
          <span className="pill" style={{ background: st?.aktiv ? "var(--green-bg, #e7f7ef)" : undefined }}>{st?.aktiv ? "eingeschaltet" : "aus"}</span>
          <div className="spacer" />
          {st?.aktiv && canEdit && <button className="btn ghost small" disabled={!!busy} onClick={() => senden()}>Daten erneut an Server senden</button>}
          {st?.aktiv && canEdit && <button className="btn ghost small" disabled={!!busy} onClick={ausschalten}>Ausschalten</button>}
        </div>
        <p className="note">Wenn etwas passiert (z. B. eine neue Shopify-Bestellung), erledigt iou.fm den Rest: Rechnung erstellen, per E-Mail senden, an die Buchhaltung weitergeben. Auch wenn die App geschlossen ist.</p>
        <ul className="note" style={{ margin: "4px 0 0 18px" }}>
          <li>Postfach für den Versand: {data.mailKonto?.email ? <b>{data.mailKonto.email}</b> : <span style={{ color: "var(--amber)" }}>noch keins verbunden (unter Belege → Postfach einrichten). Bis dahin gehen Mails über iou.fm mit deiner Adresse als Antwort-Adresse.</span>}</li>
          {st && st.pdf === false && <li style={{ color: "var(--amber)" }}>Die PDF-Erzeugung auf dem Server ist noch nicht eingerichtet.</li>}
          {st?.aktiv && <li>{st.wartend} geplante Schritte · {st.eingang} Belege warten auf Übernahme</li>}
          {st?.aktiv && st.regelnAktiv != null && (() => {
            const app = regeln.filter((r) => r.aktiv).length;
            const gleich = st.regelFp === regelFingerabdruck(data.automatikRegeln || []);
            return <li style={{ color: gleich ? undefined : "var(--red)" }}>App: {app} Regeln aktiv · Server: {st.regelnAktiv} Regeln aktiv{st.paketAm ? ` · übertragen ${zeit(st.paketAm)}` : ""}{gleich ? "" : " – die Regeln auf dem Server sind nicht aktuell. Die App überträgt sie gleich von selbst."}</li>;
          })()}
          {st?.aktiv && A.brauchtZahlstand(regeln) && <li style={{ color: st.zahlstandFrisch ? undefined : "var(--amber)" }}>{st.zahlstand ? `Zahlungsstand für Mahnungen zuletzt übermittelt: ${zeit(st.zahlstand)} (${st.offenePosten} offene Rechnungen).` : "Der Server kennt deinen Zahlungsstand noch nicht."}{!st.zahlstandFrisch && " Mahnungen gehen erst raus, wenn die App den Stand der letzten 3 Tage geschickt hat. Öffne iou.fm dafür ab und zu und rufe die Kontoumsätze ab."}</li>}
        </ul>
        {!st?.aktiv && canEdit && (
          <div className="card" style={{ background: "var(--raised)", marginTop: 12 }}>
            <b>Bevor du einschaltest</b>
            <p className="note" style={{ marginTop: 6 }}>Damit der Server ohne geöffnete App Rechnungen bauen und senden kann, bekommt er eine Kopie von: Firmendaten, Rechnungs-Gestaltung (Logo, Briefpapier), Nummernkreisen, E-Mail-Vorlagen, Regeln, Kundenadressen und dem Zugang zu deinem Postfach. Wenn du Mahn-Regeln nutzt, zusätzlich deine offenen Rechnungen mit dem offenen Betrag. Diese Kopie liegt auf dem Server verschlüsselt, aber der Server kann sie lesen. Alles andere (Bank, Löhne, Eingangsbelege) bleibt wie bisher nur für dich lesbar. Ausschalten löscht die Kopie sofort.</p>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />Ich bin einverstanden, dass die Automatik diese Daten auf dem Server verwendet.</label>
            <button className="btn" style={{ marginTop: 8 }} disabled={!ok || !!busy} onClick={einschalten}>{busy === "an" ? "Wird eingeschaltet …" : "Automatik einschalten"}</button>
          </div>
        )}
        {st?.fehler && <p className="note" style={{ color: "var(--red)" }}>{st.fehler}</p>}
      </div>

      <div className="card" style={{ borderColor: "var(--green)" }}>
        <div className="toolbar" style={{ marginTop: 0 }}><h3 style={{ margin: 0 }}>Schutz: Test und Entwürfe gehen nie raus</h3><div className="spacer" /><span className="pill">immer an</span></div>
        <p className="note" style={{ margin: "6px 0 0" }}>Testrechnungen, Entwürfe und alles mit „Test“ oder „Entwurf“ im Titel oder einer Nummer mit TEST werden <b>nie</b> an Kunden geschickt: keine E-Mail, keine Mahnung, nichts an Shopify, Webhooks oder DATEV. Das gilt für alle Regeln und auch, wenn du von Hand versendest. Diese Regel lässt sich nicht ausschalten. Nur die „Test-E-Mail“ an deine eigene Adresse geht.</p>
        {vorlagenMitFehlendemLink(vorlagen).length > 0 && <p className="note" style={{ color: "var(--amber)", marginBottom: 0 }}>In {vorlagenMitFehlendemLink(vorlagen).map((v) => `„${v.name}“`).join(", ")} fehlt noch ein Link. Bitte unten bei den E-Mail-Vorlagen „{LINK_PLATZHALTER}“ ersetzen.</p>}
      </div>

      {canEdit && (
        <div className="card" style={{ borderColor: testbetrieb && st?.aktiv ? "var(--amber)" : undefined }}>
          <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Testbetrieb</h3>
            <span className={`pill ${testbetrieb && st?.aktiv ? "warn" : ""}`}>{testbetrieb && st?.aktiv ? "läuft" : "aus"}</span>
            <div className="spacer" />
            {testbetrieb && st?.aktiv
              ? <button className="btn ghost small" disabled={!!busy} onClick={() => testbetriebSetzen(false)}>Testbetrieb beenden</button>
              : <button className="btn small" disabled={!!busy || (!st?.aktiv && !ok)} onClick={() => testbetriebSetzen(true)}>{busy === "test" ? "Wird gestartet …" : "Testbetrieb starten"}</button>}
          </div>
          <p className="note">Solange der Testbetrieb läuft, bekommt <b>jede neue Shopify-Bestellung sofort automatisch eine Rechnung</b>. Sie heißt „Testrechnung“, hat eine Nummer aus dem Kreis TESTRECHNUNG und wird <b>nie versendet</b>: keine E-Mail, keine Mahnung, nichts an Shopify oder DATEV. Alle deine Regeln dürfen dabei aktiv sein, der Versand ist zentral gesperrt, bis du den Testbetrieb beendest.{data.company?.testbetriebSeit ? ` Läuft seit ${zeit(data.company.testbetriebSeit)}.` : ""}</p>
          {!st?.aktiv && <p className="note" style={{ color: "var(--amber)" }}>Dafür muss die Automatik auf dem Server laufen. Bitte oben die Zustimmung anhaken, dann „Testbetrieb starten“.</p>}
        </div>
      )}

      <RegelnErklaert />

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Fertige Abläufe zum Einschalten</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
          {REZEPTE.map((z) => {
            const da = regeln.find((r) => r.rezept === z.id);
            return (
              <div key={z.id} className="card" style={{ margin: 0, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                <b>{z.titel}</b>
                <p className="note" style={{ flex: 1 }}>{z.text}</p>
                {da ? <span className="note">✓ schon in deinen Regeln</span>
                  : canEdit && <button className="btn small" onClick={() => setEdit(regelAusRezept(z.id))}>Übernehmen und anpassen</button>}
              </div>
            );
          })}
        </div>
        {canEdit && standardRegelnVerfuegbar(data.layouts || []) && (standardOffen || standardHinweise) && (
          <div className="card" style={{ margin: "10px 0 0" }}>
            <b>Standardregeln Tix &amp; Travel anlegen</b>
            <p className="note">Legt deine {STANDARD_REGELN.length} gewohnten Regeln hier an, mit gleichem An/Aus-Stand und deinen importierten Mailvorlagen und Layouts. Im Testbetrieb wird dabei nichts versendet.</p>
            {standardOffen && <button className="btn small" onClick={standardUebernehmen}>Standardregeln anlegen</button>}
            {standardHinweise?.length > 0 && <ul className="note">{standardHinweise.map((h, i) => <li key={i}>{h}</li>)}</ul>}
          </div>
        )}
      </div>

      <div className="card">
        <div className="toolbar" style={{ marginTop: 0 }}>
          <h3 style={{ margin: 0 }}>Meine Regeln</h3>
          <div className="spacer" />
          {canEdit && regeln.length > 0 && <button className="btn ghost small" onClick={exportieren}>Exportieren</button>}
          {canEdit && <label className="btn ghost small" style={{ cursor: "pointer" }}>Importieren<input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importieren(f); }} /></label>}
          {canEdit && <button className="btn small" onClick={() => setEdit({ id: uid(), name: "", aktiv: false, ausloeser: { typ: "bestellung.neu" }, bedingungen: { modus: "alle", liste: [] }, schritte: [] })}>+ Eigene Regel</button>}
        </div>
        {!regeln.length && <p className="note">Noch keine Regeln. Übernimm oben einen fertigen Ablauf.</p>}
        {regeln.length > 1 && <p className="note">Die Regeln laufen von oben nach unten. Mit den Pfeilen änderst du die Reihenfolge.</p>}
        {regeln.map((r, i) => (
          <div key={r.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: "1px solid var(--border)" }}>
            <label title={r.aktiv ? "Regel läuft" : "Regel ist aus"} style={{ paddingTop: 2 }}>
              <input type="checkbox" checked={!!r.aktiv} disabled={!canEdit} onChange={(e) => { const f = validiereRegel({ ...r, aktiv: e.target.checked }, { vorlagen, layouts: data.layouts || [] }); if (e.target.checked && f.length) return toastError(f[0]); speichereRegel({ ...r, aktiv: e.target.checked }); }} />
            </label>
            <div style={{ flex: 1 }}>
              <b>{r.name}</b>
              <div className="note">{regelSatz(r, { vorlagen, layouts: data.layouts || [] })}</div>
              {r.bemerkung && <div className="note" style={{ fontStyle: "italic" }}>{r.bemerkung}</div>}
            </div>
            {canEdit && regeln.length > 1 && <button className="btn ghost small" title="nach oben" disabled={i === 0} onClick={() => verschiebe(i, -1)}>↑</button>}
            {canEdit && regeln.length > 1 && <button className="btn ghost small" title="nach unten" disabled={i === regeln.length - 1} onClick={() => verschiebe(i, 1)}>↓</button>}
            {canEdit && <button className="btn ghost small" onClick={() => setEdit(r)}>Bearbeiten</button>}
            {canEdit && <button className="btn ghost small" onClick={() => loescheRegel(r)}>Löschen</button>}
          </div>
        ))}
        {regeln.some((r) => r.aktiv) && !st?.aktiv && <p className="note" style={{ color: "var(--amber)" }}>Regeln sind eingeschaltet, aber die Automatik selbst noch nicht. Schalte sie oben ein.</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>E-Mail-Vorlagen</h3>
        <p className="note">Jede Vorlage kannst du dir vorher selbst als Test-E-Mail schicken.</p>
        {vorlagen.map((v) => (
          <div key={v.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderTop: "1px solid var(--border)" }}>
            <div style={{ flex: 1 }}><b>{v.name}</b><div className="note">{v.betreff}</div></div>
            {canEdit && <button className="btn ghost small" onClick={() => setVorlage(v)}>Bearbeiten & testen</button>}
          </div>
        ))}
        {canEdit && <button className="btn small" style={{ marginTop: 8 }} onClick={() => setVorlage({ id: uid(), name: "", betreff: "", text: "", anhang: "beleg" })}>+ Neue Vorlage</button>}
      </div>

      {st?.aktiv && (
        <div className="card">
          <div className="toolbar" style={{ marginTop: 0 }}>
            <h3 style={{ margin: 0 }}>Was ist passiert?</h3>
            <div className="spacer" />
            <button className="btn ghost small" onClick={() => { laden(); uebernehmen(); }}>Aktualisieren</button>
          </div>
          {!st.protokoll?.length && <p className="note">Noch nichts. Sobald eine Regel greift, steht es hier.</p>}
          {st.protokoll?.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Zeit</th><th></th><th>Regel</th><th>Was</th><th>Ergebnis</th></tr></thead>
                <tbody>{st.protokoll.slice(0, 100).map((p, i) => (
                  <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{zeit(p.at)}</td><td style={{ color: ERGEBNIS[p.ergebnis]?.[1] }}>{ERGEBNIS[p.ergebnis]?.[0]}</td><td>{p.regelName || ""}</td><td>{p.objekt || ""}</td><td>{p.text}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------ Regel-Editor ---
function Wert({ def, b, set }) {
  if (["ja", "nein", "leer", "nichtLeer"].includes(b.op)) return null;
  if (def.werte) return (
    <select value={b.wert || ""} onChange={(e) => set({ wert: e.target.value })}>
      <option value="">bitte wählen …</option>
      {Object.entries(def.werte).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
  if (def.typ === "betrag") return <input inputMode="decimal" style={{ maxWidth: 120 }} placeholder="€" defaultValue={b.wert ? (b.wert / 100).toFixed(2).replace(".", ",") : ""} onBlur={(e) => set({ wert: Math.round(parseFloat(e.target.value.replace(/\./g, "").replace(",", ".")) * 100) || 0 })} />;
  if (["zahl", "tage"].includes(def.typ)) return <input inputMode="numeric" style={{ maxWidth: 90 }} value={b.wert ?? ""} onChange={(e) => set({ wert: e.target.value.replace(/\D/g, "") })} />;
  return <input value={b.wert || ""} placeholder={def.typ === "liste" || def.typ === "auswahl" ? "mehrere mit Komma" : ""} onChange={(e) => set({ wert: e.target.value })} />;
}

function RegelEditor({ regel, vorlagen, layouts, serien = [], session, kunden, onClose, onSave }) {
  const [r, setR] = useState(() => JSON.parse(JSON.stringify(regel)));
  const [probe, setProbe] = useState(null);
  const [nummern, setNummern] = useState("");
  const [busy, setBusy] = useState(false);
  const fehler = useMemo(() => validiereRegel(r, { vorlagen, layouts }), [r, vorlagen, layouts]);
  const set = (p) => setR((x) => ({ ...x, ...p }));
  const liste = r.bedingungen?.liste || [];
  const setB = (i, p) => set({ bedingungen: { ...r.bedingungen, liste: liste.map((b, j) => (j === i ? { ...b, ...p } : b)) } });
  const schieb = (arr, i, d) => { const a = [...arr]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); return a; };
  const setS = (i, p) => set({ schritte: r.schritte.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const a = r.ausloeser || {};
  const aufRechnung = AUSLOESER[a.typ]?.objekt === "rechnung";

  async function probelauf() {
    setBusy(true); setProbe(null);
    try { setProbe(await A.probelaufServer(session, r, { bestellnummern: aufRechnung ? [] : nummern.split(/[\s,;]+/).map((x) => x.replace(/^#/, "")).filter(Boolean), vorlagen, kunden })); }
    catch (e) { toastError(e.message); } finally { setBusy(false); }
  }
  async function jetztAusfuehren() {
    const n = nummern.split(/[\s,;]+/).map((x) => x.replace(/^#/, "")).filter(Boolean);
    if (!n.length) return toastError(`Trag oben die ${aufRechnung ? "Rechnungsnummern" : "Bestellnummern"} ein, für die die Regel jetzt laufen soll.`);
    if (!window.confirm(`Regel „${r.name}“ jetzt wirklich für ${n.join(", ")} ausführen? Rechnungen und E-Mails gehen dann echt raus.`)) return;
    setBusy(true);
    try { const x = aufRechnung ? await A.manuellRechnungen(session, r.id, n) : await A.manuell(session, r.id, n); toast(`${x.gefunden.length} ${aufRechnung ? "Rechnung(en)" : "Bestellung(en)"} verarbeitet`); setProbe({ echt: x.protokoll }); }
    catch (e) { toastError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0 }}>
        <h2 style={{ margin: 0 }}>{regel.name ? `Regel „${regel.name}“` : "Neue Regel"}</h2>
        <div className="spacer" />
        <button className="btn ghost small" onClick={onClose}>Abbrechen</button>
        <button className="btn small" disabled={fehler.length > 0} onClick={() => onSave(r)}>Speichern</button>
      </div>
      <label className="field"><span>Name</span><input value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder="z. B. Rechnung sofort mailen" /></label>
      <label className="field"><span>Bemerkung (nur für dich)</span><input value={r.bemerkung || ""} onChange={(e) => set({ bemerkung: e.target.value })} placeholder="z. B. gilt nur für Vorkasse-Reisen" /></label>
      <label className="note" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!!r.stopp} onChange={(e) => set({ stopp: e.target.checked })} /> Wenn diese Regel greift, danach keine weiteren Regeln für dasselbe Ereignis ausführen</label>
      <Tipp>Der Haken ist für Sonderfälle gedacht: Steht diese Regel in der Liste über einer allgemeinen Regel, bekommt eine passende Bestellung nur diese hier. Passt die Bedingung nicht, laufen die Regeln darunter ganz normal.</Tipp>

      <h3>Wann?</h3>
      <Tipp>Das Ereignis, das die Regel startet. Pro Regel genau eins. Brauchst du dasselbe für zwei Ereignisse, lege zwei Regeln an.</Tipp>
      <div className="row">
        <label className="field"><span>Die Regel startet, wenn …</span>
          <select value={a.typ} onChange={(e) => set({ ausloeser: { typ: e.target.value } })}>
            {Object.entries(AUSLOESER).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        {a.typ === "rechnung.ueberfaellig" && <label className="field" style={{ maxWidth: 160 }}><span>Tage überfällig</span><input inputMode="numeric" value={a.tage || ""} onChange={(e) => set({ ausloeser: { ...a, tage: Number(e.target.value.replace(/\D/g, "")) || "" } })} /></label>}
        {a.typ === "zeitplan" && <>
          <label className="field" style={{ maxWidth: 160 }}><span>Wie oft</span><select value={a.rhythmus || "taeglich"} onChange={(e) => set({ ausloeser: { ...a, rhythmus: e.target.value } })}><option value="taeglich">täglich</option><option value="woechentlich">wöchentlich</option><option value="monatlich">monatlich</option></select></label>
          {a.rhythmus === "woechentlich" && <label className="field" style={{ maxWidth: 150 }}><span>Wochentag</span><select value={a.wochentag ?? 1} onChange={(e) => set({ ausloeser: { ...a, wochentag: Number(e.target.value) } })}>{["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"].map((t, i) => <option key={i} value={i}>{t}</option>)}</select></label>}
          {a.rhythmus === "monatlich" && <label className="field" style={{ maxWidth: 110 }}><span>Tag</span><input inputMode="numeric" value={a.tag || 1} onChange={(e) => set({ ausloeser: { ...a, tag: Number(e.target.value.replace(/\D/g, "")) || 1 } })} /></label>}
          <label className="field" style={{ maxWidth: 110 }}><span>Uhrzeit</span><input type="time" value={a.uhrzeit || "08:00"} onChange={(e) => set({ ausloeser: { ...a, uhrzeit: e.target.value } })} /></label>
        </>}
      </div>

      <h3>Nur wenn … <span className="note" style={{ fontWeight: "normal" }}>(leer lassen = immer)</span></h3>
      <Tipp>Hier grenzt du ein, für welche Bestellungen die Regel gilt, z. B. nur Firmenkunden oder nur ein bestimmtes Lieferland. „Alle Punkte passen“ heißt UND, „mindestens ein Punkt passt“ heißt ODER. Für unterschiedliche Rechnungen je Fall: mehrere Regeln mit verschiedenen Bedingungen anlegen.</Tipp>
      {liste.length > 1 && (
        <div className="row" style={{ marginBottom: 6 }}>
          <label><input type="radio" checked={r.bedingungen.modus !== "eine"} onChange={() => set({ bedingungen: { ...r.bedingungen, modus: "alle" } })} /> alle Punkte passen</label>
          <label style={{ marginLeft: 16 }}><input type="radio" checked={r.bedingungen.modus === "eine"} onChange={() => set({ bedingungen: { ...r.bedingungen, modus: "eine" } })} /> mindestens ein Punkt passt</label>
        </div>
      )}
      {liste.map((b, i) => {
        const def = bedingung(b.feld) || BEDINGUNGEN[0];
        return (
          <div key={i} className="row" style={{ alignItems: "center", gap: 6, marginBottom: 6 }}>
            <select value={b.feld} onChange={(e) => { const d = bedingung(e.target.value); setB(i, { feld: e.target.value, op: d.ops[0], wert: "" }); }}>
              {BEDINGUNGEN.map((x) => <option key={x.feld} value={x.feld}>{x.label}</option>)}
            </select>
            <select value={b.op} onChange={(e) => setB(i, { op: e.target.value })}>
              {def.ops.map((o) => <option key={o} value={o}>{def.typ === "ja" ? (o === "ja" ? "ja" : "nein") : OP_TEXT[o]}</option>)}
            </select>
            <Wert def={def} b={b} set={(p) => setB(i, p)} />
            <button className="btn ghost small" disabled={i === 0} onClick={() => set({ bedingungen: { ...r.bedingungen, liste: schieb(liste, i, -1) } })}>↑</button>
            <button className="btn ghost small" disabled={i === liste.length - 1} onClick={() => set({ bedingungen: { ...r.bedingungen, liste: schieb(liste, i, 1) } })}>↓</button>
            <button className="btn ghost small" onClick={() => set({ bedingungen: { ...r.bedingungen, liste: liste.filter((_, j) => j !== i) } })}>✕</button>
          </div>
        );
      })}
      <button className="btn ghost small" onClick={() => set({ bedingungen: { modus: r.bedingungen?.modus || "alle", liste: [...liste, { feld: "zahlstatus", op: "istEinesVon", wert: "paid" }] } })}>+ Bedingung</button>

      <h3>Dann …</h3>
      <Tipp>Die Schritte laufen von oben nach unten. Eine E-Mail mit Rechnung braucht davor den Schritt „Beleg erstellen“. Mit „Warten“ geht es erst nach ein paar Tagen weiter. Jeder Schritt läuft pro Bestellung höchstens einmal.</Tipp>
      {(r.schritte || []).map((s, i) => (
        <div key={i} className="row" style={{ alignItems: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
          <span className="note" style={{ width: 22 }}>{i + 1}.</span>
          <select value={s.typ} onChange={(e) => setS(i, { typ: e.target.value })}>
            {Object.entries(SCHRITTE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {s.typ === "beleg.erstellen" && <>
            <select value={s.test ? "test" : s.art || "rechnung"} onChange={(e) => setS(i, e.target.value === "test" ? { art: "rechnung", test: true, serieId: "" } : { art: e.target.value, test: false })}><option value="rechnung">Rechnung</option><option value="test">Testrechnung (Nummernkreis TEST, wird nie versendet)</option><option value="gutschrift">Gutschrift (bei Erstattung)</option><option value="storno">Stornorechnung (bei Storno)</option></select>
            <select value={s.format || "auto"} onChange={(e) => setS(i, { format: e.target.value })}>{Object.entries(FORMATE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select value={s.steuerfall || ""} onChange={(e) => setS(i, { steuerfall: e.target.value })} title="Steuer"><option value="">Steuer wie in Shopify</option><option value="R25">Reiseleistung (§ 25 UStG)</option><option value="D25A">Differenzbesteuerung (§ 25a UStG)</option></select>
            <select value={s.sprache || ""} onChange={(e) => setS(i, { sprache: e.target.value })} title="Sprache der Rechnung"><option value="">Sprache wie Bestellung</option><option value="de">Deutsch</option><option value="en">Englisch</option></select>
            <input inputMode="numeric" style={{ maxWidth: 150 }} placeholder="Zahlungsziel (Tage)" title="leer = wie beim Kunden bzw. in den Firmendaten" value={s.zahlungszielTage ?? ""} onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setS(i, { zahlungszielTage: v === "" ? "" : Number(v) }); }} />
            {!s.test && serien.filter((x) => !x.deleted && !x.test).length > 1 && <select value={s.serieId || ""} onChange={(e) => setS(i, { serieId: e.target.value })} title="Nummernkreis"><option value="">Standard-Nummernkreis</option>{serien.filter((x) => !x.deleted && !x.test).map((x) => <option key={x.id} value={x.id}>{x.name || x.muster || x.id}</option>)}</select>}
            {layouts.filter((l) => !l.deleted).length > 1 && <select value={s.layoutId || ""} onChange={(e) => setS(i, { layoutId: e.target.value })}><option value="">Standard-Gestaltung</option>{layouts.filter((l) => !l.deleted).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          </>}
          {(s.typ === "mail.kunde" || s.typ === "mail.adresse") && <select value={s.vorlageId || ""} onChange={(e) => setS(i, { vorlageId: e.target.value })}><option value="">Vorlage wählen …</option>{vorlagen.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}
          {s.typ === "mail.adresse" && <input placeholder="an@adresse.de" value={s.an || ""} onChange={(e) => setS(i, { an: e.target.value.trim() })} />}
          {s.typ === "webhook" && <input style={{ minWidth: 260 }} placeholder="https://…" value={s.url || ""} onChange={(e) => setS(i, { url: e.target.value.trim() })} />}
          {s.typ === "shopify.anhaengen" && <span className="note">braucht in Shopify das Recht „Bestellungen bearbeiten“</span>}
          {(s.typ === "mail.kunde" || s.typ === "mahnung") && <input placeholder="Kopie an (optional)" value={s.bcc || ""} onChange={(e) => setS(i, { bcc: e.target.value.trim() })} />}
          {s.typ === "warten" && <>
            <input inputMode="numeric" style={{ maxWidth: 70 }} value={s.tage || ""} onChange={(e) => setS(i, { tage: Number(e.target.value.replace(/\D/g, "")) || "" })} /> Tage
            <label className="note"><input type="checkbox" checked={!!s.nurWenn?.liste?.length} onChange={(e) => setS(i, { nurWenn: e.target.checked ? { modus: "alle", liste: [{ feld: "rechnung.offen", op: "ja" }] } : null })} /> danach nur weiter, wenn die Rechnung noch offen ist</label>
          </>}
          {s.typ === "layout.festlegen" && <select value={s.layoutId || ""} onChange={(e) => setS(i, { layoutId: e.target.value })}><option value="">Layout wählen …</option>{layouts.filter((l) => !l.deleted).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          {s.typ === "sprache.festlegen" && <select value={s.sprache || "en"} onChange={(e) => setS(i, { sprache: e.target.value })}><option value="en">Englisch</option><option value="de">Deutsch</option></select>}
          {(s.typ === "tag.hinzu" || s.typ === "tag.weg") && <input placeholder="Tag" value={s.tag || ""} onChange={(e) => setS(i, { tag: e.target.value })} />}
          {s.typ === "status.setzen" && <select value={s.status || "versendet"} onChange={(e) => setS(i, { status: e.target.value })}><option value="versendet">versendet</option><option value="bezahlt">bezahlt</option></select>}
          <button className="btn ghost small" disabled={i === 0} onClick={() => set({ schritte: schieb(r.schritte, i, -1) })}>↑</button>
          <button className="btn ghost small" disabled={i === r.schritte.length - 1} onClick={() => set({ schritte: schieb(r.schritte, i, 1) })}>↓</button>
          <button className="btn ghost small" onClick={() => set({ schritte: r.schritte.filter((_, j) => j !== i) })}>✕</button>
        </div>
      ))}
      <button className="btn ghost small" onClick={() => set({ schritte: [...(r.schritte || []), { typ: "mail.kunde", vorlageId: "v-rechnung" }] })}>+ Schritt</button>

      <div className="card" style={{ marginTop: 14, background: "var(--raised)" }}>
        <b>So liest sich die Regel:</b>
        <p style={{ margin: "6px 0" }}>{regelSatz(r, { vorlagen, layouts })}</p>
        {fehler.length > 0 && <ul style={{ color: "var(--red)", margin: "4px 0 0 18px" }}>{fehler.map((f, i) => <li key={i}>{f}</li>)}</ul>}
      </div>

      <h3>Ausprobieren</h3>
      <p className="note">{aufRechnung ? "Der Probelauf zeigt für deine offenen Rechnungen, ob die Regel greifen würde und was sie täte. Dabei passiert nichts." : "Der Probelauf zeigt für deine letzten 20 Shopify-Bestellungen (oder die Nummern, die du einträgst), ob die Regel greifen würde und was sie täte. Dabei passiert nichts."}</p>
      <div className="row" style={{ alignItems: "center", gap: 6 }}>
        <input placeholder={aufRechnung ? "Rechnungsnummern für „Jetzt echt ausführen“" : "Bestellnummern, z. B. 1001, 1002 (optional)"} value={nummern} onChange={(e) => setNummern(e.target.value)} />
        <button className="btn small" disabled={busy || fehler.length > 0} onClick={probelauf}>Probelauf</button>
        {regel.name && <button className="btn ghost small" disabled={busy || fehler.length > 0} onClick={jetztAusfuehren}>Jetzt echt ausführen</button>}
      </div>
      {probe?.musterdaten && <p className="note">{aufRechnung ? "Der Server kennt noch keine offenen Rechnungen, gezeigt wird eine Musterrechnung." : "Shopify ist nicht verbunden, gezeigt wird eine Musterbestellung."}</p>}
      {probe?.ergebnisse && (
        <table style={{ marginTop: 8 }}>
          <thead><tr><th>{aufRechnung ? "Rechnung" : "Bestellung"}</th><th>Greift?</th><th>Würde …</th></tr></thead>
          <tbody>{probe.ergebnisse.map((e, i) => (
            <tr key={i}>
              <td>{e.objekt}</td>
              <td style={{ color: e.passt ? "var(--green)" : "var(--muted)" }}>{e.passt ? "ja" : "nein"}</td>
              <td>{e.passt ? <>{e.wuerde.join(", dann ")}{e.danach ? ` (${e.danach})` : ""}</> : <span className="note">{e.details.filter((d) => !d.ok).map((d) => `${d.satz} trifft nicht zu (ist: ${d.ist})`).join("; ")}</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {probe?.echt && <ul>{probe.echt.map((p, i) => <li key={i}>{p.objekt}: {p.text}</li>)}</ul>}
    </div>
  );
}

// ---------------------------------------------------------- Vorlagen-Editor ---
function VorlageEditor({ vorlage, session, data, updateData, aktiv, onClose, onSave }) {
  const [v, setV] = useState({ ...vorlage });
  const [busy, setBusy] = useState(false);
  const [nummer, setNummer] = useState("");
  const [sprache, setSprache] = useState("de");
  const sfx = sprache === "en" ? "En" : "";
  const textRef = useRef(null), betreffRef = useRef(null), zuletzt = useRef("text");
  function einfuegen(code) {
    const feld = (zuletzt.current === "betreff" ? "betreff" : "text") + sfx;
    const el = (zuletzt.current === "betreff" ? betreffRef : textRef).current;
    const alt = v[feld] || "";
    const a = el && typeof el.selectionStart === "number" ? el.selectionStart : alt.length;
    const e = el && typeof el.selectionEnd === "number" ? el.selectionEnd : alt.length;
    setV({ ...v, [feld]: alt.slice(0, a) + code + alt.slice(e) });
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(a + code.length, a + code.length); } });
  }
  const pruef = useMemo(() => [v.betreff, v.text, v.betreffEn, v.textEn].flatMap((x) => validateTemplate(x || "", "email").errors || []), [v.betreff, v.text, v.betreffEn, v.textEn]);
  const an = data.company?.email || data.mailKonto?.email || "";
  const fehlerText = (e) => (typeof e === "string" ? e : e.message || e.text || JSON.stringify(e));

  async function testen(zielAn) {
    if (!aktiv) throw new Error("Test-E-Mails schickt der Server. Schalte dafür zuerst die Automatik ein.");
    setBusy(true);
    try {
      const r = await A.testMail(session, { vorlage: v, an: zielAn, bestellnummer: nummer.replace(/^#/, "") || undefined });
      if (r.weg === "resend") toast("Ging über iou.fm, dein Postfach war nicht erreichbar.");
      if (r.hinweis) toastError(r.hinweis);
      return { weg: r.weg === "smtp" ? "postfach" : r.weg };
    } finally { setBusy(false); }
  }

  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0 }}>
        <h2 style={{ margin: 0 }}>{vorlage.name ? `Vorlage „${vorlage.name}“` : "Neue Vorlage"}</h2>
        <div className="spacer" />
        <button className="btn ghost small" onClick={onClose}>Abbrechen</button>
        <button className="btn small" disabled={!v.name?.trim() || pruef.length > 0} onClick={() => onSave(v)}>Speichern</button>
      </div>
      <label className="field"><span>Name (nur für dich)</span><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <label className="field"><span>Bemerkung (nur für dich)</span><input value={v.bemerkung || ""} onChange={(e) => setV({ ...v, bemerkung: e.target.value })} placeholder="z. B. für Vorkasse-Reisen" /></label>
      <div className="toolbar" style={{ gap: 6 }}>
        <button className={`btn small ${sprache === "de" ? "" : "ghost"}`} onClick={() => setSprache("de")}>Deutsch</button>
        <button className={`btn small ${sprache === "en" ? "" : "ghost"}`} onClick={() => setSprache("en")}>Englisch{v.textEn ? " ✓" : ""}</button>
        <span className="note">{sprache === "en" ? "Geht an Kunden mit englischer Rechnung bzw. Sprache Englisch. Leer = deutsche Fassung." : "Standard-Fassung"}</span>
      </div>
      <label className="field"><span>Betreff{sprache === "en" ? " (Englisch)" : ""}</span><input ref={betreffRef} onFocus={() => { zuletzt.current = "betreff"; }} value={v["betreff" + sfx] || ""} onChange={(e) => setV({ ...v, ["betreff" + sfx]: e.target.value })} /></label>
      <label className="field"><span>Text{sprache === "en" ? " (Englisch)" : ""}</span><textarea ref={textRef} onFocus={() => { zuletzt.current = "text"; }} rows={10} value={v["text" + sfx] || ""} onChange={(e) => setV({ ...v, ["text" + sfx]: e.target.value })} /></label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!v.istHtml} onChange={(e) => setV({ ...v, istHtml: e.target.checked })} />Text ist HTML (für gestaltete Mails)</label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={v.anhang === "beleg"} onChange={(e) => setV({ ...v, anhang: e.target.checked ? "beleg" : "" })} />Rechnung bzw. Gutschrift als Anhang mitschicken</label>
      {pruef.length > 0 && <ul style={{ color: "var(--red)" }}>{pruef.map((f, i) => <li key={i}>{fehlerText(f)}</li>)}</ul>}
      <PlatzhalterHilfe onEinfuegen={einfuegen} />
      <div className="card" style={{ marginTop: 12, background: "var(--raised)" }}>
        <b>Test-E-Mail</b>
        <p className="note">Geht an die Test-Adresse, die du wählst (z. B. {an || "deine Firmenadresse"}). Der Betreff beginnt mit [TEST], die Rechnung hat die Nummer TEST-0001. Es wird keine echte Nummer verbraucht.</p>
        <div className="row" style={{ alignItems: "center", gap: 6 }}>
          <input placeholder="Echte Shopify-Bestellnummer als Beispiel (optional)" value={nummer} onChange={(e) => setNummer(e.target.value)} />
          <TestMailKnopf data={data} updateData={updateData} disabled={busy || pruef.length > 0} label="Test-E-Mail senden" onSenden={testen} />
        </div>
      </div>
    </div>
  );
}
