// Tests: zentrales Zahlungs-Register – Doppelzahlungs-Sperre und Idempotenz.
import os from "node:os";
import path from "node:path";
import { promises as fs } from "node:fs";

const Z = await import("../zahlregister.mjs");

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("  ✗ " + m); } };

const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zreg-"));
const locks = new Map();
const h = {
  DATA_DIR: dir,
  readJson: async (f) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return null; } },
  writeJson: async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(v)); },
  withLock: async (k, fn) => { const prev = locks.get(k) || Promise.resolve(); let rel; const p = new Promise((r) => (rel = r)); locks.set(k, prev.then(() => p)); await prev; try { return await fn(); } finally { rel(); } },
};
const T = "tenant1";
const fpA = "a".repeat(64), fpB = "b".repeat(64);

// Eingaben
ok(Z.cleanRequest({ batchId: "", items: [{ id: "x" }] }).error === "bad_batch", "leere Lauf-ID abgelehnt");
ok(Z.cleanRequest({ batchId: "b1", items: [] }).error === "bad_items", "leerer Lauf abgelehnt");
ok(Z.cleanRequest({ batchId: "b1", items: [{ id: "x", fp: "NICHT-HEX" }] }).error === "bad_item", "kaputter Fingerabdruck abgelehnt");
ok(Z.cleanRequest({ batchId: "b1", items: [{ id: "x" }, { id: "x" }] }).items.length === 1, "doppelte IDs im Lauf zusammengefasst");

// Lauf 1 einbuchen
const r1 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf1", items: [{ id: "inv1", fp: fpA }, { id: "inv2" }] }), "marek", 1000);
ok(r1.ok && r1.added === 2, "Lauf 1: 2 Rechnungen gebucht");

// Gleicher Lauf nochmal (Netz-Wiederholung) → idempotent, kein Konflikt
const r1b = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf1", items: [{ id: "inv1", fp: fpA }, { id: "inv2" }] }), "marek", 1100);
ok(r1b.ok && r1b.added === 0, "Wiederholung desselben Laufs: nichts doppelt");

// Anderes Gerät will inv1 nochmal bezahlen → gesperrt
const r2 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf2", items: [{ id: "inv1" }, { id: "inv3" }] }), "stefan", 2000);
ok(r2.conflict && r2.conflict.length === 1 && r2.conflict[0].id === "inv1" && r2.conflict[0].by === "marek", "Doppelzahlung per ID gesperrt (mit Name)");

// Gleiche Rechnung mit anderer ID (z. B. doppelt importiert), gleicher Fingerabdruck → gesperrt
const r3 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf3", items: [{ id: "inv1-kopie", fp: fpA }] }), "stefan", 3000);
ok(r3.conflict && r3.conflict[0].paidIn === "lauf1", "Doppelzahlung per Fingerabdruck gesperrt");

// Bei Konflikt wird NICHTS vom Lauf gebucht (inv3 nicht teilweise)
const reg = await Z.loadRegister(h, T);
ok(!reg.entries.some((e) => e.id === "inv3"), "Konflikt-Lauf bucht nichts teilweise");

// Neue, unbezahlte Rechnung → ok
const r4 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf4", items: [{ id: "inv3", fp: fpB }], source: "manuell" }), "stefan", 4000);
ok(r4.ok && r4.added === 1, "neue Rechnung gebucht");

// Ansicht für Geräte
const v = Z.registerView(await Z.loadRegister(h, T));
ok(v.entries.length === 3, "Register enthält 3 Rechnungen");
ok(Z.registerView(await Z.loadRegister(h, T), 3500).entries.length === 1, "since-Filter liefert nur Neues");
ok(v.entries.find((e) => e.id === "inv3").source === "manuell", "Quelle wird gemerkt");

// Parallel: zwei Geräte buchen dieselbe Rechnung gleichzeitig → genau einer gewinnt
const [p1, p2] = await Promise.all([
  Z.registerPaid(h, T, Z.cleanRequest({ batchId: "par1", items: [{ id: "inv9" }] }), "a", 5000),
  Z.registerPaid(h, T, Z.cleanRequest({ batchId: "par2", items: [{ id: "inv9" }] }), "b", 5000),
]);
ok([p1, p2].filter((x) => x.ok).length === 1 && [p1, p2].filter((x) => x.conflict).length === 1, "gleichzeitige Läufe: genau einer gewinnt");

// Verschlüsselter Lauf wird mit abgelegt und ist für alle Geräte abrufbar
const pay = { iv: "AAAAAAAAAAAAAAAA", data: "QUJDRA==" };
ok(Z.cleanBatchPayload(pay) && !Z.cleanBatchPayload({ iv: "x", data: "<script>" }), "Payload-Prüfung");
const r5 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf5", items: [{ id: "inv5" }] }), "marek", 6000, pay);
ok(r5.ok, "Lauf mit Payload gebucht");
ok(Z.registerView(await Z.loadRegister(h, T)).batches.includes("lauf5"), "Register meldet abgelegten Lauf");
ok((await Z.loadBatch(h, T, "lauf5")).data === "QUJDRA==", "Lauf-Payload abrufbar");
const r6 = await Z.registerPaid(h, T, Z.cleanRequest({ batchId: "lauf6", items: [{ id: "inv5" }] }), "stefan", 7000, pay);
ok(r6.conflict && !(await Z.loadBatch(h, T, "lauf6")), "Konflikt-Lauf legt KEINE Datei ab");

await fs.rm(dir, { recursive: true, force: true });
console.log(`zahlregister: ${pass} ok, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
