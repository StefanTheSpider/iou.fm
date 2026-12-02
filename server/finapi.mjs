// Open Banking über finAPI (Entscheidung E2, plan-kreislauf.md 5.6): Der Hub ist nur Token-Vermittler.
//
//   - Der Hub kennt client_id/secret von finAPI (Railway-Variablen) und sonst nichts.
//   - Pro Mandant legt der Hub einmalig einen finAPI-User an. Das User-Passwort erzeugt die App
//     und legt es Ende-zu-Ende verschlüsselt im Mandanten-Dokument ab. Der Hub merkt sich nur die
//     finAPI-User-ID (t.finapi.userId).
//   - Für einen Abruf schickt die App das Passwort an POST /api/tenants/:id/finapi/token. Der Hub
//     ergänzt das Secret, holt bei finAPI ein kurzlebiges User-Token und gibt es zurück, ohne es zu
//     speichern oder zu loggen. Konten und Umsätze holt die App direkt bei finAPI.
//   - Bankverbindungen legt die App über das finAPI-Web-Formular 2.0 an (Bank-PIN sieht iou.fm nie).
//
// Konfiguration:
//   FINAPI_CLIENT_ID, FINAPI_CLIENT_SECRET   aus dem finAPI-Developer-Portal (Pflicht)
//   FINAPI_SANDBOX=0                         Produktion statt Sandbox (Standard: Sandbox)
//   FINAPI_ACCESS_URL                        Standard https://sandbox.finapi.io bzw. https://live.finapi.io
//   FINAPI_WEBFORM_URL                       Standard https://webform-sandbox.finapi.io bzw. https://webform-live.finapi.io
//   FINAPI_API_PREFIX                        Pfad-Präfix der Access-API, Standard /api/v2
// Die Standard-Hosts sind vor dem Livegang mit den Zugangsdaten von finAPI abzugleichen.

const env = (k, d = "") => process.env[k] || d;
const sandbox = () => env("FINAPI_SANDBOX", "1") !== "0";
export const finapiConfig = () => ({
  clientId: env("FINAPI_CLIENT_ID"),
  clientSecret: env("FINAPI_CLIENT_SECRET"),
  sandbox: sandbox(),
  accessUrl: env("FINAPI_ACCESS_URL", sandbox() ? "https://sandbox.finapi.io" : "https://live.finapi.io").replace(/\/+$/, ""),
  prefix: env("FINAPI_API_PREFIX", "/api/v2").replace(/\/+$/, ""),
  webformUrl: env("FINAPI_WEBFORM_URL", sandbox() ? "https://webform-sandbox.finapi.io" : "https://webform-live.finapi.io").replace(/\/+$/, ""),
});
const configured = (c) => !!(c.clientId && c.clientSecret);

const readJsonBody = (req, limit = 16 * 1024) => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on("data", (x) => { size += x.length; if (size > limit) { reject(new Error("too_large")); req.destroy(); } else chunks.push(x); });
  req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_json")); } });
  req.on("error", reject);
});

// Das Passwort erzeugt die App zufällig (base64url). Kurze oder fremde Zeichen weisen wir ab.
const okPassword = (p) => typeof p === "string" && /^[A-Za-z0-9_-]{24,128}$/.test(p);

// Client-Token (client_credentials) nur im Arbeitsspeicher, bis kurz vor Ablauf.
let clientToken = null; // { token, exp, key }
async function getClientToken(c, f) {
  const key = c.accessUrl + "|" + c.clientId;
  if (clientToken && clientToken.key === key && clientToken.exp > Date.now()) return clientToken.token;
  const r = await f(c.accessUrl + c.prefix + "/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: c.clientId, client_secret: c.clientSecret }).toString(),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("client_token_failed");
  clientToken = { token: j.access_token, exp: Date.now() + Math.max(60, (Number(j.expires_in) || 3600) - 60) * 1000, key };
  return clientToken.token;
}

async function userToken(c, f, params) {
  const r = await f(c.accessUrl + c.prefix + "/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: c.clientId, client_secret: c.clientSecret }).toString(),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status === 400 || r.status === 401 ? 400 : 502, body: { error: r.status === 400 || r.status === 401 ? "bad_credentials" : "token_failed" } };
  const { access_token, refresh_token, expires_in, token_type } = j; // nur das Nötige, nichts speichern
  return { status: 200, body: { access_token, refresh_token, expires_in, token_type, at: Date.now() } };
}

// Einfache Bremse gegen Missbrauch: höchstens 40 Token-Anfragen je Mandant in 10 Minuten.
const hits = new Map();
function limited(id) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const list = (hits.get(id) || []).filter((t) => now - t < win);
  list.push(now); hits.set(id, list);
  return list.length > 40;
}

const newUserId = (tenantId) => "iou" + tenantId.replace(/-/g, "").slice(0, 24) + Math.random().toString(36).slice(2, 10).padEnd(8, "0");

/** Liefert true, wenn die Route behandelt wurde. h: Hub-Helfer (validId, readTenant, writeTenant, withLock, tenantKeyOk, bearer, send). */
export async function handleFinapi(req, res, parts, h) {
  const f = h.fetch || fetch;
  const c = finapiConfig();
  if (parts[0] === "api" && parts[1] === "finapi" && parts[2] === "status" && req.method === "GET") {
    h.send(res, 200, { configured: configured(c), sandbox: c.sandbox, accessUrl: c.accessUrl, prefix: c.prefix, webformUrl: c.webformUrl });
    return true;
  }
  if (parts[0] !== "api" || parts[1] !== "tenants" || parts[3] !== "finapi") return false;
  const id = parts[2];
  if (!h.validId(id)) { h.send(res, 404, { error: "not_found" }); return true; }
  const t = await h.readTenant(id);
  if (!t) { h.send(res, 404, { error: "not_found" }); return true; }
  if (!h.tenantKeyOk(h.bearer(req), t)) { h.send(res, 401, { error: "unauthorized" }); return true; }
  if (req.method !== "POST") { h.send(res, 405, { error: "method_not_allowed" }); return true; }
  if (!configured(c)) { h.send(res, 503, { error: "finapi_not_configured" }); return true; }
  let b;
  try { b = await readJsonBody(req); } catch (e) { h.send(res, 400, { error: e.message }); return true; }
  if (limited(id)) { h.send(res, 429, { error: "rate_limited" }); return true; }
  try {
    // Einmalig: finAPI-User anlegen. erneuern=true legt einen neuen an (z. B. Passwort verloren).
    if (parts[4] === "user") {
      if (!okPassword(b.password)) { h.send(res, 400, { error: "bad_password" }); return true; }
      if (t.finapi?.userId && !b.erneuern) { h.send(res, 409, { error: "already_set_up", userId: t.finapi.userId }); return true; }
      const ct = await getClientToken(c, f);
      const userId = newUserId(id);
      const r = await f(c.accessUrl + c.prefix + "/users", {
        method: "POST", headers: { Authorization: `Bearer ${ct}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id: userId, password: b.password, isAutoUpdateEnabled: true }),
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) { h.send(res, 502, { error: "user_create_failed", status: r.status }); return true; }
      await h.withLock(id, async () => {
        const cur = (await h.readTenant(id)) || t;
        cur.finapi = { userId, createdAt: new Date().toISOString() };
        await h.writeTenant(cur);
      });
      h.send(res, 200, { userId, sandbox: c.sandbox, accessUrl: c.accessUrl, prefix: c.prefix, webformUrl: c.webformUrl });
      return true;
    }
    if (parts[4] === "token") {
      if (!t.finapi?.userId) { h.send(res, 409, { error: "not_set_up" }); return true; }
      if (!okPassword(b.password)) { h.send(res, 400, { error: "bad_password" }); return true; }
      const r = await userToken(c, f, { grant_type: "password", username: t.finapi.userId, password: b.password });
      h.send(res, r.status, r.body);
      return true;
    }
    if (parts[4] === "refresh") {
      if (!b.refreshToken || String(b.refreshToken).length > 4096) { h.send(res, 400, { error: "bad_refresh_token" }); return true; }
      const r = await userToken(c, f, { grant_type: "refresh_token", refresh_token: String(b.refreshToken) });
      h.send(res, r.status, r.body);
      return true;
    }
  } catch {
    h.send(res, 502, { error: "finapi_unreachable" });
    return true;
  }
  h.send(res, 404, { error: "not_found" });
  return true;
}

export const _test = { reset: () => { clientToken = null; hits.clear(); } };
