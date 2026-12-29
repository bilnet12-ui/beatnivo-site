/* Beatnivos besöksräknare. Räknar bara antal: inga kakor, inget sparas i webbläsaren. */
(function () {
  "use strict";
  var s = document.currentScript, id = s && s.dataset.sajt;
  if (!id || navigator.webdriver || !/\./.test(location.hostname) || /^[\d.]+$/.test(location.hostname)) return;
  // Den som är inloggad i Beatnivos kundapp räknas inte på beatnivo.com
  try { if (location.hostname === "beatnivo.com" && localStorage.getItem("beatnivo-app")) return; } catch (e) { /* privat läge */ }
  function rakna(typ) {
    try {
      fetch("https://rozbthuxamlavjucnsgo.supabase.co/rest/v1/rpc/rakna", { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json", apikey: "sb_publishable_aOFLUFZEYz9nuWw07qkeGA_XMjzFWKa" },
        body: JSON.stringify({ p_nyckel: id, p_typ: typ, p_sida: location.pathname }) }).catch(function () {});
    } catch (e) { /* räknaren får aldrig störa sidan */ }
  }
  var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0], fran = "";
  try { fran = document.referrer && new URL(document.referrer).hostname; } catch (e) { /* okänd */ }
  if (!nav || nav.type === "navigate") { rakna("visning"); if (fran !== location.hostname) rakna("besok"); }
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href^="tel:"]'); if (a) rakna("ring"); }, true);
  document.addEventListener("submit", function (e) { if (e.target.checkValidity()) rakna("form"); }, true);
})();
