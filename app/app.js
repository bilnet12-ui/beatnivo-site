(function () {
  "use strict";
  var BAS = "https://rozbthuxamlavjucnsgo.supabase.co", NYCKEL = "sb_publishable_aOFLUFZEYz9nuWw07qkeGA_XMjzFWKa", LAGER = "beatnivo-app";
  var MAIL = "beatnivo10@gmail.com", TEL = "070\u2011265\u00a075\u00a057";
  var $ = function (id) { return document.getElementById(id); }, main = $("main");
  var STATUS = { mottagen: ["Mottagen", "nu"], pagar: ["Vi jobbar med den", "nu"], vantar: ["Väntar på ditt ja", "nu"], godkand: ["Godkänd, publiceras", "klar"], klar: ["Klar", "klar"] };
  var jag = null, sida = null;

  // Bygger element. Text läggs alltid in som text, aldrig som kod.
  function h(tag, attr) {
    var e = document.createElement(tag), i;
    for (var k in attr || {}) { if (k === "on") e.addEventListener(tag === "form" ? "submit" : "click", attr.on); else if (attr[k] === true) e.setAttribute(k, ""); else if (attr[k] !== false && attr[k] != null) e.setAttribute(k, attr[k]); }
    for (i = 2; i < arguments.length; i++) if (arguments[i] != null) e.append.apply(e, [].concat(arguments[i]));
    return e;
  }
  function rita() { main.replaceChildren.apply(main, arguments); }
  function besked(t) { $("besked").textContent = t; clearTimeout(besked.t); besked.t = setTimeout(function () { $("besked").textContent = ""; }, 4000); }
  function datum(s) { return new Date(s).toLocaleDateString("sv-SE", { day: "numeric", month: "long" }); }
  function hel(s) { return Number(s).toLocaleString("sv-SE"); }

  // ---------- Inloggning och anrop
  var minne = null;
  function las() { try { return JSON.parse(localStorage.getItem(LAGER)) || minne; } catch (e) { return minne; } }
  function spara(s) { minne = s; try { if (s) localStorage.setItem(LAGER, JSON.stringify(s)); else localStorage.removeItem(LAGER); } catch (e) { /* privat läge: bara i minnet */ } }
  function Fel(text, kod) { this.message = text; this.kod = kod; }
  async function skicka(vag, kropp, token, metod) {
    var r, d, hd = { apikey: NYCKEL, "Content-Type": "application/json" };
    if (token) hd.Authorization = "Bearer " + token;
    try { r = await fetch(BAS + vag, { method: metod || "POST", headers: hd, body: metod === "GET" ? undefined : JSON.stringify(kropp || {}) }); }
    catch (e) { throw new Fel("Ingen kontakt med servern. Kolla uppkopplingen och försök igen.", 0); }
    try { d = await r.json(); } catch (e) { d = null; }
    if (r.ok) return d;
    var egen = d && (d.fel || ((d.code === "22023" || d.code === "42501") && d.message));
    throw Object.assign(new Fel(egen || "Något gick fel. Försök igen om en stund.", r.status), { data: d });
  }
  function session(d) { spara({ a: d.access_token, r: d.refresh_token, t: Date.now() + d.expires_in * 1000 }); }
  var fornyar = null;
  function fornya() {
    if (!fornyar) fornyar = skicka("/auth/v1/token?grant_type=refresh_token", { refresh_token: (las() || {}).r }).then(session).finally(function () { fornyar = null; });
    return fornyar;
  }
  async function api(vag, kropp, metod) {
    try {
      if (!las()) throw new Fel("Logga in igen.", 401);
      if (las().t < Date.now() + 60000) await fornya();
      try { return await skicka(vag, kropp, las().a, metod); }
      catch (e) { if (e.kod !== 401) throw e; await fornya(); return await skicka(vag, kropp, las().a, metod); }
    } catch (e) {
      if (e.kod === 401 || (e.kod === 400 && e.data && /refresh/.test(e.data.error_code || ""))) { spara(null); jag = null; loggaIn("Du har blivit utloggad. Logga in igen."); throw new Fel("", -1); }
      throw e;
    }
  }
  var rpc = function (namn, x) { return api("/rest/v1/rpc/" + namn, x); }, hamta = function (q) { return api("/rest/v1/" + q, null, "GET"); };
  function felText(e) { return e.kod === -1 ? "" : e.message; }

  // Formulär: en knapp som låses medan det jobbar, och felet under fälten
  function form(falt, knapp, gor) {
    var fel = h("p", { class: "fel", role: "alert" }), k = h("button", { class: "knapp", type: "submit" }, knapp);
    return h("form", { novalidate: true, on: async function (e) {
      e.preventDefault(); if (k.disabled) return; fel.textContent = ""; k.disabled = true;
      try { await gor(this.elements); } catch (x) { fel.textContent = felText(x) || ""; if (!(x instanceof Fel)) { console.error(x); fel.textContent = "Något gick fel. Ladda om appen."; } }
      k.disabled = false;
    } }, falt, fel, k);
  }
  function falt(id, etikett, attr, varde) {
    var rutor = attr && attr.rows, i = h(rutor ? "textarea" : "input", Object.assign({ id: "f-" + id, name: id }, attr)); if (varde) i.value = varde;
    return h("div", { class: "falt" }, h("label", { for: "f-" + id }, etikett), i);
  }

  function ram(inne) {
    $("ut").hidden = !inne; $("nav").hidden = !(inne && jag && !jag.admin);
    if (!inne) { $("namn").textContent = "Beatnivo"; $("sajt").textContent = "Kundapp"; }
  }
  function loggaIn(info) {
    ram(false); sida = "login";
    rita(h("h1", {}, "Logga in"), h("p", { class: "under" }, info || "För dig som har hemsideservice hos Beatnivo."),
      form([falt("epost", "E-post", { type: "email", autocomplete: "username", inputmode: "email", autocapitalize: "none" }), falt("losen", "Lösenord", { type: "password", autocomplete: "current-password" })], "Logga in", async function (f) {
        var e = f.epost.value.trim(), l = f.losen.value;
        if (!e || !l) throw new Fel("Fyll i både e-post och lösenord.");
        try { session(await skicka("/auth/v1/token?grant_type=password", { email: e, password: l })); }
        catch (x) { if (x.kod === 400) throw new Fel("Fel e-post eller lösenord."); if (x.kod === 429) throw new Fel("För många försök. Vänta några minuter."); throw x; }
        await start();
      }),
      h("p", { class: "hjalp" }, "Har du glömt lösenordet? Ring eller sms:a " + TEL + " så får du en ny länk."),
      h("p", { class: "hjalp" }, h("a", { href: "/app/demo/" }, "Prova demon"), " om du inte är kund än."));
  }
  async function inbjudan(token) {
    ram(false); rita(h("p", { class: "under" }, "Öppnar din inbjudan…"));
    var x;
    try { x = await skicka("/functions/v1/inbjudan", { token: token }); }
    catch (e) { rita(h("h1", {}, "Länken fungerar inte"), h("p", { class: "under" }, e.message), h("button", { class: "knapp", type: "button", on: function () { if (e.kod === 0 || e.kod >= 500) inbjudan(token); else { history.replaceState(null, "", "/app/"); start(); } } }, e.kod === 0 || e.kod >= 500 ? "Försök igen" : "Till inloggningen")); return; }
    var anv = falt("epost", "E-post", { type: "email", autocomplete: "username", readonly: true }, x.epost);
    rita(h("h1", {}, "Välkommen, " + x.namn), h("p", { class: "under" }, "Välj ett lösenord, så är du igång. Sedan loggar du in med din e-post och det lösenordet."),
      form([anv, falt("losen", "Nytt lösenord, minst 10 tecken", { type: "password", autocomplete: "new-password", minlength: 10, maxlength: 72 })], "Spara och öppna appen", async function (f) {
        var l = f.losen.value; if (l.length < 10) throw new Fel("Lösenordet behöver minst 10 tecken.");
        await skicka("/functions/v1/inbjudan", { token: token, losenord: l });
        history.replaceState(null, "", "/app/");
        try { session(await skicka("/auth/v1/token?grant_type=password", { email: x.epost, password: l })); } catch (e) { loggaIn("Lösenordet är sparat. Logga in med det."); return; }
        await start();
      }));
  }

  // ---------- Statistik (samma för kund och Beatnivo)
  async function statistik(kund, dagar, ruta) {
    var d = await rpc("statistik", { p_kund: kund, p_dagar: dagar }), sum = d.dagar.reduce(function (a, b) { return a + b; }, 0), max = Math.max.apply(null, d.dagar), skill = sum - d.fore;
    var val = h("div", { class: "val", role: "group", "aria-label": "Period" }, [7, 30].map(function (p) { return h("button", { type: "button", "aria-pressed": String(p === dagar), on: function () { statistik(kund, p, ruta).catch(function (e) { besked(felText(e)); }); } }, p + " dagar"); }));
    var topp = h("div", { class: "rad" }, h("h1", {}, "Besök"), val);
    if (!d.forsta) { ruta.replaceChildren(topp, h("p", { class: "tomt" }, "Inga besök har räknats än. Siffrorna börjar komma när räknaren är inlagd på hemsidan.")); return; }
    var ord = dagar === 7 ? "veckan innan" : "månaden innan";
    var jmf = d.fore === 0 ? "Räknat sedan " + datum(d.forsta) : skill === 0 ? "Lika många som " + ord : hel(Math.abs(skill)) + (skill > 0 ? " fler än " : " färre än ") + ord;
    ruta.replaceChildren(topp, h("p", { class: "tal" }, hel(sum)), h("p", { class: "jmf" }, jmf),
      h("div", { class: "diagram", role: "img", "aria-label": "Besök per dag. Lägst " + Math.min.apply(null, d.dagar) + ", högst " + max + "." }, d.dagar.map(function (n) { var i = h("i"); i.style.height = (max ? n / max * 100 : 0) + "%"; return i; })),
      h("p", { class: "axel" }, h("span", {}, "För " + (dagar - 1) + " dagar sedan"), h("span", {}, "I dag")),
      h("dl", { class: "fakta" }, h("div", {}, h("dt", {}, "Tryckte på Ring"), h("dd", {}, hel(d.ring))), h("div", {}, h("dt", {}, "Fyllde i formulär"), h("dd", {}, hel(d.form)))),
      h("h2", {}, "Sidorna de tittar på"), d.sidor.length ? h("ol", { class: "sidor" }, d.sidor.map(function (s) { return h("li", {}, h("span", {}, s[0] === "/" ? "Startsidan" : s[0]), h("b", {}, hel(s[1]))); })) : h("p", { class: "under" }, "Inga sidor visade den här perioden."));
  }
  function foreEfter(a) { return h("div", { class: "fe" }, a.fore ? h("p", {}, h("b", {}, "Nu"), a.fore) : null, h("p", { class: "ny" }, h("b", {}, "Förslag"), a.efter)); }

  // ---------- Kundens vyer
  var arenden = [];
  async function hamtaArenden() {
    arenden = await hamta("arenden?select=*&kund_id=eq." + jag.kund.id + "&order=andrad.desc&limit=100");
    $("antal").textContent = arenden.filter(function (a) { return a.status === "vantar"; }).length || "";
  }
  async function visa(v, text) {
    sida = v;
    document.querySelectorAll("[data-v]").forEach(function (b) { if (b.dataset.v === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    window.scrollTo(0, 0);
    if (v === "oversikt") { var ruta = h("section"); rita(ruta); ruta.append(h("p", { class: "under" }, "Laddar…")); await statistik(jag.kund.id, 7, ruta); return; }
    await hamtaArenden(); if (sida !== v) return;
    if (v === "godkann") {
      var v2 = arenden.filter(function (a) { return a.status === "vantar"; });
      rita.apply(null, [h("h1", {}, "Godkänn"), h("p", { class: "under" }, "Inget publiceras förrän du har sagt ja.")].concat(v2.length ? v2.map(forslag) : [h("p", { class: "tomt" }, "Inget väntar på dig just nu. Här dyker nya förslag upp.")]));
    } else {
      var f = form([falt("text", "Vad vill du ändra?", { rows: 4, maxlength: 2000, placeholder: "Vi har stängt den 23 januari." }, text)], "Skicka", async function (e) {
        var t = e.text.value.trim(); if (!t) throw new Fel("Skriv vad du vill ändra.");
        await rpc("be_om_andring", { p_text: t }); await visa("be"); besked("Skickat till Beatnivo");
      });
      f.insertBefore(h("p", { class: "hjalp" }, "Skriv som du pratar. Ska vi ha bilder mejlar du dem till ", h("a", { href: "mailto:" + MAIL }, MAIL), "."), f.children[1]);
      rita(h("h1", {}, "Be om en ändring"), f, h("h2", {}, "Dina ändringar"), arenden.length ? h("ul", { class: "lista" }, arenden.map(function (a) { return h("li", {}, h("div", {}, a.rubrik), h("span", { class: STATUS[a.status][1] }, STATUS[a.status][0]), h("span", {}, datum(a.andrad))); })) : h("p", { class: "tomt" }, "Här ser du allt du har bett om och hur långt det har kommit."));
    }
  }
  function forslag(a) {
    var kort = h("article", { class: "forslag" });
    function knappar() {
      var fel = h("p", { class: "fel", role: "alert" });
      kort.replaceChildren(h("h2", {}, a.rubrik), foreEfter(a), fel, h("div", { class: "knappar" },
        h("button", { class: "knapp", type: "button", on: async function () { this.disabled = true; try { await rpc("svara_forslag", { p_id: a.id, p_ja: true }); await visa("godkann"); besked("Godkänt. Vi publicerar det."); } catch (e) { fel.textContent = felText(e); this.disabled = false; } } }, "Godkänn"),
        h("button", { class: "knapp knapp--linje", type: "button", on: andra }, "Ändra mer")));
    }
    function andra() {
      var f = form([falt("svar" + a.id, "Vad ska vi ändra?", { rows: 3, maxlength: 2000 })], "Skicka", async function (e) {
        var t = e[0].value.trim(); if (!t) throw new Fel("Skriv vad vi ska ändra."); await rpc("svara_forslag", { p_id: a.id, p_ja: false, p_svar: t }); await visa("godkann"); besked("Skickat. Du får ett nytt förslag."); });
      f.append(h("button", { class: "lank", type: "button", on: knappar }, "Avbryt")); kort.replaceChildren(h("h2", {}, a.rubrik), foreEfter(a), f); f.elements[0].focus();
    }
    knappar(); return kort;
  }

  // ---------- Beatnivos vyer
  var ASTATUS = { mottagen: ["Nytt", "nytt"], pagar: ["Du jobbar med det", "nu"], vantar: ["Väntar på kundens ja", ""], godkand: ["Godkänt, publicera", "nytt"], klar: ["Klart", "klar"] };
  async function admin() {
    sida = "admin"; $("namn").textContent = "Beatnivo"; $("sajt").textContent = "Alla kunder"; window.scrollTo(0, 0);
    var x = await Promise.all([hamta("kunder?select=*&order=namn"), hamta("arenden?select=id,kund_id,rubrik,status,andrad&status=neq.klar&order=andrad.desc&limit=200")]), kunder = x[0], oppna = x[1];
    if (sida !== "admin") return;
    var hos = {}; kunder.forEach(function (k) { hos[k.id] = k; });
    var gor = oppna.filter(function (a) { return a.status !== "vantar"; });
    rita(h("h1", {}, "Att göra"), gor.length ? h("ul", { class: "lista" }, gor.map(function (a) { return h("li", {}, h("button", { class: "rad-knapp", type: "button", on: function () { oppna1(hos[a.kund_id]); } }, h("span", { class: ASTATUS[a.status][1] }, ASTATUS[a.status][0] + ", " + hos[a.kund_id].namn), h("div", {}, a.rubrik))); })) : h("p", { class: "tomt" }, "Inget att göra just nu. Här hamnar det kunderna ber om."),
      h("h2", {}, "Kunder"), h("ul", { class: "lista" }, kunder.map(function (k) { var n = oppna.filter(function (a) { return a.kund_id === k.id; }).length; return h("li", {}, h("button", { class: "rad-knapp", type: "button", on: function () { oppna1(k); } }, h("div", {}, k.namn), h("span", {}, (k.sajt || "Ingen adress än") + (k.aktiv ? "" : ", avstängd") + (n ? ", " + n + (n === 1 ? " öppet ärende" : " öppna ärenden") : "")))); })),
      h("details", { class: "mer" }, h("summary", {}, "Lägg till kund"), form([falt("namn", "Företagets namn", { maxlength: 120 }), falt("sajt", "Hemsidans adress", { placeholder: "foretaget.se", autocapitalize: "none", maxlength: 200 })], "Lägg till", async function (f) {
        if (!f.namn.value.trim()) throw new Fel("Skriv företagets namn.");
        var id = await rpc("admin_ny_kund", { p_namn: f.namn.value, p_sajt: f.sajt.value }); await oppna1({ id: id }); besked("Kunden är tillagd");
      })));
  }
  function oppna1(k) { return kundvy(k).catch(function (e) { besked(felText(e)); }); }
  async function kundvy(k) {
    var denna = sida = "kund-" + k.id; window.scrollTo(0, 0);
    var x = await Promise.all([hamta("kunder?select=*&id=eq." + k.id), hamta("arenden?select=*&kund_id=eq." + k.id + "&order=andrad.desc&limit=100"), hamta("medlemmar?select=user_id&kund_id=eq." + k.id)]);
    if (sida !== denna) return; k = x[0][0];
    $("namn").textContent = k.namn; $("sajt").textContent = k.sajt || "Ingen adress än";
    var om = function () { return kundvy(k); }, stat = h("section");
    var ut = h("div"), kod = '<script src="https://beatnivo.com/r.js" data-sajt="' + k.nyckel + '" defer></' + "script>";
    rita(h("button", { class: "lank tillbaka", type: "button", on: function () { admin().catch(function (e) { besked(felText(e)); }); } }, "Alla kunder"),
      h("h1", {}, "Ärenden"), x[1].length ? h("div", {}, x[1].map(function (a) { return arende(a, om); })) : h("p", { class: "tomt" }, "Inga ärenden än."),
      h("details", { class: "mer" }, h("summary", {}, "Skicka ett förslag"), forslagsform(k.id, null, om)),
      h("details", { class: "mer" }, h("summary", {}, "Inloggning till kunden"), h("p", { class: "hjalp" }, x[2].length ? "Kunden har ett konto. En ny länk behövs bara om lösenordet är glömt, eller om en till person ska in." : "Skapa en länk och skicka den till kunden. Kunden väljer själv sitt lösenord."),
        form([falt("epost", "Kundens e-post", { type: "email", inputmode: "email", autocapitalize: "none", autocomplete: "off" })], "Skapa länk", async function (f) {
          var e = f.epost.value.trim(), t = await rpc("admin_bjud_in", { p_kund: k.id, p_epost: e }), l = "https://beatnivo.com/app/#inbjudan=" + t;
          var text = "Hej! Här är din inloggning till appen för er hemsida. Välj ett lösenord så är du igång: " + l;
          ut.replaceChildren(h("p", { class: "hjalp" }, "Länken gäller i 14 dagar och kan användas en gång. Skicka den bara till " + e + "."), h("textarea", { rows: 5, readonly: true, "aria-label": "Text att skicka" }, text), kopiera(text, "Kopiera texten"));
        }), ut),
      h("details", { class: "mer" }, h("summary", {}, "Besöksräknare"), h("p", { class: "hjalp" }, "Den här raden ska ligga på kundens hemsida. Den sparar inga kakor."), h("textarea", { rows: 4, readonly: true, "aria-label": "Kod till hemsidan" }, kod), kopiera(kod, "Kopiera raden")),
      h("details", { class: "mer" }, h("summary", {}, k.aktiv ? "Stäng av kunden" : "Slå på kunden"), h("p", { class: "hjalp" }, k.aktiv ? "Kunden kommer inte in i appen och besöken räknas inte. Inget tas bort." : "Kunden kommer in i appen igen."),
        form([], k.aktiv ? "Stäng av" : "Slå på", async function () { await rpc("admin_satt_aktiv", { p_kund: k.id, p_aktiv: !k.aktiv }); await om(); besked(k.aktiv ? "Kunden är avstängd" : "Kunden är på igen"); })), stat);
    stat.className = "stat"; await statistik(k.id, 7, stat);
  }
  function kopiera(t, namn) { return h("button", { class: "knapp knapp--linje", type: "button", on: async function () { try { await navigator.clipboard.writeText(t); besked("Kopierat"); } catch (e) { besked("Håll fingret på texten och välj Kopiera."); } } }, namn); }
  function forslagsform(kund, a, klar) {
    var id = a ? a.id : "ny";
    return form([falt("rubrik" + id, "Vad gäller det?", { maxlength: 160, placeholder: "Nya öppettider" }, a && a.rubrik), falt("fore" + id, "Så står det nu (frivilligt)", { rows: 2, maxlength: 4000 }, a && a.fore), falt("efter" + id, "Så blir det", { rows: 3, maxlength: 4000 }, a && a.efter)], "Skicka till kunden", async function (f) {
      if (!f[0].value.trim() || !f[2].value.trim()) throw new Fel("Skriv vad det gäller och hur det blir.");
      await rpc("admin_forslag", { p_kund: kund, p_id: a ? a.id : null, p_rubrik: f[0].value, p_fore: f[1].value, p_efter: f[2].value }); await klar(); besked("Förslaget syns nu hos kunden");
    });
  }
  function arende(a, om) {
    var s = function (till, namn, linje) { return h("button", { class: "knapp" + (linje ? " knapp--linje" : ""), type: "button", on: async function () { this.disabled = true; try { await rpc("admin_status", { p_id: a.id, p_status: till }); await om(); } catch (e) { besked(felText(e)); this.disabled = false; } } }, namn); };
    var k = a.status === "mottagen" ? [s("pagar", "Börja"), s("klar", "Klart", true)] : a.status === "pagar" ? [s("klar", "Klart")] : a.status === "godkand" ? [s("klar", "Publicerat")] : [];
    return h("article", { class: "forslag" }, h("span", { class: "status " + ASTATUS[a.status][1] }, ASTATUS[a.status][0] + ", " + datum(a.andrad)), h("h2", {}, a.rubrik),
      a.text && a.text !== a.rubrik ? h("p", { class: "fritext" }, a.text) : null, a.efter ? foreEfter(a) : null, a.svar ? h("p", { class: "fritext" }, h("b", {}, "Kunden svarade: "), a.svar) : null,
      k.length ? h("div", { class: "knappar" }, k) : null, a.status === "mottagen" || a.status === "pagar" || a.status === "vantar" ? h("details", { class: "mer" }, h("summary", {}, a.efter ? "Ändra förslaget" : "Skicka förslag"), forslagsform(a.kund_id, a, om)) : null);
  }

  // ---------- Start
  async function start() {
    var m = location.hash.match(/^#inbjudan=([0-9a-f]{64})$/);
    if (m) return inbjudan(m[1]);
    if (!las()) return loggaIn();
    try {
      var x = await Promise.all([hamta("medlemmar?select=admin,kund_id,user_id"), hamta("kunder?select=id,namn,sajt")]), id = JSON.parse(atob(las().a.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub;
      var med = x[0].filter(function (r) { return r.user_id === id; })[0];
      if (!med || (!med.admin && !x[1].length)) { jag = null; ram(true); rita(h("h1", {}, "Kontot är inte aktivt"), h("p", { class: "under" }, "Ring " + TEL + " så hjälper vi dig.")); return; }
      jag = { admin: med.admin, kund: med.admin ? null : x[1][0] }; ram(true);
      if (jag.admin) return await admin();
      $("namn").textContent = jag.kund.namn; $("sajt").textContent = jag.kund.sajt;
      await Promise.all([hamtaArenden(), visa("oversikt")]);
    } catch (e) {
      if (e.kod === -1) return; if (!(e instanceof Fel)) console.error(e);
      rita(h("h1", {}, "Appen kunde inte laddas"), h("p", { class: "under" }, e instanceof Fel ? e.message : "Något gick fel."), h("button", { class: "knapp", type: "button", on: start }, "Försök igen"));
    }
  }
  document.querySelectorAll("[data-v]").forEach(function (b) { b.onclick = function () { visa(b.dataset.v).catch(function (e) { besked(felText(e)); }); }; });
  $("ut").onclick = function () { var s = las(); if (s) skicka("/auth/v1/logout?scope=local", {}, s.a).catch(function () {}); spara(null); jag = null; loggaIn("Du är utloggad."); };
  window.addEventListener("hashchange", start);
  start();
})();
