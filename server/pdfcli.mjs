// PDF-Erzeugung im Hub: ruft das Programm `kreislauf-pdf-cli` (Rust/Typst, dieselbe Engine wie
// die Desktop-App, src-tauri/kreislauf-pdf) auf. Eingabe als JSON auf stdin (gleiche Felder wie
// der Tauri-Befehl pdf_render), Ausgabe: PDF-Bytes auf stdout.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

export const PDF_BIN = process.env.KREISLAUF_PDF_BIN || "/usr/local/bin/kreislauf-pdf-cli";
export const pdfVerfuegbar = () => existsSync(PDF_BIN);

/** args: { data (Objekt|String), xml?, profil?, logo?, briefpapier?, briefpapierFolge?, qr? (Base64), zeit? } */
export function renderPdfCli(args, { bin = PDF_BIN, timeoutMs = 60000 } = {}) {
  return new Promise((ok, err) => {
    if (!existsSync(bin)) return err(new Error("PDF-Erzeugung ist auf dem Server nicht eingerichtet."));
    const p = spawn(bin, [], { stdio: ["pipe", "pipe", "pipe"] });
    const out = [], fehler = [];
    const t = setTimeout(() => { p.kill("SIGKILL"); err(new Error("PDF-Erzeugung hat zu lange gedauert.")); }, timeoutMs);
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => fehler.push(d));
    p.on("error", (e) => { clearTimeout(t); err(e); });
    p.on("close", (code) => {
      clearTimeout(t);
      if (code === 0) return ok(new Uint8Array(Buffer.concat(out)));
      err(new Error(`PDF-Erzeugung fehlgeschlagen: ${Buffer.concat(fehler).toString("utf8").slice(0, 400)}`));
    });
    p.stdin.end(JSON.stringify({ ...args, data: typeof args.data === "string" ? args.data : JSON.stringify(args.data) }));
  });
}
