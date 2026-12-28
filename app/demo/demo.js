(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  // Påhittade siffror, bara för demon
  var dagar = [14, 19, 22, 17, 25, 11, 9, 18, 21, 24, 20, 28, 12, 10, 19, 23, 26, 22, 31, 14, 11, 21, 25, 29, 27, 34, 16, 13, 26, 39];
  var data = {
    7: { ring: 12, offert: 4, jmf: "34 fler än veckan innan", sidor: [["Startsidan", 88], ["Köksrenovering", 41], ["Altaner", 32], ["Kontakt", 23]] },
    30: { ring: 43, offert: 13, jmf: "91 fler än månaden innan", sidor: [["Startsidan", 291], ["Köksrenovering", 142], ["Altaner", 118], ["Kontakt", 75]] }
  };
  function period(p) {
    var d = dagar.slice(-p), sum = d.reduce(function (a, b) { return a + b; }, 0), max = Math.max.apply(null, d), x = data[p];
    $("tal").textContent = sum; $("jmf").textContent = x.jmf; $("ring").textContent = x.ring; $("offert").textContent = x.offert;
    var g = $("diagram"); g.replaceChildren(); g.setAttribute("aria-label", "Besök per dag. Lägst " + Math.min.apply(null, d) + ", högst " + max + ".");
    d.forEach(function (n) { var i = el("i"); i.style.height = (n / max * 100) + "%"; g.append(i); });
    $("axel").replaceChildren(el("span", p + " dagar sedan"), el("span", "I dag"));
    $("sidor").replaceChildren.apply($("sidor"), x.sidor.map(function (s) { var l = el("li"); l.append(el("span", s[0]), el("b", String(s[1]))); return l; }));
    document.querySelectorAll("[data-p]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.p === String(p)); });
  }
  var vantar = [
    { rubrik: "Nya öppettider", fore: "Mån–fre 8–17", efter: "Mån–tors 7–16, fre 7–14" },
    { rubrik: "Text om altaner", fore: "Vi bygger altaner.", efter: "Vi bygger altaner i trä och komposit, från ritning till färdigt räcke." }
  ];
  var lista = [
    { text: "Lägg upp bilderna från köket i Nacka", status: "Vi jobbar med den", cls: "nu" },
    { text: "Byt telefonnummer till Lisa", status: "Klar", cls: "klar" }
  ];
  function besked(t) { $("besked").textContent = t; clearTimeout(besked.t); besked.t = setTimeout(function () { $("besked").textContent = ""; }, 3500); }
  function ritaLista() {
    $("lista").replaceChildren.apply($("lista"), lista.map(function (x) { var l = el("li"); l.append(el("div", x.text), el("span", x.status, x.cls)); return l; }));
  }
  function ritaForslag() {
    var box = $("forslag"); box.replaceChildren(); $("antal").textContent = vantar.length || "";
    if (!vantar.length) { box.append(el("p", "Inget väntar på dig just nu. Här dyker nya förslag upp.", "tomt")); return; }
    vantar.forEach(function (f) {
      var a = el("article", "", "forslag"), fe = el("div", "", "fe"), p1 = el("p"), p2 = el("p"), k = el("div", "", "knappar");
      p1.append(el("b", "Nu"), f.fore); p2.append(el("b", "Förslag"), f.efter); fe.append(p1, p2);
      var ja = el("button", "Godkänn", "knapp"), nej = el("button", "Ändra mer", "knapp knapp--linje"); ja.type = nej.type = "button";
      ja.onclick = function () { bort(f); lista.unshift({ text: f.rubrik, status: "Godkänd, publiceras", cls: "klar" }); ritaLista(); besked(f.rubrik + " är godkänd"); };
      nej.onclick = function () { bort(f); visa("be"); $("text").value = f.rubrik + ": "; $("text").focus(); };
      k.append(ja, nej); a.append(el("h2", f.rubrik), fe, k); box.append(a);
    });
  }
  function bort(f) { vantar = vantar.filter(function (x) { return x !== f; }); ritaForslag(); }
  function visa(v) {
    ["oversikt", "godkann", "be"].forEach(function (n) { $("v-" + n).hidden = n !== v; });
    document.querySelectorAll("[data-v]").forEach(function (b) { if (b.dataset.v === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll("[data-v]").forEach(function (b) { b.onclick = function () { visa(b.dataset.v); }; });
  document.querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { period(+b.dataset.p); }; });
  $("form").addEventListener("submit", function (e) {
    e.preventDefault(); var t = $("text").value.trim();
    if (!t) { $("fel").textContent = "Skriv vad du vill ändra."; $("text").focus(); return; }
    $("fel").textContent = ""; $("text").value = ""; lista.unshift({ text: t, status: "Mottagen", cls: "nu" }); ritaLista(); besked("Tillagd i demon");
  });
  $("tips").textContent = "Skriv som du pratar. Du får se förslaget innan det publiceras.";
  period(7); ritaForslag(); ritaLista();
})();
