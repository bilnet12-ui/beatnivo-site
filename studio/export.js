'use strict';
// Export: the song (or the loop) as WAV (16 or 24 bit), MP3, one WAV per track (stems) or MIDI.

(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s) => document.querySelector(s);
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('mv:export') || '{}'); } catch (e) { return {}; } },
    set(v) { try { localStorage.setItem('mv:export', JSON.stringify(v)); } catch (e) { /* ok */ } },
  };
  const DEFAULTS = { format: 'wav', bits: 16, kbps: 320, range: 'song' };

  // ---------- the part of the song ----------
  function rangeOf(P, which) {
    const end = MV.songEnd(P);
    const L = P.loop;
    if (which === 'loop' && L && L.end > L.start) return { from: L.start, to: L.end, tail: 3, loop: true };
    return { from: 0, to: end, tail: 3, loop: false };
  }
  const barsText = (r) => `bars ${Math.floor(r.from / SPB) + 1}–${Math.ceil(r.to / SPB)}`;

  // ---------- busy box ----------
  const busy = {
    show(text) { $('#busy').hidden = false; $('#busyText').textContent = text; $('#busyBar').style.width = '3%'; },
    at(f, text) { $('#busyBar').style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; if (text) $('#busyText').textContent = text; },
    hide() { $('#busy').hidden = true; },
  };
  const yieldUi = () => new Promise((r) => setTimeout(r, 0));

  // ---------- MP3 (LAME, loaded the first time it is needed) ----------
  let lameLoad = null;
  function loadLame() {
    if (window.lamejs) return Promise.resolve();
    if (!lameLoad) {
      lameLoad = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'lib/lame.min.js';
        s.onload = () => resolve();
        s.onerror = () => { lameLoad = null; reject(new Error('The MP3 encoder could not be loaded')); };
        document.head.append(s);
      });
    }
    return lameLoad;
  }
  MV.encodeMp3 = async (buf, kbps, onProgress) => {
    await loadLame();
    const ch = Math.min(2, buf.numberOfChannels);
    const enc = new window.lamejs.Mp3Encoder(ch, buf.sampleRate, kbps || 320);
    const L = buf.getChannelData(0);
    const R = ch > 1 ? buf.getChannelData(1) : L;
    const block = 1152 * 16;
    const toI16 = (src, a, n) => {
      const o = new Int16Array(n);
      for (let i = 0; i < n; i++) { let x = src[a + i]; x = x < -1 ? -1 : x > 1 ? 1 : x; o[i] = x < 0 ? x * 32768 : x * 32767; }
      return o;
    };
    const parts = [];
    let size = 0;
    for (let i = 0, k = 0; i < L.length; i += block, k++) {
      const n = Math.min(block, L.length - i);
      const d = ch > 1 ? enc.encodeBuffer(toI16(L, i, n), toI16(R, i, n)) : enc.encodeBuffer(toI16(L, i, n));
      if (d.length) { parts.push(d); size += d.length; }
      if (k % 12 === 0) { if (onProgress) onProgress(i / L.length); await yieldUi(); }
    }
    const last = enc.flush();
    if (last.length) { parts.push(last); size += last.length; }
    const out = new Uint8Array(size);
    let o = 0;
    for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.length), o); o += p.length; }
    return out;
  };

  // ---------- MIDI ----------
  // General MIDI sounds for the built-in instruments and drum rows, so the file plays sensibly in
  // other programs too.
  const GM_PROGRAM = { 'Deep Bass': 38, 'Sub Bass': 38, Stab: 62, 'Warm Pad': 89, Pluck: 45, Keys: 4, Lead: 80, Organ: 16 };
  function gmDrum(name, row) {
    const n = String(name || '').toLowerCase();
    if (/kick|bd|bass ?drum/.test(n)) return 36;
    if (/snare|sd/.test(n)) return 38;
    if (/clap/.test(n)) return 39;
    if (/open/.test(n) && /hat|hh/.test(n)) return 46;
    if (/hat|hh/.test(n)) return 42;
    if (/rim/.test(n)) return 37;
    if (/shaker|maraca/.test(n)) return 70;
    if (/tom/.test(n)) return 45;
    if (/crash/.test(n)) return 49;
    if (/ride/.test(n)) return 51;
    if (/cow/.test(n)) return 56;
    if (/tamb/.test(n)) return 54;
    return 36 + row;
  }

  MV.buildMidi = (P, r) => {
    const PPQ = 480;
    const T = PPQ / 4; // ticks per step
    const anySolo = P.tracks.some((t) => t.solo);
    const tracks = P.tracks.filter((t) => (t.type === 'synth' || t.type === 'sampler' || t.type === 'drums') && !t.mute && (!anySolo || t.solo));
    const bytes = [];
    const str = (s) => [...new TextEncoder().encode(s)];
    const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const vlq = (n) => { n = Math.max(0, Math.round(n)); const out = [n & 127]; while ((n >>= 7)) out.unshift((n & 127) | 128); return out; };
    const chunk = (type, data) => [...str(type), ...u32(data.length), ...data];
    const trackChunk = (events) => {
      events.sort((a, b) => a.tick - b.tick || a.order - b.order);
      const data = [];
      let last = 0;
      for (const e of events) { data.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
      data.push(...vlq(0), 0xff, 0x2f, 0x00);
      return chunk('MTrk', data);
    };
    const swingTicks = (step) => (step % 2 === 1 ? P.swing * 0.5 * T : 0);
    // tempo, time signature and the song's name
    const usPerBeat = Math.round(60000000 / P.bpm);
    const head = [
      { tick: 0, order: 0, data: [0xff, 0x03, ...vlq(str(P.name || 'Song').length), ...str(P.name || 'Song')] },
      { tick: 0, order: 0, data: [0xff, 0x51, 0x03, (usPerBeat >> 16) & 255, (usPerBeat >> 8) & 255, usPerBeat & 255] },
      { tick: 0, order: 0, data: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    ];
    const chunks = [trackChunk(head)];
    let ch = 0;
    let notes = 0;
    for (const t of tracks) {
      const drums = t.type === 'drums';
      const c0 = drums ? 9 : ch;
      if (!drums) { ch = ch + 1 === 9 ? 10 : (ch + 1) % 16; }
      const ev = [{ tick: 0, order: 0, data: [0xff, 0x03, ...vlq(str(t.name).length), ...str(t.name)] }];
      if (!drums) ev.push({ tick: 0, order: 1, data: [0xc0 | c0, t.type === 'synth' ? (GM_PROGRAM[t.preset] || 0) : 0] });
      const vol = Math.max(0, Math.min(127, Math.round((t.vol / 1.2) * 127)));
      ev.push({ tick: 0, order: 1, data: [0xb0 | c0, 7, vol] });
      const add = (startTick, lenTicks, note, vel) => {
        const n = Math.max(0, Math.min(127, Math.round(note)));
        const v = Math.max(1, Math.min(127, Math.round(vel * 127)));
        ev.push({ tick: startTick, order: 3, data: [0x90 | c0, n, v] });
        ev.push({ tick: startTick + Math.max(1, lenTicks), order: 2, data: [0x80 | c0, n, 0] });
        notes++;
      };
      for (const c of t.clips) {
        const a = Math.max(c.start, Math.floor(r.from));
        const b = Math.min(c.start + c.length, r.to);
        for (let step = a; step < b; step++) {
          const local = step - c.start + (c.offset || 0);
          const base = (step - r.from) * T + swingTicks(step);
          if (drums) {
            const ps = ((local % c.patLen) + c.patLen) % c.patLen;
            t.kit.forEach((k, i) => {
              const row = c.pattern[i];
              if (!row || !row[ps]) return;
              add(base, T / 2, gmDrum(k.name, i), Math.min(1, (k.vol || 0.8) * (row[ps] > 1 ? 1.25 : 1) * 0.95));
            });
          } else {
            const L = c.loopLen || c.length;
            const ps = ((local % L) + L) % L;
            const clipEnd = Math.min(c.start + c.length, r.to);
            for (const n of c.notes || []) {
              if (Math.floor(n.s) !== ps) continue;
              const frac = n.s - ps;
              const len = Math.min(n.l, clipEnd - step - frac);
              if (len <= 0) continue;
              add(base + frac * T, len * T, n.p, n.v == null ? 0.8 : n.v);
            }
          }
        }
      }
      chunks.push(trackChunk(ev));
    }
    bytes.push(...chunk('MThd', [0, 1, (chunks.length >> 8) & 255, chunks.length & 255, (PPQ >> 8) & 255, PPQ & 255]));
    for (const c of chunks) bytes.push(...c);
    return { bytes: new Uint8Array(bytes), tracks: tracks.length, notes, audioLeftOut: P.tracks.filter((t) => t.type === 'audio' && !t.mute).length };
  };

  // ---------- running an export ----------
  const fileName = (s) => String(s || 'Track').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Track';
  async function run(opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const P = S.P;
    if (!MV.songEnd(P)) { MV.toast('The song is empty. Add something first.'); return null; }
    if (S.player.playing) MV.togglePlay();
    const r = rangeOf(P, o.range);
    if (r.to <= r.from) { MV.toast('There is nothing to export in that part of the song.'); return null; }
    const name = P.name + (r.loop ? ` (${barsText(r)})` : '');
    let path = null;
    try {
      if (o.format === 'midi') {
        const m = MV.buildMidi(P, r);
        if (!m.notes) { MV.toast('There are no notes to export as MIDI. MIDI holds notes from instrument, sampler and drum tracks, not audio.', 6000); return null; }
        path = await window.api.exportFile({ bytes: m.bytes, name, kind: 'mid' });
        if (path) MV.toast(`Exported ${path.split(/[\\/]/).pop()}: ${m.tracks} ${m.tracks === 1 ? 'track' : 'tracks'}, ${m.notes} notes.` + (m.audioLeftOut ? ` Audio tracks are not in a MIDI file.` : ''), 6000);
      } else if (o.format === 'stems') {
        const anySolo = P.tracks.some((t) => t.solo);
        const list = P.tracks.filter((t) => t.clips.length && !t.mute && (!anySolo || t.solo));
        if (!list.length) { MV.toast('No track has anything to export.'); return null; }
        const dir = await window.api.pickExportFolder(name);
        if (!dir) return null;
        busy.show('Exporting stems…');
        await MV.preloadProject(P);
        let i = 0;
        for (const t of list) {
          busy.at(i / list.length, `Exporting ${t.name} (${i + 1} of ${list.length})…`);
          const solo = JSON.parse(JSON.stringify(P));
          solo.tracks.forEach((x) => { x.solo = false; x.mute = x.id !== t.id; });
          const buf = await MV.renderSong(solo, (p) => busy.at((i + p) / list.length), r);
          const wav = MV.encodeWav(buf, { bits: o.bits });
          await window.api.writeExportFile(dir, `${String(i + 1).padStart(2, '0')} ${fileName(t.name)}.wav`, new Uint8Array(wav));
          i++;
          await yieldUi();
        }
        path = dir;
        MV.toast(`Exported ${list.length} stems to the folder ${dir.split(/[\\/]/).pop()}.`, 5000);
      } else {
        busy.show('Exporting the song…');
        await MV.preloadProject(P);
        const buf = await MV.renderSong(P, (p) => busy.at(p * (o.format === 'mp3' ? 0.6 : 0.95)), r.loop ? r : undefined);
        let bytes;
        if (o.format === 'mp3') {
          busy.at(0.6, 'Making the MP3…');
          bytes = await MV.encodeMp3(buf, o.kbps, (p) => busy.at(0.6 + p * 0.38));
        } else {
          busy.at(0.96, 'Saving…');
          bytes = new Uint8Array(MV.encodeWav(buf, { bits: o.bits }));
        }
        busy.hide();
        path = await window.api.exportFile({ bytes, name, kind: o.format === 'mp3' ? 'mp3' : 'wav' });
        if (path) MV.toast('Exported ' + path.split(/[\\/]/).pop(), 4000);
      }
      if (path) {
        MV.emit('export', path);
        window.api.showFile(path);
      }
      return path;
    } catch (e) {
      console.error(e);
      MV.toast('The export failed: ' + e.message, 5000);
      return null;
    } finally {
      busy.hide();
    }
  }

  // ---------- the dialog ----------
  function openDialog() {
    if (!MV.songEnd(S.P)) { MV.toast('The song is empty. Add something first.'); return; }
    const o = Object.assign({}, DEFAULTS, store.get());
    const body = MV.dialog('Export', 560);
    body.classList.add('export-dlg');
    const L = S.P.loop;
    const loopOk = L && L.end > L.start;
    const what = MV.dlgRow('Format', null, MV.segmented([['wav', 'WAV'], ['mp3', 'MP3'], ['stems', 'Stems'], ['midi', 'MIDI']], o.format, (v) => { o.format = v; refresh(); }));
    const qual = document.createElement('div');
    const part = MV.dlgRow('Part of the song', loopOk ? null : 'Mark a loop on the ruler to export only those bars.', MV.segmented(loopOk ? [['song', 'Whole song'], ['loop', `Loop: ${barsText({ from: L.start, to: L.end })}`]] : [['song', 'Whole song']], loopOk ? o.range : 'song', (v) => { o.range = v; }));
    if (!loopOk) o.range = 'song';
    const note = document.createElement('p');
    note.className = 'dlg-text export-note';
    body.append(what, qual, part, note);
    const foot = document.createElement('div');
    foot.className = 'dlg-buttons';
    const cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => MV.closeDialog());
    const go = document.createElement('button');
    go.className = 'btn primary';
    go.id = 'exportGo';
    go.textContent = 'Export';
    go.addEventListener('click', async () => {
      store.set(o);
      MV.closeDialog();
      await run(o);
    });
    foot.append(cancel, go);
    body.append(foot);
    const INFO = {
      wav: 'A WAV file sounds exactly like the song. 16-bit fits everywhere (CD quality); 24-bit keeps more detail for mixing or mastering elsewhere.',
      mp3: 'An MP3 file is about a tenth of the size of a WAV, for sharing and uploading. 320 kbps sounds almost like the WAV.',
      stems: 'One WAV file per track, all the same length, in a new folder. For remixing or mixing in another program. Muted tracks are left out.',
      midi: 'The notes of your instrument, sampler and drum tracks, with tempo, for other music programs. Audio tracks and the sounds themselves are not in a MIDI file.',
    };
    function refresh() {
      qual.replaceChildren();
      if (o.format === 'wav' || o.format === 'stems') qual.append(MV.dlgRow('Quality', null, MV.segmented([[16, '16-bit'], [24, '24-bit']], o.bits, (v) => { o.bits = v; })));
      else if (o.format === 'mp3') qual.append(MV.dlgRow('Quality', null, MV.segmented([[320, '320 kbps'], [192, '192 kbps']], o.kbps, (v) => { o.kbps = v; })));
      note.textContent = INFO[o.format];
      go.textContent = o.format === 'stems' ? 'Choose a folder…' : 'Export…';
    }
    refresh();
  }

  // Ctrl+E and File > Export open the dialog; with options it exports right away (tests, tutorial)
  MV.exportSong = (opts) => (opts ? run(opts) : openDialog());
  MV.exportRange = rangeOf;
})(window.MV);
