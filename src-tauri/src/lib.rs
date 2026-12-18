// iou.fm – Tauri-Einstieg. HTTP-Plugin (Shopify/EZB ohne CORS), Process- und
// Updater-Plugin (Auto-Update), sowie biometrisches Entsperren (Touch ID / Windows Hello).

// Rechnungs-Ablage im eigenen Ordner (siehe ablage.rs).
mod ablage;

// ===== Biometrisches Entsperren ============================================
// Nach dem ersten Passwort-Login wird ein Entsperr-Schlüssel lokal abgelegt
// (geschützte Datei im App-Datenordner, nur fürs eigene Benutzerkonto lesbar).
// Beim nächsten Start gibt ein nativer Biometrie-Prompt (Touch ID / Windows Hello)
// den Schlüssel frei – kein Tippen, KEIN Schlüsselbund-Passwort nötig.
//
// Bewusste Entscheidung: NICHT den macOS-Schlüsselbund (keyring) nutzen. Dieser
// fragt bei jeder neuen (Dev-)Signatur erneut das Schlüsselbund-Passwort ab. Der
// Schutz besteht hier aus (a) dem Betriebssystem-Benutzerkonto + Dateirechten 0600
// und (b) dem Touch-ID/Windows-Hello-Prompt vor dem Lesen. Das Master-Passwort
// bleibt der eigentliche Schlüssel (E2E unverändert); Biometrie ist reine
// Geräte-lokale Bequemlichkeit.
#[cfg(desktop)]
mod biometric {
    use std::fs;
    use std::path::PathBuf;

    pub fn available() -> bool { true }

    pub fn prompt(reason: &str) -> Result<(), String> {
        use robius_authentication::{AndroidText, BiometricStrength, Context, PolicyBuilder, Text, WindowsText};
        let policy = PolicyBuilder::new()
            .biometrics(Some(BiometricStrength::Strong))
            .password(true)
            .build()
            .ok_or_else(|| "policy_build_failed".to_string())?;
        let windows = WindowsText::new("iou.fm", reason).ok_or_else(|| "windows_text_failed".to_string())?;
        let text = Text {
            android: AndroidText { title: "iou.fm", subtitle: None, description: Some(reason) },
            apple: reason,
            windows,
        };
        Context::new(())
            .blocking_authenticate(text, &policy)
            .map_err(|e| format!("{e:?}"))
    }

    fn sanitize(account: &str) -> String {
        account.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect()
    }

    fn key_path(base: PathBuf, account: &str) -> PathBuf {
        base.join("bio").join(format!("{}.key", sanitize(account)))
    }

    pub fn store(base: PathBuf, account: &str, secret: &str) -> Result<(), String> {
        let p = key_path(base, account);
        if let Some(dir) = p.parent() { fs::create_dir_all(dir).map_err(|e| e.to_string())?; }
        fs::write(&p, secret.as_bytes()).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o600));
        }
        Ok(())
    }
    pub fn fetch(base: PathBuf, account: &str) -> Result<String, String> {
        let bytes = fs::read(key_path(base, account)).map_err(|e| e.to_string())?;
        String::from_utf8(bytes).map_err(|e| e.to_string())
    }
    pub fn clear(base: PathBuf, account: &str) -> Result<(), String> {
        let _ = fs::remove_file(key_path(base, account));
        Ok(())
    }
    pub fn has(base: PathBuf, account: &str) -> bool {
        key_path(base, account).exists()
    }
}

#[cfg(not(desktop))]
mod biometric {
    use std::path::PathBuf;
    pub fn available() -> bool { false }
    pub fn prompt(_r: &str) -> Result<(), String> { Err("nicht verfügbar".into()) }
    pub fn store(_b: PathBuf, _a: &str, _s: &str) -> Result<(), String> { Err("nicht verfügbar".into()) }
    pub fn fetch(_b: PathBuf, _a: &str) -> Result<String, String> { Err("nicht verfügbar".into()) }
    pub fn clear(_b: PathBuf, _a: &str) -> Result<(), String> { Ok(()) }
    pub fn has(_b: PathBuf, _a: &str) -> bool { false }
}

fn bio_base(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

#[tauri::command]
fn bio_available() -> bool { biometric::available() }
#[tauri::command]
fn bio_has(app: tauri::AppHandle, account: String) -> bool {
    bio_base(&app).map(|b| biometric::has(b, &account)).unwrap_or(false)
}
#[tauri::command]
fn bio_enable(app: tauri::AppHandle, account: String, secret: String) -> Result<(), String> {
    biometric::store(bio_base(&app)?, &account, &secret)
}
#[tauri::command]
fn bio_unlock(app: tauri::AppHandle, account: String) -> Result<String, String> {
    biometric::prompt("iou.fm entsperren")?;
    biometric::fetch(bio_base(&app)?, &account)
}
#[tauri::command]
fn bio_disable(app: tauri::AppHandle, account: String) -> Result<(), String> {
    biometric::clear(bio_base(&app)?, &account)
}

// Öffnet eine URL im Standard-Browser des Systems (für den Shopify-OAuth-Login).
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("nur http(s)-URLs erlaubt".into());
    }
    #[cfg(target_os = "macos")]
    let spawned = std::process::Command::new("open").arg(&url).spawn();
    #[cfg(target_os = "windows")]
    let spawned = std::process::Command::new("cmd").args(["/C", "start", "", &url]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let spawned = std::process::Command::new("xdg-open").arg(&url).spawn();
    spawned.map(|_| ()).map_err(|e| e.to_string())
}

// ===== Rechnungs-Ablage im eigenen Ordner (Dropbox, Google Drive, OneDrive, iCloud, Netzlaufwerk) =====
#[derive(serde::Serialize)]
struct AblageInfo { anbieter: String, relativ: String, absolut: String }

fn ablage_basis(anbieter: &str, relativ: &str, absolut: &str) -> Result<std::path::PathBuf, String> {
    ablage::aufloesen(anbieter, relativ, absolut).ok_or_else(|| "Der Ablage-Ordner wurde auf diesem Rechner nicht gefunden. Ist Dropbox/Google Drive/OneDrive hier installiert und synchronisiert?".to_string())
}

#[tauri::command]
fn ablage_waehlen() -> Option<AblageInfo> {
    let p = ablage::ordner_waehlen()?;
    let e = ablage::einordnen(&p);
    Some(AblageInfo { anbieter: e.anbieter, relativ: e.relativ, absolut: e.absolut })
}

#[tauri::command]
fn ablage_aufloesen(anbieter: String, relativ: String, absolut: String) -> Option<String> {
    ablage::aufloesen(&anbieter, &relativ, &absolut).map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn ablage_schreiben(anbieter: String, relativ: String, absolut: String, teile: Vec<String>, daten: String) -> Result<String, String> {
    use base64::Engine;
    let basis = ablage_basis(&anbieter, &relativ, &absolut)?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(daten.as_bytes()).map_err(|e| e.to_string())?;
    ablage::schreiben(&basis, &teile, &bytes)
}

#[tauri::command]
fn ablage_verschieben(anbieter: String, relativ: String, absolut: String, von: String, nach: Vec<String>) -> Result<String, String> {
    let basis = ablage_basis(&anbieter, &relativ, &absolut)?;
    ablage::verschieben(&basis, &von, &nach)
}

#[tauri::command]
fn ablage_lesen(anbieter: String, relativ: String, absolut: String, datei: String) -> Result<String, String> {
    use base64::Engine;
    let basis = ablage_basis(&anbieter, &relativ, &absolut)?;
    Ok(base64::engine::general_purpose::STANDARD.encode(ablage::lesen(&basis, &datei)?))
}

#[tauri::command]
fn ablage_oeffnen(anbieter: String, relativ: String, absolut: String, datei: String) -> Result<(), String> {
    let basis = ablage_basis(&anbieter, &relativ, &absolut)?;
    let p = ablage::pfad(&basis, &datei)?;
    if !p.exists() { return Err("Die Datei liegt nicht mehr im Ablage-Ordner.".into()); }
    ablage::oeffnen(&p)
}

// ===== Beleg-PDF (Typst, Crate `kreislauf-pdf`) ==============================
// Die App schickt das fertig formatierte Darstellungsmodell (JSON) plus Bilder als
// Base64. Rückgabe des PDFs als rohe Bytes (ArrayBuffer in JS), nicht als JSON-Zahlenliste.
#[derive(serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct PdfArgs {
    data: String,
    template: Option<String>,
    xml: Option<String>,
    profil: Option<String>,
    logo: Option<String>,
    briefpapier: Option<String>,
    briefpapier_folge: Option<String>,
    qr: Option<String>,
    /// "JJJJ-MM-TTThh:mm:ss" (UTC); fehlt er, gilt die aktuelle Zeit.
    zeit: Option<String>,
}

fn b64(s: &Option<String>) -> Result<Option<Vec<u8>>, String> {
    use base64::Engine;
    match s {
        None => Ok(None),
        Some(t) if t.is_empty() => Ok(None),
        Some(t) => {
            // "data:image/png;base64,…" ebenfalls annehmen
            let roh = t.split_once("base64,").map(|(_, r)| r).unwrap_or(t);
            base64::engine::general_purpose::STANDARD.decode(roh.trim()).map(Some).map_err(|e| format!("Bild ist kein gültiges Base64: {e}"))
        }
    }
}

fn pdf_zeit(z: &Option<String>) -> (i32, u8, u8, u8, u8, u8) {
    if let Some(t) = z {
        let n: Vec<i64> = t.split(|c: char| !c.is_ascii_digit()).filter(|p| !p.is_empty()).filter_map(|p| p.parse().ok()).collect();
        if n.len() >= 3 {
            let g = |i: usize| *n.get(i).unwrap_or(&0);
            return (g(0) as i32, g(1) as u8, g(2) as u8, g(3) as u8, g(4) as u8, g(5) as u8);
        }
    }
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    // Tage seit 1970 -> Datum (Algorithmus H. Hinnant)
    let z = secs.div_euclid(86_400) + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    let r = secs.rem_euclid(86_400);
    (y as i32, m as u8, d as u8, (r / 3600) as u8, ((r % 3600) / 60) as u8, (r % 60) as u8)
}

fn beleg_aus(a: &PdfArgs) -> Result<kreislauf_pdf::Beleg, String> {
    Ok(kreislauf_pdf::Beleg {
        template: a.template.clone(),
        data_json: a.data.clone(),
        xml: a.xml.clone().filter(|x| !x.trim().is_empty()),
        profil: a.profil.clone(),
        logo: b64(&a.logo)?,
        briefpapier: b64(&a.briefpapier)?,
        briefpapier_folge: b64(&a.briefpapier_folge)?,
        qr: b64(&a.qr)?,
        schriften: vec![],
        zeit: Some(pdf_zeit(&a.zeit)),
    })
}

/// PDF erzeugen; mit `xml` als PDF/A-3b (ZUGFeRD/Factur-X).
#[tauri::command]
async fn pdf_render(args: PdfArgs) -> Result<tauri::ipc::Response, String> {
    let pdf = tauri::async_runtime::spawn_blocking(move || kreislauf_pdf::render_pdf(&beleg_aus(&args)?))
        .await
        .map_err(|e| e.to_string())??;
    Ok(tauri::ipc::Response::new(pdf))
}

#[derive(serde::Serialize)]
struct PdfVorschau { png: String, seiten: usize }

/// Vorschau einer Seite (ab 0) als PNG (Base64) für den Designer.
#[tauri::command]
async fn pdf_preview(args: PdfArgs, seite: usize, dpi: Option<f32>) -> Result<PdfVorschau, String> {
    use base64::Engine;
    let (png, seiten) = tauri::async_runtime::spawn_blocking(move || kreislauf_pdf::render_png(&beleg_aus(&args)?, seite, dpi.unwrap_or(110.0).clamp(20.0, 300.0)))
        .await
        .map_err(|e| e.to_string())??;
    Ok(PdfVorschau { png: base64::engine::general_purpose::STANDARD.encode(png), seiten })
}

/// Verfügbare Schriftfamilien für die Auswahl im Designer.
#[tauri::command]
async fn pdf_fonts() -> Vec<String> {
    tauri::async_runtime::spawn_blocking(kreislauf_pdf::schriftfamilien).await.unwrap_or_default()
}

// ===== Belegversand über das eigene Postfach (SMTP) ==========================
// DATEV Upload Mail akzeptiert nur Mails, deren UMSCHLAG-Absender freigegeben ist.
// Resend/Amazon SES schreiben ihn um → DATEV lehnt ab. Deshalb sendet die App direkt
// über das Postfach des Kunden (E-Mail + Passwort, Server wird automatisch erkannt).
// Das Passwort bleibt lokal (Tresor, nicht im Hub) und wird nur für den Versand übergeben.

#[derive(serde::Deserialize)]
struct MailAnhang { dateiname: String, inhalt: String /* Base64 */ }

/// Postfach einrichten: Server aus der Adresse ermitteln und Anmeldung prüfen.
#[tauri::command]
async fn mail_verbinden(email: String, passwort: String, name: Option<String>) -> Result<iou_mail::Konto, iou_mail::Fehler> {
    tauri::async_runtime::spawn_blocking(move || iou_mail::verbinden(&email, &passwort, name))
        .await
        .map_err(|e| iou_mail::Fehler::Verbindung(e.to_string()))?
}

/// Gespeichertes Postfach erneut prüfen (z. B. nach Passwortänderung).
#[tauri::command]
async fn mail_testen(konto: iou_mail::Konto) -> Result<(), iou_mail::Fehler> {
    tauri::async_runtime::spawn_blocking(move || iou_mail::testen(&konto))
        .await
        .map_err(|e| iou_mail::Fehler::Verbindung(e.to_string()))?
}

/// Eine Mail mit Anhängen über das eigene Postfach senden.
#[tauri::command]
async fn mail_senden(konto: iou_mail::Konto, an: Vec<String>, betreff: String, text: String, anhaenge: Vec<MailAnhang>) -> Result<String, iou_mail::Fehler> {
    use base64::Engine;
    let mut files = Vec::with_capacity(anhaenge.len());
    for a in anhaenge {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(a.inhalt.as_bytes())
            .map_err(|e| iou_mail::Fehler::Eingabe(format!("Anhang „{}“ ist beschädigt: {e}", a.dateiname)))?;
        files.push(iou_mail::Anhang { dateiname: a.dateiname, bytes });
    }
    let n = iou_mail::Nachricht { an, betreff, text, anhaenge: files };
    tauri::async_runtime::spawn_blocking(move || iou_mail::senden(&konto, &n))
        .await
        .map_err(|e| iou_mail::Fehler::Verbindung(e.to_string()))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_process::init());

    // AUTO-UPDATE (Desktop): aktiv, da in tauri.conf "plugins.updater" konfiguriert ist.
    // Im Mac-App-Store-Build (Feature "appstore") NICHT: dort kommen Updates nur über den App Store.
    #[cfg(all(desktop, not(feature = "appstore")))]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .invoke_handler(tauri::generate_handler![bio_available, bio_has, bio_enable, bio_unlock, bio_disable, open_external, pdf_render, pdf_preview, pdf_fonts, mail_verbinden, mail_testen, mail_senden, ablage_waehlen, ablage_aufloesen, ablage_schreiben, ablage_verschieben, ablage_lesen, ablage_oeffnen])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten von iou.fm");
}
