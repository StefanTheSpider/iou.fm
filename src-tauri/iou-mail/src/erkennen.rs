//! Postausgangsserver aus der E-Mail-Adresse ermitteln – so wie Thunderbird/Apple Mail:
//! 1. bekannte Anbieter (Domain)  2. Thunderbird-ISPDB  3. Autoconfig des Anbieters
//! 4. MX-Eintrag (eigene Domain bei IONOS, Strato, Google, Microsoft …)  5. Raten.
//! Ergebnis ist eine geordnete Liste; `verbinden` probiert sie der Reihe nach durch.

use crate::Sicherheit;
use serde::Serialize;
use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Kandidat {
    pub host: String,
    pub port: u16,
    pub sicherheit: Sicherheit,
    pub benutzer: Option<String>,
    /// Woher der Vorschlag stammt (für Diagnose).
    pub quelle: String,
}

fn k(host: &str, port: u16, s: Sicherheit, quelle: &str) -> Kandidat {
    Kandidat { host: host.to_string(), port, sicherheit: s, benutzer: None, quelle: quelle.to_string() }
}

// Gemeinsame Tabelle (auch vom Hub/Node gelesen): ../anbieter.json
const ANBIETER: &str = include_str!("../anbieter.json");

fn tabelle() -> &'static serde_json::Value {
    static T: std::sync::OnceLock<serde_json::Value> = std::sync::OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ANBIETER).expect("anbieter.json ungültig"))
}

fn liste(v: &serde_json::Value, quelle: &str, mx_host: &str) -> Vec<Kandidat> {
    v.as_array().map(|a| a.iter().filter_map(|e| {
        let host = e[0].as_str()?;
        let host = if host == "$MX" { mx_host } else { host };
        let s = match e[2].as_str()? { "ssl" => Sicherheit::Ssl, "starttls" => Sicherheit::Starttls, _ => return None };
        Some(k(host, e[1].as_u64()? as u16, s, quelle))
    }).collect()).unwrap_or_default()
}

/// Bekannte Anbieter anhand der Domain der Adresse.
pub fn bekannt_domain(domain: &str) -> Vec<Kandidat> {
    let d = domain.to_lowercase();
    for (keys, v) in tabelle()["domains"].as_object().into_iter().flatten() {
        if keys.split('|').any(|x| x == d) {
            return liste(v, "anbieter", "");
        }
    }
    vec![]
}

/// Eigene Domain: Anbieter am MX-Eintrag erkennen.
pub fn bekannt_mx(mx: &str) -> Vec<Kandidat> {
    let m = mx.trim_end_matches('.').to_lowercase();
    for e in tabelle()["mx"].as_array().into_iter().flatten() {
        let Some(keys) = e[0].as_str() else { continue };
        if keys.split('|').any(|x| if x.starts_with('.') { m.ends_with(x) } else { m == x }) {
            return liste(&e[1], "mx", &m);
        }
    }
    vec![]
}

/// `<outgoingServer type="smtp">`-Blöcke aus einer Thunderbird-Autoconfig-XML lesen.
pub fn parse_autoconfig(xml: &str, email: &str, quelle: &str) -> Vec<Kandidat> {
    let local = email.split('@').next().unwrap_or("");
    let domain = email.split('@').nth(1).unwrap_or("");
    let ersetzen = |s: &str| s.replace("%EMAILADDRESS%", email).replace("%EMAILLOCALPART%", local).replace("%EMAILDOMAIN%", domain);
    let feld = |block: &str, tag: &str| -> Option<String> {
        let a = block.find(&format!("<{tag}>"))? + tag.len() + 2;
        let e = block[a..].find(&format!("</{tag}>"))? + a;
        Some(block[a..e].trim().to_string())
    };
    let mut out = vec![];
    let mut rest = xml;
    while let Some(start) = rest.find("<outgoingServer") {
        let after = &rest[start..];
        let Some(end) = after.find("</outgoingServer>") else { break };
        let block = &after[..end];
        rest = &after[end..];
        if !block[..block.find('>').unwrap_or(0)].contains("smtp") {
            continue;
        }
        let (Some(host), Some(port)) = (feld(block, "hostname"), feld(block, "port").and_then(|p| p.parse::<u16>().ok())) else { continue };
        let sicherheit = match feld(block, "socketType").unwrap_or_default().to_uppercase().as_str() {
            "SSL" | "TLS" => Sicherheit::Ssl,
            "STARTTLS" => Sicherheit::Starttls,
            _ => continue, // unverschlüsselt nie
        };
        let host = ersetzen(&host);
        if host.is_empty() || host.contains('%') {
            continue;
        }
        let benutzer = feld(block, "username").map(|u| ersetzen(&u)).filter(|u| u != email && !u.is_empty() && !u.contains('%'));
        out.push(Kandidat { host, port, sicherheit, benutzer, quelle: quelle.to_string() });
    }
    out
}

fn http() -> ureq::Agent {
    ureq::AgentBuilder::new().timeout(Duration::from_secs(6)).user_agent("iou.fm-mail-setup").build()
}

fn hole(url: &str) -> Option<String> {
    let r = http().get(url).call().ok()?;
    if r.status() != 200 {
        return None;
    }
    r.into_string().ok().filter(|s| s.contains("<clientConfig") || s.contains("outgoingServer"))
}

/// MX-Einträge per DNS-over-HTTPS (kein System-Resolver nötig, funktioniert überall gleich).
pub fn mx(domain: &str) -> Vec<String> {
    let url = format!("https://dns.google/resolve?name={domain}&type=MX");
    let Ok(r) = http().get(&url).call() else { return vec![] };
    let Ok(v) = r.into_json::<serde_json::Value>() else { return vec![] };
    let mut l: Vec<(u32, String)> = v["Answer"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter(|x| x["type"].as_u64() == Some(15))
                .filter_map(|x| {
                    let d = x["data"].as_str()?;
                    let mut p = d.split_whitespace();
                    let prio = p.next()?.parse().ok()?;
                    Some((prio, p.next()?.trim_end_matches('.').to_lowercase()))
                })
                .collect()
        })
        .unwrap_or_default();
    l.sort();
    l.into_iter().map(|(_, h)| h).collect()
}

/// Registrierbare Domain grob bestimmen (mx01.kundenserver.de → kundenserver.de).
fn basis(host: &str) -> String {
    let t: Vec<&str> = host.split('.').collect();
    if t.len() >= 3 && matches!(t[t.len() - 2], "co" | "com" | "org" | "net") && t[t.len() - 1].len() == 2 {
        t[t.len() - 3..].join(".")
    } else if t.len() >= 2 {
        t[t.len() - 2..].join(".")
    } else {
        host.to_string()
    }
}

/// Alle Kandidaten (ohne Duplikate) in sinnvoller Reihenfolge.
pub fn kandidaten(email: &str) -> Vec<Kandidat> {
    let domain = email.rsplit('@').next().unwrap_or("").trim().to_lowercase();
    let mut out: Vec<Kandidat> = vec![];
    let add = |v: Vec<Kandidat>, out: &mut Vec<Kandidat>| {
        for c in v {
            if !out.iter().any(|o| o.host == c.host && o.port == c.port) {
                out.push(c);
            }
        }
    };
    add(bekannt_domain(&domain), &mut out);
    if !out.is_empty() {
        return out;
    }
    // Thunderbird-ISPDB + Autoconfig des Anbieters.
    for (url, q) in [
        (format!("https://autoconfig.thunderbird.net/v1.1/{domain}"), "ispdb"),
        (format!("https://autoconfig.{domain}/mail/config-v1.1.xml?emailaddress={email}"), "autoconfig"),
        (format!("https://{domain}/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress={email}"), "autoconfig"),
    ] {
        if let Some(x) = hole(&url) {
            add(parse_autoconfig(&x, email, q), &mut out);
            if !out.is_empty() {
                break;
            }
        }
    }
    // MX: eigene Domain bei einem bekannten Hoster.
    let mxs = mx(&domain);
    if let Some(first) = mxs.first() {
        let v = bekannt_mx(first);
        if !v.is_empty() {
            // MX-Treffer ist verlässlicher als geratene Autoconfig → nach vorn.
            let mut neu = v;
            add(std::mem::take(&mut out), &mut neu);
            out = neu;
        } else if out.is_empty() {
            if let Some(x) = hole(&format!("https://autoconfig.thunderbird.net/v1.1/{}", basis(first))) {
                add(parse_autoconfig(&x, email, "ispdb-mx"), &mut out);
            }
        }
    }
    // Raten wie Thunderbird.
    use Sicherheit::*;
    add(
        vec![
            k(&format!("smtp.{domain}"), 465, Ssl, "geraten"),
            k(&format!("smtp.{domain}"), 587, Starttls, "geraten"),
            k(&format!("mail.{domain}"), 465, Ssl, "geraten"),
            k(&format!("mail.{domain}"), 587, Starttls, "geraten"),
        ],
        &mut out,
    );
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn domain_presets() {
        assert_eq!(bekannt_domain("GMX.de")[0].host, "mail.gmx.net");
        assert_eq!(bekannt_domain("ionos.de")[0].port, 465);
        assert!(bekannt_domain("example.org").is_empty());
    }

    #[test]
    fn mx_presets() {
        assert_eq!(bekannt_mx("mx00.ionos.de.")[0].host, "smtp.ionos.de");
        assert_eq!(bekannt_mx("mx01.kundenserver.de")[0].host, "smtp.ionos.de");
        assert_eq!(bekannt_mx("firma-de.mail.protection.outlook.com")[0].host, "smtp.office365.com");
        assert_eq!(bekannt_mx("w0123456.kasserver.com")[0].host, "w0123456.kasserver.com");
        assert!(bekannt_mx("mx.example.org").is_empty());
    }

    #[test]
    fn autoconfig_xml() {
        let xml = r#"<clientConfig><emailProvider id="x">
          <incomingServer type="imap"><hostname>imap.x.de</hostname><port>993</port><socketType>SSL</socketType></incomingServer>
          <outgoingServer type="smtp"><hostname>smtp.x.de</hostname><port>587</port><socketType>STARTTLS</socketType><username>%EMAILADDRESS%</username></outgoingServer>
          <outgoingServer type="smtp"><hostname>plain.x.de</hostname><port>25</port><socketType>plain</socketType></outgoingServer>
          <outgoingServer type="smtp"><hostname>smtp.x.de</hostname><port>465</port><socketType>SSL</socketType><username>%EMAILLOCALPART%</username></outgoingServer>
        </emailProvider></clientConfig>"#;
        let v = parse_autoconfig(xml, "max@x.de", "t");
        assert_eq!(v.len(), 2, "plain wird verworfen, IMAP ignoriert");
        assert_eq!((v[0].port, v[0].sicherheit, v[0].benutzer.clone()), (587, Sicherheit::Starttls, None));
        assert_eq!((v[1].port, v[1].benutzer.clone()), (465, Some("max".to_string())));
    }

    #[test]
    fn basisdomain() {
        assert_eq!(basis("mx01.kundenserver.de"), "kundenserver.de");
        assert_eq!(basis("mx.example.co.uk"), "example.co.uk");
    }
}
