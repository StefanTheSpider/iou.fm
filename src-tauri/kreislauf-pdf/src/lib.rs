//! iou.fm – Beleg-PDF mit Typst.
//!
//! * `render_pdf` erzeugt aus Vorlage + Daten (JSON) ein PDF. Mit E-Rechnungs-XML wird es
//!   PDF/A-3b, das XML hängt als `factur-x.xml` (AFRelationship Alternative) an, und die
//!   Factur-X-XMP-Erweiterung wird nachträglich in die Metadaten geschrieben.
//! * `render_png` liefert eine Seitenvorschau für den Designer.
//!
//! Die Funktionen sind ohne Tauri nutzbar (Tests, CLI); `src-tauri` ruft sie in Commands auf.
use std::sync::OnceLock;

use typst::foundations::{Bytes, Dict, IntoValue};
use typst::text::Font;
use typst_as_lib::TypstEngine;
use typst_layout::PagedDocument;
use typst_pdf::{PdfOptions, PdfStandard, PdfStandards};

pub mod xmp;

/// Eingebaute Belegvorlage.
pub static BELEG_TEMPLATE: &str = include_str!("../templates/beleg.typ");

/// Bilder und Daten für einen Beleg.
#[derive(Default, Clone)]
pub struct Beleg {
    /// Typst-Quelltext; leer = eingebaute Vorlage.
    pub template: Option<String>,
    /// Belegdaten als JSON (fertig formatierte Texte, Layout).
    pub data_json: String,
    /// E-Rechnungs-XML (CII für ZUGFeRD). Gesetzt -> PDF/A-3b mit Anhang.
    pub xml: Option<String>,
    /// Factur-X-Profil für die XMP-Metadaten, z. B. "EN 16931" oder "XRECHNUNG".
    pub profil: Option<String>,
    pub logo: Option<Vec<u8>>,
    /// Briefpapier Seite 1 und Folgeseiten als PNG/JPEG (PDF-Briefpapier rastert die App vorher).
    pub briefpapier: Option<Vec<u8>>,
    pub briefpapier_folge: Option<Vec<u8>>,
    pub qr: Option<Vec<u8>>,
    /// Zusätzliche Schriften (TTF/OTF), z. B. die Hausschrift der Firma.
    pub schriften: Vec<Vec<u8>>,
    /// Zeitstempel für die PDF-Metadaten (UTC): Jahr, Monat, Tag, Stunde, Minute, Sekunde.
    pub zeit: Option<(i32, u8, u8, u8, u8, u8)>,
}

/// Eingebaute Schriften (immer da, deterministisch).
fn eingebaut() -> &'static Vec<Font> {
    static F: OnceLock<Vec<Font>> = OnceLock::new();
    F.get_or_init(|| typst_kit::fonts::embedded().map(|(f, _)| f).collect())
}

/// Systemschriften: nur das Verzeichnis (Pfad + Familie); geladen wird erst bei Bedarf.
fn system() -> &'static Vec<(typst_kit::fonts::FontPath, String)> {
    static S: OnceLock<Vec<(typst_kit::fonts::FontPath, String)>> = OnceLock::new();
    S.get_or_init(|| typst_kit::fonts::system().map(|(p, i)| (p, i.family.clone())).collect())
}

/// Namen aller verfügbaren Schriftfamilien (für die Auswahl im Designer).
pub fn schriftfamilien() -> Vec<String> {
    let mut v: Vec<String> = eingebaut().iter().map(|f| f.info().family.clone())
        .chain(system().iter().map(|(_, f)| f.clone())).collect();
    v.sort();
    v.dedup();
    v
}

/// Schriften für einen Beleg: eingebaut + die gewünschte Systemfamilie + eigene Schriften.
fn schriften_fuer(b: &Beleg) -> Vec<Font> {
    let mut fonts = eingebaut().clone();
    let gewuenscht: Vec<String> = serde_json::from_str::<serde_json::Value>(&b.data_json).ok()
        .and_then(|v| v.pointer("/layout/schrift").and_then(|s| s.as_str()).map(|s| s.to_lowercase()))
        .into_iter().chain(["helvetica neue", "helvetica", "arial"].map(String::from)).collect();
    for (pfad, fam) in system() {
        if gewuenscht.iter().any(|g| fam.to_lowercase() == *g) {
            if let Ok(data) = std::fs::read(&pfad.path) {
                if let Some(f) = Font::new(Bytes::new(data), pfad.index) { fonts.push(f); }
            }
        }
    }
    for bytes in &b.schriften { fonts.extend(Font::iter(Bytes::new(bytes.clone()))); }
    fonts
}

/// QR-Code als SVG für data.girocode (EPC069-12 verlangt Fehlerkorrektur M).
pub fn girocode_svg(data_json: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(data_json).ok()?;
    let inhalt = v.get("girocode")?.as_str()?;
    if inhalt.is_empty() { return None; }
    let code = qrcode::QrCode::with_error_correction_level(inhalt.as_bytes(), qrcode::EcLevel::M).ok()?;
    Some(code.render::<qrcode::render::svg::Color>().quiet_zone(true).min_dimensions(200, 200).build())
}

fn compile(b: &Beleg) -> Result<PagedDocument, String> {
    let fonts = schriften_fuer(b);
    let mut src = b.template.clone().filter(|t| !t.trim().is_empty()).unwrap_or_else(|| BELEG_TEMPLATE.to_string());
    if b.xml.is_some() {
        // Anhang unabhängig von der Vorlage (auch eigene Vorlagen bekommen das XML).
        src.push_str("\n#pdf.attach(\"factur-x.xml\", bytes(sys.inputs.xml), relationship: \"alternative\", mime-type: \"text/xml\", description: \"Factur-X/ZUGFeRD-Rechnung\")\n");
    }
    let mut inputs = Dict::new();
    inputs.insert("data".into(), b.data_json.clone().into_value());
    if let Some(x) = &b.xml { inputs.insert("xml".into(), x.clone().into_value()); }
    for (k, v) in [("logo", &b.logo), ("briefpapier", &b.briefpapier), ("briefpapierFolge", &b.briefpapier_folge), ("qr", &b.qr)] {
        if let Some(bytes) = v { inputs.insert(k.into(), Bytes::new(bytes.clone()).into_value()); }
    }
    // GiroCode: Inhalt kommt als Text in data.girocode, das Bild entsteht hier (gleich in App und Hub).
    if b.qr.is_none() {
        if let Some(svg) = girocode_svg(&b.data_json) { inputs.insert("qr".into(), Bytes::new(svg.into_bytes()).into_value()); }
    }
    let engine = TypstEngine::builder().main_file(src).fonts(fonts).build();
    let res = engine.compile_with_input(inputs);
    res.output.map_err(|e| format!("Vorlage konnte nicht gesetzt werden: {e}"))
}

/// PDF erzeugen. Mit `xml` als PDF/A-3b inkl. eingebettetem XML und Factur-X-Metadaten.
pub fn render_pdf(b: &Beleg) -> Result<Vec<u8>, String> {
    let doc = compile(b)?;
    let mut options = PdfOptions::default();
    if let Some((y, mo, d, h, mi, s)) = b.zeit {
        let dt = typst::foundations::Datetime::from_ymd_hms(y, mo, d, h, mi, s).ok_or("Ungültiger Zeitstempel")?;
        options.timestamp = Some(typst_pdf::Timestamp::new_utc(dt));
    }
    if b.xml.is_some() {
        options.standards = PdfStandards::new(&[PdfStandard::A_3b]).map_err(|e| format!("{e:?}"))?;
        if options.timestamp.is_none() { return Err("PDF/A braucht einen Zeitstempel".into()); }
    }
    let pdf = typst_pdf::pdf(&doc, &options).map_err(|e| format!("PDF-Export fehlgeschlagen: {e:?}"))?;
    match &b.xml {
        Some(_) => xmp::add_facturx(&pdf, b.profil.as_deref().unwrap_or("EN 16931"), "factur-x.xml"),
        None => Ok(pdf),
    }
}

/// Vorschau einer Seite als PNG (Seite ab 0) und Seitenzahl.
pub fn render_png(b: &Beleg, seite: usize, dpi: f32) -> Result<(Vec<u8>, usize), String> {
    let mut b = b.clone();
    b.xml = None; // Vorschau braucht keinen Anhang
    let doc = compile(&b)?;
    let n = doc.pages().len();
    let page = doc.pages().get(seite.min(n.saturating_sub(1))).ok_or("Keine Seite")?;
    let pix = typst_render::render(page, &typst_render::RenderOptions { pixel_per_pt: ((dpi / 72.0) as f64).into(), ..Default::default() });
    Ok((pix.encode_png().map_err(|e| e.to_string())?, n))
}
