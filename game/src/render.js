// Canvas rendering: terrain with readable textures, move/attack overlays
// that never hide the board, distinct unit silhouettes per class, HP bars,
// floating damage numbers and the keyboard cursor.
import { MAP_W, MAP_H } from './data-maps.js';
import { classOf, isAlive } from './data-units.js';
import { key } from './board.js';

export const TILE = 72;
export const BOARD_W = MAP_W * TILE;
export const BOARD_H = MAP_H * TILE;

const TEAM_RING = { player: '#f2c14e', enemy: '#e04a3a' };

function drawTerrainTile(ctx, ch, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const base = { '.': '#cdbb96', F: '#5e8c5a', H: '#b09a6b', '~': '#5b93b8', B: '#e3c878', '#': '#6e675e' }[ch];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(px, py, TILE, TILE); }
  ctx.strokeStyle = 'rgba(60,45,25,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  ctx.save();
  ctx.translate(px, py);
  if (ch === '.') {
    ctx.strokeStyle = 'rgba(120,95,55,0.35)';
    ctx.beginPath();
    ctx.moveTo(10, 54); ctx.lineTo(28, 46); ctx.lineTo(44, 52);
    ctx.moveTo(38, 16); ctx.lineTo(56, 22);
    ctx.stroke();
  } else if (ch === 'F') {
    for (const [tx, ty, s] of [[20, 44, 1], [46, 36, 1.25], [34, 56, 0.85]]) {
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(tx - 2, ty, 4, 10);
      ctx.fillStyle = '#2f5d33';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 26 * s); ctx.lineTo(tx - 13 * s, ty + 2); ctx.lineTo(tx + 13 * s, ty + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c7a42';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 26 * s); ctx.lineTo(tx - 8 * s, ty - 6); ctx.lineTo(tx + 8 * s, ty - 6);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(90,70,40,0.65)';
    ctx.lineWidth = 3;
    for (const [ox, oy] of [[0, 0], [0, 16]]) {
      ctx.beginPath();
      ctx.moveTo(12, 46 + oy); ctx.lineTo(36, 26 + oy); ctx.lineTo(60, 46 + oy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,244,200,0.5)';
    ctx.beginPath(); ctx.arc(36, 24, 4, 0, Math.PI * 2); ctx.fill();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(230,245,255,0.75)';
    ctx.lineWidth = 2.5;
    for (let r = 0; r < 3; r++) {
      const wy = 18 + r * 18 + Math.sin(t / 500 + x + r) * 2;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = 8 + i * 14;
        const yy = wy + (i % 2 ? -3 : 3);
        i === 0 ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.strokeStyle = '#a87f2a'; ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, TILE - 10, TILE - 10);
    ctx.fillStyle = '#7a5a20';
    ctx.fillRect(34, 8, 4, 52);
    ctx.fillStyle = '#c9403d';
    ctx.beginPath();
    ctx.moveTo(38, 10); ctx.lineTo(62, 17); ctx.lineTo(38, 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(46, 17.5, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (ch === '#') {
    ctx.fillStyle = '#7d756a';
    ctx.fillRect(6, 18, 60, 44);
    ctx.fillStyle = '#8d8478';
    ctx.fillRect(6, 18, 60, 10);
    ctx.strokeStyle = 'rgba(40,35,30,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 40); ctx.lineTo(66, 40);
    ctx.moveTo(26, 18); ctx.lineTo(26, 40); ctx.moveTo(48, 40); ctx.lineTo(48, 62);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOverlays(ctx, state, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 260);
  if (state.attackPreview) {
    for (const k of state.attackPreview) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(224,74,58,0.16)';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.strokeStyle = 'rgba(224,74,58,0.75)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (state.moveTiles) {
    for (const node of state.moveTiles.values()) {
      ctx.fillStyle = `rgba(64,140,255,${0.30 + pulse * 0.10})`;
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(180,220,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (state.abilityTiles) {
    for (const k of state.abilityTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(155,89,255,0.28)';
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(210,180,255,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of state.pathPreview.slice(1)) {
      ctx.beginPath();
      ctx.arc(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2266cc'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
  if (state.splashPreview) {
    for (const p of state.splashPreview) {
      ctx.fillStyle = 'rgba(255,110,30,0.55)';
      ctx.fillRect(p.x * TILE + 3, p.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x * TILE + 3, p.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // Target markers on units that can be attacked right now.
  if (state.targetIds && state.targetIds.size) {
    ctx.strokeStyle = '#ff3b2f';
    ctx.lineWidth = 3.5;
    for (const u of state.units) {
      if (!state.targetIds.has(u.id) || !isAlive(u)) continue;
      const cx = u.x * TILE + TILE / 2, cy = u.y * TILE + TILE / 2;
      const r = 30 + pulse * 4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * r, cy + sy * (r - 12));
        ctx.lineTo(cx + sx * r, cy + sy * r);
        ctx.lineTo(cx + sx * (r - 12), cy + sy * r);
        ctx.stroke();
      }
    }
  }
  if (state.cursor) {
    const { x, y } = state.cursor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = '#173a5e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x * TILE + 6, y * TILE + 6, TILE - 12, TILE - 12);
  }
}

function drawUnit(ctx, state, unit, t) {
  const c = classOf(unit);
  const cx = (unit.px + 0.5) * TILE + unit.lungeX;
  const cy = (unit.py + 0.5) * TILE + unit.lungeY;
  const bob = state.currentId === unit.id ? Math.sin(t / 220) * 2.5 : 0;
  const big = unit.cls === 'bellwarden' ? 1.22 : 1;

  ctx.save();
  if (unit.acted && state.currentId !== unit.id) ctx.globalAlpha = 0.55;
  // Shadow + team ring: gold = your company, red = drowned court.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 24 * big, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = TEAM_RING[unit.team];
  ctx.lineWidth = state.currentId === unit.id ? 5 : 3.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 25 * big, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (state.currentId === unit.id) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const ay = cy - 46 * big + bob;
    ctx.moveTo(cx - 9, ay); ctx.lineTo(cx + 9, ay); ctx.lineTo(cx, ay + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#173a5e'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  ctx.translate(cx, cy + bob);
  ctx.scale(big, big);
  const skin = '#f0c8a0';
  const dark = 'rgba(0,0,0,0.35)';

  const cloak = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(w, h); ctx.lineTo(-w, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
  };
  const head = (y = -28) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.stroke();
  };

  if (c.shape === 'rider') {
    // Horse body, neck, legs; rider with couched lance.
    ctx.fillStyle = unit.team === 'player' ? '#8a6242' : '#4e4238';
    ctx.beginPath(); ctx.ellipse(-2, 12, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, 6); ctx.lineTo(28, -10); ctx.lineTo(34, -4); ctx.lineTo(22, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = unit.team === 'player' ? '#75522f' : '#3c332a';
    for (const lx of [-18, -8, 10, 18]) {
      ctx.beginPath(); ctx.moveTo(lx, 20); ctx.lineTo(lx + 2, 32); ctx.stroke();
    }
    ctx.fillStyle = c.color;
    ctx.fillRect(-10, -16, 15, 22);
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.strokeRect(-10, -16, 15, 22);
    head(-24);
    ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(34, -22); ctx.stroke();
    ctx.fillStyle = c.accent;
    ctx.beginPath(); ctx.moveTo(34, -22); ctx.lineTo(24, -24); ctx.lineTo(28, -15); ctx.closePath(); ctx.fill();
  } else if (c.shape === 'boss') {
    cloak(24, 28, c.color);
    // The great bell she carries above her shoulders.
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo(-16, -18); ctx.quadraticCurveTo(0, -44, 16, -18);
    ctx.lineTo(19, -12); ctx.lineTo(-19, -12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8a6d14';
    ctx.beginPath(); ctx.arc(0, -8, 5, 0, Math.PI * 2); ctx.fill();
    head(-2);
    ctx.fillStyle = c.accent;
    ctx.fillRect(-14, 8, 28, 6);
  } else if (c.shape === 'banner') {
    cloak(17, 27, c.color);
    head();
    ctx.fillStyle = c.accent; // shield
    ctx.beginPath();
    ctx.moveTo(-24, -8); ctx.lineTo(-8, -8); ctx.lineTo(-8, 12); ctx.lineTo(-16, 22); ctx.lineTo(-24, 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#7a5a20'; ctx.lineWidth = 4; // banner pole
    ctx.beginPath(); ctx.moveTo(16, 26); ctx.lineTo(16, -40); ctx.stroke();
    ctx.fillStyle = '#c9403d';
    ctx.beginPath(); ctx.moveTo(16, -40); ctx.lineTo(38, -33); ctx.lineTo(16, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(24, -32, 4, 0, Math.PI * 2); ctx.fill();
  } else if (c.shape === 'bow') {
    cloak(15, 27, c.color);
    head();
    ctx.fillStyle = c.color; // hood
    ctx.beginPath(); ctx.arc(0, -30, 11, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 4; // bow arc
    ctx.beginPath(); ctx.arc(12, -6, 20, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(12 + 20 * Math.cos(-1.25), -6 + 20 * Math.sin(-1.25));
    ctx.lineTo(12 + 20 * Math.cos(1.25), -6 + 20 * Math.sin(1.25));
    ctx.stroke();
    ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 2.5; // arrow
    ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(30, -6); ctx.stroke();
  } else if (c.shape === 'robe') {
    cloak(19, 28, c.color);
    head(-26);
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(0, -28, 12, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c.accent; // glowing tide orb
    ctx.shadowColor = c.accent; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(17, -14, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = c.accent; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(17, -14, 12, 0.4, 2.4); ctx.stroke();
  } else if (c.shape === 'medic') {
    cloak(16, 27, c.color);
    head();
    ctx.fillStyle = c.accent; // red cross
    ctx.fillRect(-3, -14, 6, 18);
    ctx.fillRect(-9, -8, 18, 6);
    ctx.fillStyle = '#8a6242'; // satchel
    ctx.fillRect(10, 6, 13, 12);
    ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.strokeRect(10, 6, 13, 12);
  } else { // blade
    cloak(16, 27, c.color);
    head();
    ctx.fillStyle = '#3a3a42'; // helm
    ctx.beginPath(); ctx.arc(0, -30, 10, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = 5; // greatsword
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(30, -26); ctx.stroke();
    ctx.strokeStyle = '#7a5a20'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(16, 12); ctx.stroke();
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // HP bar with numbers — must stay readable when the sheet is shrunk.
  const bw = 56, bx = cx - bw / 2, by = cy + 34;
  ctx.fillStyle = 'rgba(10,15,20,0.85)';
  ctx.fillRect(bx - 2, by - 2, bw + 4, 15);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84e' : frac > 0.25 ? '#e8b93e' : '#e04a3a';
  ctx.fillRect(bx, by, bw * frac, 11);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, by + 10);

  // Class letter badge.
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(cx + 27, cy - 26, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(c.letter, cx + 27, cy - 21.5);

  if (unit.cooldown > 0) {
    ctx.fillStyle = 'rgba(20,10,40,0.85)';
    ctx.beginPath(); ctx.arc(cx - 27, cy - 26, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b79bff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e4d8ff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(String(unit.cooldown), cx - 27, cy - 22);
  }
}

export function drawScene(ctx, state, t) {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) drawTerrainTile(ctx, state.grid[y][x], x, y, t);
  }
  drawOverlays(ctx, state, t);
  const sorted = [...state.units].filter(isAlive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, u, t);
  // Projectiles in flight.
  for (const p of state.projectiles) {
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1100);
    ctx.font = `900 ${f.big ? 34 : 26}px system-ui, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,15,20,0.9)';
    const fx = (f.x + 0.5) * TILE, fy = f.y * TILE + 6 - f.age / 22;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  void key;
}
