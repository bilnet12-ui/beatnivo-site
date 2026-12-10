/* Liar's Ledge: deterministic platformer engine (no DOM). Beatnivo Games, all rights reserved. */
(function (root) {
  'use strict';
  var T = 30, COLS = 32, ROWS = 18, W = COLS * T, H = ROWS * T;
  var PW = 18, PH = 24;
  var GRAV = 0.75, JUMPV = -12.2, MAXFALL = 14, RUN = 4.1;
  var COYOTE = 6, BUFFER = 7;

  function rect(x, y, w, h) { return { x: x, y: y, w: w, h: h }; }
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

  /* Builds a fresh, playable state from a level definition. */
  function create(def) {
    var grid = [], ents = [], px = 60, py = 390, i, r, c, ch;
    if (!def.map || def.map.length !== ROWS) throw new Error('map rows ' + (def.map && def.map.length) + ' in ' + def.name);
    for (r = 0; r < ROWS; r++) {
      if (def.map[r].length !== COLS) throw new Error('row ' + r + ' has ' + def.map[r].length + ' cols in ' + def.name);
      grid.push([]);
      for (c = 0; c < COLS; c++) {
        ch = def.map[r][c];
        grid[r].push(ch === '#' ? 1 : 0);
        if (ch === 'P') { px = c * T + (T - PW) / 2; py = (r + 1) * T - PH; }
      }
    }
    /* static spike strips from the map */
    var dirs = { '^': 'up', 'v': 'down', '<': 'left', '>': 'right' };
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        ch = def.map[r][c];
        if (!dirs[ch]) continue;
        if (ch === '^' || ch === 'v') {
          var n = 1; while (c + n < COLS && def.map[r][c + n] === ch) n++;
          ents.push(mk({ kind: 'spike', dir: dirs[ch], x: c, y: r, w: n, h: 1 }));
          c += n - 1;
        } else {
          ents.push(mk({ kind: 'spike', dir: dirs[ch], x: c, y: r, w: 1, h: 1 }));
        }
      }
    }
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) if (def.map[r][c] === 'D') {
      ents.push(mk(Object.assign({ kind: 'door', id: 'door', x: c, y: r }, def.door || {})));
    }
    (def.ents || []).forEach(function (e) { ents.push(mk(e)); });
    return {
      def: def, grid: grid, ents: ents, t: 0, dead: false, won: false, deadT: 0,
      mods: Object.assign({ reverse: false, speed: 1, grav: 1 }, def.mods || {}),
      p: { x: px, y: py, w: PW, h: PH, vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, face: 1, jumped: false, air: 0 },
      events: []
    };
  }

  /* Entity factory. Positions and sizes are given in tiles, stored in pixels. */
  function mk(o) {
    var e = {
      id: o.id || null, kind: o.kind || 'block', dir: o.dir || 'up', style: o.style || '',
      solid: o.kind === 'block' || o.kind === undefined, deadly: o.kind === 'spike' || o.kind === 'saw',
      visible: !o.hidden, active: !o.hidden, ghost: !!o.ghost, revealed: false,
      steps: o.steps || [], loop: !!o.loop, trig: o.trig === undefined ? null : o.trig, delay: o.delay || 0,
      phase: 'idle', si: 0, timer: 0, vy: 0, tx: 0, ty: 0, sx: 0, sy: 0, rot: 0, shake: 0, jolt: 0, label: o.label || ''
    };
    if (o.solid !== undefined) e.solid = o.solid;
    if (o.deadly !== undefined) e.deadly = o.deadly;
    if (e.kind === 'door') {
      e.w = T; e.h = 42; e.x = o.x * T; e.y = (o.y + 1) * T - 42; e.solid = false; e.deadly = false; e.fake = !!o.fake;
    } else if (e.kind === 'saw') {
      e.r = (o.r || 1) * T; e.x = o.x * T; e.y = o.y * T; e.w = 0; e.h = 0;
    } else if (e.kind === 'spike') {
      /* a spike strip fills half a tile, attached to the side it points away from */
      var w = (o.w || 1) * T, h = (o.h || 1) * T;
      e.x = o.x * T; e.y = o.y * T; e.w = w; e.h = h;
      if (e.dir === 'up') { e.y += h / 2; e.h = h / 2; }
      else if (e.dir === 'down') { e.h = h / 2; }
      else if (e.dir === 'left') { e.x += w / 2; e.w = w / 2; }
      else { e.w = w / 2; }
      e.x += (o.ox || 0) * T; e.y += (o.oy || 0) * T;
    } else {
      e.x = o.x * T; e.y = o.y * T; e.w = (o.w || 1) * T; e.h = (o.h || 1) * T;
    }
    e.x0 = e.x; e.y0 = e.y;
    if (e.trig === 'start') { e.phase = 'delay'; e.timer = e.delay; }
    return e;
  }

  function solidAt(s, r) {
    var c0 = Math.floor(r.x / T), c1 = Math.floor((r.x + r.w - 0.001) / T);
    var r0 = Math.floor(r.y / T), r1 = Math.floor((r.y + r.h - 0.001) / T);
    for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
      if (rr < 0 || cc < 0 || cc >= COLS) { if (cc < 0 || cc >= COLS) return true; continue; }
      if (rr >= ROWS) continue;
      if (s.grid[rr][cc]) return true;
    }
    for (var i = 0; i < s.ents.length; i++) {
      var e = s.ents[i];
      if (e.active && e.solid && e.kind === 'block' && overlap(r, e)) { if (e.ghost) e.revealed = true; return true; }
    }
    return false;
  }

  function hitbox(e) {
    if (e.kind !== 'spike') return e;
    var ix = 5, iy = 5;
    if (e.dir === 'up') return rect(e.x + ix, e.y + iy, e.w - 2 * ix, e.h - iy);
    if (e.dir === 'down') return rect(e.x + ix, e.y, e.w - 2 * ix, e.h - iy);
    if (e.dir === 'left') return rect(e.x + iy, e.y + ix, e.w - iy, e.h - 2 * ix);
    return rect(e.x, e.y + ix, e.w - iy, e.h - 2 * ix);
  }

  function fire(s, e) {
    if (e.phase !== 'idle') return;
    e.phase = 'delay'; e.timer = e.delay;
    if (e.kind !== 'door' || e.steps.length) s.events.push({ t: 'trap', e: e });
  }

  function trigHit(s, e, jumpedNow) {
    var g = e.trig, p = s.p;
    if (!g || g === 'start') return false;
    if (g.after) return false;
    if (g.stand) return standingOn(s, e) || (g.x !== undefined && overlap(p, rect(g.x * T, g.y * T, g.w * T, g.h * T)) && p.ground);
    if (g.jump && !jumpedNow) return false;
    if (g.ground && !p.ground) return false;
    return overlap(p, rect(g.x * T, (g.y || 0) * T, g.w * T, (g.h || ROWS) * T));
  }

  function standingOn(s, e) {
    var p = s.p;
    return e.active && e.solid && p.vy >= 0 && Math.abs(p.y + p.h - e.y) < 1.5 && p.x + p.w > e.x + 0.5 && p.x < e.x + e.w - 0.5;
  }

  /* Runs one entity's step list for a frame. Returns movement {dx, dy}. */
  function runSteps(s, e) {
    var dx = 0, dy = 0, guard = 0;
    if (e.phase === 'delay') { if (e.timer-- > 0) return { dx: 0, dy: 0 }; e.phase = 'run'; e.si = 0; e.timer = -1; }
    while (e.phase === 'run' && guard++ < 20) {
      if (e.si >= e.steps.length) { if (e.loop && e.steps.length) { e.si = 0; e.timer = -1; continue; } e.phase = 'done'; break; }
      var st = e.steps[e.si];
      if (st.t === 'move') {
        if (e.timer === -1) { e.sx = e.x; e.sy = e.y; e.tx = e.x + (st.dx || 0) * T; e.ty = e.y + (st.dy || 0) * T; e.timer = 0; }
        var ddx = e.tx - e.x, ddy = e.ty - e.y, d = Math.sqrt(ddx * ddx + ddy * ddy), sp = st.sp || 4;
        if (d <= sp) { dx += ddx; dy += ddy; e.x = e.tx; e.y = e.ty; e.si++; e.timer = -1; if (st.thud) s.events.push({ t: 'thud', e: e }); }
        else { dx += ddx / d * sp; dy += ddy / d * sp; e.x += ddx / d * sp; e.y += ddy / d * sp; }
        break;
      } else if (st.t === 'drop') {
        e.vy = Math.min(e.vy + (st.g || 0.6), 18); e.y += e.vy; dy += e.vy;
        if (e.y > H + 40) { e.active = false; e.visible = false; e.si++; e.timer = -1; }
        break;
      } else if (st.t === 'wait') {
        if (e.timer === -1) e.timer = st.f;
        if (e.timer-- > 0) break;
        e.si++; e.timer = -1;
      } else if (st.t === 'shake') {
        if (e.timer === -1) e.timer = st.f || 12;
        e.shake = e.timer;
        if (e.timer-- > 0) break;
        e.shake = 0; e.si++; e.timer = -1;
      } else if (st.t === 'waitp') {
        if (overlap(s.p, rect(st.x * T, (st.y || 0) * T, (st.w || 1) * T, (st.h || ROWS) * T))) { e.si++; e.timer = -1; continue; }
        break;
      } else if (st.t === 'show') { e.active = true; e.visible = true; e.si++; e.timer = -1; }
      else if (st.t === 'hide') { e.active = false; e.visible = false; e.si++; e.timer = -1; }
      else if (st.t === 'solid') { e.solid = !!st.v; e.si++; e.timer = -1; }
      else if (st.t === 'deadly') { e.deadly = !!st.v; e.si++; e.timer = -1; }
      else if (st.t === 'mod') { s.mods[st.k] = st.v; s.events.push({ t: 'mod', k: st.k, v: st.v }); e.si++; e.timer = -1; }
      else if (st.t === 'msg') { s.events.push({ t: 'msg', text: st.text }); e.si++; e.timer = -1; }
      else if (st.t === 'fire') {
        s.ents.forEach(function (o) { if (o.id === st.id) fire(s, o); });
        e.si++; e.timer = -1;
      } else { e.si++; e.timer = -1; }
    }
    return { dx: dx, dy: dy };
  }

  function die(s, why) {
    if (s.dead || s.won) return;
    s.dead = true; s.deadT = 0; s.events.push({ t: 'die', why: why });
  }

  /* One fixed 60 Hz frame. inp = { l, r, j (held), jp (pressed this frame) } */
  function step(s, inp) {
    s.events = [];
    s.t++;
    var p = s.p, i, e;
    if (s.dead) { s.deadT++; return s.events; }
    if (s.won) { s.deadT++; return s.events; }
    var L = !!inp.l, R = !!inp.r;
    if (s.mods.reverse) { var tmp = L; L = R; R = tmp; }

    /* triggers (jump-triggered traps react to this frame's jump) */
    var willJump = inp.jp && (p.ground || p.coyote > 0);
    for (i = 0; i < s.ents.length; i++) {
      e = s.ents[i];
      if (e.phase === 'idle' && trigHit(s, e, willJump)) fire(s, e);
    }

    /* entities move, carrying or pushing the player */
    for (i = 0; i < s.ents.length; i++) {
      e = s.ents[i];
      if (e.phase !== 'delay' && e.phase !== 'run') { if (e.kind === 'saw') e.rot += 0.25; continue; }
      var riding = e.kind === 'block' && standingOn(s, e);
      var wasActive = e.active;
      var mv = runSteps(s, e);
      if (e.kind === 'saw') e.rot += 0.25;
      if (e.phase === 'done') { s.ents.forEach(function (o) { if (o.trig && o.trig.after === e.id && o.phase === 'idle') fire(s, o); }); }
      if (!mv.dx && !mv.dy) continue;
      if (e.kind !== 'block' || !e.solid || !e.active) continue;
      if (riding) {
        var cur = e.steps[e.si] || e.steps[e.si - 1] || {};
        if (cur.t !== 'drop') { p.x += mv.dx; p.y += mv.dy; if (solidPlayer(s)) die(s, 'crush'); }
      }
      if (overlap(p, e)) {
        /* push out along the movement */
        if (Math.abs(mv.dy) >= Math.abs(mv.dx)) {
          if (mv.dy > 0) { p.y = e.y + e.h; if (p.vy < 0) p.vy = 0; } else { p.y = e.y - p.h; p.vy = Math.min(p.vy, 0); }
        } else {
          if (mv.dx > 0) p.x = e.x + e.w; else p.x = e.x - p.w;
        }
        if (solidPlayer(s)) die(s, 'crush');
      }
    }
    if (s.dead) return s.events;

    /* horizontal input */
    var spd = RUN * s.mods.speed;
    var target = (R ? 1 : 0) - (L ? 1 : 0);
    if (target) p.face = target;
    var acc = p.ground ? 1.1 : 0.75;
    var want = target * spd;
    if (p.vx < want) p.vx = Math.min(want, p.vx + acc); else if (p.vx > want) p.vx = Math.max(want, p.vx - acc);

    /* jump with coyote time and buffering */
    if (inp.jp) p.buffer = BUFFER; else if (p.buffer > 0) p.buffer--;
    if (p.ground) p.coyote = COYOTE; else if (p.coyote > 0) p.coyote--;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = JUMPV * (s.mods.jump || 1); p.ground = false; p.coyote = 0; p.buffer = 0; p.jumped = true;
      s.events.push({ t: 'jump' });
      s.ents.forEach(function (o) { if (o.phase === 'idle' && o.trig && o.trig.jump && trigHit(s, o, true)) fire(s, o); });
    }
    if (!inp.j && p.vy < -4 && p.jumped) p.vy = -4;
    p.vy = Math.min(MAXFALL, p.vy + GRAV * s.mods.grav);

    /* move and collide: x then y */
    p.x += p.vx;
    if (solidPlayer(s)) {
      var sx = p.vx > 0 ? 1 : -1;
      for (i = 0; i < 12 && solidPlayer(s); i++) p.x -= sx * Math.min(Math.abs(p.vx), 1);
      if (solidPlayer(s)) p.x = Math.round(p.x);
      p.vx = 0;
    }
    var wasGround = p.ground;
    p.y += p.vy;
    p.ground = false;
    if (solidPlayer(s)) {
      var sy = p.vy > 0 ? 1 : -1, n = 0;
      while (solidPlayer(s) && n++ < 40) p.y -= sy * 0.5;
      if (sy > 0) { p.ground = true; p.jumped = false; if (!wasGround && p.vy > 3) s.events.push({ t: 'land', v: p.vy }); }
      p.vy = 0;
    } else {
      /* stay grounded on a platform that moves down slowly */
      var probe = rect(p.x, p.y + 1, p.w, p.h);
      if (p.vy >= 0 && solidRect(s, probe)) p.ground = true;
    }

    /* hazards */
    if (p.y > H + 10) die(s, 'fall');
    for (i = 0; i < s.ents.length && !s.dead; i++) {
      e = s.ents[i];
      if (!e.active) continue;
      if (e.kind === 'saw') {
        var cx = Math.max(p.x, Math.min(e.x, p.x + p.w)), cy = Math.max(p.y, Math.min(e.y, p.y + p.h));
        var ddx2 = e.x - cx, ddy2 = e.y - cy;
        if (ddx2 * ddx2 + ddy2 * ddy2 < (e.r - 4) * (e.r - 4)) die(s, 'saw');
      } else if (e.deadly && overlap(p, hitbox(e))) die(s, 'spike');
      else if (e.kind === 'door' && e.active && !e.fake && !s.dead) {
        var core = rect(e.x + 6, e.y + 6, e.w - 12, e.h - 6);
        if (overlap(p, core)) { s.won = true; s.deadT = 0; s.events.push({ t: 'win' }); }
      }
    }
    return s.events;
  }

  function solidRect(s, r) { return solidAt(s, r); }
  function solidPlayer(s) { return solidAt(s, s.p); }

  var api = { T: T, COLS: COLS, ROWS: ROWS, W: W, H: H, create: create, step: step, overlap: overlap, hitbox: hitbox };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LLEngine = api;
})(typeof self !== 'undefined' ? self : this);
