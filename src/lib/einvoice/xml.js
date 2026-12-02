// Kleiner, abhängigkeitsfreier XML-Parser für E-Rechnungen (läuft im Browser, in Tauri und in
// Node-Tests identisch – kein DOMParser nötig). Unterstützt Elemente, Attribute, Text, CDATA,
// Kommentare, Verarbeitungsanweisungen und die Standard-Entities. Keine DTDs, keine externen
// Entities (Schutz gegen XXE/„Billion Laughs“).
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === "#") { const cp = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(cp) && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; }
  return ENT[e] ?? m;
});
const local = (n) => { const i = n.indexOf(":"); return i >= 0 ? n.slice(i + 1) : n; };

export function parseXml(src) {
  const s = String(src || "").replace(/^﻿/, "");
  const root = { name: "#root", local: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  let i = 0;
  const err = (m) => { throw new Error(`XML ungültig: ${m} (Position ${i})`); };
  while (i < s.length) {
    const lt = s.indexOf("<", i);
    if (lt < 0) { stack[stack.length - 1].text += decode(s.slice(i)); break; }
    if (lt > i) stack[stack.length - 1].text += decode(s.slice(i, lt));
    i = lt;
    if (s.startsWith("<!--", i)) { const e = s.indexOf("-->", i); if (e < 0) err("Kommentar offen"); i = e + 3; continue; }
    if (s.startsWith("<![CDATA[", i)) { const e = s.indexOf("]]>", i); if (e < 0) err("CDATA offen"); stack[stack.length - 1].text += s.slice(i + 9, e); i = e + 3; continue; }
    if (s.startsWith("<?", i)) { const e = s.indexOf("?>", i); if (e < 0) err("Anweisung offen"); i = e + 2; continue; }
    if (s.startsWith("<!", i)) err("DTD/Doctype wird nicht unterstützt");
    if (s[i + 1] === "/") {
      const e = s.indexOf(">", i); if (e < 0) err("End-Tag offen");
      const name = s.slice(i + 2, e).trim();
      const top = stack.pop();
      if (!top || top.name !== name) err(`End-Tag </${name}> passt nicht zu <${top?.name}>`);
      i = e + 1; continue;
    }
    // Start-Tag
    let j = i + 1;
    while (j < s.length && !/[\s/>]/.test(s[j])) j++;
    const name = s.slice(i + 1, j);
    if (!name) err("Leerer Tag-Name");
    const attrs = {};
    for (;;) {
      while (/\s/.test(s[j])) j++;
      if (s[j] === ">" || (s[j] === "/" && s[j + 1] === ">")) break;
      if (j >= s.length) err("Tag offen");
      let k = j; while (k < s.length && !/[\s=/>]/.test(s[k])) k++;
      const an = s.slice(j, k); j = k; while (/\s/.test(s[j])) j++;
      if (s[j] !== "=") err(`Attribut ${an} ohne Wert`);
      j++; while (/\s/.test(s[j])) j++;
      const q = s[j]; if (q !== '"' && q !== "'") err("Attributwert ohne Anführungszeichen");
      const e = s.indexOf(q, j + 1); if (e < 0) err("Attributwert offen");
      attrs[an] = decode(s.slice(j + 1, e)); j = e + 1;
    }
    const node = { name, local: local(name), attrs, children: [], text: "" };
    stack[stack.length - 1].children.push(node);
    if (s[j] === "/") { i = j + 2; } else { stack.push(node); i = j + 1; }
    if (stack.length > 200) err("zu tief verschachtelt");
  }
  if (stack.length !== 1) throw new Error(`XML ungültig: <${stack[stack.length - 1].name}> wird nicht geschlossen`);
  const el = root.children[0];
  if (!el) throw new Error("XML ungültig: kein Wurzelelement");
  return el;
}

// --- Navigation über lokale Namen (Namespace-Präfixe egal) ---------------------
export const kids = (n, name) => (n ? n.children.filter((c) => c.local === name) : []);
export const kid = (n, name) => (n ? n.children.find((c) => c.local === name) || null : null);
// Pfad "A/B/C" entlang direkter Kinder.
export function at(n, pathStr) {
  let cur = n;
  for (const p of pathStr.split("/")) { cur = kid(cur, p); if (!cur) return null; }
  return cur;
}
export function all(n, pathStr) {
  const parts = pathStr.split("/");
  let cur = n ? [n] : [];
  for (const p of parts) cur = cur.flatMap((c) => kids(c, p));
  return cur;
}
export const txt = (n) => (n ? n.text.trim() : "");
export const t = (n, pathStr) => txt(at(n, pathStr));
