/* Harbor Tycoon — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var ROUTES = [
    { id: 'fish', name: 'Fishing trawler', cargo: 'fish', value: 4, time: 4, cost: 15, color: '#d6634f' },
    { id: 'timber', name: 'Timber barge', cargo: 'timber', value: 40, time: 7, cost: 400, color: '#5f9d58' },
    { id: 'box', name: 'Container feeder', cargo: 'containers', value: 380, time: 10, cost: 9000, color: '#4aa3df' },
    { id: 'tanker', name: 'Coastal tanker', cargo: 'fuel', value: 3600, time: 14, cost: 180000, color: '#c9a13a' },
    { id: 'ferry', name: 'Island ferry', cargo: 'passengers', value: 36000, time: 18, cost: 4000000, color: '#b085d9' }
  ];
  var UPS = [
    { id: 'cranes', name: 'Dock cranes', desc: 'All cargo is worth 25% more.', base: 250, mult: 3.2, max: 20 },
    { id: 'engines', name: 'Faster engines', desc: 'Every boat sails 12% faster.', base: 600, mult: 3.6, max: 12 },
    { id: 'hands', name: 'Dock workers', desc: 'Hand unloading earns 3× more.', base: 120, mult: 4, max: 15 }
  ];
  var GOALS = [1000, 25000, 500000, 10000000, 250000000, 5e9];
  var s = { money: 15, boats: {}, ups: {}, earned: 0, last: Date.now() };
  var anim = [];

  function boats(id) { return s.boats[id] || 0; }
  function upl(id) { return s.ups[id] || 0; }
  function boatCost(r) { return Math.ceil(r.cost * Math.pow(1.17, boats(r.id))); }
  function upCost(u) { return Math.ceil(u.base * Math.pow(u.mult, upl(u.id))); }
  function valueMult() { return 1 + upl('cranes') * 0.25; }
  function speedMult() { return Math.pow(1.12, upl('engines')); }
  function perSec(r) { return boats(r.id) * r.value * valueMult() * speedMult() / r.time; }
  function income() { return ROUTES.reduce(function (a, r) { return a + perSec(r); }, 0); }
  function handValue() { return Math.max(1, Math.round((1 + income() * 0.15) * Math.pow(3, upl('hands')))); }

  function fmt(n) {
    if (n < 1000) return '$' + Math.floor(n);
    var u = ['K', 'M', 'B', 'T', 'Q'], i = -1;
    while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
    return '$' + (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + u[i];
  }

  function earn(v) { s.money += v; s.earned += v; }

  // ----- UI -----
  var list = document.getElementById('list');
  function row(title, lvl, desc, cost, onBuy, id) {
    var d = document.createElement('div'); d.className = 'up'; d.id = id;
    d.innerHTML = '<h3></h3><p></p><button class="b" type="button"></button>';
    d.querySelector('button').onclick = onBuy;
    list.appendChild(d);
    return d;
  }
  ROUTES.forEach(function (r) { row('', 0, '', 0, function () { buyBoat(r); }, 'r-' + r.id); });
  UPS.forEach(function (u) { row('', 0, '', 0, function () { buyUp(u); }, 'u-' + u.id); });

  function setRow(id, title, lvl, desc, cost, can, hide) {
    var d = document.getElementById(id);
    d.hidden = !!hide;
    var h = d.querySelector('h3'); h.textContent = title;
    if (lvl) { var sp = document.createElement('span'); sp.className = 'lvl'; sp.textContent = lvl; h.appendChild(sp); }
    d.querySelector('p').textContent = desc;
    var b = d.querySelector('button'); b.textContent = cost; b.disabled = !can;
  }

  function render() {
    document.getElementById('money').textContent = fmt(s.money);
    document.getElementById('rate').textContent = fmt(income()) + ' per second · hand unload ' + fmt(handValue());
    var g = GOALS.find(function (x) { return s.earned < x; });
    document.getElementById('goalt').textContent = g ? 'Next harbour rank at ' + fmt(g) + ' earned (' + fmt(s.earned) + ')' : 'Top harbour rank reached. Well played.';
    document.getElementById('goalb').style.width = g ? Math.min(100, s.earned / g * 100) + '%' : '100%';
    var revealed = 0;
    ROUTES.forEach(function (r, i) {
      var c = boatCost(r), visible = i === 0 || boats(ROUTES[i - 1].id) > 0 || boats(r.id) > 0;
      if (visible) revealed = i;
      setRow('r-' + r.id, r.name, boats(r.id) ? '×' + boats(r.id) : '',
        'Carries ' + r.cargo + ' worth ' + fmt(r.value * valueMult()) + ' every ' + (r.time / speedMult()).toFixed(1) + ' s',
        'Buy ' + fmt(c), s.money >= c, !visible);
    });
    UPS.forEach(function (u) {
      var lv = upl(u.id), max = lv >= u.max, c = upCost(u);
      setRow('u-' + u.id, u.name, lv ? 'Lv ' + lv : '', u.desc, max ? 'Maxed' : fmt(c), !max && s.money >= c, s.earned < u.base * 0.5 && !lv);
    });
    document.getElementById('unload').textContent = 'Unload cargo by hand  +' + fmt(handValue());
  }

  function buyBoat(r) {
    var c = boatCost(r); if (s.money < c) return;
    s.money -= c; s.boats[r.id] = boats(r.id) + 1;
    anim.push({ r: r, t: Math.random() * r.time, y: 0 });
    BN.audio.tone(392, 0.1, 'triangle', 0.25, 784);
    if (boats(r.id) === 1) toast(r.name + ' route opened');
    save(); render();
  }
  function buyUp(u) {
    var c = upCost(u); if (s.money < c || upl(u.id) >= u.max) return;
    s.money -= c; s.ups[u.id] = upl(u.id) + 1;
    BN.audio.tone(523, 0.12, 'triangle', 0.25, 1046);
    save(); render();
  }
  document.getElementById('unload').onclick = function () {
    earn(handValue()); BN.audio.tone(660, 0.05, 'square', 0.15); render();
    var c = document.getElementById('c'); splash.push({ x: c.clientWidth * 0.5, y: c.clientHeight * 0.62, t: 0, v: handValue() });
  };

  var toastT;
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }

  function save() { s.last = Date.now(); BN.save('state', s); }
  setInterval(function () { if (!BN.paused) save(); }, 5000);
  window.addEventListener('pagehide', save);

  // ----- harbour scene -----
  var cv = document.getElementById('c'), ctx = cv.getContext('2d'), cw = 0, ch = 0, splash = [];
  function fit() { var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); cw = r.width; ch = r.height; cv.width = cw * dpr; cv.height = ch * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  window.addEventListener('resize', fit);

  function drawBoat(x, y, r, loaded, dir) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.fillStyle = '#2a2f36'; ctx.beginPath(); ctx.moveTo(-26, -4); ctx.lineTo(28, -4); ctx.lineTo(20, 8); ctx.lineTo(-22, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = r.color; ctx.fillRect(-24, -6, 50, 4);
    ctx.fillStyle = '#e8e4da'; ctx.fillRect(-20, -16, 12, 10);
    if (loaded) { ctx.fillStyle = r.color; ctx.fillRect(-4, -13, 9, 7); ctx.fillRect(7, -13, 9, 7); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-4, -8, 20, 2); }
    ctx.restore();
  }

  var t0 = performance.now(), lastT = t0;
  function frame(now) {
    var dt = Math.min(0.25, (now - lastT) / 1000); lastT = now;
    if (BN.paused) dt = 0;
    var sp = speedMult();
    anim.forEach(function (a) {
      a.t += dt * sp;
      if (a.t >= a.r.time) { a.t -= a.r.time; var v = a.r.value * valueMult(); earn(v); splash.push({ x: cw * 0.22, y: a.y, t: 0, v: v }); }
    });
    if (!cw) fit();
    // sky & sea
    ctx.fillStyle = '#9ec4d6'; ctx.fillRect(0, 0, cw, ch * 0.28);
    ctx.fillStyle = '#7fa8bd'; ctx.fillRect(0, ch * 0.22, cw, ch * 0.06);
    ctx.fillStyle = '#2f6b86'; ctx.fillRect(0, ch * 0.28, cw, ch);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    for (var i = 0; i < 30; i++) { var wx = (i * 137 + now / 40) % (cw + 60) - 30, wy = ch * 0.3 + (i * 53 % Math.max(1, ch * 0.68)); ctx.fillRect(wx, wy, 18, 2); }
    // quay on the left
    var qx = cw * 0.18;
    ctx.fillStyle = '#6d665c'; ctx.fillRect(0, ch * 0.24, qx, ch);
    ctx.fillStyle = '#857d71'; ctx.fillRect(qx - 6, ch * 0.24, 6, ch);
    for (var c = 0; c < Math.min(6, 1 + upl('cranes')); c++) { var cy = ch * 0.34 + c * ch * 0.11; ctx.fillStyle = '#f2b33d'; ctx.fillRect(qx - 30, cy - 4, 6, 26); ctx.fillRect(qx - 30, cy - 4, 40, 5); }
    for (var k = 0; k < Math.min(30, Math.floor(Math.log10(s.earned + 1) * 4)); k++) { ctx.fillStyle = ROUTES[k % ROUTES.length].color; ctx.fillRect(8 + (k % 4) * 14, ch * 0.3 + Math.floor(k / 4) * 12, 12, 9); }
    // boats: sail out to the right and back
    anim.sort(function (a, b) { return a.y - b.y; });
    var lanes = Math.max(1, anim.length);
    anim.forEach(function (a, idx) {
      var p = a.t / a.r.time, outbound = p < 0.5, q = outbound ? p * 2 : (1 - p) * 2;
      a.y = ch * 0.34 + ((idx * 0.61803) % 1) * ch * 0.6;
      var x = qx + 30 + q * (cw - qx - 60);
      drawBoat(x, a.y, a.r, !outbound, outbound ? 1 : -1);
    });
    splash = splash.filter(function (sp) {
      sp.t += dt; if (sp.t > 1.1) return false;
      ctx.globalAlpha = 1 - sp.t / 1.1; ctx.fillStyle = '#fff'; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+' + fmt(sp.v), sp.x, sp.y - 20 - sp.t * 30); ctx.globalAlpha = 1; return true;
    });
    if (splash.length > 40) splash.splice(0, splash.length - 40);
    if (now - t0 > 250) { t0 = now; render(); }
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  BN.ready(function () {
    var saved = BN.load('state', null);
    if (saved && typeof saved === 'object') {
      s = Object.assign(s, saved);
      var away = Math.min(2 * 3600, Math.max(0, (Date.now() - (saved.last || Date.now())) / 1000));
      var off = income() * away * 0.5;
      if (off > 1 && away > 60) { earn(off); setTimeout(function () { toast('While you were away your fleet earned ' + fmt(off)); }, 400); }
    }
    ROUTES.forEach(function (r) { for (var i = 0; i < Math.min(boats(r.id), 12); i++) anim.push({ r: r, t: Math.random() * r.time, y: 0 }); });
    if (BN.params.get('autoplay') && !saved) { s.money = 2e5; ['fish', 'fish', 'fish', 'timber', 'timber', 'box'].forEach(function (id) { buyBoat(ROUTES.find(function (r) { return r.id === id; })); }); s.ups.cranes = 3; }
    fit(); render(); BN.gameplayStart(); BN.loaded();
    requestAnimationFrame(frame);
  });
})();
