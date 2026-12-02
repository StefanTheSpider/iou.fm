//! Belegversand über das **eigene Postfach** des Kunden (SMTP).
//!
//! Warum: DATEV Unternehmen online (Upload Mail) prüft den *Umschlag-Absender*
//! (Envelope-From / Return-Path). Versanddienste wie Resend/Amazon SES schreiben diesen
//! immer auf eine eigene Bounce-Adresse um → DATEV lehnt ab („sender address not authorized").
//! Sendet die App dagegen direkt über das Postfach des Kunden, ist der Umschlag-Absender
//! seine echte Adresse – genau die, die er in DATEV freigegeben hat.
//!
//! Der Kunde gibt nur **E-Mail-Adresse + Passwort** ein. Den Server finden wir selbst
//! (bekannte Anbieter → Thunderbird-Autoconfig → MX-Eintrag → Raten), wie ein Mailprogramm.

mod erkennen;

pub use erkennen::{kandidaten, Kandidat};

use lettre::message::{header::ContentType, Attachment, Mailbox, MultiPart, SinglePart};
use lettre::transport::smtp::authentication::{Credentials, Mechanism};
use lettre::transport::smtp::client::{Tls, TlsParameters};
use lettre::{Message, SmtpTransport, Transport};
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Verschlüsselung der SMTP-Verbindung.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sicherheit {
    /// Direkt verschlüsselt (meist Port 465).
    Ssl,
    /// Erst unverschlüsselt, dann STARTTLS (meist Port 587). STARTTLS ist Pflicht.
    Starttls,
    /// Unverschlüsselt – NUR für lokale Tests (wird bei echten Hosts abgelehnt).
    Keine,
}

/// Fertig eingerichtetes Postfach (wird lokal im Tresor gespeichert, nie im Hub).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Konto {
    pub email: String,
    pub passwort: String,
    pub host: String,
    pub port: u16,
    pub sicherheit: Sicherheit,
    /// Anmeldename, falls abweichend von der E-Mail-Adresse.
    #[serde(default)]
    pub benutzer: Option<String>,
    /// Anzeigename im Absender (z. B. Firmenname).
    #[serde(default)]
    pub name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Anhang {
    pub dateiname: String,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Nachricht {
    pub an: Vec<String>,
    pub betreff: String,
    pub text: String,
    #[serde(default)]
    pub anhaenge: Vec<Anhang>,
}

/// Fehlerarten, damit die App passende Hinweise zeigen kann.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "art", content = "text", rename_all = "snake_case")]
pub enum Fehler {
    /// Server erreicht, aber Anmeldung abgelehnt → Passwort / App-Passwort.
    Anmeldung(String),
    /// Server nicht erreichbar / TLS-Problem → nächster Kandidat.
    Verbindung(String),
    /// Server hat die Mail abgelehnt (Empfänger, Größe, …).
    Versand(String),
    /// Eingaben ungültig.
    Eingabe(String),
}

impl std::fmt::Display for Fehler {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Fehler::Anmeldung(t) | Fehler::Verbindung(t) | Fehler::Versand(t) | Fehler::Eingabe(t) => f.write_str(t),
        }
    }
}

const TIMEOUT: Duration = Duration::from_secs(15);

fn ist_lokal(host: &str) -> bool {
    matches!(host, "127.0.0.1" | "localhost" | "::1")
}

fn transport(k: &Konto) -> Result<SmtpTransport, Fehler> {
    let user = k.benutzer.clone().filter(|s| !s.trim().is_empty()).unwrap_or_else(|| k.email.clone());
    let creds = Credentials::new(user, k.passwort.clone());
    let tls = || TlsParameters::new(k.host.clone()).map_err(|e| Fehler::Verbindung(format!("TLS-Fehler: {e}")));
    let b = match k.sicherheit {
        Sicherheit::Ssl => SmtpTransport::builder_dangerous(&k.host).port(k.port).tls(Tls::Wrapper(tls()?)),
        Sicherheit::Starttls => SmtpTransport::builder_dangerous(&k.host).port(k.port).tls(Tls::Required(tls()?)),
        Sicherheit::Keine => {
            if !ist_lokal(&k.host) {
                return Err(Fehler::Eingabe("Unverschlüsselter Versand ist nicht erlaubt.".into()));
            }
            SmtpTransport::builder_dangerous(&k.host).port(k.port).tls(Tls::None)
        }
    };
    Ok(b.credentials(creds)
        .authentication(vec![Mechanism::Plain, Mechanism::Login])
        .timeout(Some(TIMEOUT))
        .build())
}

fn einordnen(e: lettre::transport::smtp::Error, beim_senden: bool) -> Fehler {
    let s = e.to_string();
    let code = e.status().map(|c| c.to_string()).unwrap_or_default();
    // 535/534/530 = Anmeldung abgelehnt bzw. App-Passwort nötig.
    if code.starts_with("535") || code.starts_with("534") || code.starts_with("530") || code.starts_with("454")
        || s.to_lowercase().contains("authentication") || s.contains("No compatible authentication")
    {
        return Fehler::Anmeldung(format!(
            "Anmeldung abgelehnt. Bitte E-Mail-Adresse und Passwort prüfen. Bei Gmail, Outlook und iCloud ist ein App-Passwort nötig. ({s})"
        ));
    }
    if e.is_permanent() || e.is_transient() || beim_senden && e.status().is_some() {
        return Fehler::Versand(format!("Der Mailserver hat die E-Mail abgelehnt: {s}"));
    }
    Fehler::Verbindung(format!("Mailserver nicht erreichbar: {s}"))
}

/// Verbindung + Anmeldung prüfen (ohne etwas zu senden).
pub fn testen(k: &Konto) -> Result<(), Fehler> {
    let t = transport(k)?;
    // lettre meldet sich beim Verbindungsaufbau an (credentials gesetzt) → falsches Passwort landet im Err-Zweig.
    match t.test_connection() {
        Ok(true) => Ok(()),
        Ok(false) => Err(Fehler::Verbindung("Mailserver antwortet nicht.".into())),
        Err(e) => Err(einordnen(e, false)),
    }
}

/// Aus E-Mail + Passwort ein funktionierendes Konto ermitteln: Kandidaten der Reihe nach
/// durchprobieren. Abgelehnte Anmeldung beendet die Suche (Passwort falsch ≠ Server falsch).
pub fn verbinden(email: &str, passwort: &str, name: Option<String>) -> Result<Konto, Fehler> {
    let email = email.trim();
    if !gueltige_adresse(email) {
        return Err(Fehler::Eingabe("Bitte eine vollständige E-Mail-Adresse eingeben.".into()));
    }
    if passwort.is_empty() {
        return Err(Fehler::Eingabe("Bitte das Passwort des Postfachs eingeben.".into()));
    }
    let liste = kandidaten(email);
    let mut letzter = Fehler::Verbindung("Kein passender Mailserver gefunden.".into());
    for c in liste {
        let k = Konto {
            email: email.to_string(), passwort: passwort.to_string(), host: c.host.clone(), port: c.port,
            sicherheit: c.sicherheit, benutzer: c.benutzer.clone(), name: name.clone(),
        };
        match testen(&k) {
            Ok(()) => return Ok(k),
            Err(f @ Fehler::Anmeldung(_)) => return Err(f),
            Err(f) => letzter = f,
        }
    }
    Err(match letzter {
        Fehler::Verbindung(t) => Fehler::Verbindung(format!(
            "Der Postausgangsserver für {email} wurde nicht gefunden. Bitte die Servereinstellungen unter „Erweitert“ eintragen. ({t})"
        )),
        f => f,
    })
}

pub fn gueltige_adresse(s: &str) -> bool {
    let s = s.trim();
    let mut it = s.split('@');
    match (it.next(), it.next(), it.next()) {
        (Some(l), Some(d), None) => !l.is_empty() && d.contains('.') && !s.chars().any(|c| c.is_whitespace() || c == '<' || c == '>' || c == ','),
        _ => false,
    }
}

/// Mail bauen. Der Umschlag-Absender ergibt sich aus `From` = Postfach-Adresse.
pub fn baue(k: &Konto, n: &Nachricht) -> Result<Message, Fehler> {
    if n.an.is_empty() {
        return Err(Fehler::Eingabe("Kein Empfänger angegeben.".into()));
    }
    let from: Mailbox = match k.name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(name) => format!("{} <{}>", name.replace(['<', '>', '"', '\r', '\n'], ""), k.email),
        None => k.email.clone(),
    }
    .parse()
    .map_err(|e| Fehler::Eingabe(format!("Absenderadresse ungültig: {e}")))?;
    let mut b = Message::builder().from(from).subject(n.betreff.replace(['\r', '\n'], " "));
    for a in &n.an {
        if !gueltige_adresse(a) {
            return Err(Fehler::Eingabe(format!("Empfängeradresse ungültig: {a}")));
        }
        b = b.to(a.trim().parse().map_err(|e| Fehler::Eingabe(format!("Empfängeradresse ungültig: {a} ({e})")))?);
    }
    let mut mp = MultiPart::mixed().singlepart(SinglePart::plain(n.text.clone()));
    for a in &n.anhaenge {
        let ct = if a.dateiname.to_lowercase().ends_with(".pdf") {
            "application/pdf"
        } else if a.dateiname.to_lowercase().ends_with(".xml") {
            "application/xml"
        } else {
            "application/octet-stream"
        };
        mp = mp.singlepart(Attachment::new(a.dateiname.clone()).body(a.bytes.clone(), ContentType::parse(ct).unwrap()));
    }
    b.multipart(mp).map_err(|e| Fehler::Eingabe(format!("E-Mail konnte nicht erstellt werden: {e}")))
}

/// Eine Mail über das eigene Postfach senden. Gibt die Server-Antwort zurück.
pub fn senden(k: &Konto, n: &Nachricht) -> Result<String, Fehler> {
    let msg = baue(k, n)?;
    let t = transport(k)?;
    t.send(&msg).map(|r| r.message().collect::<Vec<_>>().join(" ")).map_err(|e| einordnen(e, true))
}
