import { useMemo, useState } from "react";
import { formatEur, parseAmount } from "../lib/money.js";
import { toast, toastError } from "../lib/toast.js";
import { aendern } from "../lib/kreislauf/documents.js";
import { renderTemplate, validateTemplate } from "../lib/kreislauf/placeholders.js";
import { mahnUebersicht, mahnungErstellen, mahnungZuPdfDaten, mahnTextKontext, mahnwesenConfig, mahnDateiname, STANDARD_MAHNWESEN } from "../lib/kreislauf/mahnung.js";
import { isTauri, renderPdf, bilderFuerLayout, layoutFuerBeleg } from "../lib/kreislauf/pdf.js";
import { pdfDateiname } from "../lib/kreislauf/pdfModel.js";
import { eigeneAdresse, KEINE_EIGENE_ADRESSE, testBetreff, testText } from "../lib/kreislauf/testMail.js";

// Mahnwesen: offene Rechnungen mit Mahnstand, Mahnung erstellen (PDF wird archiviert),
// per E-Mail senden oder als PDF für den Postversand herunterladen.

const today = () => new Date().toISOString().slice(0, 10);
const de = (iso) => (iso ? iso.split("-").reverse().join(".") : "");
const kundeName = (k = {}) => k.firma || [k.vorname, k.nachname].filter(Boolean).join(" ") || "—";

function download(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast(`„${filename}" heruntergeladen · Ordner „Downloads"`);
}

export default function Mahnwesen({ data, updateData, canEdit, blobs, sendeMail, userName }) {
  const heute = today();
  const liste = useMemo(() => mahnUebersicht(data.documents || [], data.matches || [], data.company || {}, heute), [data.documents, data.matches, data.company, heute]);
  const [busy, setBusy] = useState("");
  const [zeigeEinst, setZeigeEinst] = useState(false);
  const saveDoc = (doc) => updateData((d) => ({ ...d, documents: (d.documents || []).map((x) => (x.id === doc.id ? doc : x)) }));

  async function mahnPdf(doc, m) {
    if (m.blobs?.pdf && blobs) return blobs.get(m.blobs.pdf);
    const layout = layoutFuerBeleg({ ...doc, art: "mahnung" }, data.layouts);
    const bilder = await bilderFuerLayout(layout, blobs?.get);
    return renderPdf({ data: mahnungZuPdfDaten(doc, m, { company: data.company, layout, heute }), bilder, zeit: new Date(m.createdAt || Date.now()).toISOString().slice(0, 19) });
  }

  async function erstellen(e) {
    setBusy(e.doc.id);
    try {
      let m = mahnungErstellen(e, data.company || {}, { heute, von: userName || "" });
      if (isTauri() && blobs) {
        const bytes = await mahnPdf(e.doc, m);
        const ref = await blobs.put(bytes, { mime: "application/pdf", name: mahnDateiname(e.doc, m) });
        m = { ...m, blobs: { pdf: ref } };
      }
      saveDoc(aendern(e.doc, { mahnungen: [...(e.doc.mahnungen || []), m] }));
      toast(`${m.name} zu ${e.doc.nummer} erstellt`);
    } catch (err) { toastError(err.message); } finally { setBusy(""); }
  }

  async function pdfLaden(doc, m) {
    setBusy(doc.id);
    try { download(await mahnPdf(doc, m), mahnDateiname(doc, m)); } catch (err) { toastError("PDF konnte nicht erstellt werden: " + (err?.message || err)); } finally { setBusy(""); }
  }

  // Betreff, Text und Anhänge einer Mahnung, wie sie an den Kunden gehen.
  function mahnMail(doc, m) {
    const cfg = mahnwesenConfig(data.company || {});
    const st = cfg.stufen[m.stufe] || {};
    const ctx = mahnTextKontext(doc, m, heute);
    const betreff = renderTemplate(st.betreff || `${m.name} zu Rechnung {DocumentNumber}`, ctx);
    const text = renderTemplate(st.text || "", ctx) + `\n\nGesamtforderung: ${formatEur(m.summeCent)}, zahlbar bis ${de(m.frist)}.\n\nMit freundlichen Grüßen\n${data.company?.name || ""}`;
    return { betreff, text };
  }
  async function mahnAnhaenge(doc, m) {
    const anhaenge = [{ filename: mahnDateiname(doc, m), bytes: await mahnPdf(doc, m) }];
    const rRef = doc.blobs?.pdfZugferd || doc.blobs?.pdf;
    if (rRef && blobs) anhaenge.push({ filename: pdfDateiname(doc), bytes: await blobs.get(rRef) });
    return anhaenge;
  }

  // Test: dieselbe Mahnung nur an die eigene Adresse. Der Versandstatus bleibt unverändert.
  async function testSenden(doc, m) {
    const an = eigeneAdresse(data);
    if (!an) return toastError(KEINE_EIGENE_ADRESSE);
    const { betreff, text } = mahnMail(doc, m);
    setBusy(doc.id);
    try {
      await sendeMail({ to: an, replyTo: data.company?.email, subject: testBetreff(betreff), text: testText(text, doc.kunde?.eRechnungEmail || doc.kunde?.email || ""), attachments: await mahnAnhaenge(doc, m), art: "test" });
      toast(`Test-E-Mail an ${an} gesendet`);
    } catch (err) { toastError(err.message); } finally { setBusy(""); }
  }

  async function senden(doc, m) {
    if (doc.test === true) return toastError("Das ist eine Testrechnung. Sie wird nie an Kunden gesendet, nur „Test an mich“ ist möglich.");
    const an = doc.kunde?.eRechnungEmail || doc.kunde?.email;
    if (!an) return toastError("Beim Kunden ist keine E-Mail-Adresse hinterlegt.");
    const { betreff, text } = mahnMail(doc, m);
    if (!window.confirm(`${m.name} an ${an} senden?\n\nBetreff: ${betreff}`)) return;
    setBusy(doc.id);
    try {
      const anhaenge = await mahnAnhaenge(doc, m);
      const r = await sendeMail({ to: an, replyTo: data.company?.email, subject: betreff, text, attachments: anhaenge, art: "mahnung" });
      const neu = (doc.mahnungen || []).map((x) => (x.id === m.id ? { ...x, versand: { am: r.at, an, art: "email", id: r.id }, updatedAt: Date.now() } : x));
      saveDoc(aendern(doc, { mahnungen: neu }));
      toast(`${m.name} an ${an} gesendet`);
    } catch (err) { toastError(err.message); } finally { setBusy(""); }
  }

  const alsGesendet = (doc, m) => {
    const neu = (doc.mahnungen || []).map((x) => (x.id === m.id ? { ...x, versand: { am: new Date().toISOString(), art: "post" }, updatedAt: Date.now() } : x));
    saveDoc(aendern(doc, { mahnungen: neu }));
  };

  const faellig = liste.filter((e) => e.mahnbar).length;
  return (
    <>
      <div className="card">
        <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>Mahnwesen</h2>
          <span className="pill">{liste.length} offen · {faellig} zu mahnen</span>
          <div className="spacer" />
          {canEdit && <button className="btn ghost small" onClick={() => setZeigeEinst(!zeigeEinst)}>{zeigeEinst ? "Einstellungen schließen" : "Mahnstufen einstellen"}</button>}
        </div>
        <p className="note">Hier stehen alle festgeschriebenen Rechnungen, die laut Zahlungsabgleich noch offen sind. Gleiche vorher deinen Kontoauszug ab, damit niemand gemahnt wird, der schon bezahlt hat.</p>
        {!liste.length && <p>Keine offenen Rechnungen. 🎉</p>}
        {liste.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table className="stack-table">
              <thead><tr><th>Rechnung</th><th>Kunde</th><th>fällig</th><th style={{ textAlign: "right" }}>offen</th><th>Stand</th><th></th></tr></thead>
              <tbody>
                {liste.map((e) => {
                  const m = e.letzte;
                  return (
                    <tr key={e.doc.id}>
                      <td data-label="Rechnung">{e.doc.nummer}</td>
                      <td data-label="Kunde" style={{ whiteSpace: "normal" }}>{kundeName(e.doc.kunde)}</td>
                      <td data-label="fällig">{de(e.faellig)}{e.tageUeberfaellig > 0 && <div className="note" style={{ margin: 0 }}>{e.tageUeberfaellig} T. überfällig</div>}</td>
                      <td data-label="offen" style={{ textAlign: "right" }}>{formatEur(e.offenCent)}</td>
                      <td data-label="Stand" style={{ whiteSpace: "normal", minWidth: 160 }}>
                        {m ? <>{m.name} vom {de(m.datum)}{m.versand ? <span className="note"> · {m.versand.art === "post" ? "per Post" : `gesendet an ${m.versand.an}`}</span> : <span className="note" style={{ color: "var(--amber)" }}> · noch nicht versendet</span>}</> : <span className="note">noch nicht gemahnt</span>}
                        {e.naechste && !e.mahnbar && e.mahnbarAb && <div className="note" style={{ margin: 0 }}>{e.naechste.name} ab {de(e.mahnbarAb)}</div>}
                      </td>
                      <td className="stack-actions">
                        {canEdit && e.mahnbar && <button className="btn small" disabled={busy === e.doc.id} onClick={() => erstellen(e)}>{e.naechste.name} erstellen</button>}
                        {m && isTauri() && <button className="btn ghost small" disabled={busy === e.doc.id} onClick={() => pdfLaden(e.doc, m)}>PDF</button>}
                        {m && !m.versand && sendeMail && isTauri() && <button className="btn ghost small" disabled={busy === e.doc.id} onClick={() => senden(e.doc, m)}>Per E-Mail senden</button>}
                        {m && sendeMail && isTauri() && <button className="btn ghost small" disabled={busy === e.doc.id} onClick={() => testSenden(e.doc, m)} title="Schickt dir diese Mahnung mit allen Anhängen. Nur an deine eigene Adresse, der Kunde bekommt nichts.">Test an mich</button>}
                        {m && !m.versand && <button className="btn ghost small" onClick={() => alsGesendet(e.doc, m)}>Per Post verschickt</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!isTauri() && <p className="note">Mahnschreiben als PDF und der E-Mail-Versand gibt es nur in der installierten App.</p>}
      </div>
      {zeigeEinst && canEdit && <Einstellungen data={data} updateData={updateData} />}
    </>
  );
}

function Einstellungen({ data, updateData }) {
  const cfg = mahnwesenConfig(data.company || {});
  const set = (patch) => updateData((d) => ({ ...d, company: { ...(d.company || {}), mahnwesen: { ...mahnwesenConfig(d.company || {}), ...patch }, updatedAt: Date.now() } }));
  const setStufe = (i, patch) => set({ stufen: cfg.stufen.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Mahnstufen</h2>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={cfg.aktiv !== false} onChange={(e) => set({ aktiv: e.target.checked })} />Mahnwesen aktiv</label>
      {cfg.stufen.map((s, i) => {
        const v1 = validateTemplate(s.betreff || "", "email"), v2 = validateTemplate(s.text || "");
        return (
          <div key={i} style={{ borderTop: "1px solid var(--border)", paddingTop: 8, marginTop: 8 }}>
            <div className="row">
              <label className="field"><span>Bezeichnung</span><input value={s.name} onChange={(e) => setStufe(i, { name: e.target.value })} /></label>
              <label className="field" style={{ maxWidth: 170 }}><span>Tage nach Fälligkeit</span><input inputMode="numeric" value={s.tageNachFaelligkeit} onChange={(e) => setStufe(i, { tageNachFaelligkeit: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
              <label className="field" style={{ maxWidth: 140 }}><span>Neue Frist (Tage)</span><input inputMode="numeric" value={s.fristTage} onChange={(e) => setStufe(i, { fristTage: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
              <label className="field" style={{ maxWidth: 140 }}><span>Gebühr (€)</span><input inputMode="decimal" defaultValue={s.gebuehrCent ? (s.gebuehrCent / 100).toFixed(2).replace(".", ",") : ""} onBlur={(e) => setStufe(i, { gebuehrCent: parseAmount(e.target.value).cents || 0 })} /></label>
            </div>
            <label className="field"><span>Betreff</span><input value={s.betreff || ""} onChange={(e) => setStufe(i, { betreff: e.target.value })} /></label>
            {!v1.ok && <p className="note" style={{ color: "var(--red)" }}>{v1.errors[0].message}</p>}
            <label className="field"><span>Text (Platzhalter wie {"{CustomerSalutationFormal}"}, {"{ReminderDeadline}"} möglich)</span><textarea rows={5} value={s.text || ""} onChange={(e) => setStufe(i, { text: e.target.value })} /></label>
            {!v2.ok && <p className="note" style={{ color: "var(--red)" }}>{v2.errors[0].message}</p>}
            {v2.ok && <p className="note">Vorschau: {renderTemplate(s.text || "", { doc: { nummer: "RE-2026-00042", datum: "2026-11-01", zahlungszielTage: 14, summen: { bruttoCent: 111711, offenCent: 111711 } }, firma: data.company || {}, kunde: { anrede: "Frau", nachname: "Müller" }, mahnung: { stufe: i, name: s.name, frist: "2026-12-16", gebuehrCent: s.gebuehrCent }, heute: "2026-12-09" }).slice(0, 300)}</p>}
          </div>
        );
      })}
      <div className="toolbar">
        {cfg.stufen.length < 4 && <button className="btn ghost small" onClick={() => set({ stufen: [...cfg.stufen, { ...STANDARD_MAHNWESEN.stufen[2], name: `${cfg.stufen.length}. Mahnung`, tageNachFaelligkeit: (cfg.stufen.at(-1)?.tageNachFaelligkeit || 35) + 14 }] })}>+ Stufe</button>}
        {cfg.stufen.length > 1 && <button className="btn ghost small" onClick={() => set({ stufen: cfg.stufen.slice(0, -1) })}>Letzte Stufe entfernen</button>}
        <button className="btn ghost small" onClick={() => set({ stufen: STANDARD_MAHNWESEN.stufen })}>Standardtexte</button>
      </div>
      <h3>Verzugszinsen (§ 288 BGB)</h3>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!cfg.verzugszinsen} onChange={(e) => set({ verzugszinsen: e.target.checked })} />Verzugszinsen berechnen (Firmenkunden: Basiszinssatz + 9 Punkte, Privatkunden: + 5 Punkte)</label>
      {cfg.verzugszinsen && <div className="row">
        <label className="field" style={{ maxWidth: 220 }}><span>Aktueller Basiszinssatz (%)</span><input inputMode="decimal" value={cfg.basiszinssatz || ""} placeholder="z. B. 1,27" onChange={(e) => set({ basiszinssatz: e.target.value })} /></label>
        <p className="note" style={{ alignSelf: "flex-end" }}>Den Basiszinssatz veröffentlicht die Deutsche Bundesbank zum 1. Januar und 1. Juli. Ohne Eintrag rechnet die App keine Zinsen.</p>
      </div>}
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!cfg.pauschale40} onChange={(e) => set({ pauschale40: e.target.checked })} />Verzugspauschale 40 € bei Firmenkunden (§ 288 Abs. 5 BGB, einmal je Rechnung)</label>
    </div>
  );
}
