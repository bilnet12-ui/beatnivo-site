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
  { id:'garage',    name:'GARAGE',    icon:'🏠', slots:12, cols:4, mult:5,   inc:50,   unlock:2000,  rw:[66,25,8,1] },
  { id:'warehouse', name:'WAREHOUSE', icon:'🏭', slots:15, cols:5, mult:25,  inc:250,  unlock:15000, rw:[62,26,10,2] },
  { id:'vault',     name:'VAULT',     icon:'🏦', slots:15, cols:5, mult:120, inc:1000, unlock:80000, rw:[57,27,12.5,3.5] }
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
  { id:'nerve', icon:'💪', name:'Big voice', sub:'Jump bids scare rivals', cost:[300,2500,18000] }
];
const LENS_ERR = [0, .38, .22, .12, .06];

/* ---------- Save ---------- */
const DEF = () => ({ cash:500, day:1, lv:{flash:0,lens:0,haggle:0,nerve:0}, col:{}, best:500, lots:0, profit:0, mute:false, helped:false });
let S = DEF();
function save(){ try { if (window.BN) BN.save('state', S); else localStorage.setItem('gavel-grab', JSON.stringify(S)); } catch(e){} }
function load(){ try {
  let d = window.BN ? BN.load('state', null) : JSON.parse(localStorage.getItem('gavel-grab')||'null');
  if (d && typeof d === 'object') { S = Object.assign(DEF(), d); S.lv = Object.assign(DEF().lv, d.lv||{}); S.col = d.col||{}; }
} catch(e){} }

/* ---------- Audio ---------- */
const AU = { ctx:null, out:null };
function au(){ if (AU.ctx) return AU.ctx; try { const C = window.AudioContext||window.webkitAudioContext; AU.ctx = new C(); AU.out = AU.ctx.createGain(); AU.out.gain.value = S.mute?0:.5; AU.out.connect(AU.ctx.destination); } catch(e){} return AU.ctx; }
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
  buy(){ [0,.07,.14].forEach((d,i)=>tone(600+i*220,.1,'square',.08,null,d)); }
};

/* ---------- Helpers ---------- */
const tierOk = t => S.best >= t.unlock || S.cash >= t.unlock;
const sellMult = () => 1 + .06*S.lv.haggle + .01*Object.keys(S.col).length;
function roundTo(v, inc){ return Math.max(inc, Math.round(v/inc)*inc); }
function show(id){ ['hub','lot'].forEach(s => $(s).classList.toggle('hidden', s!==id)); }
function fx(text, x, y, col){ const d = document.createElement('div'); d.className='fx'; d.textContent=text; d.style.left=(x-30)+'px'; d.style.top=(y-20)+'px'; if (col) d.style.color=col; document.body.appendChild(d); setTimeout(()=>d.remove(),1000); }
function hud(){
  $('cash').textContent = money(S.cash); $('day').textContent = S.day;
  const canBuy = UPG.some(u => S.lv[u.id] < u.cost.length && S.cash >= u.cost[S.lv[u.id]]*1.5);
  $('upDot').classList.toggle('hidden', !canBuy);
  $('sndI').textContent = S.mute ? '🔇' : '🔊';
}

/* ---------- Generate units ---------- */
function genItem(t, q){
  const w = [t.rw[0], t.rw[1]*q, t.rw[2]*q, t.rw[3]*q], sum = w[0]+w[1]+w[2]+w[3];
  let x = Math.random()*sum, k = 'c';
  if ((x -= w[0]) < 0) k='c'; else if ((x -= w[1]) < 0) k='r'; else if ((x -= w[2]) < 0) k='e'; else k='l';
  const [e,n] = pick(ITEMS[k]), [a,b] = VAL[k];
  let v = R(a,b)*t.mult; v = v < 100 ? Math.round(v) : v < 1000 ? Math.round(v/5)*5 : Math.round(v/50)*50;
  return { r:k, e, n, v };
}
function genLot(ti){
  const t = TIERS[ti];
  let q = Math.exp(gauss()*.45), kind = '';
  const roll = Math.random();
  if (roll < .08){ q *= 2.6; kind = 'hot'; } else if (roll < .22){ q *= .35; }
  const items = [];
  for (let i=0;i<t.slots;i++){
    const it = genItem(t,q); const v = Math.random();
    it.vis = v < .28 ? 'seen' : v < .62 ? 'shadow' : 'box';
    items.push(it);
  }
  if (!items.some(i=>i.vis==='seen')) items[RI(0,items.length-1)].vis = 'seen';
  const V = items.reduce((s,i)=>s+i.v,0);
  return { ti, t, items, V, kind, open: roundTo(V*R(.07,.14), t.inc) };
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
      b.innerHTML = `<div class="door"><span class="emo">${L.t.icon}</span></div><div class="tname chunky">${L.t.name}</div><div class="meta"><span><span class="emo">💵</span>${money(L.t.unlock)}</span></div>`;
      b.onclick = () => { SFX.sad(); b.classList.add('shake'); setTimeout(()=>b.classList.remove('shake'),400); };
    } else {
      b.innerHTML = `${L.kind==='hot'?'<div class="tag chunky">🔥 HOT</div>':''}<div class="door"><span class="emo">${L.t.icon}</span></div><div class="tname chunky">${L.t.name}</div><div class="meta"><span><span class="emo">📦</span>${L.t.slots}</span><span><span class="emo">🔨</span>${money(L.open)}</span></div>`;
      b.onclick = () => { au(); SFX.tap(); startLot(i); };
    }
    box.appendChild(b);
  });
  const minOpen = Math.min.apply(null, hubLots.filter(l=>!l.locked).map(l=>l.open));
  $('odd').classList.toggle('hidden', S.cash >= Math.max(60, minOpen));
  if (!S.helped){ S.helped = true; save(); openOv('ovHelp'); }
}
$('odd').onclick = e => { au(); SFX.coin(); S.cash += 100; fx('+$100', e.clientX, e.clientY); save(); renderHub(); };

/* ---------- Lot: peek ---------- */
let L = null, A = null, flashLeft = 0, phase = '';
function cellSize(){
  if (!L) return;
  const g = $('grid'), u = $('unit'), box = $('unitBox');
  const cols = L.t.cols, rows = Math.ceil(L.t.slots/cols);
  const wide = matchMedia('(min-aspect-ratio:5/4) and (max-height:760px)').matches;
  const availW = (wide ? box.clientWidth : $('lotWrap').clientWidth) - 30;
  let availH;
  if (wide) availH = box.clientHeight - 40;
  else { const used = $('rivals').offsetHeight + $('panel').offsetHeight + 60; availH = $('lot').clientHeight - used; }
  const gap = 7;
  let c = Math.min((availW - gap*(cols-1))/cols, (availH - gap*(rows-1))/rows, 130);
  c = Math.max(38, Math.floor(c));
  g.style.gridTemplateColumns = `repeat(${cols}, ${c}px)`;
  u.style.setProperty('--cell', c+'px');
}
function slotHTML(it, i){
  let cls = 'slot ' + (it.vis==='seen' ? 'r-'+it.r : it.vis);
  return `<div class="${cls}" data-i="${i}"><span class="emo">${it.e}</span>${it.vis==='seen'?`<span class="price">${money(it.v)}</span>`:''}</div>`;
}
function renderGrid(){ $('grid').innerHTML = L.items.map(slotHTML).join(''); cellSize(); }
function updSlot(i, anim){
  const el = $('grid').children[i], it = L.items[i];
  el.outerHTML = slotHTML(it,i);
  const n = $('grid').children[i];
  if (anim) n.classList.add(anim);
  return n;
}
function setPanel(p){ phase = p; ['pPeek','pBid','pOpen','pLost'].forEach(id => $(id).classList.toggle('hidden', id!==p)); }
function seenValue(){ return L.items.reduce((s,i)=>s+(i.vis==='seen'?i.v:0),0); }

function startLot(i){
  L = hubLots[i]; L.rv = [];
  const pool = RIVALS.slice().sort(()=>Math.random()-.5).slice(0, L.ti===0 ? RI(2,3) : 3);
  L.rv = pool.map(p => ({ p, max:0, out:false, plan:-1, scared:0 }));
  flashLeft = S.lv.flash;
  show('lot'); setPanel('pPeek');
  renderRivals(); renderGrid();
  $('openP').textContent = money(L.open);
  $('flashN').textContent = flashLeft;
  $('bFlash').disabled = flashLeft <= 0;
  $('bFlash').classList.toggle('hidden', S.lv.flash === 0);
  updEst();
  requestAnimationFrame(cellSize);
}
function updEst(){
  const lv = S.lv.lens;
  if (!lv){ $('est').classList.add('hidden'); return; }
  if (L.est == null){ const e = LENS_ERR[lv]; L.estC = L.V*Math.exp(gauss()*e*.5); L.est = e; }
  const e = L.est;
  $('estV').textContent = money(L.estC*(1-e)) + '–' + money(L.estC*(1+e));
  $('est').classList.remove('hidden');
}
$('bFlash').onclick = () => {
  if (flashLeft <= 0 || phase!=='pPeek') return;
  const hid = L.items.map((it,i)=>it.vis!=='seen'?i:-1).filter(i=>i>=0);
  if (!hid.length) return;
  // föredra lådor (helt okända) framför skuggor
  const boxes = hid.filter(i=>L.items[i].vis==='box');
  const i = (boxes.length && Math.random()<.65) ? pick(boxes) : pick(hid);
  flashLeft--; $('flashN').textContent = flashLeft; $('bFlash').disabled = flashLeft<=0;
  L.items[i].vis = 'seen';
  const n = updSlot(i,'lit'); n.classList.add('pop');
  const ur = $('unit').getBoundingClientRect(), nr = n.getBoundingClientRect();
  const beam = $('beam'); beam.style.setProperty('--bx', (nr.left+nr.width/2-ur.left)+'px'); beam.style.setProperty('--by',(nr.top+nr.height/2-ur.top)+'px');
  beam.classList.add('on'); setTimeout(()=>beam.classList.remove('on'),450);
  SFX.flash(); setTimeout(()=>SFX.pop(L.items[i].r),120);
};
$('bSkip').onclick = () => { SFX.tap(); S.day++; save(); newDay(); renderHub(); };
$('bStart').onclick = () => { au(); SFX.gavel(); startAuction(); };

/* ---------- Rivals ---------- */
function renderRivals(){
  $('rivals').innerHTML = L.rv.map((r,i)=>`<div class="rv" id="rv${i}"><div class="bub" id="rb${i}"></div><div class="face emo" style="background:${r.p.c}">${r.p.f}</div><div class="nm">${r.p.n}</div></div>`).join('');
}
function say(i, txt, ms){
  const b = $('rb'+i); if (!b) return; b.textContent = txt; b.classList.add('on');
  clearTimeout(b._t); b._t = setTimeout(()=>b.classList.remove('on'), ms||900);
}
function rivalState(){
  L.rv.forEach((r,i)=>{ const el = $('rv'+i); if (!el) return; el.classList.toggle('out', r.out); el.classList.toggle('lead', A && A.leader===i); });
}

/* ---------- Auction ---------- */
const COUNT = 3.0;
function startAuction(){
  setPanel('pBid');
  const sv = seenValue();
  L.rv.forEach(r => {
    const hidden = L.V - sv;
    const est = sv + hidden*Math.exp(gauss()*r.p.noise - r.p.noise*r.p.noise/2);
    r.max = est * r.p.greed * R(.9,1.1);
    if (L.kind==='hot') r.max *= 1.08;
  });
  A = { price:L.open, leader:null, t:0, left:COUNT+1.2, last:-1, done:false, playerOut:false, speed:1, called:0 };
  planRivals(true);
  updBid(); rivalState();
  try { if (window.BN){ BN.levelStart(L.ti+1); BN.gameplayStart(); } } catch(e){}
  lastT = performance.now(); requestAnimationFrame(loop);
}
function nextBid(){ return A.leader===null ? A.price : A.price + L.t.inc; }
function planRivals(first){
  const nb = nextBid();
  L.rv.forEach((r,i)=>{
    if (r.out) { r.plan=-1; return; }
    if (A.leader === i){ r.plan=-1; return; }
    if (nb > r.max){ r.out = true; r.plan=-1; say(i, pick(['🙅','✋','nope','pass','😤','too rich']), 1400); return; }
    // kom in sent ibland för att skapa nerv
    const late = Math.random() < .3;
    r.plan = A.t + (first ? R(.8,2.6) : late ? R(1.8,2.75) : R(.35,1.6));
  });
  rivalState();
}
function updBid(){
  const p = $('price'); p.textContent = money(A.price); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
  const ld = $('leader');
  if (A.leader === 'me'){ ld.innerHTML = '<span class="emo">🫵</span>'; ld.style.background = '#7dff9b'; }
  else if (A.leader === null){ ld.innerHTML = '<span class="emo">🔨</span>'; ld.style.background = '#2b2443'; }
  else { ld.innerHTML = `<span class="emo">${L.rv[A.leader].p.f}</span>`; ld.style.background = L.rv[A.leader].p.c; }
  const nb = nextBid();
  $('bidV').textContent = money(nb);
  $('jumpV').textContent = money(L.t.inc*5).replace('$','$');
  const mine = A.leader === 'me';
  $('bBid').disabled = mine || nb > S.cash || A.playerOut || A.done;
  $('bJump').disabled = mine || (A.leader===null ? A.price : A.price) + L.t.inc*5 > S.cash || A.playerOut || A.done;
  $('bPass').disabled = A.playerOut || A.done;
}
function placeBid(who, amount){
  A.price = amount; A.leader = who; A.left = COUNT; A.called = 0;
  setClock(0); $('call').textContent = '';
  if (who === 'me') SFX.bid(); else { SFX.rival(); say(who, money(amount), 700); }
  planRivals(false); updBid();
}
$('bBid').onclick = () => { if (!A || A.done || A.leader==='me') return; const nb = nextBid(); if (nb > S.cash) return; placeBid('me', nb); };
$('bJump').onclick = () => {
  if (!A || A.done || A.leader==='me') return;
  const nb = A.price + L.t.inc*5; if (nb > S.cash) return;
  // hoppbud skrämmer: rivaler sänker sin gräns lite
  L.rv.forEach((r,i)=>{ if (r.out) return; if (Math.random() < .45 + .12*S.lv.nerve){ r.max *= 1 - R(.05,.12) - .04*S.lv.nerve; say(i, pick(['😬','😳','whoa']), 800); } });
  placeBid('me', nb);
};
$('bPass').onclick = () => {
  if (!A || A.done) return; A.playerOut = true; A.speed = 3; SFX.tap(); updBid();
  if (A.leader === 'me') { /* kan inte passa när man leder */ A.playerOut=false; A.speed=1; }
};
function setClock(n){ [...$('clock').children].forEach((c,i)=>c.classList.toggle('on', i<n)); }
let lastT = 0, paused = false;
function loop(now){
  if (!A || A.done) return;
  const dt = paused ? 0 : Math.max(0, Math.min(.1, (now-lastT)/1000))*A.speed; lastT = now; A.t += dt; A.left -= dt;
  // rivaler som ska buda
  let best = -1, bt = 1e9;
  L.rv.forEach((r,i)=>{ if (r.plan>=0 && r.plan<=A.t && r.plan<bt){ bt=r.plan; best=i; } });
  if (best >= 0){
    const r = L.rv[best], nb = nextBid();
    if (nb <= r.max) placeBid(best, nb); else { r.out = true; r.plan=-1; say(best,'🙅',1200); rivalState(); }
  }
  // klubban
  const stage = A.left > COUNT*2/3 ? 0 : A.left > COUNT/3 ? 1 : A.left > 0 ? 2 : 3;
  if (stage > A.called){
    A.called = stage; setClock(stage);
    if (stage===1){ $('call').textContent = 'ONCE'; SFX.tick(); }
    if (stage===2){ $('call').textContent = 'TWICE'; SFX.tick(); }
  }
  if (A.left <= 0){ return endAuction(); }
  requestAnimationFrame(loop);
}
function endAuction(){
  A.done = true; setClock(3); SFX.gavel();
  $('call').textContent = A.leader===null ? 'NO SALE' : 'SOLD!';
  document.getElementById('unit').classList.add('shake'); setTimeout(()=>$('unit').classList.remove('shake'),400);
  updBid();
  try { if (window.BN) BN.gameplayStop(); } catch(e){}
  setTimeout(() => {
    if (A.leader === 'me') beginOpen();
    else lostLot();
  }, 900);
}

/* ---------- Open & sell ---------- */
let openVal = 0;
function beginOpen(){
  S.cash -= A.price; S.lots++; save(); hud();
  setPanel('pOpen'); openVal = 0;
  L.items.forEach(it => { it.opened = it.vis === 'seen'; if (it.opened) openVal += it.v; });
  [...$('grid').children].forEach((el,i)=>{ if (!L.items[i].opened) el.classList.add('tap'); });
  $('tPaid').textContent = money(A.price);
  updTally(); $('bOpenAll').classList.remove('hidden'); $('bSell').classList.add('hidden');
  if (L.items.every(i=>i.opened)) allOpen();
}
function updTally(){
  $('tVal').textContent = money(openVal*sellMult());
  const net = openVal*sellMult() - A.price, n = $('tNet');
  n.textContent = (net>=0?'+':'') + money(net); n.style.color = net>=0 ? '#7dff9b' : '#ff8aa0';
}
function openSlot(i, quiet){
  const it = L.items[i]; if (it.opened) return;
  it.opened = true; it.vis = 'seen'; openVal += it.v;
  const n = updSlot(i,'pop');
  if (!quiet){ SFX.box(); setTimeout(()=>SFX.pop(it.r),60);
    const r = n.getBoundingClientRect(); fx('+'+money(it.v*sellMult()), r.left+r.width/2, r.top, it.r==='l'?'#ffcc33':it.r==='e'?'#d9a6ff':it.r==='r'?'#8fc0ff':'#7dff9b'); }
  updTally();
  if (L.items.every(x=>x.opened)) allOpen();
}
$('grid').addEventListener('click', e => {
  const s = e.target.closest('.slot'); if (!s || phase!=='pOpen') return;
  openSlot(+s.dataset.i);
});
$('bOpenAll').onclick = () => {
  const left = L.items.map((it,i)=>it.opened?-1:i).filter(i=>i>=0);
  left.forEach((i,k)=>setTimeout(()=>openSlot(i, k%2===1), k*110));
};
function allOpen(){ $('bOpenAll').classList.add('hidden'); $('bSell').classList.remove('hidden'); }
$('bSell').onclick = () => {
  if (phase!=='pOpen') return; phase = 'sold';
  const mult = sellMult(), total = Math.round(openVal*mult), net = total - A.price;
  const fresh = [];
  L.items.forEach(it => { if (it.r!=='c' && !S.col[it.e]){ S.col[it.e] = 1; fresh.push(it.e); } });
  S.cash += total; S.profit += net; S.best = Math.max(S.best, S.cash); S.day++;
  save(); SFX.coin();
  try { if (window.BN){ BN.score(Math.round(S.cash), 'Cash', true); if (net > 0) BN.levelComplete(L.ti+1); if (net > A.price) BN.happyTime(); } } catch(e){}
  const good = net >= 0;
  $('res').innerHTML = `
    <div class="stamp chunky" style="color:${good?'#3fcf6a':'#ff4b6e'}">${net > A.price*1.5 ? 'JACKPOT!' : good ? 'PROFIT' : 'OUCH'}</div>
    <div class="resN chunky ${good?'plus':'minus'}">${good?'+':''}${money(net)}</div>
    <div class="resRow"><span>🔨 ${money(A.price)}</span><span>💰 ${money(total)}</span></div>
    ${fresh.length?`<div class="newItems">${fresh.map(e=>`<span class="emo">${e}</span>`).join('')}</div>`:''}
    <button class="big y chunky" id="bRes" style="width:100%">NEXT DAY ▶</button>`;
  openOv('ovRes');
  if (good) setTimeout(()=>SFX.buy(),200); else SFX.sad();
  $('bRes').onclick = () => { closeOv('ovRes'); newDay(); renderHub(); };
};
function lostLot(){
  setPanel('pLost');
  L.items.forEach((it,i)=>{ if (it.vis!=='seen'){ it.vis='seen'; setTimeout(()=>updSlot(i,'pop'), i*40); } });
  if (A.leader === null){ $('lWho').textContent = '🔨'; $('lPaid').textContent = '—'; }
  else { $('lWho').textContent = L.rv[A.leader].p.f; $('lPaid').textContent = money(A.price); }
  $('lVal').textContent = money(L.V);
  if (A.leader !== null){ const r = L.rv[A.leader]; const won = L.V > A.price; say(A.leader, won ? pick(['😁','sweet!','ka-ching']) : pick(['😭','oops','my wallet']), 2500); }
  S.day++; save();
}
$('bNext').onclick = () => { SFX.tap(); newDay(); renderHub(); };

/* ---------- Upgrades & collection ---------- */
function openOv(id){ $(id).classList.remove('hidden'); if (id==='ovUp') renderUp(); if (id==='ovCol') renderCol(); }
function closeOv(id){ $(id).classList.add('hidden'); }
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
    au(); S.cash -= c; S.lv[u.id]++; save(); SFX.buy(); hud(); renderUp();
    if (phase==='pPeek' && L){ if (u.id==='lens'){ L.est=null; updEst(); } if (u.id==='flash'){ flashLeft++; $('flashN').textContent=flashLeft; $('bFlash').disabled=false; $('bFlash').classList.remove('hidden'); } }
    if (!$('hub').classList.contains('hidden')) renderHub();
  });
}
function renderCol(){
  const n = COLLECT.filter(([,x])=>S.col[x[0]]).length;
  $('colN').textContent = n + '/' + COLLECT.length;
  $('colGrid').innerHTML = COLLECT.map(([r,[e,nm]]) => { const has = !!S.col[e]; return `<div class="ci r-${r} ${has?'':'no'}"><span class="emo">${e}</span><small>${has?nm:'???'}</small></div>`; }).join('');
}
$('bUp').onclick = () => { au(); SFX.tap(); openOv('ovUp'); };
$('bCol').onclick = () => { au(); SFX.tap(); openOv('ovCol'); };
$('bHelp').onclick = () => { au(); SFX.tap(); openOv('ovHelp'); };
$('bSnd').onclick = () => { S.mute = !S.mute; au(); if (AU.out) AU.out.gain.value = S.mute?0:.5; save(); hud(); };

addEventListener('resize', () => cellSize());

/* ---------- Start ---------- */
function init(){
  load(); hud(); newDay(); renderHub();
  try { if (window.BN){ BN.onMute(m => { if (AU.out) AU.out.gain.value = (m||S.mute)?0:.5; }); BN.onPause(p => { paused = !!p; }); BN.loaded(); } } catch(e){}
}
if (window.BN && BN.ready) BN.ready(init); else init();
// testkrok
window.__gg = { get S(){return S;}, get L(){return L;}, get A(){return A;}, newDay, renderHub, renderGrid };
})();
