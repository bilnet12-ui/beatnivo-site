'use strict';
// 1.16: the Sound Library as a page of its own in the lobby. Browse, search and listen to every
// sound without opening the studio. Listening uses a small player of its own (an <audio> element),
// never the studio's sound engine, so nothing in the song can start or change here. "Use in song"
// is the one way into the studio from here.
(function (MV) {
  const S = MV.S;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const CATS = [['all', 'All'], ['Drums', 'Drums'], ['Bass', 'Bass'], ['Synths', 'Synths'], ['Keys', 'Keys'], ['Vocals', 'Vocals'], ['FX', 'FX'], ['loops', 'Loops'], ['instrument', 'Instruments'], ['mine', 'My sounds']];
  const st = { cat: 'all', q: '', pack: '', limit: 120 };
  let audio = null, playing = null, token = 0, urls = [];
  const pretty = (n) => String(n || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ');

  function stop() {
    token++;
    if (audio) { try { audio.pause(); } catch (e) { /* ok */ } audio.removeAttribute('src'); audio = null; }
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    const was = playing;
    playing = null;
    if (was) document.querySelectorAll('.ll-row.playing').forEach((r) => { r.classList.remove('playing'); const b = r.querySelector('.ll-play'); if (b) b.innerHTML = MV.icon('play', 16); });
  }
  const mime = (p) => (/\.mp3$/i.test(p) ? 'audio/mpeg' : /\.wav$/i.test(p) ? 'audio/wav' : /\.flac$/i.test(p) ? 'audio/flac' : /\.m4a$/i.test(p) ? 'audio/mp4' : 'audio/ogg');
  async function play(item, row) {
    if (playing === item.path) { stop(); return; }
    stop();
    const tok = token;
    playing = item.path;
    row.classList.add('playing');
    const b = row.querySelector('.ll-play');
    b.innerHTML = MV.icon('pause', 16);
    try {
      const bytes = await window.api.readSound(MV.resolvePath(item.path));
      // a newer choice (or leaving the page) while this was loading: it never starts
      if (tok !== token) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: mime(item.path) }));
      urls.push(url);
      audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, S.previewVol == null ? 0.8 : S.previewVol));
      audio.onended = () => { if (tok === token) stop(); };
      await audio.play();
    } catch (e) {
      if (tok !== token) return;
      stop();
      MV.toast('Could not play ' + pretty(item.name), 2500);
    }
  }

  function matches(it) {
    if (st.cat === 'loops' && it.type !== 'loop') return false;
    if (st.cat === 'instrument' && it.type !== 'instrument') return false;
    if (st.cat === 'mine' && it.packId !== 'user') return false;
    if (!['all', 'loops', 'instrument', 'mine'].includes(st.cat) && it.cat !== st.cat) return false;
    if (st.pack && it.pack !== st.pack) return false;
    if (st.q) {
      const hay = (it.name + ' ' + (it.cat || '') + ' ' + (it.pack || '') + ' ' + (it.bpm ? it.bpm + 'bpm' : '') + ' ' + (it.key || '')).toLowerCase();
      if (!st.q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return it.type !== 'midi' || st.cat === 'all';
  }

  function page(main, ctx) {
    const items = S.libItems || [];
    const sec = ctx.section('Sound Library', `${items.length} sounds: loops, one-shots and instruments. Listen here, then use them in your song.`);
    const imp = el('button', 'btn');
    imp.innerHTML = MV.icon('import', 16) + '<span>Import sounds…</span>';
    imp.title = 'Add your own sounds (WAV, MP3, OGG, FLAC) to the library';
    imp.addEventListener('click', async () => {
      const r = await window.api.importDialog();
      if (!r || !r.imported || !r.imported.length) return;
      MV.setLibrary(r.library);
      MV.toast(`${r.imported.length} sound${r.imported.length === 1 ? '' : 's'} added to My sounds`, 2500);
      st.cat = 'mine';
      ctx.rerender();
    });
    const packs = el('button', 'btn');
    packs.innerHTML = MV.icon('packs', 16) + '<span>Sound packs</span>';
    packs.title = 'Install or remove sound packs (opens the studio)';
    packs.addEventListener('click', () => ctx.leaveTo(async () => { MV.setView('song'); MV.setPanel('left', true); const t = document.querySelector('[data-ltab="packs"]'); if (t) t.click(); return true; }));
    sec.querySelector('.st-sec-head').append(imp, packs);

    // search, kinds and packs
    const bar = el('div', 'll-bar');
    const search = el('label', 'st-search ll-search');
    search.innerHTML = MV.icon('search', 16);
    const q = el('input');
    q.type = 'search'; q.placeholder = 'Search sounds, e.g. "kick", "124bpm" or "Am"'; q.value = st.q;
    q.setAttribute('aria-label', 'Search sounds');
    search.append(q);
    const chips = el('div', 'll-chips');
    for (const [id, label] of CATS) {
      const n = items.filter((it) => { const keep = st.cat; st.cat = id; const ok = matches(it); st.cat = keep; return ok; }).length;
      if (!n && id !== 'all' && id !== 'mine') continue;
      const c = el('button', 'll-chip' + (st.cat === id ? ' on' : ''));
      c.append(el('span', null, label), el('span', 'll-n', String(n)));
      c.addEventListener('click', () => { st.cat = id; st.limit = 120; stop(); ctx.rerender(); });
      chips.append(c);
    }
    const packSel = el('select', 'll-pack');
    packSel.setAttribute('aria-label', 'Pack');
    const packNames = [...new Set(items.map((i) => i.pack).filter(Boolean))].sort();
    packSel.append(new Option('All packs', ''));
    for (const p of packNames) packSel.append(new Option(p, p));
    packSel.value = st.pack;
    packSel.addEventListener('change', () => { st.pack = packSel.value; st.limit = 120; stop(); list(); });
    bar.append(search, packSel);
    sec.append(bar, chips);

    const box = el('div', 'll-list');
    const more = el('button', 'btn ll-more');
    sec.append(box, more);
    main.append(sec);
    function row(it) {
      const r = el('div', 'll-row' + (playing === it.path ? ' playing' : ''));
      const pb = el('button', 'll-play');
      const canPlay = it.type !== 'instrument' && it.type !== 'midi';
      pb.innerHTML = MV.icon(playing === it.path ? 'pause' : 'play', 16);
      pb.title = canPlay ? 'Listen' : 'Instruments are played in the studio';
      pb.disabled = !canPlay;
      pb.addEventListener('click', () => play(it, r));
      const tx = el('div', 'll-tx');
      const meta = [it.type === 'loop' ? 'Loop' : it.type === 'instrument' ? 'Instrument' : it.type === 'midi' ? 'MIDI' : 'One-shot', it.cat, it.bpm ? it.bpm + ' BPM' : '', it.key || ''].filter(Boolean).join(' · ');
      tx.append(el('b', null, pretty(it.name)), el('span', null, meta));
      const pk = el('span', 'll-packname', it.pack || '');
      const use = el('button', 'btn ll-use');
      use.innerHTML = MV.icon('plus', 14) + '<span>Use in song</span>';
      use.title = 'Open the studio and add this sound to your song';
      use.addEventListener('click', () => ctx.leaveTo(async () => { stop(); MV.setView('song'); await MV.addSoundToSong(it); return true; }));
      r.append(pb, tx, pk, use);
      return r;
    }
    function list() {
      const hits = items.filter(matches);
      box.replaceChildren();
      if (!hits.length) {
        const e = el('div', 'll-empty');
        e.append(el('b', null, st.cat === 'mine' && !st.q ? 'No sounds of your own yet' : 'No sounds found'), el('span', null, st.cat === 'mine' && !st.q ? 'Import WAV, MP3, OGG or FLAC files with Import sounds.' : 'Try another word, or All sounds.'));
        box.append(e);
      } else {
        const frag = document.createDocumentFragment();
        hits.slice(0, st.limit).forEach((it) => frag.append(row(it)));
        box.append(frag);
      }
      more.hidden = hits.length <= st.limit;
      more.textContent = `Show more (${hits.length - st.limit} left)`;
    }
    more.addEventListener('click', () => { st.limit += 200; list(); });
    let tmr = 0;
    q.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { st.q = q.value.trim().toLowerCase(); st.limit = 120; list(); }, 120); });
    q.addEventListener('keydown', (e) => e.stopPropagation());
    list();
  }
  MV.lobbyLibrary = { page, stop, get playing() { return playing; } };
})(window.MV);
