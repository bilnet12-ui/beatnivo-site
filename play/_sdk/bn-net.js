/*
 * Beatnivo Net (MIT): tiny online-room client for Beatnivo games.
 * Uses Supabase Realtime "broadcast" on public channels (Phoenix websocket protocol, no library,
 * no database tables, no login). Messages only go to the other players in the same room.
 *
 *   var room = BNNet.room('flipside', 'K7PM', { onMessage, onStatus });
 *   room.send('move', { seq: 3, m: 19 });
 *   room.leave();
 *
 * Status values passed to onStatus: 'connecting', 'online', 'offline', 'error'.
 */
(function () {
  'use strict';
  var SERVER = {
    url: 'wss://rozbthuxamlavjucnsgo.supabase.co/realtime/v1/websocket',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJvemJ0aHV4YW1sYXZqdWNuc2dvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MTk3MjQsImV4cCI6MjExMTk5NTcyNH0.UAZ9gHCfU1JT7M0uu9GcvYOyGy37nwfmKhroDUr07U0'
  };
  /* Local test server (scripts/net-mock.mjs). Only localhost addresses are accepted. */
  try {
    var dev = new URLSearchParams(location.search).get('netdev');
    if (dev && /^ws:\/\/(127\.0\.0\.1|localhost):\d+(\/.*)?$/.test(dev)) SERVER.url = dev;
  } catch (e) { /* ignore */ }

  var CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function code(n) {
    var s = '', a = new Uint8Array(n || 4);
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += CODE_CHARS[a[i] % CODE_CHARS.length];
    return s;
  }
  function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
  var myId = code(10);

  function Room(game, roomCode, opts) {
    this.topic = 'realtime:bn-' + String(game).replace(/[^a-z0-9-]/g, '') + '-' + cleanCode(roomCode);
    this.opts = opts || {};
    this.ws = null; this.ref = 0; this.joinRef = null; this.joined = false;
    this.queue = []; this.closed = false; this.retry = 0; this.hb = null;
    this.status = '';
    this.connect();
  }
  Room.prototype.setStatus = function (s) {
    if (this.status === s) return;
    this.status = s;
    if (this.opts.onStatus) try { this.opts.onStatus(s); } catch (e) { console.error(e); }
  };
  Room.prototype.raw = function (topic, event, payload, joinRef) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    var ref = String(++this.ref);
    this.ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: ref, join_ref: joinRef || null }));
    return ref;
  };
  Room.prototype.connect = function () {
    var self = this;
    if (this.closed) return;
    this.setStatus('connecting');
    var ws;
    try { ws = new WebSocket(SERVER.url + '?apikey=' + encodeURIComponent(SERVER.key) + '&vsn=1.0.0'); }
    catch (e) { this.setStatus('error'); return this.later(); }
    this.ws = ws; this.joined = false;
    ws.onopen = function () {
      self.joinRef = String(++self.ref);
      ws.send(JSON.stringify({
        topic: self.topic, event: 'phx_join', ref: self.joinRef, join_ref: self.joinRef,
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: SERVER.key }
      }));
      clearInterval(self.hb);
      self.hb = setInterval(function () { self.raw('phoenix', 'heartbeat', {}); }, 25000);
    };
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.topic !== self.topic) return;
      if (m.event === 'phx_reply' && m.ref === self.joinRef) {
        if (m.payload && m.payload.status === 'ok') {
          self.joined = true; self.retry = 0; self.setStatus('online');
          var q = self.queue.splice(0); q.forEach(function (x) { self.send(x[0], x[1]); });
        } else { self.setStatus('error'); try { ws.close(); } catch (e) { /* ignore */ } }
      } else if (m.event === 'broadcast' && m.payload && m.payload.payload) {
        var p = m.payload.payload;
        if (p.from === myId) return;
        if (self.opts.onMessage) try { self.opts.onMessage(m.payload.event, p.data, p.from); } catch (e) { console.error(e); }
      } else if (m.event === 'phx_error' || m.event === 'phx_close') {
        try { ws.close(); } catch (e) { /* ignore */ }
      }
    };
    ws.onclose = function () {
      clearInterval(self.hb);
      if (self.ws !== ws) return;
      self.joined = false;
      if (!self.closed) { self.setStatus('offline'); self.later(); }
    };
    ws.onerror = function () { /* onclose follows */ };
  };
  Room.prototype.later = function () {
    var self = this;
    var wait = Math.min(10000, 800 * Math.pow(1.7, this.retry++));
    clearTimeout(this.rt);
    this.rt = setTimeout(function () { self.connect(); }, wait);
  };
  Room.prototype.send = function (event, data) {
    if (this.closed) return;
    if (!this.joined) { if (this.queue.length < 50) this.queue.push([event, data]); return; }
    this.raw(this.topic, 'broadcast', { type: 'broadcast', event: event, payload: { from: myId, data: data } }, this.joinRef);
  };
  Room.prototype.leave = function () {
    if (this.closed) return;
    this.closed = true; clearInterval(this.hb); clearTimeout(this.rt);
    var ws = this.ws; this.ws = null;
    if (ws) {
      try { if (ws.readyState === 1) ws.send(JSON.stringify({ topic: this.topic, event: 'phx_leave', payload: {}, ref: String(++this.ref), join_ref: this.joinRef })); } catch (e) { /* ignore */ }
      try { ws.close(); } catch (e) { /* ignore */ }
    }
  };

  window.BNNet = {
    id: myId,
    code: code,
    cleanCode: cleanCode,
    available: typeof WebSocket !== 'undefined',
    room: function (game, roomCode, opts) { return new Room(game, roomCode, opts); }
  };
})();
