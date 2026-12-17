// Beacon Hold – game data (original design, MIT)
export const CELL = 2;
export const GW = 19, GH = 13;           // grid size in cells (border ring included)
export const BX = 9, BZ = 6;             // beacon cell
export const START_SCRAP = 140;
export const FINAL_NIGHT = 15;

// Gates: openings in the outer ring. cells = border cells that are open, dir = where enemies come from
export const GATES = {
  N: { name: 'North', cells: [[8, 0], [9, 0], [10, 0]], dx: 0, dz: -1 },
  S: { name: 'South', cells: [[8, 12], [9, 12], [10, 12]], dx: 0, dz: 1 },
  W: { name: 'West', cells: [[0, 5], [0, 6], [0, 7]], dx: -1, dz: 0 },
  E: { name: 'East', cells: [[18, 5], [18, 6], [18, 7]], dx: 1, dz: 0 },
};

// ---------- Buildings ----------
// lv 1..3, then a branch: 'A' or 'B' (shown as level 4)
export const BUILD = {
  wall: {
    name: 'Barricade', cost: 12, solid: true, desc: 'Blocks the way. Zombies have to chew through it.',
    up: [14, 30], branch: { A: { name: 'Thornwall', cost: 45, desc: 'Hurts anything that hits it' }, B: { name: 'Bulwark', cost: 45, desc: 'Double health and slowly repairs itself' } },
    hp: [140, 320, 650], lvNames: ['Log fence', 'Stone wall', 'Iron wall'],
  },
  bolt: {
    name: 'Bolt Turret', cost: 40, solid: true, desc: 'Fast single shots at the zombie closest to the beacon.',
    up: [35, 70], branch: { A: { name: 'Buzzsaw', cost: 120, desc: 'Fires twice as fast' }, B: { name: 'Longshot', cost: 120, desc: 'Huge range, bolts pierce three zombies' } },
    hp: [90, 140, 200], range: [7, 7.8, 8.6], dmg: [9, 14, 21], rate: [2.2, 2.6, 3.0],
  },
  mortar: {
    name: 'Mortar', cost: 75, solid: true, desc: 'Lobs shells that blow up groups. Cannot hit close by.',
    up: [60, 110], branch: { A: { name: 'Cluster', cost: 170, desc: 'Each shell splits into four bomblets' }, B: { name: 'Firestorm', cost: 170, desc: 'Leaves burning ground behind' } },
    hp: [100, 160, 240], range: [12, 13, 14], minRange: 3, dmg: [26, 40, 60], rate: [0.42, 0.5, 0.58], splash: [2.4, 2.7, 3.0],
  },
  frost: {
    name: 'Frost Lamp', cost: 50, solid: true, desc: 'Slows every zombie in its light.',
    up: [45, 80], branch: { A: { name: 'Deep Freeze', cost: 140, desc: 'Sometimes freezes zombies solid' }, B: { name: 'Shatter', cost: 140, desc: 'Slowed zombies take 40% more damage' } },
    hp: [90, 140, 200], range: [4, 4.6, 5.2], slow: [0.35, 0.45, 0.55],
  },
  tesla: {
    name: 'Arc Coil', cost: 90, solid: true, desc: 'Lightning that jumps between zombies.',
    up: [70, 120], branch: { A: { name: 'Storm Coil', cost: 180, desc: 'Jumps to four more zombies' }, B: { name: 'Overload', cost: 180, desc: 'Every zap stuns for a moment' } },
    hp: [100, 150, 220], range: [5, 5.5, 6], dmg: [16, 24, 36], rate: [0.9, 1.05, 1.2], chain: [3, 4, 5],
  },
  spikes: {
    name: 'Spike Trap', cost: 20, solid: false, desc: 'Walk-over trap that hurts zombies standing on it.',
    up: [20, 40], branch: { A: { name: 'Grinder', cost: 80, desc: 'Triple damage' }, B: { name: 'Tar Pit', cost: 80, desc: 'Also slows zombies a lot' } },
    hp: [999, 999, 999], dmg: [14, 22, 34],
  },
  workshop: {
    name: 'Workshop', cost: 65, solid: true, desc: 'Repairs nearby buildings and heals players.',
    up: [55, 95], branch: { A: { name: 'Beacon Link', cost: 150, desc: 'Also repairs the beacon' }, B: { name: 'Overclock', cost: 150, desc: 'Nearby turrets shoot 25% faster' } },
    hp: [110, 170, 240], range: [4.5, 5, 5.5], heal: [5, 9, 14],
  },
};
export const BUILD_ORDER = ['wall', 'bolt', 'spikes', 'frost', 'mortar', 'tesla', 'workshop'];
export const UNLOCK = { wall: 1, bolt: 1, spikes: 1, frost: 2, mortar: 3, tesla: 4, workshop: 3 };

// ---------- Enemies ----------
export const ENEMY = {
  shambler: { name: 'Shambler', hp: 32, speed: 1.96, dmg: 9, rate: 1.0, scrap: 4, r: 0.42, cost: 1, from: 1, desc: 'Slow and steady' },
  runner: { name: 'Runner', hp: 20, speed: 4.5, dmg: 6, rate: 1.4, scrap: 4, r: 0.36, cost: 1, from: 2, desc: 'Fast, fragile' },
  spitter: { name: 'Spitter', hp: 42, speed: 1.74, dmg: 10, rate: 0.5, scrap: 5, r: 0.44, cost: 2, from: 3, range: 7, desc: 'Spits acid at buildings from afar' },
  brute: { name: 'Brute', hp: 190, speed: 1.38, dmg: 34, rate: 0.7, scrap: 10, r: 0.7, cost: 5, from: 4, bDmg: 2.2, desc: 'Smashes walls' },
  bloater: { name: 'Bloater', hp: 70, speed: 1.45, dmg: 55, rate: 1, scrap: 6, r: 0.6, cost: 3, from: 5, desc: 'Explodes. Kill it far away' },
  bat: { name: 'Gloomwing', hp: 16, speed: 3.77, dmg: 5, rate: 1.2, scrap: 2, r: 0.35, cost: 1, from: 7, fly: true, desc: 'Flies over walls' },
  ironclad: { name: 'Ironclad', hp: 95, speed: 1.59, dmg: 14, rate: 1, scrap: 8, r: 0.5, cost: 4, from: 8, armor: 6, desc: 'Armour blocks small hits' },
  burrower: { name: 'Burrower', hp: 46, speed: 2.32, dmg: 10, rate: 1.2, scrap: 5, r: 0.42, cost: 2, from: 10, desc: 'Digs up inside your base' },
  // bosses
  gravemaw: { name: 'Gravemaw', hp: 1250, speed: 1.09, dmg: 42, rate: 0.5, scrap: 120, r: 1.3, boss: true, bDmg: 2.5, desc: 'Boss. Slams the ground' },
  broodmother: { name: 'Brood Mother', hp: 3400, speed: 1.01, dmg: 40, rate: 0.6, scrap: 180, r: 1.3, boss: true, desc: 'Boss. Hatches crawlers' },
  colossus: { name: 'The Colossus', hp: 7500, speed: 0.87, dmg: 90, rate: 0.45, scrap: 300, r: 1.6, boss: true, bDmg: 3, desc: 'Final boss. Throws boulders' },
  crawler: { name: 'Crawler', hp: 12, speed: 3.48, dmg: 4, rate: 1.5, scrap: 1, r: 0.3, cost: 1, from: 99, desc: 'Tiny and quick' },
};
export const BOSS_AT = { 5: 'gravemaw', 10: 'broodmother', 15: 'colossus' };

// ---------- Player weapons ----------
export const WEAPON = {
  pistol: { name: 'Pistol', cost: 0, dmg: 11, rate: 3.2, range: 9, spread: 0.04, pellets: 1, speed: 49.3 },
  smg: { name: 'Rattler SMG', cost: 120, dmg: 7, rate: 10, range: 8.5, spread: 0.14, pellets: 1, speed: 52.2 },
  shotgun: { name: 'Scattergun', cost: 160, dmg: 9, rate: 1.4, range: 6.5, spread: 0.32, pellets: 7, speed: 43.5, knock: 2.5 },
  rifle: { name: 'Rail Rifle', cost: 230, dmg: 46, rate: 1.5, range: 15, spread: 0, pellets: 1, speed: 87.0, pierce: 4 },
  launcher: { name: 'Boomstick', cost: 320, dmg: 50, rate: 1.0, range: 11, spread: 0.02, pellets: 1, speed: 31.9, splash: 2.4 },
};
export const WEAPON_ORDER = ['pistol', 'smg', 'shotgun', 'rifle', 'launcher'];
export const WEAPON_MK = [0, 90, 180]; // cost to reach Mk II, Mk III

// ---------- Perk cards (picked after each night) ----------
// rarity: 0 common, 1 rare, 2 epic, 3 legendary
export const PERKS = [
  { id: 'tdmg', r: 0, name: 'Sharpened Bolts', text: 'Turrets deal +15% damage', max: 6 },
  { id: 'wallhp', r: 0, name: 'Thick Planks', text: 'Barricades get +30% health', max: 5 },
  { id: 'magnet', r: 0, name: 'Magnet Gloves', text: 'Pick up scrap from much further away', max: 3 },
  { id: 'pdmg', r: 0, name: 'Hot Loads', text: 'Your guns deal +20% damage', max: 5 },
  { id: 'prate', r: 0, name: 'Quick Hands', text: 'Your guns fire 15% faster', max: 5 },
  { id: 'php', r: 0, name: 'Tough Skin', text: 'Players get +30 max health', max: 4 },
  { id: 'speed', r: 0, name: 'Light Boots', text: 'Players move 12% faster', max: 3 },
  { id: 'scrap', r: 1, name: 'Scavengers', text: 'Zombies drop 20% more scrap', max: 4 },
  { id: 'interest', r: 1, name: 'Piggy Bank', text: 'Get 10% interest on saved scrap each dawn', max: 3 },
  { id: 'beaconhp', r: 1, name: 'Bright Core', text: 'Beacon +30% max health and fully repaired', max: 4 },
  { id: 'cheap', r: 1, name: 'Bulk Deal', text: 'Everything costs 12% less', max: 3 },
  { id: 'trate', r: 1, name: 'Greased Gears', text: 'Turrets fire 12% faster', max: 4 },
  { id: 'trange', r: 1, name: 'Spyglass', text: 'Turrets get +12% range', max: 3 },
  { id: 'crit', r: 2, name: 'Lucky Shot', text: '15% chance for triple damage', max: 2 },
  { id: 'vamp', r: 2, name: 'Scrap Medic', text: 'Picking up scrap heals players', max: 1 },
  { id: 'chain', r: 2, name: 'Live Wire', text: 'Arc Coils jump two more times', max: 2 },
  { id: 'burn', r: 2, name: 'Kindling', text: 'Player shots set zombies on fire', max: 1 },
  { id: 'nova', r: 3, name: 'Beacon Nova', text: 'The beacon blasts nearby zombies every few seconds', max: 1 },
  { id: 'laser', r: 3, name: 'Beacon Lance', text: 'The beacon shoots a laser at the closest zombie', max: 1 },
  { id: 'twin', r: 3, name: 'Double Shift', text: 'Every new turret is placed already upgraded', max: 1 },
];
export const RARITY = [
  { name: 'Common', col: '#c9d3e6' }, { name: 'Rare', col: '#4fb8ff' }, { name: 'Epic', col: '#c67bff' }, { name: 'Legendary', col: '#ffc63d' },
];
