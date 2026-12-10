/* Beatnivo Developers: manifest builder for beatnivo.json. Runs only in the browser; nothing is sent anywhere. */
(function () {
  'use strict';

  /* When the submission inbox opens, set ONE of these and the "Send your game" section updates itself.
     Never put a private address here. */
  var SUBMIT = {
    formUrl: null,   /* e.g. 'https://forms.example.com/beatnivo-submit' (an upload form) */
    email: null      /* e.g. 'games@beatnivo.com' (a shared, public address) */
  };

  var form = document.getElementById('mf'); if (!form) return;
  var out = document.querySelector('#mfOut code') || document.getElementById('mfOut');
  var err = document.getElementById('mfErr');
  var idEl = form.elements.id, titleEl = form.elements.title, idTouched = false;

  function slug(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
  function checked(name) { return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked')).map(function (i) { return i.value; }); }
  function val(name) { var el = form.elements[name]; return el ? String(el.value || '').trim() : ''; }

  function build() {
    var mp = checked('mp');
    var controls = val('controls').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ''];
    });
    var paragraphs = val('longDescription').split(/\n\s*\n/).map(function (p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var m = {
      manifestVersion: 1,
      id: val('id'),
      title: val('title'),
      version: val('version') || '1.0.0',
      description: val('description'),
      longDescription: paragraphs,
      categories: checked('categories'),
      tags: val('tags').split(',').map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean).slice(0, 8),
      controls: controls,
      mobile: (checked('mobile')[0] || 'no') === 'yes',
      orientation: val('orientation') || 'landscape',
      multiplayer: {
        local: mp.indexOf('local') >= 0,
        online: mp.indexOf('online') >= 0,
        twoPlayer: mp.indexOf('twoPlayer') >= 0,
        coop: mp.indexOf('coop') >= 0,
        maxPlayers: Math.max(mp.length ? 2 : 1, Math.min(8, parseInt(val('maxPlayers'), 10) || 1))
      },
      scoreLabel: val('scoreLabel') || null,
      developer: { name: val('developer'), url: val('developerUrl') || null },
      license: val('license'),
      sdk: { version: 2, features: checked('sdk') },
      entry: 'index.html',
      notes: val('notes') || null
    };
    return m;
  }

  function problems(m) {
    var p = [];
    if (!m.title) p.push('Add a game title.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id)) p.push('The game id can only use lower case letters, numbers and single dashes.');
    if (!m.description) p.push('Add a short description.');
    if (!m.categories.length) p.push('Pick at least one category.');
    if (m.categories.length > 2) p.push('Pick at most two categories.');
    if (!m.controls.length) p.push('List the controls.');
    if (!m.developer.name) p.push('Add your developer or studio name.');
    if (m.developer.url && !/^https:\/\/[^\s]+\.[^\s]+/.test(m.developer.url)) p.push('The website must start with https://.');
    if (!/^\d+(\.\d+){0,2}$/.test(m.version)) p.push('Use a version number like 1.0.0.');
    if (m.sdk.features.indexOf('loaded') < 0 && m.sdk.features.indexOf('compat') < 0) p.push('Your game must call BN.loaded(), or use the compatibility layer, so tick Loading or Compatibility layer.');
    return p;
  }

  function render() {
    var m = build();
    out.textContent = JSON.stringify(m, null, 2);
    var echo = document.getElementById('idEcho'); if (echo) echo.textContent = m.id || 'your-game';
    var dc = document.getElementById('descCount'); if (dc) dc.textContent = val('description').length;
    return m;
  }

  titleEl.addEventListener('input', function () { if (!idTouched) idEl.value = slug(titleEl.value); });
  idEl.addEventListener('input', function () { idTouched = idEl.value !== ''; });
  form.addEventListener('input', function () { render(); err.hidden = true; });
  form.addEventListener('change', render);
  form.addEventListener('reset', function () { idTouched = false; setTimeout(render, 0); err.hidden = true; });

  function validOrShow() {
    var m = render(), p = problems(m);
    if (p.length) { err.textContent = p.join(' '); err.hidden = false; return null; }
    err.hidden = true; return m;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = validOrShow(); if (!m) return;
    var blob = new Blob([JSON.stringify(m, null, 2) + '\n'], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'beatnivo.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });

  document.getElementById('mfCopy').addEventListener('click', function () {
    var m = validOrShow(); if (!m) return;
    var btn = this, text = JSON.stringify(m, null, 2);
    var ok = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy JSON'; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {}); else ok();
  });

  /* ---------- submission inbox (placeholder until it opens) ---------- */
  var panel = document.getElementById('sendPanel'), status = document.getElementById('submitStatus');
  if (panel && (SUBMIT.formUrl || SUBMIT.email)) {
    panel.textContent = '';
    var p = document.createElement('p');
    var link = document.createElement('a');
    link.className = 'btn btn--sun';
    if (SUBMIT.formUrl) {
      p.textContent = 'Upload your ZIP, beatnivo.json and images with the submission form.';
      link.href = SUBMIT.formUrl; link.textContent = 'Open the submission form'; link.rel = 'noopener';
    } else {
      p.textContent = 'E-mail a download link to your ZIP, plus beatnivo.json and your images, to ' + SUBMIT.email + '.';
      link.href = 'mailto:' + SUBMIT.email + '?subject=' + encodeURIComponent('Game submission'); link.textContent = 'E-mail your submission';
    }
    panel.appendChild(p); panel.appendChild(link);
    if (status) status.hidden = true;
  }

  render();
})();
