// Beispiel-Belege für die Kreislauf-Tests (fiktive Daten).
import { festschreiben } from "../../../src/lib/kreislauf/documents.js";

export const firma = {
  name: "Muster Bau GmbH", strasse: "Hauptstr. 1", plz: "10115", ort: "Berlin", land: "DE",
  telefon: "+49 30 123456", email: "rechnung@musterbau.example", ustId: "DE123456789", steuernummer: "12/345/67890",
  registergericht: "Amtsgericht Berlin-Charlottenburg", hrb: "HRB 12345", geschaeftsfuehrer: "Max Muster",
  bank: { name: "Testbank", iban: "DE02 1203 0000 0000 2020 51", bic: "BYLADEM1001", inhaber: "Muster Bau GmbH" },
};
export const kundeB2B = { nr: "K-1001", typ: "B2B", firma: "Kunde AG", vorname: "Erika", nachname: "Beispiel", strasse: "Weg 2", plz: "20095", ort: "Hamburg", land: "DE", email: "einkauf@kunde.example", ustId: "DE987654321" };
export const kundeBehoerde = { nr: "B-1", typ: "Behoerde", firma: "Stadt Musterstadt", strasse: "Rathausplatz 1", plz: "12345", ort: "Musterstadt", land: "DE", eRechnungEmail: "xrechnung@musterstadt.example", leitwegId: "04011000-12345-34" };

export const positionen = [
  { id: "t", typ: "titel", bezeichnung: "Material" },
  { id: "p1", artikelNr: "FL-30", bezeichnung: "Fliesen 30×60", langtext: "Feinsteinzeug & anthrazit <matt>", menge: 12.5, einheit: "MTK", einzelpreisCent: 3990, steuerfall: "S19" },
  { id: "p2", bezeichnung: "Fliesenleger", menge: 8, einheit: "HUR", einzelpreisCent: 5500, steuerfall: "S19", istLohn: true, rabattProzent: 5 },
  { id: "p3", bezeichnung: "Fachbuch Fliesen", menge: 1, einheit: "H87", einzelpreisCent: 2999, steuerfall: "S7" },
];

export function rechnung(extra = {}) {
  const d = { id: "doc-1", art: "rechnung", status: "entwurf", datum: "2026-11-29", leistungVon: "2026-11-20", leistungBis: "2026-11-27",
    firma, kunde: kundeB2B, positionen, rabattProzent: 3, zahlungszielTage: 14, skonto: { tage: 7, prozent: 2 }, bezug: "Badsanierung", ...extra };
  return festschreiben(d, { nummer: extra.nummer || "RE-2026-00042", now: 1764400000000 });
}
