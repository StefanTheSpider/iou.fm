# Verfahrensdokumentation – Belegerfassung per E-Mail (Vorlage)

> Vorlage zum Ausfüllen. Die Verfahrensdokumentation ist der organisatorische Teil, der eine
> GoBD-konforme, steuerlich anerkannte Belegablage absichert. Anpassen an dein Unternehmen.

## 1. Unternehmen
- Firma / Anschrift: __________________________
- Verantwortlich (Belegwesen): __________________________
- Eingesetzte Software: **iou.fm** (fork and merge UG)

## 2. Zweck
Eingehende Belege (z. B. Bestellbestätigungen, Einkaufsrechnungen) werden per E-Mail-Weiterleitung
erfasst, unveränderbar archiviert und – sofern aktiviert – an den Steuerberater bzw. DATEV
(Unternehmen online) übergeben.

## 3. Ablauf (Soll-Prozess)
1. Eingangsbeleg per E-Mail wird an die persönliche iou.fm-Adresse `belege-…@…` weitergeleitet.
2. Empfang über den Inbound-Dienst; Übergabe an iou.fm.
3. iou.fm legt die **Original-Mail unverändert** ab und berechnet eine Prüfsumme (SHA-256).
4. Erfassungszeitpunkt (Zeitstempel) wird protokolliert.
5. Optional: automatische Weiterleitung der Belege an Steuerberater/DATEV.

## 4. Unveränderbarkeit & Vollständigkeit (GoBD)
- Ablage **write-once**: einmal gespeicherte Belege werden nicht verändert oder gelöscht.
- Jeder Beleg trägt **SHA-256-Prüfsumme** + **Empfangszeitstempel**.
- Lückenlose Erfassung aller eingehenden Belege (laufende Sammlung im Archiv).

## 4b. Ausgangsrechnungen (Modul „Angebote & Rechnungen")
- **Nummernvergabe:** Belegnummern werden erst beim Festschreiben vergeben, zentral vom Hub, fortlaufend und lückenlos je Nummernkreis. Jede Vergabe wird mit Zeitpunkt und Beleg-Referenz protokolliert. Entwürfe haben keine Nummer.
- **Festschreibung:** Ein festgeschriebener Beleg ist unveränderbar. Inhalt und Summen werden eingefroren, nur Status, Zahlungen und Mahnungen werden ergänzt. Bei Konflikten zwischen Geräten gilt der zuerst festgeschriebene Stand. Festgeschriebene Belege können nicht gelöscht werden.
- **Korrektur:** ausschließlich durch Stornorechnung (eigene Nummer, Bezug auf das Original) und neue Rechnung.
- **E-Rechnung:** Das ausgegebene XML (XRechnung / ZUGFeRD EN 16931) ist das steuerlich maßgebliche Original und wird unverändert aufbewahrt (Ablage: __________________________).
- **Dateninhalt beim Hub:** Belegdaten liegen Ende-zu-Ende-verschlüsselt im Hub. Nur für die optionale Prüfung mit dem KoSIT-Validator wird das XML kurz unverschlüsselt an den Prüfdienst übertragen und dort nicht gespeichert.
- **Automatik (optional, nur nach ausdrücklicher Zustimmung):** Ist die Automatik eingeschaltet, erstellt und versendet der Hub Rechnungen, Gutschriften, Stornorechnungen und Mahnungen nach den vom Unternehmen festgelegten Wenn-Dann-Regeln, auch wenn die App geschlossen ist. Dafür liegt auf dem Hub eine serverseitig lesbare, verschlüsselte Kopie von Firmendaten, Gestaltung (inkl. fester PDF-Anhänge), Nummernkreisen, E-Mail-Vorlagen, Regeln, Kundenadressen, Postfach-Zugang sowie bei Mahn-Regeln der offenen Rechnungen mit offenem Betrag und Fälligkeit. Bankdaten, Löhne und Eingangsbelege sind nicht enthalten. Ausschalten löscht die Kopie sofort.
- **Nachvollziehbarkeit der Automatik:** Jeder ausgeführte Regelschritt wird mit Regel, Bestellung bzw. Rechnung und Zeitpunkt protokolliert und läuft pro Vorgang höchstens einmal. Vom Hub erstellte Belege und Mahnungen werden beim nächsten Öffnen der App in den Belegbestand übernommen und dort wie von Hand erstellte Belege festgeschrieben. Mahnungen werden nur versendet, wenn der Zahlungsstand höchstens 3 Tage alt ist und die Bestellung in Shopify nicht als bezahlt gilt.
- **Zahlungsabgleich:** Kontoauszüge (camt) werden eingelesen. Automatische und manuelle Zuordnungen werden mit Benutzer und Zeitpunkt gespeichert. Eine manuelle Zuordnung hat Vorrang vor einer automatischen.

## 5. Aufbewahrung
- Aufbewahrungsfrist: **10 Jahre** (Rechnungen/Buchungsbelege, § 147 AO).
- Speicherort: __________________________ (Hub-Volume / Backup-Konzept beschreiben).

## 6. Zugriff & Berechtigungen
- Zugriff auf das Beleg-Archiv: nur Admin-Rollen in iou.fm.
- Authentifizierung: Benutzer + Passwort (E2E), optional Touch ID / Windows Hello.

## 7. Änderungen an diesem Verfahren
| Datum | Änderung | Verantwortlich |
|------|----------|----------------|
|      |          |                |

*Hinweis: Diese Vorlage ersetzt keine steuerliche Beratung. Final mit dem Steuerberater abstimmen.*
