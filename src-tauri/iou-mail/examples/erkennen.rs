// cargo run --example erkennen -- adresse@domain.de
fn main() {
    let a = std::env::args().nth(1).expect("E-Mail-Adresse angeben");
    for c in iou_mail::kandidaten(&a) { println!("{:<28} {:>4} {:?} {:?} ({})", c.host, c.port, c.sicherheit, c.benutzer, c.quelle); }
}
