// Saltbanner — game orchestration: screens, speed-ordered turn queue,
// player commands, enemy turns, animation sequencing and screenshot staging.
import { CLASSES, PLAYER_NAMES, makeUnit, resetUnitIds, classOf, isAlive } from './data-units.js';
import { MAPS, TERRAIN } from './data-maps.js';
import { key, unitAt, livingUnits, reachableTiles, attackPreviewTiles,
  targetsFrom, abilityTiles, terrainAt, terrainChar, manhattan } from './board.js';
import { combatForecast, resolveCombat, resolveSplash, splashVictims,
  resolveHeal, HEAL_AMOUNT } from './combat.js';
import { planEnemyTurn, unitById } from './ai.js';
import { drawScene } from './render.js';
import { attachInput } from './input.js';
import { createRng } from './rng.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const state = {
  screen: 'title', difficulty: 'standard', seed: params.get('seed') || 'saltbanner',
  rng: createRng(params.get('seed') || 'saltbanner'),
  mapIndex: 0, map: MAPS[0], grid: MAPS[0].rows.map((r) => r.split('')),
  units: [], queue: [], turnPos: 0, round: 1, currentId: null,
  phase: 'idle', busy: false, hasMoved: false, startPos: null,
  moveTiles: null, attackPreview: null, abilityTiles: null, targetIds: new Set(),
  pathPreview: null, splashPreview: null, cursor: null, hoverTile: null,
  inspectId: null, pending: null, forecast: null,
  logLines: [], floaters: [], projectiles: [], shake: 0,
  stats: { dealt: 0, defeats: 0, bonus: 0 }, overlayMode: null,
};

const currentUnit = () => state.units.find((u) => u.id === state.currentId) || null;
const inspectUnit = () => state.units.find((u) => u.id === state.inspectId) || currentUnit();

function log(msg, cls = 'info') {
  state.logLines.push({ msg, cls });
  if (state.logLines.length > 30) state.logLines.shift();
  $('log').innerHTML = state.logLines.slice(-5)
    .map((l) => `<div class="${l.cls}">${l.msg}</div>`).join('');
}

let bannerTimer = null;
function showBanner(text, sub = '', ms = 1500) {
  const el = $('phase-banner');
  el.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
function hideBanner() { $('phase-banner').classList.add('hidden'); }

// ---------------------------------------------------------------- setup
function setupBattle(mapIndex, carryHp = null) {
  resetUnitIds();
  state.mapIndex = mapIndex;
  state.map = MAPS[mapIndex];
  state.grid = state.map.rows.map((r) => r.split(''));
  state.units = [];
  state.round = 1;
  state.logLines = [];
  $('log').innerHTML = '';
  for (const [cls, x, y] of state.map.players) {
    const u = makeUnit(cls, 'player', PLAYER_NAMES[cls], x, y);
    if (carryHp && carryHp[cls] != null) u.hp = Math.max(1, Math.min(u.maxHp, carryHp[cls]));
    state.units.push(u);
  }
  const diff = { story: { hp: 0.8, atk: -2 }, standard: { hp: 1, atk: 0 }, hard: { hp: 1.2, atk: 2 } }[state.difficulty];
  for (const [cls, x, y] of state.map.enemies) {
    const u = makeUnit(cls, 'enemy', CLASSES[cls].name, x, y);
    u.maxHp = Math.round(u.maxHp * diff.hp);
    u.hp = u.maxHp;
    u.atkMod = diff.atk;
    state.units.push(u);
  }
  buildQueue();
  state.turnPos = 0;
  state.phase = 'idle';
  state.forecast = null;
  state.pending = null;
  clearOverlays();
}

function buildQueue() {
  state.queue = livingUnits(state)
    .sort((a, b) => classOf(b).spd - classOf(a).spd ||
      (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1))
    .map((u) => u.id);
  for (const u of state.units) u.acted = false;
}

function clearOverlays() {
  state.moveTiles = null;
  state.attackPreview = null;
  state.abilityTiles = null;
  state.targetIds = new Set();
  state.pathPreview = null;
  state.splashPreview = null;
}

// ---------------------------------------------------------------- panels
function refreshPanels() {
  $('map-title').textContent = state.map.name;
  $('objective').textContent = state.map.objective;
  $('round-label').textContent = `Round ${state.round}`;
  const cur = currentUnit();
  $('phase-label').textContent = !cur ? '—'
    : cur.team === 'player' ? `${cur.name}'s turn — your move` : `${cur.name}'s turn — enemy`;

  // Turn-order strip: fastest first, current ringed, acted greyed.
  $('turn-strip').innerHTML = state.queue.map((id, i) => {
    const u = state.units.find((x) => x.id === id);
    if (!u) return '';
    const c = classOf(u);
    const cls = ['turn-chip', u.team,
      id === state.currentId ? 'current' : '',
      u.acted && id !== state.currentId ? 'acted' : '',
      !isAlive(u) ? 'dead' : ''].join(' ');
    const arrow = i < state.queue.length - 1 ? '<span class="turn-arrow">›</span>' : '';
    return `<div class="${cls}" title="${u.name} · ${c.name} · SPD ${c.spd}">
      <div class="chip-face" style="background:${c.color}">${c.letter}</div>
      <div class="chip-name">${u.name.split(' ')[0]}</div></div>${arrow}`;
  }).join('');

  const u = inspectUnit();
  if (u) {
    const c = classOf(u);
    const range = c.minR === c.maxR ? c.maxR : `${c.minR}-${c.maxR}`;
    const cd = c.ability && u.cooldown > 0 ? ` · ${c.ability.name} ready in ${u.cooldown}` : '';
    $('unit-card').className = u.team;
    $('unit-card').innerHTML = `
      <div class="uc-head">
        <div class="uc-face" style="background:${c.color}">${c.letter}</div>
        <div><div class="uc-name">${u.name}</div>
        <div class="uc-role">${c.name} · ${c.role}${u.team === 'enemy' ? ' · ENEMY' : ''}</div></div>
      </div>
      <div class="uc-hpbar"><div class="uc-hpfill" style="width:${(u.hp / u.maxHp) * 100}%"></div></div>
      <div class="uc-stats"><span>HP <b>${u.hp}/${u.maxHp}</b></span><span>MOV <b>${c.move}</b></span>
      <span>RNG <b>${range}</b></span><span>ATK <b>${c.atk + (u.atkMod || 0)}</b></span>
      <span>DEF <b>${c.def}</b></span><span>SPD <b>${c.spd}</b></span></div>
      <div class="uc-desc">${c.desc}${cd}</div>`;
  }

  renderActionPanel();
  renderForecastPanel();
  renderTerrainInfo();
}

function actionButtons(unit) {
  const c = classOf(unit);
  const targets = targetsFrom(state, unit, unit.x, unit.y);
  const btns = [];
  btns.push(`<button data-act="attack" class="primary" ${targets.length ? '' : 'disabled'}>⚔ Attack${targets.length ? ` (${targets.length})` : ''}</button>`);
  if (c.ability) {
    const ready = unit.cooldown <= 0;
    const cls = c.ability.id === 'mend' ? 'heal' : 'ability';
    btns.push(`<button data-act="ability" class="${cls}" ${ready ? '' : 'disabled'}>✦ ${c.ability.name}${ready ? '' : ` (${unit.cooldown})`}</button>`);
  }
  if (state.map.type === 'seize' && terrainChar(state, unit.x, unit.y) === 'B') {
    btns.push('<button data-act="seize" class="primary">⚑ SEIZE THE BANNER</button>');
  }
  if (state.hasMoved) btns.push('<button data-act="undo">↩ Undo move</button>');
  btns.push('<button data-act="wait">Wait ⏎</button>');
  return btns.join('');
}

function renderActionPanel() {
  const el = $('action-panel');
  const cur = currentUnit();
  if (state.screen !== 'battle' || !cur) {
    el.innerHTML = '<div class="ap-title">COMMAND</div><div class="ap-hint">Units act in speed order, fastest first — watch the strip above.</div>';
    return;
  }
  if (cur.team === 'enemy' || state.phase === 'anim') {
    el.innerHTML = `<div class="ap-title">${cur.team === 'enemy' ? 'ENEMY TURN' : 'RESOLVING…'}</div>
      <div class="ap-hint">${cur.name} (${classOf(cur).name}) is acting. Hold the line…</div>`;
    return;
  }
  if (state.phase === 'target') {
    const what = state.pending?.type === 'ability'
      ? (classOf(cur).ability.id === 'mend' ? 'Choose an ally to mend' : 'Choose a splash tile — foes on and beside it burn')
      : 'Choose a target in the red brackets';
    el.innerHTML = `<div class="ap-title">${cur.name.toUpperCase()} — TARGETING</div>
      <div class="ap-buttons"><button data-act="cancel">✕ Cancel (Esc)</button></div>
      <div class="ap-hint">${what}. Hover to preview, click to see the forecast.</div>`;
    return;
  }
  if (state.phase === 'forecast') {
    el.innerHTML = `<div class="ap-title">${cur.name.toUpperCase()} — CONFIRM?</div>
      <div class="ap-hint">Check the forecast below, then strike — or cancel and rethink.</div>`;
    return;
  }
  const hint = state.phase === 'move'
    ? 'Click a <b>blue tile</b> to move (white dots = path). Red-edged tiles are where you could strike after moving. Or attack from here.'
    : 'Moved. Now attack, use an ability, seize, undo, or wait.';
  el.innerHTML = `<div class="ap-title">${cur.name.toUpperCase()} — YOUR MOVE</div>
    <div class="ap-buttons">${actionButtons(cur)}</div>
    <div class="ap-hint">${hint}</div>`;
}

function renderForecastPanel() {
  const el = $('forecast-panel');
  const f = state.forecast;
  if (!f) { el.style.display = 'none'; el.innerHTML = ''; return; }
  el.style.display = '';
  if (f.kind === 'attack') {
    const atk = unitById(state, f.attackerId), def = unitById(state, f.defenderId);
    const { strike, counter, lethal } = f.fc;
    el.innerHTML = `<div class="fc-title">⚔ FORECAST — ${atk.name} → ${def.name}</div>
      <div class="fc-row"><span>Damage</span><span class="big">${strike.dmg}${lethal ? ' 💀 LETHAL' : ''}</span></div>
      <div class="fc-row"><span>Hit / Crit</span><span class="big">${strike.hit}% / ${strike.crit}%</span></div>
      <div class="fc-row"><span>${def.name} HP</span><span>${def.hp} → ${Math.max(0, def.hp - strike.dmg)}</span></div>
      ${counter
        ? `<div class="fc-row"><span>Counterattack</span><span class="big">${counter.dmg} dmg · ${counter.hit}%</span></div>`
        : '<div class="fc-row"><span>Counterattack</span><span>none</span></div>'}
      <div class="fc-notes">${strike.notes.length ? strike.notes.join(' · ') : 'No terrain modifiers.'}</div>
      <div class="fc-buttons"><button data-act="confirm" class="confirm">⚔ Strike!</button>
      <button data-act="cancel">Cancel</button></div>`;
  } else if (f.kind === 'splash') {
    const caster = currentUnit();
    const names = f.victims.map((v) => `${v.name} (${v.hp}→${Math.max(0, v.hp - f.amount)})`).join(', ') || 'no one';
    el.innerHTML = `<div class="fc-title">✦ ${classOf(caster).ability.name.toUpperCase()} — SPLASH</div>
      <div class="fc-row"><span>Damage (no miss)</span><span class="big">${f.amount} to ${f.victims.length}</span></div>
      <div class="fc-notes">Hits: ${names}. Then ${classOf(caster).ability.cooldown}-round cooldown.</div>
      <div class="fc-buttons"><button data-act="confirm" class="confirm">✦ Unleash!</button>
      <button data-act="cancel">Cancel</button></div>`;
  } else if (f.kind === 'heal') {
    const target = unitById(state, f.targetId);
    const amount = Math.min(HEAL_AMOUNT, target.maxHp - target.hp);
    el.innerHTML = `<div class="fc-title">✚ MEND — ${target.name}</div>
      <div class="fc-row"><span>Restores</span><span class="big">+${amount} HP</span></div>
      <div class="fc-row"><span>${target.name} HP</span><span>${target.hp} → ${target.hp + amount}</span></div>
      <div class="fc-buttons"><button data-act="confirm" class="confirm">✚ Mend</button>
      <button data-act="cancel">Cancel</button></div>`;
  }
}

function renderTerrainInfo() {
  const t = state.hoverTile || (currentUnit() ? { x: currentUnit().x, y: currentUnit().y } : null);
  if (!t) { $('terrain-info').innerHTML = ''; return; }
  const terr = terrainAt(state, t.x, t.y);
  const occ = unitAt(state, t.x, t.y);
  $('terrain-info').innerHTML = `<b>${terr.name}</b>${occ ? ` — ${occ.name} (${occ.hp}/${occ.maxHp} HP)` : ''}<br>${terr.desc}`;
}

// ---------------------------------------------------------------- turns
function beginBattle() {
  state.screen = 'battle';
  hideOverlay();
  log(state.map.intro, 'info');
  showBanner(state.map.name.split('—')[1]?.trim() || state.map.name, state.map.objective, 1700);
  startUnitTurn(unitById(state, state.queue[0]));
}

function startUnitTurn(unit) {
  if (!unit) return;
  state.currentId = unit.id;
  state.inspectId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.hoverTile = { x: unit.x, y: unit.y };
  unit.tilesMoved = 0;
  state.hasMoved = false;
  state.startPos = { x: unit.x, y: unit.y };
  state.pending = null;
  state.forecast = null;
  clearOverlays();
  if (unit.cooldown > 0) unit.cooldown--;
  if (terrainChar(state, unit.x, unit.y) === 'B' && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp);
    unit.hp += healed;
    addFloater(unit, `+${healed}`, '#8fe07f');
    log(`${unit.name} rests under the banner (+${healed} HP).`, 'good');
  }
  if (unit.team === 'player') {
    state.phase = 'move';
    computeMoveOverlays(unit);
    sfx.turn();
  } else {
    state.phase = 'enemy';
    refreshPanels();
    setTimeout(() => { if (state.screen === 'battle' && state.currentId === unit.id) enemyTurn(unit); }, 700);
    return;
  }
  refreshPanels();
}

function computeMoveOverlays(unit) {
  state.moveTiles = reachableTiles(state, unit);
  state.attackPreview = attackPreviewTiles(state, unit, state.moveTiles);
  state.targetIds = new Set(targetsFrom(state, unit, unit.x, unit.y).map((u) => u.id));
  state.pathPreview = null;
}

function endTurn(unit) {
  unit.acted = true;
  clearOverlays();
  state.forecast = null;
  state.pending = null;
  if (checkBattleEnd()) { refreshPanels(); return; }
  let next = null;
  for (let i = state.turnPos + 1; i < state.queue.length; i++) {
    const u = unitById(state, state.queue[i]);
    if (u) { state.turnPos = i; next = u; break; }
  }
  if (!next) {
    state.round++;
    buildQueue();
    state.turnPos = 0;
    next = unitById(state, state.queue[0]);
    showBanner(`Round ${state.round}`, 'Fastest units act first', 1200);
    log(`— Round ${state.round} —`, 'info');
  }
  refreshPanels();
  startUnitTurn(next);
}

function checkBattleEnd() {
  const players = livingUnits(state, 'player');
  const enemies = livingUnits(state, 'enemy');
  const boss = state.units.find((u) => u.cls === 'bellwarden');
  if (players.length === 0) { showDefeat(); return true; }
  if (enemies.length === 0 || (state.map.type === 'boss' && boss && !isAlive(boss))) {
    showVictory();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- animation
function addFloater(unit, text, color, big = false) {
  state.floaters.push({ x: unit.x, y: unit.y, text, color, big, age: 0 });
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  sfx.move();
  for (const step of path.slice(1)) {
    const sx = unit.px, sy = unit.py;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / 135);
        unit.px = sx + (step.x - sx) * k;
        unit.py = sy + (step.y - sy) * k;
        if (k < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.px = unit.x; unit.py = unit.y;
}

async function animateStrike(event) {
  const { actor, target } = event;
  const dist = manhattan(actor.x, actor.y, target.x, target.y);
  if (dist > 1) {
    const proj = { x: actor.x, y: actor.y, color: classOf(actor).accent };
    state.projectiles.push(proj);
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / 280);
        proj.x = actor.x + (target.x - actor.x) * k;
        proj.y = actor.y + (target.y - actor.y) * k - Math.sin(k * Math.PI) * 0.7;
        if (k < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
    state.projectiles = state.projectiles.filter((p) => p !== proj);
  } else {
    const dx = Math.sign(target.x - actor.x) * 16, dy = Math.sign(target.y - actor.y) * 16;
    actor.lungeX = dx; actor.lungeY = dy;
    await sleep(150);
    actor.lungeX = 0; actor.lungeY = 0;
  }
  if (event.hit) {
    addFloater(target, event.crit ? `CRIT −${event.dmg}` : `−${event.dmg}`,
      event.crit ? '#ffd23e' : '#ffffff', event.crit);
    if (event.crit) { state.shake = 9; sfx.crit(); } else sfx.hit();
    if (actor.team === 'player') state.stats.dealt += event.dmg;
  } else {
    addFloater(target, 'MISS', '#9fc3d8');
    sfx.miss();
  }
  const verb = event.counter ? 'counters' : 'attacks';
  log(`${actor.name} ${verb} ${target.name}: ${event.hit ? `${event.dmg} damage${event.crit ? ' (crit!)' : ''}` : event.reason}.`,
    actor.team === 'player' ? (event.hit ? 'good' : 'info') : (event.hit ? 'bad' : 'info'));
  if (event.died) {
    addFloater(target, 'DOWN', '#ff6b5e', true);
    sfx.death();
    log(`${target.name} is down!`, target.team === 'enemy' ? 'good' : 'bad');
    if (target.team === 'enemy') state.stats.defeats++;
  }
  refreshPanels();
  await sleep(460);
}

// ---------------------------------------------------------------- player actions
async function playerMove(unit, node) {
  state.busy = true;
  state.phase = 'anim';
  clearOverlays();
  refreshPanels();
  unit.tilesMoved = node.path.length - 1;
  await animateMove(unit, node.path);
  state.hasMoved = true;
  state.busy = false;
  state.phase = 'menu';
  state.targetIds = new Set(targetsFrom(state, unit, unit.x, unit.y).map((u) => u.id));
  state.cursor = { x: unit.x, y: unit.y };
  refreshPanels();
}

function openAttackForecast(unit, target) {
  state.forecast = { kind: 'attack', attackerId: unit.id, defenderId: target.id,
    fc: combatForecast(state, unit, target) };
  state.phase = 'forecast';
  state.targetIds = new Set([target.id]);
  state.moveTiles = null;
  state.attackPreview = null;
  state.pathPreview = null;
  sfx.select();
  refreshPanels();
}

function chooseAttack(unit) {
  const targets = targetsFrom(state, unit, unit.x, unit.y);
  if (!targets.length) return;
  state.pending = { type: 'attack' };
  state.phase = 'target';
  state.moveTiles = null;
  state.attackPreview = null;
  state.targetIds = new Set(targets.map((u) => u.id));
  sfx.select();
  refreshPanels();
}

function chooseAbility(unit) {
  const ability = classOf(unit).ability;
  if (!ability || unit.cooldown > 0) return;
  state.pending = { type: 'ability' };
  state.phase = 'target';
  state.moveTiles = null;
  state.attackPreview = null;
  state.abilityTiles = abilityTiles(state, unit, ability.range);
  if (ability.id === 'mend') {
    state.targetIds = new Set(livingUnits(state, 'player')
      .filter((u) => manhattan(unit.x, unit.y, u.x, u.y) <= ability.range && u.hp < u.maxHp)
      .map((u) => u.id));
  } else {
    state.targetIds = new Set(livingUnits(state, 'enemy')
      .filter((u) => manhattan(unit.x, unit.y, u.x, u.y) <= ability.range)
      .map((u) => u.id));
  }
  sfx.select();
  refreshPanels();
}

function backToCommand(unit) {
  state.forecast = null;
  state.pending = null;
  state.abilityTiles = null;
  state.splashPreview = null;
  if (state.hasMoved) {
    state.phase = 'menu';
    state.targetIds = new Set(targetsFrom(state, unit, unit.x, unit.y).map((u) => u.id));
  } else {
    state.phase = 'move';
    computeMoveOverlays(unit);
  }
  refreshPanels();
}

async function confirmForecast(unit) {
  const f = state.forecast;
  if (!f || state.busy) return;
  state.busy = true;
  state.phase = 'anim';
  state.forecast = null;
  clearOverlays();
  refreshPanels();
  if (f.kind === 'attack') {
    const target = unitById(state, f.defenderId);
    const events = resolveCombat(state, unit, target);
    for (const ev of events) await animateStrike(ev);
  } else if (f.kind === 'splash') {
    const ability = classOf(unit).ability;
    const amount = ability.id === 'belltoll' ? 9 : 8;
    sfx.splash();
    state.shake = 7;
    const events = resolveSplash(state, unit, f.tx, f.ty, amount);
    unit.cooldown = ability.cooldown;
    log(`${unit.name} unleashes ${ability.name} — ${events.length} foe(s) caught!`,
      unit.team === 'player' ? 'good' : 'bad');
    for (const ev of events) {
      addFloater(ev.target, `−${ev.dmg}`, '#ffb35e', true);
      if (unit.team === 'player') state.stats.dealt += ev.dmg;
      if (ev.died) {
        addFloater(ev.target, 'DOWN', '#ff6b5e', true);
        if (ev.target.team === 'enemy') state.stats.defeats++;
      }
    }
    refreshPanels();
    await sleep(650);
  } else if (f.kind === 'heal') {
    const target = unitById(state, f.targetId);
    const amount = resolveHeal(unit, target);
    sfx.heal();
    addFloater(target, `+${amount}`, '#8fe07f', true);
    log(`${unit.name} mends ${target.name} (+${amount} HP).`, 'good');
    refreshPanels();
    await sleep(550);
  }
  state.busy = false;
  endTurn(unit);
}

// ---------------------------------------------------------------- enemy AI turn
async function enemyTurn(unit) {
  if (state.busy) return;
  state.busy = true;
  state.phase = 'anim';
  refreshPanels();
  await sleep(320);
  const plan = planEnemyTurn(state, unit);
  if (plan) {
    unit.tilesMoved = plan.moved;
    await animateMove(unit, plan.path);
    if (plan.action?.type === 'attack') {
      const target = unitById(state, plan.action.targetId);
      if (target) {
        const events = resolveCombat(state, unit, target);
        for (const ev of events) await animateStrike(ev);
      }
    } else if (plan.action?.type === 'ability') {
      const ability = classOf(unit).ability;
      const amount = ability.id === 'belltoll' ? 9 : 8;
      sfx.splash();
      state.shake = 7;
      const events = resolveSplash(state, unit, plan.action.tx, plan.action.ty, amount);
      unit.cooldown = ability.cooldown;
      log(`${unit.name} unleashes ${ability.name} — ${events.length} of yours caught!`, 'bad');
      for (const ev of events) {
        addFloater(ev.target, `−${ev.dmg}`, '#ffb35e', true);
        if (ev.died) addFloater(ev.target, 'DOWN', '#ff6b5e', true);
      }
      refreshPanels();
      await sleep(650);
    } else if (plan.action?.type === 'heal') {
      const target = unitById(state, plan.action.targetId);
      if (target) {
        const amount = resolveHeal(unit, target);
        sfx.heal();
        addFloater(target, `+${amount}`, '#8fe07f', true);
        log(`${unit.name} mends ${target.name} (+${amount} HP).`, 'bad');
        refreshPanels();
        await sleep(550);
      }
    } else {
      log(`${unit.name} advances.`, 'info');
      await sleep(240);
    }
  }
  state.busy = false;
  endTurn(unit);
}

// ---------------------------------------------------------------- input callbacks
function onHover(x, y) {
  if (x === null) { state.pathPreview = null; state.splashPreview = null; return; }
  if (state.cursor?.x === x && state.cursor?.y === y && state.hoverTile) {
    // still refresh path preview below
  }
  state.cursor = { x, y };
  state.hoverTile = { x, y };
  const occ = unitAt(state, x, y);
  if (occ) state.inspectId = occ.id;
  const cur = currentUnit();
  state.pathPreview = null;
  state.splashPreview = null;
  if (cur && cur.team === 'player' && !state.busy) {
    if (state.phase === 'move' && state.moveTiles?.has(key(x, y))) {
      state.pathPreview = state.moveTiles.get(key(x, y)).path;
    }
    if (state.phase === 'target' && state.pending?.type === 'ability' &&
        classOf(cur).ability.id !== 'mend' && state.abilityTiles?.has(key(x, y))) {
      state.splashPreview = [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]
        .filter((p) => p.x >= 0 && p.y >= 0 && p.x < 12 && p.y < 9);
    }
  }
  refreshPanels();
}

function onTile(x, y) {
  state.cursor = { x, y };
  state.hoverTile = { x, y };
  const occ = unitAt(state, x, y);
  if (occ) state.inspectId = occ.id;
  const cur = currentUnit();
  if (state.screen !== 'battle' || state.busy || !cur || cur.team !== 'player') {
    refreshPanels();
    return;
  }
  if (state.phase === 'move') {
    if (occ && occ.team === 'enemy' && state.targetIds.has(occ.id)) {
      openAttackForecast(cur, occ);
    } else if (state.moveTiles?.has(key(x, y)) && !(x === cur.x && y === cur.y)) {
      playerMove(cur, state.moveTiles.get(key(x, y)));
    } else refreshPanels();
  } else if (state.phase === 'menu') {
    if (occ && occ.team === 'enemy' && state.targetIds.has(occ.id)) openAttackForecast(cur, occ);
    else refreshPanels();
  } else if (state.phase === 'target') {
    const ability = classOf(cur).ability;
    if (state.pending.type === 'attack') {
      if (occ && state.targetIds.has(occ.id)) openAttackForecast(cur, occ);
    } else if (ability.id === 'mend') {
      if (occ && state.targetIds.has(occ.id)) {
        state.forecast = { kind: 'heal', targetId: occ.id };
        state.phase = 'forecast';
        refreshPanels();
      }
    } else if (state.abilityTiles?.has(key(x, y))) {
      const victims = splashVictims(state, cur, x, y);
      state.forecast = { kind: 'splash', tx: x, ty: y, victims,
        amount: ability.id === 'belltoll' ? 9 : 8 };
      state.phase = 'forecast';
      state.splashPreview = [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]
        .filter((p) => p.x >= 0 && p.y >= 0 && p.x < 12 && p.y < 9);
      refreshPanels();
    }
  } else refreshPanels();
}

function onCancel() {
  const cur = currentUnit();
  if (!cur || cur.team !== 'player' || state.busy) return;
  if (state.phase === 'forecast' || state.phase === 'target') backToCommand(cur);
  else if (state.phase === 'menu' && state.hasMoved) undoMove(cur);
}

function undoMove(unit) {
  unit.x = state.startPos.x; unit.y = state.startPos.y;
  unit.px = unit.x; unit.py = unit.y;
  unit.tilesMoved = 0;
  state.hasMoved = false;
  state.phase = 'move';
  computeMoveOverlays(unit);
  sfx.select();
  refreshPanels();
}

function onCycle() {
  const players = livingUnits(state, 'player');
  if (!players.length) return;
  const idx = players.findIndex((u) => u.id === state.inspectId);
  const next = players[(idx + 1) % players.length];
  state.inspectId = next.id;
  state.cursor = { x: next.x, y: next.y };
  state.hoverTile = { x: next.x, y: next.y };
  refreshPanels();
}

// ---------------------------------------------------------------- overlays
function showOverlay(html, mode) {
  state.overlayMode = mode;
  $('overlay-card').innerHTML = html;
  $('overlay').classList.remove('hidden');
}
function hideOverlay() {
  $('overlay').classList.add('hidden');
  state.overlayMode = null;
}

function partyTable() {
  return `<table class="party-table">${state.units.filter((u) => u.team === 'player').map((u) => {
    const c = classOf(u);
    return `<tr><td style="color:${c.accent}">●</td><td>${u.name} · ${c.name}</td>
      <td>${isAlive(u) ? `${u.hp}/${u.maxHp} HP` : 'down (revives at half)'}</td></tr>`;
  }).join('')}</table>`;
}

function showTitle() {
  state.screen = 'title';
  setupBattle(0);
  state.currentId = state.queue[0];
  state.inspectId = state.currentId;
  refreshPanels();
  showOverlay(`
    <div class="ov-kicker">TACTICS OF THE DROWNED COURT</div>
    <h1>SALTBANNER</h1>
    <p>A century ago the tide took the banner-halls. Lead five companions —
    bannerblade, lancerider, longbow, tidecaller and chirurgeon — through
    three flooded maps. Units act in <b>speed order</b>, friend and foe
    interleaved. Forest hides, hills reach, water betrays, and the
    Warden's bell punishes anyone who clusters.</p>
    <div class="diff-row">
      ${['story', 'standard', 'hard'].map((d) =>
        `<button data-act="diff-${d}" class="${state.difficulty === d ? 'selected' : ''}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}
    </div>
    <div class="ov-buttons">
      <button data-act="start" class="primary">⚑ Begin the campaign</button>
      <button data-act="howto">How to play</button>
    </div>
    <p style="font-size:14px;color:#9fc3d8">Mouse or keyboard · Arrows/WASD cursor · Enter confirm · Esc cancel · Tab cycle company</p>
  `, 'title');
}

function showHowto() {
  showOverlay(`
    <h2>How to play</h2>
    <div class="howto">
      <p><b>Turn order:</b> every unit acts once per round, fastest first — the strip
      above the board shows who is next. Gold rings are yours, red rings are the court.</p>
      <p><b>Your move:</b> click a blue tile to move (red edges = where you could strike
      after moving), then Attack, use an Ability, or Wait. You may undo a move
      before acting. Clicking a foe in range opens the forecast directly.</p>
      <p><b>Forecast:</b> damage, hit% and the counterattack are shown before you
      commit, with every terrain modifier explained. Misses are explained in the log.</p>
      <p><b>Combos:</b> Mira's banner gives adjacent allies +10 hit. Tobin charges
      (+1 damage per tile ridden). Sella shoots farther from hills. Ondine's
      Tideburst splashes clusters. Pell mends 12 HP.</p>
      <p><b>Terrain:</b> forest +2 def/+20 evade · hill +1 def, ranged +1 range ·
      shallow water −2 def and slow · banner tile heals 4 · masonry blocks.</p>
      <p><b>Win:</b> rout the court, silence the Warden, then seize the golden banner.</p>
    </div>
    <div class="ov-buttons"><button data-act="close-howto" class="primary">Back</button></div>
  `, 'howto');
}

function showVictory() {
  state.screen = 'over';
  sfx.victory();
  const last = state.mapIndex >= MAPS.length - 1;
  if (last) {
    showOverlay(`
      <div class="ov-kicker">THE HALL IS YOURS</div>
      <h1>⚑ VICTORY</h1>
      <p>The Saltbanner flies over dry stone for the first time in a hundred years.
      The drowned court retreats with the tide.</p>
      ${partyTable()}
      <p>Campaign: ${state.round} rounds on the final map · ${state.stats.defeats} foes defeated ·
      ${state.stats.dealt} damage dealt${state.stats.bonus ? ` · +${state.stats.bonus} daring bonus` : ''}</p>
      <div class="ov-buttons"><button data-act="play-again" class="primary">Play again</button></div>
    `, 'victory');
  } else {
    showOverlay(`
      <div class="ov-kicker">MAP CLEARED</div>
      <h2>⚑ ${state.map.name.split('—')[1]?.trim()} taken!</h2>
      <p>Next: <b>${MAPS[state.mapIndex + 1].name}</b> — ${MAPS[state.mapIndex + 1].objective}.</p>
      ${partyTable()}
      <div class="ov-buttons">
        <button data-act="rest" class="primary">Rest — full heal, then advance</button>
        <button data-act="press">Press on — half heal, +100 daring</button>
      </div>
    `, 'intermission');
  }
  refreshPanels();
}

function showDefeat() {
  state.screen = 'over';
  sfx.defeat();
  showOverlay(`
    <div class="ov-kicker">THE TIDE PREVAILS</div>
    <h1 style="color:#ff9d94">DEFEAT</h1>
    <p>Your company is swept from ${state.map.name.split('—')[1]?.trim() || 'the hall'}.
    The banner sinks… this time.</p>
    ${partyTable()}
    <div class="ov-buttons">
      <button data-act="retry" class="primary">↺ Retry this map</button>
      <button data-act="title">Back to title</button>
    </div>
  `, 'defeat');
  refreshPanels();
}

function carryHpFor(mode) {
  const carry = {};
  for (const u of state.units.filter((x) => x.team === 'player')) {
    if (mode === 'rest') carry[u.cls] = u.maxHp;
    else carry[u.cls] = isAlive(u)
      ? Math.min(u.maxHp, u.hp + Math.ceil((u.maxHp - u.hp) / 2))
      : Math.ceil(u.maxHp / 2);
  }
  return carry;
}

// ---------------------------------------------------------------- button wiring
$('action-panel').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  const cur = currentUnit();
  if (!act || !cur || cur.team !== 'player' || state.busy) return;
  if (act === 'attack') chooseAttack(cur);
  else if (act === 'ability') chooseAbility(cur);
  else if (act === 'undo') undoMove(cur);
  else if (act === 'cancel') backToCommand(cur);
  else if (act === 'wait') { log(`${cur.name} waits.`, 'info'); endTurn(cur); }
  else if (act === 'seize') {
    log(`${cur.name} raises the Saltbanner!`, 'good');
    state.screen = 'over';
    showVictory();
  }
});
$('forecast-panel').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  const cur = currentUnit();
  if (!act || !cur) return;
  if (act === 'confirm') confirmForecast(cur);
  else if (act === 'cancel') backToCommand(cur);
});
$('overlay-card').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  if (act.startsWith('diff-')) { state.difficulty = act.slice(5); showTitle(); }
  else if (act === 'start') {
    state.stats = { dealt: 0, defeats: 0, bonus: 0 };
    state.rng = createRng(state.seed);
    setupBattle(0);
    beginBattle();
  } else if (act === 'howto') showHowto();
  else if (act === 'close-howto') {
    if (state.screen === 'battle') hideOverlay(); else showTitle();
  } else if (act === 'rest' || act === 'press') {
    if (act === 'press') state.stats.bonus += 100;
    const carry = carryHpFor(act);
    setupBattle(state.mapIndex + 1, carry);
    beginBattle();
  } else if (act === 'retry') { setupBattle(state.mapIndex); beginBattle(); }
  else if (act === 'title' || act === 'play-again') showTitle();
});
$('btn-help').addEventListener('click', showHowto);
$('btn-mute').addEventListener('click', (e) => {
  e.target.textContent = sfx.toggleMute() ? '🔇 Muted' : '🔊 Sound';
});
$('btn-restart').addEventListener('click', () => {
  if (state.screen === 'title') return;
  setupBattle(state.mapIndex);
  beginBattle();
});

// ---------------------------------------------------------------- screenshot staging
// Deterministic mid-battle states so captures show the game at its best.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp != null) unit.hp = hp;
}
function stageCurrent(unit, round) {
  state.screen = 'battle';
  state.round = round;
  buildQueue();
  state.turnPos = state.queue.indexOf(unit.id);
  for (let i = 0; i < state.turnPos; i++) {
    const u = unitById(state, state.queue[i]);
    if (u) u.acted = true;
  }
  state.currentId = unit.id;
  state.inspectId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.hoverTile = { x: unit.x, y: unit.y };
  unit.tilesMoved = 0;
  state.hasMoved = false;
  state.startPos = { x: unit.x, y: unit.y };
  hideOverlay();
  hideBanner();
}
const byCls = (cls, team) => state.units.find((u) => u.cls === cls && u.team === team);
const enemiesOf = (cls) => state.units.filter((u) => u.cls === cls && u.team === 'enemy');

function stageShot(name) {
  if (name === 'cover') {
    setupBattle(0);
    place(byCls('bannerblade', 'player'), 4, 4, 24);
    place(byCls('lancerider', 'player'), 3, 6, 26);
    place(byCls('longbow', 'player'), 2, 2, 20);
    place(byCls('tidecaller', 'player'), 3, 5, 15);
    place(byCls('chirurgeon', 'player'), 2, 4, 21);
    const [s1, s2, s3] = enemiesOf('saltreaver');
    place(s1, 7, 3, 18); place(s2, 7, 5, 25); place(s3, 4, 3, 11);
    place(byCls('harpooner', 'enemy'), 10, 1, 19);
    place(byCls('mirerider', 'enemy'), 8, 7, 20);
    place(byCls('acolyte', 'enemy'), 9, 6, 18);
    stageCurrent(byCls('bannerblade', 'player'), 2);
    state.phase = 'move';
    computeMoveOverlays(byCls('bannerblade', 'player'));
    state.cursor = { x: 3, y: 3 };
    state.hoverTile = { x: 3, y: 3 };
    state.pathPreview = state.moveTiles.get(key(3, 3))?.path || null;
    log('Tobin charges the Mire Rider: 13 dmg (crit!)', 'good');
    log('Harpooner misses Sella — forest cover +20 evade.', 'info');
    log('Round 2 — Mira to move. Strike the bracketed foe!', 'info');
    refreshPanels();
  } else if (name === 'forecast') {
    setupBattle(0);
    place(byCls('longbow', 'player'), 1, 3, 17);
    place(byCls('bannerblade', 'player'), 1, 4, 24);
    place(byCls('lancerider', 'player'), 3, 6, 22);
    place(byCls('tidecaller', 'player'), 2, 5, 19);
    place(byCls('chirurgeon', 'player'), 0, 4, 21);
    const [s1, s2, s3] = enemiesOf('saltreaver');
    place(s1, 2, 1, 25); place(s2, 7, 5, 25); place(s3, 6, 3, 14);
    place(byCls('harpooner', 'enemy'), 10, 1, 19);
    place(byCls('mirerider', 'enemy'), 8, 7, 20);
    place(byCls('acolyte', 'enemy'), 9, 6, 18);
    const sella = byCls('longbow', 'player');
    stageCurrent(sella, 2);
    log('Sella takes the broken stair — high ground extends her bow.', 'good');
    log('The Saltreaver hides in the reeds. Check the forecast!', 'info');
    openAttackForecast(sella, s1);
  } else if (name === 'boss') {
    setupBattle(1);
    place(byCls('tidecaller', 'player'), 5, 5, 16);
    place(byCls('bannerblade', 'player'), 4, 5, 22);
    place(byCls('lancerider', 'player'), 6, 5, 19);
    place(byCls('longbow', 'player'), 1, 7, 20);
    place(byCls('chirurgeon', 'player'), 7, 5, 18);
    place(byCls('bellwarden', 'enemy'), 5, 1, 34);
    const ondine = byCls('tidecaller', 'player');
    stageCurrent(ondine, 3);
    const victims = splashVictims(state, ondine, 5, 2);
    state.forecast = { kind: 'splash', tx: 5, ty: 2, victims, amount: 8 };
    state.phase = 'forecast';
    state.splashPreview = [{ x: 5, y: 2 }, { x: 6, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 1 }, { x: 5, y: 3 }];
    state.inspectId = byCls('bellwarden', 'enemy').id;
    log('The Warden tolls her bell — splash her court first!', 'bad');
    log('Ondine readies Tideburst on the clustered guard.', 'good');
    refreshPanels();
  } else if (name === 'victory') {
    setupBattle(2);
    place(byCls('bannerblade', 'player'), 5, 1, 18);
    place(byCls('lancerider', 'player'), 4, 2, 12);
    place(byCls('longbow', 'player'), 3, 3, 14);
    place(byCls('tidecaller', 'player'), 6, 2, 9);
    place(byCls('chirurgeon', 'player'), 5, 3, 16);
    for (const u of livingUnits(state, 'enemy')) u.hp = 0;
    state.stats = { dealt: 214, defeats: 19, bonus: 100 };
    state.round = 6;
    state.screen = 'battle';
    buildQueue();
    state.currentId = byCls('bannerblade', 'player').id;
    state.inspectId = state.currentId;
    hideBanner();
    log('Mira raises the Saltbanner over the dais!', 'good');
    showVictory();
  }
}

// ---------------------------------------------------------------- boot + loop
const canvas = $('board');
const ctx = canvas.getContext('2d');
attachInput(canvas, state, { onHover, onTile, onCancel, onCycle });

let lastFrame = performance.now();
function frame(now) {
  const dt = now - lastFrame;
  lastFrame = now;
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < 1150);
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 320);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt / 45);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else showTitle();
requestAnimationFrame(frame);
void TERRAIN;
