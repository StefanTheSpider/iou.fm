# KoSIT-Prüfdienst (Entscheidung E6)

Eigener kleiner Railway-Service, der ausgehende E-Rechnungen vor dem Versand mit dem
**offiziellen KoSIT-Validator** (Schematron für EN 16931 + XRechnung) prüft.

- Speichert nichts, loggt keine Inhalte (Daemon-Modus ohne Ausgabeverzeichnis, ohne Web-Oberfläche).
- Nur im privaten Railway-Netz erreichbar. Der Hub (`server/kreislauf.mjs`) reicht die Prüfung
  über `POST /api/tenants/:id/einvoice/validate` durch; dafür im Hub die Variable
  `KOSIT_URL=http://<service>.railway.internal:8080` setzen.
- Der Hub sieht das Rechnungs-XML dabei kurz im Arbeitsspeicher (nicht gespeichert). Das steht
  so in der Verfahrensdokumentation.
- In der App: Beleg festschreiben → Karte „E-Rechnung“ → **Offiziell prüfen (KoSIT)**.

## Stand der Versionen (geprüft 29.11.2026)
| Teil | Version |
|---|---|
| Validator | v1.6.3 (`validator-1.6.3.zip`; Jar ohne eingebaute Bibliotheken, Start über `-cp … de.kosit.validationtool.cmd.CommandLineApplication`) |
| XRechnung-Konfiguration | v2026-08-31 (`xrechnung-3.0.2-validator-configuration-2026-08-31.zip`, CEN-Schematron 1.3.16) |

Ergebnis mit Belegen aus iou.fm: XRechnung CII, XRechnung UBL und ZUGFeRD EN 16931 →
Schema ✓, Schematron ✓, „ACCEPTABLE“. Eine ungültige IBAN meldet der Validator als Hinweis BR-DE-19.

## Lokal testen (ohne Railway)
```
mkdir -p /tmp/kosit && cd /tmp/kosit
curl -fsSLO https://github.com/itplr-kosit/validator/releases/download/v1.6.3/validator-1.6.3.zip
curl -fsSLO https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/v2026-08-31/xrechnung-3.0.2-validator-configuration-2026-08-31.zip
unzip -q validator-1.6.3.zip -d v && unzip -q xrechnung-3.0.2-validator-configuration-2026-08-31.zip -d c
java -cp "v/validator-1.6.3.jar:v/libs/*" de.kosit.validationtool.cmd.CommandLineApplication -s c/scenarios.xml -r c -D -G -H 127.0.0.1 -P 8080
# zweites Terminal, im Projektordner:
KOSIT_URL=http://127.0.0.1:8080 node server/test/kosit-live.test.mjs
```

## Einrichten auf Railway (einmalig, durch dich)
1. In Railway einen neuen Service aus diesem Ordner anlegen (Root Directory `validator`).
2. Keine öffentliche Domain vergeben. Im Hub `KOSIT_URL` setzen.
3. Bei neuen KoSIT-Versionen die `ARG`-Zeilen im `Dockerfile` anpassen (Links stehen dort).
