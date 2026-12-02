// Hilfe-Bausteine für die Automatik: verständliche Erklärungen direkt dort, wo man sie braucht.
// Inhalt passt zur Bedienungsanleitung (Abschnitte „Regeln verstehen“ und „Platzhalter richtig einsetzen“).
import { useState } from "react";
import { placeholdersFor, GRUPPEN } from "../lib/kreislauf/placeholders.js";
import { openExternal } from "../lib/openExternal.js";

const GLOSSAR_URL = "https://stefanthespider.github.io/iou.fm/anleitung.html#glossar";

const box = { background: "var(--raised)", borderRadius: 8, padding: "10px 12px", marginTop: 8 };
const tab = { width: "100%", borderCollapse: "collapse", fontSize: 13 };
const td = { padding: "6px 8px", borderTop: "1px solid var(--border)", verticalAlign: "top", whiteSpace: "normal" };
// Platzhalter-Hilfe als Karten untereinander: bleibt in jeder Spaltenbreite lesbar, Code bricht um.
const liste = { display: "grid", gap: 8, marginTop: 8, minWidth: 0, maxWidth: "100%" };
const karte = { border: "1px solid var(--border, #242a33)", borderRadius: 8, padding: "10px 12px", background: "var(--raised, #1b1f27)", minWidth: 0, overflow: "hidden" };
const kopf = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" };
const codeBox = { display: "block", margin: "8px 0 6px", padding: "6px 8px", borderRadius: 6, background: "var(--bg, #0a0c0f)", color: "var(--text, #e9ecf2)", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "break-word" };
const ergebnisZeile = { color: "var(--text, #e9ecf2)", opacity: 0.8, fontSize: 13, lineHeight: 1.45, overflowWrap: "anywhere" };

// Kleine Erklärung unter einer Überschrift im Regel-Editor.
export function Tipp({ children }) {
  return <p className="note" style={{ marginTop: -4 }}>💡 {children}</p>;
}

// Große, aufklappbare Erklärung oben in der Automatik.
export function RegelnErklaert() {
  return (
    <details className="card">
      <summary style={{ cursor: "pointer" }}><b>So funktionieren Regeln</b> <span className="note">(in 2 Minuten verstanden, mit Beispielen)</span></summary>

      <p>Jede Regel ist ein ganzer Satz mit drei Teilen:</p>
      <div style={box}>
        <b>Wann</b> passiert etwas? → <b>Nur wenn</b> das zutrifft … → <b>Dann</b> mach das.
        <p className="note" style={{ margin: "6px 0 0" }}>Beispiel: <i>Wenn eine Shopify-Bestellung bezahlt wurde, nur wenn das Lieferland Deutschland ist, dann Rechnung erstellen und per E-Mail senden.</i></p>
      </div>

      <h4>Die drei Teile</h4>
      <table style={tab}><tbody>
        <tr><td style={td}><b>Wann?</b></td><td style={td}>Der Auslöser. Genau einer pro Regel, z. B. „neue Bestellung“, „Bestellung bezahlt“, „Rechnung überfällig (14 Tage)“ oder „jeden Montag um 8 Uhr“.</td></tr>
        <tr><td style={td}><b>Nur wenn …</b></td><td style={td}>Filter. Leer lassen heißt: gilt immer. Mehrere Punkte: wähle „alle Punkte passen“ (UND) oder „mindestens ein Punkt passt“ (ODER).</td></tr>
        <tr><td style={td}><b>Dann …</b></td><td style={td}>Die Schritte, von oben nach unten. Ein Schritt kann warten („3 Tage warten“), danach geht es automatisch weiter.</td></tr>
      </tbody></table>

      <h4>Welche Regel zuerst? Welche hebt welche auf?</h4>
      <ul style={{ margin: "4px 0 0 18px" }}>
        <li><b>Reihenfolge:</b> Passieren mehrere Regeln beim selben Ereignis, laufen sie in der Reihenfolge der Liste, oben zuerst. Mit ↑ ↓ änderst du sie.</li>
        <li><b>Alle passenden Regeln laufen.</b> Eine Regel hebt eine andere nicht von selbst auf.</li>
        <li><b>„Danach keine weiteren Regeln“:</b> Hakst du das bei einer Regel an und sie greift, laufen die Regeln darunter für dieses Ereignis nicht mehr. Greift sie nicht (Bedingung passt nicht), geht es normal mit der nächsten weiter.</li>
        <li><b>Nie doppelt:</b> Jeder Schritt läuft pro Bestellung bzw. Rechnung höchstens einmal, auch wenn Shopify ein Ereignis zweimal meldet.</li>
        <li><b>Ausgeschaltete Regeln</b> werden einfach übersprungen.</li>
      </ul>

      <div style={box}>
        <b>Faustregel für unterschiedliche Rechnungen:</b> die speziellen Fälle nach oben, mit Haken bei „Danach keine weiteren Regeln“. Die allgemeine Regel ganz nach unten, ohne Bedingung.
        <table style={{ ...tab, marginTop: 6 }}><tbody>
          <tr><td style={td}>1.</td><td style={td}>Wenn bezahlt, nur wenn Tags der Bestellung enthalten „Reise“ → Rechnung mit § 25 UStG, <b>danach keine weiteren Regeln</b></td></tr>
          <tr><td style={td}>2.</td><td style={td}>Wenn bezahlt, nur wenn Lieferland ist nicht Deutschland → Rechnung auf Englisch, <b>danach keine weiteren Regeln</b></td></tr>
          <tr><td style={td}>3.</td><td style={td}>Wenn bezahlt → normale Rechnung (für alles Übrige)</td></tr>
        </tbody></table>
        <p className="note" style={{ margin: "6px 0 0" }}>Eine Reise-Bestellung bekommt nur Regel 1. Eine Bestellung aus Österreich nur Regel 2. Alles andere landet bei Regel 3.</p>
      </div>

      <h4>Beispiele zum Nachbauen</h4>
      <ul style={{ margin: "4px 0 0 18px" }}>
        <li><b>Rechnung sofort:</b> Wann: Bestellung bezahlt. Dann: Rechnung erstellen, E-Mail mit Rechnung senden.</li>
        <li><b>Firmenkunden mit Zahlungsziel:</b> Wann: neue Bestellung. Nur wenn: Kundenart ist Firmenkunde. Dann: Rechnung erstellen (Zahlungsziel 30 Tage), E-Mail senden.</li>
        <li><b>Mahnen:</b> Wann: Rechnung 14 Tage überfällig. Dann: nächste Mahnstufe erstellen und mailen. Läuft nur, wenn die App deinen Zahlungsstand geschickt hat. Bezahlte Rechnungen werden nicht gemahnt.</li>
        <li><b>Erstattung:</b> Wann: Geld erstattet. Dann: Gutschrift erstellen und mailen.</li>
        <li><b>Stammkunden danken:</b> Wann: Bestellung bezahlt. Nur wenn: Anzahl Bestellungen des Kunden ist mindestens 5. Dann: E-Mail „Danke“ senden.</li>
      </ul>

      <h4>Sicher ausprobieren</h4>
      <p className="note" style={{ marginTop: 0 }}>Mit <b>„Probelauf“</b> siehst du, was eine Regel mit einer echten Bestellung tun würde, ohne etwas zu senden oder eine Nummer zu verbrauchen. Jede E-Mail-Vorlage hat eine <b>Test-E-Mail</b> an dich selbst. Neue Regeln laufen nur für Ereignisse ab dem Einschalten, nie rückwirkend.</p>
    </details>
  );
}

const ANWENDUNGEN = [
  ["den Kunden anreden", "{CustomerSalutationFormal},", "Sehr geehrte Frau Dr. Müller,"],
  ["locker anreden, Firmen förmlich", "{if CustomerCompany}Sehr geehrte Damen und Herren,{else}Hallo {CustomerFirstName},{/if}", "je nach Kunde der eine oder andere Gruß"],
  ["die Rechnung nennen", "Rechnung {DocumentNumber} vom {DocumentDate}", "Rechnung RE-2026-00042 vom 02.12.2026"],
  ["die Bestellung nennen", "Ihre Bestellung {OrderNumber}", "Ihre Bestellung 1001"],
  ["aufzählen, was gekauft wurde", "{OrderItems}", "2 × Ticket Konzert, 1 × Hotel"],
  ["Betrag und Frist", "Bitte überweisen Sie {AmountOpen} bis {DueDate}.", "Bitte überweisen Sie 54,89 € bis 16.12.2026."],
  ["eine Frist ab heute", "bis {Today+7d}", "bis 09.12.2026"],
  ["nur bei offenem Betrag zur Zahlung auffordern", "{if AmountOpen}Bitte zahlen Sie bis {DueDate}.{else}Vielen Dank, schon bezahlt.{/if}", "je nach Zahlungsstand"],
  ["Datum anders schreiben", "{DocumentDate:DD. MMMM YYYY}", "2. Dezember 2026"],
  ["Betrag ohne €-Zeichen", "{AmountGross:noCurrency}", "54,89"],
];

// Platzhalter-Hilfe im Vorlagen-Editor: Anwendungsfälle zum Einfügen und das Glossar aller Platzhalter.
export function PlatzhalterHilfe({ onEinfuegen, kontext = "email", anwendungen = ANWENDUNGEN }) {
  const [reiter, setReiter] = useState("faelle");
  const knopf = (x) => <button key={x[0]} className={`btn small ${reiter === x[0] ? "" : "ghost"}`} onClick={() => setReiter(x[0])}>{x[1]}</button>;
  return (
    <details style={{ marginTop: 8, minWidth: 0, maxWidth: "100%" }} open>
      <summary className="note" style={{ cursor: "pointer" }}><b>Platzhalter: so setzt du sie ein</b></summary>
      <p className="note" style={{ margin: "4px 0" }}>Ein Platzhalter ist ein Wort in geschweiften Klammern. Beim Senden wird er durch den echten Wert ersetzt: aus <code>{"{DocumentNumber}"}</code> wird „RE-2026-00042“. Klick auf „Einfügen“ setzt ihn an die Stelle, an der dein Cursor im Text steht. Groß- und Kleinschreibung ist egal, Tippfehler werden rot angezeigt.</p>
      <div className="row" style={{ gap: 6, margin: "6px 0", flexWrap: "wrap" }}>{[["faelle", "Was möchtest du schreiben?"], ["glossar", "Glossar: alle Platzhalter"], ["syntax", "Wenn, Schleife, Datum"]].map(knopf)}</div>
      {reiter === "faelle" && (
        <div style={liste}>
          {anwendungen.map(([wozu, code, ergebnis]) => (
            <div key={wozu} style={karte}>
              <div style={kopf}>
                <b style={{ fontSize: 14 }}>{wozu}</b>
                {onEinfuegen && <button className="btn small" style={{ flexShrink: 0 }} onClick={() => onEinfuegen(code)}>Einfügen</button>}
              </div>
              <code style={codeBox}>{code}</code>
              <div style={ergebnisZeile}>Ergebnis: {ergebnis}</div>
            </div>
          ))}
        </div>
      )}
      {reiter === "glossar" && <PlatzhalterGlossar kontext={kontext} onEinfuegen={onEinfuegen} />}
      {reiter === "syntax" && <SyntaxHilfe onEinfuegen={onEinfuegen} />}
    </details>
  );
}

const TYP_TEXT = { text: "Text", datum: "Datum", betrag: "Betrag", zahl: "Zahl", bool: "Ja/Nein (für {if …})", liste: "Liste" };
// Suche ohne Umlaut-Sorgen: „fällig“ findet auch „Faellig“; frühere Namen zählen als Suchwörter.
const norm = (x) => String(x).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
const suchText = (e) => norm(`${e.name} ${e.beschreibung} ${e.beispiel} ${e.gruppe} ${e.alias.join(" ")}`);

// Glossar: alle Platzhalter nach Kategorie, darin alphabetisch, mit Suche und Einfügen-Knopf.
export function PlatzhalterGlossar({ kontext = "email", onEinfuegen }) {
  const [q, setQ] = useState("");
  const alle = placeholdersFor(kontext);
  const teile = norm(q.trim()).split(/\s+/).filter(Boolean);
  const treffer = alle.filter((e) => teile.every((t) => suchText(e).includes(t)));
  return (
    <div style={{ minWidth: 0 }}>
      <input type="search" placeholder="Suchen, z. B. Bestellnummer, Fällig, Anrede, IBAN …" value={q} onChange={(e) => setQ(e.target.value)}
        style={{ width: "100%", boxSizing: "border-box", marginTop: 8, fontSize: 14 }} aria-label="Platzhalter suchen" />
      <p className="note" style={{ margin: "6px 0 0" }}>{treffer.length} von {alle.length} Platzhaltern{q ? ` für „${q}“` : ""}. Datumsangaben kannst du verschieben (<code>{"{DueDate+7d}"}</code>) und formatieren (<code>{"{DocumentDate:DD.MM.YYYY}"}</code>).</p>
      <button type="button" className="btn ghost small" style={{ marginTop: 6 }} onClick={() => openExternal(GLOSSAR_URL)}>Glossar in der Anleitung öffnen</button>
      {GRUPPEN.map((g) => {
        const xs = treffer.filter((e) => e.gruppe === g).sort((a, b) => a.name.localeCompare(b.name));
        if (!xs.length) return null;
        return (
          <section key={g} style={{ marginTop: 14 }}>
            <h4 style={{ margin: "0 0 4px", fontSize: 15 }}>{g} <span className="note" style={{ fontWeight: 400 }}>({xs.length})</span></h4>
            <div style={liste}>
              {xs.map((e) => (
                <div key={e.name} style={karte}>
                  <div style={kopf}>
                    <code style={{ ...codeBox, margin: 0, flex: 1, fontWeight: 600 }}>{`{${e.name}}`}</code>
                    {onEinfuegen && <button className="btn small" style={{ flexShrink: 0 }} onClick={() => onEinfuegen(`{${e.name}}`)}>Einfügen</button>}
                  </div>
                  <div style={{ ...ergebnisZeile, opacity: 1, marginTop: 6 }}>{e.beschreibung}</div>
                  <div style={{ ...ergebnisZeile, marginTop: 4 }}>Wird zu: <b>{String(e.beispiel || "–")}</b> <span className="note">· {TYP_TEXT[e.typ] || e.typ}</span></div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {!treffer.length && <p className="note" style={{ marginTop: 10 }}>Nichts gefunden. Versuche ein anderes Wort, z. B. „Kunde“ oder „Datum“.</p>}
    </div>
  );
}

const SYNTAX = [
  ["Nur wenn etwas zutrifft", "{if HasDiscount}Sie erhalten einen Rabatt.{/if}", "Der Satz erscheint nur, wenn es einen Rabatt gibt."],
  ["Sonst etwas anderes", "{if AmountOpen}Bitte zahlen Sie bis {DueDate}.{else}Bereits bezahlt, danke!{/if}", "Je nach Zahlungsstand der eine oder andere Satz."],
  ["Wenn etwas nicht zutrifft", "{if not CustomerCompany}Hallo {CustomerFirstName},{/if}", "Nur bei Privatkunden."],
  ["Jede Position aufzählen", "{Items}{ItemQuantity} × {ItemTitle}: {ItemTotal}\n{/Items}", "Eine Zeile je Position."],
  ["Datum verschieben", "{DocumentDate+14d}", "14 Tage nach dem Rechnungsdatum. d = Tage, w = Wochen, m = Monate, y = Jahre."],
  ["Datum formatieren", "{DocumentDate:DD. MMMM YYYY}", "2. Dezember 2026. DD Tag, MM Monat, MMMM Monatsname, YYYY Jahr, KW Kalenderwoche."],
  ["Betrag ohne €", "{AmountGross:noCurrency}", "1.117,11 (oder :number für 1117.11)"],
  ["Eine echte Klammer", "{{", "ergibt „{“"],
];
function SyntaxHilfe({ onEinfuegen }) {
  return (
    <div style={liste}>
      {SYNTAX.map(([wozu, code, erkl]) => (
        <div key={wozu} style={karte}>
          <div style={kopf}>
            <b style={{ fontSize: 14 }}>{wozu}</b>
            {onEinfuegen && <button className="btn small" style={{ flexShrink: 0 }} onClick={() => onEinfuegen(code)}>Einfügen</button>}
          </div>
          <code style={codeBox}>{code}</code>
          <div style={ergebnisZeile}>{erkl}</div>
        </div>
      ))}
    </div>
  );
}
