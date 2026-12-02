# Auftrag: iou.fm zum geschlossenen Finanz-Kreislauf ausbauen

Du arbeitest im Projekt iou.fm (Tauri-Desktop-App, `src/` + Sync-Hub `server/` auf Railway). Lies zuerst `CLAUDE.md`, `README.md`, `DISTRIBUTION.md`, `TAURI.md`, `DATEV-Partner-Roadmap.md`, `Marktanalyse_iou-fm.md` und den Code in `src/lib/` und `server/`. Alle Regeln aus `CLAUDE.md` gelten weiter (Bedienungsanleitung mitpflegen, keine Commits ohne Aufforderung, Release nur über `release.sh`, `openExternal` statt `window.open`, Löhne und EBICS-Schlüssel strikt lokal, Owner/Tix-&-Travel-Trennung, nichts Kundenspezifisches hartcodieren).

## Ziel
Ein Unternehmer (zuerst kleine Firmen, Handwerk und Online-Händler) erledigt den kompletten Kreislauf in iou.fm, ohne irgendetwas von Hand nach DATEV zu tragen:

Angebot → Auftrag → Rechnung als E-Rechnung (XRechnung/ZUGFeRD) → Versand → Zahlungseingang wird automatisch von der Bank abgeholt und der Rechnung zugeordnet → Mahnung, falls offen
Eingangsrechnung (E-Mail-Postfach/Upload) → Prüfung nach EN 16931 → Freigabe → Bezahlung per SEPA/EBICS → als bezahlt erkannt
Alles (Ausgangs- und Eingangsrechnungen mit Belegbild und strukturierten Daten, Zahlungen) landet automatisch in DATEV Unternehmen online beim Steuerberater.

Vorbild für Bankanbindung und Zahlungsabgleich ist Billbee: Konto einmal verbinden, Abruf manuell oder automatisch in einstellbaren Intervallen, automatische Zuordnung, Rest manuell zuordnen.

## Ist-Stand (geprüft bei v0.2.81, bitte selbst verifizieren)
- Eingang: `src/lib/invoicePdf.js` liest ZUGFeRD/Factur-X (CII) und XRechnung (UBL), aber nur Zahlungsfelder (IBAN, Betrag, Fälligkeit, Nummer, Lieferant). Fallback Heuristik + OCR, Lieferanten-Gedächtnis, Dublettenschutz in `Rechnungen.jsx`.
- `src/lib/einvoiceValidate.js` (EN-16931-Kernregeln) existiert, wird aber nirgends aufgerufen.
- Beleg-Postfach per E-Mail (`server/inbound.mjs`, Cloudflare-Worker), Hash-Ketten-Archiv `src/lib/belegeArchive.js`, Verfahrensdoku-Vorlage.
- EBICS (`src/lib/ebics/`) holt camt.052/053, `camt.js` liest aber nur Salden, keine Buchungen.
- DATEV: nur Datei-Export EXTF-Buchungsstapel (`src/lib/datevExport.js`), keine Online-API.
- Ausgangsrechnungen und Angebote: gibt es nicht.
- Tarife in `src/lib/billing.js` + `server/billing.mjs` (Basis/Pro/Bank), Stripe SEPA-Abo.

## Vorgehen
1. **Phase 0, ohne Code:** Bestandsaufnahme, dann ein schriftlicher Umsetzungsplan in `docs/plan-kreislauf.md` mit Datenmodell, Sync-Zuordnung (was geht E2E-verschlüsselt zum Hub, was bleibt lokal), Reihenfolge, Risiken und offenen Entscheidungen. Leg mir die offenen Entscheidungen (siehe unten) gesammelt vor und warte auf meine Antwort, bevor du baust.
2. Danach Phase für Phase bauen, jede Phase mit Tests in `test/` (Stil wie die bestehenden `verify_*.mjs`), Bedienungsanleitung (`Bedienungsanleitung.md` + `docs/anleitung.html`) und kurzer Notiz, was fertig ist. Keine Phase gilt als fertig ohne grüne Tests.

## Phase 1: Stammdaten und Datenmodell
- Eigene Firma: Name, Anschrift, USt-IdNr., Steuernummer, Registergericht/HRB, Bankverbindung (aus bestehenden Auftraggeberkonten), Logo, Kleinunternehmer-Schalter.
- Kunden (B2B/B2C, Leitweg-ID für Behörden, E-Mail für E-Rechnungsempfang, bevorzugtes Format).
- Leistungen/Artikel mit Einheit, Preis, Steuersatz (19/7/0, §13b Reverse Charge, innergemeinschaftlich).
- Nummernkreise für Angebote, Rechnungen, Gutschriften: lückenlos, fortlaufend, konfliktsicher auch bei mehreren Geräten und Mitarbeitern (Vergabe zentral über den Hub oder reservierte Blöcke – entscheide begründet).

## Phase 2: Angebote und Rechnungen schreiben
- Angebot anlegen (Positionen, Rabatt, Gültigkeit, Texte), als PDF versenden, Status (offen/angenommen/abgelehnt), mit einem Klick in Auftrag/Rechnung umwandeln.
- Rechnungsarten: normale Rechnung, Abschlagsrechnung, Teil-/Schlussrechnung mit Abzug der Abschläge (BMF-Schreiben vom 15.10.2026 zur E-Rechnung bei Bauleistungen beachten), Storno, Gutschrift.
- Handwerk-Pflichten: Ausweis Lohnkostenanteil nach §35a EStG für Privatkunden, §13b-Hinweis, Leistungszeitraum.
- Branding aus der bestehenden Theme-Engine, Pflichtangaben nach §14 UStG prüfen, bevor eine Rechnung festgeschrieben wird. Festgeschriebene Rechnungen sind unveränderbar (nur Storno), ins Hash-Ketten-Archiv.

## Phase 2b: Dokument-Designer und Platzhalter (Herzstück, muss richtig stark werden)
Der Kunde soll Angebote, Auftragsbestätigungen, Rechnungen, Abschlags-/Schlussrechnungen, Gutschriften, Stornos, Mahnungen und E-Mails so gestalten können, dass sie wie aus seiner eigenen Agentur aussehen. Vorbild für den Funktionsumfang ist der Billbee-Layouteditor, aber moderner und visueller. Nutze für die Oberfläche die vorhandenen Design-Skills (z. B. frontend-design, ui-ux, designer-critic) und lass das Ergebnis am Ende kritisch reviewen.

### Designer
- **Live-Vorschau neben den Einstellungen** (WYSIWYG, A4, mit echten oder Beispieldaten umschaltbar), Elemente per Drag & Drop verschieben, Raster/Hilfslinien, Zoom, Seite 1 und Folgeseiten getrennt ansehen.
- **Vorlagen-Galerie** mit mindestens 6 modernen Startdesigns (klassisch, minimal, kräftig, Handwerk, elegant, kompakt), jederzeit wechselbar ohne Inhalte zu verlieren. Layouts duplizieren, umbenennen, zurücksetzen, als Datei exportieren/importieren.
- **Mehrere Layouts pro Dokumentart**, ein Standard pro Art, pro Beleg auswählbar; optional pro Sprache (Deutsch/Englisch zuerst), feste Texte übersetzbar.
- **Marke:** Logo-Upload (PNG/JPG/SVG) mit Position, Größe, „nur Seite 1"; weitere Logos/Siegel (z. B. Innung, Meisterbetrieb, Zertifikate) frei platzierbar. Beim Logo-Upload Farbpalette automatisch vorschlagen. Primär-, Akzent- und Textfarbe (HEX/RGB/Farbwähler, an die bestehende Theme-Engine `src/lib/theme.js` anknüpfen), Kontrastprüfung mit Warnung.
- **Briefpapier:** Hintergrund-PDF hochladen, getrennt für erste Seite und Folgeseiten; Schalter „Briefpapier bei E-Rechnung weglassen".
- **Schrift:** mehrere gute, lizenzfreie Schriften zur Auswahl (werden ins PDF eingebettet – nötig für PDF/A-3), Größe global und pro Bereich.
- **Bereiche wie bei Billbee, alle einstellbar:**
  - Allgemein: Layoutname, Dateiname mit Platzhaltern, Falz- und Lochmarken, Seitenränder, Schrift.
  - Kopf: Titelzeile („Rechnung", „Angebot" …) und Infoblock (Nummer, Datum, Kundennummer, Leistungszeitraum, Ansprechpartner, Referenz/Bauvorhaben) frei positionierbar, Text oben rechts, Barcode/QR optional.
  - Adressen: Absenderzeile, Empfänger im Fensterbereich nach DIN 5008 (Form A/B), abweichende Liefer-/Baustellenadresse (immer/nur bei Abweichung), Telefon ein/aus.
  - Text vor der Tabelle (Anschreiben) und Text nach der Tabelle, beide mit Platzhaltern und Textbausteinen.
  - Positionstabelle: Spalten wählen und sortieren (Pos., Art.-Nr., Bezeichnung, Langtext, Menge, Einheit, Einzelpreis, Rabatt, Steuer, Gesamt), Titel/Zwischensummen/Gruppen (z. B. „Material", „Arbeitslohn"), Alternativ- und Bedarfspositionen im Angebot, Linien ja/nein, Farben für Kopfzeile und Zebra-Zeilen, Dezimalstellen, Zahlenformat, Netto-/Bruttoanzeige, Bilder pro Position im Angebot.
  - Summenblock: Netto, Steuer je Satz, Brutto, Abschläge, Skonto, §35a-Lohnkostenanteil, bereits gezahlt, offener Betrag.
  - Fuß: bis zu 4 Spalten (Firma, Kontakt, Bank, Register/Steuer), Ausrichtung, Seitenzahlen „Seite x von y", Belegkennung auf Folgeseiten.
  - Zahlungsblock: **GiroCode (EPC-QR)** zum Bezahlen per Banking-App, optional Zahlungslink, Hinweistexte je Zahlart und je Steuerfall (Kleinunternehmer, §13b, innergemeinschaftlich).
  - Angebot: Unterschriftsfeld bzw. digitale Annahme (Link, Klick auf „Angebot annehmen"), Gültigkeitsdatum.
  - Anhänge: PDFs (AGB, Datenblätter) pro Layout anhängen, wahlweise drucken und/oder mailen.
- **Textbausteine-Bibliothek:** wiederverwendbare Texte (Einleitung, Schluss, Zahlungsbedingungen, Gewährleistung, Hinweise), mit Platzhaltern, pro Dokumentart als Standard setzbar.
- **E-Mail-Vorlagen** pro Dokumentart und Mahnstufe (Betreff + Text mit Platzhaltern), Testmail an sich selbst.
- **Nummernkreise mit Platzhaltern** (z. B. `RE-{JJJJ}-{Zähler:5}`), weiterhin lückenlos.

### Platzhalter-System
- **Eine zentrale Registry** (z. B. `src/lib/placeholders.js`) als einzige Quelle der Wahrheit: Name, Gruppe, Beschreibung, Beispielwert, Datentyp, wo erlaubt (Dokument, E-Mail, Dateiname, Nummernkreis). Aus dieser Registry entstehen automatisch: Auswahlmenü im Editor, Autovervollständigung, Hilfe-Seite in der App und der Abschnitt in der Bedienungsanleitung. Ein Test prüft, dass jeder Platzhalter dokumentiert ist.
- **Syntax:** geschweifte Klammern, deutsch lesbar für Handwerker, z. B. `{Kunde.Vorname}`, `{Rechnung.Nummer}`; englische Aliasse optional. Einfügen über einen Button „{ } Platzhalter" an der Cursorposition statt Tippen.
- **Mindestens diese Gruppen** (Umfang orientiert an Billbee): Firma (Name, Adresse, USt-ID, Bank, Telefon, Web), Kunde (Kundennummer, Firma, Anrede, förmliche Anrede, Titel, Vor-/Nachname, „Firma oder Name", E-Mail, Telefon, USt-ID, Leitweg-ID), Adressen (Rechnungs-, Liefer-/Baustellenadresse komplett und einzeln), Beleg (Art, Nummer, Datum, Leistungszeitraum, Bezug/Bauvorhaben, Angebotsnummer, Auftragsnummer, Bearbeiter), Beträge (Netto, Steuer, Brutto, Rabatt, Abschläge, bezahlt, offen, §35a-Anteil), Zahlung (Zahlart, Zahlungsziel in Tagen, Fälligkeitsdatum, Skontobetrag und -frist, IBAN, Verwendungszweck, Zahlungslink), Positionen (nur in einer Schleife), Mahnung (Stufe, Mahngebühr, ursprüngliches Fälligkeitsdatum), Datum/Zeit, Links (Angebot annehmen, Rechnung herunterladen).
- **Formatierung und Logik** wie bei Billbee, nur verständlicher:
  - Datumsformat: `{Rechnung.Datum:TT.MM.JJJJ}`, Kalenderwoche, nur Jahr/Monat.
  - Datumsversatz: `{Heute+14T}`, `{Rechnung.Datum+30T}`, `{Heute-1M}`.
  - Beträge mit/ohne Währung, Zahlenformat nach Kundenland.
  - Bedingte Bereiche: `{wenn Rabatt}…{/wenn}`, `{wenn Kunde.Firma}…{sonst}…{/wenn}`, `{wenn Abschlag}…{/wenn}`.
  - Schleife über Positionen: `{Positionen}…{/Positionen}` mit `{Pos.Nr}`, `{Pos.Bezeichnung}`, `{Pos.Menge}`, `{Pos.Einheit}`, `{Pos.Einzelpreis}`, `{Pos.Gesamt}`.
- **Sicherheit:** Beim Speichern unbekannte oder falsch geschriebene Platzhalter markieren (mit Vorschlag „meintest du …"); leere Werte sauber ausblenden statt `{…}` stehen zu lassen; Platzhalter werden escaped (keine Code-Ausführung, kein HTML-Einschleusen).

### Verhältnis zur E-Rechnung
- Das Layout steuert nur die Optik. Die E-Rechnungs-Daten (XML) kommen immer aus den strukturierten Feldern, nie aus frei gestaltetem Text.
- Konsistenzprüfung vor dem Festschreiben: Beträge, Nummer, Datum, Steuer im sichtbaren PDF müssen dem eingebetteten XML entsprechen.
- Pflichtangaben nach §14 UStG dürfen sich nicht „weggestalten" lassen: Wenn der Kunde ein Pflichtfeld ausblendet, Warnung und Blockade beim Festschreiben.
- Gestaltete PDFs bleiben PDF/A-3-konform (Schriften eingebettet, Farbprofil, keine Transparenz-Probleme durch Briefpapier) – mit veraPDF testen.

## Phase 3: E-Rechnung ausstellen
- Erzeugen: XRechnung (UBL und CII, aktuelle KoSIT-Version) und ZUGFeRD 2.x Profil EN 16931 als PDF/A-3 mit eingebettetem XML (XMP-Metadaten, ICC-Profil). Bibliothek oder Rust-Seite (Tauri-Command) begründet wählen; PDF/A-3-Konformität mit einem Validator prüfen (veraPDF o. ä.) und Testfälle ablegen.
- Selbstprüfung vor Versand: offizieller KoSIT-Validator (Schematron). Da der Hub bewusst ohne Dependencies läuft, als eigener kleiner Railway-Service (Docker) – ohne dass Klartext-Rechnungsdaten dauerhaft gespeichert werden. Alternativ lokal, falls machbar.
- Versand per E-Mail (Resend ist im Hub schon vorhanden) mit XML/PDF-Anhang, SPF/DKIM für eigene Absender-Domain dokumentieren. Peppol nur als spätere Option vorbereiten.
- ZUGFeRD-Profile MINIMUM und BASIC-WL nie als E-Rechnung ausgeben.

## Phase 4: Eingangsrechnungen vollständig
- `validateEInvoice` in den Import einbauen und Ergebnis anzeigen.
- Alle EN-16931-Felder parsen (Positionen, Steuersätze, Käufer/Verkäufer, USt-IDs, Zahlungsbedingungen, Skonto).
- Lesbare Ansicht für XRechnung (Visualisierung wie Rechnung).
- Original-XML unverändert archivieren (das XML ist das steuerliche Original), GoBD-Hinweise in der Verfahrensdoku ergänzen.
- Freigabe-Workflow (Mitarbeiter erfasst, Admin gibt frei) → bestehende SEPA-/EBICS-Auszahlung.

## Phase 5: Bankanbindung und Zahlungsabgleich (wie Billbee)
- **Zwei Wege zur Bank:**
  1. EBICS (vorhanden, Bank-Tarif): camt.053/052-Buchungen vollständig parsen (Betrag, Soll/Haben, Buchungs-/Valutadatum, Verwendungszweck, EndToEndId, Gegenname, Gegen-IBAN, Mandatsreferenz).
  2. Neu: Open-Banking-Kontoabruf über einen BaFin-lizenzierten Kontoinformationsdienst (Vorschlag finAPI, Alternativen prüfen: open-banking.io, Tink, GoCardless). iou.fm selbst darf keine eigene AIS-Lizenz brauchen – die Verbindung läuft über den lizenzierten Anbieter und dessen Web-Formular, iou.fm speichert keine Bank-PIN.
- **Einstellungen pro Konto wie bei Billbee:** Abruf manuell oder automatisch; Intervall wählbar (1×, 2× oder höchstens 4× täglich, mit Zeitfenstern), Datum des letzten Abrufs merken und als Startdatum vorbelegen, Hinweis bei Bank-Limits und wenn die Bank einen zweiten Faktor verlangt (dann manuell). Ablauf der Zustimmung (SCA/Consent) überwachen und rechtzeitig zur Erneuerung auffordern.
- **Zuordnung (Matching), in dieser Reihenfolge:** eigene EndToEndId (iou.fm setzt sie bei eigenen Überweisungen schon) → Rechnungs-/Angebotsnummer im Verwendungszweck → Betrag + Kundenname/IBAN → Teilzahlung, Überzahlung, Skonto, Sammelzahlung mehrerer Rechnungen. Jeder Treffer mit Sicherheitswert; unsichere Treffer als Vorschlag, Rest in einer Liste zum manuellen Zuordnen.
- Ausgänge ebenso: Lastschriften/Überweisungen den Eingangsrechnungen zuordnen und als bezahlt markieren.
- Offene-Posten-Liste (Debitoren/Kreditoren), Mahnstufen mit Vorlagen, Zahlungserinnerung per E-Mail.
- Später vorbereiten: PayPal/Stripe/Shopify-Payments-Auszahlungen als Zahlungsquelle (Shop-Adapter existieren in `src/lib/ecommerce/`).
- **E2E-Prinzip klären:** Ein Kontoinformationsdienst liefert Daten serverseitig. Entwirf, wie der Hub die Umsätze nur durchreicht bzw. sofort mit dem Mandantenschlüssel verschlüsselt und nicht im Klartext speichert. Leg mir den Entwurf vor.

## Phase 6: DATEV-Online-Schnittstelle
- Ziel: Rechnungen, die in iou.fm erstellt oder angenommen/bezahlt werden, gehen automatisch nach DATEV Unternehmen online.
- Umsetzen über die DATEV Online-APIs (DATEV Developer Portal):
  - **Rechnungsdatenservice 1.0** (`accounting:dxso-jobs`): strukturierte Rechnungsdaten + Belegbild → Buchungsvorschläge beim Steuerberater. Für Ausgangs- und Eingangsrechnungen.
  - **Belegbilderservice Rechnungswesen** (`accounting:documents`) als einfache Variante/Fallback für reine Belege.
  - **Nicht** den Rechnungsdatenservice 2.0 verwenden (von DATEV abgekündigt).
  - Den bestehenden EXTF-Export als Fallback behalten.
- Anmeldung „Login mit DATEV" (OAuth 2.0/OpenID Connect, Authorization Code mit PKCE). Client-Secret liegt nie in der Desktop-App, sondern nur im Hub; Tokens verschlüsselt pro Mandant.
- Prüfen, welche Voraussetzungen der Kunde erfüllen muss (DATEV-Login/SmartLogin, Datenservice über die Kanzlei bzw. MyDATEV-Mandantenregistrierung bestellt, Belege online eingerichtet) und daraus einen Einrichtungs-Assistenten in der App bauen.
- Sandbox des Developer Portals nutzen. Registrierung als „DATEV Schnittstellen Anbieter" vorbereiten; die API-Vorgaben (u. a. sparsames Verhältnis von GET zu POST) einhalten. Spätere Marktplatz-Partnerschaft siehe `DATEV-Partner-Roadmap.md`.
- Zahlungsstatus: prüfen, welche DATEV-Schnittstelle Zahlungen/Bankumsätze aufnimmt; wenn keine passende Online-API veröffentlicht ist, sauber dokumentieren und über EXTF abbilden.

## Phase 7: Tarife und Freischaltung
- Vorschlag erarbeiten (nicht ohne mich festlegen): eigener günstiger Einstiegstarif für Angebote + E-Rechnung + Zahlungsabgleich; Bankverbindungen über Open Banking als Zusatz pro Konto (Kosten des Anbieters weiterreichen); EBICS bleibt im Bank-Tarif. Durchsetzung über die bestehende Paywall-Logik, Stripe-Produkte nach `stripe-saas-integration`-Regeln.

## Phase 8: Auslieferung Apple und Windows
- Apple-Developer-Account ist bezahlt. Prüfe, welcher Weg eingerichtet ist (Developer ID + Notarisierung außerhalb des Stores laut `DISTRIBUTION.md`, oder Mac App Store) und mach den gewählten Weg fertig:
  - Mac App Store: App-Sandbox mit nötigen Entitlements (Netzwerk-Client, vom Nutzer gewählte Dateien, Downloads, Keychain), „Apple Distribution"-Zertifikat + Provisioning Profile, eigener MAS-Build ohne Tauri-Updater (Store-Apps dürfen sich nicht selbst aktualisieren), App-Store-Connect-Metadaten, Datenschutz-Angaben.
  - Prüfe die App-Review-Regeln zu Abos (In-App-Kauf-Pflicht vs. B2B-/Unternehmensdienste) für unser Stripe-Abo und leg mir das Ergebnis vor, bevor wir einreichen.
  - CI (`.github/workflows/release.yml`): Apple-Signing-Secrets einkommentieren und dokumentieren.
- Windows: signiertes MSI/EXE (Code-Signing-Zertifikat) und optional Microsoft Store (MSIX). Plan und Schritte dokumentieren.

## Offene Entscheidungen, die du mir in Phase 0 vorlegst
1. Open-Banking-Anbieter (finAPI oder Alternative) mit Kostenvergleich.
2. E2E-Konzept für Bankumsätze aus dem Kontoinformationsdienst.
3. Wo die KoSIT-Validierung und die PDF/A-3-Erzeugung laufen.
4. Vergabe der Nummernkreise bei mehreren Geräten.
4b. PDF-Engine für den Designer (Rendering im Frontend, auf der Rust-Seite oder im Hub) so wählen, dass Vorschau und PDF pixelgleich sind und PDF/A-3 erreicht wird.
5. Mac App Store oder Developer ID, und das Abo-Thema bei Apple.
6. Tarifstruktur.

## Fertig ist es, wenn
Ein Testlauf von Anfang bis Ende funktioniert und als Test abgelegt ist: Angebot → Rechnung als gültige XRechnung und ZUGFeRD (KoSIT und veraPDF grün) → Zahlung kommt per camt-Testdatei bzw. Sandbox-Konto rein → automatisch zugeordnet → Rechnung bezahlt → Beleg + Daten in der DATEV-Sandbox angekommen; dasselbe für eine Eingangsrechnung mit Bezahlung per SEPA. Zusätzlich: Eine Rechnung mit eigenem Logo, Farben, Briefpapier und mehreren Platzhaltern (inkl. Bedingung, Schleife, Datumsversatz) sieht in der Vorschau und im PDF gleich aus und besteht die PDF/A-3-Prüfung; jeder Platzhalter ist in der App-Hilfe und in der Bedienungsanleitung erklärt. Bedienungsanleitung und Verfahrensdokumentation sind aktuell.
