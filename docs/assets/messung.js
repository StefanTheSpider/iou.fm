/* iou.fm – Werbemessung (Meta-Pixel), nur nach Einwilligung.
   Ohne Pixel-ID passiert nichts: keine Abfrage, kein Aufruf an Meta. */
(function(){
  var PIXEL_ID="1200899835934476";
  var KEY="iou-messung", WARTEZEIT=180*86400000;
  var links=document.querySelectorAll("[data-messung]");
  var aktiv=false;
  window.iouLead=function(){};
  if(!/^\d+$/.test(PIXEL_ID)){links.forEach(function(a){a.hidden=true;});return;}

  function lesen(){try{var w=JSON.parse(localStorage.getItem(KEY));return w&&Date.now()-w.t<WARTEZEIT?w.ja:null;}catch(e){return null;}}
  function merken(ja){try{localStorage.setItem(KEY,JSON.stringify({ja:ja,t:Date.now()}));}catch(e){}}

  function starten(){
    if(aktiv){window.fbq("consent","grant");return;}
    aktiv=true;
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
    s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("set","autoConfig",false,PIXEL_ID);
    window.fbq("init",PIXEL_ID);
    window.fbq("track","PageView");
  }
  function stoppen(){
    if(aktiv)window.fbq("consent","revoke");
    ["_fbp","_fbc"].forEach(function(n){["","; domain=.fork-and-merge.com","; domain="+location.hostname].forEach(function(d){
      document.cookie=n+"=; Max-Age=0; path=/"+d;});});
  }
  // Ein Lead je Besuch, auch wenn jemand beide Versionen lädt.
  window.iouLead=function(weg){
    if(!aktiv||lesen()!==true)return;
    try{if(sessionStorage.getItem("iou-lead"))return;sessionStorage.setItem("iou-lead","1");}catch(e){}
    window.fbq("track","Lead",{content_name:weg});
  };

  function fragen(){
    if(document.getElementById("messung"))return;
    var d=document.createElement("div");
    d.id="messung";d.className="messung";d.setAttribute("role","region");d.setAttribute("aria-label","Cookie-Einstellungen");
    d.innerHTML='<p>Dürfen wir messen, ob unsere Werbung funktioniert? Dafür setzt Meta Cookies und erhält Daten über deinen Besuch, auch in den USA. Die Seite funktioniert auch ohne. Deine Wahl kannst du unten auf der Startseite ändern. <a href="datenschutz.html#werbemessung">Mehr dazu</a></p>'+
      '<div class="wahl"><button type="button" class="btn-ghost" data-ja="0">Ablehnen</button><button type="button" class="btn-ghost" data-ja="1">Zustimmen</button></div>';
    d.addEventListener("click",function(e){var k=e.target.closest("[data-ja]");if(!k)return;
      var ja=k.getAttribute("data-ja")==="1";merken(ja);d.remove();if(ja)starten();else stoppen();});
    document.body.appendChild(d);
  }
  links.forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();fragen();});});
  var wahl=lesen();
  if(wahl===true)starten();else if(wahl===null)fragen();
})();
