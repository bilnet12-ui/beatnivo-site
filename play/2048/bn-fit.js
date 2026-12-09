/* Beatnivo: scale the page so the whole board fits in the player frame. */
(function () {
  function fit() {
    var b = document.body; b.style.zoom = 1;
    var g = document.querySelector('.game-container'); if (!g) return;
    var need = g.getBoundingClientRect().bottom + window.scrollY + 16;
    b.style.zoom = Math.max(0.4, Math.min(1, window.innerHeight / need));
  }
  window.addEventListener('resize', fit); fit();
})();
