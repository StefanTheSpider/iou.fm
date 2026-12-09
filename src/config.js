// Fest eingebaute Adresse des Sync-Hubs (pro Edition überschreibbar via VITE_HUB_URL).
// So tippt der Nutzer beim Login nur Benutzername + Passwort – keine URL, kein Code.
// Mac-App-Store-Build (appstore.sh setzt VITE_APPSTORE=1): kein Kauf/Abo-Verwaltung in der App
// (Apple-Richtlinie 3.1.1). Bestehende Abos funktionieren, nur die Kauf-Knöpfe fehlen.
export const APPSTORE = typeof import.meta !== "undefined" && import.meta.env?.VITE_APPSTORE === "1";

export const HUB_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_HUB_URL) ||
  "https://ioufm-production.up.railway.app";
