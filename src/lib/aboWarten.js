// Nach dem Öffnen der Stripe-Bezahlseite auf die Freischaltung warten.
//
// Stripe meldet den Abschluss per Webhook an den Hub, die App fragt den Status dort ab:
// erst im 4-Sekunden-Takt, nach 5 Minuten gemächlicher, insgesamt bis zu einer Stunde.
// (Das Ausfüllen der Bezahlseite dauert gern länger als 5 Minuten.) Beim Zurückkommen
// ins App-Fenster fragt App.jsx zusätzlich sofort nach.
export const SCHNELL_MS = 4000;
export const LANGSAM_MS = 15000;
export const SCHNELL_BIS_MS = 5 * 60 * 1000;
export const ENDE_MS = 60 * 60 * 1000;

// Ist das Abo da? Ein befreites Konto ist immer „active“ – dort zählt nur das hinterlegte Abo.
export function aboFertig(lic) {
  return !!(lic?.active && (lic.status === "active" || lic.hasSubscription));
}

/**
 * laden(): Lizenzstatus holen · onStatus(lic): jeder neue Stand · onFertig(): Abo ist da ·
 * onLangsam(): schnelle Phase vorbei (Knöpfe wieder freigeben) · weiter(): false = abbrechen.
 * Gibt eine Stopp-Funktion zurück.
 */
export function warteAufAbo({ laden, onStatus, onFertig, onLangsam, weiter = () => true, uhr = Date.now, setT = (f, ms) => setTimeout(f, ms), clearT = (t) => clearTimeout(t) }) {
  const start = uhr();
  let gestoppt = false, langsam = false, timer = null;
  const planen = () => { timer = setT(runde, langsam ? LANGSAM_MS : SCHNELL_MS); };
  async function runde() {
    if (gestoppt) return;
    if (!weiter()) { gestoppt = true; return; }
    let lic = null;
    try { lic = await laden(); } catch { /* offline: nächste Runde */ }
    if (gestoppt) return;
    if (!weiter()) { gestoppt = true; return; }
    if (lic) onStatus?.(lic);
    if (aboFertig(lic)) { gestoppt = true; onFertig?.(); return; }
    const dauer = uhr() - start;
    if (!langsam && dauer >= SCHNELL_BIS_MS) { langsam = true; onLangsam?.(); }
    if (dauer >= ENDE_MS) { gestoppt = true; return; }
    planen();
  }
  planen();
  return () => { gestoppt = true; clearT(timer); };
}
