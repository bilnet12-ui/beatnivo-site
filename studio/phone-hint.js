// DJ Mixa is laid out for a computer or tablet. On a phone the page is scaled down to fit
// (see the viewport tag), so say so once, and suggest turning the phone sideways.
(function () {
  'use strict';
  var KEY = 'mv:phoneHint';
  try { if (localStorage.getItem(KEY)) return; } catch (e) { return; }
  var phone = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  if (!phone) return;
  function show() {
    var box = document.createElement('div');
    box.setAttribute('role', 'note');
    box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:640px;width:calc(100% - 48px);' +
      'background:#1d2230;color:#f2f4f8;border:1px solid #343b4d;border-radius:14px;padding:18px 20px;font:600 22px/1.4 Inter,system-ui,sans-serif;' +
      'box-shadow:0 12px 40px rgba(0,0,0,.5);display:flex;gap:16px;align-items:center';
    var t = document.createElement('span');
    t.textContent = 'DJ Mixa is made for a computer or tablet. On a phone it works best turned sideways.';
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'OK';
    b.style.cssText = 'flex:none;border:0;border-radius:10px;padding:12px 22px;background:#2f7bff;color:#fff;font:700 22px Inter,system-ui,sans-serif';
    b.addEventListener('click', function () {
      try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
      box.parentNode.removeChild(box);
    });
    box.appendChild(t); box.appendChild(b);
    document.body.appendChild(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
