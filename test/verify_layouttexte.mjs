// Layout-Texte je Belegart und Sprache, Zahlart-Hinweise, eigene USt-Hinweise, Fußspalten,
// Infozeilen, Dateiname, Kurzformen, alte Schreibweisen und Texte in der E-Rechnung.
import { layoutTexte, belegTexte, belegZuPdfDaten, pdfDateiname } from "../src/lib/kreislauf/pdfModel.js";
import { festschreiben } from "../src/lib/kreislauf/documents.js";
import { beispielKontext, renderTemplate, schreibweiseVereinheitlichen, platzhalterMigrieren, platzhalterMigrierenTief } from "../src/lib/kreislauf/placeholders.js";
import { buildEInvoice, belegNotizen } from "../src/lib/einvoice/index.js";
import { formatFuerKunde } from "../src/lib/kreislauf/regeln.js";
import { beispielBestellung, kundeAusBestellung, rechnungAusBestellung } from "../src/lib/kreislauf/shopifyBeleg.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const layout = { texte: {
  alle: { vor: "Hallo {CustomerName}", nach: "Danke!", nachEn: "Thanks!", fuss1: "{CompanyName}\n{CompanyStreet}", fuss3: "IBAN {CompanyIban}", dateiname: "Beleg_{DocumentNumber}" },
  rechnung: { vor: "Rechnung für Bestellung #{OrderNumber}", titel: "Ihre Rechnung", infoZeilen: "Bestellung: {OrderNumber}\nLeer: ",
    zahlartTexte: [{ wenn: "paypal", text: "Bereits per PayPal bezahlt." }, { wenn: "vorkasse", text: "Bitte vorab überweisen." }],
    ustHinweise: { KU: "Kein Steuerausweis (§ 19 UStG) – eigener Text" } },
} };

// --- Rückfall-Reihenfolge -------------------------------------------------------------
const lt = layoutTexte(layout, "rechnung", "de");
ok(lt.vor === "Rechnung für Bestellung #{OrderNumber}", "Belegart-Text vor „alle“");
ok(lt.nach === "Danke!", "leeres Feld fällt auf „alle“ zurück");
ok(layoutTexte(layout, "angebot", "de").vor === "Hallo {CustomerName}", "andere Belegart nutzt „alle“");
ok(layoutTexte(layout, "rechnung", "en").nach === "Thanks!" && layoutTexte(layout, "rechnung", "en").vor === undefined, "englische Variante getrennt");
ok(lt.fussSpalten[0] && !lt.fussSpalten[1] && lt.fussSpalten[2], "Fußspalten 1 und 3 gesetzt");
ok(lt.zahlartTexte.length === 2 && lt.ustHinweise.KU, "Zahlart-Texte und USt-Hinweise gelesen");

// --- Gerendert --------------------------------------------------------------------------
const c = beispielKontext();
const doc = { ...c.doc, firma: c.firma, kunde: c.kunde, texte: undefined, bestellung: { nummer: "1042", zahlart: "PayPal Express" } };
const ctx = { doc, firma: c.firma, kunde: c.kunde, heute: "2026-12-01" };
const T = belegTexte(doc, layout, ctx);
ok(T.vor === "Rechnung für Bestellung #1042", `Shopify-Bestellnummer im Text (${T.vor})`);
ok(T.titel === "Ihre Rechnung", "eigener Titel");
ok(T.zahlart.length === 1 && T.zahlart[0] === "Bereits per PayPal bezahlt.", "nur passender Zahlart-Hinweis");
ok(T.fuss.length === 2 && T.fuss[0][0] === c.firma.name, "Fußspalten gerendert, leere übersprungen");
ok(T.info.length === 1 && T.info[0][0] === "Bestellung" && T.info[0][1] === "1042", "Infozeile mit Label, leere Zeile weggelassen");
ok(/^Beleg_/.test(T.dateiname) && !/[{}]/.test(T.dateiname), `Dateiname gerendert (${T.dateiname})`);
ok(belegTexte({ ...doc, texte: { vor: "Eigener", nach: "" } }, layout, ctx).vor === "Eigener", "Text am Beleg hat Vorrang");
ok(belegTexte({ ...doc, art: "angebot" }, {}, ctx).nach.startsWith("Dieses Angebot gilt bis"), "ohne Layout: Standardtext");

// --- Festschreiben und PDF -------------------------------------------------------------
const fest = festschreiben({ ...doc, texte: undefined }, { nummer: "RE-2026-00077" });
fest.texteGerendert = belegTexte(fest, layout, { ...ctx, doc: fest });
const m = belegZuPdfDaten(fest, { heute: "2026-12-01", layout });
const flat = JSON.stringify(m);
ok(m.titel === "Ihre Rechnung", "PDF-Titel aus Layout");
ok(flat.includes("Bereits per PayPal bezahlt.") && flat.includes("Rechnung für Bestellung #1042"), "PDF enthält Zahlart-Hinweis und Einleitung");
const sichtbar = JSON.stringify({ ...m, layout: undefined, texte: undefined });
ok(!/\{[A-Za-z]/.test(sichtbar), "keine offenen Platzhalter im sichtbaren PDF-Inhalt");
ok(pdfDateiname(fest) === "Beleg_RE-2026-00077.pdf", `Dateiname am festen Beleg (${pdfDateiname(fest)})`);
const geaendert = { ...layout, texte: { ...layout.texte, rechnung: { ...layout.texte.rechnung, vor: "NEU" } } };
ok(JSON.stringify(belegZuPdfDaten(fest, { heute: "2026-12-01", layout: geaendert })).includes("Rechnung für Bestellung #1042"), "festgeschriebener Beleg ändert sich nicht mit dem Layout");

// --- Eigener USt-Hinweis ----------------------------------------------------------------
const ku = festschreiben({ ...doc, firma: { ...c.firma, kleinunternehmer: true }, positionen: doc.positionen.map((p) => ({ ...p, steuerfall: "KU" })) }, { nummer: "RE-2026-00078" });
ku.texteGerendert = belegTexte(ku, layout, { ...ctx, doc: ku });
const mku = JSON.stringify(belegZuPdfDaten(ku, { heute: "2026-12-01", layout }));
ok(mku.includes("eigener Text"), "USt-Hinweis aus Layout ersetzt Standard");

// --- E-Rechnung ---------------------------------------------------------------------------
const notes = belegNotizen(fest, { hinweise: [] });
ok(notes.includes("Rechnung für Bestellung #1042") && notes.includes("Bereits per PayPal bezahlt."), "Texte als Notizen für die E-Rechnung");
const xml = buildEInvoice(fest, "zugferd-en16931").xml;
ok(xml.includes("Rechnung für Bestellung #1042") && !/\{[A-Za-z][\w.]*\}/.test(xml), "XML enthält gerenderte Texte, keine Platzhalter");
ok(/BuyerOrderReferencedDocument>\s*<ram:IssuerAssignedID>1042</.test(xml), "Shopify-Bestellnummer als Bestellreferenz (BT-13)");
const ubl = buildEInvoice(fest, "xrechnung-ubl").xml;
ok(/<cac:OrderReference>\s*<cbc:ID>1042</.test(ubl), "BT-13 auch in UBL");

// --- Standardformat ----------------------------------------------------------------------
ok(formatFuerKunde({}) === "zugferd-en16931", "Standard: ZUGFeRD (E-Rechnung)");
ok(formatFuerKunde({ leitwegId: "991-12345-67" }).startsWith("xrechnung"), "Behörde mit Leitweg-ID: XRechnung");

// --- Kurzformen und alte Schreibweisen -------------------------------------------------
ok(schreibweiseVereinheitlichen("{SoldArticlesLoop}x{/SoldArticlesLoop}") === "{Items}x{/Items}", "Kurzform Artikelschleife");
ok(schreibweiseVereinheitlichen("{DiscountAvailable}R{/DiscountAvailable}") === "{if HasDiscount}R{/if}", "Kurzform Bereich Rabatt");
ok(schreibweiseVereinheitlichen("{TotalSumNoCurrency}") === "{AmountGross:noCurrency}", "Kurzform Summe ohne Währung");
ok(renderTemplate("{DocumentDate+14d:DD.MM.YYYY}", ctx) === renderTemplate("{Beleg.Datum+14T:TT.MM.JJJJ}", ctx) && /^\d\d\.\d\d\.\d{4}$/.test(renderTemplate("{DocumentDate+14d:DD.MM.YYYY}", ctx)), "englisches Datumsformat und Versatz");
ok(!/\{/.test(renderTemplate("Bestellung {OrderNumber} vom {OrderDate:DD.MM.YYYY}", ctx)), "englische Namen werden ersetzt");
ok(platzhalterMigrieren("{Kunde.AnredeFoermlich} {wenn nicht Rabatt}a{sonst}b{/wenn} {Positionen}{Pos.Bezeichnung}{/Positionen} {Heute+14T:TT.MM.JJJJ} {Betrag_Brutto:ohneWährung} {BelegNummer}") === "{CustomerSalutationFormal} {if not HasDiscount}a{else}b{/if} {Items}{ItemTitle}{/Items} {Today+14d:DD.MM.YYYY} {AmountGross:noCurrency} {DocumentNumber}", "alte Vorlagen werden auf englische Namen umgeschrieben");
ok(platzhalterMigrieren("Preis {{ ${x.y} {Unbekannt.Feld}") === "Preis {{ ${x.y} {Unbekannt.Feld}", "fremde Klammern bleiben unberührt");
const tief = platzhalterMigrierenTief({ texte: { rechnung: { vor: "{Beleg.Nummer}" } }, n: 3 });
ok(tief && tief.texte.rechnung.vor === "{DocumentNumber}" && tief.n === 3 && platzhalterMigrierenTief({ a: "{DocumentNumber}" }) === null, "Layout-Objekt wird umgeschrieben, unverändertes bleibt null");

// --- Shopify-Rechnung mit Layout-Texten ------------------------------------------------
const b = beispielBestellung();
const { kunde } = kundeAusBestellung(b, []);
const r = rechnungAusBestellung(b, { firma: c.firma, kunde, datum: "2026-11-30", texte: { vor: "Bestellung #{OrderNumber}", nach: "" } });
ok(r.doc.texte.vor === "Bestellung #{OrderNumber}" && r.doc.texte.nach === "", "Shopify-Rechnung übernimmt Layout-Texte");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
