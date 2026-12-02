use kreislauf_pdf::*;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let data = std::fs::read_to_string(&a[1]).unwrap();
    let xml = a.get(3).map(|p| std::fs::read_to_string(p).unwrap());
    let b = Beleg { data_json: data, xml, zeit: Some((2026, 11, 29, 12, 0, 0)), ..Default::default() };
    let t = std::time::Instant::now();
    let pdf = render_pdf(&b).unwrap_or_else(|e| panic!("{e}"));
    std::fs::write(&a[2], &pdf).unwrap();
    let (_, n) = render_png(&b, 0, 20.0).unwrap();
    for i in 0..n { let (png, _) = render_png(&b, i, 90.0).unwrap(); std::fs::write(format!("{}.{}.png", a[2], i + 1), png).unwrap(); }
    println!("OK {} Seiten, {} Bytes, {:?}", n, pdf.len(), t.elapsed());
}
