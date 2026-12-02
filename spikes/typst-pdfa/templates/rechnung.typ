// Spike-Vorlage: Rechnung mit Briefpapier (PDF als Hintergrund), Positionstabelle über
// Seitengrenzen, Seitenzahlen "Seite x von y" und eingebettetem E-Rechnungs-XML.
#let data = json(bytes(sys.inputs.at("data", default: "{}")))
#let primary = rgb(data.at("primary", default: "#1f4e79"))
#set document(title: "Rechnung " + data.nummer, author: data.firma)
#set text(font: "Libertinus Serif", size: 10pt, lang: "de")
#set page(
  paper: "a4",
  margin: (top: 45mm, bottom: 30mm, left: 25mm, right: 20mm),
  background: if data.at("briefpapier", default: false) { image("briefpapier.png", width: 100%, height: 100%) },
  footer: context [
    #set text(size: 8pt, fill: luma(90))
    #data.firma · #data.adresse #h(1fr) Seite #counter(page).display() von #counter(page).final().first()
  ],
)
#pdf.attach("factur-x.xml", bytes(sys.inputs.at("xml", default: "<x/>")), relationship: "alternative", mime-type: "text/xml", description: "Factur-X/ZUGFeRD")

#text(size: 7pt)[#data.firma · #data.adresse]\
#v(2mm)
#data.kunde

#v(12mm)
#grid(columns: (1fr, auto),
  text(size: 18pt, weight: "bold", fill: primary)[Rechnung],
  align(right)[Nr. #data.nummer\ Datum: #data.datum\ Leistung: #data.leistung])
#v(6mm)
#data.anschreiben
#v(4mm)
#table(
  columns: (auto, 1fr, auto, auto, auto),
  stroke: none,
  fill: (_, y) => if y == 0 { primary } else if calc.odd(y) { luma(245) },
  table.header(..("Pos.", "Bezeichnung", "Menge", "Einzelpreis", "Gesamt").map(h => text(fill: white, weight: "bold", h))),
  ..data.positionen.enumerate().map(((i, p)) => (str(i + 1), p.bez, p.menge, p.preis, p.gesamt)).flatten()
)
#align(right)[
  #grid(columns: (auto, auto), gutter: 4pt,
    [Netto:], data.netto, [USt 19 %:], data.steuer, text(weight: "bold")[Gesamt:], text(weight: "bold", data.brutto))
]
