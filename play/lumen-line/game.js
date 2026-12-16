/* Lumen Line, a Beatnivo Original. Deep-sea fishing with upgrades. */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const params = BN.params;
const AUTOPLAY = params.get('autoplay') === '1';
const COVER = params.get('cover') === '1';
const SAVE_KEY = 'lumenline';
const C = { blue: '#2459F5', mid: '#101D3D', sun: '#FFCA42', mint: '#38D9C5', coral: '#FF795F', ink: '#F4F6FB' };
if (BN.touch) document.documentElement.classList.add('touch');

/* ---------- world ---------- */
const W = 440;            // world column width
const M = 12;             // world units per metre
const FLOOR = 1730;       // bottom of the deepest sea in metres

const ZONES = [
  { id: 'sun', name: 'Sunlit Shallows', from: 0, note: 'Warm, bright water full of small fry.', jelly: '#BFE9FF' },
  { id: 'reef', name: 'Twilight Reef', from: 50, note: 'Coral ledges where the light starts to fade.', jelly: '#FF9FD0' },
  { id: 'drift', name: 'Midnight Drift', from: 160, note: 'Dark open water. Bring a good lantern.', jelly: '#9C8CFF' },
  { id: 'glow', name: 'Abyssal Glow', from: 320, note: 'Everything down here makes its own light.', jelly: '#38D9C5' },
  { id: 'core', name: 'Trench Core', from: 520, note: 'The bottom of the old trench. Legends live here.', jelly: '#FF795F' },
  { id: 'rift', name: 'Hadal Rift', from: 830, note: 'A crack below the trench. Only a Deep Trawler can reach it.', jelly: '#FF4F8B', boat: 1 },
  { id: 'star', name: 'Starless Sea', from: 1250, note: 'Far out where no map goes. Bring the Abyss Cutter.', jelly: '#B48CFF', boat: 2 }
];
function zoneAt(m) { let z = 0; for (let i = 0; i < ZONES.length; i++) if (m >= ZONES[i].from) z = i; return z; }

// shape: fish | eel | squid | ray | puffer | angler | nautilus
const SPECIES = [
  { id: 'sprat', name: 'Sprat Dart', z: 0, shape: 'fish', col: '#9FD8FF', fin: '#5FA8F0', v: 2, d: [1, 55], w: 10, s: 8 },
  { id: 'mintfin', name: 'Mintfin', z: 0, shape: 'fish', col: '#38D9C5', fin: '#1E9E8E', v: 4, d: [3, 62], w: 7, s: 10 },
  { id: 'sunperch', name: 'Sun Perch', z: 0, shape: 'fish', col: '#FFCA42', fin: '#FF9F2E', v: 6, d: [10, 70], w: 5, s: 12, stripes: '#E39A1A' },
  { id: 'puffer', name: 'Pebble Puffer', z: 0, shape: 'puffer', col: '#FF9E7F', fin: '#FF795F', v: 9, d: [18, 80], w: 3, s: 11 },
  { id: 'goby', name: 'Bubble Goby', z: 0, shape: 'fish', col: '#A6F0E4', fin: '#5FC9B8', v: 3, d: [2, 50], w: 8, s: 8 },
  { id: 'sandsnout', name: 'Sandsnout', z: 0, shape: 'eel', col: '#E8C27A', fin: '#C99A4A', v: 5, d: [5, 65], w: 4, s: 10 },
  { id: 'rippleray', name: 'Ripple Ray', z: 0, shape: 'ray', col: '#7FB8FF', fin: '#4F8BE0', v: 7, d: [12, 70], w: 3, s: 12 },
  { id: 'glassfry', name: 'Glass Fry', z: 0, shape: 'fish', col: '#E6F6FF', fin: '#9FD8FF', v: 4, d: [4, 60], w: 6, s: 7 },
  { id: 'surfcrab', name: 'Surf Skimmer', z: 0, shape: 'ray', col: '#FFB36B', fin: '#FF795F', v: 8, d: [8, 72], w: 3, s: 10 },
  { id: 'rainbow', name: 'Rainbow Minnow', z: 0, shape: 'fish', col: '#FF6FAE', fin: '#38D9C5', v: 120, d: [6, 70], w: 0.12, s: 11, rare: true, stripes: '#FFCA42' },
  { id: 'crown', name: 'Crown Snapper', z: 0, shape: 'fish', col: '#FF795F', fin: '#FFCA42', v: 40, d: [25, 75], w: 0.45, s: 19, trophy: true },

  { id: 'ribbon', name: 'Ribbon Eel', z: 1, shape: 'eel', col: '#FF9F2E', fin: '#FFCA42', v: 14, d: [48, 150], w: 6, s: 14 },
  { id: 'cbass', name: 'Coral Bass', z: 1, shape: 'fish', col: '#FF7F8F', fin: '#E0506A', v: 18, d: [55, 165], w: 6, s: 13, stripes: '#E0506A' },
  { id: 'squidlet', name: 'Glass Squidlet', z: 1, shape: 'squid', col: '#CFEFFF', fin: '#8FC8F0', v: 24, d: [75, 175], w: 4, s: 12, glow: '#BFE9FF' },
  { id: 'lray', name: 'Lantern Ray', z: 1, shape: 'ray', col: '#2DB8A8', fin: '#38D9C5', v: 30, d: [95, 185], w: 3, s: 16, glow: '#38D9C5' },
  { id: 'kelpwrasse', name: 'Kelp Wrasse', z: 1, shape: 'fish', col: '#7BD66A', fin: '#38D9C5', v: 16, d: [50, 140], w: 6, s: 12, stripes: '#4FB44A' },
  { id: 'tidepuffer', name: 'Tide Puffer', z: 1, shape: 'puffer', col: '#FFCA42', fin: '#FF9F2E', v: 21, d: [60, 160], w: 4, s: 12 },
  { id: 'dusksquid', name: 'Dusk Squid', z: 1, shape: 'squid', col: '#B48CFF', fin: '#8A62E0', v: 27, d: [90, 180], w: 3, s: 13, glow: '#C8B5FF' },
  { id: 'anemfish', name: 'Anemone Darter', z: 1, shape: 'fish', col: '#FF9F2E', fin: '#F4F6FB', v: 19, d: [52, 150], w: 5, s: 11, stripes: '#F4F6FB' },
  { id: 'reefnaut', name: 'Reef Nautilus', z: 1, shape: 'nautilus', col: '#FFD9B0', fin: '#FF7F8F', v: 33, d: [85, 180], w: 2.5, s: 12 },
  { id: 'opal', name: 'Opal Seahorse', z: 1, shape: 'eel', col: '#F1E6FF', fin: '#38D9C5', v: 420, d: [70, 175], w: 0.1, s: 13, rare: true, glow: '#F1E6FF' },
  { id: 'sovereign', name: 'Reef Sovereign', z: 1, shape: 'fish', col: '#2459F5', fin: '#FFCA42', v: 120, d: [100, 165], w: 0.4, s: 24, trophy: true, stripes: '#FFCA42' },

  { id: 'hatchet', name: 'Hatchet Gleam', z: 2, shape: 'fish', col: '#C9D6F5', fin: '#8B9CCB', v: 45, d: [158, 300], w: 6, s: 12, glow: '#BFE9FF', tall: true },
  { id: 'velvet', name: 'Velvet Cod', z: 2, shape: 'fish', col: '#6C59D9', fin: '#4A3BB0', v: 60, d: [168, 320], w: 5, s: 15, glow: '#9C8CFF' },
  { id: 'viper', name: 'Neon Viperfish', z: 2, shape: 'fish', col: '#1E3A7A', fin: '#38D9C5', v: 75, d: [195, 335], w: 4, s: 15, glow: '#38D9C5', teeth: true, long: true },
  { id: 'bloomfin', name: 'Bloomfin', z: 2, shape: 'fish', col: '#FF6FAE', fin: '#FFCA42', v: 90, d: [215, 340], w: 3, s: 13, glow: '#FF9FD0' },
  { id: 'gloomskate', name: 'Gloomskate', z: 2, shape: 'ray', col: '#3B4A8C', fin: '#9C8CFF', v: 52, d: [165, 320], w: 5, s: 17, glow: '#9C8CFF' },
  { id: 'inkling', name: 'Inkling', z: 2, shape: 'squid', col: '#2A2F60', fin: '#FF795F', v: 68, d: [180, 330], w: 4, s: 12, glow: '#FF795F' },
  { id: 'spinebelly', name: 'Spinebelly', z: 2, shape: 'puffer', col: '#5B6FB0', fin: '#38D9C5', v: 82, d: [200, 340], w: 3, s: 13, glow: '#38D9C5' },
  { id: 'mooneye', name: 'Mooneye', z: 2, shape: 'fish', col: '#DDE6FF', fin: '#5B8CFF', v: 64, d: [170, 330], w: 4, s: 13, glow: '#DDE6FF', tall: true },
  { id: 'driftray', name: 'Midnight Manta', z: 2, shape: 'ray', col: '#141F4A', fin: '#FFCA42', v: 95, d: [220, 340], w: 2, s: 21, glow: '#FFCA42' },
  { id: 'aurora', name: 'Aurora Ribbon', z: 2, shape: 'eel', col: '#38D9C5', fin: '#FF6FAE', v: 1200, d: [200, 330], w: 0.09, s: 18, rare: true, glow: '#9CFFE9' },
  { id: 'leviathan', name: 'Drift Leviathan', z: 2, shape: 'eel', col: '#2459F5', fin: '#38D9C5', v: 350, d: [235, 320], w: 0.35, s: 30, trophy: true, glow: '#38D9C5' },

  { id: 'angler', name: 'Lumen Angler', z: 3, shape: 'angler', col: '#3A2F6B', fin: '#5B4BA8', v: 140, d: [318, 500], w: 6, s: 15, glow: '#FFCA42' },
  { id: 'dragonet', name: 'Starlit Dragonet', z: 3, shape: 'eel', col: '#1B2B66', fin: '#FFCA42', v: 170, d: [328, 520], w: 5, s: 16, glow: '#FFCA42' },
  { id: 'octo', name: 'Pearl Octo', z: 3, shape: 'squid', col: '#F1E6FF', fin: '#C8B5F0', v: 210, d: [360, 540], w: 4, s: 15, glow: '#F1E6FF' },
  { id: 'comet', name: 'Comet Eel', z: 3, shape: 'eel', col: '#FF795F', fin: '#FFCA42', v: 260, d: [400, 545], w: 3, s: 17, glow: '#FF795F' },
  { id: 'bristle', name: 'Bristlemouth', z: 3, shape: 'fish', col: '#24305E', fin: '#38D9C5', v: 155, d: [320, 520], w: 6, s: 13, glow: '#38D9C5', teeth: true, long: true },
  { id: 'ghostnaut', name: 'Ghost Nautilus', z: 3, shape: 'nautilus', col: '#DDE6FF', fin: '#9C8CFF', v: 190, d: [340, 530], w: 4, s: 13, glow: '#DDE6FF' },
  { id: 'abysspuff', name: 'Abyss Puffer', z: 3, shape: 'puffer', col: '#3A2F6B', fin: '#FFCA42', v: 230, d: [380, 540], w: 3, s: 14, glow: '#FFCA42' },
  { id: 'lampjaw', name: 'Lampjaw', z: 3, shape: 'angler', col: '#1F1A44', fin: '#FF6FAE', v: 245, d: [360, 540], w: 4, s: 15, glow: '#FF6FAE' },
  { id: 'veilsquid', name: 'Veil Squid', z: 3, shape: 'squid', col: '#5B4BA8', fin: '#38D9C5', v: 200, d: [330, 530], w: 4, s: 14, glow: '#38D9C5' },
  { id: 'starfire', name: 'Starfire Koi', z: 3, shape: 'fish', col: '#FFCA42', fin: '#FF795F', v: 3200, d: [340, 540], w: 0.08, s: 17, rare: true, glow: '#FFE08A', stripes: '#FF795F' },
  { id: 'glowmaw', name: 'Glowmaw', z: 3, shape: 'angler', col: '#2A1E5C', fin: '#38D9C5', v: 900, d: [420, 520], w: 0.3, s: 28, trophy: true, glow: '#38D9C5' },

  { id: 'obsidian', name: 'Obsidian Grouper', z: 4, shape: 'fish', col: '#2E3450', fin: '#38D9C5', v: 380, d: [518, 800], w: 6, s: 17, glow: '#38D9C5', stripes: '#38D9C5' },
  { id: 'ember', name: 'Ember Squid', z: 4, shape: 'squid', col: '#FF795F', fin: '#FFCA42', v: 460, d: [540, 800], w: 5, s: 16, glow: '#FF795F' },
  { id: 'nautilus', name: 'Crystal Nautilus', z: 4, shape: 'nautilus', col: '#BFF5EE', fin: '#38D9C5', v: 560, d: [580, 800], w: 4, s: 14, glow: '#BFF5EE' },
  { id: 'voidray', name: 'Void Ray', z: 4, shape: 'ray', col: '#1A1446', fin: '#2459F5', v: 700, d: [640, 800], w: 3, s: 22, glow: '#5B8CFF' },
  { id: 'magmaeel', name: 'Magma Eel', z: 4, shape: 'eel', col: '#3A1A14', fin: '#FF795F', v: 420, d: [525, 800], w: 5, s: 19, glow: '#FF795F' },
  { id: 'trenchang', name: 'Trench Angler', z: 4, shape: 'angler', col: '#141A33', fin: '#FF795F', v: 520, d: [560, 800], w: 4, s: 17, glow: '#FF795F' },
  { id: 'prismpuff', name: 'Prism Puffer', z: 4, shape: 'puffer', col: '#BFF5EE', fin: '#2459F5', v: 620, d: [600, 800], w: 3, s: 15, glow: '#BFF5EE' },
  { id: 'cinder', name: 'Cinder Ray', z: 4, shape: 'ray', col: '#2A1410', fin: '#FF9F2E', v: 480, d: [560, 820], w: 4, s: 20, glow: '#FF9F2E' },
  { id: 'basalt', name: 'Basalt Puffer', z: 4, shape: 'puffer', col: '#2E3450', fin: '#FF795F', v: 440, d: [540, 820], w: 4, s: 15, glow: '#FF795F' },
  { id: 'diamond', name: 'Diamond Nautilus', z: 4, shape: 'nautilus', col: '#F4F6FB', fin: '#5B8CFF', v: 7500, d: [600, 820], w: 0.07, s: 16, rare: true, glow: '#FFFFFF' },
  { id: 'monarch', name: 'Pale Monarch', z: 4, shape: 'fish', col: '#F4F6FB', fin: '#FFCA42', v: 2500, d: [700, 820], w: 0.3, s: 34, trophy: true, glow: '#FFCA42', stripes: '#FFCA42' },

  { id: 'riftcod', name: 'Rift Cod', z: 5, shape: 'fish', col: '#3A1A2A', fin: '#FF4F8B', v: 900, d: [828, 1260], w: 6, s: 17, glow: '#FF4F8B' },
  { id: 'hadalsnail', name: 'Hadal Shell', z: 5, shape: 'nautilus', col: '#FFC2D6', fin: '#FF4F8B', v: 1050, d: [850, 1260], w: 5, s: 15, glow: '#FFC2D6' },
  { id: 'smokeeel', name: 'Smoker Eel', z: 5, shape: 'eel', col: '#2A2030', fin: '#FF9F2E', v: 1150, d: [870, 1260], w: 5, s: 20, glow: '#FF9F2E' },
  { id: 'chimney', name: 'Chimney Puffer', z: 5, shape: 'puffer', col: '#5A2A20', fin: '#FFCA42', v: 1250, d: [900, 1260], w: 4, s: 16, glow: '#FFCA42' },
  { id: 'ventray', name: 'Vent Ray', z: 5, shape: 'ray', col: '#1A0E1A', fin: '#FF4F8B', v: 1400, d: [950, 1260], w: 4, s: 23, glow: '#FF4F8B' },
  { id: 'gulper', name: 'Pink Gulper', z: 5, shape: 'angler', col: '#3A1030', fin: '#FF9FD0', v: 1600, d: [1000, 1260], w: 3, s: 18, glow: '#FF9FD0' },
  { id: 'riftking', name: 'Rift Kraken', z: 5, shape: 'squid', col: '#FF4F8B', fin: '#FFCA42', v: 6000, d: [1080, 1250], w: 0.28, s: 32, trophy: true, glow: '#FF4F8B' },
  { id: 'phoenix', name: 'Phoenix Eel', z: 5, shape: 'eel', col: '#FF795F', fin: '#FFE08A', v: 18000, d: [900, 1260], w: 0.06, s: 22, rare: true, glow: '#FFE08A' },

  { id: 'starling', name: 'Starling', z: 6, shape: 'fish', col: '#20184A', fin: '#B48CFF', v: 2200, d: [1248, 1720], w: 6, s: 15, glow: '#B48CFF' },
  { id: 'nebula', name: 'Nebula Jelly-fin', z: 6, shape: 'ray', col: '#2A1E5C', fin: '#FF9FD0', v: 2500, d: [1270, 1720], w: 5, s: 22, glow: '#FF9FD0' },
  { id: 'quasar', name: 'Quasar Squid', z: 6, shape: 'squid', col: '#DDE6FF', fin: '#B48CFF', v: 2900, d: [1300, 1720], w: 4, s: 17, glow: '#DDE6FF' },
  { id: 'cometpuff', name: 'Comet Puffer', z: 6, shape: 'puffer', col: '#0E1030', fin: '#38D9C5', v: 3100, d: [1350, 1720], w: 4, s: 16, glow: '#38D9C5' },
  { id: 'orbitnaut', name: 'Orbit Nautilus', z: 6, shape: 'nautilus', col: '#B48CFF', fin: '#FFCA42', v: 3500, d: [1400, 1720], w: 3, s: 16, glow: '#FFCA42' },
  { id: 'voidangler', name: 'Void Angler', z: 6, shape: 'angler', col: '#0A0820', fin: '#B48CFF', v: 4000, d: [1450, 1720], w: 3, s: 19, glow: '#B48CFF', teeth: true },
  { id: 'eclipse', name: 'Eclipse Whale-eel', z: 6, shape: 'eel', col: '#0A0820', fin: '#FFCA42', v: 15000, d: [1550, 1720], w: 0.25, s: 38, trophy: true, glow: '#FFCA42' },
  { id: 'celestial', name: 'Celestial Koi', z: 6, shape: 'fish', col: '#F4F6FB', fin: '#B48CFF', v: 50000, d: [1350, 1720], w: 0.05, s: 20, rare: true, glow: '#FFFFFF', stripes: '#FFCA42' }
];
const SP = {}; SPECIES.forEach((s) => { SP[s.id] = s; });

/* ---------- upgrades ---------- */
const UPG = [
  { id: 'boat', name: 'Bigger boat', icon: 'boat', col: C.coral, vals: [0, 1, 2], cost: [9000, 60000], fmt: (v) => BOATS[v].name, note: (v) => 'reaches ' + BOATS[v].cap + ' m' },
  { id: 'line', name: 'Longer line', icon: 'line', col: C.mint, vals: [40, 70, 110, 160, 220, 300, 400, 520, 650, 800, 950, 1100, 1240, 1450, 1720], cost: [25, 60, 140, 280, 520, 950, 1700, 3000, 5200, 11000, 18000, 28000, 45000, 70000], fmt: (v) => v + ' m' },
  { id: 'reel', name: 'Faster reel', icon: 'reel', col: C.sun, vals: [9, 11, 13, 16, 19, 23, 27, 32, 38, 45, 52], cost: [30, 90, 200, 420, 800, 1500, 2800, 6000, 14000, 30000], fmt: (v) => v + ' m/s' },
  { id: 'bucket', name: 'Bigger bucket', icon: 'bucket', col: C.coral, vals: [3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30], cost: [20, 55, 120, 240, 480, 900, 1600, 2900, 7000, 16000, 34000], fmt: (v) => v + ' fish' },
  { id: 'lamp', name: 'Brighter lantern', icon: 'lamp', col: C.sun, vals: [70, 95, 125, 160, 200, 245, 290, 340], cost: [90, 240, 520, 1100, 2200, 6500, 15000], fmt: (v) => Math.round(v / M) + ' m glow' },
  { id: 'lure', name: 'Glow lure', icon: 'lure', col: C.mint, vals: [0, 22, 38, 56, 78, 100, 125], cost: [160, 450, 1100, 2500, 7000, 18000], fmt: (v) => (v ? Math.round(v / M * 10) / 10 + ' m pull' : 'none') },
  { id: 'guard', name: 'Rubber-coated line', icon: 'guard', col: C.blue, vals: [0, 1, 2, 3, 5], cost: [400, 1500, 5000, 16000], fmt: (v) => (v ? v + (v > 1 ? ' zaps' : ' zap') + ' blocked' : 'none') },
  { id: 'luck', name: 'Lucky charm', icon: 'luck', col: C.sun, vals: [1, 1.6, 2.3, 3, 4, 5], cost: [700, 2400, 8000, 22000, 55000], fmt: (v) => (v > 1 ? '×' + v + ' super rares' : 'normal luck') }
];
const BOATS = [
  { name: 'Coral Skiff', cap: 820, hull: '#FF795F', cabin: '#2459F5' },
  { name: 'Deep Trawler', cap: 1240, hull: '#FFCA42', cabin: '#101D3D' },
  { name: 'Abyss Cutter', cap: 1720, hull: '#38D9C5', cabin: '#6C59D9' }
];
function boatCap() { return BOATS[lv('boat')].cap; }
function lineLen() { return Math.min(stat('line'), boatCap()); }
const UP = {}; UPG.forEach((u) => { UP[u.id] = u; });
const ICONS = {
  line: '<path d="M6 3v10a6 6 0 0 0 12 0" stroke="#38D9C5"/><path d="M18 13l-2-2M18 13l2-2" stroke="#38D9C5"/>',
  reel: '<circle cx="12" cy="12" r="7" stroke="#FFCA42"/><circle cx="12" cy="12" r="2" stroke="#FFCA42"/><path d="M12 5v-2M19 12h2" stroke="#FFCA42"/>',
  bucket: '<path d="M5 8h14l-2 12H7z" stroke="#FF795F"/><path d="M7 8a5 5 0 0 1 10 0" stroke="#FF795F"/>',
  lamp: '<path d="M9 4h6M8 7h8l-1 9H9z" stroke="#FFCA42"/><path d="M12 10v3" stroke="#FFCA42"/><path d="M10 19h4" stroke="#FFCA42"/>',
  lure: '<circle cx="12" cy="9" r="3" stroke="#38D9C5"/><path d="M12 12v4a3 3 0 0 1-6 0" stroke="#38D9C5"/><path d="M5 5l2 2M19 5l-2 2M12 2v2" stroke="#38D9C5"/>',
  boat: '<path d="M3 14h18l-3 5H6z" stroke="#FF795F"/><path d="M8 14V8h6v6M11 8V4" stroke="#FF795F"/>',
  guard: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" stroke="#5B8CFF"/><path d="M13 7l-3 5h4l-3 5" stroke="#FFCA42"/>',
  luck: '<path d="M12 12c-3-5-8-3-6 1 2 3 6-1 6-1zM12 12c5-3 3-8-1-6-3 2 1 6 1 6zM12 12c3 5 8 3 6-1-2-3-6 1-6 1zM12 12c-5 3-3 8 1 6 3-2-1-6-1-6z" stroke="#FFCA42"/>'
};
function lv(id) { return save.lv[id] || 0; }
function stat(id) { const u = UP[id]; return u.vals[Math.min(lv(id), u.vals.length - 1)]; }

/* ---------- save ---------- */
let save;
function freshSave() { return { coins: 0, lv: { boat: 0, line: 0, reel: 0, bucket: 0, lamp: 0, lure: 0, guard: 0, luck: 0 }, log: {}, zone: 0, best: 0, deepest: 0, dives: 0, mute: false, seenHelp: false }; }
function loadSave() {
  const d = BN.load(SAVE_KEY, null);
  save = Object.assign(freshSave(), d && typeof d === 'object' ? d : {});
  save.lv = Object.assign(freshSave().lv, save.lv || {});
  save.log = save.log || {};
}
function persist() { if (!AUTOPLAY && !COVER) BN.save(SAVE_KEY, save); }

/* ---------- audio ---------- */
const sfx = {
  on() { return !save.mute && !BN.muted && !BN.paused; },
  t(f, d, type, v, s) { if (this.on()) BN.audio.tone(f, d, type, v, s); },
  catch(val) { const f = 520 + Math.min(600, Math.log2(val + 1) * 70); this.t(f, 0.09, 'triangle', 0.35, f * 1.6); setTimeout(() => this.t(f * 1.5, 0.12, 'sine', 0.25), 60); },
  trophy() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.t(f, 0.18, 'triangle', 0.3), i * 80)); },
  zap() { if (this.on()) BN.audio.noise(0.22, 0.3); this.t(180, 0.3, 'sawtooth', 0.25, 60); },
  cast() { this.t(700, 0.25, 'sine', 0.25, 160); if (this.on()) BN.audio.noise(0.15, 0.12); },
  reel() { this.t(330, 0.12, 'square', 0.12, 520); },
  splash() { if (this.on()) BN.audio.noise(0.3, 0.2); },
  coin() { this.t(988, 0.07, 'square', 0.15); setTimeout(() => this.t(1318, 0.12, 'square', 0.15), 70); },
  buy() { [392, 523, 659].forEach((f, i) => setTimeout(() => this.t(f, 0.1, 'triangle', 0.3), i * 55)); },
  zone() { [330, 440, 554, 660].forEach((f, i) => setTimeout(() => this.t(f, 0.22, 'sine', 0.28), i * 110)); },
  no() { this.t(160, 0.15, 'square', 0.15); }
};

/* ---------- canvas ---------- */
const cv = $('cv');
const ctx = cv.getContext('2d');
const dark = document.createElement('canvas');
const dctx = dark.getContext('2d');
let vw = 0, vh = 0, dpr = 1, S = 1, colX = 0, viewH = 0, viewL = 0, viewR = W;
function fit() {
  vw = window.innerWidth; vh = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.floor(vw * dpr); cv.height = Math.floor(vh * dpr);
  dark.width = Math.max(1, Math.floor(vw * dpr / 2)); dark.height = Math.max(1, Math.floor(vh * dpr / 2));
  S = vw / W;
  if (vh / S < 600 && !AUTOPLAY) S = vh / 600;
  colX = (vw - W * S) / 2;
  viewH = vh / S; viewL = -colX / S; viewR = W + colX / S;
}

/* ---------- state ---------- */
const st = {
  phase: 'hub',       // hub | cast | dive | reel | land
  t: 0,
  camY: 0,
  hook: { x: W / 2, y: 0, vx: 0, stun: 0, inv: 0, swing: 0 },
  fish: [], jellies: [], caught: [], pops: [], bubbles: [], lost: [],
  maxM: 40, deepM: 0, reason: '', newZone: -1,
  target: null, keyDir: 0
};
let rnd = Math.random;
function rand(a, b) { return a + rnd() * (b - a); }

function spawnWorld(maxM) {
  st.fish = []; st.jellies = [];
  const luck = stat('luck');
  let y = 4 * M;
  const end = (maxM + 6) * M;
  while (y < end) {
    const m = y / M;
    const n = rnd() < 0.45 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const pool = SPECIES.filter((s) => m >= s.d[0] && m <= s.d[1]);
      const wt = (s) => s.w * (s.rare ? luck : 1);
      let tot = 0; pool.forEach((s) => { tot += wt(s); });
      let r = rnd() * tot, sp = pool[0];
      for (const s of pool) { r -= wt(s); if (r <= 0) { sp = s; break; } }
      if (!sp) continue;
      const dir = rnd() < 0.5 ? -1 : 1;
      st.fish.push({ sp, x: rand(24, W - 24), y: y + rand(-14, 14), dir, spd: rand(18, 42) * (sp.trophy ? 1.5 : sp.rare ? 1.8 : 1) * (sp.shape === 'puffer' || sp.shape === 'nautilus' ? 0.5 : 1), ph: rnd() * 6.28, flee: 0 });
    }
    // jellies get a little more common with depth, but stay rare
    if (m > 60) {
      const jc = Math.min(0.15, 0.035 + m / 9000);
      if (rnd() < jc) {
        const z = zoneAt(m);
        st.jellies.push({ x: rand(30, W - 30), y: y + rand(-10, 10), r: rand(11, 16) + z * 1.2, ph: rnd() * 6.28, col: ZONES[z].jelly, vx: rand(-12, 12) });
      }
    }
    y += rand(34, 58) * (m < 30 ? 1.25 : 1);
  }
}

function startDive() {
  if (st.phase !== 'hub') return;
  st.maxM = lineLen(); st.shield = stat('guard');
  spawnWorld(st.maxM);
  st.caught = []; st.pops = []; st.lost = []; st.seen = {}; st.fullNote = false;
  st.deepM = 0; st.reason = ''; st.newZone = -1;
  st.hook.x = W / 2 + 30; st.hook.y = -40; st.hook.vx = 0; st.hook.stun = 0; st.hook.inv = 0;
  st.target = null;
  st.phase = 'cast'; st.t = 0;
  $('hub').hidden = true;
  $('reelBtn').hidden = false; $('reelBtn').classList.remove('up');
  $('reelBtn').querySelector('span').textContent = 'Reel in';
  sfx.cast();
  BN.gameplayStart();
  if (!AUTOPLAY && save.dives < 2) { $('steerHint').hidden = false; $('steerHint').textContent = BN.touch ? 'Drag left and right to steer the hook' : 'Move the mouse or use ← → to steer'; }
  hud();
}

function startReel(reason) {
  if (st.phase !== 'dive') return;
  st.phase = 'reel'; st.reason = reason;
  $('reelBtn').classList.add('up');
  $('reelBtn').querySelector('span').textContent = 'Reeling in…';
  if (reason === 'line') banner('Line fully out', 'Reeling in', true);
  sfx.reel();
}

function land() {
  st.phase = 'land';
  $('reelBtn').hidden = true; $('steerHint').hidden = true;
  BN.gameplayStop();
  sfx.splash();
  // tally
  const groups = {};
  let total = 0;
  const newOnes = [];
  st.caught.forEach((c) => {
    const s = c.sp; total += s.v;
    if (!groups[s.id]) groups[s.id] = { sp: s, n: 0 };
    groups[s.id].n++;
  });
  Object.keys(groups).forEach((id) => { if (!save.log[id]) newOnes.push(id); save.log[id] = (save.log[id] || 0) + groups[id].n; });
  save.coins += total;
  save.dives++;
  const prevBest = save.best;
  save.best = Math.max(save.best, total);
  save.deepest = Math.max(save.deepest, Math.round(st.deepM));
  persist();
  if (total > 0) BN.score(total, 'Best haul', true);
  // result window
  const list = $('resList'); list.innerHTML = '';
  const arr = Object.values(groups).sort((a, b) => b.sp.v * b.n - a.sp.v * a.n);
  if (!arr.length) list.innerHTML = '<li class="empty">Nothing on the hook this time. Steer into the fish to catch them.</li>';
  arr.forEach((g) => {
    const li = document.createElement('li');
    const c = document.createElement('canvas'); c.width = 96; c.height = 60; drawIcon(c, g.sp, true);
    const d = document.createElement('div');
    d.innerHTML = '<span></span><small></small>';
    d.firstChild.textContent = g.sp.name;
    if (newOnes.includes(g.sp.id)) { const n = document.createElement('span'); n.className = 'new'; n.textContent = 'NEW'; d.firstChild.appendChild(n); }
    d.lastChild.textContent = g.n + ' × ' + g.sp.v + (g.sp.trophy ? ' · Trophy' : g.sp.rare ? ' · Super rare' : '');
    const b = document.createElement('b'); b.textContent = '+' + g.sp.v * g.n;
    li.append(c, d, b); list.appendChild(li);
  });
  $('resTitle').textContent = total > prevBest && total > 0 && save.dives > 1 ? 'New best haul' : (arr.length ? 'Haul landed' : 'Empty hook');
  $('resSub').textContent = 'Reached ' + Math.round(st.deepM) + ' m · ' + st.caught.length + ' fish' + (st.lost.length ? ' · ' + st.lost.length + ' lost to jellies' : '');
  $('resTotal').textContent = total;
  setTimeout(() => { if (st.phase === 'land') { show($('resOv'), $('resMain')); if (total) sfx.coin(); } }, AUTOPLAY ? 0 : 450);
}

function toHub() {
  hide($('resOv'));
  st.phase = 'hub'; st.caught = []; st.lost = [];
  st.hook.x = W / 2 + 30; st.hook.y = -40;
  $('hub').hidden = false;
  renderHub();
  hud();
  BN.focus($('diveBtn'));
}

/* ---------- UI ---------- */
let bannerT = 0;
function banner(top, big, warn) {
  if (AUTOPLAY) return;
  const b = $('banner');
  b.innerHTML = '<small></small><b></b>';
  b.firstChild.textContent = top; b.lastChild.textContent = big;
  b.classList.toggle('warn', !!warn);
  b.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), 1800);
}
function hud() {
  const m = st.phase === 'hub' || st.phase === 'land' ? 0 : Math.max(0, Math.round(st.hook.y / M));
  $('hDepth').textContent = m;
  $('hMax').textContent = '/ ' + (st.phase === 'hub' ? lineLen() : st.maxM) + ' m';
  const cap = stat('bucket');
  $('hCatch').textContent = st.caught.length + '/' + cap;
  $('hCatchPill').classList.toggle('full', st.caught.length >= cap);
  $('hCoins').textContent = save.coins.toLocaleString('en-US');
}
function renderHub() {
  $('diveSub').textContent = BOATS[lv('boat')].name + ' · line reaches ' + lineLen() + ' m · bucket holds ' + stat('bucket');
  const ul = $('upList'); ul.innerHTML = '';
  UPG.forEach((u) => {
    const l = lv(u.id), max = l >= u.vals.length - 1;
    const needBoat = u.id === 'line' && !max && u.vals[l + 1] > boatCap();
    const row = document.createElement('div'); row.className = 'up';
    const cost = max ? 0 : u.cost[l];
    row.innerHTML = '<div class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[u.icon] + '</svg></div>' +
      '<div><h3></h3><p></p><div class="pips">' + u.vals.map((_, i) => '<i class="' + (i <= l ? 'on' : '') + '"></i>').join('') + '</div></div>';
    row.querySelector('h3').textContent = u.name;
    row.querySelector('p').innerHTML = max ? '<b>' + u.fmt(u.vals[l]) + '</b> · max' : u.fmt(u.vals[l]) + ' → <b>' + u.fmt(u.vals[l + 1]) + '</b>' + (u.note ? ' · ' + u.note(u.vals[l + 1]) : '');
    if (needBoat) row.querySelector('p').innerHTML = u.fmt(u.vals[l]) + ' · <b>needs a bigger boat</b>';
    const b = document.createElement('button'); b.className = 'buy' + (max ? ' max' : '');
    if (max) { b.textContent = 'MAX'; b.disabled = true; b.setAttribute('aria-label', u.name + ' is maxed'); }
    else if (needBoat) { b.className = 'buy max'; b.textContent = 'BOAT'; b.disabled = true; b.setAttribute('aria-label', 'Buy a bigger boat first'); }
    else {
      b.innerHTML = '<i class="coin" aria-hidden="true"></i><span></span>';
      b.lastChild.textContent = cost.toLocaleString('en-US');
      b.disabled = save.coins < cost;
      b.setAttribute('aria-label', 'Buy ' + u.name + ' for ' + cost + ' coins');
      b.onclick = () => buy(u.id);
    }
    row.appendChild(b); ul.appendChild(row);
  });
  // fish log by zone
  const ll = $('logList'); ll.innerHTML = '';
  let known = 0;
  ZONES.forEach((z, zi) => {
    const open = save.zone >= zi;
    const box = document.createElement('div'); box.className = 'zone' + (open ? '' : ' locked');
    const sp = SPECIES.filter((s) => s.z === zi);
    const got = sp.filter((s) => save.log[s.id]).length; known += got;
    box.innerHTML = '<h3><b></b><span></span></h3><p class="zl"></p><div class="fishes"></div>';
    box.querySelector('b').textContent = (zi + 1) + '. ' + z.name;
    box.querySelector('h3 span').textContent = open ? got + '/' + sp.length : 'from ' + z.from + ' m';
    box.querySelector('.zl').textContent = open ? z.note : (z.boat && lv('boat') < z.boat ? 'Undiscovered. You need the ' + BOATS[z.boat].name + ' to sail here.' : 'Undiscovered. Upgrade your line to reach ' + z.from + ' m.');
    const grid = box.querySelector('.fishes');
    sp.forEach((s) => {
      const n = save.log[s.id] || 0;
      const fc = document.createElement('div'); fc.className = 'fc' + (n ? '' : ' unk') + (s.trophy ? ' trophy' : '') + (s.rare ? ' rare' : '');
      const c = document.createElement('canvas'); c.width = 88; c.height = 56; drawIcon(c, s, !!n);
      const name = document.createElement('span'); name.textContent = n ? s.name : '???';
      const em = document.createElement('em'); em.textContent = n ? s.v + '¢' : (s.trophy ? 'Trophy' : s.rare ? 'Super rare' : '');
      fc.title = n ? s.name + ': worth ' + s.v + ', caught ' + n : 'Not caught yet';
      fc.append(c, name, em); grid.appendChild(fc);
    });
    ll.appendChild(box);
  });
  $('logCount').textContent = known + '/' + SPECIES.length;
}
function buy(id) {
  const u = UP[id], l = lv(id);
  if (l >= u.vals.length - 1) return;
  if (id === 'line' && u.vals[l + 1] > boatCap()) { sfx.no(); return; }
  if (save.coins < u.cost[l]) { sfx.no(); return; }
  save.coins -= u.cost[l]; save.lv[id] = l + 1;
  persist(); sfx.buy(); renderHub(); hud();
  if (id === 'line') { const z = zoneAt(lineLen()); if (z > save.zone) banner('Your line now reaches', ZONES[z].name); }
  if (id === 'boat') banner('New boat', BOATS[lv('boat')].name + ' · new seas open');
}
function setTab(t) {
  $('tabUp').setAttribute('aria-selected', t === 'up'); $('tabLog').setAttribute('aria-selected', t === 'log');
  $('upList').hidden = t !== 'up'; $('logList').hidden = t !== 'log';
}
function show(ov, f) { ov.hidden = false; BN.focus(f); }
function hide(ov) { ov.hidden = true; BN.focus(cv); }
function anyOverlay() { return !$('resOv').hidden || !$('helpOv').hidden; }

/* ---------- drawing creatures ---------- */
function drawCreature(g, s, x, y, dir, t, scale, glowOnly) {
  const z = s.s * (scale || 1);
  g.save(); g.translate(x, y); g.scale(dir, 1);
  const wig = Math.sin(t * 9) * 0.18;
  if (glowOnly) {
    // bioluminescent marks that stay visible in the dark
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = s.glow; g.globalAlpha = 0.85;
    if (s.shape === 'angler') { g.beginPath(); g.arc(z * 1.15, -z * 0.95, z * 0.22, 0, 7); g.fill(); }
    else if (s.shape === 'eel') { for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(z * 1 - i * z * 0.55, Math.sin(t * 5 + i) * z * 0.18, z * 0.08, 0, 7); g.fill(); } }
    else if (s.shape === 'squid') { g.beginPath(); g.arc(0, -z * 0.35, z * 0.16, 0, 7); g.arc(z * 0.3, -z * 0.1, z * 0.1, 0, 7); g.fill(); }
    else if (s.shape === 'ray') { g.beginPath(); g.arc(-z * 0.5, 0, z * 0.09, 0, 7); g.arc(z * 0.5, 0, z * 0.09, 0, 7); g.arc(0, -z * 0.3, z * 0.09, 0, 7); g.fill(); }
    else { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(z * 0.6 - i * z * 0.42, z * 0.3, z * 0.07, 0, 7); g.fill(); } g.beginPath(); g.arc(z * 0.75, -z * 0.15, z * 0.1, 0, 7); g.fill(); }
    g.restore(); return;
  }
  g.lineJoin = 'round';
  if (s.trophy) { g.shadowColor = C.sun; g.shadowBlur = 14; }
  if (s.rare) {
    g.shadowColor = s.glow || '#fff'; g.shadowBlur = 18;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const a = t * 1.7 + i * 1.57, rr = z * 1.5; const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.6, k2 = z * 0.18 * (0.6 + 0.4 * Math.sin(t * 6 + i)); g.fillStyle = i % 2 ? '#FFE08A' : '#FFFFFF'; g.beginPath(); g.moveTo(px, py - k2 * 2); g.lineTo(px + k2 * 0.5, py); g.lineTo(px, py + k2 * 2); g.lineTo(px - k2 * 0.5, py); g.fill(); }
    g.restore();
  }
  const eye = (ex, ey, r) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, r, 0, 7); g.fill(); g.fillStyle = '#0b1020'; g.beginPath(); g.arc(ex + r * 0.25, ey, r * 0.55, 0, 7); g.fill(); };
  if (s.shape === 'fish' || s.shape === 'angler') {
    const len = z * (s.long ? 1.5 : 1.2), h = z * (s.tall ? 0.95 : 0.6) * (s.shape === 'angler' ? 1.15 : 1);
    // tail
    g.fillStyle = s.fin;
    g.beginPath(); g.moveTo(-len * 0.8, 0); g.lineTo(-len * 1.35, -h * 0.75 + wig * z); g.lineTo(-len * 1.2, 0); g.lineTo(-len * 1.35, h * 0.75 + wig * z); g.closePath(); g.fill();
    // dorsal fin
    g.beginPath(); g.moveTo(-len * 0.3, -h * 0.8); g.quadraticCurveTo(0, -h * 1.45, len * 0.25, -h * 0.85); g.closePath(); g.fill();
    // body
    g.fillStyle = s.col;
    g.beginPath(); g.ellipse(0, 0, len, h, 0, 0, 7); g.fill();
    g.shadowBlur = 0;
    if (s.stripes) { g.save(); g.beginPath(); g.ellipse(0, 0, len, h, 0, 0, 7); g.clip(); g.fillStyle = s.stripes; for (let i = -1; i <= 1; i++) g.fillRect(i * len * 0.42 - z * 0.08, -h, z * 0.16, h * 2); g.restore(); }
    // belly
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(len * 0.05, h * 0.35, len * 0.7, h * 0.35, 0, 0, 7); g.fill();
    // pectoral fin
    g.fillStyle = s.fin; g.beginPath(); g.ellipse(len * 0.1, h * 0.2, z * 0.28, z * 0.12, 0.6 + wig, 0, 7); g.fill();
    if (s.shape === 'angler') {
      g.strokeStyle = s.fin; g.lineWidth = Math.max(1.2, z * 0.07);
      g.beginPath(); g.moveTo(len * 0.3, -h * 0.85); g.quadraticCurveTo(len * 0.9, -h * 1.9, z * 1.15, -z * 0.95); g.stroke();
      g.fillStyle = s.glow; g.beginPath(); g.arc(z * 1.15, -z * 0.95, z * 0.2, 0, 7); g.fill();
      // jaw
      g.fillStyle = '#0b0820'; g.beginPath(); g.moveTo(len * 0.95, -h * 0.05); g.lineTo(len * 0.45, h * 0.25); g.lineTo(len * 0.9, h * 0.45); g.fill();
      g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(len * (0.55 + i * 0.13), h * 0.2); g.lineTo(len * (0.6 + i * 0.13), h * 0.38); g.lineTo(len * (0.65 + i * 0.13), h * 0.22); g.fill(); }
    }
    if (s.teeth) { g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(len * (0.7 + i * 0.1), h * 0.1); g.lineTo(len * (0.74 + i * 0.1), h * 0.55); g.lineTo(len * (0.78 + i * 0.1), h * 0.1); g.fill(); } }
    eye(len * 0.55, -h * 0.2, Math.max(1.6, z * 0.16));
    if (s.trophy) { // crown
      g.fillStyle = C.sun; const cx = len * 0.15, cy = -h * 1.05, cw = z * 0.5;
      g.beginPath(); g.moveTo(cx - cw / 2, cy); g.lineTo(cx - cw / 2, cy - cw * 0.5); g.lineTo(cx - cw / 4, cy - cw * 0.25); g.lineTo(cx, cy - cw * 0.6); g.lineTo(cx + cw / 4, cy - cw * 0.25); g.lineTo(cx + cw / 2, cy - cw * 0.5); g.lineTo(cx + cw / 2, cy); g.fill();
    }
  } else if (s.shape === 'eel') {
    const len = z * 2.4;
    g.strokeStyle = s.col; g.lineCap = 'round'; g.lineWidth = z * 0.5;
    g.beginPath();
    for (let i = 0; i <= 12; i++) { const px = len * 0.5 - i / 12 * len; const py = Math.sin(t * 6 + i * 0.7) * z * 0.25 * (i / 12); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke(); g.shadowBlur = 0;
    g.strokeStyle = s.fin; g.lineWidth = Math.max(1, z * 0.1);
    g.beginPath();
    for (let i = 1; i <= 12; i++) { const px = len * 0.5 - i / 12 * len; const py = Math.sin(t * 6 + i * 0.7) * z * 0.25 * (i / 12) - z * 0.28; i > 1 ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    eye(len * 0.42, -z * 0.06, Math.max(1.4, z * 0.13));
    if (s.trophy) { g.fillStyle = C.sun; g.beginPath(); g.moveTo(len * 0.3, -z * 0.3); g.lineTo(len * 0.33, -z * 0.6); g.lineTo(len * 0.38, -z * 0.4); g.lineTo(len * 0.42, -z * 0.65); g.lineTo(len * 0.46, -z * 0.3); g.fill(); }
  } else if (s.shape === 'squid') {
    g.rotate(Math.PI / 2 * -0.0);
    g.fillStyle = s.fin; // tentacles behind (to the left)
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-z * 0.3, (i - 2) * z * 0.12); g.quadraticCurveTo(-z * 1.0, (i - 2) * z * 0.25 + Math.sin(t * 7 + i) * z * 0.2, -z * 1.4, (i - 2) * z * 0.3 + Math.sin(t * 7 + i) * z * 0.3); g.lineWidth = z * 0.12; g.strokeStyle = s.fin; g.stroke(); }
    g.fillStyle = s.col;
    g.beginPath(); g.moveTo(z * 1.1, 0); g.quadraticCurveTo(z * 0.6, -z * 0.6, -z * 0.35, -z * 0.4); g.lineTo(-z * 0.35, z * 0.4); g.quadraticCurveTo(z * 0.6, z * 0.6, z * 1.1, 0); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = s.fin; g.beginPath(); g.moveTo(z * 1.1, 0); g.lineTo(z * 0.75, -z * 0.45); g.lineTo(z * 0.75, z * 0.45); g.fill();
    eye(-z * 0.05, -z * 0.12, Math.max(1.6, z * 0.16));
  } else if (s.shape === 'ray') {
    const fl = Math.sin(t * 4) * 0.25;
    g.fillStyle = s.col;
    g.beginPath(); g.moveTo(z * 0.9, 0); g.quadraticCurveTo(z * 0.1, -z * (1.1 + fl), -z * 0.5, -z * 0.15); g.lineTo(-z * 0.5, z * 0.15); g.quadraticCurveTo(z * 0.1, z * (1.1 - fl), z * 0.9, 0); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = s.col; g.lineWidth = Math.max(1, z * 0.08); g.beginPath(); g.moveTo(-z * 0.5, 0); g.quadraticCurveTo(-z * 1.2, Math.sin(t * 3) * z * 0.2, -z * 1.7, 0); g.stroke();
    g.strokeStyle = s.fin; g.lineWidth = Math.max(1, z * 0.07);
    g.beginPath(); g.moveTo(z * 0.6, 0); g.quadraticCurveTo(z * 0.1, -z * (0.75 + fl * 0.7), -z * 0.35, -z * 0.1); g.moveTo(z * 0.6, 0); g.quadraticCurveTo(z * 0.1, z * (0.75 - fl * 0.7), -z * 0.35, z * 0.1); g.stroke();
    eye(z * 0.55, -z * 0.15, Math.max(1.4, z * 0.1));
  } else if (s.shape === 'puffer') {
    const r = z * (0.8 + Math.sin(t * 2) * 0.05);
    g.fillStyle = s.fin; g.beginPath(); g.moveTo(-r * 0.9, 0); g.lineTo(-r * 1.5, -r * 0.45 + wig * z); g.lineTo(-r * 1.5, r * 0.45 + wig * z); g.fill();
    g.strokeStyle = s.fin; g.lineWidth = Math.max(1, z * 0.09);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * r * 1.28, Math.sin(a) * r * 1.28); g.stroke(); }
    g.fillStyle = s.col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(0, r * 0.4, r * 0.7, r * 0.4, 0, 0, 7); g.fill();
    eye(r * 0.45, -r * 0.25, Math.max(1.6, z * 0.2));
  } else if (s.shape === 'nautilus') {
    g.fillStyle = s.fin;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(z * 0.75 + Math.sin(t * 5 + i) * 1.5, (i - 2.5) * z * 0.12, z * 0.35, z * 0.06, 0, 0, 7); g.fill(); }
    g.fillStyle = s.col; g.beginPath(); g.arc(0, 0, z * 0.85, 0, 7); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = s.fin; g.lineWidth = Math.max(1, z * 0.1);
    g.beginPath(); for (let a = 0; a < 12; a += 0.2) { const rr = z * 0.08 * a * 0.62; const px = Math.cos(-a) * rr, py = Math.sin(-a) * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
    eye(z * 0.62, -z * 0.15, Math.max(1.4, z * 0.13));
  }
  g.restore();
}
function drawJelly(g, j, t, glowOnly) {
  const pulse = Math.sin(t * 3 + j.ph);
  const r = j.r * (1 + pulse * 0.08);
  g.save(); g.translate(j.x, j.y);
  if (glowOnly) {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55;
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.6); gr.addColorStop(0, j.col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.6, 0, 7); g.fill();
    g.restore(); return;
  }
  g.strokeStyle = j.col; g.globalAlpha = 0.75; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const tx = (i - 2) * r * 0.32;
    g.beginPath(); g.moveTo(tx, 0);
    for (let k = 1; k <= 5; k++) g.lineTo(tx + Math.sin(t * 4 + i + k * 0.9 + j.ph) * 3, k * r * 0.38);
    g.stroke();
  }
  g.globalAlpha = 0.85;
  g.fillStyle = j.col;
  g.beginPath(); g.moveTo(-r, 2); g.quadraticCurveTo(-r, -r * (1.1 - pulse * 0.1), 0, -r * (1.1 - pulse * 0.1)); g.quadraticCurveTo(r, -r * (1.1 - pulse * 0.1), r, 2);
  for (let i = 4; i >= -4; i--) g.lineTo(i * r / 4, 2 + (i % 2 ? 3 : 0));
  g.fill();
  g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.55, r * 0.22, r * 0.12, -0.5, 0, 7); g.fill();
  // warning spark
  g.fillStyle = C.coral; g.beginPath(); g.arc(0, -r * 0.35, 2.2, 0, 7); g.fill();
  g.restore();
}
function drawIcon(c, s, known) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const k = c.height / 30;
  const span = s.shape === 'eel' ? 2.6 : s.shape === 'ray' ? 2.8 : s.shape === 'angler' ? 2.6 : 2.7;
  const sc = Math.min((c.width * 0.86) / (s.s * span), (c.height * 0.8) / (s.s * (s.shape === 'ray' ? 1.2 : 1.7)));
  const sp = known ? s : Object.assign({}, s, { col: '#26386d', fin: '#1d2c58', stripes: null, trophy: false, glow: '#26386d' });
  drawCreature(g, sp, c.width / 2 + (s.shape === 'fish' ? s.s * sc * 0.15 : 0), c.height / 2 + (s.shape === 'angler' ? 3 * k : 0), 1, 0.3, sc / 1, false);
}

/* ---------- scene ---------- */
const snow = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, p: Math.random() * 0.5 + 0.5 }));
function noise1(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function wallEdge(y, side) {
  const m = y / M;
  const t = Math.max(0, Math.min(1, (m - 8) / 40));
  const i = Math.floor(y / 46), f = y / 46 - i;
  const n = noise1(i * 2 + side) * (1 - f) + noise1((i + 1) * 2 + side) * f;
  return -(1 - t) * 500 + t * (4 + n * 22);
}
function waterCol(m) {
  const stops = [[0, [62, 140, 245]], [40, [36, 89, 245]], [140, [24, 50, 140]], [300, [16, 29, 61]], [550, [9, 15, 36]], [850, [4, 7, 18]], [1000, [26, 6, 18]], [1250, [14, 4, 12]], [1400, [10, 6, 30]], [1750, [4, 3, 16]]];
  for (let i = 1; i < stops.length; i++) {
    if (m <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i], f = (m - a[0]) / (b[0] - a[0]);
      return 'rgb(' + a[1].map((v, k) => Math.round(v + (b[1][k] - v) * f)).join(',') + ')';
    }
  }
  return 'rgb(4,7,18)';
}
function darkness(m) { return Math.max(0, Math.min(0.94, (m - 70) / 190 * 0.94)); }

function draw() {
  const t = st.t;
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * colX, -dpr * st.camY * S);
  const top = st.camY, bot = st.camY + viewH;
  // sky
  if (top < 0) {
    const sg = ctx.createLinearGradient(0, top, 0, 0);
    sg.addColorStop(0, '#101D3D'); sg.addColorStop(0.55, '#2459F5'); sg.addColorStop(1, '#FF9F7F');
    ctx.fillStyle = sg; ctx.fillRect(viewL, top, viewR - viewL, -top + 1);
    // sun
    const sx = W * 0.82, sy = -70;
    const sgl = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90); sgl.addColorStop(0, 'rgba(255,202,66,.9)'); sgl.addColorStop(0.25, 'rgba(255,202,66,.35)'); sgl.addColorStop(1, 'rgba(255,202,66,0)');
    ctx.fillStyle = sgl; ctx.beginPath(); ctx.arc(sx, sy, 90, 0, 7); ctx.fill();
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, 7); ctx.fill();
    // distant clouds
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    for (let i = 0; i < 4; i++) { const cx = ((i * 173 + t * 6) % (viewR - viewL + 200)) + viewL - 100; const cy = -150 - i * 28; ctx.beginPath(); ctx.ellipse(cx, cy, 46, 9, 0, 0, 7); ctx.ellipse(cx + 24, cy - 6, 26, 8, 0, 0, 7); ctx.fill(); }
  }
  // water gradient (in strips for depth colours)
  const y0 = Math.max(0, top);
  if (bot > 0) {
    const wg = ctx.createLinearGradient(0, y0, 0, bot);
    wg.addColorStop(0, waterCol(y0 / M)); wg.addColorStop(0.5, waterCol((y0 + bot) / 2 / M)); wg.addColorStop(1, waterCol(bot / M));
    ctx.fillStyle = wg; ctx.fillRect(viewL, y0, viewR - viewL, bot - y0);
    // light rays near the surface
    if (top < 60 * M) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const bx = (i / 6) * (viewR - viewL) + viewL + Math.sin(t * 0.3 + i) * 30;
        const rg = ctx.createLinearGradient(0, 0, 0, 55 * M);
        rg.addColorStop(0, 'rgba(160,210,255,.16)'); rg.addColorStop(1, 'rgba(160,210,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx + 40, 0); ctx.lineTo(bx + 160, 55 * M); ctx.lineTo(bx + 70, 55 * M); ctx.fill();
      }
      ctx.restore();
    }
    // trench walls outside the play column
    for (const side of [0, 1]) {
      ctx.beginPath();
      const step = 23;
      const ys = Math.max(0, Math.floor(top / step) * step), ye = bot + step;
      const ox = (e) => (side ? W - e : e);
      ctx.moveTo(side ? viewR : viewL, ys);
      for (let y = ys; y <= ye; y += step) ctx.lineTo(ox(wallEdge(y, side)), y);
      ctx.lineTo(side ? viewR : viewL, ye); ctx.closePath();
      const rg = ctx.createLinearGradient(0, top, 0, bot);
      rg.addColorStop(0, shade(top)); rg.addColorStop(1, shade(bot));
      ctx.fillStyle = rg; ctx.fill();
      ctx.strokeStyle = 'rgba(56,217,197,.12)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // depth ticks
    ctx.font = '700 11px system-ui,sans-serif'; ctx.textBaseline = 'middle';
    for (let m = Math.max(10, Math.ceil(top / M / 10) * 10); m * M < bot; m += 10) {
      const y = m * M, big = m % 50 === 0;
      ctx.fillStyle = big ? 'rgba(244,246,251,.5)' : 'rgba(244,246,251,.18)';
      ctx.fillRect(2, y, big ? 14 : 7, 1.5);
      if (big) ctx.fillText(m + ' m', 20, y);
    }
    // zone gates
    ZONES.forEach((z, zi) => {
      if (!zi) return; const y = z.from * M; if (y < top - 20 || y > bot + 20) return;
      ctx.setLineDash([6, 8]); ctx.strokeStyle = 'rgba(56,217,197,.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(56,217,197,.7)'; ctx.textAlign = 'right'; ctx.fillText(z.name.toUpperCase(), W - 8, y - 9); ctx.textAlign = 'left';
    });
    // line limit marker
    if (st.phase !== 'hub') {
      const y = st.maxM * M;
      if (y > top && y < bot + 10) { ctx.strokeStyle = 'rgba(255,121,95,.55)'; ctx.lineWidth = 2; ctx.setLineDash([3, 6]); ctx.beginPath(); ctx.moveTo(0, y + 18); ctx.lineTo(W, y + 18); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,121,95,.8)'; ctx.fillText('LINE END ' + st.maxM + ' m', 20, y + 30); }
    }
    // trench floor
    const fy = FLOOR * M;
    if (fy < bot) { ctx.fillStyle = '#05080f'; ctx.beginPath(); ctx.moveTo(viewL, bot + 10); for (let x = viewL; x <= viewR; x += 30) ctx.lineTo(x, fy + noise1(x) * 30); ctx.lineTo(viewR, bot + 10); ctx.fill(); }
  }
  // creatures
  for (const j of st.jellies) if (j.y > top - 40 && j.y < bot + 40) drawJelly(ctx, j, t);
  for (const f of st.fish) if (!f.gone && f.y > top - 60 && f.y < bot + 60) drawCreature(ctx, f.sp, f.x, f.y + Math.sin(t * 2 + f.ph) * 4, f.dir, t + f.ph, 1);
  for (const f of st.lost) drawCreature(ctx, f.sp, f.x, f.y, f.dir, t * 2, 1);
  // boat, line, hook
  drawBoat(t);
  drawLine();
  // caught fish dangling
  const h = st.hook;
  const n = st.caught.length;
  for (let i = Math.min(n, 6) - 1; i >= 0; i--) {
    const c = st.caught[n - 1 - i];
    const a = (i % 2 ? 1 : -1) * (0.3 + i * 0.1) + Math.sin(t * 3 + i) * 0.12;
    const d = 16 + i * 6;
    ctx.save(); ctx.translate(h.x + Math.sin(a) * d, h.y + 10 + Math.cos(a) * d * 0.6); ctx.rotate(-Math.PI / 2 + a * 0.6);
    drawCreature(ctx, c.sp, 0, 0, 1, t * 1.5 + i, Math.min(1, 14 / c.sp.s) * 0.9);
    ctx.restore();
  }
  drawHook();
  // darkness and lantern
  const camMid = (top + viewH * 0.5) / M;
  const dk = darkness(st.phase === 'hub' ? 0 : Math.max(camMid, 0));
  if (dk > 0.01) {
    const k = dark.width / vw;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, dark.width, dark.height);
    dctx.fillStyle = 'rgba(2,4,14,' + dk.toFixed(3) + ')';
    dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = 'destination-out';
    const hx = (colX + h.x * S) * k, hy = (h.y - top) * S * k, R = stat('lamp') * S * k * (1 + Math.sin(t * 7) * 0.02) * (h.stun > 0 ? 0.7 : 1);
    const lg = dctx.createRadialGradient(hx, hy, R * 0.15, hx, hy, R);
    lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(0.6, 'rgba(0,0,0,.85)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = lg; dctx.beginPath(); dctx.arc(hx, hy, R, 0, 7); dctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(dark, 0, 0, cv.width, cv.height);
    // glowing marks show through
    ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * colX, -dpr * st.camY * S);
    ctx.globalAlpha = Math.min(1, dk * 1.2);
    for (const j of st.jellies) if (j.y > top - 40 && j.y < bot + 40) drawJelly(ctx, j, t, true);
    for (const f of st.fish) if (!f.gone && f.sp.glow && f.y > top - 60 && f.y < bot + 60) drawCreature(ctx, f.sp, f.x, f.y + Math.sin(t * 2 + f.ph) * 4, f.dir, t + f.ph, 1, true);
    ctx.globalAlpha = 1;
    // lantern glow on hook
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, 26); gg.addColorStop(0, 'rgba(255,202,66,.55)'); gg.addColorStop(1, 'rgba(255,202,66,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(h.x, h.y, 26, 0, 7); ctx.fill(); ctx.restore();
  }
  // lure ring
  const lr = stat('lure');
  if (lr && (st.phase === 'dive' || st.phase === 'reel')) {
    ctx.strokeStyle = 'rgba(56,217,197,' + (0.18 + Math.sin(t * 4) * 0.08) + ')'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(h.x, h.y, lr + 14, 0, 7); ctx.stroke();
  }
  // marine snow
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (bot > 0) {
    ctx.fillStyle = 'rgba(220,235,255,.35)';
    for (const p of snow) {
      const y = ((p.y * vh - st.camY * S * p.p * 0.6) % vh + vh) % vh;
      if (y < (0 - st.camY) * S) continue;
      ctx.beginPath(); ctx.arc(p.x * vw + Math.sin(t * 0.5 + p.y * 10) * 6, y, p.r, 0, 7); ctx.fill();
    }
  }
  // popups
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * colX, -dpr * st.camY * S);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of st.pops) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / 1.1);
    ctx.font = '900 ' + (p.big ? 20 : 15) + 'px system-ui,sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,21,48,.8)'; ctx.strokeText(p.txt, p.x, p.y - p.t * 30);
    ctx.fillStyle = p.col; ctx.fillText(p.txt, p.x, p.y - p.t * 30);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
  // sting flash
  if (h.stun > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(255,121,95,' + (h.stun * 0.35) + ')'; ctx.fillRect(0, 0, cv.width, cv.height); }
}
function shade(y) {
  const m = Math.max(0, y / M);
  const f = Math.min(1, m / 600);
  const a = [16, 40, 96], b = [3, 5, 12];
  return 'rgb(' + a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',') + ')';
}
const BOAT_X = W / 2 - 40;
function rodTip() { return { x: BOAT_X + 70, y: -58 + Math.sin(st.t * 1.6) * 2 }; }
function drawBoat(t) {
  if (st.camY > 60) return;
  const bob = Math.sin(t * 1.6) * 2, tilt = Math.sin(t * 1.3) * 0.03;
  // waves behind
  ctx.fillStyle = 'rgba(62,140,245,.55)';
  ctx.beginPath(); ctx.moveTo(viewL, 6);
  for (let x = viewL; x <= viewR + 20; x += 20) ctx.lineTo(x, Math.sin(x * 0.04 + t * 1.8) * 3 - 1);
  ctx.lineTo(viewR, 6); ctx.fill();
  ctx.save(); ctx.translate(BOAT_X, bob); ctx.rotate(tilt);
  const bt = save ? Math.min(2, lv('boat')) : 0, B = BOATS[bt];
  if (bt) { ctx.scale(1 + bt * 0.12, 1 + bt * 0.12); }
  if (bt >= 1) { // winch crane at the stern
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-56, -16); ctx.lineTo(-56, -78); ctx.lineTo(-30, -78); ctx.stroke();
    ctx.fillStyle = B.hull; ctx.beginPath(); ctx.arc(-56, -26, 6, 0, 7); ctx.fill();
  }
  if (bt >= 2) { // radar dish and flag
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(-12, -62, 9, 4, -0.3, 0, 7); ctx.fill();
    ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(-27, -86); ctx.lineTo(-12, -81); ctx.lineTo(-27, -76); ctx.fill();
  }
  // hull
  ctx.fillStyle = B.hull;
  ctx.beginPath(); ctx.moveTo(-62, -16); ctx.lineTo(66, -16); ctx.quadraticCurveTo(58, 8, 36, 10); ctx.lineTo(-46, 10); ctx.quadraticCurveTo(-60, 4, -62, -16); ctx.fill();
  ctx.fillStyle = C.ink; ctx.fillRect(-60, -18, 126, 5);
  ctx.fillStyle = '#d95a44'; ctx.fillRect(-50, -4, 92, 3);
  // cabin
  ctx.fillStyle = B.cabin; ctx.fillRect(-46, -44, 46, 28);
  ctx.fillStyle = C.mid; ctx.fillRect(-46, -48, 50, 6);
  ctx.fillStyle = C.mint; ctx.fillRect(-38, -38, 12, 10); ctx.fillRect(-20, -38, 12, 10);
  // lamp on mast
  ctx.fillStyle = C.ink; ctx.fillRect(-30, -66, 3, 20);
  ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(-28.5, -68, 4, 0, 7); ctx.fill();
  // angler (simple figure)
  ctx.fillStyle = C.mid; ctx.fillRect(22, -34, 10, 18);
  ctx.beginPath(); ctx.arc(27, -40, 6, 0, 7); ctx.fill();
  ctx.fillStyle = C.sun; ctx.beginPath(); ctx.ellipse(27, -45, 9, 3, 0, 0, 7); ctx.fill(); ctx.fillRect(22, -50, 10, 5);
  // rod
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(30, -26); ctx.lineTo(70, -58); ctx.stroke();
  ctx.restore();
  // front wave
  ctx.fillStyle = 'rgba(120,190,255,.45)';
  ctx.beginPath(); ctx.moveTo(viewL, 14);
  for (let x = viewL; x <= viewR + 20; x += 16) ctx.lineTo(x, Math.sin(x * 0.05 - t * 2.2) * 2.5 + 3);
  ctx.lineTo(viewR, 14); ctx.fill();
}
function drawLine() {
  const tip = rodTip(), h = st.hook;
  ctx.strokeStyle = 'rgba(244,246,251,.75)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  const midY = (tip.y + h.y) / 2;
  ctx.quadraticCurveTo((tip.x + h.x) / 2 + h.vx * 0.15, midY, h.x, h.y - 8);
  ctx.stroke();
}
function drawHook() {
  const h = st.hook, t = st.t;
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(Math.max(-0.5, Math.min(0.5, -h.vx * 0.003)));
  if (h.inv > 0 && Math.floor(t * 14) % 2) ctx.globalAlpha = 0.45;
  // lantern bead
  ctx.fillStyle = C.sun; ctx.shadowColor = C.sun; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(0, -10, 4.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  // hook
  ctx.strokeStyle = '#E6ECFA'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.arc(-5, 6, 5, 0, Math.PI, false); ctx.lineTo(-10, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-7, 4); ctx.stroke();
  ctx.restore();
}


/* ---------- cover art (?cover=1) ---------- */
function drawCover() {
  const w = vw, h = vh;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = h * 0.2;
  let g = ctx.createLinearGradient(0, 0, 0, sky);
  g.addColorStop(0, '#101D3D'); g.addColorStop(0.6, '#2459F5'); g.addColorStop(1, '#FF9F7F');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, sky);
  g = ctx.createLinearGradient(0, sky, 0, h);
  g.addColorStop(0, '#3E8CF5'); g.addColorStop(0.25, '#2459F5'); g.addColorStop(0.55, '#14275e'); g.addColorStop(0.8, '#0b1430'); g.addColorStop(1, '#050915');
  ctx.fillStyle = g; ctx.fillRect(0, sky, w, h - sky);
  // sun
  const sx = w * 0.9, sy = sky * 0.55;
  const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 110); sg.addColorStop(0, 'rgba(255,202,66,.9)'); sg.addColorStop(0.3, 'rgba(255,202,66,.3)'); sg.addColorStop(1, 'rgba(255,202,66,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 110, 0, 7); ctx.fill();
  ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.fill();
  // light rays
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) { const bx = w * 0.42 + i * w * 0.09; const rg = ctx.createLinearGradient(0, sky, 0, h * 0.7); rg.addColorStop(0, 'rgba(160,210,255,.16)'); rg.addColorStop(1, 'rgba(160,210,255,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(bx, sky); ctx.lineTo(bx + 40, sky); ctx.lineTo(bx + 150, h * 0.7); ctx.lineTo(bx + 60, h * 0.7); ctx.fill(); }
  ctx.restore();
  // boat via world drawing
  const k = h / 720;
  ctx.save(); ctx.translate(w * 0.62, sky); ctx.scale(1.5 * k, 1.5 * k); ctx.translate(-BOAT_X, 0);
  const savedCam = st.camY; st.camY = -1000; viewL = -400; viewR = 900; drawBoat(1.2); st.camY = savedCam;
  ctx.restore();
  // line and hook
  const tipX = w * 0.62 + 70 * 1.5 * k, tipY = sky - 58 * 1.5 * k, hx = w * 0.72, hy = h * 0.6;
  ctx.strokeStyle = 'rgba(244,246,251,.8)'; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo(tipX + 30 * k, (tipY + hy) / 2, hx, hy - 12 * k); ctx.stroke();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 170 * k); lg.addColorStop(0, 'rgba(255,202,66,.45)'); lg.addColorStop(0.4, 'rgba(255,202,66,.12)'); lg.addColorStop(1, 'rgba(255,202,66,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(hx, hy, 170 * k, 0, 7); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(hx, hy); ctx.scale(2.2 * k, 2.2 * k); ctx.translate(-st.hook.x, -st.hook.y); drawHook(); ctx.restore();
  // fish, roughly by zone from top to bottom
  const put = (id, fx, fy, sc, dir) => { const sp = SP[id]; ctx.save(); ctx.translate(w * fx, h * fy); ctx.scale(k, k); drawCreature(ctx, sp, 0, 0, dir, 1.3 + fx * 3, sc); if (sp.glow && fy > 0.55) drawCreature(ctx, sp, 0, 0, dir, 1.3 + fx * 3, sc, true); ctx.restore(); };
  put('sunperch', 0.5, 0.3, 2.2, 1); put('mintfin', 0.9, 0.33, 2.2, -1); put('sprat', 0.78, 0.36, 2.2, 1);
  put('crown', 0.84, 0.44, 2.2, -1); put('ribbon', 0.61, 0.5, 2, 1); put('lray', 0.93, 0.58, 2, -1);
  put('hatchet', 0.56, 0.66, 2.2, 1); put('bloomfin', 0.86, 0.7, 2.1, -1);
  put('angler', 0.62, 0.84, 2.2, 1); put('nautilus', 0.9, 0.88, 2.1, -1); put('comet', 0.75, 0.95, 1.9, 1);
  // a jelly
  ctx.save(); ctx.translate(w * 0.43, h * 0.76); ctx.scale(2 * k, 2 * k); drawJelly(ctx, { x: 0, y: 0, r: 14, ph: 1, col: '#FF9FD0' }, 1); ctx.restore();
  // left fade for the text
  g = ctx.createLinearGradient(0, 0, w * 0.55, 0); g.addColorStop(0, 'rgba(16,29,61,.92)'); g.addColorStop(0.7, 'rgba(16,29,61,.55)'); g.addColorStop(1, 'rgba(16,29,61,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w * 0.55, h);
  // snow
  ctx.fillStyle = 'rgba(220,235,255,.3)';
  for (const p of snow) { if (p.y * h < sky) continue; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r * k, 0, 7); ctx.fill(); }
}

/* ---------- update ---------- */
function minCaught() { let m = Infinity; for (const c of st.caught) m = Math.min(m, c.sp.v); return m; }
function wanted(sp) { return st.caught.length < stat('bucket') || sp.v > minCaught(); }
let aiT = 0;
function update(dt) {
  st.t += dt;
  const h = st.hook;
  // fish swim
  for (const f of st.fish) {
    if (f.gone) continue;
    let spd = f.spd;
    const lr = stat('lure');
    if (lr && (st.phase === 'dive' || st.phase === 'reel') && wanted(f.sp)) {
      const dx = h.x - f.x, dy = h.y - f.y, d = Math.hypot(dx, dy);
      if (d < lr + 50 + f.sp.s) { f.x += dx / d * 60 * dt; f.y += dy / d * 60 * dt; f.dir = dx > 0 ? 1 : -1; spd *= 0.3; }
    }
    f.x += f.dir * spd * dt;
    if (f.x < 16) { f.x = 16; f.dir = 1; } else if (f.x > W - 16) { f.x = W - 16; f.dir = -1; }
  }
  for (const j of st.jellies) { j.x += j.vx * dt; j.y += Math.sin(st.t * 0.8 + j.ph) * 6 * dt; if (j.x < 20 || j.x > W - 20) j.vx *= -1; }
  for (const f of st.lost) { f.x += f.dir * 120 * dt; f.y += 30 * dt; f.t = (f.t || 0) + dt; }
  st.lost = st.lost.filter((f) => f.t < 2);
  for (const p of st.pops) p.t += dt;
  st.pops = st.pops.filter((p) => p.t < 1.1);

  const ph = st.phase;
  const speed = stat('reel');
  if (ph === 'cast') {
    h.y += 160 * dt; h.x += (W / 2 - h.x) * dt * 2;
    if (h.y > 0) { st.phase = 'dive'; sfx.splash(); }
  }
  if (ph === 'dive' || ph === 'reel') {
    // steering
    const steer = 190 + lv('reel') * 22;
    let want = 0;
    if (AUTOPLAY) {
      aiT -= dt;
      let best = null, bd = 1e9;
      for (const f of st.fish) { if (f.gone) continue; const dy = ph === 'dive' ? f.y - h.y : h.y - f.y; if (dy < 10 || dy > 220) continue; const d = dy + Math.abs(f.x - h.x) * 0.6 - f.sp.v * 0.2; if (d < bd) { bd = d; best = f; } }
      st.target = best ? best.x + best.dir * 20 : W / 2;
    }
    if (st.keyDir) { want = st.keyDir * steer; st.target = null; }
    else if (st.target != null) { const dx = st.target - h.x; want = Math.max(-steer, Math.min(steer, dx * 6)); }
    if (h.stun > 0) want = 0;
    h.vx += (want - h.vx) * Math.min(1, dt * 10);
    h.x = Math.max(12, Math.min(W - 12, h.x + h.vx * dt));
    if (ph === 'dive') {
      h.y += speed * M * dt * (h.stun > 0 ? 0.3 : 1);
      if (h.y >= st.maxM * M) { h.y = st.maxM * M; startReel('line'); }
    } else {
      h.y -= speed * M * 1.7 * dt * (h.stun > 0 ? 0.4 : 1);
      if (h.y <= 0) { h.y = 0; land(); }
    }
    st.deepM = Math.max(st.deepM, h.y / M);
    // zone discovery
    const zi = zoneAt(h.y / M);
    if (zi > save.zone) { save.zone = zi; persist(); banner('New zone discovered', ZONES[zi].name); sfx.zone(); }
    // catching
    const cap = stat('bucket');
    if (h.stun <= 0) {
      for (const f of st.fish) {
        if (f.gone || !wanted(f.sp)) continue;
        const reach = f.sp.s * (f.sp.shape === 'eel' ? 1.1 : 0.9) + 10;
        if (Math.abs(f.x - h.x) < reach * 1.2 && Math.abs(f.y - h.y) < reach) {
          if (st.caught.length >= cap) {
            // bucket full: the cheapest fish goes back to make room
            let mi = 0; st.caught.forEach((c, i) => { if (c.sp.v < st.caught[mi].sp.v) mi = i; });
            const out = st.caught.splice(mi, 1)[0];
            out.x = h.x; out.y = h.y + 10; out.dir = f.x < h.x ? 1 : -1; out.t = 0; st.lost.push(out);
          }
          f.gone = true; st.caught.push(f);
          const firstNew = !save.log[f.sp.id] && !st.seen[f.sp.id];
          st.pops.push({ x: f.x, y: f.y, txt: '+' + f.sp.v, col: f.sp.trophy || f.sp.rare ? C.sun : C.ink, t: 0, big: f.sp.trophy || f.sp.rare });
          if (f.sp.rare) { sfx.trophy(); setTimeout(() => sfx.trophy(), 380); banner('Super rare!', f.sp.name); }
          else if (f.sp.trophy) { sfx.trophy(); banner('Trophy catch', f.sp.name); } else sfx.catch(f.sp.v);
          if (firstNew && !f.sp.trophy && !f.sp.rare) st.pops.push({ x: f.x, y: f.y - 18, txt: 'NEW', col: C.mint, t: 0 });
          st.seen[f.sp.id] = 1;
          if (st.caught.length >= cap && !st.fullNote) { st.fullNote = true; if (!f.sp.trophy && !f.sp.rare) banner('Bucket full', 'Better fish swap out the cheapest'); }
        }
      }
    }
    // jellies
    h.stun = Math.max(0, h.stun - dt); h.inv = Math.max(0, h.inv - dt);
    if (h.inv <= 0) {
      for (const j of st.jellies) {
        if (Math.hypot(j.x - h.x, j.y - h.y) < j.r + 6) {
          if (st.shield > 0) { st.shield--; h.inv = 1.2; sfx.t(880, 0.12, 'sine', 0.25, 440); st.pops.push({ x: h.x, y: h.y, txt: 'Blocked!', col: '#5B8CFF', t: 0 }); break; }
          h.stun = 0.7; h.inv = 1.4; sfx.zap();
          if (st.caught.length) { const f = st.caught.pop(); f.x = h.x; f.y = h.y + 12; f.dir = rnd() < 0.5 ? -1 : 1; f.t = 0; st.lost.push(f); st.pops.push({ x: h.x, y: h.y, txt: '-' + f.sp.name, col: C.coral, t: 0 }); }
          else st.pops.push({ x: h.x, y: h.y, txt: 'Zap!', col: C.coral, t: 0 });
          break;
        }
      }
    }
    if (st.t > 3 && !$('steerHint').hidden) { if (Math.abs(h.vx) > 40 || st.t > 9) $('steerHint').hidden = true; }
  }
  // camera
  let want;
  if (st.phase === 'hub' || st.phase === 'land') want = -viewH * (vw / vh > 1 ? 0.62 : 0.24);
  else if (st.phase === 'cast') want = -viewH * 0.45;
  else if (st.phase === 'dive') want = h.y - viewH * 0.36;
  else want = h.y - viewH * 0.62;
  st.camY += (want - st.camY) * Math.min(1, dt * (st.phase === 'land' ? 3 : 5));
  hud();
}

/* ---------- loop ---------- */
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (!BN.paused && !document.hidden && !anyOverlayBlocking()) update(dt);
  draw();
  requestAnimationFrame(frame);
}
function anyOverlayBlocking() { return !$('helpOv').hidden && st.phase !== 'hub'; }

/* ---------- input ---------- */
function worldX(clientX) { return (clientX - colX) / S; }
cv.addEventListener('pointerdown', (e) => { BN.audio.ctx(); if (st.phase === 'dive' || st.phase === 'reel') { st.target = worldX(e.clientX); st.keyDir = 0; } });
cv.addEventListener('pointermove', (e) => { if ((st.phase === 'dive' || st.phase === 'reel') && (e.pointerType === 'mouse' || e.buttons)) { st.target = worldX(e.clientX); } });
const keys = {};
function keyDir() { st.keyDir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); }
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.code;
  if (k === 'Escape') { if (!$('helpOv').hidden) $('helpClose').click(); else if (!$('resOv').hidden) $('resMain').click(); return; }
  if (!$('helpOv').hidden || !$('resOv').hidden) {
    if ((k === 'Enter' || k === 'Space') && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); (!$('helpOv').hidden ? $('helpClose') : $('resMain')).click(); }
    return;
  }
  if (k === 'ArrowLeft' || k === 'KeyA') { keys.l = true; keyDir(); e.preventDefault(); }
  else if (k === 'ArrowRight' || k === 'KeyD') { keys.r = true; keyDir(); e.preventDefault(); }
  else if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') {
    if (st.phase === 'dive') { e.preventDefault(); startReel('player'); }
    else if (st.phase === 'hub' && k === 'Space' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); startDive(); }
  } else if (k === 'Enter' && st.phase === 'hub' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) startDive();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = false;
  keyDir();
});
window.addEventListener('blur', () => { keys.l = keys.r = false; keyDir(); });

/* ---------- boot ---------- */
function applyMute() { document.body.classList.toggle('muted', save.mute || BN.muted); }
BN.ready(() => {
  loadSave();
  fit();
  window.addEventListener('resize', fit);
  applyMute();
  BN.onMute(applyMute);
  $('soundBtn').onclick = () => { save.mute = !save.mute; persist(); applyMute(); if (!save.mute) { BN.audio.ctx(); sfx.coin(); } };
  $('helpBtn').onclick = () => show($('helpOv'), $('helpClose'));
  $('helpClose').onclick = () => { hide($('helpOv')); if (!save.seenHelp) { save.seenHelp = true; persist(); } if (st.phase === 'hub') BN.focus($('diveBtn')); };
  $('diveBtn').onclick = () => { BN.audio.ctx(); startDive(); };
  $('reelBtn').onclick = () => { BN.audio.ctx(); startReel('player'); };
  $('resMain').onclick = toHub;
  $('tabUp').onclick = () => setTab('up');
  $('tabLog').onclick = () => setTab('log');
  st.camY = -viewH * 0.45;
  if (COVER) {
    document.documentElement.classList.add('cover');
    $('coverTxt').hidden = false;
    st.hook.x = 0; st.hook.y = 0;
    const paint = () => { fit(); drawCover(); };
    paint(); window.addEventListener('resize', paint);
    BN.loaded(); return;
  }
  if (AUTOPLAY) {
    // demo dive with a well-equipped boat, nothing is saved
    let seed = 7; rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    save.lv = { line: 5, reel: 4, bucket: 6, lamp: 3, lure: 2 }; save.zone = 4; save.seenHelp = true;
    for (const s of SPECIES) if (s.z < 2) save.log[s.id] = 1;
    st.phase = 'hub'; renderHub(); startDive();
    st.hook.y = 2; st.phase = 'dive'; st.camY = st.hook.y - viewH * 0.36;
    // fast-forward a little so the first frame already shows fish
    for (let i = 0; i < 40; i++) update(1 / 60);
    BN.loaded(); requestAnimationFrame(frame); return;
  }
  toHub();
  if (!save.seenHelp) show($('helpOv'), $('helpClose'));
  BN.loaded();
  requestAnimationFrame(frame);
});
})();
