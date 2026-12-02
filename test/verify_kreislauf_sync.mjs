// Kreislauf-Sync: Festgeschriebene Belege bleiben unveränderbar und unlöschbar,
// Stammdaten gewinnen nach updatedAt, Zuordnungen manuell vor automatisch, und
// der verschlüsselte Blob-Speicher (Roundtrip, Manipulationserkennung).
import { mergeShared, sharedSubset } from "../src/lib/vault.js";
import { mergeDocument, mergeMatches } from "../src/lib/kreislauf/merge.js";
import { encryptBlob, decryptBlob, putBlob, getBlob, sha256Hex } from "../src/lib/blobs.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const entwurf = { id: "r1", art: "rechnung", status: "entwurf", positionen: [{ bezeichnung: "alt" }], updatedAt: 50 };
const fest = { id: "r1", art: "rechnung", status: "festgeschrieben", nummer: "RE-1", positionen: [{ bezeichnung: "final" }], lockedAt: 100, updatedAt: 100 };
const spaeterEntwurf = { ...entwurf, positionen: [{ bezeichnung: "später bearbeitet" }], updatedAt: 999 };

let m = mergeDocument(fest, spaeterEntwurf);
ok(m.lockedAt === 100 && m.positionen[0].bezeichnung === "final", "festgeschrieben schlägt jüngeren Entwurf");
m = mergeDocument(spaeterEntwurf, fest);
ok(m.positionen[0].bezeichnung === "final", "… auch in umgekehrter Reihenfolge");
const bezahlt = { ...fest, status: "bezahlt", zahlungen: [{ id: "z1" }], updatedAt: 200 };
const versendet = { ...fest, status: "versendet", zahlungen: [{ id: "z2" }], updatedAt: 300 };
m = mergeDocument(bezahlt, versendet);
ok(m.status === "bezahlt" && m.zahlungen.length === 2, "Status steigt monoton, Zahlungen werden vereinigt");
const manipuliert = { ...fest, positionen: [{ bezeichnung: "gefälscht" }], lockedAt: 150, updatedAt: 5000 };
m = mergeDocument(fest, manipuliert);
ok(m.positionen[0].bezeichnung === "final", "zuerst festgeschriebener Inhalt gewinnt");
ok(mergeDocument({ ...entwurf, updatedAt: 1 }, { ...entwurf, positionen: [], updatedAt: 2 }).positionen.length === 0, "zwei Entwürfe: zuletzt bearbeitet gewinnt");

// mergeShared-Integration
const local = { documents: [fest], customers: [{ id: "k1", name: "Alt", updatedAt: 1 }], deletedIds: [], batches: [], company: { name: "A", updatedAt: 5 } };
const shared = { documents: [spaeterEntwurf, { id: "e2", status: "entwurf" }], customers: [{ id: "k1", name: "Neu", updatedAt: 2 }], deletedIds: ["r1", "e2"], batches: [], company: { name: "B", updatedAt: 1 } };
const out = mergeShared(local, shared);
ok(out.documents.length === 1 && out.documents[0].id === "r1" && out.documents[0].lockedAt, "Lösch-Merker greift nur bei Entwürfen, nie bei festgeschriebenen Belegen");
ok(out.customers[0].name === "Neu", "Kunde: neuere Version gewinnt");
ok(out.company.name === "A", "Firma: neuere Version gewinnt");
const sub = sharedSubset({ documents: [fest], customers: [], ebicsKeys: { geheim: 1 }, batches: [{ id: "l", kind: "lohn" }] });
ok(sub.documents && sub.customers && !sub.ebicsKeys && sub.batches.length === 0, "Belege/Kunden syncen, EBICS-Schlüssel und Löhne nicht");

const mm = mergeMatches([{ id: "m1", bestaetigtVon: "auto", documentId: "A", updatedAt: 9 }], [{ id: "m1", bestaetigtVon: "stefan", documentId: "B", updatedAt: 1 }]);
ok(mm[0].documentId === "B", "manuelle Zuordnung schlägt automatische");

// --- Blobs ---
const dek = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
const plain = new TextEncoder().encode("<Invoice>Testrechnung</Invoice>");
const sealed = await encryptBlob(dek, plain);
ok(sealed[0] === 1 && sealed.length === 1 + 12 + plain.length + 16, "Chiffrat-Format: Version + IV + Daten + Tag");
ok(!new TextDecoder().decode(sealed).includes("Testrechnung"), "kein Klartext im Chiffrat");
ok(new TextDecoder().decode(await decryptBlob(dek, sealed)).includes("Testrechnung"), "Roundtrip");
const store = new Map();
const fakeFetch = async (url, opt = {}) => {
  const h = url.split("/").pop();
  if (opt.method === "PUT") { store.set(h, new Uint8Array(opt.body)); return { ok: true, status: 201 }; }
  const b = store.get(h); return b ? { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) } : { ok: false, status: 404 };
};
const session = { dek, tenantId: "t", accessKey: "k" };
const ref = await putBlob(session, plain, { mime: "application/xml", name: "re.xml" }, fakeFetch);
ok(ref.hash === await sha256Hex(store.get(ref.hash)) && ref.plainHash === await sha256Hex(plain) && ref.size === plain.length, "BlobRef: Chiffrat-Hash + Klartext-Hash");
ok(new TextDecoder().decode(await getBlob(session, ref, fakeFetch)).includes("Testrechnung"), "Blob laden + entschlüsseln");
store.get(ref.hash)[20] ^= 1;
let err = ""; try { await getBlob(session, ref, fakeFetch); } catch (e) { err = e.message; }
ok(/beschädigt/.test(err), "manipuliertes Chiffrat wird erkannt");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
