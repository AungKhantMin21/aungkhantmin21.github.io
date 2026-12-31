// Mission definitions (plain data). Duel is the legacy 1v1 ruleset kept verbatim.
export const DEFAULT_MISSION = 'duel';
export function harbourFor(bombers){
  const n=Math.max(1,Math.ceil(2*bombers/3));
  return { hp: 100, bombDamage: Math.ceil(100/(3*n)*100)/100 };
}
export const MISSIONS = {
  duel: {
    id: 'duel', era: 'wwii_1943', map: 'open_sea',
    menuLabel: 'Duel', eyebrow: '1 v 1 dogfight · 1943', title: 'Duel',
    brief: 'Spitfire Mk Vb against a Bf 109 G-6. Real guns, real ammo, real fuel: two or three cannon hits in the right place bring a fighter down. Manage your speed, get on his six, and get home before the tank runs dry.',
    legacyDuel: true,
    player: { plane: 'spit', start: { x: 0, y: 1500, z: 0, yaw: 0 }, thr: .9 },
    flights: [
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [-160, 160], y: [-120, 120], yBase: 1500, z: [-2700, -2700], yaw: Math.PI },
        callsigns: true, thr: .95, bailT: true }
    ],
    objectives: [],
    winText: '', loseText: ''
  },
  skirmish: {
    id: 'skirmish', era: 'wwii_1943', map: 'open_sea',
    menuLabel: 'Two vs Two', eyebrow: '2 v 2 skirmish · 1943', title: 'Two vs Two',
    brief: 'You and a wingman in Spitfires against two Bf 109s. Pick your target, watch your wing, and clear the sky together.',
    legacyDuel: false,
    banner: { big: 'TWO VS TWO', small: "Two bandits · 12 o'clock · 2.7 km" },
    player: { plane: 'spit', start: { x: 0, y: 1500, z: 0, yaw: 0 }, thr: .9 },
    flights: [
      { team: 'allies', kind: 'fighter', plane: 'spit', count: 1, rank: 'Veteran',
        spawn: { x: [70, 70], y: [1520, 1520], z: [60, 60], yaw: 0 },
        callsigns: true, thr: .9, bailT: true },
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [-140, -140], y: [1450, 1560], z: [-2700, -2700], yaw: Math.PI },
        callsigns: true, thr: .9, bailT: true },
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [160, 160], y: [1450, 1560], z: [-2700, -2700], yaw: Math.PI },
        callsigns: true, thr: .9, bailT: true }
    ],
    objectives: [{ type: 'destroy', team: 'axis', count: 2, text: 'Destroy both bandits' }],
    winText: 'All bandits destroyed', loseText: 'Shot down'
  },
  intercept: {
    id: 'intercept', era: 'wwii_1943', map: 'open_sea',
    menuLabel: 'Intercept', eyebrow: 'Intercept bombers · 1943', title: 'Intercept',
    brief: "Three bombers are heading for the harbour at 850 metres, two fighters on their wing. Break up the formation and bring all three down before they reach the coast.",
    legacyDuel: false,
    banner: { big: 'INTERCEPT', small: "3 bombers · 12 o'clock low · 4.3 km" },
    player: { plane: 'spit', start: { x: 0, y: 1500, z: 600, yaw: 0 }, thr: .9 },
    flights: [
      { team: 'axis', kind: 'bomber', plane: 'bomber', count: 1, rank: 'Rookie',
        spawn: { x: [0, 0], y: [850, 850], z: [-3700, -3700], yaw: Math.PI },
        callsigns: true, thr: 1, speed: 105, route: [[0, 850, 2900]], bombs: { count: 3, interval: .35, jitter: 6 } },
      { team: 'axis', kind: 'bomber', plane: 'bomber', count: 1, rank: 'Rookie',
        spawn: { x: [-120, -120], y: [845, 845], z: [-3800, -3800], yaw: Math.PI },
        callsigns: true, thr: 1, speed: 105, route: [[0, 850, 2900]], bombs: { count: 3, interval: .35, jitter: 6 } },
      { team: 'axis', kind: 'bomber', plane: 'bomber', count: 1, rank: 'Rookie',
        spawn: { x: [120, 120], y: [855, 855], z: [-3800, -3800], yaw: Math.PI },
        callsigns: true, thr: 1, speed: 105, route: [[0, 850, 2900]], bombs: { count: 3, interval: .35, jitter: 6 } },
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [-260, -260], y: [1150, 1250], z: [-3300, -3300], yaw: Math.PI },
        callsigns: true, thr: .95, bailT: true },
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [300, 300], y: [1150, 1250], z: [-3300, -3300], yaw: Math.PI },
        callsigns: true, thr: .95, bailT: true }
    ],
    objectives: [{ type: 'destroy', team: 'axis', kind: 'bomber', count: 3, text: 'Destroy the bombers', hudText: 'Destroy bombers' }],
    harbour: { x: 0, z: 2600, r: 420, ...harbourFor(3) },
    winText: 'All bombers destroyed', loseText: 'Shot down'
  },
  strike: {
    id: 'strike', era: 'wwii_1943', map: 'open_sea',
    menuLabel: 'Strike', eyebrow: 'Ground strike · 1943', title: 'Strike', hudTitle: 'Strike',
    brief: 'An enemy outpost sits on a nearby island: trucks, a fuel dump and a gun emplacement. Dive and strafe them with your guns.',
    legacyDuel: false,
    player: { plane: 'spit', start: { x: 0, y: 1500, z: 600, yaw: 0 }, thr: .9 },
    flights: [
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [-260, -260], y: [1150, 1250], z: [-3300, -3300], yaw: Math.PI },
        callsigns: true, thr: .95, bailT: true },
      { team: 'axis', kind: 'fighter', plane: 'bf109', count: 1, rank: 'menu',
        spawn: { x: [300, 300], y: [1150, 1250], z: [-3300, -3300], yaw: Math.PI },
        callsigns: true, thr: .95, bailT: true }
    ],
    objectives: [{ type: 'strike', count: 5, text: 'Destroy the ground targets', hudText: 'Destroy targets' }],
    strike: { targets: ['truck', 'truck', 'truck', 'fuel', 'gun'] },
    winText: 'All targets destroyed', loseText: 'Shot down'
  }
};

// ---------- custom match builder (pure data/rules; no state imports) ----------
export const CUSTOM_CAP = 18;
export const CUSTOM_CAP_COARSE = 12;
export const CUSTOM_LIMITS = {
  enemyBombers: [0, 8], friendlyBombers: [0, 4], enemyFighters: [0, 6], friendlyFighters: [0, 3], targets: [0, 8]
};
export const CUSTOM_DEFAULTS = {
  intercept: { type: 'intercept', enemyBombers: 3, friendlyBombers: 0, enemyFighters: 2, friendlyFighters: 0, targets: 0 },
  escort:    { type: 'escort',    enemyBombers: 0, friendlyBombers: 2, enemyFighters: 2, friendlyFighters: 0, targets: 0 },
  skirmish:  { type: 'skirmish',  enemyBombers: 0, friendlyBombers: 0, enemyFighters: 2, friendlyFighters: 1, targets: 0 },
  strike:    { type: 'strike',    enemyBombers: 0, friendlyBombers: 0, enemyFighters: 2, friendlyFighters: 1, targets: 5 }
};
const CUSTOM_FIELDS = ['enemyBombers', 'friendlyBombers', 'enemyFighters', 'friendlyFighters', 'targets'];
const CUSTOM_RANGES = {
  intercept: { enemyBombers: [1, 8], friendlyBombers: [0, 0], enemyFighters: [0, 6], friendlyFighters: [0, 3], targets: [0, 0] },
  escort:    { enemyBombers: [0, 0], friendlyBombers: [1, 4], enemyFighters: [1, 6], friendlyFighters: [0, 3], targets: [0, 0] },
  skirmish:  { enemyBombers: [0, 0], friendlyBombers: [0, 0], enemyFighters: [1, 6], friendlyFighters: [0, 3], targets: [0, 0] },
  strike:    { enemyBombers: [0, 0], friendlyBombers: [0, 0], enemyFighters: [0, 6], friendlyFighters: [0, 3], targets: [1, 8] }
};
export function customRange(type, key) {
  const r = CUSTOM_RANGES[type] || CUSTOM_RANGES.intercept;
  return r[key] || CUSTOM_LIMITS[key] || [0, 0];
}
const customTotal = c => 1 + c.friendlyFighters + c.friendlyBombers + c.enemyFighters + c.enemyBombers;
export function clampCustom(cfg, cap = CUSTOM_CAP) {
  const src = cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {};
  const type = Object.prototype.hasOwnProperty.call(CUSTOM_DEFAULTS, src.type) ? src.type : 'intercept';
  const def = CUSTOM_DEFAULTS[type];
  const out = { type };
  for (const k of CUSTOM_FIELDS) {
    const [mn, mx] = customRange(type, k);
    const raw = src[k];
    const v = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : def[k];
    out[k] = Math.max(mn, Math.min(mx, v));
  }
  const lim = typeof cap === 'number' && Number.isFinite(cap) ? Math.max(1, Math.floor(cap)) : CUSTOM_CAP;
  while (customTotal(out) > lim) {
    let cut = false;
    for (const k of ['friendlyFighters', 'enemyFighters', 'enemyBombers', 'friendlyBombers']) {
      const [mn] = customRange(type, k);
      if (out[k] > mn) { out[k]--; cut = true; break; }
    }
    if (!cut) break;
  }
  return out;
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;
export function buildCustomMission(cfg, cap = CUSTOM_CAP) {
  const c = clampCustom(cfg, cap);
  const type = c.type;
  const title = type === 'escort' ? 'Escort' : type === 'skirmish' ? 'Skirmish' : type === 'strike' ? 'Strike' : 'Intercept';
  const pz = type === 'skirmish' ? 0 : 600;
  const flights = [];
  const pushFighter = (team, x, y, z, yaw, plane, rank, thr) => flights.push({
    team, kind: 'fighter', plane, count: 1, rank,
    spawn: { x: [x, x], y: [y, y], z: [z, z], yaw },
    callsigns: true, thr, bailT: true
  });
  if (type === 'intercept') {
    const B = c.enemyBombers;
    for (let i = 0; i < B; i++) {
      const row = Math.floor(i / 4), col = i % 4, inRow = Math.min(4, B - row * 4);
      const x = (col - (inRow - 1) / 2) * 140, z = -3700 - row * 160, y = 850 + (i % 2) * 6;
      flights.push({
        team: 'axis', kind: 'bomber', plane: 'bomber', count: 1, rank: 'Rookie',
        spawn: { x: [x, x], y: [y, y], z: [z, z], yaw: Math.PI },
        callsigns: true, thr: 1, speed: 105, route: [[0, 850, 2900]],
        bombs: { count: 3, interval: .35, jitter: 6 }
      });
    }
    for (let i = 0; i < c.enemyFighters; i++) {
      const pair = Math.floor(i / 2), side = i % 2 ? 1 : -1;
      pushFighter('axis', side * (280 + pair * 220), 1150 + (pair % 2) * 100, -3300 - pair * 120, Math.PI, 'bf109', 'menu', .95);
    }
  } else if (type === 'escort') {
    const B = c.friendlyBombers;
    for (let i = 0; i < B; i++) {
      const row = Math.floor(i / 4), col = i % 4, inRow = Math.min(4, B - row * 4);
      const x = (col - (inRow - 1) / 2) * 140, z = 420 - row * 160, y = 850 + (i % 2) * 6;
      flights.push({
        team: 'allies', kind: 'bomber', plane: 'bomber', count: 1, rank: 'Rookie',
        spawn: { x: [x, x], y: [y, y], z: [z, z], yaw: 0 },
        callsigns: true, thr: 1, speed: 105, route: [[x, 850, -2800]]
      });
    }
    for (let i = 0; i < c.enemyFighters; i++) {
      const pair = Math.floor(i / 2), side = i % 2 ? 1 : -1;
      pushFighter('axis', side * (280 + pair * 220), 1150 + (pair % 2) * 100, -3300 - pair * 120, Math.PI, 'bf109', 'menu', .95);
    }
  } else if (type === 'strike') {
    for (let i = 0; i < c.enemyFighters; i++) {
      const pair = Math.floor(i / 2), side = i % 2 ? 1 : -1;
      pushFighter('axis', side * (280 + pair * 220), 1150 + (pair % 2) * 100, -3300 - pair * 120, Math.PI, 'bf109', 'menu', .95);
    }
  } else {
    const F = c.enemyFighters;
    for (let i = 0; i < F; i++) {
      pushFighter('axis', (i - (F - 1) / 2) * 300, 1450 + (i % 2) * 110, -2700 - (i % 2) * 120, Math.PI, 'bf109', 'menu', .95);
    }
  }
  const wingOffsets = [[90, 1520, pz + 60], [-90, 1530, pz + 120], [180, 1540, pz + 180]];
  for (let i = 0; i < c.friendlyFighters; i++) {
    const o = wingOffsets[i];
    pushFighter('allies', o[0], o[1], o[2], 0, 'spit', 'Veteran', .9);
  }
  let banner, brief;
  if (type === 'intercept') {
    const bp = plural(c.enemyBombers, 'bomber');
    const fpart = c.enemyFighters > 0 ? ` · ${plural(c.enemyFighters, 'fighter')}` : '';
    banner = { big: 'INTERCEPT', small: `${bp}${fpart} · 12 o'clock low · 4.3 km` };
    brief = `${plural(c.enemyBombers, 'bomber')} bound for the harbour with ${plural(c.enemyFighters, 'fighter')} on their wing; you have ${plural(c.friendlyFighters, 'wingman', 'wingmen')}.`;
  } else if (type === 'escort') {
    banner = { big: 'ESCORT', small: `${plural(c.friendlyBombers, 'bomber')} to protect · ${plural(c.enemyFighters, 'bandit')} incoming` };
    brief = `Protect ${plural(c.friendlyBombers, 'bomber')} from ${plural(c.enemyFighters, 'bandit')}; you have ${plural(c.friendlyFighters, 'wingman', 'wingmen')}.`;
  } else if (type === 'strike') {
    banner = { big: 'STRIKE', small: `${plural(c.targets, 'target')} · 12 o'clock low · 4.5 km` };
    brief = `An island outpost with ${plural(c.targets, 'ground target')} to strafe, defended by ${plural(c.enemyFighters, 'fighter')}; you have ${plural(c.friendlyFighters, 'wingman', 'wingmen')}.`;
  } else {
    banner = { big: 'SKIRMISH', small: `${plural(c.enemyFighters, 'bandit')} · 12 o'clock · 2.7 km` };
    brief = `${plural(c.enemyFighters, 'bandit')} against you and ${plural(c.friendlyFighters, 'wingman', 'wingmen')}.`;
  }
  const objectives = type === 'intercept'
    ? [{ type: 'destroy', team: 'axis', kind: 'bomber', count: c.enemyBombers, text: 'Destroy the bombers', hudText: 'Destroy bombers' }]
    : type === 'escort'
      ? [{ type: 'destroy', team: 'axis', count: c.enemyFighters, text: 'Destroy the fighters', hudText: 'Destroy fighters' }]
      : type === 'strike'
        ? [{ type: 'strike', count: c.targets, text: 'Destroy the ground targets', hudText: 'Destroy targets' }]
        : [{ type: 'destroy', team: 'axis', count: c.enemyFighters, text: 'Destroy all bandits', hudText: 'Destroy bandits' }];
  const def = {
    id: 'custom', era: 'wwii_1943', map: 'open_sea', legacyDuel: false, menuLabel: 'Custom',
    title, hudTitle: title, eyebrow: `Custom ${type} · 1943`, banner, brief,
    player: { plane: 'spit', start: { x: 0, y: 1500, z: pz, yaw: 0 }, thr: .9 },
    flights, objectives,
    winText: type === 'intercept' ? 'All bombers destroyed' : type === 'escort' ? 'All fighters destroyed' : type === 'strike' ? 'All targets destroyed' : 'All bandits destroyed',
    loseText: 'Shot down'
  };
  if (type === 'intercept') def.harbour = { x: 0, z: 2600, r: 420, ...harbourFor(c.enemyBombers) };
  if (type === 'escort') def.protect = { team: 'allies', kind: 'bomber' };
  if (type === 'strike') def.strike = { targets: Array.from({ length: c.targets }, (_, i) => ['truck', 'truck', 'fuel', 'gun'][i % 4]) };
  return def;
}
