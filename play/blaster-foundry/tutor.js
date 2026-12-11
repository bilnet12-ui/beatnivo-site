/* Blaster Foundry: learn by playing instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !document.querySelector('.ov:not([hidden])') && vis('hud') && !document.body.classList.contains('cover'); }
  BN.ready(function () {
    BNTutor.run({ id: 'blaster-foundry', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { keys: ['W', 'A', 'S', 'D'], touch: 'Left side: move', text: 'move', done: function (t) { return t.moved; } },
      { keys: ['Space'], touch: 'Tap the arrow to jump', text: 'jump', done: function (t) { return t.jumped; } },
      { text: 'Drag the mouse to look around', touch: 'Right side: drag to look', done: function (t) { return t.looked; }, max: 8 },
      { text: 'Walk onto the glowing pad', highlight: '#goal', watch: 'hCash', watchText: 'goalName',
        done: function (t) { return t.text('goalName') !== t.start.text || t.num('hCash') < t.start.cash; }, max: 90 },
      { text: 'Collect your cash at the vault', watch: 'hCash', done: function (t) { return t.num('hCash') >= t.start.cash + 10; }, max: 40 },
      { text: 'Follow the Next bar to grow your factory', highlight: '#goal', done: function () { return false; }, max: 5 }
    ] });
  });
})();
