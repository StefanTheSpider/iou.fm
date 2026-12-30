// Abo-Status nach der Stripe-Bezahlseite: node test/verify_abo_warten.mjs
import { warteAufAbo, aboFertig } from "../src/lib/aboWarten.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };
const befreit = { active: true, status: "exempt", hasSubscription: false, needsPaymentMethod: true };
const hinterlegt = { ...befreit, hasSubscription: true, needsPaymentMethod: false };

ok(!aboFertig(null) && !aboFertig(befreit), "befreit ohne Lastschrift ist nicht fertig");
ok(aboFertig(hinterlegt) && aboFertig({ active: true, status: "active" }), "mit Abo ist fertig");

// Simulierte Uhr: führt geplante Runden der Reihe nach aus.
async function lauf({ fertigNach = Infinity, laden, weiter, stoppNach }) {
  let t = 0, geplant = null, runden = 0, langsam = 0, fertig = 0, letzter = null;
  const stop = warteAufAbo({
    uhr: () => t, setT: (fn, ms) => { geplant = { fn, ms }; return 1; }, clearT: () => { geplant = null; },
    laden: laden ? () => laden(++runden) : async () => { runden++; return t >= fertigNach ? hinterlegt : befreit; },
    onStatus: (l) => { letzter = l; }, onFertig: () => { fertig++; }, onLangsam: () => { langsam++; },
    ...(weiter ? { weiter: () => weiter(t) } : {}),
  });
  while (geplant && runden < 5000) {
    const g = geplant; geplant = null; t += g.ms; await g.fn();
    if (stoppNach && t >= stoppNach) stop();
  }
  return { t, runden, langsam, fertig, letzter };
}

let r = await lauf({ fertigNach: 20000 });
ok(r.fertig === 1 && r.t === 20000, "schneller Abschluss nach 20 s erkannt");
// Der echte Fall vom 29.12.: Webhook 5:17 min nach dem Öffnen, die alte Abfrage endete nach 5:00 min.
r = await lauf({ fertigNach: 317000 });
ok(r.fertig === 1 && r.t < 317000 + 15001 && r.letzter.needsPaymentMethod === false, "Abschluss nach 5:17 min erkannt, Hinweis verschwindet");
ok(r.langsam === 1, "Knopf wird nach 5 min einmal freigegeben");
r = await lauf({ fertigNach: 40 * 60000 });
ok(r.fertig === 1, "Abschluss nach 40 min erkannt");
r = await lauf({});
ok(r.fertig === 0 && r.t >= 3600000 && r.t < 3620000, "ohne Abschluss ist nach einer Stunde Schluss");
r = await lauf({ laden: async (n) => { if (n < 3) throw new Error("offline"); return hinterlegt; } });
ok(r.fertig === 1 && r.runden === 3, "Netzfehler brechen das Warten nicht ab");
r = await lauf({ weiter: (t) => t < 10000 });
ok(r.fertig === 0 && r.runden === 2, "Abmelden/Kontowechsel beendet das Warten");
r = await lauf({ stoppNach: 8000 });
ok(r.runden === 2 && r.fertig === 0, "Stopp-Funktion beendet das Warten");

console.log(`\n${pass} ok, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
