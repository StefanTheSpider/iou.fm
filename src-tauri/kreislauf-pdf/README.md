# kreislauf-pdf

Beleg-PDF (Angebot, Rechnung, Mahnung …) mit Typst. Ohne Tauri-Abhängigkeit, damit es sich
schnell und auf jedem System testen lässt. Die Tauri-Befehle `pdf_render`, `pdf_preview`
und `pdf_fonts` stehen in `src-tauri/src/lib.rs`.

- `render_pdf`: PDF; mit E-Rechnungs-XML als PDF/A-3b mit `factur-x.xml` (AFRelationship
  Alternative) und Factur-X-XMP-Erweiterung (inkrementelles Update, `src/xmp.rs`).
- `render_png`: Seitenvorschau für den Designer.
- Vorlage `templates/beleg.typ`: DIN 5008 Form B, 6 Stile, Briefpapier als PNG.

Tests: `cd src-tauri/kreislauf-pdf && cargo test`
Beispiel: `cargo run --example demo -- examples/rechnung.json /tmp/r.pdf [factur-x.xml]`
PDF/A-Prüfung: veraPDF 1.28 (`--flavour 3b`) → PASS (29.11.2026).
