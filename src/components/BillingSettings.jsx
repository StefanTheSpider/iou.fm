import { useState } from "react";
import { PRICING_INFO, PLAN_INFO, SEAT_INFO, PRICE_NOTE, baseSeatsForPlan, euro } from "../lib/billing.js";
import { APPSTORE } from "../config.js";

const STATUS_LABEL = {
  active: "Aktiv", trialing: "Testphase", past_due: "Zahlung offen",
  canceled: "Gekündigt", exempt: "Kostenfrei", none: "Kein Abo",
};
const KIND_LABEL = { rechnung: "Rechnungen", zahlung: "Zahlungen", beleg: "Belege" };
const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString("de-DE") : "");

// Abo-Status, Verbrauch, Zusatzmodule und Kundenportal.
export default function BillingSettings({ billing, license, tenantId = "" }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [wantEbics, setWantEbics] = useState(false);
  if (!billing) return null;

  const lic = license || {};
  const legacy = lic.model === "legacy";
  const planLabel = PLAN_INFO.find((p) => p.key === lic.plan)?.label || (lic.hasSubscription ? "Nutzungsbasiert" : "–");
  const seatsUsed = lic.seatsUsed ?? 0;
  const seatsAllowed = lic.seatsAllowed || baseSeatsForPlan(lic.plan);
  const unlimited = seatsAllowed >= 9999;
  const usage = lic.usage;
  const isPermanentFree = lic.status === "exempt" && !lic.exemptUntil;

  async function go(action, fn) {
    setErr(""); setMsg(""); setBusy(action);
    try { await fn(); } catch (e) { setErr(e.message || "Fehler."); } finally { setBusy(""); }
  }
  const subscribe = () => go("checkout", async () => {
    const { url, firstChargeAt } = await billing.checkout("usage", { ebics: wantEbics });
    await billing.open(url);
    setMsg(firstChargeAt
      ? `Bezahlseite geöffnet. Die Lastschrift wird jetzt hinterlegt, abgebucht wird erst ab ${fmtDay(firstChargeAt)}.`
      : "Bezahlseite geöffnet – nach Abschluss aktualisiert sich der Status automatisch.");
    setTimeout(() => billing.refresh(), 12000);
  });
  const portal = () => go("portal", async () => {
    const { url } = await billing.portal();
    await billing.open(url);
    setTimeout(() => billing.refresh(), 8000);
  });
  const toggleEbics = (on) => go("addons", async () => {
    await billing.addons({ ebics: on });
    setMsg(on ? "EBICS wird freigeschaltet (anteilig berechnet). Status aktualisiert sich in Kürze." : "EBICS wird zum Abo-Ende entfernt.");
    setTimeout(() => billing.refresh(), 6000);
  });
  const claimOwnerStatus = () => go("owner", async () => {
    await billing.claimOwner(ownerId.trim());
    setOwnerId("");
    setMsg("Owner-Status freigeschaltet – dieses Konto ist dauerhaft von der Abo-Pflicht befreit.");
    setTimeout(() => billing.refresh(), 1500);
  });

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Abo &amp; Lizenz</h2>

      {isPermanentFree ? (
        <>
          <p className="note" style={{ color: "var(--green)", fontSize: 14 }}>
            ✓ <strong>{lic.isOwnerTenant ? "Owner-Status aktiv" : "Sonderstatus aktiv"}</strong> – dieses Konto nutzt iou.fm derzeit kostenfrei.
          </p>
          {tenantId && <p className="note" style={{ fontSize: 12 }}>Mandanten-ID: <code>{tenantId}</code></p>}
        </>
      ) : (
      <>
      {!lic.billingAvailable && (
        <p className="note" style={{ marginTop: 0 }}>Abo-Funktion ist serverseitig noch nicht eingerichtet (Stripe-Keys fehlen).</p>
      )}

      {lic.exemptUntil && (
        <div className="note" style={{ marginTop: 0, padding: "10px 12px", borderRadius: 10, background: "rgba(201,162,75,.12)", border: "1px solid rgba(201,162,75,.45)", color: "#e7c982" }}>
          Kostenfrei bis <strong>{fmtDay(new Date(Date.parse(lic.exemptUntil) - 1).toISOString())}</strong>. Ab <strong>{fmtDay(lic.exemptUntil)}</strong> gilt das nutzungsbasierte Preismodell.
          {lic.needsPaymentMethod
            ? <> Bitte jetzt die <strong>SEPA-Lastschrift hinterlegen</strong> – abgebucht wird erst ab diesem Tag.</>
            : <> ✓ Lastschrift ist hinterlegt.</>}
        </div>
      )}

      <div className="summary-bar" style={{ marginTop: 8 }}>
        <div className="stat"><div className="num" style={{ fontSize: 16 }}>{STATUS_LABEL[lic.status] || lic.status || "–"}</div><div className="lbl">Status</div></div>
        <div className="stat"><div className="num" style={{ fontSize: 16 }}>{planLabel}</div><div className="lbl">Tarif</div></div>
        <div className="stat"><div className="num">{unlimited ? seatsUsed : `${seatsUsed}/${seatsAllowed}`}</div><div className="lbl">{unlimited ? "Nutzer (unbegrenzt)" : "Mitarbeiter"}</div></div>
        {lic.status === "trialing" && !lic.hasSubscription && <div className="stat"><div className="num">{lic.trialDaysLeft}</div><div className="lbl">Tage Test übrig</div></div>}
      </div>

      {usage && !legacy && (
        <div style={{ marginTop: 14 }}>
          <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>Verbrauch diesen Monat</h3>
          <p className="note" style={{ margin: 0 }}>
            <strong>{usage.count.toLocaleString("de-DE")} Vorgänge</strong>
            {Object.keys(usage.byKind || {}).length > 0 && <> ({Object.entries(usage.byKind).map(([k, v]) => `${v} ${KIND_LABEL[k] || k}`).join(", ")})</>}
            {" "}≈ <strong>{euro(usage.estimateCents)}</strong> + Grundgebühr {euro(usage.baseCents)} netto.
            {lic.status === "exempt" && " Für dein Konto derzeit kostenfrei – die Zahl dient nur zur Orientierung."}
            {lic.status === "trialing" && " In der Testphase wird nichts berechnet."}
          </p>
          <p className="note" style={{ margin: "4px 0 0", fontSize: 11.5 }}>Schätzung für den Kalendermonat. Stripe rechnet je Abrechnungszeitraum ab.</p>
        </div>
      )}

      {!APPSTORE && <>
      {!lic.hasSubscription && (
        <>
          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>{lic.needsPaymentMethod ? "Lastschrift hinterlegen" : "Abo abschließen"}</h3>
          <p className="note" style={{ marginTop: 0 }}>
            Grundgebühr <strong>{PRICING_INFO.base}</strong> / Monat + pro Vorgang {PRICING_INFO.tiers.map((t) => `${t.price} (${t.label})`).join(" · ")}.
            Alle Funktionen inklusive, unbegrenzt viele Nutzer. {PRICE_NOTE}
          </p>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, margin: "6px 0 10px" }}>
            <input type="checkbox" checked={wantEbics} onChange={(e) => setWantEbics(e.target.checked)} />
            Zusatzmodul EBICS-Direktversand (+ {PRICING_INFO.ebics} / Monat)
          </label>
          <button className="btn" disabled={busy === "checkout" || !lic.billingAvailable} onClick={subscribe}>
            {busy === "checkout" ? "Öffne Bezahlseite…" : lic.needsPaymentMethod ? "SEPA-Lastschrift hinterlegen" : "Abo abschließen (SEPA-Lastschrift)"}
          </button>
        </>
      )}

      {lic.hasSubscription && !legacy && (
        <>
          <h3 style={{ margin: "16px 0 6px", fontSize: 14 }}>Zusatzmodule</h3>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" checked={!!lic.addons?.ebics} disabled={busy === "addons"} onChange={(e) => toggleEbics(e.target.checked)} />
            EBICS-Direktversand an die Bank (+ {PRICING_INFO.ebics} / Monat)
          </label>
        </>
      )}

      {legacy && (
        <p className="note" style={{ marginTop: 14 }}>
          Du nutzt noch einen früheren Tarif ({planLabel}). Er läuft unverändert weiter; Mitarbeiter-Pakete à {SEAT_INFO.packPrice} lassen sich über „Abo verwalten" anpassen.
        </p>
      )}

      {lic.hasCustomer && (
        <div className="toolbar" style={{ margin: "14px 0 0" }}>
          <div className="spacer" />
          <button className="btn ghost" disabled={busy === "portal"} onClick={portal}>{busy === "portal" ? "Öffne…" : "Abo verwalten / Rechnungen / kündigen"}</button>
        </div>
      )}
      </>}

      <details style={{ marginTop: 18 }}>
        <summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>Owner-Status freischalten (nur Anbieter)</summary>
        {tenantId && (
          <p className="note" style={{ marginTop: 8 }}>
            Mandanten-ID dieses Kontos: <code>{tenantId}</code> – für „kostenlos schalten" via Railway-Variable <code>EXEMPT_TENANTS</code> (optional befristet: <code>{tenantId}@2027-01-01</code>).
          </p>
        )}
        <p className="note" style={{ marginTop: 8 }}>Owner-ID eingeben, um dieses Konto dauerhaft kostenfrei zu schalten.</p>
        <div className="toolbar" style={{ margin: 0 }}>
          <input type="password" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} placeholder="iou-owner-…" style={{ flex: 1, maxWidth: 360 }} />
          <button className="btn ghost" disabled={busy === "owner" || !ownerId.trim()} onClick={claimOwnerStatus}>{busy === "owner" ? "Prüfe…" : "Freischalten"}</button>
        </div>
      </details>
      </>
      )}

      {err && <p className="error-text" style={{ marginTop: 12 }}>{err}</p>}
      {msg && <p className="note" style={{ color: "var(--green)", marginTop: 12 }}>{msg}</p>}
    </div>
  );
}
