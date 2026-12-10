// Gleichzeitige Schreibvorgänge auf dieselbe Datei (vorher: ENOENT beim rename der gemeinsamen .tmp-Datei).
import fs from "node:fs/promises"; import crypto from "node:crypto"; import os from "node:os"; import path from "node:path";
const src = await fs.readFile(new URL("../index.mjs", import.meta.url), "utf8");
const fn = src.match(/async function writeJson\(file, obj\) \{[\s\S]*?\n\}/)[0];
const writeJson = new Function("fs", "crypto", "process", `${fn}; return writeJson;`)(fs, crypto, process);
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "wj-")); const f = path.join(dir, "t.json");
const r = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => writeJson(f, { i })));
const fehler = r.filter((x) => x.status === "rejected");
console.log(fehler.length ? "✗ " + fehler.length + " Fehler: " + fehler[0].reason.message : "✓ 50 gleichzeitige Schreibvorgänge ohne ENOENT", JSON.parse(await fs.readFile(f, "utf8")));
if (fehler.length) process.exit(1);
