import { useMemo } from "react";
import Icon from "./Icon.jsx";
import { AlleBereiche } from "./Navigation.jsx";
import { hauptaktion } from "../lib/navigation.js";
import { startZahlen } from "../lib/startKacheln.js";
import { einrichtungsSchritte } from "./Kreislauf.jsx";
import { formatEur } from "../lib/money.js";
import { tabFuerKreislauf } from "../lib/navigation.js";

const gruss = () => { const h = new Date().getHours(); return h < 11 ? "Guten Morgen" : h < 18 ? "Guten Tag" : "Guten Abend"; };
const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

function Kachel({ ton = "", titel, gross, klein, text, aktion, onClick }) {
  return (
    <button className={`stat-tile ${ton}`} onClick={onClick}>
      <span className="stat-title">{titel}</span>
      <span className="stat-big">{gross}{klein && <small>{klein}</small>}</span>
      {text && <span className="stat-text">{text}</span>}
      <span className="stat-act">{aktion} <Icon name="arrow" size={15} /></span>
    </button>
  );
}

export default function Start({ data, ctx, userName, onGo, onNeu, onOeffnen }) {
  const z = useMemo(() => startZahlen(data), [data]);
  const haupt = hauptaktion(ctx);
  const k = ctx.kreislaufOn;

  const kacheln = [];
  if (k) {
    kacheln.push(z.ueberfaellig.anzahl
      ? <Kachel key="ue" ton="bad" titel="Überfällig" gross={z.ueberfaellig.anzahl} klein={`· ${formatEur(z.ueberfaellig.cent)}`} text={`älteste seit ${mehrzahl(z.ueberfaellig.aeltesteTage, "Tag", "Tagen")}`} aktion="Freundlich erinnern" onClick={() => onGo("mahnwesen")} />
      : <Kachel key="ue" ton="ok" titel="Überfällig" gross="0" text="Alle Kunden sind im Zeitplan." aktion="Mahnungen" onClick={() => onGo("mahnwesen")} />);
    kacheln.push(<Kachel key="of" titel="Offen" gross={z.offen.anzahl} klein={`· ${formatEur(z.offen.cent)}`} text="noch nicht fällig" aktion="Ansehen" onClick={() => onGo("ar")} />);
    kacheln.push(<Kachel key="za" ton={z.zahlungenZuordnen ? "warn" : ""} titel="Zahlungseingänge" gross={z.zahlungenZuordnen} klein={z.zahlungenZuordnen ? "neu" : ""} text={z.zahlungenZuordnen ? "noch keiner Rechnung zugeordnet" : "alles zugeordnet"} aktion={z.zahlungenZuordnen ? "Jetzt zuordnen" : "Kontoauszug einlesen"} onClick={() => onGo("zahlungen")} />);
  }
  if (ctx.rechnungZahlungOn) kacheln.push(<Kachel key="ei" ton={z.eingangOffen ? "warn" : ""} titel="Eingangsrechnungen" gross={z.eingangOffen} text="noch zu bezahlen" aktion="Bezahlen" onClick={() => onGo("rechnungen")} />);
  kacheln.push(<Kachel key="er" ton={z.erstattungenOffen ? "warn" : ""} titel={ctx.payoutLabel || "Erstattungen"} gross={z.erstattungenOffen} text="noch offen" aktion="Öffnen" onClick={() => onGo("erstattung")} />);
  const zeigen = kacheln.slice(0, haupt ? 3 : 4);

  const schritte = k ? einrichtungsSchritte(data) : [];
  const pflicht = schritte.filter((s) => !s.optional);
  const erledigt = pflicht.filter((s) => s.ok).length;
  const einrichtungOffen = k && ctx.isAdmin && erledigt < pflicht.length;

  const todo = [];
  if (k && z.ueberfaellig.anzahl) todo.push(`${mehrzahl(z.ueberfaellig.anzahl, "Rechnung ist", "Rechnungen sind")} überfällig`);
  if (k && z.zahlungenZuordnen) todo.push(`${mehrzahl(z.zahlungenZuordnen, "Zahlung wartet", "Zahlungen warten")} aufs Zuordnen`);
  if (z.eingangOffen && ctx.rechnungZahlungOn) todo.push(`${mehrzahl(z.eingangOffen, "Eingangsrechnung ist", "Eingangsrechnungen sind")} offen`);

  return (
    <div className="page start">
      <h1>{gruss()}{userName ? `, ${userName}` : ""}</h1>
      <p className="sub">{todo.length ? `Heute zu tun: ${todo.join(", ")}.` : "Alles erledigt. Schön."}</p>

      <div className={`start-tiles ${haupt ? "" : "no-hero"}`}>
        {haupt && (
          <div className="hero-tile">
            <button className="hero-main" onClick={() => onNeu("rechnung")}>
              <span className="hero-ico"><Icon name="plus" size={26} strokeWidth={2.6} /></span>
              <span><b>{haupt.label}</b><small>Ein Klick, direkt in den Editor.</small></span>
            </button>
            <div className="hero-quick">
              {z.zuletztKunden.map((c) => <button key={c.id} onClick={() => onNeu("rechnung", c.id)} title={`Neue Rechnung an ${c.name}`}>{c.name}</button>)}
              <button onClick={() => onNeu("angebot")}>+ Angebot</button>
            </div>
          </div>
        )}
        {zeigen}
      </div>

      {z.entwuerfe.length > 0 && k && (
        <div className="resume">
          <b>Weiter, wo du aufgehört hast</b>
          {z.entwuerfe.map((d) => (
            <button key={d.id} className="chip-btn" onClick={() => onOeffnen(d.id)}>
              {d.art === "angebot" ? "Angebot" : "Rechnung"} · {d.kunde?.firma || [d.kunde?.vorname, d.kunde?.nachname].filter(Boolean).join(" ") || "ohne Kunde"}
            </button>
          ))}
        </div>
      )}

      {einrichtungOffen && (
        <div className="setup-card">
          <div className="setup-head">
            <b>Einrichtung: noch {mehrzahl(pflicht.length - erledigt, "Schritt", "Schritte")}</b>
            <div className="setup-bar"><i style={{ width: `${Math.round(((erledigt + 1) / (pflicht.length + 1)) * 100)}%` }} /></div>
          </div>
          <div className="setup-steps">
            {schritte.map((s, i) => (
              <button key={s.titel} className={`setup-step ${s.ok ? "done" : ""}`} onClick={() => onGo(tabFuerKreislauf(s.id))}>
                <span className="setup-num">{s.ok ? <Icon name="check" size={16} strokeWidth={2.6} /> : i + 1}</span>
                <span><b>{s.titel}</b><small>{s.text}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}

      <h2 className="areas-title">Alle Bereiche</h2>
      <AlleBereiche ctx={ctx} onGo={onGo} infos={{
        ...(k && z.ueberfaellig.anzahl ? { mahnwesen: `${z.ueberfaellig.anzahl} überfällig` } : {}),
        ...(k && z.offen.anzahl + z.ueberfaellig.anzahl ? { ar: `${z.offen.anzahl + z.ueberfaellig.anzahl} offen` } : {}),
        ...(k && z.zahlungenZuordnen ? { zahlungen: `${z.zahlungenZuordnen} neu` } : {}),
      }} />
    </div>
  );
}
