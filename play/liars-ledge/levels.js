/* Liar's Ledge: level data. Beatnivo Games, all rights reserved.
   Tiles are 30 px, the room is 32 x 18 tiles. Positions in ents are in tiles. */
(function (root) {
  'use strict';
  var COLS = 32, ROWS = 18;

  /* A framed room with a solid floor whose top is row `floor`. */
  function room(floor) {
    floor = floor === undefined ? 14 : floor;
    var g = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push(r === 0 || c === 0 || c === COLS - 1 || r >= floor ? '#' : '.');
      g.push(row);
    }
    return g;
  }
  function put(g, x, y, w, h, ch) {
    for (var r = y; r < y + h; r++) for (var c = x; c < x + w; c++) if (r >= 0 && r < ROWS && c >= 0 && c < COLS) g[r][c] = ch;
    return g;
  }
  function cut(g, x, y, w, h) { return put(g, x, y, w, h === undefined ? ROWS - y : h, '.'); }
  function done(g) { return g.map(function (r) { return r.join(''); }); }

  /* entity helpers */
  function drop(x, y, w, h, trig, o) {
    return Object.assign({ x: x, y: y, w: w, h: h, trig: trig, steps: [{ t: 'shake', f: (o && o.shake) || 0 }, { t: 'drop' }] }, o || {});
  }
  function pop(x, y, w, trig, o) {
    /* spikes hidden inside the floor tile at row y+1 that jump up to sit on row y */
    return Object.assign({ kind: 'spike', dir: 'up', x: x, y: y, w: w, oy: 1, trig: trig, steps: [{ t: 'move', dy: -1, sp: 6 }] }, o || {});
  }
  function zone(x, w, extra) { return Object.assign({ x: x, w: w }, extra || {}); }
  function say(trig, text, more) {
    return { kind: 'block', solid: false, hidden: true, x: 0, y: 0, w: 0, h: 0, trig: trig, steps: [{ t: 'msg', text: text }].concat(more || []) };
  }

  var L = [];

  /* 1. The floor gives way */
  (function () {
    var g = room(); cut(g, 17, 14, 3); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Hello there', hint: 'Walk to the door. Easy, right?', map: done(g),
      ents: [drop(17, 14, 3, 4, zone(14, 2))] });
  })();

  /* 2. Spikes pop out of the floor */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Pop goes the floor', hint: 'Look before you leap.', map: done(g),
      ents: [pop(14, 13, 2, zone(12, 1)), pop(22, 13, 2, zone(20, 1), { delay: 22 })] });
  })();

  /* 3. Crushers */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Heads up', hint: 'Some ceilings hold a grudge.', map: done(g),
      ents: [
        { x: 14, y: 6, w: 2, h: 2, style: 'crusher', trig: zone(12, 2), steps: [{ t: 'shake', f: 4 }, { t: 'move', dy: 6, sp: 14, thud: true }] },
        { x: 23, y: 4, w: 2, h: 2, style: 'crusher', trig: zone(20, 2), loop: true,
          steps: [{ t: 'shake', f: 8 }, { t: 'move', dy: 8, sp: 13, thud: true }, { t: 'wait', f: 26 }, { t: 'move', dy: -8, sp: 3 }, { t: 'wait', f: 24 }] }
      ] });
  })();

  /* 4. The door runs away */
  (function () {
    var g = room(); cut(g, 21, 14, 3); put(g, 2, 13, 1, 1, 'P'); put(g, 16, 13, 1, 1, 'D');
    L.push({ name: 'Commitment issues', hint: 'The door is shy.', map: done(g),
      door: { trig: zone(13, 2), steps: [{ t: 'move', dx: 12, sp: 7 }, { t: 'waitp', x: 25, w: 2 }, { t: 'move', dy: -4, sp: 6 }, { t: 'move', dx: -25, sp: 10 }, { t: 'move', dy: 4, sp: 6 }] },
      ents: [drop(21, 14, 3, 4, zone(19, 1))] });
  })();

  /* 5. Invisible bridge */
  (function () {
    var g = room(); cut(g, 9, 14, 14); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Leap of faith', hint: 'Not everything is what it seems. Some things are not anything.', map: done(g),
      ents: [
        { x: 9, y: 14, w: 4, h: 1, ghost: true },
        { x: 15, y: 14, w: 3, h: 1, ghost: true },
        { x: 19, y: 14, w: 4, h: 1, ghost: true }
      ] });
  })();

  /* 6. Reversed controls */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    put(g, 14, 13, 2, 1, '^'); put(g, 20, 13, 2, 1, '^'); put(g, 26, 13, 1, 1, '^');
    L.push({ name: 'Wrong way', hint: 'Keep your hands where they are.', map: done(g),
      ents: [
        say(zone(9, 1), 'Left is right now.', [{ t: 'mod', k: 'reverse', v: true }]),
        say(zone(24, 1), 'Okay, back to normal', [{ t: 'mod', k: 'reverse', v: false }])
      ] });
  })();

  /* 7. Saws */
  (function () {
    var g = room(); put(g, 6, 13, 19, 1, '^');
    put(g, 7, 12, 3, 1, '#'); put(g, 13, 12, 3, 1, '#');
    put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    L.push({ name: 'Saw mill', hint: 'Timing is everything. So is luck.', map: done(g),
      ents: [
        { kind: 'saw', x: 11.5, y: 5, r: 0.7, trig: 'start', loop: true, steps: [{ t: 'move', dy: 4, sp: 2.4 }, { t: 'move', dy: -4, sp: 2.4 }] },
        { x: 19, y: 12, w: 3, h: 1, trig: { stand: true }, steps: [{ t: 'shake', f: 18 }, { t: 'drop' }] },
        { kind: 'saw', x: 32.2, y: 13.4, r: 0.6, trig: zone(26, 1), steps: [{ t: 'move', dx: -8, sp: 4.5 }] }
      ] });
  })();

  /* 8. Platform that dodges */
  (function () {
    var g = room(); cut(g, 9, 14, 14); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Personal space', hint: 'It will come back. Probably.', map: done(g),
      ents: [
        { x: 12, y: 12, w: 3, h: 1, trig: zone(5, 4, { jump: true }), steps: [{ t: 'move', dx: 3, sp: 7 }, { t: 'wait', f: 50 }, { t: 'move', dx: -3, sp: 2 }] },
        { x: 18, y: 12, w: 3, h: 1, trig: { stand: true }, steps: [{ t: 'shake', f: 20 }, { t: 'drop' }] }
      ] });
  })();

  /* 9. Climb */
  (function () {
    var g = room(15);
    put(g, 5, 13, 4, 1, '#'); put(g, 11, 11, 4, 1, '#'); put(g, 17, 9, 4, 1, '#'); put(g, 23, 7, 4, 1, '#'); put(g, 27, 5, 4, 1, '#');
    put(g, 2, 14, 1, 1, 'P'); put(g, 29, 4, 1, 1, 'D');
    L.push({ name: 'Stairway to nope', hint: 'Up you go.', map: done(g),
      door: { trig: zone(23, 4, { y: 0, h: 7, ground: true }), steps: [{ t: 'move', dy: 10, sp: 6 }] },
      ents: [
        { kind: 'spike', dir: 'down', x: 17, y: 1, w: 4, trig: zone(17, 4, { y: 0, h: 9 }), steps: [{ t: 'shake', f: 10 }, { t: 'drop', g: 0.5 }] }
      ] });
  })();

  /* 10. The fake exit */
  (function () {
    var g = room(); cut(g, 25, 14, 6); put(g, 3, 13, 1, 1, 'P'); put(g, 27, 13, 1, 1, 'D');
    L.push({ name: 'Exit, stage left', hint: 'So close.', map: done(g),
      door: { id: 'fake', trig: zone(24, 1), steps: [{ t: 'drop', g: 0.6 }] },
      ents: [
        drop(25, 14, 6, 4, zone(24, 1)),
        { kind: 'door', id: 'real', x: 1, y: 13, hidden: true, trig: { after: 'fake' }, steps: [{ t: 'show' }] },
        pop(11, 13, 2, { after: 'fake' }, { steps: [{ t: 'waitp', x: 14, w: 1 }, { t: 'move', dy: -1, sp: 6 }] })
      ] });
  })();

  /* 11. Crumbling bridge */
  (function () {
    var g = room(); cut(g, 4, 14, 24); put(g, 1, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    var ents = [];
    for (var c = 4; c < 28; c++) {
      if (c === 15 || c === 16) continue;
      ents.push({ x: c, y: 14, w: 1, h: 1, style: 'brick', trig: zone(4, 1), delay: 24 + (c - 4) * 8, steps: [{ t: 'shake', f: 8 }, { t: 'drop' }] });
    }
    L.push({ name: 'Do not stop', hint: 'Run.', map: done(g), ents: ents });
  })();

  /* 12. The ceiling comes down */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    put(g, 9, 13, 1, 1, '#'); cut(g, 14, 14, 2); put(g, 19, 12, 1, 2, '#'); cut(g, 23, 14, 2);
    L.push({ name: 'Closing time', hint: 'Do not take your time.', map: done(g),
      ents: [
        { x: 1, y: 1, w: 30, h: 3, style: 'press', solid: false, trig: zone(4, 1), steps: [{ t: 'move', dy: 7, sp: 0.5 }] },
        { kind: 'spike', dir: 'down', x: 1, y: 4, w: 30, trig: zone(4, 1), steps: [{ t: 'move', dy: 7, sp: 0.5 }] },
        drop(23, 14, 2, 4, zone(21, 1), { style: '' })
      ] });
  })();

  /* 13. Elevator */
  (function () {
    var g = room(); put(g, 1, 1, 30, 1, 'v');
    put(g, 15, 8, 4, 1, '#'); put(g, 22, 6, 9, 1, '#');
    put(g, 3, 13, 1, 1, 'P'); put(g, 28, 5, 1, 1, 'D');
    L.push({ name: 'Going up?', hint: 'Mind the doors. And the ceiling.', map: done(g),
      ents: [
        { x: 10, y: 13, w: 3, h: 1, style: 'lift', trig: { stand: true }, steps: [{ t: 'wait', f: 12 }, { t: 'move', dy: -11, sp: 2.2 }] },
        pop(25, 5, 2, zone(23, 1, { y: 0, h: 6 }))
      ] });
  })();

  /* 14. Deja vu */
  (function () {
    var g = room(); cut(g, 20, 14, 4); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Seen this one?', hint: 'You know how this goes.', map: done(g),
      door: { trig: zone(25, 1), steps: [{ t: 'move', dy: -2, sp: 3 }] },
      ents: [
        { x: 17, y: 14, w: 3, h: 4, trig: zone(14, 2), steps: [{ t: 'shake', f: 30 }] },
        { x: 20, y: 14, w: 4, h: 4, trig: zone(12, 8, { jump: true }), steps: [{ t: 'drop' }] }
      ] });
  })();

  /* 15. Final */
  (function () {
    var g = room(); cut(g, 12, 14, 8); cut(g, 27, 14, 3); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'The last lie', hint: 'Everything you learned. All at once.', map: done(g),
      door: { trig: zone(25, 1), steps: [{ t: 'move', dy: 5, sp: 8 }, { t: 'wait', f: 50 }, { t: 'move', dy: -5, sp: 2 }] },
      ents: [
        say('start', 'Left is right again.', [{ t: 'mod', k: 'reverse', v: true }]),
        { x: 7, y: 6, w: 2, h: 2, style: 'crusher', trig: zone(5, 2), steps: [{ t: 'shake', f: 4 }, { t: 'move', dy: 6, sp: 14, thud: true }] },
        { x: 12, y: 14, w: 3, h: 1, ghost: true },
        { x: 16, y: 14, w: 4, h: 1, ghost: true },
        say(zone(21, 1), 'Fine. Normal again.', [{ t: 'mod', k: 'reverse', v: false }]),
        { x: 27, y: 14, w: 3, h: 4, trig: zone(25, 1), steps: [{ t: 'move', dy: 5, sp: 8 }, { t: 'wait', f: 50 }, { t: 'move', dy: -5, sp: 2 }] }
      ] });
  })();

  /* 16. Fake platforms, invisible real ones */
  (function () {
    var g = room(); cut(g, 9, 14, 13); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Hollow promises', hint: 'Looks solid. Looks can lie.', map: done(g),
      ents: [
        { x: 12, y: 12, w: 3, h: 1, solid: false },
        { x: 17, y: 12, w: 3, h: 1, solid: false },
        { x: 12, y: 14, w: 3, h: 1, ghost: true },
        { x: 17, y: 14, w: 3, h: 1, ghost: true }
      ] });
  })();

  /* 17. Rising spikes */
  (function () {
    var g = room(16);
    put(g, 6, 14, 4, 1, '#'); put(g, 12, 12, 4, 1, '#'); put(g, 18, 10, 4, 1, '#'); put(g, 24, 8, 6, 1, '#');
    put(g, 2, 15, 1, 1, 'P'); put(g, 28, 7, 1, 1, 'D');
    L.push({ name: 'The floor is rising', hint: 'Climb. Now.', map: done(g),
      ents: [
        say(zone(4, 1), 'Did the floor just move?'),
        { kind: 'spike', dir: 'up', x: 1, y: 15, oy: 1, w: 30, trig: zone(4, 1), delay: 20, steps: [{ t: 'move', dy: -9, sp: 0.8 }] }
      ] });
  })();

  /* 18. Three doors */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 19, 13, 1, 1, 'D');
    L.push({ name: 'Pick a door', hint: 'Only one of them is honest.', map: done(g),
      ents: [
        { kind: 'door', id: 'f1', x: 10, y: 13, fake: true },
        { kind: 'door', id: 'f2', x: 28, y: 13, fake: true },
        { x: 10, y: 4, w: 2, h: 2, style: 'crusher', trig: zone(8, 2, { ground: true }), steps: [{ t: 'shake', f: 2 }, { t: 'move', dy: 8, sp: 14, thud: true }] },
        { x: 28, y: 4, w: 1, h: 2, style: 'crusher', trig: zone(27, 1, { ground: true }), steps: [{ t: 'shake', f: 2 }, { t: 'move', dy: 8, sp: 14, thud: true }] },
        pop(16, 13, 2, zone(14, 1))
      ] });
  })();

  /* 19. Speed */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    put(g, 11, 13, 2, 1, '^'); put(g, 18, 13, 2, 1, '^'); put(g, 27, 13, 1, 1, '^');
    L.push({ name: 'Too much coffee', hint: 'Fast is fine. Accuracy is final.', map: done(g),
      ents: [
        say(zone(6, 1), 'Whoa. Caffeine.', [{ t: 'mod', k: 'speed', v: 1.6 }]),
        pop(23, 13, 1, zone(21, 1, { ground: true }))
      ] });
  })();

  /* 20. Low gravity */
  (function () {
    var g = room(); cut(g, 7, 14, 14); cut(g, 24, 14, 3); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    L.push({ name: 'Moon shoes', hint: 'That gap is far too wide. Or is it?', map: done(g),
      ents: [
        say(zone(4, 1), 'Gravity is optional today.', [{ t: 'mod', k: 'grav', v: 0.25 }]),
        say(zone(21, 6, { ground: true }), 'Gravity is back.', [{ t: 'mod', k: 'grav', v: 1 }]),
        drop(24, 14, 3, 4, zone(21, 6, { ground: true }), { shake: 2 })
      ] });
  })();

  /* 21. Saw patrol */
  (function () {
    var g = room(); put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    put(g, 9, 11, 3, 1, '#'); put(g, 19, 11, 3, 1, '#');
    L.push({ name: 'Rush hour', hint: 'Wait for a gap. Or make one.', map: done(g),
      ents: [
        { kind: 'saw', x: 14, y: 13.4, r: 0.6, trig: 'start', loop: true, steps: [{ t: 'move', dx: 3, sp: 2.2 }, { t: 'move', dx: -3, sp: 2.2 }] },
        { kind: 'saw', x: 25, y: 13.4, r: 0.6, trig: 'start', delay: 30, loop: true, steps: [{ t: 'move', dx: -2, sp: 2.4 }, { t: 'move', dx: 2, sp: 2.4 }] },
        { kind: 'saw', x: 20.5, y: 6, r: 0.6, trig: zone(18, 1), steps: [{ t: 'move', dy: 4, sp: 5 }] }
      ] });
  })();

  /* 22. Do not jump */
  (function () {
    var g = room(); cut(g, 13, 14, 5); put(g, 2, 13, 1, 1, 'P'); put(g, 27, 13, 1, 1, 'D');
    L.push({ name: 'Cold feet', hint: 'Jumping is for people who do not trust floors.', map: done(g),
      door: { trig: zone(1, 30, { jump: true }), steps: [{ t: 'move', dy: -9, sp: 5 }] },
      ents: [
        { x: 13, y: 14, w: 5, h: 1, ghost: true }
      ] });
  })();

  /* 23. Lift down */
  (function () {
    var g = room(); put(g, 1, 7, 9, 1, '#'); cut(g, 10, 14, 20); put(g, 10, 17, 20, 1, '^');
    put(g, 26, 10, 4, 1, '#');
    put(g, 3, 6, 1, 1, 'P'); put(g, 28, 9, 1, 1, 'D');
    L.push({ name: 'Going down', hint: 'Every lift has a last stop.', map: done(g),
      ents: [
        { x: 11, y: 8, w: 3, h: 1, style: 'lift', trig: { stand: true }, steps: [{ t: 'wait', f: 10 }, { t: 'move', dx: 10, sp: 2.4 }, { t: 'wait', f: 16 }, { t: 'drop' }] },
        pop(27, 9, 1, zone(25, 1, { y: 0, h: 10 }), { delay: 6 })
      ] });
  })();

  /* 24. Reverse and crumble */
  (function () {
    var g = room(); cut(g, 6, 14, 20); put(g, 2, 13, 1, 1, 'P'); put(g, 28, 13, 1, 1, 'D');
    var ents = [say(zone(5, 1), 'Left is right. Also, run.', [{ t: 'mod', k: 'reverse', v: true }])];
    for (var c = 6; c < 26; c++) ents.push({ x: c, y: 14, w: 1, h: 1, style: 'brick', trig: zone(5, 1), delay: 45 + (c - 6) * 7, steps: [{ t: 'shake', f: 8 }, { t: 'drop' }] });
    L.push({ name: 'Mirror run', hint: 'Your hands will argue with you.', map: done(g), ents: ents });
  })();

  /* 25. Final final */
  (function () {
    var g = room(); cut(g, 8, 14, 6); cut(g, 23, 14, 3); put(g, 2, 13, 1, 1, 'P'); put(g, 29, 13, 1, 1, 'D');
    L.push({ name: 'The real last lie', hint: 'You said the last one was the last one.', map: done(g),
      door: { trig: zone(24, 1), steps: [{ t: 'move', dy: -1, sp: 6 }, { t: 'move', dx: -25, sp: 9 }, { t: 'move', dy: 1, sp: 2 }] },
      ents: [
        { x: 9, y: 12, w: 4, h: 1, solid: false },
        { x: 9, y: 14, w: 4, h: 1, ghost: true },
        say(zone(15, 1), 'Fast forward.', [{ t: 'mod', k: 'speed', v: 1.5 }]),
        pop(19, 13, 2, zone(17, 1)),
        drop(23, 14, 3, 4, zone(22, 1), { style: '' })
      ] });
  })();

  var api = { levels: L };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LLLevels = api;
})(typeof self !== 'undefined' ? self : this);
