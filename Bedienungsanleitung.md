# iou.fm – Bedienungsanleitung

Alles, was du zum Loslegen brauchst – einfach erklärt, Schritt für Schritt.

**Was ist iou.fm?** Dein Werkzeug, um Überweisungen einmal sauber vorzubereiten und dann gesammelt auszuzahlen – Gehälter, Kundenerstattungen und Lieferantenrechnungen. Die App erstellt daraus eine fertige **SEPA-Datei**, die du in deinem Online-Banking hochlädst (funktioniert mit jeder Bank). Mit dem Zusatzmodul *EBICS* sendest du direkt aus der App an die Bank. Alle Daten liegen **verschlüsselt** auf deinem Gerät.

> Tipp: Oben rechts in der App gibt es jederzeit den Button **Hilfe**, der diese Anleitung öffnet.

---

## 1 · In 5 Minuten startklar

**Installieren**
- Neueste Version auf der Download-Seite holen.
- macOS: .dmg öffnen, iou.fm in „Programme" ziehen und starten. Beim ersten Start fragt der Mac einmal „Aus dem Internet geladen – öffnen?" → **Öffnen**. (iou.fm ist von Apple geprüft, kein Umweg nötig.)
- Windows: Setup starten → „Weitere Informationen" → „Trotzdem ausführen".
- Updates kommen automatisch.

**Anmelden**
- Beim ersten Mal über „Neue Firma einrichten" dein Admin-Konto anlegen. Danach Login mit Benutzername + Passwort.
- ⚠️ Das Passwort entschlüsselt deine Daten – bei Verlust **nicht** wiederherstellbar. Sicher aufbewahren.

**Touch ID / Windows Hello:** Nach dem ersten Login kannst du den Fingerabdruck aktivieren – danach genügt beim Start der Finger.

**Hell oder dunkel anzeigen:** Oben rechts auf deinen Namenskreis tippen → „Helle Ansicht" / „Dunkle Ansicht". Diese Wahl gilt nur für dich auf diesem Gerät – sie ändert nichts bei deinen Kolleginnen und Kollegen.

**Ersteinrichtung (Admin) unter „Einstellungen → Stammdaten":**
1. Auftraggeberkonto anlegen (dein Firmenkonto, von dem überwiesen wird).
2. Module wählen (Erstattungen oder Sammelüberweisung; optional Rechnungen).
3. Mitarbeiter anlegen.
4. Optional: Shop verbinden, Steuerberater-Versand, Aussehen.

**So findest du dich zurecht**
- **Start:** Nach dem Anmelden landest du auf der Startseite. Oben stehen Kacheln mit dem, was heute zu tun ist (z. B. „2 überfällig · 1.240 €" mit dem Knopf „Freundlich erinnern"). Ein Klick auf eine Kachel bringt dich direkt hin. Darunter findest du **Alle Bereiche** als Kacheln, sortiert nach Verkaufen, Bezahlen, Personal, Shop und Ablage.
- **Neue Rechnung:** Der grüne Knopf **„+ Neue Rechnung"** steht am Computer immer oben links, auf dem Handy unten rechts. Ein Klick öffnet sofort eine neue Rechnung. Auf der Startseite kannst du auch direkt einen deiner letzten Kunden antippen, dann ist er schon eingetragen. Am Computer geht es noch schneller mit der Taste **N**.
- **Am Computer:** Links steht immer die Seitenleiste mit allen Bereichen. Ganz unten findest du die **Einstellungen** (Firma, Layout, Automatik, DATEV, Stammdaten).
- **Auf dem Handy:** Unten stehen Start, Rechnungen, Zahlungen, Erstattung und **Mehr**. Unter „Mehr" findest du alle übrigen Bereiche und die Einstellungen, mit Suchfeld.
- **Weiter, wo du aufgehört hast:** Angefangene Rechnungen stehen auf der Startseite, ein Klick öffnet sie wieder.

## 2 · Wer darf was (Rollen)

| Aufgabe | Mitarbeiter | Admin |
|---|:--:|:--:|
| Anmelden, Daten erfassen/pflegen | ✓ | ✓ |
| Erstattungen & Rechnungen vorbereiten | ✓ | ✓ |
| Archiv ansehen | ✓ | ✓ |
| **SEPA-Datei erstellen / auszahlen** | – | ✓ |
| **Gehälter** sehen & verarbeiten | – | ✓ |
| Stammdaten (Konten, Benutzer, Shop, Abo …) | – | ✓ |

So entsteht ein **Vier-Augen-Prinzip**: Mitarbeiter bereiten vor, nur ein Admin zahlt aus.

## 3 · Gehälter auszahlen (nur Admin)

1. **Löhne** öffnen (Seitenleiste, auf dem Handy unter „Mehr").
2. DATEV-Abrechnungs-PDF hineinziehen – Namen, IBANs, Beträge werden erkannt.
3. Zeilen prüfen (Geschäftsführer per „GF" markierbar/zurückhaltbar).
4. Konto + Ausführungsdatum → **SEPA-Lohndatei herunterladen**.

> Gehaltsdaten bleiben streng lokal – nie synchronisiert, für Mitarbeiter nicht sichtbar.

## 4 · Kunden Geld zurückzahlen (Erstattungen)

1. **Erstattungen** öffnen (Seitenleiste bzw. untere Leiste).
2. Bestellnummer → „Aus … laden" (wenn ein Shop verbunden ist) oder „+ Leere Zeile".
3. IBAN des Kunden ergänzen.
4. Erstattungsart wählen: voll / Stornogebühr % / fester Betrag.
5. Grund im Kommentar festhalten.
6. Auswählen → als Admin SEPA-Datei erstellen.

Tipp: Über das **Suchfeld** (Bestellnummer oder Name) findest du einen Eintrag schnell. Auch unter **Stornos** gibt es diese Suche.

> Schutz vor Doppelzahlung: bereits erstattete/stornierte oder doppelte Bestellungen lösen eine Warnung aus.

## 5 · Lieferantenrechnungen zahlen

1. **Eingangsrechnungen** öffnen, PDFs laden (E-Rechnung exakt, sonst Mustererkennung; gescannte PDFs werden per Texterkennung gelesen).
   - **Per E-Mail eingegangene Rechnungen (automatisch):** Leite eine Rechnung (PDF) an deine `belege-…@iou-tech.com` weiter. iou.fm liest sie **automatisch im Hintergrund** ein – sie ist also schon da, wenn du die Eingangsrechnungen öffnest. Ein Banner oben zeigt, wie viele Rechnungen noch **geprüft** werden müssen. Mit **„E-Mail-Eingang prüfen"** kannst du sofort nachsehen. (Belege ohne IBAN, z. B. Tickets, werden übersprungen.)
   - **Prüfen & freigeben:** Jede Rechnung hat das Feld **„Geprüft & freigegeben?"** (Standard **Nein**). Erst auf **Ja** fließt sie in die SEPA-Datei bzw. den EBICS-Versand; es wird automatisch festgehalten, **wer geprüft hat**. So wird nie etwas Ungeprüftes ausgezahlt.
   - **Wer darf prüfen/weiterleiten:** Admins immer; Mitarbeiter nur, wenn der Admin sie unter **Stammdaten → Benutzer** freischaltet. Mitarbeiter sehen außerdem **keine vom Admin geladenen Rechnungen** (auch nicht im Archiv) – nur per E-Mail eingegangene bzw. selbst geladene.
2. Lieferanten-Gedächtnis füllt bekannte IBANs automatisch.
3. Prüfen → als Admin **SEPA-Datei erstellen**. Was dabei passiert:
   - **SEPA-Datei erstellt = archiviert.** iou.fm kann (ohne EBICS) nicht bei der Bank nachsehen, ob überwiesen wurde. Deshalb gilt: Sobald die Datei erstellt ist, wandern die Rechnungen **sofort und auf allen Geräten** ins **Rechnungsarchiv** – auch bei deinen Kollegen. Sie stehen nirgends mehr als „offen".
   - **Keine zweite Datei:** Niemand kann für dieselbe Rechnung noch einmal eine SEPA-Datei erstellen – auch nicht auf einem anderen Gerät. iou.fm zeigt dann, wer die Datei wann erstellt hat.
   - **Datei nochmal gebraucht?** Nur über das **Rechnungsarchiv** (Admin, Seitenleiste → Ablage) → beim Lauf **„erneut laden"**. Der Lauf steht auf allen Geräten im Archiv.
   - Ohne Internetverbindung erstellt iou.fm **keine** SEPA-Datei – sonst könnten die Kollegen nicht erfahren, dass die Rechnungen schon in einer Datei stecken.
   - Die Rechnungs-PDFs dieses Laufs (auch die per E-Mail eingegangenen) werden zum Lauf im Rechnungsarchiv abgelegt und **automatisch an DATEV bzw. den Steuerberater gesendet**. Belege, die schon beim E-Mail-Eingang an DATEV gingen, werden nicht doppelt geschickt.
   - Mit dem **Zusatzmodul EBICS** kannst du danach direkt **„Per EBICS an Bank senden"**.
4. **Rechnung ist schon bezahlt (z. B. über eine Proforma, per Karte oder PayPal)?** Bei der Rechnung auf **„Bereits bezahlt…“** klicken. Im Fenster wählst du, über welche **Proforma-Rechnung** sie bezahlt wurde – iou.fm zeigt dir die bezahlten Rechnungen desselben Lieferanten und markiert, ob der Betrag übereinstimmt – oder **„Ohne Proforma“**. Ein Klick auf **„Geprüft & als bezahlt ablegen“** erledigt alles in einem Schritt: Die Rechnung gilt als geprüft, wandert ins **Rechnungsarchiv** (mit Verweis auf die Proforma) und geht an DATEV/Steuerberater. Sie kommt **nicht** in eine Überweisung. Das darf jeder, der Rechnungen prüfen darf.
   - **Proforma-Rechnungen** erkennt iou.fm meist selbst (Wort „Proforma“ in der Rechnung oder im Dateinamen). Sonst stellst du bei der Rechnung **„Proforma?“** auf **Ja**. Sie wird ganz normal bezahlt; die endgültige Rechnung ordnest du ihr später über „Bereits bezahlt…“ zu.
   - **Ablage-Ordner (einmal einrichten, gilt für alle Rechner):** Ein Admin legt unter **Stammdaten → Belege & Buchhaltung → „Ablage-Ordner für Rechnungen“** mit **„Ordner wählen …“** einen Ordner fest – am besten in Dropbox, Google Drive, OneDrive oder iCloud. Jeder Rechner der Firma findet ihn dann automatisch in seinem eigenen Dropbox-/Drive-Ordner. Eingelesene Rechnungen landen sofort im Unterordner **„Eingang“**. Sobald eine Rechnung bezahlt ist (SEPA-Datei, „Bereits bezahlt…“ oder Abgleich), verschiebt iou.fm sie in **Jahr → Monat** (Monat = Zahlungsdatum), z. B. `2026/2026-12_Dezember/2026-12-18_Voss_Votava_GmbH_RE-4711.pdf`. Die Dateinamen haben nur Unterstriche, keine Leerzeichen. Die PDFs liegen nicht auf dem iou.fm-Server.
   - **PDF öffnen:** **„📄 PDF“** bei der Rechnung oder im **Rechnungsarchiv** (Lauf aufklappen) öffnet die Datei aus dem Ablage-Ordner.
5. **Schon bezahlt?** Erscheint die Warnung, kannst du die Rechnung mit **„Nur an Steuerberater weiterleiten (nicht zahlen)"** trotzdem in die Buchhaltung geben, ohne sie erneut zu überweisen.
6. **Rechnungen wurden überwiesen, stehen aber noch unter „offen"?** Zwei Wege (nur Admin):
   - **Am schnellsten:** Die SEPA-Datei, die bei der Bank eingereicht wurde (liegt im Ordner „Downloads"), einfach in das Feld **„Rechnungen hierher ziehen"** ziehen. iou.fm erkennt die Überweisungsdatei, zeigt die passenden offenen Rechnungen an und verschiebt sie nach deiner Bestätigung ins Archiv. Es entsteht **keine** neue Datei.
   - Oder Rechnungen auswählen → **„Als bezahlt markieren"** → bestätigen.
7. **Später erneut senden:** Im **Rechnungsarchiv** (nur Admin) hat jeder Lauf den Button **„An DATEV/Steuerberater senden"** – auch Tage später und geräteübergreifend.

**Belege automatisch an DATEV/Steuerberater:** Ist standardmäßig an. Trage unter **Stammdaten → Belege & Buchhaltung** die E-Mail deines Steuerberaters (und, mit verbundenem eigenem Postfach, deine DATEV-Upload-Adresse) ein. Wer Belege lieber selbst weitergibt, schaltet dort „Bezahlte Rechnungen" aus.

**Erstattungen** funktionieren genauso: Mit der SEPA-Datei wandern sie auf allen Geräten ins Archiv, keine Erstattung kann in eine zweite Datei, und die Datei gibt es erneut nur im Archiv. Was in einer SEPA-Datei steckt, lässt sich nicht wieder öffnen.

> Die **Rechnungsnummer steht immer im Verwendungszweck** (B2B-Zuordnung). Lädst du eine bereits bezahlte Rechnung erneut hoch, kommt sofort die Warnung „bereits bezahlt".
> Optional: Fälligkeit als Ausführungsdatum, Skonto, Vier-Augen-Prinzip.

## 5b · Angebote & Rechnungen schreiben

Nur sichtbar, wenn ein Admin unter **Einstellungen → Stammdaten → Module** „Angebote & Rechnungen schreiben" aktiviert. Dann erscheinen in der Seitenleiste unter **Verkaufen** die Bereiche **Rechnungen & Angebote**, **Zahlungseingänge** (Kontoauszug zuordnen), **Mahnungen**, **Kunden** und **Leistungen & Artikel**. Was du nur einmal einstellst, liegt unter **Einstellungen**: **Firma, Steuer & Nummern**, **Rechnungs-Layout**, **Automatik (Regeln)** und **DATEV**.

**Einrichtung:** Solange noch etwas fehlt, zeigt die **Startseite** die Kachel **„Einrichtung: noch … Schritte"** mit Fortschrittsbalken: Firma & Steuer, Bankverbindung, Rechnungs-Layout und (optional) Wenn-Dann-Regeln. Ein Klick auf einen Schritt bringt dich direkt an die richtige Stelle. Ist alles erledigt, verschwindet die Kachel. Steuer und Kleinunternehmer stellst du unter **Einstellungen → Firma, Steuer & Nummern** ein, das Layout unter **Rechnungs-Layout**, die Regeln unter **Automatik (Regeln)**.

**Neue Rechnung schreiben:** Grünen Knopf **„+ Neue Rechnung"** klicken (oder Taste **N**). Ein Angebot legst du in **Rechnungen & Angebote** mit „+ Angebot" an, oder auf der Startseite über „+ Angebot".

**Verwendungszweck auf der Rechnung:** Jede Rechnung mit offenem Betrag zeigt direkt unter dem Titel einen Kasten **„Verwendungszweck – bitte genau so angeben"**, den deine Kunden einfach kopieren können, und daneben einen **QR-Code zum Bezahlen (GiroCode)**. Scannt der Kunde ihn mit seiner Banking-App, sind Empfänger, IBAN, Betrag und Verwendungszweck schon ausgefüllt. Bezahlte Rechnungen und Gutschriften haben weder Kasten noch QR-Code.

**Ich möchte festlegen, was im Verwendungszweck steht → so geht's:**

1. **Einstellungen → Firma, Steuer & Nummern** öffnen, Kasten **„Verwendungszweck"**.
2. Bei **Aufbau** wählen:
   - **Automatisch** (Standard): „Referenz / Rechnungsnummer", z. B. `1001 / RE-2026-00042`. Gibt es keine Referenz, steht nur die Rechnungsnummer da.
   - **Nur die Rechnungsnummer.**
   - **Eigenes Muster** mit den Platzhaltern `{Rechnungsnummer}`, `{Referenz}`, `{Kundennummer}` und `{Kundenname}`, z. B. `{Kundennummer} / {Rechnungsnummer}`. Ist ein Teil leer, fällt er samt Trennzeichen weg.
3. Die **Vorschau** zeigt sofort, wie es aussieht. Ist der Text länger als 140 Zeichen oder enthält er Zeichen wie `#` oder `&`, die manche Banken ersetzen, siehst du einen Hinweis.
4. Mit den beiden Häkchen schaltest du den **Kasten** und den **QR-Code** ein oder aus.

**Was ist die Referenz?** Hast du einen Shop angebunden, ist es die **Bestellnummer** aus dem Shop. Ohne Shop trägst du sie in der Rechnung im Feld **„Ihr Zeichen / Bestellnr."** ein, z. B. die Bestellnummer deines Kunden. Lässt du das Feld leer, steht nur die Rechnungsnummer im Verwendungszweck.

Im Rechnungstext deines Layouts setzt du denselben Text mit dem Platzhalter `{PaymentReference}` ein. Der alte Satz „unter Angabe der Rechnungsnummer" wird automatisch zu „mit dem Verwendungszweck …", und eine eigene Zeile „Bitte … als Verwendungszweck angeben" fällt weg, weil das jetzt im Kasten steht. Ein Entwurf hat noch keine Rechnungsnummer: Dort steht nur die Referenz, und der QR-Code kommt erst mit dem Festschreiben dazu.

**Entwurf löschen:** Solange eine Rechnung oder ein Angebot noch nicht festgeschrieben ist, kannst du sie löschen: im Editor über **„Entwurf löschen"** oder in der Liste über **„Löschen"** neben dem Entwurf. Mehrere Entwürfe markierst du mit dem Häkchen vorne und löschst sie mit **„Markierte löschen"**. Vor dem Löschen fragt die App kurz nach. Einen **leeren Entwurf** (ohne Kunde und ohne Positionen) musst du gar nicht löschen: Verlässt du ihn, verschwindet er von selbst. Festgeschriebene Rechnungen kann man nicht löschen, nur stornieren. So verlangen es die Regeln für ordnungsgemäße Buchführung (GoBD).

**Einmal einrichten (Bereich „Firma, Steuer & Nummern")**
1. Firmendaten eintragen: Name, Anschrift, Steuernummer oder USt-IdNr., Bankverbindung (Auftraggeberkonto aus den Stammdaten wählen). Kleinunternehmer setzen den Haken „§ 19 UStG".
2. Nummernkreise prüfen. Vorgabe: `AN-{YYYY}-{Counter:4}` für Angebote, `RE-{YYYY}-{Counter:5}` für Rechnungen, Neubeginn jedes Jahr. Du kannst Muster, erste Nummer und Rücksetzung (jedes Jahr, jeden Monat, nie) ändern.
3. Brauchst du getrennte Rechnungsnummern, z. B. für Reisen und für Tickets → klicke **+ Weiteren Rechnungs-Nummernkreis anlegen** und gib ihm einen Namen und ein eigenes Muster. Welche Rechnung welchen Kreis nutzt, legst du in der **Automatik** im Schritt **Beleg erstellen** fest.

**Kunden und Leistungen anlegen**
- **Kunden:** Firmenkunde, Privatkunde oder Behörde. Bei Behörden ist die **Leitweg-ID** Pflicht, sonst wird die XRechnung abgelehnt. Pro Kunde wählst du das bevorzugte E-Rechnungsformat.
- **Leistungen & Artikel:** Bezeichnung, Langtext, Einheit, Netto-Preis, Steuer. Der Haken „Arbeitslohn" sorgt dafür, dass bei Privatkunden der Lohnanteil nach § 35a EStG ausgewiesen wird.

**Angebot schreiben und in eine Rechnung umwandeln**
1. **+ Angebot** (oder direkt **+ Rechnung**). Im Feld **Kunde** einfach tippen – Name, Firma, Kundennummer, Ort oder E-Mail – und den Treffer anklicken (oder mit den Pfeiltasten wählen und Enter drücken). Gibt es den Kunden noch nicht, klickst du auf **„… als neuen Kunden anlegen“**, füllst das kurze Formular aus und klickst **„Kunde anlegen und übernehmen“**. Er wird auch unter **Kunden** gespeichert.
2. Positionen über **+ Leistung aus Liste …**, **+ Freie Position** oder **+ Titel** (Zwischenüberschrift) hinzufügen. Positionen lassen sich als **Alternativ** oder **Bedarf** markieren, sie zählen dann nicht zur Summe.
3. Rabatt je Position oder für den ganzen Beleg, Zahlungsziel und Skonto eintragen. Die Summen rechnet die App je Steuersatz.
4. Texte vor und nach den Positionen schreiben. Über **{ } Platzhalter** fügst du Felder wie `{CustomerSalutation}` oder `{DueDate}` ein. Tippfehler zeigt die App sofort an („Meintest du …").
5. Angebot als **Angenommen** oder **Abgelehnt** markieren. **In Rechnung umwandeln** übernimmt Kunde und Positionen (nur die gewählten Alternativ-/Bedarfspositionen).

**Festschreiben und E-Rechnung**
1. **Festschreiben** prüft die Pflichtangaben nach § 14 UStG und vergibt die nächste Nummer. Die Nummer kommt zentral, damit sie auch bei mehreren Geräten lückenlos bleibt. Dafür brauchst du Internet.
2. Danach ist der Beleg **unveränderbar** (GoBD). Fehler korrigierst du mit **Stornieren**: Es entsteht eine Stornorechnung mit eigener Nummer, danach schreibst du eine neue Rechnung.
3. **XML herunterladen** erzeugt die E-Rechnung als XRechnung (CII oder UBL) oder ZUGFeRD-XML (Profil EN 16931). Fehlt etwas, sagt die App genau, was.
4. **E-Rechnung (PDF)** lädt die Rechnung als ZUGFeRD-PDF herunter: ein normales PDF zum Lesen, in dem die E-Rechnung als XML steckt. Das ist jetzt der Standard für jede Rechnung. Nur wenn für den Kunden „nur PDF (keine E-Rechnung)“ eingestellt ist oder noch Pflichtangaben fehlen, heißt der Knopf **PDF** und lädt ein einfaches PDF. Die Datei wird beim ersten Mal erzeugt und verschlüsselt archiviert; danach bekommst du immer genau dieselbe Datei. Vor dem Festschreiben heißt der Knopf **PDF-Entwurf** (mit „Entwurf" im Titel).
5. **Offiziell prüfen (KoSIT)** schickt die E-Rechnung an den amtlichen Prüfdienst der KoSIT. Du siehst „annehmbar“ oder die genauen Fehler und Hinweise. Die Rechnung wird dabei nicht gespeichert.
6. **ZUGFeRD-PDF herunterladen** (Format „ZUGFeRD 2 / Factur-X" wählen) erzeugt ein PDF/A-3, in dem die E-Rechnung als XML steckt. Der Kunde kann es lesen und seine Software kann es automatisch verarbeiten.
7. **Test-E-Mail** (installierte App) schickt die Rechnung oder das Angebot als PDF, mit Betreff und Text aus deiner E-Mail-Vorlage, so wie der Kunde sie bekäme, an eine Test-Adresse deiner Wahl. Am Beleg ändert sich nichts. Auch für Entwürfe möglich.

> **Test-E-Mail an dich selbst:** Überall, wo iou.fm E-Mails verschickt, kannst du dir die E-Mail vorher selbst schicken. Beim Klick auf den Test-Knopf wählst du die Adresse: deine Firmen-E-Mail, eine gespeicherte Test-Adresse oder „Andere Adresse eintragen …“ (mit Haken bei „Adresse für weitere Tests merken“ steht sie beim nächsten Mal in der Liste). Die E-Mail hat **[TEST]** im Betreff und oben einen Hinweis, wer sie im Ernstfall bekäme. Es ändert sich dabei nichts: kein Versandstatus, keine Nummer. Nach dem Senden zeigt die App, ob die E-Mail zugestellt oder vom Empfänger-Server abgelehnt wurde.


**Aussehen festlegen (Bereich „Gestaltung")**
1. **+ Neues Layout** und eine von sechs Vorlagen wählen: Klassisch, Modern, Handwerk, Elegant, Minimal oder Kompakt.
2. Farben, Schrift und Schriftgröße einstellen. Eine Farbe wählst du im Farbfeld, tippst sie als Hex-Wert ein (z. B. `3ddc97`) oder gibst sie als RGB-Werte (Rot, Grün, Blau, je 0–255) ein. Alle drei Eingaben bleiben gleich. Rechts siehst du sofort die Vorschau, wahlweise mit einer Beispielrechnung oder einem deiner Belege.
3. **Logo** als PNG oder JPEG hochladen, Breite und Position wählen. Oder ein **Briefpapier** als PDF, PNG oder JPEG hochladen: Hat das PDF zwei Seiten, wird die zweite für die Folgeseiten genutzt. Mit Briefpapier entfallen Logo und Fußzeile, weil dein Briefpapier sie schon enthält.
4. Spalten der Positionstabelle ein- oder ausblenden (z. B. Rabatt oder USt.-Satz), Linienart, Ränder, Falzmarken und Fußzeile einstellen.
5. Unter **Gilt für** legst du fest, ob das Layout für alle Belege oder nur z. B. für Angebote gilt. **Als Standard verwenden** macht es zur Vorgabe.
6. **Feste Anhänge**: Lade PDFs wie AGB, Widerrufsbelehrung oder den Sicherungsschein für Pauschalreisen hoch. Mit Haken bei **mit E-Mail senden** gehen sie bei jeder automatischen E-Mail mit einem Beleg in diesem Layout mit. So kannst du z. B. ein Layout „Reise“ mit Sicherungsschein und ein Layout „Tickets“ ohne anlegen.

Anschriftfeld und Infoblock sitzen fest nach DIN 5008, damit die Adresse im Fensterumschlag passt. Pflichtangaben wie Steuernummer, Rechnungsdatum und Leistungszeitraum druckt die App immer mit. PDFs erzeugt nur die installierte App (Mac/Windows), nicht die Browser-Version.

**Layouts übernehmen oder sichern (Importieren / Exportieren)**

Ich möchte fertige Layouts auf einmal übernehmen, z. B. aus einer Vorlagen-Datei → öffne **Einstellungen → Rechnungs-Layout** und klicke oben auf **Importieren**. Wähle die Datei (`.json`). Neue Layouts kommen dazu. Gibt es ein Layout mit demselben Namen schon, ersetzt der Import nur seine Texte, Logo und Anhänge bleiben. So kannst du eine Vorlagen-Datei erneut einspielen, ohne doppelte Layouts. Kopien aus früheren Importen mit dem Zusatz „(Import)“ räumt der Import dabei weg, Entwürfe, die eine solche Kopie nutzen, bekommen das verbliebene Layout. Neue Layouts übernehmen Logo, Farben und Schrift von deinem Standard-Layout, außer die Datei legt sie selbst fest. Legt die Datei ein Layout als Standard fest, wird es der Standard für seine Belegart. Mitgelieferte E-Mail-Vorlagen landen unter **Automatik (Regeln)**, gleichnamige werden aktualisiert. Prüfe die Layouts und klicke dann auf **Änderungen speichern**, erst dann sehen alle Mitarbeiter sie.

Mit **Exportieren** speicherst du alle Layouts mit ihren Texten als Datei im Ordner „Downloads“, z. B. als Sicherung. Logo und Briefpapier sind nicht in der Datei.

**Texte auf der Rechnung festlegen (Bereich „Rechnungs-Layout“ → „Texte auf dem Beleg“)**

Ich möchte eigene Texte auf meinen Rechnungen, z. B. mit der Shopify-Bestellnummer → öffne **Einstellungen → Rechnungs-Layout**, wähle das Layout und scrolle zu **Texte auf dem Beleg**.

1. Wähle bei **Texte für** die Belegart: **Alle Belege** gilt als Grundlage, **Rechnung**, **Angebot**, **Auftragsbestätigung**, **Gutschrift** oder **Stornorechnung** nur für diese Art. Ein leeres Feld nimmt den Text von „Alle Belege“, ist auch der leer, den Standardtext. Den siehst du grau im leeren Feld.
2. Wähle **Sprache**: Deutsch oder Englisch. Englische Rechnungen (Kunde oder Regel auf Englisch) nehmen die englischen Texte.
3. Fülle die Felder, alle mit Platzhaltern. Ein Klick auf einen Platzhalter oder ein Beispiel in der Hilfe darunter setzt ihn an die Stelle, an der der Cursor steht. Tippfehler zeigt die App sofort an.
   - **Absenderzeile über der Anschrift**: die kleine Zeile über der Kundenadresse im Fenster. Leer = Firmenname · Straße · Ort.
   - **Überschrift** (statt „Rechnung“) und **Betreffzeile**, z. B. `Ihre Bestellung #{OrderNumber}`.
   - **Text über der Positionstabelle** und **Text unter der Tabelle**, z. B. `vielen Dank für Ihre Bestellung {OrderNumber} vom {OrderDate}.`
   - **Zusätzliche Zeilen im Infoblock** rechts oben, je Zeile `Bezeichnung: Wert`, z. B. `Bestellung: {OrderNumber}`. Leere Werte lässt die App weg.
   - **Fußbereich Spalte 1 bis 4**: deine eigene Fußzeile in bis zu vier Spalten. Sobald eine Spalte gefüllt ist, ersetzt sie die automatische Fußzeile.
   - **Dateiname des PDFs**, z. B. `Rechnung_{DocumentNumber}_{CustomerName}`. Er gilt für das PDF und den Mail-Anhang.
4. **Hinweistexte je Zahlart**: Klicke **+ Hinweistext für eine Zahlart**, trage bei **Zahlart enthält …** z. B. `PayPal` ein und als Text `Der Betrag wurde bereits per PayPal bezahlt.` Leer lassen heißt: immer drucken.
5. **Steuerhinweise anpassen**: Hier ersetzt du den Pflichthinweis je Steuerfall, z. B. für Kleinunternehmer, innergemeinschaftliche Lieferung oder Reverse Charge, durch deinen eigenen Wortlaut.
6. **Zahlarten umbenennen**: Aus `paypal` oder `manual` wird z. B. „PayPal“ oder „Vorkasse“. Dieser Name erscheint überall, wo `{PaymentMethod}` steht.
7. Die Vorschau rechts zeigt sofort eine Beispielrechnung mit deinen Texten.

Beim **Festschreiben** werden alle Texte fertig ausgefüllt mit der Rechnung gespeichert. Änderst du später das Layout, bleiben alte Rechnungen genau so, wie sie verschickt wurden.

**Verschiedene Layouts für verschiedene Fälle**
- Lege für jeden Fall ein eigenes Layout an (**+ Neues Layout**), z. B. „Reise“, „Tickets“, „Englisch“.
- In einer Rechnung wählst du das Layout oben im Editor unter **Layout**. Dabei übernimmt die Rechnung die Texte dieses Layouts.
- Automatisch geht es über die **Automatik**: Im Schritt **Beleg erstellen** wählst du je Regel das Layout, z. B. „Wenn Artikel enthält ‚Reise‘, dann Layout ‚Reise‘“.

**Nur noch E-Rechnungen**
Ab 2025 müssen Firmen E-Rechnungen empfangen können, ab 2027 müssen Firmen mit mehr als 800.000 € Umsatz sie auch an Firmenkunden schicken. iou.fm erzeugt deshalb jede Rechnung standardmäßig als **ZUGFeRD-PDF**: Für Menschen ein normales PDF, für Buchhaltungsprogramme steckt die E-Rechnung als XML darin. Behörden mit Leitweg-ID bekommen eine **XRechnung**. Deine Texte (Einleitung, Zahlart-Hinweise, Schlusstext) stehen auch in der E-Rechnung, die Shopify-Bestellnummer als Bestellreferenz. Für Privatkunden ist das ZUGFeRD-PDF ganz normal lesbar.

**Bankkonto verbinden (Bereich „Zahlungsabgleich", nur installierte App)**
1. Klicke oben im **Zahlungsabgleich** einmalig **Bankanbindung einrichten**.
2. Klicke **Bank verbinden**. Im Browser öffnet sich das Formular von finAPI. Wähle deine Bank, melde dich dort mit deinen Online-Banking-Daten an und gib die Freigabe. iou.fm sieht deine PIN nie.
3. Kehre in die App zurück. Die Umsätze der letzten 90 Tage werden geladen und gleich abgeglichen.
4. Unter **Automatisch abrufen** wählst du 1×, 2× oder 4× am Tag. Der Abruf läuft, solange die App auf einem Gerät geöffnet ist. **Umsätze jetzt abrufen** holt sofort die neuen Umsätze.
5. Banken verlangen alle 90 bis 180 Tage eine neue Freigabe. Zwei Wochen vorher erscheint ein Hinweis. Klicke dann **Freigabe erneuern** und bestätige bei deiner Bank.

Umsätze, die du zusätzlich per camt-Datei einliest, legt die App nicht doppelt an.

**Zahlungsabgleich (Bereich „Zahlungsabgleich")**
1. Kontoauszug als camt-Datei (camt.053 oder camt.052) aus dem Online-Banking laden, oder das Bankkonto wie oben verbinden.
2. Die App ordnet Zahlungseingänge deinen Rechnungen und Abbuchungen deinen bezahlten Eingangsrechnungen zu. Sie nutzt die Zahlungsreferenz, die Rechnungsnummer im Verwendungszweck, den Betrag (auch mit Skonto oder als Teilzahlung) und IBAN oder Namen.
3. Sichere Treffer übernimmst du mit **Alle übernehmen**, Vorschläge mit **Bestätigen**. Den Rest ordnest du über **Zuordnen** selbst einem offenen Posten zu.
4. Bezahlte Rechnungen bekommen den Status „bezahlt" bzw. „teilbezahlt". Eingangsrechnungen werden als „Bank bestätigt" markiert.

**Mahnen (Bereich „Mahnwesen")**
1. Zuerst den Kontoauszug im **Zahlungsabgleich** einlesen. So siehst du nur Rechnungen, die wirklich noch offen sind (Teilzahlungen werden abgezogen).
2. Im Bereich **Mahnwesen** steht jede offene Rechnung mit Fälligkeit, offenem Betrag und Mahnstand. Ist die nächste Stufe fällig, erscheint der Knopf **Zahlungserinnerung erstellen** bzw. **1. Mahnung erstellen**. Die App legt das Mahnschreiben als PDF an und archiviert es.
3. **Per E-Mail senden** schickt das Mahnschreiben (und, falls vorhanden, die Rechnung als PDF) an die E-Mail-Adresse des Kunden. Antworten landen in deinem Firmen-Postfach. Mit **Test-E-Mail** schickst du dieselbe Mahnung samt Anhängen vorher an eine Test-Adresse, der Kunde bekommt nichts. Verschickst du per Brief, lade das **PDF** herunter und klicke danach **Per Post verschickt**.
4. Die nächste Stufe gibt es erst, wenn die Frist der vorigen abgelaufen ist.
5. Unter **Mahnstufen einstellen** legst du Bezeichnung, Tage nach Fälligkeit, neue Frist, Gebühr, Betreff und Text je Stufe fest. Optional rechnet die App Verzugszinsen (dafür den aktuellen Basiszinssatz der Bundesbank eintragen) und die Verzugspauschale von 40 € bei Firmenkunden.

**Rechnungen automatisch erstellen und senden (Bereich „Automatik")**
1. Ich möchte, dass jede Shopify-Bestellung automatisch eine Rechnung per E-Mail bekommt → öffne **Angebote & Rechnungen → Automatik**. Lies den Kasten **Bevor du einschaltest**, setze den Haken und klicke **Automatik einschalten**. Ab dann arbeitet iou.fm auch, wenn die App geschlossen ist.
2. Unter **Fertige Abläufe zum Einschalten** wählst du einen Ablauf, z. B. **Shopify-Bestellung: Rechnung sofort mailen** oder **… erst nach Zahlung**, und klickst **Übernehmen und anpassen**. Speichere ihn und setze in **Meine Regeln** den Haken davor. Erst dann läuft die Regel.
3. Jede Regel liest sich wie ein Satz: **Wann** (z. B. neue Bestellung, Bestellung bezahlt, Bestellung abgeschlossen, Geld erstattet, neuer Kunde, Rechnung X Tage überfällig, täglich um 8 Uhr), **Nur wenn** (z. B. Shop, Land, Firmen- oder Privatkunde, Betrag, Zahlart, Tags, Stückzahl, Versandkosten, teilweise bezahlt, Anzahl Bestellungen oder Umsatz des Kunden) und **Dann** (Rechnung erstellen, E-Mail an Kunden, E-Mail an eine Adresse, Mahnung senden, Rechnungsnummer in Shopify speichern, andere Adresse benachrichtigen, Tag setzen, Rechnungslayout oder Sprache für die Bestellung festlegen, ein paar Tage warten). Mehrere Schritte stehen einfach untereinander.
4. **Probelauf**: zeigt für deine letzten 20 Shopify-Bestellungen, ob die Regel greifen würde und was sie täte, ohne etwas zu verschicken. Bei „nein" steht dabei, welche Bedingung nicht passt. Bei Regeln für überfällige Rechnungen prüft der Probelauf deine offenen Rechnungen.
5. **Verschiedene Rechnungen für verschiedene Fälle**: Im Schritt **Beleg erstellen** wählst du je Regel das Layout (z. B. „Reise noch nicht bezahlt“), die Sprache (Deutsch oder Englisch), das Zahlungsziel, den Nummernkreis und bei Bedarf die Steuer-Sonderregel (Reiseleistung § 25 oder Differenzbesteuerung § 25a; dann steht auf der Rechnung keine Umsatzsteuer, sondern der Pflichthinweis). Eine Regel „Vorkasse-Reisen“ kann so ein anderes Layout und andere Nummern bekommen als „Tickets bezahlt“.
6. **Reihenfolge**: Die Regeln laufen von oben nach unten. Mit den Pfeilen in **Meine Regeln** änderst du die Reihenfolge. Hakst du in einer Regel **danach keine weiteren Regeln ausführen** an, laufen die Regeln darunter für dasselbe Ereignis nicht mehr, sobald diese greift. Unter **Bemerkung** notierst du, wofür die Regel da ist.
7. **Mahnungen automatisch**: Übernimm den Ablauf **Zahlungserinnerung nach 7 Tagen**. Die Automatik nimmt die Stufen, Gebühren und Texte aus **Mahnwesen → Mahnstufen einstellen**, erstellt das Mahnschreiben als PDF und mailt es. Sie mahnt nur, wenn die App ihr in den letzten 3 Tagen den Zahlungsstand geschickt hat. Öffne iou.fm also regelmäßig und rufe die Kontoumsätze ab. Gemahnt wird nur zwischen 8 und 20 Uhr. Die Mahnung erscheint danach im **Mahnwesen** an der Rechnung.
8. **Rechnungsnummer in Shopify**: Der Schritt speichert Rechnungsnummer und -datum an der Shopify-Bestellung (unter Metafelder). Dafür braucht iou.fm in Shopify das Recht „Bestellungen bearbeiten“. Fehlt es, steht im Protokoll, dass du Shopify neu verbinden sollst.
9. **Andere Adresse benachrichtigen**: Meldet Bestellnummer, Rechnungsnummer und Beträge an eine Internetadresse, z. B. an Zapier oder dein eigenes System. Erlaubt sind nur https-Adressen.
10. **Exportieren und Importieren**: Unter **Meine Regeln** speicherst du alle Regeln samt eigenen Vorlagen als Datei. Importierte Regeln sind zuerst ausgeschaltet.
11. **Rechnungsformat**: Bei **E-Rechnung passend zum Kunden** bekommen Behörden mit Leitweg-ID eine XRechnung, alle anderen eine ZUGFeRD-Rechnung (PDF mit eingebetteter E-Rechnung). Ein reines PDF ohne E-Rechnung gibt es nur, wenn du **nur PDF (keine E-Rechnung)** wählst. Steuersätze, Rabatte und Versandkosten übernimmt iou.fm aus Shopify, auch ausländische Sätze (OSS). Der Rechnungsbetrag stimmt auf den Cent mit Shopify überein.
12. **E-Mail-Vorlagen**: Unter **E-Mail-Vorlagen → Bearbeiten & testen** änderst du Betreff und Text mit Platzhaltern wie `{OrderNumber}`. Mit **Deutsch / Englisch** schreibst du eine englische Fassung derselben Vorlage; Kunden mit Sprache Englisch bekommen automatisch die englische. Hakst du **Text ist HTML** an, geht die Mail als HTML (mit einer Textfassung für einfache Mailprogramme). Unter **Bemerkung** notierst du, wofür die Vorlage ist. **Test-E-Mail senden** schickt dir die Mail an deine Firmenadresse, mit Musterdaten oder einer echten Bestellnummer. Der Betreff beginnt mit [TEST], die Rechnung heißt TEST-0001 und verbraucht keine echte Nummer.
13. Die Mails gehen über dein eigenes Postfach (wie beim Belegversand an DATEV). Ist keins verbunden oder nicht erreichbar, verschickt iou.fm sie mit deiner Firmenadresse als Antwort-Adresse.
14. **Was ist passiert?** zeigt jede Ausführung mit Zeit, Regel, Bestellung und Ergebnis. Fehler stehen dort in Klartext, z. B. „Anmeldung am Postfach fehlgeschlagen".
15. Erstellte Rechnungen und Mahnungen holt die App automatisch ab, sobald sie geöffnet ist, egal in welchem Bereich du bist. Sie erscheinen festgeschrieben in **Angebote & Rechnungen** und sind im Archiv. Jede Bestellung bekommt höchstens eine Rechnung, auch wenn Shopify eine Meldung doppelt schickt. Bestellungen von vor dem Einschalten bleiben unberührt.
16. **Ausschalten** löscht alle Daten der Automatik auf dem Server sofort.

> Ändern sich Firmendaten, Gestaltung oder Kunden, klicke in der Automatik auf **Daten erneut an Server senden**. Regeln und Vorlagen schickt die App bei jedem Speichern selbst.

**Rechnungen an die Steuerkanzlei geben (Bereich „DATEV")**
1. Frag zuerst deine Kanzlei, ob sie dich in **DATEV Unternehmen online** mit „Belege online" angelegt hat und ob dein DATEV-Zugang Belege für dich hochladen darf. Hake die drei Voraussetzungen ab.
2. Klicke **Mit DATEV verbinden**. Die DATEV-Anmeldung öffnet sich im Browser. Melde dich dort an und kehre danach in die App zurück. Dein DATEV-Passwort sieht die App nie.
3. Klicke **Mandanten laden** und wähle deine Firma aus der Liste.
4. Unter **Belege übertragen** siehst du alle festgeschriebenen Rechnungen, die noch nicht bei DATEV sind. Mit **Belege ab Datum** grenzt du sie ein. Fehlt zu einer Rechnung das PDF, erzeugt die installierte App es beim Übertragen.
5. Klicke **Beleg(e) an DATEV übertragen** (nur in der installierten App). Jede Rechnung bekommt einen Vermerk „an DATEV übertragen" oder die Fehlermeldung. Fehlgeschlagene kannst du erneut übertragen.

> Der Bereich DATEV funktioniert erst, wenn die DATEV-Anbindung auf dem Server eingerichtet ist. Bis dahin steht dort „Noch nicht eingerichtet". Der DATEV-Buchungsstapel im **Archiv** geht weiterhin.

> Eingehende E-Rechnungen unter **Eingangsrechnungen** zeigen jetzt ein Prüfsiegel **„EN 16931 ✓"** oder die Zahl der Fehler. Fährst du mit der Maus darüber, siehst du die gefundenen Fehler.

### Regeln verstehen: der Leitfaden mit Beispielen

Eine Regel ist ein Satz mit drei Teilen. Wenn du den Satz laut vorlesen kannst, stimmt die Regel.

**Hilfe direkt in der App:** Unter **Automatik** klappst du **So funktionieren Regeln** auf, dort steht diese Anleitung in kurz. Im Regel-Editor erklärt unter Wann, Nur wenn und Dann jeweils ein 💡-Hinweis, was hier hineingehört.

> **Wenn** eine Shopify-Bestellung bezahlt ist **und** die Zahlart Vorkasse ist: **dann** Rechnung im Layout „Reise bezahlt“ erstellen, dann E-Mail „Rechnung an Kunden“ senden.

| Teil | Frage | Beispiele |
|---|---|---|
| **Wann?** (Auslöser) | Bei welchem Ereignis soll iou.fm nachsehen? | neue Bestellung, Bestellung bezahlt, versendet, storniert, Geld erstattet, neuer Kunde, Rechnung erstellt, Rechnung X Tage überfällig, Zeitplan, von Hand |
| **Nur wenn …** (Bedingungen) | Für welche Fälle gilt die Regel? Leer lassen heißt: immer. | Zahlart ist Vorkasse, Lieferland ist nicht DE, Kunde ist Firmenkunde, Artikel enthält „Ticket“, Summe mindestens 500 € |
| **Dann …** (Schritte) | Was soll der Reihe nach passieren? | Rechnung erstellen, E-Mail an Kunden, Mahnung senden, Tag setzen, warten |

Unter dem Editor steht immer der fertige Satz („So liest sich die Regel“). Lies ihn, bevor du speicherst. Er zeigt genau, was passieren wird.

#### So legst du eine Regel an

1. Ich möchte eine neue Regel → öffne **Angebote & Rechnungen → Automatik**. Nimm am besten einen **fertigen Ablauf** und klicke **Übernehmen und anpassen**. Für etwas ganz Eigenes klickst du **+ Eigene Regel**.
2. Gib der Regel einen Namen, den du in einem Jahr noch verstehst, z. B. „Vorkasse Reisen: Rechnung bei Zahlung“. In **Bemerkung** schreibst du, warum es sie gibt.
3. Wähle bei **Wann?** das Ereignis.
4. Füge bei **Nur wenn …** Bedingungen hinzu. Bei mehreren Bedingungen wählst du **alle Punkte passen** (und) oder **mindestens ein Punkt passt** (oder).
5. Füge bei **Dann …** die Schritte in der richtigen Reihenfolge hinzu. Erst **Beleg erstellen**, dann **E-Mail an Kunden**. Mit den Pfeilen verschiebst du Schritte.
6. Klicke **Probelauf**. Du siehst für echte Bestellungen bzw. offene Rechnungen „greift: ja/nein“ und warum. Dabei passiert nichts.
7. Klicke **Speichern** und setze in **Meine Regeln** den Haken davor. Erst dann läuft die Regel.

#### Welche Regel läuft zuerst? Welche hebt welche auf?

- **Pro Ereignis werden alle passenden Regeln ausgeführt**, von oben nach unten in der Reihenfolge von **Meine Regeln**. Zwei Regeln für „Bestellung bezahlt“ laufen also beide, wenn beide passen.
- Die Reihenfolge änderst du mit den Pfeilen **↑ ↓** neben jeder Regel.
- **„Danach keine weiteren Regeln ausführen“** ist der Stopp-Schalter. Greift eine Regel mit diesem Haken, laufen die Regeln darunter für dasselbe Ereignis nicht mehr. Greift sie nicht (weil eine Bedingung nicht passt), geht es ganz normal mit der nächsten Regel weiter.
- Damit baust du „Sonderfall zuerst, Normalfall danach“:

| Platz | Regel | Bedingung | Stopp |
|---|---|---|---|
| 1 | Firmenkunden: Layout „Firma“, netto | Kundenart ist Firmenkunde | ✓ |
| 2 | Alle anderen: Layout „Privat“ | (keine) | |

Eine Firma bekommt nur die Rechnung im Layout „Firma“ aus Regel 1. Regel 2 läuft für sie nicht. Alle anderen Kunden bekommen die Rechnung im Layout „Privat“ aus Regel 2. Beide sind E-Rechnungen (ZUGFeRD).

- **Doppelt passiert nichts**: Jede Bestellung bekommt höchstens eine Rechnung, auch wenn zwei Regeln „Rechnung erstellen“ enthalten oder Shopify eine Meldung zweimal schickt. Die zweite Regel überspringt den Schritt mit „gibt es schon“ und macht mit ihren übrigen Schritten weiter.
- **Eine Rechnung löst neue Regeln aus**: Erstellt eine Regel eine Rechnung, laufen danach die Regeln mit dem Auslöser **Rechnung erstellt** (z. B. „Kopie an Buchhaltung“). So musst du die Buchhaltungs-Kopie nicht in jede Regel einbauen.
- **Fehler stoppen nur die eigene Regel**: Scheitert ein Schritt (z. B. Postfach nicht erreichbar), laufen die übrigen Schritte dieser Regel nicht. Andere Regeln laufen trotzdem. Den Grund siehst du unter **Was ist passiert?**.

#### Fertige Beispiele zum Nachbauen

**1. Vorkasse: Rechnung erst nach Zahlung**
Wann: Bestellung bezahlt · Nur wenn: Zahlart enthält „Vorkasse“, Rechnung wurde schon erstellt = nein · Dann: Beleg erstellen (Layout „Rechnung bezahlt“), E-Mail „Rechnung an Kunden“.

**2. Andere Rechnung für Reisen als für Tickets**
Regel A „Reisen“ (Platz 1, Stopp ✓): Wann: neue Bestellung · Nur wenn: ein Artikel enthält „Reise“ · Dann: Beleg erstellen (Layout „Reise“, Nummernkreis „Reisen“, Steuer: Reiseleistung § 25), E-Mail an Kunden. Im Layout „Reise“ hängt der Sicherungsschein als fester Anhang.
Regel B „Tickets“ (Platz 2): Wann: neue Bestellung · Nur wenn: ein Artikel enthält „Ticket“ · Dann: Beleg erstellen (Layout „Tickets“), E-Mail an Kunden.

**3. Englische Rechnung fürs Ausland**
Wann: neue Bestellung · Nur wenn: Lieferland ist nicht DE, AT, CH · Dann: Beleg erstellen (Sprache Englisch), E-Mail an Kunden mit einer englischen Vorlage.

**4. Zahlungserinnerung und Mahnung**
Wann: Rechnung 7 Tage überfällig · Nur wenn: Rechnung ist noch offen, erreichte Mahnstufe ist genau 0 · Dann: Mahnung senden, 14 Tage warten (danach nur weiter, wenn die Rechnung noch offen ist), Mahnung senden. Die erste Mahnung ist die Zahlungserinnerung, die zweite die 1. Mahnung, mit Gebühren und Texten aus **Mahnwesen → Mahnstufen einstellen**.

**5. Stammkunden danken**
Wann: neue Bestellung · Nur wenn: Anzahl Bestellungen des Kunden mindestens 5 · Dann: Tag „Stammkunde“ setzen, E-Mail „Danke“ an Kunden.

**6. Jede Rechnung an die Buchhaltung**
Wann: Rechnung erstellt · Dann: E-Mail „Kopie an Buchhaltung“ an deine DATEV-Belegadresse.

#### Was du wissen solltest

- **Warten** ist ein normaler Schritt. Nach dem Warten prüft iou.fm auf Wunsch noch einmal mit frischen Daten, ob es weitergehen soll (z. B. „nur wenn noch offen“).
- **Bestellungen von vor dem Einschalten** bleiben unberührt. Mit **Jetzt echt ausführen** startest du eine Regel bei Bedarf gezielt für einzelne Bestell- oder Rechnungsnummern.
- **Mahnungen** gehen nur zwischen 8 und 20 Uhr raus und nur, wenn die App in den letzten 3 Tagen den Zahlungsstand geschickt hat. Eine sehr alte Rechnung, deren Stichtag mehr als 7 Tage zurückliegt, mahnt die Automatik nicht plötzlich nach dem Einschalten.
- **Testen ohne Risiko**: **Probelauf** ändert nichts. **Test-E-Mail** geht nur an deine eigene Adresse, mit [TEST] im Betreff und der Nummer TEST-0001.
- **Ältere Texte**: Vorlagen mit früheren Platzhalternamen (z. B. `{Beleg.Nummer}`) funktionieren weiter. Die App schreibt sie beim nächsten Öffnen automatisch auf die heutigen Namen um, z. B. `{DocumentNumber}`.

### Platzhalter richtig einsetzen

Ein Platzhalter ist ein Wort in geschweiften Klammern, das beim Senden durch den echten Wert ersetzt wird. Aus `Ihre Rechnung {DocumentNumber}` wird „Ihre Rechnung RE-2026-00042“.

**Am schnellsten in der App:** Im Editor einer E-Mail-Vorlage steht unter dem Text **Platzhalter: so setzt du sie ein**. Klick in den Betreff oder Text an die Stelle, wo der Wert hin soll, und dann bei einem Beispiel auf **Einfügen**. Der Reiter **Glossar: alle Platzhalter** zeigt jeden Platzhalter nach Kategorie sortiert, mit Suchfeld, Erklärung und Beispielwert. Der Reiter **Wenn, Schleife, Datum** erklärt Bedingungen, die Positionsschleife und Datumsformate.

| Ich möchte … | So schreibst du es | Ergebnis |
|---|---|---|
| den Kunden anreden | `{CustomerSalutationFormal},` | Sehr geehrte Frau Dr. Müller, |
| die Rechnungsnummer nennen | `Rechnung {DocumentNumber} vom {DocumentDate}` | Rechnung RE-2026-00042 vom 02.12.2026 |
| die Bestellung nennen | `Ihre Bestellung {OrderNumber}` | Ihre Bestellung 1001 |
| aufzählen, was gekauft wurde | `{OrderItems}` | 2 × Ticket Konzert, 1 × Hotel |
| den offenen Betrag und die Frist | `Bitte überweisen Sie {AmountOpen} bis {DueDate}.` | Bitte überweisen Sie 54,89 € bis 16.12.2026. |
| eine Frist ab heute | `bis {Today+7d}` | bis 09.12.2026 |
| etwas nur bei offenen Rechnungen sagen | `{if AmountOpen}Bitte zahlen Sie bis {DueDate}.{else}Vielen Dank, schon bezahlt.{/if}` | je nach Fall der eine oder andere Satz |
| Firmen anders ansprechen als Privatleute | `{if CustomerCompany}Sehr geehrte Damen und Herren,{else}Hallo {CustomerFirstName},{/if}` | je nach Kunde |
| einen Dateinamen bauen | `Rechnung {DocumentNumber} {CustomerLastName}` | Rechnung RE-2026-00042 Müller.pdf |

**Wo welcher Platzhalter geht**: In **E-Mail-Vorlagen** und **Texten auf dem Beleg** gehen alle. In **Dateinamen** nur kurze Werte wie Nummer, Datum, Name. In **Mahn-Texten** zusätzlich die Mahnungs-Platzhalter, z. B. `{ReminderDeadline}`. In **Nummernkreisen** nur `{YYYY}`, `{MM}`, `{Counter:5}` und Ähnliche.

**Tippfehler?** Der Editor unterstreicht unbekannte Platzhalter und schlägt den richtigen vor. Groß- und Kleinschreibung ist egal.

### Glossar: alle Platzhalter

Hier stehen alle Platzhalter, nach Kategorie geordnet und darin alphabetisch. In der App findest du dasselbe Glossar mit Suchfeld unter **Platzhalter: so setzt du sie ein → Glossar: alle Platzhalter**, mit einem Knopf zum Einfügen. Platzhalter heißen überall gleich, auf Englisch in CamelCase, z. B. `{DocumentNumber}`. Groß- und Kleinschreibung ist egal.

- **Format:** `{DocumentDate:DD.MM.YYYY}`, `{DocumentDate:MMMM YYYY}`. Kürzel: DD (Tag zweistellig), D, MM, M, MMMM (Monatsname), YYYY, YY, KW (Kalenderwoche), WT (Wochentag).
- **Datum verschieben:** `{DocumentDate+14d}`, `{Today-1m}`. d = Tage, w = Wochen, m = Monate, y = Jahre.
- **Beträge:** `{AmountGross}` ergibt „1.117,11 €", `{AmountGross:noCurrency}` „1.117,11", `{AmountGross:number}` „1117.11".
- **Bedingung:** `{if HasEarlyPaymentDiscount}…{else}…{/if}`, auch `{if not CustomerCompany}`.
- **Schleife:** `{Items}{ItemTitle} {ItemTotal}{/Items}`.
- **Echte geschweifte Klammer:** `{{`.
- Leere Werte verschwinden, ebenso Zeilen, die dadurch leer würden.

#### Firma

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{CompanyAddress}` | Komplette Anschrift deiner Firma in einer Zeile | Muster Bau GmbH, Hauptstr. 1, 10115 Berlin |
| `{CompanyBank}` | Name deiner Bank | Berliner Sparkasse |
| `{CompanyBic}` | BIC deines Geschäftskontos | BELADEBEXXX |
| `{CompanyCity}` | Ort deiner Firma | Berlin |
| `{CompanyEmail}` | E-Mail-Adresse deiner Firma | info@musterbau.de |
| `{CompanyIban}` | IBAN deines Geschäftskontos | DE02 1005 0000 0123 4567 89 |
| `{CompanyManagingDirector}` | Geschäftsführer bzw. Inhaber | Max Muster |
| `{CompanyName}` | Name deiner Firma | Muster Bau GmbH |
| `{CompanyPhone}` | Telefonnummer deiner Firma | 030 123456 |
| `{CompanyRegister}` | Registergericht und Handelsregisternummer | Amtsgericht Berlin HRB 12345 |
| `{CompanyStreet}` | Straße und Hausnummer deiner Firma | Hauptstr. 1 |
| `{CompanyTaxNumber}` | Steuernummer deiner Firma | 12/345/67890 |
| `{CompanyVatId}` | Umsatzsteuer-Identifikationsnummer deiner Firma | DE123456789 |
| `{CompanyWebsite}` | Internetseite deiner Firma | www.musterbau.de |
| `{CompanyZip}` | Postleitzahl deiner Firma | 10115 |

#### Kunde

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{CustomerCompany}` | Firmenname des Kunden (leer bei Privatkunden) | Kunde AG |
| `{CustomerCompanyOrName}` | Firmenname, sonst Vor- und Nachname | Kunde AG |
| `{CustomerEmail}` | E-Mail-Adresse des Kunden | anna@kunde.de |
| `{CustomerFirstName}` | Vorname des Kunden bzw. Ansprechpartners | Anna |
| `{CustomerLastName}` | Nachname des Kunden bzw. Ansprechpartners | Müller |
| `{CustomerLeitwegId}` | Leitweg-ID (nur bei Behörden) | 991-12345-67 |
| `{CustomerName}` | Vor- und Nachname des Kunden bzw. Ansprechpartners | Anna Müller |
| `{CustomerNumber}` | Die Kundennummer aus deinen Kundendaten | K-1001 |
| `{CustomerPhone}` | Telefonnummer des Kunden | 040 987654 |
| `{CustomerSalutation}` | Nur das Wort „Frau“ oder „Herr“ (leer, wenn nichts hinterlegt ist) | Frau |
| `{CustomerSalutationFormal}` | Fertige Briefanrede, z. B. „Sehr geehrte Frau Dr. Müller“, sonst „Sehr geehrte Damen und Herren“ | Sehr geehrte Frau Dr. Müller |
| `{CustomerTitle}` | Akademischer Titel des Kunden, z. B. „Dr.“ (leer, wenn keiner hinterlegt ist) | Dr. |
| `{CustomerVatId}` | USt-IdNr. des Kunden | DE987654321 |

#### Adressen

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{DeliveryAddress}` | Komplette Liefer- bzw. Baustellenadresse (mehrzeilig) | Baustelle Neubau / Gartenweg 5 / 20095 Hamburg |
| `{DeliveryCity}` | Ort der Liefer-/Baustellenadresse | Hamburg |
| `{DeliveryCountry}` | Land der Lieferadresse (Kürzel), sonst der Rechnungsadresse | DE |
| `{DeliveryName}` | Name in der Lieferadresse, sonst Kundenname | Anna Müller |
| `{DeliveryStreet}` | Straße der Liefer-/Baustellenadresse | Gartenweg 5 |
| `{DeliveryZip}` | PLZ der Liefer-/Baustellenadresse | 20095 |
| `{InvoiceAddress}` | Komplette Rechnungsadresse (mehrzeilig) | Kunde AG / Weg 2 / 20095 Hamburg |
| `{InvoiceCity}` | Ort der Rechnungsadresse | Hamburg |
| `{InvoiceCountry}` | Land der Rechnungsadresse (Kürzel) | DE |
| `{InvoiceStreet}` | Straße der Rechnungsadresse | Weg 2 |
| `{InvoiceZip}` | PLZ der Rechnungsadresse | 20095 |

#### Rechnung & Beleg

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{DocumentDate}` | Belegdatum (Rechnungs- bzw. Angebotsdatum) | 29.11.2026 |
| `{DocumentNumber}` | Die vergebene Nummer der Rechnung bzw. des Angebots oder der Gutschrift | RE-2026-00042 |
| `{DocumentSubject}` | Der Betreff bzw. das Bauvorhaben, das am Beleg eingetragen ist | Neubau EFH Gartenweg 5 |
| `{DocumentType}` | Art des Belegs, z. B. Rechnung oder Angebot | Rechnung |
| `{EmployeeName}` | Name der Person, die den Beleg erstellt bzw. bearbeitet hat | Max Muster |
| `{OrderConfirmationNumber}` | Nummer der zugehörigen Auftragsbestätigung | AB-2026-0005 |
| `{OriginalInvoiceNumber}` | Nummer der ursprünglichen Rechnung (bei Storno/Gutschrift) | RE-2026-00041 |
| `{QuoteNumber}` | Nummer des zugehörigen Angebots | AN-2026-0007 |
| `{ServiceDateFrom}` | Leistungsdatum bzw. Beginn des Leistungszeitraums | 20.11.2026 |
| `{ServiceDateTo}` | Letzter Tag des Leistungszeitraums | 27.11.2026 |
| `{ServicePeriod}` | Leistungsdatum oder Zeitraum „20.11.2026 – 27.11.2026“ | 20.11.2026 – 27.11.2026 |
| `{ValidUntil}` | Datum, bis zu dem das Angebot gilt | 13.12.2026 |

#### Bestellung & Shop

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{OrderDate}` | Datum, an dem der Kunde im Shop bestellt hat | 30.11.2026 |
| `{OrderId}` | Interne Shopify-ID der Bestellung | 5550123456789 |
| `{OrderItemCount}` | Anzahl der Positionen der Bestellung (ohne Versand) | 2 |
| `{OrderItems}` | Gekaufte Artikel mit Menge, z. B. „2 × Ticket Konzert“ (ohne Versand) | 2 × Ticket Konzert, 1 × Hotel |
| `{OrderItemsSku}` | Gekaufte Artikel nur mit Artikelnummer und Menge | 2 × TK-01, 1 × HO-02 |
| `{OrderItemsWithPrices}` | Gekaufte Artikel mit Menge und Preis in einer Zeile | 2 × Ticket Konzert (49,90 €), 1 × Hotel (120,00 €) |
| `{OrderItemsWithPricesMultiLine}` | Gekaufte Artikel mit Menge und Preis, jeder in einer eigenen Zeile | 2 × Ticket Konzert – 49,90 € |
| `{OrderNote}` | Notiz zur Bestellung aus Shopify | Bitte als Geschenk verpacken |
| `{OrderNumber}` | Die Bestellnummer aus dem Shop, ohne #-Zeichen | 1001 |
| `{OrderPaymentMethod}` | Zahlart der Bestellung, z. B. PayPal | PayPal |
| `{OrderTags}` | Tags der Bestellung, mit Komma getrennt | Merch, VIP |
| `{PaidDate}` | Datum, an dem die Bestellung bezahlt wurde | 30.11.2026 |
| `{SalesChannel}` | Verkaufsplattform, z. B. Shopify | Shopify |
| `{ShippedDate}` | Datum des Versands (sobald versendet) | 01.12.2026 |
| `{ShippingCarrier}` | Versanddienstleister, z. B. DHL | DHL |
| `{ShippingCost}` | Versandkosten der Bestellung (brutto) | 4,90 € |
| `{ShippingCountry}` | Versandland der Bestellung (Kürzel) | DE |
| `{ShopName}` | Shop, aus dem die Bestellung kommt | falcon-merch.myshopify.com |
| `{TrackingLink}` | Link(s) zur Sendungsverfolgung | https://… |
| `{TrackingNumber}` | Sendungsnummer(n) des Versands | 00340434161234567890 |

#### Beträge

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{AmountDiscount}` | Höhe des Rabatts auf den ganzen Beleg | 96,88 € |
| `{AmountGross}` | Der Gesamtbetrag inklusive Umsatzsteuer, den der Kunde zahlen muss | 1.149,20 € |
| `{AmountLaborCost35a}` | Lohnkostenanteil inkl. USt nach § 35a EStG (für Privatkunden) | 523,60 € |
| `{AmountNet}` | Summe aller Positionen ohne Umsatzsteuer, nach Abzug von Rabatten | 968,74 € |
| `{AmountOpen}` | Was noch zu zahlen ist: Gesamtbetrag minus bereits Gezahltes (leer, wenn alles bezahlt ist) | 649,20 € |
| `{AmountPaid}` | Was der Kunde bereits gezahlt hat (aus dem Zahlungsabgleich) | 500,00 € |
| `{AmountTax}` | Die gesamte Umsatzsteuer des Belegs | 180,46 € |

#### Zahlung

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{DueDate}` | Datum, bis zu dem die Rechnung bezahlt sein muss (Belegdatum plus Zahlungsziel) | 13.12.2026 |
| `{EarlyPaymentDiscountAmount}` | Betrag, den der Kunde bei Zahlung mit Skonto spart | 22,98 € |
| `{EarlyPaymentDiscountPercent}` | Skonto in Prozent, z. B. 2 | 2 |
| `{EarlyPaymentDiscountUntil}` | Letzter Tag, an dem der Kunde mit Skonto zahlen darf | 06.12.2026 |
| `{PaymentIban}` | IBAN, auf die gezahlt werden soll | DE02 1005 0000 0123 4567 89 |
| `{PaymentLink}` | Zahlungslink (falls eingerichtet) | https://… |
| `{PaymentMethod}` | Zahlart des Belegs, z. B. Überweisung, PayPal oder Vorkasse (mit deinem eigenen Namen für die Zahlart) | Überweisung |
| `{PaymentReference}` | Verwendungszweck für die Überweisung, wie unter „Verwendungszweck" eingestellt (Standard: Referenz / Rechnungsnummer) | 1001 / RE-2026-00042 |
| `{PaymentTermDays}` | Zahlungsziel als Zahl der Tage, z. B. 14 | 14 |

#### Positionen

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{ItemDescription}` | Langtext bzw. Beschreibung der Position, nur innerhalb von {Items} | Feinsteinzeug, anthrazit |
| `{ItemDiscountPercent}` | Rabatt der Position in Prozent, nur innerhalb von {Items} | 5 |
| `{ItemPosition}` | Laufende Nummer der Position (1, 2, 3 …), nur innerhalb von {Items} | 1 |
| `{ItemQuantity}` | Menge der Position, nur innerhalb von {Items} | 12,5 |
| `{ItemSku}` | Artikelnummer der Position, nur innerhalb von {Items} | FL-30 |
| `{ItemTaxRate}` | Steuersatz der Position in Prozent, nur innerhalb von {Items} | 19 |
| `{ItemTitle}` | Bezeichnung der Position, nur innerhalb von {Items} | Fliesen 30×60 |
| `{ItemTotal}` | Menge × Einzelpreis abzüglich Rabatt, ohne Umsatzsteuer, nur innerhalb von {Items} | 498,75 € |
| `{ItemUnit}` | Einheit der Position, z. B. Std., Stk. oder m², nur innerhalb von {Items} | m² |
| `{ItemUnitPrice}` | Einzelpreis ohne Umsatzsteuer, nur innerhalb von {Items} | 39,90 € |

#### Mahnung

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{ReminderDaysOverdue}` | Wie viele Tage die Zahlung überfällig ist | 12 |
| `{ReminderDeadline}` | Neue Zahlungsfrist dieser Mahnung | 16.12.2026 |
| `{ReminderFee}` | Mahngebühr dieser Mahnstufe | 5,00 € |
| `{ReminderInterest}` | Verzugszinsen (falls eingeschaltet) | 3,40 € |
| `{ReminderLevel}` | Mahnstufe (0 = Zahlungserinnerung, 1 = 1. Mahnung, 2 = 2. Mahnung) | 1 |
| `{ReminderName}` | Name der Stufe, z. B. „1. Mahnung“ | 1. Mahnung |
| `{ReminderOriginalDueDate}` | Ursprüngliches Fälligkeitsdatum der Rechnung, bevor gemahnt wurde | 13.12.2026 |
| `{ReminderTotal}` | Gesamtforderung: offener Betrag plus Gebühren und Zinsen | 1.125,51 € |

#### Daten & Fristen

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{Today}` | Heutiges Datum (auch mit Versatz, z. B. {Today+14d}) | 29.11.2026 |

#### Links

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{InvoiceDownloadLink}` | Link zum Herunterladen der Rechnung | https://… |
| `{QuoteAcceptLink}` | Link, über den der Kunde das Angebot annimmt | https://… |

#### Bedingungen

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{HasDifferentDeliveryAddress}` | Für {if …}: trifft zu, wenn Liefer- bzw. Baustellenadresse und Rechnungsadresse verschieden sind | ja |
| `{HasDiscount}` | Für {if …}: trifft zu, wenn auf dem Beleg ein Rabatt gewährt wird | ja |
| `{HasDownPayment}` | Für {if …}: trifft zu, wenn bereits gezahlte Abschläge abgezogen werden | nein |
| `{HasEarlyPaymentDiscount}` | Für {if …}: trifft zu, wenn Skonto angeboten wird | ja |
| `{IsBusinessCustomer}` | Für {if …}: trifft zu bei Firmenkunden und Behörden | ja |
| `{IsIntraCommunity}` | Für {if …}: trifft zu bei steuerfreier Lieferung in ein anderes EU-Land | nein |
| `{IsPrivateCustomer}` | Für {if …}: trifft zu bei Privatkunden | nein |
| `{IsReverseCharge}` | Für {if …}: trifft zu, wenn der Kunde die Steuer schuldet (§ 13b UStG) | nein |
| `{IsSmallBusiness}` | Für {if …}: trifft zu, wenn du Kleinunternehmer (§ 19 UStG) bist | nein |

#### Nummernkreis

| Platzhalter | Was eingesetzt wird | Beispiel |
|---|---|---|
| `{Counter}` | Fortlaufender Zähler; {Counter:5} füllt auf 5 Stellen mit Nullen auf (nur im Nummernkreis) | 00042 |
| `{DD}` | Tag zweistellig (nur im Nummernkreis) | 29 |
| `{MM}` | Monat zweistellig (nur im Nummernkreis) | 11 |
| `{YY}` | Jahr zweistellig (nur im Nummernkreis) | 26 |
| `{YYYY}` | Jahr vierstellig (nur im Nummernkreis) | 2026 |

## 6 · Online-Shop verbinden (Shopify, WooCommerce, Shopware)

- **Shopify (ein Klick):** Stammdaten → Shop-Domain eingeben → „Mit Shopify verbinden" → im Browser bestätigen. Kein Token nötig.
- **WooCommerce / Shopware:** Stammdaten → „Shop-System für den Bestell-Import" → Plattform wählen, Shop-URL + Lese-Zugangsdaten eintragen.

Nur Lese-Rechte nötig; Zugangsdaten bleiben verschlüsselt auf dem Gerät.

## 6b · Alle Bestellungen ansehen und Rechnungen nachdrucken

**Ich möchte sehen, ob eine Bestellung bezahlt ist → so geht's:**

1. Links unter **Shop → Bestellungen** öffnen. Du siehst jede Shopify-Bestellung, die neueste oben: Datum, Kunde, Betrag, **Zahlstatus** (bezahlt, offen, erstattet, storniert …), **Versand** und die **Rechnungsnummer**.
2. Oben suchst du nach Bestellnummer, Name oder E-Mail. Das Auswahlfeld zeigt nur bezahlte, offene, erstattete, stornierte oder noch nicht versendete Bestellungen.
   **Nur einen Zeitraum ansehen:** Im zweiten Auswahlfeld wählst du **Heute**, **Letzte 7 Tage**, **Letzte 30 Tage**, **Dieser Monat**, **Letzter Monat** oder **Eigener Zeitraum …** (dann erscheinen zwei Datumsfelder „von“ und „bis“; der Bis-Tag zählt mit). Zeitraum, Zahlstatus und Suche lassen sich kombinieren, z. B. „offen“ + „Letzter Monat“. Die Summe darunter gilt für die geladenen Bestellungen dieser Auswahl.
3. Unten auf **„Weitere Bestellungen laden"** klicken, um ältere zu sehen.
4. Ein Klick auf eine Bestellung öffnet alle Details. Ganz oben bei Zahlstatus und Versand steht die **Kategorie** der Bestellung (z. B. Konzerte DE, Sport DE, Reisen, Österreich), genau wie in der Spalte „Kategorie“ der Steuerberater-Datei. Steht dort „Kategorie unbekannt“, passt kein Tag: Lege ihn unter **Einstellungen → Stammdaten → Kategorie-Tags für die Buchhaltung** fest.

**Ich möchte die Bestellungen als CSV-Datei (Excel) → so geht's:** Oben Suche, Zahlstatus und Zeitraum so einstellen, wie du sie brauchst, und auf **„CSV exportieren"** klicken. Die Datei enthält **alle** Bestellungen dieser Auswahl (nicht nur die gerade geladenen) mit Datum, Bestellnummer, Kunde, **Kategorie** (z. B. Konzerte DE, Sport DE, Österreich, Reisen), **Land**, Artikel, Betrag, Erstattet, Offen, Zahlart, Zahl- und Versandstatus und Rechnungsnummer. Sie landet im Ordner „Downloads" und öffnet sich direkt richtig in Excel.

**Ich möchte alle Details einer Bestellung sehen → so geht's:** Auf die Zeile klicken. Du siehst Rechnungs- und Lieferadresse, alle Positionen mit Steuersatz, die Zahlungen (wann, womit, wie viel), Erstattungen, Sendungsnummer und was die Automatik mit der Bestellung gemacht hat.

**Ich möchte die Rechnung noch einmal drucken → so geht's:** In der Bestellung unter „Rechnungen zu dieser Bestellung" auf **„PDF drucken"** klicken. Die PDF landet im Ordner „Downloads". Bei festgeschriebenen Rechnungen ist es immer genau dieselbe Datei wie beim ersten Mal.

**Zu einer Bestellung gibt es noch keine Rechnung →** auf **„Rechnungsentwurf erstellen"** klicken. Der Entwurf öffnet sich, du prüfst ihn und schreibst ihn fest. Er wird nicht von selbst versendet.

### Testbetrieb: für jede Bestellung eine Testrechnung

Der Testbetrieb ist von Anfang an **eingeschaltet** und bleibt es, bis du ihn ausdrücklich beendest.

**Ich möchte erst testen, bevor echte Rechnungen rausgehen → so geht's:**

1. **Einstellungen → Automatik (Regeln)** öffnen. Falls die Automatik noch aus ist, die Zustimmung anhaken.
2. Im Kasten **Testbetrieb** auf **„Testbetrieb starten"** klicken. Fertig.
3. Ab jetzt bekommt **jede neue Shopify-Bestellung sofort automatisch eine Rechnung**. Sie heißt **„Testrechnung"** (auch im PDF und im Dateinamen) und hat eine Nummer wie `TESTRECHNUNG-2026-00001`. Bestellungen von vor dem Start bleiben unberührt.
4. Solange der Testbetrieb läuft, wird **nichts versendet**: keine E-Mail, keine Mahnung, nichts an Shopify oder DATEV. Deine übrigen Regeln dürfen trotzdem aktiv sein. Testrechnungen zählen nicht im Zahlungsabgleich, und deine echten Rechnungsnummern bleiben lückenlos.
5. Du findest die Testrechnungen in der Bestellung und unter **Rechnungen & Angebote** im Filter **„Testrechnungen"**.

**Ich möchte den Test beenden →** im Kasten Testbetrieb auf **„Testbetrieb beenden"** klicken. Ab dann entstehen echte Rechnungen, und deine Regeln versenden wieder.

### Ich möchte meine gewohnten Regeln (Standardregeln) nutzen

Das passiert von selbst: Sind deine Layouts und Mailvorlagen importiert, legt iou.fm beim Start deine gewohnten Regeln einmal an, mit demselben An/Aus-Stand wie bisher und mit deinen Mailvorlagen und Layouts verknüpft. Die Regeln werden sofort gespeichert, du musst nichts bestätigen. War eine Regel ausgeschaltet, weil ihr Layout oder ihre Vorlage fehlte, schaltet iou.fm sie ein, sobald beides da ist. Fehlt eine eigene Rechnungsvorlage, nimmt die Regel die eingebaute Vorlage „Rechnung an Kunden". Dazu kommen zwei Regeln, die bezahlten Bestellungen das Layout für bezahlte Rechnungen geben (Tickets oder Reise). Fehlt eine Regel einmal, kannst du sie unter **Automatik → Fertige Abläufe** mit **„Standardregeln anlegen"** nachholen.

1. Fehlende Mailvorlagen legt iou.fm mit den bisherigen Texten an. Wo ein Link nicht übernommen werden konnte, steht **„[LINK HIER EINFÜGEN]"**. Die Automatik zeigt dir, welche Vorlagen das betrifft: Öffne sie unter **E-Mail-Vorlagen**, setze den Link ein und speichere.
2. Siehst du oben den Hinweis **„Deine Regeln laufen noch nicht"**, klicke **„Zustimmen und Automatik starten"**. Erst dann laufen die Regeln auf dem iou.fm-Server, auch wenn die App zu ist.
3. Die App schickt jede Änderung an deinen Regeln von selbst an den Server. Klappt das nicht, erscheint ein roter Hinweis **„Deine Regeln konnten nicht an die Automatik übertragen werden"** mit dem Grund. Klicke dort **„Erneut übertragen"**. Unter **Automatik** siehst du jederzeit die Zeile **„App: N Regeln aktiv · Server: M Regeln aktiv"**. Ist sie rot, sind die Regeln auf dem Server nicht aktuell; die App überträgt sie dann von selbst.

**Gut zu wissen:** Regeln wie **„Rechnungslayout festlegen"** oder **„Sprache festlegen"** laufen vor den Regeln, die Rechnungen erstellen. So bekommt die Rechnung gleich das richtige Layout und die richtige Sprache. Das gilt auch, wenn du in der Bestellung von Hand auf **„Testrechnung erstellen"** bzw. **„Rechnungsentwurf erstellen"** klickst.

### Ich möchte sehen, was die Regeln mit einer Bestellung machen

Öffne unter **Bestellungen** eine Bestellung. Der Kasten **„Was die Regeln hier tun"** zeigt:

- ob und wann eine Rechnung entsteht und ob sie per E-Mail an den Kunden geht (im Testbetrieb: gesperrt),
- welches Layout und welche Sprache die Rechnung bekommt. Legt keine Regel ein Layout fest, steht dort rot **„Kein Layout aus den Regeln gefunden"** mit dem Grund (z. B. Layout-Regel ausgeschaltet oder Bedingung trifft nicht zu). Derselbe Hinweis steht dann im Protokoll der Automatik und an der Testrechnung,
- welche Regeln greifen und, aufgeklappt, warum die anderen nicht greifen,
- was die Automatik zu dieser Bestellung schon getan hat.

Klickst du dort auf **„Testrechnung erstellen"** bzw. **„Rechnungsentwurf erstellen"**, bekommt die Rechnung dasselbe Layout und dieselbe Sprache, die die Regeln festlegen (z. B. „Tickets – Vorkasse (7 Tage)" bei Überweisung). Eine Testrechnung bekommt dabei sofort ihre Nummer aus dem Testkreis (TESTRECHNUNG-…), genau wie bei der Automatik.

**Firmendaten passen nicht zum Layout?** Steht in deinen importierten Layouts eine andere Adresse, Telefonnummer oder E-Mail als in deinen Firmendaten, zeigt die Bestellung einen gelben Kasten mit beiden Werten. Ein Klick auf **„Werte aus dem Layout übernehmen"** trägt sie in deine Firmendaten ein.

**Bestellungen aus dem Testbetrieb nachholen:** Haben Bestellungen seit Beginn des Testbetriebs noch keine Testrechnung (z. B. weil die Regeln noch nicht liefen), holt die Automatik das von selbst nach, sobald deine Regeln auf dem Server laufen – für alle Bestellungen seit Beginn des Testbetriebs, bei vielen Bestellungen in mehreren Durchgängen (alle 5 Minuten bis zu 100). Nach jeder Änderung an deinen Regeln prüft sie das erneut; eine Bestellung bekommt nie zwei Testrechnungen. Es entstehen nur Testrechnungen, nichts wird versendet.

### Schutz: Test und Entwürfe gehen nie raus

Diese Regel steht ganz oben in der Automatik und lässt sich nicht ausschalten: Testrechnungen, Entwürfe und alles mit „Test" oder „Entwurf" im Titel oder einer Nummer mit TEST gehen **nie** an Kunden. Keine E-Mail, keine Mahnung, nichts an Shopify, Webhooks oder DATEV, auch nicht, wenn du von Hand versendest. Nur die **Test-E-Mail** an deine eigene Adresse ist erlaubt.

## 7 · Rückbuchungen & Stornos im Blick

Bereich **Rückbuchungen**: offene Chargebacks mit Status/Frist + Kennzahlen (offen/gewonnen/verloren/Gewinnquote) und Jahres-Verlauf. Bereich **Stornos**: abgeglichener Überblick. Nächtlich automatisch, „Jetzt abgleichen" sofort.

## 7b · Belege per E-Mail (Bestellbestätigungen & Einkäufe)

Du bekommst eine persönliche Weiterleitungs-Adresse (Stammdaten → „Belege per E-Mail"). Leitest du eine Bestellbestätigung oder Einkaufs-Mail dorthin weiter, wird sie **revisionssicher** archiviert (Original unverändert, Zeitstempel, Prüfsumme) und – wenn aktiviert – automatisch an deinen Steuerberater weitergeleitet. Du trägst nur die Ziel-E-Mail ein.

### Belege an DATEV schicken (über dein eigenes Postfach)

Ich möchte, dass Belege direkt in **DATEV Unternehmen online** landen → so geht's:

1. **Postfach verbinden** (nur in der installierten App): Stammdaten → „Belege & Buchhaltung" → „Dein Absender-Postfach". E-Mail-Adresse und Passwort eingeben (z. B. buchhaltung@deine-firma.de) und **„Postfach verbinden"** klicken. Den Mailserver findet die App selbst – wie ein Mailprogramm. Das musst du **nur einmal für die ganze Firma** machen, auf einem einzigen Rechner: Das Postfach wird verschlüsselt auf dem iou.fm-Server hinterlegt, und alle Geräte nutzen es. Die anderen Rechner zeigen dann „Hinterlegt für alle Geräte“.
   - Gmail, Outlook.com, iCloud: statt des normalen Passworts ein **App-Passwort** nehmen.
   - Klappt das automatische Verbinden nicht, auf **„Server selbst eintragen"** klicken (z. B. smtp.ionos.de, Port 465).
2. **In DATEV freigeben (einmalig):** In DATEV Unternehmen online unter *Belege → Einstellungen → Upload Mail* deine Adresse als Absender hinzufügen. DATEV schickt eine Bestätigungsmail **in dein normales Postfach** – den Link darin anklicken.
3. **DATEV-Adresse eintragen:** Die DATEV-Zieladresse für *Rechnungseingang* (endet auf `@uploadmail.datev.de`) in iou.fm ins Feld „DATEV-Upload-Adresse" kopieren und **speichern**.
4. Fertig. Ab jetzt gehen Belege von **deiner** Adresse an Steuerberater **und** DATEV: beim Senden aus dem Rechnungen-Tab, aus dem Archiv und nach dem SEPA-Lauf. Ist „Eingehende Belege" angehakt, leitet der iou.fm-Server jeden neu eingegangenen Beleg sofort an Steuerberater und DATEV weiter – auch wenn auf keinem Rechner iou.fm geöffnet ist. Steht kein Steuerberater drin, geht er nur an DATEV.

**Test:** Mit **„Test-Mail an mich"** prüfst du, ob das Postfach sendet. Mit **„Test-Belegversand"** (unter „Automatisch an die Empfänger senden") schickst du eine Beleg-E-Mail mit einem Testbeleg als PDF, genau so, wie sie an Steuerberater und DATEV ginge. Das klappt auch ohne eigenes Postfach. **„Trennen"** löst die Verbindung wieder.

**Beleg ansehen:** Unter „Belege & Buchhaltung" auf **„Archiv anzeigen"** klicken und bei einem Eintrag auf **„Ansehen"**. Wichtig:

- **📄 PDF = der lesbare Beleg** – das öffnest du zum Anschauen/Buchen (entweder der mitgeschickte Anhang oder der von iou.fm aus dem Mail-Text erzeugte „PDF-Beleg").
- **✉️ .eml = nur das technische Original** (Roh-Nachweis für die Revisionssicherheit). In der Schnell-Vorschau erscheinen oft nur Absender/Betreff und „kein Inhalt" – das ist normal; mit „Öffnen mit Mail" wird sie normal angezeigt.

Die SHA-256-Prüfsumme wird mit angezeigt.

**Eigener Bereich „Belege · revisionssicher":** In der Seitenleiste unter „Bezahlen" findest du **Belege** (auf dem Handy unter „Mehr"). Dort sind alle eingegangenen Belege unveränderbar archiviert – jeder mit Inhalts-Prüfsumme (SHA-256) und Zeitstempel. Was du hier tun kannst:

- **Doppelte E-Mails werden automatisch zusammengefasst:** Leitest du dieselbe Bestellbestätigung zweimal weiter, erscheint sie über die Prüfsumme trotzdem nur **einmal**.
- **„Versiegeltes Manifest exportieren"** erzeugt zwei Dateien (JSON + CSV) für den Steuerberater: eine lückenlose Liste aller Belege mit Prüfsummen und einer **Hash-Kette**. Wird später auch nur ein Beleg verändert oder entfernt, stimmt das Siegel nicht mehr – Manipulation ist sofort sichtbar.
- **„Integrität prüfen"** liest alle Belege neu ein und vergleicht die Prüfsummen – so siehst du jederzeit, dass nichts verändert wurde.

> Hinweis: Per Mail empfangene Belege liegen serverseitig (anders als der E2E-Tresor) – das ist bei „Mail an eine Adresse" unvermeidbar. Für die steuerliche Anerkennung gehört eine Verfahrensdokumentation dazu (Vorlage liegt bei).

## 8 · Export für den Steuerberater

### Ich möchte alles für den Steuerberater herunterladen (ohne DATEV)

So geht's (nur Admin):
1. In der Seitenleiste unter **„Ablage"** auf **„Export für Steuerberater"** klicken (auf dem Handy unter „Mehr").
2. **Zeitraum** wählen: Monat, Quartal, Jahr oder frei von/bis.
3. Anhaken, was rein soll: **Rechnungen, Gutschriften und Stornos**, **Bestellungen** aus dem Shop, **Zahlungseingänge**, **Erstattungen und Stornos** aus dem Shop, **ausgezahlte Überweisungen**, **Eingangsrechnungen** und **Belege**. Hinter jedem Punkt steht, wie viele Einträge im Zeitraum liegen.
4. Optional: **PDFs mitschicken** (Rechnungs-PDFs und Beleg-Dateien in eigenen Ordnern), **Lohnzahlungen mit aufnehmen** und **zusätzlich eine DATEV-Datei** für Kanzleien, die mit DATEV arbeiten.
5. Auf **„ZIP herunterladen"** klicken. Die Datei landet im Ordner „Downloads". Schick sie deinem Steuerberater.

In der ZIP liegt je Bereich eine CSV-Datei, die sich in Excel und jedem Buchhaltungsprogramm sauber öffnet (Semikolon, Beträge wie 1.234,56 als 1234,56, Datum TT.MM.JJJJ, Umlaute korrekt). Die Bestellungen-Datei hat wie die Monats-Mail die Spalten **Kategorie** (Konzerte, Sport, Österreich, Reisen) und **Land**. Die Rechnungs-Datei zeigt Netto und MwSt. getrennt nach 19 %, 7 % und steuerfrei; Gutschriften und Stornos stehen mit Minus da. Die Datei **LIESMICH.txt** erklärt den Inhalt. Die Kontonummern in der DATEV-Datei (Standard SKR03) stimmst du am besten einmal mit deinem Steuerberater ab.

Im **Archiv** liegt die Historie aller SEPA-Dateien für Erstattungen und Sammelüberweisungen (filterbar); die SEPA-Dateien der Eingangsrechnungen liegen im eigenen **Rechnungsarchiv** (nur Admin) – Export als DATEV-Buchungsstapel oder CSV (Umlaut-sicher). Optional: automatischer Monatsversand der Stornos-/Erstattungs-CSV per E-Mail (Stammdaten). Diese CSV enthält zu jedem Vorgang auch die **Zahlungsmethode**, mit der der Kunde ursprünglich bezahlt hat (z. B. PayPal, Kreditkarte, Klarna), die **Erstattungsart** (Voll / Teilbetrag / Fester Betrag) und den **internen Kommentar** – also den Grund, den du bei der Erstattung eingetragen hast. So sieht der Steuerberater auf einen Blick, ob es ein Teil- oder Vollbetrag war und warum zurückgezahlt wurde. **Land:** Beide CSVs haben eine Spalte **„Land"** mit dem ausgeschriebenen Land jeder Bestellung (z. B. Deutschland, Österreich, Italien, Niederlande). Reihenfolge und Summe bleiben wie gewohnt. Das Land erkennt die App am Ländercode im Artikeltitel, z. B. „(DE)", „(AT)" oder „(IT)". Steht kein Code im Titel, gilt die Bestellung als Deutschland (außer der Titel nennt eine österreichische Stadt).

Der automatische Versand läuft **immer am Monatsende um 23:59** – unabhängig davon, ob die App gerade offen ist. Lag im Monat mindestens eine ausgeführte Bestellung vor, hängt die Mail zusätzlich das **Versand-Archiv** des Monats als zweite CSV an. Einen einzelnen Monat kannst du in den Stammdaten (Belege & Buchhaltung → Monat wählen → „Monat jetzt senden") auch manuell nachschicken. Mit **„Test-E-Mail"** daneben bekommst du denselben Report nur an eine Test-Adresse deiner Wahl, der Steuerberater bekommt nichts und der Monat gilt nicht als versendet.

**Eigener Bereich „Versand-Archiv":** In der Seitenleiste unter „Shop" findest du **Versand-Archiv** (auf dem Handy unter „Mehr"). Dort stehen alle in Shopify **ausgeführten (versendeten)** Bestellungen – je mit **Kunde, Bestellnummer, Betrag, Zahlungsmethode, Veranstaltung, Veranstaltungsdatum und Ausführungsdatum** (wann die Bestellung versendet/ausgeführt wurde). Er füllt sich automatisch beim Abgleich. Du kannst nach **Zeitraum (Monat), Zahlungsmethode und Kategorie** filtern, nach **Ausführungsdatum, Veranstaltungsdatum oder Betrag** sortieren und im Suchfeld nach Bestellnummer, Kunde oder Veranstaltung suchen – unten siehst du jeweils **Anzahl und Summe** der gefilterten Bestellungen. Über **„Als CSV exportieren"** lädst du genau die gefilterte Liste (Umlaut-sicher) in „Downloads".

## 9 · Direkt an die Bank senden (EBICS, Zusatzmodul)

EBICS ist der offizielle, sichere Draht zu deiner Bank. Einmal eingerichtet, gehen SEPA-Aufträge direkt aus iou.fm an die Bank. Die Einrichtung passiert **nur ein einziges Mal** und dauert etwa 20 Minuten plus Postweg. Oben im EBICS-Bereich zeigen dir eine Fortschrittsleiste und ein Kasten **„Dein nächster Schritt"** jederzeit, wo du stehst.

**Vorher wissen: Es gibt zwei Briefe.**
- **Der Brief deiner Bank** kommt per Post zu dir (heißt z. B. „Bankparameter für die Nutzung EBICS"). Darin stehen Host-ID, Kunden-ID, Teilnehmer-ID, URL und Prüfwerte der Bank. Den tippst du nur ab.
- **Dein Freischaltungsbrief (INI-Brief)** entsteht in iou.fm mit *deinen* Schlüsseln. Den kann die Bank nicht für dich drucken. Du unterschreibst ihn und schickst ihn zurück. Ohne ihn schaltet keine Bank frei, auch nicht die Commerzbank.

**Wichtig:** Eine Teilnehmer-ID funktioniert nur in **einer** Software. Hat dein Steuerberater sie schon in DATEV eingerichtet, brauchst du für iou.fm eine zweite Teilnehmer-ID von deiner Bank.

So gehst du vor (Stammdaten → **Bankanbindung (EBICS)** aktivieren):

1. **Bank wählen und Brief abtippen** – bei Volksbanken und DKB sind Host-ID und URL schon vorausgefüllt, du tippst nur Kunden-ID (Firma) und Teilnehmer-ID (Person) ab.
2. **Schlüssel erzeugen** und gleich **mit einem Passwort sichern** („Schlüssel sichern"). So musst du bei Gerätewechsel nie neu bei der Bank anfangen.
3. **„INI + HIA an die Bank senden"** – meldet nur die öffentlichen Teile deiner Schlüssel an, bewegt kein Geld. Ab jetzt läuft eine Frist von 10 Kalendertagen, die iou.fm dir anzeigt.
4. **Freischaltungsbrief drucken, unterschreiben, zurückschicken.** Die richtige Empfängeradresse deiner Bank und die Frist stehen schon auf dem Brief. Die Person der Teilnehmer-ID (bzw. Kontoinhaber/Bevollmächtigter) unterschreibt an der markierten Stelle.
5. **Auf die Freischaltung warten** – bei der Commerzbank meist ca. 30 Minuten zu Geschäftszeiten (wenn du auf dem Brief deine E-Mail/Fax für die Rückmeldung angibst), bei Sparkassen meist 24–48 Stunden, sonst einige Werktage. Dann hier auf **„aktiv"** setzen.

| Bank | Brief zurück an | Freischaltung |
|---|---|---|
| Commerzbank | E-Mail an die INI-Adresse aus deinem Bankbrief, Fax +49 69 40565 2785 oder Post an ComTS Mitte GmbH, DARWIN Scanning, Auftragstyp 22170, 99077 Erfurt | ca. 30 Min. zu Geschäftszeiten |
| Sparkasse | Post an deine Sparkasse (oft liegt ein Rückumschlag bei) | meist 24–48 Std. |
| Volksbank/Raiffeisenbank | Post an deine Bank oder Online-Banking-Postfach | einige Werktage |
| DKB, Deutsche Bank, Postbank, HVB | Adresse aus deinen EBICS-Unterlagen | einige Werktage |
| Qonto, ING (Business-Konto) | noch nicht unterstützt – SEPA-Datei im Online-Banking hochladen (Abschnitt 10) | – |

Gut zu wissen: Die Bank sperrt den Zugang, wenn du nicht **innerhalb von 60 Tagen** erstmalig initialisierst (Commerzbank); nach **180 Tagen ohne Nutzung** wird er deaktiviert. Verpasst du die 10-Tage-Frist, ist das nicht schlimm – Schlüssel neu erzeugen und Schritte 2–4 wiederholen. Meldet die Bank beim Einreichen einen Fehler zum Teilnehmer-Status, ist die Teilnehmer-ID meist schon in einer anderen Software eingerichtet – dann hilft der Firmenkunden-Support deiner Bank.

## 10 · SEPA-Datei ins Online-Banking laden

1. Online-Banking/Banking-Software öffnen (SFirm, StarMoney, Profi cash …).
2. „Sammelüberweisung" / „SEPA-Datei importieren" wählen.
3. Die `.xml` aus „Downloads" hochladen.
4. Prüfen und mit TAN freigeben.

## 11 · Mitarbeiter & Abo

**Mitarbeiter:** Stammdaten → „Benutzer & Zugänge". Du kannst **unbegrenzt viele** Mitarbeiter anlegen.

**Was kostet iou.fm?** Nach 7 Tagen kostenlosem Test zahlst du eine **Grundgebühr von 9,99 €** im Monat und pro **Vorgang** ein paar Cent. Je mehr Vorgänge im Monat, desto günstiger wird jeder: die ersten 100 je 0,30 €, bis 500 je 0,20 €, bis 2.000 je 0,10 €, bis 5.000 je 0,06 €, darüber je 0,04 € (alles netto).
- **Das zählt als Vorgang:** jede festgeschriebene Rechnung, Gutschrift oder Stornorechnung · jede Zahlung in einer SEPA-Datei (eine Datei mit 20 Erstattungen = 20 Vorgänge) · jeder Beleg, der per Mail an deine Belegadresse kommt.
- **Kostenlos:** Angebote, Entwürfe, Testrechnungen, Mahnungen, E-Mails, Zahlungsabgleich und Exporte.
- **Zusatzmodule:** EBICS-Direktversand an die Bank 19,99 € im Monat, automatischer Bankkonto-Abruf 4,99 € je Konto.

**Ich möchte ein Abo abschließen → so geht's (nur Admin):**
1. **Einstellungen → Stammdaten → Abo & Lizenz** öffnen.
2. Bei Bedarf das Häkchen für **EBICS** setzen.
3. **„Abo abschließen (SEPA-Lastschrift)"** klicken. Im Browser öffnet sich die sichere Bezahlseite von Stripe: Firmenname, Rechnungsadresse und IBAN eintragen, Lastschrift bestätigen.
4. Zurück in der App schaltet sich alles von selbst frei. Läuft dein Test noch, wird erst nach dem Testende abgebucht.

**Ich möchte sehen, was mich der Monat kostet →** unter **Abo & Lizenz** steht „Verbrauch diesen Monat": Anzahl der Vorgänge (getrennt nach Rechnungen, Zahlungen, Belegen) und der geschätzte Betrag.

**Dein Konto ist bis zu einem Stichtag kostenfrei?** Dann zeigt die App oben einen gelben Hinweis „Ab … kostenpflichtig". Klicke **„Lastschrift hinterlegen"** und schließe die Bezahlseite ab. Die Lastschrift ist damit hinterlegt, abgebucht wird erst ab dem Stichtag. Danach steht unter Abo & Lizenz „✓ Lastschrift ist hinterlegt".

**EBICS später dazubuchen oder abbestellen:** Abo & Lizenz → Häkchen bei „EBICS-Direktversand" setzen oder entfernen.

**Rechnungen ansehen, IBAN ändern, kündigen:** Abo & Lizenz → **„Abo verwalten / Rechnungen / kündigen"**.

## 11b · Extras: Sonderwünsche für dein Unternehmen

Du findest **Einstellungen → Extras** (nur für Admins).

### Ich möchte ein Extra beauftragen
1. Einstellungen → **Extras** öffnen.
2. Unter „Extra beauftragen“ in ein paar Sätzen beschreiben, was du dir wünschst (z. B. eine besondere Darstellung auf deinen Rechnungen).
3. Telefonnummer oder E-Mail eintragen und **„Rückruf anfragen“** drücken.
4. Wir rufen zurück, besprechen die Details und machen dir ein Angebot. Extras werden individuell für dich entwickelt und laufen danach nur in deinem Konto.

### Ich möchte ein Extra ein- oder ausschalten
Ist für dein Konto schon ein Extra eingerichtet, steht es oben unter „Ihre Extras“ mit einer kurzen Erklärung und einem Beispiel. Mit dem Häkchen schaltest du es ein oder aus. Die Änderung gilt für alle neuen Rechnungen, auch für die der Automatik.

## 12 · Sicherheit

- Ende-zu-Ende verschlüsselt – nur mit deinem Passwort lesbar.
- Gehälter bleiben lokal – nie synchronisiert.
- Doppelzahlungs-Warnung, Vier-Augen-Prinzip, IBAN-Prüfung mit BIC-Ableitung.

## 13 · Häufige Fragen

- **Bestimmte Bank nötig?** Nein – jede SEPA-fähige Bank. Direktversand braucht das Zusatzmodul EBICS.
- **App startet am Mac nicht?** Lade die neueste Version von der Download-Seite und ersetze die App in „Programme". Ab Version 0.2.99 ist iou.fm von Apple geprüft (notarisiert) und startet ohne Umweg.
- **Updates?** Automatisch: Ist beim Anmelden eine neue Version da, installiert sie sich selbst (kurzer Lade-Hinweis), danach Neustart – einfach wieder per Touch ID anmelden. Schon eingeloggt? Dann erscheint oben der Button „Jetzt aktualisieren".
- **„Änderungen speichern“, obwohl ich nichts geändert habe?** Was die App im Hintergrund erledigt (Testrechnungen der Automatik, Bankabruf, Rechnungen per E-Mail), speichert sie selbst. Der Knopf erscheint nur nach deinen eigenen Eingaben. Taucht er trotzdem auf: Profilmenü (Kreis oben rechts) → **Diagnose kopieren** und an den Support schicken. Darin steht nur, welcher Bereich sich geändert hat, keine Inhalte.
- **Sieht der Steuerberater alles?** Nein, nur die gesendete CSV.
- **Mehrere Personen gleichzeitig?** Ja – außer Gehälter (bleiben lokal). Änderungen werden automatisch mit der Cloud abgeglichen; du musst nichts anklicken. Falls eine Änderung wegen eines kurzen Netz-Aussetzers nicht durchging, erscheint oben rechts **„⟳ Nicht synchronisiert"** – die App versucht es automatisch erneut, du kannst aber auch draufklicken, um es sofort zu wiederholen. Erst wenn der Hinweis weg ist, sehen die anderen Geräte deinen Stand.
- **Passwort vergessen?** Nicht wiederherstellbar – sicher aufbewahren.

---

*Bereitgestellt mit iou.fm · entwickelt von fork and merge UG*
