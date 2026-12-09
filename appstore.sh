#!/usr/bin/env bash
# appstore.sh – Mac-App-Store-Build von iou.fm (getrennt von release.sh / Auto-Update).
#
# Baut eine universelle, sandboxed .app OHNE eigenen Updater, packt sie als signiertes
# .pkg und lädt sie (optional) zu App Store Connect hoch → erscheint dort unter TestFlight.
#
# Einmalig nötig (siehe APPSTORE.md):
#   - Zertifikate "Apple Distribution" + "Mac Installer Distribution" im Schlüsselbund
#   - Provisioning-Profil (Typ "Mac App Store Connect") als
#       src-tauri/appstore/embedded.provisionprofile
#   - API-Key: ~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8
#
# Aufruf:
#   APPLE_TEAM_ID=XXXXXXXXXX ./appstore.sh            # nur bauen + .pkg
#   APPLE_TEAM_ID=XXXXXXXXXX ./appstore.sh --upload   # zusätzlich hochladen
#     (für --upload zusätzlich APPLE_API_KEY_ID und APPLE_API_ISSUER setzen)
#
# Die Versionsnummer kommt aus tauri.conf.json (also aus dem letzten ./release.sh).
# Jede hochgeladene Version muss NEU sein – App Store Connect lehnt doppelte ab.

set -euo pipefail
cd "$(dirname "$0")"

: "${APPLE_TEAM_ID:?APPLE_TEAM_ID fehlt (10-stellige Team-ID aus developer.apple.com → Membership)}"
APP_ID="com.forkandmerge.ioufm"
DIR="src-tauri/appstore"
PROFILE="$DIR/embedded.provisionprofile"

[ -f "$PROFILE" ] || { echo "❌ $PROFILE fehlt (Provisioning-Profil 'Mac App Store Connect' herunterladen und so benennen)."; exit 1; }

# Signier-Identitäten aus dem Schlüsselbund suchen (überschreibbar per Variable).
APP_IDENTITY="${APPLE_SIGNING_IDENTITY:-$(security find-identity -v -p codesigning | grep -o '"Apple Distribution: [^"]*('"$APPLE_TEAM_ID"')"' | head -1 | tr -d '"')}"
PKG_IDENTITY="${APPLE_INSTALLER_IDENTITY:-$(security find-identity -v | grep -oE '"(3rd Party Mac Developer Installer|Mac Installer Distribution): [^"]*\('"$APPLE_TEAM_ID"'\)"' | head -1 | tr -d '"')}"
[ -n "$APP_IDENTITY" ] || { echo "❌ Kein 'Apple Distribution'-Zertifikat für Team $APPLE_TEAM_ID im Schlüsselbund."; exit 1; }
[ -n "$PKG_IDENTITY" ] || { echo "❌ Kein 'Mac Installer Distribution'-Zertifikat für Team $APPLE_TEAM_ID im Schlüsselbund."; exit 1; }
echo "→ App signieren mit:  $APP_IDENTITY"
echo "→ .pkg signieren mit: $PKG_IDENTITY"

# Entitlements mit Team-ID erzeugen.
sed "s/__TEAM_ID__/$APPLE_TEAM_ID/g" "$DIR/Entitlements.plist.template" > "$DIR/Entitlements.plist"

# Profil muss zur App-ID passen.
if ! security cms -D -i "$PROFILE" | grep -q "$APPLE_TEAM_ID.$APP_ID"; then
  echo "❌ Das Provisioning-Profil gehört nicht zu $APPLE_TEAM_ID.$APP_ID."; exit 1
fi

rustup target add aarch64-apple-darwin x86_64-apple-darwin >/dev/null

# Notarisierung gehört NICHT zum App-Store-Weg → diese Variablen für den Build leeren.
env -u APPLE_ID -u APPLE_PASSWORD -u APPLE_API_KEY -u APPLE_API_ISSUER -u APPLE_API_KEY_PATH \
    -u TAURI_SIGNING_PRIVATE_KEY -u TAURI_SIGNING_PRIVATE_KEY_PASSWORD \
    APPLE_SIGNING_IDENTITY="$APP_IDENTITY" VITE_APPSTORE=1 \
  npm run tauri build -- --config src-tauri/tauri.appstore.conf.json --bundles app --target universal-apple-darwin

APP="src-tauri/target/universal-apple-darwin/release/bundle/macos/iou.fm.app"
VERSION="$(grep -m1 '"version"' src-tauri/tauri.conf.json | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')"
PKG="$DIR/iou.fm-$VERSION-appstore.pkg"

echo "→ Prüfe Signatur und Sandbox …"
codesign --verify --deep --strict "$APP"
codesign -d --entitlements - "$APP" 2>/dev/null | grep -q "com.apple.security.app-sandbox" || { echo "❌ Sandbox-Entitlement fehlt in der signierten App."; exit 1; }

xcrun productbuild --sign "$PKG_IDENTITY" --component "$APP" /Applications "$PKG"
echo "✓ Paket: $PKG"

if [ "${1:-}" = "--upload" ]; then
  : "${APPLE_API_KEY_ID:?APPLE_API_KEY_ID fehlt}"; : "${APPLE_API_ISSUER:?APPLE_API_ISSUER fehlt}"
  xcrun altool --validate-app --type macos --file "$PKG" --apiKey "$APPLE_API_KEY_ID" --apiIssuer "$APPLE_API_ISSUER"
  xcrun altool --upload-app   --type macos --file "$PKG" --apiKey "$APPLE_API_KEY_ID" --apiIssuer "$APPLE_API_ISSUER"
  echo "🚀 Hochgeladen. Nach der Verarbeitung (meist 10–30 min) unter App Store Connect → TestFlight sichtbar."
fi
