# iou.fm im Mac App Store

Getrennt vom bisherigen Weg (`./release.sh` → GitHub → Auto-Update). Der bleibt unverändert.

## Was im Code eingerichtet ist
| Datei | Zweck |
|---|---|
| `src-tauri/tauri.appstore.conf.json` | Zusatz-Konfig nur für den App-Store-Build: Feature `appstore`, Sandbox-Entitlements, Provisioning-Profil, kein Updater |
| `src-tauri/appstore/Entitlements.plist.template` | Sandbox + Netzwerk + Downloads/Dateidialog + Drucken (Team-ID wird beim Build eingesetzt) |
| `src-tauri/Cargo.toml` / `src/lib.rs` | Feature `appstore`: Updater-Plugin wird nicht geladen (Apple-Richtlinie 2.4.5 vii) |
| `appstore.sh` | Bauen (universal), prüfen, `.pkg` signieren, optional hochladen |

## Einmalig im Apple-Konto (nur du kannst das)
1. **Team-ID** notieren: developer.apple.com → Account → Membership details.
2. **Zertifikate** (developer.apple.com → Certificates → +), jeweils mit CSR aus Schlüsselbundverwaltung → Zertifikatsassistent → „Zertifikat einer Zertifizierungsinstanz anfordern“:
   - **Apple Distribution**
   - **Mac Installer Distribution**
   Beide herunterladen und per Doppelklick in den Schlüsselbund legen.
3. **App ID** (Identifiers → +): Typ App IDs, Plattform macOS, *Explicit* Bundle ID `com.forkandmerge.ioufm` (falls schon vorhanden: weiterverwenden).
4. **Provisioning-Profil** (Profiles → + → Distribution → **Mac App Store Connect**): App ID von oben, Zertifikat „Apple Distribution“. Herunterladen und speichern als
   `src-tauri/appstore/embedded.provisionprofile`.
5. **App-Eintrag** (appstoreconnect.apple.com → Apps → + → Neue App): Plattform macOS, Name, Sprache Deutsch, Bundle ID `com.forkandmerge.ioufm`, SKU z. B. `ioufm-mac`.
6. **API-Key** (App Store Connect → Benutzer und Zugriff → Integrationen → App Store Connect API → Schlüssel erzeugen, Rolle „Developer“): `.p8` herunterladen (geht nur einmal!) nach
   `~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8`. Key-ID und Issuer-ID notieren.

## Bauen und hochladen
```
APPLE_TEAM_ID=XXXXXXXXXX APPLE_API_KEY_ID=… APPLE_API_ISSUER=… ./appstore.sh --upload
```
Danach erscheint der Build in App Store Connect unter TestFlight → dort zuerst selbst testen.

## Vor der Einreichung zur Prüfung (App Store Connect)
- Screenshots, Beschreibung, Datenschutz-URL, Fragebogen „App-Datenschutz“
- Export-Compliance (Verschlüsselung): die App nutzt AES-GCM/PBKDF2 (WebCrypto) und HTTPS
- **Demo-Zugang für Apple** (Benutzername + Passwort eines Test-Mandanten), da die App ohne Login nicht nutzbar ist

## In TestFlight zu prüfen (Sandbox-Unterschiede)
- Login, Sync, Touch ID
- Shopify-Login (öffnet den Browser über `/usr/bin/open`)
- PDF/SEPA-XML/Export-Downloads landen in „Downloads“
- Postfach-Versand (SMTP), EBICS, DATEV, finAPI
- INI-Brief drucken
