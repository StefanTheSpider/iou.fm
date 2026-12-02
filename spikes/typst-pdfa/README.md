# Machbarkeitstest: Typst → PDF/A-3b mit E-Rechnung (Entscheidung E5)

Ergebnis vom 29.11.2026 (Typst 0.15.1, gebaut und ausgeführt unter Linux):

| Prüfpunkt | Ergebnis |
|---|---|
| Typst als Rust-Bibliothek (wie später im Tauri-Command) | ✓ läuft, ~120 KB PDF für 2 Seiten |
| PDF/A-3b-Kennung im XMP (`pdfaid:part=3`, `conformance=B`), OutputIntent, Schriften eingebettet | ✓ |
| E-Rechnungs-XML eingebettet als `factur-x.xml`, `AFRelationship=Alternative`, `/AF` am Katalog | ✓ |
| Positionstabelle über Seitengrenzen, Zebra-Zeilen, Seitenzahl „Seite x von y“ | ✓ |
| Briefpapier als **PDF** im PDF/A-Modus | ✗ Typst 0.15: „embedding PDFs is currently not supported in this export mode“ |
| Briefpapier als Bild (beim Upload mit 300 dpi gerastert) | ✓ siehe `vorschau-seite1.png` |
| Factur-X-XMP-Erweiterung (`fx:DocumentType`, `fx:ConformanceLevel` …) | ✗ kann Typst nicht schreiben → kleiner Nachbearbeitungsschritt nötig (Metadata-Stream ersetzen, z. B. mit `lopdf`) |
| veraPDF-Prüfung | offen – veraPDF war in meiner Umgebung nicht verfügbar; bitte lokal laufen lassen (siehe unten) |

**Folgerung:** Typst bleibt die Empfehlung. Zwei Zusatzbausteine: (1) Briefpapier-PDF beim Upload in der App mit pdf.js zu PNG (300 dpi) rastern, (2) nach dem Export die Factur-X-XMP-Erweiterung in den Metadata-Stream schreiben.

## Selbst ausführen (Mac)
```
cd spikes/typst-pdfa
cargo run --release -- rechnung.pdf pfad/zu/factur-x.xml
# veraPDF (https://verapdf.org) installieren, dann:
verapdf --flavour 3b rechnung.pdf
```
Der Test ist bewusst ein eigenes Cargo-Projekt und ändert `src-tauri` nicht.
