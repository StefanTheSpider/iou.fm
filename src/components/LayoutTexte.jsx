// Texte im Layout (wie Billbee: Text über der Tabelle, Fußtext, Fußbereich-Spalten 1–4,
// Zusatzzeilen im Kopf, Dateiname, Hinweistexte je Zahlart, USt-Hinweise, Zahlart-Namen).
// Je Belegart eigene Texte, „Alle Belege“ ist die Grundlage. Englische Fassung je Feld.
import { useRef, useState } from "react";
import { validateTemplate } from "../lib/kreislauf/placeholders.js";
import { TEXT_ARTEN, STANDARD_TEXTE } from "../lib/kreislauf/pdfModel.js";
import { STEUERFAELLE, steuerfall } from "../lib/kreislauf/tax.js";
import { PlatzhalterHilfe } from "./AutomatikHilfe.jsx";

const BEISPIELE = [
  ["Kunden anreden", "{Kunde.AnredeFoermlich},", "Sehr geehrte Frau Dr. Müller,"],
  ["Shopify-Bestellung nennen", "vielen Dank für Ihre Bestellung {Bestellung.Nummer} vom {Bestellung.Datum}.", "… Bestellung 1001 vom 30.11.2026."],
  ["bezahlt oder offen", "{wenn Betrag.Offen}Bitte überweisen Sie {Betrag.Offen} bis {Zahlung.Faellig}.{sonst}Der Betrag wurde bereits per {Bestellung.Zahlart} bezahlt.{/wenn}", "je nach Zahlungsstand"],
  ["Zahlart nennen", "Zahlart: {Bestellung.Zahlart}", "Zahlart: PayPal"],
  ["Verwendungszweck", "Bitte geben Sie {Beleg.Nummer} als Verwendungszweck an.", "… RE-2026-00042 …"],
  ["Firmen anders ansprechen", "{wenn Kunde.Firma}Sehr geehrte Damen und Herren,{sonst}Hallo {Kunde.Vorname},{/wenn}", "je nach Kunde"],
  ["Zusatzzeile im Kopf", "Bestellnr.: {Bestellung.Nummer}", "Bestellnr. 1001 im Infoblock"],
  ["Dateiname", "Rechnung {Beleg.Nummer} {Kunde.Nachname}", "Rechnung RE-2026-00042 Müller.pdf"],
];

const FELDER = [
  ["titel", "Überschrift", "leer = „Rechnung“, „Angebot“ …", 1],
  ["betreff", "Betreffzeile unter der Überschrift", "z. B. Ihre Bestellung {Bestellung.Nummer}", 1],
  ["vor", "Text über der Positionstabelle (Einleitung)", "", 3],
  ["nach", "Text unter der Tabelle (Schlusstext, Zahlungshinweis)", "", 3],
  ["infoZeilen", "Zusätzliche Zeilen im Infoblock oben rechts (eine Zeile je Angabe, „Name: Wert“)", "Bestellnr.: {Bestellung.Nummer}\nBestelldatum: {Bestellung.Datum}\nZahlart: {Bestellung.Zahlart}", 3],
  ["fuss1", "Fußbereich Spalte 1", "leer = Firmendaten automatisch", 3],
  ["fuss2", "Fußbereich Spalte 2", "", 3],
  ["fuss3", "Fußbereich Spalte 3", "", 3],
  ["fuss4", "Fußbereich Spalte 4", "", 3],
  ["dateiname", "Dateiname des PDFs", "leer = „Rechnung RE-2026-00042“", 1],
];

export default function LayoutTexte({ layout, save, dis, company, saveCompany }) {
  const [art, setArt] = useState("alle");
  const [sprache, setSprache] = useState("de");
  const texte = layout.texte || {};
  const t = texte[art] || {};
  const suffix = sprache === "en" ? "En" : "";
  const refs = useRef({});
  const zuletzt = useRef("vor");
  const setT = (patch) => save({ texte: { ...texte, [art]: { ...t, ...patch } } });
  const wert = (k) => t[k + suffix] ?? "";
  const std = art === "alle" ? null : (STANDARD_TEXTE[sprache][art === "auftrag" ? "angebot" : art] || {});
  const geerbt = (k) => (art !== "alle" ? texte.alle?.[k + suffix] : "") || std?.[k] || "";

  function einfuegen(code) {
    const k = zuletzt.current;
    if (k.startsWith("zahlart:")) {
      const i = Number(k.split(":")[1]);
      const liste = [...(t.zahlartTexte || [])];
      liste[i] = { ...liste[i], text: (liste[i]?.text || "") + code };
      return setT({ zahlartTexte: liste });
    }
    const el = refs.current[k];
    const alt = wert(k);
    const a = el && typeof el.selectionStart === "number" ? el.selectionStart : alt.length;
    const e = el && typeof el.selectionEnd === "number" ? el.selectionEnd : alt.length;
    setT({ [k + suffix]: alt.slice(0, a) + code + alt.slice(e) });
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(a + code.length, a + code.length); } });
  }
  const fehler = (v) => { const r = validateTemplate(v || "", "dokument"); return r.ok ? null : r.errors[0]?.message; };

  const feld = ([k, label, platz, zeilen]) => {
    const v = wert(k);
    const f = fehler(v);
    const props = {
      ref: (el) => { refs.current[k] = el; }, value: v, disabled: dis,
      placeholder: geerbt(k) ? `geerbt: ${geerbt(k).slice(0, 80)}` : platz,
      onFocus: () => { zuletzt.current = k; },
      onChange: (e) => setT({ [k + suffix]: e.target.value }),
    };
    return (
      <label key={k} className="field"><span>{label}</span>
        {zeilen > 1 ? <textarea rows={zeilen} {...props} /> : <input {...props} />}
        {f && <span className="note" style={{ color: "var(--red)" }}>{f}</span>}
      </label>
    );
  };

  const zahlart = t.zahlartTexte || [];
  const ust = t.ustHinweise || {};
  const namen = company?.zahlartNamen || {};

  return (
    <>
      <h3>Texte auf dem Beleg</h3>
      <p className="note">Hier legst du alle Texte dieses Layouts fest, mit Platzhaltern wie in Billbee. „Alle Belege“ gilt für jede Belegart. Für Rechnung, Angebot, Gutschrift usw. kannst du eigene Texte eintragen, leere Felder übernehmen den Text von „Alle Belege“. Neue Belege übernehmen die Texte, du kannst sie im einzelnen Beleg trotzdem ändern. Billbee-Platzhalter wie <code>{"{OrderRef}"}</code> oder <code>{"{TotalSum}"}</code> funktionieren auch.</p>
      <div className="row">
        <label className="field" style={{ maxWidth: 220 }}><span>Texte für</span>
          <select value={art} onChange={(e) => setArt(e.target.value)}>{Object.entries(TEXT_ARTEN).map(([k, l]) => <option key={k} value={k}>{l}{texte[k] && Object.values(texte[k]).some((x) => x && (typeof x === "string" ? x.trim() : true)) ? " ✓" : ""}</option>)}</select></label>
        <label className="field" style={{ maxWidth: 200 }}><span>Sprache</span>
          <select value={sprache} onChange={(e) => setSprache(e.target.value)}><option value="de">Deutsch</option><option value="en">Englisch (für englische Belege)</option></select></label>
      </div>
      {FELDER.map(feld)}

      <h4 style={{ marginBottom: 4 }}>Hinweistexte je Zahlart</h4>
      <p className="note" style={{ marginTop: 0 }}>Erscheint unter der Rechnung, wenn die Zahlart der Bestellung den Suchtext enthält, z. B. „Vorkasse“ oder „PayPal“. Leerer Suchtext = immer.</p>
      {zahlart.map((z, i) => (
        <div key={i} className="row" style={{ alignItems: "flex-start", gap: 6 }}>
          <input style={{ maxWidth: 170 }} placeholder="Zahlart enthält …" value={z.wenn || ""} disabled={dis} onChange={(e) => { const l = [...zahlart]; l[i] = { ...z, wenn: e.target.value }; setT({ zahlartTexte: l }); }} />
          <textarea rows={2} style={{ flex: 1 }} placeholder="z. B. Bitte überweisen Sie {Betrag.Offen} bis {Zahlung.Faellig}." value={z.text || ""} disabled={dis} onFocus={() => { zuletzt.current = "zahlart:" + i; }} onChange={(e) => { const l = [...zahlart]; l[i] = { ...z, text: e.target.value }; setT({ zahlartTexte: l }); }} />
          <button className="btn ghost small" disabled={dis} onClick={() => setT({ zahlartTexte: zahlart.filter((_, j) => j !== i) })}>✕</button>
        </div>
      ))}
      <button className="btn ghost small" disabled={dis} onClick={() => setT({ zahlartTexte: [...zahlart, { wenn: "", text: "" }] })}>+ Hinweistext für eine Zahlart</button>

      <details style={{ marginTop: 10 }}>
        <summary className="note" style={{ cursor: "pointer" }}><b>Steuerhinweise anpassen</b> (wie „USt. Hinweise“ in Billbee)</summary>
        <p className="note">Leer = gesetzlicher Standardtext. Gilt für {TEXT_ARTEN[art]}.</p>
        {Object.entries(STEUERFAELLE).filter(([k]) => steuerfall(k)?.hinweis).map(([k, v]) => (
          <label key={k} className="field"><span>{v.label}</span>
            <input value={ust[k] || ""} placeholder={steuerfall(k).hinweis} disabled={dis} onChange={(e) => setT({ ustHinweise: { ...ust, [k]: e.target.value } })} /></label>
        ))}
      </details>

      <details style={{ marginTop: 6 }}>
        <summary className="note" style={{ cursor: "pointer" }}><b>Zahlarten umbenennen</b> (gilt für alle Layouts, wie „Zahlartübersetzungen“ in Billbee)</summary>
        <p className="note">Shopify liefert technische Namen wie „shopify_payments“. Hier legst du fest, was auf Rechnung und in E-Mails steht.</p>
        {Object.entries(namen).map(([roh, anzeige]) => (
          <div key={roh} className="row" style={{ gap: 6, alignItems: "center" }}>
            <code style={{ minWidth: 170 }}>{roh}</code>
            <input value={anzeige} disabled={dis} onChange={(e) => saveCompany({ zahlartNamen: { ...namen, [roh]: e.target.value } })} />
            <button className="btn ghost small" disabled={dis} onClick={() => { const n = { ...namen }; delete n[roh]; saveCompany({ zahlartNamen: n }); }}>✕</button>
          </div>
        ))}
        <NeueZahlart dis={dis} onAdd={(roh, anzeige) => saveCompany({ zahlartNamen: { ...namen, [roh]: anzeige } })} />
      </details>

      <PlatzhalterHilfe kontext="dokument" anwendungen={BEISPIELE} onEinfuegen={dis ? null : einfuegen} />
    </>
  );
}

function NeueZahlart({ dis, onAdd }) {
  const [roh, setRoh] = useState(""), [anz, setAnz] = useState("");
  return (
    <div className="row" style={{ gap: 6, alignItems: "center", marginTop: 6 }}>
      <input style={{ maxWidth: 170 }} placeholder="z. B. shopify_payments" value={roh} disabled={dis} onChange={(e) => setRoh(e.target.value)} />
      <input placeholder="z. B. Kreditkarte" value={anz} disabled={dis} onChange={(e) => setAnz(e.target.value)} />
      <button className="btn ghost small" disabled={dis || !roh.trim() || !anz.trim()} onClick={() => { onAdd(roh.trim(), anz.trim()); setRoh(""); setAnz(""); }}>Hinzufügen</button>
    </div>
  );
}
