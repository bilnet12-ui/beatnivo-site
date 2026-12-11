/* Torque Ridge: learn by riding instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !vis('helpOv') && !vis('pauseOv'); }
  BN.ready(function () {
    BNTutor.run({ id: 'torque-ridge', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { text: 'Pick the first track', highlight: '.lv.next', done: function () { return !vis('menu'); }, max: 60 },
      { keys: ['↑'], touch: 'Hold the gas button on the right', text: 'hold to give gas', done: function (t) { return t.pressed('ArrowUp') || t.pressed('KeyW') || t.since > 8; } },
      { keys: ['←', '→'], touch: 'Lean with the buttons on the left', text: 'lean back and forward', done: function (t) { return t.pressed('ArrowLeft') || t.pressed('ArrowRight') || t.pressed('KeyA') || t.pressed('KeyD') || t.since > 10; } },
      { text: 'Land on your wheels and reach the flag', done: function () { return vis('endOv'); }, max: 40 },
      { keys: ['R'], touch: 'Crashed? The round arrow restarts', text: 'restarts from the last checkpoint', done: function (t) { return t.pressed('KeyR'); }, max: 6 }
    ] });
  });
})();
