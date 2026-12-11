/* Lexilock: learn the colours from your own first guess */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !vis('helpOv') && !vis('resOv'); }
  function scored() { return document.querySelectorAll('#board .t.hit, #board .t.near, #board .t.miss').length; }
  function letters(t) { for (var c = 65; c <= 90; c++) if (t.pressed('Key' + String.fromCharCode(c))) return true; return document.querySelector('#board .t.typed') !== null; }
  BN.ready(function () {
    var first = 0;
    BNTutor.run({ id: 'lexilock', ready: ready, top: 'max(10px, env(safe-area-inset-top))', replay: document.getElementById('helpBtn'), steps: [
      { text: 'Type any real word', touch: 'Tap letters for any real word', done: function (t) { return letters(t) || scored() > 0; }, max: 30 },
      { keys: ['Enter'], touch: 'Tap Try', text: 'try it', done: function () { first = scored(); return first > 0; }, max: 40 },
      { keys: [{ t: 'L', c: '#38D9C5', ink: '#062a2a' }], text: 'right spot', done: function (t) { return t.since > 3.5; } },
      { keys: [{ t: 'O', c: '#FFCA42', ink: '#3a2700' }], text: 'in the word, wrong spot', done: function (t) { return t.since > 3.5; } },
      { keys: [{ t: 'K', c: '#2b2f38', ink: '#9aa2ad' }], text: 'not in the word. Now guess again', done: function () { return scored() > first; }, max: 40 },
      { text: 'Stuck? The key shows one letter', highlight: '#keyBtn', done: function (t) { return t.since > 5; } }
    ] });
  });
})();
