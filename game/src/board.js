// Grid queries: terrain, occupancy, Dijkstra movement range with paths,
// and attack-range tiles. Pure functions over the battle state.
import { TERRAIN, MAP_W, MAP_H } from './data-maps.js';
import { classOf, isAlive } from './data-units.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  return TERRAIN[state.grid[y][x]];
}
export function terrainChar(state, x, y) {
  return state.grid[y][x];
}
export function unitAt(state, x, y) {
  return state.units.find((u) => isAlive(u) && u.x === x && u.y === y) || null;
}
export function livingUnits(state, team) {
  return state.units.filter((u) => isAlive(u) && (!team || u.team === team));
}

// Effective attack range: standing on a hill extends ranged weapons by 1.
export function effectiveRange(state, unit, x = unit.x, y = unit.y) {
  const c = classOf(unit);
  let maxR = c.maxR;
  if (maxR >= 2 && terrainChar(state, x, y) === 'H') maxR += 1;
  return { minR: c.minR, maxR };
}

export function canAttackFrom(state, unit, x, y, target) {
  const { minR, maxR } = effectiveRange(state, unit, x, y);
  const d = manhattan(x, y, target.x, target.y);
  return d >= minR && d <= maxR;
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map key -> {x, y, cost, path:[{x,y}]}.
export function reachableTiles(state, unit) {
  const budget = classOf(unit).move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        frontier.push(node);
      }
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles the unit could attack after moving (union over reachable tiles),
// used for the red edge preview. Excludes tiles it can also stand on.
export function attackPreviewTiles(state, unit, reach) {
  const out = new Set();
  const c = classOf(unit);
  for (const node of reach.values()) {
    const { minR, maxR } = effectiveRange(state, unit, node.x, node.y);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const d = manhattan(node.x, node.y, x, y);
        if (d >= minR && d <= maxR && !reach.has(key(x, y))) out.add(key(x, y));
      }
    }
    void c;
  }
  return out;
}

// Enemy units attackable from a given tile.
export function targetsFrom(state, unit, x, y) {
  return livingUnits(state).filter(
    (u) => u.team !== unit.team && canAttackFrom(state, unit, x, y, u));
}

// Tiles within ability range (for splash / mend targeting).
export function abilityTiles(state, unit, range) {
  const out = new Set();
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (manhattan(unit.x, unit.y, x, y) <= range) out.add(key(x, y));
    }
  }
  return out;
}
