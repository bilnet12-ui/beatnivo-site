/* Påhittade svar till demon. Samma app som kunderna använder, men inget skickas och inget sparas. */
(function () {
  "use strict";
  var nu = Date.now(), dag = 864e5, d = function (n) { return new Date(nu - n * dag).toISOString(); }, nr = 10;
  var dagar = [14, 19, 22, 17, 25, 11, 9, 18, 21, 24, 20, 28, 12, 10, 19, 23, 26, 22, 31, 14, 11, 21, 25, 29, 27, 34, 16, 13, 26, 39];
  var a = [
    { id: 1, rubrik: "Nya öppettider", text: "", fore: "Mån–fre 8–17", efter: "Mån–tors 7–16\nFre 7–14", status: "vantar", andrad: d(0) },
    { id: 2, rubrik: "Text om altaner", text: "", fore: "Vi bygger altaner.", efter: "Vi bygger altaner i trä och komposit, från ritning till färdigt räcke.", status: "vantar", andrad: d(1) },
    { id: 3, rubrik: "Lägg upp bilderna från köket i Nacka", text: "", fore: "", efter: "", status: "pagar", andrad: d(1) },
    { id: 4, rubrik: "Byt telefonnummer till Lisa", text: "", fore: "", efter: "", status: "klar", andrad: d(6) }
  ];
  var chatt = [["Hej! Välkommen till chatten. Här kan du skriva till oss och skicka bilder.", false, 1], ["Hej! Kan ni lägga upp köket i Nacka på sidan?", true, 1], ["Absolut. Skicka bilderna här, så gör vi det.", false, 0]].map(function (m, i) { return { id: i + 1, text: m[0], fran_kund: m[1], bild: null, skapad: d(m[2] + (3 - i) / 200) }; }), filer = {}, last = 2;
  function summa(x) { return x.reduce(function (p, q) { return p + q; }, 0); }
  window.BeatnivoDemo = {
    kund: { id: "demo", namn: "Exempelsnickaren", sajt: "Påhittat företag" },
    svar: async function (vag, x, Fel) {
      await new Promise(function (r) { setTimeout(r, 120); });
      if (/rpc\/statistik/.test(vag)) return x.p_dagar === 7
        ? { dagar: dagar.slice(-7), fore: summa(dagar.slice(-14, -7)), ring: 12, form: 4, forsta: "2026-01-01", sidor: [["/", 88], ["/koksrenovering/", 41], ["/altaner/", 32], ["/kontakt/", 23]].map(namn) }
        : { dagar: dagar, fore: summa(dagar) - 91, ring: 43, form: 13, forsta: "2026-01-01", sidor: [["/", 291], ["/koksrenovering/", 142], ["/altaner/", 118], ["/kontakt/", 75]].map(namn) };
      if (/rpc\/skicka_med/.test(vag)) { chatt.push({ id: chatt.length + 1, text: x.p_text, fran_kund: true, bild: x.p_bild, skapad: new Date().toISOString() }); return chatt.length; }
      if (/rpc\/chatt_markera/.test(vag)) { last = Math.max(last, x.p_id); return null; }
      if (/\/storage\/v1\/object\/chatt\//.test(vag)) { filer[vag.split("/chatt/")[1]] = x; return {}; }
      if (/\/storage\//.test(vag)) return filer[vag.split("/chatt/")[1]];
      if (/chatt_last/.test(vag)) return [{ sist: last }];
      if (/\/meddelanden/.test(vag)) { var gt = vag.match(/id=gt\.(\d+)/), lt = vag.match(/&id=lt\.(\d+)/), l = chatt.filter(function (m) { return (!gt || m.id > +gt[1]) && (!lt || m.id < +lt[1]) && (!/fran_kund=eq\.false/.test(vag) || !m.fran_kund); }); return /id\.desc/.test(vag) ? l.slice().reverse() : l; }
      if (/rpc\/be_om/.test(vag)) { a.unshift({ id: nr++, rubrik: x.p_text.split("\n")[0].slice(0, 80), text: x.p_text, fore: "", efter: "", status: "mottagen", andrad: new Date().toISOString() }); return null; }
      if (/rpc\/svara/.test(vag)) { a.forEach(function (r) { if (r.id === x.p_id) { r.status = x.p_ja ? "godkand" : "mottagen"; r.andrad = new Date().toISOString(); } }); a.sort(function (p, q) { return p.andrad < q.andrad ? 1 : -1; }); return null; }
      if (/arenden/.test(vag)) return a.map(function (r) { return Object.assign({}, r); });
      throw new Fel("Det här finns inte i demon.", 400);
    }
  };
  function namn(s) { return [s[0] === "/koksrenovering/" ? "/köksrenovering/" : s[0], s[1]]; }
})();
