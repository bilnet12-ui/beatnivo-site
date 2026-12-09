'use strict';
// Spela live med MIDI-keyboard eller datorns tangentbord, och spela in det man spelar till klipp.
// Instrument- och samplerspår får noter; trumspår får slag i trummönstret (C1 = första raden).

(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s) => document.querySelector(s);
  const live = (MV.live = {});
  const held = new Map();
  let access = null;
  let hinted = false;

  S.rec = { armed: false, notes: new Map(), hits: [] };

  function targetTrack() {
    const ok = (t) => t && (t.type === 'synth' || t.type === 'sampler' || t.type === 'drums');
    const t = S.trackId && MV.findTrack(S.trackId);
    if (ok(t)) return t;
    const e = S.edit && MV.findTrack(S.edit.trackId);
    return ok(e) ? e : null;
  }
  live.targetTrack = targetTrack;
  const recording = () => S.rec.armed && S.player.playing;

  // Notes are kept per source ('kbd', or 'midi:<device id>') so that one keyboard being unplugged,
  // or its sustain pedal, only affects its own notes.
  const sustain = new Map(); // source -> pedal down
  const sustained = new Map(); // key -> note let go while the pedal was down
  const keyOf = (src, note) => src + '|' + note;
  const releaseEntry = (h, at) => {
    const G = S.player.G;
    if (h.voice && h.voice.release && G) h.voice.release(at != null ? at : G.ctx.currentTime + 0.003);
    if (h.recStart != null && recording()) addRecNote(h, S.player.audibleStep ? S.player.audibleStep() : S.player.currentStep());
    h.recStart = null;
  };
  const recPos = () => (S.player.audibleStep ? S.player.audibleStep() : S.player.currentStep());

  live.noteOn = (note, vel = 0.8, src = 'kbd') => {
    // 1.16: the lobby (start page, setup, intro) plays nothing: the studio's instruments are off
    if (MV.inLobby && MV.inLobby()) return;
    const t = targetTrack();
    MV.emit('note', { note, src, track: t });
    flashMidi();
    if (!t) {
      if (!hinted) { MV.toast('Select an instrument, sampler or drum track to play it.'); hinted = true; }
      return;
    }
    const k = keyOf(src, note);
    if (held.has(k)) live.noteOff(note, src);
    // the same note again while the pedal holds the old one: the old one stops
    if (sustained.has(k)) { releaseEntry(sustained.get(k)); sustained.delete(k); }
    if (t.type === 'drums') {
      const row = src === 'kbd' ? note - 12 * (S.kbdOct + 1) : note - 36;
      const kit = t.kit[row];
      if (!kit) return;
      S.player.previewKit(S.P, t, kit);
      if (recording()) S.rec.hits.push({ t, row, step: recPos(), vel });
      return;
    }
    const G = S.player.ensure(S.P);
    G.sync();
    const voice = G.startVoice(t, note, vel, G.ctx.currentTime + 0.003, null);
    held.set(k, { voice, t, note, vel, src, recStart: recording() ? recPos() : null });
  };

  live.noteOff = (note, src = 'kbd') => {
    const k = keyOf(src, note);
    const h = held.get(k);
    if (!h) return;
    held.delete(k);
    // the sustain pedal is down: the note rings on until the pedal comes up
    if (sustain.get(src)) { sustained.set(k, h); return; }
    releaseEntry(h);
  };

  live.setSustain = (src, down) => {
    if (down) { sustain.set(src, true); return; }
    sustain.delete(src);
    for (const [k, h] of [...sustained]) if (h.src === src) { sustained.delete(k); releaseEntry(h); }
  };

  // Lägger in en ton i inspelningen (används av note repeat i samplern)
  live.isRecording = () => recording();
  live.recordNote = (t, note, vel, s, e) => {
    if (!recording() || !t) return;
    const list = S.rec.notes.get(t.id) || [];
    list.push({ p: note, s, e: Math.max(e, s + 0.25), v: Math.round(vel * 100) / 100 });
    S.rec.notes.set(t.id, list);
  };

  // Stops every note that is held or sustained (or only those of one source). Used by Stop when
  // the song is already stopped, Esc, leaving the window, a keyboard being unplugged and the
  // MIDI messages All Notes Off and All Sound Off.
  live.allOff = (src) => {
    const mine = (h) => !src || h.src === src || (src === 'midi' && String(h.src).startsWith('midi:'));
    for (const [k, h] of [...held]) if (mine(h)) { held.delete(k); releaseEntry(h); }
    for (const [k, h] of [...sustained]) if (mine(h)) { sustained.delete(k); releaseEntry(h); }
    for (const s2 of [...sustain.keys()]) if (!src || s2 === src || (src === 'midi' && s2.startsWith('midi:'))) sustain.delete(s2);
  };
  live.heldCount = () => held.size + sustained.size;

  function addRecNote(h, endStep) {
    let end = endStep;
    if (end <= h.recStart) end = h.recStart + 1; // loopen hann börja om
    const list = S.rec.notes.get(h.t.id) || [];
    list.push({ p: h.note, s: h.recStart, e: end, v: Math.round(h.vel * 100) / 100 });
    S.rec.notes.set(h.t.id, list);
  }

  // ---------- Inspelning ----------
  live.setArmed = (on) => {
    if (on === S.rec.armed) return;
    if (!on) {
      finishRecording();
      S.rec.armed = false;
    } else {
      const t = targetTrack();
      const sel = S.trackId && MV.findTrack(S.trackId);
      // an audio track is selected: Record does not quietly go to another track
      if (!t || (sel && sel.type === 'audio')) {
        if (sel && sel.type === 'audio') MV.toast('Record plays notes into instrument, sampler and drum tracks. To record your voice or an instrument with the microphone, open the Sampler (F2) and press Record there.', 7000);
        else MV.toast('Select an instrument, sampler or drum track first, then press Record to play notes into it.', 5000);
        return;
      }
      S.rec.armed = true;
      S.rec.notes = new Map();
      S.rec.hits = [];
      if (!S.player.playing) MV.togglePlay();
      MV.toast('Recording on ' + t.name + '. Press record again or stop when you are done.', 3500);
    }
    syncRecBtn();
  };

  function finishRecording() {
    // avsluta toner som fortfarande hålls
    for (const h of [...held.values(), ...sustained.values()]) {
      if (h.recStart != null) addRecNote(h, recPos());
      h.recStart = null;
    }
    const notes = S.rec.notes;
    const hits = S.rec.hits;
    S.rec.notes = new Map();
    S.rec.hits = [];
    if (!notes.size && !hits.length) return;
    let count = 0;
    MV.change(() => {
      const q = S.recQuant == null ? 1 : S.recQuant;
      for (const [tid, list] of notes) {
        const t = MV.findTrack(tid);
        if (!t || !list.length) continue;
        const start = Math.floor(Math.min(...list.map((n) => n.s)) / SPB) * SPB;
        const endS = Math.ceil(Math.max(...list.map((n) => n.e)) / SPB) * SPB;
        const len = Math.max(SPB, endS - start);
        const rnd = (v) => (q ? Math.round(v / q) * q : Math.round(v * 4) / 4);
        const ns = list.map((n) => {
          const s0 = Math.max(0, Math.min(len - 0.25, rnd(n.s - start)));
          return { p: n.p, s: s0, l: Math.max(q || 0.25, Math.min(len - s0, rnd(n.e - n.s))), v: n.v };
        });
        const c = MV.newClip(t, start, len, { notes: ns, loopLen: len, name: 'Recording' });
        t.clips.push(c);
        S.edit = { trackId: t.id, clipId: c.id };
        S.sel = new Set([c.id]);
        count += ns.length;
      }
      for (const h of hits) {
        const step = Math.round(h.step);
        let c = h.t.clips.find((x) => step >= x.start && step < x.start + x.length);
        if (!c) {
          const bar = Math.floor(step / SPB) * SPB;
          c = MV.newClip(h.t, bar, SPB * 4, { name: 'Recording' });
          h.t.clips.push(c);
        }
        const ps = ((((step - c.start + (c.offset || 0)) % c.patLen) + c.patLen) % c.patLen);
        if (!c.pattern[h.row]) c.pattern[h.row] = new Array(c.patLen).fill(0);
        c.pattern[h.row][ps] = h.vel > 0.9 ? 2 : 1;
        count++;
      }
    });
    MV.toast(`Recorded ${count} ${count === 1 ? 'note' : 'notes'}. Ctrl+Z undoes it.`);
  }

  // Inspelningen avslutas när uppspelningen stoppas
  const origStop = S.player.stop.bind(S.player);
  S.player.stop = (resetTo) => {
    if (S.player.playing && S.rec.armed) {
      live.allOff();
      finishRecording();
      S.rec.armed = false;
      setTimeout(syncRecBtn, 0);
    }
    return origStop(resetTo);
  };

  function syncRecBtn() {
    const b = $('#recBtn');
    if (b) b.classList.toggle('on', S.rec.armed);
  }
  live.syncRecBtn = syncRecBtn;

  // ---------- MIDI-enheter ----------
  let flashT = 0;
  function flashMidi() {
    const b = $('#midiBtn');
    if (!b) return;
    b.classList.add('hit');
    clearTimeout(flashT);
    flashT = setTimeout(() => b.classList.remove('hit'), 120);
  }

  function devices() {
    return access ? [...access.inputs.values()].filter((i) => i.state !== 'disconnected') : [];
  }

  function updateIndicator() {
    const b = $('#midiBtn');
    if (!b) return;
    const d = devices();
    b.classList.toggle('on', d.length > 0);
    b.title = d.length ? 'MIDI: ' + d.map((x) => x.name).join(', ') : 'No MIDI keyboard connected';
  }

  function onMessage(e) {
    const [st, a, b] = e.data;
    const type = st & 0xf0;
    const src = 'midi:' + ((e.target && e.target.id) || 'in');
    if (type === 0x90 && b > 0) live.noteOn(a, b / 127, src);
    else if (type === 0x80 || (type === 0x90 && b === 0)) live.noteOff(a, src);
    else if (type === 0xb0) {
      if (a === 64) live.setSustain(src, b >= 64); // sustain pedal
      else if (a === 120 || a === 123) live.allOff(src); // All Sound Off, All Notes Off
      else if (a === 121) live.setSustain(src, false); // Reset All Controllers
    }
  }
  live.midiMessage = onMessage;

  MV.initMidi = async () => {
    const b = $('#midiBtn');
    if (b) {
      b.addEventListener('click', (e) => {
        const d = devices();
        MV.menu(e.currentTarget, [
          ...(d.length ? d.map((x) => ({ label: 'Connected: ' + x.name, run: () => {} })) : [{ label: 'No MIDI keyboard found', run: () => {} }]),
          '-',
          { label: (S.recQuant === 0 ? '  ' : '✓ ') + 'Quantize recording to 1/16', run: () => { S.recQuant = S.recQuant === 0 ? 1 : 0; } },
          { label: 'How do I play?', run: () => MV.toast('Select a track and play your keyboard. Drum tracks: C1 and up are the drum kit rows. Record with the red button.', 6000) },
        ]);
      });
    }
    if (!navigator.requestMIDIAccess) { updateIndicator(); return; }
    try {
      access = await navigator.requestMIDIAccess({ sysex: false });
      const attach = () => {
        for (const inp of access.inputs.values()) inp.onmidimessage = onMessage;
        updateIndicator();
      };
      access.onstatechange = (e) => {
        // a keyboard that is unplugged never sends its note-offs: stop its notes now
        const p = e && e.port;
        if (p && p.type === 'input' && p.state === 'disconnected') {
          live.allOff('midi:' + p.id);
          MV.toast('MIDI keyboard disconnected: ' + (p.name || 'keyboard'), 3000);
        }
        attach();
      };
      attach();
    } catch (e) {
      updateIndicator();
    }
  };
})(window.MV);
