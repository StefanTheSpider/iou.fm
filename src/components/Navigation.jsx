import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { bereiche, einstellungen, handyLeiste, hauptaktion, leistenEintrag } from "../lib/navigation.js";

// Der grüne Hauptknopf. Überall gleich beschriftet, überall gleiche Wirkung.
export function NeuKnopf({ ctx, onNeu, className = "" }) {
  const h = hauptaktion(ctx);
  if (!h) return null;
  return (
    <button className={`neu-btn ${className}`} onClick={() => onNeu(h.art)} title={`${h.label} (Taste ${h.taste.toUpperCase()})`}>
      <Icon name="plus" size={20} strokeWidth={2.6} />
      <span className="neu-lbl">{h.label}</span>
      <kbd className="neu-key">{h.taste.toUpperCase()}</kbd>
    </button>
  );
}

// Desktop: volle Seitenleiste mit Gruppen. Tablet: schmale Leiste (per CSS).
export function Seitenleiste({ ctx, tab, onGo, onNeu, brand, badges = {} }) {
  const aktiv = leistenEintrag(tab, ctx);
  const hatEinstellungen = einstellungen(ctx).length > 0;
  return (
    <aside className="sidebar" aria-label="Hauptnavigation">
      <div className="sidebar-brand">{brand}</div>
      <NeuKnopf ctx={ctx} onNeu={onNeu} className="in-sidebar" />
      <nav className="sidebar-nav">
        <button className={`side-item ${aktiv === "start" ? "active" : ""}`} onClick={() => onGo("start")} aria-current={aktiv === "start" ? "page" : undefined}>
          <Icon name="home" /><span className="side-lbl">Start</span><span className="side-kurz">Start</span>
        </button>
        {bereiche(ctx).map((g) => (
          <div className="side-group" key={g.id}>
            <div className="side-group-title">{g.titel}</div>
            {g.items.map((it) => (
              <button key={it.id} className={`side-item ${aktiv === it.id ? "active" : ""}`} onClick={() => onGo(it.id)} title={it.label} aria-current={aktiv === it.id ? "page" : undefined}>
                <Icon name={it.icon} /><span className="side-lbl">{it.label}</span><span className="side-kurz">{it.kurz}</span>
                {badges[it.id] ? <em className="side-badge">{badges[it.id]}</em> : null}
              </button>
            ))}
          </div>
        ))}
      </nav>
      {hatEinstellungen && (
        <button className={`side-item side-bottom ${aktiv === "einstellungen" ? "active" : ""}`} onClick={() => onGo("einstellungen")}>
          <Icon name="gear" /><span className="side-lbl">Einstellungen</span><span className="side-kurz">Einstell.</span>
        </button>
      )}
    </aside>
  );
}

// Handy: feste untere Leiste in Daumennähe.
export function HandyLeiste({ ctx, tab, onGo }) {
  const items = handyLeiste(ctx);
  const ids = items.map((i) => i.id);
  const aktiv = ids.includes(tab) ? tab : "mehr";
  return (
    <nav className="bottom-nav" aria-label="Hauptnavigation">
      {items.map((it) => (
        <button key={it.id} className={aktiv === it.id ? "active" : ""} onClick={() => onGo(it.id)} aria-current={aktiv === it.id ? "page" : undefined}>
          <Icon name={it.icon} size={22} /><span>{it.label}</span>
        </button>
      ))}
    </nav>
  );
}

// Kachel für einen Bereich.
export function BereichKachel({ it, onGo, info }) {
  return (
    <button className="area-tile" onClick={() => onGo(it.id)}>
      <span className="area-ico"><Icon name={it.icon} size={22} /></span>
      <span className="area-txt"><b>{it.label}</b><small>{info || it.text}</small></span>
    </button>
  );
}

// Alle Bereiche als gruppierte Kacheln (Startseite und „Mehr" auf dem Handy).
export function AlleBereiche({ ctx, onGo, infos = {}, filter = "", mitEinstellungen = false }) {
  const q = filter.trim().toLowerCase();
  const passt = (it) => !q || `${it.label} ${it.text}`.toLowerCase().includes(q);
  const gruppen = [...bereiche(ctx)];
  if (mitEinstellungen) gruppen.push({ id: "einst", titel: "Einstellungen", items: einstellungen(ctx) });
  const sichtbar = gruppen.map((g) => ({ ...g, items: g.items.filter(passt) })).filter((g) => g.items.length);
  if (!sichtbar.length) return <p className="note">Nichts gefunden für „{filter}".</p>;
  return (
    <div className="area-groups">
      {sichtbar.map((g) => (
        <section key={g.id} className="area-group">
          <h3>{g.titel}</h3>
          <div className="area-grid">
            {g.items.map((it) => <BereichKachel key={it.id} it={it} onGo={onGo} info={infos[it.id]} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

// „Mehr" auf dem Handy: Suche + alle Bereiche + Einstellungen.
export function MehrSeite({ ctx, onGo, infos }) {
  const [q, setQ] = useState("");
  return (
    <div className="page">
      <label className="search-box">
        <Icon name="search" />
        <input type="search" placeholder="Bereich suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <AlleBereiche ctx={ctx} onGo={onGo} infos={infos} filter={q} mitEinstellungen />
    </div>
  );
}

// Einstellungen als Kacheln.
export function EinstellungenSeite({ ctx, onGo }) {
  return (
    <div className="page">
      <h1>Einstellungen</h1>
      <p className="sub">Einmal einrichten, dann selten wieder nötig.</p>
      <div className="area-grid">
        {einstellungen(ctx).map((it) => <BereichKachel key={it.id} it={it} onGo={onGo} />)}
      </div>
    </div>
  );
}

// Profil-Menü oben rechts: Hell/Dunkel, Anleitung, Abmelden.
export function ProfilMenue({ name, rolle, themeMode, onTheme, onHelp, onLock, onDiagnose }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const zu = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", zu); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", zu); document.removeEventListener("keydown", esc); };
  }, [open]);
  const kurz = String(name || "?").split(/[\s._-]+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="profile" ref={ref}>
      <button className="avatar" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title={`${name}${rolle ? " · " + rolle : ""}`}>{kurz}</button>
      {open && (
        <div className="profile-menu" role="menu">
          <div className="profile-who"><b>{name}</b>{rolle && <span>{rolle}</span>}</div>
          <button role="menuitem" onClick={() => { onTheme(); setOpen(false); }}><Icon name={themeMode === "light" ? "moon" : "sun"} />{themeMode === "light" ? "Dunkle Ansicht" : "Helle Ansicht"}</button>
          <button role="menuitem" onClick={() => { onHelp(); setOpen(false); }}><Icon name="book" />Anleitung</button>
          {onDiagnose && <button role="menuitem" onClick={() => { onDiagnose(); setOpen(false); }}><Icon name="help" />Diagnose kopieren</button>}
          <button role="menuitem" onClick={() => { setOpen(false); onLock(); }}><Icon name="lock" />Abmelden</button>
        </div>
      )}
    </div>
  );
}
