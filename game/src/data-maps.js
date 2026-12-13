// Terrain table and the three campaign maps (12 x 9).
// Legend: . plain  F forest  H hill  ~ shallow water  B banner tile  # wall
export const TERRAIN = {
  '.': { name: 'Flooded hall', cost: 1, def: 0, evade: 0, color: '#cdbb96',
    desc: 'Open ground. No bonuses.' },
  F: { name: 'Reed forest', cost: 2, def: 2, evade: 20, color: '#5e8c5a',
    desc: '+2 defense, +20 evade. Costs 2 move.' },
  H: { name: 'Broken stair (hill)', cost: 2, def: 1, evade: 10, color: '#b09a6b',
    desc: '+1 defense, +10 evade. Ranged units: +1 range, +10 hit.' },
  '~': { name: 'Shallow water', cost: 3, def: -2, evade: 0, color: '#5b93b8',
    desc: '-2 defense. Costs 3 move. Do not end your turn here.' },
  B: { name: 'Banner tile', cost: 1, def: 2, evade: 10, color: '#e3c878',
    desc: '+2 defense, +10 evade. Heals 4 HP at turn start.' },
  '#': { name: 'Fallen masonry', cost: Infinity, def: 0, evade: 0, color: '#6e675e',
    desc: 'Impassable.' },
};

export const MAP_W = 12;
export const MAP_H = 9;

export const MAPS = [
  {
    name: 'Map 1 — The Sunken Antechamber',
    objective: 'Rout the drowned court',
    type: 'rout',
    intro: 'The banner-hall flooded a century ago. Take it back, tile by tile.',
    rows: [
      '....FF......',
      '..F....~~.H.',
      '.....#..~~..',
      '.H...#...F..',
      '....~~...B..',
      '..F.~~..#...',
      '.....#......',
      '.H......F.F.',
      '....FF......',
    ],
    players: [
      ['bannerblade', 1, 4], ['lancerider', 1, 6], ['longbow', 0, 3],
      ['tidecaller', 0, 5], ['chirurgeon', 1, 3],
    ],
    enemies: [
      ['saltreaver', 9, 3], ['saltreaver', 10, 5], ['harpooner', 11, 2],
      ['mirerider', 9, 7], ['acolyte', 10, 6], ['saltreaver', 8, 4],
    ],
  },
  {
    name: 'Map 2 — Chapel of the Ninth Bell',
    objective: 'Defeat the Warden of the Ninth Bell',
    type: 'boss',
    intro: 'Her bell hangs above the chapel pool. Silence it — and mind the splash.',
    rows: [
      '...#....#...',
      '..F..BB..F..',
      '....~~~~....',
      '.H..~~~~..H.',
      '....#..#....',
      '..F......F..',
      '....~~~~....',
      '.H..~~~~..H.',
      '....FF.F....',
    ],
    players: [
      ['bannerblade', 5, 8], ['lancerider', 3, 8], ['longbow', 6, 8],
      ['tidecaller', 4, 8], ['chirurgeon', 7, 8],
    ],
    enemies: [
      ['bellwarden', 5, 1], ['saltreaver', 4, 2], ['saltreaver', 7, 2],
      ['harpooner', 2, 1], ['miremender', 6, 1], ['mirerider', 9, 4],
      ['acolyte', 8, 2],
    ],
  },
  {
    name: 'Map 3 — Raise the Saltbanner',
    objective: 'Seize the golden banner tile',
    type: 'seize',
    intro: 'Plant the Saltbanner on the dais and the hall is yours again.',
    rows: [
      '.....BB.....',
      '..F..##..F..',
      '....~~~~....',
      '.H..#~~#..H.',
      '....~~~~....',
      '..F......F..',
      '...#~~~~#...',
      '.H........H.',
      '....FF.F....',
    ],
    players: [
      ['bannerblade', 5, 8], ['lancerider', 2, 8], ['longbow', 8, 8],
      ['tidecaller', 4, 8], ['chirurgeon', 6, 8],
    ],
    enemies: [
      ['saltreaver', 4, 2], ['saltreaver', 7, 2], ['harpooner', 5, 1],
      ['mirerider', 1, 4], ['mirerider', 10, 4], ['acolyte', 6, 3],
      ['miremender', 6, 1],
    ],
  },
];
