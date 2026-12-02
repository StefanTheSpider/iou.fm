// DATEV-Anbindung (Entscheidung E9): Der Hub tauscht nur Tokens, die App lädt selbst hoch.
//
// Ablauf (OAuth 2.0 Authorization Code + PKCE, OpenID Connect):
//   1. App erzeugt code_verifier/-challenge und ruft POST /api/tenants/:id/datev/start auf.
//      Der Hub merkt sich state → (Mandant, Ablaufzeit) im Arbeitsspeicher und liefert die
//      Anmelde-URL bei DATEV. Die App öffnet sie im Browser (openExternal).
//   2. DATEV leitet nach dem Login auf GET /api/datev/callback?code&state zurück. Der Hub legt
//      den Code 10 Minuten im Arbeitsspeicher ab und zeigt „Zurück zur App“.
//   3. App fragt POST /api/tenants/:id/datev/token {state, codeVerifier}. Der Hub tauscht Code +
//      Verifier + Client-Secret beim Token-Endpunkt und gibt die Tokens an die App zurück.
//      Er speichert und loggt sie NICHT. Die App legt sie Ende-zu-Ende verschlüsselt ab.
//   4. Erneuern: POST /api/tenants/:id/datev/refresh {refreshToken} – ebenfalls nur durchgereicht.
//
// Konfiguration (Railway-Variablen):
//   DATEV_CLIENT_ID, DATEV_CLIENT_SECRET    aus dem DATEV-Developer-Portal (Pflicht)
//   DATEV_SANDBOX=1                         Sandbox statt Produktion
//   DATEV_ISSUER                            OpenID-Issuer; Standard je nach Sandbox s. u.
//   DATEV_SCOPES                            Leerzeichen-getrennt; Standard s. u.
//   DATEV_DOCUMENTS_API                     Basis-URL der Belegbilder-API (für die App)
//   PUBLIC_URL                              öffentliche Hub-URL für die Redirect-URI
// Die Endpunkte (authorize/token) liest der Hub aus der OpenID-Discovery des Issuers, damit
// keine URL hart verdrahtet ist. Die Standardwerte unten sind vor dem ersten Einsatz im
// DATEV-Developer-Portal zu bestätigen (das Portal war für uns ohne Login nicht lesbar).
import crypto from "node:crypto";

const env = (k, d = "") => process.env[k] || d;
const sandbox = () => env("DATEV_SANDBOX") === "1";
export const datevConfig = () => ({
  clientId: env("DATEV_CLIENT_ID"),
  clientSecret: env("DATEV_CLIENT_SECRET"),
  sandbox: sandbox(),
  issuer: env("DATEV_ISSUER", sandbox() ? "https://login.datev.de/openidsandbox" : "https://login.datev.de/openid"),
  scopes: env("DATEV_SCOPES", "openid profile accounting:documents accounting:clients:read"),
  documentsApi: env("DATEV_DOCUMENTS_API", sandbox() ? "https://accounting-documents.api.datev.de/platform-sandbox/v2" : "https://accounting-documents.api.datev.de/platform/v2"),
  redirectUri: env("PUBLIC_URL", "https://ioufm-production.up.railway.app").replace(/\/+$/, "") + "/api/datev/callback",
});
const configured = (c) => !!(c.clientId && c.clientSecret);

let discovery = null; // { at, issuer, doc }
async function endpoints(c, f) {
  if (discovery && discovery.issuer === c.issuer && Date.now() - discovery.at < 6 * 3600e3) return discovery.doc;
  const r = await f(c.issuer.replace(/\/+$/, "") + "/.well-known/openid-configuration", { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("discovery_failed");
  const doc = await r.json();
  if (!doc.authorization_endpoint || !doc.token_endpoint) throw new Error("discovery_incomplete");
  discovery = { at: Date.now(), issuer: c.issuer, doc };
  return doc;
}

// state → { tenantId, exp, code? }  (nur Arbeitsspeicher, 10 Minuten)
const pending = new Map();
const TTL = 10 * 60 * 1000;
const sweep = () => { const now = Date.now(); for (const [k, v] of pending) if (v.exp < now) pending.delete(k); };

const readJsonBody = (req, limit = 64 * 1024) => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
  req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_json")); } });
  req.on("error", reject);
});

const okVerifier = (v) => /^[A-Za-z0-9._~-]{43,128}$/.test(v || "");
const okChallenge = (v) => /^[A-Za-z0-9_-]{43}$/.test(v || "");

async function tokenRequest(c, f, params) {
  const ep = await endpoints(c, f);
  const r = await f(ep.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString("base64") },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status === 400 || r.status === 401 ? 400 : 502, body: { error: j.error || "token_failed" } };
  // Nur die nötigen Felder weitergeben, nichts speichern.
  const { access_token, refresh_token, expires_in, token_type, scope, id_token } = j;
  return { status: 200, body: { access_token, refresh_token, expires_in, token_type, scope, id_token, at: Date.now() } };
}

const page = (title, text) => `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px;color:#1a1a1a"><h1 style="font-size:22px">${title}</h1><p>${text}</p></body></html>`;

/** Liefert true, wenn die Route behandelt wurde. h: Hub-Helfer (wie bei handleKreislauf). */
export async function handleDatev(req, res, parts, h) {
  const f = h.fetch || fetch;
  const c = datevConfig();
  // Öffentlich: Status und Rücksprung von DATEV
  if (parts[0] === "api" && parts[1] === "datev") {
    if (parts[2] === "status" && req.method === "GET") { h.send(res, 200, { configured: configured(c), sandbox: c.sandbox, documentsApi: c.documentsApi, clientId: c.clientId || null }); return true; }
    if (parts[2] === "callback" && req.method === "GET") {
      sweep();
      const u = new URL(req.url, "http://x");
      const state = u.searchParams.get("state") || "";
      const p = pending.get(state);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
      if (!p) { res.end(page("Anmeldung abgelaufen", "Bitte starte die Verbindung mit DATEV in iou.fm noch einmal.")); return true; }
      if (u.searchParams.get("error")) { p.error = String(u.searchParams.get("error")).slice(0, 60); res.end(page("Anmeldung abgebrochen", "DATEV hat die Anmeldung nicht bestätigt. Du kannst dieses Fenster schließen und es in iou.fm erneut versuchen.")); return true; }
      p.code = String(u.searchParams.get("code") || "").slice(0, 2048);
      res.end(page("Verbindung mit DATEV hergestellt ✓", "Du kannst dieses Fenster schließen und zu iou.fm zurückkehren. Die App schließt die Einrichtung automatisch ab."));
      return true;
    }
    return false;
  }
  if (parts[0] !== "api" || parts[1] !== "tenants" || parts[3] !== "datev") return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }
  if (req.method !== "POST") { h.send(res, 405, { error: "method_not_allowed" }); return true; }
  if (!configured(c)) { h.send(res, 503, { error: "datev_not_configured" }); return true; }
  let b;
  try { b = await readJsonBody(req); } catch (e) { h.send(res, 400, { error: e.message }); return true; }
  sweep();
  try {
    if (parts[4] === "start") {
      if (!okChallenge(b.codeChallenge)) { h.send(res, 400, { error: "bad_code_challenge" }); return true; }
      if ([...pending.values()].filter((p) => p.tenantId === id).length >= 5) { h.send(res, 429, { error: "too_many_pending" }); return true; }
      const ep = await endpoints(c, f);
      const state = crypto.randomBytes(24).toString("base64url");
      const nonce = crypto.randomBytes(16).toString("base64url");
      pending.set(state, { tenantId: id, exp: Date.now() + TTL });
      const url = new URL(ep.authorization_endpoint);
      for (const [k, v] of Object.entries({ response_type: "code", client_id: c.clientId, redirect_uri: c.redirectUri, scope: c.scopes, state, nonce, code_challenge: b.codeChallenge, code_challenge_method: "S256", prompt: "login" })) url.searchParams.set(k, v);
      h.send(res, 200, { url: url.toString(), state, expiresIn: TTL / 1000, sandbox: c.sandbox, documentsApi: c.documentsApi });
      return true;
    }
    if (parts[4] === "token") {
      const p = pending.get(String(b.state || ""));
      if (!p || p.tenantId !== id) { h.send(res, 404, { error: "unknown_state" }); return true; }
      if (p.error) { pending.delete(b.state); h.send(res, 400, { error: "login_denied" }); return true; }
      if (!p.code) { h.send(res, 202, { pending: true }); return true; }
      if (!okVerifier(b.codeVerifier)) { h.send(res, 400, { error: "bad_code_verifier" }); return true; }
      pending.delete(b.state); // Code ist nur einmal verwendbar
      const r = await tokenRequest(c, f, { grant_type: "authorization_code", code: p.code, redirect_uri: c.redirectUri, code_verifier: b.codeVerifier });
      h.send(res, r.status, r.body);
      return true;
    }
    if (parts[4] === "refresh") {
      if (!b.refreshToken || String(b.refreshToken).length > 4096) { h.send(res, 400, { error: "bad_refresh_token" }); return true; }
      const r = await tokenRequest(c, f, { grant_type: "refresh_token", refresh_token: String(b.refreshToken) });
      h.send(res, r.status, r.body);
      return true;
    }
  } catch (e) {
    h.send(res, 502, { error: e.message === "discovery_failed" || e.message === "discovery_incomplete" ? e.message : "datev_unreachable" });
    return true;
  }
  h.send(res, 404, { error: "not_found" });
  return true;
}

export const _test = { pending };
