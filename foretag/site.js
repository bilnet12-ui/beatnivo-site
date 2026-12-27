(function () {
  "use strict";
  var EMAIL = "beatnivo10@gmail.com";
  // rubrik, text, knapp, meny, inforubrik, rader
  var T = {
    salong: ["Klippning och färg mitt i stan", "Vi är tre frisörer som tar oss tid. Boka på nätet eller ring, så hittar vi en tid som passar.", "Boka tid", ["Behandlingar", "Om oss", "Hitta hit"], "Priser", [["Klippning, kort hår", "450 kr"], ["Klippning, långt hår", "590 kr"], ["Slingor", "från 1 200 kr"], ["Barn under 12", "320 kr"]]],
    bygg: ["Badrum, kök och tillbyggnader", "Vi kommer hem till dig, mäter och lämnar en skriftlig offert.", "Boka hembesök", ["Tjänster", "Projekt", "Kontakt"], "Senaste jobben", [["Badrum", "Villa, 7 kvm"], ["Altan med tak", "Radhus"], ["Nytt kök", "Lägenhet"], ["Tillbyggnad", "Villa, 22 kvm"]]],
    cafe: ["Bröd ur ugnen från klockan sju", "Surdeg, bullar och lunch som vi lagar här. Ta med eller sitt kvar.", "Se hela menyn", ["Meny", "Beställ", "Öppettider"], "Lunch idag", [["Rotfruktssoppa med bröd", "105 kr"], ["Paj med sallad", "119 kr"], ["Räkmacka", "145 kr"], ["Kaffe på maten", "ingår"]]],
    verkstad: ["Service och reparation av alla bilmärken", "Lämna bilen på morgonen. Vi ringer innan vi gör något som kostar extra.", "Boka verkstadstid", ["Service", "Däck", "Kontakt"], "Öppettider", [["Måndag–torsdag", "07–17"], ["Fredag", "07–15"], ["Lunchstängt", "12–13"], ["Lördag–söndag", "Stängt"]]],
    stad: ["Städning hemma och på kontoret", "Varje vecka, varannan vecka eller en gång inför flytten. Du får en fast kontaktperson.", "Få prisförslag", ["Hemstäd", "Flyttstäd", "Företag"], "Det här ingår", [["Kök", "Alla ytor"], ["Badrum", "Avkalkning"], ["Golv", "Dammsugs, moppas"], ["Fönster", "Tillval"]]]
  };
  var $ = function (id) { return document.getElementById(id); };
  var namn = $("namn"), bransch = $("bransch"), f = $("offert").elements, touched = false;
  function slug(s) {
    return s.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e").replace(/[^a-z0-9]/g, "") || "dittforetag";
  }
  function el(tag, text) { var e = document.createElement(tag); e.textContent = text; return e; }
  function render() {
    var t = T[bransch.value], n = namn.value.trim();
    $("mini").dataset.t = bransch.value;
    $("mNamn").textContent = n || "Ditt företag";
    $("url").textContent = slug(n) + ".se";
    $("mRubrik").textContent = t[0];
    $("mText").textContent = t[1];
    $("mKnapp").textContent = t[2];
    $("mMeny").textContent = t[3].join("     ");
    $("mTitel").textContent = t[4];
    $("mLista").replaceChildren.apply($("mLista"), t[5].map(function (r) {
      var d = document.createElement("div");
      d.append(el("dt", r[0]), el("dd", r[1]));
      return d;
    }));
    if (!touched) f.foretag.value = n;
  }
  $("try").addEventListener("input", render);
  $("try").addEventListener("submit", function (e) { e.preventDefault(); });
  f.foretag.addEventListener("input", function () { touched = true; });
  $("offert").addEventListener("submit", function (e) {
    e.preventDefault();
    var body = "Företag: " + f.foretag.value + "\nNamn: " + f.kontakt.value + "\nGäller: " + f.paket.value + "\nSkötsel efteråt: " + (f.skotsel.checked ? "Ja" : "Inte valt") + "\n\n" + f.text.value;
    location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Hemsida till " + f.foretag.value) + "&body=" + encodeURIComponent(body);
    $("status").textContent = "Mejlet öppnas i ditt mejlprogram. Händer inget? Skriv till " + EMAIL + ".";
  });
  render();
})();
