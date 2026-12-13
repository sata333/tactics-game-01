// Combat maths: damage forecast with explained modifiers, resolution with
// hit / miss / crit, counterattacks, splash abilities and healing.
import { classOf, isAlive } from './data-units.js';
import { terrainAt, terrainChar, manhattan, canAttackFrom, livingUnits } from './board.js';
import { rollPercent } from './rng.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Rally aura: a living Bannerblade next to the attacker (not itself).
export function hasRallyAura(state, unit) {
  return livingUnits(state, unit.team).some(
    (u) => u.id !== unit.id && u.cls === 'bannerblade' &&
      manhattan(u.x, u.y, unit.x, unit.y) === 1);
}

// One strike's numbers, with human-readable reasons for every modifier so
// the forecast panel (and miss log) can explain exactly what happened.
export function strikeForecast(state, attacker, defender) {
  const a = classOf(attacker), d = classOf(defender);
  const notes = [];
  let atk = a.atk + (attacker.atkMod || 0); // difficulty adjustment
  if ((attacker.cls === 'lancerider' || attacker.cls === 'mirerider') && attacker.tilesMoved > 0) {
    const bonus = Math.min(4, attacker.tilesMoved);
    atk += bonus;
    notes.push(`charge +${bonus} dmg (${attacker.tilesMoved} tiles ridden)`);
  }
  const dTerr = terrainAt(state, defender.x, defender.y);
  const defTotal = d.def + dTerr.def;
  if (dTerr.def !== 0) notes.push(`${dTerr.name}: ${dTerr.def > 0 ? '+' : ''}${dTerr.def} defense`);
  const dmg = Math.max(1, atk - defTotal);

  let hit = a.hit;
  if (hasRallyAura(state, attacker)) { hit += 10; notes.push('rally banner +10 hit'); }
  if (a.maxR >= 2 && terrainChar(state, attacker.x, attacker.y) === 'H') {
    hit += 10; notes.push('high ground +10 hit');
  }
  if (dTerr.evade) { hit -= dTerr.evade; notes.push(`${dTerr.name} cover +${dTerr.evade} evade`); }
  hit = clamp(hit, 5, 100);

  let crit = 10;
  if (attacker.cls === 'lancerider' || attacker.cls === 'mirerider') crit += 5;
  return { dmg, hit, crit, notes };
}

// Full forecast including the defender's counterattack, if any.
export function combatForecast(state, attacker, defender) {
  const strike = strikeForecast(state, attacker, defender);
  let counter = null;
  const survives = defender.hp > strike.dmg;
  if (survives && canAttackFrom(state, defender, defender.x, defender.y, attacker)) {
    counter = strikeForecast(state, defender, attacker);
  }
  return { strike, counter, lethal: !survives };
}

function rollStrike(state, attacker, defender, fc) {
  const hitRoll = rollPercent(state.rng);
  if (hitRoll >= fc.hit) {
    const cover = fc.notes.find((n) => n.includes('evade'));
    return { hit: false, crit: false, dmg: 0,
      reason: cover ? `missed — ${cover}` : `missed (needed < ${fc.hit}, rolled ${hitRoll})` };
  }
  const crit = rollPercent(state.rng) < fc.crit;
  const dmg = crit ? Math.round(fc.dmg * 1.5) : fc.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  return { hit: true, crit, dmg, reason: crit ? 'critical hit!' : 'hit' };
}

// Resolve attacker -> defender (+ counter). Returns an event list the UI
// animates and logs: [{actor, target, hit, crit, dmg, reason, died}]
export function resolveCombat(state, attacker, defender) {
  const events = [];
  const fc = combatForecast(state, attacker, defender);
  const first = rollStrike(state, attacker, defender, fc.strike);
  events.push({ actor: attacker, target: defender, ...first, died: !isAlive(defender) });
  if (isAlive(defender) && fc.counter) {
    const back = rollStrike(state, defender, attacker, fc.counter);
    events.push({ actor: defender, target: attacker, ...back, died: !isAlive(attacker), counter: true });
  }
  return events;
}

// Splash ability: fixed damage to foes on/adjacent to the target tile.
// No hit roll — positioning is the counterplay. Returns hit units.
export function splashVictims(state, caster, tx, ty) {
  return livingUnits(state).filter(
    (u) => u.team !== caster.team && manhattan(u.x, u.y, tx, ty) <= 1);
}
export function resolveSplash(state, caster, tx, ty, amount) {
  const victims = splashVictims(state, caster, tx, ty);
  for (const v of victims) {
    v.hp = Math.max(0, v.hp - amount);
    v.flash = 1;
  }
  return victims.map((v) => ({ actor: caster, target: v, hit: true, crit: false,
    dmg: amount, reason: 'splash', died: !isAlive(v) }));
}

export const HEAL_AMOUNT = 12;
export function resolveHeal(healer, ally) {
  const amount = Math.min(HEAL_AMOUNT, ally.maxHp - ally.hp);
  ally.hp += amount;
  return amount;
}
