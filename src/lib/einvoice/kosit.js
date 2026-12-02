// Ausgehende E-Rechnung vor dem Versand mit dem offiziellen KoSIT-Validator prüfen
// (läuft als eigener Dienst, der Hub reicht nur durch – siehe validator/README.md).
import { HUB_URL } from "../../config.js";

const ENT = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };
const unesc = (s) => String(s).replace(/&(lt|gt|quot|apos|amp);/g, (m) => ENT[m]);

// Meldungen aus dem KoSIT-Prüfbericht (rep:message) lesen: Fehler zuerst, ohne Dubletten.
export function kositMeldungen(report = "") {
  const out = [], seen = new Set();
  const re = /<rep:message\b([^>]*)>([\s\S]*?)<\/rep:message>/g;
  let m;
  while ((m = re.exec(report))) {
    const attr = (n) => (new RegExp(`\\b${n}="([^"]*)"`).exec(m[1]) || [])[1] || "";
    const level = attr("level") || "error";
    const code = attr("code");
    const text = unesc(m[2]).replace(/\s+/g, " ").trim();
    const key = `${level}|${code}|${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ level, code, text });
  }
  const rang = { error: 0, warning: 1, information: 2 };
  return out.sort((a, b) => (rang[a.level] ?? 3) - (rang[b.level] ?? 3));
}

// Gesamturteil: KoSIT „accept“/„reject“ (Empfehlung an den Empfänger).
export const kositUrteil = (report = "") => (/<rep:reject\b/.test(report) ? "reject" : /<rep:accept\b/.test(report) ? "accept" : "");

export async function validateWithKosit(session, xml, fetchImpl = fetch) {
  const r = await fetchImpl(HUB_URL.replace(/\/+$/, "") + `/api/tenants/${session.tenantId}/einvoice/validate`, {
    method: "POST", headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/xml" }, body: xml,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 503) return { valid: null, unavailable: true, message: "Offizielle Prüfung ist noch nicht eingerichtet – die eingebaute EN-16931-Prüfung wurde trotzdem durchgeführt." };
  if (!r.ok) return { valid: null, unavailable: true, message: "Offizielle Prüfung gerade nicht erreichbar. Bitte später erneut versuchen." };
  const report = j.report || "";
  return { valid: !!j.valid, report, meldungen: kositMeldungen(report), urteil: kositUrteil(report) };
}
