// iou.fm – Belegvorlage (Angebot, Auftragsbestätigung, Rechnung, Gutschrift, Storno, Mahnung).
// Alle Texte und Beträge kommen fertig formatiert aus der App (sys.inputs.data, JSON).
// Das Aussehen steuert data.layout (Vorlage + Anpassungen im Designer).
// Bilder (Logo, Briefpapier) kommen als Bytes in sys.inputs.
#let data = json(bytes(sys.inputs.at("data", default: "{}")))
#let L = data.at("layout", default: (:))
#let g(k, d) = L.at(k, default: d)
#let primary = rgb(g("primary", "#1f4e79"))
#let akzent = rgb(g("akzent", g("primary", "#1f4e79")))
#let textfarbe = rgb(g("textfarbe", "#1a1a1a"))
#let grau = luma(110)
#let stil = g("stil", "klassisch")
#let schrift = (g("schrift", "Libertinus Serif"), "Helvetica Neue", "Helvetica", "Arial", "Libertinus Serif")
#let groesse = g("schriftgroesse", 10) * 1pt
#let logo = sys.inputs.at("logo", default: none)
#let bp1 = sys.inputs.at("briefpapier", default: none)
#let bpN = sys.inputs.at("briefpapierFolge", default: bp1)
#let hatBriefpapier = bp1 != none
#let lab = data.at("labels", default: (:))
#let lb(k, d) = lab.at(k, default: d)

#set document(title: data.at("titel", default: "Beleg") + " " + data.at("nummer", default: ""), author: data.at("firma", default: ""))
#set text(font: schrift, size: groesse, lang: data.at("sprache", default: "de"), fill: textfarbe)
#set par(leading: 0.55em)

#let fuss = data.at("fuss", default: ())
#set page(
  paper: "a4",
  margin: (top: g("randOben", 25) * 1mm, bottom: (if fuss.len() > 0 { 32 } else { 22 }) * 1mm, left: g("randLinks", 25) * 1mm, right: g("randRechts", 20) * 1mm),
  background: context {
    let p = here().page()
    let bild = if p == 1 { bp1 } else { bpN }
    if bild != none { image(bild, width: 100%, height: 100%) }
    if g("faltmarken", true) and p == 1 {
      place(top + left, dx: 4mm, dy: 105mm, line(length: 5mm, stroke: 0.3pt + grau))
      place(top + left, dx: 4mm, dy: 148.5mm, line(length: 7mm, stroke: 0.3pt + grau))
      place(top + left, dx: 4mm, dy: 210mm, line(length: 5mm, stroke: 0.3pt + grau))
    }
    if stil == "handwerk" and not hatBriefpapier { place(top + left, rect(width: 100%, height: 9mm, fill: primary)) }
    if stil == "modern" and not hatBriefpapier { place(top + left, rect(width: 6mm, height: 100%, fill: primary)) }
  },
  header: context {
    if here().page() > 1 {
      set text(size: 8pt, fill: grau)
      grid(columns: (1fr, auto), data.at("titel", default: ""), [#lb("nummer", "Nr.") #data.at("nummer", default: "")])
    }
  },
  footer: context {
    set text(size: 7pt, fill: grau)
    if fuss.len() > 0 and not hatBriefpapier {
      line(length: 100%, stroke: 0.3pt + grau)
      v(-1mm)
      grid(columns: fuss.map(_ => 1fr), gutter: 4mm, ..fuss.map(sp => sp.join("\n")))
      v(-1mm)
    }
    align(right)[#lb("seite", "Seite") #counter(page).display() #lb("von", "von") #counter(page).final().first()]
  },
)

// ---------- Kopf: Logo, Anschriftfeld (DIN 5008 Form B), Infoblock ----------
#let logoBox = if logo != none and not hatBriefpapier { image(logo, width: g("logoBreite", 40) * 1mm) }
#let logoPos = g("logoPosition", "rechts")
#if logoBox != none {
  let a = if logoPos == "links" { left } else if logoPos == "mitte" { center } else { right }
  place(top + a, dy: -8mm, logoBox)
}
// Anschriftfeld: 45 mm von oben, 20 mm von links (absolut zur Seite).
#place(top + left, dx: 20mm - g("randLinks", 25) * 1mm, dy: 45mm - g("randOben", 25) * 1mm,
  block(width: 85mm, height: 45mm, inset: (x: 5mm), {
    set par(leading: 0.45em)
    text(size: 7pt, fill: grau, data.at("absenderzeile", default: ""))
    v(2mm)
    data.at("empfaenger", default: "")
  }))
// Infoblock rechts: 50 mm von oben, 125 mm von links.
#place(top + left, dx: 125mm - g("randLinks", 25) * 1mm, dy: 50mm - g("randOben", 25) * 1mm,
  block(width: 210mm - 125mm - g("randRechts", 20) * 1mm, {
    set text(size: 0.9 * groesse)
    grid(columns: (auto, 1fr), column-gutter: 3mm, row-gutter: 1.2mm,
      ..data.at("info", default: ()).map(z => (text(fill: grau, z.at(0)), align(right, z.at(1)))).flatten())
  }))
#v(96mm - g("randOben", 25) * 1mm)

// ---------- Titel ----------
#let titelGroesse = g("titelgroesse", 16) * 1pt
#block(below: 5mm, {
  if stil == "elegant" { align(center, text(size: titelGroesse, weight: "regular", fill: primary, tracking: 0.08em, upper(data.at("titel", default: "")))) }
  else { text(size: titelGroesse, weight: "bold", fill: primary, data.at("titel", default: "")) + h(3mm) + text(size: titelGroesse * 0.75, fill: grau, data.at("nummer", default: "")) }
  if data.at("betreff", default: "") != "" { v(1mm); text(weight: "bold", data.betreff) }
})

// ---------- Verwendungszweck (nur Rechnungen mit offenem Betrag) ----------
#let vz = data.at("verwendungszweck", default: "")
#let hatQr = data.at("qrCode", default: none) != none and sys.inputs.at("qr", default: none) != none
#if vz != "" {
  let inhalt = {
    text(size: 0.8 * groesse, fill: grau, lb("verwendungszweck", "Verwendungszweck – bitte genau so angeben"))
    linebreak()
    text(font: ("DejaVu Sans Mono", "Menlo", "Courier New"), size: 1.1 * groesse, weight: "bold", vz)
  }
  block(below: 5mm, width: 100%, inset: (x: 4mm, y: 2.5mm), radius: 1.5mm, fill: primary.lighten(90%), stroke: (left: 2pt + primary),
    if hatQr {
      grid(columns: (1fr, auto), column-gutter: 4mm, align(horizon, inhalt),
        align(center, { image(sys.inputs.qr, width: 22mm); v(-1mm); text(size: 0.7 * groesse, fill: grau, data.qrCode) }))
    } else { inhalt })
}

#let absatz(t) = if t != none and t != "" { block(below: 4mm, t.split("\n\n").map(p => par(p.split("\n").join(linebreak()))).join()) }
#absatz(data.at("textVor", default: ""))

// ---------- Positionstabelle ----------
#let sp = g("spalten", (:))
#let zeigen(k, d) = sp.at(k, default: d)
#let spalten = (
  ("nr", lb("pos", "Pos."), auto, left),
  ("bez", lb("bez", "Bezeichnung"), 1fr, left),
  ("menge", lb("menge", "Menge"), auto, right),
  ("einheit", lb("einheit", "Einheit"), auto, left),
  ("einzel", lb("einzel", "Einzelpreis"), auto, right),
  ("rabatt", lb("rabatt", "Rabatt"), auto, right),
  ("steuer", lb("steuer", "USt."), auto, right),
  ("gesamt", lb("gesamt", "Gesamt"), auto, right),
).filter(s => s.at(0) == "bez" or zeigen(s.at(0), s.at(0) not in ("rabatt", "steuer")))
#let positionen = data.at("positionen", default: ())
#let tabStil = g("tabelle", if stil == "minimal" { "linien" } else if stil == "kompakt" { "linien" } else { "zebra" })
#let zeilen = ()
#for p in positionen {
  let typ = p.at("typ", default: "artikel")
  if typ == "titel" {
    zeilen.push(table.cell(colspan: spalten.len(), inset: (top: 3mm, bottom: 1.5mm, x: 2mm), text(weight: "bold", fill: primary, p.at("bez", default: ""))))
  } else if typ == "text" {
    zeilen.push(table.cell(colspan: spalten.len(), p.at("bez", default: "")))
  } else if typ == "zwischensumme" {
    zeilen.push(table.cell(colspan: spalten.len() - 1, align(right, text(weight: "bold", p.at("bez", default: lb("zwischensumme", "Zwischensumme"))))))
    zeilen.push(align(right, text(weight: "bold", p.at("gesamt", default: ""))))
  } else {
    for s in spalten {
      let k = s.at(0)
      let inhalt = if k == "bez" {
        let teile = (text(weight: "medium", p.at("bez", default: "")),)
        if p.at("hinweis", default: "") != "" { teile.push(text(size: 0.85em, fill: akzent, " (" + p.hinweis + ")")) }
        if p.at("lang", default: "") != "" { teile.push(linebreak() + text(size: 0.85em, fill: grau, p.lang.split("\n").join(linebreak()))) }
        teile.join()
      } else { p.at(k, default: "") }
      zeilen.push(align(s.at(3), inhalt))
    }
  }
}
#let kopfFarbe = if tabStil == "zebra" { primary } else { none }
#table(
  columns: spalten.map(s => s.at(2)),
  inset: (x: 2mm, y: if stil == "kompakt" { 1.4mm } else { 2mm }),
  stroke: (x, y) => if tabStil == "linien" { (bottom: 0.4pt + luma(200)) } else if tabStil == "gitter" { 0.4pt + luma(200) } else { none },
  fill: (x, y) => if y == 0 and kopfFarbe != none { kopfFarbe } else if tabStil == "zebra" and calc.even(y) and y > 0 { luma(246) },
  table.header(..spalten.map(s => align(s.at(3), text(weight: "bold", fill: if kopfFarbe != none { white } else { primary }, s.at(1))))),
  ..zeilen,
)

// ---------- Summen ----------
#let summen = data.at("summen", default: ())
#if summen.len() > 0 {
  v(2mm)
  align(right, block(width: 80mm, {
    grid(columns: (1fr, auto), column-gutter: 4mm, row-gutter: 1.6mm,
      ..summen.map(z => {
        let fett = z.len() > 2 and z.at(2) == true
        let f(t) = if fett { text(weight: "bold", size: 1.1em, t) } else { t }
        (f(z.at(0)), align(right, f(z.at(1))))
      }).flatten())
    if summen.any(z => z.len() > 2 and z.at(2) == true) { v(-0.5mm); line(length: 100%, stroke: 0.8pt + primary) }
  }))
}

#for h in data.at("hinweise", default: ()) { block(above: 3mm, text(size: 0.9em, h)) }
#v(3mm)
#absatz(data.at("textNach", default: ""))

#if hatQr and vz == "" {
  // QR-Code (z. B. GiroCode) kommt als PNG-Bytes.
  block(above: 4mm, grid(columns: (auto, 1fr), gutter: 3mm, image(sys.inputs.qr, width: 24mm), align(horizon, text(size: 0.85em, fill: grau, data.qrCode))))
}
