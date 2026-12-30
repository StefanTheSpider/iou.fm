import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import LockScreen from "./components/LockScreen.jsx";
import Paywall from "./components/Paywall.jsx";
import { APPSTORE } from "./config.js";
import Stammdaten from "./components/Stammdaten.jsx";
import Lohn from "./components/Lohn.jsx";
import Erstattungen from "./components/Erstattungen.jsx";
import Rechnungspruefung from "./components/Rechnungspruefung.jsx";
import Rechnungen from "./components/Rechnungen.jsx";
import Kreislauf from "./components/Kreislauf.jsx";
import { vergibNummer } from "./lib/kreislauf/counters.js";
import { putBlob, getBlob } from "./lib/blobs.js";
import { validateWithKosit } from "./lib/einvoice/kosit.js";
import { sendeMail, warteAufZustellung } from "./lib/kreislauf/mail.js";
import { counterScope, formatNumber, serieForArt } from "./lib/kreislauf/numbers.js";
import Archiv from "./components/Archiv.jsx";
import Belege from "./components/Belege.jsx";
import Versand from "./components/Versand.jsx";
import Bestellungen from "./components/Bestellungen.jsx";
import Extras from "./components/Extras.jsx";
import SteuerberaterExport from "./components/SteuerberaterExport.jsx";
import Setup from "./components/Setup.jsx";
import Footer from "./components/Footer.jsx";
import Toaster from "./components/Toaster.jsx";
import { mergeShared, saveVault, restoreSession, clearSession, addUser as vaultAddUser, removeUser as vaultRemoveUser, enableBiometric, bioAvailable, bioEnabledUser } from "./lib/vault.js";
import * as Sync from "./lib/sync.js";
import { checkForUpdate } from "./lib/update.js";
import { fetchMailInvoices } from "./lib/mailInvoices.js";
import { toast, toastError } from "./lib/toast.js";
import { fetchRegister, registerHits, applyHits, registerPaid, fetchMissingBatches } from "./lib/zahlregister.js";
import { merken, aufrufer, geaenderteBereiche, protokollText } from "./lib/aenderungsProtokoll.js";
import { getFeed, getFulfillments, triggerSync, saveIntegration, getIntegration, shopifyOAuthStart, getAccountant, saveAccountant, sendAccountantNow, pushAppRefunds, sendInvoiceBelege, getInbox, saveInbox, getBelege, getBelegFiles, openBelegFile, fetchBelegFileBytes, uploadRechnungBelege, sendRechnungBelege, getRechnungBelegeFiles } from "./lib/feed.js";
import { postfachAktiv, belegeVersenden, eingangAnDatev } from "./lib/postfach.js";
import { invoke } from "@tauri-apps/api/core";
import { warteAufAbo } from "./lib/aboWarten.js";
import { getLicense, startCheckout, openPortal, setSeatPacks, claimOwner, licenseAllowsEbics, getOwnerCustomers, setAddons, reportSepaUsage } from "./lib/billing.js";

import { openExternal } from "./lib/openExternal.js";
// Bedienungsanleitung (auf der Landingpage gepflegt).
const HELP_URL = "https://stefanthespider.github.io/iou.fm/anleitung.html";
const openHelp = () => openExternal(HELP_URL);
import { Anfragen, Stornos } from "./components/ShopifyTabs.jsx";
import OwnerPanel from "./components/OwnerPanel.jsx";
import { SupportApprovalModal, VendorSupport } from "./components/Support.jsx";
import { customerStatus } from "./lib/support.js";
import { DEMO_DATA } from "./lib/demoData.js";
import BRANDING from "./branding.js";
import { applyTheme } from "./lib/theme.js";
import { useOpenBankingAuto } from "./components/OpenBanking.jsx";
import AutomatikHintergrund from "./components/AutomatikHintergrund.jsx";
import Start from "./components/Start.jsx";
import { startZahlen } from "./lib/startKacheln.js";
import Icon from "./components/Icon.jsx";
import { importKopienAufraeumen } from "./lib/kreislauf/layoutImport.js";
import { Seitenleiste, HandyLeiste, NeuKnopf, MehrSeite, EinstellungenSeite, ProfilMenue } from "./components/Navigation.jsx";
import { KREISLAUF_SEITEN, tabFuerKreislauf, istErlaubt, alleZiele, hauptaktion } from "./lib/navigation.js";

export default function App() {
  const [session, setSession] = useState(null); // { data, key, salt }
  const [restoring, setRestoring] = useState(true);
  const [tab, setTabRaw] = useState("start");
  const [auftrag, setAuftrag] = useState(null); // „Neue Rechnung"/Entwurf öffnen → an Angebote & Rechnungen
  const setTab = useCallback((t) => { setTabRaw(t); try { window.scrollTo({ top: 0 }); } catch { /* ignore */ } }, []);
  // Taste „N" = Neue Rechnung (nur außerhalb von Eingabefeldern, ohne Strg/Cmd).
  const neuRef = useRef(null);
  const neuZeitRef = useRef(0); // Doppelklick-Schutz für „Neue Rechnung"
  useEffect(() => {
    const h = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.key || "").toLowerCase() !== "n") return;
      const t = e.target; const tag = (t?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || t?.isContentEditable) return;
      if (document.body.classList.contains("editing")) return;
      if (neuRef.current) { e.preventDefault(); neuRef.current(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const [dirty, setDirty] = useState(false);
  const [dirtyCount, setDirtyCount] = useState(0); // Anzahl ungespeicherter Änderungen (für den Button-Text)
  const [saved, setSaved] = useState(false);
  const [update, setUpdate] = useState(null); // { version, notes, install }
  const [updChecked, setUpdChecked] = useState(false); // Update-Prüfung abgeschlossen (für Lock-Screen-Auto-Login)
  const [updating, setUpdating] = useState(false);
  const [updErr, setUpdErr] = useState("");
  const [saveErr, setSaveErr] = useState(""); // sichtbarer Hinweis, falls lokales Speichern fehlschlägt
  const [syncPending, setSyncPending] = useState(false); // Push kam (noch) nicht am Hub an → sichtbarer Hinweis + Auto-Retry
  const pendingRef = useRef(false);                       // Spiegel von syncPending für den Retry-Timer
  const [feed, setFeed] = useState(null);       // Shopify-Feed vom Hub (Stornos/Refunds/Anfragen)
  const [feedBusy, setFeedBusy] = useState(false);
  const [ownerView, setOwnerView] = useState({ asUser: false, payout: null, rechnung: null, demo: false });
  const [supportStatus, setSupportStatus] = useState(null); // Kunde: offene Support-Anfragen
  const [showApproval, setShowApproval] = useState(false);
  const [bioOffer, setBioOffer] = useState(false); // „Touch ID aktivieren?"-Banner
  const [license, setLicense] = useState(null);    // Abo-/Lizenzstatus vom Hub
  const [billingBusy, setBillingBusy] = useState("");
  const [billingErr, setBillingErr] = useState("");
  const [showPaywall, setShowPaywall] = useState(false);

  // Biometrie anbieten, wenn verfügbar und noch nicht eingerichtet (echte Sitzung).
  useEffect(() => {
    (async () => {
      if (session && !session.currentUser?.support && await bioAvailable() && !bioEnabledUser()) setBioOffer(true);
      else setBioOffer(false);
    })();
  }, [session]);
  const sessionRef = useRef(null);
  const kreislaufBlobsRef = useRef({ put: (bytes, meta) => putBlob(sessionRef.current, bytes, meta), get: (ref) => getBlob(sessionRef.current, ref) });
  const savedTimer = useRef(null);
  const dirtyRef = useRef(false); // Spiegel von `dirty` für async Callbacks (Pull darf nichts überschreiben)

  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

  // Lizenz-/Abo-Status laden (nicht im Vendor-Support-Modus).
  const refreshLicense = useCallback(async () => {
    const s = sessionRef.current;
    if (!s?.tenantId || s.currentUser?.support) { setLicense(null); return; }
    try { setLicense(await getLicense(s)); } catch { /* still */ }
  }, []);
  useEffect(() => { refreshLicense(); }, [session?.tenantId, refreshLicense]);

  // Abrechnung: SEPA-Läufe melden nur die ANZAHL der Zahlungen an den Hub (keine Namen/IBANs/Beträge).
  useEffect(() => {
    const onSepa = (e) => {
      const s = sessionRef.current;
      if (!s?.tenantId || s.currentUser?.support) return;
      reportSepaUsage(s, e.detail?.batchId, e.detail?.count).catch(() => {});
    };
    window.addEventListener("iou:sepa-created", onSepa);
    return () => window.removeEventListener("iou:sepa-created", onSepa);
  }, []);

  // Beim Zurückkommen ins Fenster (z. B. von der Bezahlseite oder dem Kundenportal) sofort neu
  // laden. Bei Fehlern bleibt der letzte Stand stehen; höchstens alle 3 s.
  useEffect(() => {
    let zuletzt = 0;
    const nachladen = async () => {
      const s = sessionRef.current;
      if (document.visibilityState === "hidden" || !s?.tenantId || s.currentUser?.support) return;
      if (Date.now() - zuletzt < 3000) return;
      zuletzt = Date.now();
      try {
        const lic = await getLicense(s);
        if (lic && sessionRef.current?.tenantId === s.tenantId) setLicense(lic);
      } catch { /* still */ }
    };
    window.addEventListener("focus", nachladen);
    document.addEventListener("visibilitychange", nachladen);
    return () => { window.removeEventListener("focus", nachladen); document.removeEventListener("visibilitychange", nachladen); };
  }, []);

  // Nach dem Öffnen der Bezahlseite auf die Freischaltung warten (Banner, Paywall und Stammdaten).
  const aboStoppRef = useRef(null);
  const aufAboWarten = useCallback(() => {
    aboStoppRef.current?.();
    const tenantId = sessionRef.current?.tenantId;
    aboStoppRef.current = warteAufAbo({
      laden: () => getLicense(sessionRef.current),
      weiter: () => {
        const gleich = !!tenantId && sessionRef.current?.tenantId === tenantId;
        if (!gleich) setBillingBusy("");
        return gleich;
      },
      onStatus: setLicense,
      onFertig: () => { setBillingBusy(""); setShowPaywall(false); },
      onLangsam: () => setBillingBusy(""),
    });
  }, []);
  useEffect(() => () => aboStoppRef.current?.(), []);

  // Abo abschließen: Stripe-Bezahlseite öffnen und auf Freischaltung warten.
  async function subscribe(plan = "usage", addons) {
    setBillingErr(""); setBillingBusy("checkout");
    try {
      const { url } = await startCheckout(sessionRef.current, plan, undefined, addons);
      await openExternal(url);
      aufAboWarten();
    } catch (e) { setBillingErr(e.message || "Fehler."); setBillingBusy(""); }
  }
  async function manageBilling() {
    setBillingErr(""); setBillingBusy("portal");
    try { const { url } = await openPortal(sessionRef.current); await openExternal(url); setTimeout(refreshLicense, 8000); }
    catch (e) { setBillingErr(e.message || "Fehler."); }
    finally { setBillingBusy(""); }
  }

  // Löhne sind streng Admin-only: Mitarbeiter niemals auf dem Lohn-Tab landen lassen.
  useEffect(() => {
    if (session && session.currentUser.role !== "admin" && tab === "lohn") setTab("start");
  }, [session, tab]);

  // Auf neue Version prüfen – beim Start UND danach laufend (alle 15 min + bei Fenster-Fokus),
  // damit der „Jetzt aktualisieren"-Button auch im laufenden Betrieb erscheint, ohne Neustart.
  // Den Lock-Screen-Auto-Login (Biometrie) erst nach der ersten Prüfung auslösen, damit ein
  // vorhandenes Update VOR dem Anmelden installiert wird (kein doppeltes Login). Erste Prüfung
  // spätestens nach 6 s freigeben, falls sie hängt (offline).
  useEffect(() => {
    let cancelled = false;
    const run = () => checkForUpdate()
      .then((u) => { if (u && !cancelled) setUpdate(u); })
      .catch(() => {});
    const t = setTimeout(() => { if (!cancelled) setUpdChecked(true); }, 6000);
    run().finally(() => { clearTimeout(t); if (!cancelled) setUpdChecked(true); });
    const iv = setInterval(run, 15 * 60 * 1000);
    const onFocus = () => run();
    window.addEventListener("focus", onFocus);
    return () => { cancelled = true; clearTimeout(t); clearInterval(iv); window.removeEventListener("focus", onFocus); };
  }, []);

  // Zentrale Update-Installation: lädt + installiert und startet die App neu (kehrt bei
  // Erfolg nicht zurück). Bei Fehler Loader aus + Meldung, damit man normal weiterarbeiten kann.
  const runUpdate = useCallback(async () => {
    if (!update) return;
    setUpdErr(""); setUpdating(true);
    try { await update.install(); }
    catch (e) { setUpdating(false); setUpdErr(e.message || String(e)); throw e; }
  }, [update]);

  useEffect(() => {
    restoreSession().then((s) => {
      if (s) { setSession(s); sessionRef.current = s; if (s.tenantId) { pullQuiet(); refreshFeed(); refreshSupport(); backfillAppRefunds(s); } }
    }).finally(() => setRestoring(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const branding = useMemo(() => {
    const b = session?.data?.branding || {};
    return { ...BRANDING, ...b, theme: { ...BRANDING.theme, ...(b.theme || {}) } };
  }, [session]);

  // Hell/Dunkel ist eine PERSÖNLICHE Einstellung pro Gerät/Nutzer (localStorage),
  // NICHT Teil der synchronisierten Tenant-Daten. So ändert die Wahl eines Nutzers
  // nicht die Darstellung aller anderen. Logo/Farben bleiben White-Label (geteilt).
  const [userMode, setUserMode] = useState(() => {
    try { return localStorage.getItem("iou.themeMode") || ""; } catch { return ""; }
  });
  const setThemeMode = useCallback((m) => {
    try { if (m) localStorage.setItem("iou.themeMode", m); else localStorage.removeItem("iou.themeMode"); } catch { /* ignore */ }
    setUserMode(m || "");
  }, []);
  // Persönlicher Modus gewinnt; sonst der White-Label-Vorgabemodus des Tenants.
  const effectiveTheme = useMemo(
    () => ({ ...branding.theme, mode: userMode || branding.theme.mode }),
    [branding.theme, userMode]
  );

  useEffect(() => { applyTheme(effectiveTheme); }, [effectiveTheme]);
  useEffect(() => { document.title = branding.productName; }, [branding.productName]);

  // Vor Verlassen warnen, wenn ungespeichert.
  useEffect(() => {
    const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const flashSaved = useCallback(() => {
    setSaved(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1800);
  }, []);

  // Gemergte Daten aus dem Sync in die Session übernehmen.
  const applyMerged = useCallback((newData) => {
    const s = sessionRef.current; if (!s) return;
    const next = { ...s, data: newData };
    sessionRef.current = next; setSession(next);
  }, []);

  // Hochladen (mit Konflikt-Merge); bei Konflikt geänderte Daten lokal sichern.
  const pushQuiet = useCallback(async () => {
    if (!sessionRef.current?.tenantId) return;
    try {
      const res = await Sync.push(sessionRef.current);
      if (res?.data && res.data !== sessionRef.current.data) {
        // In den AKTUELLEN Stand mischen: was während des Hochladens dazukam (z. B. Regeln), bleibt erhalten.
        const neu = res.shared ? mergeShared(sessionRef.current.data, res.shared) : res.data;
        applyMerged(neu);
        await saveVault(sessionRef.current, neu);
      }
      pendingRef.current = false; setSyncPending(false);   // erfolgreich am Hub angekommen
    } catch (e) {
      console.warn("Sync (push) fehlgeschlagen:", e.message);
      pendingRef.current = true; setSyncPending(true);     // nicht angekommen → der Retry-Timer versucht es erneut
    }
  }, [applyMerged]);

  // Herunterladen + zusammenführen (beim Anmelden / manuell / Fenster-Fokus).
  const pullQuiet = useCallback(async () => {
    if (!sessionRef.current?.tenantId) return;
    try {
      const res = await Sync.pull(sessionRef.current);
      // Während des Pulls könnte der Nutzer schon etwas geändert haben (z. B. erste Rechnung
      // hinzugefügt). Dann NICHT überschreiben – sonst verschwindet die Eingabe wieder.
      // In den AKTUELLEN Stand mischen, nicht in den vom Beginn des Ladens: sonst gehen Änderungen verloren,
      // die währenddessen gespeichert wurden (z. B. beim Start angelegte Regeln).
      if (res?.data && !dirtyRef.current) { const neu = res.shared ? mergeShared(sessionRef.current.data, res.shared) : res.data; applyMerged(neu); await saveVault(sessionRef.current, neu); }
    } catch (e) { console.warn("Sync (pull) fehlgeschlagen:", e.message); }
  }, [applyMerged]);

  // Shopify-Feed (Stornos/Refunds/Anfragen) vom Hub laden.
  const refreshFeed = useCallback(async () => {
    if (!sessionRef.current?.tenantId) return;
    setFeedBusy(true);
    try { const f = await getFeed(sessionRef.current); if (f) setFeed(f); }
    catch (e) { console.warn("Feed laden fehlgeschlagen:", e.message); }
    finally { setFeedBusy(false); }
  }, []);

  // Kunde: prüfen, ob der Support Zugang angefragt hat (nicht in Support-Sitzungen).
  const refreshSupport = useCallback(async () => {
    const s = sessionRef.current;
    if (!s?.tenantId || s.currentUser?.support) return;
    try {
      const st = await customerStatus(s);
      setSupportStatus(st);
      if ((st.requests || []).length > 0) setShowApproval(true);
    } catch { /* offline egal */ }
  }, []);

  // Vendor: Support-Sitzung betreten/verlassen.
  const enterSupport = useCallback((supportSession) => {
    setSession(supportSession); sessionRef.current = supportSession;
    setFeed(null); setSupportStatus(null); setShowApproval(false); setTab("start");
  }, []);
  const exitSupport = useCallback(async () => {
    const real = await restoreSession();
    if (real) { setSession(real); sessionRef.current = real; setTab("start"); if (real.tenantId) { refreshFeed(); } }
    else { lock(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshFeed]);

  // Auto-Pull: aktuellen Cloud-Stand automatisch holen, wenn das Fenster wieder
  // in den Fokus kommt und alle 60 s – aber nur, wenn nichts Ungespeichertes
  // offen ist (sonst würden Eingaben überschrieben). Niemand muss „synchronisieren" klicken.
  useEffect(() => {
    if (!session || !session.tenantId) return;
    const maybePull = () => { if (!dirty && document.visibilityState === "visible") pullQuiet(); };
    window.addEventListener("focus", maybePull);
    document.addEventListener("visibilitychange", maybePull);
    const id = setInterval(maybePull, 60000);
    return () => {
      window.removeEventListener("focus", maybePull);
      document.removeEventListener("visibilitychange", maybePull);
      clearInterval(id);
    };
  }, [session, dirty, pullQuiet]);

  // Selbstheilender Push: kam eine gespeicherte Änderung nicht am Hub an (kurzer Netz-Aussetzer,
  // App zu schnell geschlossen), wird sie automatisch erneut hochgeladen – per Timer, bei erneutem
  // Fenster-Fokus und sobald wieder Netz da ist. Beim Start einmal flushen, falls lokal etwas
  // gespeichert, aber noch nicht gepusht wurde. So bleibt der geteilte Stand für ALLE Geräte aktuell.
  useEffect(() => {
    if (!session || !session.tenantId) return;
    const retry = () => { if (pendingRef.current && !dirtyRef.current) pushQuiet(); };
    pushQuiet();
    const iv = setInterval(retry, 20000);
    window.addEventListener("online", retry);
    window.addEventListener("focus", retry);
    return () => { clearInterval(iv); window.removeEventListener("online", retry); window.removeEventListener("focus", retry); };
    // Nur beim Anmelden/Mandantenwechsel neu starten – nicht bei jeder Änderung,
    // sonst würde jede ungespeicherte Änderung sofort an den Hub gehen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.tenantId, pushQuiet]);

  // Standard: Änderung wird nur im Speicher gehalten und als "ungespeichert"
  // markiert (Speichern-Button erscheint). Mit immediate=true sofort sichern.
  const updateData = useCallback((mutator, immediate = false, wer = "") => {
    const prev = sessionRef.current;
    if (!prev) return;
    const nextData = mutator(prev.data);
    const next = { ...prev, data: nextData };
    sessionRef.current = next;
    setSession(next);
    if (immediate) {
      saveVault(next, nextData).then(() => { setDirty(false); setDirtyCount(0); setSaveErr(""); flashSaved(); pendingRef.current = true; pushQuiet(); })
        .catch((e) => {
          console.error("Lokales Speichern fehlgeschlagen", e);
          // Der geteilte Stand (z. B. „bezahlt"/Archiv) muss trotzdem zu den Kollegen – Hub-Push nicht davon abhängig machen.
          setDirty(false); setDirtyCount(0); pendingRef.current = true; pushQuiet();
          setSaveErr(`Speichern auf diesem Gerät fehlgeschlagen (${e?.name || e?.message || "Fehler"}). Die Änderung wird trotzdem an die Cloud übertragen – bitte iou.fm aktualisieren.`);
        });
    } else {
      // Diagnose: wer setzt „ungespeichert“ und was hat sich geändert (nur Bereichsnamen).
      merken({ wer: wer || aufrufer(), bereiche: geaenderteBereiche(prev.data, nextData) });
      setDirty(true);
      setDirtyCount((n) => n + 1);
    }
  }, [flashSaved, pushQuiet]);

  const commit = useCallback(() => {
    const s = sessionRef.current;
    if (!s) return;
    saveVault(s, s.data).then(() => { setDirty(false); setDirtyCount(0); setSaveErr(""); flashSaved(); pendingRef.current = true; pushQuiet(); })
      .catch((e) => {
        console.error("Lokales Speichern fehlgeschlagen", e);
        setDirty(false); setDirtyCount(0); pendingRef.current = true; pushQuiet();
        setSaveErr(`Speichern auf diesem Gerät fehlgeschlagen (${e?.name || e?.message || "Fehler"}). Die Änderungen werden trotzdem an die Cloud übertragen – bitte iou.fm aktualisieren.`);
      });
  }, [flashSaved, pushQuiet]);

  // Zahlungs-Register: Was irgendein Gerät bezahlt (SEPA-Datei erstellt) hat, wandert hier auf
  // JEDEM Gerät ins Archiv – unabhängig davon, ob das große Sync-Dokument angekommen ist.
  // Läuft beim Anmelden, alle 30 s und bei Fenster-Fokus.
  const registerBusy = useRef(false);
  const syncRegister = useCallback(async () => {
    const s = sessionRef.current;
    if (!s?.tenantId || s.currentUser?.support || registerBusy.current) return;
    registerBusy.current = true;
    try {
      const { entries, batches } = await fetchRegister(s);
      const hits = await registerHits(s, sessionRef.current.data, entries);
      const neueLaeufe = await fetchMissingBatches(s, sessionRef.current.data, batches);
      const vorher = sessionRef.current.data;
      if (applyHits(vorher, hits) === vorher && !neueLaeufe.length) return;
      // Sofort speichern + hochladen. Ungespeicherte Eingaben bleiben erhalten (sie werden mitgespeichert).
      updateData((d) => {
        const da = new Set((d.batches || []).map((b) => b.id));
        const plus = neueLaeufe.filter((b) => !da.has(b.id));
        const mit = plus.length ? { ...d, batches: [...plus, ...(d.batches || [])] } : d;
        return applyHits(mit, hits);
      }, true);
      if (hits.size) toast(`✓ ${hits.size} Position${hits.size === 1 ? "" : "en"} mit erstellter SEPA-Datei ins Archiv verschoben.`);
    } catch { /* offline → nächster Versuch */ }
    finally { registerBusy.current = false; }
  }, [updateData]);
  useEffect(() => {
    if (!session?.tenantId) return;
    syncRegister();
    const iv = setInterval(syncRegister, 30000);
    window.addEventListener("focus", syncRegister);
    return () => { clearInterval(iv); window.removeEventListener("focus", syncRegister); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.tenantId, syncRegister]);

  // Einmaliges Aufräumen: Kopien früherer Layout-Importe („… (Import)“) entfernen, sobald Daten da sind.
  // Läuft nur ohne ungespeicherte Änderungen und speichert sofort, damit alle Geräte den bereinigten Stand bekommen.
  const layoutsStand = session?.data?.layouts;
  useEffect(() => {
    const s = sessionRef.current;
    if (!s?.data || dirtyRef.current || s.currentUser?.support) return;
    if (importKopienAufraeumen(s.data) !== s.data) updateData((d) => importKopienAufraeumen(d), true);
  }, [layoutsStand, updateData]);

  function lock() {
    // window.confirm gibt es in der Desktop-WebView nicht – daher beim Abmelden
    // ungespeicherte Änderungen sicherheitshalber speichern (kein Datenverlust).
    const s = sessionRef.current;
    const finish = () => { clearSession(); setSession(null); sessionRef.current = null; setDirty(false); };
    if (dirty && s) saveVault(s, s.data).then(finish).catch(finish);
    else finish();
  }

  const addUser = useCallback(async (username, password, role) => {
    const users = await vaultAddUser(sessionRef.current, username, password, role);
    setSession((s) => (s ? { ...s, users } : s));
    if (sessionRef.current) sessionRef.current = { ...sessionRef.current, users };
  }, []);
  const removeUser = useCallback(async (username) => {
    const users = await vaultRemoveUser(sessionRef.current, username);
    setSession((s) => (s ? { ...s, users } : s));
    if (sessionRef.current) sessionRef.current = { ...sessionRef.current, users };
  }, []);

  // In iou.fm getätigte Erstattungen (ohne IBAN) für den Buchhalter-Export melden.
  const bookAppRefunds = useCallback(async (refunds) => {
    await pushAppRefunds(sessionRef.current, refunds);
    refreshFeed();
  }, [refreshFeed]);

  // Einmaliger Backfill: vorhandene Erstattungs-Batches (letzte ~3 Monate) nachmelden.
  const backfillAppRefunds = useCallback(async (sess) => {
    if (!sess?.tenantId || sess.currentUser?.support) return;
    const since = new Date(Date.now() - 95 * 864e5).toISOString().slice(0, 10);
    const summaries = [];
    for (const b of (sess.data?.batches || [])) {
      if (b.kind !== "erstattung") continue;
      const date = (b.execDate || b.createdAt || "").slice(0, 10);
      if (date && date < since) continue;
      for (const p of (b.payments || [])) {
        const m = String(p.purpose || "").match(/^Erstattung\s+(\S+)\s*(.*)$/i);
        summaries.push({
          orderNumber: m ? m[1].replace(/^#/, "") : "", customer: p.name || "",
          event: m ? m[2].trim() : "", purpose: p.purpose || "", amountCents: p.amountCents, date, currency: "EUR",
        });
      }
    }
    if (summaries.length) { try { await pushAppRefunds(sess, summaries); refreshFeed(); } catch { /* egal */ } }
  }, [refreshFeed]);

  // Nach dem Anmelden den aktuellen Cloud-Stand + Shopify-Feed holen.
  const onUnlock = useCallback((s) => {
    setSession(s); sessionRef.current = s;
    if (s.tenantId) { pullQuiet(); refreshFeed(); refreshSupport(); backfillAppRefunds(s); }
  }, [pullQuiet, refreshFeed, refreshSupport, backfillAppRefunds]);

  // Status/Manueller Refresh für die Stammdaten-Oberfläche (Sync läuft automatisch).
  const sync = useMemo(() => ({
    company: session?.company || "",
    run: async () => { await pullQuiet(); await pushQuiet(); },
  }), [session, pullQuiet, pushQuiet]);

  // Shopify-Integration (nur Admin): Server-Konfig + manueller Abgleich.
  const shopify = useMemo(() => ({
    getIntegration: () => getIntegration(sessionRef.current),
    save: (cfg) => saveIntegration(sessionRef.current, cfg),
    connect: (shop) => shopifyOAuthStart(sessionRef.current, shop),
    syncNow: async () => { const r = await triggerSync(sessionRef.current); await refreshFeed(); return r; },
  }), [refreshFeed]);

  const accountant = useMemo(() => ({
    get: () => getAccountant(sessionRef.current),
    save: (cfg) => saveAccountant(sessionRef.current, cfg),
    sendNow: (month) => sendAccountantNow(sessionRef.current, month),
    sendTest: (month, an) => sendAccountantNow(sessionRef.current, month, { test: true, an }),
  }), []);

  // Belege per E-Mail (Inbox-Adresse, Weiterleitung, Archiv).
  const inbox = useMemo(() => ({
    get: () => getInbox(sessionRef.current),
    save: (cfg) => saveInbox(sessionRef.current, cfg),
    clearConfirm: () => saveInbox(sessionRef.current, { clearDatevConfirm: true }),
    clearNotices: () => saveInbox(sessionRef.current, { clearDatevNotices: true }),
    belege: () => getBelege(sessionRef.current),
    files: (beId) => getBelegFiles(sessionRef.current, beId),
    openFile: (beId, name) => openBelegFile(sessionRef.current, beId, name),
    fileBytes: (beId, name) => fetchBelegFileBytes(sessionRef.current, beId, name),
    // Test-E-Mails (z. B. Test-Belegversand) nur an die eigene Adresse, über den Hub.
    testMail: (p) => sendeMail(sessionRef.current, p),
    warteAufZustellung: (id) => warteAufZustellung(sessionRef.current, id),
  }), []);

  // Belegversand: Ist ein eigenes Postfach verbunden (Desktop-App), gehen Belege von DORT an
  // Steuerberater UND DATEV (DATEV Upload Mail akzeptiert nur den echten Umschlag-Absender).
  // Ohne Postfach wie bisher über den Hub (nur Steuerberater).
  const belegEmpfaenger = useCallback(async () => {
    const c = await getInbox(sessionRef.current);
    return [c.belegEmail, c.datevEmail];
  }, []);
  const sendBelegeRouted = useCallback(async (payload) => {
    const d = sessionRef.current?.data || {};
    if (!postfachAktiv(d)) return sendInvoiceBelege(sessionRef.current, payload);
    const res = await belegeVersenden({ konto: d.mailKonto, empfaenger: await belegEmpfaenger(), files: payload.files, betreff: payload.subject, text: payload.text });
    if (res.fehler.length) toastError("Teilweise nicht gesendet: " + res.fehler.join(" · "));
    return res;
  }, [belegEmpfaenger]);
  const sendRechnungBelegeRouted = useCallback(async (batchId) => {
    const d = sessionRef.current?.data || {};
    if (!postfachAktiv(d)) return sendRechnungBelege(sessionRef.current, batchId);
    const files = await getRechnungBelegeFiles(sessionRef.current, batchId);
    if (!files.length) throw new Error("Für diesen Lauf sind keine Belege gespeichert (vor diesem Update erstellt?).");
    const res = await belegeVersenden({ konto: d.mailKonto, empfaenger: await belegEmpfaenger(), files, betreff: `Rechnungsbelege (${files.length})` });
    if (res.fehler.length) toastError("Teilweise nicht gesendet: " + res.fehler.join(" · "));
    return res;
  }, [belegEmpfaenger]);

  // Eingegangene Belege automatisch an DATEV (über das eigene Postfach). Läuft mit dem Mail-Abgleich.
  const datevFwdBusy = useRef(false);
  const forwardInboxToDatev = useCallback(async () => {
    const s = sessionRef.current; const d = s?.data || {};
    // Läuft ein Durchgang noch (z. B. hängender Mailserver), höchstens 3 Minuten warten – sonst bliebe die Weiterleitung für immer stehen.
    if (!s?.tenantId || s.currentUser?.support || !postfachAktiv(d)) return;
    if (datevFwdBusy.current && Date.now() - datevFwdBusy.current < 180000) return;
    datevFwdBusy.current = Date.now();
    try {
      const c = await getInbox(s);
      if (!c.autoForward || !c.datevEmail) return;
      // Startzeitpunkt fehlt (z. B. Haken/Adresse gesetzt, bevor das Postfach verbunden war, oder auf einem
      // anderen Gerät gespeichert): jetzt setzen statt still nichts zu tun. Ab dann gehen neue Belege an DATEV.
      if (!d.config?.datevForwardSince) {
        updateData((dd) => (dd.config?.datevForwardSince ? dd : { ...dd, config: { ...(dd.config || {}), datevForwardSince: new Date().toISOString() } }), true);
        toast("📤 Automatische DATEV-Weiterleitung ist aktiv: neu eingehende Belege gehen ab jetzt an DATEV.");
        return;
      }
      // Leitet der Server schon selbst weiter (Postfach dort hinterlegt), macht die App nichts – sonst käme alles doppelt.
      if (c.serverPostfach) return;
      const r = await eingangAnDatev({ konto: d.mailKonto, datevEmail: c.datevEmail, since: d.config.datevForwardSince, sentIds: d.datevSentIds || [], mailbox: inbox });
      if (r.erledigt.length) updateData((dd) => ({ ...dd, datevSentIds: Array.from(new Set([...(dd.datevSentIds || []), ...r.erledigt])).slice(-5000) }), true);
      if (r.gesendet) toast(`📤 ${r.gesendet} Beleg${r.gesendet === 1 ? "" : "e"} an DATEV verschickt (vom Mailserver angenommen).`);
      if (r.fehler.length) toastError("DATEV-Weiterleitung: " + r.fehler[0]);
    } catch { /* offline → beim nächsten Mal */ }
    finally { datevFwdBusy.current = false; }
  }, [inbox, updateData]);

  // Per E-Mail weitergeleitete Rechnungen automatisch im Hintergrund einlesen – sobald sie
  // eingehen, nicht erst beim Öffnen des Rechnungen-Tabs. Idempotent (Dubletten-/Seen-Schutz).
  const mailSyncBusy = useRef(false);
  const syncMailInvoices = useCallback(async () => {
    const s = sessionRef.current;
    if (!s?.tenantId || s.currentUser?.support || mailSyncBusy.current) return;
    mailSyncBusy.current = true;
    try {
      const d = s.data || {};
      const { newRows, newSeen } = await fetchMailInvoices({
        mailbox: inbox, invoices: d.invoices || [], creditors: d.creditors || {},
        accounts: d.accounts || [], seenIds: d.invoiceMailSeen || [], batches: d.batches || [],
      });
      if (newRows.length || newSeen.length) {
        updateData((dd) => ({
          ...dd,
          invoices: [...newRows, ...(dd.invoices || [])],
          invoiceMailSeen: [...((dd.invoiceMailSeen) || []), ...newSeen].slice(-3000),
        }), true);
        if (newRows.length) toast(`📥 ${newRows.length} neue Rechnung${newRows.length === 1 ? "" : "en"} per E-Mail eingegangen – bitte im Rechnungen-Tab prüfen.`);
      }
    } catch { /* offline → beim nächsten Mal */ }
    finally { mailSyncBusy.current = false; }
  }, [inbox, updateData]);

  useEffect(() => {
    if (!session?.tenantId) return;
    const tick = () => { syncMailInvoices(); forwardInboxToDatev(); };
    const t = setTimeout(tick, 1500);          // kurz nach Login
    const iv = setInterval(tick, 90 * 1000);   // danach laufend
    const onFocus = () => tick();              // beim Zurückkommen ins Fenster
    window.addEventListener("focus", onFocus);
    return () => { clearTimeout(t); clearInterval(iv); window.removeEventListener("focus", onFocus); };
  }, [session?.tenantId, syncMailInvoices, forwardInboxToDatev]);

  // Open Banking: Bankumsätze im eingestellten Intervall abrufen (nur installierte App, kein Demo).
  useOpenBankingAuto({ enabled: !!session?.tenantId && !!session?.data?.config?.modules?.kreislauf && !ownerView?.demo, data: session?.data, updateData, session });

  // Abo/Lizenz-Aktionen für die Stammdaten-Oberfläche.
  const billing = useMemo(() => ({
    get: () => getLicense(sessionRef.current),
    checkout: (plan, addons) => startCheckout(sessionRef.current, plan, undefined, addons),
    addons: (a) => setAddons(sessionRef.current, a),
    portal: () => openPortal(sessionRef.current),
    seats: (packs) => setSeatPacks(sessionRef.current, packs),
    claimOwner: (ownerId) => claimOwner(sessionRef.current, ownerId),
    customers: () => getOwnerCustomers(sessionRef.current),
    open: openExternal,
    refresh: refreshLicense,
    warten: aufAboWarten,
  }), [refreshLicense, aufAboWarten]);

  const UpdateBanner = () => update ? (
    <div className="update-banner">
      <span>🔄 Neue Version <strong>{update.version}</strong> verfügbar.</span>
      <button className="btn small" disabled={updating} onClick={() => { runUpdate().catch(() => {}); }}>
        {updating ? "Installiere…" : "Jetzt aktualisieren"}
      </button>
      <button className="link-btn" onClick={() => setUpdate(null)}>später</button>
      {updErr && <span style={{ opacity: 0.85 }}>· Fehler: {updErr}</span>}
    </div>
  ) : null;

  // Vollbild-Loader während der Aktualisierung (Download/Installation/Neustart).
  const UpdatingOverlay = () => updating ? (
    <div className="update-overlay">
      <div className="spinner" />
      <div className="update-overlay-text">Einen Moment bitte – die App wird auf den neuesten Stand gebracht…</div>
      <div className="update-overlay-sub">Die App startet gleich automatisch neu.</div>
    </div>
  ) : null;

  if (restoring) {
    return <><UpdatingOverlay /><div className="lock-screen"><div className="muted">Wird entsperrt…</div></div></>;
  }
  if (!session) {
    return <><UpdatingOverlay /><UpdateBanner />
      <LockScreen update={update} updReady={updChecked} onUpdate={runUpdate} onUnlock={onUnlock} branding={branding} /></>;
  }

  // Vendor-Owner: NUR das per OWNER_ID freigeschaltete Anbieter-Konto (nicht jeder Mandanten-
  // Gründer!). Nur dieses Konto hat Vendor-Rechte: Support-Login in andere Konten + Modus-Vorschau.
  const inSupport = session.currentUser.support === true; // Vendor in fremdem Kundenkonto
  const isOwner = !!license?.isOwnerTenant && !inSupport;
  const ov = isOwner ? ownerView : { asUser: false, payout: null, rechnung: null, demo: false };
  const demoMode = !!ov.demo;
  // Verschlüsselter Blob-Speicher für Kreislauf (Logo, Briefpapier, Beleg-PDFs); im Demo-Modus aus.
  const kreislaufBlobs = demoMode ? null : kreislaufBlobsRef.current;
  const data = demoMode ? DEMO_DATA : session.data;
  const effUpdateData = demoMode ? () => {} : updateData; // im Demo-Modus nichts speichern
  const payoutMode = ov.payout || data.config?.payoutMode || "erstattung";
  const payoutLabel = payoutMode === "sammel" ? "Sammelüberweisung" : "Erstattungen";
  const setupDone = !!data.config?.setupComplete;
  const isAdmin = (session.currentUser.role === "admin") && !ov.asUser;
  const rechnungOn = ov.rechnung != null ? ov.rechnung : !!data.config?.modules?.rechnung;
  const rechnungZahlungOn = !!data.config?.modules?.rechnungZahlung;
  const kreislaufOn = !!data.config?.modules?.kreislauf;
  // Navigation: eine Modul-Liste für Seitenleiste, Handy-Leiste und Kacheln.
  const navCtx = { isAdmin, isOwner, kreislaufOn, rechnungOn, rechnungZahlungOn, payoutLabel };
  const aktTab = tab === "mehr" || istErlaubt(tab, navCtx) ? tab : "start";
  const seitenTitel = aktTab === "mehr" ? "Mehr" : aktTab === "einstellungen" ? "Einstellungen" : (alleZiele(navCtx).find((z) => z.id === aktTab)?.label || "");
  const geheZu = setTab;
  const neueRechnung = (art = "rechnung", kundeId = "") => {
    if (!kreislaufOn) return;
    const jetzt = Date.now();
    if (jetzt - neuZeitRef.current < 1500) return; // zweiter Klick eines Doppelklicks legt keinen zweiten Entwurf an
    neuZeitRef.current = jetzt;
    setAuftrag({ key: Date.now() + Math.random(), typ: "neu", art, kundeId });
    setTab("ar");
  };
  const entwurfOeffnen = (id) => { setAuftrag({ key: Date.now() + Math.random(), typ: "oeffnen", id }); setTab("ar"); };
  neuRef.current = setupDone && hauptaktion(navCtx) ? () => neueRechnung("rechnung") : null;
  const ueberfaellig = kreislaufOn ? startZahlen(data).ueberfaellig.anzahl : 0;
  const navBadges = ueberfaellig ? { mahnwesen: ueberfaellig } : {};
  // Belegnummer beim Festschreiben: zentral vom Hub (lückenlos über alle Geräte); im Demo-Modus lokal.
  const nextNumber = (doc, series) => {
    if (!demoMode && sessionRef.current?.tenantId) return vergibNummer(sessionRef.current, doc, series);
    const s = (series || []).find((x) => x.id === serieForArt(doc.art));
    if (!s) return Promise.reject(new Error("Kein Nummernkreis eingerichtet."));
    const scope = counterScope(s, doc.datum);
    const n = 1 + (data.documents || []).filter((d) => d.nummer && serieForArt(d.art) === s.id && counterScope(s, d.datum) === scope).length;
    return Promise.resolve(formatNumber(s.muster, n, doc.datum));
  };
  const ebicsAllowed = licenseAllowsEbics(license); // EBICS: Zusatzmodul EBICS, Alt-Tarif Bank oder Sonderstatus

  // Lizenz-Sperre: nur wenn Durchsetzung aktiv und kein gültiges Abo/Trial (nie im Support-/Demo-Modus).
  const billingBlocked = license && license.enforce && !license.active && !inSupport && !demoMode;
  if (billingBlocked || (showPaywall && !inSupport)) {
    return (
      <>
        <UpdatingOverlay />
        <UpdateBanner />
        <Paywall
          license={license}
          onSubscribe={subscribe}
          onManage={manageBilling}
          onLogout={lock}
          onClose={billingBlocked ? undefined : () => setShowPaywall(false)}
          busy={billingBusy}
          error={billingErr}
          branding={branding}
        />
      </>
    );
  }

  const Brand = () => branding.logoUrl
    ? <img className="logo-img" src={branding.logoUrl} alt={branding.productName} />
    : <>{branding.brandText}<span>{branding.brandAccent}</span></>;

  return (
    <div className="app">
      <Toaster />
      <UpdatingOverlay />
      <UpdateBanner />
      {saveErr && (
        <div className="owner-banner" style={{ background: "rgba(255,107,107,.14)", borderColor: "rgba(255,107,107,.6)", color: "#ffb3b3" }}>
          ⚠ {saveErr}
          <button className="btn small" style={{ marginLeft: 12 }} onClick={commit}>Jetzt erneut speichern</button>
          <button className="btn small ghost" style={{ marginLeft: 8 }} onClick={() => setSaveErr("")}>ausblenden</button>
        </div>
      )}
      <div className={`shell ${setupDone ? "with-nav" : ""}`}>
      {setupDone && <Seitenleiste ctx={navCtx} tab={aktTab} onGo={geheZu} onNeu={neueRechnung} brand={<Brand />} badges={navBadges} />}
      <div className="shell-main">
      <header className="topbar">
        <div className={`brand ${setupDone ? "brand-mobile" : ""}`}><Brand /></div>
        {setupDone && <h1 className="topbar-title">{seitenTitel}</h1>}
        <div className="spacer" />
        {saved && <span className="save-indicator show">✓ Gespeichert</span>}
        {dirty && (
          <button className="btn save-btn" onClick={commit} title="Noch nicht gespeicherte Änderungen jetzt sichern">
            <Icon name="save" size={17} /><span>{dirtyCount > 1 ? "Änderungen speichern" : "Änderung speichern"}</span>
          </button>
        )}
        {syncPending && (
          <button className="lock-btn sync-btn" onClick={pushQuiet}
            title="Deine letzte Änderung ist noch nicht mit der Cloud abgeglichen (andere Geräte sehen sie evtl. noch nicht). Klicken, um es jetzt erneut zu versuchen.">
            ⟳ <span>Nicht synchronisiert</span>
          </button>
        )}
        <button className="lock-btn help-btn" onClick={openHelp} title="Bedienungsanleitung öffnen" aria-label="Bedienungsanleitung"><Icon name="help" size={17} /><span>Hilfe</span></button>
        <ProfilMenue name={session.currentUser.username} rolle={session.currentUser.role === "admin" ? "Admin" : "Mitarbeiter"}
          themeMode={effectiveTheme.mode} onTheme={() => setThemeMode(effectiveTheme.mode === "light" ? "dark" : "light")}
          onHelp={openHelp} onLock={lock} onDiagnose={async () => {
            try { await navigator.clipboard.writeText(protokollText()); toast("Diagnose kopiert – bitte an den Support schicken."); }
            catch { toastError("Kopieren nicht möglich."); }
          }} />
      </header>

      {license?.status === "trialing" && license?.active && !inSupport && (
        <div className="owner-banner" style={{ background: "linear-gradient(90deg, rgba(201,162,75,.18), rgba(201,162,75,.06))", borderColor: "rgba(201,162,75,.5)", color: "#e7c982" }}>
          Testphase – noch <strong>{license.trialDaysLeft} Tag{license.trialDaysLeft === 1 ? "" : "e"}</strong>.
          {!APPSTORE && <button className="btn small" style={{ marginLeft: 12 }} onClick={() => setShowPaywall(true)}>Jetzt abonnieren</button>}
        </div>
      )}
      {license?.needsPaymentMethod && license?.exemptUntil && !inSupport && !APPSTORE && (
        <div className="owner-banner" style={{ background: "linear-gradient(90deg, rgba(201,162,75,.18), rgba(201,162,75,.06))", borderColor: "rgba(201,162,75,.5)", color: "#e7c982" }}>
          Ab <strong>{new Date(license.exemptUntil).toLocaleDateString("de-DE")}</strong> ist iou.fm für dieses Konto kostenpflichtig.
          Bitte jetzt die <strong>SEPA-Lastschrift hinterlegen</strong> – abgebucht wird erst ab diesem Tag.
          {isAdmin
            ? <button className="btn small" style={{ marginLeft: 12 }} onClick={() => subscribe("usage")} disabled={!!billingBusy}>{billingBusy === "checkout" ? "Öffne…" : "Lastschrift hinterlegen"}</button>
            : <span> Das kann nur ein Admin.</span>}
        </div>
      )}
      {license && license.status === "past_due" && !inSupport && (
        <div className="owner-banner" style={{ background: "rgba(255,107,107,.12)", borderColor: "rgba(255,107,107,.5)", color: "#ffb3b3" }}>
          Zahlung offen – bitte das Zahlungsmittel prüfen.
          {!APPSTORE && <button className="btn small" style={{ marginLeft: 12 }} onClick={manageBilling} disabled={!!billingBusy}>Abo verwalten</button>}
        </div>
      )}

      {bioOffer && !inSupport && (
        <div className="owner-banner" style={{ background: "linear-gradient(90deg, rgba(61,220,151,.16), rgba(61,220,151,.06))", borderColor: "rgba(61,220,151,.5)", color: "#7ef0bd" }}>
          Schneller anmelden: <strong>Touch ID / Windows Hello</strong> für dieses Gerät aktivieren?
          <button className="btn small" style={{ marginLeft: 12 }} onClick={async () => {
            try { await enableBiometric(sessionRef.current); setBioOffer(false); } catch (e) { setUpdErr("Biometrie konnte nicht aktiviert werden: " + (e.message || "")); }
          }}>Aktivieren</button>
          <button className="btn small ghost" style={{ marginLeft: 8 }} onClick={() => setBioOffer(false)}>Später</button>
        </div>
      )}

      {inSupport && (
        <div className="support-banner">
          ⚠ SUPPORT-SITZUNG im Kundenkonto „{session.company || session.tenantId}"
          {session.supportGrant?.expiresAt ? ` · gültig bis ${new Date(session.supportGrant.expiresAt).toLocaleString("de-DE")}` : ""}
          <button className="btn small" style={{ marginLeft: 12 }} onClick={exitSupport}>Sitzung beenden</button>
        </div>
      )}

      {isOwner && (ov.asUser || ov.payout || ov.rechnung != null || ov.demo) && (
        <div className="owner-banner">
          Owner-Vorschau aktiv{ov.demo ? " · Demo-Daten" : ""}{ov.asUser ? " · Ansicht: Mitarbeiter" : ""}
          {ov.payout ? ` · ${ov.payout === "sammel" ? "Sammelüberweisung" : "Erstattungen"}` : ""}
          {ov.rechnung != null ? ` · Rechnungsprüfung ${ov.rechnung ? "an" : "aus"}` : ""} — keine echten Daten betroffen.
        </div>
      )}

      <main className="main">
        {!setupDone ? (
          isAdmin ? (
            <Setup data={data} updateData={updateData}
              onComplete={() => updateData((d) => ({ ...d, config: { ...(d.config || {}), setupComplete: true } }), true)} />
          ) : (
            <div className="card muted" style={{ textAlign: "center", padding: 48 }}>
              Die App wird gerade von einem Administrator eingerichtet. Bitte später erneut anmelden.
            </div>
          )
        ) : (
          <>
            {aktTab === "start" && <Start data={data} ctx={navCtx} userName={session.currentUser.username} onGo={geheZu} onNeu={neueRechnung} onOeffnen={entwurfOeffnen} />}
            {aktTab === "mehr" && <MehrSeite ctx={navCtx} onGo={geheZu} />}
            {aktTab === "einstellungen" && <EinstellungenSeite ctx={navCtx} onGo={geheZu} />}
            {aktTab === "lohn" && isAdmin && <Lohn data={data} updateData={effUpdateData} canPay={isAdmin} ebicsAllowed={ebicsAllowed} />}
            {aktTab === "erstattung" && <Erstattungen data={data} updateData={effUpdateData} profile={payoutMode} canPay={isAdmin} feed={feed} onAppRefunds={demoMode ? null : bookAppRefunds} userName={session.currentUser.username} ebicsAllowed={ebicsAllowed} onRegisterPaid={demoMode ? null : (p) => registerPaid(sessionRef.current, p)} />}
            {aktTab === "rechnung" && rechnungOn && <Rechnungspruefung data={data} updateData={effUpdateData} />}
            {aktTab === "rechnungen" && rechnungZahlungOn && <Rechnungen data={data} updateData={effUpdateData} canPay={isAdmin} userName={session.currentUser.username} ebicsAllowed={ebicsAllowed} onSendBelege={demoMode ? null : sendBelegeRouted} onUploadBelege={demoMode ? null : (batchId, files) => uploadRechnungBelege(sessionRef.current, batchId, files)} onSendRechnungBelege={demoMode ? null : sendRechnungBelegeRouted} mailbox={demoMode ? null : inbox} onRegisterPaid={demoMode ? null : (p) => registerPaid(sessionRef.current, p)} />}
            {kreislaufOn && !demoMode && <AutomatikHintergrund session={session} data={data} updateData={effUpdateData} blobs={kreislaufBlobs} />}
            {KREISLAUF_SEITEN[aktTab] && kreislaufOn && <Kreislauf key={aktTab} sub={KREISLAUF_SEITEN[aktTab]} gehe={(k) => geheZu(tabFuerKreislauf(k))}
              auftrag={aktTab === "ar" ? auftrag : null} onAuftragErledigt={() => setAuftrag(null)}
              data={data} updateData={effUpdateData} canPay={isAdmin} userName={session.currentUser.username} onNextNumber={nextNumber} blobs={kreislaufBlobs} pruefeKosit={demoMode ? null : (xml) => validateWithKosit(sessionRef.current, xml)} sendeMail={demoMode ? null : (p) => sendeMail(sessionRef.current, p)} session={demoMode ? null : session} />}
            {aktTab === "anfragen" && <Anfragen feed={feed} onRefresh={refreshFeed} busy={feedBusy} />}
            {aktTab === "stornos" && <Stornos feed={feed} canPay={isAdmin} onRefresh={refreshFeed} busy={feedBusy} />}
            {aktTab === "steuerexport" && isAdmin && <SteuerberaterExport data={data} session={demoMode ? null : session} feed={feed} blobs={kreislaufBlobs} inbox={demoMode ? null : inbox} isAdmin={isAdmin} firmenname={session.company || ""} />}
            {aktTab === "archiv" && <Archiv data={data} canPay={isAdmin} onSendRechnungBelege={demoMode ? null : sendRechnungBelegeRouted} />}
            {aktTab === "rechnungsarchiv" && isAdmin && <Archiv nur="rechnung" data={data} canPay={isAdmin} onSendRechnungBelege={demoMode ? null : sendRechnungBelegeRouted} mailbox={demoMode ? null : inbox} />}
            {aktTab === "belege" && <Belege data={data} updateData={effUpdateData} inbox={demoMode ? null : inbox} canPay={isAdmin} />}
            {aktTab === "bestellungen" && <Bestellungen session={demoMode ? null : session} data={data} updateData={effUpdateData} blobs={kreislaufBlobs} kreislaufOn={kreislaufOn} onOeffnen={entwurfOeffnen} extras={(license?.extras || []).filter((e) => e.an).map((e) => e.id)} />}
            {aktTab === "extras" && isAdmin && <Extras session={demoMode ? null : session} license={demoMode ? null : license} refreshLicense={refreshLicense} isOwner={isOwner && !demoMode} firma={data.company || {}} userName={session.currentUser.username} />}
            {aktTab === "versand" && <Versand load={demoMode ? null : () => getFulfillments(sessionRef.current)} />}
            {aktTab === "stammdaten" && isAdmin && (
              <Stammdaten data={data} updateData={effUpdateData} sync={sync} shopify={shopify} accountant={accountant}
                billing={billing} license={license} ebicsAllowed={ebicsAllowed} tenantId={session.tenantId} inbox={inbox}
                themeMode={effectiveTheme.mode} onThemeMode={setThemeMode}
                auth={{ currentUser: session.currentUser, users: session.users, addUser, removeUser }} />
            )}
            {aktTab === "support" && isOwner && <VendorSupport onOpenSession={enterSupport} />}
          </>
        )}
      </main>
      <Footer branding={branding} />
      </div>
      </div>
      {setupDone && <HandyLeiste ctx={navCtx} tab={aktTab} onGo={geheZu} />}
      {setupDone && aktTab !== "start" && !KREISLAUF_SEITEN[aktTab]?.match(/^(firma|gestaltung|automatik|datev)$/) && <NeuKnopf ctx={navCtx} onNeu={neueRechnung} className="fab" />}

      {isOwner && !inSupport && (
        <OwnerPanel view={ownerView} setView={setOwnerView}
          payoutMode={session.data.config?.payoutMode || "erstattung"}
          rechnungOn={!!session.data.config?.modules?.rechnung} />
      )}
      {showApproval && !inSupport && supportStatus && (
        <SupportApprovalModal session={session} status={supportStatus}
          onClose={() => setShowApproval(false)} onChanged={refreshSupport} />
      )}
    </div>
  );
}
