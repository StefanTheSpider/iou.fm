import { useEffect, useRef, useState } from "react";
import { normalizeColor, parseColor } from "../lib/theme.js";

// Farbe wählen: Farbfläche (System-Farbwähler) + Hex-Eingabe (#3ddc97) + RGB-Eingabe (0–255).
// Alle drei bleiben synchron; gespeichert wird immer als Hex.
const toHex = (r, g, b) => "#" + [r, g, b].map((c) => Math.max(0, Math.min(255, c | 0)).toString(16).padStart(2, "0")).join("");

// Hex mit oder ohne „#", 3- oder 6-stellig, auch „rgb(…)" → "#rrggbb" oder null.
export function leseFarbe(text) {
  const t = String(text || "").trim();
  if (/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(t)) return normalizeColor("#" + t);
  return normalizeColor(t);
}

export default function FarbFeld({ label, value, onChange, disabled = false, allowEmpty = false }) {
  const hex = normalizeColor(value) || "";
  const rgb = parseColor(hex) || { r: 0, g: 0, b: 0 };
  const [hexTxt, setHexTxt] = useState(hex);
  const [kanal, setKanal] = useState([rgb.r, rgb.g, rgb.b].map(String));
  const tippt = useRef(""); // welches Feld gerade bearbeitet wird (das wird beim Sync nicht überschrieben)
  useEffect(() => {
    const c = parseColor(hex) || { r: 0, g: 0, b: 0 };
    if (tippt.current !== "hex") setHexTxt(hex);
    if (tippt.current !== "rgb") setKanal([c.r, c.g, c.b].map(String));
  }, [hex]);

  const hexAendern = (t) => {
    setHexTxt(t);
    if (!t.trim() && allowEmpty) return onChange("");
    // Beim Tippen nur vollständige Werte übernehmen (6-stellig oder rgb(…)); 3-stellig erst beim Verlassen.
    const roh = t.trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(roh)) return;
    const h = leseFarbe(t);
    if (h) onChange(h);
  };
  const hexFertig = () => {
    tippt.current = "";
    const h = leseFarbe(hexTxt);
    if (h && h !== hex) onChange(h);
    setHexTxt(h || hex);
  };
  const kanalAendern = (i, t) => {
    const n = [...kanal]; n[i] = t.replace(/[^0-9]/g, "").slice(0, 3); setKanal(n);
    const z = n.map((x) => (x === "" ? NaN : Number(x)));
    if (z.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)) onChange(toHex(...z));
  };

  return (
    <div className="field farbfeld">
      <span>{label}</span>
      <div className="farbfeld-zeile">
        <input type="color" value={hex || "#000000"} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label={`${label}: Farbe wählen`} />
        <label className="farb-hex"><b>#</b>
          <input type="text" inputMode="text" autoCapitalize="none" spellCheck={false} maxLength={22}
            value={hexTxt.replace(/^#/, "")} placeholder={allowEmpty ? "leer = Standard" : "3ddc97"} disabled={disabled}
            onFocus={() => { tippt.current = "hex"; }} onChange={(e) => hexAendern(e.target.value)} onBlur={hexFertig} aria-label={`${label}: Hex-Wert`} />
        </label>
        {["R", "G", "B"].map((k, i) => (
          <label key={k} className="farb-kanal"><b>{k}</b>
            <input type="text" inputMode="numeric" value={kanal[i]} disabled={disabled}
              onFocus={() => { tippt.current = "rgb"; }}
              onChange={(e) => kanalAendern(i, e.target.value)}
              onBlur={() => { tippt.current = ""; const c = parseColor(hex) || { r: 0, g: 0, b: 0 }; setKanal([c.r, c.g, c.b].map(String)); }}
              aria-label={`${label}: ${k === "R" ? "Rot" : k === "G" ? "Grün" : "Blau"} (0–255)`} />
          </label>
        ))}
      </div>
    </div>
  );
}
