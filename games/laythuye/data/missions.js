// Mission definitions (plain data). Duel is the legacy 1v1 ruleset kept verbatim.
export const DEFAULT_MISSION = 'duel';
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
  }
};
