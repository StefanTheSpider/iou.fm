import { useState, useRef } from "react";
import { parseAmount, formatEur } from "../lib/money.js";
import { validateIban, cleanIban, formatIban, inspectIban } from "../lib/iban.js";
import BufferedInput from "./BufferedInput.jsx";
import { buildSepaXml, downloadXml } from "../lib/sepa.js";
import { extractInvoice } from "../lib/invoicePdf.js";
import { fetchMailInvoices } from "../lib/mailInvoices.js";
import EbicsSendButton from "./EbicsSendButton.jsx";
import { toast, toastError } from "../lib/toast.js";
import { announceSepaCreated } from "../lib/billing.js";
import { BereitsBezahltError, konfliktText, rechnungsCents } from "../lib/zahlregister.js";
import { istSepaUeberweisung, parseSepaUeberweisung, ordneZu } from "../lib/sepaAbgleich.js";
import { rechnungVerweis, rechnungPdfLaden, pdfSpeichern, proformaKandidaten, hatPdf } from "../lib/rechnungPdf.js";
import { ablageEingerichtet, ablageSchreiben, ablageVerschieben, ablageOeffnen, ablageTeile, eingangTeile } from "../lib/ablage.js";

const today = () => new Date().toISOString().slice(0, 10);
const deDate = (iso) => (iso ? String(iso).split("-").reverse().join(".") : "—");
const norm = (n) => String(n ?? "").trim();

// B2B: Die Rechnungsnummer MUSS im Verwendungszweck stehen (Zahlungszuordnung läuft
// darüber). Steht sie nicht drin, wird sie vorangestellt – so übersteht sie auch die
// 140-Zeichen-Kürzung von SEPA.
function purposeWithInvoiceNo(purpose, invoiceNumber) {
  const inv = String(invoiceNumber || "").trim();
  const p = String(purpose || "").trim();
  if (!inv) return p || "Rechnung";
  if (p.toLowerCase().includes(inv.toLowerCase())) return p || `Rechnung ${inv}`;
  return p ? `Rechnung ${inv} – ${p}` : `Rechnung ${inv}`;
}

// Dublettenschlüssel: dieselbe Rechnung = gleiche Rechnungsnr + IBAN + Betrag (Cent).
function invoiceKey(invoiceNumber, iban, amountCents) {
  return `${String(invoiceNumber || "").toLowerCase().trim()}|${String(iban || "").replace(/\s/g, "").toUpperCase()}|${Math.round(amountCents || 0)}`;
}
const keyMeaningful = (invoiceNumber, iban) => !!(String(invoiceNumber || "").trim() || String(iban || "").trim());
const rowKey = (r) => invoiceKey(r.invoiceNumber, r.iban, Math.round(parseFloat(r.amount || 0) * 100));

// ArrayBuffer -> Base64 (chunk-weise, damit auch größere PDFs nicht den Stack sprengen).
function bufToB64(buf) {
  let bin = ""; const b = new Uint8Array(buf); const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) bin += String.fromCharCode.apply(null, b.subarray(i, i + chunk));
  return btoa(bin);
}

// Rechnungs-Modul: PDFs einlesen -> Zahlungsdaten prüfen -> eine SEPA-Datei.
// Standard ohne KI: E-Rechnung/Heuristik + Lieferanten-Gedächtnis + Review.
export default function Rechnungen({ data, updateData, canPay = true, userName = "", ebicsAllowed = false, onSendBelege = null, onUploadBelege = null, onSendRechnungBelege = null, mailbox = null, onRegisterPaid = null }) {
  const ablage = data.config?.ablage || null;   // Zielordner (Dropbox/Drive/…), vom Admin einmal festgelegt
  const accounts = data.accounts || [];
  const rows = data.invoices || [];
  const creditors = data.creditors || {};          // IBAN -> { name, bic }
  const opts = data.config?.invoiceOpts || {};      // { useDueDate, skonto, approval, autoSendBelege, belegEmail, datevEmail }
  const fileRef = useRef(null);
  const pdfStore = useRef(new Map());               // rowId -> { filename, content(b64) }, nur im Speicher
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fail = (m) => { setError(m); toastError(m); };  // zentral + mittig sichtbar
  const [saved, setSaved] = useState("");
  const [belegMsg, setBelegMsg] = useState("");
  const [scan, setScan] = useState("");             // OCR-Fortschritt (gescannte PDFs)
  const [mailBusy, setMailBusy] = useState(false);  // E-Mail-Eingang wird manuell geprüft
  const [drag, setDrag] = useState(false);          // Drag-&-Drop-Hervorhebung
  const [lastSepa, setLastSepa] = useState(null);   // { xml, filename, batchId } – für EBICS-Versand
  const [showModal, setShowModal] = useState(false);
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [sepaBusy, setSepaBusy] = useState(false);   // zentrale Buchung läuft
  const [abgleich, setAbgleich] = useState(null);    // eingelesene SEPA-Datei → Vorschlag
  const [bezahltFuer, setBezahltFuer] = useState(null); // Rechnung, für die „Bereits bezahlt“ geöffnet ist
  const [confirmDel, setConfirmDel] = useState(null);
  const [warn, setWarn] = useState(null);           // Doppelzahlungs-Warnung
  const [fStatus, setFStatus] = useState("offen");

  const setInvoices = (fn) => updateData((d) => ({ ...d, invoices: fn(d.invoices || []) }));
  const patchRow = (id, patch) => setInvoices((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: Date.now() } : r)));
  const removeRow = (id) => {
    // SICHERHEITSNETZ: bezahlte (erledigte) Rechnungen werden NIEMALS gelöscht.
    const row = (data.invoices || []).find((x) => x.id === id);
    if (row && row.status === "erledigt") { setConfirmDel(null); return; }
    // Offene Rechnung sofort speichern UND als Lösch-Merker (Tombstone) festschreiben,
    // damit sie nach Update/Sync nicht über die additive Zusammenführung wieder reinkommt.
    updateData((d) => ({
      ...d,
      invoices: (d.invoices || []).filter((x) => x.id !== id),
      deletedIds: Array.from(new Set([...(d.deletedIds || []), id])).slice(-10000),
      // ZWEITER WEG: Per E-Mail importierte Rechnungen würden vom Beleg-Importer immer
      // wieder neu eingelesen, solange die Mail im Archiv liegt. Beim Löschen markieren wir
      // den Beleg daher dauerhaft als „gesehen" – so kommt er NICHT als neue Rechnung zurück.
      invoiceMailSeen: row?.belegId
        ? Array.from(new Set([...(d.invoiceMailSeen || []), row.belegId])).slice(-3000)
        : (d.invoiceMailSeen || []),
    }), true);
    setConfirmDel(null);
  };

  // Bereits bezahlte Rechnungsnummern (aus früheren Rechnungs-Batches).
  const paidSet = new Set(
    (data.batches || []).filter((b) => b.kind === "rechnung")
      .flatMap((b) => (b.payments || []).map((p) => norm(p.invoiceNumber).toLowerCase()).filter(Boolean))
  );
  // Fallback-Schlüssel „Lieferant|Betrag" – erkennt Dubletten auch ohne Rechnungsnummer.
  const paidPairs = new Set(
    (data.batches || []).filter((b) => b.kind === "rechnung")
      .flatMap((b) => (b.payments || []).map((p) => (p.name && p.amountCents ? `${String(p.name).toLowerCase().trim()}|${p.amountCents}` : "")).filter(Boolean))
  );

  async function ibanMeta(iban) {
    const v = validateIban(iban);
    if (!v.ok) return { ibanValid: false, ibanReason: v.reason || "ungültig", bic: "" };
    let bic = "";
    try { bic = (await inspectIban(iban, { online: false })).bic || ""; } catch { /* offline */ }
    return { ibanValid: true, ibanReason: "", bic };
  }

  // SEPA-Datei einlesen → passende offene Rechnungen vorschlagen (Bestätigung im Dialog).
  async function sepaDateiAbgleichen(filename, xml) {
    if (!canPay) { fail("Nur Admins können eine SEPA-Datei abgleichen."); return; }
    let datei;
    try { datei = parseSepaUeberweisung(xml); } catch (e) { fail(e.message); return; }
    const offen = computed.filter(({ r }) => r.status === "offen" && canSee(r))
      .map(({ r, cents }) => ({ r, centsVoll: rechnungsCents(r), centsZahlbar: cents }));
    const { treffer, ohneTreffer } = ordneZu(datei.payments, offen);
    setAbgleich({ filename, xml, datei, treffer, ohneTreffer });
  }
  async function abgleichBestaetigen() {
    const a = abgleich; if (!a || sepaBusy) return;
    const rowsList = a.treffer.map((t) => t.r);
    if (!rowsList.length) { setAbgleich(null); return; }
    const batchId = crypto.randomUUID();
    const sum = a.treffer.reduce((n, t) => n + t.payment.amountCents, 0);
    const batch = {
      id: batchId, kind: "rechnung", createdAt: today(), execDate: a.datei.execDate || today(), createdBy: userName, importiert: true,
      accountLabel: "aus eingereichter SEPA-Datei", count: a.treffer.length, sumCents: sum, filename: a.filename, xml: a.xml,
      payments: a.treffer.map(({ payment: p, r }) => ({ name: p.name || r.creditorName, iban: p.iban, amountCents: p.amountCents, purpose: p.purpose, invoiceNumber: r.invoiceNumber, note: r.note })),
      rechnungen: rowsList.map(rechnungVerweis),
    };
    setSepaBusy(true);
    const gebucht = await zentralBuchen(batchId, rowsList, "import", batch);
    setSepaBusy(false);
    setAbgleich(null);
    if (!gebucht) return;
    const ids = new Set(rowsList.map((r) => r.id));
    const now = Date.now();
    updateData((dd) => ({
      ...dd,
      invoices: (dd.invoices || []).map((r) => ids.has(r.id) ? { ...r, status: "erledigt", selected: false, erledigtAm: a.datei.execDate || today(), batchId, bezahltVon: userName, updatedAt: now } : r),
      batches: [batch, ...(dd.batches || []).filter((b) => b.id !== batchId)],
    }), true);
    setError("");
    setSaved(`✓ ${rowsList.length} Rechnung${rowsList.length === 1 ? "" : "en"} aus „${a.filename}" als bezahlt archiviert – auf allen Geräten. Keine neue SEPA-Datei erstellt.`);
    belegeNachLauf(batchId, rowsList);
    ablegen(rowsList, a.datei.execDate || today(), batchId);
  }

  async function addFiles(fileList) {
    setError(""); setBusy(true);
    const ownNames = accounts.flatMap((a) => [a.name, a.label]).filter(Boolean);
    const ownIbans = accounts.map((a) => a.iban).filter(Boolean);
    // Bereits vorhandene Rechnungen (Dublettenprüfung), wird im Lauf ergänzt.
    const seen = new Set((rows || []).map(rowKey).filter((k) => k !== "||0"));
    let dup = 0; let ignored = 0;
    const neueZeilen = []; let pdfFehler = 0;
    try {
      for (const file of Array.from(fileList || [])) {
        // Unterstützt: PDF (inkl. ZUGFeRD) und reine XRechnung-XML. Alles andere: zählen & melden.
        if (!/\.(pdf|xml)$/i.test(file.name)) { ignored++; continue; }
        // Bereits bei der Bank eingereichte SEPA-Überweisungsdatei? → keine Rechnung, sondern Abgleich:
        // die darin bezahlten Rechnungen ins Archiv (gegen Doppelzahlung).
        if (/\.xml$/i.test(file.name)) {
          let txt = ""; try { txt = await file.text(); } catch { /* weiter als Rechnung */ }
          if (istSepaUeberweisung(txt)) { await sepaDateiAbgleichen(file.name, txt); continue; }
        }
        let ex;
        const onOcrProgress = (p) => setScan(`🔎 „${file.name}": Texterkennung läuft … ${Math.round((p || 0) * 100)}%`);
        try { ex = await extractInvoice(file, { ownNames, ownIbans, onOcrProgress }); }
        catch (e) {
          // SUPERSAFE: Auslesen gescheitert → trotzdem IMMER eine (leere) Zeile anlegen,
          // damit jede reingezogene Rechnung verarbeitet werden kann (manuell ausfüllbar).
          ex = { source: "manuell", fileName: file.name, hasText: false, creditorName: "", iban: "", bic: "", amountCents: 0, invoiceNumber: "", dueDate: "", ibans: [], noIban: true, paidHint: false, _err: e.message };
        }
        setScan("");
        const iban = ex.iban ? cleanIban(ex.iban) : "";
        const invoiceNumber = ex.invoiceNumber || "";
        const key = invoiceKey(invoiceNumber, iban, ex.amountCents);
        if (keyMeaningful(invoiceNumber, iban) && seen.has(key)) { dup++; continue; } // Dublette → nicht erneut speichern
        const known = creditors[iban];
        const meta = iban ? await ibanMeta(iban)
          : { ibanValid: false, bic: "", ibanReason: ex._err ? "Konnte nicht automatisch ausgelesen werden – bitte Felder manuell ausfüllen."
              : ex.paidHint ? "Laut Beleg evtl. bereits bezahlt (z. B. PayPal/Karte) – bitte prüfen."
              : ex.noIban ? "Keine IBAN/Bankverbindung gefunden – nicht per SEPA zahlbar." : "" };
        const creditorName = (known?.name) || ex.creditorName || "";
        const row = {
          id: crypto.randomUUID(), fileName: ex.fileName || file.name, source: ex.source || "heuristik",
          creditorName, iban, ibanValid: meta.ibanValid, ibanReason: meta.ibanReason,
          bic: meta.bic || ex.bic || known?.bic || "",
          amount: ex.amountCents ? (ex.amountCents / 100).toFixed(2) : "",
          invoiceNumber, dueDate: ex.dueDate || "",
          purpose: `Rechnung ${invoiceNumber}${creditorName ? " " + creditorName : ""}`.trim(),
          skontoPct: ex.skontoPct || "", note: "", status: "offen", selected: true, checked: false,
          // E-Rechnung: Prüfergebnis nach EN 16931 + Kerndaten für die lesbare Ansicht.
          ...(ex.validation ? { eValidation: { ok: ex.validation.ok, label: ex.validation.label, errors: ex.validation.errors.slice(0, 20), warnings: ex.validation.warnings.slice(0, 20), profile: ex.validation.profile } } : {}),
          ...(ex.einvoice ? { eInvoice: { syntax: ex.einvoice.syntax, profile: ex.einvoice.profile, typeCode: ex.einvoice.typeCode, issueDate: ex.einvoice.issueDate, currency: ex.einvoice.currency, seller: ex.einvoice.seller, buyer: ex.einvoice.buyer, lines: ex.einvoice.lines.slice(0, 500), taxes: ex.einvoice.taxes, totals: ex.einvoice.totals, period: ex.einvoice.period, payment: { ...ex.einvoice.payment } } } : {}),
          createdBy: userName || "—", createdByRole: canPay ? "admin" : "user", createdAt: today(),
          ...((ex.proforma || /pro\s*-?\s*forma/i.test(file.name)) ? { proforma: true } : {}),
        };
        if (keyMeaningful(invoiceNumber, iban)) seen.add(key);
        try {
          const ab = await file.arrayBuffer();
          pdfStore.current.set(row.id, { filename: row.fileName, content: bufToB64(ab) });
          // PDF sofort in den gemeinsamen Ablage-Ordner (Unterordner „Eingang“) → jeder Rechner findet es dort.
          if (ablageEingerichtet(ablage)) {
            try { row.ablagePfad = await ablageSchreiben(ablage, eingangTeile(row, today()), new Uint8Array(ab)); }
            catch { pdfFehler++; }
          }
        } catch { /* egal */ }
        neueZeilen.push(row);
        if (ex.paidHint) setWarn({ row, reason: "paid_ext" });
        else if (ex.noIban) setWarn({ row, reason: "noiban" });
        else if (invoiceNumber && paidSet.has(invoiceNumber.toLowerCase())) setWarn({ row, reason: "paid" });
        else if (ex.amountCents && creditorName && paidPairs.has(`${creditorName.toLowerCase().trim()}|${ex.amountCents}`)) setWarn({ row, reason: "paidPair" });
      }
      // Sofort speichern und an alle Geräte übertragen – sonst liegen reingezogene Rechnungen nur
      // ungespeichert auf diesem einen Rechner, und die Kollegen sehen sie nicht.
      const notes = [];
      if (dup) notes.push(`${dup} bereits vorhandene Rechnung(en) übersprungen (gleiche Nr. + IBAN + Betrag)`);
      if (pdfFehler) notes.push(`${pdfFehler} PDF(s) konnten nicht im Ablage-Ordner gespeichert werden (Ordner auf diesem Rechner erreichbar?) – sie liegen vorerst nur in dieser Sitzung`);
      if (ignored) notes.push(`${ignored} Datei(en) ignoriert – es werden nur PDF und XRechnung-XML unterstützt`);
      if (notes.length) setError(notes.join(" · ") + ".");
    } finally {
      // Auch bei einem Fehler mittendrin: alles bis dahin Gelesene speichern.
      if (neueZeilen.length) { const rows = neueZeilen.slice().reverse(); updateData((d) => ({ ...d, invoices: [...rows, ...(d.invoices || [])] }), true); }
      setBusy(false); if (fileRef.current) fileRef.current.value = "";
    }
  }

  // Eingegangene Rechnungen (per E-Mail an die belege-Adresse weitergeleitet) aus dem
  // Beleg-Archiv laden, LOKAL einlesen (E-Rechnung exakt, sonst Heuristik) und als
  // Entwürfe vorbereiten. Nicht-Rechnungen (Tickets, Bestellbestätigungen ohne IBAN)
  // werden übersprungen; Belege werden nur einmal verarbeitet.
  // Manuelles „E-Mail-Eingang prüfen": liest neu weitergeleitete Rechnungen über dieselbe
  // Lib ein wie der App-Hintergrund-Sync. Der automatische Import läuft app-weit (App.jsx) –
  // beim Öffnen dieses Tabs sind die Rechnungen i. d. R. schon da; dies ist nur die manuelle
  // Sofort-Prüfung mit Rückmeldung.
  async function importMailInvoices() {
    if (!mailbox) return;
    setError(""); setSaved(""); setScan("Suche eingegangene Rechnungen …");
    try {
      const { newRows, newSeen, dup, failed } = await fetchMailInvoices({
        mailbox, invoices: rows, creditors, accounts, seenIds: data.invoiceMailSeen || [], batches: data.batches || [],
      });
      if (newRows.length || newSeen.length) {
        updateData((d) => ({
          ...d,
          invoices: [...newRows, ...(d.invoices || [])],
          invoiceMailSeen: [...((d.invoiceMailSeen) || []), ...newSeen].slice(-3000),
        }), true);
      }
      setScan("");
      const failNote = failed ? ` · ⚠ ${failed} Datei(en) nicht lesbar` : "";
      if (newRows.length) setSaved(`✓ ${newRows.length} neue Rechnung${newRows.length === 1 ? "" : "en"} eingelesen${dup ? ` · ${dup} Dublette(n) übersprungen` : ""}${failNote} – bitte unten prüfen, dann auszahlen.`);
      else if (newSeen.length) setSaved(`${newSeen.length} weitergeleitete(r) Beleg(e) eingegangen, aber ohne zahlbare IBAN (z. B. Tickets, PayPal/Karte) – liegen im Beleg-Archiv.`);
      else if (failed) fail(`${failed} eingegangene Datei(en) konnten nicht gelesen werden (beschädigt oder Server nicht erreichbar). Bitte erneut versuchen.`);
      else if (dup) setSaved(`Keine neuen Rechnungen – ${dup} bereits vorhandene übersprungen (gleiche Nr. + IBAN + Betrag).`);
      else setSaved("Keine neuen Belege im E-Mail-Eingang gefunden. (Schon eingelesene werden nicht erneut angezeigt.)");
    } catch (e) {
      setScan(""); fail("E-Mail-Eingang konnte nicht geladen werden: " + (e.message || ""));
    }
  }

  async function onIbanChange(id, value) {
    patchRow(id, { iban: value });
    const meta = await ibanMeta(value);
    patchRow(id, meta);
  }

  function rowCents(r) {
    const base = parseAmount(r.amount).cents;
    const sk = Number(r.skontoPct) || 0;
    return opts.skonto && sk > 0 ? Math.round(base * (1 - sk / 100)) : base;
  }
  // Eine Rechnung ist erst zahlbar, wenn sie als GEPRÜFT markiert wurde (r.checked).
  // So landet nichts Ungeprüftes in der SEPA-Datei oder im EBICS-Versand.
  // Sichtbarkeit: Von Admins geladene Rechnungen sehen NUR Admins – nicht Mitarbeiter
  // (auch nicht im Archiv, das Rechnungs-Batches ohnehin nur Admins zeigt). Per E-Mail
  // eingegangene Belege („E-Mail-Eingang") sind für alle sichtbar.
  const adminLoaded = (r) => r.createdByRole === "admin" || (!r.createdByRole && r.createdBy && r.createdBy !== "E-Mail-Eingang");
  const canSee = (r) => canPay || !adminLoaded(r);
  // Pflichtfeld-Prüfung: auch „Geprüft = Ja" darf NICHT auszahlbar machen, wenn etwas fehlt
  // (z. B. Lieferant nicht erkannt). block = { field, msg } für rote Markierung + Meldung.
  // IBAN LIVE prüfen statt dem gespeicherten `r.ibanValid` zu vertrauen (kann von einem anderen
  // Gerät/älteren Stand fälschlich „ungültig" sein, obwohl die IBAN gültig ist).
  const blockOf = (r, cents) => !validateIban(r.iban).ok ? { field: "iban", msg: "IBAN fehlt oder ist ungültig" }
    : !(cents > 0) ? { field: "amount", msg: "Betrag fehlt" }
    : !String(r.creditorName || "").trim() ? { field: "creditor", msg: "Lieferant fehlt" } : null;
  const computed = rows.map((r) => {
    const cents = rowCents(r);
    const block = blockOf(r, cents);
    return { r, cents, block, eligible: r.status === "offen" && r.selected !== false && r.checked === true && !block };
  });
  const visibleAll = computed.filter(({ r }) => canSee(r));
  const eligible = visibleAll.filter((c) => c.eligible);
  const sumEligible = eligible.reduce((s, c) => s + c.cents, 0);
  const visible = visibleAll.filter(({ r }) => fStatus === "alle" || r.status === fStatus);
  // Wie viele offene Rechnungen warten noch auf die Prüfung? (Banner-Hinweis, nur Sichtbare)
  const toCheck = visibleAll.filter(({ r }) => r.status === "offen" && !r.checked).length;
  // Wer darf prüfen & an den Steuerberater weiterleiten? Admins immer; sonst nur Mitarbeiter,
  // die in den Stammdaten freigeschaltet sind (config.invoiceReviewers) – case-insensitiv.
  const mayReview = canPay || (data.config?.invoiceReviewers || []).some((x) => String(x).toLowerCase() === String(userName).toLowerCase());

  function defaultExecDate() {
    if (opts.useDueDate) {
      const due = eligible.map((c) => c.r.dueDate).filter(Boolean).sort();
      if (due.length) return due[0] < today() ? today() : due[0]; // nie in der Vergangenheit
    }
    return today();
  }

  // Manuell: alle aktuell geladenen Rechnungs-PDFs SOFORT an Steuerberater mailen
  // (unabhängig von Zahlung/SEPA-Lauf). Versand geht serverseitig von der freigegebenen
  // DATEV-Absenderadresse raus.
  async function sendBelegeNow() {
    setError("");
    if (!onSendBelege) { setBelegMsg("Beleg-Versand ist in dieser Ansicht nicht verfügbar."); return; }
    const files = rows.map((r) => pdfStore.current.get(r.id)).filter(Boolean);
    if (!files.length) {
      setBelegMsg("Keine PDF-Belege im Speicher. Bitte die Rechnungs-PDFs in dieser Sitzung (erneut) laden, dann senden.");
      return;
    }
    setBelegMsg(`Sende ${files.length} Beleg(e) an Steuerberater …`);
    try {
      const res = await onSendBelege({ files, subject: `Rechnungsbelege (${files.length})` });
      setBelegMsg(`✓ ${res?.sent || files.length} Beleg(e) an Steuerberater gesendet.`);
    } catch (e) {
      const m = e.message || "";
      const msg = /Empfänger|recipient/i.test(m)
        ? "Kein Empfänger hinterlegt – trage Steuerberater unter Stammdaten → Belege & Buchhaltung ein."
        : "Beleg-Versand fehlgeschlagen: " + m;
      setBelegMsg(msg); toastError(msg);
    }
  }

  // „Schon bezahlt": nur an Steuerberater weiterleiten (für die Buchhaltung),
  // aber NICHT erneut zur Zahlung aufnehmen → Zeile abwählen, damit sie nicht in die SEPA-Datei kommt.
  async function forwardOnlyToDatev(row) {
    setWarn(null); setError("");
    patchRow(row.id, { selected: false }); // sicher von der Zahlung ausschließen
    if (!onSendBelege) { setBelegMsg("Beleg-Versand ist in dieser Ansicht nicht verfügbar."); return; }
    const f = pdfStore.current.get(row.id);
    if (!f) { setBelegMsg("PDF nicht mehr im Speicher – bitte die Rechnung in dieser Sitzung erneut laden und dann manuell an den Steuerberater senden."); return; }
    setBelegMsg("Sende an Steuerberater (nicht zur Zahlung) …");
    try {
      const res = await onSendBelege({ files: [f], subject: `Beleg (bereits bezahlt): ${row.invoiceNumber || row.creditorName || row.fileName || ""}` });
      const toTxt = (res?.to || []).join(", ");
      setBelegMsg(`✓ ${res?.sent || 1} Beleg an den Steuerberater gesendet${toTxt ? ` → ${toTxt}` : ""} – nicht zur Zahlung hinzugefügt.`);
    } catch (e) {
      const m = e.message || "";
      const msg = /Empfänger|recipient/i.test(m)
        ? "Kein Empfänger hinterlegt – trage Steuerberater unter Stammdaten → Belege & Buchhaltung ein."
        : "Beleg-Versand fehlgeschlagen: " + m;
      setBelegMsg(msg); toastError(msg);
    }
  }

  // Belege (PDF/XML) zu Rechnungen holen: aus dieser Sitzung ODER – bei per E-Mail eingegangenen
  // Rechnungen – aus dem Beleg-Archiv am Hub (auch nach Neustart / auf einem anderen Gerät).
  async function belegeZu(rowsList) {
    const out = [];
    for (const r of rowsList) {
      const mem = pdfStore.current.get(r.id);
      if (mem) { out.push({ row: r, file: mem }); continue; }
      if (r.ablagePfad && ablageEingerichtet(ablage)) {
        try { const { ablageLesen } = await import("../lib/ablage.js"); const bytes = await ablageLesen(ablage, r.ablagePfad); out.push({ row: r, file: { filename: r.fileName || "Rechnung.pdf", content: bufToB64(bytes) } }); continue; }
        catch { /* weiter mit Mail-Archiv */ }
      }
      if (!mailbox || !r.belegId) continue;
      try {
        const files = await mailbox.files(r.belegId);
        const want = String(r.fileName || "").toLowerCase();
        const f = files.find((x) => want && String(x.name).toLowerCase().endsWith(want))
          || files.find((x) => /\.(pdf|xml)$/i.test(x.name) && !/_beleg\.pdf$/i.test(x.name))
          || files.find((x) => /_beleg\.pdf$/i.test(x.name));
        if (!f) continue;
        const ab = await mailbox.fileBytes(r.belegId, f.name);
        out.push({ row: r, file: { filename: r.fileName || String(f.name).replace(/^[0-9a-f-]{36}_/i, ""), content: bufToB64(ab) } });
      } catch { /* einzelner Beleg nicht ladbar → Rest trotzdem */ }
    }
    return out;
  }

  // Nach dem Lauf: Belege dauerhaft zum Lauf ablegen (Archiv) und – Standard – an Steuerberater/DATEV.
  // Bereits per E-Mail-Eingang an DATEV weitergeleitete Belege werden nicht doppelt geschickt.
  async function belegeNachLauf(batchId, rowsList) {
    let found = [];
    try { found = await belegeZu(rowsList); } catch { found = []; }
    if (!found.length) { if (rowsList.length) setBelegMsg("Hinweis: Zu diesen Rechnungen liegen keine PDFs vor – bitte bei Bedarf manuell an den Steuerberater geben."); return; }
    if (onUploadBelege) {
      try { await onUploadBelege(batchId, found.map((x) => x.file)); }
      catch { setBelegMsg("Hinweis: Belege konnten nicht dauerhaft im Archiv abgelegt werden."); }
    }
    if (!onSendBelege || opts.autoSendBelege === false) return; // bewusst ausgeschaltet → still
    const schonDa = new Set(data.datevSentIds || []);
    const zuSenden = found.filter((x) => !(x.row.belegId && schonDa.has(x.row.belegId)));
    if (!zuSenden.length) { setBelegMsg("✓ Alle Belege dieses Laufs liegen DATEV/Steuerberater bereits vor."); return; }
    setBelegMsg(`Sende ${zuSenden.length} Beleg(e) an DATEV/Steuerberater …`);
    try {
      const res = await onSendBelege({ files: zuSenden.map((x) => x.file), subject: `Bezahlte Rechnungen (${zuSenden.length})` });
      const ids = zuSenden.map((x) => x.row.belegId).filter(Boolean);
      if (ids.length) updateData((d) => ({ ...d, datevSentIds: Array.from(new Set([...(d.datevSentIds || []), ...ids])).slice(-5000) }), true);
      const toTxt = (res?.to || []).filter(Boolean).join(", ");
      setBelegMsg(`✓ ${res?.sent || zuSenden.length} Beleg(e) an DATEV/Steuerberater gesendet${toTxt ? ` → ${toTxt}` : ""}.`);
    } catch (e) {
      const m = e.message || "";
      if (/Empfänger|recipient|no_recipient/i.test(m)) { setBelegMsg("Belege im Rechnungsarchiv abgelegt. Für den automatischen Versand an DATEV/Steuerberater bitte unter Stammdaten → Belege & Buchhaltung die Empfänger eintragen."); return; }
      const msg = "Beleg-Versand fehlgeschlagen: " + m + " – im Rechnungsarchiv über „An DATEV/Steuerberater senden“ erneut versuchen.";
      setBelegMsg(msg); toastError(msg);
    }
  }

  // Zentral als bezahlt buchen. Gibt true zurück, wenn gebucht; sonst Meldung + false.
  // Bereits woanders bezahlte Rechnungen werden dabei direkt ins Archiv verschoben.
  async function zentralBuchen(batchId, rowsList, source, batch = null) {
    if (!onRegisterPaid) return true; // Demo-Modus
    try {
      await onRegisterPaid({ batchId, source, batch, items: rowsList.map((r) => ({ id: r.id, iban: cleanIban(r.iban), amountCents: rechnungsCents(r), invoiceNumber: r.invoiceNumber })) });
      return true;
    } catch (e) {
      if (e instanceof BereitsBezahltError) {
        const byId = new Map(e.conflicts.map((c) => [c.id, c]));
        updateData((d) => ({ ...d, invoices: (d.invoices || []).map((r) => {
          const c = byId.get(r.id);
          return c && r.status !== "erledigt" ? { ...r, status: "erledigt", selected: false, erledigtAm: new Date(c.at || Date.now()).toISOString().slice(0, 10), batchId: r.batchId || c.paidIn, bezahltVon: c.by || "", updatedAt: Date.now() } : r;
        }) }), true);
        fail(konfliktText(e.conflicts, rowsList));
        return false;
      }
      fail(`Keine SEPA-Datei erstellt: ${e.message} Ohne Verbindung kann iou.fm nicht sicherstellen, dass die Rechnungen nicht schon von jemand anderem bezahlt werden. Bitte Internet prüfen und erneut versuchen.`);
      return false;
    }
  }

  async function createSepa(accountId, execDate) {
    if (sepaBusy) return;
    const account = accounts.find((a) => a.id === accountId);
    if (!account || !validateIban(account.iban).ok) { fail("Bitte gültiges Auftraggeberkonto wählen."); return; }
    if (!eligible.length) { fail("Keine zahlbaren Rechnungen ausgewählt."); return; }
    const eligibleRows = eligible.map((c) => c.r); // vor dem Status-Update merken (für Beleg-Versand)
    const payments = eligible.map(({ r, cents }) => ({
      name: r.creditorName || "Empfänger", iban: cleanIban(r.iban), bic: r.bic, amountCents: cents,
      purpose: purposeWithInvoiceNo(r.purpose, r.invoiceNumber), endToEndId: r.invoiceNumber || "NOTPROVIDED",
      invoiceNumber: r.invoiceNumber, dueDate: r.dueDate, note: r.note,
    }));
    let xml;
    try { xml = buildSepaXml({ debtor: { name: account.name, iban: account.iban, bic: account.bic }, executionDate: execDate, payments, category: null }); }
    catch (e) { fail(e.message || "SEPA-Datei konnte nicht erstellt werden."); return; }
    const [y, m, d] = execDate.split("-");
    const filename = `${d}_${m}_${y.slice(2)}_Rechnungen_SEPA.xml`;
    const batchId = crypto.randomUUID();
    const sum = sumEligible;

    const batch = {
      id: batchId, kind: "rechnung", createdAt: today(), execDate, createdBy: userName,
      accountLabel: account.label, count: payments.length, sumCents: sum, filename, xml,
      payments: payments.map((p) => ({ name: p.name, iban: p.iban, amountCents: p.amountCents, purpose: p.purpose, invoiceNumber: p.invoiceNumber, note: p.note })),
      rechnungen: eligibleRows.map(rechnungVerweis),
    };

    // 1) ZUERST zentral archivieren (inkl. verschlüsseltem Lauf). Klappt das nicht → KEINE Datei.
    //    Ist eine Rechnung schon in einer anderen SEPA-Datei → keine zweite Datei.
    setSepaBusy(true);
    const gebucht = await zentralBuchen(batchId, eligibleRows, "sepa", batch);
    setSepaBusy(false);
    if (!gebucht) { setShowModal(false); return; }

    // 2) Erst jetzt die Datei ausgeben und lokal archivieren.
    downloadXml(xml, filename);
    const ids = new Set(eligibleRows.map((r) => r.id));
    const newCreditors = { ...creditors };
    for (const r of eligibleRows) if (r.iban && validateIban(r.iban).ok) newCreditors[cleanIban(r.iban)] = { name: r.creditorName, bic: r.bic };
    const now = Date.now();
    updateData((dd) => ({
      ...dd,
      invoices: (dd.invoices || []).map((r) => ids.has(r.id) ? { ...r, status: "erledigt", selected: false, erledigtAm: today(), batchId, bezahltVon: userName, updatedAt: now } : r),
      creditors: newCreditors,
      batches: [batch, ...(dd.batches || []).filter((b) => b.id !== batchId)],
    }), true);
    announceSepaCreated(batchId, payments.length); // Abrechnung: nur die Anzahl der Zahlungen
    setShowModal(false); setError(""); setBelegMsg("");
    setSaved(`✓ „${filename}" gespeichert (Ordner „Downloads"). ${payments.length} Rechnung${payments.length === 1 ? "" : "en"}, Summe ${formatEur(sum)} – auf allen Geräten als bezahlt archiviert.`);
    setLastSepa({ xml, filename, batchId });

    // 3) Belege zum Lauf ablegen und an DATEV/Steuerberater, PDFs in den Ablage-Ordner (Monat der Zahlung).
    belegeNachLauf(batchId, eligibleRows);
    ablegen(eligibleRows, execDate || today(), batchId);
  }

  // Bezahlte Rechnungen im Ablage-Ordner ablegen: <Jahr>/<Jahr-Monat>/<Datum>_<Lieferant>_<Nr>.pdf.
  // Aus „Eingang“ verschieben, sonst aus dieser Sitzung bzw. dem Mail-Eingang schreiben. Wirft nie.
  async function ablegen(rowsList, datum, batchId, proforma = null) {
    if (!ablageEingerichtet(ablage) || !rowsList.length) return;
    const pfade = {}; let fehler = 0;
    for (const r of rowsList) {
      const nach = ablageTeile(r, datum, proforma);
      try {
        if (r.ablagePfad && /^Eingang\//.test(r.ablagePfad)) pfade[r.id] = await ablageVerschieben(ablage, r.ablagePfad, nach);
        else if (!r.ablagePfad) {
          const [f] = await belegeZu([r]);
          if (f) pfade[r.id] = await ablageSchreiben(ablage, nach, f.file.content); else fehler++;
        }
      } catch { fehler++; }
    }
    const ids = Object.keys(pfade);
    if (ids.length) {
      updateData((dd) => ({
        ...dd,
        invoices: (dd.invoices || []).map((x) => (pfade[x.id] ? { ...x, ablagePfad: pfade[x.id], updatedAt: Date.now() } : x)),
        batches: (dd.batches || []).map((b) => (b.id === batchId ? { ...b, rechnungen: (b.rechnungen || []).map((v) => (pfade[v.id] ? { ...v, ablagePfad: pfade[v.id] } : v)) } : b)),
      }), true);
    }
    if (fehler) toastError(`${fehler} Rechnung(en) konnten nicht im Ablage-Ordner abgelegt werden (PDF nicht auf diesem Rechner oder Ordner nicht erreichbar).`);
  }

  // Archiv-Eintrag für Rechnungen, die OHNE SEPA-Datei als bezahlt abgelegt werden.
  function ohneSepaBatch(batchId, rowsList, proforma) {
    const sum = rowsList.reduce((n, r) => n + rechnungsCents(r), 0);
    return {
      id: batchId, kind: "rechnung", createdAt: today(), execDate: today(), createdBy: userName, ohneDatei: true, bereitsBezahlt: true,
      accountLabel: proforma ? `bezahlt über Proforma ${proforma.invoiceNumber || proforma.fileName || ""}`.trim() : "bereits bezahlt (ohne SEPA-Datei)",
      count: rowsList.length, sumCents: sum, filename: "", xml: "",
      payments: rowsList.map((r) => ({ name: r.creditorName, iban: cleanIban(r.iban || ""), amountCents: rechnungsCents(r), purpose: "bereits bezahlt", invoiceNumber: r.invoiceNumber, note: r.note })),
      rechnungen: rowsList.map(rechnungVerweis),
      ...(proforma ? { proforma: { ...rechnungVerweis(proforma), batchId: proforma.batchId || "" } } : {}),
    };
  }

  // „Bereits bezahlt“ für EINE Rechnung: prüfen + als bezahlt ablegen in einem Schritt, optional mit
  // Zuordnung zur Proforma, über die bezahlt wurde. Danach: Rechnungsarchiv + DATEV/Steuerberater.
  async function bereitsBezahlt(r, proforma) {
    if (sepaBusy) return false;
    const batchId = crypto.randomUUID();
    const batch = ohneSepaBatch(batchId, [r], proforma);
    setSepaBusy(true);
    const gebucht = await zentralBuchen(batchId, [r], "manuell", batch);
    setSepaBusy(false);
    if (!gebucht) return false;
    const now = Date.now();
    updateData((dd) => ({
      ...dd,
      invoices: (dd.invoices || []).map((x) => {
        if (x.id === r.id) return { ...x, checked: true, checkedBy: x.checkedBy || userName || "—", checkedAt: x.checkedAt || today(), status: "erledigt", erledigtAm: today(), bereitsBezahlt: true, selected: false, batchId, bezahltVon: userName, proformaId: proforma?.id || null, updatedAt: now };
        if (proforma && x.id === proforma.id) return { ...x, endrechnungId: r.id, updatedAt: now };
        return x;
      }),
      batches: [batch, ...(dd.batches || []).filter((b) => b.id !== batchId)],
    }), true);
    setError("");
    setSaved(`✓ „${r.creditorName || "Rechnung"}${r.invoiceNumber ? " " + r.invoiceNumber : ""}" als bereits bezahlt ins Rechnungsarchiv gelegt${proforma ? ` (über Proforma ${proforma.invoiceNumber || proforma.fileName || ""})` : ""}.`);
    belegeNachLauf(batchId, [r]);
    ablegen([r], today(), batchId, proforma);
    return true;
  }

  async function pdfOeffnen(r) {
    try {
      if (r.ablagePfad && ablageEingerichtet(ablage)) { await ablageOeffnen(ablage, r.ablagePfad); return; }
      pdfSpeichern(await rechnungPdfLaden(r, { mailbox, lokal: pdfStore.current.get(r.id) })); toast("PDF im Ordner „Downloads“ gespeichert.");
    }
    catch (e) { toastError(e.message || "PDF konnte nicht geladen werden."); }
  }

  // Bereits anderweitig bezahlt (z. B. SEPA-Datei schon bei der Bank eingereicht, aber der Status kam nicht an):
  // ausgewählte Rechnungen ins Archiv („erledigt") schieben – OHNE neue SEPA-Datei, also ohne Doppelzahlung.
  async function markPaidWithoutFile() {
    if (sepaBusy) return;
    if (!eligible.length) { fail("Keine Rechnungen ausgewählt."); return; }
    const rowsList = eligible.map((c) => c.r);
    const batchId = crypto.randomUUID();
    const batch = ohneSepaBatch(batchId, rowsList, null);
    setSepaBusy(true);
    const gebucht = await zentralBuchen(batchId, rowsList, "manuell", batch);
    setSepaBusy(false);
    setConfirmPaid(false);
    if (!gebucht) return;
    const ids = new Set(rowsList.map((r) => r.id));
    const now = Date.now();
    updateData((dd) => ({
      ...dd,
      invoices: (dd.invoices || []).map((r) => ids.has(r.id) ? { ...r, status: "erledigt", erledigtAm: today(), manuellBezahlt: true, selected: false, batchId, bezahltVon: userName, updatedAt: now } : r),
      batches: [batch, ...(dd.batches || []).filter((b) => b.id !== batchId)],
    }), true);
    setError("");
    setSaved(`✓ ${ids.size} Rechnung${ids.size === 1 ? "" : "en"} als bezahlt markiert und auf allen Geräten ins Archiv verschoben (keine SEPA-Datei erstellt).`);
    belegeNachLauf(batchId, rowsList);
    ablegen(rowsList, today(), batchId);
  }

  // Nach erfolgreichem EBICS-Versand: Belege dieses Laufs automatisch an Steuerberater.
  async function onEbicsSent() {
    if (!onSendRechnungBelege || !lastSepa?.batchId) return;
    setBelegMsg("EBICS gesendet – leite Belege an Steuerberater weiter …");
    try { const res = await onSendRechnungBelege(lastSepa.batchId); setBelegMsg(`✓ Per EBICS gesendet und ${res?.sent || ""} Beleg(e) an Steuerberater weitergeleitet.`); }
    catch (e) { setBelegMsg("Per EBICS gesendet. Beleg-Weiterleitung fehlgeschlagen: " + (e.message || "")); }
  }

  return (
    <div>
      <h1>Rechnungen</h1>
      <p className="sub">Rechnungs-PDFs einlesen, Zahlungsdaten prüfen und als eine SEPA-Datei auszahlen. E-Rechnungen (ZUGFeRD/XRechnung) werden exakt gelesen, sonst per Mustererkennung – immer mit Kontrolle.</p>

      {toCheck > 0 && (
        <div className="card" style={{ display: "flex", alignItems: "center", gap: 12, border: "1.5px solid var(--amber)", background: "rgba(231,177,90,.12)" }}>
          <span style={{ fontSize: 20 }}>📋</span>
          <div style={{ flex: 1, fontWeight: 700, color: "var(--amber)" }}>
            {toCheck} Rechnung{toCheck === 1 ? "" : "en"} {toCheck === 1 ? "wartet" : "warten"} auf deine Prüfung – erst nach „✓ Geprüft" {toCheck === 1 ? "kann sie" : "können sie"} per SEPA/EBICS ausgezahlt werden.
          </div>
        </div>
      )}

      <div className="card">
        {/* Kein restriktives accept: WKWebView (Tauri/macOS) graut .xml sonst aus. Die
            Endungsprüfung (.pdf/.xml) macht addFiles selbst. Auswahl über ein <label> (htmlFor)
            statt programmatischem .click() – das öffnet den Dateidialog im App-Fenster zuverlässig. */}
        <input ref={fileRef} id="rechnung-file-input" type="file" multiple style={{ display: "none" }}
          onChange={(e) => addFiles(e.target.files)} />
        <label
          htmlFor="rechnung-file-input"
          className={`dropzone ${drag ? "drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); }}
          style={{ marginBottom: 12, display: "block", cursor: "pointer" }}
        >
          {busy ? "Lese …" : "📄 Rechnungen (PDF oder XRechnung-XML) hierher ziehen oder klicken zum Auswählen"}
        </label>
        <div className="toolbar" style={{ marginTop: 0 }}>
          {mailbox && <button className="btn ghost" onClick={async () => { setMailBusy(true); try { await importMailInvoices(); } finally { setMailBusy(false); } }} disabled={busy || mailBusy} title="Wird automatisch im Hintergrund geprüft – hier kannst du sofort auf neu weitergeleitete Rechnungen prüfen">{mailBusy ? "Prüfe Eingang …" : "E-Mail-Eingang prüfen"}</button>}
          {onSendBelege && mayReview && <button className="btn ghost" onClick={sendBelegeNow} disabled={busy} title="Alle in dieser Sitzung geladenen Rechnungs-PDFs sofort an Steuerberater senden">An Steuerberater senden</button>}
          <span className="note">Mehrere Dateien auf einmal möglich. E-Rechnungen (ZUGFeRD/XRechnung) werden exakt gelesen.</span>
        </div>
        {scan && <p className="note" style={{ color: "var(--secondary, #5b8cff)" }}>{scan}</p>}
        {error && <p className="error-text">{error}</p>}
        {saved && <p className="note" style={{ color: "var(--green)" }}>{saved}</p>}
        {belegMsg && <p className="note" style={{ color: belegMsg.startsWith("✓") ? "var(--green)" : "var(--muted)" }}>{belegMsg}</p>}
      </div>

      <div className="summary-bar">
        <div className="stat"><div className="num">{eligible.length}</div><div className="lbl">zahlbar ausgewählt</div></div>
        <div className="stat"><div className="num">{formatEur(sumEligible)}</div><div className="lbl">Summe</div></div>
        <div className="spacer" style={{ flex: 1 }} />
        {canPay && (confirmPaid
          ? <>
              <span className="note" style={{ alignSelf: "center" }}>{eligible.length} Rechnung{eligible.length === 1 ? "" : "en"} wirklich schon bezahlt? Es wird keine SEPA-Datei erstellt.</span>
              <button className="btn" disabled={sepaBusy} onClick={markPaidWithoutFile}>{sepaBusy ? "Buche …" : "Ja, als bezahlt markieren"}</button>
              <button className="btn ghost" onClick={() => setConfirmPaid(false)}>Abbrechen</button>
            </>
          : <button className="btn ghost" disabled={!eligible.length} onClick={() => setConfirmPaid(true)} title="Für Rechnungen, die bereits überwiesen wurden – verschiebt sie ins Archiv, ohne neue SEPA-Datei">Als bezahlt markieren</button>)}
        {canPay
          ? <button className="btn" disabled={!eligible.length} onClick={() => setShowModal(true)}>SEPA-Datei erstellen ({eligible.length})</button>
          : <span className="note" style={{ alignSelf: "center" }}>Nur Admins erstellen die SEPA-Datei (Vier-Augen-Prinzip).</span>}
      </div>

      {canPay && lastSepa && (
        <div className="card" style={{ marginTop: 0 }}>
          <p className="note" style={{ marginTop: 0 }}>Erstellt und archiviert: <strong>{lastSepa.filename}</strong>. Erneut herunterladen kannst du sie im <strong>Rechnungsarchiv</strong>. Mit dem Zusatzmodul EBICS kannst du sie hier direkt an die Bank senden.</p>
          <div className="toolbar" style={{ marginBottom: 0, marginTop: 0 }}>
            <EbicsSendButton data={data} xml={lastSepa.xml} meta={{ kind: "rechnung", filename: lastSepa.filename }} allowed={ebicsAllowed} onSent={onEbicsSent} />
          </div>
        </div>
      )}

      <div className="toolbar">
        <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>Status
          <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option value="offen">offen</option><option value="erledigt">erledigt</option><option value="alle">alle</option>
          </select>
        </label>
        <span className="muted">{visible.length} Einträge</span>
      </div>

      {visible.map(({ r, cents, block }) => {
        // Auf „Ja" gesetzt, aber Pflichtfeld fehlt → harte Sperre + rote Markierung.
        const flagged = r.status === "offen" && r.selected !== false && r.checked && !!block;
        const cardStyle = flagged ? { border: "2px solid var(--red)", boxShadow: "0 0 0 1px var(--red)" }
          : (r.status === "offen" && !r.checked ? { borderLeft: "4px solid var(--amber)" } : undefined);
        const errBox = (field) => (flagged && block.field === field) ? { border: "2px solid var(--red)", background: "var(--red-bg)" } : undefined;
        return (
        <div className="card" key={r.id} style={cardStyle}>
          <div className="toolbar" style={{ marginTop: 0, alignItems: "center" }}>
            {r.status === "offen" && <input type="checkbox" checked={r.selected !== false} onChange={(e) => patchRow(r.id, { selected: e.target.checked })} title="In die SEPA-Datei aufnehmen (nur möglich, wenn geprüft und vollständig)" />}
            <strong>{r.creditorName || "— Lieferant —"}</strong>
            <span className="pill">{r.source === "e-rechnung" ? "E-Rechnung" : "PDF"}</span>
            {r.eValidation && (
              <span className={`pill ${r.eValidation.ok ? "ok" : "bad"}`} title={[...(r.eValidation.errors || []), ...(r.eValidation.warnings || [])].join("\n") || "Alle geprüften Regeln erfüllt"}>
                {r.eValidation.ok ? "EN 16931 ✓" : `EN 16931: ${r.eValidation.errors.length} Fehler`}
              </span>
            )}
            {r.proforma && <span className="pill" style={{ background: "rgba(201,162,75,.18)", color: "var(--amber)" }} title="Proforma / Vorab-Rechnung: wird vorab bezahlt, die endgültige Rechnung kommt später">Proforma</span>}
            {r.invoiceNumber && <span className="note">Nr. {r.invoiceNumber}</span>}
            {r.createdBy && <span className="note">· erfasst von {r.createdBy}</span>}
            {r.bereitsBezahlt && <span className="pill ok">bereits bezahlt{r.proformaId ? " · über Proforma" : ""}</span>}
            {r.endrechnungId && <span className="pill ok">Endrechnung zugeordnet</span>}
            <div className="spacer" />
            <span className="refund-amount ok">{formatEur(cents)}</span>
            {r.status === "offen" && (
              flagged
                ? <span className="pill bad" style={{ fontWeight: 700 }}>⛔ unvollständig</span>
                : r.checked
                  ? <span className="pill ok" title={r.checkedBy ? `geprüft von ${r.checkedBy}` : "geprüft"}>✓ geprüft{r.checkedBy ? ` von ${r.checkedBy}` : ""}</span>
                  : <span className="pill warn">ungeprüft</span>
            )}
            <span className={`pill ${r.status === "offen" ? "warn" : "ok"}`}>{r.status}</span>
            {(hatPdf(r) || pdfStore.current.has(r.id)) && <button className="btn ghost small" onClick={() => pdfOeffnen(r)} title="PDF dieser Rechnung herunterladen">📄 PDF</button>}
            {r.status === "offen" && mayReview && <button className="btn small" disabled={sepaBusy} onClick={() => setBezahltFuer(r)} title="Rechnung ist schon bezahlt: wird geprüft, ins Rechnungsarchiv gelegt und an DATEV/Steuerberater gesendet – keine Überweisung">Bereits bezahlt…</button>}
            {r.status === "offen" && <button className="btn ghost small" onClick={() => setConfirmDel(r.id)}>✕</button>}
          </div>
          {flagged && (
            <div style={{ margin: "10px 0 0", padding: "11px 14px", background: "var(--red-bg)", border: "1.5px solid var(--red)", borderRadius: 10, color: "var(--red)", fontWeight: 700, textAlign: "center" }}>
              ⛔ Als geprüft markiert, aber noch unvollständig: {block.msg}. Diese Rechnung wird NICHT ausgezahlt – bitte zuerst korrigieren.
            </div>
          )}
          <div className="row">
            <label className="field"><span>Lieferant</span>
              <BufferedInput type="text" value={r.creditorName} style={errBox("creditor")} placeholder={flagged && block.field === "creditor" ? "Lieferant fehlt – bitte eintragen" : ""} onCommit={(v) => patchRow(r.id, { creditorName: v })} /></label>
            <label className="field" style={{ minWidth: 280 }}><span>IBAN</span>
              <BufferedInput type="text" value={r.iban} style={errBox("iban")} onCommit={(v) => onIbanChange(r.id, v)} placeholder="DE…" />
              <span className="note">{r.iban ? (validateIban(r.iban).ok ? `✓ ${formatIban(r.iban)}${r.bic ? " · " + r.bic : ""}` : `⚠︎ ${r.ibanReason || "ungültig"}`) : ""}</span>
            </label>
            <label className="field"><span>Betrag (€)</span>
              <BufferedInput type="text" value={r.amount} style={errBox("amount")} onCommit={(v) => patchRow(r.id, { amount: v })} /></label>
            {opts.skonto && <label className="field" style={{ maxWidth: 110 }}><span>Skonto %</span>
              <input type="number" min={0} max={20} value={r.skontoPct} onChange={(e) => patchRow(r.id, { skontoPct: e.target.value })} /></label>}
            {opts.useDueDate && <label className="field" style={{ maxWidth: 160 }}><span>Fällig am</span>
              <input type="date" value={r.dueDate || ""} onChange={(e) => patchRow(r.id, { dueDate: e.target.value })} /></label>}
            <label className="field"><span>Rechnungsnr.</span>
              <BufferedInput type="text" value={r.invoiceNumber} onCommit={(v) => patchRow(r.id, { invoiceNumber: v })} /></label>
            <label className="field col-full"><span>Verwendungszweck</span>
              <BufferedInput type="text" value={r.purpose} onCommit={(v) => patchRow(r.id, { purpose: v })} /></label>
            {r.status !== "erledigt" || !r.endrechnungId ? (
              <label className="field" style={{ maxWidth: 170 }}><span>Proforma?</span>
                <select value={r.proforma ? "ja" : "nein"} disabled={!mayReview} onChange={(e) => patchRow(r.id, { proforma: e.target.value === "ja" })}>
                  <option value="nein">Nein</option><option value="ja">Ja – Vorab-Rechnung</option>
                </select>
                <span className="note" style={{ fontSize: 11 }}>Die endgültige Rechnung wird ihr später zugeordnet.</span>
              </label>
            ) : null}
            {r.status === "offen" && (
              <label className="field"><span>Geprüft &amp; freigegeben?</span>
                <select value={r.checked ? "ja" : "nein"} disabled={!mayReview}
                  onChange={(e) => {
                    const ja = e.target.value === "ja";
                    patchRow(r.id, ja
                      ? { checked: true, checkedBy: userName || "—", checkedAt: today() }
                      : { checked: false, checkedBy: null, checkedAt: null });
                  }}>
                  <option value="nein">Nein</option>
                  <option value="ja">Ja – geprüft</option>
                </select>
                {r.checked && r.checkedBy
                  ? <span className="note" style={{ fontSize: 11, color: "var(--green)" }}>✓ geprüft von {r.checkedBy}{r.checkedAt ? ` · ${deDate(r.checkedAt)}` : ""}</span>
                  : <span className="note" style={{ fontSize: 11 }}>{mayReview ? "Erst bei Ja auszahlbar." : "Nur freigegebene Mitarbeiter dürfen prüfen (Stammdaten)."}</span>}
              </label>
            )}
          </div>
        </div>
        );
      })}
      {visible.length === 0 && <div className="card muted" style={{ textAlign: "center", padding: 28 }}>Noch keine Rechnungen – lade oben PDFs.</div>}

      {showModal && <SepaModal accounts={accounts} count={eligible.length} sumCents={sumEligible} defaultDate={defaultExecDate()} onClose={() => setShowModal(false)} onCreate={createSepa} busy={sepaBusy} />}
      {bezahltFuer && <BezahltModal r={bezahltFuer} alle={rows} busy={sepaBusy} onCancel={() => setBezahltFuer(null)}
        onConfirm={async (proforma) => { const ok = await bereitsBezahlt(bezahltFuer, proforma); if (ok) setBezahltFuer(null); }} />}
      {abgleich && <AbgleichModal a={abgleich} busy={sepaBusy} onCancel={() => setAbgleich(null)} onConfirm={abgleichBestaetigen} />}
      {confirmDel && <ConfirmModal name={(rows.find((x) => x.id === confirmDel)?.creditorName) || "diese Rechnung"} onCancel={() => setConfirmDel(null)} onConfirm={() => removeRow(confirmDel)} />}
      {warn && <DuplicateModal row={warn.row} reason={warn.reason} onClose={() => setWarn(null)} onRemove={() => { removeRow(warn.row.id); setWarn(null); }} onForwardOnly={onSendBelege ? () => forwardOnlyToDatev(warn.row) : null} />}
    </div>
  );
}

function SepaModal({ accounts, count, sumCents, defaultDate, onClose, onCreate, busy = false }) {
  const [acc, setAcc] = useState(accounts[0]?.id || "");
  const [date, setDate] = useState(defaultDate);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60 }} onClick={onClose}>
      <div className="card" style={{ width: 460, maxWidth: "92vw" }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>SEPA-Datei erstellen</h2>
        <p className="note">{count} Rechnung{count === 1 ? "" : "en"} · Summe <strong>{formatEur(sumCents)}</strong>.</p>
        <label className="field"><span>Auftraggeberkonto</span>
          <select value={acc} onChange={(e) => setAcc(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.label} — {formatIban(a.iban)}</option>)}
          </select></label>
        <label className="field"><span>Ausführungsdatum</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn ghost" onClick={onClose}>Abbrechen</button>
          <div className="spacer" />
          <button className="btn" disabled={!acc || busy} onClick={() => onCreate(acc, date)}>{busy ? "Buche zentral …" : "Datei erstellen"}</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ name, onCancel, onConfirm }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60 }} onClick={onCancel}>
      <div className="card" style={{ width: 420, maxWidth: "90vw" }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Eintrag entfernen?</h2>
        <p className="note">„{name}" wird aus der Liste entfernt.</p>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn ghost" onClick={onCancel}>Abbrechen</button><div className="spacer" />
          <button className="btn danger" onClick={onConfirm}>Entfernen</button>
        </div>
      </div>
    </div>
  );
}

function DuplicateModal({ row, reason = "paid", onClose, onRemove, onForwardOnly }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.72)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 80, padding: 20 }} onClick={onClose}>
      <div className="card" style={{ width: 560, maxWidth: "94vw", border: "2px solid #ff5f5f" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 40, lineHeight: 1, marginBottom: 6 }}>⚠️</div>
        <h2 style={{ marginTop: 0, color: "var(--red)" }}>{reason === "noiban" ? "Keine Bankverbindung gefunden" : reason === "paid_ext" ? "Evtl. bereits bezahlt – bitte prüfen" : "Diese Rechnung wurde wahrscheinlich schon bezahlt!"}</h2>
        {reason === "noiban"
          ? <p style={{ fontSize: 15 }}>Diese Rechnung enthält <strong>keine IBAN/Bankverbindung</strong>. Sie ist deshalb <strong>nicht per SEPA überweisbar</strong> (z. B. ein Angebot/Proforma oder eine bereits per PayPal/Karte bezahlte Rechnung). Du kannst die IBAN unten manuell ergänzen – oder die Rechnung nur an den Steuerberater geben.</p>
          : reason === "paid_ext"
          ? <p style={{ fontSize: 15 }}>Der Beleg deutet auf eine <strong>bereits erfolgte Zahlung</strong> hin (z. B. Zahlungsart PayPal/Karte). iou.fm kennt nur Zahlungen, die <strong>über iou.fm</strong> liefen – externe Zahlungen kann es nicht erkennen. Bitte prüfen, bevor du sie in die SEPA-Datei nimmst.</p>
          : reason === "paidPair"
          ? <p style={{ fontSize: 15 }}>Es gibt bereits eine Zahlung an <strong>{row.creditorName}</strong> über <strong>{row.amount} €</strong> in einer früheren SEPA-Datei (gleicher Lieferant + Betrag, evtl. ohne Rechnungsnummer). Erneut zahlen = <strong>Doppelzahlung</strong>.</p>
          : <p style={{ fontSize: 15 }}>Rechnungsnummer <strong>{row.invoiceNumber}</strong>{row.creditorName ? <> ({row.creditorName})</> : ""} taucht bereits in einer früheren SEPA-Datei auf. Erneut zahlen = <strong>Doppelzahlung</strong>.</p>}
        <p className="note" style={{ fontSize: 14 }}>Auch eine bereits bezahlte Rechnung gehört in die Buchhaltung. Du kannst sie deshalb <strong>nur an Steuerberater weiterleiten</strong> – sie wird dann <strong>nicht</strong> erneut zur Zahlung hinzugefügt.</p>
        <div className="toolbar" style={{ marginBottom: 0, marginTop: 8 }}>
          <button className="btn danger" onClick={onRemove}>Entfernen</button>
          <div className="spacer" />
          {onForwardOnly && <button className="btn" onClick={onForwardOnly}>Nur an Steuerberater weiterleiten (nicht zahlen)</button>}
          <button className="btn ghost" onClick={onClose}>In Liste behalten</button>
        </div>
      </div>
    </div>
  );
}

function AbgleichModal({ a, busy, onCancel, onConfirm }) {
  const n = a.treffer.length;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70, padding: 20 }} onClick={onCancel}>
      <div className="card" style={{ width: 640, maxWidth: "94vw", maxHeight: "86vh", overflow: "auto" }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>SEPA-Datei abgleichen</h2>
        <p className="note">„{a.filename}" enthält {a.datei.payments.length} Zahlung{a.datei.payments.length === 1 ? "" : "en"}{a.datei.execDate ? <> (Ausführung {a.datei.execDate.split("-").reverse().join(".")})</> : null}.</p>
        {n ? (
          <>
            <p><strong>{n} offene Rechnung{n === 1 ? "" : "en"}</strong> {n === 1 ? "wurde" : "wurden"} mit dieser Datei bezahlt und {n === 1 ? "wird" : "werden"} ins Archiv verschoben:</p>
            <table className="table" style={{ width: "100%", fontSize: 13 }}>
              <thead><tr><th style={{ textAlign: "left" }}>Lieferant</th><th style={{ textAlign: "left" }}>Rechnungs-Nr.</th><th style={{ textAlign: "right" }}>Betrag</th></tr></thead>
              <tbody>{a.treffer.map(({ r, payment }) => (
                <tr key={r.id}><td>{r.creditorName || payment.name}</td><td>{r.invoiceNumber || "—"}</td><td style={{ textAlign: "right" }}>{formatEur(payment.amountCents)}</td></tr>
              ))}</tbody>
            </table>
          </>
        ) : <p>Keine offene Rechnung passt zu den Zahlungen in dieser Datei (vermutlich schon archiviert).</p>}
        {a.ohneTreffer.length > 0 && (
          <p className="note" style={{ marginTop: 10 }}>{a.ohneTreffer.length} Zahlung{a.ohneTreffer.length === 1 ? "" : "en"} ohne eindeutige offene Rechnung (bereits archiviert, nicht in iou.fm oder nicht eindeutig): {a.ohneTreffer.slice(0, 6).map((p) => `${p.name || p.iban} ${formatEur(p.amountCents)}`).join(" · ")}{a.ohneTreffer.length > 6 ? " …" : ""}</p>
        )}
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn ghost" onClick={onCancel}>Abbrechen</button>
          <div className="spacer" />
          {n > 0 && <button className="btn" disabled={busy} onClick={onConfirm}>{busy ? "Buche …" : `${n} als bezahlt archivieren`}</button>}
        </div>
      </div>
    </div>
  );
}

// „Bereits bezahlt“: Prüfen + Ablegen in einem Schritt. Optional der Proforma zuordnen, über die bezahlt wurde.
function BezahltModal({ r, alle, busy, onCancel, onConfirm }) {
  const kand = proformaKandidaten(r, alle);
  const vorschlag = kand.filter((k) => k.gleicherBetrag);
  const [wahl, setWahl] = useState(vorschlag.length === 1 ? vorschlag[0].r.id : (kand.length ? "" : "keine"));
  const betrag = Math.round(parseFloat(String(r.amount || "0").replace(",", ".")) * 100) || 0;
  const fehlt = !String(r.creditorName || "").trim() ? "Lieferant fehlt" : !(betrag > 0) ? "Betrag fehlt" : "";
  const gewaehlt = kand.find((k) => k.r.id === wahl) || null;
  const eur = (c) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70, padding: 20 }} onClick={onCancel}>
      <div className="card" style={{ width: 620, maxWidth: "94vw", maxHeight: "88vh", overflow: "auto" }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Bereits bezahlt</h2>
        <p className="note" style={{ marginTop: 0 }}><strong>{r.creditorName || "—"}</strong>{r.invoiceNumber ? ` · Nr. ${r.invoiceNumber}` : ""} · {eur(betrag)}</p>
        <p>Die Rechnung wird <strong>als geprüft markiert</strong>, ins <strong>Rechnungsarchiv</strong> gelegt und an DATEV/Steuerberater gesendet. Sie kommt <strong>nicht</strong> in eine Überweisung.</p>
        {fehlt && <p className="error-text">Bitte zuerst ergänzen: {fehlt}.</p>}
        <p style={{ marginBottom: 6 }}><strong>Wurde sie über eine Proforma-/Vorab-Rechnung bezahlt?</strong></p>
        {kand.length === 0 && <p className="note" style={{ marginTop: 0 }}>Für diesen Lieferanten gibt es keine bezahlte Rechnung ohne Zuordnung.</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {kand.slice(0, 12).map(({ r: x, gleicherBetrag, differenz }) => (
            <label key={x.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 10, cursor: "pointer", background: wahl === x.id ? "var(--raised)" : "transparent" }}>
              <input type="radio" name="proforma" checked={wahl === x.id} onChange={() => setWahl(x.id)} style={{ marginTop: 3 }} />
              <span>
                <strong>{x.proforma ? "Proforma " : ""}{x.invoiceNumber || x.fileName || "ohne Nummer"}</strong> · {eur(Math.round(parseFloat(String(x.amount || "0").replace(",", ".")) * 100) || 0)}
                {x.erledigtAm ? <span className="note" style={{ margin: 0 }}> · bezahlt am {String(x.erledigtAm).split("-").reverse().join(".")}</span> : null}
                <br /><span className="note" style={{ margin: 0, color: gleicherBetrag ? "var(--green)" : "var(--amber)" }}>{gleicherBetrag ? "✓ Betrag stimmt überein" : `Betrag weicht ab: ${differenz > 0 ? "+" : ""}${eur(differenz)}`}</span>
              </span>
            </label>
          ))}
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 10, cursor: "pointer", background: wahl === "keine" ? "var(--raised)" : "transparent" }}>
            <input type="radio" name="proforma" checked={wahl === "keine"} onChange={() => setWahl("keine")} style={{ marginTop: 3 }} />
            <span><strong>Ohne Proforma</strong><br /><span className="note" style={{ margin: 0 }}>Anders bezahlt, z. B. Karte, PayPal, Lastschrift oder direkt im Online-Banking.</span></span>
          </label>
        </div>
        {gewaehlt && !gewaehlt.gleicherBetrag && <p className="note" style={{ color: "var(--amber)" }}>Hinweis: Proforma und Rechnung haben unterschiedliche Beträge. Bitte prüfen, ob noch eine Restzahlung offen ist oder eine Gutschrift kommt.</p>}
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn ghost" onClick={onCancel}>Abbrechen</button>
          <div className="spacer" />
          <button className="btn" disabled={busy || !!fehlt || !wahl} onClick={() => onConfirm(gewaehlt ? gewaehlt.r : null)}>{busy ? "Lege ab …" : "Geprüft & als bezahlt ablegen"}</button>
        </div>
        {!wahl && <p className="note" style={{ marginBottom: 0 }}>Bitte eine Proforma wählen oder „Ohne Proforma“.</p>}
      </div>
    </div>
  );
}
