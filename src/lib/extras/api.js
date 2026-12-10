// Kunden-Extras: Aufrufe an den Hub (server/extras.mjs).
import { HUB_URL } from "../../config.js";

const api = (p) => HUB_URL.replace(/\/+$/, "") + p;
const auth = (s) => ({ Authorization: `Bearer ${s.accessKey}` });

async function rufe(session, pfad, payload) {
  const r = await fetch(api(`/api/tenants/${session.tenantId}${pfad}`), payload === undefined
    ? { headers: auth(session) }
    : { method: "POST", headers: { ...auth(session), "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error && !/^[a-z_]+$/.test(j.error) ? j.error : r.status === 403 ? "Nur im Owner-Konto verfügbar." : `Fehler (${r.status}).`);
  return j;
}

export const extraSchalten = (session, id, an) => rufe(session, "/extras/schalten", { id, an });
export const extraAnfragen = (session, daten) => rufe(session, "/extras/anfrage", daten);
export const ownerExtrasLaden = (session) => rufe(session, "/owner/extras");
export const ownerExtraFreigeben = (session, tenantId, extraId, frei) => rufe(session, "/owner/extras", { tenantId, extraId, frei });
export const ownerAnfrageErledigt = (session, anfrageId, erledigt) => rufe(session, "/owner/extras/erledigt", { anfrageId, erledigt });
