// Belegversand an Steuerberater und DATEV – vom iou.fm-SERVER über das Postfach des Kunden.
//
// Warum über das Postfach: DATEV Upload Mail nimmt nur Mails von freigegebenen Absendern an und prüft
// den Umschlag-Absender. Über Resend käme die Mail von einer iou.fm-Adresse → DATEV lehnt ab.
// Warum auf dem Server: Das Postfach muss nur EINMAL (von einem Admin) hinterlegt werden, und Belege
// gehen auch an DATEV, wenn auf keinem Rechner iou.fm geöffnet ist.
//
// Das Postfach kennt der Server aus dem Automatik-Paket (die App schickt es mit; abgelegt verschlüsselt
// mit HUB_SECRET). Ohne Postfach: wie bisher per Resend und nur an den Steuerberater.
import { lade } from "./automatik.mjs";
import { sendeSmtp } from "./smtp.mjs";

const EMAIL = /^[^\s@<>"(),;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const sauber = (x) => String(x || "").trim();
const MAX_DATEIEN = 10;                 // je Mail
const MAX_BYTES = 15 * 1024 * 1024;     // je Mail (DATEV Upload Mail nimmt bis 20 MB)

/** Postfach des Mandanten (aus dem Automatik-Paket) – nur wenn vollständig. */
export async function postfachKonto(h, tenantId) {
  try {
    const st = await lade(h, tenantId);
    const k = st?.paket?.mailKonto;
    return k && k.email && k.host && k.port && k.passwort ? k : null;
  } catch { return null; }
}

/** Empfänger: Steuerberater und – nur über das eigene Postfach – DATEV. */
export function empfaenger(t, mitDatev) {
  const liste = [sauber(t?.inbox?.belegEmail), mitDatev ? sauber(t?.inbox?.datevEmail) : ""].filter((x) => EMAIL.test(x));
  return [...new Set(liste.map((x) => x.toLowerCase()))];
}

/** Dateien auf Mails aufteilen (Anzahl und Größe begrenzt). files: [{ filename, content(base64) }] */
export function aufteilen(files) {
  const teile = []; let akt = []; let groesse = 0;
  for (const f of files) {
    const b = Math.ceil(String(f.content || "").length * 3 / 4);
    if (akt.length && (akt.length >= MAX_DATEIEN || groesse + b > MAX_BYTES)) { teile.push(akt); akt = []; groesse = 0; }
    akt.push(f); groesse += b;
  }
  if (akt.length) teile.push(akt);
  return teile;
}

/**
 * Belege versenden. Liefert { ok, weg: "postfach"|"iou", to:[…erfolgreich], fehler:[…], keinEmpfaenger }.
 * Wirft nie. deps: { konto, sendeSmtp, resend(to, files, betreff, text) } (für Tests austauschbar).
 */
export async function versendeBelege(h, t, { files = [], betreff, text }, deps = {}) {
  const smtp = deps.sendeSmtp || sendeSmtp;
  const konto = deps.konto !== undefined ? deps.konto : await postfachKonto(h, t.tenantId);
  const weg = konto ? "postfach" : "iou";
  const an = empfaenger(t, !!konto);
  if (!an.length) return { ok: false, weg, to: [], fehler: [], keinEmpfaenger: true };
  if (!files.length) return { ok: false, weg, to: [], fehler: ["Keine Dateien."] };

  const ok = []; const fehler = [];
  if (konto) {
    const teile = aufteilen(files);
    for (const ziel of an) {
      try {
        for (let i = 0; i < teile.length; i++) {
          const nr = teile.length > 1 ? ` (${i + 1}/${teile.length})` : "";
          await smtp(konto, {
            an: [ziel], betreff: (betreff || `Belege (${files.length})`) + nr,
            text: text || `Anbei ${teile[i].length} Beleg(e).\n\nGesendet mit iou.fm.`,
            anhaenge: teile[i].map((f) => ({ dateiname: f.filename, bytes: Buffer.from(String(f.content), "base64") })),
          });
        }
        ok.push(ziel);
      } catch (e) { fehler.push(`${ziel}: ${e.message || e}${e.art ? ` (${e.art})` : ""}`); }
    }
    console.log(`[belegversand] tenant=${t.tenantId} weg=postfach von=${konto.email} dateien=${files.length} ok=${ok.join(",") || "-"}${fehler.length ? " FEHLER " + fehler.join(" | ").slice(0, 400) : ""}`);
    return { ok: ok.length > 0, weg, to: ok, fehler, sent: files.length };
  }
  try {
    await deps.resend(an, files, betreff, text);
    console.log(`[belegversand] tenant=${t.tenantId} weg=iou dateien=${files.length} ok=${an.join(",")}`);
    return { ok: true, weg, to: an, fehler, sent: files.length };
  } catch (e) {
    console.warn(`[belegversand] tenant=${t.tenantId} weg=iou FEHLER ${e.message}`);
    return { ok: false, weg, to: [], fehler: [e.message || String(e)] };
  }
}
