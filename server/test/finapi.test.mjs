// finAPI-Token-Vermittlung im Hub gegen einen Fake-finAPI: User anlegen, User-Token, Refresh.
import http from "node:http";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const seen = [];
const users = new Map();
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const json = (st, o) => { res.writeHead(st, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url === "/api/v2/oauth/token") {
      const p = Object.fromEntries(new URLSearchParams(b));
      seen.push(p);
      if (p.client_id !== "fid" || p.client_secret !== "fgeheim") return json(401, { errors: [{ code: "UNAUTHORIZED" }] });
      if (p.grant_type === "client_credentials") return json(200, { access_token: "CT", expires_in: 3600 });
      if (p.grant_type === "password") return users.get(p.username) === p.password ? json(200, { access_token: "UT1", refresh_token: "URT1", expires_in: 3600, token_type: "bearer", extra: "x" }) : json(400, { error: "invalid_grant" });
      if (p.grant_type === "refresh_token") return p.refresh_token === "URT1" ? json(200, { access_token: "UT2", refresh_token: "URT2", expires_in: 3600 }) : json(400, { error: "invalid_grant" });
    }
    if (req.url === "/api/v2/users" && req.method === "POST") {
      if (req.headers.authorization !== "Bearer CT") return json(401, {});
      const u = JSON.parse(b); users.set(u.id, u.password); seen.push({ user: u });
      return json(201, { id: u.id });
    }
    json(404, {});
  });
});
await new Promise((r) => fake.listen(4583, "127.0.0.1", r));

const PORT = 4596, BASE = `http://127.0.0.1:${PORT}`;
Object.assign(process.env, { PORT: String(PORT), FINAPI_CLIENT_ID: "fid", FINAPI_CLIENT_SECRET: "fgeheim", FINAPI_ACCESS_URL: "http://127.0.0.1:4583" });
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-finapi-"));
const { server } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const PW = crypto.randomBytes(32).toString("base64url");
try {
  let r = await fetch(`${BASE}/api/finapi/status`);
  let j = await r.json();
  ok(j.configured === true && j.sandbox === true && j.webformUrl === "https://webform-sandbox.finapi.io", "Status: konfiguriert, Sandbox, Web-Form-Host");
  ok(!JSON.stringify(j).includes("fgeheim"), "Status verrät das Secret nicht");
  r = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "finapi", salt: crypto.randomBytes(16).toString("base64"), authHash: "f".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "F GmbH" }) });
  const { tenantId, accessKey } = await r.json();
  const T = (p, body, auth = true) => fetch(`${BASE}/api/tenants/${tenantId}/finapi/${p}`, { method: "POST", headers: { ...(auth ? { Authorization: `Bearer ${accessKey}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });

  ok((await T("user", { password: PW }, false)).status === 401, "ohne Schlüssel → 401");
  ok((await T("token", { password: PW })).status === 409, "Token vor dem Einrichten → 409");
  ok((await T("user", { password: "kurz" })).status === 400, "zu kurzes Passwort → 400");
  r = await T("user", { password: PW });
  j = await r.json();
  ok(r.status === 200 && /^iou[0-9a-z]{32}$/.test(j.userId), "finAPI-User angelegt: " + j.userId);
  ok(seen.some((s) => s.user && s.user.isAutoUpdateEnabled === true), "Automatische Aktualisierung bei finAPI eingeschaltet");
  ok((await T("user", { password: PW })).status === 409, "zweites Anlegen ohne erneuern → 409");

  const tenantJson = await fs.readFile(path.join(process.env.DATA_DIR, "tenants", `${tenantId}.json`), "utf8").catch(async () => {
    const all = await fs.readdir(process.env.DATA_DIR, { recursive: true });
    const f = all.find((x) => x.endsWith(`${tenantId}.json`));
    return fs.readFile(path.join(process.env.DATA_DIR, f), "utf8");
  });
  ok(tenantJson.includes(j.userId), "Hub merkt sich die User-ID");
  ok(!tenantJson.includes(PW), "Hub speichert das User-Passwort nicht");

  r = await T("token", { password: PW });
  const tok = await r.json();
  ok(r.status === 200 && tok.access_token === "UT1" && tok.refresh_token === "URT1", "Passwort → User-Token an die App");
  ok(tok.extra === undefined, "nur bekannte Felder werden weitergegeben");
  ok(seen.some((s) => s.grant_type === "password" && s.username === j.userId && s.client_secret === "fgeheim"), "Hub ergänzt Client-Secret und User-ID");
  r = await T("token", { password: crypto.randomBytes(32).toString("base64url") });
  ok(r.status === 400 && (await r.json()).error === "bad_credentials", "falsches Passwort → 400");
  r = await T("refresh", { refreshToken: "URT1" });
  ok(r.status === 200 && (await r.json()).access_token === "UT2", "Token erneuern");
  ok(seen.filter((s) => s.grant_type === "client_credentials").length === 1, "Client-Token wird zwischengespeichert");

  const all = await Promise.all((await fs.readdir(process.env.DATA_DIR, { recursive: true, withFileTypes: true })).filter((d) => d.isFile()).map((d) => fs.readFile(path.join(d.parentPath || d.path, d.name), "utf8").catch(() => "")));
  ok(!all.some((x) => x.includes("UT1") || x.includes("URT1") || x.includes(PW)), "Keine Tokens oder Passwörter auf der Platte");

  r = await T("user", { password: PW, erneuern: true });
  const j2 = await r.json();
  ok(r.status === 200 && j2.userId !== j.userId, "erneuern legt einen neuen finAPI-User an");
  let last = 0;
  for (let i = 0; i < 45; i++) last = (await T("refresh", { refreshToken: "URT1" })).status;
  ok(last === 429, "Bremse greift nach vielen Anfragen");
} catch (e) { fail++; console.log("✗ Ausnahme: " + e.message); }
finally { server.close(); fake.close(); }
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
