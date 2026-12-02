// Sync-Zusammenführung für die Kreislauf-Daten (wird von vault.js/mergeShared genutzt).
//
// Grundsatz: Stammdaten/Layouts -> zuletzt bearbeitete Version gewinnt (updatedAt).
// Belege -> ein festgeschriebener Beleg ist unveränderbar: sein Inhalt gewinnt IMMER gegen
// einen Entwurf, und zwischen zwei festgeschriebenen Ständen gewinnt der zuerst
// festgeschriebene Inhalt; nur Status (steigt monoton) und Zahlungen werden vereinigt.
import { STATUS_RANG } from "./documents.js";

const upd = (x) => Number(x?.updatedAt) || 0;

export function unionLatest(a = [], b = []) {
  const m = new Map();
  for (const x of a || []) if (x && x.id != null) m.set(x.id, x);
  for (const x of b || []) {
    if (!x || x.id == null) continue;
    const cur = m.get(x.id);
    if (!cur || upd(x) > upd(cur)) m.set(x.id, x);
  }
  return Array.from(m.values());
}

export const latestObject = (a, b) => (!a ? b : !b ? a : upd(b) > upd(a) ? b : a);

const unionList = (a = [], b = []) => {
  const m = new Map();
  for (const x of [...(a || []), ...(b || [])]) if (x && x.id != null && !m.has(x.id)) m.set(x.id, x);
  return Array.from(m.values());
};
const rang = (s) => STATUS_RANG[s] ?? 0;

// Mahnungen: je id vereinigen; ein Exemplar mit Versandvermerk (oder neuerem Stand) gewinnt,
// damit „per E-Mail gesendet“ von einem Gerät nicht durch den älteren Stand eines anderen verloren geht.
export function mergeMahnungen(a = [], b = []) {
  const m = new Map();
  for (const x of [...(a || []), ...(b || [])]) {
    if (!x || x.id == null) continue;
    const cur = m.get(x.id);
    if (!cur || (!cur.versand && x.versand) || (!!cur.versand === !!x.versand && upd(x) > upd(cur))) m.set(x.id, x);
  }
  return Array.from(m.values()).sort((p, q) => (p.stufe ?? 0) - (q.stufe ?? 0));
}

// DATEV-Upload-Vermerk: „ok“ schlägt „fehler“, sonst der neuere Vermerk.
const neuererUpload = (a, b) => (!a ? b : !b ? a : (a.status === "ok") !== (b.status === "ok") ? (a.status === "ok" ? a : b) : String(b.am) > String(a.am) ? b : a);

export function mergeDocument(a, b) {
  if (!a) return b; if (!b) return a;
  const la = !!a.lockedAt, lb = !!b.lockedAt;
  if (!la && !lb) return upd(b) > upd(a) ? b : a;
  let base;
  if (la && !lb) base = a;
  else if (lb && !la) base = b;
  else base = a.lockedAt <= b.lockedAt ? a : b;   // zuerst festgeschriebener Inhalt
  const other = base === a ? b : a;
  const status = !other.lockedAt ? base.status : rang(other.status) > rang(base.status) ? other.status : base.status;
  return {
    ...base,
    status,
    zahlungen: unionList(base.zahlungen, other.lockedAt ? other.zahlungen : []),
    mahnungen: mergeMahnungen(base.mahnungen, other.lockedAt ? other.mahnungen : []),
    blobs: base.blobs || other.blobs ? { ...(other.lockedAt ? other.blobs : {}), ...(base.blobs || {}) } : undefined,
    versand: base.versand || other.versand,
    datevUpload: neuererUpload(base.datevUpload, other.lockedAt ? other.datevUpload : null),
    updatedAt: Math.max(upd(a), upd(b)),
  };
}

export function mergeDocuments(a = [], b = []) {
  const m = new Map();
  for (const x of a || []) if (x && x.id != null) m.set(x.id, x);
  for (const x of b || []) if (x && x.id != null) m.set(x.id, mergeDocument(m.get(x.id), x));
  return Array.from(m.values());
}

// Zuordnungen Zahlung <-> Beleg: eine bestätigte (manuelle) Entscheidung schlägt die automatische.
export function mergeMatches(a = [], b = []) {
  const m = new Map();
  for (const x of [...(a || []), ...(b || [])]) {
    if (!x || x.id == null) continue;
    const cur = m.get(x.id);
    if (!cur) { m.set(x.id, x); continue; }
    const userX = x.bestaetigtVon && x.bestaetigtVon !== "auto";
    const userC = cur.bestaetigtVon && cur.bestaetigtVon !== "auto";
    if (userX && !userC) m.set(x.id, x);
    else if (userX === userC && upd(x) > upd(cur)) m.set(x.id, x);
  }
  return Array.from(m.values());
}

// Neue Schlüssel im geteilten Dokument + wie sie gemischt werden.
export const KREISLAUF_LIST_KEYS = ["customers", "articles", "numberSeries", "layouts", "textblocks", "mailTemplates", "automatikRegeln", "bankConnections", "bankStatements"];
export const KREISLAUF_SHARED_KEYS = ["company", "datev", "openBanking", "documents", "matches", ...KREISLAUF_LIST_KEYS];

export function mergeKreislauf(local = {}, shared = {}, alive = (x) => x) {
  const out = {};
  for (const k of KREISLAUF_LIST_KEYS) out[k] = alive(unionLatest(local[k], shared[k]));
  // Festgeschriebene Belege sind nicht löschbar: ein Lösch-Merker greift nur bei Entwürfen.
  out.documents = mergeDocuments(local.documents, shared.documents).filter((d) => d.lockedAt || alive([d]).length);
  out.matches = alive(mergeMatches(local.matches, shared.matches));
  out.company = latestObject(local.company, shared.company);
  out.datev = latestObject(local.datev, shared.datev);
  out.openBanking = latestObject(local.openBanking, shared.openBanking);
  return out;
}
