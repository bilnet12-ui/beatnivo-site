/* Chipwave Casino: shared table runner.
 * Modes: 'solo' (you + the house or computer players), 'local' (friends on one screen, party stacks),
 * 'host' (online table you created), 'client' (online table you joined).
 * The host runs the rules (engine) and sends the public state to everyone in the room through BNNet
 * (Supabase Realtime broadcast). Players send their actions to the host.
 *
 * Engine: { id, title, maxSeats, create(cfg), seat(s, p), unseat(s, id), act(s, id, a), tick(s, now), pub(s), priv(s, id), view(el, ctl) }
 */
(function () {
  'use strict';
  var T = window.CWTable = {};
  var PROTO = 1, ROOMGAME = 'chipwave';
  T.engines = {};

  T.start = function (E, opts) {
    var mode = opts.mode, host = mode !== 'client';
    var meId = mode === 'host' || mode === 'client' ? BNNet.id : 'p0';
    var state = null, priv = null, offset = 0, view = null, room = null, timers = [], closed = false;
    var lastSeen = {}, lastPub = 0, pubTimer = 0, seq = 0, lastStateAt = Date.now(), seated = false, privHand = null;
    var useWallet = mode !== 'local';

    var ctl = {
      mode: mode, engine: E, code: opts.code || '', meId: meId, isHost: host, opts: opts,
      mine: function (id) {
        if (mode === 'local') { var s = seatOf(id); return !!(s && !s.bot); }
        return id === meId;
      },
      now: function () { return Date.now() - offset; },
      act: function (id, a) {
        if (closed) return;
        if (a && a.t === 'topup') { topup(id, a.amt); return; }
        if (host) { if (E.act(state, id, a)) publish(); }
        else room.send('act', { v: PROTO, a: a });
      },
      cards: function (seat) {
        if (!seat || !seat.cards) return [];
        if (seat.shown) return seat.cards;
        if (host) return ctl.mine(seat.id) ? seat.cards : seat.cards.map(function () { return -1; });
        if (seat.id === meId && priv && priv.hand === state.hand) return priv.cards;
        return seat.cards.map(function () { return -1; });
      },
      seatOf: function (id) { return seatOf(id); },
      leave: function (why) { leave(why); },
      state: function () { return state; },
      walletLeft: function () { return useWallet ? CW.W.chips : 0; }
    };
    function seatOf(id) { if (!state) return null; for (var i = 0; i < state.seats.length; i++) if (state.seats[i].id === id) return state.seats[i]; return null; }

    /* ---------- wallet ---------- */
    function syncWallet() {
      if (!useWallet || !state) return;
      var s = seatOf(meId);
      if (s && CW.W.table) { var v = s.chips + (E.held ? E.held(state, s) : 0), before = CW.W.table.chips; CW.W.table.chips = v; if (before !== v) CW.save(); }
    }
    function topup(id, amt) {
      amt = Math.floor(amt);
      if (!(amt > 0)) return;
      if (useWallet && id === meId) {
        amt = Math.min(amt, CW.W.chips); if (amt <= 0) return;
        CW.W.chips -= amt; if (CW.W.table) CW.W.table.chips += amt; CW.save(true);
      }
      if (host) { var s = seatOf(id); if (s) { s.chips += amt; if (E.onTopup) E.onTopup(state, s); publish(); } }
      else room.send('act', { v: PROTO, a: { t: 'topup', amt: amt } });
    }

    /* ---------- host ---------- */
    function publish() {
      if (closed) return;
      if (view) view.update(state);
      syncWallet();
      if (mode === 'host') {
        var wait = 120 - (Date.now() - lastPub);
        if (wait > 0) { if (!pubTimer) pubTimer = setTimeout(function () { pubTimer = 0; broadcast(); }, wait); }
        else broadcast();
      }
    }
    function broadcast() {
      if (closed || !room) return;
      lastPub = Date.now();
      room.send('state', { v: PROTO, n: ++seq, now: Date.now(), s: E.pub(state) });
      /* private cards go only to their owner (the client ignores messages that are not addressed to it) */
      if (E.priv) state.seats.forEach(function (st) {
        if (st.id === meId || st.bot) return;
        var p = E.priv(state, st.id);
        if (p && st._sentHand !== p.hand) { st._sentHand = p.hand; room.send('priv', { v: PROTO, to: st.id, p: p }); }
      });
    }
    function hostTick() {
      if (closed) return;
      var now = Date.now();
      if (mode === 'host') {
        /* drop players who have not been heard from in 25 s */
        state.seats.slice().forEach(function (s) {
          if (s.id !== meId && !s.bot && now - (lastSeen[s.id] || now) > 25000) { E.unseat(state, s.id); delete lastSeen[s.id]; publish(); }
        });
        if (now - lastPub > 3000) broadcast();
      }
      if (E.tick(state, now)) publish();
    }

    /* ---------- networking ---------- */
    function onMsg(ev, d, from) {
      if (closed || !d || d.v !== PROTO) return;
      if (host) {
        if (ev === 'join') {
          lastSeen[from] = Date.now();
          var s = seatOf(from);
          if (!s) {
            if (state.seats.length >= E.maxSeats) { room.send('full', { v: PROTO, to: from }); return; }
            var nm = CW.cleanName(d.name) || 'Guest';
            E.seat(state, { id: from, name: nm, chips: Math.max(0, Math.min(1e8, Math.floor(d.buy) || 0)) });
            CW.toast(nm + ' sat down');
          } else s._sentHand = null;
          publish(); broadcast();
        } else if (ev === 'act') {
          lastSeen[from] = Date.now();
          if (!seatOf(from) || !d.a) return;
          if (d.a.t === 'topup') { var st = seatOf(from), amt = Math.floor(d.a.amt); if (amt > 0 && amt < 1e8) { st.chips += amt; if (E.onTopup) E.onTopup(state, st); publish(); } return; }
          if (E.act(state, from, d.a)) publish();
        } else if (ev === 'ping') {
          lastSeen[from] = Date.now();
          if (!seatOf(from)) room.send('gone', { v: PROTO, to: from });
        } else if (ev === 'leave') {
          var g = seatOf(from);
          if (g) { CW.toast(g.name + ' left the table'); E.unseat(state, from); delete lastSeen[from]; publish(); }
        }
      } else {
        if (d.to && d.to !== meId) return;
        if (ev === 'state') {
          if (d.n <= seq && Date.now() - lastStateAt < 8000) return; /* old (a new host restart resets after 8 s) */
          seq = d.n; lastStateAt = Date.now(); offset = Date.now() - d.now;
          state = d.s;
          var mine = seatOf(meId);
          if (mine) { seated = true; clearTimeout(joinT); }
          else if (seated) { leave('You left the table.', true); return; }
          if (view) view.update(state);
          syncWallet();
          if (state.closed) leave('The host closed the table.');
        } else if (ev === 'priv') {
          priv = d.p; if (view && state) view.update(state);
        } else if (ev === 'full') {
          leave('That table is full.');
        } else if (ev === 'gone') {
          if (seated) leave('You lost the connection to the table.');
        } else if (ev === 'closed') {
          leave('The host closed the table.');
        }
      }
    }
    var joinT = 0;
    function connect() {
      room = BNNet.room(ROOMGAME, opts.code, {
        onMessage: onMsg,
        onStatus: function (s) {
          if (view && view.net) view.net(s);
          if (s === 'online' && !host) sendJoin();
          if (s === 'online' && host) broadcast();
        }
      });
      if (!host) {
        timers.push(setInterval(function () {
          if (closed) return;
          if (seated) room.send('ping', { v: PROTO });
          else sendJoin();
          if (seated && Date.now() - lastStateAt > 25000) leave('The table host is not answering, so you left the table.');
        }, 4000));
        joinT = setTimeout(function () { if (!seated) leave('No table with code ' + opts.code + ' was found. Check the code and that your friend is still at the table.'); }, 15000);
      }
    }
    function sendJoin() { room.send('join', { v: PROTO, name: opts.name, buy: CW.W.table ? CW.W.table.chips : 0 }); }

    /* lobby advert for public tables */
    var lobby = null;
    function advertise() {
      if (closed || !opts.public) return;
      if (!lobby) lobby = BNNet.room(ROOMGAME, 'LOBBY', {});
      var humans = state.seats.filter(function (s) { return !s.bot; }).length;
      lobby.send('table', { v: PROTO, code: opts.code, game: E.id, host: opts.name, n: humans, max: E.maxSeats, info: E.info ? E.info(state) : '' });
    }

    /* ---------- leave ---------- */
    function leave(why, quiet) {
      if (closed) return;
      closed = true;
      timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); clearTimeout(joinT); clearTimeout(pubTimer);
      if (room) {
        var r = room;
        if (mode === 'host') { state.closed = true; r.send('closed', { v: PROTO }); }
        else if (mode === 'client') r.send('leave', { v: PROTO });
        setTimeout(function () { r.leave(); }, 200);
      }
      if (lobby) { var l = lobby; setTimeout(function () { l.leave(); }, 200); }
      if (useWallet && CW.W.table) {
        var back = CW.W.table.chips; CW.W.chips += back; CW.W.table = null; CW.save(true);
      }
      if (view && view.destroy) view.destroy();
      if (opts.onLeave) opts.onLeave(why, quiet);
    }
    function onHide() { if (!closed && room) { if (mode === 'host') room.send('closed', { v: PROTO }); else room.send('leave', { v: PROTO }); } }
    window.addEventListener('pagehide', onHide);
    ctl.destroy = function () { window.removeEventListener('pagehide', onHide); };

    /* ---------- start ---------- */
    if (useWallet) {
      var buy = Math.max(0, Math.min(CW.W.chips, Math.floor(opts.buy)));
      CW.W.chips -= buy; CW.W.table = { chips: buy, game: E.id }; CW.save(true);
    }
    if (host) {
      state = E.create(opts.cfg || {}, mode);
      (opts.players || [{ id: meId, name: opts.name, chips: CW.W.table ? CW.W.table.chips : 0 }]).forEach(function (p) { E.seat(state, p); });
      timers.push(setInterval(hostTick, 150));
    }
    view = E.view(opts.el, ctl);
    if (host) view.update(state);
    if (mode === 'host' || mode === 'client') connect();
    if (mode === 'host' && opts.public) { timers.push(setInterval(advertise, 3000)); setTimeout(advertise, 600); }
    return ctl;
  };

  /* ---------- browsing open public tables ---------- */
  T.browse = function (onList) {
    var tables = {}, closed = false;
    var room = BNNet.room(ROOMGAME, 'LOBBY', {
      onMessage: function (ev, d, from) {
        if (ev !== 'table' || !d || d.v !== PROTO || !/^[A-Z0-9]{4}$/.test(d.code || '')) return;
        tables[d.code] = { code: d.code, game: String(d.game || ''), host: CW.cleanName(d.host), n: d.n | 0, max: d.max | 0, info: String(d.info || '').slice(0, 40), at: Date.now() };
        emit();
      },
      onStatus: function (s) { onList(null, s); }
    });
    function emit() {
      var now = Date.now(), list = [];
      Object.keys(tables).forEach(function (k) { if (now - tables[k].at < 9000) list.push(tables[k]); else delete tables[k]; });
      list.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
      if (!closed) onList(list);
    }
    var t = setInterval(emit, 2000);
    return { stop: function () { closed = true; clearInterval(t); room.leave(); } };
  };
  T.newCode = function () { return BNNet.code(4); };
})();
