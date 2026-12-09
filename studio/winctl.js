'use strict';
// 1.15: the window buttons in Beatnivo's own top bar (the window has no Windows title bar).
// Minimize, maximize / restore (or leave full screen), close. They sit in the top right corner
// above everything (start page, intro, setup), so the window can always be handled; the top bar
// and a thin band at the top of full-page views are where the window is dragged.
(function (MV) {
  if (!window.api || !window.api.winControl) return;
  const svg = (inner) => `<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1">${inner}</svg>`;
  const ICON = {
    min: svg('<path d="M0 5.5h10"/>'),
    max: svg('<rect x="0.5" y="0.5" width="9" height="9"/>'),
    restore: svg('<rect x="0.5" y="2.5" width="7" height="7"/><path d="M2.5 2.5V0.5h7v7h-2"/>'),
    unfull: svg('<path d="M3.5 0.5v3h-3M6.5 0.5v3h3M3.5 9.5v-3h-3M6.5 9.5v-3h3"/>'),
    close: svg('<path d="M0.5 0.5l9 9M9.5 0.5l-9 9"/>'),
  };
  const box = document.createElement('div');
  box.id = 'winCtl';
  box.className = 'winctl';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Window');
  const mk = (id, title, what) => {
    const b = document.createElement('button');
    b.className = 'wc-btn wc-' + id;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', async () => { paint(await window.api.winControl(what)); });
    box.append(b);
    return b;
  };
  const min = mk('min', 'Minimize', 'minimize');
  const max = mk('max', 'Maximize', 'maximize');
  const close = mk('close', 'Close', 'close');
  min.innerHTML = ICON.min;
  close.innerHTML = ICON.close;
  let state = {};
  function paint(st) {
    state = st || state;
    const full = !!state.fullscreen;
    max.innerHTML = full ? ICON.unfull : state.maximized ? ICON.restore : ICON.max;
    const t = full ? 'Leave full screen (F11)' : state.maximized ? 'Restore down' : 'Maximize';
    max.title = t;
    max.setAttribute('aria-label', t);
    document.body.classList.toggle('win-max', !!state.maximized);
    document.body.classList.toggle('win-full', full);
  }
  // double-click on the top bar's empty space: maximize or restore, like any Windows title bar
  document.addEventListener('dblclick', (e) => {
    if (!e.target.closest || !e.target.closest('.topbar, .win-drag')) return;
    if (e.target.closest('button, input, select, label, canvas, a, .proj-box, .menubar, .transport, .display, .master')) return;
    window.api.winControl('maximize').then(paint);
  });
  const add = () => { document.body.append(box); const band = document.createElement('div'); band.className = 'win-drag'; band.setAttribute('aria-hidden', 'true'); document.body.append(band); document.body.classList.add('frameless'); };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  window.api.winState().then(paint);
  if (window.api.onWinState) window.api.onWinState(paint);
  MV.win = { state: () => state, paint };
})(window.MV = window.MV || {});
