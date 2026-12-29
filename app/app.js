(function () {
  "use strict";
  var BAS = "https://rozbthuxamlavjucnsgo.supabase.co", NYCKEL = "sb_publishable_aOFLUFZEYz9nuWw07qkeGA_XMjzFWKa", LAGER = "beatnivo-app";
  var TEL = "070\u2011265\u00a075\u00a057";
  var $ = function (id) { return document.getElementById(id); }, main = $("main");
  var DEMO = window.BeatnivoDemo || null; // Demosidan kör samma app med påhittade svar
  var STATUS = { mottagen: ["Mottagen", "nu"], pagar: ["Vi jobbar med den", "nu"], vantar: ["Väntar på ditt ja", "vantar"], godkand: ["Godkänd, vi publicerar", "klar"], klar: ["Klar", "klar"] };
  var jag = null, sida = null;

  // Bygger element. Text läggs alltid in som text, aldrig som kod.
  function h(tag, attr) {
    var e = document.createElement(tag), i;
    for (var k in attr || {}) { if (k === "on") e.addEventListener(tag === "form" ? "submit" : "click", attr.on); else if (attr[k] === true) e.setAttribute(k, ""); else if (attr[k] !== false && attr[k] != null) e.setAttribute(k, attr[k]); }
    for (i = 2; i < arguments.length; i++) if (arguments[i] != null) e.append.apply(e, [].concat(arguments[i]));
    return e;
  }
  var IKON = {
    besok: "M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.200z",
    ring: "M5 4h4l1.8 4.600L8.5 10.200a11.5 11.5 0 0 0 5.3 5.300l1.6-2.300L20 15v4a1.5 1.5 0 0 1-1.6 1.500C10.8 20 4 13.2 3.5 5.600A1.5 1.5 0 0 1 5 4z",
    form: "M4 5h16v14H4zM4 7l8 6 8-6", ja: "M5 12.5 10 17.5 19.5 7", pil: "M9 5l7 7-7 7", ut: "M8 16 17 7M9 7h8v8", penna: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4", klocka: "M12 7v5l3.5 2M12 20.500a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z",
    bild: "M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500h.01", sand: "M5 12h13M12.500 6l6 6-6 6", chatt: "M4 5h16v11H11l-4.500 4v-4H4z", kryss: "M6 6l12 12M18 6 6 18"
  };
  function ikon(namn) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", IKON[namn]); s.append(p); return s;
  }
  function rita() { main.replaceChildren.apply(main, [].filter.call(arguments, Boolean)); }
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
    if (kropp instanceof Blob) hd["Content-Type"] = kropp.type;
    var las1 = metod === "GET" || metod === "FIL"; // FIL hämtar en bild
    try { r = await fetch(BAS + vag, { method: las1 ? "GET" : "POST", headers: hd, body: las1 ? undefined : kropp instanceof Blob ? kropp : JSON.stringify(kropp || {}) }); }
    catch (e) { throw new Fel("Ingen kontakt med servern. Kolla uppkopplingen och försök igen.", 0); }
    if (metod === "FIL" && r.ok) return r.blob();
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
    if (DEMO) return DEMO.svar(vag, kropp, Fel);
    try {
      if (!las()) throw new Fel("Logga in igen.", 401);
      if (las().t < Date.now() + 60000) await fornya();
      try { return await skicka(vag, kropp, las().a, metod); }
      catch (e) { if (e.kod !== 401) throw e; await fornya(); return await skicka(vag, kropp, las().a, metod); }
    } catch (e) {
      if (e.kod === 401 || (e.kod === 400 && e.data && /refresh/.test(e.data.error_code || ""))) { spara(null); jag = null; glomBilder(); loggaIn("Du har blivit utloggad. Logga in igen."); throw new Fel("", -1); }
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

  function topp(namn, sajt) {
    $("namn").textContent = namn; var l = $("sajt"), ren = (sajt || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
    $("marke").textContent = namn.trim().charAt(0).toUpperCase() || "B";
    if (/^[a-z0-9åäö.-]+\.[a-z]{2,}$/i.test(ren) && !DEMO) l.replaceChildren(h("a", { href: "https://" + ren, target: "_blank", rel: "noopener" }, ren, ikon("ut"))); else l.textContent = sajt || "Ingen adress än";
  }
  function ram(inne) {
    $("ut").hidden = !inne || !!DEMO; $("nav").hidden = !(inne && jag && !jag.admin); document.body.classList.toggle("ute", !inne);
    if (!inne) topp("Beatnivo", "Kundapp");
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
    var d = await rpc("statistik", { p_kund: kund, p_dagar: dagar }), n = d.dagar.length, sum = d.dagar.reduce(function (a, b) { return a + b; }, 0), max = Math.max.apply(null, d.dagar), skill = sum - d.fore;
    var val = h("div", { class: "val", role: "group", "aria-label": "Period" }, [7, 30].map(function (p) { return h("button", { type: "button", "aria-pressed": String(p === dagar), on: function () { statistik(kund, p, ruta).catch(function (e) { besked(felText(e)); }); } }, p + " dagar"); }));
    if (!d.forsta) { ruta.replaceChildren(h("div", { class: "blad blad--tomt" }, h("h1", {}, "Besök"), h("p", {}, "Inga besök har räknats än. Siffrorna börjar komma när räknaren är inlagd på hemsidan."))); return; }
    var ord = dagar === 7 ? "veckan innan" : "månaden innan";
    var jmf = d.fore === 0 ? "Räknat sedan " + datum(d.forsta) : skill === 0 ? "Lika många som " + ord : hel(Math.abs(skill)) + (skill > 0 ? " fler än " : " färre än ") + ord;
    var tal = h("p", { class: "tal" }, hel(sum)), under = h("p", { class: "jmf" + (d.fore && skill > 0 ? " upp" : "") }, jmf);
    function dag(i) { var x = new Date(); x.setHours(12); x.setDate(x.getDate() - (n - 1 - i)); return x; }
    function namnDag(i) { return i === n - 1 ? "i dag" : i === n - 2 ? "i går" : dag(i).toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long" }); }
    var valdDag = null, staplar = d.dagar.map(function (v, i) {
      var stapel = h("i"), k = h("button", { type: "button", "aria-label": namnDag(i) + ": " + hel(v) + " besök", class: i === n - 1 ? "idag" : null, on: function () {
        valdDag = valdDag === i ? null : i;
        staplar.forEach(function (s, j) { s.classList.toggle("vald", j === valdDag); });
        tal.textContent = hel(valdDag === null ? sum : v); under.textContent = valdDag === null ? jmf : namnDag(i); under.classList.toggle("upp", valdDag === null && !!d.fore && skill > 0);
      } }, stapel);
      stapel.style.height = Math.max(max ? v / max * 100 : 0, 3) + "%"; if (n === 7) k.append(h("span", {}, dag(i).toLocaleDateString("sv-SE", { weekday: "narrow" }))); return k;
    });
    var sidMax = d.sidor.length ? d.sidor[0][1] : 1;
    ruta.replaceChildren(
      h("div", { class: "blad" }, h("div", { class: "rad" }, h("h1", {}, "Besök"), val), tal, under, h("div", { class: "staplar" + (n > 7 ? " tata" : "") }, staplar), n > 7 ? h("p", { class: "axel" }, h("span", {}, datum(dag(0))), h("span", {}, "I dag")) : null),
      h("div", { class: "rutor" }, h("div", { class: "ruta" }, ikon("ring"), h("b", {}, hel(d.ring)), h("span", {}, "tryckte på Ring")), h("div", { class: "ruta" }, ikon("form"), h("b", {}, hel(d.form)), h("span", {}, "fyllde i formulär"))),
      h("div", { class: "kort" }, h("h2", {}, "Sidorna de tittar på"), d.sidor.length ? h("ol", { class: "sidor" }, d.sidor.map(function (s) { var m = h("i"); m.style.width = Math.max(s[1] / sidMax * 100, 2) + "%"; return h("li", {}, h("span", {}, sidnamn(s[0])), h("b", {}, hel(s[1])), m); })) : h("p", { class: "under" }, "Inga sidor visade den här perioden.")));
  }
  function sidnamn(s) {
    if (s === "/") return "Startsidan";
    try { s = decodeURIComponent(s); } catch (e) { /* visa som den är */ }
    s = s.replace(/^\/|\/$|\.html?$/g, "").replace(/\//g, ", ").replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function foreEfter(a) { return h("div", { class: "fe" }, a.fore ? h("p", { class: "nu" }, h("b", {}, "Så står det nu"), a.fore) : null, h("p", { class: "ny" }, h("b", {}, "Så blir det"), a.efter)); }

  // ---------- Kundens vyer
  var arenden = [];
  async function hamtaArenden() {
    arenden = await hamta("arenden?select=*&kund_id=eq." + jag.kund.id + "&order=andrad.desc&limit=100");
    $("antal").textContent = arenden.filter(function (a) { return a.status === "vantar"; }).length || "";
  }
  var STEG = { mottagen: 1, pagar: 2, vantar: 3, godkand: 3, klar: 4 };
  function andring(a) {
    var n = STEG[a.status];
    return h("li", { class: "andring" }, h("div", { class: "andring__topp" }, h("b", {}, a.rubrik), h("span", {}, datum(a.andrad))), h("div", { class: "spar s" + n + (a.status === "vantar" ? " vantar" : ""), "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")),
      a.status === "vantar" ? h("button", { class: "bricka vantar", type: "button", on: function () { ga("godkann"); } }, "Väntar på ditt ja", ikon("pil")) : h("span", { class: "bricka " + STATUS[a.status][1] }, a.status === "klar" || a.status === "godkand" ? ikon("ja") : ikon("klocka"), STATUS[a.status][0]));
  }
  function ga(v, text) { visa(v, text).catch(function (e) { besked(felText(e)); }); }
  async function visa(v, text) {
    sida = v;
    document.querySelectorAll("[data-v]").forEach(function (b) { if (b.dataset.v === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    window.scrollTo(0, 0); olasta();
    if (v === "chatt") return chatt(jag.kund.id, "chatt", [h("h1", {}, "Chatt"), h("p", { class: "under" }, "Skriv till Beatnivo eller skicka bilder. Bara du och vi ser det.")]);
    if (v === "oversikt") {
      var ruta = h("section", { class: "stat" }), nytt = h("div"), senast = h("div"); if (!main.querySelector(".stat")) ruta.append(h("div", { class: "blad blad--laddar" }));
      await Promise.all([statistik(jag.kund.id, 7, ruta), hamtaArenden()]); if (sida !== v) return;
      var v1 = arenden.filter(function (a) { return a.status === "vantar"; });
      if (v1.length) nytt.append(h("button", { class: "puff", type: "button", on: function () { ga("godkann"); } }, h("span", { class: "puff__ikon" }, ikon("ja")), h("span", {}, h("b", {}, v1.length === 1 ? v1[0].rubrik : v1.length + " förslag"), "Väntar på ditt ja"), ikon("pil")));
      if (arenden.length) senast.append(h("div", { class: "kort" }, h("h2", {}, "Senaste ändringarna"), h("ul", { class: "andringar" }, arenden.slice(0, 2).map(andring)), h("button", { class: "lank", type: "button", on: function () { ga("be"); } }, "Visa alla")));
      rita(nytt, ruta, senast); return;
    }
    await hamtaArenden(); if (sida !== v) return;
    if (v === "godkann") {
      var v2 = arenden.filter(function (a) { return a.status === "vantar"; });
      rita.apply(null, [h("h1", {}, "Godkänn"), h("p", { class: "under" }, "Inget publiceras förrän du har sagt ja.")].concat(v2.length ? v2.map(forslag) : [h("div", { class: "tomt" }, h("span", { class: "tomt__ikon" }, ikon("ja")), h("b", {}, "Allt är klart"), h("p", {}, "Inget väntar på dig. Nya förslag dyker upp här."), h("button", { class: "knapp knapp--linje", type: "button", on: function () { ga("be"); } }, "Be om en ändring"))]));
    } else {
      var f = form([falt("text", "Vad vill du ändra?", { rows: 4, maxlength: 2000, placeholder: "Skriv som du pratar. Till exempel: Vi har stängt den 23 januari." }, text)], "Skicka till Beatnivo", async function (e) {
        var t = e.text.value.trim(); if (!t) throw new Fel("Skriv vad du vill ändra.");
        await rpc("be_om_andring", { p_text: t }); await visa("be"); besked(DEMO ? "Tillagt i demon" : "Skickat till Beatnivo");
      }), ruta2 = f.querySelector("textarea");
      f.insertBefore(h("div", { class: "forval", role: "group", "aria-label": "Vanliga ändringar" }, [["Öppettider", "Nya öppettider: "], ["Priser", "Ändra pris på "], ["Text", "Ändra texten om "], ["Personal", "Ny i personalen: "], ["Bild", "Byt bilden på "]].map(function (x) { return h("button", { type: "button", on: function () { ruta2.value = x[1]; ruta2.focus(); } }, x[0]); })), f.children[1]);
      f.append(h("p", { class: "hjalp" }, "Ska vi ha bilder? ", h("button", { class: "lank lank--rad", type: "button", on: function () { ga("chatt"); } }, "Skicka dem i chatten"), "."));
      rita(h("h1", {}, "Be om en ändring"), h("div", { class: "kort kort--form" }, f), h("div", { class: "kort" }, h("h2", {}, "Dina ändringar"), arenden.length ? h("ul", { class: "andringar" }, arenden.map(andring)) : h("p", { class: "under" }, "Här ser du allt du har bett om och hur långt det har kommit.")));
    }
  }
  function forslag(a) {
    var kort = h("article", { class: "forslag" });
    function knappar() {
      var fel = h("p", { class: "fel", role: "alert" });
      kort.replaceChildren(h("h2", {}, a.rubrik), foreEfter(a), fel, h("div", { class: "knappar" },
        h("button", { class: "knapp knapp--ja", type: "button", on: async function () { this.disabled = true; try { await rpc("svara_forslag", { p_id: a.id, p_ja: true }); kort.classList.add("ok"); kort.replaceChildren(h("span", { class: "tomt__ikon" }, ikon("ja")), h("h2", {}, "Godkänt"), h("p", {}, DEMO ? "På riktigt publicerar vi det nu." : "Vi publicerar det nu.")); await new Promise(function (r) { setTimeout(r, 1500); }); if (sida === "godkann") await visa("godkann"); else await hamtaArenden(); } catch (e) { fel.textContent = felText(e); this.disabled = false; } } }, ikon("ja"), "Godkänn"),
        h("button", { class: "knapp knapp--linje", type: "button", on: andra }, "Ändra mer")));
    }
    function andra() {
      var f = form([falt("svar" + a.id, "Vad ska vi ändra?", { rows: 3, maxlength: 2000 })], "Skicka", async function (e) {
        var t = e[0].value.trim(); if (!t) throw new Fel("Skriv vad vi ska ändra."); await rpc("svara_forslag", { p_id: a.id, p_ja: false, p_svar: t }); await visa("godkann"); besked("Skickat. Du får ett nytt förslag."); });
      f.append(h("button", { class: "lank", type: "button", on: knappar }, "Avbryt")); kort.replaceChildren(h("h2", {}, a.rubrik), foreEfter(a), f); f.elements[0].focus();
    }
    knappar(); return kort;
  }

  // ---------- Chatt: ett rum per kund, samma vy för kunden och Beatnivo
  var bilder = {};
  function bildUrl(p) {
    if (!bilder[p]) { bilder[p] = api("/storage/v1/object/authenticated/chatt/" + p, null, "FIL").then(function (b) { return URL.createObjectURL(b); }); bilder[p].catch(function () { delete bilder[p]; }); }
    return bilder[p];
  }
  function glomBilder() { Object.keys(bilder).forEach(function (p) { bilder[p].then(URL.revokeObjectURL.bind(URL), function () {}); }); bilder = {}; }
  // Gör bilden lagom stor. Då försvinner också platsen som mobilen kan ha sparat i den.
  async function krymp(fil) {
    var u = URL.createObjectURL(fil), b = new Image();
    try { b.src = u; await b.decode(); } catch (e) { URL.revokeObjectURL(u); throw new Fel("Bilden går inte att läsa. Prova en JPG eller PNG."); }
    var s = Math.min(1, 2000 / Math.max(b.naturalWidth, b.naturalHeight)), c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = Math.max(1, Math.round(b.naturalWidth * s)); c.height = Math.max(1, Math.round(b.naturalHeight * s));
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    var ut = await new Promise(function (r) { c.toBlob(r, "image/jpeg", 0.85); });
    if (!ut) throw new Fel("Bilden går inte att läsa. Prova en annan."); return ut;
  }
  function visaStor(u) {
    var d = h("dialog", { class: "stor", "aria-label": "Bild" }, h("img", { src: u, alt: "Bild från chatten" }), h("div", {}, h("a", { class: "knapp", href: u, download: "bild.jpg" }, "Spara"), h("button", { class: "knapp knapp--linje", type: "button", on: function () { d.close(); } }, "Stäng")));
    d.addEventListener("close", function () { d.remove(); }); document.body.append(d); d.showModal();
  }
  function olasta() {
    if (!jag || !jag.kund) return Promise.resolve();
    var k = "kund_id=eq." + jag.kund.id;
    return hamta("chatt_last?select=sist&beatnivo=eq.false&" + k).then(function (r) { return hamta("meddelanden?select=id&fran_kund=eq.false&id=gt." + (r.length ? r[0].sist : 0) + "&" + k + "&limit=50"); })
      .then(function (m) { $("olasta").textContent = sida === "chatt" ? "" : m.length || ""; }).catch(function () { /* siffran är inte viktig nog för ett fel */ });
  }
  setInterval(function () { if (!document.hidden) olasta(); }, 60000);
  async function chatt(kund, denna, over) {
    var adm = !!jag.admin, SID = 50, forst = null, sist = 0, dagNu = "", valda = [], upptagen = false, klocka = null;
    var logg = h("div", { class: "chatt", role: "log", "aria-label": "Meddelanden" }), tom = h("p", { class: "chatt__tom" }, adm ? "Inget skrivet än." : "Inget skrivet än. Hälsa gärna, eller skicka bilder som ska upp på hemsidan.");
    var aldre = h("button", { class: "lank", type: "button", hidden: true, on: async function () { this.disabled = true; try { await hamtaAldre(); } catch (e) { besked(felText(e)); } this.disabled = false; } }, "Visa äldre");
    var fraga = function (villkor, ordning) { return hamta("meddelanden?select=id,fran_kund,text,bild,skapad&kund_id=eq." + kund + villkor + "&order=id." + ordning + "&limit=" + SID); };
    function bubbla(m) {
      var min = m.fran_kund !== adm, b = h("div", { class: "bubbla" + (min ? " min" : "") }, h("span", { class: "sr" }, min ? "Du: " : adm ? "Kunden: " : "Beatnivo: "));
      if (m.bild) {
        var img = h("img", { alt: "Bild" }), k = h("button", { class: "chattbild", type: "button", "aria-label": "Visa bilden stor", on: function () { bildUrl(m.bild).then(visaStor, function (e) { besked(felText(e) || "Bilden kunde inte hämtas."); }); } }, img), nere = narBotten();
        img.addEventListener("load", function () { k.classList.add("klar"); if (nere) tillBotten(); });
        bildUrl(m.bild).then(function (u) { img.src = u; }, function () { k.classList.add("klar"); k.replaceChildren("Bilden kunde inte hämtas. Tryck för att försöka igen."); });
        b.append(k);
      }
      if (m.text) b.append(h("p", {}, m.text));
      b.append(h("time", { datetime: m.skapad }, new Date(m.skapad).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }))); return b;
    }
    function dagen(s) { var i = new Date(), d = new Date(s); if (d.toDateString() === i.toDateString()) return "I dag"; i.setDate(i.getDate() - 1); return d.toDateString() === i.toDateString() ? "I går" : datum(s); }
    function rader(l) { var ut = [], d = ""; l.forEach(function (m) { var x = dagen(m.skapad); if (x !== d) { ut.push(h("p", { class: "chatt__dag" }, x)); d = x; } ut.push(bubbla(m)); }); return ut; }
    function narBotten() { return window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160; }
    function tillBotten() { window.scrollTo(0, document.documentElement.scrollHeight); }
    async function hamtaAldre() {
      var l = (await fraga(forst ? "&id=lt." + forst : "", "desc")).reverse(); aldre.hidden = l.length < SID; if (!l.length) return;
      if (!forst) { sist = l[l.length - 1].id; dagNu = dagen(l[l.length - 1].skapad); }
      var hojd = document.documentElement.scrollHeight; forst = l[0].id; logg.prepend.apply(logg, rader(l)); window.scrollBy(0, document.documentElement.scrollHeight - hojd);
    }
    function markera() { if (sist && !document.hidden) rpc("chatt_markera", { p_id: sist, p_kund: adm ? kund : null }).catch(function () {}); }
    async function hamtaNya() {
      if (upptagen) return; upptagen = true;
      try {
        var l = await fraga("&id=gt." + sist, "asc"); if (sida !== denna || !l.length) return;
        var nere = narBotten(); if (!forst) forst = l[0].id; tom.remove();
        l.forEach(function (m) { var x = dagen(m.skapad); if (x !== dagNu) { logg.append(h("p", { class: "chatt__dag" }, x)); dagNu = x; } logg.append(bubbla(m)); sist = m.id; });
        if (nere || l.some(function (m) { return m.fran_kund !== adm; })) tillBotten(); markera();
      } finally { upptagen = false; }
    }
    // Skrivrutan
    var ruta = h("textarea", { id: "f-chatt", rows: 1, maxlength: 2000, placeholder: "Skriv ett meddelande", "aria-label": "Meddelande" }), val = h("input", { type: "file", id: "f-bild", accept: "image/*", multiple: true, class: "sr" });
    var fel = h("p", { class: "fel", role: "alert" }), visade = h("div", { class: "valda" }), knapp = h("button", { class: "rund", type: "submit", "aria-label": "Skicka" }, ikon("sand"));
    function ritaValda() { visade.replaceChildren.apply(visade, valda.map(function (v) { return h("div", {}, h("img", { src: v.url, alt: "Vald bild" }), h("button", { type: "button", "aria-label": "Ta bort bilden", on: function () { if (knapp.disabled) return; slapp(v); ritaValda(); ruta.focus(); } }, ikon("kryss"))); })); }
    function slapp(v) { URL.revokeObjectURL(v.url); valda = valda.filter(function (x) { return x !== v; }); }
    function hojd() { ruta.style.height = "auto"; ruta.style.height = Math.min(ruta.scrollHeight + 3, 160) + "px"; }
    ruta.addEventListener("input", hojd);
    // Med tangentbordet uppe göms menyn, så att skrivrutan får plats
    ruta.addEventListener("focus", function () { clearTimeout(chatt.t); document.body.classList.add("skriver"); setTimeout(function () { if (sida === denna) tillBotten(); }, 350); });
    ruta.addEventListener("blur", function () { clearTimeout(chatt.t); chatt.t = setTimeout(function () { document.body.classList.remove("skriver"); }, 250); });
    knapp.addEventListener("mousedown", function (e) { e.preventDefault(); }); // behåll tangentbordet
    val.addEventListener("change", async function () {
      var f = [].slice.call(val.files), plats = 10 - valda.length; val.value = ""; fel.textContent = f.length > plats ? "Högst 10 bilder åt gången." : "";
      for (var i = 0; i < Math.min(f.length, plats); i++) { try { var b = await krymp(f[i]); valda.push({ blob: b, url: URL.createObjectURL(b) }); ritaValda(); } catch (e) { fel.textContent = felText(e); } }
    });
    var f = h("form", { class: "skriv", novalidate: true, on: async function (e) {
      e.preventDefault(); var t = ruta.value.trim(); if (knapp.disabled || (!t && !valda.length)) return;
      fel.textContent = ""; knapp.disabled = true; ruta.value = ""; hojd();
      try {
        if (t) { await rpc("skicka_meddelande", { p_text: t, p_bild: null, p_kund: adm ? kund : null }); t = ""; }
        while (valda.length) {
          var v = valda[0]; if (!v.vag) { var ny = kund + "/" + crypto.randomUUID() + ".jpg"; await api("/storage/v1/object/chatt/" + ny, v.blob); v.vag = ny; }
          await rpc("skicka_meddelande", { p_text: "", p_bild: v.vag, p_kund: adm ? kund : null }); slapp(v); ritaValda();
        }
      } catch (x) { fel.textContent = felText(x) || ""; if (!(x instanceof Fel)) { console.error(x); fel.textContent = "Något gick fel. Försök igen."; } if (t) { ruta.value = t + (ruta.value ? "\n" + ruta.value : ""); hojd(); } }
      knapp.disabled = false; if (sida === denna) hamtaNya().catch(function () {});
    } }, visade, h("div", { class: "skriv__rad" }, val, h("label", { class: "rund rund--ljus", for: "f-bild", title: "Lägg till bilder" }, ikon("bild"), h("span", { class: "sr" }, "Lägg till bilder")), ruta, knapp), fel);
    await hamtaAldre(); if (sida !== denna) return;
    if (!sist) logg.append(tom);
    rita.apply(null, over.concat([aldre, logg, f])); tillBotten(); markera();
    if (!adm) $("olasta").textContent = "";
    klocka = setInterval(function () { if (sida !== denna || !logg.isConnected) return clearInterval(klocka); if (!document.hidden) hamtaNya().catch(function () {}); }, 6000);
  }

  // ---------- Beatnivos vyer
  var ASTATUS = { mottagen: ["Nytt", "nytt"], pagar: ["Du jobbar med det", "nu"], vantar: ["Väntar på kundens ja", ""], godkand: ["Godkänt, publicera", "nytt"], klar: ["Klart", "klar"] };
  async function admin() {
    sida = "admin"; topp("Beatnivo", "Alla kunder"); window.scrollTo(0, 0);
    var x = await Promise.all([hamta("kunder?select=*&order=namn"), hamta("arenden?select=id,kund_id,rubrik,status,andrad&status=neq.klar&order=andrad.desc&limit=200"), hamta("forfragningar?select=*&klar=eq.false&order=skapad.desc&limit=50"), hamta("meddelanden?select=id,kund_id,fran_kund,text,bild,skapad&order=id.desc&limit=500"), hamta("chatt_last?select=kund_id,sist&beatnivo=eq.true")]), kunder = x[0], oppna = x[1], nya = x[2];
    if (sida !== "admin") return;
    var hos = {}; kunder.forEach(function (k) { hos[k.id] = k; });
    var gor = oppna.filter(function (a) { return a.status !== "vantar"; }), rum = {}, lasta = {};
    x[4].forEach(function (r) { lasta[r.kund_id] = r.sist; });
    x[3].forEach(function (m) { var r = rum[m.kund_id] = rum[m.kund_id] || { sist: m, nya: 0 }; if (m.fran_kund && m.id > (lasta[m.kund_id] || 0)) r.nya++; });
    var iRum = kunder.slice().sort(function (a, b) { return (rum[b.id] ? rum[b.id].sist.id : 0) - (rum[a.id] ? rum[a.id].sist.id : 0); });
    rita(nya.length ? h("h1", {}, nya.length === 1 ? "Ny förfrågan" : nya.length + " nya förfrågningar") : null, nya.length ? h("div", {}, nya.map(function (f) {
      return h("article", { class: "forslag" }, h("span", { class: "status nytt" }, datum(f.skapad)), h("h2", {}, f.foretag), h("p", {}, f.namn + (f.typ ? ", " + f.typ : "") + (f.budget ? ", " + f.budget : "")), h("p", { class: "fritext" }, f.behov),
        h("div", { class: "knappar" }, h("a", { class: "knapp", href: "mailto:" + encodeURIComponent(f.epost) + "?subject=" + encodeURIComponent("Er förfrågan om hemsida") }, "Svara"), h("button", { class: "knapp knapp--linje", type: "button", on: async function () { this.disabled = true; try { await rpc("admin_forfragan_klar", { p_id: f.id, p_klar: true }); await admin(); besked("Klarmarkerad"); } catch (e) { besked(felText(e)); this.disabled = false; } } }, "Klar")),
        h("p", { class: "hjalp" }, f.epost));
    })) : null, h("h1", {}, "Att göra"), gor.length ? h("ul", { class: "lista kort" }, gor.map(function (a) { return h("li", {}, h("button", { class: "rad-knapp", type: "button", on: function () { oppna1(hos[a.kund_id]); } }, h("span", { class: ASTATUS[a.status][1] }, ASTATUS[a.status][0] + ", " + hos[a.kund_id].namn), h("div", {}, a.rubrik))); })) : h("p", { class: "tomt" }, "Inget att göra just nu. Här hamnar det kunderna ber om."),
      h("h2", {}, "Chatt"), h("ul", { class: "lista kort" }, iRum.map(function (k) { var r = rum[k.id], m = r && r.sist; return h("li", {}, h("button", { class: "rad-knapp", type: "button", on: function () { oppnaChatt(k); } }, r && r.nya ? h("span", { class: "nytt" }, r.nya === 1 ? "1 nytt meddelande" : r.nya + " nya meddelanden") : null, h("div", {}, k.namn), h("span", { class: "enrad" }, m ? (m.fran_kund ? "" : "Du: ") + (m.text || "Bild") : "Inget skrivet än"))); })),
      h("h2", {}, "Kunder"), h("ul", { class: "lista kort" }, kunder.map(function (k) { var n = oppna.filter(function (a) { return a.kund_id === k.id; }).length; return h("li", {}, h("button", { class: "rad-knapp", type: "button", on: function () { oppna1(k); } }, h("div", {}, k.namn), h("span", {}, (k.sajt || "Ingen adress än") + (k.aktiv ? "" : ", avstängd") + (n ? ", " + n + (n === 1 ? " öppet ärende" : " öppna ärenden") : "")))); })),
      h("details", { class: "mer" }, h("summary", {}, "Lägg till kund"), form([falt("namn", "Företagets namn", { maxlength: 120 }), falt("sajt", "Hemsidans adress", { placeholder: "foretaget.se", autocapitalize: "none", maxlength: 200 })], "Lägg till", async function (f) {
        if (!f.namn.value.trim()) throw new Fel("Skriv företagets namn.");
        var id = await rpc("admin_ny_kund", { p_namn: f.namn.value, p_sajt: f.sajt.value }); await oppna1({ id: id }); besked("Kunden är tillagd");
      })));
  }
  function tillAdmin() { return h("button", { class: "lank tillbaka", type: "button", on: function () { admin().catch(function (e) { besked(felText(e)); }); } }, "Alla kunder"); }
  function oppnaChatt(k) { sida = "chatt-" + k.id; topp(k.namn, k.sajt); window.scrollTo(0, 0); return chatt(k.id, sida, [tillAdmin(), h("h1", {}, "Chatt")]).catch(function (e) { besked(felText(e)); }); }
  function oppna1(k) { return kundvy(k).catch(function (e) { besked(felText(e)); }); }
  async function kundvy(k) {
    var denna = sida = "kund-" + k.id; window.scrollTo(0, 0);
    var x = await Promise.all([hamta("kunder?select=*&id=eq." + k.id), hamta("arenden?select=*&kund_id=eq." + k.id + "&order=andrad.desc&limit=100"), hamta("medlemmar?select=user_id&kund_id=eq." + k.id)]);
    if (sida !== denna) return; k = x[0][0];
    topp(k.namn, k.sajt);
    var om = function () { return kundvy(k); }, stat = h("section");
    var ut = h("div"), kod = '<script src="https://beatnivo.com/r.js" data-sajt="' + k.nyckel + '" defer></' + "script>";
    rita(tillAdmin(), h("button", { class: "knapp", type: "button", on: function () { oppnaChatt(k); } }, ikon("chatt"), "Öppna chatten"),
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
    if (DEMO) { jag = { admin: false, kund: DEMO.kund }; ram(true); topp(DEMO.kund.namn, DEMO.kund.sajt); return ga((location.hash.match(/^#(godkann|be|chatt)$/) || [0, "oversikt"])[1]); }
    if (!las()) return loggaIn();
    try {
      var x = await Promise.all([hamta("medlemmar?select=admin,kund_id,user_id"), hamta("kunder?select=id,namn,sajt")]), id = JSON.parse(atob(las().a.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub;
      var med = x[0].filter(function (r) { return r.user_id === id; })[0];
      if (!med || (!med.admin && !x[1].length)) { jag = null; ram(true); rita(h("h1", {}, "Kontot är inte aktivt"), h("p", { class: "under" }, "Ring " + TEL + " så hjälper vi dig.")); return; }
      jag = { admin: med.admin, kund: med.admin ? null : x[1][0] }; ram(true);
      if (jag.admin) return await admin();
      topp(jag.kund.namn, jag.kund.sajt); await visa("oversikt");
    } catch (e) {
      if (e.kod === -1) return; if (!(e instanceof Fel)) console.error(e);
      rita(h("h1", {}, "Appen kunde inte laddas"), h("p", { class: "under" }, e instanceof Fel ? e.message : "Något gick fel."), h("button", { class: "knapp", type: "button", on: start }, "Försök igen"));
    }
  }
  document.querySelectorAll("[data-v]").forEach(function (b) { b.onclick = function () { ga(b.dataset.v); }; });
  $("ut").onclick = function () { var s = las(); if (s) skicka("/auth/v1/logout?scope=local", {}, s.a).catch(function () {}); spara(null); jag = null; glomBilder(); loggaIn("Du är utloggad."); };
  if (/CriOS/.test(navigator.userAgent)) document.body.classList.add("crios"); // Chrome på iPhone lägger egna knappar ovanför tangentbordet
  window.addEventListener("hashchange", start);
  start();
})();
