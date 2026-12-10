// Export für den Steuerberater: alle Daten eines Zeitraums als ZIP mit einer CSV je Bereich
// (plus wahlweise PDFs und DATEV-Buchungsstapel). Für Kunden ohne DATEV-Anschluss und für
// Kanzleien, die lieber Dateien bekommen. Alles läuft lokal in der App; nur Bestellungen und
// Beleg-Dateien werden beim Hub abgefragt.
import { useMemo, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import { bestellungenLaden } from "../lib/kreislauf/automatik.js";
import { belegPdfHolen } from "../lib/kreislauf/belegDatei.js";
import { ARTEN } from "../lib/kreislauf/documents.js";
import {
  zeitraumFuer, deDatum, rechnungenCsv, rechnungsZeilen, bestellungenCsv, zahlungseingaengeCsv, erstattungenCsv,
  ueberweisungenCsv, eingangsrechnungenCsv, belegeCsv, belegeListe, datevErloeseCsv, liesmich,
} from "../lib/steuerexport/export.js";
import { zipBauen } from "../lib/steuerexport/zip.js";

const pad = (n) => String(n).padStart(2, "0");
const heute = new Date();
const vormonat = (() => { const d = new Date(heute.getFullYear(), heute.getMonth() - 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; })();
const vorquartal = (() => { const q = Math.floor(heute.getMonth() / 3); return q === 0 ? `${heute.getFullYear() - 1}-Q4` : `${heute.getFullYear()}-Q${q}`; })();
const sauber = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, "-").trim();

const BEREICHE = [
  ["rechnungen", "Rechnungen, Gutschriften und Stornos", "Mit Netto, MwSt. je Steuersatz, Brutto und Zahlstatus"],
  ["bestellungen", "Bestellungen aus dem Shop", "Nur wenn ein Shop verbunden ist"],
  ["zahlungen", "Zahlungseingänge", "Aus dem eingelesenen Kontoauszug, mit zugeordneter Rechnung"],
  ["erstattungen", "Erstattungen und Stornos aus dem Shop", "Wie die Monats-Mail an den Steuerberater"],
  ["ueberweisungen", "Ausgezahlte Überweisungen", "Alle SEPA-Zahlungen wie im Archiv"],
  ["eingang", "Eingangsrechnungen", "Rechnungen von Lieferanten"],
  ["belege", "Belege", "Liste aller gesammelten Belege"],
];

function herunterladen(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast(`„${name}" heruntergeladen · Ordner „Downloads"`);
}

export default function SteuerberaterExport({ data, session, feed, blobs, inbox, isAdmin, firmenname = "" }) {
  const [art, setArt] = useState("monat");
  const [monat, setMonat] = useState(vormonat);
  const [quartal, setQuartal] = useState(vorquartal);
  const [jahr, setJahr] = useState(String(heute.getFullYear() - (heute.getMonth() === 0 ? 1 : 0)));
  const [von, setVon] = useState(`${vormonat}-01`);
  const [bis, setBis] = useState(new Date(heute.getFullYear(), heute.getMonth(), 0).toISOString().slice(0, 10));
  const [wahl, setWahl] = useState(() => Object.fromEntries(BEREICHE.map(([id]) => [id, true])));
  const [mitPdf, setMitPdf] = useState(true);
  const [mitLohn, setMitLohn] = useState(false);
  const [mitDatev, setMitDatev] = useState(false);
  const [busy, setBusy] = useState("");

  const zeitraum = useMemo(() => {
    if (art === "frei") return von && bis && von <= bis ? { von, bis, name: `${von}_bis_${bis}` } : null;
    return zeitraumFuer(art, art === "monat" ? monat : art === "quartal" ? quartal : jahr);
  }, [art, monat, quartal, jahr, von, bis]);

  const vorschau = useMemo(() => {
    if (!zeitraum) return {};
    return {
      rechnungen: rechnungsZeilen(data.documents || [], zeitraum).length,
      zahlungen: zahlungseingaengeCsv(data.bankStatements || [], data.matches || [], zeitraum).anzahl,
      erstattungen: feed ? erstattungenCsv(feed, zeitraum).anzahl : 0,
      ueberweisungen: ueberweisungenCsv(data.batches || [], zeitraum, { mitLohn }).anzahl,
      eingang: eingangsrechnungenCsv(data.invoices || [], zeitraum).anzahl,
      belege: belegeListe(data.belegeArchive, zeitraum).length,
    };
  }, [data, feed, zeitraum, mitLohn]);

  async function alleBestellungen() {
    const tagDanach = new Date(Date.parse(zeitraum.bis + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
    const filter = `created_at:>=${zeitraum.von} created_at:<${tagDanach}`;
    const liste = [];
    let nach = "";
    for (let seite = 0; seite < 200; seite++) {
      setBusy(`Bestellungen laden … ${liste.length}`);
      const r = await bestellungenLaden(session, { nach, filter });
      liste.push(...(r.bestellungen || []));
      if (!r.weiter) break;
      nach = r.weiter;
    }
    return liste;
  }

  async function exportieren() {
    if (!zeitraum) return toastError("Bitte einen gültigen Zeitraum wählen.");
    setBusy("Export wird erstellt …");
    try {
      const csvs = [], dateien = [], hinweise = [];
      if (wahl.rechnungen) csvs.push(rechnungenCsv(data.documents || [], data.matches || [], data.bankStatements || [], zeitraum));
      if (wahl.bestellungen) {
        if (!session) hinweise.push("Bestellungen: im Demo-Modus nicht verfügbar.");
        else {
          try { csvs.push(bestellungenCsv(await alleBestellungen(), data.documents || [], zeitraum)); }
          catch (e) { hinweise.push(`Bestellungen konnten nicht geladen werden (${e.message || "kein Shop verbunden"}).`); }
        }
      }
      if (wahl.zahlungen) csvs.push(zahlungseingaengeCsv(data.bankStatements || [], data.matches || [], zeitraum));
      if (wahl.erstattungen) {
        if (feed) csvs.push(erstattungenCsv(feed, zeitraum));
        else hinweise.push("Erstattungen aus dem Shop: kein Shop verbunden.");
      }
      if (wahl.ueberweisungen) csvs.push(ueberweisungenCsv(data.batches || [], zeitraum, { mitLohn: isAdmin && mitLohn }));
      if (wahl.eingang) csvs.push(eingangsrechnungenCsv(data.invoices || [], zeitraum));
      if (wahl.belege) csvs.push(belegeCsv(data.belegeArchive, zeitraum));
      if (mitDatev && wahl.rechnungen) csvs.push(datevErloeseCsv(data.documents || [], zeitraum, data.config?.datev || {}));

      if (mitPdf && wahl.rechnungen) {
        const docs = rechnungsZeilen(data.documents || [], zeitraum).map((r) => r.d);
        let i = 0;
        for (const doc of docs) {
          setBusy(`Rechnungs-PDFs … ${++i} von ${docs.length}`);
          try { const r = await belegPdfHolen(doc, { layouts: data.layouts, blobs }); dateien.push({ name: `PDF Rechnungen/${sauber(r.dateiname || `${ARTEN[doc.art]?.label} ${doc.nummer}.pdf`)}`, inhalt: r.bytes }); }
          catch { hinweise.push(`PDF zu ${doc.nummer} fehlt.`); }
        }
      }
      if (mitPdf && wahl.belege && inbox) {
        const liste = belegeListe(data.belegeArchive, zeitraum);
        let i = 0;
        for (const b of liste) {
          setBusy(`Beleg-Dateien … ${++i} von ${liste.length}`);
          for (const f of b.files || []) {
            if (/\.eml$/i.test(f.name)) continue;
            try { dateien.push({ name: `PDF Belege/${deDatum(b.date)} ${sauber(b.subject || b.from).slice(0, 60)} - ${sauber(f.name)}`, inhalt: new Uint8Array(await inbox.fileBytes(b.belegId, f.name)) }); }
            catch { hinweise.push(`Beleg-Datei ${f.name} (${deDatum(b.date)}) konnte nicht geladen werden.`); }
          }
        }
      }
      const text = liesmich({ firma: firmenname, zeitraum, dateien: csvs }) + (hinweise.length ? "\r\nHinweise:\r\n" + hinweise.map((h) => `- ${h}`).join("\r\n") + "\r\n" : "");
      const zip = zipBauen([{ name: "LIESMICH.txt", inhalt: text }, ...csvs.map((c) => ({ name: c.name, inhalt: c.inhalt })), ...dateien]);
      herunterladen(zip, `Steuerberater-Export_${sauber(firmenname) ? sauber(firmenname).replace(/\s+/g, "-") + "_" : ""}${zeitraum.name}.zip`);
      if (hinweise.length) toast(`Fertig, mit ${hinweise.length} Hinweis(en) in LIESMICH.txt.`);
    } catch (e) { toastError("Export fehlgeschlagen: " + (e.message || e)); }
    finally { setBusy(""); }
  }

  const zahl = (id) => (id === "bestellungen" ? null : vorschau[id]);
  return (
    <div>
      <h1>Export für Steuerberater</h1>
      <p className="sub">Alles aus einem Zeitraum in einer ZIP-Datei: eine CSV-Datei je Bereich, die sich in Excel und jedem Buchhaltungsprogramm sauber öffnet. Ideal, wenn deine Kanzlei nicht mit DATEV verbunden ist.</p>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>1. Zeitraum</h3>
        <div className="toolbar" style={{ marginTop: 0 }}>
          <select value={art} onChange={(e) => setArt(e.target.value)}>
            <option value="monat">Monat</option><option value="quartal">Quartal</option><option value="jahr">Jahr</option><option value="frei">Frei wählen</option>
          </select>
          {art === "monat" && <input type="month" value={monat} onChange={(e) => setMonat(e.target.value)} />}
          {art === "quartal" && <select value={quartal} onChange={(e) => setQuartal(e.target.value)}>
            {[0, 1, 2].flatMap((d) => [4, 3, 2, 1].map((q) => `${heute.getFullYear() - d}-Q${q}`)).map((q) => <option key={q} value={q}>{q.replace("-Q", " · Quartal ")}</option>)}
          </select>}
          {art === "jahr" && <select value={jahr} onChange={(e) => setJahr(e.target.value)}>
            {[0, 1, 2, 3].map((d) => String(heute.getFullYear() - d)).map((y) => <option key={y}>{y}</option>)}
          </select>}
          {art === "frei" && <>
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>von <input type="date" value={von} onChange={(e) => setVon(e.target.value)} /></label>
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>bis <input type="date" value={bis} onChange={(e) => setBis(e.target.value)} /></label>
          </>}
          {zeitraum && <span className="note">{deDatum(zeitraum.von)} bis {deDatum(zeitraum.bis)}</span>}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>2. Was soll rein?</h3>
        {BEREICHE.map(([id, titel, text]) => (
          <label key={id} style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "8px 0" }}>
            <input type="checkbox" checked={!!wahl[id]} onChange={(e) => setWahl((w) => ({ ...w, [id]: e.target.checked }))} />
            <span><strong>{titel}</strong>{zahl(id) != null && <span className="pill" style={{ marginLeft: 8 }}>{zahl(id)}</span>}<br /><span className="note">{text}</span></span>
          </label>
        ))}
        <hr />
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "8px 0" }}>
          <input type="checkbox" checked={mitPdf} onChange={(e) => setMitPdf(e.target.checked)} />
          <span><strong>PDFs mitschicken</strong><br /><span className="note">Rechnungs-PDFs und Beleg-Dateien kommen in eigene Ordner in der ZIP.</span></span>
        </label>
        {isAdmin && <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "8px 0" }}>
          <input type="checkbox" checked={mitLohn} onChange={(e) => setMitLohn(e.target.checked)} />
          <span><strong>Lohnzahlungen mit aufnehmen</strong><br /><span className="note">Nur wenn dein Steuerberater auch die Löhne macht.</span></span>
        </label>}
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "8px 0" }}>
          <input type="checkbox" checked={mitDatev} onChange={(e) => setMitDatev(e.target.checked)} />
          <span><strong>Zusätzlich DATEV-Datei für die Kanzlei</strong><br /><span className="note">Arbeitet deine Kanzlei mit DATEV, kann sie die Rechnungen damit direkt einlesen, auch ohne DATEV-Anschluss bei dir. Die Kontonummern (Standard SKR03) bitte mit dem Steuerberater abstimmen.</span></span>
        </label>
      </div>

      <div className="summary-bar">
        <div className="spacer" style={{ flex: 1 }} />
        {busy && <span className="note" style={{ alignSelf: "center" }}>{busy}</span>}
        <button className="btn" onClick={exportieren} disabled={!!busy || !zeitraum || !Object.values(wahl).some(Boolean)}>ZIP herunterladen</button>
      </div>
    </div>
  );
}
