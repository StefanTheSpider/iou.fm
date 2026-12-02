// Minimaler SMTP-Client für den Hub (nur Node-Standardbibliothek, Projektregel „keine Deps“).
//
// Sendet über das Postfach des Kunden, damit Rechnungen von SEINER Adresse kommen und
// DATEV Upload Mail den Umschlag-Absender akzeptiert: MAIL FROM ist immer die Postfach-Adresse.
// Kontoformat wie in der App (src-tauri/iou-mail, data.mailKonto):
//   { email, passwort, host, port, sicherheit: "ssl"|"starttls", benutzer?, name? }
// Fehler: Error mit .art = "anmeldung" | "verbindung" | "versand" | "eingabe" (wie iou-mail).
//
// Hinweis Railway: ausgehendes SMTP gibt es nur im Pro-Plan. Auf kleineren Plänen endet jeder
// Versuch mit art="verbindung"; der Aufrufer fällt dann auf Resend zurück.
import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";
import os from "node:os";

const EMAIL = /^[^\s@<>"(),;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const fehler = (art, text) => Object.assign(new Error(text), { art });

// Zeilenweises Lesen von SMTP-Antworten (mehrzeilig: "250-…" bis "250 …").
function leser(sock) {
  let puffer = "", warten = null, ende = null;
  const versuche = () => {
    if (!warten) return;
    const zeilen = puffer.split("\r\n");
    for (let i = 0; i < zeilen.length - 1; i++) {
      if (/^\d{3} /.test(zeilen[i]) || /^\d{3}$/.test(zeilen[i])) {
        const block = zeilen.slice(0, i + 1);
        puffer = zeilen.slice(i + 1).join("\r\n");
        const w = warten; warten = null;
        return w.ok({ code: Number(block[i].slice(0, 3)), text: block.map((z) => z.slice(4)).join("\n") });
      }
    }
  };
  const anhaengen = (s) => {
    s.on("data", (d) => { puffer += d.toString("utf8"); versuche(); });
    s.on("error", (e) => { ende = e; if (warten) { const w = warten; warten = null; w.err(fehler("verbindung", `Verbindung zum Mailserver fehlgeschlagen: ${e.message}`)); } });
    s.on("close", () => { if (warten) { const w = warten; warten = null; w.err(fehler("verbindung", "Der Mailserver hat die Verbindung beendet.")); } });
  };
  anhaengen(sock);
  return {
    neu: (s) => { puffer = ""; anhaengen(s); },
    antwort: () => new Promise((ok, err) => { if (ende) return err(fehler("verbindung", ende.message)); warten = { ok, err }; versuche(); }),
  };
}

function verbinde({ host, port, sicherheit, timeoutMs, unsicherFuerTests }) {
  return new Promise((ok, err) => {
    if (sicherheit !== "ssl" && sicherheit !== "starttls" && !unsicherFuerTests) return err(fehler("eingabe", "Unverschlüsselte Verbindungen sind nicht erlaubt."));
    const opts = { host, port, ...(net.isIP(host) ? {} : { servername: host }) };
    const s = sicherheit === "ssl" ? tls.connect(opts) : net.connect(opts);
    s.setTimeout(timeoutMs, () => s.destroy(new Error("Zeitüberschreitung")));
    s.once(sicherheit === "ssl" ? "secureConnect" : "connect", () => ok(s));
    s.once("error", (e) => err(fehler("verbindung", `Mailserver ${host}:${port} nicht erreichbar (${e.code || e.message}).`)));
  });
}

async function sitzung(konto, { timeoutMs = 30000, unsicherFuerTests = false } = {}) {
  const host = String(konto.host || "").trim(), port = Number(konto.port) || 0;
  if (!host || !port) throw fehler("eingabe", "Mailserver (Host/Port) fehlt. Bitte das Postfach in der App neu verbinden.");
  if (!EMAIL.test(konto.email || "")) throw fehler("eingabe", "Die Absender-Adresse ist ungültig.");
  let sock = await verbinde({ host, port, sicherheit: konto.sicherheit, timeoutMs, unsicherFuerTests });
  const r = leser(sock);
  const schreib = (z) => sock.write(z + "\r\n");
  const cmd = async (z, erwartet) => {
    if (z != null) schreib(z);
    const a = await r.antwort();
    if (!erwartet.includes(a.code)) {
      const e = fehler(a.code === 535 || a.code === 534 || a.code === 530 ? "anmeldung" : "versand", `Mailserver: ${a.code} ${a.text}`);
      e.code = a.code; throw e;
    }
    return a;
  };
  const helo = os.hostname().replace(/[^A-Za-z0-9.-]/g, "") || "iou.fm";
  await cmd(null, [220]);
  let ehlo = await cmd(`EHLO ${helo}`, [250]);
  if (konto.sicherheit === "starttls") {
    if (!/STARTTLS/i.test(ehlo.text)) throw fehler("verbindung", "Der Mailserver bietet keine verschlüsselte Verbindung (STARTTLS) an.");
    await cmd("STARTTLS", [220]);
    sock = await new Promise((ok, err) => {
      const t = tls.connect({ socket: sock, ...(net.isIP(host) ? {} : { servername: host }) }, () => ok(t));
      t.once("error", (e) => err(fehler("verbindung", `Verschlüsselung fehlgeschlagen: ${e.message}`)));
    });
    r.neu(sock);
    ehlo = await cmd(`EHLO ${helo}`, [250]);
  }
  const user = konto.benutzer || konto.email;
  const pass = String(konto.passwort || "");
  if (/AUTH[ =][^\n]*PLAIN/i.test(ehlo.text)) {
    await cmd(`AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`).toString("base64")}`, [235]);
  } else if (/AUTH[ =][^\n]*LOGIN/i.test(ehlo.text)) {
    await cmd("AUTH LOGIN", [334]);
    await cmd(Buffer.from(user).toString("base64"), [334]);
    await cmd(Buffer.from(pass).toString("base64"), [235]);
  } else throw fehler("anmeldung", "Der Mailserver bietet keine bekannte Anmeldeart an.");
  return { cmd, schreib, ende: () => { try { schreib("QUIT"); } catch {} sock.end(); } };
}

// --- MIME ---------------------------------------------------------------------
const b64zeilen = (buf) => buf.toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
const kopfWort = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);
const adresse = (email, name) => (name ? `${kopfWort(String(name).replace(/["\r\n]/g, ""))} <${email}>` : `<${email}>`);
const MIME_TYP = (f) => (/\.pdf$/i.test(f) ? "application/pdf" : /\.xml$/i.test(f) ? "application/xml" : "application/octet-stream");

export function baueNachricht({ von, vonName, an = [], antwortAn, betreff, text, html, anhaenge = [], datum = new Date(), messageId }) {
  const grenze = "iou-" + crypto.randomBytes(12).toString("hex");
  const alt = "iou-alt-" + crypto.randomBytes(8).toString("hex");
  const kopf = [
    `From: ${adresse(von, vonName)}`,
    `To: ${an.map((x) => `<${x}>`).join(", ")}`,
    ...(antwortAn ? [`Reply-To: <${antwortAn}>`] : []),
    `Subject: ${kopfWort(String(betreff).replace(/[\r\n]+/g, " "))}`,
    `Date: ${datum.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${grenze}"`,
  ];
  const teile = [];
  if (html) {
    teile.push(`Content-Type: multipart/alternative; boundary="${alt}"\r\n\r\n` +
      `--${alt}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64zeilen(Buffer.from(text || "", "utf8"))}\r\n` +
      `--${alt}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64zeilen(Buffer.from(html, "utf8"))}\r\n--${alt}--`);
  } else {
    teile.push(`Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64zeilen(Buffer.from(text || "", "utf8"))}`);
  }
  for (const a of anhaenge) {
    const name = String(a.dateiname || "anhang").replace(/[\\/:*?"<>|\r\n]+/g, "-");
    teile.push(`Content-Type: ${MIME_TYP(name)}; name="${kopfWort(name)}"\r\nContent-Disposition: attachment; filename="${kopfWort(name)}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64zeilen(Buffer.from(a.bytes))}`);
  }
  return kopf.join("\r\n") + "\r\n\r\n" + teile.map((t) => `--${grenze}\r\n${t}\r\n`).join("") + `--${grenze}--\r\n`;
}

/**
 * Mail senden. `bcc` landet nur im Umschlag (RCPT TO), nicht im Kopf.
 * Liefert { messageId, angenommen: [...] }.
 */
export async function sendeSmtp(konto, { an = [], bcc = [], betreff, text, html, anhaenge = [], antwortAn }, opts = {}) {
  const empf = [...an, ...bcc].map((x) => String(x || "").trim()).filter(Boolean);
  if (!an.length || !empf.every((x) => EMAIL.test(x))) throw fehler("eingabe", "Empfänger-Adresse ungültig.");
  if (empf.length > 10) throw fehler("eingabe", "Höchstens 10 Empfänger.");
  const domain = konto.email.split("@")[1];
  const messageId = `<${crypto.randomUUID()}@${domain}>`;
  const roh = baueNachricht({ von: konto.email, vonName: konto.name, an, antwortAn, betreff, text, html, anhaenge, messageId });
  const s = await sitzung(konto, opts);
  try {
    await s.cmd(`MAIL FROM:<${konto.email}>`, [250]);
    for (const x of empf) await s.cmd(`RCPT TO:<${x}>`, [250, 251]);
    await s.cmd("DATA", [354]);
    // Dot-Stuffing: Zeilen, die mit "." beginnen, verdoppeln.
    s.schreib(roh.replace(/\r\n\./g, "\r\n..") + ".");
    await s.cmd(null, [250]);
    return { messageId, angenommen: empf };
  } finally { s.ende(); }
}

/** Nur anmelden (für „Postfach prüfen“). */
export async function pruefeSmtp(konto, opts = {}) {
  const s = await sitzung(konto, opts);
  s.ende();
  return true;
}
