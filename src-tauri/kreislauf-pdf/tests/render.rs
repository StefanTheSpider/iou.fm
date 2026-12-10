// Prüft die Beleg-PDF-Erzeugung ohne Tauri: cargo test (im Ordner src-tauri/kreislauf-pdf).
use kreislauf_pdf::*;

fn beispiel() -> Beleg {
    Beleg {
        data_json: include_str!("../examples/rechnung.json").to_string(),
        zeit: Some((2026, 11, 29, 12, 0, 0)),
        ..Default::default()
    }
}

fn enthaelt(h: &[u8], n: &str) -> bool { h.windows(n.len()).any(|w| w == n.as_bytes()) }

#[test]
fn normales_pdf_ohne_anhang() {
    let pdf = render_pdf(&beispiel()).unwrap();
    assert!(pdf.starts_with(b"%PDF-"));
    assert!(!enthaelt(&pdf, "factur-x.xml"));
}

#[test]
fn zugferd_pdfa3_mit_xml_und_facturx_xmp() {
    let mut b = beispiel();
    b.xml = Some("<rsm:CrossIndustryInvoice xmlns:rsm=\"urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100\"/>".into());
    let pdf = render_pdf(&b).unwrap();
    assert!(enthaelt(&pdf, "<pdfaid:part>3</pdfaid:part>"));
    assert!(enthaelt(&pdf, "/AFRelationship/Alternative"));
    assert!(enthaelt(&pdf, "(factur-x.xml)"));
    assert!(enthaelt(&pdf, "<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>"));
    assert!(enthaelt(&pdf, "<pdfaSchema:prefix>fx</pdfaSchema:prefix>"));
    // deterministisch: gleicher Input, gleiche Bytes (wichtig für Hash-Kette)
    assert_eq!(pdf, render_pdf(&b).unwrap());
}

#[test]
fn vorschau_png() {
    let (png, seiten) = render_png(&beispiel(), 0, 30.0).unwrap();
    assert!(png.starts_with(&[0x89, b'P', b'N', b'G']));
    assert!(seiten >= 2);
}

#[test]
fn kaputtes_json_gibt_fehler_statt_absturz() {
    let mut b = beispiel();
    b.data_json = "{kein json".into();
    assert!(render_pdf(&b).is_err());
}

#[test]
fn girocode_als_svg() {
    let svg = kreislauf_pdf::girocode_svg(r#"{"girocode":"BCD\n002\n1\nSCT\n\nX\nDE95200400000343865202\nEUR1.00\n\n\nR1"}"#).expect("SVG");
    assert!(svg.contains("<svg"));
    assert!(kreislauf_pdf::girocode_svg(r#"{"titel":"x"}"#).is_none());
}
