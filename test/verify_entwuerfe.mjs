// Entwürfe löschen, leere Entwürfe verwerfen, festgeschriebene Belege schützen.
import { istEntwurf, istLeererEntwurf, entwuerfeLoeschen, leereEntwuerfeLoeschen } from "../src/lib/kreislauf/entwuerfe.js";
import { mergeKreislauf } from "../src/lib/kreislauf/merge.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "✓" : "✗"} ${m}`); };

const leer = { id: "a", art: "rechnung", status: "entwurf", positionen: [], kundeId: "", kunde: null, bezug: "" };
const mitKunde = { ...leer, id: "b", kundeId: "k1", kunde: { id: "k1" } };
const mitPos = { ...leer, id: "c", positionen: [{ id: "p" }] };
const fest = { ...leer, id: "d", status: "festgeschrieben", lockedAt: 1, nummer: "RE-1" };
const data = { documents: [leer, mitKunde, mitPos, fest], deletedIds: ["x"] };

ok(istEntwurf(leer) && !istEntwurf(fest), "Entwurf erkannt, festgeschriebener nicht");
ok(istLeererEntwurf(leer) && !istLeererEntwurf(mitKunde) && !istLeererEntwurf(mitPos) && !istLeererEntwurf(fest), "nur wirklich leere Entwürfe gelten als leer");

const n = entwuerfeLoeschen(data, ["a", "b", "d"]);
ok(n.documents.map((d) => d.id).join() === "c,d", "ausgewählte Entwürfe gelöscht, festgeschriebener bleibt");
ok(n.deletedIds.includes("a") && n.deletedIds.includes("b") && !n.deletedIds.includes("d") && n.deletedIds.includes("x"), "Lösch-Merker gesetzt (nicht für festgeschriebene)");
ok(entwuerfeLoeschen(data, ["d"]) === data, "nur festgeschriebene ausgewählt: nichts passiert");

const l = leereEntwuerfeLoeschen(data);
ok(l.documents.map((d) => d.id).join() === "b,c,d", "Aufräumen entfernt nur leere Entwürfe");
ok(leereEntwuerfeLoeschen(data, ["b"]) === data, "Aufräumen eines bestimmten, nicht leeren Entwurfs ändert nichts");

// Sync: ein anderes Gerät hat den Entwurf noch → bleibt gelöscht; festgeschriebene nie.
const anderesGeraet = { documents: [leer, fest], deletedIds: [] };
const m = mergeKreislauf(n, anderesGeraet, (arr) => arr.filter((x) => !n.deletedIds.includes(x.id)));
ok(!m.documents.some((d) => d.id === "a") && m.documents.some((d) => d.id === "d"), "gelöschter Entwurf kommt beim Sync nicht zurück, festgeschriebener bleibt");

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
