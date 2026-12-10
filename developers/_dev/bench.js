/* Beatnivo Developers: test bench. Plays the platform side of the SDK protocol, like the game page does. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var form = $('benchForm'); if (!form) return;
  var input = $('benchUrl'), stageEl = $('benchStage'), empty = $('benchEmpty'), loadEl = $('benchLoad');
  var logEl = $('benchLog'), statsEl = $('benchStats');
  var frame = null, startedAt = 0, loadedAt = 0, loadTimer = null, tick = null;
  var muted = false, paused = false, save = {}, best = null, rounds = 0, counts = {};
  var SANDBOX = 'allow-scripts allow-pointer-lock';

  function now() { return startedAt ? ((performance.now() - startedAt) / 1000).toFixed(1) + 's' : '0.0s'; }
  function log(dir, type, payload) {
    var li = document.createElement('li'); li.className = dir;
    var tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = now();
    var ty = document.createElement('span'); ty.className = 'ty'; ty.textContent = (dir === 'out' ? '→ ' : dir === 'in' ? '← ' : '! ') + type;
    var pl = document.createElement('span'); pl.className = 'pl';
    var text = payload === undefined ? '' : typeof payload === 'string' ? payload : JSON.stringify(payload);
    pl.textContent = text && text.length > 220 ? text.slice(0, 220) + '…' : (text || '');
    li.appendChild(tm); li.appendChild(ty); li.appendChild(pl);
    logEl.appendChild(li);
    while (logEl.children.length > 400) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function check(k) { var li = document.querySelector('#benchChecks [data-k="' + k + '"]'); if (li) li.classList.add('ok'); }
  function resetChecks() { Array.prototype.forEach.call(document.querySelectorAll('#benchChecks li'), function (li) { li.classList.remove('ok'); }); }
  function stats() {
    var parts = [];
    parts.push('Load time: <b>' + (loadedAt ? ((loadedAt - startedAt) / 1000).toFixed(2) + ' s' : frame ? 'waiting' : '-') + '</b>');
    parts.push('Rounds: <b>' + rounds + '</b>');
    parts.push('Best: <b>' + (best ? esc(String(best.value)) + ' (' + esc(best.label) + ')' : '-') + '</b>');
    parts.push('Save size: <b>' + JSON.stringify(save).length + ' bytes</b>');
    statsEl.innerHTML = parts.join(' &nbsp;·&nbsp; ');
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function post(type, payload) {
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage({ bn: 1, type: type, payload: payload }, '*');
    log('out', type, payload);
  }

  window.addEventListener('message', function (ev) {
    if (!frame || ev.source !== frame.contentWindow) return;
    var m = ev.data; if (!m || m.bn !== 1 || typeof m.type !== 'string') return;
    var p = m.payload;
    counts[m.type] = (counts[m.type] || 0) + 1;
    if (m.type === 'progress' && counts.progress > 30 && counts.progress % 10) { /* keep the log readable */ }
    else log('in', m.type, p);
    switch (m.type) {
      case 'hello': check('hello'); post('init', { data: save, muted: muted, gameId: 'test-bench' }); break;
      case 'loaded': onLoaded(); break;
      case 'progress':
        check('progress');
        if (typeof p === 'number' && !loadedAt) { loadEl.textContent = 'Loading… ' + Math.round(p * 100) + '%'; if (p >= 1) onLoaded(); }
        break;
      case 'gameplay': if (p) { rounds++; check('gameplayStart'); } else check('gameplayStop'); break;
      case 'level': check('level'); break;
      case 'happy': check('happy'); break;
      case 'save':
        if (!p || typeof p.key !== 'string' || p.key.length > 64) { log('bad', 'save rejected', 'key must be a string of up to 64 characters'); break; }
        save[p.key] = p.value;
        if (JSON.stringify(save).length > 2000000) { delete save[p.key]; log('bad', 'save rejected', 'save data is over 2 MB'); break; }
        check('save'); break;
      case 'score':
        if (!p || typeof p.value !== 'number' || !isFinite(p.value)) { log('bad', 'score rejected', 'value must be a finite number'); break; }
        check('score');
        if (!best || (p.higher ? p.value > best.value : p.value < best.value)) best = { value: p.value, label: p.label || 'Score' };
        break;
      case 'adRequest':
        check('adRequest');
        var id = p && typeof p.id === 'number' ? p.id : 0, kind = p && p.kind === 'rewarded' ? 'rewarded' : 'midgame';
        if (!$('bAds').checked) { post('adDone', { id: id, shown: false, rewarded: false }); break; }
        post('pause', true);
        loadEl.hidden = false; loadEl.textContent = 'Simulated ' + kind + ' ad…';
        setTimeout(function () { loadEl.hidden = true; post('pause', paused); post('adDone', { id: id, shown: true, rewarded: kind === 'rewarded' }); }, 3000);
        break;
      case 'fullscreen': toggleFs(); break;
      case 'error': log('bad', 'game error', p); break;
    }
    stats();
  });

  function onLoaded() {
    if (loadedAt) return;
    loadedAt = performance.now();
    clearTimeout(loadTimer); loadEl.hidden = true;
    check('loaded');
    try { frame.focus(); } catch (e) { /* ignore */ }
    stats();
  }

  function normalize(u) {
    u = String(u || '').trim();
    if (!u) return null;
    if (/^\//.test(u)) return u;
    if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(u)) u = 'http://' + u;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { var url = new URL(u); if (url.protocol !== 'http:' && url.protocol !== 'https:') return null; return url.href; } catch (e) { return null; }
  }

  function load() {
    var src = normalize(input.value);
    if (!src) { log('bad', 'invalid address', input.value); return; }
    stop(true);
    counts = {}; rounds = 0; loadedAt = 0; resetChecks();
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('allow', 'autoplay; gamepad');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.setAttribute('title', 'Game under test');
    frame.src = src;
    empty.hidden = true; loadEl.hidden = false; loadEl.textContent = 'Loading…';
    stageEl.appendChild(frame);
    startedAt = performance.now();
    log('sys', 'load', src);
    loadTimer = setTimeout(function () {
      if (loadedAt) return;
      log('bad', 'timeout', 'No loaded() or loadingProgress(1) after 20 seconds. On Beatnivo the player would now see a loading error.');
      loadEl.textContent = 'Load timeout (20 s)';
    }, 20000);
    clearInterval(tick); tick = setInterval(stats, 500);
    try { history.replaceState(null, '', '?game=' + encodeURIComponent(input.value.trim())); } catch (e) { /* ignore */ }
    stats();
  }
  function stop(silent) {
    clearTimeout(loadTimer); clearInterval(tick);
    if (frame) { frame.remove(); frame = null; if (!silent) log('sys', 'stopped', ''); }
    empty.hidden = false; loadEl.hidden = true;
    stats();
  }

  function setMute(v) { muted = v; $('bMute').setAttribute('aria-pressed', String(v)); $('bMute').textContent = v ? 'Unmute' : 'Mute'; post('mute', v); }
  function setPause(v) { paused = v; $('bPause').setAttribute('aria-pressed', String(v)); $('bPause').textContent = v ? 'Resume' : 'Pause'; post('pause', v); }
  function toggleFs() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (stageEl.requestFullscreen) stageEl.requestFullscreen().catch(function () {});
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); load(); });
  $('benchStop').addEventListener('click', function () { stop(false); });
  $('bMute').addEventListener('click', function () { setMute(!muted); });
  $('bPause').addEventListener('click', function () { setPause(!paused); });
  $('bFs').addEventListener('click', toggleFs);
  $('bReload').addEventListener('click', function () { if (frame) load(); });
  $('bClear').addEventListener('click', function () { save = {}; best = null; log('sys', 'save data cleared', ''); stats(); });
  $('logClear').addEventListener('click', function () { logEl.textContent = ''; });
  document.addEventListener('visibilitychange', function () { if (frame && !paused) post('pause', document.hidden); });

  var q = new URLSearchParams(location.search).get('game');
  if (q) { input.value = q; }
  stats();
})();
