//! Echter SMTP-Dialog gegen einen lokalen Fake-Server: prüft, dass der UMSCHLAG-Absender
//! (MAIL FROM) exakt die Postfach-Adresse ist – genau das verlangt DATEV Upload Mail.
use iou_mail::{senden, testen, Anhang, Fehler, Konto, Nachricht, Sicherheit};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};
use std::thread;

#[derive(Default, Debug)]
struct Log { mail_from: Vec<String>, rcpt: Vec<String>, data: String, auth_ok: bool }

const B64_OK: &str = "AGJ1Y2hoYWx0dW5nQGZpcm1hLmRlAGdlaGVpbQ=="; // \0buchhaltung@firma.de\0geheim

fn fake_server() -> (u16, Arc<Mutex<Log>>) {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = l.local_addr().unwrap().port();
    let log = Arc::new(Mutex::new(Log::default()));
    let lg = log.clone();
    thread::spawn(move || {
        for s in l.incoming() {
            let Ok(mut s) = s else { continue };
            let lg = lg.clone();
            thread::spawn(move || {
                let mut r = BufReader::new(s.try_clone().unwrap());
                let _ = s.write_all(b"220 fake ESMTP\r\n");
                let mut line = String::new();
                let mut in_data = false;
                loop {
                    line.clear();
                    if r.read_line(&mut line).unwrap_or(0) == 0 { break; }
                    if in_data {
                        if line == ".\r\n" { in_data = false; let _ = s.write_all(b"250 2.0.0 queued as X1\r\n"); }
                        else { lg.lock().unwrap().data.push_str(&line); }
                        continue;
                    }
                    let u = line.to_uppercase();
                    let reply: String = if u.starts_with("EHLO") { "250-fake\r\n250 AUTH PLAIN LOGIN\r\n".into() }
                    else if u.starts_with("AUTH PLAIN") {
                        let ok = line.trim().ends_with(B64_OK);
                        lg.lock().unwrap().auth_ok = ok;
                        if ok { "235 2.7.0 ok\r\n".into() } else { "535 5.7.8 Authentication credentials invalid\r\n".into() }
                    }
                    else if u.starts_with("MAIL FROM") { lg.lock().unwrap().mail_from.push(line.trim().to_string()); "250 ok\r\n".into() }
                    else if u.starts_with("RCPT TO") { lg.lock().unwrap().rcpt.push(line.trim().to_string()); "250 ok\r\n".into() }
                    else if u.starts_with("DATA") { in_data = true; "354 go\r\n".into() }
                    else if u.starts_with("QUIT") { let _ = s.write_all(b"221 bye\r\n"); break; }
                    else if u.starts_with("NOOP") || u.starts_with("RSET") { "250 ok\r\n".into() }
                    else { "502 ?\r\n".into() };
                    let _ = s.write_all(reply.as_bytes());
                }
            });
        }
    });
    (port, log)
}

fn konto(port: u16, pw: &str) -> Konto {
    Konto { email: "buchhaltung@firma.de".into(), passwort: pw.into(), host: "127.0.0.1".into(), port,
        sicherheit: Sicherheit::Keine, benutzer: None, name: Some("Firma GmbH".into()) }
}

#[test]
fn umschlag_absender_ist_postfach_adresse() {
    let (port, log) = fake_server();
    let n = Nachricht {
        an: vec!["abc123@uploadmail.datev.de".into()],
        betreff: "Beleg RE-1".into(), text: "Beleg anbei".into(),
        anhaenge: vec![Anhang { dateiname: "RE-1.pdf".into(), bytes: b"%PDF-1.7 test".to_vec() }],
    };
    let antwort = senden(&konto(port, "geheim"), &n).expect("senden");
    assert!(antwort.contains("queued"), "{antwort}");
    let l = log.lock().unwrap();
    assert!(l.auth_ok);
    assert_eq!(l.mail_from[0], "MAIL FROM:<buchhaltung@firma.de>", "Envelope-From = Postfach");
    assert_eq!(l.rcpt[0], "RCPT TO:<abc123@uploadmail.datev.de>");
    assert!(l.data.contains("From: \"Firma GmbH\" <buchhaltung@firma.de>") || l.data.contains("From: Firma GmbH <buchhaltung@firma.de>"), "{}", l.data);
    assert!(l.data.contains("RE-1.pdf") && l.data.contains("application/pdf"));
}

#[test]
fn falsches_passwort_ist_anmeldefehler() {
    let (port, _) = fake_server();
    match testen(&konto(port, "falsch")) {
        Err(Fehler::Anmeldung(t)) => assert!(t.contains("App-Passwort")),
        other => panic!("erwartet Anmeldung-Fehler, bekam {other:?}"),
    }
    assert!(testen(&konto(port, "geheim")).is_ok());
}

#[test]
fn unverschluesselt_nur_lokal() {
    let mut k = konto(25, "x");
    k.host = "smtp.example.org".into();
    assert!(matches!(testen(&k), Err(Fehler::Eingabe(_))));
}

#[test]
fn nicht_erreichbar_ist_verbindungsfehler() {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = l.local_addr().unwrap().port();
    drop(l);
    assert!(matches!(testen(&konto(port, "geheim")), Err(Fehler::Verbindung(_))));
}
