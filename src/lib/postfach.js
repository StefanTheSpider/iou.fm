// Belegversand über das EIGENE Postfach des Kunden (SMTP, in der Desktop-App).
//
// Warum: DATEV Unternehmen online (Upload Mail) prüft den Umschlag-Absender. Resend/Amazon SES
// schreiben ihn auf eine eigene Bounce-Adresse um → DATEV lehnt ab („sender address not
// authorized"). Über das eigene Postfach ist der Umschlag-Absender die echte Adresse des Kunden,
// die er in DATEV freigibt. Die DATEV-Bestätigungsmail landet in seinem normalen Postfach.
//
// Der Kunde gibt nur E-Mail + Passwort ein; den Server erkennt die App selbst (Rust: iou-mail).
// Das Konto (inkl. Passwort) liegt in `data.mailKonto` auf dem Gerät, das es verbunden hat, und wird mit dem
// Automatik-Paket verschlüsselt auf dem Server hinterlegt – der Server verschickt damit für ALLE Geräte.

const isTauri = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
async function tauriInvoke(cmd, args) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke(cmd, args);
}

export const EMAIL_RE = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;
export const gueltig = (s) => EMAIL_RE.test(String(s || "").trim());
export const istDatevAdresse = (s) => /@uploadmail\.datev\.de$/i.test(String(s || "").trim());

/** Postfach eingerichtet (und wir sind in der Desktop-App, die per SMTP senden kann)? */
export function postfachAktiv(data, tauri = isTauri()) {
  const k = data?.mailKonto;
  return !!(tauri && k && k.email && k.host && k.port && k.passwort);
}

// Rust-Fehler kommen als { art, text } – in eine normale Error-Meldung übersetzen.
function alsFehler(e) {
  if (e && typeof e === "object" && e.text) { const x = new Error(e.text); x.art = e.art; return x; }
  return e instanceof Error ? e : new Error(String(e || "Unbekannter Fehler"));
}

/** E-Mail + Passwort → funktionierendes Konto (Server wird automatisch gefunden). */
export async function postfachVerbinden(email, passwort, name, invokeImpl = tauriInvoke) {
  try { return await invokeImpl("mail_verbinden", { email: String(email || "").trim(), passwort: String(passwort || ""), name: name || null }); }
  catch (e) { throw alsFehler(e); }
}

/** Manuell eingetragener Server (Sonderfälle) – wird genauso geprüft. */
export async function postfachManuell({ email, passwort, host, port, name, benutzer }, invokeImpl = tauriInvoke) {
  const p = Number(port) || 465;
  const konto = { email: String(email || "").trim(), passwort: String(passwort || ""), host: String(host || "").trim(), port: p,
    sicherheit: p === 465 ? "ssl" : "starttls", benutzer: benutzer ? String(benutzer).trim() : null, name: name || null };
  try { await invokeImpl("mail_testen", { konto }); return konto; } catch (e) { throw alsFehler(e); }
}

export async function postfachTesten(konto, invokeImpl = tauriInvoke) {
  try { await invokeImpl("mail_testen", { konto }); } catch (e) { throw alsFehler(e); }
}

/** Eine einzelne Mail (Anhänge: [{ filename, content(Base64) }]). */
export async function postfachSenden(konto, { an, betreff, text, files = [] }, invokeImpl = tauriInvoke) {
  try {
    return await invokeImpl("mail_senden", { konto, an, betreff, text,
      anhaenge: files.map((f) => ({ dateiname: f.filename, inhalt: f.content })) });
  } catch (e) { throw alsFehler(e); }
}

// Base64-Länge → Bytes (ungefähr), für die Aufteilung in mehrere Mails.
const b64Bytes = (s) => Math.floor(String(s || "").length * 3 / 4);

/** Anhänge auf mehrere Mails verteilen (DATEV: jede Datei = ein Beleg; Mails klein halten). */
export function aufteilen(files, { maxDateien = 10, maxBytes = 15 * 1024 * 1024 } = {}) {
  const out = []; let cur = []; let size = 0;
  for (const f of files) {
    const n = b64Bytes(f.content);
    if (cur.length && (cur.length >= maxDateien || size + n > maxBytes)) { out.push(cur); cur = []; size = 0; }
    cur.push(f); size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

/**
 * Belege an Steuerberater und/oder DATEV senden – je Empfänger eine eigene Mail
 * (der Steuerberater sieht die DATEV-Adresse nicht; scheitert einer, bekommt der andere trotzdem).
 * Rückgabe { sent, to, fehler }. Wirft nur, wenn GAR NICHTS rausging.
 */
export async function belegeVersenden({ konto, empfaenger, files, betreff, text }, sendImpl = postfachSenden) {
  const ziele = [...new Set((empfaenger || []).map((x) => String(x || "").trim()).filter(gueltig))];
  if (!ziele.length) throw new Error("Keine Empfänger-E-Mail hinterlegt (Stammdaten → Belege & Buchhaltung).");
  const liste = (files || []).filter((f) => f && f.filename && f.content);
  if (!liste.length) throw new Error("Keine PDF-Belege vorhanden.");
  const teile = aufteilen(liste);
  const ok = []; const fehler = [];
  for (const an of ziele) {
    try {
      for (let i = 0; i < teile.length; i++) {
        const nr = teile.length > 1 ? ` (${i + 1}/${teile.length})` : "";
        await sendImpl(konto, {
          an: [an],
          betreff: (betreff || `Belege (${liste.length})`) + nr,
          text: text || `Anbei ${teile[i].length} Beleg(e).\n\nGesendet mit iou.fm.`,
          files: teile[i],
        });
      }
      ok.push(an);
    } catch (e) { fehler.push(`${an}: ${e.message || e}`); }
  }
  if (!ok.length) throw new Error(fehler.join(" · "));
  return { ok: true, sent: liste.length, to: ok, fehler };
}

/** Aus den abgelegten Dateien eines eingegangenen Belegs die zu sendenden wählen. */
export function belegDateienWaehlen(files) {
  const atts = (files || []).filter((f) => /\.(pdf|xml)$/i.test(f.name) && !/_beleg\.pdf$/i.test(f.name));
  return atts.length ? atts : (files || []).filter((f) => /_beleg\.pdf$/i.test(f.name));
}

export function bytesToB64(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) s += String.fromCharCode.apply(null, b.subarray(i, i + chunk));
  return btoa(s);
}

/**
 * Eingegangene Belege (E-Mail-Postfach von iou.fm) an die DATEV-Upload-Adresse weiterleiten.
 * Nur Belege, die NACH dem Einschalten eingegangen sind (`since`), und jeden nur einmal (`sentIds`).
 * Gibt die IDs zurück, die jetzt erledigt sind (der Aufrufer merkt sie sich in data.datevSentIds).
 */
export async function eingangAnDatev({ konto, datevEmail, since, sentIds = [], mailbox, max = 5 }, sendImpl = postfachSenden) {
  if (!konto || !gueltig(datevEmail) || !since || !mailbox) return { erledigt: [], gesendet: 0, fehler: [] };
  const done = new Set(sentIds);
  const offen = ((await mailbox.belege()) || [])
    .filter((b) => b && b.id && !done.has(b.id) && !['ok', 'laeuft'].includes(b.weiterleitung?.status) && String(b.receivedAt || "") >= since)
    .sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)))
    .slice(0, max);
  const erledigt = []; const fehler = []; let gesendet = 0;
  for (const b of offen) {
    try {
      const pick = belegDateienWaehlen(await mailbox.files(b.id));
      if (!pick.length) { erledigt.push(b.id); continue; } // nichts Sendbares → nicht ewig erneut versuchen
      const files = [];
      for (const f of pick) {
        const ab = await mailbox.fileBytes(b.id, f.name);
        files.push({ filename: f.name.replace(/^[0-9a-f-]{36}_/i, ""), content: bytesToB64(ab) });
      }
      await sendImpl(konto, { an: [datevEmail.trim()], betreff: `Beleg: ${b.subject || "(ohne Betreff)"}`, text: `Beleg von ${b.from || "unbekannt"}, weitergeleitet mit iou.fm.`, files });
      erledigt.push(b.id); gesendet += files.length;
    } catch (e) {
      fehler.push(e.message || String(e));
      if (e.art === "anmeldung") break; // Passwort falsch → nicht alle Belege durchprobieren
    }
  }
  return { erledigt, gesendet, fehler };
}
