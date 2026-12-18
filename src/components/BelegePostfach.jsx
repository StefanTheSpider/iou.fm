import { useState, useEffect, Fragment } from "react";
import { postfachAktiv, postfachVerbinden, postfachManuell, postfachSenden, gueltig, istDatevAdresse, bytesToB64 } from "../lib/postfach.js";
import { testBetreff, testText, testPdf } from "../lib/kreislauf/testMail.js";
import TestMailKnopf from "./TestMailKnopf.jsx";
import { ablageWaehlen, ablageAufloesen, ANBIETER } from "../lib/ablage.js";

// ALTER Weg (Versand über Resend von belege-<token>@iou-tech.com + Cloudflare-Empfang der
// DATEV-Bestätigung) bleibt AUS: DATEV lehnt ihn ab, weil Resend/SES den Umschlag-Absender
// umschreibt („sender address not authorized"). DATEV läuft jetzt über das EIGENE Postfach des
// Kunden (siehe Abschnitt „Dein Absender-Postfach" und src/lib/postfach.js).
const DATEV_ENABLED = false;
const isTauri = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);

// Belege & Buchhaltung – EINE Sektion für alles rund um Belege:
//  • persönliche Empfangs-Adresse (eingehende Belege per E-Mail sammeln, revisionssicher archivieren)
//  • zentrale Empfänger (Steuerberater + DATEV) – nur EINMAL gepflegt, von beiden Funktionen genutzt
//  • zwei Auslöser: (A) eingehende Belege automatisch weiterleiten, (B) bezahlte Rechnungs-Belege
//    nach dem SEPA-Lauf automatisch senden.
// Die Empfänger liegen in der serverseitigen Inbox-Config (eine Quelle); der Rechnungs-Versand
// adressiert automatisch dieselben Empfänger.
export default function BelegePostfach({ inbox, data = null, updateData = null, rechnungOn = false, onOpen = null }) {
  const [cfg, setCfg] = useState(null);
  const [belege, setBelege] = useState(null);
  const [detail, setDetail] = useState(null); // { id, files: [{name,size,type}] }
  const [dlBusy, setDlBusy] = useState("");    // gerade ladende Datei (Name)
  const [busy, setBusy] = useState("");
  // Ablage-Ordner für bezahlte Rechnungen (Dropbox/Drive/OneDrive/iCloud/Ordner) – einmal für alle Rechner.
  const ablage = data?.config?.ablage || null;
  const [ablageOrt, setAblageOrt] = useState(undefined); // Pfad auf DIESEM Rechner, null = nicht gefunden
  useEffect(() => {
    let weg = false;
    if (!ablage) { setAblageOrt(undefined); return; }
    ablageAufloesen(ablage).then((p) => { if (!weg) setAblageOrt(p || null); }).catch(() => { if (!weg) setAblageOrt(null); });
    return () => { weg = true; };
  }, [ablage?.anbieter, ablage?.relativ, ablage?.absolut]);
  async function ablageFestlegen() {
    try {
      const info = await ablageWaehlen();
      if (!info) return;
      updateData((d) => ({ ...d, config: { ...(d.config || {}), ablage: { ...info, gesetztAm: new Date().toISOString() } } }), true);
      setMsg(info.anbieter === "pfad"
        ? `✓ Ablage-Ordner festgelegt: ${info.absolut}. Hinweis: Das ist kein Cloud-Ordner – andere Rechner finden ihn nur unter genau diesem Pfad.`
        : `✓ Ablage-Ordner festgelegt (${ANBIETER[info.anbieter]}: ${info.relativ || "Hauptordner"}). Alle Rechner mit ${ANBIETER[info.anbieter]} nutzen ihn automatisch.`);
    } catch (e) { setErr("Ordner konnte nicht gewählt werden: " + (e?.message || e)); }
  }
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  // Eigenes Postfach (nur E-Mail + Passwort; Server wird automatisch erkannt).
  const [pf, setPf] = useState({ email: "", passwort: "", host: "", port: "465", manuell: false });
  const konto = data?.mailKonto?.email ? data.mailKonto : null;
  const pfAktiv = postfachAktiv(data);
  const serverPf = cfg?.serverPostfach || null;   // auf dem Server hinterlegtes Postfach (für alle Geräte)

  useEffect(() => { (async () => { try { setCfg(await inbox.get()); } catch (e) { setErr("Belege-Einstellungen konnten nicht geladen werden: " + (e.message || "")); } })(); }, [inbox]);
  if (!inbox) return null;

  const set = (patch) => setCfg((c) => ({ ...(c || {}), ...patch }));
  const iopts = data?.config?.invoiceOpts || {};
  const setAutoSendInvoices = (on) => {
    if (!updateData) return;
    updateData((d) => ({ ...d, config: { ...(d.config || {}), invoiceOpts: { ...((d.config || {}).invoiceOpts || {}), autoSendBelege: on } } }));
  };

  async function save() {
    setErr(""); setMsg(""); setBusy("save");
    try {
      await inbox.save({ autoForward: !!cfg.autoForward, datevEmail: cfg.datevEmail || "", belegEmail: cfg.belegEmail || "" });
      // Eingehende Belege erst ab JETZT an DATEV (nicht das ganze alte Archiv nachschicken).
      if (updateData && cfg.autoForward && cfg.datevEmail && !data?.config?.datevForwardSince) {
        updateData((d) => ({ ...d, config: { ...(d.config || {}), datevForwardSince: new Date().toISOString() } }), true);
      }
      setMsg("Gespeichert.");
    } catch (e) { setErr(e.message || "Fehler."); } finally { setBusy(""); }
  }
  async function connectMailbox() {
    setErr(""); setMsg(""); setBusy("pf");
    try {
      const k = pf.manuell
        ? await postfachManuell({ email: pf.email, passwort: pf.passwort, host: pf.host, port: pf.port })
        : await postfachVerbinden(pf.email, pf.passwort, null);
      updateData((d) => ({ ...d, mailKonto: k }), true);
      setPf({ email: "", passwort: "", host: "", port: "465", manuell: false });
      setMsg(`✓ Postfach verbunden (${k.host}). Belege gehen ab jetzt von ${k.email} raus.`);
    } catch (e) {
      const m = e.message || "Verbinden fehlgeschlagen.";
      setErr(m);
      if (e.art === "verbindung") setPf((x) => ({ ...x, manuell: true }));
    } finally { setBusy(""); }
  }
  function disconnectMailbox() {
    // Merker statt Löschen: so erfährt auch der Server beim nächsten Abgleich, dass das Postfach getrennt ist.
    updateData((d) => ({ ...d, mailKonto: { getrennt: true, at: new Date().toISOString() } }), true);
    setMsg("Postfach getrennt. Belege an den Steuerberater gehen wieder über iou.fm, DATEV ist aus.");
  }
  async function testMailbox() {
    setErr(""); setMsg(""); setBusy("pftest");
    try {
      await postfachSenden(konto, { an: [konto.email], betreff: "iou.fm: Test-Mail", text: "Dein Postfach ist mit iou.fm verbunden. Belege an Steuerberater und DATEV werden von dieser Adresse gesendet." });
      setMsg(`✓ Test-Mail an ${konto.email} gesendet – schau in dein Postfach.`);
    } catch (e) { setErr(e.message || "Test fehlgeschlagen."); } finally { setBusy(""); }
  }

  // Test-Belegversand: dieselbe Beleg-E-Mail wie an Steuerberater/DATEV, mit einem Testbeleg
  // als PDF, aber nur an die eigene Adresse. Geht über denselben Weg (eigenes Postfach oder iou.fm).
  async function testBelegversand(an) {
    setErr(""); setMsg("");
    const empf = [cfg?.belegEmail, pfAktiv ? cfg?.datevEmail : ""].filter(Boolean).join(", ");
    const betreff = testBetreff("Belege (1)");
    const text = testText("Anbei 1 Beleg(e).\n\nGesendet mit iou.fm.", empf);
    const bytes = testPdf("Testbeleg von iou.fm");
    setBusy("belegtest");
    try {
      if (pfAktiv) { await postfachSenden(konto, { an: [an], betreff, text, files: [{ filename: "Testbeleg.pdf", content: bytesToB64(bytes) }] }); return { weg: "postfach" }; }
      return await inbox.testMail({ to: an, subject: betreff, text, attachments: [{ filename: "Testbeleg.pdf", bytes }], art: "test" });
    } finally { setBusy(""); }
  }

  async function loadArchive() {
    setBusy("archive");
    setErr(""); try { setBelege(await inbox.belege()); } catch (e) { setBelege([]); setErr("Archiv konnte nicht geladen werden: " + (e.message || "")); } finally { setBusy(""); }
  }
  async function refreshCfg() {
    setBusy("refresh"); setErr("");
    try { setCfg(await inbox.get()); } catch (e) { setErr(e.message || "Aktualisieren fehlgeschlagen."); } finally { setBusy(""); }
  }
  async function clearNotices() {
    try { await inbox.clearNotices(); setCfg((c) => ({ ...(c || {}), datevNotices: [] })); } catch (e) { setErr(e.message || "Fehler."); }
  }
  // Dateien eines Belegs nachladen und aufklappen (Original-.eml, PDF, Anhänge).
  async function toggleFiles(beId) {
    setErr("");
    if (detail?.id === beId) { setDetail(null); return; }
    setBusy("files-" + beId);
    try { setDetail({ id: beId, files: await inbox.files(beId) }); }
    catch (e) { setErr(e.message || "Dateien konnten nicht geladen werden."); }
    finally { setBusy(""); }
  }
  async function openOne(beId, name) {
    setErr(""); setMsg(""); setDlBusy(name);
    try {
      await inbox.openFile(beId, name);
      setMsg(`✓ Datei in den Ordner „Downloads" geladen – dort per Doppelklick öffnen.`);
    } catch (e) { setErr(e.message || "Datei konnte nicht geladen werden."); }
    finally { setDlBusy(""); }
  }
  function fileLabel(name) {
    if (/_beleg\.pdf$/i.test(name)) return "📄 PDF-Beleg (lesbar) herunterladen";
    if (/\.eml$/i.test(name)) return "✉️ Original-Mail (.eml) – nur technischer Nachweis";
    if (/\.pdf$/i.test(name)) return "📄 " + name.replace(/^[0-9a-f-]{36}_/i, "") + " (lesbar)";
    return "📎 " + name.replace(/^[0-9a-f-]{36}_/i, "");
  }
  const fmtKB = (n) => (n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  function copyAddr() { try { navigator.clipboard.writeText(cfg.address); setMsg("Adresse kopiert."); } catch { setErr("Kopieren nicht möglich – bitte die Adresse manuell markieren."); } }
  function copySender() { try { navigator.clipboard.writeText(cfg.senderEmail); setMsg("Absenderadresse kopiert."); } catch { setErr("Kopieren nicht möglich – bitte die Adresse manuell markieren."); } }
  async function confirmDone() {
    setErr(""); setBusy("confirm");
    try { await inbox.clearConfirm(); set({ datevConfirmLink: "" }); setMsg("✓ DATEV-Absender freigegeben – alles erledigt."); }
    catch (e) { setErr(e.message || "Fehler."); } finally { setBusy(""); }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Belege &amp; Buchhaltung <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>· optional</span></h2>
      <p className="note">
        Ein Ort für alle Belege: eingehende Belege per E-Mail sammeln, deinen Steuerberater
        <strong> einmal</strong> hinterlegen und festlegen, was automatisch dorthin geht. Alles wird
        revisionssicher (mit Zeitstempel + Prüfsumme) archiviert.
      </p>

      {!cfg ? (err ? <p className="error-text">{err} <button className="btn ghost small" onClick={refreshCfg}>Erneut versuchen</button></p> : <p className="note">Lädt …</p>) : !cfg.available ? (
        <p className="note" style={{ background: "rgba(201,162,75,.12)", border: "1px solid rgba(201,162,75,.4)", borderRadius: 8, padding: "10px 12px", color: "var(--amber)" }}>
          🔧 Der E-Mail-Empfang ist serverseitig noch nicht eingerichtet (Inbound-Dienst fehlt). Adresse wird aktiv, sobald das steht.
        </p>
      ) : (
        <>
          {DATEV_ENABLED && cfg.datevConfirmLink && (
            <p className="note" style={{ background: "rgba(90,217,160,.12)", border: "1px solid rgba(90,217,160,.45)", borderRadius: 8, padding: "12px 14px", color: "var(--green)" }}>
              ✅ <strong>Fast fertig:</strong> einmal in DATEV freigeben – danach verschwindet dieser Hinweis automatisch.
              <br />
              <button className="btn" style={{ marginTop: 8 }} disabled={busy === "confirm"} onClick={async () => { if (onOpen) { try { await onOpen(cfg.datevConfirmLink); } catch { /* egal */ } } await confirmDone(); }}>{busy === "confirm" ? "…" : "DATEV-Absender jetzt freigeben"}</button>
              <button className="btn ghost small" style={{ marginLeft: 8 }} onClick={() => { try { navigator.clipboard.writeText(cfg.datevConfirmLink); setMsg("Link kopiert."); } catch { /* egal */ } }}>Link kopieren</button>
              <button className="btn ghost small" style={{ marginLeft: 8 }} disabled={busy === "confirm"} onClick={confirmDone}>schon erledigt? ausblenden</button>
            </p>
          )}

          <label className="field"><span>Deine Empfangs-Adresse <span className="muted" style={{ fontWeight: 400 }}>· dahin leitest du Belege weiter</span></span>
            <div style={{ display: "flex", gap: 8 }}>
              <input type="text" readOnly value={cfg.address || ""} style={{ flex: 1 }} onFocus={(e) => e.target.select()} />
              <button className="btn ghost" onClick={copyAddr}>Kopieren</button>
            </div>
          </label>
          <p className="note" style={{ marginTop: 0 }}>Richte in deinem Mailprogramm eine Weiterleitung an diese Adresse ein (oder leite Mails manuell weiter).</p>

          {DATEV_ENABLED && cfg.senderEmail && (
            <label className="field" style={{ marginTop: 10 }}>
              <span>iou.fm-Absenderadresse <span className="muted" style={{ fontWeight: 400 }}>· in DATEV als freigegebenen Absender hinterlegen</span></span>
              <div style={{ display: "flex", gap: 8 }}>
                <input type="text" readOnly value={cfg.senderEmail} style={{ flex: 1 }} onFocus={(e) => e.target.select()} />
                <button className="btn ghost" onClick={copySender}>Kopieren</button>
              </div>
            </label>
          )}

          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>Ablage-Ordner für Rechnungen <span className="muted" style={{ fontWeight: 400 }}>· einmal für alle Rechner</span></h3>
          {ablage ? (
            <>
              <p className="note" style={{ marginTop: 0 }}>
                ✓ {ANBIETER[ablage.anbieter] || "Ordner"}: <strong>{ablage.anbieter === "pfad" ? ablage.absolut : (ablage.relativ || "Hauptordner")}</strong>.
                {" "}Eingelesene Rechnungen liegen dort im Unterordner „Eingang“, bezahlte in <code>Jahr/Jahr-Monat</code> (z. B. <code>2026/2026-12_Dezember</code>), Monat = Zahlungsdatum.
              </p>
              {ablageOrt === null && <p className="note" style={{ color: "var(--amber)", marginTop: 0 }}>⚠️ Auf diesem Rechner nicht gefunden. Ist {ANBIETER[ablage.anbieter] || "der Ordner"} hier installiert, angemeldet und synchronisiert?</p>}
              {ablageOrt && <p className="note" style={{ marginTop: 0 }}>Auf diesem Rechner: <code>{ablageOrt}</code></p>}
              {updateData && <div className="toolbar" style={{ marginTop: 0 }}><button className="btn ghost small" onClick={ablageFestlegen}>Ordner ändern …</button></div>}
            </>
          ) : (
            <>
              <p className="note" style={{ marginTop: 0 }}>Lege einen Ordner fest, am besten in Dropbox, Google Drive, OneDrive oder iCloud. iou.fm legt dort jede Rechnung ab – bezahlte sortiert nach Jahr und Monat. Alle Rechner der Firma nutzen denselben Ordner; die PDFs liegen nicht auf dem iou.fm-Server.</p>
              {isTauri() && updateData ? <button className="btn small" onClick={ablageFestlegen}>Ordner wählen …</button> : <p className="note">Nur in der installierten App möglich.</p>}
            </>
          )}

          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>Dein Absender-Postfach <span className="muted" style={{ fontWeight: 400 }}>· nötig für DATEV</span></h3>
          {serverPf && !pfAktiv && (
            <p className="note" style={{ marginTop: 0 }}>✓ Hinterlegt für alle Geräte: <strong>{serverPf.email}</strong> <span className="muted">({serverPf.host})</span>. Der iou.fm-Server verschickt Belege an Steuerberater und DATEV von dieser Adresse – auch wenn keine App geöffnet ist. Auf diesem Rechner musst du nichts einrichten.</p>
          )}
          {!isTauri() ? (
            !serverPf && <p className="note" style={{ marginTop: 0 }}>Das Postfach kannst du nur in der installierten iou.fm-App verbinden.</p>
          ) : pfAktiv ? (
            <>
              <p className="note" style={{ marginTop: 0 }}>✓ Verbunden: <strong>{konto.email}</strong> <span className="muted">({konto.host})</span>. Belege an Steuerberater und DATEV werden von dieser Adresse gesendet – über den iou.fm-Server für alle Geräte, auch wenn keine App geöffnet ist.{serverPf?.email?.toLowerCase() === konto.email.toLowerCase() ? " Auf dem Server hinterlegt ✓" : " Wird gerade auf dem Server hinterlegt …"}</p>
              <div className="toolbar" style={{ marginTop: 0 }}>
                <button className="btn ghost small" disabled={busy === "pftest"} onClick={testMailbox}>{busy === "pftest" ? "Sende…" : "Test-Mail an mich"}</button>
                <button className="btn ghost small" onClick={disconnectMailbox}>Trennen</button>
              </div>
            </>
          ) : (
            <>
              <p className="note" style={{ marginTop: 0 }}>{serverPf ? "Anderes Postfach verbinden: " : ""}Melde dich mit der E-Mail-Adresse an, von der Belege verschickt werden sollen (z. B. buchhaltung@deine-firma.de) – wie in einem Mailprogramm. Das Passwort wird verschlüsselt auf dem iou.fm-Server hinterlegt, damit Belege von jedem Gerät und auch bei geschlossener App rausgehen.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input type="email" placeholder="E-Mail-Adresse" value={pf.email} onChange={(e) => setPf({ ...pf, email: e.target.value })} style={{ flex: "1 1 220px" }} autoComplete="username" />
                <input type="password" placeholder="Passwort" value={pf.passwort} onChange={(e) => setPf({ ...pf, passwort: e.target.value })} style={{ flex: "1 1 160px" }} autoComplete="current-password" onKeyDown={(e) => { if (e.key === "Enter") connectMailbox(); }} />
                <button className="btn" disabled={busy === "pf" || !gueltig(pf.email) || !pf.passwort} onClick={connectMailbox}>{busy === "pf" ? "Verbinde…" : "Postfach verbinden"}</button>
              </div>
              {pf.manuell ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  <input type="text" placeholder="Postausgangsserver (z. B. smtp.ionos.de)" value={pf.host} onChange={(e) => setPf({ ...pf, host: e.target.value })} style={{ flex: "1 1 260px" }} />
                  <select value={pf.port} onChange={(e) => setPf({ ...pf, port: e.target.value })}>
                    <option value="465">Port 465 (SSL)</option>
                    <option value="587">Port 587 (STARTTLS)</option>
                  </select>
                </div>
              ) : (
                <p className="note" style={{ marginTop: 6 }}><button className="btn ghost small" onClick={() => setPf({ ...pf, manuell: true })}>Server selbst eintragen</button> <span className="muted">nur nötig, wenn das automatische Verbinden scheitert</span></p>
              )}
              <p className="note" style={{ marginTop: 6 }} title="Gmail, Outlook.com und iCloud verlangen für Programme ein eigenes App-Passwort.">Gmail, Outlook.com, iCloud: statt des normalen Passworts ein <strong>App-Passwort</strong> verwenden.</p>
            </>
          )}

          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>Empfänger (Steuerberater)</h3>
          <label className="field" style={{ display: "block" }}><span>Steuerberater-E-Mail</span>
            <input type="email" style={{ width: "100%" }} value={cfg.belegEmail || ""} onChange={(e) => set({ belegEmail: e.target.value })} placeholder="kanzlei@example.de" title={cfg.belegEmail || ""} /></label>
          {(pfAktiv || serverPf) && (
            <>
              <label className="field" style={{ display: "block", marginTop: 8 }}><span>DATEV-Upload-Adresse für Rechnungseingang <span className="muted" style={{ fontWeight: 400 }}>· Unternehmen online, optional · endet auf @uploadmail.datev.de</span></span>
                <input type="email" style={{ width: "100%" }} value={cfg.datevEmail || ""} onChange={(e) => set({ datevEmail: e.target.value })} placeholder="…@uploadmail.datev.de" title={cfg.datevEmail || ""} /></label>
              <p className="note" style={{ marginTop: 0 }}>
                Einmalig in DATEV Unternehmen online: <em>Belege → Einstellungen → Upload Mail</em> → <strong>{(konto || serverPf)?.email}</strong> als Absender hinzufügen
                und den Link in der Bestätigungsmail anklicken (kommt in dein normales Postfach). Die dort angezeigte Ziel-Adresse für <em>Rechnungseingang</em> hier eintragen.
              </p>
              {cfg.datevEmail && !istDatevAdresse(cfg.datevEmail) && (
                <p className="note" style={{ background: "rgba(201,162,75,.12)", border: "1px solid rgba(201,162,75,.4)", borderRadius: 8, padding: "8px 10px", color: "var(--amber)", marginTop: 4 }}>
                  Hinweis: DATEV-Upload-Adressen enden auf <code>@uploadmail.datev.de</code>. Bitte die Adresse prüfen.
                </p>
              )}
            </>
          )}
          <p className="note" style={{ marginTop: 0 }}>Dieser Empfänger gilt für die Funktionen unten.</p>
          {cfg.belegEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(cfg.belegEmail).trim()) && (
            <p className="note" style={{ background: "rgba(255,107,107,.12)", border: "1px solid rgba(255,107,107,.5)", borderRadius: 8, padding: "10px 12px", color: "var(--red)", marginTop: 4 }}>
              ⚠️ Die Steuerberater-Adresse ist <strong>keine vollständige E-Mail-Adresse</strong> (es fehlt z. B. <code>@…</code>).
            </p>
          )}

          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>Automatisch an die Empfänger senden</h3>
          <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input type="checkbox" checked={!!cfg.autoForward} onChange={(e) => set({ autoForward: e.target.checked })} />
            <span><strong>Eingehende Belege</strong> – per E-Mail empfangene Belege gehen direkt an die Empfänger oben{(pfAktiv || serverPf) && cfg.datevEmail ? " (auch an DATEV – der Server leitet sofort weiter, auch wenn keine App geöffnet ist)" : ""}. <span className="muted">(Speichern nicht vergessen.)</span></span>
          </label>
          {rechnungOn && updateData && (
            <label style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
              <input type="checkbox" checked={iopts.autoSendBelege !== false} onChange={(e) => setAutoSendInvoices(e.target.checked)} />
              <span><strong>Bezahlte Rechnungen</strong> – nach jedem Rechnungs-SEPA-Lauf gehen die Rechnungs-PDFs an dieselben Empfänger. <span className="muted">(wird sofort gespeichert)</span></span>
            </label>
          )}
          {(pfAktiv || inbox.testMail) && (
            <div className="toolbar" style={{ marginTop: 8 }}>
              <TestMailKnopf data={data || {}} updateData={updateData} warte={inbox.warteAufZustellung} onSenden={testBelegversand} disabled={busy === "belegtest"} label="Test-Belegversand" title="Schickt eine Beleg-E-Mail mit Testbeleg, so wie sie an Steuerberater/DATEV ginge, an eine Test-Adresse deiner Wahl." />
            </div>
          )}

          {DATEV_ENABLED && (
            <>
              <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>DATEV-Rückmeldungen</h3>
              <p className="note" style={{ marginTop: 0 }}>Was DATEV zu deinen gesendeten Belegen zurückmeldet (Erfolg/Fehler).</p>
              <div className="toolbar" style={{ marginBottom: 8, marginTop: 0 }}>
                <button className="btn ghost small" disabled={busy === "refresh"} onClick={refreshCfg}>{busy === "refresh" ? "Lädt…" : "Aktualisieren"}</button>
                {(cfg.datevNotices || []).length > 0 && <button className="btn ghost small" onClick={clearNotices}>Liste leeren</button>}
              </div>
              {(cfg.datevNotices || []).length === 0
                ? <p className="note" style={{ marginTop: 0 }}>Noch keine Rückmeldung von DATEV.</p>
                : (cfg.datevNotices || []).map((n, i) => (
                    <div key={i} className="note" style={{ marginTop: 0, marginBottom: 6, padding: "8px 10px", borderRadius: 8, border: "1px solid", borderColor: n.isError ? "rgba(255,107,107,.5)" : "rgba(90,217,160,.45)", background: n.isError ? "rgba(255,107,107,.10)" : "rgba(90,217,160,.10)", color: n.isError ? "#ffb3b3" : "#bdf0d6" }}>
                      <strong>{n.isError ? "⚠️ Fehler" : "✓ OK"}</strong> · {new Date(n.receivedAt).toLocaleString("de-DE")}<br />
                      <span style={{ color: "var(--text)" }}>{n.subject || "(ohne Betreff)"}</span>
                      {n.text ? <><br /><span className="muted" style={{ fontSize: 12 }}>{n.text.slice(0, 240)}</span></> : null}
                    </div>
                  ))}
            </>
          )}

          <div className="toolbar" style={{ marginBottom: 0, marginTop: 14 }}>
            <span className="note">Im Archiv: {belege ? belege.length : (cfg.count ?? 0)} Beleg(e).</span>
            <div className="spacer" />
            <button className="btn ghost" disabled={busy === "archive"} onClick={loadArchive}>{busy === "archive" ? "Lädt…" : "Archiv anzeigen"}</button>
            <button className="btn" disabled={busy === "save"} onClick={save}>{busy === "save" ? "Speichere…" : "E-Mail-Einstellungen speichern"}</button>
          </div>

          {belege && belege.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table>
                <thead><tr><th>Empfangen</th><th>Von</th><th>Betreff</th><th>Anhänge</th><th></th></tr></thead>
                <tbody>
                  {belege.slice(0, 50).map((b) => (
                    <Fragment key={b.id}>
                    <tr style={{ cursor: "pointer" }} onClick={() => toggleFiles(b.id)} title="Beleg ansehen">
                      <td style={{ whiteSpace: "nowrap" }}>{new Date(b.receivedAt).toLocaleString("de-DE")}</td>
                      <td style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={b.from}>{b.from}</td>
                      <td style={{ maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={b.subject}>{b.subject}</td>
                      <td style={{ textAlign: "center" }}>{(b.attachments || []).length}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button className="btn small" disabled={busy === "files-" + b.id} onClick={(e) => { e.stopPropagation(); toggleFiles(b.id); }}>
                          {busy === "files-" + b.id ? "Lädt…" : (detail?.id === b.id ? "Schließen" : "Ansehen")}
                        </button>
                      </td>
                    </tr>
                    {detail?.id === b.id && (
                      <tr>
                        <td colSpan={5} style={{ background: "var(--raised-2, rgba(255,255,255,.03))" }}>
                          <div style={{ padding: "6px 2px" }}>
                            <div className="note" style={{ marginBottom: 6 }}>
                              <strong>📄 PDF = der lesbare Beleg</strong> (zum Anschauen/Buchen). <strong>✉️ .eml = nur das technische Original</strong> (Roh-Nachweis, zeigt im Schnell-Viewer oft nur die Kopfzeilen – mit „Mail" öffnen für den Inhalt).
                              <br />Klick lädt die Datei in deinen Ordner „Downloads" – dort mit Doppelklick öffnen.
                              <br />Revisionssicher abgelegt · Prüfsumme (SHA-256): <code style={{ fontSize: 11 }}>{b.sha256}</code>
                            </div>
                            {detail.files.length === 0 && <p className="note">Keine abgelegten Dateien gefunden.</p>}
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                              {detail.files.map((f) => (
                                <button key={f.name} className="btn small" disabled={dlBusy === f.name} onClick={() => openOne(b.id, f.name)} title={f.name}>
                                  {dlBusy === f.name ? "Lädt…" : fileLabel(f.name)} <span className="muted" style={{ fontWeight: 400 }}>· {fmtKB(f.size)}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {belege && belege.length === 0 && <p className="note" style={{ marginTop: 8 }}>Noch keine Belege empfangen.</p>}

          {err && <p className="error-text" style={{ marginTop: 10 }}>{err}</p>}
          {msg && <p className="note" style={{ color: "var(--green)", marginTop: 10 }}>{msg}</p>}
        </>
      )}
    </div>
  );
}
