'use strict';
// Sound Pack Manager (gränssnitt): importera ZIP-filer och mappar, se licenser,
// och analysera tempo och tonart i bakgrunden så att allt blir sökbart.

(function (MV) {
  const S = MV.S;
  const $ = (s, r = document) => r.querySelector(s);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' kB');
  const TONAL = new Set(['Bass', 'Keys', 'Synths', 'Guitar', 'Orchestral', 'Vocals', 'Other', 'My sounds']);
  const LOOPY = new Set(['Drums', 'Bass', 'Keys', 'Synths', 'Guitar']);
  const LICENSES = ['CC0', 'Public Domain', 'CC BY', 'CC BY-SA', 'CC BY-NC', 'Royalty-free', 'Unknown'];

  let progress = null;
  const queue = [];
  const ana = { running: false, done: 0, total: 0, paused: false };

  // ---------- Import ----------
  async function importPacks(kind) {
    const r = await window.api.importPacks(kind);
    await afterImport(r);
  }
  MV.importPacks = importPacks;

  async function afterImport(r) {
    if (!r) return;
    if (r.errors && r.errors.length) MV.toast('Could not import: ' + r.errors.join('; '), 7000);
    MV.setLibrary(await window.api.getLibrary());
    MV.rebuildInstrumentList();
    if (r.ids && r.ids.length) {
      const packs = (S.lib.packs || []).filter((p) => r.ids.includes(p.id));
      const n = packs.reduce((a, p) => a + p.count, 0);
      MV.toast(`${packs.length === 1 ? packs[0].name : packs.length + ' packs'}: ${n} sounds imported. Tempo and key are analyzed in the background.`, 5000);
      queueAnalysis(r.ids);
    }
  }
  MV.importPackPaths = async (paths) => afterImport(await window.api.importPacksDropped(paths));

  // ---------- Analys i bakgrunden ----------
  function needsAnalysis(it) {
    return !it.an && (it.type === 'loop' || it.type === 'oneshot');
  }
  function queueAnalysis(ids) {
    const want = new Set(ids);
    for (const it of S.libItems || []) {
      if (want.has(it.packId) && needsAnalysis(it) && !queue.includes(it)) queue.push(it);
    }
    ana.total = ana.done + queue.length;
    runAnalysis();
  }
  MV.queuePackAnalysis = queueAnalysis;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function runAnalysis() {
    if (ana.running) return;
    ana.running = true;
    const pending = new Map();
    const flush = async (force) => {
      for (const [id, ups] of pending) {
        if (!ups.length) continue;
        if (!force && ups.length < 25) continue;
        const left = queue.some((q) => q.packId === id);
        await window.api.updatePack(id, ups.splice(0), !left);
      }
    };
    renderProgress();
    while (queue.length) {
      if (S.player.playing) {
        ana.paused = true;
        renderProgress();
        await sleep(700);
        continue;
      }
      ana.paused = false;
      const it = queue.shift();
      const up = { rel: it.path.replace(/^pack:[^/]+\//, ''), an: 1 };
      try {
        const buf = await MV.decodeFile(it.path);
        up.dur = Math.round(buf.duration * 100) / 100;
        if (!it.bpm && it.type === 'loop') {
          const d = await MV.analysis.tempoFor(it, buf);
          if (d && d.confidence >= 0.5) up.bpm = d.bpm;
        } else if (!it.bpm && it.type === 'oneshot' && buf.duration >= 3 && LOOPY.has(it.cat)) {
          // långa "one-shots" som egentligen är loopar: kräver flera slag och hela takter
          const d = MV.analysis.detectBpm(buf);
          if (d && d.bars && d.onsets >= 6 && d.confidence >= 0.75) { up.bpm = d.bpm; up.type = 'loop'; }
        }
        if (!it.key && TONAL.has(it.cat) && buf.duration > 0.3) {
          const loopish = (up.type || it.type) === 'loop' || buf.duration > 3;
          const k = loopish ? MV.analysis.detectKey(buf) : MV.analysis.detectPitch(buf);
          if (k && k.confidence > 0.09) up.key = k.name;
        }
      } catch (e) { /* trasig fil: markeras ändå som analyserad */ }
      Object.assign(it, { an: 1, dur: up.dur, bpm: up.bpm || it.bpm, key: up.key || it.key, type: up.type || it.type });
      it._q = [it.name, it.pack, it.folder, it.cat, it.key, it.bpm ? it.bpm + 'bpm' : '', it.type === 'loop' ? 'loop' : '', it.kind, it.voice, it.voice ? it.voice + ' vocal' : '', it.genre, it.author, (it.tags || []).join(' '), it.dur >= 10 ? 'long' : ''].join(' ').toLowerCase();
      if (!pending.has(it.packId)) pending.set(it.packId, []);
      pending.get(it.packId).push(up);
      ana.done++;
      if (ana.done % 10 === 0) {
        renderProgress();
        MV.renderLibRows && MV.renderLibRows(true);
      }
      await flush(false);
      await sleep(0);
    }
    await flush(true);
    ana.running = false;
    ana.done = 0;
    ana.total = 0;
    renderProgress();
    MV.renderLibrary();
  }

  // ---------- Gränssnitt ----------
  window.api.onPackProgress((msg) => {
    progress = msg.phase === 'done' || msg.phase === 'error' ? null : msg;
    renderProgress();
  });

  function renderProgress() {
    const box = $('#packProgress');
    if (!box) return;
    box.innerHTML = '';
    let text = null, pct = 0;
    if (progress) { text = progress.text; pct = progress.pct || 0; }
    else if (ana.running && ana.total) {
      text = ana.paused ? `Analysis paused while the song plays (${ana.done} of ${ana.total})` : `Analyzing tempo and key: ${ana.done} of ${ana.total}`;
      pct = ana.done / ana.total;
    }
    box.hidden = !text;
    if (!text) return;
    box.append(el('div', null, text));
    const bar = el('div', 'bar');
    const fill = el('div');
    fill.style.width = Math.round(pct * 100) + '%';
    bar.append(fill);
    box.append(bar);
  }

  // what a license means, in a few words (the long text is in the License information box)
  const LIC_SHORT = {
    CC0: 'CC0 · Royalty-free', 'Public Domain': 'Public domain · Royalty-free', 'CC BY': 'CC BY · Credit the author',
    'CC BY-SA': 'CC BY-SA · Credit, share alike', 'CC BY-NC': 'CC BY-NC · Not for sale', 'Royalty-free': 'Royalty-free · Read the terms', Unknown: 'License unknown',
  };
  function badge(lic, ok) {
    const cls = lic === 'CC0' && ok ? 'ok cc0' : ok ? 'ok' : lic === 'Unknown' ? 'unk' : 'warn';
    const b = el('span', 'lic ' + cls);
    b.innerHTML = MV.icon(ok ? 'check' : 'info', 12);
    b.append(el('span', null, LIC_SHORT[lic] || lic));
    return b;
  }

  // a cover for each pack: the app's own pictures, chosen by what the pack is called
  function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const COVERS = [
    [/^basics$/i, 'sounds'], [/drum|perc|kit/i, 'hiphop'], [/house/i, 'house'], [/techno|phaz|synth|edm|trance/i, 'techno'],
    [/genre|beat|lofi|lo-fi|hip|vinyl|sampl/i, 'sampling'], [/vocal|voice|vox|choir/i, 'pop'], [/instrument|piano|keys|orch|string/i, 'learn'],
  ];
  const ALL_COVERS = ['hero', 'learn', 'sounds', 'techno', 'house', 'sampling', 'hiphop', 'pop'];
  const OWN_COVERS = { 'soulful house vocals': 'soulful-house-vocals', 'euphoric trance vocals': 'euphoric-trance-vocals', 'dance vocal shouts': 'dance-vocal-shouts', 'dance vocal shouts 2': 'dance-vocal-shouts-2', 'spanish dance vocals': 'spanish-dance-vocals', 'acapellas and melodies': 'acapellas-and-melodies', 'beatnivo originals': 'beatnivo-originals' };
  function coverFor(p) {
    const name = String(p.name || '');
    const own = OWN_COVERS[name.toLowerCase()] || (p.cover && /^[a-z0-9-]+$/.test(p.cover) ? p.cover : null);
    if (own) return { src: `img/packs/${own}.webp`, hue: 0 };
    let img = null;
    for (const [re, im] of COVERS) if (re.test(name)) { img = im; break; }
    const h = hash(p.id || name);
    if (!img) img = ALL_COVERS[h % ALL_COVERS.length];
    // packs that share a picture get their own colour
    const n = /(\d+)\s*$/.exec(name);
    const hue = n ? (Number(n[1]) - 1) * 48 : (COVERS.some(([re]) => re.test(name)) ? 0 : (h >> 8) % 6 * 40);
    return { src: `img/start/${img}.webp`, hue };
  }

  MV.renderPacks = () => {
    const root = $('#ltab-packs');
    if (!root) return;
    root.innerHTML = '';
    const head = el('div', 'pack-head');
    const imp = el('button', 'btn pack-import');
    imp.innerHTML = MV.icon('import', 16) + '<span>Import pack</span>' + MV.icon('chevDown', 14);
    imp.title = 'Import a sound pack: a ZIP file or a folder of sounds';
    imp.addEventListener('click', () => MV.menu(imp, [
      { label: 'ZIP file…', icon: 'packageIcon', run: () => importPacks('zip') },
      { label: 'Folder…', icon: 'folderOpen', run: () => importPacks('folder') },
    ]));
    const open = el('button', 'ibtn');
    open.innerHTML = MV.icon('folder', 18);
    open.title = 'Open the library folder';
    open.addEventListener('click', () => window.api.openPackFolder(null));
    head.append(imp, open);
    root.append(head);

    const prog = el('div', 'pack-progress');
    prog.id = 'packProgress';
    root.append(prog);

    const scroll = el('div', 'pack-scroll');
    const packs = (S.lib && S.lib.packs) || [];
    const builtinCount = (S.libItems || []).filter((i) => i.packId === 'builtin').length;
    const total = (S.libItems || []).length;
    const sec = el('div', 'pack-sec');
    sec.append(el('span', null, 'Your collection'), el('span', 'pack-sec-n', `${packs.length + 1} packs · ${total.toLocaleString('en-US')} sounds`));
    scroll.append(sec);

    const list = el('div', 'pack-list');
    list.append(card({ id: 'builtin', name: 'Basics', count: builtinCount, loops: (S.libItems || []).filter((i) => i.packId === 'builtin' && i.type === 'loop').length, license: 'CC0', licenseOk: true, licenseText: 'Comes with the app.', bytes: 0, builtin: true }));
    for (const p of packs) list.append(card(p));
    scroll.append(list);
    if (!packs.length) {
      const m = el('div', 'pack-empty');
      m.innerHTML = MV.icon('packageOpen', 22) + '<b>Add your own sound packs</b><span>Download a pack as a ZIP file and press Import pack, or drag the ZIP file here. The app unzips it, sorts the sounds and makes them searchable.</span>';
      scroll.append(m);
    } else {
      scroll.append(el('div', 'pack-drop-hint', 'Tip: drag a ZIP file or a folder here to import it.'));
    }

    // the long license text lives in its own box at the bottom
    const info = el('details', 'pack-license');
    try { info.open = localStorage.getItem('mv:licOpen') === '1'; } catch (e) { /* ok */ }
    info.addEventListener('toggle', () => { try { localStorage.setItem('mv:licOpen', info.open ? '1' : '0'); } catch (e) { /* ok */ } });
    const sum = el('summary');
    sum.innerHTML = MV.icon('info', 16) + '<span>License information</span>' + MV.icon('chevDown', 14);
    info.append(sum);
    const body = el('div', 'pack-license-body');
    body.append(
      el('p', null, 'CC0 and Public Domain: the sounds are free to use for anything, also in music you sell, and you do not have to credit anyone.'),
      el('p', null, 'CC BY: free to use, but you must credit the author. CC BY-NC: not in anything you sell. Royalty-free and Unknown: read the terms where you downloaded the pack.'),
      el('p', null, 'Click ··· on a pack to read its own license file or to change which license it has.'),
    );
    const rows = el('div', 'pack-license-rows');
    const lrow = (name, lic, ok) => { const r = el('div', 'pl-row'); r.append(el('span', 'pl-name', name), badge(lic, ok)); rows.append(r); };
    lrow('Basics', 'CC0', true);
    for (const p of packs) lrow(p.name, p.license, p.licenseOk);
    body.append(rows);
    info.append(body);
    scroll.append(info);
    root.append(scroll);
    renderProgress();
  };

  // a pack is one row: a small cover, the name, a short line and the ··· menu; more in the tooltip
  const LIC_TAG = { CC0: 'CC0', 'Public Domain': 'PD', 'CC BY': 'CC BY', 'CC BY-SA': 'BY-SA', 'CC BY-NC': 'BY-NC', 'Royalty-free': 'Terms', Unknown: '?' };
  function card(p) {
    const c = el('div', 'pack-row');
    c.tabIndex = 0;
    c.setAttribute('role', 'button');
    const cov = el('div', 'pack-thumb');
    const cv = coverFor(p);
    const img = el('img');
    img.src = cv.src;
    img.alt = '';
    img.draggable = false;
    if (cv.hue) img.style.filter = `hue-rotate(${cv.hue}deg)`;
    cov.append(img);
    const body = el('div', 'pack-text');
    const pn = el('div', 'pack-name', p.name);
    pn.title = p.name; // the whole name, also when a narrow library cuts it
    body.append(pn);
    const parts = [`${(p.count || 0).toLocaleString('en-US')} ${p.count === 1 ? 'sound' : 'sounds'}`];
    if (p.loops) parts.push(`${p.loops} ${p.loops === 1 ? 'loop' : 'loops'}`);
    else if (p.bytes) parts.push(fmtSize(p.bytes));
    const subl = el('div', 'pack-sub', parts.join(' · '));
    // in Compact the license is part of this line (there is no room for the tag)
    subl.append(el('span', 'pack-sub-lic ' + (p.license === 'CC0' && p.licenseOk ? 'cc0' : p.licenseOk ? 'ok' : 'warn'), ' · ' + (LIC_TAG[p.license] || p.license)));
    body.append(subl);
    const ok = p.licenseOk;
    const tag = el('span', 'pack-lic ' + (p.license === 'CC0' && ok ? 'cc0' : ok ? 'ok' : 'warn'), LIC_TAG[p.license] || p.license);
    tag.title = LIC_SHORT[p.license] || p.license;
    c.append(cov, body, tag);
    const extra = [p.loops ? `${p.loops} loops` : '', p.midi ? `${p.midi} MIDI` : '', p.inst ? `${p.inst} instruments` : '', p.bytes ? fmtSize(p.bytes) : ''].filter(Boolean).join(' · ');
    c.title = `${p.name}\n${(p.count || 0).toLocaleString('en-US')} sounds${extra ? ' · ' + extra : ''}\nLicense: ${LIC_SHORT[p.license] || p.license}${p.counts ? '\n' + Object.entries(p.counts).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(', ') : ''}\nClick to see the sounds`;
    const openIt = () => {
      S.libPack = p.id;
      S.libCat = 'All';
      document.querySelector('[data-ltab="sounds"]').click();
      MV.renderLibrary();
    };
    c.addEventListener('click', (e) => { if (!e.target.closest('.pack-more')) openIt(); });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter') openIt(); });
    const more = el('button', 'pack-more');
    more.innerHTML = MV.icon('dots', 16);
    more.title = 'More';
    more.setAttribute('aria-label', 'More for ' + p.name);
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      MV.menu(more, p.builtin ? [
        { label: 'Show the sounds', icon: 'listMusic', run: openIt },
      ] : [
        { label: 'Show the sounds', icon: 'listMusic', run: openIt },
        { label: 'Show the license', icon: 'info', run: () => showLicense(p) },
        { label: 'Change license…', run: () => licenseMenu(p, more) },
        { label: 'Analyze tempo and key again', icon: 'activity', run: () => { (S.libItems || []).forEach((i) => { if (i.packId === p.id) i.an = 0; }); queueAnalysis([p.id]); } },
        { label: 'Open the folder', icon: 'folderOpen', run: () => window.api.openPackFolder(p.id) },
        '-',
        { label: 'Remove the pack', danger: true, run: async () => { if (await window.api.removePack(p.id)) { MV.setLibrary(await window.api.getLibrary()); MV.rebuildInstrumentList(); MV.toast(p.name + ' was removed'); } } },
      ]);
    });
    c.append(more);
    return c;
  }

  function licenseMenu(p, anchor) {
    MV.menu(anchor, LICENSES.map((l) => ({
      label: (p.license === l ? '✓ ' : '  ') + l,
      run: async () => { await window.api.setPackLicense(p.id, l); MV.setLibrary(await window.api.getLibrary()); },
    })));
  }

  async function showLicense(p) {
    const txt = await window.api.packLicenseText(p.id);
    const layer = $('#menuLayer');
    layer.innerHTML = '';
    layer.hidden = false;
    const box = el('div', 'modal');
    const h = el('div', 'modal-head');
    h.append(el('b', null, p.name + ' · ' + p.license));
    const x = el('button', 'icon-btn');
    x.innerHTML = MV.icon('x', 16);
    x.addEventListener('click', () => { layer.hidden = true; });
    h.append(x);
    box.append(h, el('div', 'note', p.licenseText || ''));
    const pre = el('pre', 'modal-text', txt || 'No license file was found in the pack. Check the license where you downloaded it.');
    box.append(pre);
    layer.append(box);
    layer.onpointerdown = (e) => { if (e.target === layer) layer.hidden = true; };
  }

  MV.initPacks = () => {
    MV.renderPacks();
    // ljudpaket som följer med appen installeras automatiskt i bakgrunden
    setTimeout(async () => {
      try {
        const r = await window.api.installBundled();
        if (r && ((r.ids && r.ids.length) || (r.errors && r.errors.length))) await afterImport(r);
      } catch (e) { console.warn('medföljande paket', e); }
    }, 1200);
    // fortsätt analysen för paket som inte blev klara förra gången
    const unfinished = ((S.lib && S.lib.packs) || []).filter((p) => !p.analyzed).map((p) => p.id);
    if (unfinished.length) setTimeout(() => queueAnalysis(unfinished), 2500);
    const root = $('#ltab-packs');
    root.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); root.classList.add('drop'); } });
    root.addEventListener('dragleave', () => root.classList.remove('drop'));
    root.addEventListener('drop', async (e) => {
      root.classList.remove('drop');
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      e.stopPropagation();
      const paths = [...e.dataTransfer.files].map((f) => { try { return window.api.pathForFile(f); } catch (er) { return null; } }).filter(Boolean);
      await MV.importPackPaths(paths);
    });
  };
})(window.MV);
