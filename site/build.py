#!/usr/bin/env python3
"""Erzeugt die Marketing-Website von iou.fm (docs/*.html) aus einer Quelle.

Aufruf:  python3 site/build.py
Regel:   Nur Funktionen beschreiben, die es in iou.fm wirklich gibt (Quelle: Bedienungsanleitung.md).
         Preis auf allen Seiten nur „ab 9,99 €“. Details stehen eingeklappt auf preise.html.
"""
import html, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent
DOCS = ROOT.parent / "docs"
BASE = "https://iou.fork-and-merge.com/"
RELEASES = "https://github.com/StefanTheSpider/iou.fm/releases/latest"

CSS = (ROOT / "site.css").read_text()
(DOCS / "assets").mkdir(exist_ok=True)
(DOCS / "assets" / "site.css").write_text(CSS)
(DOCS / "assets" / "messung.js").write_text((ROOT / "messung.js").read_text())

# --------------------------------------------------------------------------- Navigation
FUNKTIONEN = [
    ("e-rechnung.html", "Rechnungen & E-Rechnung", "Schreiben, festschreiben, automatisch versenden"),
    ("eingangsrechnungen.html", "Lieferanten bezahlen", "Rechnungen prüfen, eine SEPA-Datei"),
    ("erstattungen.html", "Shop-Erstattungen", "Kunden Geld zurückzahlen, gesammelt"),
    ("gehaelter.html", "Gehälter überweisen", "Aus dem DATEV-Lohn-PDF"),
    ("belege.html", "Belege & Steuerberater", "Weiterleiten, archivieren, an DATEV"),
    ("ebics.html", "Direkt an die Bank", "EBICS statt Datei-Upload"),
    ("shopify.html", "Shopify", "Rechnung zu jeder Bestellung"),
    ("sicherheit.html", "Sicherheit", "Ende-zu-Ende verschlüsselt"),
]


def nav():
    items = "".join(f'<a href="{h}">{t}<small>{s}</small></a>' for h, t, s in FUNKTIONEN)
    mob = "".join(f'<a href="{h}">{t}</a>' for h, t, _ in FUNKTIONEN)
    return f"""<nav class="nav">
  <div class="pill">
    <a class="logo" href="index.html">iou<span class="d">.</span>fm</a>
    <div class="links">
      <div class="dd"><button type="button" aria-haspopup="true">Funktionen</button><div class="menu">{items}</div></div>
      <a class="hideS" href="shop-anbindung.html">Shop-Anbindung</a>
      <a class="hideS" href="preise.html">Preis</a>
      <a class="hideS" href="anleitung.html">Anleitung</a>
      <a class="btn-primary" id="nav-laden" href="download.html">Download</a>
    </div>
    <button class="burger" type="button" aria-expanded="false" aria-controls="mnav">Menü</button>
  </div>
  <div class="mnav" id="mnav">{mob}<div class="sep"></div><a href="shop-anbindung.html">Shop-Anbindung</a><a href="preise.html">Preis</a><a href="anleitung.html">Anleitung</a><a href="download.html">Download</a></div>
</nav>"""


FOOTER = f"""<footer>
  <div class="wrap">
    <div class="foot">
      <div><a class="logo" href="index.html" style="display:inline">iou<span class="d">.</span>fm</a>
        <p>Rechnungen schreiben, Geld auszahlen, Belege ablegen. Für macOS und Windows.</p>
        <p><a href="download.html" style="display:inline;font-weight:800">7 Tage kostenlos testen →</a></p></div>
      <div><h4>Funktionen</h4>
        <a href="e-rechnung.html">Rechnungen &amp; E-Rechnung</a><a href="eingangsrechnungen.html">Lieferanten bezahlen</a>
        <a href="erstattungen.html">Shop-Erstattungen</a><a href="gehaelter.html">Gehälter überweisen</a>
        <a href="belege.html">Belege &amp; Steuerberater</a><a href="ebics.html">EBICS-Direktversand</a></div>
      <div><h4>Shop-Anbindung</h4>
        <a href="shopify.html">Shopify</a><a href="woocommerce.html">WooCommerce</a><a href="shopware.html">Shopware</a>
        <a href="shop-anbindung.html">Alle Anbindungen</a></div>
      <div><h4>iou.fm</h4>
        <a href="preise.html">Preis</a><a href="sicherheit.html">Sicherheit</a><a href="download.html">Download</a>
        <a href="anleitung.html">Anleitung</a><a href="impressum.html">Impressum</a><a href="datenschutz.html">Datenschutz</a><a href="agb.html">AGB</a>
        <a href="#" data-messung>Cookie-Einstellungen</a></div>
    </div>
    <p style="margin:0">iou.fm wird entwickelt von der <a href="https://www.fork-and-merge.com" rel="noopener">Fork &amp; Merge UG (haftungsbeschränkt)</a>, Hamburg. Angebot richtet sich an Unternehmen, Preise netto zzgl. USt.</p>
  </div>
</footer>"""

JS = """<script>
(function(){
  // Rechner erkennen: Download-Knöpfe laden mit einem Klick gleich die passende Version.
  var ua=navigator.userAgent, os=/android|iphone|ipad|ipod/i.test(ua)||(/mac/i.test(ua)&&navigator.maxTouchPoints>1)?"":/mac/i.test(ua)?"mac":/windows/i.test(ua)?"win":"";
  if(os){document.querySelectorAll('a.btn-primary[href="download.html"]').forEach(function(a){a.href="download.html#"+os;});
    var n=document.getElementById("nav-laden");if(n)n.textContent=os==="mac"?"Für Mac laden":"Für Windows laden";}
  var b=document.querySelector('.burger'),m=document.getElementById('mnav');
  if(b&&m)b.addEventListener('click',function(){var o=m.classList.toggle('open');b.setAttribute('aria-expanded',o?'true':'false');});
  var box=document.querySelector('#film .film');
  if(box){var cover=box.querySelector('.cover');
    function play(){ if(box.querySelector('video')){box.querySelector('video').play();return;}
      var big=window.matchMedia('(min-width: 70em)').matches;
      var v=document.createElement('video'); v.src=big?'media/iou-spot-1080.mp4':'media/iou-spot-720.mp4';
      v.poster='media/spot-poster.jpg'; v.controls=true; v.playsInline=true; v.preload='auto';
      v.setAttribute('aria-label','iou.fm in 60 Sekunden');
      v.addEventListener('ended',function(){v.poster='media/spot-endcard.jpg';});
      box.appendChild(v); cover.remove(); var p=v.play(); if(p&&p.catch)p.catch(function(){}); }
    cover.addEventListener('click',play);
    document.querySelectorAll('[data-play]').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();
      document.getElementById('film').scrollIntoView({behavior:'smooth',block:'center'}); play();});});
  }
})();
</script>"""

DOWNLOAD_JS = """<script>
(function(){
  var REPO="StefanTheSpider/iou.fm";
  var p=((navigator.userAgentData&&navigator.userAgentData.platform)||navigator.platform||navigator.userAgent).toLowerCase();
  if(p.indexOf("mac")>-1)document.getElementById("dl-mac").classList.add("primary");
  if(p.indexOf("win")>-1)document.getElementById("dl-win").classList.add("primary");
  ["mac","win"].forEach(function(o){document.getElementById("btn-"+o).addEventListener("click",function(){window.iouLead&&window.iouLead("download-"+o);});});
  // Handy und Tablet: iou.fm läuft dort nicht, also den Link an den Rechner schicken.
  var handy=/android|iphone|ipad|ipod/i.test(navigator.userAgent)||(p.indexOf("mac")>-1&&navigator.maxTouchPoints>1);
  if(handy){
    var url="https://iou.fork-and-merge.com/download.html", text="iou.fm für Mac und Windows laden: "+url;
    var teilen=document.getElementById("teilen"), ok=document.getElementById("handy-ok");
    var fertig=function(t,weg){ok.textContent=t;window.iouLead&&window.iouLead(weg);};
    document.getElementById("handy").hidden=false;
    document.getElementById("dl-mac").classList.remove("primary");
    document.getElementById("mailen").href="mailto:?subject="+encodeURIComponent("iou.fm am Rechner laden")+"&body="+encodeURIComponent(text);
    document.getElementById("mailen").addEventListener("click",function(){window.iouLead&&window.iouLead("link-mail");});
    if(navigator.share){teilen.hidden=false;teilen.addEventListener("click",function(){
      navigator.share({title:"iou.fm",text:"iou.fm für Mac und Windows laden",url:url}).then(function(){fertig("Link geteilt.","link-teilen");}).catch(function(){});});}
    document.getElementById("kopieren").addEventListener("click",function(){
      var nein=function(){ok.textContent="Kopieren geht hier nicht. Die Adresse: "+url;};
      if(!navigator.clipboard)return nein();
      navigator.clipboard.writeText(url).then(function(){fertig("Link kopiert.","link-kopieren");},nein);});
  }
  // Mit #mac oder #win startet der Download von selbst, einmal je Klick.
  var geladen=false, starten=function(){
    var o=(location.hash.match(/^#(mac|win)$/)||[])[1];
    if(!o||!geladen||handy)return;
    var ziel=document.getElementById("btn-"+o), s=document.getElementById("start");
    history.replaceState(null,"",location.pathname+location.search);
    document.getElementById("start-link").href=ziel.href;s.hidden=false;
    window.iouLead&&window.iouLead("download-"+o);
    location.href=ziel.href;
  };
  window.addEventListener("hashchange",starten);
  fetch("https://api.github.com/repos/"+REPO+"/releases/latest",{headers:{"Accept":"application/vnd.github+json"}})
   .then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(rel){
     var a=rel.assets||[];var f=function(re){var x=a.find(function(y){return re.test(y.name);});return x?x.browser_download_url:null;};
     var mac=f(/universal\\.dmg$/i)||f(/\\.dmg$/i), win=f(/x64-setup\\.exe$/i)||f(/\\.exe$/i)||f(/\\.msi$/i);
     if(mac)document.getElementById("btn-mac").href=mac; if(win)document.getElementById("btn-win").href=win;
     geladen=!!(mac&&win);starten();
     var d=rel.published_at?new Date(rel.published_at).toLocaleDateString("de-DE"):"";
     document.getElementById("ver").textContent="Aktuelle Version "+(rel.tag_name||"")+(d?" · "+d:"");
   }).catch(function(){document.getElementById("ver").innerHTML='Aktuelle Version auf der <a href="https://github.com/'+REPO+'/releases/latest">Releases-Seite</a>.';});
})();
</script>"""

MICRO = "7 Tage kostenlos · ohne Zahlungsdaten · danach ab 9,99 € netto im Monat · monatlich kündbar"


def esc(s):
    return html.escape(s, quote=True)


_SV = '<svg viewBox="0 0 24 24" fill="none" stroke="#8F6F22" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>'
ICONS = {
    "🧾": '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    "📥": '<path d="M4 13l2-8h12l2 8v6H4z"/><path d="M4 13h5a3 3 0 0 0 6 0h5"/>',
    "↩️": '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    "👥": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    "🗂️": '<path d="M3 6h6l2 2h10v11H3z"/><path d="M3 10h18"/>',
    "🏦": '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
    "🔄": '<path d="M20 11a8 8 0 0 0-14-5L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14 5l2-2"/><path d="M20 21v-5h-5"/>',
}


def page(fname, title, desc, body, schema=None, extra_js=""):
    for e, svg in ICONS.items():
        body = body.replace(e, _SV.format(svg))
    url = BASE + ("" if fname == "index.html" else fname)
    ld = f'<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>' if schema else ""
    doc = f"""<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}" />
<link rel="canonical" href="{url}" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<meta name="theme-color" content="#FBFAF7" />
<meta property="og:site_name" content="iou.fm" />
<meta property="og:locale" content="de_DE" />
<meta property="og:type" content="website" />
<meta property="og:url" content="{url}" />
<meta property="og:title" content="{esc(title)}" />
<meta property="og:description" content="{esc(desc)}" />
<meta property="og:image" content="{BASE}og.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/png" href="favicon.png" />
<link rel="preload" href="media/hanken.woff2" as="font" type="font/woff2" crossorigin />
<link rel="stylesheet" href="assets/site.css" />
{ld}
</head>
<body>
{nav()}
<main id="top">
{body}
</main>
{FOOTER}
{JS}
<script src="assets/messung.js"></script>
{extra_js}
</body>
</html>
"""
    (DOCS / fname).write_text(doc)
    return fname


# --------------------------------------------------------------------------- Bausteine
def checks(items):
    return '<ul class="checks">' + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


def cta(primary="7 Tage kostenlos testen", second=None):
    s = f'<a class="btn-primary" href="download.html">{primary}</a>'
    if second:
        s += f' <a class="btn-ghost" href="{second[1]}">{second[0]}</a>'
    return f'<div class="cta">{s}</div><p class="micro">{MICRO}</p>'


def frame(img, alt):
    return f'<div class="frame"><div class="bar"><i></i><i></i><i></i></div><img src="media/{img}" width="1400" height="566" alt="{esc(alt)}" /></div>'


def _chrome(title, tabs, on, inner):
    t = "".join(f'<b class="{"on" if x == on else ""}">{x}</b>' for x in tabs)
    return f'<div class="mock"><div class="top"><i></i><i></i><i></i><span class="t">iou<span>.</span>fm</span><div class="tabs">{t}</div></div><div class="body">{inner}</div></div>'


def _row(on, name, sub, iban, amount, pill):
    k, txt = pill
    return f'<div class="mrow"><span class="bx{"" if on else " off"}">{"✓" if on else ""}</span><span class="n">{name}<small>{sub}</small></span><span class="ib">{iban}</span><span class="am">{amount}</span><span class="pill2 {k}">{txt}</span></div>'


def mock_erstattungen():
    rows = "".join([
        _row(True, "Lena Hoffmann", "Bestellung #10482 · voll", "DE89 •••• 00", "189,00 €", ("ok", "IBAN ✓")),
        _row(True, "Jonas Weber", "Bestellung #10477 · Stornogebühr 10 %", "DE02 •••• 51", "76,50 €", ("ok", "IBAN ✓")),
        _row(True, "Sara Yilmaz", "Bestellung #10469 · fester Betrag", "AT61 •••• 3201", "40,00 €", ("ok", "IBAN ✓")),
        _row(False, "Tim Krüger", "Bestellung #10431", "DE44 •••• 31", "112,30 €", ("warn", "schon erstattet")),
    ])
    inner = f'<h4>Erstattungen</h4><p class="sub">Aus dem Shop geladen · per Bestellnummer</p>{rows}<div class="mbar"><span class="s">ausgewählt<b>3</b></span><span class="s">Summe<b>305,50 €</b></span><span class="go">SEPA-Datei erstellen</span></div>'
    return _chrome("Erstattungen", ["Start", "Erstattungen", "Archiv"], "Erstattungen", inner)


def mock_eingang():
    rows = "".join([
        _row(True, "Papier &amp; Druck GmbH", "RE-2026-1184 · geprüft", "DE12 •••• 90", "1.240,00 €", ("ok", "freigegeben")),
        _row(True, "Lager Nord KG", "LN-55721 · geprüft", "DE75 •••• 99", "3.580,20 €", ("ok", "freigegeben")),
        _row(False, "Webhosting Süd", "WS-9912 · per E-Mail", "DE91 •••• 89", "49,90 €", ("gold", "zu prüfen")),
        _row(False, "Spedition Ost", "SO-2026-077", "DE27 •••• 00", "860,00 €", ("warn", "schon bezahlt")),
    ])
    inner = f'<h4>Eingangsrechnungen</h4><p class="sub">2 Rechnungen warten auf deine Prüfung</p>{rows}<div class="mbar"><span class="s">freigegeben<b>2</b></span><span class="s">Summe<b>4.820,20 €</b></span><span class="go">SEPA-Datei erstellen</span></div>'
    return _chrome("Eingang", ["Start", "Eingangsrechnungen", "Rechnungsarchiv"], "Eingangsrechnungen", inner)


def mock_rechnung():
    return """<div class="doc"><div class="hd"><span class="logo2">Deine Firma</span><span class="meta">Rechnung RE-2026-00042<br>Datum 16.12.2026<br>Bestellung #10482</span></div>
<h5>Rechnung</h5><table><tbody><tr><td>2 × Konzertticket</td><td>158,00 €</td></tr><tr><td>Versand</td><td>4,90 €</td></tr><tr><td>Netto</td><td>136,89 €</td></tr><tr><td>USt. 19 %</td><td>26,01 €</td></tr><tr class="sum"><td>Gesamt</td><td>162,90 €</td></tr></tbody></table>
<div class="pay"><span class="qr" aria-hidden="true"></span><span><b style="color:var(--ink)">Verwendungszweck – bitte genau so angeben</b><br>10482 / RE-2026-00042<br><span style="color:var(--muted)">QR-Code mit der Banking-App scannen</span></span></div>
<div class="badges2"><span class="pill2 ok">ZUGFeRD · EN 16931</span><span class="pill2 ok">KoSIT: annehmbar</span><span class="pill2 gold">festgeschrieben</span></div></div>"""


def mock_ebics():
    inner = """<h4>Zahlungslauf bereit</h4><p class="sub">3 Erstattungen · 305,50 € · Ausführung 17.12.2026</p>
<div class="mrow s3"><span class="bx">✓</span><span class="n">SEPA-Datei erstellt<small>pain.001 · 3 Zahlungen</small></span><span class="pill2 ok">fertig</span></div>
<div class="mrow s3"><span class="bx">✓</span><span class="n">Per EBICS an die Bank<small>Auftrag übermittelt</small></span><span class="pill2 ok">gesendet</span></div>
<div class="mrow s3"><span class="bx off"></span><span class="n">Freigabe bei der Bank<small>wie gewohnt mit TAN</small></span><span class="pill2 gold">du gibst frei</span></div>
<div class="mbar"><span class="s">Bank<b>EBICS aktiv</b></span><span class="go">Per EBICS an Bank senden</span></div>"""
    return _chrome("EBICS", ["Start", "Erstattungen", "Archiv"], "Erstattungen", inner)


def phero(crumb, eyebrow, h1, lead, items, visual=None, second=None):
    vis = f'<div class="shot-wrap">{visual}</div>' if visual else ""
    solo = "" if visual else " solo"
    return f"""<header class="phero{solo}">
  <div class="wrap hero-grid">
    <div>
      <p class="crumbs"><a href="index.html">iou.fm</a> › {crumb}</p>
      <p class="eyebrow">{eyebrow}</p>
      <h1>{h1}</h1>
      <p class="lead">{lead}</p>
      {checks(items)}
      {cta(second=second)}
    </div>
    {vis}
  </div>
</header>"""


def points_section(tag, h2, points, visual=None, rev=False, tint=False):
    pts = "".join(f'<div class="p"><span class="dot"></span><div><h3>{h}</h3><p>{p}</p></div></div>' for h, p in points)
    vis = f'<div class="visual">{visual}</div>' if visual else ""
    cls = "row rev" if rev else "row"
    if not visual:
        return f"""<section{' class="tint"' if tint else ''}><div class="wrap narrow"><span class="tag">{tag}</span><h2 style="margin-bottom:1.625rem">{h2}</h2><div class="points">{pts}</div></div></section>"""
    return f"""<section{' class="tint"' if tint else ''}><div class="wrap"><div class="{cls}">{vis}<div><span class="tag">{tag}</span><h2>{h2}</h2><div class="points">{pts}</div></div></div></div></section>"""


def steps(h2, items, tint=True, eyebrow="So geht's"):
    s = "".join(f'<div class="step"><div class="t"><span class="n">{i+1}</span><h3>{h}</h3><p>{p}</p></div></div>' for i, (h, p) in enumerate(items))
    return f"""<section{' class="tint"' if tint else ''}><div class="wrap"><div class="center"><p class="eyebrow">{eyebrow}</p><h2>{h2}</h2></div><div class="steps">{s}</div></div></section>"""


def vn(eyebrow, h2, rows, lead="", tint=False):
    r = "".join(f'<div class="r"><div class="b">{b}</div><div class="x">→</div><div class="a">{a}</div></div>' for b, a in rows)
    l = f'<p class="lead">{lead}</p>' if lead else ""
    return f"""<section{' class="tint"' if tint else ''}><div class="wrap narrow"><div class="center"><p class="eyebrow">{eyebrow}</p><h2>{h2}</h2>{l}</div><div class="vn">{r}</div></div></section>"""


def gains(items):
    g = "".join(f"<div><b>{t}</b>{p}</div>" for t, p in items)
    return f'<div class="gain">{g}</div>'


RECHNER = """<section class="tint" id="rechner"><div class="wrap narrow"><div class="center"><p class="eyebrow">Zeitersparnis-Rechner</p><h2>So viel Zeit kostet dich das Abtippen heute</h2><p class="lead">Stell ein, wie viele Überweisungen du im Monat machst – Erstattungen, Gehälter und Lieferantenrechnungen zusammen.</p></div>
<div class="calc"><div class="chips"><button class="chip" data-n="30">30</button><button class="chip active" data-n="250">250</button><button class="chip" data-n="500">500</button><button class="chip" data-n="1000">1000</button></div>
<p class="countline"><b id="count">250</b> Überweisungen im Monat</p><input type="range" id="range" min="20" max="1000" step="10" value="250" aria-label="Anzahl Überweisungen pro Monat" />
<div class="results"><div class="res"><div class="v muted" id="rManual">–</div><div class="k">von Hand (Std. im Monat)</div></div><div class="res"><div class="v good" id="rApp">–</div><div class="k">mit iou.fm (Std. im Monat)</div></div><div class="res"><div class="v gold" id="rSaveMo">–</div><div class="k">gespart im Monat</div></div><div class="res"><div class="v gold" id="rSaveYr">–</div><div class="k">gespart im Jahr (≈ <span id="rDays">–</span> Arbeitstage)</div></div></div>
<p class="small" style="margin-top:1rem">Annahme: 5 Minuten pro Überweisung von Hand inklusive Prüfen, mit iou.fm 10 Minuten pro Zahlungslauf plus 6 Sekunden Sichtprüfung je Position. Bei 35 € Bürokosten pro Stunde sind das <span id="rMoney" style="color:var(--gold-d);font-weight:800">–</span> im Jahr. Rechenbeispiel, keine Garantie.</p>
<div class="cta" style="justify-content:center;margin-top:1.25rem"><a class="btn-primary" href="download.html">Diese Zeit zurückholen – 7 Tage kostenlos</a></div></div></div></section>"""

RECHNER_JS = """<script>
(function(){var r=document.getElementById('range');if(!r)return;var c=document.getElementById('count'),ch=document.querySelectorAll('#rechner .chip'),nf=new Intl.NumberFormat('de-DE');
var f=function(h){return nf.format(Math.round(h*10)/10)+' h';};
function u(n){var m=n*5/60,a=(10+n*0.1)/60,s=m-a;c.textContent=nf.format(n);
document.getElementById('rManual').textContent=f(m);document.getElementById('rApp').textContent=f(a);document.getElementById('rSaveMo').textContent=f(s);
document.getElementById('rSaveYr').textContent=f(s*12);document.getElementById('rDays').textContent=nf.format(Math.round(s*12/8));
document.getElementById('rMoney').textContent='≈ '+nf.format(Math.round(s*35*12/10)*10)+' €';}
r.addEventListener('input',function(){var n=parseInt(r.value,10);ch.forEach(function(x){x.classList.toggle('active',parseInt(x.dataset.n,10)===n);});u(n);});
ch.forEach(function(x){x.addEventListener('click',function(){var n=parseInt(x.dataset.n,10);r.value=n;ch.forEach(function(y){y.classList.remove('active');});x.classList.add('active');u(n);});});u(250);})();
</script>"""


def faq(items, h2="Häufige Fragen"):
    d = "".join(f'<details class="faq"{" open" if i == 0 else ""}><summary>{q}</summary><p>{a}</p></details>' for i, (q, a) in enumerate(items))
    return f"""<section class="block"><div class="wrap narrow"><p class="eyebrow">FAQ</p><h2>{h2}</h2><div style="margin-top:1.5rem">{d}</div></div></section>"""


def faq_schema(items):
    import re
    strip = lambda s: re.sub(r"<[^>]+>", "", s)
    return {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": strip(q), "acceptedAnswer": {"@type": "Answer", "text": strip(a)}} for q, a in items]}


def related(exclude):
    picks = [f for f in FUNKTIONEN if f[0] != exclude][:6]
    c = "".join(f'<a class="card" href="{h}"><h3>{t}</h3><p>{s}</p><span class="more">Mehr erfahren →</span></a>' for h, t, s in picks)
    return f"""<section class="related"><div class="wrap"><div class="center"><p class="eyebrow">Alles in einer App</p><h2>Was iou.fm noch für dich erledigt</h2></div><div class="cards">{c}</div></div></section>"""


def final(h2="Probier iou.fm aus – 7 Tage kostenlos", p="Ohne Zahlungsdaten. Danach ab 9,99 € netto im Monat, monatlich kündbar."):
    return f"""<section><div class="wrap"><div class="final"><h2>{h2}</h2><p>{p}</p><div class="cta"><a class="btn-primary btn-gold" href="download.html">App laden und testen</a><a class="btn-ghost" href="preise.html">Preis ansehen</a></div></div></div></section>"""


def notice_erechnung():
    return """<section style="padding-bottom:0"><div class="wrap"><div class="notice"><div><h3>Ab 1. Januar 2027 gilt die E-Rechnungspflicht</h3><p>Firmen mit mehr als 800.000 € Vorjahresumsatz müssen Rechnungen an andere Firmen dann als E-Rechnung ausstellen, ab 2028 alle. <b>Mit iou.fm ist jede Rechnung schon heute eine ZUGFeRD-E-Rechnung.</b></p></div><a class="btn-primary btn-gold" href="e-rechnung.html">Mehr zur E-Rechnung</a></div></div></section>"""


SOFTWARE = {"@type": "SoftwareApplication", "name": "iou.fm", "applicationCategory": "BusinessApplication",
            "operatingSystem": "macOS, Windows", "url": BASE, "inLanguage": "de",
            "offers": {"@type": "Offer", "price": "9.99", "priceCurrency": "EUR", "description": "ab 9,99 € netto im Monat"},
            "author": {"@type": "Organization", "name": "Fork & Merge UG (haftungsbeschränkt)"}}


def schema(*parts):
    return {"@context": "https://schema.org", "@graph": [SOFTWARE, *parts]}


# =========================================================================== STARTSEITE
HOME_FAQ = [
    ("Für wen ist iou.fm gemacht?", "Für Online-Händler und kleine Firmen, die Rechnungen schreiben, Geld per Überweisung auszahlen und ihre Belege zum Steuerberater bringen müssen. Shopify, WooCommerce und Shopware lassen sich anbinden, nötig ist ein Shop aber nicht."),
    ("Erstellt iou.fm E-Rechnungen?", "Ja. Jede Rechnung entsteht als ZUGFeRD-PDF nach EN 16931, für Behörden mit Leitweg-ID als XRechnung. Per Klick prüfst du sie beim amtlichen Prüfdienst der KoSIT."),
    ("Funktioniert das mit meiner Bank?", "Ja, mit jeder Bank, die SEPA-Dateien annimmt. Du lädst die Datei in dein Online-Banking oder deine Banking-Software. Mit dem Zusatzmodul EBICS geht sie direkt aus der App an die Bank."),
    ("Was kostet iou.fm?", "Ab 9,99 € netto im Monat, alle Funktionen und unbegrenzt viele Nutzer inklusive. Was es bei dir genau kostet, rechnest du auf der <a href=\"preise.html\">Preisseite</a> in zehn Sekunden aus. Die ersten 7 Tage sind kostenlos, ohne Zahlungsdaten."),
    ("Wie sicher sind meine Daten?", "Deine Daten sind Ende-zu-Ende verschlüsselt und nur mit deinem Passwort lesbar. Gehaltsdaten und EBICS-Schlüssel verlassen deinen Rechner nie. Mehr auf der Seite <a href=\"sicherheit.html\">Sicherheit</a>."),
    ("Läuft iou.fm auf Mac und Windows?", "Ja, auf macOS (Apple Silicon und Intel) und Windows 10 und 11. Die Mac-App ist von Apple geprüft. Updates installieren sich automatisch."),
    ("Können mehrere Leute gleichzeitig arbeiten?", "Ja, mit unbegrenzt vielen Nutzern. Mitarbeiter bereiten vor, nur ein Admin erstellt die SEPA-Datei. Änderungen gleichen sich von selbst zwischen allen Geräten ab."),
]

home_body = f"""
<header class="hero">
  <div class="wrap hero-grid">
    <div>
      <p class="eyebrow">Für Online-Händler und kleine Firmen</p>
      <h1>Rechnungen schreiben, Geld auszahlen, Belege ablegen. <span class="u">In einer App.</span></h1>
      {checks(["Zu jeder Shopify-Bestellung automatisch eine E-Rechnung, centgenau wie im Shop",
               "Erstattungen, Gehälter und Lieferantenrechnungen als <strong>eine</strong> geprüfte SEPA-Überweisung",
               "Belege revisionssicher im Archiv und automatisch beim Steuerberater"])}
      <div class="cta"><a class="btn-primary" href="download.html">7 Tage kostenlos testen</a><a class="btn-ghost" href="#film" data-play>▶ Film ansehen (1 Min.)</a></div>
      <p class="micro">{MICRO}</p>
    </div>
    <div class="shot-wrap">
      {mock_erstattungen()}
    </div>
  </div>
</header>

<div class="trust"><div class="wrap"><p>Funktioniert mit</p>
  <div class="names"><span>Shopify</span><span>WooCommerce</span><span>Shopware</span><span>DATEV</span><span>EBICS</span><span>jeder SEPA-Bank</span></div></div></div>

{vn("Kommt dir das bekannt vor?", "Schluss mit Handarbeit rund ums Geld", [
    ("Jede Erstattung einzeln ins Online-Banking tippen", "Alle offenen Erstattungen als <b>eine</b> SEPA-Datei"),
    ("Lieferantenrechnungen abtippen: Name, IBAN, Betrag, Rechnungsnummer", "iou.fm liest alles selbst aus, du prüfst und gibst frei"),
    ("Rätseln, ob eine Rechnung schon bezahlt ist", "Bezahlte Rechnungen liegen im Archiv und können nicht ein zweites Mal raus"),
    ("Zu jeder Shop-Bestellung eine Rechnung von Hand schreiben", "Die Rechnung entsteht automatisch, centgenau wie im Shop"),
    ("Belege suchen, sammeln und der Kanzlei hinterherschicken", "Weiterleiten genügt: archiviert, an Kanzlei und DATEV"),
    ("Gehälter aus der Lohnabrechnung abschreiben", "Lohn-PDF hineinziehen, Lohndatei herunterladen"),
], lead="IBANs abtippen, Rechnungen zusammensuchen, Belege nachreichen – iou.fm nimmt dir genau diese Handgriffe ab.")}

<section>
  <div class="wrap">
    <div class="center"><p class="eyebrow">Was du bekommst</p><h2>Mehr Zeit für dein Geschäft</h2></div>
    {gains([("1 Datei", "statt jede Überweisung einzeln im Banking anzulegen und freizugeben"),
            ("1 Regel", "und jede bezahlte Shopify-Bestellung bekommt ihre E-Rechnung von selbst"),
            ("1 Adresse", "für alle Belege – archiviert und automatisch bei Kanzlei und DATEV")])}
  </div>
</section>

<section id="film-sec" class="tint">
  <div class="wrap narrow center">
    <p class="eyebrow">In einer Minute erklärt</p><h2>So sieht iou.fm im Alltag aus</h2>
    <div id="film"><div class="film"><button class="cover" type="button" aria-label="Erklärfilm abspielen: iou.fm in 60 Sekunden" style="background-image:url(media/spot-poster.jpg)"><span class="play" aria-hidden="true"></span><span class="cap"><span class="dur">1:00</span> Freitag, 21:47 Uhr, 214 offene Erstattungen – und wie es leichter geht</span></button></div></div>
  </div>
</section>

<section id="funktionen">
  <div class="wrap">
    <div class="center"><p class="eyebrow">Alles an einem Ort</p><h2>Eine App für dein Geld rein und raus</h2></div>
    <div class="cards">
      <a class="card" href="e-rechnung.html"><div class="ic">🧾</div><h3>Rechnungen &amp; E-Rechnung</h3><p>Angebote und Rechnungen schreiben, als ZUGFeRD oder XRechnung. Mit Zahlungsabgleich, Mahnungen und Automatik.</p><span class="more">Mehr erfahren →</span></a>
      <a class="card" href="eingangsrechnungen.html"><div class="ic">📥</div><h3>Lieferanten bezahlen</h3><p>Rechnungen per Mail empfangen, prüfen, freigeben und gesammelt als SEPA-Datei bezahlen.</p><span class="more">Mehr erfahren →</span></a>
      <a class="card" href="erstattungen.html"><div class="ic">↩️</div><h3>Shop-Erstattungen</h3><p>Kunden Geld zurückzahlen: voll, mit Stornogebühr oder als fester Betrag, alle in einer Überweisung.</p><span class="more">Mehr erfahren →</span></a>
      <a class="card" href="gehaelter.html"><div class="ic">👥</div><h3>Gehälter überweisen</h3><p>DATEV-Lohn-PDF hineinziehen, prüfen, Lohndatei erstellen. Lohndaten bleiben auf deinem Rechner.</p><span class="more">Mehr erfahren →</span></a>
      <a class="card" href="belege.html"><div class="ic">🗂️</div><h3>Belege &amp; Steuerberater</h3><p>Eigene Belegadresse, revisionssicheres Archiv, Versand an Kanzlei und DATEV, Export auf Knopfdruck.</p><span class="more">Mehr erfahren →</span></a>
      <a class="card" href="ebics.html"><div class="ic">🏦</div><h3>Direkt an die Bank</h3><p>Mit dem Zusatzmodul EBICS geht die Sammelüberweisung ohne Datei-Upload an deine Bank.</p><span class="more">Mehr erfahren →</span></a>
    </div>
  </div>
</section>

{notice_erechnung()}

{steps("In drei Schritten zur Sammelüberweisung", [
    ("Reinziehen", "Erstattungen aus dem Shop laden, Lohn-PDF hineinziehen oder Rechnungen per Mail empfangen."),
    ("Prüfen", "iou.fm prüft jede IBAN und warnt, wenn etwas schon bezahlt ist. Du siehst alles auf einen Blick."),
    ("Senden", "Du bekommst eine SEPA-Datei fürs Online-Banking. Mit dem Zusatzmodul EBICS geht sie direkt an die Bank.")])}

{RECHNER}

<section>
  <div class="wrap split">
    <div class="photo"><img src="media/morning.webp" width="1400" height="781" loading="lazy" alt="Ruhiger Arbeitsplatz am Morgen, Laptop geschlossen" /></div>
    <div>
      <p class="eyebrow">Warum iou.fm</p><h2>Gebaut im Tagesgeschäft eines Online-Händlers</h2>
      <p class="lead">iou.fm ist dort entstanden, wo jeden Tag Bestellungen, Erstattungen und Lieferantenrechnungen anfallen, und wird dort täglich genutzt.</p>
      <div class="facts">
        <div class="fact"><b>Unbegrenzt viele Nutzer</b>ohne Aufpreis pro Kopf</div>
        <div class="fact"><b>Vier-Augen-Prinzip</b>Mitarbeiter bereiten vor, der Admin zahlt aus</div>
        <div class="fact"><b>Ende-zu-Ende verschlüsselt</b>nur mit deinem Passwort lesbar</div>
        <div class="fact"><b>Mac und Windows</b>Updates kommen von selbst</div>
      </div>
    </div>
  </div>
</section>

<section class="tint">
  <div class="wrap narrow">
    <div class="pricebox">
      <p class="from">Preis</p>
      <div class="big">ab 9,99 €<small> / Monat</small></div>
      <p class="small">netto · alle Funktionen · unbegrenzt viele Nutzer · monatlich kündbar</p>
      <div class="cta" style="justify-content:center;margin-top:1.375rem"><a class="btn-primary" href="download.html">7 Tage kostenlos testen</a><a class="btn-ghost" href="preise.html">Preis für meine Firma berechnen</a></div>
    </div>
  </div>
</section>

{faq(HOME_FAQ, "Häufige Fragen zu iou.fm")}
{final()}
"""
page("index.html", "iou.fm – Rechnungen, E-Rechnung & SEPA-Auszahlungen für Online-Händler",
     "Rechnungen und E-Rechnungen schreiben, Erstattungen, Gehälter und Lieferantenrechnungen als eine SEPA-Überweisung auszahlen, Belege an Steuerberater und DATEV. Für Mac und Windows, ab 9,99 € im Monat, 7 Tage kostenlos.",
     home_body, extra_js=RECHNER_JS, schema=schema(faq_schema(HOME_FAQ), {"@type": "VideoObject", "name": "iou.fm in 60 Sekunden", "description": "Wie iou.fm Erstattungen, Löhne und Rechnungen zu einer geprüften SEPA-Sammelüberweisung macht.", "thumbnailUrl": BASE + "media/spot-poster.jpg", "uploadDate": "2026-10-10", "duration": "PT1M", "contentUrl": BASE + "media/iou-spot-1080.mp4"}))

# =========================================================================== PREISE
# Staffel (nur hier, eingeklappt): bis 100 0,30 · bis 500 0,20 · bis 2.000 0,10 · bis 5.000 0,06 · darüber 0,04 €
preis_body = f"""
<header class="phero solo">
  <div class="wrap hero-grid"><div class="center">
    <p class="crumbs"><a href="index.html">iou.fm</a> › Preis</p>
    <p class="eyebrow">Fair und ohne Pakete</p>
    <h1>Du zahlst nur, was du nutzt.<br><span class="u">Ab 9,99 € im Monat.</span></h1>
    <p class="lead" style="margin-left:auto;margin-right:auto">Eine kleine Grundgebühr, alle Funktionen inklusive. Je weniger du machst, desto weniger zahlst du.</p>
  </div></div>
</header>
<section style="padding-top:.5rem">
  <div class="wrap narrow">
    <div class="pricebox">
      <p class="from">Wie viele Vorgänge hast du im Monat?</p>
      <p class="countline" style="margin-top:0.5rem"><b id="pc">100</b> Vorgänge</p>
      <input type="range" id="pr" min="0" max="3000" step="10" value="100" aria-label="Vorgänge pro Monat" />
      <div class="est" id="pe">39,99 €<small> / Monat netto</small></div>
      <p class="small" style="margin-top:0.5rem">Ein Vorgang ist eine festgeschriebene Rechnung, eine Zahlung in einer SEPA-Datei oder ein Beleg, der per Mail eingeht.</p>
      <div class="inc">
        {checks(["Alle Funktionen inklusive", "Unbegrenzt viele Nutzer", "Angebote, Entwürfe, Mahnungen und Exporte kostenlos", "Keine Einrichtungskosten"])}
        {checks(["7 Tage kostenlos testen", "Ohne Zahlungsdaten testen", "Monatlich kündbar", "Bezahlung per SEPA-Lastschrift"])}
      </div>
      <div class="cta" style="justify-content:center;margin-top:1.625rem"><a class="btn-primary" href="download.html">7 Tage kostenlos testen</a></div>
    </div>
    <div class="cards">
      <div class="card"><div class="ic">🏦</div><h3>Zusatzmodul EBICS</h3><p>Sammelüberweisungen direkt aus der App an deine Bank senden, ohne Datei-Upload. 19,99 € netto im Monat, jederzeit zu- oder abbuchbar.</p></div>
      <div class="card"><div class="ic">🔄</div><h3>Zusatzmodul Bankkonto-Abruf</h3><p>Kontoumsätze automatisch abrufen und Rechnungen zuordnen. 4,99 € netto im Monat je Konto. Ohne Modul liest du den Kontoauszug als Datei ein.</p></div>
    </div>
    <details class="fine"><summary>Preisdetails</summary><div class="in">
      <p>Grundgebühr 9,99 € netto im Monat. Pro Vorgang im Kalendermonat, gestaffelt:</p>
      <table><tbody><tr><td>1 – 100</td><td>0,30 €</td></tr><tr><td>101 – 500</td><td>0,20 €</td></tr><tr><td>501 – 2.000</td><td>0,10 €</td></tr><tr><td>2.001 – 5.000</td><td>0,06 €</td></tr><tr><td>ab 5.001</td><td>0,04 €</td></tr></tbody></table>
      <p>Jeder Preis gilt für die Vorgänge innerhalb seiner Stufe. Vorgang: festgeschriebene Rechnung, Gutschrift oder Stornorechnung; Zahlung in einer SEPA-Datei (eine Datei mit 20 Zahlungen = 20 Vorgänge); per Mail eingegangener Beleg. Kostenlos: Angebote, Entwürfe, Testrechnungen, Mahnungen, E-Mails, Zahlungsabgleich, Exporte. Alle Preise netto zzgl. gesetzlicher USt. Das Angebot richtet sich ausschließlich an Unternehmer. Es gelten die <a href="agb.html">AGB</a>.</p>
    </div></details>
  </div>
</section>
{faq([
    ("Was ist ein Vorgang?", "Eine festgeschriebene Rechnung, Gutschrift oder Stornorechnung, eine Zahlung in einer SEPA-Datei oder ein Beleg, der per Mail an deine Belegadresse kommt. Angebote, Entwürfe, Testrechnungen, Mahnungen, E-Mails und Exporte zählen nicht."),
    ("Kostet jeder zusätzliche Mitarbeiter extra?", "Nein. Du legst so viele Nutzer an, wie du brauchst."),
    ("Wie teste ich iou.fm?", "App laden, Firma anlegen, loslegen. Die ersten 7 Tage sind kostenlos und du gibst dafür keine Zahlungsdaten an."),
    ("Wie bezahle ich?", "Per SEPA-Lastschrift. Das Abo schließt du in der App unter Stammdaten → Abo &amp; Lizenz ab. Dort siehst du auch jederzeit den Verbrauch des laufenden Monats."),
    ("Kann ich kündigen?", "Ja, monatlich. Rechnungen, IBAN und Kündigung findest du in der App unter Abo &amp; Lizenz."),
])}
{final()}
"""
PREIS_JS = """<script>
(function(){
  var T=[[100,30],[400,20],[1500,10],[3000,6],[Infinity,4]];
  function cents(n){var c=999,r=n;for(var i=0;i<T.length&&r>0;i++){var k=Math.min(r,T[i][0]);c+=k*T[i][1];r-=k;}return c;}
  var r=document.getElementById('pr'),pc=document.getElementById('pc'),pe=document.getElementById('pe');
  var nf=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2}),ni=new Intl.NumberFormat('de-DE');
  function u(){var n=parseInt(r.value,10);pc.textContent=ni.format(n)+(n>=3000?'+':'');pe.innerHTML=nf.format(cents(n)/100)+' €<small> / Monat netto</small>';}
  r.addEventListener('input',u);u();
})();
</script>"""
page("preise.html", "Preis – iou.fm ab 9,99 € im Monat",
     "iou.fm kostet ab 9,99 € netto im Monat: alle Funktionen, unbegrenzt viele Nutzer, monatlich kündbar. 7 Tage kostenlos testen, ohne Zahlungsdaten.",
     preis_body, schema(), PREIS_JS)

# =========================================================================== FUNKTIONSSEITEN
E_FAQ = [
    ("Welche Formate erstellt iou.fm?", "ZUGFeRD 2 / Factur-X (PDF mit eingebetteter E-Rechnung, Profil EN 16931) und XRechnung in CII oder UBL. Pro Kunde legst du das Format fest."),
    ("Kann ich die E-Rechnung prüfen lassen?", "Ja. „Offiziell prüfen (KoSIT)“ schickt sie an den amtlichen Prüfdienst. Du siehst „annehmbar“ oder die genauen Fehler. Die Rechnung wird dabei nicht gespeichert."),
    ("Kann ich eine festgeschriebene Rechnung ändern?", "Nein, so verlangen es die GoBD. Du stornierst sie mit einer Stornorechnung und schreibst eine neue."),
    ("Wie sehen meine Rechnungen aus?", "Du wählst eine von sechs Vorlagen, stellst Farben, Schrift und Logo ein oder lädst dein Briefpapier hoch. Anschrift und Infoblock sitzen nach DIN 5008 im Fensterumschlag."),
]
page("e-rechnung.html", "Rechnungen & E-Rechnung schreiben (ZUGFeRD, XRechnung) – iou.fm",
     "Angebote und Rechnungen als ZUGFeRD oder XRechnung schreiben, beim KoSIT-Prüfdienst prüfen, automatisch versenden, Zahlungen zuordnen und mahnen. iou.fm für Mac und Windows.",
     phero("Rechnungen &amp; E-Rechnung", "Rechnungen &amp; E-Rechnung", "Jede Rechnung eine E&#8209;Rechnung. <span class=\"u\">Ohne Mehraufwand.</span>",
           "Angebot schreiben, in eine Rechnung umwandeln, festschreiben, versenden. iou.fm erzeugt dabei automatisch die E-Rechnung, die ab 2027 Pflicht wird.",
           ["ZUGFeRD-PDF nach EN 16931 als Standard, XRechnung für Behörden", "Prüfung beim amtlichen Prüfdienst der KoSIT per Klick", "Zahlungsabgleich, Mahnungen und Wenn-dann-Regeln inklusive"],
           mock_rechnung())
     + vn("Vorher → Nachher", "Was sich beim Rechnungen schreiben ändert", [
         ("Rechnungen in Word oder Excel zusammenbauen", "Positionen aus deiner Artikelliste, Summen je Steuersatz rechnet die App"),
         ("Nummern von Hand vergeben und Lücken riskieren", "Nummern kommen zentral und lückenlos, auch mit mehreren Geräten"),
         ("Unklar, ob die Rechnung als E-Rechnung durchgeht", "ZUGFeRD ab Werk, Prüfung beim amtlichen KoSIT-Dienst per Klick"),
         ("Kontoauszug neben die Rechnungsliste legen und abhaken", "Zahlungseingänge werden deinen Rechnungen zugeordnet"),
         ("Offene Posten im Kopf behalten", "Überfällige Rechnungen stehen auf der Startseite, Erinnerung per Klick")])
     + notice_erechnung()
     + points_section("Schreiben", "Vom Angebot zur fertigen Rechnung", [
         ("Angebot und Rechnung", "Positionen aus deiner Artikelliste oder frei, mit Rabatt, Skonto und Zahlungsziel. Ein Klick wandelt das Angebot in eine Rechnung um."),
         ("Festschreiben nach § 14 UStG", "Die App prüft die Pflichtangaben und vergibt die nächste Nummer, zentral und lückenlos, auch mit mehreren Geräten."),
         ("Dein Look", "Sechs Vorlagen, eigenes Logo oder Briefpapier, feste Anhänge wie AGB. Rechnungen auf Deutsch oder Englisch."),
         ("Bezahlen leicht gemacht", "Jede offene Rechnung trägt einen kopierbaren Verwendungszweck und einen GiroCode. Der Kunde scannt ihn mit seiner Banking-App, alles ist ausgefüllt.")])
     + points_section("Automatik", "Rechnungen, die sich selbst verschicken", [
         ("Regeln, die sich wie ein Satz lesen", "„Wenn die Bestellung bezahlt ist, Rechnung erstellen und an den Kunden mailen.“ Die Regeln laufen auf dem iou.fm-Server, auch wenn die App zu ist."),
         ("Erst testen, dann echt", "Im Testbetrieb entstehen Testrechnungen mit eigenem Nummernkreis. Es geht nichts an Kunden raus, bis du den Test beendest."),
         ("Zahlungseingänge zuordnen", "Kontoauszug als camt-Datei einlesen oder das Konto verbinden: iou.fm ordnet Zahlungen deinen Rechnungen zu."),
         ("Mahnungen", "Überfällige Rechnungen siehst du auf der Startseite und erinnerst mit einem Klick freundlich daran.")], tint=True)
     + faq(E_FAQ) + related("e-rechnung.html") + final(),
     schema(faq_schema(E_FAQ)))

EIN_FAQ = [
    ("Wie kommen Lieferantenrechnungen in iou.fm?", "Du ziehst PDFs oder XRechnungen hinein oder leitest sie an deine eigene Belegadresse weiter. iou.fm liest sie im Hintergrund ein. E-Rechnungen werden exakt gelesen, gescannte PDFs per Texterkennung."),
    ("Kann eine Rechnung doppelt bezahlt werden?", "Sobald eine Rechnung in einer SEPA-Datei steckt, liegt sie auf allen Geräten im Rechnungsarchiv. Für dieselbe Rechnung lässt sich keine zweite Datei erstellen, auch nicht auf einem anderen Gerät. Lädst du eine bezahlte Rechnung erneut hoch, warnt iou.fm sofort."),
    ("Wer darf bezahlen?", "Mitarbeiter laden und prüfen, wenn du sie freischaltest. Die SEPA-Datei erstellt nur ein Admin. Bei jeder Rechnung ist festgehalten, wer sie geprüft hat."),
    ("Brauche ich die Datei später noch einmal?", "Im Rechnungsarchiv lädst du jede SEPA-Datei erneut herunter und schickst die Belege eines Laufs auf Wunsch noch einmal an die Kanzlei."),
]
page("eingangsrechnungen.html", "Lieferantenrechnungen bezahlen per SEPA-Sammelüberweisung – iou.fm",
     "Eingangsrechnungen per Mail empfangen, automatisch auslesen, prüfen, freigeben und als eine SEPA-Datei bezahlen. Mit Rechnungsarchiv, Schutz vor Doppelzahlung und Belegversand an DATEV.",
     phero("Lieferanten bezahlen", "Eingangsrechnungen", "Lieferanten bezahlen, <span class=\"u\">ohne IBANs abzutippen.</span>",
           "Rechnung weiterleiten, prüfen, freigeben. iou.fm macht aus allen freigegebenen Rechnungen eine SEPA-Datei und legt sie danach sauber ab.",
           ["Empfänger, IBAN, Betrag und Rechnungsnummer liest iou.fm selbst aus", "Nur Geprüftes wird bezahlt, mit Vier-Augen-Prinzip", "Belege des Laufs gehen automatisch an Kanzlei und DATEV"],
           mock_eingang())
     + vn("Vorher → Nachher", "Was du beim Bezahlen nicht mehr tun musst", [
         ("IBAN, Betrag und Rechnungsnummer aus jedem PDF abtippen", "iou.fm liest alles aus – bei E-Rechnungen exakt"),
         ("Jede Rechnung einzeln im Online-Banking anlegen", "Alle freigegebenen Rechnungen in einer SEPA-Datei"),
         ("Nachfragen, ob eine Rechnung schon bezahlt wurde", "Bezahltes liegt auf allen Geräten im Rechnungsarchiv, eine zweite Datei ist gesperrt"),
         ("PDFs gesammelt an die Kanzlei mailen", "Die Belege des Laufs gehen automatisch an Kanzlei und DATEV")])
     + steps("Von der Rechnung zur Überweisung", [
         ("Empfangen", "Rechnungen an deine Belegadresse weiterleiten oder hineinziehen. Bekannte Lieferanten erkennt das Lieferanten-Gedächtnis."),
         ("Prüfen &amp; freigeben", "Jede Rechnung steht auf „Geprüft: Nein“, bis jemand sie bewusst freigibt. Fehlt etwas, markiert iou.fm das Feld rot."),
         ("Bezahlen &amp; ablegen", "Eine SEPA-Datei für alle freigegebenen Rechnungen. Danach liegen sie im Rechnungsarchiv, auf allen Geräten.")])
     + points_section("Sicherheit", "Kein Geld an die falsche Stelle", [
         ("IBAN-Prüfung", "Jede IBAN wird geprüft, die BIC ergänzt die App selbst."),
         ("Keine zweite Datei", "Steckt eine Rechnung schon in einer SEPA-Datei, erstellt iou.fm keine weitere dafür und zeigt, wer sie wann bezahlt hat."),
         ("Rechnungsnummer im Verwendungszweck", "So kann dein Lieferant die Zahlung sofort zuordnen."),
         ("Optional", "Fälligkeit als Ausführungsdatum und Skonto automatisch abziehen.")])
     + faq(EIN_FAQ) + related("eingangsrechnungen.html") + final(),
     schema(faq_schema(EIN_FAQ)))

ER_FAQ = [
    ("Muss ich jeden Kunden abtippen?", "Nein. Mit angebundenem Shop gibst du die Bestellnummer ein und iou.fm lädt Kunde und Betrag. Du ergänzt nur die IBAN."),
    ("Welche Erstattungsarten gibt es?", "Voll, mit Stornogebühr in Prozent oder als fester Betrag. Den Grund hältst du im Kommentar fest, er landet auch in der Liste für den Steuerberater."),
    ("Was, wenn ich aus Versehen doppelt erstatte?", "Bereits erstattete, stornierte oder doppelte Bestellungen lösen eine Warnung aus. Was in einer SEPA-Datei steckt, liegt im Archiv und kann nicht in eine zweite Datei."),
    ("Bekommt der Steuerberater die Erstattungen?", "Auf Wunsch automatisch zum Monatsende als Liste, mit Zahlungsmethode, Erstattungsart, Grund und Land."),
]
page("erstattungen.html", "Shop-Erstattungen per SEPA-Sammelüberweisung auszahlen – iou.fm",
     "Shopify-, WooCommerce- und Shopware-Erstattungen per Überweisung auszahlen: Bestellnummer eingeben, IBAN ergänzen, alle offenen Erstattungen als eine SEPA-Datei. Mit Archiv und Monatsliste für den Steuerberater.",
     phero("Shop-Erstattungen", "Erstattungen", "Alle Erstattungen. <span class=\"u\">Eine Überweisung.</span>",
           "Statt jede Rückzahlung einzeln im Online-Banking zu tippen, sammelst du sie in iou.fm und zahlst sie mit einer SEPA-Datei aus.",
           ["Bestellnummer eingeben, Kunde und Betrag kommen aus dem Shop", "Voll, mit Stornogebühr oder als fester Betrag", "Warnung bei bereits erstatteten oder doppelten Bestellungen"],
           mock_erstattungen(), second=("▶ Film ansehen", "index.html#film"))
     + vn("Vorher → Nachher", "Erstattungen ohne Feierabend-Stress", [
         ("Kunde und Betrag aus dem Shop ins Banking kopieren", "Bestellnummer eingeben, iou.fm lädt Kunde und Betrag"),
         ("Stornogebühr von Hand ausrechnen", "Erstattungsart wählen, der Betrag stimmt automatisch"),
         ("Jede Rückzahlung einzeln überweisen und freigeben", "Alle offenen Erstattungen in einer SEPA-Datei"),
         ("Dem Steuerberater die Erstattungen erklären", "Monatsliste mit Grund, Zahlungsmethode und Land geht automatisch raus")])
     + steps("So zahlst du Erstattungen aus", [
         ("Bestellung laden", "Bestellnummer eingeben und „Aus dem Shop laden“ klicken, oder eine leere Zeile anlegen."),
         ("IBAN &amp; Art", "IBAN des Kunden ergänzen, Erstattungsart wählen und den Grund notieren."),
         ("Auszahlen", "Ein Admin erstellt die SEPA-Datei. Die Erstattungen wandern ins Archiv, auf allen Geräten.")])
     + points_section("Überblick", "Rückbuchungen und Stornos im Blick", [
         ("Rückbuchungen", "Offene Chargebacks mit Status und Frist, dazu gewonnene und verlorene Fälle."),
         ("Stornos", "Ein abgeglichener Überblick, jede Nacht automatisch oder sofort per Klick."),
         ("Monatsliste", "Stornos und Erstattungen gehen zum Monatsende als CSV an deine Kanzlei.")])
     + faq(ER_FAQ) + related("erstattungen.html") + final(),
     schema(faq_schema(ER_FAQ)))

G_FAQ = [
    ("Woher kommen die Daten?", "Aus der Lohnabrechnung als PDF aus DATEV. iou.fm erkennt Namen, IBANs und Beträge."),
    ("Sehen Mitarbeiter die Gehälter?", "Nein. Gehälter sieht und verarbeitet nur ein Admin."),
    ("Werden Lohndaten hochgeladen?", "Nein. Gehaltsdaten bleiben auf deinem Rechner und werden nie synchronisiert."),
]
page("gehaelter.html", "Gehälter aus dem DATEV-Lohn-PDF überweisen – iou.fm",
     "DATEV-Lohnabrechnung als PDF hineinziehen, Namen, IBANs und Beträge werden erkannt, Gehalts-Sammelüberweisung als SEPA-Datei. Lohndaten bleiben lokal auf deinem Rechner.",
     phero("Gehälter überweisen", "Gehälter", "Gehälter überweisen <span class=\"u\">in zwei Minuten.</span>",
           "Lohn-PDF hineinziehen, Zeilen prüfen, SEPA-Lohndatei herunterladen. Fertig.",
           ["Namen, IBANs und Beträge liest iou.fm aus dem DATEV-Lohn-PDF", "Geschäftsführer-Gehälter markieren oder zurückhalten", "Lohndaten verlassen deinen Rechner nie"])
     + vn("Vorher → Nachher", "Lohnlauf ohne Abschreiben", [
         ("Namen, IBANs und Beträge aus der Abrechnung abschreiben", "Das Lohn-PDF hineinziehen, iou.fm erkennt alles"),
         ("Jedes Gehalt einzeln überweisen", "Eine SEPA-Lohndatei für alle"),
         ("Lohndaten in fremden Clouds", "Gehaltsdaten bleiben auf deinem Rechner")])
     + steps("So läuft ein Lohnlauf", [
         ("PDF hineinziehen", "Die DATEV-Abrechnung als PDF in den Bereich Löhne ziehen."),
         ("Prüfen", "Alle Zeilen auf einen Blick, Geschäftsführer per „GF“ markierbar."),
         ("Lohndatei laden", "Konto und Ausführungsdatum wählen, SEPA-Lohndatei herunterladen und im Banking freigeben.")])
     + faq(G_FAQ) + related("gehaelter.html") + final(),
     schema(faq_schema(G_FAQ)))

B_FAQ = [
    ("Wie bekomme ich meine Belegadresse?", "In der App unter Stammdaten → Belege per E-Mail. Alles, was du dorthin weiterleitest, landet im Archiv."),
    ("Was heißt revisionssicher?", "Jeder Beleg wird unverändert mit Zeitstempel und SHA-256-Prüfsumme abgelegt. Ein versiegeltes Manifest mit Hash-Kette zeigt jede spätere Veränderung sofort."),
    ("Wie kommen die Belege zu DATEV?", "Verbinde dein eigenes Postfach in der App und trage deine DATEV-Upload-Adresse ein. Dann gehen Belege von deiner Adresse an Kanzlei und DATEV Unternehmen online."),
    ("Mein Steuerberater nutzt kein DATEV.", "Kein Problem: Der Export für den Steuerberater liefert ein ZIP mit CSV-Dateien und PDFs für Monat, Quartal oder Jahr."),
]
page("belege.html", "Belege an Steuerberater & DATEV schicken, revisionssicher archivieren – iou.fm",
     "Eigene Belegadresse: Belege weiterleiten, unverändert mit Zeitstempel und Prüfsumme archivieren, automatisch an Steuerberater und DATEV Unternehmen online. Export als ZIP mit CSV und PDFs.",
     phero("Belege &amp; Steuerberater", "Belege &amp; Buchhaltung", "Belege weiterleiten. <span class=\"u\">Der Rest passiert von selbst.</span>",
           "Leite Rechnungen und Bestellbestätigungen an deine Belegadresse weiter. iou.fm archiviert sie und bringt sie zu deiner Kanzlei.",
           ["Eigene Belegadresse für deine Firma", "Revisionssicher mit Zeitstempel und SHA-256-Prüfsumme", "Versand an Steuerberater und DATEV Unternehmen online"],
           '<div class="photo"><img src="media/hands.webp" width="1400" height="781" alt="Belege und Laptop auf dem Schreibtisch" /></div>')
     + vn("Vorher → Nachher", "Nie wieder Belege hinterherlaufen", [
         ("Belege in Postfächern, Ordnern und Downloads suchen", "Alles landet an einer Adresse und im Archiv"),
         ("Am Monatsende alles für die Kanzlei zusammenstellen", "Belege gehen automatisch an Kanzlei und DATEV"),
         ("Bei der Prüfung belegen müssen, dass nichts verändert wurde", "Prüfsumme, Zeitstempel und versiegeltes Manifest"),
         ("Exporte für den Steuerberater von Hand bauen", "Ein ZIP für Monat, Quartal oder Jahr, auf Wunsch mit DATEV-Datei")])
     + points_section("Archiv", "Nichts geht verloren, nichts wird verändert", [
         ("Doppelte E-Mails zusammengefasst", "Leitest du denselben Beleg zweimal weiter, erscheint er über die Prüfsumme nur einmal."),
         ("Versiegeltes Manifest", "Eine lückenlose Liste aller Belege mit Prüfsummen und Hash-Kette für den Steuerberater."),
         ("Integrität prüfen", "Ein Klick liest alle Belege neu ein und zeigt, dass nichts verändert wurde.")], tint=True)
     + points_section("Kanzlei", "Alles, was die Kanzlei braucht", [
         ("Automatisch nach jedem Zahlungslauf", "Die Rechnungs-PDFs eines SEPA-Laufs gehen an Kanzlei und DATEV, ohne Doppelversand."),
         ("Export auf Knopfdruck", "Ein ZIP mit Rechnungen, Bestellungen, Zahlungen, Erstattungen, Eingangsrechnungen und Belegen. Auf Wunsch mit DATEV-Buchungsstapel."),
         ("Monatsliste", "Stornos und Erstattungen gehen am Monatsende automatisch als CSV an die Kanzlei.")])
     + faq(B_FAQ) + related("belege.html") + final(),
     schema(faq_schema(B_FAQ)))

EB_FAQ = [
    ("Was ist EBICS?", "Der Standard, über den Firmen Zahlungsaufträge direkt an ihre Bank schicken. Freigeben musst du den Auftrag weiterhin selbst."),
    ("Welche Banken gehen?", "Banken mit EBICS-Zugang, zum Beispiel Commerzbank, Sparkasse, Volksbank, DKB, Deutsche Bank, Postbank und HVB. Ohne EBICS lädst du die SEPA-Datei in dein Online-Banking."),
    ("Wie lange dauert die Einrichtung?", "Einmalig etwa 20 Minuten plus Postweg für den Freischaltungsbrief. iou.fm zeigt dir jederzeit den nächsten Schritt."),
    ("Bleiben meine Schlüssel sicher?", "Die EBICS-Schlüssel bleiben auf deinem Gerät. Du sicherst sie mit einem Passwort, damit du bei einem Gerätewechsel nicht neu anfangen musst."),
]
page("ebics.html", "EBICS: SEPA-Sammelüberweisungen direkt an die Bank senden – iou.fm",
     "Mit dem Zusatzmodul EBICS sendet iou.fm Sammelüberweisungen direkt an deine Bank, ohne Datei-Upload. Einrichtung mit Schritt-für-Schritt-Führung, Schlüssel bleiben lokal.",
     phero("Direkt an die Bank", "Zusatzmodul EBICS", "Direkt an die Bank. <span class=\"u\">Ohne Datei-Upload.</span>",
           "Mit EBICS schickt iou.fm deine Sammelüberweisung direkt an deine Bank. Du gibst sie dort nur noch frei.",
           ["Einmal einrichten, danach ein Klick pro Zahlungslauf", "Geführte Einrichtung mit Freischaltungsbrief aus der App", "EBICS-Schlüssel bleiben auf deinem Gerät"],
           mock_ebics())
     + vn("Vorher → Nachher", "Der kürzeste Weg zur Bank", [
         ("Datei speichern, Online-Banking öffnen, hochladen", "Ein Klick in iou.fm, der Auftrag liegt bei der Bank"),
         ("Dateien in Downloads verwechseln", "Der Auftrag geht direkt aus dem Zahlungslauf an die Bank")])
     + steps("So richtest du EBICS ein", [
         ("Bankbrief abtippen", "Bank wählen und die Zugangsdaten aus dem Brief deiner Bank eintragen. Bei manchen Banken ist schon vieles vorausgefüllt."),
         ("Schlüssel erzeugen &amp; senden", "iou.fm erzeugt deine Schlüssel und meldet sie bei der Bank an. Dabei bewegt sich kein Geld."),
         ("Brief unterschreiben", "Freischaltungsbrief drucken, unterschreiben, zurückschicken. Nach der Freischaltung bist du startklar.")])
     + faq(EB_FAQ) + related("ebics.html") + final(),
     schema(faq_schema(EB_FAQ)))

S_FAQ = [
    ("Was passiert mit meinen Daten?", "Alle Daten sind Ende-zu-Ende verschlüsselt. Ohne dein Passwort kann sie niemand lesen, auch wir nicht."),
    ("Was liegt auf dem Server?", "Der verschlüsselte Datenbestand für den Abgleich zwischen deinen Geräten. Belege, die per Mail an deine Belegadresse kommen, liegen auf unserem Server, weil sie dort eingehen."),
    ("Was bleibt nur auf meinem Rechner?", "Gehaltsdaten, EBICS-Schlüssel und das Passwort deines eigenen Mail-Postfachs."),
    ("Was, wenn ich mein Passwort vergesse?", "Dann sind die Daten nicht wiederherstellbar, weil nur dein Passwort sie entschlüsselt. Bewahre es sicher auf."),
]
page("sicherheit.html", "Sicherheit: Ende-zu-Ende verschlüsselt – iou.fm",
     "iou.fm verschlüsselt deine Daten Ende-zu-Ende. Gehaltsdaten und EBICS-Schlüssel bleiben auf deinem Rechner. Vier-Augen-Prinzip, IBAN-Prüfung und Schutz vor Doppelzahlung.",
     phero("Sicherheit", "Sicherheit", "Deine Zahlen gehören dir. <span class=\"u\">Nur dir.</span>",
           "iou.fm ist so gebaut, dass nur du und dein Team eure Daten lesen könnt.",
           ["Ende-zu-Ende verschlüsselt, nur mit deinem Passwort lesbar", "Gehaltsdaten und EBICS-Schlüssel verlassen deinen Rechner nie", "Anmeldung per Touch ID oder Windows Hello"])
     + points_section("Schutz im Alltag", "Sicher auch bei der Arbeit", [
         ("Vier-Augen-Prinzip", "Mitarbeiter bereiten vor, nur ein Admin erstellt SEPA-Dateien und sieht Gehälter."),
         ("Schutz vor Doppelzahlung", "Was in einer SEPA-Datei steckt, liegt im Archiv und kann nicht in eine zweite Datei."),
         ("IBAN-Prüfung", "Jede IBAN wird geprüft, die BIC leitet iou.fm selbst ab."),
         ("Test geht nie raus", "Testrechnungen und Entwürfe gehen nie an Kunden. Diese Regel lässt sich nicht ausschalten."),
         ("GoBD", "Festgeschriebene Rechnungen sind unveränderbar, Belege liegen mit Prüfsumme im Archiv.")], tint=True)
     + faq(S_FAQ) + related("sicherheit.html") + final(),
     schema(faq_schema(S_FAQ)))

# =========================================================================== SHOP-ANBINDUNG
SH_FAQ = [
    ("Wie verbinde ich Shopify?", "In den Stammdaten deine Shop-Domain eingeben und „Mit Shopify verbinden“ klicken. Du bestätigst im Browser, ein Token brauchst du nicht."),
    ("Stimmt der Rechnungsbetrag mit Shopify überein?", "Ja, auf den Cent."),
    ("Kann ich erst testen?", "Ja. Im Testbetrieb bekommt jede neue Bestellung eine Testrechnung mit eigenem Nummernkreis. Es wird nichts an Kunden versendet, bis du den Test beendest."),
    ("Kann ich eine Rechnung nachdrucken?", "Ja. In der Bestellung auf „PDF drucken“ klicken. Bei festgeschriebenen Rechnungen ist es immer genau dieselbe Datei."),
]
page("shopify.html", "Shopify Rechnungen automatisch erstellen (E-Rechnung) & Erstattungen auszahlen – iou.fm",
     "iou.fm erstellt zu jeder Shopify-Bestellung automatisch eine E-Rechnung, centgenau wie im Shop, zeigt alle Bestellungen mit Zahlstatus und zahlt Erstattungen per SEPA-Sammelüberweisung aus.",
     phero("Shopify", "Shopify", "Zu jeder Shopify-Bestellung <span class=\"u\">die richtige Rechnung.</span>",
           "Mit einem Klick verbunden. Danach entsteht zu jeder Bestellung automatisch eine E-Rechnung, die auf den Cent mit Shopify übereinstimmt.",
           ["Verbinden mit einem Klick, ohne Token", "Wenn-dann-Regeln für Layout, Sprache und Versand", "Testbetrieb: erst Testrechnungen, dann echt"],
           mock_rechnung())
     + vn("Vorher → Nachher", "Was Shopify-Händler sich sparen", [
         ("Zu jeder Bestellung eine Rechnung von Hand schreiben", "Die Rechnung entsteht automatisch, centgenau wie im Shop"),
         ("Rechnungen einzeln an Kunden mailen", "Eine Regel verschickt sie, mit deiner Vorlage"),
         ("Rätseln, welche Bestellung bezahlt ist", "Alle Bestellungen mit Zahlstatus, Versand und Rechnungsnummer"),
         ("Erstattungen einzeln überweisen", "Alle Erstattungen in einer SEPA-Datei")])
     + points_section("Bestellungen", "Alle Bestellungen auf einen Blick", [
         ("Zahlstatus und Versand", "Jede Bestellung mit Datum, Kunde, Betrag, Zahlstatus, Versand und Rechnungsnummer. Filtern nach Zeitraum und Status."),
         ("CSV für Excel", "Die Auswahl als CSV mit Kategorie, Land, Zahlart und Rechnungsnummer exportieren."),
         ("Was die Regeln tun", "Zu jeder Bestellung siehst du, welche Regeln greifen und was die Automatik schon erledigt hat."),
         ("Erstattungen", "Bestellnummer eingeben, iou.fm lädt Kunde und Betrag. Alle Erstattungen gehen als eine SEPA-Datei raus.")], tint=True)
     + faq(SH_FAQ) + related("shopify.html") + final(),
     schema(faq_schema(SH_FAQ)))

for slug, name in (("woocommerce", "WooCommerce"), ("shopware", "Shopware")):
    FQ = [
        (f"Wie verbinde ich {name}?", f"In den Stammdaten unter „Shop-System für den Bestell-Import“ {name} wählen und Shop-URL und Lese-Zugangsdaten eintragen."),
        ("Welche Rechte braucht iou.fm?", "Nur Lese-Rechte. Die Zugangsdaten bleiben verschlüsselt auf deinem Gerät."),
        ("Was kann ich dann tun?", "Erstattungen per Bestellnummer laden und gesammelt per SEPA-Datei auszahlen, Stornos im Blick behalten und dem Steuerberater die Monatsliste schicken."),
    ]
    page(f"{slug}.html", f"{name} Erstattungen per SEPA-Sammelüberweisung auszahlen – iou.fm",
         f"iou.fm verbindet sich mit {name}: Erstattungen per Bestellnummer laden, als eine SEPA-Datei auszahlen, Stornos im Blick behalten. Nur Lese-Rechte nötig.",
         phero(name, name, f"{name}-Erstattungen <span class=\"u\">gesammelt auszahlen.</span>",
               f"Verbinde deinen {name}-Shop mit Lese-Rechten. Danach lädt iou.fm Kunde und Betrag per Bestellnummer und zahlt alle Erstattungen mit einer Überweisung aus.",
               ["Nur Lese-Rechte nötig", "Kunde und Betrag per Bestellnummer", "Warnung bei bereits erstatteten Bestellungen"],
               mock_erstattungen())
         + faq(FQ) + related("") + final(),
         schema(faq_schema(FQ)))

page("shop-anbindung.html", "Shop-Anbindung: Shopify, WooCommerce, Shopware – iou.fm",
     "iou.fm verbindet sich mit Shopify, WooCommerce und Shopware, mit DATEV, EBICS und jeder SEPA-Bank.",
     phero("Shop-Anbindung", "Schnittstellen", "Passt zu dem, <span class=\"u\">was du schon nutzt.</span>",
           "Shop, Bank und Kanzlei: iou.fm arbeitet mit deinen Systemen zusammen.",
           ["Shopify, WooCommerce und Shopware", "Jede SEPA-Bank, EBICS als Zusatzmodul", "DATEV Unternehmen online und DATEV-Export"])
     + """<section style="padding-top:1rem"><div class="wrap"><div class="ints">
      <div class="int"><h3>Shopsysteme</h3><ul><li><a href="shopify.html">Shopify</a><small>Rechnungs-Automatik, Bestellungen, Erstattungen</small></li><li><a href="woocommerce.html">WooCommerce</a><small>Erstattungen und Stornos</small></li><li><a href="shopware.html">Shopware</a><small>Erstattungen und Stornos</small></li></ul></div>
      <div class="int"><h3>Banken</h3><ul><li>Jede SEPA-Bank<small>SEPA-Datei zum Hochladen</small></li><li><a href="ebics.html">EBICS</a><small>z. B. Commerzbank, Sparkasse, Volksbank, DKB</small></li><li>Kontoumsätze<small>über finAPI oder als camt-Datei</small></li></ul></div>
      <div class="int"><h3>Buchhaltung</h3><ul><li><a href="belege.html">DATEV Unternehmen online</a><small>Belege automatisch übertragen</small></li><li>DATEV-Buchungsstapel<small>Export für die Kanzlei</small></li><li><a href="gehaelter.html">DATEV-Lohn-PDF</a><small>Löhne einlesen und auszahlen</small></li></ul></div>
      <div class="int"><h3>E-Rechnung</h3><ul><li><a href="e-rechnung.html">ZUGFeRD 2 / Factur-X</a><small>PDF mit eingebetteter E-Rechnung</small></li><li>XRechnung<small>CII und UBL, mit Leitweg-ID</small></li><li>GiroCode<small>QR-Code zum Bezahlen auf jeder Rechnung</small></li></ul></div>
    </div></div></section>""" + related("") + final(),
     schema())

# =========================================================================== DOWNLOAD
dl_body = f"""
<header class="phero solo"><div class="wrap hero-grid"><div class="center">
  <p class="crumbs"><a href="index.html">iou.fm</a> › Download</p>
  <p class="eyebrow">Loslegen</p>
  <h1>App laden und <span class="u">7 Tage kostenlos testen.</span></h1>
  <p class="lead" style="margin-left:auto;margin-right:auto">Herunterladen, installieren, Firma anlegen. Ohne Zahlungsdaten. Updates kommen danach von selbst.</p>
</div></div></header>
<section style="padding-top:0"><div class="wrap narrow">
  <div class="handy" id="handy" hidden>
    <h2>Schick dir den Link an deinen Rechner</h2>
    <p>iou.fm läuft auf Mac und Windows. Öffne den Link dort und starte deine 7 Tage.</p>
    <div class="wege"><a class="btn-primary" id="mailen" href="mailto:">Per E-Mail an mich</a><button type="button" class="btn-ghost" id="teilen" hidden>Teilen</button><button type="button" class="btn-ghost" id="kopieren">Link kopieren</button></div>
    <p class="ok" id="handy-ok" role="status"></p>
  </div>
  <p class="start" id="start" role="status" hidden>Dein Download startet. Falls nicht, <a id="start-link" href="{RELEASES}">hier klicken</a>.</p>
  <div class="downloads" id="downloads">
    <div class="dl" id="dl-mac"><div class="os">macOS</div><div class="hint">Apple Silicon und Intel · von Apple geprüft</div><a class="btn" id="btn-mac" href="{RELEASES}">Für Mac laden</a></div>
    <div class="dl" id="dl-win"><div class="os">Windows</div><div class="hint">Windows 10 und 11 (64 Bit)</div><a class="btn" id="btn-win" href="{RELEASES}">Für Windows laden</a></div>
  </div>
  <p class="ver" id="ver">Version wird geladen …</p>
  <div class="install"><h3>So installierst du iou.fm</h3><div class="grid2">
    <div><strong>macOS</strong><ol><li>Die <strong>.dmg</strong>-Datei öffnen und iou.fm in den Ordner „Programme“ ziehen.</li><li>iou.fm starten und „Aus dem Internet geladen – öffnen?“ mit <strong>Öffnen</strong> bestätigen.</li></ol></div>
    <div><strong>Windows</strong><ol><li>Die Setup-Datei (<strong>.exe</strong>) starten.</li><li>Erscheint „Windows hat Ihren PC geschützt“, auf <strong>Weitere Informationen</strong> und <strong>Trotzdem ausführen</strong> klicken.</li><li>Die Installation abschließen.</li></ol></div>
  </div>
  <p class="ver" style="text-align:left;margin-top:0.875rem">Danach: <strong>„Neue Firma einrichten“</strong>, Admin-Konto anlegen, fertig. Alle Schritte erklärt die <a href="anleitung.html">Anleitung</a>.</p></div>
</div></section>
{final("Fragen vor dem Start?", "In der Anleitung ist jede Funktion Schritt für Schritt erklärt.")}
"""
page("download.html", "iou.fm herunterladen – 7 Tage kostenlos testen (Mac & Windows)",
     "iou.fm für macOS und Windows herunterladen und 7 Tage kostenlos testen, ohne Zahlungsdaten. Danach ab 9,99 € netto im Monat.",
     dl_body, schema(), DOWNLOAD_JS)

# --------------------------------------------------------------------------- Sitemap
pages = ["index.html", "preise.html", "download.html", "e-rechnung.html", "eingangsrechnungen.html", "erstattungen.html",
         "gehaelter.html", "belege.html", "ebics.html", "sicherheit.html", "shop-anbindung.html", "shopify.html",
         "woocommerce.html", "shopware.html", "anleitung.html", "impressum.html", "datenschutz.html", "agb.html"]
urls = "".join(f"  <url><loc>{BASE}{'' if p == 'index.html' else p}</loc></url>\n" for p in pages)
(DOCS / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
print("ok:", len(pages), "Seiten in der Sitemap")
