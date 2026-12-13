// Mouse and keyboard input. Translates raw events into board tiles and
// high-level intents; all game rules live in main.js callbacks.
import { TILE } from './render.js';
import { MAP_W, MAP_H } from './data-maps.js';

export function attachInput(canvas, state, cb) {
  const tileFromEvent = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * MAP_W);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * MAP_H);
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
    return { x, y };
  };

  canvas.addEventListener('mousemove', (e) => {
    const tile = tileFromEvent(e);
    if (tile) cb.onHover(tile.x, tile.y);
  });
  canvas.addEventListener('mouseleave', () => cb.onHover(null, null));
  canvas.addEventListener('click', (e) => {
    const tile = tileFromEvent(e);
    if (tile) cb.onTile(tile.x, tile.y);
  });

  window.addEventListener('keydown', (e) => {
    if (state.screen !== 'battle') return;
    const cur = state.cursor || { x: 0, y: 0 };
    const moves = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      const nx = Math.max(0, Math.min(MAP_W - 1, cur.x + dx));
      const ny = Math.max(0, Math.min(MAP_H - 1, cur.y + dy));
      cb.onHover(nx, ny);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cb.onTile(cur.x, cur.y);
    } else if (e.key === 'Escape') {
      cb.onCancel();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      cb.onCycle();
    }
  });
  void TILE;
}
