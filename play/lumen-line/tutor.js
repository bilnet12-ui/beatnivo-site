/* Lumen Line: learn by playing instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !vis('helpOv'); }
  BN.ready(function () {
    BNTutor.run({ id: 'lumen-line', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { text: 'Cast your line', highlight: '#diveBtn', done: function () { return !vis('hub') || vis('reelBtn'); }, max: 60 },
      { keys: ['←', '→'], touch: 'Drag to steer the hook', text: 'steer the hook (or use the mouse)', done: function (t) { return t.moved || t.since > 5; } },
      { text: 'Touch a fish to hook it', watchText: 'hCatch', done: function (t) { return t.text('hCatch') !== t.start.text; }, max: 25 },
      { keys: ['Space'], touch: 'Tap Reel in', text: 'reel in', highlight: '#reelBtn', done: function (t) { return t.jumped || vis('resOv') || vis('hub'); }, max: 25 },
      { text: 'Spend your coins on an upgrade', highlight: '#upList', watch: 'hCoins', done: function (t) { return t.num('hCoins') < t.start.cash; }, max: 25 }
    ] });
  });
})();
