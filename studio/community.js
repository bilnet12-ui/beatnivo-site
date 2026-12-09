'use strict';
// The Weekly Beat Challenge. One challenge a week for everyone; make a beat in the studio, send it
// in, listen to the others one at a time in a vertical feed and give them 1 to 5 stars. When the
// week ends the server works out the places and the points. Likes are only for showing you like a
// beat; they never decide anything.
//
// Everything that decides the contest happens on the server (server/schema.sql); this file only
// asks. Nothing here is shown until a server is set up (community-config.js) and answers, so the
// app never has community buttons that lead nowhere.
(function (MV) {
  const S = MV.S;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const CFG = window.BEATNIVO_SERVER || {};
  const NAV = [['challenge', 'trophy', 'Weekly Challenge'], ['leaderboard', 'podium', 'Leaderboard']];
  const MAX_SECONDS = 180;
  let sb = null;
  let session = null;
  let profile = null;
  let challenge = null;
  let ready = false;
  // 1.16: where the connection is: off (no server set up), connecting, online, offline
  let status = 'off';
  let retryTimer = 0;
  const configured = () => !!(CFG.url && CFG.anonKey && window.supabase && window.supabase.createClient);
  const repaint = () => { if (MV.startOpen && MV.startOpen() && MV.startScreen) MV.startScreen.render(); };
  if (configured()) status = 'connecting';

  // ---------- the server ----------
  const FRIENDLY = [
    [/not signed in|JWT|permission denied/i, 'Sign in first.'],
    [/own beat/i, 'You cannot rate your own beat.'],
    [/voting has closed/i, 'Voting has closed for this week.'],
    [/challenge is closed/i, 'This week\'s challenge has closed.'],
    [/artist name is taken/i, 'That artist name is taken. Try another one.'],
    [/artist_name_ok/i, 'Use 2 to 24 letters, numbers or spaces (no < or >).'],
    [/title_ok/i, 'Give the beat a title of 1 to 40 characters (no < or >).'],
    [/duration_ok/i, `A beat can be up to ${MAX_SECONDS / 60} minutes long.`],
    [/no such beat/i, 'That beat is not in the challenge any more.'],
    [/Failed to fetch|NetworkError|network/i, 'No connection to the Beatnivo server. Check the internet and try again.'],
  ];
  const friendly = (e) => { const m = String((e && (e.message || e.error_description || e.msg)) || e || ''); const f = FRIENDLY.find(([r]) => r.test(m)); return f ? f[1] : m || 'Something went wrong.'; };
  async function rpc(name, args) {
    const { data, error } = await sb.rpc(name, args || {});
    if (error) throw new Error(error.message || String(error));
    return data;
  }
  const rows = (d) => (Array.isArray(d) ? d : d ? [d] : []);
  const one = (d) => (Array.isArray(d) ? d[0] : d) || null;
  const publicUrl = (path) => sb.storage.from('beats').getPublicUrl(path).data.publicUrl;

  async function loadProfile() {
    profile = null;
    if (!session) return null;
    const { data } = await sb.from('profiles').select('id, artist_name, avatar_hue, total_points, wins, weeks_played').eq('id', session.user.id).maybeSingle();
    profile = data || null;
    return profile;
  }
  async function refreshChallenge() {
    const c = one(await rpc('tick'));
    challenge = c && c.id ? c : null;
    return challenge;
  }

  let initRun = 0;
  async function init() {
    if (!configured()) { status = 'off'; return; }
    clearTimeout(retryTimer);
    const run = ++initRun;
    const was = status;
    status = 'connecting';
    if (was !== 'connecting' && was !== 'off') repaint();
    try {
      if (!sb) {
        sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'mv:account' } });
        sb.auth.onAuthStateChange((_ev, s) => { session = s || null; if (!s) profile = null; });
      }
      session = (await sb.auth.getSession()).data.session || null;
      // a server that does not answer within 12 seconds counts as offline
      await Promise.race([refreshChallenge(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);
      if (session) await loadProfile();
      if (run !== initRun) return;
      ready = true;
      status = 'online';
    } catch (e) {
      if (run !== initRun) return;
      console.warn('community: the server did not answer', e);
      ready = false;
      status = 'offline';
      retryTimer = setTimeout(init, 60000); // try again in a minute
      repaint();
      return;
    }
    repaint();
    updateSubmitButton();
    if (session && profile) checkWin().catch(() => {});
  }

  // ---------- small pieces ----------
  function avatar(name, hue, size = 32) {
    const a = el('span', 'cm-av');
    a.style.setProperty('--hue', String(hue == null ? 210 : hue));
    a.style.width = a.style.height = size + 'px';
    a.style.fontSize = Math.round(size * 0.42) + 'px';
    a.textContent = String(name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    a.setAttribute('aria-hidden', 'true');
    return a;
  }
  const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function left(ends) {
    const ms = new Date(ends) - Date.now();
    if (ms <= 0) return 'Closing…';
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, sec = Math.floor(ms / 1000) % 60;
    const two = (n) => String(n).padStart(2, '0');
    return d ? `${d}d ${two(h)}h ${two(m)}m ${two(sec)}s` : h ? `${h}h ${two(m)}m ${two(sec)}s` : `${m}m ${two(sec)}s`;
  }
  // a countdown that ticks while it is on the screen
  function countdown(ends, onEnd) {
    const e = el('span', 'cm-count num', left(ends));
    const t = setInterval(() => {
      if (!e.isConnected) { clearInterval(t); return; }
      e.textContent = left(ends);
      if (new Date(ends) <= Date.now()) { clearInterval(t); if (onEnd) setTimeout(onEnd, 1500); }
    }, 1000);
    return e;
  }
  const when = (d) => new Date(d).toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const medal = (place) => (place === 1 ? 'gold' : place === 2 ? 'silver' : place === 3 ? 'bronze' : '');
  function stars(n) { const s = el('span', 'cm-stars-ro'); s.textContent = '★'.repeat(Math.round(n || 0)) + '☆'.repeat(5 - Math.round(n || 0)); return s; }
  function btn(cls, icon, label, fn, title) {
    const b = el('button', 'btn ' + cls);
    b.innerHTML = (icon ? MV.icon(icon, 16) : '') + '<span></span>';
    b.lastChild.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', fn);
    return b;
  }

  // ---------- signing in: a username and a password ----------
  // Supabase needs an e-mail address for every account. The username becomes an address that is
  // never written to (username@users.beatnivo.com): no mail is sent, the username is all you need.
  const USER_DOMAIN = 'users.beatnivo.com';
  const userEmail = (u) => `${u}@${USER_DOMAIN}`;
  const usernameOf = (email) => String(email || '').replace('@' + USER_DOMAIN, '');
  MV.communityUsername = () => (session ? usernameOf(session.user.email) : '');
  function signIn(then, startMode) {
    const body = MV.dialog('Sign in to Beatnivo', 440);
    body.classList.add('cm-sign');
    const say = el('p', 'dlg-text');
    const inp = el('input', 'inp');
    const pw = el('input', 'inp cm-pw');
    const pw2 = el('input', 'inp cm-pw2');
    const note = el('p', 'dlg-text cm-note');
    const go = el('button', 'btn primary');
    const swap = el('button', 'btn cm-swap');
    const row = el('div', 'dlg-buttons');
    row.append(swap, go);
    body.append(say, inp, pw, pw2, note, row);
    let mode = startMode === 'create' ? 'create' : 'signin';
    const busy = (b, t) => { go.disabled = b; swap.disabled = b; if (t) go.textContent = t; };
    const userOk = (u) => /^[a-z0-9][a-z0-9_.-]{2,19}$/.test(u);
    function stepAccount() {
      const create = mode === 'create';
      const h = body.closest('.dlg') && body.closest('.dlg').querySelector('.dlg-head h3');
      if (h) h.textContent = create ? 'Create a Beatnivo account' : 'Sign in to Beatnivo';
      say.textContent = create ? 'Pick a username and a password. No e-mail needed.' : 'Sign in with your username and password.';
      inp.hidden = false; pw.hidden = false; pw2.hidden = !create;
      inp.type = 'text'; inp.placeholder = 'Username'; inp.autocomplete = 'username'; inp.maxLength = 20; inp.removeAttribute('inputmode');
      inp.setAttribute('aria-label', 'Username');
      pw.type = 'password'; pw.placeholder = 'Password'; pw.autocomplete = create ? 'new-password' : 'current-password'; pw.maxLength = 72; pw.value = '';
      pw.setAttribute('aria-label', 'Password');
      pw2.type = 'password'; pw2.placeholder = 'Password again'; pw2.autocomplete = 'new-password'; pw2.maxLength = 72; pw2.value = '';
      pw2.setAttribute('aria-label', 'Password again');
      note.textContent = create
        ? 'Username: 3 to 20 letters, digits, _ . or -. Password: at least 8 characters. Write it down: without an e-mail it cannot be reset.'
        : 'Only your artist name is ever shown to others.';
      go.textContent = create ? 'Create account' : 'Sign in';
      swap.textContent = create ? 'I have an account' : 'Create account';
      swap.onclick = () => { mode = create ? 'signin' : 'create'; stepAccount(); };
      go.onclick = async () => {
        const u = inp.value.trim().toLowerCase();
        const p = pw.value;
        if (!userOk(u)) { note.textContent = 'The username is 3 to 20 letters (a-z), digits, _ . or -, starting with a letter or digit.'; inp.focus(); return; }
        if (p.length < 8) { note.textContent = 'The password needs at least 8 characters.'; pw.focus(); return; }
        if (create && p !== pw2.value) { note.textContent = 'The two passwords are not the same.'; pw2.focus(); return; }
        busy(true, create ? 'Creating…' : 'Signing in…');
        const res = create
          ? await sb.auth.signUp({ email: userEmail(u), password: p })
          : await sb.auth.signInWithPassword({ email: userEmail(u), password: p });
        busy(false);
        const err = res.error;
        if (err || !res.data || !res.data.session) {
          const m = err ? String(err.message || '') : '';
          if (create && /already|registered|exists/i.test(m)) note.textContent = 'That username is taken. Try another one.';
          else if (!create && /invalid login|credentials/i.test(m)) note.textContent = 'Wrong username or password.';
          else if (/rate|too many|security purposes/i.test(m)) note.textContent = 'Too many tries. Wait a minute and try again.';
          else if (/weak|password/i.test(m) && create) note.textContent = 'Choose a stronger password (longer, with letters and digits).';
          else note.textContent = err ? friendly(err) : 'Could not sign in. Try again.';
          go.textContent = create ? 'Create account' : 'Sign in';
          return;
        }
        pw.value = ''; pw2.value = '';
        session = res.data.session;
        await loadProfile();
        if (profile) done(); else stepName();
      };
      setTimeout(() => (inp.value ? pw : inp).focus(), 30);
    }
    function stepName() {
      pw.hidden = true; pw2.hidden = true; swap.hidden = true;
      say.textContent = 'Choose your artist name. It is shown with your beats and on the leaderboard.';
      inp.type = 'text'; inp.value = (MV.artist && MV.artist.name) || ''; inp.placeholder = 'Artist name'; inp.maxLength = 24; inp.removeAttribute('inputmode'); inp.autocomplete = 'nickname';
      inp.setAttribute('aria-label', 'Artist name');
      note.textContent = 'Use any name you like, not your real name. 2 to 24 characters. You can change it later.';
      go.textContent = 'Continue';
      go.onclick = async () => {
        busy(true, 'Saving…');
        try { await rpc('create_profile', { p_artist_name: inp.value }); await loadProfile(); busy(false); done(); } catch (e) { busy(false, 'Continue'); note.textContent = friendly(e); }
      };
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
    }
    function done() {
      MV.closeDialog();
      MV.toast(`Signed in as ${profile.artist_name}`, 2500);
      if (MV.startOpen && MV.startOpen()) MV.startScreen.render();
      updateSubmitButton();
      if (then) then();
    }
    for (const f of [inp, pw, pw2]) f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } e.stopPropagation(); });
    stepAccount();
  }
  const needAccount = (then) => { if (session && profile) { then(); return; } if (session && !profile) { signIn(then); return; } signIn(then); };

  // ---------- the challenge page ----------
  // ---------- 1.16: the server's state, and the demo beats ----------
  function statusCard(ctx, small) {
    const box = el('section', 'cm-status ' + status + (small ? ' small' : ''));
    const dot = el('i', 'cm-sdot');
    const tx = el('div', 'cm-stx');
    if (status === 'connecting') {
      tx.append(el('b', null, 'Connecting…'), el('span', null, 'Getting this week\'s challenge from the Beatnivo server.'));
    } else {
      tx.append(el('b', null, 'Offline'), el('span', null, 'The Beatnivo server could not be reached. Check your internet connection. The studio works as usual.'));
    }
    box.append(dot, tx);
    if (status !== 'connecting') box.append(btn('', 'rotate', 'Try again', () => { init().then(() => ctx && ctx.rerender && ctx.rerender()); }));
    return box;
  }
  // demo beats: examples made by Beatnivo, played from the app itself. They are not on the server,
  // so they can never get votes, places or points.
  const DEMOS = [
    { id: 'd1', title: 'After Hours', artist: 'Nova', style: 'Lo-fi hip-hop', bpm: 84, hue: 265, file: 'demo/after-hours.mp3' },
    { id: 'd2', title: 'Blue Horizon', artist: 'Echo', style: 'Deep house', bpm: 122, hue: 205, file: 'demo/blue-horizon.mp3' },
    { id: 'd3', title: 'Night Drive', artist: 'Kairo', style: 'Synthwave', bpm: 100, hue: 320, file: 'demo/night-drive.mp3' },
    { id: 'd4', title: 'Warehouse 9', artist: 'Rift', style: 'Techno', bpm: 132, hue: 15, file: 'demo/warehouse-9.mp3' },
    { id: 'd5', title: 'Gold Chains', artist: 'Luma', style: 'Trap', bpm: 140, hue: 45, file: 'demo/gold-chains.mp3' },
    { id: 'd6', title: 'Sunday Pop', artist: 'Sol', style: 'Pop', bpm: 110, hue: 150, file: 'demo/sunday-pop.mp3' },
  ];
  function demoSection(ctx, title) {
    const sec = ctx.section(title || 'Featured demo beats', 'Example beats by Beatnivo\'s demo artists, to show what a challenge sounds like. They are not in the contest: no votes, places or points.');
    const grid = el('div', 'cm-demos');
    for (const d of DEMOS) {
      const card = el('div', 'cm-demo');
      const play = el('button', 'cm-pod-play');
      play.innerHTML = MV.icon('play', 16);
      play.title = 'Listen';
      play.setAttribute('aria-label', 'Listen to ' + d.title + ' by ' + d.artist);
      play.addEventListener('click', () => quickPlay('demo:' + d.id, play, d.file));
      const tx = el('div', 'cm-demo-tx');
      const who = el('span', 'cm-demo-who');
      who.append(document.createTextNode(d.artist), el('span', 'cm-demo-tag', 'Demo artist'));
      tx.append(el('b', null, d.title), who, el('span', 'cm-demo-meta', `${d.style} · ${d.bpm} BPM`));
      card.append(avatar(d.artist, d.hue, 38), tx, play);
      grid.append(card);
    }
    sec.append(grid);
    return sec;
  }
  MV.communityDemo = { DEMOS, stop: () => { if (quick && String(quick.path).startsWith('demo:')) { quick.a.pause(); quick.b.innerHTML = MV.icon('play', 16); quick.b.closest('.cm-demo')?.classList.remove('playing'); quick = null; } } };
  // the challenge on Home: this week's theme and the time left, or the server's state
  function homeCard(ctx) {
    const box = el('section', 'st-sec cm-home');
    const head = el('div', 'cm-home-head');
    const k = el('span', 'cm-kicker');
    if (status === 'online' && challenge) { const live = el('span', 'cm-live'); live.append(el('i'), document.createTextNode('LIVE')); k.append(live); }
    k.append(el('span', null, 'Weekly Beat Challenge'));
    head.append(k);
    box.append(head);
    if (status === 'online' && challenge) {
      const c = challenge;
      const row = el('div', 'cm-home-row');
      const tx = el('div', 'cm-home-tx');
      const h = el('b', 'cm-home-title');
      h.append(el('span', 'cm-emoji', c.emoji || ''), document.createTextNode(' ' + c.title));
      const ends = el('span', 'cm-home-ends');
      ends.append('Ends in ', countdown(c.ends_at, () => ctx.rerender()));
      tx.append(h, el('span', 'cm-home-desc', c.description), ends);
      const acts = el('div', 'cm-home-acts');
      acts.append(btn('primary', 'trophy', 'Open the challenge', () => ctx.go('challenge')), btn('', 'plus', 'Create your beat', () => createBeat(ctx)));
      row.append(tx, acts);
      box.append(row);
    } else if (status === 'online') {
      box.append(el('p', 'cm-home-desc', 'There is no challenge open right now. A new one starts on Monday.'));
    } else {
      box.append(statusCard(ctx, true));
    }
    return box;
  }

  async function pageChallenge(main, ctx) {
    const wrap = el('div', 'cm-page');
    main.append(wrap);
    if (!ready) {
      wrap.append(statusCard(ctx));
      wrap.append(demoSection(ctx, 'Listen while you wait: demo beats'));
      return;
    }
    wrap.append(el('div', 'cm-loading', 'Loading this week\'s challenge…'));
    let c, feed = [], last = [];
    try {
      c = await refreshChallenge();
      if (c) feed = rows(await rpc('beat_feed', { p_challenge: c.id }));
      last = rows(await rpc('week_results', {}));
    } catch (e) {
      status = 'offline'; ready = false;
      wrap.replaceChildren(statusCard(ctx), demoSection(ctx, 'Listen while you wait: demo beats'));
      return;
    }
    wrap.replaceChildren();
    if (!c) { wrap.append(el('p', 'cm-empty', 'There is no challenge open right now. A new one starts on Monday.')); return; }
    const mine = feed.find((f) => f.mine);
    // this week
    const hero = el('section', 'cm-hero');
    const live = el('span', 'cm-live');
    live.append(el('i'), document.createTextNode('LIVE'));
    const kicker = el('div', 'cm-kicker');
    kicker.append(live, el('span', null, 'Weekly Beat Challenge'));
    const h = el('h1', 'cm-title');
    h.append(el('span', 'cm-emoji', c.emoji || ''), document.createTextNode(' ' + c.title));
    const meta = el('div', 'cm-meta');
    const endsBox = el('span', 'cm-ends');
    endsBox.append('Ends in ', countdown(c.ends_at, () => ctx.rerender()));
    endsBox.title = 'Closes ' + new Date(c.ends_at).toLocaleString();
    meta.append(endsBox, el('span', 'cm-dot', '·'), el('span', null, feed.length === 1 ? '1 beat' : `${feed.length} beats`));
    const acts = el('div', 'cm-acts');
    acts.append(btn('primary big', 'plus', 'Create your beat', () => createBeat(ctx), 'A new song for this challenge. Send it from the studio when it is ready.'));
    const fb = btn('big', 'play', feed.length ? 'Open the beat feed' : 'Beat feed (empty)', () => openFeed(c, feed), 'Listen to the beats one at a time and rate them');
    fb.disabled = !feed.length;
    acts.append(fb);
    hero.append(kicker, h, el('p', 'cm-desc', c.description), meta, acts);
    wrap.append(hero);
    // you
    const you = el('section', 'cm-you');
    if (!session || !profile) {
      you.append(el('span', null, 'Sign in to send a beat and rate the others. You can listen without an account.'));
      you.append(btn('', 'user', 'Sign in', () => signIn(() => ctx.rerender())));
    } else if (mine) {
      const t = el('div', 'cm-you-tx');
      t.append(el('b', null, 'Your beat: '), document.createTextNode(`${mine.title} (${mmss(mine.duration_s)})`));
      you.append(t, btn('', 'play', 'Listen', () => openFeed(c, feed, feed.indexOf(mine))));
      you.append(btn('', 'x', 'Take it out', async () => {
        try { await rpc('withdraw_beat', { p_challenge: c.id }); await sb.storage.from('beats').remove([mine.audio_path]); MV.toast('Your beat is out of the challenge.', 2500); ctx.rerender(); } catch (e) { MV.toast(friendly(e), 4000); }
      }, 'Take your beat out of this week\'s challenge'));
    } else {
      you.append(el('span', null, `Signed in as ${profile.artist_name}. You have not sent a beat this week.`));
    }
    wrap.append(you);
    // how it works: four short lines
    const how = el('ol', 'cm-how');
    for (const t of ['Make a beat on the theme in the studio.', `Send it in before ${when(c.ends_at)} (up to ${MAX_SECONDS / 60} minutes, one beat each).`, 'Listen to the others and give each 1 to 5 stars. Ratings are secret until the end.', 'The best average wins: 500, 300 and 200 points for the top three, 25 for everyone else who took part.']) how.append(el('li', null, t));
    wrap.append(how);
    // last week
    if (last.length) {
      const sec = ctx.section(`Last week: ${last[0].emoji || ''} ${last[0].title}`, `${last.length} ${last.length === 1 ? 'beat' : 'beats'}. The top three:`, ctx.linkBtn('Leaderboard', () => ctx.go('leaderboard')));
      const pod = el('div', 'cm-podium');
      for (const r of last.filter((x) => x.place <= 3 && x.votes > 0).slice(0, 3)) pod.append(podiumCard(r));
      if (!pod.children.length) pod.append(el('p', 'cm-empty', 'No beat got any votes last week.'));
      sec.append(pod);
      wrap.append(sec);
    }
    // a young community: the demo beats show what a challenge sounds like
    if (feed.length < 6) wrap.append(demoSection(ctx));
  }
  function podiumCard(r) {
    const card = el('div', 'cm-pod ' + medal(r.place));
    const top = el('div', 'cm-pod-top');
    top.append(el('span', 'cm-medal', String(r.place)), avatar(r.artist_name, r.avatar_hue, 34));
    const tx = el('div', 'cm-pod-tx');
    tx.append(el('b', null, r.beat_title), el('span', null, r.artist_name));
    const sc = el('div', 'cm-pod-sc');
    sc.append(stars(r.avg_stars), el('span', 'num', `${Number(r.avg_stars).toFixed(2)} · ${r.votes} ${r.votes === 1 ? 'vote' : 'votes'}`));
    const play = el('button', 'cm-pod-play');
    play.innerHTML = MV.icon('play', 16);
    play.title = 'Listen';
    play.setAttribute('aria-label', 'Listen to ' + r.beat_title);
    play.addEventListener('click', () => quickPlay(r.audio_path, play));
    card.append(top, tx, sc, play);
    if (r.me) card.classList.add('me');
    return card;
  }
  // one beat outside the feed (podium, history): one at a time
  let quick = null;
  function quickPlay(path, button, url) {
    if (quick) { quick.a.pause(); quick.b.innerHTML = MV.icon('play', 16); quick.b.closest('.cm-demo')?.classList.remove('playing'); const same = quick.path === path; quick = null; if (same) return; }
    const a = new Audio(url || publicUrl(path));
    button.closest('.cm-demo')?.classList.add('playing');
    a.play().catch(() => MV.toast('That beat could not be played.', 2500));
    button.innerHTML = MV.icon('pause', 16);
    a.onended = () => { button.innerHTML = MV.icon('play', 16); button.closest('.cm-demo')?.classList.remove('playing'); quick = null; };
    quick = { a, b: button, path };
  }

  // ---------- making and sending your beat ----------
  async function createBeat(ctx) {
    const c = challenge;
    if (!c) return;
    const make = async () => {
      if (!(await MV.confirmDiscard())) return false;
      await MV.loadProject(JSON.parse(JSON.stringify(MV.starterProject())), { dirty: false });
      MV.change(() => { S.P.name = `${c.title} beat`; S.P.challenge = { id: Number(c.id), title: c.title }; }, false);
      MV.setView('song');
      updateSubmitButton();
      setTimeout(() => MV.toast(`Make your beat for “${c.title}”. When it is ready, press Send to challenge at the top.`, 6000), 400);
      return true;
    };
    if (ctx) ctx.leaveTo(make); else { const okk = await make(); if (okk && MV.startOpen()) MV.startScreen.hide(); }
  }
  // the top bar button: only in a song made for the challenge that is open now
  function updateSubmitButton() {
    let b = document.getElementById('challengeBtn');
    const show = ready && challenge && S.P && S.P.challenge && Number(S.P.challenge.id) === Number(challenge.id) && new Date(challenge.ends_at) > Date.now();
    if (!show) { if (b) b.hidden = true; return; }
    if (!b) {
      b = el('button', 'btn challenge-btn');
      b.id = 'challengeBtn';
      b.innerHTML = MV.icon('trophy', 16) + '<span class="bt-t">Send to challenge</span>';
      b.title = 'Send this beat to the Weekly Beat Challenge';
      b.addEventListener('click', () => needAccount(openSubmit));
      const ex = document.getElementById('exportBtn');
      if (ex) ex.before(b); else document.body.append(b);
    }
    b.hidden = false;
  }
  MV.on && MV.on('project', updateSubmitButton);

  function songSeconds(P) {
    const r = MV.exportRange(P, P.loop && P.loop.on ? 'loop' : 'song');
    return { r, secs: ((r.to - r.from) * 60) / (P.bpm || 120) / 4 };
  }
  async function openSubmit() {
    const c = challenge;
    if (!c || !S.P) return;
    const { secs } = songSeconds(S.P);
    const body = MV.dialog(`Send to “${c.title}”`, 480);
    body.classList.add('cm-submit');
    if (secs <= 0.5) { body.append(el('p', 'dlg-text', 'There is nothing to send yet: the song is empty.')); return; }
    if (secs > MAX_SECONDS) {
      body.append(el('p', 'dlg-text', `The song is ${mmss(secs)} long; a challenge beat can be up to ${mmss(MAX_SECONDS)}. Turn on the loop over the part you want to send (it sends the loop), or make the song shorter.`));
      return;
    }
    const usingLoop = S.P.loop && S.P.loop.on;
    const title = el('input', 'inp');
    title.maxLength = 40;
    title.value = String(S.P.name || '').slice(0, 40);
    title.setAttribute('aria-label', 'Title of the beat');
    const lab = el('label', 'cm-lab', 'Title');
    lab.append(title);
    const info = el('p', 'dlg-text', `${usingLoop ? 'The loop' : 'The whole song'}: ${mmss(secs)}. Listen to it before you send it.`);
    const player = el('div', 'cm-preview');
    const note = el('p', 'dlg-text cm-note', 'You can send one beat a week. Sending again replaces it, and its ratings start over.');
    const row = el('div', 'dlg-buttons');
    const make = el('button', 'btn', 'Make the preview');
    const send = el('button', 'btn primary', 'Send');
    send.disabled = true;
    row.append(make, send);
    // 1.16: only music you may share. Beatnivo's own sounds and packs are free to use; other
    // people's songs, vocals or samples you have no permission for are not.
    const rights = el('label', 'cm-rights');
    const rbox = el('input');
    rbox.type = 'checkbox';
    rights.append(rbox, el('span', null, 'I made this beat and I may share every sound in it (Beatnivo\'s own sounds are fine; other people\'s songs or vocals are not). No real names or personal details in the title.'));
    body.append(lab, info, player, rights, note, row);
    title.addEventListener('keydown', (e) => e.stopPropagation());
    const canSend = () => { send.disabled = !(bytes && rbox.checked); };
    rbox.addEventListener('change', canSend);
    let bytes = null;
    make.addEventListener('click', async () => {
      make.disabled = true;
      const bar = el('div', 'cm-bar');
      const fill = el('i');
      bar.append(fill);
      player.replaceChildren(bar);
      try {
        await MV.preloadProject(S.P);
        const range = usingLoop ? MV.exportRange(S.P, 'loop') : undefined;
        const buf = await MV.renderSong(S.P, (p) => { fill.style.width = (p * 60) + '%'; }, range);
        bytes = await MV.encodeMp3(buf, 128, (p) => { fill.style.width = (60 + p * 40) + '%'; });
        const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
        const a = el('audio');
        a.controls = true;
        a.src = url;
        player.replaceChildren(a);
        canSend();
        make.textContent = 'Make it again';
      } catch (e) {
        player.replaceChildren(el('p', 'cm-note', 'The preview could not be made: ' + e.message));
      }
      make.disabled = false;
    });
    send.addEventListener('click', async () => {
      if (!bytes || !rbox.checked) return;
      if (bytes.length > 8 * 1024 * 1024) { note.textContent = 'The file is too big (over 8 MB). Make the beat shorter.'; return; }
      send.disabled = true;
      send.textContent = 'Sending…';
      try {
        const me = session.user.id;
        const path = `${me}/${c.id}-${Date.now().toString(36)}.mp3`;
        const up = await sb.storage.from('beats').upload(path, new Blob([bytes], { type: 'audio/mpeg' }), { contentType: 'audio/mpeg', upsert: false });
        if (up.error) throw up.error;
        const before = rows(await rpc('beat_feed', { p_challenge: c.id })).find((f) => f.mine);
        try {
          await rpc('submit_beat', { p_challenge: c.id, p_title: title.value.trim() || 'Untitled beat', p_audio_path: path, p_duration: Math.round(secs * 100) / 100 });
        } catch (e) { await sb.storage.from('beats').remove([path]); throw e; }
        if (before && before.audio_path !== path) await sb.storage.from('beats').remove([before.audio_path]);
        body.replaceChildren(el('p', 'dlg-text cm-sent', before ? 'Your new beat replaced the old one. 🎉' : 'Your beat is in the challenge! 🎉'), el('p', 'dlg-text', 'Now listen to the others and rate them. The results come when the week ends.'));
        const r2 = el('div', 'dlg-buttons');
        r2.append(btn('primary', 'play', 'Open the beat feed', async () => { MV.closeDialog(); const f = rows(await rpc('beat_feed', { p_challenge: c.id })); openFeed(c, f); }));
        body.append(r2);
      } catch (e) {
        send.disabled = false;
        send.textContent = 'Send';
        note.textContent = friendly(e);
      }
    });
  }

  // ---------- the beat feed: one beat per screen ----------
  let feedState = null;
  function openFeed(c, list, start = 0) {
    if (feedState) closeFeed();
    if (S.player && S.player.playing && MV.togglePlay) MV.togglePlay();
    const items = list.slice();
    const root = el('div', 'cm-feed');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Beat feed');
    const top = el('div', 'cm-feed-top');
    const ttl = el('div', 'cm-feed-ttl');
    ttl.append(el('b', null, `${c.emoji || ''} ${c.title}`), el('span', 'num cm-feed-n', ''));
    const close = el('button', 'cm-feed-x');
    close.innerHTML = MV.icon('x', 20);
    close.title = 'Close (Esc)';
    close.setAttribute('aria-label', 'Close the beat feed');
    close.addEventListener('click', closeFeed);
    top.append(ttl, close);
    const track = el('div', 'cm-feed-track');
    root.append(top, track);
    const closed = c.status === 'closed' || new Date(c.ends_at) <= Date.now();
    if (!items.length) {
      const e = el('div', 'cm-slide empty');
      e.append(el('p', null, 'No beats yet. Be the first!'));
      track.append(e);
    }
    items.forEach((it, i) => track.append(slide(it, i, items.length, c, closed)));
    document.body.append(root);
    document.body.classList.add('cm-feed-open');
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    an.smoothingTimeConstant = 0.78;
    an.connect(ctx.destination);
    feedState = { root, track, items, ctx, an, cur: -1, src: null, buf: new Map(), playing: false, offset: 0, startedAt: 0, raf: 0, c, closed };
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting && e.intersectionRatio > 0.6) go(Number(e.target.dataset.i));
    }, { root: track, threshold: [0.6] });
    track.querySelectorAll('.cm-slide[data-i]').forEach((s) => io.observe(s));
    feedState.io = io;
    root.addEventListener('keydown', onKey);
    window.addEventListener('keydown', onKey, true);
    if (items.length) {
      requestAnimationFrame(() => { track.children[start] && track.children[start].scrollIntoView({ block: 'start' }); go(start); });
    }
    draw();
  }
  function slide(it, i, n, c, closed) {
    const s = el('section', 'cm-slide');
    s.dataset.i = String(i);
    const vis = el('canvas', 'cm-vis');
    vis.width = 640; vis.height = 220;
    const who = el('div', 'cm-who');
    who.append(avatar(it.artist_name, it.avatar_hue, 38));
    const wtx = el('div');
    wtx.append(el('b', 'cm-beat', it.title), el('span', 'cm-artist', '@' + it.artist_name));
    who.append(wtx);
    const time = el('div', 'cm-time num');
    const prog = el('div', 'cm-prog');
    prog.append(el('i'));
    time.append(el('span', 'cm-t0', '0:00'), el('span', null, ' / ' + mmss(it.duration_s)));
    const rate = el('div', 'cm-rate');
    if (closed) {
      if (it.place) rate.append(el('span', 'cm-place ' + medal(it.place), it.place <= 3 ? ['', '1st', '2nd', '3rd'][it.place] : '#' + it.place));
      if (it.votes != null) { rate.append(stars(it.avg_stars)); rate.append(el('span', 'num cm-avg', it.votes ? `${Number(it.avg_stars).toFixed(2)} · ${it.votes} ${Number(it.votes) === 1 ? 'vote' : 'votes'}` : 'No votes')); }
    } else if (it.mine) {
      rate.append(el('span', 'cm-rate-h', 'Your beat'), el('span', 'cm-rate-s', 'You cannot rate your own beat.'));
    } else {
      rate.append(el('span', 'cm-rate-h', it.my_stars ? 'Your rating' : 'Rate this beat'));
      const row = el('div', 'cm-star-row');
      row.setAttribute('role', 'radiogroup');
      row.setAttribute('aria-label', 'Rating, 1 to 5 stars');
      for (let k = 1; k <= 5; k++) {
        const b = el('button', 'cm-star' + (it.my_stars >= k ? ' on' : ''), '★');
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(it.my_stars === k));
        b.setAttribute('aria-label', k + (k === 1 ? ' star' : ' stars'));
        b.addEventListener('click', (e) => { e.stopPropagation(); rateIt(it, k, s); });
        row.append(b);
      }
      rate.append(row, el('span', 'cm-rate-s', it.my_stars ? `You can change it until ${when(c.ends_at)}.` : 'Tap a star to vote. Votes are secret until the week ends.'));
    }
    const side = el('div', 'cm-side');
    const like = el('button', 'cm-like' + (it.liked ? ' on' : ''));
    like.innerHTML = MV.icon('heart', 22) + `<span class="num">${it.likes || 0}</span>`;
    like.title = it.mine ? 'Likes on your beat' : 'Like (shows you like it, does not change the result)';
    like.disabled = !!it.mine;
    like.addEventListener('click', (e) => { e.stopPropagation(); likeIt(it, like); });
    side.append(like);
    if (!it.mine) {
      const rep = el('button', 'cm-report');
      rep.innerHTML = MV.icon('flag', 18);
      rep.title = 'Report this beat';
      rep.setAttribute('aria-label', 'Report this beat');
      rep.addEventListener('click', (e) => { e.stopPropagation(); reportIt(it, rep); });
      side.append(rep);
    }
    const hint = el('div', 'cm-hint', i < n - 1 ? 'Next beat ↓' : 'That was the last beat');
    const stage = el('div', 'cm-stage');
    const pp = el('div', 'cm-pp');
    pp.innerHTML = MV.icon('play', 34);
    stage.append(vis, pp);
    s.append(stage, who, time, prog, rate, side, hint);
    stage.addEventListener('click', () => togglePause());
    return s;
  }
  async function load(it) {
    const st = feedState;
    if (st.buf.has(it.id)) return st.buf.get(it.id);
    const p = fetch(publicUrl(it.audio_path)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then((ab) => st.ctx.decodeAudioData(ab));
    st.buf.set(it.id, p);
    p.catch(() => st.buf.delete(it.id));
    // keep the memory small: only the beats around the one playing
    if (st.buf.size > 4) for (const k of [...st.buf.keys()].slice(0, st.buf.size - 4)) st.buf.delete(k);
    return p;
  }
  function stopSrc() {
    const st = feedState;
    if (st.src) { try { st.src.onended = null; st.src.stop(); } catch (e) { /* stopped */ } st.src.disconnect(); st.src = null; }
  }
  async function go(i) {
    const st = feedState;
    if (!st || i === st.cur || i < 0 || i >= st.items.length) return;
    st.cur = i;
    st.root.querySelector('.cm-feed-n').textContent = `${i + 1} / ${st.items.length}`;
    st.track.querySelectorAll('.cm-slide').forEach((s) => s.classList.toggle('cur', Number(s.dataset.i) === i));
    stopSrc();
    st.offset = 0;
    st.playing = false;
    const it = st.items[i];
    const sl = st.track.querySelector(`.cm-slide[data-i="${i}"]`);
    sl.classList.add('loading');
    try {
      const buf = await load(it);
      if (!feedState || feedState.cur !== i) return;
      sl.classList.remove('loading');
      play(buf, 0);
      if (st.items[i + 1]) load(st.items[i + 1]).catch(() => {}); // the next one is ready when you get there
    } catch (e) {
      sl.classList.remove('loading');
      sl.classList.add('broken');
      MV.toast('This beat could not be loaded.', 2500);
    }
  }
  function play(buf, at) {
    const st = feedState;
    stopSrc();
    if (st.ctx.state === 'suspended') st.ctx.resume();
    const src = st.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(st.an);
    src.start(0, at);
    src.onended = () => { if (feedState && feedState.src === src) { st.playing = false; st.offset = 0; st.src = null; markPause(); } };
    st.src = src;
    st.startedAt = st.ctx.currentTime - at;
    st.playing = true;
    st.curBuf = buf;
    markPause();
  }
  function togglePause() {
    const st = feedState;
    if (!st || !st.curBuf) return;
    if (st.playing) { st.offset = st.ctx.currentTime - st.startedAt; stopSrc(); st.playing = false; markPause(); } else play(st.curBuf, st.offset >= st.curBuf.duration - 0.05 ? 0 : st.offset);
  }
  function markPause() {
    const st = feedState;
    const sl = st && st.track.querySelector('.cm-slide.cur');
    if (sl) sl.classList.toggle('paused', !st.playing);
  }
  function draw() {
    const st = feedState;
    if (!st) return;
    st.raf = requestAnimationFrame(draw);
    const sl = st.track.querySelector('.cm-slide.cur');
    if (!sl) return;
    const cv = sl.querySelector('.cm-vis');
    const g = cv.getContext('2d');
    const data = new Uint8Array(st.an.frequencyBinCount);
    st.an.getByteFrequencyData(data);
    g.clearRect(0, 0, cv.width, cv.height);
    const n = 48;
    const w = cv.width / n;
    const grad = g.createLinearGradient(0, 0, 0, cv.height);
    grad.addColorStop(0, '#c8ecff');
    grad.addColorStop(0.55, '#3d9bff');
    grad.addColorStop(1, '#1450ff');
    g.fillStyle = grad;
    for (let k = 0; k < n; k++) {
      const v = data[Math.min(data.length - 1, Math.floor(Math.pow(k / n, 1.6) * data.length * 0.7))] / 255;
      const h = Math.max(6, v * cv.height * 0.92);
      const x = k * w + w * 0.2;
      const r = Math.min((w * 0.6) / 2, 6);
      g.beginPath();
      g.roundRect(x, (cv.height - h) / 2, w * 0.6, h, r);
      g.fill();
    }
    if (st.curBuf) {
      const t = st.playing ? st.ctx.currentTime - st.startedAt : st.offset;
      sl.querySelector('.cm-t0').textContent = mmss(Math.min(t, st.curBuf.duration));
      sl.querySelector('.cm-prog i').style.width = Math.min(100, (t / st.curBuf.duration) * 100) + '%';
    }
  }
  function step(d) {
    const st = feedState;
    if (!st) return;
    const n = Math.max(0, Math.min(st.items.length - 1, st.cur + d));
    const t = st.track.querySelector(`.cm-slide[data-i="${n}"]`);
    if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function onKey(e) {
    const st = feedState;
    if (!st) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (document.querySelector('.dlg-layer')) return; // the sign-in window is on top
    const k = e.key;
    let used = true;
    if (k === 'Escape') closeFeed();
    else if (k === 'ArrowDown' || k === 'PageDown' || k === 'j') step(1);
    else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k') step(-1);
    else if (k === ' ') togglePause();
    else if (/^[1-5]$/.test(k) && !st.closed) { const it = st.items[st.cur]; if (it && !it.mine) rateIt(it, Number(k), st.track.querySelector('.cm-slide.cur')); }
    else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }
  function closeFeed() {
    const st = feedState;
    if (!st) return;
    feedState = null;
    cancelAnimationFrame(st.raf);
    try { st.src && st.src.stop(); } catch (e) { /* stopped */ }
    st.io.disconnect();
    st.ctx.close();
    window.removeEventListener('keydown', onKey, true);
    st.root.remove();
    document.body.classList.remove('cm-feed-open');
  }
  function rateIt(it, k, sl) {
    needAccount(async () => {
      const row = sl.querySelector('.cm-star-row');
      try {
        await rpc('rate_beat', { p_submission: it.id, p_stars: k });
        const first = !it.my_stars;
        it.my_stars = k;
        row.querySelectorAll('.cm-star').forEach((b, j) => { b.classList.toggle('on', j < k); b.setAttribute('aria-checked', String(j + 1 === k)); });
        sl.querySelector('.cm-rate-h').textContent = 'Your rating';
        sl.querySelector('.cm-rate-s').textContent = (first ? 'Thanks, your vote is in. ' : 'Your rating is changed. ') + `You can change it until ${when(feedState ? feedState.c.ends_at : challenge.ends_at)}.`;
        row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop');
      } catch (e) { MV.toast(friendly(e), 3500); }
    });
  }
  function likeIt(it, b) {
    needAccount(async () => {
      try {
        if (it.liked) { const r = await sb.from('likes').delete().eq('submission_id', it.id).eq('user_id', session.user.id); if (r.error) throw r.error; it.liked = false; it.likes = Number(it.likes) - 1; }
        else { const r = await sb.from('likes').insert({ submission_id: it.id }); if (r.error) throw r.error; it.liked = true; it.likes = Number(it.likes) + 1; }
        b.classList.toggle('on', it.liked);
        b.querySelector('span').textContent = String(it.likes);
      } catch (e) { MV.toast(friendly(e), 3000); }
    });
  }
  function reportIt(it, anchor) {
    needAccount(() => {
      const send = async (reason) => {
        try { await rpc('report_beat', { p_submission: it.id, p_reason: reason }); MV.toast('Thanks. The beat is reported and will be looked at.', 3500); step(1); } catch (e) { MV.toast(friendly(e), 3000); }
      };
      MV.menu(anchor, [
        { label: 'Report this beat', header: true },
        { label: 'Someone else\'s music (copyright)', run: () => send('copyright') },
        { label: 'Offensive or hurtful', run: () => send('offensive') },
        { label: 'Spam or not a beat', run: () => send('spam') },
        { label: 'Something else', run: () => send('other') },
      ]);
    });
  }

  // ---------- leaderboards, history, trophies ----------
  const BADGES = [
    ['firsts', 1, 'Winner', 'Won a week'],
    ['firsts', 2, 'Double winner', 'Won two weeks'],
    ['firsts', 5, 'Champion', 'Won five weeks'],
    ['podiums', 1, 'Podium', 'Top three in a week'],
    ['weeks_played', 4, 'Regular', 'Took part in four weeks'],
    ['weeks_played', 12, 'Veteran', 'Took part in twelve weeks'],
  ];
  async function pageLeaderboard(main, ctx) {
    const wrap = el('div', 'cm-page');
    main.append(wrap);
    if (!ready) { wrap.append(statusCard(ctx)); return; }
    let tab = pageLeaderboard.tab || 'all';
    const tabs = el('div', 'cm-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, label] of [['all', 'All time'], ['week', 'Last week'], ['history', 'Past winners']]) {
      const b = el('button', 'cm-tab' + (tab === id ? ' on' : ''), label);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(tab === id));
      b.addEventListener('click', () => { pageLeaderboard.tab = id; ctx.rerender(); });
      tabs.append(b);
    }
    const head = el('header', 'cm-lb-head');
    head.append(el('h1', 'st-h1', 'Leaderboard'), tabs);
    wrap.append(head);
    if (session && profile) {
      try {
        const t = one(await rpc('my_trophies', {}));
        if (t) wrap.append(trophyCard(t));
      } catch (e) { /* no trophies yet */ }
    } else {
      const you = el('section', 'cm-you');
      you.append(el('span', null, 'Sign in to collect points and trophies.'), btn('', 'user', 'Sign in', () => signIn(() => ctx.rerender())));
      wrap.append(you);
    }
    const list = el('section', 'cm-lb');
    wrap.append(list);
    try {
      if (tab === 'all') {
        const r = rows(await rpc('leaderboard', { p_limit: 50 }));
        if (!r.length) { list.append(el('p', 'cm-empty', 'Nobody has points yet. The first week\'s results decide who is first.')); return; }
        list.append(lbHead(['#', 'Artist', 'Points', 'Wins', 'Weeks']));
        let lastPlace = 0;
        for (const x of r) {
          if (Number(x.place) > lastPlace + 1 && lastPlace) list.append(el('div', 'cm-lb-gap', '⋯'));
          lastPlace = Number(x.place);
          list.append(lbRow(Number(x.place), x.artist_name, x.avatar_hue, [x.total_points, x.wins, x.weeks_played], x.me));
        }
      } else if (tab === 'week') {
        const r = rows(await rpc('week_results', {}));
        if (!r.length) { list.append(el('p', 'cm-empty', 'No week has ended yet.')); return; }
        list.append(el('p', 'cm-lb-sub', `${r[0].emoji || ''} ${r[0].title} · ended ${new Date(r[0].ends_at).toLocaleDateString()}`));
        list.append(lbHead(['#', 'Artist · beat', 'Stars', 'Votes', 'Points']));
        for (const x of r) list.append(lbRow(x.place, x.artist_name, x.avatar_hue, [x.votes ? Number(x.avg_stars).toFixed(2) : '–', x.votes, '+' + x.points], x.me, x.beat_title, x.audio_path));
      } else {
        const r = rows(await rpc('past_winners', { p_limit: 30 }));
        if (!r.length) { list.append(el('p', 'cm-empty', 'No week has ended yet.')); return; }
        let cid = null;
        let pod = null;
        for (const x of r) {
          if (x.challenge_id !== cid) {
            cid = x.challenge_id;
            list.append(el('h3', 'cm-hist-h', `${x.emoji || ''} ${x.title} · ${new Date(x.ends_at).toLocaleDateString()} · ${x.entries} ${Number(x.entries) === 1 ? 'beat' : 'beats'}`));
            pod = el('div', 'cm-podium');
            list.append(pod);
          }
          pod.append(podiumCard({ place: x.place, artist_name: x.artist_name, avatar_hue: x.avatar_hue, beat_title: x.beat_title, audio_path: x.audio_path, avg_stars: x.avg_stars, votes: x.votes }));
        }
      }
    } catch (e) { list.append(el('p', 'cm-empty', friendly(e))); }
  }
  function lbHead(cols) { const h = el('div', 'cm-lb-row head'); h.append(el('span', null, cols[0]), el('span', null, cols[1]), el('span', 'num', cols[2]), el('span', 'num', cols[3]), el('span', 'num', cols[4])); return h; }
  function lbRow(place, name, hue, vals, me, beat, audio) {
    const r = el('div', 'cm-lb-row ' + medal(place) + (me ? ' me' : ''));
    const who = el('span', 'cm-lb-who');
    who.append(avatar(name, hue, 30));
    const t = el('span', 'cm-lb-name');
    t.append(el('b', null, name + (me ? ' (you)' : '')));
    if (beat) t.append(el('span', null, beat));
    who.append(t);
    if (audio) { const p = el('button', 'cm-pod-play small'); p.innerHTML = MV.icon('play', 14); p.title = 'Listen'; p.setAttribute('aria-label', 'Listen to ' + beat); p.addEventListener('click', () => quickPlay(audio, p)); who.append(p); }
    r.append(el('span', 'cm-lb-place num', String(place)), who, el('span', 'num', String(vals[0])), el('span', 'num', String(vals[1])), el('span', 'num', String(vals[2])));
    return r;
  }
  function trophyCard(t) {
    const card = el('section', 'cm-trophies');
    const head = el('div', 'cm-tro-head');
    head.append(avatar(t.artist_name, profile ? profile.avatar_hue : 210, 44));
    const tx = el('div');
    tx.append(el('b', null, t.artist_name), el('span', null, t.weeks_played ? `#${t.place} overall` : 'No finished week yet'));
    head.append(tx);
    const nums = el('div', 'cm-tro-nums');
    for (const [v, l] of [[t.total_points, 'points'], [t.wins, 'wins'], [Number(t.firsts) + Number(t.seconds) + Number(t.thirds), 'top three'], [t.weeks_played, 'weeks']]) { const b = el('div'); b.append(el('b', 'num', String(v)), el('span', null, l)); nums.append(b); }
    const badges = el('div', 'cm-badges');
    const stat = { firsts: Number(t.firsts), podiums: Number(t.firsts) + Number(t.seconds) + Number(t.thirds), weeks_played: Number(t.weeks_played) };
    for (const [k, n, name, tip] of BADGES) { const b = el('span', 'cm-badge' + (stat[k] >= n ? ' got' : ''), name); b.title = tip + (stat[k] >= n ? '' : ' (not yet)'); badges.append(b); }
    card.append(head, nums, badges);
    return card;
  }

  // ---------- you won: shown once per week ----------
  async function checkWin() {
    const r = rows(await rpc('week_results', {})).find((x) => x.me);
    if (!r) return;
    const key = 'mv:seenResult:' + r.challenge_id;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { return; }
    if (r.place <= 3 && r.votes > 0) {
      const body = MV.dialog(['', 'You won the week! 🏆', 'Second place! 🥈', 'Third place! 🥉'][r.place], 420);
      body.classList.add('cm-win', medal(r.place));
      const pts = el('div', 'cm-win-pts num', '+0');
      body.append(el('p', 'dlg-text', `“${r.beat_title}” in ${r.emoji || ''} ${r.title}: ${Number(r.avg_stars).toFixed(2)} stars from ${r.votes} ${r.votes === 1 ? 'vote' : 'votes'}.`), pts, el('p', 'dlg-text cm-note', 'The points are on your profile for good.'));
      const t0 = performance.now();
      const anim = (t) => { const p = Math.min(1, (t - t0) / 1200); pts.textContent = '+' + Math.round(r.points * (1 - Math.pow(1 - p, 3))) + ' points'; if (p < 1 && pts.isConnected) requestAnimationFrame(anim); };
      requestAnimationFrame(anim);
    } else {
      MV.toast(`Last week's results are in: you were #${r.place} with “${r.beat_title}”. +${r.points} points for taking part.`, 6000);
    }
  }

  // ---------- your account (Settings) ----------
  function settingsRows(row) {
    if (!ready) return [];
    const box = el('div', 'cm-acct');
    if (session && profile) {
      const name = el('input', 'inp');
      name.value = profile.artist_name;
      name.maxLength = 24;
      name.setAttribute('aria-label', 'Artist name in the community');
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); });
      name.addEventListener('change', async () => {
        const v = name.value.trim().replace(/\s+/g, ' ');
        const { error } = await sb.from('profiles').update({ artist_name: v }).eq('id', session.user.id);
        if (error) { MV.toast(friendly(/duplicate|unique/i.test(error.message) ? 'artist name is taken' : error), 3500); name.value = profile.artist_name; } else { profile.artist_name = v; MV.toast('Artist name changed', 1800); }
      });
      box.append(name);
      const out = btn('', 'logOut', 'Sign out', async () => { await sb.auth.signOut(); session = null; profile = null; MV.closeDialog(); MV.toast('Signed out', 1800); if (MV.startOpen()) MV.startScreen.render(); updateSubmitButton(); });
      const del = btn('', 'trash', 'Delete account…', () => deleteAccount());
      const acts = el('div', 'cm-acct-acts');
      acts.append(out, del);
      return [row('Community account', `Signed in as ${usernameOf(session.user.email)}. Only your artist name is shown to others.`, box), row('', '', acts)];
    }
    box.append(btn('', 'user', 'Sign in', () => { MV.closeDialog(); signIn(); }));
    return [row('Community account', 'For the Weekly Beat Challenge: send beats, rate, collect points. No account is needed for the studio.', box)];
  }
  function deleteAccount() {
    MV.closeDialog();
    const body = MV.dialog('Delete your account?', 440);
    body.append(el('p', 'dlg-text', 'Your profile, your beats in the challenge, your ratings and your points are deleted for good. Your songs on this computer are not touched.'));
    const row = el('div', 'dlg-buttons');
    const no = el('button', 'btn', 'Keep it');
    const yes = el('button', 'btn danger', 'Delete for good');
    row.append(no, yes);
    body.append(row);
    no.addEventListener('click', () => MV.closeDialog());
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      try {
        const mine = await sb.storage.from('beats').list(session.user.id);
        if (mine.data && mine.data.length) await sb.storage.from('beats').remove(mine.data.map((f) => `${session.user.id}/${f.name}`));
        await rpc('delete_my_account', {});
        await sb.auth.signOut();
        session = null; profile = null;
        MV.closeDialog();
        MV.toast('Your account is deleted.', 3000);
        if (MV.startOpen()) MV.startScreen.render();
      } catch (e) { yes.disabled = false; MV.toast(friendly(e), 4000); }
    });
  }

  MV.community = {
    NAV,
    get ready() { return ready; },
    get status() { return status; },
    get playingSomething() { return !!(quick && !quick.a.paused) || !!feedState; },
    get configured() { return configured(); },
    retry: () => init(),
    homeCard,
    get signedIn() { return !!(session && profile); },
    get profile() { return profile; },
    get challenge() { return challenge; },
    page: (id, main, ctx) => (id === 'challenge' ? pageChallenge(main, ctx) : pageLeaderboard(main, ctx)),
    signIn, openFeed, closeFeed, createBeat, openSubmit, settingsRows, updateSubmitButton, init, checkWin,
    // every community sound stops (a page change, back to the studio)
    stopAudio: () => {
      if (quick) { try { quick.a.pause(); quick.b.innerHTML = MV.icon('play', 16); quick.b.closest('.cm-demo')?.classList.remove('playing'); } catch (e) { /* gone */ } quick = null; }
      document.querySelectorAll('.cm-page audio, .dlg audio').forEach((a) => { try { a.pause(); } catch (e) { /* ok */ } });
      if (MV.communityDemo) MV.communityDemo.stop();
      closeFeed();
    },
    get feed() { return feedState; },
  };
  // after the studio has started
  setTimeout(init, 0);
})(window.MV = window.MV || {});
