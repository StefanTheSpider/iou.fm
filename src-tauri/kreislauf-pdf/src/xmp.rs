//! Factur-X/ZUGFeRD-Metadaten nachrüsten.
//!
//! Typst schreibt PDF/A-3b-konforme XMP-Metadaten, kennt aber das Factur-X-Schema nicht.
//! ZUGFeRD 2.x verlangt im XMP `fx:DocumentType`, `fx:DocumentFileName`, `fx:Version`,
//! `fx:ConformanceLevel` und dazu die PDF/A-Erweiterungsschema-Beschreibung.
//! Wir hängen ein inkrementelles Update an (in PDF/A erlaubt): ein neues, unkomprimiertes
//! Metadata-Objekt mit derselben Objektnummer + Querverweis + Trailer mit /Prev.
use lopdf::{Document, Object};

const FX_NS: &str = "urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#";

fn prop(name: &str, desc: &str) -> String {
    format!("<rdf:li rdf:parseType=\"Resource\"><pdfaProperty:name>{name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>{desc}</pdfaProperty:description></rdf:li>")
}

/// Schema-Beschreibung (ein Eintrag für die pdfaExtension:schemas-Liste).
fn fx_schema_li() -> String {
    format!(
        "<rdf:li rdf:parseType=\"Resource\"><pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>{FX_NS}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>{}{}{}{}</rdf:Seq></pdfaSchema:property></rdf:li>",
        prop("DocumentFileName", "The name of the embedded XML document"),
        prop("DocumentType", "The type of the hybrid document in capital letters, e.g. INVOICE or ORDER"),
        prop("Version", "The actual version of the standard applying to the embedded XML document"),
        prop("ConformanceLevel", "The conformance level of the embedded XML document"),
    )
}

fn fx_werte(profil: &str, dateiname: &str) -> String {
    format!("<rdf:Description rdf:about=\"\" xmlns:fx=\"{FX_NS}\"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>{dateiname}</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>{profil}</fx:ConformanceLevel></rdf:Description>\n")
}

/// XMP-Text um Factur-X ergänzen. Hat das XMP schon eine Erweiterungsliste (Typst schreibt
/// eine für xmpMM/pdf), kommt unser Schema in dieselbe Liste – eine zweite
/// pdfaExtension:schemas-Eigenschaft wäre ungültig.
pub fn xmp_ergaenzen(xmp: &str, profil: &str, dateiname: &str) -> Result<String, String> {
    if xmp.contains(FX_NS) { return Ok(xmp.to_string()); }
    let mut x = xmp.to_string();
    const BAG: &str = "<pdfaExtension:schemas><rdf:Bag>";
    if let Some(i) = x.find(BAG) {
        x.insert_str(i + BAG.len(), &fx_schema_li());
    } else {
        let pos = x.rfind("</rdf:RDF>").ok_or("XMP ohne rdf:RDF")?;
        x.insert_str(pos, &format!("<rdf:Description rdf:about=\"\" xmlns:pdfaExtension=\"http://www.aiim.org/pdfa/ns/extension/\" xmlns:pdfaSchema=\"http://www.aiim.org/pdfa/ns/schema#\" xmlns:pdfaProperty=\"http://www.aiim.org/pdfa/ns/property#\"><pdfaExtension:schemas><rdf:Bag>{}</rdf:Bag></pdfaExtension:schemas></rdf:Description>\n", fx_schema_li()));
    }
    let pos = x.rfind("</rdf:RDF>").ok_or("XMP ohne rdf:RDF")?;
    x.insert_str(pos, &fx_werte(&esc(profil), &esc(dateiname)));
    Ok(x)
}

fn esc(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }

fn obj_to_pdf(o: &Object) -> String {
    match o {
        Object::Reference((n, g)) => format!("{n} {g} R"),
        Object::Integer(i) => i.to_string(),
        Object::Array(a) => format!("[{}]", a.iter().map(obj_to_pdf).collect::<Vec<_>>().join(" ")),
        Object::String(b, _) => format!("<{}>", b.iter().map(|x| format!("{x:02X}")).collect::<String>()),
        Object::Name(n) => format!("/{}", String::from_utf8_lossy(n)),
        _ => "null".into(),
    }
}

/// Fügt die Factur-X-XMP-Erweiterung ein. `profil`: "EN 16931", "XRECHNUNG", "EXTENDED" …
pub fn add_facturx(pdf: &[u8], profil: &str, dateiname: &str) -> Result<Vec<u8>, String> {
    let doc = Document::load_mem(pdf).map_err(|e| format!("PDF lesen: {e}"))?;
    let root_ref = doc.trailer.get(b"Root").and_then(|o| o.as_reference()).map_err(|_| "Kein /Root")?;
    let catalog = doc.get_dictionary(root_ref).map_err(|e| e.to_string())?;
    let meta_ref = catalog.get(b"Metadata").and_then(|o| o.as_reference()).map_err(|_| "Kein XMP im PDF (ist es PDF/A?)")?;
    let stream = doc.get_object(meta_ref).and_then(|o| o.as_stream()).map_err(|e| e.to_string())?;
    let xmp_bytes = stream.get_plain_content().map_err(|e| format!("XMP lesen: {e}"))?;
    let xmp = String::from_utf8(xmp_bytes).map_err(|_| "XMP ist kein UTF-8")?;
    if xmp.contains(FX_NS) { return Ok(pdf.to_vec()); }
    let neu = xmp_ergaenzen(&xmp, profil, dateiname)?;

    // Vorherigen Querverweis finden.
    let tail = &pdf[pdf.len().saturating_sub(64)..];
    let tail = String::from_utf8_lossy(tail);
    let prev: usize = tail.rsplit("startxref").next().and_then(|t| t.split_whitespace().next()).and_then(|n| n.parse().ok()).ok_or("startxref nicht gefunden")?;
    let size = doc.trailer.get(b"Size").and_then(|o| o.as_i64()).map_err(|_| "Kein /Size")?;

    let mut out = pdf.to_vec();
    if out.last() != Some(&b'\n') { out.push(b'\n'); }
    let offset = out.len();
    out.extend_from_slice(format!("{} {} obj\n<< /Type /Metadata /Subtype /XML /Length {} >>\nstream\n", meta_ref.0, meta_ref.1, neu.len()).as_bytes());
    out.extend_from_slice(neu.as_bytes());
    out.extend_from_slice(b"\nendstream\nendobj\n");
    let xref = out.len();
    let mut trailer = format!("/Size {size} /Root {} /Prev {prev}", obj_to_pdf(&Object::Reference(root_ref)));
    for k in [b"Info".as_slice(), b"ID".as_slice()] {
        if let Ok(v) = doc.trailer.get(k) { trailer.push_str(&format!(" /{} {}", String::from_utf8_lossy(k), obj_to_pdf(v))); }
    }
    out.extend_from_slice(format!(
        "xref\n0 1\n0000000000 65535 f \n{} 1\n{:010} {:05} n \ntrailer\n<< {trailer} >>\nstartxref\n{xref}\n%%EOF\n",
        meta_ref.0, offset, meta_ref.1
    ).as_bytes());
    Ok(out)
}
