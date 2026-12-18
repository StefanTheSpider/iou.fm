import { useEffect, useMemo, useRef, useState } from "react";
import { formatEur, parseAmount } from "../lib/money.js";
import { toast, toastError } from "../lib/toast.js";
import { ARTEN, berechne, pruefePflichtangaben, festschreiben, aendern, umwandeln, stornieren, faelligAm } from "../lib/kreislauf/documents.js";
import { STEUERFAELLE } from "../lib/kreislauf/tax.js";
import { EINHEITEN } from "../lib/kreislauf/units.js";
import { DEFAULT_SERIES, validateMuster, formatNumber, mitTestSerie } from "../lib/kreislauf/numbers.js";
import { placeholdersFor, validateTemplate, renderTemplate, GRUPPEN } from "../lib/kreislauf/placeholders.js";
import { buildEInvoice, pruefeEInvoice, FORMATE } from "../lib/einvoice/index.js";
import { parseCamtEntries } from "../lib/ebics/camt.js";
import { matchAll, postenAusBelegen, postenAusEingang, statusNachZahlung, AUTO } from "../lib/matching.js";
import { belegPdf, bilderFuerLayout, layoutFuerBeleg, isTauri } from "../lib/kreislauf/pdf.js";
import { pdfDateiname, belegTexte, layoutTexte } from "../lib/kreislauf/pdfModel.js";
import { vzEinstellung, verwendungszweck as vzText, vzPruefen, VZ_PLATZHALTER } from "../lib/kreislauf/verwendungszweck.js";
import { testBetreff, testText, vorlageFuerBeleg } from "../lib/kreislauf/testMail.js";
import TestMailKnopf from "./TestMailKnopf.jsx";
import Designer from "./Designer.jsx";
import Mahnwesen from "./Mahnwesen.jsx";
import DatevOnline from "./DatevOnline.jsx";
import OpenBanking from "./OpenBanking.jsx";
import Automatik from "./Automatik.jsx";
import { istEntwurf, istLeererEntwurf, entwuerfeLoeschen, leereEntwuerfeLoeschen } from "../lib/kreislauf/entwuerfe.js";

// Angebote & Rechnungen: Stammdaten (Firma, Kunden, Artikel, Nummernkreise), Belege mit
// Festschreiben + E-Rechnung, Zahlungsabgleich per Kontoauszug (camt).
// Gestaltung (Designer) und PDF über Typst in der Tauri-App (src-tauri/kreislauf-pdf).

const uid = () => crypto.randomUUID();
const today = () => new Date().toISOString().slice(0, 10);
const de = (iso) => (iso ? iso.split("-").reverse().join(".") : "");
const centsFrom = (v) => parseAmount(String(v ?? "")).cents || 0;
const eurInput = (cents) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");
const kundeName = (k = {}) => k.firma || [k.vorname, k.nachname].filter(Boolean).join(" ") || "—";

function download(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast(`„${filename}" heruntergeladen · Ordner „Downloads"`);
}

// Einrichtungs-Schritte: was muss erledigt sein, bevor man gut Rechnungen schreiben kann?
export function einrichtungsSchritte(data) {
  const f = data.company || {};
  const regeln = (data.automatikRegeln || []).filter((x) => !x.deleted);
  return [
    { id: "firma", titel: "Firma & Steuer", text: "Name, Anschrift, Steuernummer oder USt-IdNr. und ob du Kleinunternehmer bist. Das steht auf jeder Rechnung.", ok: !!(f.name && f.strasse && f.plz && f.ort && (f.ustId || f.steuernummer)) },
    { id: "firma", titel: "Bankverbindung", text: "Welches Konto auf der Rechnung steht, damit Kunden wissen, wohin sie zahlen.", ok: !!f.bankAccountId, knopf: "Konto wählen" },
    { id: "gestaltung", titel: "Rechnungs-Layout", text: "Logo, Briefpapier, Farben, Schrift, Texte und feste PDF-Anhänge.", ok: (data.layouts || []).some((l) => !l.deleted) },
    { id: "automatik", titel: "Wenn-Dann-Regeln (optional)", text: "Shopify-Rechnungen automatisch erstellen und mailen, Mahnungen, Gutschriften.", ok: regeln.length > 0, optional: true },
  ];
}

// Die Unterseiten werden von der App-Navigation (Seitenleiste / Kacheln) gewählt:
// sub = belege | abgleich | mahnwesen | kunden | artikel | firma | gestaltung | automatik | datev.
// gehe(k) springt zu einer anderen Unterseite (die App übersetzt das in ihren Bereich).
// auftrag = { typ: "neu", art, kundeId } | { typ: "oeffnen", id } kommt vom grünen „Neue Rechnung"-Knopf.
export default function Kreislauf({ data, updateData, canPay, userName, onNextNumber, blobs, pruefeKosit, sendeMail, session, sub = "belege", gehe = () => {}, auftrag = null, onAuftragErledigt = () => {} }) {
  return (
    <div>
      {sub === "belege" && <Belege data={data} updateData={updateData} userName={userName} onNextNumber={onNextNumber} blobs={blobs} pruefeKosit={pruefeKosit} sendeMail={sendeMail} session={session} gehe={gehe} auftrag={auftrag} onAuftragErledigt={onAuftragErledigt} />}
      {sub === "automatik" && <Automatik data={data} updateData={updateData} canEdit={canPay} session={session} blobs={blobs} />}
      {sub === "mahnwesen" && <Mahnwesen data={data} updateData={updateData} canEdit={canPay} blobs={blobs} sendeMail={sendeMail} userName={userName} session={session} />}
      {sub === "datev" && <DatevOnline data={data} updateData={updateData} canEdit={canPay} session={session} blobs={blobs} />}
      {sub === "gestaltung" && <Designer data={data} updateData={updateData} blobs={blobs} canEdit={canPay} />}
      {sub === "abgleich" && <Abgleich data={data} updateData={updateData} canPay={canPay} userName={userName} session={session} />}
      {sub === "kunden" && <Kunden data={data} updateData={updateData} />}
      {sub === "artikel" && <Artikel data={data} updateData={updateData} />}
      {sub === "firma" && <Firma data={data} updateData={updateData} canPay={canPay} />}
    </div>
  );
}

// ---------------------------------------------------------------- Firma ---
function Firma({ data, updateData, canPay }) {
  const f = data.company || {};
  const accounts = data.accounts || [];
  const series = mitTestSerie(data.numberSeries);
  const set = (patch) => updateData((d) => ({ ...d, company: { ...(d.company || {}), ...patch, updatedAt: Date.now() } }));
  const setBank = (accId) => {
    const a = accounts.find((x) => x.id === accId);
    set({ bankAccountId: accId, bank: a ? { name: a.bank || "", iban: a.iban, bic: a.bic || "", inhaber: a.name || f.name || "" } : {} });
  };
  const setSerie = (id, patch) => updateData((d) => {
    const cur = mitTestSerie(d.numberSeries);
    return { ...d, numberSeries: cur.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)) };
  });
  const F = (k, label, props = {}) => (
    <label className="field"><span>{label}</span><input value={f[k] || ""} onChange={(e) => set({ [k]: e.target.value })} {...props} /></label>
  );
  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Deine Firma</h2>
        <p className="note">Diese Angaben stehen auf jedem Angebot und jeder Rechnung. Pflichtangaben nach § 14 UStG sind mit * markiert.</p>
        <div className="row">{F("name", "Firmenname *")}{F("geschaeftsfuehrer", "Inhaber / Geschäftsführer")}</div>
        <div className="row">{F("strasse", "Straße und Hausnummer *")}{F("plz", "PLZ *")}{F("ort", "Ort *")}</div>
        <div className="row">{F("telefon", "Telefon (Pflicht für XRechnung)")}{F("email", "E-Mail (Pflicht für XRechnung)")}{F("web", "Internetseite")}</div>
        <div className="row">{F("ustId", "USt-IdNr. *")}{F("steuernummer", "Steuernummer *")}</div>
        <p className="note" style={{ marginTop: 0 }}>* USt-IdNr. oder Steuernummer genügt.</p>
        <div className="row">{F("registergericht", "Registergericht")}{F("hrb", "Handelsregister-Nr.")}{F("ansprechpartner", "Ansprechpartner für Rechnungen")}</div>
        <label className="field" style={{ maxWidth: 420 }}><span>Bankverbindung auf Rechnungen</span>
          <select value={f.bankAccountId || ""} onChange={(e) => setBank(e.target.value)} disabled={!canPay}>
            <option value="">— Konto wählen —</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.label || a.name} · {a.iban}</option>)}
          </select>
        </label>
        {!accounts.length && <p className="note">Lege zuerst unter Stammdaten ein Auftraggeberkonto an.</p>}
        <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10 }}>
          <input type="checkbox" checked={!!f.kleinunternehmer} onChange={(e) => set({ kleinunternehmer: e.target.checked })} />
          <span><strong>Kleinunternehmer (§ 19 UStG)</strong> – auf Rechnungen wird keine Umsatzsteuer ausgewiesen.</span>
        </label>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Nummernkreise</h2>
        <p className="note">Nummern werden beim Festschreiben zentral vergeben – lückenlos und fortlaufend, auch wenn mehrere Geräte oder Mitarbeiter gleichzeitig arbeiten. Platzhalter: {"{YYYY}"} Jahr, {"{YY}"}, {"{MM}"}, {"{DD}"}, {"{Counter:5}"} Zähler mit 5 Stellen.</p>
        {series.map((s) => {
          const errs = validateMuster(s.muster, s.reset);
          return (
            <div key={s.id} className="row" style={{ alignItems: "flex-end" }}>
              {s.zusatz && <label className="field" style={{ maxWidth: 200 }}><span>Name</span><input value={s.name || ""} placeholder="z. B. Reisen" onChange={(e) => setSerie(s.id, { name: e.target.value })} disabled={!canPay} /></label>}
              <label className="field"><span>{s.test ? "Testrechnungen (werden nie versendet)" : s.zusatz ? "Weiterer Rechnungskreis" : ARTEN[s.art]?.label || s.art}{s.id === "rechnung" ? " (auch Storno)" : ""}</span>
                <input value={s.muster} onChange={(e) => setSerie(s.id, { muster: e.target.value })} disabled={!canPay} /></label>
              <label className="field"><span>Neu beginnen</span>
                <select value={s.reset || ""} onChange={(e) => setSerie(s.id, { reset: e.target.value })} disabled={!canPay}>
                  <option value="jaehrlich">jedes Jahr</option><option value="monatlich">jeden Monat</option><option value="">nie</option>
                </select></label>
              <label className="field"><span>Erste Nummer</span>
                <input inputMode="numeric" value={s.start || ""} placeholder="1" onChange={(e) => setSerie(s.id, { start: e.target.value.replace(/\D/g, "") })} disabled={!canPay} /></label>
              <div className="note" style={{ minWidth: 160, margin: "0 0 25px" }}>{errs.length ? <span style={{ color: "var(--red)" }}>{errs[0]}</span> : <>Beispiel: <strong>{formatNumber(s.muster, Number(s.start) || 42, today())}</strong></>}</div>
            </div>
          );
        })}
        {canPay && <button className="btn ghost small" onClick={() => updateData((d) => {
          const cur = d.numberSeries?.length ? d.numberSeries : DEFAULT_SERIES;
          const n = cur.filter((x) => x.zusatz).length + 2;
          return { ...d, numberSeries: [...cur, { id: `rechnung-${Date.now().toString(36)}`, art: "rechnung", zusatz: true, name: `Rechnungen ${n}`, muster: `R${n}-{YYYY}-{Counter:5}`, reset: "jaehrlich", updatedAt: Date.now() }] };
        })}>+ Weiteren Rechnungs-Nummernkreis anlegen</button>}
        {series.some((x) => x.zusatz) && <p className="note">Weitere Nummernkreise wählst du in der Automatik im Schritt „Beleg erstellen“, z. B. eigene Nummern für Reisen und für Tickets. Die Muster müssen sich unterscheiden, damit jede Nummer eindeutig bleibt.</p>}
      </div>
      <VerwendungszweckEinstellung f={f} set={set} canPay={canPay} />
    </>
  );
}

// Verwendungszweck auf Rechnungen: Muster, Kasten unter dem Titel, GiroCode.
function VerwendungszweckEinstellung({ f, set, canPay }) {
  const e = vzEinstellung(f);
  const setVz = (patch) => set({ verwendungszweck: { ...e, ...patch } });
  const bsp = (doc) => vzText({ nummer: "RE-2026-00042", kunde: { nr: "K-1001", firma: "Muster GmbH" }, ...doc }, "de", { verwendungszweck: e });
  const mit = bsp({ ihrZeichen: "1001" }), ohne = bsp({});
  const warn = [...new Set([...vzPruefen(mit), ...vzPruefen(ohne)])];
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Verwendungszweck</h2>
      <p className="note">So steht der Verwendungszweck auf deinen Rechnungen, damit deine Kunden ihn einfach kopieren können. Die <strong>Referenz</strong> ist die Bestellnummer aus deinem angebundenen Shop. Ohne Shop trägst du sie in der Rechnung unter „Ihr Zeichen / Bestellnr.“ ein, oder lässt das Feld leer.</p>
      <label className="field" style={{ maxWidth: 420 }}><span>Aufbau</span>
        <select value={e.modus} onChange={(x) => setVz({ modus: x.target.value })} disabled={!canPay}>
          <option value="auto">Automatisch: Referenz / Rechnungsnummer (ohne Referenz nur die Rechnungsnummer)</option>
          <option value="nummer">Nur die Rechnungsnummer</option>
          <option value="muster">Eigenes Muster</option>
        </select></label>
      {e.modus === "muster" && (
        <label className="field" style={{ maxWidth: 420 }}><span>Muster</span>
          <input value={e.muster} placeholder="{Referenz} / {Rechnungsnummer}" onChange={(x) => setVz({ muster: x.target.value })} disabled={!canPay} />
          <small className="note">Platzhalter: {VZ_PLATZHALTER.map((p) => `{${p}}`).join(" ")}. Leere Teile fallen samt Trennzeichen weg.</small>
        </label>
      )}
      <p className="note">Vorschau mit Referenz: <code>{mit}</code> · ohne Referenz: <code>{ohne}</code></p>
      {warn.map((w) => <p key={w} className="note" style={{ color: "var(--amber)" }}>{w}</p>)}
      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
        <input type="checkbox" checked={e.kasten !== false} onChange={(x) => setVz({ kasten: x.target.checked })} disabled={!canPay} />
        <span>Kasten „Verwendungszweck – bitte genau so angeben“ unter dem Titel zeigen</span>
      </label>
      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
        <input type="checkbox" checked={e.girocode !== false} onChange={(x) => setVz({ girocode: x.target.checked })} disabled={!canPay} />
        <span>QR-Code zum Bezahlen (GiroCode) aufdrucken – Kunden scannen ihn mit ihrer Banking-App, Betrag, IBAN und Verwendungszweck sind dann schon ausgefüllt</span>
      </label>
      <p className="note">Kasten und QR-Code erscheinen nur auf Rechnungen mit offenem Betrag, nicht auf bezahlten Rechnungen und Gutschriften. Den QR-Code gibt es erst mit Rechnungsnummer und nur mit gültiger IBAN in der Bankverbindung. Im Rechnungstext setzt du denselben Text mit dem Platzhalter <code>{"{PaymentReference}"}</code> ein.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Kunden ---
const LEER_KUNDE = { typ: "B2B", anrede: "", titel: "", vorname: "", nachname: "", firma: "", strasse: "", plz: "", ort: "", land: "DE", email: "", eRechnungEmail: "", format: "xrechnung-cii", leitwegId: "", ustId: "", iban: "", zahlungszielTage: 14 };
function Kunden({ data, updateData }) {
  const list = data.customers || [];
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState("");
  const save = () => {
    if (!kundeName(edit) || kundeName(edit) === "—") return toastError("Bitte Firma oder Namen eintragen.");
    const nr = edit.nr || `K-${1000 + list.length + 1}`;
    const rec = { ...edit, nr, id: edit.id || uid(), updatedAt: Date.now() };
    updateData((d) => ({ ...d, customers: [...(d.customers || []).filter((x) => x.id !== rec.id), rec] }));
    setEdit(null); toast("Kunde gespeichert");
  };
  const shown = list.filter((k) => !q || JSON.stringify(k).toLowerCase().includes(q.toLowerCase())).sort((a, b) => kundeName(a).localeCompare(kundeName(b)));
  const K = (k, label, props = {}) => <label className="field"><span>{label}</span><input value={edit[k] ?? ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} {...props} /></label>;
  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0 }}>
        <h2 style={{ margin: 0 }}>Kunden ({list.length})</h2><div className="spacer" />
        <input placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220 }} />
        <button className="btn small" onClick={() => setEdit({ ...LEER_KUNDE })}>+ Kunde</button>
      </div>
      {edit && (
        <div className="card" style={{ background: "var(--raised)" }}>
          <div className="row">
            <label className="field"><span>Art</span><select value={edit.typ} onChange={(e) => setEdit({ ...edit, typ: e.target.value })}>
              <option value="B2B">Firmenkunde</option><option value="B2C">Privatkunde</option><option value="Behoerde">Behörde (Leitweg-ID)</option></select></label>
            {K("firma", "Firma")}{K("nr", "Kundennummer (leer = automatisch)")}
          </div>
          <div className="row">
            <label className="field"><span>Anrede</span><select value={edit.anrede} onChange={(e) => setEdit({ ...edit, anrede: e.target.value })}><option value="">—</option><option>Frau</option><option>Herr</option></select></label>
            {K("titel", "Titel")}{K("vorname", "Vorname")}{K("nachname", "Nachname")}
          </div>
          <div className="row">{K("strasse", "Straße und Hausnummer")}{K("plz", "PLZ")}{K("ort", "Ort")}{K("land", "Land (DE, AT …)")}</div>
          <div className="row">{K("email", "E-Mail")}{K("eRechnungEmail", "E-Mail für E-Rechnungen (falls anders)")}{K("telefon", "Telefon")}</div>
          <div className="row">
            <label className="field"><span>Bevorzugtes Rechnungsformat</span><select value={edit.format} onChange={(e) => setEdit({ ...edit, format: e.target.value })}>
              {Object.entries(FORMATE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            {K("ustId", "USt-IdNr.")}{edit.typ === "Behoerde" && K("leitwegId", "Leitweg-ID *")}
          </div>
          <div className="row">{K("iban", "IBAN des Kunden (hilft beim Zahlungsabgleich)")}{K("zahlungszielTage", "Zahlungsziel (Tage)", { inputMode: "numeric" })}</div>
          <div className="toolbar"><button className="btn" onClick={save}>Speichern</button><button className="btn ghost" onClick={() => setEdit(null)}>Abbrechen</button></div>
        </div>
      )}
      {shown.map((k) => (
        <div key={k.id} className="toolbar" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          <strong>{kundeName(k)}</strong><span className="note">{k.nr} · {k.ort}</span>
          <span className="pill">{k.typ === "B2C" ? "privat" : k.typ === "Behoerde" ? "Behörde" : "Firma"}</span>
          <div className="spacer" /><button className="btn ghost small" onClick={() => setEdit({ ...LEER_KUNDE, ...k })}>Bearbeiten</button>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------- Kunde im Beleg suchen/anlegen ---
// Tippen statt Scrollen: sucht in Name, Firma, Kundennummer, Ort und E-Mail. Gibt es den Kunden
// nicht, legt man ihn direkt hier an (kurzes Formular) – ohne den Beleg zu verlassen.
const kundeText = (k) => [kundeName(k), k.nr, k.ort, k.email].filter(Boolean).join(" ").toLowerCase();
function KundenSuche({ customers, kunde, onPick, onNeu, disabled }) {
  const [q, setQ] = useState("");
  const [offen, setOffen] = useState(false);
  const [aktiv, setAktiv] = useState(0);
  const [neu, setNeu] = useState(null);
  const worte = q.toLowerCase().split(/\s+/).filter(Boolean);
  const treffer = customers.filter((k) => !k.deleted && worte.every((w) => kundeText(k).includes(w)))
    .sort((a, b) => kundeName(a).localeCompare(kundeName(b))).slice(0, 30);
  const waehle = (k) => { onPick(k); setQ(""); setOffen(false); };
  const neuStarten = () => {
    const t = q.trim();
    const teile = t.split(/\s+/);
    const firmaWahrscheinlich = /\b(gmbh|ug|ag|kg|ohg|gbr|e\.?k\.?|ltd|inc|verein|e\.?v\.?)\b/i.test(t) || teile.length !== 2;
    setNeu({ ...LEER_KUNDE, typ: firmaWahrscheinlich ? "B2B" : "B2C", firma: firmaWahrscheinlich ? t : "", vorname: firmaWahrscheinlich ? "" : teile[0] || "", nachname: firmaWahrscheinlich ? "" : teile[1] || "" });
    setOffen(false);
  };
  const neuSpeichern = () => {
    if (!kundeName(neu) || kundeName(neu) === "—") return toastError("Bitte Firma oder Namen eintragen.");
    onNeu(neu); setNeu(null); setQ("");
  };
  const onKey = (e) => {
    const n = treffer.length + (q.trim() ? 1 : 0);
    if (e.key === "ArrowDown") { e.preventDefault(); setOffen(true); setAktiv((a) => Math.min(a + 1, n - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAktiv((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (aktiv < treffer.length) treffer[aktiv] && waehle(treffer[aktiv]); else if (q.trim()) neuStarten(); }
    else if (e.key === "Escape") setOffen(false);
  };
  const N = (k, label, props = {}) => <label className="field"><span>{label}</span><input value={neu[k] ?? ""} onChange={(e) => setNeu({ ...neu, [k]: e.target.value })} {...props} /></label>;

  if (disabled) return <label className="field"><span>Kunde *</span><input value={kunde ? `${kundeName(kunde)}${kunde.nr ? ` (${kunde.nr})` : ""}` : ""} disabled /></label>;
  return (
    <div className="field" style={{ position: "relative" }}>
      <span>Kunde *</span>
      {kunde && !offen && !q ? (
        <div className="toolbar" style={{ margin: 0, gap: 8, flexWrap: "nowrap" }}>
          <input readOnly value={`${kundeName(kunde)}${kunde.nr ? ` (${kunde.nr})` : ""}${kunde.ort ? ` · ${kunde.ort}` : ""}`} onFocus={() => { setOffen(true); setAktiv(0); }} style={{ flex: 1 }} />
          <button type="button" className="btn ghost small" onClick={() => { setOffen(true); setAktiv(0); }}>Ändern</button>
        </div>
      ) : (
        <input autoFocus={!!kunde} value={q} placeholder="Name, Firma, Kundennummer oder E-Mail tippen …"
          onChange={(e) => { setQ(e.target.value); setOffen(true); setAktiv(0); }} onFocus={() => setOffen(true)}
          onBlur={() => setTimeout(() => setOffen(false), 150)} onKeyDown={onKey} />
      )}
      {offen && !neu && (
        <div role="listbox" style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 40, marginTop: 4, background: "var(--raised, #1b1f27)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "0 12px 30px rgba(0,0,0,.35)", maxHeight: "18rem", overflowY: "auto", padding: 4 }}>
          {treffer.map((k, i) => (
            <button type="button" key={k.id} role="option" aria-selected={i === aktiv} onMouseDown={(e) => { e.preventDefault(); waehle(k); }}
              style={{ display: "block", width: "100%", textAlign: "left", background: i === aktiv ? "var(--hover, rgba(255,255,255,.06))" : "transparent", border: 0, borderRadius: 8, padding: "8px 10px", color: "inherit", cursor: "pointer", font: "inherit" }}>
              <strong>{kundeName(k)}</strong> <span className="note" style={{ margin: 0 }}>{[k.nr, k.ort, k.email].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
          {!treffer.length && <div className="note" style={{ padding: "8px 10px", margin: 0 }}>{customers.length ? "Kein Kunde gefunden." : "Noch keine Kunden angelegt."}</div>}
          <button type="button" onMouseDown={(e) => { e.preventDefault(); neuStarten(); }}
            style={{ display: "block", width: "100%", textAlign: "left", background: aktiv === treffer.length ? "var(--hover, rgba(255,255,255,.06))" : "transparent", border: 0, borderTop: "1px solid var(--border)", borderRadius: 8, padding: "9px 10px", color: "var(--accent, #3ddc97)", cursor: "pointer", font: "inherit", fontWeight: 700 }}>
            + {q.trim() ? `„${q.trim()}“ als neuen Kunden anlegen` : "Neuen Kunden anlegen"}
          </button>
        </div>
      )}
      {neu && (
        <div className="card" style={{ background: "var(--raised)", marginTop: 8 }}>
          <strong>Neuer Kunde</strong>
          <div className="row">
            <label className="field"><span>Art</span><select value={neu.typ} onChange={(e) => setNeu({ ...neu, typ: e.target.value })}>
              <option value="B2B">Firmenkunde</option><option value="B2C">Privatkunde</option><option value="Behoerde">Behörde (Leitweg-ID)</option></select></label>
            {neu.typ !== "B2C" && N("firma", "Firma")}
          </div>
          <div className="row">
            <label className="field"><span>Anrede</span><select value={neu.anrede} onChange={(e) => setNeu({ ...neu, anrede: e.target.value })}><option value="">—</option><option>Frau</option><option>Herr</option></select></label>
            {N("vorname", "Vorname")}{N("nachname", "Nachname")}
          </div>
          <div className="row">{N("strasse", "Straße und Hausnummer")}{N("plz", "PLZ")}{N("ort", "Ort")}{N("land", "Land (DE, AT …)")}</div>
          <div className="row">{N("email", "E-Mail")}{neu.typ === "Behoerde" && N("leitwegId", "Leitweg-ID *")}{neu.typ !== "B2C" && N("ustId", "USt-IdNr.")}</div>
          <div className="toolbar" style={{ marginBottom: 0 }}><button type="button" className="btn small" onClick={neuSpeichern}>Kunde anlegen und übernehmen</button><button type="button" className="btn ghost small" onClick={() => setNeu(null)}>Abbrechen</button></div>
          <p className="note" style={{ marginBottom: 0 }}>Der Kunde wird auch unter „Kunden“ gespeichert. Weitere Angaben (Zahlungsziel, Rechnungsformat, IBAN) kannst du dort später ergänzen.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Artikel ---
function Artikel({ data, updateData }) {
  const list = data.articles || [];
  const [edit, setEdit] = useState(null);
  const save = () => {
    if (!edit.bezeichnung?.trim()) return toastError("Bitte eine Bezeichnung eintragen.");
    const rec = { ...edit, id: edit.id || uid(), preisCent: centsFrom(edit.preis), updatedAt: Date.now() };
    delete rec.preis;
    updateData((d) => ({ ...d, articles: [...(d.articles || []).filter((x) => x.id !== rec.id), rec] }));
    setEdit(null); toast("Leistung gespeichert");
  };
  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0 }}><h2 style={{ margin: 0 }}>Leistungen & Artikel ({list.length})</h2><div className="spacer" />
        <button className="btn small" onClick={() => setEdit({ einheit: "H87", steuerfall: "S19", preis: "" })}>+ Leistung</button></div>
      {edit && (
        <div className="card" style={{ background: "var(--raised)" }}>
          <div className="row">
            <label className="field"><span>Art.-Nr.</span><input value={edit.nr || ""} onChange={(e) => setEdit({ ...edit, nr: e.target.value })} /></label>
            <label className="field" style={{ flex: 3 }}><span>Bezeichnung</span><input value={edit.bezeichnung || ""} onChange={(e) => setEdit({ ...edit, bezeichnung: e.target.value })} /></label>
          </div>
          <label className="field"><span>Langtext</span><textarea rows={2} value={edit.langtext || ""} onChange={(e) => setEdit({ ...edit, langtext: e.target.value })} /></label>
          <div className="row">
            <label className="field"><span>Einheit</span><select value={edit.einheit} onChange={(e) => setEdit({ ...edit, einheit: e.target.value })}>{Object.entries(EINHEITEN).map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select></label>
            <label className="field"><span>Preis netto (€)</span><input inputMode="decimal" value={edit.preis ?? eurInput(edit.preisCent)} onChange={(e) => setEdit({ ...edit, preis: e.target.value })} /></label>
            <label className="field"><span>Steuer</span><select value={edit.steuerfall} onChange={(e) => setEdit({ ...edit, steuerfall: e.target.value })}>{Object.entries(STEUERFAELLE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!edit.istLohn} onChange={(e) => setEdit({ ...edit, istLohn: e.target.checked })} /><span>Arbeitslohn (zählt zum § 35a-Anteil für Privatkunden)</span></label>
          <div className="toolbar"><button className="btn" onClick={save}>Speichern</button><button className="btn ghost" onClick={() => setEdit(null)}>Abbrechen</button></div>
        </div>
      )}
      {list.slice().sort((a, b) => String(a.bezeichnung).localeCompare(String(b.bezeichnung))).map((a) => (
        <div key={a.id} className="toolbar" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          <strong>{a.bezeichnung}</strong><span className="note">{a.nr} · {EINHEITEN[a.einheit] || a.einheit}</span><div className="spacer" />
          <span>{formatEur(a.preisCent)}</span>
          <button className="btn ghost small" onClick={() => setEdit({ ...a, preis: eurInput(a.preisCent) })}>Bearbeiten</button>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Belege ---
function neuerBeleg(art, data) {
  // Texte aus dem Standard-Layout dieser Belegart übernehmen, sonst die eingebauten Standardtexte.
  const lt = layoutTexte(layoutFuerBeleg({ art }, data.layouts), art, "de");
  const vorlage = (k, std) => (lt[k] != null ? lt[k] : std);
  return { id: uid(), art, status: "entwurf", nummer: "", datum: today(), leistungVon: today(), leistungBis: "", kundeId: "", kunde: null,
    positionen: [], rabattProzent: "", zahlungszielTage: 14, skonto: { tage: "", prozent: "" }, bezug: "",
    texte: { vor: vorlage("vor", art === "angebot" ? "{CustomerSalutationFormal},\nvielen Dank für Ihre Anfrage. Gerne bieten wir Ihnen an:" : "{CustomerSalutationFormal},\nfür unsere Leistungen erlauben wir uns zu berechnen:"), nach: vorlage("nach", art === "angebot" ? "Dieses Angebot gilt bis {DocumentDate+30d}." : "Bitte überweisen Sie {AmountOpen} bis {DueDate} auf {CompanyIban}.") },
    firma: data.company || {}, createdAt: Date.now(), updatedAt: Date.now() };
}

function Belege({ data, updateData, userName, onNextNumber, blobs, pruefeKosit, sendeMail, session, gehe, auftrag, onAuftragErledigt }) {
  const docs = data.documents || [];
  const [editId, setEditId] = useState(null);
  const [filter, setFilter] = useState("alle");
  const [auswahl, setAuswahl] = useState([]);       // markierte Entwürfe
  const [frage, setFrage] = useState(null);         // Lösch-Bestätigung: Liste von IDs
  const saveDoc = (doc) => updateData((d) => ({ ...d, documents: [...(d.documents || []).filter((x) => x.id !== doc.id), { ...doc, updatedAt: Date.now() }] }));
  const loeschen = (ids) => { updateData((d) => entwuerfeLoeschen(d, ids)); setAuswahl((a) => a.filter((x) => !ids.includes(x))); setFrage(null); toast(ids.length === 1 ? "Entwurf gelöscht" : `${ids.length} Entwürfe gelöscht`); };
  // Leere Entwürfe nicht liegen lassen: beim Verlassen des Editors (Zurück, anderer Bereich, neuer Beleg) verwerfen.
  const offenRef = useRef(null);
  const verwerfeWennLeer = (id) => { if (id) updateData((d) => leereEntwuerfeLoeschen(d, [id])); };
  useEffect(() => { const vorher = offenRef.current; offenRef.current = editId; if (vorher && vorher !== editId) verwerfeWennLeer(vorher); }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => verwerfeWennLeer(offenRef.current), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Auftrag vom grünen Knopf / von der Startseite genau einmal ausführen.
  const erledigtRef = useRef(null);
  useEffect(() => {
    if (!auftrag || erledigtRef.current === auftrag.key) return;
    erledigtRef.current = auftrag.key;
    if (auftrag.typ === "oeffnen") setEditId(auftrag.id);
    else {
      const d = neuerBeleg(auftrag.art || "rechnung", data);
      const k = auftrag.kundeId && (data.customers || []).find((c) => c.id === auftrag.kundeId);
      if (k) Object.assign(d, { kundeId: k.id, kunde: k, zahlungszielTage: k.zahlungszielTage ?? d.zahlungszielTage });
      saveDoc(d); setEditId(d.id);
    }
    onAuftragErledigt?.();
  }, [auftrag]); // eslint-disable-line react-hooks/exhaustive-deps
  const editing = docs.find((d) => d.id === editId);
  if (editing) return <Editor doc={editing} data={data} saveDoc={saveDoc} onClose={() => setEditId(null)} onDelete={() => { const id = editing.id; offenRef.current = null; setEditId(null); loeschen([id]); }} userName={userName} onNextNumber={onNextNumber} openDoc={setEditId} blobs={blobs} pruefeKosit={pruefeKosit} sendeMail={sendeMail} session={session} updateData={updateData} gehe={gehe} />;
  const create = (art) => { const d = neuerBeleg(art, data); saveDoc(d); setEditId(d.id); };
  const shown = docs.filter((d) => !d.deleted).filter((d) => (filter === "test" ? d.test : !d.test)).filter((d) => filter === "alle" || filter === "test" || (filter === "offen" ? ["festgeschrieben", "versendet", "teilbezahlt"].includes(d.status) && ARTEN[d.art]?.istRechnung : d.art === filter))
    .sort((a, b) => String(b.datum).localeCompare(String(a.datum)) || (b.createdAt || 0) - (a.createdAt || 0));
  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Rechnungen &amp; Angebote</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ maxWidth: 200 }}>
          <option value="alle">Alle</option><option value="angebot">Angebote</option><option value="rechnung">Rechnungen</option><option value="offen">Offene Posten</option><option value="storno">Stornos</option>{docs.some((d) => d.test && !d.deleted) && <option value="test">Testrechnungen</option>}</select>
        <div className="spacer" />
        <button className="btn ghost small" onClick={() => create("angebot")}>+ Angebot</button>
        <button className="btn ghost small" onClick={() => create("rechnung")}>+ Rechnung</button>
      </div>
      {!data.company?.name && <p className="note" style={{ color: "var(--amber)" }}>Deine Firmendaten fehlen noch, ohne sie kann keine Rechnung festgeschrieben werden. {gehe && <button className="btn ghost small" onClick={() => gehe("firma")}>Firmendaten eintragen →</button>}</p>}
      {(() => {
        const leere = docs.filter(istLeererEntwurf);
        const ids = frage || [];
        if (frage) return (
          <div className="confirm-bar">
            <span>{ids.length === 1 ? "Diesen Entwurf" : `${ids.length} Entwürfe`} wirklich löschen? Das geht nicht rückgängig.</span>
            <div className="spacer" />
            <button className="btn ghost small" onClick={() => setFrage(null)}>Abbrechen</button>
            <button className="btn small danger-solid" onClick={() => loeschen(ids)}>Löschen</button>
          </div>
        );
        if (auswahl.length) return (
          <div className="confirm-bar">
            <span>{auswahl.length} {auswahl.length === 1 ? "Entwurf" : "Entwürfe"} markiert</span>
            <div className="spacer" />
            <button className="btn ghost small" onClick={() => setAuswahl([])}>Auswahl aufheben</button>
            <button className="btn small danger-solid" onClick={() => setFrage(auswahl)}>Markierte löschen</button>
          </div>
        );
        if (leere.length) return (
          <p className="note">{leere.length === 1 ? "1 leerer Entwurf" : `${leere.length} leere Entwürfe`} ohne Kunde und Positionen. <button className="btn ghost small" onClick={() => setFrage(leere.map((d) => d.id))}>Leere Entwürfe löschen</button></p>
        );
        return null;
      })()}
      {!shown.length && <p className="note">Noch keine Belege.</p>}
      {shown.map((d) => {
        const s = d.summen || berechne(d);
        const entwurf = istEntwurf(d);
        return (
          <div key={d.id} className="toolbar beleg-zeile" style={{ borderTop: "1px solid var(--border)", paddingTop: 8, cursor: "pointer" }} onClick={() => setEditId(d.id)}>
            {entwurf
              ? <input type="checkbox" aria-label="Entwurf markieren" checked={auswahl.includes(d.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setAuswahl((a) => e.target.checked ? [...a, d.id] : a.filter((x) => x !== d.id))} />
              : <span className="beleg-platz" />}
            <span className="pill">{d.test ? "Testrechnung" : ARTEN[d.art]?.label}</span>
            {d.test && <span className="pill warn" title="Testrechnung: wird nie versendet, nicht gemahnt, nicht an DATEV gegeben">Test</span>}
            <strong>{d.nummer || "Entwurf"}</strong>
            <span>{kundeName(d.kunde || {})}</span><span className="note">{de(d.datum)}</span>
            <div className="spacer" />
            <span className="refund-amount ok">{formatEur(s.bruttoCent)}</span>
            <span className={`pill ${d.status === "bezahlt" || d.status === "angenommen" ? "ok" : d.status === "entwurf" ? "" : d.status === "storniert" || d.status === "abgelehnt" ? "bad" : "warn"}`}>{d.status}</span>
            {entwurf && <button className="btn danger small" title="Entwurf löschen" aria-label="Entwurf löschen" onClick={(e) => { e.stopPropagation(); setFrage([d.id]); }}>Löschen</button>}
          </div>
        );
      })}
    </div>
  );
}

// Platzhalter-Knopf: fügt an der Cursorposition ein.
function PlatzhalterFeld({ label, value, onChange, disabled, ctx }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const v = validateTemplate(value || "", "dokument");
  const insert = (name) => {
    const el = ref.current; const pos = el ? el.selectionStart : (value || "").length;
    const next = (value || "").slice(0, pos) + `{${name}}` + (value || "").slice(el ? el.selectionEnd : pos);
    onChange(next); setOpen(false);
    setTimeout(() => { if (el) { el.focus(); const c = pos + name.length + 2; el.setSelectionRange(c, c); } }, 0);
  };
  return (
    <div className="field" style={{ position: "relative" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>{label}
        {!disabled && <button type="button" className="btn ghost small" onClick={() => setOpen(!open)}>{"{ } Platzhalter"}</button>}</span>
      <textarea ref={ref} rows={3} value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
      {open && (
        <div className="card" style={{ position: "absolute", zIndex: 20, right: 0, top: 34, maxHeight: 320, overflow: "auto", width: 360, boxShadow: "var(--shadow)" }}>
          {GRUPPEN.filter((g) => g !== "Nummernkreis").map((g) => (
            <div key={g}><div className="note" style={{ fontWeight: 700, margin: "6px 0 2px" }}>{g}</div>
              {placeholdersFor("dokument").filter((p) => p.gruppe === g).map((p) => (
                <button key={p.name} type="button" className="btn ghost small" style={{ margin: 2 }} title={`${p.beschreibung} – z. B. ${p.beispiel}`} onClick={() => insert(g === "Bedingungen" ? `wenn ${p.name}}…{/wenn` : p.name)}>{p.name}</button>
              ))}</div>
          ))}
        </div>
      )}
      {!v.ok && <div className="note" style={{ color: "var(--red)" }}>{v.errors.map((e) => `Zeile ${e.zeile}: ${e.message}`).join(" · ")}</div>}
      {v.ok && value && ctx && <div className="note" style={{ whiteSpace: "pre-wrap" }}>Vorschau: {renderTemplate(value, ctx)}</div>}
    </div>
  );
}

function Editor({ doc, data, saveDoc, onClose, onDelete, onNextNumber, openDoc, blobs, pruefeKosit, sendeMail, session, updateData, gehe }) {
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [kosit, setKosit] = useState(null);
  const [d, setD] = useState(doc);
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState(doc.kunde?.format && doc.kunde.format !== "pdf" ? doc.kunde.format : "zugferd-en16931");
  // Solange der Editor offen ist: schwebenden „Neue Rechnung"-Knopf und Taste N ausblenden.
  useEffect(() => { document.body.classList.add("editing"); return () => document.body.classList.remove("editing"); }, []);
  const locked = !!d.lockedAt;
  const customers = data.customers || [], articles = data.articles || [];
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const setPos = (id, patch) => setD((x) => ({ ...x, positionen: x.positionen.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const delPos = (id) => setD((x) => ({ ...x, positionen: x.positionen.filter((p) => p.id !== id) }));
  const addPos = (a) => setD((x) => ({ ...x, positionen: [...x.positionen, a
    ? { id: uid(), artikelNr: a.nr || "", bezeichnung: a.bezeichnung, langtext: a.langtext || "", menge: 1, einheit: a.einheit, einzelpreisCent: a.preisCent, steuerfall: data.company?.kleinunternehmer ? "KU" : a.steuerfall, istLohn: !!a.istLohn }
    : { id: uid(), bezeichnung: "", menge: 1, einheit: "H87", einzelpreisCent: 0, steuerfall: data.company?.kleinunternehmer ? "KU" : "S19" }] }));
  const addTitel = () => setD((x) => ({ ...x, positionen: [...x.positionen, { id: uid(), typ: "titel", bezeichnung: "" }] }));
  const pickKunde = (id) => { const k = customers.find((c) => c.id === id); set({ kundeId: id, kunde: k || null, zahlungszielTage: k?.zahlungszielTage ?? d.zahlungszielTage }); if (k?.format) setFormat(k.format); };
  const work = locked ? d : { ...d, firma: data.company || {} };
  const s = berechne(work);
  const ctx = { doc: work, firma: work.firma, kunde: work.kunde || {}, heute: today() };
  const check = pruefePflichtangaben({ ...work, nummer: work.nummer || "(wird vergeben)" });
  const series = data.numberSeries?.length ? data.numberSeries : DEFAULT_SERIES;

  const save = () => { saveDoc(work); toast("Gespeichert"); };
  async function lock() {
    if (!check.ok) return toastError("Bitte zuerst die markierten Pflichtangaben ergänzen.");
    for (const t of [work.texte?.vor, work.texte?.nach]) { const v = validateTemplate(t || ""); if (!v.ok) return toastError("Platzhalter-Fehler: " + v.errors[0].message); }
    if (!window.confirm("Beleg festschreiben? Danach ist er unveränderbar (nur noch Storno möglich).")) return;
    setBusy(true);
    try {
      const nummer = await onNextNumber(work, series);
      const fixed = festschreiben({ ...work, texteGerendert: belegTexte({ ...work, nummer }, layoutFuerBeleg(work, data.layouts), { ...ctx, doc: { ...work, nummer } }) }, { nummer });
      saveDoc(fixed); setD(fixed); toast(`Festgeschrieben als ${nummer}`);
    } catch (e) { toastError(e.message); } finally { setBusy(false); }
  }
  function exportE() {
    try {
      const r = buildEInvoice(d, format);
      download(r.xml, `${d.nummer}_${format}.xml`, "application/xml");
      if (r.warnings.length) toast(r.warnings.join(" "), "warn");
    } catch (e) { toastError(e.message); }
  }
  // PDF: festgeschriebene Belege werden einmal erzeugt und verschlüsselt archiviert (blobs.pdf
  // bzw. blobs.pdfZugferd); jeder weitere Download liefert genau diese Datei (GoBD).
  async function pdfBytes(mitXml) {
    const key = mitXml ? "pdfZugferd" : "pdf";
    if (locked && d.blobs?.[key] && blobs) return blobs.get(d.blobs[key]);
    const layout = layoutFuerBeleg(work, data.layouts);
    const bilder = await bilderFuerLayout(layout, blobs?.get);
    const xml = mitXml ? buildEInvoice(d, "zugferd-en16931").xml : undefined;
    const quelle = locked ? d : { ...work, titel: `Entwurf – ${ARTEN[work.art]?.label || "Beleg"}` };
    const bytes = await belegPdf(quelle, { layout, bilder, xml, heute: today() });
    if (locked && blobs) {
      const ref = await blobs.put(bytes, { mime: "application/pdf", name: pdfDateiname(d) });
      const n = aendern(d, { blobs: { ...(d.blobs || {}), [key]: ref } });
      saveDoc(n); setD(n);
    }
    return bytes;
  }
  async function pdfErzeugen(mitXml) {
    setBusy(true);
    try { download(await pdfBytes(mitXml), (mitXml ? "ZUGFeRD " : "") + pdfDateiname(d), "application/pdf"); }
    catch (e) { toastError("PDF konnte nicht erstellt werden: " + (e?.message || e)); } finally { setBusy(false); }
  }
  // Test-E-Mail: genau die E-Mail, die der Kunde bekäme (Vorlage + PDF), aber nur an die eigene
  // Adresse. Ändert keinen Status und verbraucht keine Nummer.
  async function testMailSenden(an) {
    for (const t of [work.texte?.vor, work.texte?.nach]) { const v = validateTemplate(t || ""); if (!v.ok) throw new Error("Platzhalter-Fehler: " + v.errors[0].message); }
    setBusy(true);
    try {
      const mitXml = !!zCheck?.ok;
      const bytes = await pdfBytes(mitXml);
      const v = vorlageFuerBeleg(data, d.art);
      const mctx = { ...ctx, doc: locked ? d : { ...work, nummer: work.nummer || "ENTWURF" } };
      const kunde = d.kunde?.eRechnungEmail || d.kunde?.email || "";
      return await sendeMail({ to: an, replyTo: data.company?.email, subject: testBetreff(renderTemplate(v.betreff, mctx)), text: testText(renderTemplate(v.text, mctx), kunde),
        attachments: [{ filename: (mitXml ? "ZUGFeRD " : "") + pdfDateiname(d), bytes }], art: "test" });
    } finally { setBusy(false); }
  }
  async function offiziellPruefen() {
    setBusy(true); setKosit(null);
    try { setKosit(await pruefeKosit(buildEInvoice(d, format).xml)); } catch (e) { toastError(e.message); } finally { setBusy(false); }
  }
  const statusSetzen = (status) => { try { const n = aendern(d, { status }); saveDoc(n); setD(n); } catch (e) { toastError(e.message); } };
  const convert = (art) => { const n = umwandeln({ ...d, firma: data.company || {} }, art); saveDoc(n); openDoc(n.id); toast(`${ARTEN[art].label} angelegt`); };
  const storno = () => {
    if (!window.confirm(`Rechnung ${d.nummer} stornieren? Es wird eine Stornorechnung angelegt.`)) return;
    try { const n = stornieren(d); saveDoc(n); const o = aendern(d, { status: "storniert" }); saveDoc(o); openDoc(n.id); } catch (e) { toastError(e.message); }
  };
  const eCheck = locked && ARTEN[d.art]?.istRechnung ? pruefeEInvoice(d, format) : null;
  const zCheck = locked && ARTEN[d.art]?.istRechnung ? (format === "zugferd-en16931" ? eCheck : pruefeEInvoice(d, "zugferd-en16931")) : null;

  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
        <button className="btn ghost small" onClick={() => { if (!locked) saveDoc(work); onClose(); }}>← Zurück</button>
        <h2 style={{ margin: 0 }}>{d.test ? "Testrechnung" : ARTEN[d.art]?.label} {d.nummer || "(Entwurf)"}</h2>
        <span className="pill">{d.status}</span><div className="spacer" />
        {!locked && onDelete && (loeschFrage
          ? <><span className="note" style={{ margin: 0 }}>Entwurf wirklich löschen?</span><button className="btn ghost small" onClick={() => setLoeschFrage(false)}>Nein</button><button className="btn small danger-solid" onClick={onDelete}>Ja, löschen</button></>
          : <button className="btn danger small" onClick={() => setLoeschFrage(true)}>Entwurf löschen</button>)}
        {!locked && <button className="btn ghost small" onClick={save}>Speichern</button>}
        {!locked && <button className="btn small" disabled={busy} onClick={lock}>{busy ? "…" : "Festschreiben"}</button>}
        {isTauri() && (zCheck?.ok
          ? <button className="btn small" disabled={busy} onClick={() => pdfErzeugen(true)} title="PDF mit eingebetteter E-Rechnung (ZUGFeRD / Factur-X)">E-Rechnung (PDF)</button>
          : <button className="btn ghost small" disabled={busy} onClick={() => pdfErzeugen(false)} title={zCheck && !zCheck.ok ? "Keine E-Rechnung möglich, siehe Hinweise unten" : undefined}>{locked ? "PDF" : "PDF-Entwurf"}</button>)}
        {isTauri() && sendeMail && <TestMailKnopf data={data} updateData={updateData} session={session} onSenden={testMailSenden} disabled={busy} label="Test-E-Mail" title="Schickt die E-Mail mit PDF, so wie der Kunde sie bekäme, an eine Test-Adresse deiner Wahl." />}
        {locked && d.art === "angebot" && d.status !== "angenommen" && <button className="btn ghost small" onClick={() => statusSetzen("angenommen")}>Angenommen</button>}
        {locked && d.art === "angebot" && d.status === "festgeschrieben" && <button className="btn ghost small" onClick={() => statusSetzen("abgelehnt")}>Abgelehnt</button>}
        {locked && d.art === "angebot" && <button className="btn small" onClick={() => convert("rechnung")}>In Rechnung umwandeln</button>}
        {locked && d.art === "rechnung" && !d.test && d.status !== "storniert" && <button className="btn danger small" onClick={storno}>Stornieren</button>}
      </div>
      {d.test && <p className="note" style={{ color: "var(--amber)" }}>Testrechnung aus dem eigenen Nummernkreis TEST. Sie wird nie an den Kunden versendet, nicht gemahnt, nicht im Zahlungsabgleich gezählt und nicht an DATEV gegeben.</p>}
      <div className="row">
        <KundenSuche customers={customers} kunde={d.kunde} disabled={locked}
          onPick={(k) => pickKunde(k.id)}
          onNeu={(k) => {
            const rec = { ...k, nr: k.nr || `K-${1000 + customers.length + 1}`, id: uid(), updatedAt: Date.now() };
            updateData((dd) => ({ ...dd, customers: [...(dd.customers || []), rec] }), true);
            set({ kundeId: rec.id, kunde: rec, zahlungszielTage: rec.zahlungszielTage ?? d.zahlungszielTage });
            toast(`Kunde „${kundeName(rec)}“ angelegt`);
          }} />
        <label className="field"><span>Datum</span><input type="date" value={d.datum} onChange={(e) => set({ datum: e.target.value })} disabled={locked} /></label>
        <label className="field"><span>Leistung von *</span><input type="date" value={d.leistungVon || ""} onChange={(e) => set({ leistungVon: e.target.value })} disabled={locked} /></label>
        <label className="field"><span>bis (optional)</span><input type="date" value={d.leistungBis || ""} onChange={(e) => set({ leistungBis: e.target.value })} disabled={locked} /></label>
      </div>
      <div className="row row-dicht">
        <label className="field"><span>Bezug / Bauvorhaben</span><input value={d.bezug || ""} onChange={(e) => set({ bezug: e.target.value })} disabled={locked} /></label>
        {!d.bestellung?.nummer && <label className="field"><span>Ihr Zeichen / Bestellnr. (für den Verwendungszweck)</span><input value={d.ihrZeichen || ""} placeholder="z. B. Bestellnummer des Kunden" onChange={(e) => set({ ihrZeichen: e.target.value })} disabled={locked} /></label>}
        {(data.layouts || []).filter((l) => !l.deleted).length > 1 && <label className="field"><span>Layout</span><select value={d.layoutId || layoutFuerBeleg(d, data.layouts).id || ""} disabled={locked} onChange={(e) => {
          // Das Layout bringt seine Texte mit. Eigene Texte des Belegs werden ersetzt, wenn das Layout welche hat.
          const lay = (data.layouts || []).find((l) => l.id === e.target.value) || layoutFuerBeleg({ ...d, layoutId: "" }, data.layouts);
          const lt = layoutTexte(lay, d.art, d.sprache === "en" ? "en" : "de");
          set({ layoutId: e.target.value, texte: { vor: lt.vor ?? d.texte?.vor ?? "", nach: lt.nach ?? d.texte?.nach ?? "" } });
        }}>{(data.layouts || []).filter((l) => !l.deleted).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
        <label className="field"><span>Zahlungsziel (Tage)</span><input inputMode="numeric" value={d.zahlungszielTage ?? ""} onChange={(e) => set({ zahlungszielTage: e.target.value.replace(/\D/g, "") })} disabled={locked} /></label>
        <label className="field"><span>Skonto %</span><input inputMode="decimal" value={d.skonto?.prozent ?? ""} onChange={(e) => set({ skonto: { ...(d.skonto || {}), prozent: e.target.value } })} disabled={locked} /></label>
        <label className="field"><span>Skonto-Tage</span><input inputMode="numeric" value={d.skonto?.tage ?? ""} onChange={(e) => set({ skonto: { ...(d.skonto || {}), tage: e.target.value.replace(/\D/g, "") } })} disabled={locked} /></label>
        <label className="field"><span>Rabatt % (ganzer Beleg)</span><input inputMode="decimal" value={d.rabattProzent ?? ""} onChange={(e) => set({ rabattProzent: e.target.value })} disabled={locked} /></label>
      </div>
      {d.kunde?.typ === "B2C" && <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!d.grundstuecksleistung} onChange={(e) => set({ grundstuecksleistung: e.target.checked })} disabled={locked} /><span>Leistung an einem Grundstück (Aufbewahrungshinweis für Privatkunden wird gedruckt)</span></label>}

      <PlatzhalterFeld label="Text vor den Positionen" value={d.texte?.vor} onChange={(v) => set({ texte: { ...(d.texte || {}), vor: v } })} disabled={locked} ctx={ctx} />

      <h3>Positionen</h3>
      <div style={{ overflowX: "auto" }}>
        <table className="table pos-tabelle" style={{ width: "100%" }}>
          <thead><tr><th>Bezeichnung</th><th>Menge</th><th>Einheit</th><th>Einzelpreis €</th><th>Rabatt %</th><th>Steuer</th><th>Lohn</th><th style={{ textAlign: "right" }}>Gesamt</th><th /></tr></thead>
          <tbody>
            {s.positionen.map((p) => (p.typ === "titel"
              ? <tr key={p.id} className="pos-titel"><td colSpan={8}><input placeholder="Titel, z. B. Material" value={p.bezeichnung} onChange={(e) => setPos(p.id, { bezeichnung: e.target.value })} disabled={locked} style={{ fontWeight: 700 }} /></td><td>{!locked && <button className="btn danger small" onClick={() => delPos(p.id)}>✕</button>}</td></tr>
              : <tr key={p.id}>
                  <td data-label="Bezeichnung"><input value={p.bezeichnung} onChange={(e) => setPos(p.id, { bezeichnung: e.target.value })} disabled={locked} />
                    {d.art === "angebot" && !locked && <label className="note"><input type="checkbox" checked={!!p.alternativ} onChange={(e) => setPos(p.id, { alternativ: e.target.checked })} /> Alternativ <input type="checkbox" checked={!!p.bedarf} onChange={(e) => setPos(p.id, { bedarf: e.target.checked })} /> Bedarf</label>}</td>
                  <td data-label="Menge"><input inputMode="decimal" style={{ width: 70 }} value={String(p.menge).replace(".", ",")} onChange={(e) => setPos(p.id, { menge: e.target.value.replace(",", ".") })} disabled={locked} /></td>
                  <td data-label="Einheit"><select value={p.einheit} onChange={(e) => setPos(p.id, { einheit: e.target.value })} disabled={locked}>{Object.entries(EINHEITEN).map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select></td>
                  <td data-label="Einzelpreis €"><input inputMode="decimal" style={{ width: 90 }} defaultValue={eurInput(p.einzelpreisCent)} onBlur={(e) => setPos(p.id, { einzelpreisCent: centsFrom(e.target.value) })} disabled={locked} /></td>
                  <td data-label="Rabatt %"><input inputMode="decimal" style={{ width: 50 }} value={p.rabattProzent || ""} onChange={(e) => setPos(p.id, { rabattProzent: e.target.value })} disabled={locked} /></td>
                  <td data-label="Steuer"><select value={p.steuerfall || "S19"} onChange={(e) => setPos(p.id, { steuerfall: e.target.value })} disabled={locked}>{Object.entries(STEUERFAELLE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></td>
                  <td data-label="Lohn"><input type="checkbox" checked={!!p.istLohn} onChange={(e) => setPos(p.id, { istLohn: e.target.checked })} disabled={locked} /></td>
                  <td data-label="Gesamt" style={{ textAlign: "right" }}>{p.alternativ || p.bedarf ? <span className="note">(nicht in Summe)</span> : formatEur(p.nettoCent)}</td>
                  <td>{!locked && <button className="btn danger small" onClick={() => delPos(p.id)}>✕</button>}</td>
                </tr>))}
          </tbody>
        </table>
      </div>
      {!locked && (
        <div className="toolbar">
          <button className="btn ghost small" onClick={() => addPos(null)}>+ Freie Position</button>
          <button className="btn ghost small" onClick={addTitel}>+ Titel</button>
          {articles.length > 0 && <select value="" onChange={(e) => { const a = articles.find((x) => x.id === e.target.value); if (a) addPos(a); }} style={{ maxWidth: 260 }}>
            <option value="">+ Leistung aus Liste …</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.bezeichnung} · {formatEur(a.preisCent)}</option>)}</select>}
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <table className="summen-tabelle" style={{ minWidth: 300 }}><tbody>
          <tr><td>Summe Positionen</td><td style={{ textAlign: "right" }}>{formatEur(s.summePositionenCent)}</td></tr>
          {s.rabattCent !== 0 && <tr><td>Rabatt</td><td style={{ textAlign: "right" }}>−{formatEur(s.rabattCent)}</td></tr>}
          <tr><td>Netto</td><td style={{ textAlign: "right" }}>{formatEur(s.nettoCent)}</td></tr>
          {s.steuern.map((t) => <tr key={t.code + t.rate}><td>USt {t.rate} %{t.code !== "S" ? ` (${t.code})` : ""}</td><td style={{ textAlign: "right" }}>{formatEur(t.steuerCent)}</td></tr>)}
          <tr><td><strong>Gesamt</strong></td><td style={{ textAlign: "right" }}><strong>{formatEur(s.bruttoCent)}</strong></td></tr>
          {s.lohnanteil35aCent > 0 && d.kunde?.typ === "B2C" && <tr><td className="note">davon Lohnkosten § 35a</td><td className="note" style={{ textAlign: "right" }}>{formatEur(s.lohnanteil35aCent)}</td></tr>}
          {d.zahlungszielTage !== "" && <tr><td className="note">fällig am</td><td className="note" style={{ textAlign: "right" }}>{de(faelligAm(work))}</td></tr>}
        </tbody></table>
      </div>
      {s.hinweise.map((h) => <p key={h} className="note">ℹ {h}</p>)}

      <PlatzhalterFeld label="Text nach den Positionen" value={d.texte?.nach} onChange={(v) => set({ texte: { ...(d.texte || {}), nach: v } })} disabled={locked} ctx={ctx} />

      {!locked && ARTEN[d.art]?.istRechnung && (
        <div className="card" style={{ background: check.ok ? "var(--green-bg)" : "var(--amber-bg)" }}>
          <strong>{check.ok ? "✓ Alle Pflichtangaben nach § 14 UStG vorhanden" : "Noch nicht festschreibbar:"}</strong>
          <ul style={{ margin: "6px 0 0 18px" }}>{check.errors.map((e) => <li key={e}>{e}{gehe && /Firma/.test(e) && <> <button className="btn ghost small" onClick={() => { saveDoc(work); gehe("firma"); }}>Firmendaten eintragen →</button></>}</li>)}{check.warnings.map((w) => <li key={w} className="note">{w}</li>)}</ul>
        </div>
      )}
      {locked && ARTEN[d.art]?.istRechnung && (
        <div className="card" style={{ background: "var(--raised)" }}>
          <h3 style={{ marginTop: 0 }}>E-Rechnung</h3>
          <div className="toolbar">
            <select value={format} onChange={(e) => setFormat(e.target.value)} style={{ maxWidth: 280 }}>{Object.entries(FORMATE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <button className="btn small" onClick={exportE} disabled={!eCheck?.ok}>XML herunterladen</button>
            {pruefeKosit && <button className="btn ghost small" onClick={offiziellPruefen} disabled={!eCheck?.ok || busy}>Offiziell prüfen (KoSIT)</button>}
            {isTauri() && format === "zugferd-en16931" && <button className="btn small" onClick={() => pdfErzeugen(true)} disabled={!eCheck?.ok || busy}>ZUGFeRD-PDF herunterladen</button>}
          </div>
          {eCheck && !eCheck.ok && <ul style={{ margin: "6px 0 0 18px", color: "var(--red)" }}>{eCheck.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          {eCheck?.warnings?.map((w) => <p key={w} className="note">{w}</p>)}
          {kosit && (kosit.unavailable ? <p className="note">{kosit.message}</p> : (
            <div className="card" style={{ background: kosit.valid ? "var(--green-bg)" : "var(--amber-bg)", marginTop: 8 }}>
              <strong>{kosit.valid ? "✓ Offizielle Prüfung (KoSIT): annehmbar" : "✗ Offizielle Prüfung (KoSIT): nicht annehmbar"}</strong>
              {kosit.meldungen?.length > 0 && <ul style={{ margin: "6px 0 0 18px" }}>{kosit.meldungen.slice(0, 20).map((m, i) => <li key={i} className={m.level === "error" ? "" : "note"}>{m.level === "error" ? "Fehler" : m.level === "warning" ? "Hinweis" : "Info"}: {m.text}</li>)}</ul>}
            </div>))}
          <p className="note">Das XML entsteht aus den festgeschriebenen Daten. XRechnung ist reines XML (für Behörden und Firmen mit E-Rechnungs-Eingang). ZUGFeRD ist ein PDF/A-3 mit eingebettetem XML: lesbar für Menschen, auswertbar für Software.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Abgleich ---
function Abgleich({ data, updateData, canPay, userName, session }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [manual, setManual] = useState({});
  const tx = data.bankStatements || [];
  const matches = data.matches || [];
  const posten = useMemo(() => [...postenAusBelegen(data.documents || [], matches), ...postenAusEingang(data.invoices || [], data.batches || [])], [data.documents, data.invoices, data.batches, matches]);
  const txById = useMemo(() => Object.fromEntries(tx.map((t) => [t.id, t])), [tx]);
  const postenById = Object.fromEntries(posten.map((p) => [p.id, p]));

  async function importCamt(files) {
    setBusy(true);
    try {
      let neu = [];
      for (const f of Array.from(files || [])) neu = neu.concat(await parseCamtEntries(await f.text()));
      const known = new Set(tx.map((t) => t.id));
      const add = neu.filter((t) => !known.has(t.id)).map((t) => ({ ...t, updatedAt: Date.now() }));
      updateData((d) => ({ ...d, bankStatements: [...(d.bankStatements || []), ...add] }));
      toast(`${add.length} neue Umsätze eingelesen${neu.length - add.length ? `, ${neu.length - add.length} waren schon da` : ""}.`);
      run([...tx, ...add]);
    } catch (e) { toastError("Kontoauszug konnte nicht gelesen werden: " + e.message); } finally { setBusy(false); }
  }
  function run(list = tx) { setResult(matchAll(list, posten, { matches })); }

  // Zuordnungen übernehmen: Zuordnung speichern + Belegstatus nachziehen.
  function apply(neue) {
    if (!neue.length) return;
    const now = Date.now();
    updateData((d) => {
      const allM = [...(d.matches || []), ...neue.map((m) => ({ id: m.id || `m-${m.transactionId}`, transactionId: m.transactionId, art: m.art, score: m.score, zuordnungen: m.zuordnungen, grund: m.grund, bestaetigtVon: m.bestaetigtVon || userName || "user", updatedAt: now }))];
      const ids = new Set(neue.flatMap((m) => m.zuordnungen.map((z) => z.postenId)));
      const documents = (d.documents || []).map((doc) => {
        if (!ids.has(doc.id)) return doc;
        const st = statusNachZahlung(doc, allM);
        try { return aendern(doc, { status: st, zahlungen: allM.filter((m) => m.zuordnungen.some((z) => z.postenId === doc.id)).map((m) => ({ id: m.id, transactionId: m.transactionId })) }, now); } catch { return doc; }
      });
      const invoices = (d.invoices || []).map((r) => (ids.has(r.id) ? { ...r, bankConfirmed: true, bankConfirmedAt: today(), updatedAt: now } : r));
      return { ...d, matches: allM, documents, invoices };
    });
    toast(`${neue.length} Zahlung(en) zugeordnet.`);
    setResult(null);
  }
  const zuordnen = (txId) => {
    const pid = manual[txId]; const p = postenById[pid]; const t = txById[txId];
    if (!p || !t) return;
    apply([{ transactionId: txId, art: Math.abs(t.betragCent) === p.offenCent ? "voll" : "teil", score: 1, zuordnungen: [{ postenId: p.id, nummer: p.nummer, betragCent: Math.min(Math.abs(t.betragCent), p.offenCent) }], grund: "manuell" }]);
  };
  const TxZeile = ({ t, children }) => (
    <div className="toolbar" style={{ borderTop: "1px solid var(--border)", paddingTop: 8, flexWrap: "wrap" }}>
      <span className="note">{de(t.buchung)}</span><strong className={t.betragCent < 0 ? "" : "refund-amount ok"}>{formatEur(t.betragCent)}</strong>
      <span>{t.gegenName}</span><span className="note" style={{ flex: 2 }}>{t.zweck}</span>{children}
    </div>
  );
  const offenePosten = posten.filter((p) => p.offenCent > 0);
  return (
    <>
      {session && <OpenBanking data={data} updateData={updateData} session={session} canEdit={canPay} onNeu={(neu) => run([...tx, ...neu])} />}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Zahlungsabgleich</h2>
        <p className="note">Kontoauszug als camt-Datei (camt.053 / camt.052, aus dem Online-Banking oder per EBICS) einlesen. iou.fm ordnet Zahlungseingänge deinen Rechnungen und Abbuchungen deinen bezahlten Eingangsrechnungen zu: über die eigene Zahlungsreferenz, die Rechnungsnummer im Verwendungszweck, Betrag und IBAN. Sichere Treffer werden vorgeschlagen, unsichere bleiben zum manuellen Zuordnen.</p>
        <div className="toolbar">
          <label className="btn small" style={{ cursor: "pointer" }}>{busy ? "Lese …" : "Kontoauszug (camt) einlesen"}
            <input type="file" accept=".xml,.camt" multiple style={{ display: "none" }} disabled={busy || !canPay} onChange={(e) => importCamt(e.target.files)} /></label>
          <button className="btn ghost small" onClick={() => run()} disabled={!tx.length}>Erneut abgleichen</button>
          <span className="note">{tx.length} Umsätze · {matches.length} zugeordnet · {offenePosten.length} offene Posten</span>
        </div>
      </div>
      {result && (
        <>
          <div className="card">
            <div className="toolbar" style={{ marginTop: 0 }}><h3 style={{ margin: 0 }}>Sicher erkannt ({result.auto.length})</h3><div className="spacer" />
              {result.auto.length > 0 && <button className="btn small" onClick={() => apply(result.auto)}>Alle übernehmen</button>}</div>
            {result.auto.map((m) => <TxZeile key={m.transactionId} t={txById[m.transactionId]}><span className="pill ok">→ {m.zuordnungen.map((z) => z.nummer).join(", ")}</span><span className="note">{m.grund}</span></TxZeile>)}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Vorschläge – bitte bestätigen ({result.vorschlaege.length})</h3>
            {result.vorschlaege.map((m) => <TxZeile key={m.transactionId} t={txById[m.transactionId]}>
              <span className="pill warn">{m.zuordnungen.map((z) => z.nummer).join(", ")} · {Math.round(m.score * 100)} %</span><span className="note">{m.grund}</span>
              <button className="btn small" onClick={() => apply([{ ...m, bestaetigtVon: userName }])}>Bestätigen</button></TxZeile>)}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Manuell zuordnen ({result.offen.length})</h3>
            {result.offen.map((o) => { const t = txById[o.transactionId]; return (
              <TxZeile key={o.transactionId} t={t}>
                <select value={manual[o.transactionId] || ""} onChange={(e) => setManual({ ...manual, [o.transactionId]: e.target.value })} style={{ maxWidth: 260 }}>
                  <option value="">— offener Posten —</option>
                  {offenePosten.filter((p) => (t.betragCent >= 0) === (p.art === "debitor")).map((p) => <option key={p.id} value={p.id}>{p.nummer || "ohne Nr."} · {p.name} · {formatEur(p.offenCent)}</option>)}
                </select>
                <button className="btn ghost small" disabled={!manual[o.transactionId]} onClick={() => zuordnen(o.transactionId)}>Zuordnen</button>
              </TxZeile>); })}
          </div>
        </>
      )}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Offene Posten</h3>
        {!offenePosten.length && <p className="note">Keine offenen Posten.</p>}
        {offenePosten.map((p) => (
          <div key={p.id} className="toolbar" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
            <span className="pill">{p.art === "debitor" ? "Kunde schuldet" : "wir schulden"}</span><strong>{p.nummer}</strong><span>{p.name}</span>
            <div className="spacer" /><span>{formatEur(p.offenCent)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
