/* Lexilock, a Beatnivo Original. Crack the secret English word. */
'use strict';
(function () {
const $ = (id) => document.getElementById(id);
const W = window.LEXI_WORDS;
const split = (s, n) => { const a = []; for (let i = 0; i < s.length; i += n) a.push(s.slice(i, i + n)); return a; };
const ANS = {}, OK = {};
for (const n of [4, 5, 6]) { ANS[n] = split(W['a' + n], n); OK[n] = new Set(ANS[n].concat(split(W['v' + n], n))); }
const ROWS = { 4: 6, 5: 6, 6: 7 };
const RUSH_START = 150, RUSH_BONUS = 30, RUSH_KEY_COST = 10;
const params = BN.params;
const CLEAN = !!params.get('clean'), AUTOPLAY = !!params.get('autoplay'), COVER = !!params.get('cover');

/* ---------- seeded helpers ---------- */
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const DAY0 = Date.UTC(2026, 11, 1);
function dayIndex(now) { const d = new Date(now || Date.now()); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - DAY0) / 86400000); }
let dailyOrder = null;
function dailyWord(idx) {
  if (!dailyOrder) { dailyOrder = ANS[5].map((_, i) => i); const r = rng(0x1e7110c); for (let i = dailyOrder.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [dailyOrder[i], dailyOrder[j]] = [dailyOrder[j], dailyOrder[i]]; } }
  const n = dailyOrder.length; return ANS[5][dailyOrder[((idx % n) + n) % n]];
}
const pick = (n, avoid) => { let w; do { w = ANS[n][Math.floor(Math.random() * ANS[n].length)]; } while (avoid && avoid.includes(w) && ANS[n].length > avoid.length + 5); return w; };

/* scoring a guess: 2 = locked (right slot), 1 = loose (elsewhere), 0 = empty */
function grade(guess, answer) {
  const n = answer.length, res = new Array(n).fill(0), left = {};
  for (let i = 0; i < n; i++) { if (guess[i] === answer[i]) res[i] = 2; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
  for (let i = 0; i < n; i++) if (res[i] !== 2 && left[guess[i]] > 0) { res[i] = 1; left[guess[i]]--; }
  return res;
}
const CLS = ['miss', 'near', 'hit'];

/* ---------- save data ---------- */
const blankStats = (rows) => ({ played: 0, wins: 0, streak: 0, best: 0, dist: new Array(rows).fill(0) });
let save;
function loadSave() {
  const d = BN.load('lexilock', null) || {};
  save = {
    mode: d.mode || 'daily', len: [4, 5, 6].includes(d.len) ? d.len : 5, mute: !!d.mute, seenHelp: !!d.seenHelp,
    daily: d.daily || null, dailyStats: d.dailyStats || blankStats(6), lastDailyWin: d.lastDailyWin ?? null, lastDailyPlayed: d.lastDailyPlayed ?? null,
    free: d.free || null, free4: d.free4 || null, free5: d.free5 || null, free6: d.free6 || null, freeStats: d.freeStats || { 4: blankStats(6), 5: blankStats(6), 6: blankStats(7) },
    rushBest: d.rushBest || 0, rushRuns: d.rushRuns || 0
  };
}
function persist() { if (!AUTOPLAY && !COVER) BN.save('lexilock', save); }

/* ---------- sound ---------- */
const sfx = {
  on() { return !save.mute && !BN.muted && !BN.paused; },
  t(f, d, type, v, s) { if (this.on()) BN.audio.tone(f, d, type, v, s); },
  key() { this.t(520 + Math.random() * 60, 0.05, 'triangle', 0.18); },
  del() { this.t(300, 0.05, 'triangle', 0.15); },
  tick(r) { this.t([180, 420, 660][r], 0.08, r === 0 ? 'square' : 'triangle', r === 0 ? 0.08 : 0.22); },
  bad() { this.t(160, 0.18, 'sawtooth', 0.12, 110); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.t(f, 0.16, 'triangle', 0.25), i * 90)); },
  lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.t(f, 0.22, 'triangle', 0.2), i * 140)); },
  keyUse() { this.t(880, 0.1, 'sine', 0.25, 1320); }
};

/* ---------- game state ---------- */
// g: { mode, answer, n, rows, guesses:[], cur:'', done, won, keyPos:null|index, revealing }
let g = null;
let rush = null; // { left, score, last, words:[], running }

function newGame(mode, opts) {
  opts = opts || {};
  if (mode === 'daily') {
    const idx = dayIndex();
    const d = save.daily && save.daily.day === idx ? save.daily : { day: idx, guesses: [], done: false, won: false, keyPos: null };
    save.daily = d;
    g = { mode, day: idx, answer: dailyWord(idx), n: 5, rows: 6, guesses: d.guesses.slice(), cur: '', done: d.done, won: d.won, keyPos: d.keyPos };
  } else if (mode === 'free') {
    const n = save.len;
    const f = !opts.fresh && save.free && save.free.n === n && !save.free.done ? save.free : { n, answer: pick(n), guesses: [], done: false, won: false, keyPos: null };
    save.free = f;
    g = { mode, answer: f.answer, n, rows: ROWS[n], guesses: f.guesses.slice(), cur: '', done: f.done, won: f.won, keyPos: f.keyPos };
  } else {
    g = { mode, answer: pick(5, rush ? rush.words : null), n: 5, rows: 6, guesses: [], cur: '', done: false, won: false, keyPos: null };
  }
  persist();
  buildBoard();
  paintKeys();
  updateSub();
}
function storeProgress() {
  const rec = { guesses: g.guesses.slice(), done: g.done, won: g.won, keyPos: g.keyPos };
  if (g.mode === 'daily') save.daily = Object.assign(save.daily, rec);
  else if (g.mode === 'free') save.free = Object.assign(save.free, rec);
  persist();
}

/* ---------- board ---------- */
const board = $('board');
function buildBoard() {
  board.innerHTML = '';
  for (let r = 0; r < g.rows; r++) {
    const row = document.createElement('div'); row.className = 'row';
    const bolt = document.createElement('div'); bolt.className = 'bolt'; row.appendChild(bolt);
    for (let c = 0; c < g.n; c++) { const t = document.createElement('div'); t.className = 't'; t.innerHTML = '<span></span><i></i>'; row.appendChild(t); }
    board.appendChild(row);
  }
  g.guesses.forEach((w, r) => paintRow(r, w, grade(w, g.answer), false));
  if (g.done) { const last = board.children[g.guesses.length - 1]; if (last) last.classList.add(g.won ? 'won' : 'lost'); }
  paintCur();
  fit();
}
function tilesOf(r) { return Array.from(board.children[r].querySelectorAll('.t')); }
function paintRow(r, word, res, animate) {
  const tiles = tilesOf(r);
  return new Promise((done) => {
    tiles.forEach((t, i) => {
      const apply = () => { t.classList.remove('typed', 'ghost'); t.querySelector('span').textContent = word[i]; t.classList.add(CLS[res[i]]); t.setAttribute('aria-label', word[i] + ' ' + ['empty', 'loose', 'locked'][res[i]]); };
      if (!animate) { apply(); return; }
      setTimeout(() => { t.classList.add('roll'); setTimeout(() => { apply(); sfx.tick(res[i]); }, 170); setTimeout(() => t.classList.remove('roll'), 430); }, i * 230);
    });
    setTimeout(done, animate ? tiles.length * 230 + 260 : 0);
  });
}
function paintCur() {
  board.querySelectorAll('.row.cur').forEach((x) => x.classList.remove('cur'));
  if (g.done) return;
  const r = g.guesses.length; if (r >= g.rows) return;
  const row = board.children[r]; row.classList.add('cur');
  tilesOf(r).forEach((t, i) => {
    const ch = g.cur[i] || '';
    const span = t.querySelector('span');
    const ghost = !ch && g.keyPos === i;
    t.className = 't' + (ch ? ' typed' : '') + (ghost ? ' ghost' : '');
    span.textContent = ch || (ghost ? g.answer[i] : '');
  });
}
function fit() {
  const wrap = $('boardWrap');
  const h = wrap.clientHeight - 16, w = wrap.clientWidth;
  const byH = h / (g.rows * 1.12 + 0.36);
  const byW = w / (g.n * 1.1 + 0.26 + 0.44 + 0.1);
  const t = Math.max(26, Math.min(matchMedia('(pointer:fine)').matches ? 76 : 66, byH, byW));
  document.documentElement.style.setProperty('--t', t.toFixed(1) + 'px');
}

/* ---------- keyboard ---------- */
const LAYOUT = ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<'];
const keyEls = {};
function buildKeys() {
  const kb = $('kb'); kb.innerHTML = '';
  LAYOUT.forEach((line, li) => {
    const row = document.createElement('div'); row.className = 'kr';
    if (li === 1) row.appendChild(Object.assign(document.createElement('span'), { className: 'spacer' }));
    for (const ch of line) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'k';
      if (ch === '>') { b.classList.add('wide', 'enter'); b.textContent = 'TRY'; b.dataset.k = 'Enter'; b.setAttribute('aria-label', 'Try word'); }
      else if (ch === '<') { b.classList.add('wide'); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>'; b.dataset.k = 'Backspace'; b.setAttribute('aria-label', 'Delete letter'); }
      else { b.textContent = ch; b.dataset.k = ch; keyEls[ch] = b; }
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); BN.audio.ctx(); input(b.dataset.k); });
      b.addEventListener('click', (e) => { if (e.detail === 0) input(b.dataset.k); }); // keyboard activation
      row.appendChild(b);
    }
    if (li === 1) row.appendChild(Object.assign(document.createElement('span'), { className: 'spacer' }));
    kb.appendChild(row);
  });
}
function paintKeys() {
  const best = {};
  g.guesses.forEach((w) => grade(w, g.answer).forEach((r, i) => { best[w[i]] = Math.max(best[w[i]] ?? -1, r); }));
  for (const ch in keyEls) { const b = keyEls[ch]; b.classList.remove('hit', 'near', 'miss'); if (best[ch] != null) b.classList.add(CLS[best[ch]]); }
}

/* ---------- input ---------- */
let busy = false;
function input(k) {
  if (!g || busy || g.done || anyOverlay()) return;
  if (g.mode === 'rush' && (!rush || !rush.running)) return;
  if (k === 'Enter') return submit();
  if (k === 'Backspace') { if (g.cur.length) { g.cur = g.cur.slice(0, -1); sfx.del(); paintCur(); } return; }
  if (/^[a-z]$/.test(k) && g.cur.length < g.n) { g.cur += k; sfx.key(); paintCur(); }
}
let toastTimer = 0;
function toast(msg, kind, ms) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast on' + (kind ? ' ' + kind : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = 'toast' + (kind ? ' ' + kind : ''); }, ms || 1500);
}
function shake() { const row = board.children[g.guesses.length]; row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); sfx.bad(); }

async function submit() {
  if (g.cur.length < g.n) { shake(); toast('Need ' + g.n + ' letters', 'err'); return; }
  if (!OK[g.n].has(g.cur)) { shake(); toast('Not in the word list', 'err'); return; }
  const word = g.cur, r = g.guesses.length, res = grade(word, g.answer);
  busy = true;
  g.guesses.push(word); g.cur = '';
  if (g.guesses.length === 1 && g.mode !== 'rush') BN.gameplayStart();
  await paintRow(r, word, res, true);
  paintKeys();
  const won = word === g.answer, lost = !won && g.guesses.length >= g.rows;
  if (won || lost) { g.done = true; g.won = won; }
  storeProgress();
  busy = false;
  if (won) { board.children[r].classList.add('won'); sfx.win(); }
  else if (lost) { board.children[r].classList.add('lost'); sfx.lose(); }
  if (won || lost) finish(); else paintCur();
  updateSub();
}

function finish() {
  if (g.mode === 'rush') {
    if (!rush || !rush.running) return;
    if (g.won) { rush.score++; rush.left += RUSH_BONUS; toast('Cracked! +' + RUSH_BONUS + 's', 'good', 1100); }
    else toast('The word was ' + g.answer.toUpperCase(), 'err', 1700);
    rush.words.push(g.answer);
    updateSub();
    setTimeout(() => { if (rush && rush.running) newGame('rush'); }, g.won ? 900 : 1500);
    return;
  }
  BN.gameplayStop();
  const st = g.mode === 'daily' ? save.dailyStats : save.freeStats[g.n];
  st.played++;
  if (g.won) { st.wins++; st.dist[g.guesses.length - 1]++; }
  if (g.mode === 'daily') {
    // a streak only continues on consecutive days
    if (g.won) { st.streak = save.lastDailyWin === g.day - 1 ? st.streak + 1 : 1; save.lastDailyWin = g.day; } else st.streak = 0;
    save.lastDailyPlayed = g.day;
  } else st.streak = g.won ? st.streak + 1 : 0;
  st.best = Math.max(st.best, st.streak);
  persist();
  setTimeout(() => showResult(), g.won ? 1100 : 700);
}

/* ---------- key (hint) ---------- */
function useKey() {
  if (!g || g.done || busy || g.keyPos != null) return;
  if (g.mode === 'rush' && (!rush || !rush.running)) return;
  const known = new Set();
  g.guesses.forEach((w) => grade(w, g.answer).forEach((r, i) => { if (r === 2) known.add(i); }));
  const open = []; for (let i = 0; i < g.n; i++) if (!known.has(i)) open.push(i);
  if (!open.length) { toast('Every slot is already locked'); return; }
  g.keyPos = open[Math.floor(Math.random() * open.length)];
  if (g.mode === 'rush') { rush.left = Math.max(1, rush.left - RUSH_KEY_COST); toast('-' + RUSH_KEY_COST + 's', 'err', 900); }
  sfx.keyUse();
  storeProgress(); paintCur(); updateSub();
}

/* ---------- header line ---------- */
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function updateSub() {
  const sub = $('subl');
  $('lenSeg').hidden = g.mode !== 'free';
  $('timer').hidden = g.mode !== 'rush';
  if (g.mode === 'daily') sub.innerHTML = 'Vault <b>#' + (g.day + 1) + '</b> · ' + (g.done ? (g.won ? 'cracked' : 'sealed') : 'try ' + Math.min(g.guesses.length + 1, g.rows) + ' of ' + g.rows);
  else if (g.mode === 'free') { const s = save.freeStats[g.n]; sub.innerHTML = '<b>' + g.n + ' letters</b> · streak ' + s.streak; }
  else sub.innerHTML = '<span class="big">' + (rush ? rush.score : 0) + '</span> cracked · <b>' + fmtTime(rush ? rush.left : RUSH_START) + '</b>';
  document.querySelectorAll('#lenSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === save.len));
  const kb = $('keyBtn');
  kb.disabled = g.done || g.keyPos != null || (g.mode === 'rush' && !(rush && rush.running));
  $('keyTxt').textContent = g.keyPos != null ? 'Used' : (g.mode === 'rush' ? 'Key -' + RUSH_KEY_COST + 's' : 'Key');
}

/* ---------- rush timer ---------- */
function startRush() {
  rush = { left: RUSH_START, score: 0, last: performance.now(), words: [], running: true, keys: 0 };
  newGame('rush');
  BN.gameplayStart();
  requestAnimationFrame(rushTick);
}
let lastShown = -1;
function rushTick(now) {
  if (!rush || !rush.running) return;
  const dt = Math.min(0.25, (now - rush.last) / 1000); rush.last = now;
  if (!BN.paused && !anyOverlay() && !document.hidden) rush.left -= dt;
  const bar = $('timerBar'), frac = Math.max(0, Math.min(1, rush.left / RUSH_START));
  bar.style.transform = 'scaleX(' + frac + ')';
  $('timer').classList.toggle('low', rush.left < 20);
  const sec = Math.ceil(rush.left);
  if (sec !== lastShown) { lastShown = sec; updateSub(); if (rush.left < 10 && rush.left > 0) sfx.t(900, 0.03, 'square', 0.05); }
  if (rush.left <= 0) return endRush();
  requestAnimationFrame(rushTick);
}
function endRush() {
  rush.running = false; BN.gameplayStop();
  g.done = true; busy = false; paintCur(); updateSub();
  save.rushRuns++;
  const prev = save.rushBest;
  save.rushBest = Math.max(prev, rush.score);
  persist();
  BN.score(rush.score, 'Rush codes', true);
  sfx.lose();
  showResult({ rushEnd: true, prev });
}

/* ---------- overlays ---------- */
function anyOverlay() { return !$('helpOv').hidden || !$('resOv').hidden; }
function tileHTML(word, res) { return word.split('').map((ch, i) => '<span class="t ' + CLS[res ? res[i] : 2] + '"><span>' + ch + '</span><i></i></span>').join(''); }
function statsHTML(items) { return items.map(([v, l]) => '<div><strong>' + v + '</strong><span>' + l + '</span></div>').join(''); }
function distHTML(st, mine) {
  const max = Math.max(1, ...st.dist);
  return st.dist.map((v, i) => '<div class="dr' + (mine === i + 1 ? ' me' : '') + '"><span>' + (i + 1) + '</span><b data-w="' + Math.max(8, Math.round(v / max * 100)) + '">' + v + '</b></div>').join('');
}
let countdownTimer = 0;
function showResult(o) {
  o = o || {};
  const ov = $('resOv'); clearInterval(countdownTimer);
  const main = $('resMain'), alt = $('resAlt');
  $('resNext').textContent = ''; $('resDist').innerHTML = ''; $('resWord').innerHTML = '';
  if (g.mode === 'rush') {
    const r = rush || { score: 0 };
    const fresh = o.rushEnd;
    $('resTag').innerHTML = '<span class="dot"></span>RUSH';
    $('resTitle').textContent = fresh ? (r.score > (o.prev || 0) ? 'New best!' : 'Time is up') : 'Rush';
    $('resText').textContent = fresh ? ('You cracked ' + r.score + (r.score === 1 ? ' code' : ' codes') + '.' + (g.answer && !g.won ? ' The last word was ' + g.answer.toUpperCase() + '.' : '')) : 'Crack as many five-letter codes as you can. You start with ' + RUSH_START + ' seconds, and each code you crack adds ' + RUSH_BONUS + ' more.';
    $('resStats').innerHTML = statsHTML([[fresh ? r.score : '–', 'This run'], [save.rushBest, 'Best'], [save.rushRuns, 'Runs'], [RUSH_BONUS + 's', 'Per code']]);
    main.innerHTML = (fresh ? 'Play again' : 'Start rush') + ' <span>→</span>';
    main.onclick = () => { hide(ov); startRush(); };
    alt.textContent = 'Daily vault'; alt.onclick = () => { hide(ov); setMode('daily'); };
  } else {
    const st = g.mode === 'daily' ? save.dailyStats : save.freeStats[g.n];
    if (g.done) {
      $('resTag').innerHTML = '<span class="dot"></span>' + (g.won ? 'VAULT OPEN' : 'VAULT SEALED');
      $('resTitle').textContent = g.won ? ['Genius!', 'Brilliant!', 'Sharp!', 'Nice work!', 'Cracked!', 'Phew!', 'Just made it!'][g.guesses.length - 1] : 'So close';
      $('resWord').innerHTML = tileHTML(g.answer, g.won ? null : new Array(g.n).fill(0));
      $('resText').textContent = g.won ? 'You cracked it in ' + g.guesses.length + (g.guesses.length === 1 ? ' try' : ' tries') + (g.keyPos != null ? ' with a key.' : '.') : 'The secret word was ' + g.answer.toUpperCase() + '.';
    } else {
      $('resTag').innerHTML = '<span class="dot"></span>STATISTICS';
      $('resTitle').textContent = g.mode === 'daily' ? 'Daily vault' : 'Free play · ' + g.n + ' letters';
      $('resText').textContent = '';
    }
    $('resStats').innerHTML = statsHTML([[st.played, 'Played'], [st.played ? Math.round(st.wins / st.played * 100) + '%' : '–', 'Won'], [st.streak, 'Streak'], [st.best, 'Best']]);
    $('resDist').innerHTML = distHTML(st, g.done && g.won ? g.guesses.length : 0);
    $('resDist').querySelectorAll('b').forEach((b) => { b.style.width = b.dataset.w + '%'; });
    if (g.mode === 'daily') {
      const tick = () => { const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); $('resNext').innerHTML = 'Next vault in <b>' + fmtClock((next - now) / 1000) + '</b>'; };
      tick(); countdownTimer = setInterval(tick, 1000);
      main.innerHTML = 'Free play <span>→</span>'; main.onclick = () => { hide(ov); setMode('free'); };
      alt.textContent = g.done ? 'Show board' : 'Back to the vault'; alt.onclick = () => hide(ov);
    } else {
      main.innerHTML = (g.done ? 'Next code' : 'Back to the game') + ' <span>→</span>';
      main.onclick = () => { hide(ov); if (g.done) newGame('free', { fresh: true }); };
      alt.textContent = g.done ? 'Show board' : 'Close'; alt.onclick = () => hide(ov);
    }
  }
  show(ov, main);
}
function fmtClock(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function show(ov, focusEl) { ov.hidden = false; BN.focus(focusEl); }
function hide(ov) { ov.hidden = true; clearInterval(countdownTimer); BN.focus(board); }

/* ---------- modes ---------- */
function setMode(m) {
  if (rush && rush.running && m !== 'rush') { rush.running = false; BN.gameplayStop(); }
  save.mode = m; persist();
  document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.m === m)));
  if (m === 'rush') { rush = null; newGame('rush'); g.done = true; updateSub(); showResult(); return; }
  newGame(m);
  if (m === 'daily' && g.done) setTimeout(() => showResult(), 250);
}

/* ---------- demo for previews (?autoplay=1) and cover art (?cover=1) ---------- */
function demo() {
  save.mute = true;
  g = { mode: 'free', answer: 'spark', n: 5, rows: 6, guesses: [], cur: '', done: false, won: false, keyPos: null };
  document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.m === 'daily')));
  buildBoard(); paintKeys(); updateSub();
  $('lenSeg').hidden = true;
  $('subl').innerHTML = 'Vault <b>#9</b> · try 1 of 6';
  const words = COVER ? ['crane', 'plush', 'shark', 'spa'] : ['house', 'brain', 'stamp', 'spark'];
  if (COVER) {
    words.slice(0, 3).forEach((w) => { g.guesses.push(w); });
    buildBoard(); paintKeys(); g.cur = 'spa'; paintCur();
    $('subl').innerHTML = 'Vault <b>#9</b> · try 4 of 6';
    return;
  }
  let wi = 0;
  const typeWord = () => {
    if (wi >= words.length) { setTimeout(() => { wi = 0; g.guesses = []; g.done = false; buildBoard(); paintKeys(); typeWord(); }, 2200); return; }
    const w = words[wi]; let ci = 0;
    const step = () => {
      if (ci < w.length) { g.cur += w[ci++]; paintCur(); setTimeout(step, 110); }
      else setTimeout(async () => {
        const r = g.guesses.length; g.guesses.push(w); g.cur = '';
        await paintRow(r, w, grade(w, g.answer), true); paintKeys();
        $('subl').innerHTML = 'Vault <b>#9</b> · try ' + Math.min(g.guesses.length + 1, 6) + ' of 6';
        if (w === g.answer) board.children[r].classList.add('won'); else paintCur();
        wi++; setTimeout(typeWord, 350);
      }, 200);
    };
    step();
  };
  setTimeout(typeWord, 300);
}

/* ---------- boot ---------- */
function applyMute() { document.body.classList.toggle('muted', save.mute || BN.muted); }
BN.ready(() => {
  loadSave();
  buildKeys();
  applyMute();
  window.addEventListener('resize', () => g && fit());
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (!$('helpOv').hidden) { $('helpClose').click(); } else if (!$('resOv').hidden) $('resAlt').click(); return; }
    if (anyOverlay()) {
      // Enter or Space presses the main button of an open window, unless a button already has focus
      if ((e.key === 'Enter' || e.key === ' ') && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) {
        e.preventDefault(); (!$('helpOv').hidden ? $('helpClose') : $('resMain')).click();
      }
      return;
    }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Enter' || k === 'Backspace' || /^[a-z]$/.test(k)) {
      e.preventDefault(); input(k);
      const b = k === 'Enter' || k === 'Backspace' ? document.querySelector('.k[data-k="' + k + '"]') : keyEls[k];
      if (b) { b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 90); }
    }
  });
  document.querySelectorAll('#modes button').forEach((b) => b.addEventListener('click', () => { if (save.mode !== b.dataset.m || b.dataset.m === 'rush') setMode(b.dataset.m); }));
  document.querySelectorAll('#lenSeg button').forEach((b) => b.addEventListener('click', () => {
    const n = +b.dataset.n; if (n === save.len) return;
    if (g.guesses.length && !g.done) toast('Code left open. Switch back any time.');
    if (save.free && save.free.n === save.len && !save.free.done) save['free' + save.len] = save.free;
    save.len = n;
    save.free = save['free' + n] && !save['free' + n].done ? save['free' + n] : null;
    newGame('free');
  }));
  $('keyBtn').onclick = useKey;
  $('helpBtn').onclick = () => show($('helpOv'), $('helpClose'));
  $('helpClose').onclick = () => { hide($('helpOv')); if (!save.seenHelp) { save.seenHelp = true; persist(); } };
  $('statsBtn').onclick = () => showResult();
  $('soundBtn').onclick = () => { save.mute = !save.mute; persist(); applyMute(); if (!save.mute) { BN.audio.ctx(); sfx.key(); } };
  BN.onMute(applyMute);
  if (AUTOPLAY || COVER) { demo(); BN.loaded(); return; }
  setMode(save.mode === 'rush' ? 'daily' : save.mode);
  if (!save.seenHelp) { $('resOv').hidden = true; show($('helpOv'), $('helpClose')); }
  BN.focus(board);
  BN.loaded();
});
})();
