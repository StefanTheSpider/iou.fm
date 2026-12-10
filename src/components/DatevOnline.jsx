import { useEffect, useMemo, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { aendern, ARTEN } from "../lib/kreislauf/documents.js";
import { pdfDateiname } from "../lib/kreislauf/pdfModel.js";
import { belegPdf, bilderFuerLayout, layoutFuerBeleg, isTauri } from "../lib/kreislauf/pdf.js";
import { buildEInvoice } from "../lib/einvoice/index.js";
import { openExternal } from "../lib/openExternal.js";
import { datevStatus, datevVerbinden, gueltigesToken, datevMandanten, datevBelegHochladen, datevWarteschlange, uploadVermerk } from "../lib/kreislauf/datevOnline.js";

// Einrichtungsassistent + Upload-Warteschlange für DATEV Unternehmen online (Belegbilderservice).
// Der bestehende EXTF-Buchungsstapel-Export bleibt unverändert daneben bestehen.

const de = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join(".") : "");
const VORAUSSETZUNGEN = [
  ["duo", "Deine Kanzlei hat dich in „DATEV Unternehmen online“ angelegt (Belege online)."],
  ["login", "Du hast einen DATEV-Zugang (DATEV SmartLogin oder SmartCard/mIDentity)."],
  ["recht", "Dein Zugang hat das Recht, Belege für diesen Mandanten hochzuladen."],
];

export default function DatevOnline({ data, updateData, canEdit, session, blobs }) {
  const dv = data.datev || {};
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState("");
  const [mandanten, setMandanten] = useState([]);
  const setDv = (patch) => updateData((d) => ({ ...d, datev: { ...(d.datev || {}), ...patch, updatedAt: Date.now() } }));
  useEffect(() => { datevStatus().then(setStatus); }, []);
  const queue = useMemo(() => datevWarteschlange(data.documents || [], { ab: dv.uploadAb || "" }), [data.documents, dv.uploadAb]);
  const verbunden = !!dv.tokens?.refreshToken;
  const saveTokens = (tokens) => setDv({ tokens });
  const token = () => gueltigesToken(session, dv.tokens, saveTokens);

  async function verbinden() {
    setBusy("verbinden");
    try {
      toast("DATEV-Anmeldung im Browser geöffnet. Nach dem Login hierher zurückkehren.");
      const r = await datevVerbinden(session, openExternal);
      setDv({ tokens: r.tokens, documentsApi: r.documentsApi, sandbox: r.sandbox, verbundenAm: new Date().toISOString() });
      toast("Mit DATEV verbunden ✓");
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }
  async function mandantenLaden() {
    setBusy("mandanten");
    try { setMandanten(await datevMandanten({ token: await token(), api: dv.documentsApi || status?.documentsApi, clientId: status?.clientId })); }
    catch (e) { toastError(e.message); } finally { setBusy(""); }
  }
  const saveDoc = (doc) => updateData((d) => ({ ...d, documents: (d.documents || []).map((x) => (x.id === doc.id ? doc : x)) }));

  async function hochladen() {
    if (!dv.mandant?.id) return toastError("Bitte zuerst den DATEV-Mandanten wählen.");
    setBusy("upload");
    let ok = 0, fehler = 0;
    try {
      const t = await token();
      for (const e of queue) {
        let doc = e.doc, ref = e.ref, bytes;
        try {
          if (!ref) {
            // PDF noch nicht archiviert → jetzt erzeugen und archivieren (wie Knopf „PDF“).
            if (!isTauri()) throw new Error("PDF fehlt; bitte in der installierten App erzeugen.");
            const layout = layoutFuerBeleg(doc, data.layouts);
            // Rechnungen als E-Rechnung (ZUGFeRD), sonst normales PDF.
            let xml;
            if (ARTEN[doc.art]?.istRechnung) { try { xml = buildEInvoice(doc, "zugferd-en16931").xml; } catch { xml = undefined; } }
            bytes = await belegPdf(doc, { layout, bilder: await bilderFuerLayout(layout, blobs?.get), xml });
            ref = await blobs.put(bytes, { mime: "application/pdf", name: pdfDateiname(doc) });
            doc = aendern(doc, { blobs: { ...(doc.blobs || {}), [xml ? "pdfZugferd" : "pdf"]: ref } });
          } else bytes = await blobs.get(ref);
          const r = await datevBelegHochladen({ token: t, api: dv.documentsApi || status?.documentsApi, clientId: status?.clientId, mandantId: dv.mandant.id, bytes, filename: pdfDateiname(doc), belegtyp: e.belegtyp });
          saveDoc(aendern(doc, { datevUpload: uploadVermerk(ref, { ok: true, id: r.id }) }));
          ok++;
        } catch (err) {
          fehler++;
          if (ref) saveDoc(aendern(doc, { datevUpload: uploadVermerk(ref, { ok: false, meldung: err.message }) }));
          else toastError(`${doc.nummer}: ${err.message}`);
        }
      }
      toast(`${ok} Beleg(e) an DATEV übertragen${fehler ? `, ${fehler} mit Fehler` : ""}.`, fehler ? "warn" : undefined);
    } catch (e) { toastError(e.message); } finally { setBusy(""); }
  }

  const schritt = (n, titel, fertig, inhalt) => (
    <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 10 }}>
      <h3 style={{ margin: "0 0 6px" }}>{fertig ? "✓" : `${n}.`} {titel}</h3>
      {inhalt}
    </div>
  );
  const checks = dv.checks || {};
  const alleChecks = VORAUSSETZUNGEN.every(([k]) => checks[k]);

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>DATEV Unternehmen online</h2>
      <p className="note">Deine Rechnungen gehen als PDF direkt in die Belegverwaltung deiner Kanzlei. Der DATEV-Buchungsstapel im Archiv bleibt zusätzlich nutzbar.</p>
      <p className="note"><strong>Kein DATEV?</strong> Unter „Ablage → Export für Steuerberater“ lädst du alles für einen Zeitraum als CSV-Dateien herunter, für jede Kanzlei und jedes Buchhaltungsprogramm.</p>

      {schritt(1, "Server-Anbindung", status?.configured, status == null ? <p className="note">wird geprüft …</p>
        : status.configured ? <p className="note">Bereit{status.sandbox ? " (Testumgebung/Sandbox)" : ""}.</p>
        : <p className="note" style={{ color: "var(--amber)" }}>Noch nicht eingerichtet. iou.fm muss bei DATEV als Software-Partner registriert sein; danach werden die Zugangsdaten auf dem Server hinterlegt.</p>)}

      {schritt(2, "Voraussetzungen bei deiner Kanzlei", alleChecks, <>
        {VORAUSSETZUNGEN.map(([k, text]) => (
          <label key={k} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 4 }}>
            <input type="checkbox" checked={!!checks[k]} disabled={!canEdit} onChange={(e) => setDv({ checks: { ...checks, [k]: e.target.checked } })} /><span>{text}</span>
          </label>))}
        {!alleChecks && <p className="note">Unsicher? Frag deine Steuerkanzlei nach „Belegbilderservice / Belege online in DATEV Unternehmen online“.</p>}
      </>)}

      {schritt(3, "Mit DATEV anmelden", verbunden, <div className="toolbar">
        {verbunden ? <span className="note">Verbunden seit {de(dv.verbundenAm)}{dv.sandbox ? " (Sandbox)" : ""}.</span> : <span className="note">Die Anmeldung öffnet sich im Browser. Dein DATEV-Passwort sieht iou.fm nie.</span>}
        <div className="spacer" />
        {canEdit && !verbunden && <button className="btn small" disabled={!status?.configured || !alleChecks || !!busy || !session} onClick={verbinden}>{busy === "verbinden" ? "Warte auf Anmeldung …" : "Mit DATEV verbinden"}</button>}
        {canEdit && verbunden && <button className="btn ghost small" onClick={() => window.confirm("DATEV-Verbindung trennen?") && setDv({ tokens: null, mandant: null })}>Trennen</button>}
      </div>)}

      {schritt(4, "Mandant wählen", !!dv.mandant?.id, <div className="toolbar" style={{ flexWrap: "wrap" }}>
        {dv.mandant?.id && <span>{dv.mandant.name} ({dv.mandant.beraterNr}/{dv.mandant.mandantNr})</span>}
        {mandanten.length > 0 && <select value={dv.mandant?.id || ""} onChange={(e) => setDv({ mandant: mandanten.find((m) => m.id === e.target.value) || null })} style={{ maxWidth: 320 }}>
          <option value="">— Mandant wählen —</option>{mandanten.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.beraterNr}/{m.mandantNr})</option>)}</select>}
        <div className="spacer" />
        {canEdit && verbunden && <button className="btn ghost small" disabled={!!busy} onClick={mandantenLaden}>{busy === "mandanten" ? "…" : "Mandanten laden"}</button>}
      </div>)}

      {schritt(5, "Belege übertragen", verbunden && dv.mandant?.id && !queue.length, <>
        <div className="row">
          <label className="field" style={{ maxWidth: 220 }}><span>Belege ab Datum</span><input type="date" value={dv.uploadAb || ""} onChange={(e) => setDv({ uploadAb: e.target.value })} disabled={!canEdit} /></label>
        </div>
        {!queue.length ? <p className="note">Alle festgeschriebenen Rechnungen sind übertragen.</p> : <>
          <ul style={{ margin: "4px 0 8px 18px" }}>
            {queue.slice(0, 50).map((e) => <li key={e.doc.id}>{ARTEN[e.doc.art]?.label} {e.doc.nummer} vom {de(e.doc.datum)}{e.fehlt ? <span className="note"> · PDF wird beim Übertragen erzeugt</span> : ""}{e.fehler ? <span style={{ color: "var(--red)" }}> · {e.fehler}</span> : ""}</li>)}
          </ul>
          {queue.length > 50 && <p className="note">… und {queue.length - 50} weitere.</p>}
          {canEdit && <button className="btn small" disabled={!verbunden || !dv.mandant?.id || !!busy || !isTauri()} onClick={hochladen}>{busy === "upload" ? "Übertrage …" : `${queue.length} Beleg(e) an DATEV übertragen`}</button>}
        </>}
      </>)}
    </div>
  );
}
