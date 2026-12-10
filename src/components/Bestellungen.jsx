// Bestellungen: jede Shopify-Bestellung einzeln – Zahlstatus, Versand, Kunde,
// Positionen, Zahlungen, Erstattungen und die Rechnungen dazu (echte und Testrechnungen).
// Die Liste kommt live aus Shopify (über den Hub, der den Shopify-Zugang hält); die Belege
// stehen im eigenen, verschlüsselten Datenbestand und werden über die Bestell-ID zugeordnet.
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEur } from "../lib/money.js";
import { toast, toastError } from "../lib/toast.js";
import { ARTEN, aendern, festschreiben } from "../lib/kreislauf/documents.js";
import { ZAHLSTATUS_TEXT, VERSANDSTATUS_TEXT, zahlartText, kundeAusBestellung, rechnungAusBestellung } from "../lib/kreislauf/shopifyBeleg.js";
import { bestellungenLaden, bestellungLaden, testbetriebAn, alleVorlagen, ZEITRAEUME, zeitraumFilter } from "../lib/kreislauf/automatik.js";
import { bestellungErklaeren } from "../lib/kreislauf/regeln.js";
import { layoutTexte, belegTexte } from "../lib/kreislauf/pdfModel.js";
import { vergibNummer } from "../lib/kreislauf/counters.js";
import { firmendatenVorschlag } from "../lib/kreislauf/firmendaten.js";
import { belegPdfHolen } from "../lib/kreislauf/belegDatei.js";
import { bestellungenCsv } from "../lib/steuerexport/export.js";
import { downloadText } from "../lib/datevExport.js";

const de = (iso) => (iso ? new Date(iso).toLocaleDateString("de-DE") : "—");
const deZeit = (iso) => (iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "—");
const STATUS_ART = { paid: "ok", partially_refunded: "warn", refunded: "warn", partially_paid: "warn", pending: "bad", authorized: "warn", voided: "bad", expired: "bad" };
const FILTER = [["", "Alle"], ["financial_status:paid", "bezahlt"], ["financial_status:pending", "offen"], ["financial_status:partially_paid", "teilweise bezahlt"], ["financial_status:refunded OR financial_status:partially_refunded", "erstattet"], ["status:cancelled", "storniert"], ["fulfillment_status:unshipped", "nicht versendet"]];

function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast(`„${name}" heruntergeladen · Ordner „Downloads"`);
}

export function ZahlPill({ status, storniert }) {
  if (storniert) return <span className="pill bad">storniert</span>;
  return <span className={`pill ${STATUS_ART[status] || ""}`}>{ZAHLSTATUS_TEXT[status] || status || "—"}</span>;
}
const VersandPill = ({ status }) => <span className={`pill ${status === "fulfilled" ? "ok" : ""}`}>{VERSANDSTATUS_TEXT[status] || status || "—"}</span>;

/** Belege einer Bestellung aus dem eigenen Datenbestand (neueste zuerst). */
export const belegeZurBestellung = (documents = [], id) => documents
  .filter((d) => !d.deleted && d.bestellung?.id && String(d.bestellung.id) === String(id))
  .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

export default function Bestellungen({ session, data, updateData, blobs, kreislaufOn, onOeffnen, extras = [] }) {
  const [liste, setListe] = useState([]);
  const [hubBelege, setHubBelege] = useState({});
  const [weiter, setWeiter] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [suche, setSuche] = useState("");
  const [filter, setFilter] = useState("");
  const [zeitraum, setZeitraum] = useState("");
  const [von, setVon] = useState("");
  const [bis, setBis] = useState("");
  const [offen, setOffen] = useState(null); // ID der geöffneten Bestellung

  const laden = useCallback(async ({ mehr = false } = {}) => {
    if (!session) return;
    setBusy(true); setErr("");
    try {
      // Status mit „OR“ klammern, sonst bindet der Zeitraum nur an den letzten Teil.
      const q = [filter.includes(" OR ") ? `(${filter})` : filter, zeitraumFilter(zeitraum, { von, bis })].filter(Boolean).join(" ");
      const r = await bestellungenLaden(session, { nach: mehr ? weiter : "", suche: suche.trim(), filter: q });
      setListe((l) => (mehr ? [...l, ...r.bestellungen] : r.bestellungen));
      setHubBelege((b) => ({ ...(mehr ? b : {}), ...(r.belege || {}) }));
      setWeiter(r.weiter || null);
    } catch (e) { setErr(e.message || "Bestellungen konnten nicht geladen werden."); }
    finally { setBusy(false); }
  }, [session, filter, zeitraum, von, bis, suche, weiter]);

  useEffect(() => { laden(); }, [filter, zeitraum, von, bis]); // eslint-disable-line react-hooks/exhaustive-deps

  // CSV-Export der Bestellungen: genau die aktuelle Auswahl (Suche, Zahlstatus, Zeitraum), alle Seiten,
  // mit Kategorie und Land – für den Steuerberater oder Excel.
  const [exportBusy, setExportBusy] = useState("");
  async function csvExport() {
    if (!session || exportBusy) return;
    setExportBusy("CSV wird erstellt …");
    try {
      const q = [filter.includes(" OR ") ? `(${filter})` : filter, zeitraumFilter(zeitraum, { von, bis })].filter(Boolean).join(" ");
      const alle = [], belege = {};
      let nach = "";
      for (let seite = 0; seite < 400; seite++) {
        const r = await bestellungenLaden(session, { nach, suche: suche.trim(), filter: q });
        alle.push(...(r.bestellungen || []));
        Object.assign(belege, r.belege || {});
        setExportBusy(`CSV wird erstellt … ${alle.length} Bestellungen`);
        if (!r.weiter) break;
        nach = r.weiter;
      }
      if (!alle.length) { toast("Keine Bestellungen für diese Auswahl."); return; }
      const csv = bestellungenCsv(alle, data.documents || [], {}, belege);
      const label = (ZEITRAEUME.find(([v]) => v === zeitraum) || [])[1] || "";
      const tag = zeitraum === "eigen" ? (von || bis ? `_${von || "Anfang"}_bis_${bis || "heute"}` : "") : zeitraum ? `_${label.replace(/[^0-9A-Za-zÄÖÜäöüß]+/g, "-").replace(/-+$/, "")}` : "";
      downloadText(csv.inhalt, `Bestellungen${tag}_${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) { toastError("CSV-Export fehlgeschlagen: " + (e.message || e)); }
    finally { setExportBusy(""); }
  }

  const docs = data.documents || [];
  const belegInfo = useMemo(() => {
    const m = new Map();
    for (const d of docs) {
      if (d.deleted || !d.bestellung?.id || !d.nummer) continue;
      const e = m.get(String(d.bestellung.id)) || { echt: [], test: [] };
      (d.test ? e.test : e.echt).push(d.nummer);
      m.set(String(d.bestellung.id), e);
    }
    return m;
  }, [docs]);

  if (!session) return <div className="card muted" style={{ textAlign: "center", padding: 40 }}>Bestellungen gibt es nur mit verbundenem Konto (nicht in der Demo).</div>;
  if (offen) return <BestellDetail id={offen} session={session} data={data} updateData={updateData} blobs={blobs} kreislaufOn={kreislaufOn} onOeffnen={onOeffnen} onZurueck={() => setOffen(null)} />;

  const summe = liste.filter((b) => !b.storniertAm).reduce((a, b) => a + b.summeCent, 0);
  return (
    <div>
      <h1>Bestellungen</h1>
      <p className="sub">Jede Shopify-Bestellung mit Zahlstatus, Versand und den Rechnungen dazu. Ein Klick öffnet alle Details, dort druckst du die Rechnung erneut.</p>
      <div className="card">
        <form className="toolbar" style={{ marginTop: 0, flexWrap: "wrap", gap: 8 }} onSubmit={(e) => { e.preventDefault(); laden(); }}>
          <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Bestellnummer, Name oder E-Mail" style={{ minWidth: 240, flex: 1 }} />
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ maxWidth: 200 }} aria-label="Zahlstatus">
            {FILTER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={zeitraum} onChange={(e) => setZeitraum(e.target.value)} style={{ maxWidth: 200 }} aria-label="Zeitraum">
            {ZEITRAEUME.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {zeitraum === "eigen" && <>
            <input type="date" value={von} max={bis || undefined} onChange={(e) => setVon(e.target.value)} aria-label="Von" />
            <input type="date" value={bis} min={von || undefined} onChange={(e) => setBis(e.target.value)} aria-label="Bis" />
          </>}
          <button className="btn" type="submit" disabled={busy}>{busy ? "Lädt …" : "Suchen"}</button>
          <button className="btn ghost" type="button" onClick={csvExport} disabled={!!exportBusy || busy} title="Alle Bestellungen dieser Auswahl als CSV (mit Kategorie und Land)">{exportBusy ? "Export läuft …" : "CSV exportieren"}</button>
        </form>
        {exportBusy && <p className="note" style={{ margin: "8px 0 0" }}>{exportBusy}</p>}
        {err && <p className="error-text" style={{ margin: "8px 0 0" }}>{err}{/Shopify ist nicht verbunden/.test(err) ? " Verbinde Shopify unter Einstellungen → Stammdaten." : ""}</p>}
        {!err && liste.length > 0 && <p className="note" style={{ margin: "8px 0 0" }}>{liste.length} Bestellungen geladen · Summe ohne Stornos <strong>{formatEur(summe)}</strong></p>}
      </div>

      {liste.length > 0 && (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table>
            <thead><tr>
              <th>Bestellung</th><th>Datum</th><th>Kunde</th><th className="amount">Betrag</th><th>Zahlung</th><th>Versand</th>{kreislaufOn && <th>Rechnung</th>}
            </tr></thead>
            <tbody>
              {liste.map((b) => {
                const info = belegInfo.get(String(b.id));
                const hub = hubBelege[b.id];
                const echt = info?.echt?.[0] || hub?.rechnung?.nummer;
                const test = info?.test?.[0] || hub?.test?.nummer;
                return (
                  <tr key={b.id} onClick={() => setOffen(b.id)} style={{ cursor: "pointer" }} title="Details öffnen">
                    <td className="mono"><strong>#{b.nummer}</strong></td>
                    <td>{de(b.erstelltAm)}</td>
                    <td>{b.kunde || "—"}{b.ort && <div className="note" style={{ margin: 0 }}>{b.ort}</div>}</td>
                    <td className="amount">{formatEur(b.summeCent)}{b.offenCent > 0 && !b.storniertAm && <div className="note" style={{ margin: 0, color: "var(--red)" }}>offen {formatEur(b.offenCent)}</div>}</td>
                    <td><ZahlPill status={b.zahlstatus} storniert={!!b.storniertAm} /><div className="note" style={{ margin: 0 }}>{zahlartText(b.zahlarten)}</div></td>
                    <td><VersandPill status={b.versandstatus} /></td>
                    {kreislaufOn && <td className="mono">{echt || "—"}{test && <div><span className="pill warn" title="Testrechnung, nicht versendet">{test}</span></div>}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!busy && !err && !liste.length && <div className="card muted" style={{ textAlign: "center", padding: 32 }}>Keine Bestellungen gefunden.</div>}
      {weiter && <div style={{ textAlign: "center", margin: 12 }}><button className="btn ghost" disabled={busy} onClick={() => laden({ mehr: true })}>{busy ? "Lädt …" : "Weitere Bestellungen laden"}</button></div>}
    </div>
  );
}

function Adresse({ titel, a }) {
  if (!a) return null;
  return (
    <div style={{ minWidth: 200 }}>
      <div className="note" style={{ margin: 0 }}>{titel}</div>
      {a.firma && <div>{a.firma}</div>}
      <div>{[a.vorname, a.nachname].filter(Boolean).join(" ")}</div>
      <div>{a.strasse}{a.zusatz ? `, ${a.zusatz}` : ""}</div>
      <div>{[a.plz, a.ort].filter(Boolean).join(" ")}{a.land && a.land !== "DE" ? ` · ${a.land}` : ""}</div>
      {a.telefon && <div className="note" style={{ margin: 0 }}>{a.telefon}</div>}
    </div>
  );
}

function BestellDetail({ id, session, data, updateData, blobs, kreislaufOn, onOeffnen, onZurueck }) {
  const [x, setX] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let weg = false;
    bestellungLaden(session, id).then((r) => { if (!weg) setX(r); }).catch((e) => { if (!weg) setErr(e.message); });
    return () => { weg = true; };
  }, [session, id]);

  const belege = belegeZurBestellung(data.documents, id);

  async function drucken(doc) {
    setBusy(doc.id);
    try {
      const r = await belegPdfHolen(doc, { layouts: data.layouts, blobs });
      if (r.archiv) updateData((d) => ({ ...d, documents: (d.documents || []).map((y) => (y.id === doc.id ? aendern(y, { blobs: { ...(y.blobs || {}), pdf: r.archiv } }) : y)) }));
      download(r.bytes, r.dateiname);
    } catch (e) { toastError("PDF konnte nicht erstellt werden: " + (e?.message || e)); }
    finally { setBusy(""); }
  }

  // Was die Regeln mit dieser Bestellung machen (Layout, Sprache, Rechnung, Versand) – ohne etwas zu tun.
  const erkl = useMemo(() => {
    if (!x?.bestellung) return null;
    const { kunde } = kundeAusBestellung(x.bestellung, (data.customers || []).filter((k) => !k.deleted));
    return bestellungErklaeren(data.automatikRegeln || [], { bestellung: x.bestellung, kunde, jetzt: new Date() }, { testbetrieb: testbetriebAn(data.company), vorlagen: alleVorlagen(data), layouts: (data.layouts || []).filter((l) => !l.deleted) });
  }, [x, data]);

  const firmaAbw = useMemo(() => firmendatenVorschlag(data.company || {}, data.layouts || []), [data.company, data.layouts]);
  const firmaUebernehmen = () => {
    updateData((d) => ({ ...d, company: { ...(d.company || {}), ...Object.fromEntries(firmaAbw.map((a) => [a.feld, a.vorschlag])), updatedAt: Date.now() } }), true);
    toast("Firmendaten übernommen");
  };

  // Rechnungsentwurf aus der Bestellung (wird nicht versendet; festschreiben und versenden wie jede Rechnung).
  // Layout und Sprache wie von den Regeln festgelegt.
  async function entwurf() {
    const b = x.bestellung;
    const { kunde, neu } = kundeAusBestellung(b, (data.customers || []).filter((k) => !k.deleted));
    const lay = (data.layouts || []).find((l) => l.id === erkl?.layoutId);
    const t = lay ? layoutTexte(lay, "rechnung", (erkl.sprache || b.sprache) === "en" ? "en" : "de") : null;
    const r = rechnungAusBestellung(b, { firma: data.company || {}, kunde, zahlungszielTage: Number(kunde.zahlungszielTage ?? data.company?.zahlungszielTage) || 0,
      layoutId: erkl?.layoutId || "", sprache: erkl?.sprache || "", texte: t && (t.vor != null || t.nach != null) ? t : null, extras });
    // Im Testbetrieb wird auch der Entwurf von Hand eine Testrechnung (gleiche ID wie die der Automatik, also keine Doppelten).
    if (testbetriebAn(data.company)) {
      r.doc = { ...r.doc, id: `shopify-test-${b.shop || "shop"}-${b.id}`, test: true, titel: r.doc.sprache === "en" ? "Test invoice" : "Testrechnung" };
      // Wie bei der Automatik sofort mit TESTRECHNUNG-Nummer festschreiben (sonst fehlt die Nummer im Verwendungszweck).
      if (session) {
        try {
          const nummer = await vergibNummer(session, r.doc, data.numberSeries);
          const mitNr = { ...r.doc, nummer };
          r.doc = festschreiben({ ...mitNr, texteGerendert: belegTexte(mitNr, lay || {}, { doc: mitNr, firma: mitNr.firma || data.company || {}, kunde: mitNr.kunde || {}, heute: mitNr.datum }) }, { nummer });
        } catch (e) { toast(`Testrechnung als Entwurf angelegt (noch ohne Nummer): ${e.message}`, "warn"); }
      }
    }
    updateData((d) => ({
      ...d,
      customers: neu && !(d.customers || []).some((k) => k.id === kunde.id) ? [...(d.customers || []), kunde] : d.customers,
      documents: (d.documents || []).some((y) => y.id === r.doc.id) ? d.documents : [...(d.documents || []), r.doc],
    }));
    if (!lay) toast(`Kein Layout aus den Regeln gefunden – Grund: ${erkl?.layoutGrund || "unbekannt"} Die Rechnung nutzt das Standard-Layout.`, "warn");
    if (r.warnungen.length) toast(r.warnungen.join(" "), "warn");
    onOeffnen?.(r.doc.id);
  }

  const b = x?.bestellung;
  const hub = x?.belege;
  const fehltInApp = [hub?.rechnung, hub?.test].filter((h) => h && !belege.some((d) => d.nummer === h.nummer));
  return (
    <div>
      <button className="btn ghost small" onClick={onZurueck}>← Alle Bestellungen</button>
      {err && <div className="card"><p className="error-text" style={{ margin: 0 }}>{err}</p></div>}
      {!b && !err && <div className="card muted" style={{ textAlign: "center", padding: 32 }}>Bestellung wird geladen …</div>}
      {b && <>
        <h1 style={{ marginBottom: 4 }}>Bestellung #{b.nummer}</h1>
        <div className="toolbar" style={{ marginTop: 0, gap: 8, flexWrap: "wrap" }}>
          <ZahlPill status={b.zahlstatus} storniert={!!b.storniertAm} /><VersandPill status={b.versandstatus} />
          {b.kategorie && b.kategorie !== "Unzugeordnet"
            ? <span className="pill" title="Kategorie wie in der Steuerberater-Datei">{b.kategorie}</span>
            : <span className="note" style={{ margin: 0 }} title="Kein passender Kategorie-Tag (Einstellungen → Stammdaten → Kategorie-Tags für die Buchhaltung)">Kategorie unbekannt</span>}
          <span className="note" style={{ margin: 0 }}>vom {deZeit(b.erstelltAm)} · {zahlartText(b.zahlarten) || "Zahlart unbekannt"}{b.tags?.length ? ` · Tags: ${b.tags.join(", ")}` : ""}</span>
        </div>

        <div className="summary-bar">
          <div className="stat"><div className="num">{formatEur(b.summeCent)}</div><div className="lbl">Summe brutto</div></div>
          <div className="stat"><div className="num">{formatEur(b.steuerCent)}</div><div className="lbl">darin Steuer</div></div>
          <div className="stat"><div className="num" style={{ color: b.offenCent > 0 ? "var(--red)" : undefined }}>{formatEur(Math.max(0, b.offenCent))}</div><div className="lbl">noch offen</div></div>
          {b.bezahltAm && <div className="stat"><div className="num" style={{ fontSize: 16 }}>{de(b.bezahltAm)}</div><div className="lbl">bezahlt am</div></div>}
          {b.versendetAm && <div className="stat"><div className="num" style={{ fontSize: 16 }}>{de(b.versendetAm)}</div><div className="lbl">versendet am</div></div>}
        </div>

        {kreislaufOn && (
          <div className="card">
            <div className="toolbar" style={{ marginTop: 0 }}>
              <h2 style={{ margin: 0 }}>Rechnungen zu dieser Bestellung</h2>
              <div className="spacer" />
              {!belege.some((d) => d.art === "rechnung" && !!d.test === !!testbetriebAn(data.company)) && !(testbetriebAn(data.company) ? hub?.test : hub?.rechnung) && <button className="btn ghost small" onClick={entwurf}>{testbetriebAn(data.company) ? "Testrechnung erstellen" : "Rechnungsentwurf erstellen"}</button>}
            </div>
            {!belege.length && !fehltInApp.length && <p className="note">Noch keine Rechnung. Mit der Automatik entsteht sie bei jeder neuen Bestellung von selbst (im Testbetrieb als Testrechnung).</p>}
            {belege.map((d) => (
              <div key={d.id} className="row" style={{ alignItems: "center", gap: 8, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                <strong className="mono">{d.nummer || "Entwurf"}</strong>
                <span>{ARTEN[d.art]?.label || d.art}</span>
                {d.test && <span className="pill warn" title="Eigener Nummernkreis, wird nie versendet, nicht gemahnt und nicht an DATEV gegeben">Testrechnung</span>}
                <span className="pill">{d.status}</span>
                <span className="note" style={{ margin: 0 }}>{d.datum ? d.datum.split("-").reverse().join(".") : ""}</span>
                <div className="spacer" />
                <button className="btn small" disabled={!!busy} onClick={() => drucken(d)}>{busy === d.id ? "Erzeuge …" : "PDF drucken"}</button>
                <button className="btn ghost small" onClick={() => onOeffnen?.(d.id)}>Öffnen</button>
              </div>
            ))}
            {fehltInApp.map((h) => <p key={h.nummer} className="note">{h.nummer} hat die Automatik erstellt, sie wird beim nächsten Abgleich in die App übernommen.</p>)}
          </div>
        )}

        {kreislaufOn && erkl && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Was die Regeln hier tun</h2>
            <p style={{ margin: "4px 0" }}>{erkl.text}</p>
            {erkl.layout
              ? <p className="note" style={{ margin: "4px 0" }}>Layout: <b>{erkl.layout}</b>{erkl.sprache === "en" ? " · Sprache: Englisch" : ""}</p>
              : <p style={{ margin: "4px 0", color: "var(--red)" }}><b>Kein Layout aus den Regeln gefunden</b> – Grund: {erkl.layoutGrund}{erkl.sprache === "en" ? " · Sprache: Englisch" : ""}</p>}
            {erkl.zeilen.filter((z) => z.greift).map((z, i) => <div key={i} className="note" style={{ margin: "2px 0" }}>✓ <b>{z.regel}</b> ({z.wann}): {z.schritte.join(", dann ")}</div>)}
            {erkl.zeilen.some((z) => !z.greift) && <details style={{ marginTop: 6 }}><summary className="note">Regeln, die nicht greifen ({erkl.zeilen.filter((z) => !z.greift).length})</summary>
              {erkl.zeilen.filter((z) => !z.greift).map((z, i) => <div key={i} className="note" style={{ margin: "2px 0" }}>– {z.regel}: {z.warum} trifft nicht zu</div>)}</details>}
            {x.protokoll?.length > 0 && <details style={{ marginTop: 6 }}><summary className="note">Was die Automatik getan hat ({x.protokoll.length})</summary>
              {x.protokoll.map((p, i) => <div key={i} className="note" style={{ margin: "2px 0" }}>{deZeit(p.at)} · {p.regelName ? `${p.regelName}: ` : ""}{p.text}</div>)}</details>}
            {!x.protokoll?.length && <p className="note" style={{ margin: "6px 0 0" }}>Die Automatik hat zu dieser Bestellung noch nichts protokolliert. Läuft sie auf dem Server? Siehe Hinweis oben bzw. unter Automatik.</p>}
          </div>
        )}

        {firmaAbw.length > 0 && (
          <div className="card" style={{ borderColor: "var(--amber)" }}>
            <b>Deine Firmendaten weichen von deinen Layouts ab</b>
            <p className="note" style={{ margin: "6px 0" }}>Diese Angaben stehen so auf deinen Rechnungen. In deinen importierten Layouts steht etwas anderes:</p>
            {firmaAbw.map((a) => <div key={a.feld} className="note" style={{ margin: "2px 0" }}>{a.label}: <s>{a.ist || "leer"}</s> → <b>{a.vorschlag}</b></div>)}
            <button className="btn small" style={{ marginTop: 8 }} onClick={firmaUebernehmen}>Werte aus dem Layout übernehmen</button>
          </div>
        )}

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Kunde</h2>
          <div className="row" style={{ gap: 24, flexWrap: "wrap" }}>
            <Adresse titel="Rechnungsadresse" a={b.rechnungsadresse} />
            {b.lieferadresse && JSON.stringify(b.lieferadresse) !== JSON.stringify(b.rechnungsadresse) && <Adresse titel="Lieferadresse" a={b.lieferadresse} />}
            <div>
              <div className="note" style={{ margin: 0 }}>Kontakt</div>
              <div>{b.email || "—"}</div>
              {b.telefon && <div>{b.telefon}</div>}
              {b.kundeStatistik && <div className="note" style={{ margin: 0 }}>{b.kundeStatistik.auftraege} Bestellungen · {formatEur(b.kundeStatistik.umsatzCent)} Umsatz</div>}
            </div>
          </div>
          {b.notiz && <p className="note">Notiz: {b.notiz}</p>}
        </div>

        <div className="card table-wrap">
          <h2 style={{ marginTop: 0 }}>Positionen</h2>
          <table>
            <thead><tr><th className="amount">Menge</th><th>Artikel</th><th>SKU</th><th className="amount">Steuer</th><th className="amount">Summe</th></tr></thead>
            <tbody>
              {b.positionen.map((p) => (
                <tr key={p.id}>
                  <td className="amount">{p.menge}</td>
                  <td>{p.titel}{p.rabattCent > 0 && <div className="note" style={{ margin: 0 }}>Rabatt {formatEur(p.rabattCent)}</div>}</td>
                  <td className="mono">{p.sku || "—"}</td>
                  <td className="amount" title={p.satzOhneSteuer ? `Shopify nennt ${p.satzOhneSteuer} %, hat aber keine Steuer berechnet` : undefined}>{p.steuersatz != null ? `${p.steuersatz} %` : "—"}{p.satzOhneSteuer ? <div className="note" style={{ margin: 0, color: "var(--amber)" }}>Shopify: {p.satzOhneSteuer} % ohne Betrag</div> : null}</td>
                  <td className="amount">{formatEur(p.summeCent)}</td>
                </tr>
              ))}
              {b.versand.map((v, i) => (
                <tr key={"v" + i}><td className="amount">1</td><td>{v.titel}</td><td className="mono">Versand</td><td className="amount">{v.steuersatz != null ? `${v.steuersatz} %` : "—"}</td><td className="amount">{formatEur(v.summeCent)}</td></tr>
              ))}
              <tr style={{ fontWeight: 700 }}><td colSpan={4}>Gesamt {b.preiseBrutto ? "(brutto)" : ""}</td><td className="amount">{formatEur(b.summeCent)}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="card table-wrap">
          <h2 style={{ marginTop: 0 }}>Zahlungen</h2>
          {!(b.zahlungen || []).length ? <p className="note">Keine Zahlungen.</p> : (
            <table>
              <thead><tr><th>Datum</th><th>Vorgang</th><th>Zahlart</th><th>Ergebnis</th><th className="amount">Betrag</th></tr></thead>
              <tbody>{b.zahlungen.map((z, i) => (
                <tr key={i}>
                  <td>{deZeit(z.am)}</td>
                  <td>{{ sale: "Zahlung", capture: "Einzug", authorization: "Reservierung", refund: "Erstattung", void: "Storno" }[z.art] || z.art}</td>
                  <td>{z.zahlart || "—"}</td>
                  <td><span className={`pill ${z.status === "success" ? "ok" : z.status === "failure" || z.status === "error" ? "bad" : ""}`}>{{ success: "erfolgreich", failure: "fehlgeschlagen", error: "Fehler", pending: "ausstehend" }[z.status] || z.status}</span></td>
                  <td className="amount">{z.art === "refund" ? "−" : ""}{formatEur(z.betragCent)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          {(b.erstattungen || []).length > 0 && <p className="note">Erstattet: {b.erstattungen.map((r) => `${formatEur(r.summeCent)} am ${de(r.am)}${r.notiz ? ` (${r.notiz})` : ""}`).join(" · ")}</p>}
        </div>

        {(b.tracking || []).length > 0 && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Sendungsverfolgung</h2>
            {b.tracking.map((t, i) => <div key={i}>{t.firma ? `${t.firma}: ` : ""}<span className="mono">{t.nummer || "—"}</span></div>)}
          </div>
        )}

        {(x.protokoll || []).length > 0 && (
          <details className="card">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Was die Automatik mit dieser Bestellung gemacht hat</summary>
            {x.protokoll.map((p, i) => <div key={i} className="note" style={{ margin: "4px 0" }}>{deZeit(p.at)} · {p.regelName || ""}: {p.text}</div>)}
          </details>
        )}
      </>}
    </div>
  );
}
