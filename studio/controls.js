// the saved colour theme is put on the page at once, before anything draws (no flash of another theme)
(function () {
  try {
    const t = localStorage.getItem('mv:theme');
    if (t === 'light' || t === 'dark' || t === 'graphite') {
      document.documentElement.dataset.theme = t;
      document.documentElement.dataset.tone = t === 'light' ? 'light' : 'dark';
    }
  } catch (e) { /* default */ }
})();
// Sliders: the filled part of a slider's track follows its value. CSS draws it from --p, which is
// kept up to date here, whether the value changes by dragging or from code.
(function () {
  'use strict';
  const paint = (r) => {
    const min = r.min === '' ? 0 : Number(r.min);
    const max = r.max === '' ? 100 : Number(r.max);
    const v = Number(r.value);
    const p = max > min ? Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) : 0;
    r.style.setProperty('--p', p.toFixed(2) + '%');
  };
  const isRange = (n) => n && n.tagName === 'INPUT' && n.type === 'range';
  // value set from code
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    configurable: true,
    enumerable: desc.enumerable,
    get() { return desc.get.call(this); },
    set(v) { desc.set.call(this, v); if (isRange(this)) paint(this); },
  });
  // dragging, and keys
  document.addEventListener('input', (e) => { if (isRange(e.target)) paint(e.target); }, true);
  document.addEventListener('change', (e) => { if (isRange(e.target)) paint(e.target); }, true);
  // sliders in the page from the start, and sliders made later with markup
  const all = (root) => { if (isRange(root)) paint(root); else if (root.querySelectorAll) root.querySelectorAll('input[type="range"]').forEach(paint); };
  const start = () => {
    all(document.body);
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'attributes') { if (isRange(m.target)) paint(m.target); continue; }
        for (const n of m.addedNodes) if (n.nodeType === 1) all(n);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['min', 'max', 'value'] });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.MV = window.MV || {};
  window.MV.paintSlider = paint;
})();
