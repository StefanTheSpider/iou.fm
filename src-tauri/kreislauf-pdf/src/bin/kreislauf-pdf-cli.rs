//! Kommandozeile für den Sync-Hub: JSON auf stdin → PDF auf stdout.
//! Felder wie der Tauri-Befehl `pdf_render`: data (JSON-Text), xml, profil, logo,
//! briefpapier, briefpapierFolge, qr (jeweils Base64), zeit ("2026-11-30T10:00:00").
use base64::Engine;
use std::io::{Read, Write};

fn b64(v: &serde_json::Value, k: &str) -> Result<Option<Vec<u8>>, String> {
    match v.get(k).and_then(|x| x.as_str()).filter(|s| !s.is_empty()) {
        None => Ok(None),
        Some(s) => base64::engine::general_purpose::STANDARD.decode(s).map(Some).map_err(|e| format!("{k}: {e}")),
    }
}

fn zeit(s: Option<&str>) -> Option<(i32, u8, u8, u8, u8, u8)> {
    let s = s?;
    let n: Vec<u32> = s.split(|c: char| !c.is_ascii_digit()).filter(|x| !x.is_empty()).filter_map(|x| x.parse().ok()).collect();
    if n.len() < 6 { return None; }
    Some((n[0] as i32, n[1] as u8, n[2] as u8, n[3] as u8, n[4] as u8, n[5] as u8))
}

fn main() {
    let mut input = String::new();
    if let Err(e) = std::io::stdin().read_to_string(&mut input) { eprintln!("stdin: {e}"); std::process::exit(2); }
    let v: serde_json::Value = match serde_json::from_str(&input) { Ok(v) => v, Err(e) => { eprintln!("JSON: {e}"); std::process::exit(2); } };
    let run = || -> Result<Vec<u8>, String> {
        let beleg = kreislauf_pdf::Beleg {
            template: v.get("template").and_then(|x| x.as_str()).map(String::from),
            data_json: v.get("data").and_then(|x| x.as_str()).ok_or("data fehlt")?.to_string(),
            xml: v.get("xml").and_then(|x| x.as_str()).filter(|x| !x.trim().is_empty()).map(String::from),
            profil: v.get("profil").and_then(|x| x.as_str()).map(String::from),
            logo: b64(&v, "logo")?,
            briefpapier: b64(&v, "briefpapier")?,
            briefpapier_folge: b64(&v, "briefpapierFolge")?,
            qr: b64(&v, "qr")?,
            schriften: vec![],
            zeit: zeit(v.get("zeit").and_then(|x| x.as_str())),
        };
        kreislauf_pdf::render_pdf(&beleg)
    };
    match run() {
        Ok(pdf) => { let _ = std::io::stdout().write_all(&pdf); }
        Err(e) => { eprintln!("{e}"); std::process::exit(1); }
    }
}
