(function () {
  "use strict";
  var EMAIL = "beatnivo10@gmail.com";
  var S = '<svg viewBox="0 0 200 180">';
  var T = {
    salong: ["Håret du trivs med, varje dag", "Klippning och färg i lugn miljö. Boka en tid som passar dig.", "Boka tid", ["Klippning", "Färg", "Styling"], "Priser   Boka",
      S + '<ellipse cx="100" cy="88" rx="66" ry="82" fill="#B3195E"/><ellipse cx="100" cy="88" rx="55" ry="70" fill="#fff"/><path d="M62 128c-8-60 8-88 38-88s46 28 38 88c-12 12-64 12-76 0z" fill="#4A1230"/><ellipse cx="100" cy="92" rx="23" ry="30" fill="#EDB79B"/><path d="M76 86c4-24 20-30 48-8-2-22-14-30-26-30s-24 12-22 38z" fill="#4A1230"/></svg>'],
    bygg: ["Vi bygger det du har ritat i huvudet", "Renovering, tillbyggnad och nya altaner. Vi kommer hem och tittar.", "Få en offert", ["Renovering", "Tillbyggnad", "Altan"], "Projekt   Kontakt",
      S + '<path d="M20 90 100 22l80 68z" fill="#17613E"/><path d="M38 90h124v78H38z" fill="#F2C48A"/><path d="M38 108h124M38 128h124M38 148h124" stroke="#D9A566" stroke-width="3"/><path d="M84 112h32v56H84z" fill="#1B2A22"/><path d="M50 104h24v24H50zM126 104h24v24h-24z" fill="#fff"/><path d="M8 168h184v8H8z" fill="#1B2A22"/></svg>'],
    cafe: ["Nybakat från morgon till fika", "Bullar, surdeg och kaffe. Kom förbi eller beställ till kontoret.", "Se menyn", ["Fika", "Lunch", "Beställ"], "Meny   Hitta hit",
      S + '<ellipse cx="92" cy="154" rx="84" ry="16" fill="#fff"/><path d="M40 72h104v42a40 38 0 0 1-40 38H80a40 38 0 0 1-40-38z" fill="#C8432B"/><path d="M144 84h10a18 18 0 0 1 0 36h-12" fill="none" stroke="#C8432B" stroke-width="11"/><ellipse cx="92" cy="72" rx="52" ry="12" fill="#40210F"/><path d="M74 48c-10-12 10-18 0-32M104 48c-10-12 10-18 0-32" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg>'],
    verkstad: ["Bilen klar när vi säger att den är klar", "Service, däck och bromsar för alla märken.", "Boka service", ["Service", "Däck", "Bromsar"], "Tjänster   Boka",
      '<svg viewBox="0 0 360 120"><path d="M20 92V66c0-8 8-12 18-14l48-8 34-28c6-4 12-6 20-6h84c10 0 18 4 24 10l30 28 46 8c10 2 14 8 14 16v20z" fill="#FFB400"/><path d="m104 44 28-22c4-3 8-4 12-4h26v26zM182 18h38c8 0 14 2 18 6l22 20h-78z" fill="#23272E"/><path d="M0 104h360v5H0z" fill="#fff"/><g fill="#fff" stroke="#23272E" stroke-width="9"><circle cx="90" cy="88" r="21"/><circle cx="268" cy="88" r="21"/></g></svg>'],
    stad: ["Kom hem till ett rent hem", "Hemstäd, flyttstäd och kontor. Samma person varje gång om du vill.", "Se lediga tider", ["Hemstäd", "Flyttstäd", "Kontor"], "Tjänster   Kontakt",
      S + '<path d="M28 14h144v150H28z" fill="#0B6E7A"/><path d="M40 26h54v58H40zM106 26h54v58h-54zM40 96h54v56H40zM106 96h54v56h-54z" fill="#fff"/><path d="m46 78 40-46h8L46 84zM112 146l40-46h8l-48 52z" fill="#8FDCD5"/><path d="M14 160h172v12H14z" fill="#0B3F48"/></svg>']
  };
  var $ = function (id) { return document.getElementById(id); };
  var namn = $("namn"), offert = $("offert"), touched = false;
  function slug(s) {
    return s.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e").replace(/[^a-z0-9]/g, "") || "dittforetag";
  }
  function render() {
    var key = document.querySelector("[name=bransch]:checked").value, t = T[key], n = namn.value.trim();
    $("mini").dataset.t = key;
    $("mNamn").textContent = n || "Ditt företag";
    $("url").textContent = slug(n) + ".se";
    $("mRubrik").textContent = t[0]; $("mText").textContent = t[1]; $("mKnapp").textContent = t[2]; $("mMeny").textContent = t[4].replace(/   /g, "\u2003");
    $("mBild").innerHTML = t[5];
    $("mLista").replaceChildren.apply($("mLista"), t[3].map(function (x) { var li = document.createElement("li"); li.textContent = x; return li; }));
    if (!touched) offert.elements.foretag.value = n;
  }
  $("try").addEventListener("input", render);
  $("try").addEventListener("submit", function (e) { e.preventDefault(); });
  offert.elements.foretag.addEventListener("input", function () { touched = true; });
  document.querySelectorAll("[data-paket]").forEach(function (a) {
    a.addEventListener("click", function () { offert.elements.paket.value = a.dataset.paket; });
  });
  offert.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = offert.elements;
    var body = "Företag: " + f.foretag.value + "\nNamn: " + f.kontakt.value + "\nBehov: " + f.paket.value + "\n\n" + f.text.value;
    location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Offert på hemsida: " + f.foretag.value) + "&body=" + encodeURIComponent(body);
    $("status").textContent = "Mejlet öppnas i ditt mejlprogram. Händer inget? Skriv till " + EMAIL + ".";
  });
  render();
})();
