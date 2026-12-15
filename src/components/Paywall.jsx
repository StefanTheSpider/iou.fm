import { useState } from "react";
import { PRICING_INFO, PRICE_NOTE } from "../lib/billing.js";
import BRANDING from "../branding.js";
import { APPSTORE } from "../config.js";

// Voll-Screen-Sperre, wenn kein aktives Abo (und Durchsetzung aktiv ist).
// Ein Preismodell: kleine Grundgebühr + Preis pro Vorgang (gestaffelt), Zusatzmodule optional.
// „Abo abschließen" öffnet die Stripe-Bezahlseite (SEPA-Lastschrift).
export default function Paywall({ license, onSubscribe, onManage, onLogout, onClose, busy = "", error = "", branding = BRANDING }) {
  const [ebics, setEbics] = useState(false);
  const expiredTrial = license?.status === "trialing" || license?.status === "none";

  // App-Store-Version: keine Preise, keine Kauf- oder Verwaltungs-Knöpfe.
  if (APPSTORE) return (
    <div className="lock-screen">
      <div style={{ maxWidth: 520, width: "100%", textAlign: "center" }}>
        <h1 style={{ margin: "8px 0 6px", fontSize: 22 }}>{expiredTrial ? "Dein Test ist abgelaufen" : "Kein aktives Abo"}</h1>
        <p className="muted" style={{ marginTop: 0 }}>Für dieses Konto ist derzeit kein aktives Abo hinterlegt.</p>
        <p className="note" style={{ marginTop: 16 }}>
          {onClose
            ? <button className="link-btn" onClick={onClose}>Später</button>
            : <button className="link-btn" onClick={onLogout}>Abmelden</button>}
        </p>
      </div>
    </div>
  );

  const gold = "var(--gold, #C9A24B)";
  return (
    <div className="lock-screen" style={{ alignItems: "flex-start", overflowY: "auto", padding: "40px 20px" }}>
      <div style={{ maxWidth: 760, width: "100%" }}>
        <div className="logo" style={{ justifyContent: "center", marginBottom: 6 }}>
          {branding.logoUrl
            ? <img className="logo-img" src={branding.logoUrl} alt={branding.productName} style={{ height: 34 }} />
            : <>{branding.brandText}<span>{branding.brandAccent}</span></>}
        </div>
        <h1 style={{ textAlign: "center", margin: "8px 0 2px", fontSize: 22 }}>
          {expiredTrial ? "Dein Test ist abgelaufen" : "Abo erforderlich"}
        </h1>
        <p className="muted" style={{ textAlign: "center", marginTop: 0 }}>
          Du zahlst nur, was du nutzt: eine kleine Grundgebühr und pro Vorgang. Zahlung per SEPA-Lastschrift, monatlich kündbar.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 22 }}>
          <div className="card" style={{ borderColor: gold, boxShadow: `0 0 0 2px ${gold} inset` }}>
            <h2 style={{ margin: "0 0 2px", fontSize: 17 }}>Grundgebühr</h2>
            <div style={{ fontSize: 26, fontWeight: 700 }}>{PRICING_INFO.base}<span className="muted" style={{ fontSize: 13, fontWeight: 400 }}> / Monat</span></div>
            <ul style={{ margin: "12px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 7 }}>
              {PRICING_INFO.included.map((f, i) => (
                <li key={i} style={{ fontSize: 12.5, display: "flex", gap: 7 }}>
                  <span style={{ color: gold, fontWeight: 700 }}>✓</span><span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 style={{ margin: "0 0 6px", fontSize: 17 }}>+ pro Vorgang</h2>
            <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
              <tbody>
                {PRICING_INFO.tiers.map((t) => (
                  <tr key={t.label}><td className="muted" style={{ padding: "3px 0" }}>{t.label} im Monat</td><td style={{ textAlign: "right", fontWeight: 600 }}>{t.price}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="note" style={{ margin: "8px 0 0", fontSize: 11.5 }}>Vorgang = {PRICING_INFO.vorgang}. Kostenlos: {PRICING_INFO.frei}.</p>
          </div>
        </div>

        <label style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 14, fontSize: 13 }}>
          <input type="checkbox" checked={ebics} onChange={(e) => setEbics(e.target.checked)} />
          Zusatzmodul <strong>EBICS-Direktversand an die Bank</strong> (+ {PRICING_INFO.ebics} / Monat)
        </label>

        <p className="note" style={{ textAlign: "center", marginTop: 10 }}>{PRICE_NOTE}</p>

        {error && <p className="error-text" style={{ textAlign: "center", marginTop: 14 }}>{error}</p>}

        <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
          <button className="btn" style={{ minWidth: 260 }} disabled={!!busy} onClick={() => onSubscribe("usage", { ebics })}>
            {busy === "checkout" ? "Öffne Bezahlseite…" : "Abo abschließen (SEPA-Lastschrift)"}
          </button>
          {license?.hasCustomer && (
            <button className="btn ghost" disabled={!!busy} onClick={onManage}>
              {busy === "portal" ? "Öffne Portal…" : "Bestehendes Abo verwalten"}
            </button>
          )}
        </div>
        <p className="note" style={{ textAlign: "center", marginTop: 16 }}>
          Nach dem Abschluss kehrst du hierher zurück – die App schaltet sich automatisch frei.
          <br />
          {onClose
            ? <button className="link-btn" onClick={onClose}>Später</button>
            : <button className="link-btn" onClick={onLogout}>Abmelden</button>}
        </p>
      </div>
    </div>
  );
}
