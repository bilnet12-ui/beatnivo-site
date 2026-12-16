/* Gavel Grab – Beatnivo Original. Bid on locked units, open them, flip the loot. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const R = (a,b) => a + Math.random()*(b-a);
const RI = (a,b) => Math.floor(R(a,b+1));
const pick = a => a[Math.floor(Math.random()*a.length)];
const gauss = () => { let u=0,v=0; while(!u)u=Math.random(); while(!v)v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
const money = n => { n = Math.round(n); const a = Math.abs(n); let s;
  if (a >= 1e6) s = (a/1e6).toFixed(a>=1e7?1:2).replace(/\.?0+$/,'') + 'M';
  else if (a >= 1e4) s = (a/1e3).toFixed(a>=1e5?0:1).replace(/\.0$/,'') + 'k';
  else s = a.toLocaleString('en-US');
  return (n<0?'-':'') + '$' + s; };

/* ---------- Data ---------- */
const ITEMS = {
  c: [['🧦','Odd socks'],['🪑','Chair'],['🧸','Teddy'],['📚','Books'],['🍳','Pan'],['🧹','Broom'],['👟','Sneakers'],['🪣','Bucket'],['🛞','Tire'],['💡','Lamp'],['🧺','Basket'],['🥾','Boots'],['☂️','Umbrella'],['🪴','Plant'],['🧯','Extinguisher'],['🎒','Backpack'],['🕯️','Candles'],['🧩','Puzzle'],['📦','Old box'],['🪜','Ladder']],
  r: [['🎸','Guitar'],['📷','Camera'],['🎮','Console'],['🚲','Bike'],['🛹','Skateboard'],['⌚','Watch'],['🎺','Trumpet'],['💻','Laptop'],['🖼️','Painting'],['🏺','Vase']],
  e: [['🗿','Stone head'],['🎻','Violin'],['💍','Ring'],['🏆','Trophy'],['🛵','Scooter'],['📀','Gold record'],['🦴','Fossil'],['🔭','Telescope']],
  l: [['👑','Crown'],['💎','Diamond'],['🏍️','Motorbike'],['💰','Money bag'],['🥇','Gold medal'],['☄️','Meteorite'],['🗡️','Old sword'],['🚗','Classic car']]
};
const VAL = { c:[3,25], r:[30,120], e:[150,500], l:[800,2600] };
const COLLECT = [].concat(ITEMS.r.map(x=>['r',x]), ITEMS.e.map(x=>['e',x]), ITEMS.l.map(x=>['l',x]));
const TIERS = [
  { id:'locker',    name:'LOCKER',    icon:'🗄️', slots:8,  cols:4, mult:1,   inc:10,   unlock:0,     rw:[70,24,5.5,.5] },
  { id:'garage',    name:'GARAGE',    icon:'🏠', slots:12, cols:4, mult:5,   inc:50,   unlock:2000,  lvl:3,  rw:[66,25,8,1] },
  { id:'warehouse', name:'WAREHOUSE', icon:'🏭', slots:15, cols:5, mult:25,  inc:250,  unlock:15000, lvl:6, rw:[62,26,10,2] },
  { id:'vault',     name:'VAULT',     icon:'🏦', slots:15, cols:5, mult:120, inc:1000, unlock:80000, lvl:10, rw:[57,27,12.5,3.5] }
];
const RIVALS = [
  { f:'🤠', n:'Tex',    c:'#e0913f', noise:.45, greed:.80 },
  { f:'🧐', n:'Monty',  c:'#8fb4ff', noise:.22, greed:.72 },
  { f:'😎', n:'Ziggy',  c:'#ff7ab8', noise:.60, greed:.88 },
  { f:'👵', n:'Nana Jo',c:'#c6a6ff', noise:.30, greed:.78 },
  { f:'🤑', n:'Flash',  c:'#7dff9b', noise:.50, greed:.95 },
  { f:'🤓', n:'Pip',    c:'#ffd35c', noise:.35, greed:.68 }
];
const UPG = [
  { id:'flash', icon:'🔦', name:'Flashlight', sub:'Light up hidden spots', cost:[120,900,5000,30000] },
  { id:'lens',  icon:'🔍', name:'Appraiser lens', sub:'See what a unit is worth', cost:[250,2000,12000,70000] },
  { id:'haggle',icon:'🤝', name:'Haggler', sub:'+6% on every sale', cost:[400,3500,25000,150000,600000] },
  { id:'nerve', icon:'💪', name:'Big voice', sub:'Jump bids scare rivals', cost:[300,2500,18000] },
  { id:'luck',  icon:'🍀', name:'Lucky charm', sub:'Rare finds show up more often', cost:[600,4500,22000,95000,400000] },
  { id:'polish',icon:'🧽', name:'Polisher', sub:'Everyday junk sells for +30%', cost:[200,1600,9000,48000] },
  { id:'insider',icon:'🗝️', name:'Insider tip', sub:'More items visible from the start', cost:[500,4000,26000] },
  { id:'gavel', icon:'🎙️', name:'Fast talker', sub:'Auctions open at a lower price', cost:[350,3000,20000] }
];
const WK = [
  { id:'seller', icon:'🧑‍💼', name:'Street seller', sub:'Earns cash every second', base:120, g:1.42 },
  { id:'scout',  icon:'🕵️', name:'Scout', sub:'+1 free flashlight on every unit', base:350, g:2.3, max:6 },
  { id:'appraiser', icon:'🧑‍🔬', name:'Appraiser', sub:'+5% on every sale', base:700, g:1.85, max:10 },
  { id:'shop',   icon:'🏪', name:'Pawn shop', sub:'Earns big cash every second', base:4000, g:1.5 },
  { id:'manager',icon:'👔', name:'Manager', sub:'Doubles what your crew earns', base:9000, g:4, max:8 },
  { id:'mover',  icon:'🦺', name:'Mover', sub:'Bigger till, collects while you are away', base:1500, g:2.5, max:6 }
];
const wkCost = w => Math.round(w.base*Math.pow(w.g, S.wk[w.id]||0));
const incomeRate = () => ((S.wk.seller||0)*1.2 + (S.wk.shop||0)*30) * Math.pow(2, S.wk.manager||0) * (1 + .05*(S.level-1));
const tillCap = () => Math.max(60, incomeRate()*60*(5 + 10*(S.wk.mover||0)));
const xpNeed = l => Math.round(80*Math.pow(1.4, l-1));
const LENS_ERR = [0, .38, .22, .12, .06];

/* ---------- Save ---------- */
const DEF = () => ({ cash:500, day:1, lv:{flash:0,lens:0,haggle:0,nerve:0,luck:0,polish:0,insider:0,gavel:0}, wk:{}, col:{}, best:500, lots:0, profit:0, mute:false, nofx:false, helped:false, level:1, xp:0, streak:0, till:0, seen:0 });
let S = DEF();
function save(){ try { if (window.BN) BN.save('state', S); else localStorage.setItem('gavel-grab', JSON.stringify(S)); } catch(e){} }
function load(){ try {
  let d = window.BN ? BN.load('state', null) : JSON.parse(localStorage.getItem('gavel-grab')||'null');
  if (d && typeof d === 'object') { S = Object.assign(DEF(), d); S.lv = Object.assign(DEF().lv, d.lv||{}); S.col = d.col||{}; S.wk = d.wk||{}; }
} catch(e){} }

/* ---------- Audio ---------- */
const AU = { ctx:null, out:null };
function au(){ if (AU.ctx){ if (AU.ctx.state==='suspended') try{ AU.ctx.resume(); }catch(e){} return AU.ctx; } try { const C = window.AudioContext||window.webkitAudioContext; AU.ctx = new C(); AU.out = AU.ctx.createGain(); AU.out.gain.value = S.mute?0:.5; AU.out.connect(AU.ctx.destination); } catch(e){} return AU.ctx; }
function tone(f, d, type, vol, slide, delay){ const c = AU.ctx; if (!c || S.mute) return; try {
  const t = c.currentTime + (delay||0), o = c.createOscillator(), g = c.createGain();
  o.type = type||'square'; o.frequency.setValueAtTime(f,t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t+d);
  g.gain.setValueAtTime(vol||.15,t); g.gain.exponentialRampToValueAtTime(.001,t+d);
  o.connect(g); g.connect(AU.out); o.start(t); o.stop(t+d+.02); } catch(e){} }
function noise(d, vol, f, delay){ const c = AU.ctx; if (!c || S.mute) return; try {
  const t = c.currentTime+(delay||0), n = Math.floor(c.sampleRate*d), b = c.createBuffer(1,n,c.sampleRate), a = b.getChannelData(0);
  for (let i=0;i<n;i++) a[i] = (Math.random()*2-1)*(1-i/n);
  const s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); fl.type='lowpass'; fl.frequency.value=f||900;
  s.buffer=b; g.gain.value=vol||.3; s.connect(fl); fl.connect(g); g.connect(AU.out); s.start(t); } catch(e){} }
const SFX = {
  tap(){ tone(520,.06,'square',.06); },
  bid(){ tone(660,.08,'square',.1); tone(990,.1,'square',.08,null,.06); },
  rival(){ tone(330,.09,'sawtooth',.07); tone(440,.09,'sawtooth',.05,null,.05); },
  tick(){ tone(1400,.04,'sine',.08); },
  gavel(){ noise(.18,.6,500); tone(120,.2,'sine',.35,60); },
  pop(r){ const f = {c:400,r:600,e:800,l:900}[r]; tone(f,.12,'triangle',.18,f*1.6); if (r==='l'){ [0,.08,.16,.24].forEach((d,i)=>tone(880*Math.pow(1.26,i),.18,'triangle',.12,null,d)); } else if (r==='e'){ tone(f*1.5,.15,'triangle',.1,null,.09); } },
  box(){ noise(.08,.25,1800); },
  coin(){ tone(988,.08,'square',.1); tone(1319,.2,'square',.1,null,.08); },
  sad(){ tone(300,.25,'triangle',.15,180); },
  flash(){ tone(1800,.3,'sine',.06,600); },
  door(){ noise(.75,.22,600); tone(70,.7,'sawtooth',.05,110); for (let i=0;i<7;i++) noise(.03,.12,2500,i*.09); },
  light(){ tone(2200,.04,'square',.05); tone(110,.5,'sine',.06,null,.02); },
  reveal(r){ const sc = { c:[523], r:[523,784], e:[523,659,988], l:[523,659,784,1047,1319] }[r];
    sc.forEach((f,i)=>{ tone(f,.16,'triangle',.13,null,i*.07); tone(f*2,.1,'sine',.04,null,i*.07+.02); });
    if (r!=='c') noise(.25,.05,6000, sc.length*.07); },
  buy(){ [0,.07,.14].forEach((d,i)=>tone(600+i*220,.1,'square',.08,null,d)); }
};

/* ---------- Helpers ---------- */
const tierOk = t => (S.best >= t.unlock || S.cash >= t.unlock) && S.level >= (t.lvl||1);
const LV_T = ['Rookie Picker','Yard Sale Fan','Junk Hunter','Box Cracker','Locker Pro','Flip Artist','Treasure Nose','Auction Shark','Vault Raider','Gavel Legend'];
const lvTitle = l => LV_T[Math.min(LV_T.length-1, Math.floor((l-1)/2))];
const streakMult = () => 1 + .05*Math.min(S.streak, 10);
const sellMult = () => 1 + .06*S.lv.haggle + .01*Object.keys(S.col).length + .05*(S.wk.appraiser||0);
function roundTo(v, inc){ return Math.max(inc, Math.round(v/inc)*inc); }
function show(id){ ['menu','hub','lot'].forEach(s => $(s).classList.toggle('hidden', s!==id)); $('hud').classList.toggle('hidden', id==='menu'); $('bHome').classList.toggle('hidden', id!=='hub'); }
function fx(text, x, y, col){ const d = document.createElement('div'); d.className='fx'; d.textContent=text; d.style.left=(x-30)+'px'; d.style.top=(y-20)+'px'; if (col) d.style.color=col; document.body.appendChild(d); setTimeout(()=>d.remove(),1000); }
function hud(){
  countCash();
  const canBuy = UPG.some(u => S.lv[u.id] < u.cost.length && S.cash >= u.cost[S.lv[u.id]]*1.5);
  $('upDot').classList.toggle('hidden', !canBuy);
  $('wkDot').classList.toggle('hidden', !WK.some(w => !(w.max && (S.wk[w.id]||0) >= w.max) && S.cash >= wkCost(w)*1.3));
  $('lvl').textContent = 'Lv.' + S.level; $('lvlT').textContent = lvTitle(S.level); $('xpFill').style.width = Math.min(100, 100*S.xp/xpNeed(S.level)) + '%';
  $('streakPill').classList.toggle('hidden', S.streak < 2); $('streak').textContent = 'x' + streakMult().toFixed(2).replace(/0$/,'');
  if (!$('menu').classList.contains('hidden')) renderMenu();
}

/* ---------- Generate units ---------- */
function genItem(t, q){
  const w = [t.rw[0], t.rw[1]*q, t.rw[2]*q, t.rw[3]*q], sum = w[0]+w[1]+w[2]+w[3];
  let x = Math.random()*sum, k = 'c';
  if ((x -= w[0]) < 0) k='c'; else if ((x -= w[1]) < 0) k='r'; else if ((x -= w[2]) < 0) k='e'; else k='l';
  const [e,n] = pick(ITEMS[k]), [a,b] = VAL[k];
  let v = R(a,b)*t.mult*(k==='c' ? 1 + .3*S.lv.polish : 1); v = v < 100 ? Math.round(v) : v < 1000 ? Math.round(v/5)*5 : Math.round(v/50)*50;
  return { r:k, e, n, v };
}
function genLot(ti){
  const t = TIERS[ti];
  let q = Math.exp(gauss()*.45)*(1 + .15*S.lv.luck), kind = '';
  const roll = Math.random();
  if (roll < .08){ q *= 2.6; kind = 'hot'; } else if (roll < .22){ q *= .35; }
  const items = [];
  for (let i=0;i<t.slots;i++){
    const it = genItem(t,q); const v = Math.random();
    const sv = .12 + .06*S.lv.insider; it.vis = v < sv ? 'seen' : v < sv + .5 ? 'shadow' : 'box';
    items.push(it);
  }
  if (!items.some(i=>i.vis==='seen')) items[RI(0,items.length-1)].vis = 'seen';
  const V = items.reduce((s,i)=>s+i.v,0);
  return { ti, t, items, V, kind, open: roundTo(V*R(.07,.14)*(1 - .15*S.lv.gavel), t.inc) };
}

/* ---------- Effekter ---------- */
const FX = { cv:null, cx:null, parts:[], run:false };
function fxInit(){ FX.cv = $('fxc'); FX.cx = FX.cv.getContext('2d'); fxSize(); }
function fxSize(){ if (!FX.cv) return; const d = Math.min(2, devicePixelRatio||1); FX.cv.width = innerWidth*d; FX.cv.height = innerHeight*d; FX.cx.setTransform(d,0,0,d,0,0); }
const CONF = ['#ffcc33','#ff4b6e','#7dff9b','#3d8bff','#b05cff','#ff9d2a','#fff'];
function confetti(x, y, n, spread){
  if (S.nofx) n = Math.ceil(n/6);
  for (let i=0;i<n;i++){ const a = -Math.PI/2 + (Math.random()-.5)*(spread||2.4), sp = R(5,13);
    FX.parts.push({ k:'c', x, y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp, g:.32, life:R(60,110), r:Math.random()*6, vr:R(-.3,.3), w:R(6,11), h:R(3,6), c:pick(CONF) }); }
  fxGo();
}
function coins(x, y, n, tx, ty){
  for (let i=0;i<n;i++) FX.parts.push({ k:'m', x:x+R(-20,20), y:y+R(-10,10), sx:x, sy:y, tx, ty, t:-i*2.2, d:R(34,48), ox:R(-90,90), oy:R(-140,-40) });
  fxGo();
}
function fxGo(){ if (!FX.run){ FX.run = true; requestAnimationFrame(fxLoop); } }
function fxLoop(){
  const c = FX.cx; c.clearRect(0,0,innerWidth,innerHeight);
  FX.parts = FX.parts.filter(p => {
    if (p.k==='c'){ p.vx*=.985; p.vy = p.vy*.985 + p.g; p.x+=p.vx; p.y+=p.vy; p.r+=p.vr; p.life--;
      c.save(); c.translate(p.x,p.y); c.rotate(p.r); c.globalAlpha = Math.min(1,p.life/20); c.fillStyle=p.c; c.fillRect(-p.w/2,-p.h/2,p.w,p.h*Math.abs(Math.cos(p.r*2))+1); c.restore();
      return p.life > 0 && p.y < innerHeight+30; }
    p.t++; if (p.t < 0) return true;
    const u = Math.min(1, p.t/p.d), e = u*u*(3-2*u);
    const mx = (p.sx+p.tx)/2 + p.ox, my = Math.min(p.sy,p.ty) + p.oy;
    const x = (1-e)*(1-e)*p.sx + 2*(1-e)*e*mx + e*e*p.tx, y = (1-e)*(1-e)*p.sy + 2*(1-e)*e*my + e*e*p.ty;
    c.font = '22px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.fillText('🪙', x, y);
    if (u >= 1){ if (Math.random()<.5) tone(1200+Math.random()*600,.05,'square',.04); const pl = $('cash').parentNode; pl.classList.remove('bump'); void pl.offsetWidth; pl.classList.add('bump'); return false; }
    return true;
  });
  if (FX.parts.length) requestAnimationFrame(fxLoop); else { FX.run = false; c.clearRect(0,0,innerWidth,innerHeight); }
}
function coinsTo(fromEl, n){ const a = fromEl.getBoundingClientRect(), b = $('cash').getBoundingClientRect(); coins(a.left+a.width/2, a.top+a.height/2, n, b.left+b.width/2, b.top+b.height/2); }
function banner(txt, sub, col){ const d = document.createElement('div'); d.className = 'banner'; d.innerHTML = txt + (sub?`<small>${sub}</small>`:''); if (col) d.style.color = col; document.body.appendChild(d); setTimeout(()=>d.remove(),1700); }
function flashScreen(){ const f = $('flashOv'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
let cashShown = null;
function countCash(){ // räknar upp kassan mjukt
  if (cashShown === null){ cashShown = S.cash; $('cash').textContent = money(S.cash); return; }
  if (countCash.on) return; countCash.on = true;
  const step = () => { const tgt = S.cash, d = tgt - cashShown; if (Math.abs(d) < 1){ cashShown = tgt; $('cash').textContent = money(tgt); countCash.on = false; return; } cashShown += d*.18; $('cash').textContent = money(cashShown); requestAnimationFrame(step); };
  step();
}
function countUp(el, to, pre, ms){ const t0 = performance.now(); const f = now => { const u = Math.min(1,(now-t0)/ms), e = 1-Math.pow(1-u,3); el.textContent = pre + money(to*e); if (u<1) requestAnimationFrame(f); else { el.textContent = pre + money(to); } }; requestAnimationFrame(f); }
function gainXP(n){
  S.xp += Math.round(n);
  while (S.xp >= xpNeed(S.level)){
    S.xp -= xpNeed(S.level); S.level++;
    const top = TIERS.filter(tierOk).pop(), reward = Math.round(60*S.level*top.mult);
    S.cash += reward; S.best = Math.max(S.best,S.cash);
    setTimeout(()=>{ banner('LEVEL ' + S.level, lvTitle(S.level) + ' · +' + money(reward)); confetti(innerWidth/2, innerHeight*.4, 120, 6.3); [0,.1,.2,.3,.45].forEach((d,i)=>tone(523*Math.pow(1.19,i),.25,'square',.09,null,d)); hud(); countCash(); }, 1400);
  }
}

/* ---------- Anställda & kassa ---------- */
function tillTick(dt){
  const r = incomeRate(); if (!r) return;
  S.till = Math.min(tillCap(), (S.till||0) + r*dt);
  if (!$('hub').classList.contains('hidden')) updTill();
}
function updTill(){
  const r = incomeRate(), t = $('till');
  t.classList.toggle('hidden', r <= 0 && !(S.till > 0));
  $('tillV').textContent = money(S.till||0); $('tillR').textContent = '+' + money(r) + '/s';
  t.classList.toggle('full', (S.till||0) >= tillCap()*.98);
}
$('till').onclick = () => {
  au(); const v = Math.floor(S.till||0); if (v < 1) return;
  S.cash += v; S.till -= v; S.best = Math.max(S.best,S.cash); save();
  coinsTo($('till'), Math.min(18, 4 + Math.round(Math.log10(v+1)*3))); SFX.coin(); fx('+'+money(v), innerWidth/2, $('till').getBoundingClientRect().top);
  setTimeout(()=>{ countCash(); hud(); }, 500); updTill();
};
function renderWk(){
  $('wkRate').textContent = '+' + money(incomeRate()) + '/s';
  $('wkList').innerHTML = WK.map(w => {
    const n = S.wk[w.id]||0, max = w.max && n >= w.max, c = wkCost(w);
    const crew = w.id==='seller'||w.id==='shop' ? w.icon.repeat(Math.min(n,12)) : '';
    return `<div class="wk"><span class="emo">${w.icon}</span><div class="t">${w.name}<span class="n">${n}${w.max?'/'+w.max:''}</span><small>${w.sub}</small>${crew?`<div class="crew emo">${crew}</div>`:''}</div>
      <button class="buy" data-w="${w.id}" ${max||S.cash<c?'disabled':''}>${max?'MAX':money(c)}</button></div>`;
  }).join('');
  $('wkList').querySelectorAll('.buy').forEach(b => b.onclick = () => {
    const w = WK.find(x=>x.id===b.dataset.w), n = S.wk[w.id]||0, c = wkCost(w);
    if ((w.max && n>=w.max) || S.cash < c) return;
    au(); S.cash -= c; S.wk[w.id] = n+1; save(); SFX.buy(); hud(); renderWk(); updTill();
    const r = b.getBoundingClientRect(); confetti(r.left+r.width/2, r.top, 30); gainXP(10); save();
  });
}

/* ---------- Hub ---------- */
let hubLots = [];
function newDay(){
  const ok = TIERS.map((t,i)=>tierOk(t)?i:-1).filter(i=>i>=0);
  const top = ok[ok.length-1];
  hubLots = [];
  const tiers = [Math.max(0,top-1), top, pick(ok)];
  if (ok.length===1) tiers.splice(0,3,0,0,0);
  tiers.forEach(ti => hubLots.push(genLot(ti)));
  // visa nästa låsta nivå som lockbete
  const nxt = TIERS.findIndex(t=>!tierOk(t));
  if (nxt >= 0) hubLots.push({ locked:true, ti:nxt, t:TIERS[nxt] });
}
function renderHub(){
  show('hub'); hud();
  const box = $('lots'); box.innerHTML = '';
  hubLots.forEach((L,i) => {
    const b = document.createElement('button');
    b.className = 'lotc t-' + L.t.id + (L.locked?' locked':'');
    if (L.locked){
      b.innerHTML = `<div class="door"><span class="emo">${L.t.icon}</span></div><div class="tname chunky">${L.t.name}</div><div class="meta"><span><span class="emo">⭐</span>${L.t.lvl||1}</span><span><span class="emo">💵</span>${money(L.t.unlock)}</span></div>`;
      b.onclick = () => { SFX.sad(); b.classList.add('shake'); setTimeout(()=>b.classList.remove('shake'),400); };
    } else {
      b.innerHTML = `${L.kind==='hot'?'<div class="tag chunky">🔥 HOT</div>':''}<div class="door"><span class="emo">${L.t.icon}</span></div><div class="tname chunky">${L.t.name}</div><div class="meta"><span><span class="emo">📦</span>${L.t.slots}</span><span><span class="emo">🔨</span>${money(L.open)}</span></div>`;
      b.onclick = () => { au(); SFX.tap(); startLot(i); };
    }
    box.appendChild(b);
  });
  const minOpen = Math.min.apply(null, hubLots.filter(l=>!l.locked).map(l=>l.open));
  $('odd').classList.toggle('hidden', S.cash >= Math.max(60, minOpen));
  updTill();
  if (!S.helped){ S.helped = true; save(); openOv('ovHelp'); }
}
$('odd').onclick = e => { au(); SFX.coin(); S.cash += 100; fx('+$100', e.clientX, e.clientY); save(); renderHub(); };

/* ---------- Förrådet (rummet) ---------- */
let L = null, A = null, flashLeft = 0, phase = '';
const UNIT_LET = 'ABCDEFGHJKLMNPRSTUVWXZ';
function placeItems(items){
  // prylarna står på golvet: längre bak = högre upp och mindre
  const pts = [];
  items.forEach(it => {
    let best = null, bd = -1;
    for (let k=0;k<40;k++){
      const x = R(.07,.93), y = R(.56,.95);
      let md = 9;
      pts.forEach(p => { const d = Math.hypot((x-p.x)*1.6, (y-p.y)*2.2); if (d < md) md = d; });
      if (md > bd){ bd = md; best = {x,y}; }
      if (md > .2) break;
    }
    pts.push(best); it.x = best.x; it.y = best.y; it.s = .62 + (best.y-.56)/.39*.55;
  });
}
function cellSize(){}
function itemHTML(it, i){
  const z = Math.round(it.y*100);
  const cls = 'it ' + (it.vis==='seen' ? 'seen r-'+it.r : it.vis);
  const inner = it.vis==='box' ? '<span class="crate"></span>' : `<span class="emo">${it.e}</span>`;
  return `<div class="${cls}" data-i="${i}" style="left:${(it.x*100).toFixed(1)}%;top:${(it.y*100).toFixed(1)}%;--s:${it.s.toFixed(2)};z-index:${z}">${inner}</div>`;
}
function tagHTML(it, i){
  if (it.vis !== 'seen') return '';
  return `<div class="ptag r-${it.r}" data-t="${i}" style="left:${(it.x*100).toFixed(1)}%;top:${(it.y*100).toFixed(1)}%;--s:${it.s.toFixed(2)}">${money(it.v)}</div>`;
}
function renderGrid(){
  $('items').innerHTML = L.items.map(itemHTML).join('');
  $('tags').innerHTML = L.items.map(tagHTML).join('');
}
function updSlot(i, anim){
  const it = L.items[i], el = $('items').querySelector(`[data-i="${i}"]`);
  const tmp = document.createElement('div'); tmp.innerHTML = itemHTML(it,i); const n = tmp.firstChild;
  el.replaceWith(n); if (anim) n.classList.add(anim);
  const old = $('tags').querySelector(`[data-t="${i}"]`); if (old) old.remove();
  if (it.vis==='seen'){ tmp.innerHTML = tagHTML(it,i); const t = tmp.firstChild; t.classList.add('pop'); $('tags').appendChild(t); }
  return n;
}
function setPanel(p){
  phase = p;
  const map = { pPeek:['pPeek','aPeek','bidders'], pBid:['pBid','aBid','bidders'], pOpen:['pRes'], pLost:['pRes'] };
  ['pPeek','aPeek','pBid','aBid','bidders','pRes'].forEach(id => $(id).classList.toggle('hidden', !map[p].includes(id)));
}
function seenValue(){ return L.items.reduce((s,i)=>s+(i.vis==='seen'?i.v:0),0); }
function setDoor(st){ const d = $('door'); d.className = st; }

function startLot(i){
  L = hubLots[i];
  const pool = RIVALS.slice().sort(()=>Math.random()-.5).slice(0, L.ti===0 ? RI(2,3) : 3);
  L.rv = pool.map(p => ({ p, max:0, out:false, plan:-1, st:'' }));
  if (!L.items[0].x) placeItems(L.items);
  L.code = pick(UNIT_LET) + '-' + RI(10,99);
  flashLeft = S.lv.flash + (S.wk.scout||0);
  $('unit').className = 'u-' + L.t.id;
  $('uTag').textContent = 'UNIT ' + L.code;
  $('uInfo').textContent = L.t.name;
  show('lot'); setPanel('pPeek');
  $('room').classList.remove('lit');
  setDoor('');
  renderBidders(); renderGrid();
  rivalMinds();
  $('openP').textContent = money(L.open);
  $('flashN').textContent = flashLeft;
  $('bFlash').disabled = flashLeft <= 0;
  $('bFlash').classList.toggle('hidden', flashLeft === 0);
  L.est = null; updEst();
  beginPeek();
}

/* ---------- Smygtitt ---------- */
let PK = null;
const peekTime = () => 8 + 2*S.lv.insider + (S.wk.scout ? 1 : 0);
function rivalMinds(){
  const sv = seenValue();
  L.rv.forEach(r => {
    const hidden = L.V - sv;
    const est = sv + hidden*Math.exp(gauss()*r.p.noise - r.p.noise*r.p.noise/2);
    r.est = est; r.max = est * r.p.greed * R(.9,1.1) * (L.kind==='hot' ? 1.08 : 1);
  });
}
function beginPeek(){
  $('dark').classList.add('on'); $('peekHint').classList.add('go');
  PK = { left: peekTime(), total: peekTime(), on:false, acc:{}, last:performance.now(), bx:0, by:0, moved:false, t:0 };
  $('peekS').textContent = Math.ceil(PK.left); $('peekFill').style.width = '100%';
  $('bStart').disabled = true;
  setTimeout(() => {
    if (!PK) return;
    setDoor('peek'); SFX.door();
    setTimeout(() => { if (!PK) return; PK.on = true; $('bStart').disabled = false; centerBeam(); requestAnimationFrame(peekLoop);
      L.rv.forEach((r,i)=> setTimeout(()=>{ if (!PK) return; const k = r.est/(L.t.slots*55*L.t.mult); setStatus(i, k > 1.35 ? pick(['😍 ooh!','🤩 nice','😍 want it']) : k > .8 ? pick(['🤔 hmm','👀 looking','🤔 maybe']) : pick(['😒 meh','🥱 junk','😒 nah'])); }, R(700, PK.total*700)));
    }, 700);
  }, 300);
}
function centerBeam(){ const u = $('room'); PK.bx = u.clientWidth/2; PK.by = u.clientHeight*.75; setBeam(); }
function setBeam(){
  const d = $('dark'), w = $('room').clientWidth;
  PK.br = w*(.13 + .015*S.lv.flash); d.style.setProperty('--bx', PK.bx+'px'); d.style.setProperty('--by', PK.by+'px'); d.style.setProperty('--br', PK.br+'px');
}
function beamMove(e){
  if (!PK || !PK.on) return;
  const r = $('room').getBoundingClientRect();
  PK.bx = e.clientX - r.left; PK.by = e.clientY - r.top; PK.moved = true; setBeam();
  $('peekHint').classList.remove('go');
}
$('room').addEventListener('pointermove', beamMove);
$('room').addEventListener('pointerdown', beamMove);
function peekLoop(now){
  if (!PK || !PK.on) return;
  const dt = paused ? 0 : Math.min(.1,(now-PK.last)/1000); PK.last = now; PK.t += dt;
  const rm = $('room');
  if (!PK.moved){ PK.bx = rm.clientWidth/2 + Math.sin(PK.t*1.3)*rm.clientWidth*.33; PK.by = rm.clientHeight*.76 + Math.sin(PK.t*2.1)*rm.clientHeight*.12; setBeam(); }
  PK.left -= dt;
  $('peekS').textContent = Math.max(0, Math.ceil(PK.left)); $('peekFill').style.width = Math.max(0,100*PK.left/PK.total) + '%';
  if (PK.left <= 3 && Math.ceil(PK.left) !== PK.tk){ PK.tk = Math.ceil(PK.left); if (PK.tk > 0) SFX.tick(); }
  const ur = rm.getBoundingClientRect();
  L.items.forEach((it,i) => {
    if (it.vis !== 'shadow') return;
    const el = $('items').querySelector(`[data-i="${i}"]`); if (!el) return;
    const r = el.getBoundingClientRect(), cx = r.left+r.width/2-ur.left, cy = r.top+r.height/2-ur.top;
    const inB = Math.hypot(cx-PK.bx, cy-PK.by) < PK.br*.8;
    PK.acc[i] = Math.max(0, (PK.acc[i]||0) + (inB ? dt : -dt*.5));
    let bar = el.querySelector('.eye');
    if (PK.acc[i] > 0){ if (!bar){ bar = document.createElement('div'); bar.className='eye'; bar.innerHTML='<i></i>'; el.appendChild(bar); } bar.firstChild.style.width = Math.min(100, PK.acc[i]/.45*100)+'%'; }
    else if (bar) bar.remove();
    if (PK.acc[i] >= .45){ it.vis = 'seen'; updSlot(i,'pop'); SFX.reveal(it.r); if (it.r==='l'||it.r==='e') confetti(r.left+r.width/2, r.top+r.height/2, it.r==='l'?40:16, 6.3); updEst(); }
  });
  if (PK.left <= 0) return endPeek();
  requestAnimationFrame(peekLoop);
}
function endPeek(){
  if (!PK) return; PK = null;
  $('peekHint').classList.remove('go');
  document.querySelectorAll('#items .eye').forEach(e=>e.remove());
  setDoor(''); SFX.door();
  au(); setTimeout(()=>{ SFX.gavel(); banner('AUCTION!', '🔨'); startAuction(); }, 450);
}
function gavelHit(){}
function auctSay(t){ $('call').textContent = t; }
function updEst(){
  const lv = S.lv.lens;
  if (!lv){ $('est').classList.add('hidden'); return; }
  if (L.est == null){ const e = LENS_ERR[lv]; L.estC = L.V*Math.exp(gauss()*e*.5); L.est = e; }
  const e = L.est;
  $('estV').textContent = money(L.estC*(1-e)) + '–' + money(L.estC*(1+e));
  $('est').classList.remove('hidden');
}
$('bFlash').onclick = () => flashAt(-1);
function flashAt(target){
  if (flashLeft <= 0 || phase!=='pPeek') return;
  const hid = L.items.map((it,i)=>it.vis!=='seen'?i:-1).filter(i=>i>=0);
  if (!hid.length) return;
  const boxes = hid.filter(i=>L.items[i].vis==='box');
  const i = target >= 0 ? target : boxes.length ? pick(boxes) : pick(hid);
  flashLeft--; $('flashN').textContent = flashLeft; $('bFlash').disabled = flashLeft<=0;
  L.items[i].vis = 'seen';
  const n = updSlot(i,'pop'); n.classList.add('lit');
  const nr = n.getBoundingClientRect();
  SFX.flash(); setTimeout(()=>SFX.reveal(L.items[i].r),120);
  if (L.items[i].r==='l'){ flashScreen(); confetti(nr.left+nr.width/2, nr.top+nr.height/2, 50, 6.3); }
  updEst();
}
$('items').addEventListener('click', e => {
  const s = e.target.closest('.it'); if (!s) return;
  const i = +s.dataset.i;
  if (phase==='pPeek' && PK && PK.on && flashLeft > 0 && L.items[i].vis !== 'seen') flashAt(i);
});
$('bSkip').onclick = () => { SFX.tap(); PK = null; S.day++; save(); newDay(); renderHub(); };
$('bStart').onclick = () => { if (!PK || !PK.on) return; endPeek(); };

/* ---------- Budgivare ---------- */
function renderBidders(){
  $('bidders').innerHTML = L.rv.map((r,i)=>`<div class="br" id="rv${i}"><span class="face emo" style="background:${r.p.c}">${r.p.f}</span><span class="nm chunky">${r.p.n}</span><span class="st" id="rs${i}">👀</span></div>`).join('')
    + `<div class="br me" id="rvMe"><span class="face emo" style="background:#7dff9b">🫵</span><span class="nm chunky">YOU</span><span class="st" id="rsMe">👀</span></div>`;
}
function setStatus(i, t){ const s = $(i==='me' ? 'rsMe' : 'rs'+i); if (s) s.textContent = t; const row = $(i==='me'?'rvMe':'rv'+i); if (row){ row.classList.remove('ping'); void row.offsetWidth; row.classList.add('ping'); } }
function say(i, t){ setStatus(i, t); }
function rivalState(){
  L.rv.forEach((r,i)=>{ const el = $('rv'+i); if (!el) return; el.classList.toggle('out', r.out); el.classList.toggle('lead', !!A && A.leader===i);
    if (A && !A.done){ const s = $('rs'+i); if (r.out) s.textContent = '✋ OUT'; else if (A.leader===i) s.textContent = money(A.price); else if (!/😬|😳/.test(s.textContent)) s.textContent = 'IN'; } });
  const me = $('rvMe'); if (me && A){ me.classList.toggle('lead', A.leader==='me'); me.classList.toggle('out', A.playerOut); $('rsMe').textContent = A.playerOut ? '🏳️ OUT' : A.leader==='me' ? money(A.price) : 'IN'; }
}
function renderNotes(){
  const seen = L.items.filter(i=>i.vis==='seen').sort((a,b)=>b.v-a.v), unk = L.items.length - seen.length;
  $('notes').innerHTML = seen.slice(0,6).map(i=>`<span class="nt r-${i.r}"><span class="emo">${i.e}</span>${money(i.v)}</span>`).join('') + (seen.length>6?`<span class="nt">+${seen.length-6}</span>`:'') + (unk?`<span class="nt unk"><span class="emo">❓</span>×${unk}</span>`:'');
}

/* ---------- Auktion ---------- */
const COUNT = 3.0;
function startAuction(){
  setPanel('pBid');
  A = { price:L.open, leader:null, t:0, left:COUNT+1.2, done:false, playerOut:false, speed:1, called:0 };
  renderNotes();
  planRivals(true);
  updBid(); rivalState(); $('call').textContent = 'CURRENT BID';
  try { if (window.BN){ BN.levelStart(L.ti+1); BN.gameplayStart(); } } catch(e){}
  lastT = performance.now(); requestAnimationFrame(loop);
}
function nextBid(){ return A.leader===null ? A.price : A.price + L.t.inc; }
function planRivals(first){
  const nb = nextBid();
  L.rv.forEach((r,i)=>{
    if (r.out) { r.plan=-1; return; }
    if (A.leader === i){ r.plan=-1; return; }
    if (nb > r.max){ r.out = true; r.plan=-1; return; }
    const late = Math.random() < .3;
    r.plan = A.t + (first ? R(.8,2.6) : late ? R(1.8,2.75) : R(.35,1.6));
  });
  rivalState();
}
function updBid(){
  const p = $('price'); p.textContent = money(A.price); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
  const nb = nextBid();
  $('bidV').textContent = money(nb);
  $('jumpV').textContent = money(L.t.inc*5);
  const mine = A.leader === 'me';
  $('bBid').disabled = mine || nb > S.cash || A.playerOut || A.done;
  $('bJump').disabled = mine || A.price + L.t.inc*5 > S.cash || A.playerOut || A.done;
  $('bPass').disabled = A.playerOut || A.done || mine;
}
function placeBid(who, amount){
  A.price = amount; A.leader = who; A.left = COUNT; A.called = 0;
  $('call').textContent = 'CURRENT BID'; $('bidCard').classList.remove('hot');
  if (who === 'me') SFX.bid(); else SFX.rival();
  planRivals(false); updBid();
  const row = $(who==='me' ? 'rvMe' : 'rv'+who); if (row){ row.classList.remove('ping'); void row.offsetWidth; row.classList.add('ping'); }
}
$('bBid').onclick = () => { if (!A || A.done || A.leader==='me') return; const nb = nextBid(); if (nb > S.cash) return; placeBid('me', nb); };
$('bJump').onclick = () => {
  if (!A || A.done || A.leader==='me') return;
  const nb = A.price + L.t.inc*5; if (nb > S.cash) return;
  placeBid('me', nb);
  L.rv.forEach((r,i)=>{ if (r.out) return; if (Math.random() < .45 + .12*S.lv.nerve){ r.max *= 1 - R(.05,.12) - .04*S.lv.nerve; $('rs'+i).textContent = pick(['😬','😳']) + ' IN'; } });
};
$('bPass').onclick = () => {
  if (!A || A.done || A.leader === 'me') return; A.playerOut = true; A.speed = 3; SFX.tap(); updBid(); rivalState();
};
let lastT = 0, paused = false;
function loop(now){
  if (!A || A.done) return;
  const dt = paused ? 0 : Math.max(0, Math.min(.1, (now-lastT)/1000))*A.speed; lastT = now; A.t += dt; A.left -= dt;
  let best = -1, bt = 1e9;
  L.rv.forEach((r,i)=>{ if (r.plan>=0 && r.plan<=A.t && r.plan<bt){ bt=r.plan; best=i; } });
  if (best >= 0){
    const r = L.rv[best], nb = nextBid();
    if (nb <= r.max) placeBid(best, nb); else { r.out = true; r.plan=-1; rivalState(); }
  }
  $('tbar').style.width = Math.max(0, Math.min(100, 100*A.left/COUNT)) + '%';
  const stage = A.left > COUNT*2/3 ? 0 : A.left > COUNT/3 ? 1 : A.left > 0 ? 2 : 3;
  if (stage > A.called){
    A.called = stage;
    if (stage===1){ $('call').textContent = 'GOING ONCE…'; SFX.tick(); }
    if (stage===2){ $('call').textContent = 'GOING TWICE…'; SFX.tick(); $('bidCard').classList.add('hot'); }
  }
  if (A.left <= 0){ return endAuction(); }
  requestAnimationFrame(loop);
}
function endAuction(){
  A.done = true; SFX.gavel(); $('bidCard').classList.remove('hot'); $('tbar').style.width = '0%';
  $('call').textContent = A.leader===null ? 'NO SALE' : 'SOLD!';
  if (A.leader==='me'){ banner('SOLD!', '🫵 ' + money(A.price), '#7dff9b'); confetti(innerWidth/2, innerHeight*.3, 40, 3); }
  $('unit').classList.add('shake'); setTimeout(()=>$('unit').classList.remove('shake'),400);
  updBid(); rivalState();
  try { if (window.BN) BN.gameplayStop(); } catch(e){}
  setTimeout(() => { if (A.leader === 'me') beginOpen(); else lostLot(); }, 900);
}

/* ---------- Öppna & sälj ---------- */
let openVal = 0;
function resHead(kicker, big){ $('resK').textContent = kicker; $('resBig').textContent = big; }
function beginOpen(){
  S.cash -= A.price; S.lots++; save(); hud();
  setPanel('pOpen'); openVal = 0;
  resHead('SOLD TO YOU!', 'You paid ' + money(A.price));
  $('resList').innerHTML = ''; $('resSum').innerHTML = ''; $('resBtns').classList.add('hidden');
  $('resRows').innerHTML = `<div><span>Paid</span><b>${money(A.price)}</b></div><div><span>Resale value</span><b id="rvVal">$0</b></div>`;
  setDoor('open'); SFX.door();
  setTimeout(() => { $('room').classList.add('lit'); $('dark').classList.remove('on'); SFX.light(); }, 650);
  const order = L.items.map((it,i)=>i).sort((a,b)=>L.items[a].y-L.items[b].y);
  let k = 0;
  const step = () => {
    if (phase!=='pOpen') return;
    if (k >= order.length) return setTimeout(finishSale, 350);
    const i = order[k++], it = L.items[i];
    openVal += it.v;
    if (it.vis !== 'seen'){ it.vis = 'seen'; const n = updSlot(i,'pop'); SFX.box(); setTimeout(()=>SFX.reveal(it.r),50);
      const r = n.getBoundingClientRect();
      if (it.r==='l'){ flashScreen(); confetti(r.left+r.width/2, r.top+r.height/2, 70, 6.3); banner('LEGENDARY!', it.e + ' ' + it.n); }
      else if (it.r==='e'){ confetti(r.left+r.width/2, r.top+r.height/2, 28, 6.3); }
      fx('+'+money(it.v), r.left+r.width/2, r.top, it.r==='l'?'#ffcc33':it.r==='e'?'#d9a6ff':it.r==='r'?'#8fc0ff':'#7dff9b');
    } else { const t = $('tags').querySelector(`[data-t="${i}"]`); if (t){ t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); } tone(700,.05,'triangle',.06); }
    $('rvVal').textContent = money(openVal);
    setTimeout(step, it.r==='l' ? 900 : it.r==='e' ? 420 : it.r==='r' ? 260 : 170);
  };
  setTimeout(step, 1100);
}
function itemRows(){ return L.items.slice().sort((a,b)=>b.v-a.v).slice(0,3).map(i=>`<div class="ri r-${i.r}"><span class="emo">${i.e}</span><span>${i.n}</span><b>${money(i.v)}</b></div>`).join(''); }
function finishSale(){
  if (phase!=='pOpen') return; phase = 'sold';
  const base = Math.round(openVal*sellMult()), profit0 = base - A.price;
  if (profit0 > 0) S.streak++; else S.streak = 0;
  const sm = profit0 > 0 ? streakMult() : 1, bonus = Math.round(base*(sm-1)), total = base + bonus, net = total - A.price;
  const fresh = [];
  L.items.forEach(it => { if (it.r!=='c' && !S.col[it.e]){ S.col[it.e] = 1; fresh.push(it.e); } });
  S.cash += total; S.profit += net; S.best = Math.max(S.best, S.cash); S.day++;
  const lvBefore = S.level;
  gainXP(12 + Math.sqrt(Math.max(0, net)/L.t.mult)*3 + fresh.length*20 + (L.items.some(i=>i.r==='l')?40:0));
  save(); SFX.coin();
  try { if (window.BN){ BN.score(Math.round(S.cash), 'Cash', true); if (net > 0) BN.levelComplete(L.ti+1); if (net > A.price) BN.happyTime(); } } catch(e){}
  const good = net >= 0, mult = sellMult();
  $('resList').innerHTML = itemRows();
  $('resRows').innerHTML = `<div><span>Paid</span><b>${money(A.price)}</b></div><div><span>Resale value</span><b>${money(openVal)}</b></div>`
    + (base-openVal >= 1 ? `<div><span>🤝 Sale bonus x${mult.toFixed(2)}</span><b>+${money(base-openVal)}</b></div>` : '')
    + (bonus > 0 ? `<div class="hotrow"><span>🔥 Streak x${sm.toFixed(2).replace(/0$/,'')}</span><b>+${money(bonus)}</b></div>` : '')
    + `<div class="tot"><span>Profit</span><b id="resN" class="${good?'plus':'minus'}">$0</b></div>`;
  $('resSum').innerHTML = (fresh.length?`<div class="newItems">${fresh.map(e=>`<span class="emo">${e}</span>`).join('')}</div>`:'') + (S.level>lvBefore?`<div class="lvlB chunky">⭐ LEVEL ${S.level} · ${lvTitle(S.level)}</div>`:'');
  $('resBtns').classList.remove('hidden');
  countUp($('resN'), Math.abs(net), good?'+':'-', 900);
  coinsTo($('resN'), Math.min(24, 6 + Math.round(Math.log10(Math.max(10,total))*3)));
  setTimeout(()=>{ countCash(); hud(); }, 650);
  if (good){ setTimeout(()=>SFX.buy(),200); const r = $('resN').getBoundingClientRect(); confetti(r.left+r.width/2, r.top, net > A.price*1.5 ? 140 : 50, 3); if (net > A.price*1.5){ flashScreen(); banner('JACKPOT!'); } }
  else SFX.sad();
}
function lostLot(){
  setPanel('pLost');
  const who = A.leader === null ? null : L.rv[A.leader];
  resHead(who ? 'SOLD TO ' + who.p.n.toUpperCase() : 'NO SALE', who ? who.p.f + ' paid ' + money(A.price) : 'Nobody bid');
  $('resRows').innerHTML = `<div><span>Worth</span><b>${money(L.V)}</b></div>` + (who ? `<div class="tot"><span>${who.p.n}'s profit</span><b class="${L.V>=A.price?'plus':'minus'}">${L.V>=A.price?'+':''}${money(L.V-A.price)}</b></div>` : '');
  $('resList').innerHTML = itemRows(); $('resSum').innerHTML = ''; $('resBtns').classList.remove('hidden');
  setDoor('open'); SFX.door();
  setTimeout(()=>{ $('room').classList.add('lit'); $('dark').classList.remove('on'); L.items.forEach((it,i)=>{ if (it.vis!=='seen'){ it.vis='seen'; setTimeout(()=>{ updSlot(i,'pop'); if (i%3===0) SFX.box(); }, i*45); } }); }, 600);
  gainXP(4); S.day++; save();
}
$('bNextU').onclick = () => { SFX.tap(); newDay(); renderHub(); };
$('bHQ').onclick = () => { SFX.tap(); newDay(); goMenu(); };

/* ---------- Meny & inställningar ---------- */
function renderMenu(){
  $('mCash').textContent = money(S.cash); $('mLvl').textContent = 'Lv.' + S.level + ' · ' + lvTitle(S.level); $('mXp').style.width = Math.min(100, 100*S.xp/xpNeed(S.level)) + '%';
  const r = incomeRate(); $('mRateW').classList.toggle('hidden', r<=0); $('mRate').textContent = '+' + money(r) + '/s';
  $('mUpDot').classList.toggle('hidden', $('upDot').classList.contains('hidden'));
  $('mRecDot').classList.toggle('hidden', $('wkDot').classList.contains('hidden'));
}
function goMenu(){ show('menu'); hud(); renderMenu(); }
(function(){ const bg = $('mbg'), em = ['👑','💎','🎸','📷','🗿','💰','🏆','🚲','⌚','🧸','🎮','💍','🔨','📦'];
  for (let i=0;i<14;i++){ const sp = document.createElement('span'); sp.textContent = em[i%em.length]; sp.style.left = (i*7.3+R(0,4))+'%'; sp.style.animationDuration = R(9,16)+'s'; sp.style.animationDelay = (-R(0,16))+'s'; bg.appendChild(sp); } })();
$('mPlay').onclick = () => { au(); SFX.bid(); renderHub(); };
$('mRec').onclick = () => { au(); SFX.tap(); openOv('ovWk'); };
$('mUp').onclick = () => { au(); SFX.tap(); openOv('ovUp'); };
$('mCol').onclick = () => { au(); SFX.tap(); openOv('ovCol'); };
$('mSet').onclick = () => { au(); SFX.tap(); openOv('ovSet'); };
$('bHome').onclick = () => { au(); SFX.tap(); goMenu(); };
function renderSet(){ $('sSnd').textContent = S.mute ? 'OFF' : 'ON'; $('sFx').textContent = S.nofx ? 'OFF' : 'ON'; $('sReset').textContent = 'RESET'; $('sReset').dataset.arm = ''; }
$('sSnd').onclick = () => { S.mute = !S.mute; au(); if (AU.out) AU.out.gain.value = S.mute?0:.5; save(); renderSet(); SFX.tap(); };
$('sFx').onclick = () => { S.nofx = !S.nofx; save(); renderSet(); SFX.tap(); if (!S.nofx){ const r = $('sFx').getBoundingClientRect(); confetti(r.left+r.width/2, r.top, 30); } };
$('sHelp').onclick = () => { closeOv('ovSet'); openOv('ovHelp'); };
$('sReset').onclick = () => {
  const b = $('sReset');
  if (!b.dataset.arm){ b.dataset.arm = '1'; b.textContent = 'SURE?'; SFX.sad(); return; }
  const keep = { mute:S.mute, nofx:S.nofx, helped:true }; S = Object.assign(DEF(), keep); save(); cashShown = null; closeOv('ovSet'); newDay(); goMenu();
};

/* ---------- Upgrades & collection ---------- */
function openOv(id){ $(id).classList.remove('hidden'); if (id==='ovSet') renderSet(); if (id==='ovUp') renderUp(); if (id==='ovCol') renderCol(); if (id==='ovWk') renderWk(); }
function closeOv(id){ $(id).classList.add('hidden'); hud(); }
document.querySelectorAll('.ov').forEach(ov => ov.addEventListener('click', e => { if (e.target===ov || e.target.closest('[data-close]')) { SFX.tap(); closeOv(ov.id); } }));
function renderUp(){
  $('upList').innerHTML = UPG.map(u => {
    const lv = S.lv[u.id], max = u.cost.length, c = u.cost[lv];
    return `<div class="upg"><span class="emo">${u.icon}</span><div class="t">${u.name}<small>${u.sub}</small><div class="lv">${u.cost.map((_,i)=>`<i class="${i<lv?'on':''}"></i>`).join('')}</div></div>
      <button class="buy" data-u="${u.id}" ${lv>=max||S.cash<c?'disabled':''}>${lv>=max?'MAX':money(c)}</button></div>`;
  }).join('');
  $('upList').querySelectorAll('.buy').forEach(b => b.onclick = () => {
    const u = UPG.find(x=>x.id===b.dataset.u), lv = S.lv[u.id], c = u.cost[lv];
    if (lv>=u.cost.length || S.cash < c) return;
    au(); S.cash -= c; S.lv[u.id]++; save(); SFX.buy(); hud(); renderUp(); { const r = b.getBoundingClientRect(); confetti(r.left+r.width/2, r.top, 30); } gainXP(10); save();
    if (phase==='pPeek' && L){ if (u.id==='lens'){ L.est=null; updEst(); } if (u.id==='flash'){ flashLeft++; $('bFlash').classList.remove('hidden'); $('flashN').textContent=flashLeft; $('bFlash').disabled=false; $('bFlash').classList.remove('hidden'); } }
    if (!$('hub').classList.contains('hidden')) renderHub();
  });
}
function renderCol(){
  const n = COLLECT.filter(([,x])=>S.col[x[0]]).length;
  $('colN').textContent = n + '/' + COLLECT.length;
  $('colGrid').innerHTML = COLLECT.map(([r,[e,nm]]) => { const has = !!S.col[e]; return `<div class="ci r-${r} ${has?'':'no'}"><span class="emo">${e}</span><small>${has?nm:'???'}</small></div>`; }).join('');
}
$('bUp').onclick = () => { au(); SFX.tap(); openOv('ovUp'); };
$('bWk').onclick = () => { au(); SFX.tap(); openOv('ovWk'); };
$('bCol').onclick = () => { au(); SFX.tap(); openOv('ovCol'); };


addEventListener('resize', () => { fxSize(); });

/* ---------- Start ---------- */
function init(){
  load(); fxInit();
  // pengar medan du var borta (Mover krävs för mer än lite)
  if (S.seen && incomeRate() > 0){ const away = Math.min((Date.now()-S.seen)/1000, 60*(5 + 10*(S.wk.mover||0))); if (away > 5) S.till = Math.min(tillCap(), (S.till||0) + incomeRate()*away); }
  hud(); newDay(); goMenu();
  let last = performance.now();
  setInterval(() => { const now = performance.now(); tillTick(paused ? 0 : (now-last)/1000); last = now; S.seen = Date.now(); }, 250);
  setInterval(save, 5000);
  try { if (window.BN){ BN.onMute(m => { if (AU.out) AU.out.gain.value = (m||S.mute)?0:.5; }); BN.onPause(p => { paused = !!p; }); BN.loaded(); } } catch(e){}
}
if (window.BN && BN.ready) BN.ready(init); else init();
// testkrok
window.__gg = { get S(){return S;}, get L(){return L;}, get A(){return A;}, get PK(){return PK;}, newDay, renderHub, renderGrid, hud, endPeek };
})();
