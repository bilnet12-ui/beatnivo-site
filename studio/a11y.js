// Accessibility pass, kept up to date as the studio changes:
//  - an icon button (no text) gets an aria-label from its tooltip, so a screen reader can name it
//  - toggle buttons (.toggle, the parts of a segmented control .sbtn, Mute/Solo .ms) say whether they
//    are on with aria-pressed, following their "on" class
(function (MV) {
  'use strict';
  const labelOf = (b) => {
    const t = (b.getAttribute('title') || '').trim();
    if (!t) return '';
    // "Loop: repeat the marked bars…" → "Loop"; keep short labels whole
    const cut = t.split(/(?<=\S)[:.(]\s|\n/)[0].trim();
    return (cut.length >= 2 ? cut : t).slice(0, 80);
  };
  function pass(root) {
    const scope = root || document;
    scope.querySelectorAll('button:not([aria-label]), [role="button"]:not([aria-label])').forEach((b) => {
      if (b.textContent.trim()) return;
      const l = labelOf(b);
      if (l) b.setAttribute('aria-label', l);
    });
    scope.querySelectorAll('button.toggle, button.sbtn, button.ms').forEach((b) => {
      if (b.closest('[role="tablist"]')) return;
      const on = b.classList.contains('on') || b.classList.contains('active');
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
    });
  }
  let queued = false;
  const run = () => { queued = false; try { pass(); } catch (e) { /* never in the way */ } };
  // at most twice a second, so it costs nothing while a song plays
  const schedule = () => { if (queued) return; queued = true; setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 300 }) : run()), 500); };
  const mo = new MutationObserver(schedule);
  const start = () => { mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'title'] }); run(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  MV.a11yPass = pass;
})(window.MV = window.MV || {});
