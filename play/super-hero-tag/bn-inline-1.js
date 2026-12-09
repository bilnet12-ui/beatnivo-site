const W=960,H=540,STEP=1/120,$=s=>document.querySelector(s),cl=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=Math.random;
const COL=[{n:'Red',c:'#ff5468',d:'#c2364a'},{n:'Blue',c:'#4a90ff',d:'#2a5fc4'},{n:'Yellow',c:'#ffc933',d:'#c99512'},{n:'Green',c:'#38d27a',d:'#1f9c55'}];
const KEYS=[{l:'KeyA',r:'KeyD',u:'KeyW',d:'KeyS'},{l:'ArrowLeft',r:'ArrowRight',u:'ArrowUp',d:'ArrowDown'},{l:'KeyJ',r:'KeyL',u:'KeyI',d:'KeyK'},{l:'KeyF',r:'KeyH',u:'KeyT',d:'KeyG'}];
const GK=new Set(KEYS.flatMap(k=>[k.l,k.r,k.u,k.d]));
let sv0={};try{sv0=JSON.parse(localStorage.getItem('tag-s2')||'{}')}catch(e){}
const S=Object.assign({np:4,map:0,dur:60,buffs:true,mode:'classic',hs:null,snd:true,mv:.5,sv:.7,shake:true,rm:matchMedia('(prefers-reduced-motion: reduce)').matches},sv0);
const save=()=>{try{localStorage.setItem('tag-s2',JSON.stringify(S))}catch(e){}};
/* ---------- CrazyGames SDK v3 wrapper ----------
   Every call is guarded: if the script is missing, init fails, or the environment is "disabled",
   the game behaves exactly the same, just without SDK events. Gameplay start/stop are de-duplicated. */
const CG={ok:false,sdk:null,env:'none',playing:false,mute:false,log:[],
  call(fn){if(!this.ok)return;try{fn(this.sdk)}catch(e){console.warn('[CG]',e)}},
  async init(){
    const sdk=window.CrazyGames&&window.CrazyGames.SDK;if(!sdk)return;
    try{await sdk.init();this.env=sdk.environment;if(this.env==='disabled')return;this.sdk=sdk;this.ok=true}catch(e){console.warn('[CG] init failed',e);return}
    this.call(s=>{const st=s.game.settings;this.mute=!!(st&&st.muteAudio)});
    this.call(s=>s.game.addSettingsChangeListener(st=>{this.mute=!!(st&&st.muteAudio);applyVol()}));
    applyVol()},
  loadingStart(){this.log.push('loadingStart');this.call(s=>s.game.loadingStart())},
  loadingStop(){this.log.push('loadingStop');this.call(s=>s.game.loadingStop())},
  /* start: when the player can actually play (countdown begins / resume). stop: pause, match end, menus. */
  start(){if(this.playing)return;this.playing=true;this.log.push('gameplayStart');this.call(s=>s.game.gameplayStart())},
  stop(){if(!this.playing)return;this.playing=false;this.log.push('gameplayStop');this.call(s=>s.game.gameplayStop())}};
window.CG=CG;
const JUMP=800,GRAV=2000,PADV=1150;
/* ---------- maps (world 1600x900) ---------- */
const TH=[
{sk:['#5fb8ff','#d6f1ff'],h:['#b9e6d0','#8fd3a8'],pt:'#7fdc8f',ps:'#8a6a48',fl:'#7fdc8f',fb:'#8a6a48',desc:'Classic multi-level playground with balanced platforms and bounce pads.',diff:'Medium',size:'Standard',mech:'Bounce Pads'},
{sk:['#7a7bff','#ffd1b8'],h:['#d9b8f0','#c49be0'],pt:'#b9f0a5',ps:'#8a6bd6',fl:'#fff',fb:'#fff',desc:'A constellation of floating islands requiring precise jumps and positioning.',diff:'Hard',size:'Vertical',mech:'Floating Islands'},
{sk:['#26304c','#4b5675'],h:['#34405f','#2c3753'],pt:'#aebfdc',ps:'#566a8c',fl:'#aebfdc',fb:'#3a445f',g:1,desc:'High-tech factory equipped with working teleporters and moving platforms.',diff:'Hard',size:'Complex',mech:'Teleporters & Movers'},
{sk:['#ff9cfc','#ffe3fb'],h:['#ffa6d2','#ff85b6'],pt:'#ff54a6',ps:'#b04173',fl:'#ff7ac2',fb:'#b04173',candy:1,desc:'Race through a giant candy factory filled with bounce pads, sliding platforms and chaotic shortcuts.',diff:'Easy',size:'Large',mech:'Moving Platforms & Pads'}
];
const FL=[0,860,1600];
const MAPS=[
{name:'Classic Playground',floor:1,pl:[[120,775,220],[690,775,220],[1260,775,220],[400,690,200],[980,690,200],[250,600,200],[680,600,240],[1200,600,200],[80,510,200],[900,510,220],[1380,510,180],[300,420,200],[1100,420,200],[520,330,200],[900,330,260],[700,240,200]],pads:[[60,860],[800,860],[1540,860],[1440,775]],tp:[],sp:[[200,775],[780,775],[1340,775],[500,860]]},
{name:'Floating Islands',pl:[[60,800,160],[290,760,130],[510,800,130],[720,750,150],[950,800,140],[1180,760,130],[1410,800,150],[200,680,120],[620,670,120],[1050,680,120],[400,590,120],[820,580,130],[1250,590,120],[620,500,120],[1050,490,130],[430,410,120],[820,410,130],[640,320,130],[1100,330,140],[1450,715,110],[1450,625,100]],pads:[[100,800],[795,750],[1115,490],[1480,800]],tp:[],sp:[[140,800],[355,760],[760,750],[1245,760]]},
{name:'Teleport Factory',floor:1,pl:[[80,775,240],[600,775,220],[1280,775,240],[380,690,180],[860,690,200],[150,605,200],[640,605,200],[1100,605,180],[380,520,200],[860,520,200],[1380,520,180],[120,435,200],[620,435,180],[1100,435,200],[380,350,200],[860,350,220],[620,265,200],[1100,265,180],[1180,690,140,{a:110,s:1.1}],[1300,350,130,{a:140,s:.8}]],pads:[[1420,775],[60,860],[1000,860]],tp:[[[200,775],[1500,520]],[[700,860],[720,265]]],sp:[[140,775],[700,775],[1340,775],[400,860]]},
{name:'Candy Chaos Factory',floor:1,pl:[
  [100,775,260],{x:420,y:730,w:200,mv:{a:120,s:1.2}},[700,775,220],{x:1000,y:700,w:180,mv:{a:150,s:0.9}},[1280,775,240],
  [250,640,220],[560,610,240],[900,630,200],[1200,610,180],
  [150,500,200],[500,470,220],[880,480,220],[1250,470,200],
  [320,360,240],[700,340,280],[1080,360,200],
  [520,230,240],[900,230,220]
],pads:[[60,860],[780,860],[1540,860],[680,610],[1000,480],[840,340]],tp:[],sp:[[180,775],[780,775],[1340,775],[500,860]]}
];
MAPS.forEach((m,i)=>{m.w=1600;m.h=900;m.th=TH[i];m.pl=m.pl.map(q=>Array.isArray(q)?{x:q[0],y:q[1],w:q[2],x0:q[0],dx:0}:Object.assign({x0:q.x,dx:0},q));if(m.floor)m.pl.unshift({x:0,y:860,w:1600,f:1,x0:0,dx:0});m.pads=m.pads.map(([x,y])=>({x,y,a:0}));m.tp=(m.tp||[]).map(p=>p.map(([x,y])=>({x,y})))});
/* ---------- teleporter spawn points (predefined per map, validated) ---------- */
MAPS.forEach(m=>{m.tsp=[];if(!m.tp.length)return;
  const ext=q=>q.mv?[q.x0-q.mv.a,q.x0+q.w+q.mv.a]:[q.x,q.x+q.w];
  for(const q of m.pl){if(q.mv)continue;const xs=q.f?[...Array(8)].map((_,i)=>150+i*185):q.w>=200?[q.x+40,q.x+q.w/2,q.x+q.w-40]:[q.x+q.w/2];
    for(const x of xs){const y=q.y;if(x<40||x>m.w-40)continue;
      if(m.sp.some(p=>Math.abs(p[0]-x)<150&&Math.abs(p[1]-y)<150))continue;
      if(m.pads.some(d=>Math.abs(d.x-x)<70&&Math.abs(d.y-y)<8))continue;
      if(m.pl.some(o=>{if(o===q)return false;const [l,r]=ext(o);return l<x+18&&r>x-18&&o.y<y+4&&o.y+20>y-58}))continue;
      m.tsp.push({x,y})}}});
/* ---------- audio manager: music layers, announcer voice, buses ---------- */

let AC,MG,MU,SG,DK,NB,voiceBuf=null,vSrc=null,LY={};const B={};
const A={mode:null,paused:false,nt:0,bi:0,sl:.2,cnt:{}};
const t0=()=>AC.currentTime;
/* CrazyGames muteAudio overrides the in-game toggle: the in-game "Sound" switch can never re-enable audio the platform muted */
function applyVol(){if(!MG)return;MG.gain.value=(S.snd&&!CG.mute)?1:0;MU.gain.value=S.mv;SG.gain.value=S.sv}
function tone(f,t,d,ty,v,f2,dest){const o=AC.createOscillator(),g=AC.createGain();o.type=ty;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(dest||B.fx);o.start(t);o.stop(t+d+.03)}
function noiseHit(t,d,v,lo,hi,dest){const s=AC.createBufferSource();s.buffer=NB;const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=(lo+hi)/2;f.Q.value=.7;const g=AC.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(f);f.connect(g);g.connect(dest);s.start(t,rnd()*.5);s.stop(t+d+.02)}
function initAudio(){
  /* also recovers iOS 'interrupted' contexts; must run inside a user gesture */
  if(AC){if((AC.state==='suspended'||AC.state==='interrupted')&&!A.paused)AC.resume().catch(()=>{});return}
  try{AC=new(window.AudioContext||window.webkitAudioContext)();MG=AC.createGain();MU=AC.createGain();SG=AC.createGain();DK=AC.createGain();
    DK.connect(MU);MU.connect(MG);SG.connect(MG);MG.connect(AC.destination);
    ['fx','tag','tp','win','voice','pw'].forEach(n=>{B[n]=AC.createGain();B[n].connect(SG)});B.voice.gain.value=1.4;
    NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=rnd()*2-1;
    
    applyVol();setInterval(musicTick,100);menuMusic()}catch(e){}}
/* gentle looping menu music, faded in; starts after the first click/key (browser audio rule) */
function menuMusic(){if(!AC||G.st!=='menu'||A.mode==='menu'||A.paused)return;musicStart('menu',.1);if(LY.out){LY.out.gain.value=0;LY.out.gain.setTargetAtTime(1,t0(),.6)}}
function musicStop(fade){if(!LY.out)return;const o=LY.out;o.gain.setTargetAtTime(0,t0(),(fade||.25)/3);setTimeout(()=>{try{o.disconnect()}catch(e){}},(fade||.25)*1000+600);LY={};A.mode=null}
function musicStart(mode,delay){if(!AC)return;musicStop(.05);const o=AC.createGain();o.connect(DK);LY={out:o};
  ['base','perc','tens','fin'].forEach(k=>{const g=AC.createGain();g.gain.value=k==='base'?1:0;g.connect(o);LY[k]=g});A.mode=mode;A.bi=0;A.sl=.2;A.nt=t0()+(delay||.05)}
function musicTick(){
  if(!AC||AC.state!=='running'||!A.mode||!LY.base)return;
  const now=t0(),win=A.mode==='win',menu=A.mode==='menu',r=(win||menu)?99:G.time,ramp=win?1:menu?0:cl((20-r)/10,0,1),fin=!win&&!menu&&r<=10;
  const gs={base:fin?.7:1,perc:ramp,tens:win?0:ramp,fin:fin?1:0};for(const k in gs)LY[k].gain.setTargetAtTime(gs[k],now,.45);
  const target=menu?.25:win?.17:fin?.125:.2-.045*ramp;if(A.nt<now)A.nt=now;
  while(A.nt<now+.3){const b=A.bi,nt=A.nt,sl=A.sl,bar=(b>>3)&3,root=win?[0,5,7,5][bar]:fin?[0,0,5,3][bar]:[0,5,7,0][bar],sc=fin?[0,3,5,7,10]:[0,2,4,7,9];
    if(menu){const mel=[0,4,7,9,7,4,2,4][b%8]+(((b>>3)&1)?2:0);
      if(b%2===0)tone(262*2**((root+mel)/12),nt,.55,'sine',.085,0,LY.base);
      if(b%4===2)tone(524*2**((root+mel)/12),nt,.3,'triangle',.03,0,LY.base);
      if(b%4===0)tone(196*2**((root+[0,7,4,7][(b>>2)&3])/12),nt,.35,'triangle',.04,0,LY.base)}
    else if(win||b%2===0)tone(262*2**((root+sc[(b*3+(b>>2))%5]+(win?12:0))/12),nt,.3,'triangle',.07,0,LY.base);
    if(b%8===0)tone(131*2**(root/12),nt,.9,'sine',.14,0,LY.base);
    noiseHit(nt,.04,.04,6000,10000,LY.perc);if(fin)noiseHit(nt+sl/2,.03,.03,6000,10000,LY.perc);
    if(b%(fin?2:4)===0)tone(150,nt,.12,'sine',.22,45,LY.perc);
    if(b%8===4)noiseHit(nt,.1,.1,1500,5000,LY.perc);
    if(b%8===0)tone(110*2**(root/12),nt,sl*8,'sawtooth',.035,110*2**(root/12)*1.05,LY.tens);
    if(fin){tone(330*2**((root+[0,3,5,7,10,12,10,7][b%8])/12),nt,sl*.9,'square',.03,0,LY.fin);tone(82*2**(root/12),nt,sl*1.7,'sawtooth',.07,0,LY.fin)}
    A.nt+=sl;A.sl+=(target-A.sl)*.2;A.bi++}}
function audioPause(){A.paused=true;if(AC&&AC.state==='running')AC.suspend()}
function audioResume(){A.paused=false;if(AC&&AC.state==='suspended')AC.resume()}
function stopVoice(){if(vSrc){try{vSrc.stop()}catch(e){}vSrc=null}if(DK){DK.gain.cancelScheduledValues(t0());DK.gain.setTargetAtTime(1,t0(),.05)}}
function voice10(){if(!AC||!voiceBuf)return;stopVoice();const t=t0()+.02,s=AC.createBufferSource();s.buffer=voiceBuf;s.connect(B.voice);s.start(t);vSrc=s;s.onended=()=>{if(vSrc===s)vSrc=null};
  DK.gain.cancelScheduledValues(t);DK.gain.setTargetAtTime(.35,t,.05);DK.gain.setTargetAtTime(1,t+voiceBuf.duration,.25)}
const SFX={jump:()=>tone(320,t0(),.13,'square',.05,640),land:()=>tone(130,t0(),.08,'sine',.1,70),
  tag:()=>{const t=t0();tone(380,t,.09,'sine',.32,900,B.tag);tone(1200,t+.06,.1,'triangle',.18,1800,B.tag);noiseHit(t,.03,.12,2000,6000,B.tag)},
  pad:()=>tone(200,t0(),.3,'sine',.14,900),tp:()=>tone(900,t0(),.25,'triangle',.1,200,B.tp),
  block:()=>{const t=t0();tone(1000,t,.12,'triangle',.14,1600,B.pw);tone(500,t+.05,.15,'square',.06,0,B.pw)},tpon:()=>tone(300,t0(),.35,'triangle',.1,1300,B.tp),tpoff:()=>tone(1000,t0(),.3,'triangle',.08,200,B.tp),
  pick:()=>{tone(660,t0(),.08,'triangle',.1);tone(990,t0()+.07,.12,'triangle',.1)},
  pickS:()=>{const t=t0();[600,800,1000,1300].forEach((f,i)=>tone(f,t+i*.045,.1,'sawtooth',.06,f*1.3,B.pw))},
  pickJ:()=>{const t=t0();tone(220,t,.28,'sine',.16,820,B.pw);tone(440,t+.08,.2,'triangle',.08,1200,B.pw)},
  spawn:()=>{const t=t0();tone(1400,t,.18,'sine',.05,2200,B.pw)},
  click:()=>{const t=t0();tone(520,t,.07,'square',.045,780);tone(1040,t+.02,.06,'triangle',.05)},
  back:()=>{const t=t0();tone(460,t,.1,'triangle',.08,250);tone(230,t+.05,.08,'sine',.05)},
  play:()=>{const t=t0();[523,659,784,1047].forEach((f,i)=>tone(f,t+i*.055,.16,'triangle',.09));noiseHit(t,.25,.05,1500,6000,B.fx)},
  on:()=>{const t=t0();tone(480,t,.1,'triangle',.08,900);tone(900,t+.07,.09,'sine',.05)},
  off:()=>{const t=t0();tone(720,t,.1,'triangle',.08,340)},
  hover:()=>tone(1100,t0(),.03,'sine',.022),
  swish:()=>{const t=t0();noiseHit(t,.2,.05,600,4200,B.fx);tone(300,t,.18,'sine',.02,700)},beep:()=>tone(440,t0(),.15,'sine',.12),go:()=>tone(880,t0(),.35,'square',.06),tick:()=>tone(600,t0(),.05,'triangle',.07,900),
  end:()=>{const t=t0();tone(880,t,.35,'square',.08,220,B.win);noiseHit(t,.4,.15,800,5000,B.win)},
  win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,t0()+.7+i*.12,.28,'triangle',.12,0,B.win))};
/* repeated sounds are rate-limited so they never stack into a harsh burst */
const SFX_MIN={click:.04,back:.08,hover:.05,swish:.25,on:.08,off:.08,play:.3,spawn:.5,tick:.05,land:.09,jump:.07,pick:.12,block:.15,pad:.1,tp:.1,tpon:.15,tpoff:.15},sfxLast={};
const sfx=n=>{A.cnt[n]=(A.cnt[n]||0)+1;const now=performance.now()/1000;if(SFX_MIN[n]&&now-(sfxLast[n]||0)<SFX_MIN[n])return;sfxLast[n]=now;if(AC&&AC.state==='running')SFX[n]()};
addEventListener('pointerdown',initAudio);addEventListener('keydown',initAudio);addEventListener('touchend',initAudio);
/* ---------- drawing ---------- */
const X=$('#c').getContext('2d');let dpr=1,iw=1,ih=1;
function rs(){dpr=Math.min(devicePixelRatio||1,2);iw=innerWidth;ih=innerHeight;const c=$('#c');c.width=iw*dpr;c.height=ih*dpr}addEventListener('resize',rs);rs();
function bg(c,th,t,cx){
  const g=c.createLinearGradient(0,-100,0,H+100);g.addColorStop(0,th.sk[0]);g.addColorStop(1,th.sk[1]);c.fillStyle=g;c.fillRect(-1200,-600,W+2400,H+1200);
  if(th.candy){
    c.fillStyle='rgba(255,255,255,0.35)';
    for(let i=0;i<8;i++){
      const x=((i*220-cx*.25+t*20)%1600+1600)%1600-200, y=80+(i*70)%250;
      c.beginPath();c.arc(x,y,35,0,7);c.fill();
      c.fillStyle='rgba(255,100,150,0.3)';c.beginPath();c.arc(x-10,y-10,12,0,7);c.fill();c.fillStyle='rgba(255,255,255,0.35)';
    }
  }else if(th.g){
    c.strokeStyle='rgba(255,255,255,.07)';c.lineWidth=16;[[200,150,110],[620,380,160],[860,120,90]].forEach(([x,y,r],i)=>{c.save();c.translate(((x-cx*.12)%1300+1300)%1300-150,y);c.rotate(t*(S.rm?0:.25)*(i%2?-1:1));c.setLineDash([14,14]);c.beginPath();c.arc(0,0,r,0,7);c.stroke();c.restore()});
  }else{
    c.fillStyle='rgba(255,255,255,.8)';for(let i=0;i<7;i++){const x=(((i*240-cx*.25+(S.rm?0:t*9*(1+i%3*.4)))%1500)+1500)%1500-250,y=60+(i*57)%210;[[0,0,26],[28,6,20],[-28,8,18],[10,-12,18]].forEach(([a,b,r])=>{c.beginPath();c.arc(x+a,y+b,r,0,7);c.fill()})}
  }
  th.h.forEach((col,j)=>{c.fillStyle=col;c.beginPath();c.moveTo(-1200,H+400);for(let x=-1200;x<=2200;x+=40)c.lineTo(x,H-120+j*50+Math.sin((x+cx*(.1+j*.1))*.006*(j+1)+j*2)*34);c.lineTo(2200,H+400);c.fill()});
  ambient(c,th,t,cx)
}
/* ambient life per theme: birds + sun rays, glowing pollen, rising sparks, falling sprinkles */
const AMB=['birds','pollen','sparks','sprinkles'];TH.forEach((th,i)=>th.amb=AMB[i]);
function ambient(c,th,t,cx){const rm=S.rm;c.save();
  if(th.amb==='birds'){
    c.globalCompositeOperation='lighter';
    for(let i=0;i<3;i++){const x=200+i*330+(rm?0:Math.sin(t*.3+i)*30),g=c.createLinearGradient(x,0,x-160,H);g.addColorStop(0,'rgba(255,250,220,.16)');g.addColorStop(1,'rgba(255,250,220,0)');c.fillStyle=g;c.beginPath();c.moveTo(x-30,-20);c.lineTo(x+40,-20);c.lineTo(x-120,H);c.lineTo(x-260,H);c.closePath();c.fill()}
    c.globalCompositeOperation='source-over';c.strokeStyle='rgba(30,50,90,.6)';c.lineWidth=2;c.lineCap='round';
    for(let i=0;i<4;i++){const bx=((t*(rm?0:38+i*9)+i*330)%1500)-150,by=70+i*34+(rm?0:Math.sin(t*1.3+i)*10),fl=rm?3:Math.sin(t*9+i*2)*5;c.beginPath();c.moveTo(bx-9,by-fl);c.quadraticCurveTo(bx-4,by-4,bx,by);c.quadraticCurveTo(bx+4,by-4,bx+9,by-fl);c.stroke()}
  }else if(th.amb==='pollen'){
    for(let i=0;i<20;i++){const x=(((i*91+(rm?0:Math.sin(t*.6+i)*30)-cx*.15)%1100)+1100)%1100-70,y=H-((t*(rm?0:16+i%4*8)+i*53)%(H+40))+20;c.globalAlpha=.35+.35*Math.sin(t*2+i);c.shadowColor=i%2?'#fff':'#ffe9a8';c.shadowBlur=8;c.fillStyle=i%2?'#fff':'#ffe9a8';c.beginPath();c.arc(x,y,2+i%3,0,7);c.fill()}
  }else if(th.amb==='sparks'){
    for(let i=0;i<24;i++){const x=(((i*79+(rm?0:Math.sin(t*.9+i)*18)-cx*.12)%1100)+1100)%1100-70,y=H-((t*(rm?0:34+i%5*14)+i*41)%(H+20))+10,k=1-y/H;c.globalAlpha=Math.max(0,.75-k*.5);c.fillStyle=i%3?'#ffb347':'#7fe8ff';c.shadowColor=c.fillStyle;c.shadowBlur=6;c.beginPath();c.arc(x,y,1.4+i%3*.7,0,7);c.fill()}
  }else if(th.amb==='sprinkles'){
    const cs=['#ff5468','#4a90ff','#ffc933','#38d27a','#fff'];
    for(let i=0;i<28;i++){const x=(((i*67+(rm?0:Math.sin(t+i)*20))%1000)+1000)%1000-20,y=((t*(rm?0:40+i%4*15)+i*37)%(H+30))-15;c.save();c.translate(x,y);c.rotate(rm?i:t*(1+i%3)+i);c.globalAlpha=.8;c.fillStyle=cs[i%5];c.fillRect(-5,-1.6,10,3.2);c.restore()}
  }
  c.restore()}
function plat(c,q,th){
  c.lineJoin='round';c.lineWidth=2.5;c.strokeStyle='#1b2a4a';
  if(th.candy){
    c.fillStyle='#ffb6e6';c.beginPath();c.roundRect(q.x,q.y,q.w,20,8);c.fill();c.stroke();
    c.fillStyle=q.mv?'#ffea75':'#ff54a6';c.beginPath();c.roundRect(q.x,q.y,q.w,10,5);c.fill();c.stroke();
    // candy stripes
    c.fillStyle='#fff';
    for(let candyX=q.x+15;candyX<q.x+q.w-10;candyX+=35){
      c.beginPath();c.arc(candyX,q.y+5,4,0,7);c.fill();
    }
  }else{
    c.fillStyle=th.ps;c.beginPath();c.roundRect(q.x,q.y,q.w,20,6);c.fill();c.stroke();
    c.fillStyle=q.mv?'#ffd23f':th.pt;c.beginPath();c.roundRect(q.x,q.y,q.w,9,5);c.fill();c.stroke();
  }
}
function lvl(c,m,t,all){
  const th=m.th;
  for(const q of m.pl){
    if(q.f){c.fillStyle=th.fb;c.fillRect(-40,q.y,m.w+80,H);c.fillStyle=th.fl;c.fillRect(-40,q.y,m.w+80,12);c.fillStyle='#1b2a4a';c.fillRect(-40,q.y+12,m.w+80,3);continue}
    plat(c,q,th);
  }
  for(const d of m.pads){
    c.fillStyle=th.candy?'#ff2a85':'#ff7a45';c.strokeStyle='#1b2a4a';c.lineWidth=3;c.beginPath();c.roundRect(d.x-20,d.y-9+(d.a>0?5:0),40,9,4);c.fill();c.stroke();
  }
  const tl=(!all&&G.tps&&G.map===m)?G.tps:(m.tp||[]).map(e=>({e,a:1,w:0,st:'on'}));
  const ring=(e,col,al,dash)=>{c.save();c.globalAlpha=al;c.strokeStyle=col;c.fillStyle=col+'55';c.lineWidth=4;if(dash)c.setLineDash([6,6]);c.beginPath();c.ellipse(e.x,e.y-26,12,26,0,0,7);if(!dash)c.fill();c.stroke();if(!dash){c.lineWidth=2;c.beginPath();c.ellipse(e.x,e.y-26,5+Math.sin(t*5)*2,14,0,0,7);c.stroke()}c.restore()};
  tl.forEach((q,i)=>{const col=['#b066ff','#16c4e0'][i%2],al=q.a*(q.w?(.4+.6*Math.abs(Math.sin(t*18))):1);
    if(al>.02)q.e.forEach(e=>ring(e,col,al,false));
    if(q.nx&&q.st==='off')q.nx.forEach(e=>ring(e,'#9aa6c4',.45,true))})
}
function newP(i,x,y){return{i,x,y,vx:0,vy:0,g:true,cy:0,jb:0,sq:0,sqv:0,lean:0,fa:i%2?-1:1,face:i%2?-1:1,ph:0,im:0,tc:0,st:0,b:null,on:null,pose:0,h:-1,cd:0,cdm:1,sh:0,bk:0,fl:0,sf:0,fs:0,spd:1,hk:null,inv:0,invd:4,va:1,hl:0,hlt:0,pg:true,mgf:0,mgm:1}}

/* ---------- player drawing ---------- */
function dpl(c,p,t,tg,lab){const k=COL[p.i],air=!p.g,run=Math.abs(p.vx)/270,mv=p.g&&run>.05;
let sy=1-p.sq*.5+(air?cl(Math.abs(p.vy)/1700,0,.2):0)+(!mv&&p.g&&!S.rm&&!p.pose?Math.sin(t*3+p.i)*.03:0),rot=p.lean,hop=0;
if(p.st>0)rot+=Math.sin(t*34)*.35*p.st/.6;
if(p.ang>0&&!S.rm)rot+=Math.sin(t*60)*.1*p.ang;

if(p.pose===1){
    hop=-Math.abs(Math.sin(t*12+p.i))*14;
    rot=Math.sin(t*12+p.i)*0.15;
    sy+=.08+Math.sin(t*24)*0.04;
}else if(p.pose===2){
    sy*=.82;rot=.32*(p.i%2?-1:1);
}else if(p.pose===3){rot=-.06;sy+=.05}
const sx=Math.pow(sy,-.6)*(.88+.12*Math.abs(p.fa));
c.save();c.translate(p.x+14,p.y+28);c.globalAlpha=p.va==null?1:p.va;
/* spawn/tag protection: blink so everybody can see who is safe */
if(p.im>0&&G.st==='playing'&&!S.rm&&((t*16)|0)%2)c.globalAlpha*=.55;
c.fillStyle='rgba(0,0,0,.18)';c.beginPath();c.ellipse(0,1,13+hop*.2,4,0,0,7);c.fill();if(p.h>=0){c.strokeStyle=k.c;c.lineWidth=2.5;c.beginPath();c.ellipse(0,1,16,5.5,0,0,7);c.stroke()}c.translate(0,hop);c.rotate(rot);c.scale(sx,sy);
c.lineWidth=2.5;c.strokeStyle='#1b2a4a';const H=p.h>=0?HEROES[p.h]:null;if(H)costume(c,p,t,0,H);c.fillStyle=H?H.c3:k.d;

for(const s of[-1,1]){
    const ly=air?-3:(p.pose===1?-Math.abs(Math.sin(t*12+(s>0?0:3.14)))*8:(mv?-Math.max(0,Math.sin(p.ph+(s>0?3.14:0)))*4:0));
    c.beginPath();c.roundRect(s*6-3.5+(air?s*2:0),-9+ly,7,9,3.5);c.fill();c.stroke();
}
if(tg){c.shadowColor='#ffd23f';c.shadowBlur=22}
c.fillStyle=H?H.c1:k.c;c.beginPath();c.roundRect(-13,-35,26,29,12);c.fill();c.stroke();c.shadowBlur=0;c.fillStyle='rgba(255,255,255,.28)';c.beginPath();c.roundRect(-9,-31,7,10,3);c.fill();
if(p.ang>0){c.fillStyle='rgba(255,40,40,'+(.4*p.ang)+')';c.beginPath();c.roundRect(-13,-35,26,29,12);c.fill()}
c.fillStyle=H?H.c2:k.c;
for(const s of[-1,1]){
    const w=Math.sin(p.ph)*s*5;
    let ay=p.pose===2?-10:air?-30:mv?-20+w:-19+Math.sin(t*3+s+p.i)*(S.rm?0:1);
    if(p.pose===1){
        if(s===1){ay=-38+Math.sin(t*12)*4;}
        else{ay=-22+Math.cos(t*12)*4;}
    }
    c.beginPath();c.arc(s*15,ay,4.5,0,7);c.fill();c.stroke();
}
for(const s of[-1,1]){const ex=s*5+p.fa*4;if(p.pose===2){c.beginPath();c.moveTo(ex-3,-27);c.lineTo(ex+3,-21);c.moveTo(ex+3,-27);c.lineTo(ex-3,-21);c.stroke()}else{c.fillStyle='#fff';c.beginPath();c.arc(ex,-24,4.6,0,7);c.fill();c.fillStyle='#1b2a4a';c.beginPath();c.arc(ex+p.fa*1.8,-24,2.2,0,7);c.fill()}}
if(p.ang>.05&&p.pose!==2){c.save();c.globalAlpha*=Math.min(1,p.ang*2);c.strokeStyle='#1b2a4a';c.lineWidth=2.6;c.lineCap='round';for(const s of[-1,1]){const ex=s*5+p.fa*4;c.beginPath();c.moveTo(ex+s*4.5,-31.5);c.lineTo(ex-s*4,-27.5);c.stroke()}c.beginPath();c.arc(p.fa*1.5,-12,4.2,3.5,5.9);c.stroke();c.restore()}
if(H)costume(c,p,t,1,H);if(p.b){c.strokeStyle=p.b.t==='s'?'#ffb020':'#a66bff';c.beginPath();c.roundRect(-17,-39,34,38,14);c.stroke()}
if(tg){c.fillStyle='#ffd23f';c.strokeStyle='#1b2a4a';c.lineWidth=2;c.beginPath();c.moveTo(-9,-37);c.lineTo(-9,-49);c.lineTo(-4,-43);c.lineTo(0,-52);c.lineTo(4,-43);c.lineTo(9,-49);c.lineTo(9,-37);c.closePath();c.fill();c.stroke()}
c.restore();if(lab){c.save();c.globalAlpha=p.va==null?1:p.va;c.font='bold 11px system-ui';c.textAlign='center';c.lineWidth=3.5;c.strokeStyle=p.h>=0?k.d:'#1b2a4a';c.fillStyle='#fff';const y=p.y-(tg?26:10)+hop;c.strokeText('P'+(p.i+1),p.x+14,y);c.fillText('P'+(p.i+1),p.x+14,y);c.restore()}}

function pill(c,x,y,w,h,f,s){c.fillStyle=f;c.strokeStyle=s||'#1b2a4a';c.lineWidth=2;c.beginPath();c.roundRect(x,y,w,h,h/2);c.fill();c.stroke()}
function hud(c,t){const g=G,tt=Math.ceil(g.time),low=tt<=10&&g.st==='playing';const em=g.w10&&!S.rm?Math.max(0,1-g.w10t/.8):0;c.save();c.translate(W/2,28);c.scale(1+.3*em,1+.3*em);c.translate(-W/2,-28);
pill(c,W/2-58,8,116,42,low&&((t*3)|0)%2?'#ffe3e5':'#fff');c.font='900 28px system-ui';c.textAlign='center';c.fillStyle=low?'#e0243a':'#1b2a4a';c.fillText(Math.floor(tt/60)+':'+String(tt%60).padStart(2,'0'),W/2,39);c.restore();
const k=COL[g.tg.i];pill(c,W/2-76,56,152,28,k.c);c.font='900 16px system-ui';c.textAlign='center';c.lineJoin='round';c.lineWidth=4;c.strokeStyle='#1b2a4a';c.strokeText(k.n.toUpperCase()+' IS IT',W/2,76);c.fillStyle='#fff';c.fillText(k.n.toUpperCase()+' IS IT',W/2,76);
g.pl.forEach((p,i)=>{const x=12+i*48;c.fillStyle=COL[p.i].c;c.strokeStyle=p===g.tg?'#ffd23f':'#1b2a4a';c.lineWidth=p===g.tg?4:2.5;c.beginPath();c.arc(x+16,28,16,0,7);c.fill();c.stroke();c.font='900 16px system-ui';c.textAlign='center';c.lineJoin='round';c.lineWidth=3.5;c.strokeStyle='#1b2a4a';c.strokeText(i+1,x+16,34);c.fillStyle='#fff';c.fillText(i+1,x+16,34);
if(p.b){c.fillStyle=p.b.t==='s'?'#ffb020':'#a66bff';c.beginPath();c.roundRect(x+2,48,28*p.b.l/6,5,2);c.fill()}if(S.mode==='hero'&&p.h>=0)heroHud(c,p,x);
if(p===g.tg&&!S.rm){const pr=(t*1.6)%1;c.save();c.globalAlpha=.7*(1-pr);c.strokeStyle='#ffd23f';c.lineWidth=3;c.beginPath();c.arc(x+16,28,17+pr*10,0,7);c.stroke();c.restore()}
c.save();c.font='800 11px system-ui';c.textAlign='center';c.lineJoin='round';c.lineWidth=3.5;c.strokeStyle='#1b2a4a';c.fillStyle=p===g.tg?'#ffd23f':'#fff';const lt=Math.floor(g.itT[p.i])+'s IT';c.strokeText(lt,x+16,82);c.fillText(lt,x+16,82);c.restore()});
c.font='800 14px system-ui';c.textAlign='right';c.fillStyle='#fff';c.strokeStyle='#1b2a4a';c.lineWidth=4;c.strokeText('Esc / P  Pause',W-14,30);c.fillText('Esc / P  Pause',W-14,30);banner(c,t)}
/* ---------- game ---------- */
const K={};let G={st:'menu',scr:'start',pl:[],pk:[],pt:[],pop:[],fw:[],zp:0,hstop:0,cm:{x:800,y:450,z:1}},T=0,acc=0;
function burst(x,y,n,c,sp=160){for(let i=0;i<n;i++){const a=rnd()*6.28,v=rnd()*sp;G.pt.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,l:.5,m:.5,c,s:2+rnd()*3})}}
function dust(p){if(p.va<.5)return;for(let i=0;i<6;i++)G.pt.push({x:p.x+14+(rnd()-.5)*22,y:p.y+28,vx:(rnd()-.5)*130,vy:-rnd()*45,l:.35,m:.35,c:'#fff',s:2+rnd()*2})}
const SCR=['start','players','maps','power','lobby','settings','pause','results'];
function scr(n){
  if(n&&n!==G.scr)sfx('swish');
  G.scr=n;
  SCR.forEach(i=>$('#'+i).classList.toggle('hide',i!==n));
  document.body.classList.toggle('hide-play',n==='settings'&&G.sret2!=='flow');
  if(n==='maps')carouselSnap();
  if(n==='lobby')lobEnter();
  $('#tmode').disabled=!(n==='settings'&&G.sret2==='flow');$('#c').style.cursor='default';
  setTimeout(()=>{const f=$('#'+n+' [data-f]')||$('#'+n+' .opt.sel')||$('#'+n+' .mode[aria-checked="true"]')||$('#'+n+' button');if(f)f.focus({preventScroll:true})},60);
}
function go(n){if(n==='start'){CG.stop();if(A.mode!=='menu')musicStop(.2);stopVoice();audioResume();G.st='menu';setTimeout(menuMusic,300);G.pl=[];G.win=null;G.cf=[];G.resShown=false;G.tps=[];G.waves=[];G.fx=[];G.rings=[];G.pt=[];G.pk=[];G.pop=[];G.fw=[];for(const k in K)K[k]=0}G.sret=n;scr(n)}
function buildTps(m){return m.tp.map((pr,i)=>({e:pr.map(p=>({x:p.x,y:p.y})),st:'on',a:1,w:0,t:0,life:6+rnd()*6+i*1.5,nx:null,cool:0}))}
function tpBusy(q){return G.pl.some(p=>q.e.some(e=>Math.abs(p.x+14-e.x)<44&&Math.abs(p.y+28-e.y)<70))}
function tpBlocked(pr){return G.pl.some(p=>pr.some(e=>Math.abs(p.x+14-e.x)<90&&Math.abs(p.y+14-e.y)<110))}
function pickTp(q){const L=G.map.tsp,oth=G.tps.filter(o=>o!==q).flatMap(o=>o.e.concat(o.nx||[]));
  const ok=p=>!oth.some(o=>Math.hypot(o.x-p.x,o.y-p.y)<160)&&!q.e.some(o=>Math.hypot(o.x-p.x,o.y-p.y)<90);
  for(let k=0;k<60&&L.length;k++){const a=L[rnd()*L.length|0];if(!ok(a))continue;for(let j=0;j<20;j++){const b=L[rnd()*L.length|0];if(b!==a&&ok(b)&&Math.hypot(b.x-a.x,b.y-a.y)>=520)return[{x:a.x,y:a.y},{x:b.x,y:b.y}]}}
  return q.e.map(p=>({x:p.x,y:p.y}))}
function tpUpdate(dt){G.tps.forEach((q,i)=>{q.t+=dt;
  if(q.st==='on'){q.a=1;q.w=q.t>q.life-1.5?1:0;if(q.t>=q.life){if(tpBusy(q))q.life+=.3;else{q.st='fade';q.t=0;q.w=0;sfx('tpoff')}}}
  else if(q.st==='fade'){q.a=Math.max(0,1-q.t/.5);if(q.t>=.5){q.st='off';q.t=0;q.a=0;q.cool=1+rnd()*1.5;q.nx=pickTp(q)}}
  else if(q.st==='off'){if(q.t>=q.cool){if(tpBlocked(q.nx)){q.nx=pickTp(q);q.t=q.cool-.4}else{q.e=q.nx;q.nx=null;q.st='in';q.t=0;q.a=0;
    q.e.forEach(e=>burst(e.x,e.y-26,16,['#b066ff','#16c4e0'][i%2],140));sfx('tpon');
    G.pl.forEach(p=>{if(q.e.some(e=>Math.abs(p.x+14-e.x)<70&&Math.abs(p.y+28-e.y)<80))p.tc=Math.max(p.tc,.6)})}}}
  else if(q.st==='in'){q.a=Math.min(1,q.t/.6);if(q.t>=.6){q.st='on';q.t=0;q.a=1;q.life=6+rnd()*6}}})}
function banner(c,t){const g=G;if(!g.w10||g.st==='results')return;const e=g.w10t,left=g.time;
  if(left<=5&&left>0&&!S.rm){const ph=left%1,gr=c.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,H*.9);gr.addColorStop(0,'rgba(255,30,50,0)');gr.addColorStop(1,'rgba(255,30,50,'+(.06+.16*ph)+')');c.fillStyle=gr;c.fillRect(0,0,W,H)}
  if(e<2.6){const x=e/.35-1,k=S.rm||e>=.35?1:1+2.70158*x*x*x+1.70158*x*x,al=e>2.1?cl((2.6-e)/.5,0,1):1,pu=S.rm?0:.5+.5*Math.sin(e*10);
    c.save();c.translate(W/2,136);c.scale(k,k);c.globalAlpha=al;c.save();c.scale(1,.38);const gr=c.createRadialGradient(0,0,10,0,0,230);gr.addColorStop(0,'rgba(255,40,60,'+(.3+.2*pu)+')');gr.addColorStop(1,'rgba(255,40,60,0)');c.fillStyle=gr;c.fillRect(-240,-240,480,480);c.restore();
    c.font='900 38px system-ui';c.textAlign='center';c.lineJoin='round';c.lineWidth=8;c.strokeStyle='#3a0610';c.fillStyle='#ff2d3d';c.strokeText('10 SECONDS LEFT!',0,12);c.fillText('10 SECONDS LEFT!',0,12);c.restore()}}
function start(){CG.stop();S.np=cl(S.np|0,2,4);S.map=mod(S.map|0,MAPS.length);if(![60,120,180].includes(S.dur))S.dur=60;if(!['classic','hero','none'].includes(S.mode))S.mode='classic';const m=MAPS[S.map];G.map=m;G.pl=[];m.pads.forEach(d=>d.a=0);
for(let i=0;i<S.np;i++){const s=m.sp[i];const q=newP(i,s[0]-14,s[1]-28);q.h=S.mode==='hero'?HS.sel[i]:-1;G.pl.push(q)}
G.tg=G.pl[rnd()*S.np|0];G.time=S.dur;G.cd=3;G.cn=0;G.go=0;G.st='countdown';G.pk=[];G.pt=[];G.nx=5;G.sk=0;G.sigA=0;G.mt=0;G.fd=.6;G.cm={x:m.w/2,y:m.h/2,z:.6};G.resT=0;G.w10=false;G.w10t=0;G.rings=[];G.fx=[];G.waves=[];G.pop=[];G.ls=99;G.hstop=0;G.zp=0;G.fw=[];G.tps=buildTps(m);audioResume();musicStop(.05);stopVoice();G.itT=[0,0,0,0];G.win=null;G.cf=[];G.resShown=false;acc=0;scr(null);for(const k in K)K[k]=0}

function end(){
  G.st='results';G.resT=0;G.resShown=false;G.cf=[];G.pt=[];G.fw=[];G.fwT=0;G.pop=[];
  const l=G.tg,ws=G.pl.filter(p=>p!==l).sort((a,b)=>G.itT[a.i]-G.itT[b.i]),ch=ws[0];
  G.rc={x:ch.x+14,y:ch.y+14};
  G.win=[{p:ch,off:0,dir:-1,t0:.5,sc:1,role:'c'}];
  ws.slice(1).forEach((p,k)=>G.win.push({p,off:k?-62:62,dir:1,t0:.9+.3*k,sc:1,role:'w'}));
  G.win.push({p:l,off:-112,dir:-1,t0:1.5,sc:.85,role:'l'});
  G.win.forEach(w=>{const p=w.p;p.sq=p.sqv=p.lean=p.vx=p.vy=p.st=p.im=0;p.g=true;p.b=null;p._pop=false;p.fa=p.face=w.dir<0?1:-1});
  const k=COL[ch.i],lc=COL[l.i];
  $('#rtx').innerHTML='<span style="color:'+k.c+'">'+ws.map(w=>COL[w.i].n).join(', ')+'</span> '+(ws.length>1?'win':'wins')+'! <span style="color:'+lc.c+'">'+lc.n+'</span> was IT.';
  /* short summary: who spent the most time as IT */
  CG.stop();
  $('#wn').innerHTML='<div style="margin-top:8px;font:600 12px system-ui;color:var(--tx2)">Time spent as IT</div>'+G.pl.slice().sort((a,b)=>G.itT[b.i]-G.itT[a.i]).map(p=>'<span class="chipr"><i style="background:'+COL[p.i].c+'"></i>'+COL[p.i].n+' '+G.itT[p.i].toFixed(1)+'s</span>').join('');
  scr(null);musicStop(.15);stopVoice();sfx('end');sfx('win');musicStart('win',1.0);
}
const hexA=(c,a)=>c+Math.round(cl(a,0,1)*255).toString(16).padStart(2,'0');
function beam(sx,sy,tx,ty,w0,w1,col,a){const dx=tx-sx,dy=ty-sy,L=Math.hypot(dx,dy),nx=-dy/L,ny=dx/L;
  [[1,.5],[.62,.7],[.34,1]].forEach(([k,m])=>{const g=X.createLinearGradient(sx,sy,tx,ty);g.addColorStop(0,hexA(col,a*m*.9));g.addColorStop(1,hexA(col,a*m*.25));X.fillStyle=g;X.beginPath();X.moveTo(sx+nx*w0*k/2,sy+ny*w0*k/2);X.lineTo(tx+nx*w1*k/2,ty+ny*w1*k/2);X.lineTo(tx-nx*w1*k/2,ty-ny*w1*k/2);X.lineTo(sx-nx*w0*k/2,sy-ny*w0*k/2);X.closePath();X.fill()})}
function vchar(p,x,feet,u,rot,t){X.save();X.translate(x,feet-17*u);X.rotate(rot);X.translate(0,17*u);X.scale(u,u);p.x=-14;p.y=-28;dpl(X,p,t,false,false);X.restore()}
function drawVictory(dt){
  const t=G.resT,m=G.map,C=G.cm,sc2=Math.max(iw/W,ih/H),u=Math.min(iw/W,ih/H)*2.2,cx=iw/2,cy=ih/2,feet=cy+17*u,wc=COL[G.win[0].p.i].c;
  const k=Math.min(1,dt*3);C.x+=(G.rc.x-C.x)*k;C.y+=(G.rc.y-C.y)*k;C.z+=(1.3-C.z)*k;
  X.save();X.translate((iw-W*sc2)/2,(ih-H*sc2)/2);X.scale(sc2,sc2);bg(X,m.th,T,C.x);X.restore();
  X.save();X.translate(iw/2,ih/2);X.scale(sc2*C.z,sc2*C.z);X.translate(-C.x,-C.y);lvl(X,m,T);X.restore();
  const lock=cl((t-2.6)/.7,0,1),sw=S.rm?0:cl((t-1.5)/.5,0,1)*(1-lock),ramp=cl((t-1.3)/.7,0,1),da=.88*cl(t/.8,0,1);
  const fx=cx+Math.sin(t*2.3)*iw*.3*sw,fy=feet-16*u,R=Math.max(iw,ih);
  let g=X.createRadialGradient(fx,fy,30*u,fx,fy,R*.85);
  g.addColorStop(0,'rgba(8,12,28,'+da*.08+')');g.addColorStop(.25,'rgba(8,12,28,'+da*.6+')');g.addColorStop(1,'rgba(8,12,28,'+da+')');
  X.fillStyle=g;X.fillRect(0,0,iw,ih);
  X.save();X.globalCompositeOperation='lighter';
  [.16,.38,.62,.84].forEach((f,i)=>{const col=['#fff4d0',wc,'#ffffff','#ffe0a0'][i],tx=cx+Math.sin(t*1.9+i*1.7)*iw*.3*sw+(i-1.5)*14*u*lock;beam(iw*f,-20,tx,feet+6*u,14*u,(i===1||i===2?70:92)*u,col,.1*ramp)});
  g=X.createRadialGradient(cx,feet,0,cx,feet,340*u);g.addColorStop(0,hexA(wc,.1*ramp));g.addColorStop(1,hexA(wc,0));X.fillStyle=g;X.fillRect(0,0,iw,ih);X.restore();
  const sy=feet+4*u,sw2=120*u;
  X.fillStyle='rgba(0,0,0,.4)';X.beginPath();X.ellipse(cx,sy+16*u,sw2*1.05,15*u,0,0,7);X.fill();
  X.lineWidth=Math.max(2,u);X.strokeStyle='#1b2a4a';X.fillStyle='#1b2547';X.beginPath();X.ellipse(cx,sy+9*u,sw2,18*u,0,0,7);X.fill();X.stroke();
  X.fillStyle='#232f55';X.fillRect(cx-sw2,sy,2*sw2,9*u);X.fillStyle='#4a5d9a';X.beginPath();X.ellipse(cx,sy,sw2,18*u,0,0,7);X.fill();X.stroke();
  X.strokeStyle=hexA(wc,.35+.65*ramp);X.lineWidth=Math.max(2,2.5*u);X.beginPath();X.ellipse(cx,sy,sw2*.93,16*u,0,0,7);X.stroke();
  X.save();X.globalCompositeOperation='lighter';X.translate(cx,sy);X.scale(1,.18);g=X.createRadialGradient(0,0,0,0,0,sw2);g.addColorStop(0,hexA('#ffffff',.5*ramp));g.addColorStop(1,hexA(wc,0));X.fillStyle=g;X.beginPath();X.arc(0,0,sw2,0,7);X.fill();X.restore();
  for(const w of [...G.win].sort((a,b)=>(a.role==='c')-(b.role==='c'))){const p=w.p,uu=u*w.sc,e0=cl((t-w.t0)/1.3,0,1),e=1-Math.pow(1-e0,3),tx=cx+w.off*u,sx=w.dir<0?-70*u:iw+70*u,x=sx+(tx-sx)*e,roll=w.role!=='l'&&e0<1;
    p.g=true;p.vx=p.vy=0;if(!roll&&!p._pop){p._pop=true;p.sq=.45;p.sqv=-4}
    for(let i=0;i<4;i++){p.sqv+=(-420*p.sq-18*p.sqv)*dt/4;p.sq+=p.sqv*dt/4}
    p.pose=w.role==='l'?(e0<1?0:2):(roll?0:(t<3?3:1));
    const fo=roll||p.pose===2?(w.dir<0?1:-1):0;p.face=fo||1;p.fa+=(fo-p.fa)*Math.min(1,dt*8);
    vchar(p,x,feet,uu,roll?(x-tx)/(16*uu):0,T+p.i)}
  /* fireworks + WINNER banner */
  if(!S.rm&&t>=2.6){G.fwT=(G.fwT||0)-dt;if(G.fwT<=0){G.fwT=.5+rnd()*.4;const fx0=iw*(.12+.76*rnd()),fy0=ih*(.08+.28*rnd()),col=[wc,'#ffc933','#38d27a','#4a90ff','#ff5468','#ffffff'][rnd()*6|0];for(let i=0;i<32;i++){const a=i/32*6.283,v=110+rnd()*130;G.fw.push({x:fx0,y:fy0,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1.2,m:1.2,c:col})}}}
  X.save();X.globalCompositeOperation='lighter';
  for(let i=G.fw.length-1;i>=0;i--){const q=G.fw[i];q.l-=dt;if(q.l<=0){G.fw.splice(i,1);continue}q.vy+=150*dt;q.vx*=.985;q.vy*=.985;q.x+=q.vx*dt;q.y+=q.vy*dt;X.globalAlpha=Math.min(1,q.l/q.m*1.4);X.fillStyle=q.c;X.beginPath();X.arc(q.x,q.y,2.8*Math.max(.4,q.l/q.m),0,7);X.fill()}
  X.restore();
  if(t>2.3){const kk=cl((t-2.3)/.55,0,1),eb=1+2.70158*(kk-1)**3+1.70158*(kk-1)**2,fs=Math.min(iw,ih*1.7)*.085,txt=G.win.length>2?'WINNERS!':'WINNER!';
    X.save();X.translate(cx,ih*.17+(S.rm?0:Math.sin(t*3)*4));X.scale(eb,eb);X.rotate(S.rm?0:Math.sin(t*2)*.03);X.font='900 '+fs+'px system-ui';X.textAlign='center';X.lineJoin='round';X.lineWidth=fs*.16;X.strokeStyle='#1b2a4a';X.shadowColor=wc;X.shadowBlur=fs*.5;X.fillStyle=wc;X.strokeText(txt,0,0);X.fillText(txt,0,0);X.restore()}
  if(!S.rm&&t>=3&&G.cf.length<140)for(let i=0;i<2;i++)G.cf.push({x:rnd()*iw,y:-10,vx:(rnd()-.5)*60,vy:120+rnd()*180,r:rnd()*6,vr:(rnd()-.5)*8,c:[wc,'#ffc933','#38d27a','#4a90ff','#ff5468'][rnd()*5|0],s:5+rnd()*5});
  for(let i=G.cf.length-1;i>=0;i--){const q=G.cf[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.r+=q.vr*dt;if(q.y>ih+20){G.cf.splice(i,1);continue}X.save();X.translate(q.x,q.y);X.rotate(q.r);X.fillStyle=q.c;X.globalAlpha=.9;X.fillRect(-q.s/2,-q.s/4,q.s,q.s/2);X.restore()}
}
/* pick the spawn point farthest from the tagger so a respawn is never an instant loss */
function respawnPt(p){const m=G.map,t=G.tg;let best=m.sp[0],bd=-1;for(const s of m.sp){const d=t&&t!==p?Math.hypot(s[0]-t.x,s[1]-t.y):rnd()*100;const sc=d+rnd()*120;if(sc>bd){bd=sc;best=s}}return best}
function phys(p,dt){const ks=KEYS[p.i],d=(K[ks.r]?1:0)-(K[ks.l]?1:0),sm=(p.b&&p.b.t==='s'?1.45:1)*(p.spd||1)*(p===G.tg&&G.st==='playing'?1.05:1),jm=p.b&&p.b.t==='j'?1.3:1,mx=270*sm,m=G.map;
if(p.g&&p.on&&p.on.dx)p.x+=p.on.dx;
if(d){const ac=(p.g?2600:1700)*(Math.sign(p.vx)===-d?1.6:1)*(p.spd>1?1.8:1);p.vx=cl(p.vx+d*ac*dt,-mx,mx);p.face=d}else{const f=(p.g?2400:600)*dt;p.vx=Math.abs(p.vx)<=f?0:p.vx-Math.sign(p.vx)*f}
if(p.g)p.cy=.09;else p.cy-=dt;p.jb-=dt;
if(p.jb>0&&p.cy>0){p.vy=-JUMP*jm;p.g=false;p.cy=0;p.jb=0;p.sq=.4;p.sqv=-9;p.jh=!!K[ks.u];dust(p);sfx('jump')}
p.vy=Math.min(p.vy+GRAV*dt,1100);
/* variable jump height: release the key early for a short hop */
if(p.jh){if(p.g)p.jh=false;else if(!K[ks.u]&&p.vy<-300){p.vy=-300;p.jh=false}else if(p.vy>=0)p.jh=false}
abilPhys(p,dt);p.x=cl(p.x+p.vx*dt,0,m.w-28);if(p.x<=0||p.x>=m.w-28)p.vx=0;
const pb=p.y+28,was=p.g,iv=p.vy;p.y+=p.vy*dt;p.g=false;p.on=null;if(p.y<0){p.y=0;p.vy=0}
if(p.vy>=0)for(const q of m.pl)if(p.x+28>q.x&&p.x<q.x+q.w&&pb<=q.y+.5&&p.y+28>=q.y){p.y=q.y-28;p.vy=0;p.g=true;p.on=q;break}
if(p.g&&!was&&iv>260){p.sq=cl(iv/900,.25,.55);p.sqv=0;dust(p);sfx('land')}
const mid=p.x+14;
{if(p.g)for(const o of m.pads)if(Math.abs(mid-o.x)<22&&Math.abs(p.y+28-o.y)<2){p.vy=-PADV;p.g=false;p.sq=.5;p.sqv=-10;o.a=.25;sfx('pad')}
p.tc-=dt;if(p.tc<=0)G.tps.forEach(q=>{const pr=q.e;if(q.st==='on')pr.forEach((e,i)=>{if(p.tc<=0&&Math.abs(mid-e.x)<18&&Math.abs(p.y+28-e.y)<12){const o=pr[1-i];burst(mid,p.y+14,12,'#b066ff');p.x=o.x-14;p.y=o.y-28;p.vy=0;p.on=null;p.tc=1.2;burst(o.x,o.y-14,12,'#16c4e0');sfx('tp')}})})}
if(p.y>m.h+80){const s=respawnPt(p);p.x=s[0]-14;p.y=s[1]-28;p.vx=p.vy=0;clearAb(p);if(p!==G.tg)p.im=Math.max(p.im,1.5);burst(s[0],s[1]-14,10,COL[p.i].c)}
p.sqv+=(-420*p.sq-18*p.sqv)*dt;p.sq+=p.sqv*dt;
if(p.g&&Math.abs(p.vx)>190&&p.va>.5&&G.pt.length<260&&rnd()<dt*16)G.pt.push({x:p.x+14-Math.sign(p.vx)*8,y:p.y+27,vx:-p.vx*.12+(rnd()-.5)*30,vy:-10-rnd()*35,l:.3,m:.3,c:'rgba(255,255,255,.8)',s:1.6+rnd()*2.2});
p.lean+=((p.vx/270)*(p.g?.3:.2)+d*.05-p.lean)*Math.min(1,dt*10);p.fa+=(p.face-p.fa)*Math.min(1,dt*14);if(p.g)p.ph+=Math.abs(p.vx)*dt*.07;
if(p.im>0)p.im-=dt;if(p.st>0)p.st-=dt;if(p.b&&(p.b.l-=dt)<=0)p.b=null;abilTick(p,dt)}
/* spawn a pickup where it creates a real choice: spread out, and not right on top of the tagger */
function spawnPk(){const L=G.map.pl.filter(q=>!q.mv&&!q.f),tg=G.tg;let best=null,bs=-1e9;
  for(let n=0;n<8;n++){const q=L[rnd()*L.length|0],x=q.x+q.w*(.2+.6*rnd()),y=q.y-20;let sc=rnd()*160;
    for(const k of G.pk)sc+=Math.min(400,Math.hypot(k.x-x,k.y-y))*.5;
    if(tg&&Math.hypot(tg.x-x,tg.y-y)<220)sc-=300;
    if(sc>bs){bs=sc;best={x,y}}}
  G.pk.push({x:best.x,y:best.y,t:rnd()<.5?'s':'j',age:0});burst(best.x,best.y,18,'#ffffff',120);sfx('spawn')}
function upd(dt){tpUpdate(dt);G.itT[G.tg.i]+=dt;
  G.mt+=dt;
  for(const q of G.map.pl)if(q.mv){q.px=q.x;q.x=q.x0+Math.sin(G.mt*q.mv.s)*q.mv.a;q.dx=q.x-q.px}
  for(const p of G.pl)phys(p,dt);
  abilWorld(dt);
  const a=G.tg;for(const o of G.pl){if(o===a||o.im>0)continue;if(Math.abs(a.x-o.x)<24&&Math.abs(a.y-o.y)<24){if(o.sh>0){o.sh=0;o.im=.9;burst(o.x+14,o.y+14,16,'#9fd0ff',200);G.rings.push({x:o.x+14,y:o.y+14,c:'#9fd0ff',t:0,d:.4,R:50});sfx('block');break}a.im=1.2;a.st=.3;o.st=.6;o.sq=.35;G.tg=o;burst(o.x+14,o.y+14,20,'#ffd23f',240);if(S.shake&&!S.rm)G.sk=.25;G.rings.push({x:o.x+14,y:o.y+14,c:COL[o.i].c,t:0});G.rings.push({x:o.x+14,y:o.y+14,c:'#fff',t:0,d:.3,R:80});G.pop.push({x:o.x+14,y:o.y-12,t:0,d:.9,txt:'TAG!',c:COL[o.i].c});if(!S.rm){G.hstop=.07;G.zp=1}sfx('tag');break}}
  if(G.tg&&G.pt.length<260&&rnd()<dt*22)G.pt.push({x:G.tg.x+14+(rnd()-.5)*26,y:G.tg.y+rnd()*30,vx:(rnd()-.5)*40,vy:-30-rnd()*50,l:.5,m:.5,c:'#ffd23f',s:1.8+rnd()*2.4});
  for(const d of G.map.pads)if(d.a>0)d.a-=dt;
  if(S.mode==='classic'){
    /* pickup pace follows match length: short matches are busier */
    const iv=S.dur===60?4.5:S.dur===120?6:7.5,mxp=S.dur===60?3:2;
    G.nx-=dt;if(G.nx<=0){G.nx=iv;if(G.pk.length<mxp)spawnPk()}
    for(let i=G.pk.length-1;i>=0;i--){const k=G.pk[i];k.age+=dt;if(k.age>14)G.pk.splice(i,1)}
    for(const p of G.pl)for(let i=G.pk.length-1;i>=0;i--){const k=G.pk[i];if(k.age<.6)continue;if(Math.abs(p.x+14-k.x)<24&&Math.abs(p.y+14-k.y)<26){p.b={t:k.t,l:6};G.pk.splice(i,1);const cc=k.t==='s'?'#ffb020':'#a66bff';burst(k.x,k.y,22,cc,220);G.rings.push({x:k.x,y:k.y,c:cc,t:0,d:.4,R:60});G.pop.push({x:k.x,y:k.y-18,t:0,d:.8,txt:k.t==='s'?'SPEED!':'JUMP!',c:cc});sfx(k.t==='s'?'pickS':'pickJ')}}
  }
  G.time-=dt;{const sec=Math.ceil(G.time);if(sec<=5&&sec>0&&sec!==G.ls){G.ls=sec;sfx('beep')}}if(!G.w10&&G.time<=10){G.w10=true;G.w10t=0;A.cnt.ten=(A.cnt.ten||0)+1}if(G.w10)G.w10t+=dt;if(G.time<=0){G.time=0;end()}
}
function camUpd(dt){const m=G.map,C=G.cm;let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const p of G.pl){a=Math.min(a,p.x);b=Math.max(b,p.x+28);c=Math.min(c,p.y);d=Math.max(d,p.y+28)}
const tz=cl(Math.min(W/(b-a+560),H/(d-c+360)),.6,1),k=1-Math.exp(-dt*3.5);C.z+=(tz-C.z)*k;C.x+=((a+b)/2-C.x)*k;C.y+=((c+d)/2-C.y)*k;
C.x=cl(C.x,W/C.z/2,m.w-W/C.z/2);C.y=cl(C.y,H/C.z/2,m.h-H/C.z/2)}
/* ---------- menu scene + previews ---------- */
const DP=[[-200,430,1500],[30,290,190],[745,250,190],[70,170,140]],bots=[0,1,2,3].map(i=>newP(i,0,0));
function fake(p,t,i,amp,bx,by){const s=Math.sin(t*2.6+i*1.4),c=Math.cos(t*2.6+i*1.4);p.x=bx;p.y=by-28-Math.abs(s)*amp;p.vy=c*300;p.g=Math.abs(s)<.04;p.vx=Math.cos(t*.7+i)*90;p.face=p.vx>0?1:-1;p.fa+=(p.face-p.fa)*.15;p.lean=p.vx/270*.3;p.ph=t*8;p.sq=Math.abs(s)<.12?.3:0}
/* living menu scene: two players chase along the ground, two hop and dance on floating platforms */
function demoOld(t){const s=Math.max(iw/W,ih/H),th=TH[S.map];X.translate((iw-W*s)/2,(ih-H*s)/2);X.scale(s,s);bg(X,th,t,t*30);
if(!th.g){X.save();X.globalCompositeOperation='lighter';const sg=X.createRadialGradient(790,100,0,790,100,300);sg.addColorStop(0,'rgba(255,240,190,.5)');sg.addColorStop(1,'rgba(255,240,190,0)');X.fillStyle=sg;X.fillRect(0,0,W,H);X.restore()}
DP.forEach(([x,y,w],i)=>plat(X,{x:x+(i?Math.sin(t*.5+i)*14:0),y,w},th));
if(G.scr==='maps')return;
const xa=480+Math.sin(t*.9)*300,xb=480+Math.sin(t*.9-.65)*300,da=Math.cos(t*.9),db=Math.cos(t*.9-.65);
const jmp=o=>{const q=(t+o)%2.4;return q<.7?Math.sin(q/.7*Math.PI)*46:0};
const run=(b,x,d,o)=>{const j=jmp(o);b.x=x-14;b.y=430-28-j;b.g=j===0;b.vx=d*270;b.vy=j?-1:0;b.face=d>0?1:-1;b.fa+=(b.face-b.fa)*.2;b.lean=d*.12;b.ph=t*9;b.sq=0;b.pose=0;b.h=-1;
  if(j===0&&!S.rm&&G.pt.length<260&&rnd()<.3)G.pt.push({x:x-d*8,y:430,vx:-d*30+(rnd()-.5)*30,vy:-10-rnd()*30,l:.35,m:.35,c:'rgba(255,255,255,.8)',s:1.6+rnd()*2.4})};
run(bots[0],xa,da,0);run(bots[1],xb,db,.35);
for(const i of[2,3]){const q=DP[i],b=bots[i];fake(b,t,i,34,q[0]+(Math.sin(t*.5+i)*14)+q[2]/2-14+Math.sin(t*.7+i)*40,q[1]);b.pose=i===3&&((t*.5)%3)<1.2?1:0;if(b.pose)b.g=true}
if(!S.rm&&G.pt.length<260&&rnd()<.35)G.pt.push({x:xb-14+(rnd()-.5)*26,y:430-28+rnd()*30,vx:(rnd()-.5)*40,vy:-30-rnd()*50,l:.5,m:.5,c:'#ffd23f',s:1.8+rnd()*2.4});
for(const q of G.pt){X.globalAlpha=Math.max(0,q.l/q.m);X.fillStyle=q.c;X.beginPath();X.arc(q.x,q.y,q.s,0,7);X.fill()}X.globalAlpha=1;
dpl(X,bots[2],t,false,false);dpl(X,bots[3],t,false,false);dpl(X,bots[0],t,false,false);dpl(X,bots[1],t,true,false)}
/* ---- menu chase loop: the tagger hunts for ~4s, tags someone, that player gets ANGRY, then it is their turn ---- */
const DM={init:false,b:[],tg:0,vic:1,ct:0,imm:-1,immT:0,ring:[]};
function dmInit(){DM.b=[0,1,2,3].map(i=>({x:260+i*170,hy:0,hv:0,vx:0,jv:0,dc:0,ang:0,fz:0,ls:0}));DM.tg=0;DM.vic=-1;DM.ct=0;DM.imm=-1;DM.immT=0;DM.ring=[];DM.init=true;DM.b[0].fz=.01}
function dmPick(){let best=-1,bd=1e9;const tg=DM.b[DM.tg];DM.b.forEach((q,i)=>{if(i===DM.tg||i===DM.imm)return;const d=Math.abs(q.x-tg.x);if(d<bd){bd=d;best=i}});DM.vic=best}
function dmTag(vi){const v=DM.b[vi],old=DM.tg;DM.tg=vi;DM.imm=old;DM.immT=1.5;DM.vic=-1;DM.ct=0;v.fz=1;v.ang=1;v.vx=0;
  DM.ring.push({x:v.x,y:430+v.hy-26,t:0,c:'#ffffff'},{x:v.x,y:430+v.hy-26,t:-.08,c:'#ff4d4d'});
  for(let i=0;i<22;i++){const a=rnd()*6.28,sp=60+rnd()*160;G.pt.push({x:v.x,y:430+v.hy-26,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-60,l:.6,m:.6,c:i%2?'#ffd23f':'#ff6b4a',s:2+rnd()*3})}}
function demoDyn(dt){
  if(!DM.init)dmInit();dt=Math.min(dt,.05);
  const B=DM.b,LO=70,HI=890;let tg=B[DM.tg];
  DM.immT-=dt;if(DM.immT<=0)DM.imm=-1;
  if(tg.fz>0){tg.fz=Math.max(0,tg.fz-dt);if(tg.fz===0&&DM.vic<0)dmPick()}else DM.ct+=dt;
  if(DM.vic<0&&tg.fz<=0)dmPick();
  B.forEach((q,i)=>{
    if(q.hy<0){q.hv+=2000*dt;q.hy+=q.hv*dt;if(q.hy>=0){q.hy=0;q.hv=0;q.jv=0;q.ls=1}}
    q.dc-=dt;let tvx=0;const v=DM.vic>=0?B[DM.vic]:null;
    if(i===DM.tg){
      if(tg.fz<=0&&v){const dx=v.x-q.x,d=Math.abs(dx);tvx=Math.sign(dx)*(DM.ct>3.4?285:205);
        if(q.hy===0&&d<125&&Math.abs(v.hy)<30&&DM.ct>3.4){q.hv=-520;q.hy=-.01;q.jv=Math.sign(dx)*330;q.ls=-1}}
    }else if(i===DM.vic){
      const dx=q.x-tg.x,d=Math.abs(dx),dir=Math.sign(dx)||1;tvx=dir*(DM.ct>3.4?120:210);
      const wall=(dir>0&&q.x>HI-40)||(dir<0&&q.x<LO+40);
      if(wall&&d<175&&q.hy===0&&q.dc<=0&&DM.ct<3.4&&tg.fz<=0){q.hv=-600;q.hy=-.01;q.jv=-dir*330;q.dc=1.3;q.ls=-1}
    }else{
      const dx=q.x-tg.x,d=Math.abs(dx);if(d<210)tvx=(Math.sign(dx)||1)*105;
      if(q.hy===0&&q.dc<=0&&rnd()<dt*.35){q.hv=-430;q.hy=-.01;q.dc=1.6;q.jv=0;q.ls=-1}
    }
    if(q.fz>0)tvx=0;
    if(q.hy<0)q.vx+=(q.jv-q.vx)*Math.min(1,dt*10);else q.vx+=(tvx-q.vx)*Math.min(1,dt*9);
    q.x+=q.vx*dt;if(q.x<LO){q.x=LO;q.vx=0}else if(q.x>HI){q.x=HI;q.vx=0}
    if(q.fz>0||i===DM.tg&&q.ang>0&&q.fz<=0)q.ang=q.fz>0?1:Math.max(0,q.ang-dt*2.2);else q.ang=Math.max(0,q.ang-dt*2.2)});
  tg=B[DM.tg];
  if(tg.fz<=0&&DM.vic>=0){const v=B[DM.vic];if((DM.ct>3.4&&Math.abs(v.x-tg.x)<30&&Math.abs(v.hy-tg.hy)<44)||DM.ct>5.5)dmTag(DM.vic)}
  /* angry steam */
  if(tg.fz>0&&G.pt.length<260){if(rnd()<dt*45)G.pt.push({x:tg.x+(rnd()-.5)*30,y:430+tg.hy-52,vx:(rnd()-.5)*50,vy:-50-rnd()*70,l:.8,m:.8,c:'rgba(255,255,255,.8)',s:3+rnd()*3.5});if(rnd()<dt*30)G.pt.push({x:tg.x+(rnd()<.5?-1:1)*18,y:430+tg.hy-40,vx:(rnd()-.5)*90,vy:-30-rnd()*60,l:.45,m:.45,c:'rgba(255,80,60,.95)',s:2+rnd()*2})}
  for(let i=DM.ring.length-1;i>=0;i--){DM.ring[i].t+=dt;if(DM.ring[i].t>.55)DM.ring.splice(i,1)}
  /* push into the drawable player objects */
  B.forEach((q,i)=>{const b=bots[i];b.x=q.x-14;b.y=430-28+q.hy;b.g=q.hy===0;b.vx=q.vx;b.vy=q.hv;b.pose=0;b.h=-1;b.im=0;b.va=1;
    if(Math.abs(q.vx)>25)b.face=q.vx>0?1:-1;b.fa+=(b.face-b.fa)*Math.min(1,dt*12);b.lean=q.vx/270*.3;b.ph+=Math.abs(q.vx)*dt*.07;
    if(q.ls===-1){b.sq=.4;b.sqv=-9;q.ls=0}else if(q.ls===1){b.sq=.35;b.sqv=0;q.ls=0}
    if(q.ang>.3){b.sq=.1+.09*Math.sin(T*26);b.sqv=0}else{b.sqv+=(-420*b.sq-18*b.sqv)*dt;b.sq+=b.sqv*dt}
    b.ang=q.ang;
    if(b.g&&Math.abs(q.vx)>190&&!S.rm&&G.pt.length<260&&rnd()<dt*16)G.pt.push({x:q.x-Math.sign(q.vx)*8,y:430-1,vx:-q.vx*.12+(rnd()-.5)*30,vy:-10-rnd()*35,l:.3,m:.3,c:'rgba(255,255,255,.8)',s:1.6+rnd()*2.2})});
  if(!S.rm&&G.pt.length<260&&rnd()<dt*22){const q=B[DM.tg];G.pt.push({x:q.x+(rnd()-.5)*26,y:430+q.hy-28+rnd()*30,vx:(rnd()-.5)*40,vy:-30-rnd()*50,l:.5,m:.5,c:'#ffd23f',s:1.8+rnd()*2.4})}}
function demo(t,dt){
  const s=Math.max(iw/W,ih/H),th=TH[S.map];X.translate((iw-W*s)/2,(ih-H*s)/2);X.scale(s,s);bg(X,th,t,t*30);
  if(!th.g){X.save();X.globalCompositeOperation='lighter';const sg=X.createRadialGradient(790,100,0,790,100,300);sg.addColorStop(0,'rgba(255,240,190,.5)');sg.addColorStop(1,'rgba(255,240,190,0)');X.fillStyle=sg;X.fillRect(0,0,W,H);X.restore()}
  DP.forEach(([x,y,w],i)=>plat(X,{x:x+(i?Math.sin(t*.5+i)*14:0),y,w},th));
  if(G.scr!=='start')return;
  demoDyn(dt||0);
  for(let i=0;i<4;i++)if(i!==DM.tg)dpl(X,bots[i],t,false,false);
  dpl(X,bots[DM.tg],t,true,false);
  for(const q of G.pt){X.globalAlpha=Math.max(0,q.l/q.m);X.fillStyle=q.c;X.beginPath();X.arc(q.x,q.y,q.s,0,7);X.fill()}X.globalAlpha=1;
  for(const r of DM.ring){if(r.t<0)continue;const k=r.t/.55;X.globalAlpha=1-k;X.strokeStyle=r.c;X.lineWidth=5*(1-k)+1;X.beginPath();X.arc(r.x,r.y,14+k*120,0,7);X.stroke()}X.globalAlpha=1;
  const q=DM.b[DM.tg];if(q.fz>0){const el=1-q.fz,sc=1+1.3*Math.max(0,1-el/.22)**2,al=q.fz<.25?q.fz/.25:1;X.save();X.globalAlpha=al;X.translate(q.x+22,430+q.hy-86+(S.rm?0:Math.sin(t*30)*1.5));X.scale(sc,sc);X.font='900 30px system-ui';X.textAlign='center';X.lineJoin='round';X.lineWidth=7;X.strokeStyle='#1b2a4a';X.fillStyle='#ff3b30';X.strokeText('!',0,0);X.fillText('!',0,0);X.restore()}}
const PV=[0,1,2,3].map(i=>newP(i,0,0));
function previews(t){document.querySelectorAll('#np canvas').forEach(cv=>{const n=+cv.dataset.n,c=cv.getContext('2d'),sel=S.np===n,amp=(sel?12:3)+Math.max(0,1-(t-(G.rt||0))*2.5)*14,w=132,h=74,th=TH[S.map];c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,w,h);
const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,th.sk[0]);g.addColorStop(1,th.sk[1]);c.fillStyle=g;c.fillRect(0,0,w,h);plat(c,{x:-10,y:58,w:w+20},th);
for(let i=0;i<n;i++){const p=PV[i];fake(p,t,i+(sel?0:3),amp,0,0);const sp=Math.min(34,(w-30)/n);pvc(c,p,w/2+(i-(n-1)/2)*sp,58-Math.abs(Math.sin(t*(sel?2.6:1.4)+i*1.4))*amp,.85,t)}})}
function frame(dt){
  X.setTransform(dpr,0,0,dpr,0,0);
  X.fillStyle='#141b2d';
  X.fillRect(0,0,iw,ih);
  if(G.scr==='lobby'){drawLobby(dt);return}
  if(G.st==='menu'){demo(T,dt);return}
  if(G.st==='results'&&G.win){drawVictory(dt);return}
  const s=Math.min(iw/W,ih/H);
  X.translate((iw-W*s)/2,(ih-H*s)/2);
  X.scale(s,s);
  X.save();
  X.beginPath();
  X.rect(0,0,W,H);
  X.clip();

  /* one background pass, one screen-shake pass */
  const C=G.cm,m=G.map;
  bg(X,m.th,T,C.x);drawSignal(X,T,C.x);
  if(G.sk>0)X.translate((rnd()-.5)*G.sk*20,(rnd()-.5)*G.sk*20);
  const zk=C.z*(1+.05*G.zp);X.translate(W/2,H/2);X.scale(zk,zk);X.translate(-C.x,-C.y);lvl(X,m,T);
  for(const k of G.pk){const cc=k.t==='s'?'#ffb020':'#a66bff',y=k.y+Math.sin(T*4)*3,sp=Math.min(1,k.age/.6),fade=k.age>12?(((T*10)|0)%2?.35:1):1;
    X.save();X.globalAlpha=fade;
    if(k.age<.6){X.globalCompositeOperation='lighter';const gr=X.createLinearGradient(0,k.y-260,0,k.y+10);gr.addColorStop(0,hexA(cc,0));gr.addColorStop(1,hexA(cc,.55*(1-sp)));X.fillStyle=gr;X.fillRect(k.x-14,k.y-260,28,270);X.globalCompositeOperation='source-over'}
    X.strokeStyle=hexA(cc,.5+.3*Math.sin(T*6));X.lineWidth=2.5;X.beginPath();X.arc(k.x,y,18+Math.sin(T*6)*3,0,7);X.stroke();
    X.shadowColor=cc;X.shadowBlur=14;X.globalAlpha=fade*(.4+.6*sp);
    for(let o=0;o<3;o++){const a=T*3+o*2.094;X.fillStyle='#fff';X.beginPath();X.arc(k.x+Math.cos(a)*24,y+Math.sin(a)*8,2.2,0,7);X.fill()}
    X.fillStyle=cc;X.strokeStyle='#1b2a4a';X.lineWidth=3;X.beginPath();X.arc(k.x,y,12,0,7);X.fill();X.stroke();X.shadowBlur=0;X.fillStyle='#fff';X.beginPath();if(k.t==='s'){X.moveTo(k.x+2,y-8);X.lineTo(k.x-5,y+1);X.lineTo(k.x,y+1);X.lineTo(k.x-2,y+8);X.lineTo(k.x+5,y-1);X.lineTo(k.x,y-1)}else{X.moveTo(k.x,y-7);X.lineTo(k.x+7,y+2);X.lineTo(k.x+3,y+2);X.lineTo(k.x+3,y+7);X.lineTo(k.x-3,y+7);X.lineTo(k.x-3,y+2);X.lineTo(k.x-7,y+2)}X.closePath();X.fill();X.restore()}
  for(const q of G.pt){X.globalAlpha=Math.max(0,q.l/q.m);X.fillStyle=q.c;X.beginPath();X.arc(q.x,q.y,q.s,0,7);X.fill()}X.globalAlpha=1;
  for(const r of G.rings||[]){const k=r.t/(r.d||.45);X.globalAlpha=Math.max(0,1-k);X.strokeStyle=r.c;X.lineWidth=5*(1-k)+1;X.beginPath();X.arc(r.x,r.y,16+k*(r.R||40),0,7);X.stroke()}X.globalAlpha=1;drawFx(X,T);
  for(const p of G.pl)dpl(X,p,T,p===G.tg&&G.st!=='results',true);
  for(const p of G.pl)if(p.sh>0)drawShield(X,p,T);
  /* show each player's keys during the countdown */
  if(G.st==='countdown'||(G.st==='paused'&&G.pv==='countdown'))for(const p of G.pl){const k=KEYS[p.i],txt=[k.u,k.l,k.d,k.r].map(KL).join(' ');X.save();X.font='800 12px system-ui';const w=X.measureText(txt).width+16;X.fillStyle=COL[p.i].c;X.strokeStyle='#1b2a4a';X.lineWidth=2;X.beginPath();X.roundRect(p.x+14-w/2,p.y-46,w,20,10);X.fill();X.stroke();X.fillStyle='#fff';X.textAlign='center';X.fillText(txt,p.x+14,p.y-32);X.restore()}
  for(const q of G.pop){const k=q.t/q.d,e=k<.2?1+1.4*(1-k/.2)**2:1;X.save();X.globalAlpha=Math.min(1,(1-k)*2);X.translate(q.x,q.y-k*40);X.scale(e,e);X.font='900 20px system-ui';X.textAlign='center';X.lineJoin='round';X.lineWidth=6;X.strokeStyle='#1b2a4a';X.fillStyle=q.c;X.strokeText(q.txt,0,0);X.fillText(q.txt,0,0);X.restore()}

  X.restore();
  /* soft vignette keeps the eye in the middle */
  {const vg=X.createRadialGradient(W/2,H/2,H*.55,W/2,H/2,H*1.05);vg.addColorStop(0,'rgba(10,18,42,0)');vg.addColorStop(1,'rgba(10,18,42,.28)');X.fillStyle=vg;X.fillRect(0,0,W,H)}
  if(G.st!=='results')hud(X,T);
  
  if(G.st==='countdown'||G.go>0){const cd=G.st==='countdown',n=cd?String(Math.ceil(G.cd)):'GO!',f=cd?1-(G.cd%1):1-G.go/.7;X.save();X.translate(W/2,H/2-30);X.scale(1+(1-f)*.45,1+(1-f)*.45);X.globalAlpha=cd?1:cl(G.go/.35,0,1);X.font='900 110px system-ui';X.textAlign='center';X.lineWidth=9;X.strokeStyle='#1b2a4a';X.fillStyle=cd?'#fff':'#38d27a';X.lineJoin='round';X.strokeText(n,0,38);X.fillText(n,0,38);X.restore()}
  if(G.fd>0){X.fillStyle='rgba(255,255,255,'+(S.rm?0:G.fd/.6)+')';X.fillRect(0,0,W,H)}
}

let last=0;
function loop(ts){requestAnimationFrame(loop);const dt=Math.min((ts-last)/1000||0,.05);last=ts;T+=dt;
if(G.st==='countdown'){G.cd-=dt;const n=Math.ceil(G.cd);if(n!==G.cn&&n>0){G.cn=n;sfx('beep')}if(G.cd<=0){G.st='playing';G.go=.7;sfx('go');musicStart('game');CG.start()}}
else if(G.st==='playing'){G.go=Math.max(0,G.go-dt);if(G.hstop>0)G.hstop-=dt;else{acc+=dt;while(acc>=STEP&&G.st==='playing'){upd(STEP);acc-=STEP}}}
else if(G.st==='results'){G.resT=(G.resT||0)+dt;if(!G.resShown&&G.resT>=3.8){G.resShown=true;scr('results')}}
if(G.st!=='paused'){
    G.sk=Math.max(0,(G.sk||0)-dt);G.zp*=Math.exp(-dt*7);
    for(let i=G.pop.length-1;i>=0;i--){G.pop[i].t+=dt;if(G.pop[i].t>G.pop[i].d)G.pop.splice(i,1)}
    G.fd=Math.max(0,(G.fd||0)-dt);if(G.rings)for(let i=G.rings.length-1;i>=0;i--){G.rings[i].t+=dt;if(G.rings[i].t>(G.rings[i].d||.45))G.rings.splice(i,1)}if(G.fx)for(let i=G.fx.length-1;i>=0;i--){G.fx[i].t+=dt;if(G.fx[i].t>G.fx[i].d)G.fx.splice(i,1)}
    for(let i=G.pt.length-1;i>=0;i--){const q=G.pt[i];q.l-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=500*dt;if(q.l<=0)G.pt.splice(i,1)}
}
if(G.st!=='menu'&&G.pl.length&&G.st!=='paused'&&G.st!=='results')camUpd(dt);
if(G.scr==='players')previews(T);
if(G.scr==='power')pmPrev(T);
if(G.pl.length&&G.st!=='paused')G.sigA=Math.max(0,((G.sigA||0)+(((G.st==='playing'&&G.pl.some(p=>p.inv>0))?1:0)-(G.sigA||0))*Math.min(1,dt*3.5))*(G.sigA<.003&&!G.pl.some(p=>p.inv>0)?0:1));
if(G.scr==='maps')carouselFrame(dt);
frame(dt)}

/* ---------- map carousel: infinite, one authoritative index ---------- */
const CAR={pos:0,tgt:0,slots:[],drag:null,moved:false,wacc:0,ws:0,sp:250,shown:-1,kt:0};
const mod=(a,n)=>((a%n)+n)%n;
function setIdx(j){CAR.tgt=j;const m=mod(j,MAPS.length);if(m!==S.map){S.map=m;save();sfx('tick')}updateInfo()}
function changeMapIdx(dir){const r=Math.round(CAR.pos);setIdx(cl(Math.round(CAR.tgt)+dir,r-3,r+3))}
function updateInfo(){if(CAR.shown===S.map)return;CAR.shown=S.map;const md=TH[S.map],N=MAPS.length;
  $('#m-title').textContent=MAPS[S.map].name;$('#m-desc').textContent=md.desc;
  const tg=t=>'<span class="chip">'+t+'</span>';
  $('#m-meta').innerHTML=tg('Size: '+md.size)+tg('Difficulty: '+md.diff)+tg('Mechanic: '+md.mech);
  const dots=$('#m-dots');dots.innerHTML='';
  for(let i=0;i<N;i++){const d=document.createElement('span');d.className='dot'+(i===S.map?' on':'');
    d.onclick=()=>{let k=mod(i-S.map,N);if(k>N/2)k-=N;changeMapIdx(k)};dots.appendChild(d)}}
function updateCarouselUI(){if(!CAR.slots.length)return;S.map=mod(S.map,MAPS.length);if(mod(Math.round(CAR.tgt),MAPS.length)!==S.map)CAR.tgt=CAR.pos=S.map;CAR.shown=-1;updateInfo()}
function fixInfo(){const el=$('#map-info'),keep=S.map;el.style.minHeight='0px';let h=0;for(let i=0;i<MAPS.length;i++){S.map=i;CAR.shown=-1;updateInfo();h=Math.max(h,el.offsetHeight)}S.map=keep;CAR.shown=-1;updateInfo();el.style.minHeight=h+'px'}
addEventListener('resize',()=>{if(CAR.slots.length)fixInfo()});
function carouselSnap(){CAR.tgt=CAR.pos=S.map;fixInfo();carouselFrame(0,true)}
function carouselFrame(dt,force){
  const N=MAPS.length,vw=$('#map-carousel').clientWidth||600;
  if(!CAR.drag){const d=CAR.tgt-CAR.pos;CAR.pos=Math.abs(d)<.0008?CAR.tgt:CAR.pos+d*(1-Math.exp(-dt*11))}
  const vh=$('#map-carousel').clientHeight||250,cw=Math.min(cl(vw*.42,150,260),(vh-34)*400/225),sp=cw*1.06,base=Math.round(CAR.pos);CAR.sp=sp;
  for(let s=-2;s<=2;s++){const j=base+s,el=CAR.slots[mod(j,5)],mi=mod(j,N),d=j-CAR.pos,ad=Math.abs(d);
    el._j=j;if(el._m!==mi){el._m=mi;el.querySelector('.nm').textContent=MAPS[mi].name}
    if(el._w!==cw){el._w=cw;el.style.width=cw+'px'}
    const sc=1,al=ad<=1?1-.25*ad:.75*cl(2-ad,0,1);
    el.style.transform='translate(-50%,-50%) translateX('+(d*sp).toFixed(1)+'px) scale('+sc.toFixed(3)+')';
    el.style.opacity=al.toFixed(3);el.style.zIndex=Math.round(100-ad*10);el.style.pointerEvents=al<.05?'none':'auto';
    el.classList.toggle('sel',ad<.5);
    if(ad<1.7){const cv=el._cv,c=cv.getContext('2d'),m=MAPS[mi];c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);const g=c.createLinearGradient(0,0,0,cv.height);g.addColorStop(0,m.th.sk[0]);g.addColorStop(1,m.th.sk[1]);c.fillStyle=g;c.fillRect(0,0,cv.width,cv.height);c.save();c.scale(cv.width/1600,cv.height/900);bg(c,m.th,T,T*40);lvl(c,m,T,true);c.restore()}}}
function initCarousel(){
  const track=$('#m-track'),vp=$('#map-carousel');track.innerHTML='';CAR.slots=[];S.map=mod(S.map,MAPS.length);CAR.tgt=CAR.pos=S.map;
  for(let k=0;k<5;k++){const c=document.createElement('div');c.className='map-card';
    c.innerHTML='<canvas width="400" height="225" style="display:block;width:100%;height:auto;border-radius:5px;margin-bottom:6px;background:#141b2d"></canvas><div class="nm" style="font-weight:800;font-size:13px;line-height:18px;height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff"></div>';
    c._cv=c.querySelector('canvas');c.onclick=()=>{if(CAR.moved)return;if(c._j!==Math.round(CAR.tgt))setIdx(c._j)};track.appendChild(c);CAR.slots.push(c)}
  $('#m-prev').onclick=()=>changeMapIdx(-1);$('#m-next').onclick=()=>changeMapIdx(1);
  const mv=e=>{const d=CAR.drag;if(!d)return;const dx=e.clientX-d.x;if(Math.abs(dx)>6)CAR.moved=true;if(!CAR.moved)return;CAR.pos=d.p-dx/CAR.sp;const n=performance.now(),dt=(n-d.lt)/1000;if(dt>.016){d.v=(CAR.pos-d.lp)/dt;d.lp=CAR.pos;d.lt=n}const m=mod(Math.round(CAR.pos),MAPS.length);if(m!==S.map){S.map=m;updateInfo()}};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);const d=CAR.drag;CAR.drag=null;vp.style.cursor='grab';if(d&&CAR.moved){CAR.tgt=Math.round(CAR.pos);setIdx(Math.round(CAR.pos+cl(d.v*.12,-1.5,1.5)));save();setTimeout(()=>CAR.moved=false,0)}};
  vp.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;CAR.drag={x:e.clientX,p:CAR.pos,lp:CAR.pos,lt:performance.now(),v:0};CAR.moved=false;vp.style.cursor='grabbing';addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)});
  vp.addEventListener('wheel',e=>{e.preventDefault();const n=performance.now();if(n-CAR.ws>300)CAR.wacc=0;CAR.wacc+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(CAR.wacc)>=40&&n-CAR.ws>90){changeMapIdx(Math.sign(CAR.wacc));CAR.wacc=0;CAR.ws=n}},{passive:false});
  CAR.shown=-1;updateInfo()}

/* ---------- superhero system: roster, costumes, abilities, lobby ---------- */
const MODES={classic:'Classic Buffs',hero:'Hero Powers',none:'No Buffs'};
const KL=c=>c.startsWith('Key')?c.slice(3):({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'}[c]||c);
/* Original roster: names, looks and emblems are our own. Powers keep the same mechanics (ids 0-9). */
const HEROES=[
{id:0,name:'Zip',c1:'#1fb5a8',c2:'#1fb5a8',c3:'#0f6f67',ac:'#5ff0de',cd:6,ab:'Grapple Line',desc:'Fire a grapple line to zip up to a nearby ledge, or dash forward.'},
{id:1,name:'Blaze',c1:'#ff7a1a',c2:'#ff7a1a',c3:'#8a3d0b',ac:'#ffb020',cd:9,ab:'Jet Boost',desc:'A short jetpack burst that carries you up and forward.'},
{id:2,name:'Bastion',c1:'#5a6fa8',c2:'#c9d3e6',c3:'#33406a',ac:'#9fd0ff',cd:10,ab:'Barrier',desc:'An energy barrier blocks one incoming tag for 2.5 seconds.'},
{id:3,name:'Volt',c1:'#7c4dff',c2:'#7c4dff',c3:'#3d2591',ac:'#ffe066',cd:9,ab:'Storm Pulse',desc:'A crackling pulse knocks nearby players away.'},
{id:4,name:'Boulder',c1:'#9a8b7a',c2:'#9a8b7a',c3:'#5d5246',big:1.12,ac:'#d9c7a8',cd:9,ab:'Ground Pound',desc:'Huge leap. Landing shakes nearby players away.'},
{id:5,name:'Shade',c1:'#3b2f63',c2:'#3b2f63',c3:'#231b3d',ac:'#7ff5e0',cd:12,dur:4,ab:'Vanish',desc:'Fade from sight for 4 seconds. You can still be tagged.'},
{id:6,name:'Comet',c1:'#eef3ff',c2:'#eef3ff',c3:'#b9c4e0',scarf:'#ffc933',ac:'#ffe9a8',cd:10,ab:'Sky Dash',desc:'Hover and fly fast. Hold jump to rise.'},
{id:7,name:'Polarity',c1:'#e8505b',c2:'#3d7bf2',c3:'#3a3f55',ac:'#c83cff',cd:10,ab:'Magnet Field',desc:'As IT: pull players in. As runner: push the tagger away.'},
{id:8,name:'Zoom',c1:'#8bd346',c2:'#8bd346',c3:'#f4f4f4',ac:'#d4ff5c',cd:10,ab:'Turbo Rush',desc:'A burst of extreme speed with a trail.'},
{id:9,name:'Tidal',c1:'#29b6f6',c2:'#29b6f6',c3:'#0b6d9c',ac:'#4fc3ff',cd:8,ab:'Tide Wave',desc:'Send a wave along the ground that shoves players away.'}];
const HS={sel:(Array.isArray(S.hs)&&S.hs.length===4?S.hs.map(v=>mod(v|0,HEROES.length)):[0,1,2,3]),ok:[false,false,false,false]};
function costume(c,p,t,ph,H){const id=H.id,sw=Math.sin(t*3+p.i)*3-cl(p.vx*.02,-5,5);
  c.lineJoin='round';
  if(ph===0){if(H.big)c.scale(H.big,H.big);c.strokeStyle='#1b2a4a';c.lineWidth=2.5;
    if(id===1){c.fillStyle='#8a97ad';for(const s of[-1,1]){c.beginPath();c.roundRect(s*13-(s>0?0:6),-30,6,16,3);c.fill();c.stroke()}}
    if(id===6){c.fillStyle=H.scarf;for(const k of[0,1]){c.beginPath();c.moveTo(-4,-30);c.quadraticCurveTo(-14+sw,-28+k*6,-24+sw*1.6,-24+k*8);c.lineTo(-22+sw*1.6,-18+k*8);c.quadraticCurveTo(-12+sw,-22+k*5,-2,-25);c.closePath();c.fill();c.stroke()}}
    if(id===0){c.strokeStyle='#cfd8dc';c.lineWidth=2;c.beginPath();c.moveTo(10,-30);c.lineTo(17,-38);c.stroke();c.beginPath();c.moveTo(14,-41);c.lineTo(17,-38);c.lineTo(20,-41);c.stroke()}
    return}
  const ln=(a,b,d,e)=>{c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke()};c.lineWidth=2;c.strokeStyle='#1b2a4a';
  const fx=p.fa*4;
  if(id===0){/* Zip: orange goggle band */c.fillStyle='#ff9f1c';c.fillRect(-13,-28,26,7);c.strokeRect(-13,-28,26,7);for(const s of[-1,1]){c.strokeStyle='#1b2a4a';c.lineWidth=2;c.beginPath();c.arc(s*5+fx,-24,5.6,0,7);c.stroke()}c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.arc(-6+fx,-26,1.6,0,7);c.fill()}
  else if(id===1){/* Blaze: aviator cap + forehead goggles */c.fillStyle='#7a4a24';c.beginPath();c.roundRect(-13,-37,26,9,[12,12,2,2]);c.fill();c.stroke();for(const s of[-1,1]){c.fillStyle='#9be7ff';c.beginPath();c.arc(s*5,-32,3.4,0,7);c.fill();c.stroke()}c.fillStyle='#ffd23f';c.beginPath();c.moveTo(0,-19);c.lineTo(4,-13);c.lineTo(0,-10);c.lineTo(-4,-13);c.closePath();c.fill();c.stroke()}
  else if(id===2){/* Bastion: silver dome helmet + hex badge */c.fillStyle='#c9d3e6';c.beginPath();c.roundRect(-14,-38,28,11,[13,13,3,3]);c.fill();c.stroke();c.fillStyle='#9fd0ff';c.fillRect(-2,-37,4,8);
    c.fillStyle='#9fd0ff';c.beginPath();for(let k=0;k<6;k++){const a=k*1.047+.52;c.lineTo(Math.cos(a)*5.5,-15+Math.sin(a)*5.5)}c.closePath();c.fill();c.stroke()}
  else if(id===3){/* Volt: zig-zag electric hair */c.fillStyle='#ffe066';c.beginPath();c.moveTo(-12,-32);for(let k=0;k<6;k++){c.lineTo(-10+k*4,-42-(k%2)*4+(S.rm?0:Math.sin(t*20+k)*1.2));c.lineTo(-8+k*4,-34)}c.lineTo(12,-32);c.closePath();c.fill();c.stroke();
    c.fillStyle='#ffe066';c.beginPath();c.moveTo(2,-20);c.lineTo(-3,-14);c.lineTo(1,-14);c.lineTo(-2,-8);c.lineTo(4,-15);c.lineTo(0,-15);c.closePath();c.fill();c.stroke()}
  else if(id===4){/* Boulder: rocky cracks + moss */c.strokeStyle='rgba(40,30,20,.45)';c.lineWidth=1.5;ln(-9,-14,-4,-10);ln(-4,-10,-6,-6);ln(6,-32,9,-27);ln(4,-15,9,-12);c.fillStyle='#5fae4c';c.strokeStyle='#1b2a4a';c.lineWidth=2;c.beginPath();c.ellipse(-3,-35,8,3.5,0,0,7);c.fill();c.stroke();c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.arc(8,-20,3,0,7);c.fill()}
  else if(id===5){/* Shade: pointed hood + crescent emblem */c.fillStyle='#231b3d';c.beginPath();c.moveTo(-14,-22);c.quadraticCurveTo(-15,-40,0,-41);c.quadraticCurveTo(12,-42,17,-47);c.quadraticCurveTo(15,-38,14,-22);c.quadraticCurveTo(13,-31,0,-32);c.quadraticCurveTo(-12,-31,-14,-22);c.closePath();c.fill();c.stroke();
    c.fillStyle='#7ff5e0';c.beginPath();c.arc(0,-14,5,0,7);c.fill();c.fillStyle=H.c1;c.beginPath();c.arc(2.4,-15.5,4.2,0,7);c.fill()}
  else if(id===6){/* Comet: gold headband + comet emblem */c.fillStyle='#ffc933';c.fillRect(-13,-33,26,4);c.strokeRect(-13,-33,26,4);c.fillStyle='#ffc933';c.beginPath();c.moveTo(-7,-12);c.quadraticCurveTo(-3,-17,3,-16);c.lineTo(-1,-14);c.closePath();c.fill();c.beginPath();c.arc(3,-15,3,0,7);c.fill();c.stroke()}
  else if(id===7){/* Polarity: split body + horseshoe magnet antenna */c.save();c.beginPath();c.roundRect(-13,-35,26,29,12);c.clip();c.fillStyle=H.c2;c.fillRect(0,-36,14,31);c.restore();c.strokeStyle='#1b2a4a';c.lineWidth=2.5;c.beginPath();c.roundRect(-13,-35,26,29,12);c.stroke();
    c.strokeStyle='#e8505b';c.lineWidth=4;c.beginPath();c.arc(0,-43,6,3.14,0);c.stroke();c.fillStyle='#e8eef2';c.fillRect(-8,-44,4,4);c.fillRect(4,-44,4,4);c.strokeStyle='#1b2a4a';c.lineWidth=1.5;c.strokeRect(-8,-44,4,4);c.strokeRect(4,-44,4,4);c.lineWidth=2;ln(0,-37,0,-35)}
  else if(id===8){/* Zoom: headband + speed chevrons */c.fillStyle='#fff';c.fillRect(-13,-33,26,4);c.strokeRect(-13,-33,26,4);c.fillStyle='#fff';c.beginPath();c.moveTo(-13,-31);c.lineTo(-20,-35+sw*.4);c.lineTo(-19,-28+sw*.4);c.closePath();c.fill();c.stroke();
    c.strokeStyle='#fff';c.lineWidth=2.5;for(const o of[0,6]){c.beginPath();c.moveTo(-5+o,-19);c.lineTo(-1+o,-14);c.lineTo(-5+o,-9);c.stroke()}}
  else{/* Tidal: foam wave crest + droplet */c.fillStyle='#e8fbff';c.beginPath();c.moveTo(-13,-31);c.quadraticCurveTo(-12,-41,-2,-40);c.quadraticCurveTo(6,-40,6,-35);c.quadraticCurveTo(2,-38,0,-34);c.quadraticCurveTo(6,-32,13,-33);c.lineTo(13,-30);c.closePath();c.fill();c.stroke();
    c.fillStyle='#e8fbff';c.beginPath();c.moveTo(0,-20);c.quadraticCurveTo(5,-13,0,-10);c.quadraticCurveTo(-5,-13,0,-20);c.fill();c.stroke()}}
/* ----- abilities (real mechanics; per-hero cooldown in HEROES[].cd) ----- */
function hook(p,range){let best=null,bd=1e9;const mx=p.x+14,fy=p.y+28;
  for(const q of G.map.pl){const tx=cl(mx+p.face*60,q.x+10,q.x+q.w-10),ty=q.y;if(ty>fy-30||ty<fy-range)continue;const dx=tx-mx,d=Math.hypot(dx,ty-fy);if(d>range*1.2)continue;const sc=d+(Math.sign(dx)===p.face||Math.abs(dx)<40?0:150);if(sc<bd){bd=sc;best={tx,ty}}}return best}
function wavePlat(p){let b=null;for(const q of G.map.pl)if(p.x+28>q.x&&p.x<q.x+q.w&&q.y>=p.y+28-6&&(!b||q.y<b.y))b=q;return b}
function shock(p,range,str,upv){const h=HEROES[p.h];G.rings.push({x:p.x+14,y:p.y+28,c:h?h.ac:'#fff',t:0,d:.4,R:range});
  for(const o of G.pl){if(o===p)continue;const dx=o.x-p.x,dy=o.y-p.y,d=Math.hypot(dx,dy);if(d<range){const dir=Math.sign(dx)||(rnd()<.5?1:-1);o.vx=dir*str*(1-.5*d/range);o.vy=Math.min(o.vy,-upv);o.g=false;o.st=.45;o.cy=0}}}
const ABIL=[
 p=>{const t=hook(p,430);if(t){p.hk={tx:t.tx,ty:t.ty-24,sp:900,t:.6,keep:.5,hop:-360}}else{p.vx=p.face*620;p.vy=-540;p.g=false;G.fx.push({k:'line',x0:p.x+14,y0:p.y+10,x1:p.x+14+p.face*140,y1:p.y-110,c:'#fff',w:2,t:0,d:.3})}p.sq=.4;p.sqv=-8},
 p=>{p.fl=.8;p.vy=Math.min(p.vy,-250);p.g=false},
 p=>{p.sh=2.5},
 p=>{G.fx.push({k:'bolt',x:p.x+14,y0:p.y-420,y1:p.y+28,t:0,d:.3});shock(p,170,620,320);p.vy=-420;p.g=false;p.sq=.5;if(S.shake&&!S.rm)G.sk=.3},
 p=>{p.vy=-1050;p.vx=p.face*340;p.g=false;p.hl=1;p.hlt=0;p.sq=.6;p.sqv=-9},
 p=>{p.invd=HEROES[5].dur;p.inv=p.invd},
 p=>{p.sf=1.6;p.vy=Math.min(p.vy,-240);p.g=false},
 p=>{p.mgf=.6;p.mgm=G.tg===p?1:-1},
 p=>{p.fs=2.2},
 p=>{const q=wavePlat(p);if(!q)return false;G.waves.push({x:p.x+14+p.face*22,y:q.y,d:p.face,left:460,hit:[],o:p.i})}];
function tryAbility(p){const h=HEROES[p.h];if(!h||p.cd>0||G.st!=='playing')return false;if(ABIL[h.id](p)===false)return false;
  p.cd=h.cd;p.cdm=h.cd;burst(p.x+14,p.y+14,16,h.ac,200);G.rings.push({x:p.x+14,y:p.y+14,c:h.ac,t:0,d:.35,R:50});powerSfx(h.id);return true}
function powerSfx(id){A.cnt.power=(A.cnt.power||0)+1;if(!(AC&&AC.state==='running'))return;const t=t0(),f=[420,300,500,250,110,330,260,700,900,200][id];tone(f,t,.25,['square','sawtooth','triangle'][id%3],.1,f*2.2,B.pw);noiseHit(t,.15,.08,1000,5000,B.pw)}
function clearAb(p){p.hk=null;p.fl=p.sf=p.fs=p.mgf=0;p.hl=0;p.spd=1}
function abilPhys(p,dt){
  if(p.hk){const k=p.hk;k.t-=dt;const dx=k.tx-(p.x+14),dy=k.ty-(p.y+28),d=Math.hypot(dx,dy);if(d<28||k.t<=0){p.vx*=k.keep;p.vy=k.hop;p.hk=null;p.g=false}else{p.vx=dx/d*k.sp;p.vy=dy/d*k.sp;p.g=false}}
  if(p.fl>0)p.vy=Math.max(p.vy-4600*dt,-400);
  if(p.sf>0){if(K[KEYS[p.i].u])p.vy=Math.max(p.vy-4600*dt,-340);else p.vy=Math.min(p.vy,90)}}
function abilTick(p,dt){
  if(p.cd>0)p.cd=Math.max(0,p.cd-dt);
  for(const k of['sh','bk','fl','sf','fs','mgf'])if(p[k]>0)p[k]=Math.max(0,p[k]-dt);
  let s=1;if(p.fl>0)s=1.35;if(p.sf>0)s=1.5;if(p.fs>0)s=1+1.2*Math.min(1,p.fs/.5);p.spd=s;
  if(p.inv>0){p.inv=Math.max(0,p.inv-dt);const e=p.invd-p.inv;p.va=1-.93*Math.min(1,e/.5,p.inv/.5)}else p.va=1;
  if(p.hl){p.hlt+=dt;if(p.g&&!p.pg&&p.hlt>.12){shock(p,170,560,300);p.sq=.6;p.sqv=0;p.hl=0;dust(p);dust(p);if(S.shake&&!S.rm)G.sk=.3;sfx('land')}else if(p.hlt>3)p.hl=0}
  p.pg=p.g;
  if((p.fl>0||p.sf>0||p.fs>0||p.hk)&&G.pt.length<260&&rnd()<.6)G.pt.push({x:p.x+14,y:p.y+14+(rnd()-.5)*18,vx:-p.vx*.05,vy:0,l:.3,m:.3,c:p.fs>0?'#ffd23f':p.fl>0?'#ff9a3c':p.sf>0?'#ffffff':'#cfd8dc',s:3+rnd()*3})}
function abilWorld(dt){
  for(const p of G.pl)if(p.mgf>0)for(const o of G.pl){if(o===p)continue;const dx=p.x-o.x,dy=Math.abs(p.y-o.y);if(Math.abs(dx)<280&&dy<200){const dir=Math.sign(dx)*p.mgm;if(p.mgm>0&&Math.abs(dx)<22)continue;o.vx=cl(o.vx+dir*3600*dt,-380,380);o.cy=0}}
  const W2=G.waves;for(let i=W2.length-1;i>=0;i--){const w=W2[i],st=520*dt;w.x+=w.d*st;w.left-=st;
    const sup=G.map.pl.some(q=>Math.abs(q.y-w.y)<4&&w.x>q.x&&w.x<q.x+q.w);
    for(const o of G.pl){if(o.i===w.o||w.hit.includes(o.i))continue;if(Math.abs(o.x+14-w.x)<34&&o.y+28>w.y-70&&o.y+28<=w.y+8){o.vx=w.d*560;o.vy=-360;o.g=false;o.st=.5;w.hit.push(o.i);burst(o.x+14,o.y+20,10,'#4fc3ff',180)}}
    if(G.pt.length<260&&rnd()<.7)G.pt.push({x:w.x-w.d*20,y:w.y-rnd()*30,vx:rnd()*60-30,vy:-60-rnd()*80,l:.4,m:.4,c:'#8fdcff',s:2+rnd()*3});
    if(!sup||w.left<=0||w.x<0||w.x>G.map.w)W2.splice(i,1)}}
function drawFx(c,t){
  for(const w of G.waves||[]){c.fillStyle='rgba(60,170,255,.85)';c.strokeStyle='#e8fbff';c.lineWidth=2.5;c.beginPath();c.moveTo(w.x-w.d*42,w.y);c.quadraticCurveTo(w.x-w.d*12,w.y-64,w.x+w.d*14,w.y-34);c.quadraticCurveTo(w.x+w.d*8,w.y-18,w.x+w.d*34,w.y);c.closePath();c.fill();c.stroke()}
  for(const f of G.fx||[]){const k=f.t/f.d;c.globalAlpha=1-k;
    if(f.k==='bolt'){c.strokeStyle='#fff3a0';c.lineWidth=5;c.shadowColor='#ffe066';c.shadowBlur=18;c.beginPath();c.moveTo(f.x,f.y0);for(let i=1;i<=9;i++)c.lineTo(f.x+(i%2?1:-1)*(10+(i*37)%7),f.y0+(f.y1-f.y0)*i/9);c.lineTo(f.x,f.y1);c.stroke();c.shadowBlur=0}
    else if(f.k==='line'){c.strokeStyle=f.c;c.lineWidth=f.w;c.beginPath();c.moveTo(f.x0,f.y0);c.lineTo(f.x1,f.y1);c.stroke()}}
  c.globalAlpha=1;
  for(const p of G.pl){
    if(p.hk){c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(p.x+14,p.y+10);c.lineTo(p.hk.tx,p.hk.ty+24);c.stroke()}
    if(p.mgf>0){const k=1-p.mgf/.6;c.lineWidth=2;c.strokeStyle='rgba(200,60,255,.55)';c.setLineDash([6,6]);for(let j=0;j<3;j++){const f=(k*1.5+j/3)%1,r=280*(p.mgm>0?1-f:f);c.globalAlpha=.7*(1-Math.abs(f-.5)*1.2);c.beginPath();c.ellipse(p.x+14,p.y+14,r,r*.7,0,0,7);c.stroke()}c.setLineDash([]);c.globalAlpha=.25;c.fillStyle='#c83cff';c.beginPath();c.arc(p.x+14,p.y+14,30,0,7);c.fill();c.globalAlpha=1}}}
/* Shade's Vanish dims the scene under a crescent moon (original effect) */
function drawSignal(c,t,camx){const a=G.sigA||0;if(a<=.004)return;const sx=W*.74-camx*.02,sy=120;
  c.save();c.fillStyle='rgba(8,14,36,'+(.32*a)+')';c.fillRect(-60,-60,W+120,H+120);
  c.globalCompositeOperation='lighter';const g=c.createRadialGradient(sx,sy,10,sx,sy,170);g.addColorStop(0,'rgba(127,245,224,'+(.45*a)+')');g.addColorStop(1,'rgba(127,245,224,0)');c.fillStyle=g;c.fillRect(sx-180,sy-180,360,360);c.restore();
  c.save();c.globalAlpha=a;c.fillStyle='#e9fffb';c.beginPath();c.arc(sx,sy,40,0,7);c.fill();c.globalCompositeOperation='destination-out';c.beginPath();c.arc(sx+18,sy-10,36,0,7);c.fill();c.restore()}
function drawShield(c,p,t){const x=p.x+14,y=p.y+14,a=p.sh<.6?(((t*14)|0)%2?.4:1):1;c.save();c.globalAlpha=a;c.fillStyle='rgba(120,180,255,.22)';c.beginPath();c.arc(x,y,28,0,7);c.fill();c.strokeStyle='#d62839';c.lineWidth=4;c.stroke();c.strokeStyle='#fff';c.lineWidth=3;c.beginPath();c.arc(x,y,22,0,7);c.stroke();c.fillStyle='#fff';c.beginPath();for(let k=0;k<10;k++){const r=k%2?3:7,an=-1.57+k*.628;c.lineTo(x+Math.cos(an)*r,y+Math.sin(an)*r)}c.closePath();c.fill();c.restore()}
function heroHud(c,p,x){const cx=x+16,rd=p.cd>0?1-p.cd/p.cdm:1,ready=p.cd<=0;c.save();c.lineWidth=3.5;c.lineCap='round';c.strokeStyle='rgba(27,42,74,.35)';c.beginPath();c.arc(cx,28,20,0,7);c.stroke();c.strokeStyle=ready?'#38d27a':'#fff';c.beginPath();c.arc(cx,28,20,-Math.PI/2,-Math.PI/2+6.283*Math.max(.001,rd));c.stroke();c.restore();
  pill(c,x+2,52,28,15,ready?'#38d27a':'#55607e');c.font='900 11px system-ui';c.textAlign='center';c.fillStyle='#fff';c.fillText(ready?KL(KEYS[p.i].d):Math.ceil(p.cd)+'s',cx,63)}
/* ----- power mode screen ----- */
const pm=$('#pm');
const PM_TXT={classic:['Classic buffs','Grab speed and jump boosts as you play.'],hero:['Hero powers','Pick a hero. Press your Down key to use their power.'],none:['No buffs','Plain tag. Just run, jump and dodge.']};
['classic','hero','none'].forEach(v=>{const b=document.createElement('button');b.className='mode';b.dataset.v=v;b.setAttribute('role','radio');b.innerHTML='<canvas width="264" height="148" data-m="'+v+'"></canvas><div><b>'+PM_TXT[v][0]+'</b><span>'+PM_TXT[v][1]+'</span></div><i></i>';b.onclick=()=>pick('mode',v);pm.appendChild(b)});
const PVC=[0,1,2].map(i=>newP(i,0,0));
function orb(c,x,y,r,k){c.fillStyle=k==='s'?'#ffb020':'#a66bff';c.strokeStyle='#1b2a4a';c.lineWidth=1.6;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.stroke();c.fillStyle='#fff';c.beginPath();const q=r/12;if(k==='s'){c.moveTo(x+2*q,y-8*q);c.lineTo(x-5*q,y+q);c.lineTo(x,y+q);c.lineTo(x-2*q,y+8*q);c.lineTo(x+5*q,y-q);c.lineTo(x,y-q)}else{c.moveTo(x,y-7*q);c.lineTo(x+7*q,y+2*q);c.lineTo(x+3*q,y+2*q);c.lineTo(x+3*q,y+7*q);c.lineTo(x-3*q,y+7*q);c.lineTo(x-3*q,y+2*q);c.lineTo(x-7*q,y+2*q)}c.closePath();c.fill()}
function pvc(c,p,x,y,sc,t,tg){c.save();c.translate(x,y);c.scale(sc,sc);p.x=-14;p.y=-28;dpl(c,p,t,!!tg,false);c.restore()}
function pmPrev(t){document.querySelectorAll('#pm canvas').forEach(cv=>{const mode=cv.dataset.m,sel=S.mode===mode,c=cv.getContext('2d'),th=TH[S.map],w=132,h=74;c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,w,h);
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,th.sk[0]);g.addColorStop(1,th.sk[1]);c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle=th.h[0];c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=6)c.lineTo(x,48+Math.sin(x*.07)*5);c.lineTo(w,h);c.fill();plat(c,{x:-10,y:58,w:w+20},th);
  const rm=S.rm,a=PVC[0],b=PVC[1],d=PVC[2];for(const p of PVC){p.g=true;p.vx=0;p.vy=0;p.sq=0;p.pose=0;p.lean=0;p.h=-1;p.fa=1;p.face=1}
  if(mode==='classic'){const cyc=(t*1.3)%2,air=sel&&!rm&&cyc<.7,yo=air?-Math.sin(cyc/.7*Math.PI)*17:0;a.i=0;a.g=!air;a.vx=sel?270:0;a.ph=t*9;a.lean=sel?.15:0;a.vy=air?-100:0;
    if(sel&&!rm){c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=1.6;for(let k=0;k<3;k++){c.beginPath();c.moveTo(14-k*3,48+yo-k*7);c.lineTo(28-k*3,48+yo-k*7);c.stroke()}}
    pvc(c,a,44,58+yo,1,t);orb(c,98,sel&&!rm?34+Math.sin(t*3)*3:34,8.5,'s');orb(c,117,sel&&!rm?24+Math.sin(t*3+1)*3:24,6.5,'j')}
  else if(mode==='hero'){[0,1,4].forEach((id,k)=>{const p=PVC[k];p.i=k;p.h=id;p.pose=sel&&!rm?1:0;p.g=true;pvc(c,p,28+k*38,58,id===4?.82:.9,t+k*.6)})}
  else{const rx=sel&&!rm?Math.sin(t*1.6)*24:0,bx=84+rx,ax=bx-36+(sel&&!rm?Math.sin(t*1.6+.6)*4:0);a.i=0;b.i=1;b.face=-1;b.fa=-1;a.vx=b.vx=sel&&!rm?270*(Math.cos(t*1.6)>0?1:-1):0;a.face=b.face=Math.cos(t*1.6)>0||!sel?1:-1;if(a.face<0){b.fa=-1;a.fa=-1}a.ph=b.ph=t*9;pvc(c,b,bx,58,1,t);pvc(c,a,ax,58,1,t,true)}})}
$('#pcont').onclick=()=>{if(S.mode==='hero')go('lobby');else{G.sret2='flow';G.sret='settings';go('settings')}};
$('#lcont').onclick=()=>{G.sret2='flow';G.sret='settings';go('settings')};
$('#tmode').onclick=()=>{if(G.sret2==='flow')go('power')};
/* ----- superhero lobby (canvas stage) ----- */
const LB={hits:[],fx:[],hov:null,lp:[0,1,2,3].map(i=>newP(i,0,0))};
function lobSync(){const b=$('#lcont');if(b)b.disabled=!HS.ok.slice(0,S.np).every(Boolean)}
function lobEnter(){LB.lp.forEach((p,i)=>{p.h=HS.sel[i]});lobSync()}
function lobBrowse(i,d){HS.ok[i]=false;HS.sel[i]=mod(HS.sel[i]+d,HEROES.length);const p=LB.lp[i];p.h=HS.sel[i];p.sq=.45;p.sqv=-6;S.hs=HS.sel.slice();save();sfx('tick');lobSync()}
function lobConfirm(i){HS.ok[i]=!HS.ok[i];const p=LB.lp[i];if(HS.ok[i]){LB.fx.push({i,t:0});sfx('pick')}else sfx('tick');lobSync()}
function lobRand(i){let n;do{n=rnd()*HEROES.length|0}while(n===HS.sel[i]);HS.sel[i]=n;S.hs=HS.sel.slice();save();HS.ok[i]=true;const p=LB.lp[i];p.h=n;p.sq=.5;p.sqv=-7;LB.fx.push({i,t:0});sfx('pick');lobSync()}
function lobHit(x,y){for(let k=LB.hits.length-1;k>=0;k--){const r=LB.hits[k];if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return r}return null}
const cvs=$('#c');
cvs.addEventListener('pointermove',e=>{if(G.scr!=='lobby')return;LB.hov=lobHit(e.clientX,e.clientY);cvs.style.cursor=LB.hov?'pointer':'default'});
cvs.addEventListener('pointerdown',e=>{if(G.scr!=='lobby')return;const h=lobHit(e.clientX,e.clientY);if(!h)return;if(h.a==='prev')lobBrowse(h.i,-1);else if(h.a==='next')lobBrowse(h.i,1);else if(h.a==='ok')lobConfirm(h.i);else if(h.a==='rand')lobRand(h.i)});
function wrapT(c,txt,x,y,mw,lh,max){const w=txt.split(' ');let l='',n=0;for(const k of w){const t=l?l+' '+k:k;if(c.measureText(t).width>mw&&l){c.fillText(l,x,y+n*lh);n++;l=k;if(n>=max)return}else l=t}if(l&&n<max)c.fillText(l,x,y+n*lh)}
function drawLobby(dt){
  const sc=Math.max(iw/W,ih/H);X.save();X.translate((iw-W*sc)/2,(ih-H*sc)/2);X.scale(sc,sc);bg(X,TH[S.map],T,T*20);X.restore();
  X.fillStyle='rgba(10,14,32,.66)';X.fillRect(0,0,iw,ih);LB.hits=[];
  const n=S.np,cw=iw/n,navH=66,topH=64,avail=Math.max(200,ih-navH-topH);
  for(let i=0;i<n;i++){
    const x=cw*(i+.5),u=Math.min(cw/290,avail/430),hero=HEROES[HS.sel[i]],pc=COL[i].c,ok=HS.ok[i],p=LB.lp[i];
    const fy=topH+(avail-430*u)/2+204*u;
    p.h=HS.sel[i];p.pose=ok?1:0;p.g=true;p.vx=p.vy=0;p.fa+=(0-p.fa)*Math.min(1,dt*8);p.face=1;for(let k=0;k<4;k++){p.sqv+=(-420*p.sq-18*p.sqv)*dt/4;p.sq+=p.sqv*dt/4}
    X.save();X.globalCompositeOperation='lighter';let g=X.createLinearGradient(x,0,x,fy+10*u);g.addColorStop(0,hexA(pc,.02));g.addColorStop(1,hexA(pc,.26));X.fillStyle=g;X.beginPath();X.moveTo(x-16*u,0);X.lineTo(x+16*u,0);X.lineTo(x+120*u,fy+8*u);X.lineTo(x-120*u,fy+8*u);X.closePath();X.fill();X.restore();
    const pwh=Math.min(cw*.44,150*u),rx=pwh,ry=17*u,ty=fy+3*u,bot=ih+4;
    g=X.createLinearGradient(0,ty,0,ih);g.addColorStop(0,'#2e3d73');g.addColorStop(.35,'#1f2a55');g.addColorStop(1,'#0f1630');X.fillStyle=g;X.fillRect(x-rx,ty,2*rx,bot-ty);
    X.fillStyle='rgba(255,255,255,.07)';X.fillRect(x-rx,ty,10*u,bot-ty);X.fillStyle='rgba(0,0,0,.22)';X.fillRect(x+rx-14*u,ty,14*u,bot-ty);
    X.strokeStyle='#1b2a4a';X.lineWidth=Math.max(2,2*u);X.beginPath();X.moveTo(x-rx,ty);X.lineTo(x-rx,bot);X.moveTo(x+rx,ty);X.lineTo(x+rx,bot);X.stroke();
    X.strokeStyle=hexA(pc,ok?1:.85);X.lineWidth=Math.max(3,5*u);X.beginPath();X.ellipse(x,ty+9*u,rx-1,ry,0,0,Math.PI);X.stroke();
    X.save();X.globalCompositeOperation='lighter';g=X.createLinearGradient(0,ty,0,ty+240*u);g.addColorStop(0,hexA(pc,.2));g.addColorStop(1,hexA(pc,0));X.fillStyle=g;X.fillRect(x-rx,ty,2*rx,240*u);X.restore();
    X.lineWidth=Math.max(2,2*u);X.strokeStyle='#1b2a4a';X.fillStyle='#4a5d9a';X.beginPath();X.ellipse(x,ty,rx,ry,0,0,7);X.fill();X.stroke();
    X.strokeStyle=hexA(pc,ok?1:.7);X.lineWidth=Math.max(2,3*u);X.beginPath();X.ellipse(x,ty,rx*.93,ry*.85,0,0,7);X.stroke();
    X.save();X.globalCompositeOperation='lighter';X.translate(x,ty);X.scale(1,.18);g=X.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,hexA('#ffffff',.45));g.addColorStop(1,hexA(pc,0));X.fillStyle=g;X.beginPath();X.arc(0,0,rx,0,7);X.fill();X.restore();
    vchar(p,x,fy,u*3.1,0,T+i);
    for(let k=LB.fx.length-1;k>=0;k--){const f=LB.fx[k];if(f.i!==i)continue;const q=f.t/.6;X.globalAlpha=Math.max(0,1-q);X.strokeStyle=pc;X.lineWidth=Math.max(2,4*u);X.beginPath();X.ellipse(x,fy+3*u,rx*(1+q),ry*(1+q),0,0,7);X.stroke();X.globalAlpha=1}
    const fs=v=>Math.max(10,v*u);X.textAlign='center';X.lineJoin='round';
    X.font='900 '+fs(14)+'px system-ui';X.lineWidth=4;X.strokeStyle='#1b2a4a';X.fillStyle='#fff';const lab='P'+(i+1)+' · '+COL[i].n.toUpperCase();const lw=X.measureText(lab).width+24*u,ly=fy-196*u;
    X.fillStyle=pc;X.strokeStyle='rgba(10,18,42,.5)';X.lineWidth=2;X.beginPath();X.roundRect(x-lw/2,ly,lw,22*u,11*u);X.fill();X.stroke();X.fillStyle='#fff';X.lineWidth=3;X.strokeStyle=COL[i].d;X.strokeText(lab,x,ly+16*u);X.fillText(lab,x,ly+16*u);
    for(const sgn of[-1,1]){const ax=x+sgn*112*u,ay=fy-75*u,hv=LB.hov&&LB.hov.i===i&&LB.hov.a===(sgn<0?'prev':'next');X.fillStyle=hv?'#ffb347':'rgba(255,255,255,.85)';X.strokeStyle='rgba(10,18,42,.5)';X.lineWidth=2;X.beginPath();X.moveTo(ax+sgn*12*u,ay);X.lineTo(ax-sgn*12*u,ay-18*u);X.lineTo(ax-sgn*12*u,ay+18*u);X.closePath();X.fill();X.stroke();LB.hits.push({a:sgn<0?'prev':'next',i,x:ax-24*u,y:ay-26*u,w:48*u,h:52*u})}
    LB.hits.push({a:'ok',i,x:x-60*u,y:fy-175*u,w:120*u,h:180*u});
    X.font='900 '+fs(19)+'px system-ui';X.lineWidth=5;X.strokeStyle='#1b2a4a';X.fillStyle='#fff';X.strokeText(hero.name,x,fy+54*u);X.fillText(hero.name,x,fy+54*u);
    X.font='800 '+fs(12)+'px system-ui';X.fillStyle=hero.ac;X.fillText(hero.ab+'  ·  key '+KL(KEYS[i].d),x,fy+73*u);
    X.font='600 '+fs(11)+'px system-ui';X.fillStyle='#d6def5';wrapT(X,hero.desc,x,fy+90*u,Math.min(cw*.86,pwh*1.8),14*u,3);
    const by=fy+137*u,hv2=LB.hov&&LB.hov.i===i&&LB.hov.a==='ok';X.fillStyle=ok?'#ffb347':pc;X.strokeStyle=hv2?'rgba(255,255,255,.9)':'rgba(0,0,0,0)';X.lineWidth=2;X.beginPath();X.roundRect(x-84*u,by,168*u,27*u,13.5*u);X.fill();X.stroke();
    X.font='900 '+fs(13)+'px system-ui';X.fillStyle=ok?'#1c2644':'#fff';X.fillText(ok?'READY ✓':'CONFIRM  ['+KL(KEYS[i].u)+']',x,by+19*u);LB.hits.push({a:'ok',i,x:x-84*u,y:by,w:168*u,h:27*u});
    const ry2=fy+172*u,hv3=LB.hov&&LB.hov.i===i&&LB.hov.a==='rand';X.fillStyle=hv3?'rgba(255,255,255,.3)':'rgba(255,255,255,.14)';X.strokeStyle='rgba(255,255,255,.6)';X.lineWidth=1.5;X.beginPath();X.roundRect(x-62*u,ry2,124*u,21*u,10.5*u);X.fill();X.stroke();
    X.font='800 '+fs(10.5)+'px system-ui';X.fillStyle='#fff';X.fillText('RANDOM HERO  ['+KL(KEYS[i].d)+']',x,ry2+14.5*u);LB.hits.push({a:'rand',i,x:x-62*u,y:ry2,w:124*u,h:21*u});
    X.font='600 '+fs(10)+'px system-ui';X.fillStyle='rgba(214,222,245,.75)';X.fillText(KL(KEYS[i].l)+' '+KL(KEYS[i].r)+' browse  ·  '+KL(KEYS[i].u)+' confirm',x,fy+208*u)}
  for(let k=LB.fx.length-1;k>=0;k--){LB.fx[k].t+=dt;if(LB.fx[k].t>.6)LB.fx.splice(k,1)}}

/* ---------- input & UI ---------- */
/* auto=true for focus loss / tab hidden: CrazyGames handles that itself, so no gameplayStop is sent */
function pause(auto){if(G.st==='playing'||G.st==='countdown'){audioPause();G.pv=G.st;G.st='paused';G.sret='pause';for(const k in K)K[k]=0;if(auto!==true)CG.stop();scr('pause')}}
function resume(){if(G.st!=='paused')return;audioResume();G.st=G.pv;scr(null);acc=0;last=performance.now();for(const k in K)K[k]=0;G.pl.forEach(p=>p.jb=0);if(G.st==='playing')CG.start()}
function back(){const n=G.scr;if(n==='settings'){const r=G.sret2;scr(r==='pause'?'pause':r==='flow'?(S.mode==='hero'?'lobby':'power'):'start');return}const b={players:'start',maps:'players',power:'maps',lobby:'power'};if(b[n])go(b[n])}
function openSet(from){G.sret2=from;G.sret=from==='maps'?'maps':from;scr('settings')}
function pick(k,v){S[k]=v;if(k==='np')G.rt=T;sync();save()}

addEventListener('keydown',e=>{
  const inG=G.st==='playing'||G.st==='countdown'||G.st==='paused';
  /* keep arrows/space from scrolling the page that embeds the game */
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&!(e.target&&e.target.tagName==='INPUT'))e.preventDefault();
  if(G.st==='results'&&!G.resShown&&!e.repeat&&(e.code==='Enter'||e.code==='Space')){G.resT=3.8;return}
  if(e.code==='KeyP'&&!e.repeat&&(G.st==='playing'||G.st==='countdown')){pause();return}
  if(inG&&GK.has(e.code))e.preventDefault();
  if(e.code==='Escape'){if(e.repeat)return;if(G.scr==='pause')resume();else if(['settings','players','maps','power','lobby'].includes(G.scr))back();else pause();return}
  
  if(G.scr==='maps'){
    if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();const n=performance.now();if(n-CAR.kt>70){CAR.kt=n;changeMapIdx(e.code==='ArrowRight'?1:-1)}}
    else if(e.code==='Enter'&&document.activeElement.tagName!=='BUTTON'){e.preventDefault();G.sret='settings';go('settings')}
  }
  
  if(G.scr==='players'){
    const d=e.code==='ArrowRight'?1:e.code==='ArrowLeft'?-1:0;
    if(d){e.preventDefault();pick('np',cl(S.np+d,2,4));sfx('tick')}
  }
  if(G.scr==='power'){const d=(e.code==='ArrowDown'||e.code==='ArrowRight')?1:(e.code==='ArrowUp'||e.code==='ArrowLeft')?-1:0;if(d){e.preventDefault();const ms=['classic','hero','none'];pick('mode',ms[cl(ms.indexOf(S.mode)+d,0,2)]);sfx('tick')}else if(e.code==='Enter'&&e.target.classList&&e.target.classList.contains('mode')){e.preventDefault();$('#pcont').click()}}
  if(G.scr==='lobby'){if(GK.has(e.code))e.preventDefault();if(!e.repeat)for(let i=0;i<S.np;i++){const k=KEYS[i];if(e.code===k.l)lobBrowse(i,-1);else if(e.code===k.r)lobBrowse(i,1);else if(e.code===k.u)lobConfirm(i);else if(e.code===k.d)lobRand(i)}}
  K[e.code]=1;if(e.repeat)return;if(G.st==='playing')for(const p of G.pl){if(e.code===KEYS[p.i].u)p.jb=.12;else if(S.mode==='hero'&&e.code===KEYS[p.i].d)tryAbility(p)}
});

addEventListener('keyup',e=>{K[e.code]=0});
$('#c').addEventListener('pointerdown',()=>{if(G.st==='results'&&!G.resShown)G.resT=3.8});
try{if(matchMedia('(pointer:coarse)').matches&&!matchMedia('(any-pointer:fine)').matches)$('#touchnote').style.display='block'}catch(e){}
addEventListener('blur',()=>{for(const k in K)K[k]=0;pause(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause(true);if(G.st==='menu')audioPause()}else if(G.st==='menu')audioResume()});
/* UI sounds: every button gets a fitting click; hover is a very soft tick */
document.addEventListener('click',e=>{const el=e.target.closest('button');if(!el||el.disabled)return;
  if(el.classList.contains('tg'))sfx(el.getAttribute('aria-pressed')==='true'?'on':'off');
  else if(['play','pa','rt','rs'].includes(el.id)||el.classList.contains('lg'))sfx('play');
  else if(el.classList.contains('quiet')||el.id==='sback')sfx('back');
  else sfx('click')});
document.addEventListener('mouseover',e=>{const el=e.target.closest('button');if(!el||el.disabled||el===e.relatedTarget||el.contains(e.relatedTarget))return;sfx('hover')});
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{G.sret=b.dataset.go;go(b.dataset.go)}));
$('#gear').onclick=()=>{G.sret2='start';G.sret='start';scr('settings')};
$('#s2').onclick=()=>{G.sret2='pause';G.sret='pause';scr('settings')};
$('#sback').onclick=back;

$('#play').onclick=start;$('#pa').onclick=start;$('#rt').onclick=start;$('#rs').onclick=resume;
const np=$('#np');
const NP_TXT={2:['2 players','Red and Blue'],3:['3 players','Red, Blue and Yellow'],4:['4 players','Red, Blue, Yellow and Green']};
const NP_KEYS=['P1 WASD','P2 Arrows','P3 IJKL','P4 TFGH'];
[2,3,4].forEach(n=>{const b=document.createElement('button');b.className='mode';b.dataset.v=n;b.setAttribute('role','radio');b.innerHTML='<canvas width="264" height="148" data-n="'+n+'"></canvas><div><b>'+NP_TXT[n][0]+'</b><span>'+NP_TXT[n][1]+'</span><span class="keys">'+NP_KEYS.slice(0,n).join(' · ')+'</span></div><i></i>';b.onclick=()=>pick('np',n);np.appendChild(b)});

initCarousel();

$('#dur').querySelectorAll('button').forEach(b=>b.onclick=()=>pick('dur',+b.dataset.v));
[['ts','snd'],['tk','shake'],['tr','rm']].forEach(([id,k])=>$('#'+id).onclick=()=>pick(k,!S[k]));
$('#mv').oninput=e=>{S.mv=+e.target.value;applyVol();save()};$('#sv').oninput=e=>{S.sv=+e.target.value;applyVol();save();sfx('click')};
function sync(){
  np.querySelectorAll('.mode').forEach(b=>b.setAttribute('aria-checked',+b.dataset.v===S.np));
  document.querySelectorAll('#pm .mode').forEach(b=>b.setAttribute('aria-checked',b.dataset.v===S.mode));$('#tmode').textContent=MODES[S.mode];
  $('#dur').querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.v===S.dur));
  [['ts','snd'],['tk','shake'],['tr','rm']].forEach(([id,k])=>{const b=$('#'+id);b.textContent=S[k]?'On':'Off';b.setAttribute('aria-pressed',S[k])});
  $('#mv').value=S.mv;$('#sv').value=S.sv;document.documentElement.classList.toggle('rm',S.rm);applyVol();
  updateCarouselUI();
}
sync();document.body.classList.add('hide-play');setTimeout(()=>$('#start [data-f]').focus(),100);
/* the main loop is started exactly once */
if(!window.__tagLoop){window.__tagLoop=true;requestAnimationFrame(loop)}
CG.init().catch(()=>{});
