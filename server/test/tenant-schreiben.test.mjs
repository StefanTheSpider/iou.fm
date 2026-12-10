// Gleichzeitige Schreiber auf denselben Mandanten dürfen sich nichts gegenseitig überschreiben
// (vorher verloren: App-Erstattungen, Sync-Stand – Lesen, lange warten, alten Stand zurückschreiben).
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const PORT = 4611;
const BASE = `http://127.0.0.1:${PORT}`;
process.env.PORT = String(PORT);
process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "hub-schreiben-"));
const { server, mergeTenant } = await import("../index.mjs");
await new Promise((r) => setTimeout(r, 150));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const ref = (n) => ({ orderNumber: `#${n}`, date: "2026-12-09", amountCents: 1000 + n, customer: "K" });

try {
  // 1) Die drei Fälle direkt: alter Stand gelesen, inzwischen haben andere geschrieben.
  const orig = { tenantId: "x", rev: 5, payload: "P5", appRefunds: [ref(1)], shopifyFeed: { syncedAt: "alt" }, integration: { lastSyncAt: "alt" } };
  const raw = JSON.stringify(orig);
  const cur = { ...orig, rev: 6, payload: "P6", appRefunds: [ref(1), ref(2)] }; // inzwischen: PUT /doc + neue Erstattung
  // syncTenant: hat Feed + lastSyncAt geändert und paidCents an #1 ergänzt, aber mit altem Stand gelesen.
  const sync = { ...JSON.parse(raw), shopifyFeed: { syncedAt: "neu" }, integration: { lastSyncAt: "neu" }, appRefunds: [{ ...ref(1), paidCents: 5000 }] };
  const m = mergeTenant(cur, sync, raw);
  ok(m.rev === 6 && m.payload === "P6", "Sync überschreibt den neueren App-Stand (PUT /doc) nicht");
  ok(m.appRefunds.length === 2 && m.appRefunds.find((r) => r.orderNumber === "#1").paidCents === 5000, "neue Erstattung bleibt, Ergänzung des Syncs auch");
  ok(m.shopifyFeed.syncedAt === "neu" && m.integration.lastSyncAt === "neu", "Änderungen des Syncs kommen an");
  // PUT /doc mit altem Stand (vor der Erstattung gelesen) löscht keine Erstattung.
  const doc = { ...JSON.parse(raw), rev: 6, payload: "P6" };
  const m2 = mergeTenant({ ...orig, appRefunds: [ref(1), ref(2)] }, doc, raw);
  ok(m2.rev === 6 && m2.appRefunds.length === 2, "PUT /doc lässt inzwischen gemeldete Erstattungen stehen");

  // 2) Echt über HTTP, alles gleichzeitig: 30 Erstattungsmeldungen + 15 Sync-Speicherungen.
  const r0 = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "w", salt: crypto.randomBytes(16).toString("base64"), authHash: "d".repeat(64), wrappedDek: { iv: "iv", data: "w" }, company: "Test GmbH" }) });
  const { tenantId, accessKey } = await r0.json();
  const H = { Authorization: `Bearer ${accessKey}`, "Content-Type": "application/json" };
  const T = `${BASE}/api/tenants/${tenantId}`;
  const docs = (async () => {
    let rev = (await (await fetch(`${T}/doc`, { headers: H })).json()).rev;
    for (let i = 1; i <= 15; i++) {
      const r = await fetch(`${T}/doc`, { method: "PUT", headers: H, body: JSON.stringify({ baseRev: rev, payload: `P${i}` }) });
      const j = await r.json(); if (r.status !== 200) throw new Error(`PUT /doc ${r.status}`); rev = j.rev;
    }
    return rev;
  })();
  const refunds = Promise.all(Array.from({ length: 30 }, (_, i) => fetch(`${T}/app-refunds`, { method: "POST", headers: H, body: JSON.stringify({ refunds: [ref(100 + i)] }) }).then((r) => r.status)));
  const [rev, st] = await Promise.all([docs, refunds]);
  ok(st.every((s) => s === 200), "alle 30 Erstattungsmeldungen angenommen (keine 500)");
  const d = await (await fetch(`${T}/doc`, { headers: H })).json();
  ok(d.rev === rev && d.payload === "P15", `Sync-Stand vollständig (rev ${d.rev}, ${d.payload})`);
  const a = await (await fetch(`${T}/app-refunds`, { headers: H })).json();
  ok(a.refunds.length === 30, `alle 30 Erstattungen gespeichert (${a.refunds.length})`);
} finally {
  server.close();
  console.log(`\nMandant-Schreiben: ${pass} ok, ${fail} fehlgeschlagen`);
  process.exit(fail ? 1 : 0);
}
