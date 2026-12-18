// Proforma-Zuordnung und PDF-Verweise für Eingangsrechnungen.
import { proformaKandidaten, rechnungVerweis, hatPdf } from "../src/lib/rechnungPdf.js";
import { parseInvoice } from "../src/lib/invoiceParse.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };
const rechnung = { id: "r1", creditorName: "Voss & Votava GmbH", iban: "AT61 1904 3002 3457 3201", amount: "39374.00", status: "offen" };
const alle = [
  rechnung,
  { id: "p1", creditorName: "Voss & Votava GmbH", iban: "AT611904300234573201", amount: "39374.00", status: "erledigt", proforma: true, invoiceNumber: "PF-12", erledigtAm: "2026-12-15" },
  { id: "p2", creditorName: "Voss und Votava", iban: "AT611904300234573201", amount: "1000.00", status: "erledigt", erledigtAm: "2026-12-10" },
  { id: "p3", creditorName: "Voss & Votava GmbH", iban: "AT611904300234573201", amount: "39374.00", status: "offen", proforma: true },
  { id: "p4", creditorName: "Anderer Lieferant", iban: "DE89370400440532013000", amount: "39374.00", status: "erledigt" },
  { id: "p5", creditorName: "Voss & Votava GmbH", iban: "AT611904300234573201", amount: "39374.00", status: "erledigt", endrechnungId: "x" },
];
const k = proformaKandidaten(rechnung, alle);
ok(k.map((x) => x.r.id).join() === "p1,p2", "nur bezahlte, noch nicht zugeordnete Rechnungen desselben Lieferanten: " + k.map((x) => x.r.id).join());
ok(k[0].r.id === "p1" && k[0].gleicherBetrag, "Proforma mit gleichem Betrag steht oben");
ok(k[1].differenz === 100000 - 3937400, "Betragsabweichung wird berechnet");
const ohneIban = proformaKandidaten({ id: "r2", creditorName: "voss & votava gmbh", amount: "1000" }, alle);
ok(ohneIban.some((x) => x.r.id === "p2"), "Zuordnung auch ohne IBAN über den Namen");
ok(proformaKandidaten({ id: "r3", creditorName: "Neu GmbH", amount: "5" }, alle).length === 0, "ohne passende Proforma: keine Kandidaten");
const v = rechnungVerweis({ id: "a", invoiceNumber: "1", ablagePfad: "2026/2026-12_Dezember/a.pdf", fileName: "x.pdf" });
ok(v.ablagePfad.endsWith("a.pdf") && hatPdf(v), "PDF-Verweis bleibt im Archiv erhalten");
ok(!hatPdf({ id: "b" }), "ohne Serverablage kein PDF");
ok(parseInvoice(["PROFORMA RECHNUNG", "Betrag 100,00 EUR"]).proforma === true, "Proforma im Text erkannt");
ok(parseInvoice(["Rechnung Nr. 4711", "Betrag 100,00 EUR"]).proforma === false, "normale Rechnung keine Proforma");
console.log(`Proforma: ${pass} ok, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
