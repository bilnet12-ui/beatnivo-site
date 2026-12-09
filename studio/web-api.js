'use strict';
// Beatnivo in the browser (HTML5): this file takes the place of the Windows app's bridge to the
// computer (preload.js). Everything the studio asks the computer for is answered here:
// - the sound library comes from library.json; each pack's sounds are in one file (snd/*.bin)
// - your own sounds, recordings, songs, backups and the autosave live in this browser (IndexedDB)
// - Save keeps the song in the browser; "Save as" also downloads the .mvk file; Open reads a file
// - exports (WAV, MP3, stems, MIDI) are downloaded
// - stem separation and importing whole sound packs need the Windows app
(function () {
  const WEB = { isWeb: true };
  window.BEATNIVO_WEB = WEB;

  // ---------- storage in this browser ----------
  const DB_NAME = 'beatnivo';
  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => { for (const s of ['files', 'songs', 'backups', 'kv']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    return dbp;
  }
  async function op(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const st = t.objectStore(store);
      const req = fn(st);
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  const put = (store, key, val) => op(store, 'readwrite', (s) => s.put(val, key));
  const get = (store, key) => op(store, 'readonly', (s) => s.get(key));
  const del = (store, key) => op(store, 'readwrite', (s) => s.delete(key));
  async function all(store) {
    const d = await db();
    return new Promise((res, rej) => {
      const out = [];
      const t = d.transaction(store, 'readonly');
      const c = t.objectStore(store).openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    });
  }
  // ask the browser to keep this site's data (songs, own sounds) when space runs low
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ok */ }

  // ---------- the library ----------
  let base = null;
  const loadBase = () => base || (base = fetch('library.json').then((r) => { if (!r.ok) throw new Error('library.json ' + r.status); return r.json(); }));
  const bundleData = new Map();
  function bundle(i, file) {
    if (!bundleData.has(i)) bundleData.set(i, fetch(file).then((r) => { if (!r.ok) throw new Error(file + ' ' + r.status); return r.arrayBuffer(); }).catch((e) => { bundleData.delete(i); throw e; }));
    return bundleData.get(i);
  }
  const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aif|aiff|webm|opus)$/i;
  const clean = (s) => String(s || 'Sound').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'Sound';
  const parseName = (s) => {
    const out = {};
    const b = /(?:^|[^0-9])(\d{2,3})\s*-?_?\s*bpm/i.exec(s) || /bpm\s*-?_?\s*(\d{2,3})(?:[^0-9]|$)/i.exec(s);
    if (b && +b[1] >= 50 && +b[1] <= 250) out.bpm = +b[1];
    return out;
  };
  async function myItems() {
    const rows = await all('files');
    return rows.filter(([k]) => String(k).startsWith('idb:my/')).map(([k, v]) => ({
      path: k, name: v.name, cat: 'My sounds', type: /bpm|loop/i.test(v.name) ? 'loop' : 'oneshot', pack: 'My sounds', packId: 'user', ...parseName(v.name),
    })).sort((a, b) => a.name.localeCompare(b.name));
  }
  async function getLibrary() {
    const b = await loadBase();
    const lib = b.library;
    let mine = [];
    try { mine = await myItems(); } catch (e) { /* no storage (private window): only the built-in sounds */ }
    const over = (await get('kv', 'packUpdates').catch(() => null)) || {};
    const items = lib.items.map((it) => (over[it.path] ? { ...it, ...over[it.path] } : it));
    const done = over.__analyzed || [];
    const packs = lib.packs.map((p) => (done.includes(p.id) ? { ...p, analyzed: true } : p));
    return { soundsRoot: lib.soundsRoot, libRoot: lib.libRoot, items: [...items, ...mine], packs };
  }
  async function readSound(p) {
    p = String(p || '');
    if (p.startsWith('idb:')) {
      const v = await get('files', p);
      if (!v) throw new Error('This sound is not in this browser any more: ' + p.slice(7));
      return new Uint8Array(v.bytes);
    }
    const b = await loadBase();
    const at = b.index[p];
    if (at) {
      const buf = await bundle(at[0], b.bundles[at[0]]);
      return new Uint8Array(buf, at[1], at[2]).slice();
    }
    // anything else (the demo beats, a sound next to the page) is fetched as it is
    const r = await fetch(p);
    if (!r.ok) throw new Error('Sound not found: ' + p);
    return new Uint8Array(await r.arrayBuffer());
  }
  async function storeSound(name, bytes) {
    const n = clean(name.replace(/\.[^.]+$/, ''));
    let key = 'idb:my/' + n, k = 2;
    while (await get('files', key)) key = `idb:my/${n} ${k++}`;
    await put('files', key, { name: key.slice(7), bytes: bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), at: Date.now() });
    return key;
  }

  // ---------- files from the computer ----------
  const picked = new Map();
  let pickN = 0;
  function pathForFile(file) {
    const id = 'file:' + (++pickN) + '/' + file.name;
    picked.set(id, file);
    return id;
  }
  function pickFiles(accept, multiple) {
    return new Promise((res) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept;
      inp.multiple = !!multiple;
      inp.style.display = 'none';
      let done = false;
      const finish = (v) => { if (done) return; done = true; inp.remove(); res(v); };
      inp.addEventListener('change', () => finish([...inp.files]));
      inp.addEventListener('cancel', () => finish([]));
      document.body.append(inp);
      inp.click();
    });
  }
  async function importFiles(files) {
    const imported = [];
    for (const f of files) {
      if (!AUDIO.test(f.name)) continue;
      imported.push(await storeSound(f.name, await f.arrayBuffer()));
    }
    return imported;
  }

  // ---------- downloads ----------
  function download(bytes, name, mime) {
    const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return name;
  }

  // ---------- songs ----------
  function summary(json, time) {
    try {
      const d = JSON.parse(json);
      const tr = d.tracks || [];
      return { time, tracks: tr.length, clips: tr.reduce((a, t) => a + (t.clips || []).length, 0), bpm: d.bpm, title: d.name, end: Math.max(64, ...tr.flatMap((t) => (t.clips || []).map((c) => (c.start || 0) + (c.length || 0)))) };
    } catch (e) { return { time }; }
  }
  async function saveProject({ json, filePath, saveAs, name }) {
    const safe = clean(name || 'My song');
    const key = filePath && String(filePath).startsWith('song:') && !saveAs ? String(filePath) : 'song:' + safe;
    try { await put('songs', key, { json, time: Date.now() }); } catch (e) { return { error: 'error', detail: 'This browser did not let Beatnivo save. Use Save as to download the song file.' }; }
    if (saveAs) download(json, safe + '.mvk', 'application/json');
    return { path: key, audio: { copied: 0, files: 0, folder: null } };
  }
  async function readSong(key) {
    const v = await get('songs', key);
    return v ? { filePath: key, json: v.json } : null;
  }

  // ---------- the bridge the studio uses ----------
  let closeHandler = null;
  window.addEventListener('beforeunload', (e) => {
    try { if (window.MV && MV.S && MV.S.dirty) { e.preventDefault(); e.returnValue = ''; } } catch (er) { /* ok */ }
  });
  const fsCbs = [];
  document.addEventListener('fullscreenchange', () => fsCbs.forEach((cb) => cb(!!document.fullscreenElement)));

  window.api = {
    // window: the browser's own full screen
    toggleFullscreen: async (on) => {
      const want = on == null ? !document.fullscreenElement : !!on;
      try { if (want && !document.fullscreenElement) await document.documentElement.requestFullscreen(); else if (!want && document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* not allowed here */ }
      return !!document.fullscreenElement;
    },
    isFullscreen: async () => !!document.fullscreenElement,
    onFullscreen: (cb) => fsCbs.push(cb),
    flushStorage: async () => true,
    // library
    getLibrary,
    readSound,
    importDialog: async () => {
      const files = await pickFiles('audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aif,.aiff', true);
      if (!files.length) return null;
      return { imported: await importFiles(files), library: await getLibrary() };
    },
    importPaths: async (paths) => {
      const files = (paths || []).map((p) => picked.get(p)).filter(Boolean);
      return { imported: await importFiles(files), library: await getLibrary() };
    },
    pathForFile,
    openUserFolder: async () => { if (window.MV && MV.toast) MV.toast('In the browser, your own sounds are kept inside Beatnivo: find them under My sounds.'); },
    // songs
    saveProject,
    openProject: async () => {
      const [f] = await pickFiles('.mvk,.json,application/json', false);
      if (!f) return null;
      return { filePath: f.name, json: await f.text() };
    },
    recentProjects: async () => {
      const rows = await all('songs').catch(() => []);
      return rows.sort((a, b) => b[1].time - a[1].time).slice(0, 16).map(([k, v]) => ({ path: k, name: k.slice(5), ...summary(v.json, v.time) }));
    },
    openRecent: (p) => readSong(p),
    appVersion: async () => (WEB.version || '1.18.0') + ' (web)',
    audioMeta: async () => ({}),
    saveBackup: async (json, name) => {
      const key = new Date().toISOString() + ' ' + clean(name || 'Song');
      await put('backups', key, json);
      const keys = (await all('backups')).map(([k]) => k).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - 20))) await del('backups', k);
      return true;
    },
    listBackups: async () => (await all('backups').catch(() => [])).sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([k, json]) => ({ file: k, name: k.replace(/^\S+ /, ''), ...summary(json, Date.parse(k.split(' ')[0]) || Date.now()) })),
    readBackup: async (file) => (await get('backups', file)) || null,
    autosaveWrite: async (json) => { try { await put('kv', 'autosave', { json, time: Date.now() }); return { ok: true }; } catch (e) { return { ok: false, why: 'error', detail: String(e && e.message || e) }; } },
    autosaveRead: async () => { try { return (await get('kv', 'autosave')) || null; } catch (e) { return null; } },
    allowProject: async () => true,
    findFiles: async () => { if (window.MV && MV.toast) MV.toast('In the browser, add missing sounds with Import under My sounds.'); return null; },
    // exports are downloaded
    exportWav: async ({ bytes, name }) => download(bytes, clean(name) + '.wav', 'audio/wav'),
    exportFile: async ({ bytes, name, kind }) => download(bytes, clean(name) + '.' + (kind || 'wav'), kind === 'mp3' ? 'audio/mpeg' : kind === 'mid' ? 'audio/midi' : 'audio/wav'),
    pickExportFolder: async (name) => 'download:' + clean(name),
    writeExportFile: async (dir, file, bytes) => download(bytes, String(dir).replace(/^download:/, '') + ' - ' + file, 'audio/wav'),
    showFile: async () => { if (window.MV && MV.toast) MV.toast('The file is in your Downloads folder.'); },
    systemDark: async () => matchMedia('(prefers-color-scheme: dark)').matches,
    confirmClose: async () => 'close',
    onCloseRequested: (fn) => { closeHandler = fn; },
    setZoom: async () => {},
    toggleDevTools: async () => {},
    // sound packs: the ones on this page are there already; adding more needs the Windows app
    importPacks: async () => ({ ids: [], errors: ['Adding sound packs needs the Beatnivo app for Windows (free at beatnivo.com).'] }),
    installBundled: async () => ({ ids: [], errors: [] }),
    importPacksDropped: async () => ({ ids: [], errors: ['Adding sound packs needs the Beatnivo app for Windows (free at beatnivo.com).'] }),
    updatePack: async (id, updates, analyzed) => {
      // what the studio learns about a sound (tempo, key …) is kept in this browser
      const over = (await get('kv', 'packUpdates').catch(() => null)) || {};
      for (const u of updates || []) {
        if (!u || !u.rel) continue;
        const k = `pack:${id}/${u.rel}`, v = {};
        for (const f of ['bpm', 'key', 'dur', 'type', 'an']) if (u[f] !== undefined) v[f] = u[f];
        over[k] = { ...(over[k] || {}), ...v };
      }
      if (analyzed) { const done = over.__analyzed || []; if (!done.includes(id)) done.push(id); over.__analyzed = done; }
      (WEB.onPackUpdate || (() => {}))(id, updates, analyzed);
      await put('kv', 'packUpdates', over).catch(() => {});
      return true;
    },
    setPackLicense: async () => true,
    packLicenseText: async () => '',
    openPackFolder: async () => {},
    removePack: async () => { if (window.MV && MV.toast) MV.toast('The sound packs on this page can not be removed.'); return false; },
    onPackProgress: () => {},
    // recordings and bounced sounds go to My sounds
    saveRecording: async (bytes, name) => storeSound(name || 'Recording', bytes),
    // stem separation runs on your computer in the Windows app only
    stemsAvailable: async () => ({ best: false, fast: false, web: true }),
    findStems: async () => null,
    splitStems: async () => { throw new Error('Splitting a song into stems needs the Beatnivo app for Windows.'); },
    cancelStems: async () => {},
    showStems: async () => {},
    onStemProgress: () => {},
  };
})();

// ---------- on a phone or a small window ----------
// The studio needs room (a timeline, a mixer, the piano roll). On a small screen it says so once,
// and you can still go on.
(function () {
  const show = () => {
    if (window.innerWidth >= 900) return;
    try { if (sessionStorage.getItem('bn.small')) return; } catch (e) { /* ok */ }
    const d = document.createElement('div');
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Small screen');
    d.style.cssText = 'position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:24px;background:rgba(10,12,18,.92);color:#eef1f6;font:15px/1.5 system-ui,sans-serif;text-align:center';
    d.innerHTML = '<div style="max-width:360px"><img src="img/app-icon.png" width="64" height="64" alt="" style="border-radius:50%"><h2 style="margin:14px 0 8px;font-size:22px">Beatnivo needs a bigger screen</h2><p style="margin:0 0 18px;color:#b6bfcc">The studio is made for a computer: a timeline, a mixer and a piano roll side by side. Open this page on a computer, or turn your tablet sideways.</p><button type="button" style="font:inherit;padding:10px 18px;border-radius:8px;border:1px solid #5b6b85;background:#22314a;color:#fff;cursor:pointer">Continue anyway</button></div>';
    d.querySelector('button').addEventListener('click', () => { try { sessionStorage.setItem('bn.small', '1'); } catch (e) { /* ok */ } d.remove(); });
    document.body.append(d);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
