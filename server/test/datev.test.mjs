// DATEV-Tokentausch im Hub gegen einen Fake-OpenID-Server: PKCE, state, Rücksprung, Refresh.
import http from "node:http";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const seen = [];
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    if (req.url === "/oidc/.well-known/openid-configuration") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ issuer: "http://127.0.0.1:4582/oidc", authorization_endpoint: "http://127.0.0.1:4582/oidc/authorize", token_endpoint: "http://127.0.0.1:4582/oidc/token" }));
    }
    if (req.url === "/oidc/token") {
      const p = Object.fromEntries(new URLSearchParams(b));
      seen.push({ auth: req.headers.authorization, p });
      res.writeHead(200, { "Content-Type": "application/json" });
      if (p.grant_type === "refresh_token") return res.end(JSON.stringify({ access_token: "AT2", refresh_token: "RT2", expires_in: 900, token_type: "Bearer" }));
      const ok = p.code === "CODE1" && crypto.createHash("sha256").update(p.code_verifier).digest("base64url") === CHALLENGE;
      if (!ok) { res.writeHead(400); return res.end(JSON.stringify({ error: "invalid_grant" })); }
      return res.end(JSON.stringify({ access_token: "AT1", refresh_token: "RT1", expires_in: 900, token_type: "Bearer", secret_extra: "x" }));
    }
    res.writeHead(404); res.end();
  });
});
await new Promise((r) => fake.listen(4582, "127.0.0.1", r));
const VERIFIER = crypto.randomBytes(48).toString("base64url");
const CHALLENGE = crypto.createHash("sha256").update(VERIFIER).digest("base64url");

const PORT = 4595, BASE = `http://127.0.0.1:${PORT}`;
Object.assign(process.env, { PORT: String(PORT), DATEV_CLIENT_ID: "cid", DATEV_CLIENT_SECRET: "geheim", DATEV_ISSUER: "http://127.0.0.1:4582/oidc", PUBLIC_URL: "https://hub.example" });
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-datev-"));
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
try {
  let r = await fetch(`${BASE}/api/datev/status`);
  ok((await r.json()).configured === true, "Status: konfiguriert");
  r = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "datev", salt: crypto.randomBytes(16).toString("base64"), authHash: "d".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "D GmbH" }) });
  const { tenantId, accessKey } = await r.json();
  const T = (p, body, auth = true) => fetch(`${BASE}/api/tenants/${tenantId}/datev/${p}`, { method: "POST", headers: { ...(auth ? { Authorization: `Bearer ${accessKey}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });

  ok((await T("start", { codeChallenge: CHALLENGE }, false)).status === 401, "ohne Schlüssel → 401");
  ok((await T("start", { codeChallenge: "kurz" })).status === 400, "ungültige PKCE-Challenge → 400");
  r = await T("start", { codeChallenge: CHALLENGE });
  const s = await r.json();
  const u = new URL(s.url);
  ok(r.status === 200 && u.origin + u.pathname === "http://127.0.0.1:4582/oidc/authorize", "Anmelde-URL aus der OpenID-Discovery");
  ok(u.searchParams.get("code_challenge_method") === "S256" && u.searchParams.get("code_challenge") === CHALLENGE && u.searchParams.get("redirect_uri") === "https://hub.example/api/datev/callback", "PKCE S256 + Redirect-URI");
  ok(!s.url.includes("geheim"), "Client-Secret steht nicht in der URL");

  r = await T("token", { state: s.state, codeVerifier: VERIFIER });
  ok(r.status === 202 && (await r.json()).pending, "vor dem Login: wartet (202)");
  r = await fetch(`${BASE}/api/datev/callback?state=falsch&code=X`);
  ok((await r.text()).includes("abgelaufen"), "Rücksprung mit falschem state wird ignoriert");
  r = await fetch(`${BASE}/api/datev/callback?state=${encodeURIComponent(s.state)}&code=CODE1`);
  ok(r.status === 200 && (await r.text()).includes("hergestellt"), "Rücksprung von DATEV angenommen");

  r = await T("token", { state: s.state, codeVerifier: VERIFIER });
  const tok = await r.json();
  ok(r.status === 200 && tok.access_token === "AT1" && tok.refresh_token === "RT1", "Code + Verifier → Tokens an die App");
  ok(tok.secret_extra === undefined, "nur bekannte Felder werden weitergegeben");
  ok(seen[0].auth === "Basic " + Buffer.from("cid:geheim").toString("base64") && seen[0].p.code_verifier === VERIFIER, "Hub ergänzt das Client-Secret (Basic-Auth)");
  r = await T("token", { state: s.state, codeVerifier: VERIFIER });
  ok(r.status === 404, "Code ist nur einmal verwendbar");

  r = await T("refresh", { refreshToken: "RT1" });
  ok(r.status === 200 && (await r.json()).access_token === "AT2", "Token erneuern");
  const files = (await fs.readdir(process.env.DATA_DIR, { recursive: true })).join(" ");
  const all = await Promise.all((await fs.readdir(process.env.DATA_DIR, { recursive: true, withFileTypes: true })).filter((d) => d.isFile()).map((d) => fs.readFile(path.join(d.parentPath || d.path, d.name), "utf8").catch(() => "")));
  ok(!all.some((x) => x.includes("AT1") || x.includes("RT1")), "Hub speichert keine Tokens auf der Platte");

  // anderer Mandant darf fremden state nicht einlösen
  r = await T("start", { codeChallenge: CHALLENGE });
  const s2 = await r.json();
  await fetch(`${BASE}/api/datev/callback?state=${encodeURIComponent(s2.state)}&error=access_denied`);
  r = await T("token", { state: s2.state, codeVerifier: VERIFIER });
  ok(r.status === 400 && (await r.json()).error === "login_denied", "abgebrochene Anmeldung wird gemeldet");
} finally { server.close(); fake.close(); }
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
