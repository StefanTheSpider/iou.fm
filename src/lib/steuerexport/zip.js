// Kleiner ZIP-Bauer ohne Abhängigkeit (Dateien unkomprimiert, „stored"). Reicht für CSVs und
// PDFs und lässt sich auf jedem Rechner ohne Zusatzprogramm öffnen. Dateinamen in UTF-8.
const CRC_TAB = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TAB[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
const enc = new TextEncoder();
const alsBytes = (x) => (typeof x === "string" ? enc.encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x));
function dosZeit(d) {
  return { zeit: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    datum: ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

/** dateien: [{ name, inhalt: string|Uint8Array|ArrayBuffer }] → Uint8Array (ZIP). */
export function zipBauen(dateien, now = new Date()) {
  const { zeit, datum } = dosZeit(now);
  const teile = [], verzeichnis = [];
  let offset = 0;
  const namen = new Set();
  for (const f of dateien) {
    let name = String(f.name).replace(/^\/+/, "");
    for (let i = 2; namen.has(name); i++) name = String(f.name).replace(/(\.[^./]+)?$/, (e) => ` (${i})${e || ""}`);
    namen.add(name);
    const n = enc.encode(name), daten = alsBytes(f.inhalt), crc = crc32(daten);
    const lokal = new DataView(new ArrayBuffer(30));
    lokal.setUint32(0, 0x04034b50, true); lokal.setUint16(4, 20, true); lokal.setUint16(6, 0x0800, true); lokal.setUint16(8, 0, true);
    lokal.setUint16(10, zeit, true); lokal.setUint16(12, datum, true); lokal.setUint32(14, crc, true);
    lokal.setUint32(18, daten.length, true); lokal.setUint32(22, daten.length, true); lokal.setUint16(26, n.length, true); lokal.setUint16(28, 0, true);
    teile.push(new Uint8Array(lokal.buffer), n, daten);
    const z = new DataView(new ArrayBuffer(46));
    z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint16(10, 0, true);
    z.setUint16(12, zeit, true); z.setUint16(14, datum, true); z.setUint32(16, crc, true); z.setUint32(20, daten.length, true); z.setUint32(24, daten.length, true);
    z.setUint16(28, n.length, true); z.setUint32(42, offset, true);
    verzeichnis.push(new Uint8Array(z.buffer), n);
    offset += 30 + n.length + daten.length;
  }
  const vzGroesse = verzeichnis.reduce((s, b) => s + b.length, 0);
  const ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true); ende.setUint16(8, dateien.length, true); ende.setUint16(10, dateien.length, true);
  ende.setUint32(12, vzGroesse, true); ende.setUint32(16, offset, true);
  const alle = [...teile, ...verzeichnis, new Uint8Array(ende.buffer)];
  const out = new Uint8Array(alle.reduce((s, b) => s + b.length, 0));
  let p = 0; for (const b of alle) { out.set(b, p); p += b.length; }
  return out;
}
