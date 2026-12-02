// camt.052/053 auslesen – nur die Salden (kein Buchungsdetail nötig für die Kontostandanzeige).
//
// In einem camt-Kontoauszug steht der Saldo in <Bal>-Blöcken. Codes (Tp/CdOrPrtry/Cd):
//   OPBD = Opening Booked (Anfangssaldo)
//   CLBD = Closing Booked  (Schlusssaldo – das ist „der Kontostand")
//   ITBD = Interim Booked  (Zwischensaldo, v. a. in camt.052 untertags)
//   CLAV / ITAV = verfügbarer Saldo
// Bewusst leichtgewichtig per Regex geparst (kein DOM nötig, läuft überall identisch).

const CLOSING_PRIORITY = ["CLBD", "CLAV", "ITBD", "ITAV", "PRCD"];

function pickTag(block, tag) {
  const m = block.match(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? m[1] : null;
}

// Liefert alle Salden als Liste { code, amount (Zahl), currency, creditDebit ('CRDT'|'DBIT'), signed }.
export function parseCamtBalances(xml) {
  const s = String(xml || "");
  const blocks = s.match(/<(?:\w+:)?Bal\b[^>]*>[\s\S]*?<\/(?:\w+:)?Bal>/g) || [];
  const out = [];
  for (const b of blocks) {
    const code = (pickTag(b, "Cd") || pickTag(b, "Prtry") || "").trim();
    const amtM = b.match(/<(?:\w+:)?Amt\b[^>]*\bCcy="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?Amt>/);
    if (!amtM) continue;
    const currency = amtM[1];
    const amount = parseFloat(String(amtM[2]).trim());
    const cdi = (pickTag(b, "CdtDbtInd") || "CRDT").trim().toUpperCase();
    const signed = cdi === "DBIT" ? -Math.abs(amount) : Math.abs(amount);
    out.push({ code, amount, currency, creditDebit: cdi, signed });
  }
  return out;
}

// Der „Kontostand": bevorzugt Schlusssaldo (CLBD), sonst nächstbeste Saldenart.
// Rückgabe: { code, signed, currency, creditDebit } oder null.
export function parseCamtBalance(xml) {
  const all = parseCamtBalances(xml);
  if (!all.length) return null;
  for (const code of CLOSING_PRIORITY) {
    const hit = all.find((b) => b.code === code);
    if (hit) return hit;
  }
  return all[all.length - 1];
}

// IBAN des Kontos aus dem camt (für die Anzeige „welches Konto").
export function parseCamtAccountIban(xml) {
  const m = String(xml || "").match(/<(?:\w+:)?Acct>[\s\S]*?<(?:\w+:)?IBAN>([\s\S]*?)<\/(?:\w+:)?IBAN>/);
  return m ? m[1].trim() : null;
}

// ---------------------------------------------------------------------------
// Buchungen (Umsätze) aus camt.052/053/054 vollständig lesen – Grundlage für den
// automatischen Zahlungsabgleich. Sammelbuchungen (mehrere TxDtls in einem Ntry) werden in
// Einzelumsätze aufgelöst. Beträge in Cent, mit Vorzeichen (+ Eingang, − Ausgang).
import { parseXml, kid, kids, at, t, txt } from "../einvoice/xml.js";

const cents = (s) => { const n = Number(String(s || "").trim()); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
const dateOf = (n) => (t(n, "Dt") || t(n, "DtTm")).slice(0, 10);
const partyName = (p) => t(p, "Nm") || t(p, "Pty/Nm");
const partyIban = (a) => t(a, "Id/IBAN");

async function stableId(parts) {
  const data = new TextEncoder().encode(parts.join("|"));
  const h = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function parseCamtEntries(xml) {
  const root = parseXml(xml);
  const doc = kids(root, "BkToCstmrStmt")[0] || kids(root, "BkToCstmrAcctRpt")[0] || kids(root, "BkToCstmrDbtCdtNtfctn")[0];
  if (!doc) throw new Error("Keine camt.052/053/054-Datei.");
  const blocks = [...kids(doc, "Stmt"), ...kids(doc, "Rpt"), ...kids(doc, "Ntfctn")];
  const out = [];
  for (const st of blocks) {
    const konto = t(st, "Acct/Id/IBAN");
    for (const e of kids(st, "Ntry")) {
      const cd = t(e, "CdtDbtInd").toUpperCase();
      const sign = cd === "DBIT" ? -1 : 1;
      const status = (t(e, "Sts/Cd") || t(e, "Sts")).toUpperCase() || "BOOK";
      const buchung = dateOf(kid(e, "BookgDt")), valuta = dateOf(kid(e, "ValDt"));
      const bankRef = t(e, "AcctSvcrRef");
      const ccy = at(e, "Amt")?.attrs.Ccy || "EUR";
      const txs = kids(e, "NtryDtls").flatMap((d) => kids(d, "TxDtls"));
      const total = cents(t(e, "Amt"));
      const list = txs.length ? txs : [null];
      for (let i = 0; i < list.length; i++) {
        const x = list[i];
        const amtTx = x ? (t(x, "AmtDtls/TxAmt/Amt") || t(x, "Amt")) : "";
        const betrag = sign * (x && amtTx && list.length > 1 ? cents(amtTx) : total);
        const rp = kid(x, "RltdPties");
        const gegen = sign > 0 ? { name: partyName(kid(rp, "Dbtr")) || partyName(kid(rp, "UltmtDbtr")), iban: partyIban(kid(rp, "DbtrAcct")) }
          : { name: partyName(kid(rp, "Cdtr")) || partyName(kid(rp, "UltmtCdtr")), iban: partyIban(kid(rp, "CdtrAcct")) };
        const rmt = kid(x, "RmtInf");
        const zweck = [...kids(rmt, "Ustrd").map(txt), ...kids(rmt, "Strd").map((s) => t(s, "CdtrRefInf/Ref"))].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
          || t(e, "AddtlNtryInf");
        const e2eId = t(x, "Refs/EndToEndId");
        const rec = {
          konto, buchung, valuta, betragCent: betrag, waehrung: ccy, status, bankRef,
          zweck, e2eId: e2eId === "NOTPROVIDED" ? "" : e2eId, mandatsRef: t(x, "Refs/MndtId"), glaeubigerId: t(rp, "Cdtr/Id/PrvtId/Othr/Id"),
          gegenName: gegen.name, gegenIban: (gegen.iban || "").replace(/\s+/g, ""),
          buchungstext: t(e, "AddtlNtryInf"), quelle: "camt",
        };
        rec.id = await stableId([konto, buchung, betrag, bankRef, e2eId, zweck, i]);
        out.push(rec);
      }
    }
  }
  return out;
}
