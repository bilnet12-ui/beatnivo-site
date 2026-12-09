'use strict';
// Workspaces and your own keyboard shortcuts (Studio and Professional).
//
// A workspace is a named arrangement of the studio: which panels are open, how wide and tall they
// are, where floating panels sit, the track height and the zoom. Three come with the app (Arrange,
// Edit, Mix); you can save your own, switch with a click or a shortcut, rename and delete them.
// Each work mode keeps its own workspaces and its own shortcuts (mv:ws:<mode>, mv:keys:<mode>), so
// nothing you set up in Professional changes Studio, and Essential stays simple.

(function (MV) {
  const S = MV.S;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* not saved */ } },
  };
  const MAX_WS = 12;
  const on = () => S.mode === 'studio' || S.mode === 'professional';
  const wsKey = () => 'mv:ws:' + S.mode;
  const keysKey = () => 'mv:keys:' + S.mode;

  // ---------- workspaces ----------
  // the ones that come with the app change only the panels, never your widths
  const BUILTIN = [
    { id: 'arrange', name: 'Arrange', tip: 'The timeline gets the room: library open, inspector and bottom panel closed', apply: (L) => Object.assign(L, { leftOpen: true, rightOpen: false, bottomOpen: false, bottomMax: false }) },
    { id: 'edit', name: 'Edit', tip: 'The note and drum editor open below, the inspector beside it', apply: (L) => Object.assign(L, { rightOpen: true, bottomOpen: true, bottomMax: false }), then: () => MV.showEditor() },
    { id: 'mix', name: 'Mix', tip: 'The mixer open and tall, the library closed', apply: (L) => Object.assign(L, { leftOpen: false, bottomOpen: true, bottomMax: false, bottomH: Math.max(L.bottomH || 0, Math.round(window.innerHeight * 0.48)) }), then: () => MV.showMixer() },
  ];
  const list = () => {
    const v = store.get(wsKey(), []);
    return Array.isArray(v) ? v.filter((w) => w && typeof w.name === 'string' && w.lay && typeof w.lay === 'object').slice(0, MAX_WS) : [];
  };
  const saveList = (v) => store.set(wsKey(), v.slice(0, MAX_WS));

  function useBuiltin(b) {
    if (!MV.workspaceApply) return;
    const lay = JSON.parse(JSON.stringify(MV.layout));
    b.apply(lay);
    MV.workspaceApply({ lay });
    if (b.then) b.then();
    store.set('mv:wsCur:' + S.mode, 'b:' + b.id);
    MV.toast(`Workspace: ${b.name}`, 1600);
  }
  function useSaved(w) {
    MV.workspaceApply(w);
    if (w.tab === 'mixer') MV.showMixer();
    else if (w.tab === 'editor') MV.showEditor();
    store.set('mv:wsCur:' + S.mode, 'u:' + w.name);
    MV.toast(`Workspace: ${w.name}`, 1600);
  }
  function saveAs(name, replace) {
    const snap = MV.workspaceCapture();
    snap.name = name;
    snap.tab = S.btab;
    snap.at = Date.now();
    const v = list().filter((w) => w.name.toLowerCase() !== name.toLowerCase() || !replace);
    if (v.some((w) => w.name.toLowerCase() === name.toLowerCase())) return false;
    v.push(snap);
    saveList(v);
    store.set('mv:wsCur:' + S.mode, 'u:' + name);
    return true;
  }

  function askName(title, start, onOk, check) {
    const body = MV.dialog(title, 420);
    const inp = el('input', 'inp');
    inp.type = 'text';
    inp.maxLength = 40;
    inp.value = start || '';
    inp.setAttribute('aria-label', 'Name');
    const note = el('p', 'dlg-text ws-note');
    const row = el('div', 'dlg-buttons');
    const cancel = el('button', 'btn', 'Cancel');
    const ok = el('button', 'btn primary', 'Save');
    row.append(cancel, ok);
    body.append(inp, note, row);
    const close = () => MV.closeDialog();
    const go = () => {
      const n = inp.value.trim().replace(/\s+/g, ' ');
      if (!n) { note.textContent = 'Give it a name.'; inp.focus(); return; }
      const msg = check ? check(n) : '';
      if (msg) { note.textContent = msg; inp.focus(); return; }
      close();
      onOk(n);
    };
    cancel.addEventListener('click', close);
    ok.addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } e.stopPropagation(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }

  MV.workspaceSave = () => {
    const n = list().length;
    askName('Save workspace', 'Workspace ' + (n + 1), (name) => {
      saveAs(name, false);
      MV.toast(`Saved the workspace “${name}”. Find it under Workspaces in the mode menu.`, 2600);
    }, (name) => {
      if (BUILTIN.some((b) => b.name.toLowerCase() === name.toLowerCase())) return 'That name belongs to a workspace that comes with the app.';
      if (list().some((w) => w.name.toLowerCase() === name.toLowerCase())) return 'You already have a workspace with that name. Use Update in its menu to save over it.';
      if (list().length >= MAX_WS) return `You can keep ${MAX_WS} workspaces. Delete one first.`;
      return '';
    });
  };

  function savedMenu(w, anchor, pos) {
    MV.menu(anchor, [
      { label: w.name, header: true },
      { label: 'Use', run: () => useSaved(w) },
      { label: 'Update with the current layout', run: () => { saveAs(w.name, true); MV.toast(`Updated “${w.name}”`, 1600); } },
      { label: 'Rename…', run: () => askName('Rename workspace', w.name, (name) => {
        const v = list();
        const i = v.findIndex((x) => x.name === w.name);
        if (i >= 0) { v[i].name = name; saveList(v); renameKeys('ws:u:' + w.name, 'ws:u:' + name); }
      }, (name) => (name.toLowerCase() !== w.name.toLowerCase() && (list().some((x) => x.name.toLowerCase() === name.toLowerCase()) || BUILTIN.some((b) => b.name.toLowerCase() === name.toLowerCase())) ? 'That name is taken.' : '')) },
      { label: 'Delete', danger: true, run: () => { saveList(list().filter((x) => x.name !== w.name)); dropKeysFor('ws:u:' + w.name); MV.toast(`Deleted the workspace “${w.name}”`, 1600); } },
    ], pos);
  }

  // the items for the mode menu (and the palette)
  MV.workspaceItems = () => {
    if (!on()) return [];
    const cur = store.get('mv:wsCur:' + S.mode, '');
    const mark = (k) => (cur === k ? '✓ ' : '  ');
    const keyOf = (cmd) => { const m = keymap(); return Object.keys(m).find((c) => m[c] === cmd) || ''; };
    const items = [{ label: 'Workspaces', header: true }];
    for (const b of BUILTIN) items.push({ label: mark('b:' + b.id) + b.name, title: b.tip, kbd: keyOf('ws:b:' + b.id), run: () => useBuiltin(b) });
    for (const w of list()) {
      items.push({ label: mark('u:' + w.name) + w.name, title: 'Your workspace. Right-click for Update, Rename and Delete.', kbd: keyOf('ws:u:' + w.name), run: () => useSaved(w), menu: (pos) => savedMenu(w, null, pos) });
    }
    items.push({ label: '  Save the current layout as a workspace…', run: () => MV.workspaceSave() });
    if (list().length) items.push({ label: '  Manage workspaces…', run: () => manage() });
    return items;
  };

  function manage() {
    const body = MV.dialog('Workspaces', 520);
    body.classList.add('ws-dlg');
    const draw = () => {
      body.querySelectorAll('.ws-list, .ws-empty').forEach((n) => n.remove());
      const v = list();
      if (!v.length) { body.prepend(el('p', 'ws-empty', 'No workspaces of your own yet.')); return; }
      const ul = el('div', 'ws-list');
      for (const w of v) {
        const r = el('div', 'ws-row');
        const nm = el('span', 'ws-name', w.name);
        const when = el('span', 'ws-when num', w.at ? new Date(w.at).toLocaleDateString() : '');
        const use = el('button', 'btn small-btn', 'Use');
        use.addEventListener('click', () => { if (MV.closeDialog) MV.closeDialog(); useSaved(w); });
        const more = el('button', 'btn small-btn', 'More');
        more.setAttribute('aria-haspopup', 'menu');
        more.addEventListener('click', () => { savedMenu(w, more); setTimeout(() => { const ml = $('#menuLayer'); if (ml) { const obs = new MutationObserver(() => { if (ml.hidden) { obs.disconnect(); draw(); } }); obs.observe(ml, { attributes: true }); } }, 0); });
        r.append(nm, when, use, more);
        ul.append(r);
      }
      body.prepend(ul);
    };
    draw();
    body.append(el('p', 'dlg-text ws-note', `Workspaces belong to the ${MV.MODE_INFO[S.mode].name} mode. Each mode keeps its own.`));
  }

  // ---------- your own keyboard shortcuts ----------
  // A shortcut needs Ctrl or Alt (or is F5 to F11), so it never takes a letter you play notes with.
  const RESERVED = new Set(['Ctrl+K', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+S', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+W', 'Ctrl+Q', 'Alt+F4', 'Ctrl+R', 'Ctrl+Shift+I']);
  function comboOf(e) {
    let k = '';
    if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
    else if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
    else if (/^F\d{1,2}$/.test(e.key)) k = e.key;
    else if (/^Numpad\d$/.test(e.code)) k = 'Num' + e.code.slice(6);
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) k = e.key.replace('Arrow', '');
    else if (['Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'BracketLeft', 'BracketRight', 'Backquote', 'Minus', 'Equal'].includes(e.code)) k = e.code;
    if (!k) return '';
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    return [...mods, k].join('+');
  }
  const okCombo = (c) => /(^|\+)(Ctrl|Alt)\+/.test(c) || /^(Shift\+)?F([5-9]|1[01])$/.test(c);
  function keymap() {
    const m = store.get(keysKey(), {});
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  }
  function setKey(combo, cmd) {
    const m = keymap();
    for (const c of Object.keys(m)) if (m[c] === cmd) delete m[c];
    if (combo) m[combo] = cmd;
    store.set(keysKey(), m);
  }
  function renameKeys(from, to) { const m = keymap(); for (const c of Object.keys(m)) if (m[c] === from) m[c] = to; store.set(keysKey(), m); }
  function dropKeysFor(cmd) { const m = keymap(); for (const c of Object.keys(m)) if (m[c] === cmd) delete m[c]; store.set(keysKey(), m); }

  // every command you can give a shortcut: the search's commands, and the workspaces
  function bindable() {
    const out = [];
    for (const c of (MV.paletteCommands ? MV.paletteCommands() : [])) {
      if (c.group === 'Tracks' || c.group === 'Lessons' || c.group === 'Workspaces' || c.id === 'shortcut-editor') continue;
      out.push({ id: 'cmd:' + c.id, label: c.label, group: c.group, kbd: c.kbd, run: c.run });
    }
    for (const b of BUILTIN) out.push({ id: 'ws:b:' + b.id, label: 'Workspace: ' + b.name, group: 'Workspaces', run: () => useBuiltin(b) });
    for (const w of list()) out.push({ id: 'ws:u:' + w.name, label: 'Workspace: ' + w.name, group: 'Workspaces', run: () => useSaved(w) });
    return out;
  }
  MV.userShortcuts = () => (on() ? keymap() : {});

  // called first by the app's key handler: true when one of your shortcuts ran
  MV.userKey = (e) => {
    if (!on() || e.repeat) return false;
    const combo = comboOf(e);
    if (!combo) return false;
    const cmd = keymap()[combo];
    if (!cmd) return false;
    const c = bindable().find((x) => x.id === cmd);
    if (!c) return false;
    e.preventDefault();
    c.run();
    return true;
  };

  MV.openShortcutEditor = () => {
    if (!on()) { MV.toast('Your own shortcuts are in the Studio and Professional modes.', 2400); return; }
    const body = MV.dialog('Your keyboard shortcuts', 640);
    body.classList.add('sk-dlg');
    const top = el('div', 'sk-top');
    const find = el('input', 'inp sk-find');
    find.type = 'search';
    find.placeholder = 'Find a command';
    find.setAttribute('aria-label', 'Find a command');
    const onlyMine = el('label', 'sk-mine');
    const cb = el('input'); cb.type = 'checkbox';
    onlyMine.append(cb, ' Only mine');
    top.append(find, onlyMine);
    const listEl = el('div', 'sk-list');
    const note = el('p', 'dlg-text ws-note', `Click Set and press the keys. Use Ctrl or Alt with a letter, number or arrow, or F5 to F11. Your shortcuts belong to the ${MV.MODE_INFO[S.mode].name} mode and come before the built-in ones.`);
    body.append(top, listEl, note);
    let rec = null; // the command waiting for keys
    const draw = () => {
      listEl.textContent = '';
      const m = keymap();
      const byCmd = {};
      for (const [c, id] of Object.entries(m)) byCmd[id] = c;
      const q = find.value.trim().toLowerCase();
      let group = '';
      for (const c of bindable()) {
        if (cb.checked && !byCmd[c.id]) continue;
        if (q && !(c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q))) continue;
        if (c.group !== group) { group = c.group; listEl.append(el('div', 'sk-group', group)); }
        const r = el('div', 'sk-row' + (rec === c.id ? ' rec' : ''));
        r.append(el('span', 'sk-label', c.label));
        const keys = el('span', 'sk-keys');
        if (rec === c.id) keys.append(el('span', 'sk-wait', 'Press the keys… (Esc cancels)'));
        else if (byCmd[c.id]) keys.append(el('span', 'kbd', byCmd[c.id]));
        else if (c.kbd) keys.append(el('span', 'sk-builtin', c.kbd));
        const set = el('button', 'btn small-btn', byCmd[c.id] ? 'Change' : 'Set');
        set.addEventListener('click', () => { rec = c.id; draw(); });
        r.append(keys, set);
        if (byCmd[c.id]) {
          const clr = el('button', 'btn small-btn', 'Clear');
          clr.setAttribute('aria-label', 'Clear the shortcut for ' + c.label);
          clr.addEventListener('click', () => { setKey('', c.id); draw(); });
          r.append(clr);
        }
        listEl.append(r);
      }
      if (!listEl.children.length) listEl.append(el('p', 'ws-empty', cb.checked ? 'No shortcuts of your own yet.' : 'Nothing matches.'));
    };
    const onRec = (e) => {
      if (!body.isConnected) { window.removeEventListener('keydown', onRec, true); return; } // the window was closed
      if (!rec) return;
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { rec = null; draw(); return; }
      const combo = comboOf(e);
      if (!combo || !okCombo(combo)) { note.textContent = `${combo || e.key} cannot be used. Use Ctrl or Alt with a letter, number or arrow, or F5 to F11.`; return; }
      if (RESERVED.has(combo)) { note.textContent = `${combo} is kept for ${combo === 'Ctrl+K' ? 'Search' : 'a basic command'} and cannot be changed.`; return; }
      const m = keymap();
      const was = m[combo] && m[combo] !== rec ? bindable().find((x) => x.id === m[combo]) : null;
      const builtin = bindable().find((x) => x.kbd && x.kbd.replace(/\s/g, '') === combo && x.id !== rec);
      setKey(combo, rec);
      const c = bindable().find((x) => x.id === rec);
      note.textContent = `${combo}: ${c ? c.label : ''}.` + (was ? ` It was ${was.label}; that one has no shortcut now.` : '') + (builtin ? ` It now comes before the built-in ${builtin.label}.` : '');
      rec = null;
      draw();
    };
    window.addEventListener('keydown', onRec, true);
    find.addEventListener('input', draw);
    find.addEventListener('keydown', (e) => e.stopPropagation());
    cb.addEventListener('change', draw);
    draw();
  };
  MV.__ws = { comboOf, okCombo, keymap, setKey, list, BUILTIN, useBuiltin, useSaved, saveAs };
})(window.MV);
