(function () {
  "use strict";
  var EMAIL = "beatnivo10@gmail.com";
  var form = document.getElementById("offert"), f = form.elements;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var body = "Företag: " + f.foretag.value + "\nNamn: " + f.kontakt.value + "\nGäller: " + f.paket.value +
      "\nHjälp med domän: " + (f.doman.checked ? "Ja" : "Inte valt") +
      "\nSkötsel efteråt: " + (f.skotsel.checked ? "Ja" : "Inte valt") + "\n\n" + f.text.value;
    location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Hemsida till " + f.foretag.value) + "&body=" + encodeURIComponent(body);
    document.getElementById("status").textContent = "Mejlet öppnas i ditt mejlprogram. Händer inget? Skriv till " + EMAIL + ".";
  });
})();
