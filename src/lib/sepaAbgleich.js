// Abgleich: Eine bereits bei der Bank eingereichte SEPA-Überweisungsdatei (pain.001) einlesen und die
// darin bezahlten, in iou.fm noch „offenen" Rechnungen finden. Für den Fall, dass eine Zahlung lief,
// der Status aber nicht in iou.fm ankam – so wird nichts doppelt bezahlt.
//
// Zuordnung (streng, lieber eine Rechnung zu wenig als eine falsche):
//   IBAN gleich UND Betrag gleich (Rechnungsbetrag oder Betrag nach Skonto)
//   UND – falls die Rechnung eine Nummer hat – Nummer steht in EndToEndId oder Verwendungszweck.
//   Ohne Rechnungsnummer: nur, wenn genau EINE offene Rechnung mit IBAN + Betrag passt.

const normIban = (s) => String(s ?? "").replace(/\s+/g, "").toUpperCase();
const normTxt = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, "");

export function istSepaUeberweisung(xmlText) {
  const t = String(xmlText || "");
  return /pain\.001/i.test(t) && /CstmrCdtTrfInitn/.test(t);
}

function text(el, sel) {
  const n = el.getElementsByTagNameNS("*", sel);
  return n && n.length ? (n[0].textContent || "").trim() : "";
}
function kind(el, name) {
  for (const c of Array.from(el.children || [])) if (c.localName === name) return c;
  return null;
}

/** pain.001 → { msgId, execDate, debtorIban, payments:[{ name, iban, amountCents, endToEndId, purpose }] } */
export function parseSepaUeberweisung(xmlText, DOMParserImpl = (typeof DOMParser !== "undefined" ? DOMParser : null)) {
  if (!DOMParserImpl) throw new Error("XML-Parser nicht verfügbar.");
  const doc = new DOMParserImpl().parseFromString(String(xmlText), "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("Die Datei ist keine gültige XML-Datei.");
  const root = doc.getElementsByTagNameNS("*", "CstmrCdtTrfInitn")[0];
  if (!root) throw new Error("Keine SEPA-Überweisungsdatei (pain.001).");
  const msgId = text(root, "MsgId");
  const payments = [];
  let execDate = ""; let debtorIban = "";
  for (const pmt of Array.from(root.getElementsByTagNameNS("*", "PmtInf"))) {
    const ex = kind(pmt, "ReqdExctnDt");
    execDate = execDate || (ex ? (text(ex, "Dt") || (ex.textContent || "").trim()) : "");
    const dbtrAcct = kind(pmt, "DbtrAcct");
    debtorIban = debtorIban || (dbtrAcct ? normIban(text(dbtrAcct, "IBAN")) : "");
    for (const tx of Array.from(pmt.getElementsByTagNameNS("*", "CdtTrfTxInf"))) {
      const amt = text(tx, "InstdAmt");
      const cdtr = kind(tx, "Cdtr");
      const acct = kind(tx, "CdtrAcct");
      payments.push({
        name: cdtr ? text(cdtr, "Nm") : "",
        iban: acct ? normIban(text(acct, "IBAN")) : "",
        amountCents: Math.round(parseFloat(amt.replace(",", ".")) * 100) || 0,
        endToEndId: text(tx, "EndToEndId"),
        purpose: text(tx, "Ustrd"),
      });
    }
  }
  return { msgId, execDate, debtorIban, payments };
}

/**
 * Offene Rechnungen den Zahlungen der Datei zuordnen.
 * rows: [{ r, centsVoll, centsZahlbar }] nur OFFENE Rechnungen.
 * Gibt { treffer:[{ payment, r }], ohneTreffer:[payment] } zurück. Jede Rechnung höchstens einmal.
 */
export function ordneZu(payments, rows) {
  const vergeben = new Set();
  const treffer = []; const ohneTreffer = [];
  for (const p of payments) {
    const kandidaten = rows.filter(({ r, centsVoll, centsZahlbar }) =>
      !vergeben.has(r.id) && normIban(r.iban) === p.iban && p.amountCents > 0 &&
      (p.amountCents === centsVoll || p.amountCents === centsZahlbar));
    const mitNr = kandidaten.filter(({ r }) => {
      const nr = normTxt(r.invoiceNumber);
      return nr && (normTxt(p.endToEndId) === nr || normTxt(p.purpose).includes(nr));
    });
    let hit = null;
    if (mitNr.length === 1) hit = mitNr[0];
    else if (!mitNr.length) {
      const ohneNr = kandidaten.filter(({ r }) => !normTxt(r.invoiceNumber));
      if (ohneNr.length === 1 && kandidaten.length === 1) hit = ohneNr[0];
    }
    if (hit) { vergeben.add(hit.r.id); treffer.push({ payment: p, r: hit.r }); }
    else ohneTreffer.push(p);
  }
  return { treffer, ohneTreffer };
}
