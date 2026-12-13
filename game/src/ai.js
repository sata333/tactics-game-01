// Enemy decision-making. Each enemy scores every reachable tile combined
// with every action it could take from there, then picks the best plan:
// kills and wounded/healer targets first, good terrain, splash clusters,
// healing for menders, otherwise advance on the nearest player unit.
import { classOf, isAlive } from './data-units.js';
import { reachableTiles, terrainAt, manhattan, targetsFrom, livingUnits } from './board.js';
import { strikeForecast, splashVictims, HEAL_AMOUNT } from './combat.js';

function targetValue(state, attacker, target, fromX, fromY) {
  const saved = { x: attacker.x, y: attacker.y };
  attacker.x = fromX; attacker.y = fromY;
  const fc = strikeForecast(state, attacker, target);
  attacker.x = saved.x; attacker.y = saved.y;
  let score = fc.dmg * (fc.hit / 100) * 10;
  if (fc.dmg >= target.hp) score += 120;                 // secure the kill
  score += (1 - target.hp / target.maxHp) * 40;          // focus the wounded
  if (target.cls === 'chirurgeon') score += 35;          // hunt the healer
  if (target.cls === 'tidecaller') score += 15;
  return score;
}

export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  const players = livingUnits(state, 'player');
  const ability = classOf(unit).ability;
  let best = null;

  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const node of reach.values()) {
    const terr = terrainAt(state, node.x, node.y);
    const terrainScore = terr.def * 6 + terr.evade * 0.25;
    const moved = node.path.length - 1;

    // Basic attacks from this tile.
    const savedTiles = unit.tilesMoved;
    unit.tilesMoved = moved;
    for (const target of targetsFrom(state, unit, node.x, node.y)) {
      consider({ dest: node, path: node.path, moved,
        action: { type: 'attack', targetId: target.id },
        score: 200 + targetValue(state, unit, target, node.x, node.y) + terrainScore });
    }
    unit.tilesMoved = savedTiles;

    // Splash ability onto a cluster (boss bell / acolyte tideburst).
    if (ability && ability.id !== 'mend' && unit.cooldown <= 0) {
      for (const p of players) {
        if (manhattan(node.x, node.y, p.x, p.y) > ability.range) continue;
        const victims = splashVictims(state, unit, p.x, p.y);
        if (victims.length >= 2) {
          consider({ dest: node, path: node.path, moved,
            action: { type: 'ability', tx: p.x, ty: p.y },
            score: 210 + victims.length * 55 + terrainScore });
        }
      }
    }

    // Healing the most wounded ally in range.
    if (ability && ability.id === 'mend') {
      for (const ally of livingUnits(state, 'enemy')) {
        if (ally.hp >= ally.maxHp - 3) continue;
        if (manhattan(node.x, node.y, ally.x, ally.y) <= ability.range) {
          consider({ dest: node, path: node.path, moved,
            action: { type: 'heal', targetId: ally.id },
            score: 190 + Math.min(HEAL_AMOUNT, ally.maxHp - ally.hp) * 6 + terrainScore });
        }
      }
    }

    // No action: advance toward the nearest player, preferring cover.
    const nearest = Math.min(...players.map((p) => manhattan(node.x, node.y, p.x, p.y)));
    consider({ dest: node, path: node.path, moved, action: null,
      score: 100 - nearest * 9 + terrainScore + moved * 0.5 });
  }
  return best;
}

export const unitById = (state, id) => state.units.find((u) => u.id === id && isAlive(u));
