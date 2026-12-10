// Prüft, dass das Server-Image (Dockerfile.hub) jede Datei enthält, die der Hub lädt.
// Anlass: Deploy scheiterte mit „Cannot find module /app/src/lib/extras/index.js“ – der Ordner fehlte im COPY.
// 1) Alle relativen Importe ab server/*.mjs rekursiv auflösen und gegen die COPY-Zeilen prüfen.
// 2) Einen Ordner nur mit den kopierten Pfaden bauen, den Server darin starten und /health abfragen.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

// COPY <quelle> <ziel> (ohne --from); Ziel muss /app/<quelle> bzw. das WORKDIR /app/server sein.
// Nur die letzte Stufe (das laufende Image); frühere Stufen bauen z. B. die PDF-Engine.
const copies = fs.readFileSync(path.join(ROOT, "Dockerfile.hub"), "utf8").split(/^FROM .*$/m).pop().split("\n")
  .map((z) => z.trim().match(/^COPY\s+(?!--)(\S+)\s+(\S+)$/)).filter(Boolean).map(([, q, z]) => ({ q, z }));
for (const { q, z } of copies) {
  const erwartet = q.startsWith("server/") ? ["./", "/app/server/", `/app/${q}`] : [`/app/${q}`];
  ok(erwartet.includes(z), `COPY ${q} landet am gleichen relativen Ort (${z})`);
}
const deckt = (rel) => copies.some(({ q }) => q.includes("*")
  ? new RegExp("^" + q.replace(/[.]/g, "\\.").replace("*", "[^/]+") + "$").test(rel)
  : rel === q || rel.startsWith(q.replace(/\/$/, "") + "/"));

const IMPORT = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g;
const gesehen = new Set(), fehlt = [];
const besuche = (abs, von) => {
  const rel = path.relative(ROOT, abs);
  if (gesehen.has(rel)) return;
  gesehen.add(rel);
  if (!fs.existsSync(abs)) { fehlt.push(`${rel} (fehlt im Repo, importiert von ${von})`); return; }
  if (!deckt(rel)) fehlt.push(`${rel} (importiert von ${von})`);
  const src = fs.readFileSync(abs, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3];
    if (spec?.startsWith(".")) besuche(path.resolve(path.dirname(abs), spec), rel);
  }
};
for (const f of fs.readdirSync(path.join(ROOT, "server")).filter((f) => f.endsWith(".mjs"))) besuche(path.join(ROOT, "server", f), "Dockerfile");
ok(!fehlt.length, `alle ${gesehen.size} vom Hub geladenen Dateien sind im Image${fehlt.length ? ":\n   - " + fehlt.join("\n   - ") : ""}`);

// Server aus genau den kopierten Pfaden starten.
const app = fs.mkdtempSync(path.join(os.tmpdir(), "hub-image-"));
for (const { q } of copies) {
  if (q.includes("*")) { const d = path.dirname(q); fs.mkdirSync(path.join(app, d), { recursive: true }); for (const f of fs.readdirSync(path.join(ROOT, d)).filter((f) => deckt(path.join(d, f)))) fs.copyFileSync(path.join(ROOT, d, f), path.join(app, d, f)); }
  else fs.cpSync(path.join(ROOT, q), path.join(app, q), { recursive: true });
}
const PORT = 4733;
const p = spawn(process.execPath, ["index.mjs"], { cwd: path.join(app, "server"), env: { ...process.env, PORT: String(PORT), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "hub-image-data-")) }, stdio: ["ignore", "ignore", "pipe"] });
let stderr = ""; p.stderr.on("data", (d) => { stderr += d; });
let status = 0;
for (let i = 0; i < 40 && !status; i++) {
  await new Promise((r) => setTimeout(r, 150));
  try { status = (await fetch(`http://127.0.0.1:${PORT}/health`)).status; } catch { /* startet noch */ }
}
p.kill();
ok(status === 200, `Server startet nur mit den kopierten Dateien, /health = ${status || "keine Antwort"}${stderr ? "\n   " + stderr.split("\n").slice(0, 3).join("\n   ") : ""}`);
fs.rmSync(app, { recursive: true, force: true });

console.log(`\nDockerfile.hub: ${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
