// Bank-Vorlagen für die EBICS-Einrichtung.
//
// Zweck: Der Kunde wählt seine Bank, und iou.fm erklärt genau für diese Bank,
// (1) welche Werte im „Brief deiner Bank" stehen, (2) wohin der unterschriebene
// INI-Brief geht und (3) wie lange die Freischaltung dauert.
//
// Quellen: Recherche „EBICS Initialisierung je Bank" (Dez. 2026), u. a. Commerzbank
// DFÜ-Bedingungen + GPP „First steps", Bankparameterbrief Commerzbank (06/2026),
// Berliner Volksbank / Gestalterbank (MULTIVIA), DKB-Hilfeseite, Haspa, HVB UC eBanking.
// Host-ID/URL werden NUR vorbelegt, wenn sie öffentlich für ALLE Kunden der Gruppe gelten.
// Maßgeblich bleibt immer der Brief der Bank – die App weist darauf hin.

export const INI_DEADLINE_DAYS = 10;

export const EBICS_BANKS = [
  {
    id: "commerzbank",
    name: "Commerzbank",
    hostId: "",             // steht im Bankparameterbrief (z. B. CBKEBIX1) – nicht vorbelegen
    url: "",                // steht im Bankparameterbrief
    hostHint: "z. B. CBKEBIX1 (siehe Brief „Bankparameter für die Nutzung EBICS“)",
    urlHint: "z. B. https://ebicsveu.commerzbank.com/ebicsweb/ebicsweb",
    iniLetter: true,
    delivery: {
      email: "die INI-Adresse aus deinem Bankbrief (z. B. ini@commerzbank.com)",
      fax: "+49 (0)69 40565 2785",
      post: "ComTS Mitte GmbH, DARWIN Scanning, Auftragstyp 22170, 99077 Erfurt",
      note: "Am schnellsten per E-Mail-Scan oder Fax. Trag auf dem Brief deine E-Mail oder Faxnummer für die Rückmeldung ein.",
    },
    activation: "meist ca. 30 Minuten zu Geschäftszeiten nach Eingang des Briefs",
    deadlines: "Erst-Initialisierung innerhalb von 60 Tagen, INI-Brief innerhalb von 10 Kalendertagen, Abschaltung nach 180 Tagen ohne Nutzung",
    hashBlocks: "Brief zeigt drei Blöcke: „H003 und H004“, „H005 mit Schlüsseln“, „H005 mit Zertifikaten“.",
    hotline: "069 5 8000 9000",
  },
  {
    id: "sparkasse",
    name: "Sparkasse",
    hostId: "",             // je Institut verschieden (z. B. G83-ELKO)
    url: "",
    hostHint: "je Sparkasse verschieden, endet oft auf „-ELKO“ (siehe Bankparameterblatt)",
    urlHint: "steht auf deinem Bankparameterblatt",
    iniLetter: true,
    delivery: {
      post: "an deine Sparkasse (oft liegt ein Rückumschlag bei)",
      note: "Ob ein Scan per E-Mail reicht, entscheidet deine Sparkasse – im Zweifel per Post.",
    },
    activation: "meist 24–48 Stunden nach Eingang des Briefs",
    hashBlocks: "Prüfwerte der Bankschlüssel stehen auf dem Bankparameterblatt.",
  },
  {
    id: "volksbank",
    name: "Volksbank / Raiffeisenbank",
    hostId: "MULTIVIA",
    url: "https://ebics.multivia-suite.de/ebicsweb/ebicsweb",
    hostHint: "MULTIVIA (gilt für alle Volks- und Raiffeisenbanken)",
    urlHint: "https://ebics.multivia-suite.de/ebicsweb/ebicsweb (die alte fiducia-Adresse nicht mehr nutzen)",
    iniLetter: true,
    delivery: {
      post: "an deine Volksbank (Adresse im EBICS-Vertrag)",
      note: "Viele Volksbanken nehmen den Brief auch über das Online-Banking-Postfach an.",
    },
    activation: "meist wenige Werktage nach Eingang des Briefs",
    hashBlocks: "Prüfwerte getrennt für ältere Versionen und für EBICS 3.0 mit Zertifikaten.",
  },
  {
    id: "dkb",
    name: "DKB",
    hostId: "D88-ELKO",
    url: "https://by8ebics.sparkasse-banking.de/ebicsweb/ebicsweb",
    hostHint: "D88-ELKO",
    urlHint: "https://by8ebics.sparkasse-banking.de/ebicsweb/ebicsweb",
    iniLetter: true,
    delivery: { post: "an die DKB (Adresse aus deinem EBICS-Brief)" },
    activation: "einige Werktage nach Eingang des Briefs",
    hashBlocks: "Die ersten Stellen der Prüfwerte kommen mit deinen Teilnehmerdaten per Brief.",
  },
  {
    id: "deutsche_bank", name: "Deutsche Bank", hostId: "", url: "",
    hostHint: "steht in deinen EBICS-Unterlagen", urlHint: "steht in deinen EBICS-Unterlagen",
    iniLetter: true, delivery: { post: "Adresse aus deinen EBICS-Unterlagen bzw. vom Firmenkundenbetreuer" },
    activation: "einige Werktage nach Eingang des Briefs",
  },
  {
    id: "postbank", name: "Postbank", hostId: "", url: "",
    hostHint: "steht in deinen EBICS-Unterlagen", urlHint: "steht in deinen EBICS-Unterlagen",
    iniLetter: true, delivery: { post: "Adresse aus deinen EBICS-Unterlagen" },
    activation: "einige Werktage nach Eingang des Briefs",
  },
  {
    id: "hvb", name: "HypoVereinsbank / UniCredit", hostId: "", url: "",
    hostHint: "steht in deinen EBICS-Unterlagen", urlHint: "steht in deinen EBICS-Unterlagen",
    iniLetter: true, delivery: { post: "Adresse aus deinen EBICS-Unterlagen (Hilfe: gtb-center@unicredit.de)" },
    activation: "einige Werktage nach Eingang des Briefs",
  },
  {
    id: "qonto", name: "Qonto", hostId: "", url: "",
    iniLetter: false, unsupported: true,
    warning: "Qonto arbeitet ohne INI-Brief, dafür mit Zertifikaten per E-Mail. Das unterstützt iou.fm noch nicht.",
  },
  {
    id: "ing", name: "ING", hostId: "", url: "",
    iniLetter: false, unsupported: true,
    warning: "Das normale ING-Business-Konto bietet kein EBICS an (nur ING Wholesale Banking). Lade die SEPA-Datei stattdessen im ING-Banking hoch.",
  },
  {
    id: "andere", name: "Andere Bank", hostId: "", url: "",
    hostHint: "steht im EBICS-Brief deiner Bank", urlHint: "steht im EBICS-Brief deiner Bank",
    iniLetter: true, delivery: { post: "Adresse aus dem EBICS-Brief deiner Bank" },
    activation: "meist einige Werktage nach Eingang des Briefs",
  },
];

export function getEbicsBank(id) {
  return EBICS_BANKS.find((b) => b.id === id) || null;
}

// Erkennt die Bank aus bereits gespeicherten Werten (Altbestand ohne bankId).
export function guessEbicsBankId(cfg = {}) {
  if (cfg.bankId && getEbicsBank(cfg.bankId)) return cfg.bankId;
  const host = String(cfg.hostId || "").toUpperCase();
  const url = String(cfg.ebicsUrl || "").toLowerCase();
  const name = String(cfg.bankName || "").toLowerCase();
  if (host.startsWith("CBK") || url.includes("commerzbank") || name.includes("commerz")) return "commerzbank";
  if (host === "MULTIVIA" || url.includes("multivia") || url.includes("fiducia") || /volks|raiffeisen/.test(name)) return "volksbank";
  if (host === "D88-ELKO" || name.includes("dkb")) return "dkb";
  if (host.endsWith("-ELKO") || url.includes("sparkasse") || name.includes("sparkasse")) return "sparkasse";
  return "";
}

// Felder, die beim Wechsel auf eine Bank gesetzt werden. Vorhandene Eingaben werden
// nur überschrieben, wenn die Bank feste, öffentliche Werte hat (Volksbank, DKB).
export function applyEbicsBankPreset(cfg = {}, bankId) {
  const bank = getEbicsBank(bankId);
  if (!bank) return { bankId: "" };
  const patch = { bankId: bank.id, bankName: bank.name };
  if (bank.hostId) patch.hostId = bank.hostId;
  if (bank.url) patch.ebicsUrl = bank.url;
  return patch;
}

// Frist für den INI-Brief: 10 Kalendertage ab elektronischem Einreichen (INI/HIA).
export function iniLetterDeadline(iniSentAt, days = INI_DEADLINE_DAYS) {
  if (!iniSentAt) return null;
  const t = new Date(iniSentAt);
  if (Number.isNaN(t.getTime())) return null;
  return new Date(t.getTime() + days * 86400000);
}

export function daysLeft(deadline, now = new Date()) {
  if (!deadline) return null;
  return Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
}
