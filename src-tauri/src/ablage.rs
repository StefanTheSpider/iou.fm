// Rechnungs-Ablage im eigenen Ordner des Kunden (z. B. Dropbox, Google Drive, OneDrive, iCloud, Netzlaufwerk).
//
// Der Admin wählt den Zielordner EINMAL. Gespeichert wird er geräteunabhängig als (Anbieter, relativer Pfad
// innerhalb des Cloud-Ordners) – jeder Rechner findet ihn dann in SEINEM Dropbox-/Drive-Ordner wieder, auch wenn
// der Benutzername oder Laufwerksbuchstabe anders ist. Ein normaler Ordner ohne Cloud wird als fester Pfad gemerkt.
//
// Nur Standardbibliothek. Alle relativen Pfade werden geprüft (kein "..", keine absoluten Teile).
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq)]
pub struct Einordnung {
    pub anbieter: String, // "dropbox" | "gdrive" | "onedrive" | "icloud" | "pfad"
    pub relativ: String,  // innerhalb des Cloud-Ordners, mit "/" getrennt
    pub absolut: String,  // Pfad auf DIESEM Rechner
}

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from)
}

fn unterordner_mit_praefix(dir: &Path, praefixe: &[&str]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if praefixe.iter().any(|p| name.starts_with(p)) && e.path().is_dir() {
                out.push(e.path());
            }
        }
    }
    out
}

/// Alle Cloud-Ordner dieses Rechners: (Anbieter, Wurzel).
pub fn wurzeln() -> Vec<(String, PathBuf)> {
    let mut v: Vec<(String, PathBuf)> = Vec::new();
    let Some(h) = home() else { return v };
    let cloud = h.join("Library").join("CloudStorage"); // macOS (File Provider)
    for p in unterordner_mit_praefix(&h, &["Dropbox"]).into_iter().chain(unterordner_mit_praefix(&cloud, &["Dropbox"])) {
        v.push(("dropbox".into(), p));
    }
    for p in unterordner_mit_praefix(&cloud, &["GoogleDrive"]) { v.push(("gdrive".into(), p)); }
    let alt_gdrive = h.join("Google Drive");
    if alt_gdrive.is_dir() { v.push(("gdrive".into(), alt_gdrive)); }
    for p in unterordner_mit_praefix(&h, &["OneDrive"]).into_iter().chain(unterordner_mit_praefix(&cloud, &["OneDrive"])) {
        v.push(("onedrive".into(), p));
    }
    let icloud_mac = h.join("Library").join("Mobile Documents").join("com~apple~CloudDocs");
    if icloud_mac.is_dir() { v.push(("icloud".into(), icloud_mac)); }
    let icloud_win = h.join("iCloudDrive");
    if icloud_win.is_dir() { v.push(("icloud".into(), icloud_win)); }
    // Windows: Google Drive für Desktop hängt sich als eigenes Laufwerk ein (z. B. G:\).
    if cfg!(windows) {
        for b in b'D'..=b'Z' {
            let lw = PathBuf::from(format!("{}:\\", b as char));
            if ["Meine Ablage", "My Drive", "Geteilte Ablagen", "Shared drives"].iter().any(|n| lw.join(n).is_dir()) {
                v.push(("gdrive".into(), lw));
            }
        }
    }
    v
}

fn teile_von(rel: &str) -> Option<Vec<String>> {
    let mut out = Vec::new();
    for t in rel.split(['/', '\\']) {
        if t.is_empty() || t == "." { continue; }
        if t == ".." || t.contains(':') { return None; }
        out.push(t.to_string());
    }
    Some(out)
}

fn relativ_zu(pfad: &Path, wurzel: &Path) -> Option<String> {
    let r = pfad.strip_prefix(wurzel).ok()?;
    Some(r.components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect::<Vec<_>>().join("/"))
}

/// Gewählten Ordner einordnen: liegt er in einem Cloud-Ordner, merken wir Anbieter + relativen Pfad.
pub fn einordnen(pfad: &str) -> Einordnung {
    let p = PathBuf::from(pfad);
    let mut best: Option<(String, PathBuf)> = None;
    for (a, w) in wurzeln() {
        if p.starts_with(&w) && best.as_ref().map(|(_, b)| w.components().count() > b.components().count()).unwrap_or(true) {
            best = Some((a, w));
        }
    }
    match best {
        Some((a, w)) => Einordnung { anbieter: a, relativ: relativ_zu(&p, &w).unwrap_or_default(), absolut: pfad.to_string() },
        None => Einordnung { anbieter: "pfad".into(), relativ: String::new(), absolut: pfad.to_string() },
    }
}

// Google Drive heißt je nach Sprache "Meine Ablage"/"My Drive" bzw. "Geteilte Ablagen"/"Shared drives".
fn varianten(rel: &str) -> Vec<String> {
    let mut v = vec![rel.to_string()];
    for (a, b) in [("Meine Ablage", "My Drive"), ("Geteilte Ablagen", "Shared drives")] {
        if let Some(rest) = rel.strip_prefix(a) { v.push(format!("{b}{rest}")); }
        if let Some(rest) = rel.strip_prefix(b) { v.push(format!("{a}{rest}")); }
    }
    v
}

/// Den gemerkten Zielordner auf DIESEM Rechner finden.
pub fn aufloesen(anbieter: &str, relativ: &str, absolut: &str) -> Option<PathBuf> {
    if anbieter == "pfad" {
        let p = PathBuf::from(absolut);
        return if p.is_dir() { Some(p) } else { None };
    }
    for (a, w) in wurzeln() {
        if a != anbieter { continue; }
        for rel in varianten(relativ) {
            let teile = teile_von(&rel)?;
            let mut p = w.clone();
            for t in &teile { p.push(t); }
            if p.is_dir() { return Some(p); }
        }
    }
    None
}

/// Unerlaubte Zeichen aus einem Ordner-/Dateinamen entfernen.
pub fn sauber(name: &str) -> String {
    let s: String = name.chars().map(|c| if "/\\:*?\"<>|".contains(c) || c.is_control() { '_' } else { c }).collect();
    let s = s.trim().trim_matches('.').to_string();
    if s.is_empty() { "Datei".into() } else { s.chars().take(150).collect() }
}

fn eindeutig(dir: &Path, datei: &str) -> PathBuf {
    let p = dir.join(datei);
    if !p.exists() { return p; }
    let (stamm, endung) = match datei.rfind('.') { Some(i) => (&datei[..i], &datei[i..]), None => (datei, "") };
    for n in 2..1000 {
        let q = dir.join(format!("{stamm}_{n}{endung}"));
        if !q.exists() { return q; }
    }
    dir.join(format!("{stamm}_x{endung}"))
}

fn ziel(basis: &Path, teile: &[String]) -> Result<(PathBuf, String), String> {
    if teile.is_empty() { return Err("Kein Dateiname".into()); }
    let mut dir = basis.to_path_buf();
    for t in &teile[..teile.len() - 1] { dir.push(sauber(t)); }
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
    let datei = eindeutig(&dir, &sauber(&teile[teile.len() - 1]));
    let rel = relativ_zu(&datei, basis).ok_or("Pfad außerhalb des Zielordners")?;
    Ok((datei, rel))
}

/// Datei schreiben (überschreibt nie; bei gleichem Namen "_2", "_3" …). Gibt den relativen Pfad zurück.
pub fn schreiben(basis: &Path, teile: &[String], bytes: &[u8]) -> Result<String, String> {
    let (p, rel) = ziel(basis, teile)?;
    fs::write(&p, bytes).map_err(|e| format!("Datei konnte nicht gespeichert werden: {e}"))?;
    Ok(rel)
}

fn innerhalb(basis: &Path, rel: &str) -> Result<PathBuf, String> {
    let teile = teile_von(rel).ok_or("Ungültiger Pfad")?;
    let mut p = basis.to_path_buf();
    for t in teile { p.push(t); }
    Ok(p)
}

/// Datei innerhalb des Zielordners verschieben (z. B. aus "Eingang" in den Monatsordner).
pub fn verschieben(basis: &Path, von: &str, nach: &[String]) -> Result<String, String> {
    let quelle = innerhalb(basis, von)?;
    if !quelle.is_file() { return Err("Die Datei liegt nicht mehr im Eingang (verschoben oder gelöscht?).".into()); }
    let (p, rel) = ziel(basis, nach)?;
    if fs::rename(&quelle, &p).is_err() {
        fs::copy(&quelle, &p).map_err(|e| format!("Datei konnte nicht kopiert werden: {e}"))?;
        let _ = fs::remove_file(&quelle);
    }
    Ok(rel)
}

pub fn lesen(basis: &Path, rel: &str) -> Result<Vec<u8>, String> {
    fs::read(innerhalb(basis, rel)?).map_err(|e| format!("Datei nicht gefunden: {e}"))
}

pub fn pfad(basis: &Path, rel: &str) -> Result<PathBuf, String> { innerhalb(basis, rel) }

/// Ordner-Auswahl über den System-Dialog (ohne zusätzliche Abhängigkeiten).
pub fn ordner_waehlen() -> Option<String> {
    #[cfg(target_os = "macos")]
    let out = std::process::Command::new("osascript")
        .args(["-e", "POSIX path of (choose folder with prompt \"Zielordner für bezahlte Rechnungen wählen\")"]).output().ok()?;
    #[cfg(target_os = "windows")]
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-STA", "-Command",
            "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Zielordner für bezahlte Rechnungen wählen'; if ($d.ShowDialog() -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; Write-Output $d.SelectedPath }"])
        .output().ok()?;
    #[cfg(all(unix, not(target_os = "macos")))]
    let out = std::process::Command::new("zenity").args(["--file-selection", "--directory"]).output().ok()?;
    if !out.status.success() { return None; }
    let s = String::from_utf8_lossy(&out.stdout).trim().trim_end_matches(['/', '\\']).to_string();
    if s.is_empty() { None } else { Some(s) }
}

/// Datei mit dem Standardprogramm öffnen (PDF-Viewer).
pub fn oeffnen(p: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(p).spawn();
    #[cfg(target_os = "windows")]
    let r = std::process::Command::new("explorer").arg(p).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = std::process::Command::new("xdg-open").arg(p).spawn();
    r.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pfade_sicher() {
        assert!(teile_von("../etc").is_none());
        assert!(teile_von("C:/x").is_none());
        assert_eq!(teile_von("2026/2026-12_Dezember/a.pdf").unwrap().len(), 3);
        assert_eq!(sauber("Voss/Votava:RE?1"), "Voss_Votava_RE_1");
    }
    #[test]
    fn schreiben_verschieben() {
        let basis = std::env::temp_dir().join(format!("iou-ablage-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&basis);
        fs::create_dir_all(&basis).unwrap();
        let r1 = schreiben(&basis, &["Eingang".into(), "a.pdf".into()], b"x").unwrap();
        assert_eq!(r1, "Eingang/a.pdf");
        let r2 = schreiben(&basis, &["Eingang".into(), "a.pdf".into()], b"y").unwrap();
        assert_eq!(r2, "Eingang/a_2.pdf");
        let r3 = verschieben(&basis, &r1, &["2026".into(), "2026-12_Dezember".into(), "a.pdf".into()]).unwrap();
        assert_eq!(r3, "2026/2026-12_Dezember/a.pdf");
        assert_eq!(lesen(&basis, &r3).unwrap(), b"x");
        assert!(!basis.join("Eingang/a.pdf").exists());
        assert!(verschieben(&basis, "../x", &["b.pdf".into()]).is_err());
        let _ = fs::remove_dir_all(&basis);
    }
    #[test]
    fn varianten_gdrive() {
        assert!(varianten("Meine Ablage/X").contains(&"My Drive/X".to_string()));
    }
}
