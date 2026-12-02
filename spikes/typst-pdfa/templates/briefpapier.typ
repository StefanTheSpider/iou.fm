// Erzeugt ein Test-Briefpapier (wie es ein Kunde als PDF hochladen würde).
#set page(paper: "a4", margin: 0pt)
#place(top + left, rect(width: 100%, height: 18mm, fill: rgb("#1f4e79")))
#place(top + right, dx: -20mm, dy: 5mm, text(fill: white, size: 14pt, weight: "bold")[MUSTER BAU])
#place(bottom + left, rect(width: 100%, height: 4mm, fill: rgb("#e7b15a")))
