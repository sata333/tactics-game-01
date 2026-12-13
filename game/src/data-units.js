// Unit classes for both courts. Silhouette, colour and letter make each
// class readable at a glance on the board and in the turn-order strip.
export const CLASSES = {
  bannerblade: {
    name: 'Bannerblade', letter: 'B', role: 'Melee leader · rally aura',
    hp: 30, move: 5, minR: 1, maxR: 1, atk: 11, def: 5, spd: 7, hit: 90,
    color: '#1f8a8c', accent: '#f2c14e', shape: 'banner',
    ability: null,
    desc: 'Adjacent allies gain +10 hit from her rally banner.',
  },
  lancerider: {
    name: 'Lancerider', letter: 'L', role: 'Cavalry · charge',
    hp: 26, move: 7, minR: 1, maxR: 1, atk: 10, def: 4, spd: 9, hit: 88,
    color: '#3e6fb0', accent: '#dfe9f5', shape: 'rider',
    ability: null,
    desc: 'Charge: +1 damage per tile moved this turn (max +4).',
  },
  longbow: {
    name: 'Longbow', letter: 'A', role: 'Archer · range 2-3',
    hp: 20, move: 5, minR: 2, maxR: 3, atk: 10, def: 2, spd: 8, hit: 92,
    color: '#5d9c59', accent: '#f5e6b8', shape: 'bow',
    ability: null,
    desc: 'Cannot counter adjacent foes. Hills grant +1 range, +10 hit.',
  },
  tidecaller: {
    name: 'Tidecaller', letter: 'T', role: 'Mage · splash spell',
    hp: 19, move: 4, minR: 1, maxR: 2, atk: 9, def: 2, spd: 6, hit: 86,
    color: '#6c4ab0', accent: '#9be7e0', shape: 'robe',
    ability: { id: 'tideburst', name: 'Tideburst', cooldown: 3, range: 3,
      desc: 'Splash: 8 damage to a tile and all adjacent foes.' },
    desc: 'Tideburst splashes clustered enemies. 3-round cooldown.',
  },
  chirurgeon: {
    name: 'Chirurgeon', letter: 'C', role: 'Healer · mend',
    hp: 21, move: 5, minR: 1, maxR: 1, atk: 5, def: 3, spd: 7, hit: 85,
    color: '#e8e3d5', accent: '#c9403d', shape: 'medic',
    ability: { id: 'mend', name: 'Mend', cooldown: 0, range: 2,
      desc: 'Restore 12 HP to an ally within range 2.' },
    desc: 'Mend restores 12 HP. Weak in a fight — protect her.',
  },
  saltreaver: {
    name: 'Saltreaver', letter: 'S', role: 'Enemy blade',
    hp: 25, move: 5, minR: 1, maxR: 1, atk: 10, def: 4, spd: 7, hit: 86,
    color: '#8c3b3b', accent: '#d8c9a3', shape: 'blade',
    ability: null, desc: 'A drowned-court swordsman.',
  },
  harpooner: {
    name: 'Harpooner', letter: 'H', role: 'Enemy ranged · range 2-3',
    hp: 19, move: 5, minR: 2, maxR: 3, atk: 9, def: 2, spd: 8, hit: 88,
    color: '#7a5a35', accent: '#e8dcc0', shape: 'bow',
    ability: null, desc: 'Throws barbed harpoons from the shallows.',
  },
  mirerider: {
    name: 'Mire Rider', letter: 'M', role: 'Enemy cavalry · charge',
    hp: 24, move: 7, minR: 1, maxR: 1, atk: 10, def: 3, spd: 9, hit: 86,
    color: '#5c4a6e', accent: '#c9b8e0', shape: 'rider',
    ability: null, desc: 'Fast, and hits harder the farther it rides.',
  },
  acolyte: {
    name: 'Drowned Acolyte', letter: 'D', role: 'Enemy mage · splash',
    hp: 18, move: 4, minR: 1, maxR: 2, atk: 9, def: 2, spd: 6, hit: 84,
    color: '#33565e', accent: '#9be7e0', shape: 'robe',
    ability: { id: 'tideburst', name: 'Tideburst', cooldown: 3, range: 3,
      desc: 'Splash: 8 damage to a tile and all adjacent foes.' },
    desc: 'Calls the flood onto clustered foes.',
  },
  miremender: {
    name: 'Mire Mender', letter: '+', role: 'Enemy healer',
    hp: 20, move: 5, minR: 1, maxR: 1, atk: 5, def: 3, spd: 7, hit: 82,
    color: '#4e5e4a', accent: '#e8e3d5', shape: 'medic',
    ability: { id: 'mend', name: 'Mend', cooldown: 0, range: 2,
      desc: 'Restore 12 HP to an ally within range 2.' },
    desc: 'Keeps the drowned court standing. Cut her down first.',
  },
  bellwarden: {
    name: 'Warden of the Ninth Bell', letter: 'W', role: 'BOSS · Bell Toll splash',
    hp: 46, move: 4, minR: 1, maxR: 1, atk: 13, def: 6, spd: 5, hit: 88,
    color: '#3a2f4a', accent: '#f2c14e', shape: 'boss',
    ability: { id: 'belltoll', name: 'Bell Toll', cooldown: 3, range: 3,
      desc: 'Splash: 9 damage to a tile and all adjacent foes.' },
    desc: 'Her bell tolls for clustered companies. Spread out.',
  },
};

export const PLAYER_NAMES = {
  bannerblade: 'Mira', lancerider: 'Tobin', longbow: 'Sella',
  tidecaller: 'Ondine', chirurgeon: 'Pell',
};

let nextId = 1;
export function makeUnit(cls, team, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, team, name, x, y, px: x, py: y,
    hp: c.hp, maxHp: c.hp, acted: false, cooldown: 0,
    tilesMoved: 0, lungeX: 0, lungeY: 0, flash: 0,
  };
}
export function resetUnitIds() { nextId = 1; }
export const classOf = (unit) => CLASSES[unit.cls];
export const isAlive = (unit) => unit.hp > 0;
