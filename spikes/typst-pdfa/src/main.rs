//! Spike: Typst als Bibliothek -> PDF/A-3b mit eingebettetem XML + Briefpapier.
//! Aufruf: cargo run --release -- <ausgabe.pdf> [factur-x.xml]
use std::{env, fs};
use typst::foundations::{Bytes, Dict, IntoValue};
use typst_as_lib::TypstEngine;
use typst_pdf::{PdfOptions, PdfStandard, PdfStandards};

static TEMPLATE: &str = include_str!("../templates/rechnung.typ");
static LETTERHEAD_TEMPLATE: &str = include_str!("../templates/briefpapier.typ");

fn fonts() -> Vec<typst::text::Font> {
    typst_kit::fonts::embedded().map(|(f, _)| f).collect()
}

fn pdf(doc: &typst_layout::PagedDocument, standards: &[PdfStandard]) -> Vec<u8> {
    let now = typst::foundations::Datetime::from_ymd_hms(2026, 11, 29, 12, 0, 0).unwrap();
    let options = PdfOptions { standards: PdfStandards::new(standards).expect("Standard"), timestamp: Some(typst_pdf::Timestamp::new_utc(now)), ..Default::default() };
    typst_pdf::pdf(doc, &options).unwrap_or_else(|e| panic!("PDF-Export fehlgeschlagen: {e:?}"))
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let out = args.get(1).cloned().unwrap_or_else(|| "rechnung.pdf".into());
    let xml = args.get(2).map(|p| fs::read_to_string(p).expect("XML lesen")).unwrap_or_else(|| "<rsm:CrossIndustryInvoice/>".into());

    // 1) Briefpapier-PDF erzeugen (simuliert den Kunden-Upload).
    let lh = TypstEngine::builder().main_file(LETTERHEAD_TEMPLATE).fonts(fonts()).build();
    let lh_doc = lh.compile().output.expect("Briefpapier kompilieren");
    // Typst 0.15 kann im PDF/A-Modus keine PDFs einbetten -> Briefpapier wird beim Upload
    // gerastert (hier mit typst-render, in der App per pdf.js mit 300 dpi) und als PNG eingebunden.
    let _letterhead_pdf = pdf(&lh_doc, &[]);
    let pix = typst_render::render(&lh_doc.pages()[0], &typst_render::RenderOptions { pixel_per_pt: (300.0 / 72.0).into(), ..Default::default() });
    let letterhead = pix.encode_png().expect("PNG");

    // 2) Rechnung mit 40 Positionen (erzwingt Folgeseiten), Briefpapier und XML.
    let positionen: Vec<serde_json::Value> = (1..=40).map(|i| serde_json::json!({
        "bez": format!("Position {i} – Fliesen & Material <Test>"), "menge": "2 Std.", "preis": "55,00 €", "gesamt": "110,00 €"
    })).collect();
    let data = serde_json::json!({
        "firma": "Muster Bau GmbH", "adresse": "Hauptstr. 1, 10115 Berlin", "kunde": "Kunde AG\nWeg 2\n20095 Hamburg",
        "nummer": "RE-2026-00042", "datum": "29.11.2026", "leistung": "20.11.–27.11.2026",
        "anschreiben": "Sehr geehrte Damen und Herren, wir berechnen Ihnen:", "positionen": positionen,
        "netto": "4.400,00 €", "steuer": "836,00 €", "brutto": "5.236,00 €", "briefpapier": true, "primary": "#1f4e79"
    });
    let mut inputs = Dict::new();
    inputs.insert("data".into(), data.to_string().into_value());
    inputs.insert("xml".into(), xml.into_value());

    let engine = TypstEngine::builder()
        .main_file(TEMPLATE)
        .with_static_file_resolver([("briefpapier.png", Bytes::new(letterhead))])
        .fonts(fonts())
        .build();
    let res = engine.compile_with_input(inputs);
    for w in &res.warnings { eprintln!("Warnung: {:?}", w.message); }
    let doc = res.output.unwrap_or_else(|e| panic!("Kompilieren fehlgeschlagen: {e:?}"));
    let bytes = pdf(&doc, &[PdfStandard::A_3b]);
    fs::write(&out, &bytes).expect("schreiben");
    println!("OK {} Seiten, {} Bytes -> {out}", doc.pages().len(), bytes.len());
}
