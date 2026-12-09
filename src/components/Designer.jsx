import { useEffect, useMemo, useRef, useState } from "react";
import { toast, toastError } from "../lib/toast.js";
import FarbFeld from "./FarbFeld.jsx";
import LayoutTexte from "./LayoutTexte.jsx";
import { ARTEN, berechne } from "../lib/kreislauf/documents.js";
import { beispielKontext } from "../lib/kreislauf/placeholders.js";
import { STILE, STANDARD_LAYOUT, belegZuPdfDaten, layoutFuer } from "../lib/kreislauf/pdfModel.js";
import { isTauri, renderPreview, fontFamilies, bilderFuerLayout, merkeBild } from "../lib/kreislauf/pdf.js";
import { layoutsImport, layoutsExport, layoutsEinspielen, belegeUmhaengen } from "../lib/kreislauf/layoutImport.js";

// Dokument-Designer: Vorlage wählen, Farben, Schrift, Logo, Briefpapier, Spalten.
// Die Vorschau ist das echte PDF (Typst), als Bild gerendert – Vorschau = Ausdruck.
// Layouts liegen im Sync-Dokument (data.layouts), Bilder verschlüsselt im Blob-Speicher.

const uid = () => crypto.randomUUID();
const SPALTEN = [["nr", "Pos.-Nr."], ["menge", "Menge"], ["einheit", "Einheit"], ["einzel", "Einzelpreis"], ["rabatt", "Rabatt"], ["steuer", "USt.-Satz"], ["gesamt", "Gesamt"]];

function beispielBeleg(company) {
  const c = beispielKontext();
  const firma = company?.name ? company : c.firma;
  const doc = { ...c.doc, firma, kunde: c.kunde, texte: undefined, bestellung: { quelle: "shopify", nummer: "1001", datum: "2026-11-30T10:00:00Z", zahlart: "PayPal", shop: "mein-shop.myshopify.com", bezahltAm: "2026-11-30T10:05:00Z" } };
  return { ...doc, summen: undefined, positionen: berechne(doc).positionen };
}

export default function Designer({ data, updateData, blobs, canEdit }) {
  const layouts = (data.layouts || []).filter((l) => !l.deleted);
  const [selId, setSelId] = useState(layouts[0]?.id || null);
  const sel = layouts.find((l) => l.id === selId) || null;
  const [fonts, setFonts] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fontFamilies().then(setFonts); }, []);

  const save = (patch) => updateData((d) => ({ ...d, layouts: (d.layouts || []).map((l) => (l.id === selId ? { ...l, ...patch, updatedAt: Date.now() } : l)) }));
  const neu = (stil = "klassisch") => {
    const l = { id: uid(), name: `${STILE[stil].label}`, art: "alle", istStandard: !layouts.length, stil, primary: data.branding?.primary || STANDARD_LAYOUT.primary, createdAt: Date.now(), updatedAt: Date.now() };
    updateData((d) => ({ ...d, layouts: [...(d.layouts || []), l] }));
    setSelId(l.id);
  };
  const entfernen = () => {
    if (!window.confirm(`Layout „${sel.name}“ löschen? Bereits festgeschriebene Belege bleiben unverändert.`)) return;
    updateData((d) => ({ ...d, layouts: (d.layouts || []).map((l) => (l.id === selId ? { ...l, deleted: true, updatedAt: Date.now() } : l)) }));
    setSelId(null);
  };
  const alsStandard = () => updateData((d) => ({ ...d, layouts: (d.layouts || []).map((l) => {
    if (l.id === selId) return { ...l, istStandard: true, updatedAt: Date.now() };
    if (l.istStandard && (l.art || "alle") === (sel.art || "alle")) return { ...l, istStandard: false, updatedAt: Date.now() };
    return l;
  }) }));

  // Layouts (und mitgelieferte E-Mail-Vorlagen) aus einer Datei übernehmen. Logo, Farben und Schrift
  // kommen vom Standard-Layout, damit die neuen Layouts sofort wie die bisherigen Belege aussehen.
  async function importieren(file) {
    if (!file) return;
    try {
      const basis = layouts.find((l) => l.istStandard) || layouts[0] || null;
      const r = layoutsImport(JSON.parse(await file.text()), { basis, vorhandene: layouts, vorhandeneVorlagen: data.mailTemplates || [] });
      updateData((d) => {
        const ids = new Set(r.mailTemplates.map((v) => v.id));
        const kopien = Object.keys(r.ersetzt || {}).length;
        return { ...d, layouts: layoutsEinspielen(d.layouts || [], r), ...(kopien ? { documents: belegeUmhaengen(d.documents || [], r.ersetzt) } : {}), mailTemplates: [...(d.mailTemplates || []).filter((v) => !ids.has(v.id)), ...r.mailTemplates] };
      });
      setSelId(r.layouts[0]?.id || null);
      const neu = r.layouts.length - r.aktualisiert.length;
      const weg = Object.keys(r.ersetzt || {}).length;
      toast(`${neu} Layout${neu === 1 ? "" : "s"} neu, ${r.aktualisiert.length} aktualisiert${weg ? `, ${weg} doppelte entfernt` : ""}${r.mailTemplates.length ? `, ${r.mailTemplates.length} E-Mail-Vorlage${r.mailTemplates.length === 1 ? "" : "n"}` : ""}. Bitte prüfen und speichern.`);
      if (r.warnungen.length) toastError(r.warnungen.slice(0, 3).join(" · "));
    } catch (e) { toastError(e.message || "Die Datei konnte nicht gelesen werden."); }
  }
  function exportieren() {
    const blob = new Blob([JSON.stringify(layoutsExport(layouts, data.mailTemplates || []), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const el = document.createElement("a");
    el.href = url; el.download = `iou-layouts-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(el); el.click(); el.remove(); URL.revokeObjectURL(url);
    toast("Layouts exportiert · Ordner „Downloads“");
  }

  async function hochladen(file, ziel) {
    if (!file) return;
    if (!blobs) return toastError("Bilder können im Demo-Modus nicht gespeichert werden.");
    setBusy(true);
    try {
      if (ziel === "logo") {
        if (!/^image\/(png|jpeg)$/.test(file.type)) throw new Error("Logo bitte als PNG oder JPEG.");
        if (file.size > 3 * 1024 * 1024) throw new Error("Das Logo ist größer als 3 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const ref = await blobs.put(bytes, { mime: file.type, name: file.name });
        merkeBild(ref, bytes);
        save({ logo: ref });
        toast("Logo gespeichert");
      } else {
        const { briefpapierAusDatei } = await import("../lib/kreislauf/briefpapier.js");
        const r = await briefpapierAusDatei(file);
        const seite1 = await blobs.put(r.seite1.bytes, { mime: r.seite1.mime, name: `briefpapier-1-${file.name}` });
        merkeBild(seite1, r.seite1.bytes);
        let folge = null;
        if (r.folge) { folge = await blobs.put(r.folge.bytes, { mime: r.folge.mime, name: `briefpapier-2-${file.name}` }); merkeBild(folge, r.folge.bytes); }
        save({ briefpapier: { seite1, folge, quelle: file.name } });
        toast(r.hinweis);
      }
    } catch (e) { toastError(e.message); } finally { setBusy(false); }
  }

  async function anhangHochladen(file) {
    if (!file) return;
    if (!blobs) return toastError("Anhänge können im Demo-Modus nicht gespeichert werden.");
    setBusy(true);
    try {
      if (file.type !== "application/pdf") throw new Error("Bitte eine PDF-Datei wählen.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Die PDF ist größer als 5 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new Error("Die Datei ist keine gültige PDF.");
      const ref = await blobs.put(bytes, { mime: "application/pdf", name: file.name });
      save({ anhaenge: [...(sel.anhaenge || []), { id: uid(), name: file.name, ref, mitEmail: true }] });
      toast(`„${file.name}“ als fester Anhang gespeichert`);
    } catch (e) { toastError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="card">
      <div className="toolbar" style={{ marginTop: 0, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Gestaltung</h2>
        <select value={selId || ""} onChange={(e) => setSelId(e.target.value || null)} style={{ maxWidth: 280 }}>
          <option value="">— Layout wählen —</option>
          {layouts.map((l) => <option key={l.id} value={l.id}>{l.name}{l.istStandard ? " (Standard)" : ""}</option>)}
        </select>
        <div className="spacer" />
        {layouts.length > 0 && <button className="btn ghost small" onClick={exportieren}>Exportieren</button>}
        {canEdit && <label className="btn ghost small" style={{ cursor: "pointer" }}>Importieren<input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; importieren(f); }} /></label>}
        {canEdit && <button className="btn small" onClick={() => neu()}>+ Neues Layout</button>}
      </div>
      {!isTauri() && <p className="note">Die Vorschau und das PDF entstehen in der installierten App (Mac/Windows). Im Browser kannst du das Layout einstellen, aber nicht ansehen.</p>}
      {!sel && (
        <>
          <p className="note">Wähle eine Vorlage als Ausgangspunkt. Alles lässt sich danach anpassen.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10 }}>
            {Object.entries(STILE).map(([k, s]) => (
              <button key={k} className="btn ghost" disabled={!canEdit} onClick={() => neu(k)} style={{ padding: 16, textAlign: "left" }}>
                <strong>{s.label}</strong><br /><span className="note">{s.schrift} · Tabelle {s.tabelle}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {sel && <LayoutEditor layout={sel} save={save} fonts={fonts} canEdit={canEdit} busy={busy} hochladen={hochladen} anhangHochladen={anhangHochladen} entfernen={entfernen} alsStandard={alsStandard} data={data} blobs={blobs} saveCompany={(patch) => updateData((d) => ({ ...d, company: { ...(d.company || {}), ...patch, updatedAt: Date.now() } }))} />}
    </div>
  );
}

function LayoutEditor({ layout, save, fonts, canEdit, busy, hochladen, anhangHochladen, entfernen, alsStandard, data, blobs, saveCompany }) {
  const l = layoutFuer(layout);
  const dis = !canEdit;
  const num = (k, label, min, max, step = 1) => (
    <label className="field" style={{ maxWidth: 140 }}><span>{label}</span>
      <input type="number" min={min} max={max} step={step} value={layout[k] ?? l[k]} onChange={(e) => save({ [k]: e.target.value === "" ? undefined : Number(e.target.value) })} disabled={dis} /></label>
  );
  const farbe = (k, label) => <FarbFeld key={k} label={label} value={l[k]} onChange={(v) => save({ [k]: v })} disabled={dis} />;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 16, alignItems: "start" }}>
      <div style={{ minWidth: 0 }}>
        <div className="row">
          <label className="field"><span>Name</span><input value={layout.name || ""} onChange={(e) => save({ name: e.target.value })} disabled={dis} /></label>
          <label className="field" style={{ maxWidth: 200 }}><span>Gilt für</span>
            <select value={layout.art || "alle"} onChange={(e) => save({ art: e.target.value })} disabled={dis}>
              <option value="alle">alle Belege</option>{Object.entries(ARTEN).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
            </select></label>
        </div>
        <div className="toolbar">
          {layout.istStandard ? <span className="pill">Standard</span> : canEdit && <button className="btn ghost small" onClick={alsStandard}>Als Standard verwenden</button>}
          <div className="spacer" />
          {canEdit && <button className="btn danger small" onClick={entfernen}>Löschen</button>}
        </div>

        <h3>Vorlage</h3>
        <div className="toolbar" style={{ flexWrap: "wrap" }}>
          {Object.entries(STILE).map(([k, s]) => <button key={k} className={`tab ${l.stil === k ? "active" : ""}`} onClick={() => save({ stil: k })} disabled={dis}>{s.label}</button>)}
        </div>

        <h3>Farben und Schrift</h3>
        <div>{farbe("primary", "Hauptfarbe")}{farbe("akzent", "Akzent")}{farbe("textfarbe", "Text")}</div>
        <div className="row">
          <label className="field"><span>Schrift</span>
            <select value={layout.schrift || ""} onChange={(e) => save({ schrift: e.target.value })} disabled={dis}>
              <option value="">wie Vorlage ({STILE[l.stil].schrift})</option>
              {fonts.map((f) => <option key={f} value={f}>{f}</option>)}
            </select></label>
          {num("schriftgroesse", "Größe (pt)", 7, 14, 0.5)}{num("titelgroesse", "Titel (pt)", 10, 30)}
        </div>

        <h3>Logo und Briefpapier</h3>
        <p className="note">Mit Briefpapier entfallen Logo und Fußzeile, weil dein Briefpapier sie schon enthält. Pflichtangaben wie die Steuernummer stehen trotzdem im Infoblock.</p>
        <div className="row">
          <label className="field"><span>Logo (PNG/JPEG)</span><input type="file" accept="image/png,image/jpeg" onChange={(e) => hochladen(e.target.files?.[0], "logo")} disabled={dis || busy} /></label>
          {layout.logo && <button className="btn ghost small" onClick={() => save({ logo: null })} disabled={dis}>Logo entfernen</button>}
        </div>
        {layout.logo && <div className="row">{num("logoBreite", "Logobreite (mm)", 10, 90)}
          <label className="field" style={{ maxWidth: 160 }}><span>Position</span>
            <select value={l.logoPosition} onChange={(e) => save({ logoPosition: e.target.value })} disabled={dis}>
              <option value="links">links</option><option value="mitte">Mitte</option><option value="rechts">rechts</option></select></label></div>}
        <div className="row">
          <label className="field"><span>Briefpapier (PDF, PNG oder JPEG, A4)</span><input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => hochladen(e.target.files?.[0], "briefpapier")} disabled={dis || busy} /></label>
          {layout.briefpapier && <button className="btn ghost small" onClick={() => save({ briefpapier: null })} disabled={dis}>Briefpapier entfernen</button>}
        </div>
        {layout.briefpapier && <p className="note">Aktuell: {layout.briefpapier.quelle || "Briefpapier"}{layout.briefpapier.folge ? " (mit eigener Folgeseite)" : ""}</p>}

        <h3>Feste Anhänge</h3>
        <p className="note">PDFs, die bei jeder E-Mail mit einem Beleg in diesem Layout mitgehen, z. B. AGB, Widerrufsbelehrung oder der Sicherungsschein für Pauschalreisen.</p>
        {(layout.anhaenge || []).map((a) => (
          <div key={a.id} className="row" style={{ alignItems: "center", gap: 8 }}>
            <span style={{ flex: 1 }}>{a.name}</span>
            <label className="note"><input type="checkbox" checked={a.mitEmail !== false} disabled={dis} onChange={(e) => save({ anhaenge: (layout.anhaenge || []).map((x) => (x.id === a.id ? { ...x, mitEmail: e.target.checked } : x)) })} /> mit E-Mail senden</label>
            <button className="btn ghost small" disabled={dis} onClick={() => save({ anhaenge: (layout.anhaenge || []).filter((x) => x.id !== a.id) })}>Entfernen</button>
          </div>
        ))}
        {(layout.anhaenge || []).length < 5 && <label className="field"><span>PDF hinzufügen (höchstens 5 MB)</span><input type="file" accept="application/pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; anhangHochladen(f); }} disabled={dis || busy} /></label>}

        <LayoutTexte layout={layout} save={save} dis={dis} company={data.company} saveCompany={saveCompany} />

        <h3>Tabelle</h3>
        <div className="toolbar" style={{ flexWrap: "wrap" }}>
          {SPALTEN.map(([k, label]) => (
            <label key={k} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={!!l.spalten[k]} onChange={(e) => save({ spalten: { ...(layout.spalten || {}), [k]: e.target.checked } })} disabled={dis} />{label}
            </label>
          ))}
        </div>
        <div className="row">
          <label className="field" style={{ maxWidth: 180 }}><span>Linien</span>
            <select value={l.tabelle} onChange={(e) => save({ tabelle: e.target.value })} disabled={dis}>
              <option value="zebra">Zebra-Streifen</option><option value="linien">Trennlinien</option><option value="gitter">Gitter</option></select></label>
        </div>

        <h3>Seite</h3>
        <div className="row">{num("randOben", "Rand oben (mm)", 10, 60)}{num("randLinks", "links", 10, 40)}{num("randRechts", "rechts", 10, 40)}</div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={l.faltmarken !== false} onChange={(e) => save({ faltmarken: e.target.checked })} disabled={dis} />Falz- und Lochmarken</label>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={l.fusszeile !== false} onChange={(e) => save({ fusszeile: e.target.checked })} disabled={dis} />Fußzeile mit Firmen- und Bankdaten</label>
        <p className="note">Anschriftfeld und Infoblock sitzen fest nach DIN 5008 (Form B), damit die Adresse im Fensterumschlag lesbar ist.</p>
      </div>
      <Vorschau layout={layout} data={data} blobs={blobs} />
    </div>
  );
}

function Vorschau({ layout, data, blobs }) {
  const docs = useMemo(() => (data.documents || []).filter((d) => d.positionen?.length), [data.documents]);
  const [docId, setDocId] = useState("");
  const [seite, setSeite] = useState(0);
  const [bild, setBild] = useState(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);
  const lauf = useRef(0);
  const doc = useMemo(() => {
    const d = docs.find((x) => x.id === docId);
    return d ? (d.lockedAt ? d : { ...d, firma: data.company || {} }) : beispielBeleg(data.company);
  }, [docId, docs, data.company]);

  useEffect(() => {
    if (!isTauri()) return;
    const id = ++lauf.current;
    const t = setTimeout(async () => {
      setLaedt(true);
      try {
        const bilder = await bilderFuerLayout(layout, blobs?.get);
        const r = await renderPreview({ data: belegZuPdfDaten(doc, { layout, heute: new Date().toISOString().slice(0, 10) }), bilder }, seite, 100);
        if (id !== lauf.current) return;
        setBild(r); setFehler("");
        if (seite >= r.seiten) setSeite(r.seiten - 1);
      } catch (e) { if (id === lauf.current) setFehler(String(e?.message || e)); } finally { if (id === lauf.current) setLaedt(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [layout, doc, seite, blobs]);

  return (
    <div style={{ position: "sticky", top: 8, minWidth: 0 }}>
      <div className="toolbar" style={{ marginTop: 0 }}>
        <select value={docId} onChange={(e) => { setDocId(e.target.value); setSeite(0); }} style={{ maxWidth: 260 }}>
          <option value="">Beispielrechnung</option>
          {docs.map((d) => <option key={d.id} value={d.id}>{ARTEN[d.art]?.label} {d.nummer || "(Entwurf)"}</option>)}
        </select>
        <div className="spacer" />
        {bild?.seiten > 1 && <>
          <button className="btn ghost small" onClick={() => setSeite(Math.max(0, seite - 1))} disabled={seite === 0}>‹</button>
          <span className="note">Seite {seite + 1} von {bild.seiten}</span>
          <button className="btn ghost small" onClick={() => setSeite(Math.min(bild.seiten - 1, seite + 1))} disabled={seite >= bild.seiten - 1}>›</button>
        </>}
      </div>
      {fehler && <p className="note" style={{ color: "var(--red)" }}>{fehler}</p>}
      <div style={{ border: "1px solid var(--border)", background: "#fff", aspectRatio: "210 / 297", width: "100%", opacity: laedt ? 0.6 : 1, transition: "opacity .2s" }}>
        {bild ? <img src={bild.src} alt="Vorschau" style={{ width: "100%", display: "block" }} /> : <p className="note" style={{ padding: 16 }}>{isTauri() ? "Vorschau wird erstellt …" : "Vorschau nur in der App."}</p>}
      </div>
    </div>
  );
}
