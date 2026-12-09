/* Inline event handlers moved out of index.html by scripts/wrap-game.mjs */
(function () {
  function bind(k, ev, fn) { document.querySelectorAll('[data-bn-h' + k + ']').forEach(function (el) { el.addEventListener(ev, fn); }); }
  bind(0, 'click', function (event) { startGame() });
  bind(1, 'click', function (event) { replayGame() });
  bind(2, 'click', function (event) { nextMatch() });
  bind(3, 'click', function (event) { replayGame() });
})();
