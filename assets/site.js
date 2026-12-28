(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  // Besöksräknare (GoatCounter): inga kakor, inget sparas i webbläsaren
  if (location.hostname === "beatnivo.com" && !navigator.webdriver) {
    var kan = document.querySelector('link[rel="canonical"]'), e = encodeURIComponent;
    new Image().src = "https://beatnivo.goatcounter.com/count?p=" + e(kan ? location.pathname : "/404") + "&t=" + e(document.title) +
      "&r=" + e(document.referrer) + "&s=" + e(screen.width + "," + screen.height + "," + (window.devicePixelRatio || 1)) + "&rnd=" + Math.random().toString(36).slice(2, 8);
  }

  // Mobilmeny: stäng med Escape eller klick utanför
  var meny = document.querySelector(".mobilmeny");
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && meny.open) { meny.open = false; meny.querySelector("summary").focus(); }
  });
  document.addEventListener("click", function (e) { if (meny.open && !meny.contains(e.target)) meny.open = false; });

  var form = $("offert");
  if (!form) return;
  var f = form.elements, klart = $("klart"), till = $("k-mejl").getAttribute("href").replace("mailto:", "");

  // ?typ=Start väljer rätt paket
  var typ = new URLSearchParams(location.search).get("typ");
  if (typ && [].some.call(f.typ.options, function (o) { return o.value === typ; })) f.typ.value = typ;

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var fel = ["namn", "foretag", "epost", "behov"].filter(function (n) {
      var ok = f[n].value.trim() !== "" && f[n].checkValidity();
      f[n].setAttribute("aria-invalid", String(!ok));
      return !ok;
    });
    if (fel.length) {
      $("fel").textContent = fel.length === 1 && fel[0] === "epost" && f.epost.value.trim() ? "Kontrollera e-postadressen." : "Fyll i de markerade fälten.";
      f[fel[0]].focus();
      return;
    }
    $("fel").textContent = "";
    var knapp = form.querySelector("button[type=submit]"); if (knapp.disabled) return;
    knapp.disabled = true; knapp.textContent = "Skickar…";
    fetch("https://rozbthuxamlavjucnsgo.supabase.co/rest/v1/rpc/skicka_forfragan", { method: "POST", credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: "sb_publishable_aOFLUFZEYz9nuWw07qkeGA_XMjzFWKa" },
      body: JSON.stringify({ p_namn: f.namn.value, p_foretag: f.foretag.value, p_epost: f.epost.value, p_typ: f.typ.value, p_behov: f.behov.value, p_budget: f.budget.value, p_webb: f.webb.value }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); $("tack-text").textContent = "Vi läser den och svarar till " + f.epost.value.trim() + "."; visa($("tack")); }, function () { reserv(); })
      .catch(reserv).finally(function () { knapp.disabled = false; knapp.textContent = "Skicka förfrågan"; });
  });
  function visa(ruta) { form.hidden = true; ruta.hidden = false; ruta.focus({ preventScroll: true }); ruta.scrollIntoView(); }
  // Går det inte att skicka får kunden texten som ett färdigt mejl
  function reserv() {
    var amne = "Offert på hemsida: " + f.foretag.value.trim();
    var text = "Hej!\n\nJag vill ha en offert på en hemsida.\n\nNamn: " + f.namn.value.trim() + "\nFöretag: " + f.foretag.value.trim() +
      "\nE-post: " + f.epost.value.trim() + "\nTyp av hemsida: " + f.typ.value + (f.budget.value ? "\nBudget: " + f.budget.value : "") + "\n\n" + f.behov.value.trim();
    var q = "subject=" + encodeURIComponent(amne) + "&body=" + encodeURIComponent(text);
    $("k-mejl").href = "mailto:" + till + "?" + q;
    $("k-gmail").href = "https://mail.google.com/mail/?view=cm&to=" + encodeURIComponent(till) + "&su=" + encodeURIComponent(amne) + "&body=" + encodeURIComponent(text);
    $("k-text").value = "Till: " + till + "\nÄmne: " + amne + "\n\n" + text;
    $("k-status").textContent = ""; visa(klart);
  }
  form.addEventListener("input", function (e) { e.target.removeAttribute("aria-invalid"); });
  $("k-andra").addEventListener("click", function () { klart.hidden = true; form.hidden = false; f.namn.focus(); });
  $("k-kopiera").addEventListener("click", function () {
    var ruta = $("k-text");
    navigator.clipboard.writeText(ruta.value).then(function () {
      $("k-status").textContent = "Texten är kopierad. Klistra in den i ett mejl till " + till + ".";
    }, function () { ruta.focus(); ruta.select(); $("k-status").textContent = "Texten är markerad. Kopiera den och klistra in i ett mejl."; });
  });
})();
