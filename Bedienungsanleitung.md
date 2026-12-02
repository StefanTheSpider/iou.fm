# iou.fm – Bedienungsanleitung

Alles, was du zum Loslegen brauchst – einfach erklärt, Schritt für Schritt.

**Was ist iou.fm?** Dein Werkzeug, um Überweisungen einmal sauber vorzubereiten und dann gesammelt auszuzahlen – Gehälter, Kundenerstattungen und Lieferantenrechnungen. Die App erstellt daraus eine fertige **SEPA-Datei**, die du in deinem Online-Banking hochlädst (funktioniert mit jeder Bank). Im *Bank*-Tarif kannst du direkt aus der App an die Bank senden. Alle Daten liegen **verschlüsselt** auf deinem Gerät.

> Tipp: Oben rechts in der App gibt es jederzeit den Button **Hilfe**, der diese Anleitung öffnet.

---

## 1 · In 5 Minuten startklar

**Installieren**
- Neueste Version auf der Download-Seite holen.
- macOS: .dmg öffnen, iou.fm in „Programme" ziehen. Erststart: Rechtsklick → „Öffnen" → „Öffnen".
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
3. Prüfen → als Admin SEPA-Datei erstellen. Im **Bank-Tarif** kannst du danach direkt **„Per EBICS an Bank senden"** – die Belege gehen dann automatisch an den Steuerberater.
4. **Schon bezahlt?** Erscheint die Warnung, kannst du die Rechnung mit **„Nur an Steuerberater weiterleiten (nicht zahlen)"** trotzdem in die Buchhaltung geben, ohne sie erneut zu überweisen.
5. **Später erneut senden:** Im **Archiv** (nur Admin) hat jeder Rechnungs-Lauf den Button **„An Steuerberater senden"** – auch Tage später und geräteübergreifend.

**Belege automatisch an den Steuerberater:** In den Stammdaten beim Modul „Rechnungen" die Option „Belege automatisch versenden" aktivieren und deine Steuerberater-E-Mail eintragen. Sobald du die SEPA-Datei erstellst, gehen die geprüften Rechnungs-PDFs automatisch per Mail an den Steuerberater. Du musst nur die E-Mail eintragen.

> Die **Rechnungsnummer steht immer im Verwendungszweck** (B2B-Zuordnung). Lädst du eine bereits bezahlte Rechnung erneut hoch, kommt sofort die Warnung „bereits bezahlt".
> Optional: Fälligkeit als Ausführungsdatum, Skonto, Vier-Augen-Prinzip.

## 5b · Angebote & Rechnungen schreiben

Nur sichtbar, wenn ein Admin unter **Einstellungen → Stammdaten → Module** „Angebote & Rechnungen schreiben" aktiviert. Dann erscheinen in der Seitenleiste unter **Verkaufen** die Bereiche **Rechnungen & Angebote**, **Zahlungseingänge** (Kontoauszug zuordnen), **Mahnungen**, **Kunden** und **Leistungen & Artikel**. Was du nur einmal einstellst, liegt unter **Einstellungen**: **Firma, Steuer & Nummern**, **Rechnungs-Layout**, **Automatik (Regeln)** und **DATEV**.

**Einrichtung:** Solange noch etwas fehlt, zeigt die **Startseite** die Kachel **„Einrichtung: noch … Schritte"** mit Fortschrittsbalken: Firma & Steuer, Bankverbindung, Rechnungs-Layout und (optional) Wenn-Dann-Regeln. Ein Klick auf einen Schritt bringt dich direkt an die richtige Stelle. Ist alles erledigt, verschwindet die Kachel. Steuer und Kleinunternehmer stellst du unter **Einstellungen → Firma, Steuer & Nummern** ein, das Layout unter **Rechnungs-Layout**, die Regeln unter **Automatik (Regeln)**.

**Neue Rechnung schreiben:** Grünen Knopf **„+ Neue Rechnung"** klicken (oder Taste **N**). Ein Angebot legst du in **Rechnungen & Angebote** mit „+ Angebot" an, oder auf der Startseite über „+ Angebot".

**Entwurf löschen:** Solange eine Rechnung oder ein Angebot noch nicht festgeschrieben ist, kannst du sie löschen: im Editor über **„Entwurf löschen"** oder in der Liste über **„Löschen"** neben dem Entwurf. Mehrere Entwürfe markierst du mit dem Häkchen vorne und löschst sie mit **„Markierte löschen"**. Vor dem Löschen fragt die App kurz nach. Einen **leeren Entwurf** (ohne Kunde und ohne Positionen) musst du gar nicht löschen: Verlässt du ihn, verschwindet er von selbst. Festgeschriebene Rechnungen kann man nicht löschen, nur stornieren. So verlangen es die Regeln für ordnungsgemäße Buchführung (GoBD).

**Einmal einrichten (Bereich „Firma, Steuer & Nummern")**
1. Firmendaten eintragen: Name, Anschrift, Steuernummer oder USt-IdNr., Bankverbindung (Auftraggeberkonto aus den Stammdaten wählen). Kleinunternehmer setzen den Haken „§ 19 UStG".
2. Nummernkreise prüfen. Vorgabe: `AN-{JJJJ}-{Zähler:4}` für Angebote, `RE-{JJJJ}-{Zähler:5}` für Rechnungen, Neubeginn jedes Jahr. Du kannst Muster, erste Nummer und Rücksetzung (jedes Jahr, jeden Monat, nie) ändern.
3. Brauchst du getrennte Rechnungsnummern, z. B. für Reisen und für Tickets → klicke **+ Weiteren Rechnungs-Nummernkreis anlegen** und gib ihm einen Namen und ein eigenes Muster. Welche Rechnung welchen Kreis nutzt, legst du in der **Automatik** im Schritt **Beleg erstellen** fest.

**Kunden und Leistungen anlegen**
- **Kunden:** Firmenkunde, Privatkunde oder Behörde. Bei Behörden ist die **Leitweg-ID** Pflicht, sonst wird die XRechnung abgelehnt. Pro Kunde wählst du das bevorzugte E-Rechnungsformat.
- **Leistungen & Artikel:** Bezeichnung, Langtext, Einheit, Netto-Preis, Steuer. Der Haken „Arbeitslohn" sorgt dafür, dass bei Privatkunden der Lohnanteil nach § 35a EStG ausgewiesen wird.

**Angebot schreiben und in eine Rechnung umwandeln**
1. **+ Angebot** (oder direkt **+ Rechnung**), Kunden wählen.
2. Positionen über **+ Leistung aus Liste …**, **+ Freie Position** oder **+ Titel** (Zwischenüberschrift) hinzufügen. Positionen lassen sich als **Alternativ** oder **Bedarf** markieren, sie zählen dann nicht zur Summe.
3. Rabatt je Position oder für den ganzen Beleg, Zahlungsziel und Skonto eintragen. Die Summen rechnet die App je Steuersatz.
4. Texte vor und nach den Positionen schreiben. Über **{ } Platzhalter** fügst du Felder wie `{Kunde.Anrede}` oder `{Beleg.Fälligkeit}` ein. Tippfehler zeigt die App sofort an („Meintest du …").
5. Angebot als **Angenommen** oder **Abgelehnt** markieren. **In Rechnung umwandeln** übernimmt Kunde und Positionen (nur die gewählten Alternativ-/Bedarfspositionen).

**Festschreiben und E-Rechnung**
1. **Festschreiben** prüft die Pflichtangaben nach § 14 UStG und vergibt die nächste Nummer. Die Nummer kommt zentral, damit sie auch bei mehreren Geräten lückenlos bleibt. Dafür brauchst du Internet.
2. Danach ist der Beleg **unveränderbar** (GoBD). Fehler korrigierst du mit **Stornieren**: Es entsteht eine Stornorechnung mit eigener Nummer, danach schreibst du eine neue Rechnung.
3. **XML herunterladen** erzeugt die E-Rechnung als XRechnung (CII oder UBL) oder ZUGFeRD-XML (Profil EN 16931). Fehlt etwas, sagt die App genau, was.
4. **E-Rechnung (PDF)** lädt die Rechnung als ZUGFeRD-PDF herunter: ein normales PDF zum Lesen, in dem die E-Rechnung als XML steckt. Das ist jetzt der Standard für jede Rechnung. Nur wenn für den Kunden „nur PDF (keine E-Rechnung)“ eingestellt ist oder noch Pflichtangaben fehlen, heißt der Knopf **PDF** und lädt ein einfaches PDF. Die Datei wird beim ersten Mal erzeugt und verschlüsselt archiviert; danach bekommst du immer genau dieselbe Datei. Vor dem Festschreiben heißt der Knopf **PDF-Entwurf** (mit „Entwurf" im Titel).
5. **Offiziell prüfen (KoSIT)** schickt die E-Rechnung an den amtlichen Prüfdienst der KoSIT. Du siehst „annehmbar“ oder die genauen Fehler und Hinweise. Die Rechnung wird dabei nicht gespeichert.
6. **ZUGFeRD-PDF herunterladen** (Format „ZUGFeRD 2 / Factur-X" wählen) erzeugt ein PDF/A-3, in dem die E-Rechnung als XML steckt. Der Kunde kann es lesen und seine Software kann es automatisch verarbeiten.

**Aussehen festlegen (Bereich „Gestaltung")**
1. **+ Neues Layout** und eine von sechs Vorlagen wählen: Klassisch, Modern, Handwerk, Elegant, Minimal oder Kompakt.
2. Farben, Schrift und Schriftgröße einstellen. Eine Farbe wählst du im Farbfeld, tippst sie als Hex-Wert ein (z. B. `3ddc97`) oder gibst sie als RGB-Werte (Rot, Grün, Blau, je 0–255) ein. Alle drei Eingaben bleiben gleich. Rechts siehst du sofort die Vorschau, wahlweise mit einer Beispielrechnung oder einem deiner Belege.
3. **Logo** als PNG oder JPEG hochladen, Breite und Position wählen. Oder ein **Briefpapier** als PDF, PNG oder JPEG hochladen: Hat das PDF zwei Seiten, wird die zweite für die Folgeseiten genutzt. Mit Briefpapier entfallen Logo und Fußzeile, weil dein Briefpapier sie schon enthält.
4. Spalten der Positionstabelle ein- oder ausblenden (z. B. Rabatt oder USt.-Satz), Linienart, Ränder, Falzmarken und Fußzeile einstellen.
5. Unter **Gilt für** legst du fest, ob das Layout für alle Belege oder nur z. B. für Angebote gilt. **Als Standard verwenden** macht es zur Vorgabe.
6. **Feste Anhänge**: Lade PDFs wie AGB, Widerrufsbelehrung oder den Sicherungsschein für Pauschalreisen hoch. Mit Haken bei **mit E-Mail senden** gehen sie bei jeder automatischen E-Mail mit einem Beleg in diesem Layout mit. So kannst du z. B. ein Layout „Reise“ mit Sicherungsschein und ein Layout „Tickets“ ohne anlegen.

Anschriftfeld und Infoblock sitzen fest nach DIN 5008, damit die Adresse im Fensterumschlag passt. Pflichtangaben wie Steuernummer, Rechnungsdatum und Leistungszeitraum druckt die App immer mit. PDFs erzeugt nur die installierte App (Mac/Windows), nicht die Browser-Version.

**Texte auf der Rechnung festlegen (Bereich „Rechnungs-Layout“ → „Texte auf dem Beleg“)**

Ich möchte eigene Texte auf meinen Rechnungen, z. B. mit der Shopify-Bestellnummer → öffne **Einstellungen → Rechnungs-Layout**, wähle das Layout und scrolle zu **Texte auf dem Beleg**.

1. Wähle bei **Texte für** die Belegart: **Alle Belege** gilt als Grundlage, **Rechnung**, **Angebot**, **Auftragsbestätigung**, **Gutschrift** oder **Stornorechnung** nur für diese Art. Ein leeres Feld nimmt den Text von „Alle Belege“, ist auch der leer, den Standardtext. Den siehst du grau im leeren Feld.
2. Wähle **Sprache**: Deutsch oder Englisch. Englische Rechnungen (Kunde oder Regel auf Englisch) nehmen die englischen Texte.
3. Fülle die Felder, alle mit Platzhaltern. Ein Klick auf einen Platzhalter oder ein Beispiel in der Hilfe darunter setzt ihn an die Stelle, an der der Cursor steht. Tippfehler zeigt die App sofort an.
   - **Überschrift** (statt „Rechnung“) und **Betreffzeile**, z. B. `Ihre Bestellung #{Bestellung.Nummer}`.
   - **Text über der Positionstabelle** und **Text unter der Tabelle**, z. B. `vielen Dank für Ihre Bestellung {Bestellung.Nummer} vom {Bestellung.Datum}.`
   - **Zusätzliche Zeilen im Infoblock** rechts oben, je Zeile `Bezeichnung: Wert`, z. B. `Bestellung: {Bestellung.Nummer}`. Leere Werte lässt die App weg.
   - **Fußbereich Spalte 1 bis 4**: deine eigene Fußzeile in bis zu vier Spalten. Sobald eine Spalte gefüllt ist, ersetzt sie die automatische Fußzeile.
   - **Dateiname des PDFs**, z. B. `Rechnung_{Beleg.Nummer}_{Kunde.Name}`. Er gilt für das PDF und den Mail-Anhang.
4. **Hinweistexte je Zahlart**: Klicke **+ Hinweistext für eine Zahlart**, trage bei **Zahlart enthält …** z. B. `PayPal` ein und als Text `Der Betrag wurde bereits per PayPal bezahlt.` Leer lassen heißt: immer drucken.
5. **Steuerhinweise anpassen**: Hier ersetzt du den Pflichthinweis je Steuerfall, z. B. für Kleinunternehmer, innergemeinschaftliche Lieferung oder Reverse Charge, durch deinen eigenen Wortlaut.
6. **Zahlarten umbenennen**: Aus `paypal` oder `manual` wird z. B. „PayPal“ oder „Vorkasse“. Dieser Name erscheint überall, wo `{Zahlung.Art}` steht.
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
3. **Per E-Mail senden** schickt das Mahnschreiben (und, falls vorhanden, die Rechnung als PDF) an die E-Mail-Adresse des Kunden. Antworten landen in deinem Firmen-Postfach. Verschickst du per Brief, lade das **PDF** herunter und klicke danach **Per Post verschickt**.
4. Die nächste Stufe gibt es erst, wenn die Frist der vorigen abgelaufen ist.
5. Unter **Mahnstufen einstellen** legst du Bezeichnung, Tage nach Fälligkeit, neue Frist, Gebühr, Betreff und Text je Stufe fest. Optional rechnet die App Verzugszinsen (dafür den aktuellen Basiszinssatz der Bundesbank eintragen) und die Verzugspauschale von 40 € bei Firmenkunden.

**Rechnungen automatisch erstellen und senden (Bereich „Automatik")**
1. Ich möchte, dass jede Shopify-Bestellung automatisch eine Rechnung per E-Mail bekommt → öffne **Angebote & Rechnungen → Automatik**. Lies den Kasten **Bevor du einschaltest**, setze den Haken und klicke **Automatik einschalten**. Ab dann arbeitet iou.fm auch, wenn die App geschlossen ist.
2. Unter **Fertige Abläufe zum Einschalten** wählst du einen Ablauf, z. B. **Shopify-Bestellung: Rechnung sofort mailen** oder **… erst nach Zahlung**, und klickst **Übernehmen und anpassen**. Speichere ihn und setze in **Meine Regeln** den Haken davor. Erst dann läuft die Regel.
3. Jede Regel liest sich wie ein Satz: **Wann** (z. B. neue Bestellung, Bestellung bezahlt, Geld erstattet, neuer Kunde, Rechnung X Tage überfällig, täglich um 8 Uhr), **Nur wenn** (z. B. Shop, Land, Firmen- oder Privatkunde, Betrag, Zahlart, Tags, Stückzahl, Versandkosten, teilweise bezahlt, Anzahl Bestellungen oder Umsatz des Kunden) und **Dann** (Rechnung erstellen, E-Mail an Kunden, E-Mail an eine Adresse, Mahnung senden, Rechnungsnummer in Shopify speichern, andere Adresse benachrichtigen, Tag setzen, ein paar Tage warten). Mehrere Schritte stehen einfach untereinander.
4. **Probelauf**: zeigt für deine letzten 20 Shopify-Bestellungen, ob die Regel greifen würde und was sie täte, ohne etwas zu verschicken. Bei „nein" steht dabei, welche Bedingung nicht passt. Bei Regeln für überfällige Rechnungen prüft der Probelauf deine offenen Rechnungen.
5. **Verschiedene Rechnungen für verschiedene Fälle**: Im Schritt **Beleg erstellen** wählst du je Regel das Layout (z. B. „Reise noch nicht bezahlt“), die Sprache (Deutsch oder Englisch), das Zahlungsziel, den Nummernkreis und bei Bedarf die Steuer-Sonderregel (Reiseleistung § 25 oder Differenzbesteuerung § 25a; dann steht auf der Rechnung keine Umsatzsteuer, sondern der Pflichthinweis). Eine Regel „Vorkasse-Reisen“ kann so ein anderes Layout und andere Nummern bekommen als „Tickets bezahlt“.
6. **Reihenfolge**: Die Regeln laufen von oben nach unten. Mit den Pfeilen in **Meine Regeln** änderst du die Reihenfolge. Hakst du in einer Regel **danach keine weiteren Regeln ausführen** an, laufen die Regeln darunter für dasselbe Ereignis nicht mehr, sobald diese greift. Unter **Bemerkung** notierst du, wofür die Regel da ist.
7. **Mahnungen automatisch**: Übernimm den Ablauf **Zahlungserinnerung nach 7 Tagen**. Die Automatik nimmt die Stufen, Gebühren und Texte aus **Mahnwesen → Mahnstufen einstellen**, erstellt das Mahnschreiben als PDF und mailt es. Sie mahnt nur, wenn die App ihr in den letzten 3 Tagen den Zahlungsstand geschickt hat. Öffne iou.fm also regelmäßig und rufe die Kontoumsätze ab. Gemahnt wird nur zwischen 8 und 20 Uhr. Die Mahnung erscheint danach im **Mahnwesen** an der Rechnung.
8. **Rechnungsnummer in Shopify**: Der Schritt speichert Rechnungsnummer und -datum an der Shopify-Bestellung (unter Metafelder). Dafür braucht iou.fm in Shopify das Recht „Bestellungen bearbeiten“. Fehlt es, steht im Protokoll, dass du Shopify neu verbinden sollst.
9. **Andere Adresse benachrichtigen**: Meldet Bestellnummer, Rechnungsnummer und Beträge an eine Internetadresse, z. B. an Zapier oder dein eigenes System. Erlaubt sind nur https-Adressen.
10. **Exportieren und Importieren**: Unter **Meine Regeln** speicherst du alle Regeln samt eigenen Vorlagen als Datei. Importierte Regeln sind zuerst ausgeschaltet.
11. **Rechnungsformat**: Bei **E-Rechnung passend zum Kunden** bekommen Behörden mit Leitweg-ID eine XRechnung, alle anderen eine ZUGFeRD-Rechnung (PDF mit eingebetteter E-Rechnung). Ein reines PDF ohne E-Rechnung gibt es nur, wenn du **nur PDF (keine E-Rechnung)** wählst. Steuersätze, Rabatte und Versandkosten übernimmt iou.fm aus Shopify, auch ausländische Sätze (OSS). Der Rechnungsbetrag stimmt auf den Cent mit Shopify überein.
12. **E-Mail-Vorlagen**: Unter **E-Mail-Vorlagen → Bearbeiten & testen** änderst du Betreff und Text mit Platzhaltern wie `{Bestellung.Nummer}`. Mit **Deutsch / Englisch** schreibst du eine englische Fassung derselben Vorlage; Kunden mit Sprache Englisch bekommen automatisch die englische. Hakst du **Text ist HTML** an, geht die Mail als HTML (mit einer Textfassung für einfache Mailprogramme). Unter **Bemerkung** notierst du, wofür die Vorlage ist. **Test-E-Mail senden** schickt dir die Mail an deine Firmenadresse, mit Musterdaten oder einer echten Bestellnummer. Der Betreff beginnt mit [TEST], die Rechnung heißt TEST-0001 und verbraucht keine echte Nummer.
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
- **Umzug von Billbee**: Billbee-Platzhalter wie `{OrderRef}` funktionieren auch hier (Tabelle unten). Kopiere deine Vorlagentexte einfach in **E-Mail-Vorlagen**.

### Platzhalter richtig einsetzen

Ein Platzhalter ist ein Wort in geschweiften Klammern, das beim Senden durch den echten Wert ersetzt wird. Aus `Ihre Rechnung {Beleg.Nummer}` wird „Ihre Rechnung RE-2026-00042“.

**Am schnellsten in der App:** Im Editor einer E-Mail-Vorlage steht unter dem Text **Platzhalter: so setzt du sie ein**. Klick in den Betreff oder Text an die Stelle, wo der Wert hin soll, und dann bei einem Beispiel auf **Einfügen**. Der Reiter **Alle Platzhalter** zeigt jeden Platzhalter mit Beispielwert, der Reiter **Von Billbee umsteigen** die Billbee-Namen, die iou.fm versteht.

| Ich möchte … | So schreibst du es | Ergebnis |
|---|---|---|
| den Kunden anreden | `{Kunde.AnredeFoermlich},` | Sehr geehrte Frau Dr. Müller, |
| die Rechnungsnummer nennen | `Rechnung {Beleg.Nummer} vom {Beleg.Datum}` | Rechnung RE-2026-00042 vom 02.12.2026 |
| die Bestellung nennen | `Ihre Bestellung {Bestellung.Nummer}` | Ihre Bestellung 1001 |
| aufzählen, was gekauft wurde | `{Bestellung.Artikel}` | 2 × Ticket Konzert, 1 × Hotel |
| den offenen Betrag und die Frist | `Bitte überweisen Sie {Betrag.Offen} bis {Zahlung.Faellig}.` | Bitte überweisen Sie 54,89 € bis 16.12.2026. |
| eine Frist ab heute | `bis {Heute+7T}` | bis 09.12.2026 |
| etwas nur bei offenen Rechnungen sagen | `{wenn Betrag.Offen}Bitte zahlen Sie bis {Zahlung.Faellig}.{sonst}Vielen Dank, schon bezahlt.{/wenn}` | je nach Fall der eine oder andere Satz |
| Firmen anders ansprechen als Privatleute | `{wenn Kunde.Firma}Sehr geehrte Damen und Herren,{sonst}Hallo {Kunde.Vorname},{/wenn}` | je nach Kunde |
| einen Dateinamen bauen | `Rechnung {Beleg.Nummer} {Kunde.Nachname}` | Rechnung RE-2026-00042 Müller.pdf |

**Wo welcher Platzhalter geht**: In **E-Mail-Vorlagen** und **Texten auf dem Beleg** gehen alle. In **Dateinamen** nur kurze Werte wie Nummer, Datum, Name. In **Mahn-Texten** zusätzlich `{Mahnung.…}`, z. B. `{Mahnung.Frist}`. In **Nummernkreisen** nur `{JJJJ}`, `{MM}`, `{Zähler:5}` und Ähnliche.

**Tippfehler?** Der Editor unterstreicht unbekannte Platzhalter und schlägt den richtigen vor. Groß- und Kleinschreibung ist egal.

#### Billbee-Platzhalter, die iou.fm versteht

Du kannst Texte aus Billbee 1:1 hineinkopieren. Auch Billbee-Bereiche wie `{DiscountAvailable}…{/DiscountAvailable}`, `{TrackingNumberAvailable}…{/TrackingNumberAvailable}` und die Schleife `{SoldArticlesLoop}…{/SoldArticlesLoop}` (mit `{Title}`, `{Quantity}`, `{TotalPrice}`) funktionieren, ebenso Datumsformate wie `{OrderDate:dd.MM.yyyy}` und `{InvoiceDate+14d}` sowie `{TotalSumNoCurrency}`.

| Billbee | iou.fm |
|---|---|
| `{OrderRef}` | `{Bestellung.Nummer}` |
| `{OrderNumber}` | `{Bestellung.Nummer}` |
| `{ExternalOrderNumber}` | `{Bestellung.Nummer}` |
| `{OrderDate}` | `{Bestellung.Datum}` |
| `{ShopName}` | `{Bestellung.Shop}` |
| `{PaymentMethod}` | `{Bestellung.Zahlart}` |
| `{PayBy}` | `{Bestellung.Zahlart}` |
| `{SoldArticles}` | `{Bestellung.Artikel}` |
| `{SoldArticlesWithoutSku}` | `{Bestellung.Artikel}` |
| `{SoldArticlesWithPrices}` | `{Bestellung.ArtikelMitPreis}` |
| `{SoldArticlesWithPricesMultiLine}` | `{Bestellung.ArtikelMitPreisZeilen}` |
| `{SoldArticlesSkuOnly}` | `{Bestellung.ArtikelSku}` |
| `{SoldArticlesSkuOnlyMultiline}` | `{Bestellung.ArtikelSku}` |
| `{SoldArticlesSkuOnlyWithoutAmount}` | `{Bestellung.ArtikelSku}` |
| `{OrderArticleCount}` | `{Bestellung.ArtikelAnzahl}` |
| `{ShipCost}` | `{Bestellung.Versandkosten}` |
| `{PayDate}` | `{Bestellung.Zahldatum}` |
| `{ShipDate}` | `{Bestellung.Versanddatum}` |
| `{TrackingNumber}` | `{Bestellung.Sendungsnummer}` |
| `{LatestTrackingNumber}` | `{Bestellung.Sendungsnummer}` |
| `{TrackingLink}` | `{Bestellung.TrackingLink}` |
| `{LatestTrackingLink}` | `{Bestellung.TrackingLink}` |
| `{CarrierName}` | `{Bestellung.Versanddienstleister}` |
| `{ShippingProviderName}` | `{Bestellung.Versanddienstleister}` |
| `{PrivateNote}` | `{Bestellung.Notiz}` |
| `{OrderId}` | `{Bestellung.Id}` |
| `{Platform}` | `{Bestellung.Plattform}` |
| `{DistributionCountry}` | `{Bestellung.Land}` |
| `{Tags}` | `{Bestellung.Tags}` |
| `{InvoiceNumber}` | `{Beleg.Nummer}` |
| `{InvoiceDate}` | `{Beleg.Datum}` |
| `{DocType}` | `{Beleg.Art}` |
| `{InvoiceOrCreditNote}` | `{Beleg.Art}` |
| `{OfferNumber}` | `{Beleg.Angebotsnummer}` |
| `{OrderCommitNumber}` | `{Beleg.Auftragsnummer}` |
| `{EmployeeName}` | `{Beleg.Bearbeiter}` |
| `{BuyerFirstname}` | `{Kunde.Vorname}` |
| `{InvoiceFirstname}` | `{Kunde.Vorname}` |
| `{DeliveryFirstname}` | `{Kunde.Vorname}` |
| `{BuyerLastname}` | `{Kunde.Nachname}` |
| `{InvoiceLastname}` | `{Kunde.Nachname}` |
| `{DeliveryLastname}` | `{Kunde.Nachname}` |
| `{BuyerName}` | `{Kunde.Name}` |
| `{UserName}` | `{Kunde.Name}` |
| `{BuyerNickname}` | `{Kunde.Name}` |
| `{BuyerCompany}` | `{Kunde.Firma}` |
| `{InvoiceCompany}` | `{Kunde.Firma}` |
| `{Company}` | `{Kunde.Firma}` |
| `{CompanyOrBuyerName}` | `{Kunde.FirmaOderName}` |
| `{CustomerNumber}` | `{Kunde.Nummer}` |
| `{BuyerEmail}` | `{Kunde.EMail}` |
| `{BuyerMail}` | `{Kunde.EMail}` |
| `{Email}` | `{Kunde.EMail}` |
| `{DefaultEmail}` | `{Kunde.EMail}` |
| `{CommercialEmail}` | `{Kunde.EMail}` |
| `{StatusUpdatesEmail}` | `{Kunde.EMail}` |
| `{Phone1}` | `{Kunde.Telefon}` |
| `{OrderPhone1}` | `{Kunde.Telefon}` |
| `{OrderOrCustomerPhone1}` | `{Kunde.Telefon}` |
| `{VatId}` | `{Kunde.UStId}` |
| `{CustomerVatId}` | `{Kunde.UStId}` |
| `{DeliveryTitle}` | `{Kunde.Titel}` |
| `{InvoiceTitle}` | `{Kunde.Titel}` |
| `{InvoiceSalutation}` | `{Kunde.Anrede}` |
| `{DeliverySalutation}` | `{Kunde.Anrede}` |
| `{InvoiceFormalSalutation}` | `{Kunde.AnredeFoermlich}` |
| `{DeliveryFormalSalutation}` | `{Kunde.AnredeFoermlich}` |
| `{InvoiceAddress}` | `{Adresse.Rechnung}` |
| `{InvoiceFullStreet}` | `{Adresse.Rechnung.Strasse}` |
| `{InvoiceStreet}` | `{Adresse.Rechnung.Strasse}` |
| `{InvoiceZip}` | `{Adresse.Rechnung.PLZ}` |
| `{InvoiceCity}` | `{Adresse.Rechnung.Ort}` |
| `{InvoiceCountry}` | `{Adresse.Rechnung.Land}` |
| `{DeliveryAddress}` | `{Adresse.Lieferung}` |
| `{DeliveryFullStreet}` | `{Adresse.Lieferung.Strasse}` |
| `{DeliveryStreet}` | `{Adresse.Lieferung.Strasse}` |
| `{DeliveryZip}` | `{Adresse.Lieferung.PLZ}` |
| `{DeliveryCity}` | `{Adresse.Lieferung.Ort}` |
| `{DeliveryCountry}` | `{Adresse.Lieferung.Land}` |
| `{DeliveryName}` | `{Adresse.Lieferung.Name}` |
| `{MerchantVatId}` | `{Firma.UStId}` |
| `{OrderTotal}` | `{Betrag.Brutto}` |
| `{TotalCost}` | `{Betrag.Brutto}` |
| `{TotalSum}` | `{Betrag.Brutto}` |
| `{OrderNetAmount}` | `{Betrag.Netto}` |
| `{OrderVatAmount}` | `{Betrag.Steuer}` |
| `{DiscountValue}` | `{Betrag.Rabatt}` |
| `{PaidAmount}` | `{Betrag.Bezahlt}` |
| `{PaidSum}` | `{Betrag.Bezahlt}` |
| `{OpenAmount}` | `{Betrag.Offen}` |
| `{UnpaidSum}` | `{Betrag.Offen}` |
| `{PaymentTypeName}` | `{Zahlung.Art}` |
| `{PaymentDueDays}` | `{Zahlung.ZielTage}` |
| `{PaymentDueDate}` | `{Zahlung.Faellig}` |
| `{CurrentDate}` | `{Heute}` |
| `{Title}` | `{Pos.Bezeichnung}` |
| `{Quantity}` | `{Pos.Menge}` |
| `{SinglePrice}` | `{Pos.Einzelpreis}` |
| `{Price}` | `{Pos.Einzelpreis}` |
| `{TotalPrice}` | `{Pos.Gesamt}` |
| `{SKU}` | `{Pos.ArtikelNr}` |
| `{Index}` | `{Pos.Nr}` |
| `{InvoiceText}` | `{Pos.Langtext}` |

Nicht übernommen werden Billbee-Platzhalter für Sendungsnummern, Lager und Lieferscheine, weil iou.fm diese Bereiche nicht hat.

### Alle Platzhalter zum Nachschlagen

Platzhalter stehen in geschweiften Klammern. Du kannst sie in Texten, E-Mail-Vorlagen und Dateinamen verwenden.

- **Format:** `{Beleg.Datum:TT.MM.JJJJ}`, `{Beleg.Datum:MMMM JJJJ}`. Kürzel: TT, T, MM, M, MMMM, JJJJ, JJ, KW, WT.
- **Datum verschieben:** `{Beleg.Datum+14T}`, `{Heute-1M}`. T = Tage, W = Wochen, M = Monate, J = Jahre.
- **Beträge:** `{Betrag.Brutto}` ergibt „1.117,11 €", `{Betrag.Brutto:ohneWährung}` „1.117,11", `{Betrag.Brutto:zahl}` „1117.11".
- **Bedingung:** `{wenn Skonto}…{sonst}…{/wenn}`, auch `{wenn nicht Kunde.Firma}`.
- **Schleife:** `{Positionen}{Pos.Bezeichnung} {Pos.Gesamt}{/Positionen}`.
- **Echte geschweifte Klammer:** `{{`.
- Leere Werte verschwinden, ebenso Zeilen, die dadurch leer würden.

#### Firma

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Firma.Name}` | Name deiner Firma | Muster Bau GmbH |
| `{Firma.Strasse}` | Straße und Hausnummer deiner Firma | Hauptstr. 1 |
| `{Firma.PLZ}` | Postleitzahl deiner Firma | 10115 |
| `{Firma.Ort}` | Ort deiner Firma | Berlin |
| `{Firma.Adresse}` | Komplette Anschrift deiner Firma in einer Zeile | Muster Bau GmbH, Hauptstr. 1, 10115 Berlin |
| `{Firma.Telefon}` | Telefonnummer deiner Firma | 030 123456 |
| `{Firma.EMail}` | E-Mail-Adresse deiner Firma | info@musterbau.de |
| `{Firma.Web}` | Internetseite deiner Firma | www.musterbau.de |
| `{Firma.UStId}` | Umsatzsteuer-Identifikationsnummer deiner Firma | DE123456789 |
| `{Firma.Steuernummer}` | Steuernummer deiner Firma | 12/345/67890 |
| `{Firma.Register}` | Registergericht und Handelsregisternummer | Amtsgericht Berlin HRB 12345 |
| `{Firma.Geschaeftsfuehrer}` | Geschäftsführer bzw. Inhaber | Max Muster |
| `{Firma.Bank}` | Name deiner Bank | Berliner Sparkasse |
| `{Firma.IBAN}` | IBAN deines Geschäftskontos | DE02 1005 0000 0123 4567 89 |
| `{Firma.BIC}` | BIC deines Geschäftskontos | BELADEBEXXX |

#### Kunde

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Kunde.Nummer}` | Kundennummer | K-1001 |
| `{Kunde.Firma}` | Firmenname des Kunden (leer bei Privatkunden) | Kunde AG |
| `{Kunde.Anrede}` | Anrede: Frau oder Herr | Frau |
| `{Kunde.AnredeFoermlich}` | Fertige Briefanrede, z. B. „Sehr geehrte Frau Dr. Müller“, sonst „Sehr geehrte Damen und Herren“ | Sehr geehrte Frau Dr. Müller |
| `{Kunde.Titel}` | Titel, z. B. Dr. | Dr. |
| `{Kunde.Vorname}` | Vorname des Kunden bzw. Ansprechpartners | Anna |
| `{Kunde.Nachname}` | Nachname des Kunden bzw. Ansprechpartners | Müller |
| `{Kunde.Name}` | Vor- und Nachname | Anna Müller |
| `{Kunde.FirmaOderName}` | Firmenname, sonst Vor- und Nachname | Kunde AG |
| `{Kunde.EMail}` | E-Mail-Adresse des Kunden | anna@kunde.de |
| `{Kunde.Telefon}` | Telefonnummer des Kunden | 040 987654 |
| `{Kunde.UStId}` | USt-IdNr. des Kunden | DE987654321 |
| `{Kunde.LeitwegId}` | Leitweg-ID (nur bei Behörden) | 991-12345-67 |

#### Adressen

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Adresse.Rechnung}` | Komplette Rechnungsadresse (mehrzeilig) | Kunde AG / Weg 2 / 20095 Hamburg |
| `{Adresse.Rechnung.Strasse}` | Straße der Rechnungsadresse | Weg 2 |
| `{Adresse.Rechnung.PLZ}` | PLZ der Rechnungsadresse | 20095 |
| `{Adresse.Rechnung.Ort}` | Ort der Rechnungsadresse | Hamburg |
| `{Adresse.Rechnung.Land}` | Land der Rechnungsadresse (Kürzel) | DE |
| `{Adresse.Lieferung}` (auch `{Adresse.Baustelle}`) | Komplette Liefer- bzw. Baustellenadresse (mehrzeilig) | Baustelle Neubau / Gartenweg 5 / 20095 Hamburg |
| `{Adresse.Lieferung.Strasse}` | Straße der Liefer-/Baustellenadresse | Gartenweg 5 |
| `{Adresse.Lieferung.PLZ}` | PLZ der Liefer-/Baustellenadresse | 20095 |
| `{Adresse.Lieferung.Ort}` | Ort der Liefer-/Baustellenadresse | Hamburg |
| `{Adresse.Lieferung.Land}` | Land der Lieferadresse (Kürzel), sonst der Rechnungsadresse | DE |
| `{Adresse.Lieferung.Name}` | Name in der Lieferadresse, sonst Kundenname | Anna Müller |

#### Beleg

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Beleg.Art}` | Art des Belegs, z. B. Rechnung oder Angebot | Rechnung |
| `{Beleg.Nummer}` (auch `{Rechnung.Nummer}`, `{Angebot.Nummer}`, `{Gutschrift.Nummer}`) | Nummer des Belegs | RE-2026-00042 |
| `{Beleg.Datum}` (auch `{Rechnung.Datum}`, `{Angebot.Datum}`) | Belegdatum (Rechnungs- bzw. Angebotsdatum) | 29.11.2026 |
| `{Beleg.LeistungVon}` | Leistungsdatum bzw. Beginn des Leistungszeitraums | 20.11.2026 |
| `{Beleg.LeistungBis}` | Ende des Leistungszeitraums | 27.11.2026 |
| `{Beleg.Leistungszeitraum}` | Leistungsdatum oder Zeitraum „20.11.2026 – 27.11.2026“ | 20.11.2026 – 27.11.2026 |
| `{Beleg.Bezug}` (auch `{Beleg.Bauvorhaben}`) | Bezug bzw. Bauvorhaben | Neubau EFH Gartenweg 5 |
| `{Beleg.Angebotsnummer}` | Nummer des zugehörigen Angebots | AN-2026-0007 |
| `{Beleg.Auftragsnummer}` | Nummer der zugehörigen Auftragsbestätigung | AB-2026-0005 |
| `{Beleg.Bezugsnummer}` | Nummer der ursprünglichen Rechnung (bei Storno/Gutschrift) | RE-2026-00041 |
| `{Beleg.GueltigBis}` (auch `{Angebot.GueltigBis}`) | Angebot gültig bis | 13.12.2026 |
| `{Beleg.Bearbeiter}` | Wer den Beleg bearbeitet hat | Max Muster |

#### Bestellung

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Bestellung.Nummer}` | Shopify-Bestellnummer (ohne #) | 1001 |
| `{Bestellung.Datum}` | Datum der Bestellung | 30.11.2026 |
| `{Bestellung.Shop}` | Shop, aus dem die Bestellung kommt | falcon-merch.myshopify.com |
| `{Bestellung.Zahlart}` | Zahlart der Bestellung, z. B. PayPal | PayPal |
| `{Bestellung.Tags}` | Tags der Bestellung, mit Komma getrennt | Merch, VIP |
| `{Bestellung.Artikel}` | Gekaufte Artikel mit Menge, z. B. „2 × Ticket Konzert“ (ohne Versand) | 2 × Ticket Konzert, 1 × Hotel |
| `{Bestellung.ArtikelMitPreis}` | Gekaufte Artikel mit Menge und Preis in einer Zeile | 2 × Ticket Konzert (49,90 €), 1 × Hotel (120,00 €) |
| `{Bestellung.ArtikelMitPreisZeilen}` | Gekaufte Artikel mit Menge und Preis, jeder in einer eigenen Zeile | 2 × Ticket Konzert – 49,90 € |
| `{Bestellung.ArtikelSku}` | Gekaufte Artikel nur mit Artikelnummer und Menge | 2 × TK-01, 1 × HO-02 |
| `{Bestellung.ArtikelAnzahl}` | Anzahl der Positionen der Bestellung (ohne Versand) | 2 |
| `{Bestellung.Versandkosten}` | Versandkosten der Bestellung (brutto) | 4,90 € |
| `{Bestellung.Zahldatum}` | Datum, an dem die Bestellung bezahlt wurde | 30.11.2026 |
| `{Bestellung.Versanddatum}` | Datum des Versands (sobald versendet) | 01.12.2026 |
| `{Bestellung.Sendungsnummer}` | Sendungsnummer(n) des Versands | 00340434161234567890 |
| `{Bestellung.TrackingLink}` | Link(s) zur Sendungsverfolgung | https://… |
| `{Bestellung.Versanddienstleister}` | Versanddienstleister, z. B. DHL | DHL |
| `{Bestellung.Notiz}` | Notiz zur Bestellung aus Shopify | Bitte als Geschenk verpacken |
| `{Bestellung.Id}` | Interne Shopify-ID der Bestellung | 5550123456789 |
| `{Bestellung.Plattform}` | Verkaufsplattform, z. B. Shopify | Shopify |
| `{Bestellung.Land}` | Versandland der Bestellung (Kürzel) | DE |

#### Beträge

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Betrag.Netto}` (auch `{Rechnung.Netto}`) | Nettobetrag (nach Rabatt) | 968,74 € |
| `{Betrag.Steuer}` (auch `{Rechnung.Steuer}`) | Umsatzsteuer gesamt | 180,46 € |
| `{Betrag.Brutto}` (auch `{Rechnung.Brutto}`, `{Rechnung.Betrag}`) | Gesamtbetrag (brutto) | 1.149,20 € |
| `{Betrag.Rabatt}` | Rabatt auf den ganzen Beleg | 96,88 € |
| `{Betrag.Bezahlt}` | Bereits gezahlt | 500,00 € |
| `{Betrag.Offen}` | Noch offener Betrag | 649,20 € |
| `{Betrag.Lohnanteil35a}` | Lohnkostenanteil inkl. USt nach § 35a EStG (für Privatkunden) | 523,60 € |

#### Zahlung

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Zahlung.Art}` | Zahlart, z. B. Überweisung | Überweisung |
| `{Zahlung.ZielTage}` | Zahlungsziel in Tagen | 14 |
| `{Zahlung.Faellig}` | Fälligkeitsdatum | 13.12.2026 |
| `{Zahlung.SkontoProzent}` | Skonto in Prozent | 2 |
| `{Zahlung.SkontoBetrag}` | Skontobetrag in Euro | 22,98 € |
| `{Zahlung.SkontoBis}` | Skonto gilt bis | 06.12.2026 |
| `{Zahlung.IBAN}` | IBAN, auf die gezahlt werden soll | DE02 1005 0000 0123 4567 89 |
| `{Zahlung.Verwendungszweck}` | Verwendungszweck für die Überweisung (Belegnummer) | RE-2026-00042 |
| `{Zahlung.Link}` | Zahlungslink (falls eingerichtet) | https://… |

#### Positionen

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Pos.Nr}` | Positionsnummer | 1 |
| `{Pos.ArtikelNr}` | Artikelnummer | FL-30 |
| `{Pos.Bezeichnung}` | Bezeichnung der Position | Fliesen 30×60 |
| `{Pos.Langtext}` | Langtext der Position | Feinsteinzeug, anthrazit |
| `{Pos.Menge}` | Menge | 12,5 |
| `{Pos.Einheit}` | Einheit, z. B. Std. oder m² | m² |
| `{Pos.Einzelpreis}` | Einzelpreis (netto) | 39,90 € |
| `{Pos.Rabatt}` | Rabatt der Position in Prozent | 5 |
| `{Pos.Steuersatz}` | Steuersatz in Prozent | 19 |
| `{Pos.Gesamt}` | Gesamtpreis der Position (netto) | 498,75 € |

#### Mahnung

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Mahnung.Stufe}` | Mahnstufe (0 = Zahlungserinnerung, 1 = 1. Mahnung, 2 = 2. Mahnung) | 1 |
| `{Mahnung.Bezeichnung}` | Name der Stufe, z. B. „1. Mahnung“ | 1. Mahnung |
| `{Mahnung.Frist}` | Neue Zahlungsfrist dieser Mahnung | 16.12.2026 |
| `{Mahnung.Zinsen}` | Verzugszinsen (falls eingeschaltet) | 3,40 € |
| `{Mahnung.Summe}` | Gesamtforderung: offener Betrag plus Gebühren und Zinsen | 1.125,51 € |
| `{Mahnung.Gebuehr}` | Mahngebühr | 5,00 € |
| `{Mahnung.UrspruenglichFaellig}` | Ursprüngliches Fälligkeitsdatum | 13.12.2026 |
| `{Mahnung.TageUeberfaellig}` | Wie viele Tage die Zahlung überfällig ist | 12 |

#### Datum

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Heute}` | Heutiges Datum (auch mit Versatz, z. B. {Heute+14T}) | 29.11.2026 |

#### Links

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Link.AngebotAnnehmen}` | Link, über den der Kunde das Angebot annimmt | https://… |
| `{Link.RechnungHerunterladen}` | Link zum Herunterladen der Rechnung | https://… |

#### Bedingungen

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{Rabatt}` | Wahr, wenn ein Rabatt gewährt wird | ja |
| `{Skonto}` | Wahr, wenn Skonto angeboten wird | ja |
| `{Abschlag}` | Wahr, wenn Abschläge abgezogen werden | nein |
| `{Kleinunternehmer}` | Wahr, wenn du Kleinunternehmer (§ 19 UStG) bist | nein |
| `{ReverseCharge}` | Wahr bei Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG) | nein |
| `{Innergemeinschaftlich}` | Wahr bei innergemeinschaftlicher Lieferung | nein |
| `{Privatkunde}` | Wahr bei Privatkunden | nein |
| `{Firmenkunde}` | Wahr bei Firmenkunden und Behörden | ja |
| `{Lieferadresse.Abweichend}` | Wahr, wenn die Liefer-/Baustellenadresse von der Rechnungsadresse abweicht | ja |

#### Nummernkreis

| Platzhalter | Bedeutung | Beispiel |
|---|---|---|
| `{JJJJ}` | Jahr vierstellig (nur im Nummernkreis) | 2026 |
| `{JJ}` | Jahr zweistellig (nur im Nummernkreis) | 26 |
| `{MM}` | Monat zweistellig (nur im Nummernkreis) | 11 |
| `{TT}` | Tag zweistellig (nur im Nummernkreis) | 29 |
| `{Zähler}` (auch `{Zaehler}`) | Fortlaufender Zähler; {Zähler:5} füllt auf 5 Stellen mit Nullen auf (nur im Nummernkreis) | 00042 |

## 6 · Online-Shop verbinden (Shopify, WooCommerce, Shopware)

- **Shopify (ein Klick):** Stammdaten → Shop-Domain eingeben → „Mit Shopify verbinden" → im Browser bestätigen. Kein Token nötig.
- **WooCommerce / Shopware:** Stammdaten → „Shop-System für den Bestell-Import" → Plattform wählen, Shop-URL + Lese-Zugangsdaten eintragen.

Nur Lese-Rechte nötig; Zugangsdaten bleiben verschlüsselt auf dem Gerät.

## 7 · Rückbuchungen & Stornos im Blick

Bereich **Rückbuchungen**: offene Chargebacks mit Status/Frist + Kennzahlen (offen/gewonnen/verloren/Gewinnquote) und Jahres-Verlauf. Bereich **Stornos**: abgeglichener Überblick. Nächtlich automatisch, „Jetzt abgleichen" sofort.

## 7b · Belege per E-Mail (Bestellbestätigungen & Einkäufe)

Du bekommst eine persönliche Weiterleitungs-Adresse (Stammdaten → „Belege per E-Mail"). Leitest du eine Bestellbestätigung oder Einkaufs-Mail dorthin weiter, wird sie **revisionssicher** archiviert (Original unverändert, Zeitstempel, Prüfsumme) und – wenn aktiviert – automatisch an deinen Steuerberater weitergeleitet. Du trägst nur die Ziel-E-Mail ein.

### Belege an DATEV schicken (über dein eigenes Postfach)

Ich möchte, dass Belege direkt in **DATEV Unternehmen online** landen → so geht's:

1. **Postfach verbinden** (nur in der installierten App): Stammdaten → „Belege & Buchhaltung" → „Dein Absender-Postfach". E-Mail-Adresse und Passwort eingeben (z. B. buchhaltung@deine-firma.de) und **„Postfach verbinden"** klicken. Den Mailserver findet die App selbst – wie ein Mailprogramm. Das Passwort bleibt nur auf diesem Gerät.
   - Gmail, Outlook.com, iCloud: statt des normalen Passworts ein **App-Passwort** nehmen.
   - Klappt das automatische Verbinden nicht, auf **„Server selbst eintragen"** klicken (z. B. smtp.ionos.de, Port 465).
2. **In DATEV freigeben (einmalig):** In DATEV Unternehmen online unter *Belege → Einstellungen → Upload Mail* deine Adresse als Absender hinzufügen. DATEV schickt eine Bestätigungsmail **in dein normales Postfach** – den Link darin anklicken.
3. **DATEV-Adresse eintragen:** Die DATEV-Zieladresse für *Rechnungseingang* (endet auf `@uploadmail.datev.de`) in iou.fm ins Feld „DATEV-Upload-Adresse" kopieren und **speichern**.
4. Fertig. Ab jetzt gehen Belege von **deiner** Adresse an Steuerberater **und** DATEV: beim Senden aus dem Rechnungen-Tab, aus dem Archiv und nach dem SEPA-Lauf. Ist „Eingehende Belege" angehakt, schickt die App neu eingegangene Belege automatisch an DATEV, solange sie geöffnet ist.

**Test:** Mit **„Test-Mail an mich"** prüfst du, ob das Postfach sendet. **„Trennen"** löst die Verbindung wieder.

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

Im **Archiv** liegt die Historie aller SEPA-Dateien (filterbar) – Export als DATEV-Buchungsstapel oder CSV (Umlaut-sicher). Optional: automatischer Monatsversand der Stornos-/Erstattungs-CSV per E-Mail (Stammdaten). Diese CSV enthält zu jedem Vorgang auch die **Zahlungsmethode**, mit der der Kunde ursprünglich bezahlt hat (z. B. PayPal, Kreditkarte, Klarna), die **Erstattungsart** (Voll / Teilbetrag / Fester Betrag) und den **internen Kommentar** – also den Grund, den du bei der Erstattung eingetragen hast. So sieht der Steuerberater auf einen Blick, ob es ein Teil- oder Vollbetrag war und warum zurückgezahlt wurde.

Der automatische Versand läuft **immer am Monatsende um 23:59** – unabhängig davon, ob die App gerade offen ist. Lag im Monat mindestens eine ausgeführte Bestellung vor, hängt die Mail zusätzlich das **Versand-Archiv** des Monats als zweite CSV an. Einen einzelnen Monat kannst du in den Stammdaten (Belege & Buchhaltung → Monat wählen → „Monat jetzt senden") auch manuell nachschicken.

**Eigener Bereich „Versand-Archiv":** In der Seitenleiste unter „Shop" findest du **Versand-Archiv** (auf dem Handy unter „Mehr"). Dort stehen alle in Shopify **ausgeführten (versendeten)** Bestellungen – je mit **Kunde, Bestellnummer, Betrag, Zahlungsmethode, Veranstaltung, Veranstaltungsdatum und Ausführungsdatum** (wann die Bestellung versendet/ausgeführt wurde). Er füllt sich automatisch beim Abgleich. Du kannst nach **Zeitraum (Monat), Zahlungsmethode und Kategorie** filtern, nach **Ausführungsdatum, Veranstaltungsdatum oder Betrag** sortieren und im Suchfeld nach Bestellnummer, Kunde oder Veranstaltung suchen – unten siehst du jeweils **Anzahl und Summe** der gefilterten Bestellungen. Über **„Als CSV exportieren"** lädst du genau die gefilterte Liste (Umlaut-sicher) in „Downloads".

## 9 · Direkt an die Bank senden (EBICS, Bank-Tarif)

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

- **Mitarbeiter:** Stammdaten → „Benutzer & Zugänge". Inklusiv-Mitarbeiter je Tarif: **Basis 2 · Pro 3 · Bank 5**.
- **Tarif:** 7 Tage kostenlos testen, danach Tarif wählen (Basis/Pro/Bank), Zahlung per SEPA-Lastschrift. Mehr Plätze als **3er-Pakete** dazubuchbar. Verwalten/kündigen über „Abo verwalten".

## 12 · Sicherheit

- Ende-zu-Ende verschlüsselt – nur mit deinem Passwort lesbar.
- Gehälter bleiben lokal – nie synchronisiert.
- Doppelzahlungs-Warnung, Vier-Augen-Prinzip, IBAN-Prüfung mit BIC-Ableitung.

## 13 · Häufige Fragen

- **Bestimmte Bank nötig?** Nein – jede SEPA-fähige Bank. Direktversand braucht EBICS (Bank-Tarif).
- **App startet am Mac nicht?** Erststart per Rechtsklick → „Öffnen".
- **Updates?** Automatisch: Ist beim Anmelden eine neue Version da, installiert sie sich selbst (kurzer Lade-Hinweis), danach Neustart – einfach wieder per Touch ID anmelden. Schon eingeloggt? Dann erscheint oben der Button „Jetzt aktualisieren".
- **Sieht der Steuerberater alles?** Nein, nur die gesendete CSV.
- **Mehrere Personen gleichzeitig?** Ja – außer Gehälter (bleiben lokal). Änderungen werden automatisch mit der Cloud abgeglichen; du musst nichts anklicken. Falls eine Änderung wegen eines kurzen Netz-Aussetzers nicht durchging, erscheint oben rechts **„⟳ Nicht synchronisiert"** – die App versucht es automatisch erneut, du kannst aber auch draufklicken, um es sofort zu wiederholen. Erst wenn der Hinweis weg ist, sehen die anderen Geräte deinen Stand.
- **Passwort vergessen?** Nicht wiederherstellbar – sicher aufbewahren.

---

*Bereitgestellt mit iou.fm · entwickelt von fork and merge UG*
