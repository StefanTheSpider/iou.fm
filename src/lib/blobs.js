// Verschlüsselter Blob-Speicher (Gegenstück zu server/kreislauf.mjs).
//
// Große Dateien (Rechnungs-PDF, E-Rechnungs-XML, Logo, Briefpapier, Kontoumsatz-Pakete)
// gehen NICHT ins Sync-Dokument, sondern einzeln verschlüsselt in den Blob-Speicher.
// Im Dokument steht nur ein Verweis (BlobRef):
//   { hash, size, mime, name, plainHash }
//   hash      = SHA-256 des Chiffrats (Dateiname im Hub, vom Hub geprüft)
//   plainHash = SHA-256 des Klartexts (für Archiv-Hash-Kette und Dubletten; bleibt E2E im Dokument)
// Format des Chiffrats: [0x01 Version][12 Byte IV][AES-GCM-Ciphertext inkl. Tag] mit dem
// Mandanten-Datenschlüssel (session.dek). Der Hub kann nichts davon lesen.
import { HUB_URL } from "../config.js";

const VERSION = 1;
const api = (p) => HUB_URL.replace(/\/+$/, "") + p;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const toBytes = (x) => (typeof x === "string" ? new TextEncoder().encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x));

export async function sha256Hex(bytes) {
  return hex(await crypto.subtle.digest("SHA-256", toBytes(bytes)));
}

export async function encryptBlob(dek, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, dek, toBytes(bytes)));
  const out = new Uint8Array(1 + 12 + ct.length);
  out[0] = VERSION; out.set(iv, 1); out.set(ct, 13);
  return out;
}

export async function decryptBlob(dek, sealed) {
  const s = toBytes(sealed);
  if (s[0] !== VERSION) throw new Error("Unbekanntes Blob-Format.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: s.subarray(1, 13) }, dek, s.subarray(13));
  return new Uint8Array(plain);
}

// Verschlüsseln + hochladen. Liefert die BlobRef fürs Dokument.
export async function putBlob(session, bytes, { mime = "application/octet-stream", name = "" } = {}, fetchImpl = fetch) {
  const plain = toBytes(bytes);
  const plainHash = await sha256Hex(plain);
  const sealed = await encryptBlob(session.dek, plain);
  const hash = await sha256Hex(sealed);
  const r = await fetchImpl(api(`/api/tenants/${session.tenantId}/blobs/${hash}`), {
    method: "PUT",
    headers: { Authorization: `Bearer ${session.accessKey}`, "Content-Type": "application/octet-stream" },
    body: sealed,
  });
  if (!r.ok) throw new Error(`Datei-Upload fehlgeschlagen (${r.status}).`);
  return { hash, size: plain.length, mime, name: String(name).slice(0, 200), plainHash };
}

// Laden + entschlüsseln + Klartext-Hash prüfen (Manipulationsschutz Ende-zu-Ende).
export async function getBlob(session, ref, fetchImpl = fetch) {
  const r = await fetchImpl(api(`/api/tenants/${session.tenantId}/blobs/${ref.hash}`), {
    headers: { Authorization: `Bearer ${session.accessKey}` },
  });
  if (!r.ok) throw new Error(`Datei nicht gefunden (${r.status}).`);
  const sealed = new Uint8Array(await r.arrayBuffer());
  if ((await sha256Hex(sealed)) !== ref.hash) throw new Error("Datei beschädigt (Hash stimmt nicht).");
  const plain = await decryptBlob(session.dek, sealed);
  if (ref.plainHash && (await sha256Hex(plain)) !== ref.plainHash) throw new Error("Datei manipuliert (Inhalts-Hash stimmt nicht).");
  return plain;
}
