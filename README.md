# Saltbanner — Tactics of the Drowned Court

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sata333/tactics-game-01/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sata333/tactics-game-01/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser. A century ago the tide took
the banner-halls; lead a company of five — Mira the Bannerblade, Tobin the
Lancerider, Sella the Longbow, Ondine the Tidecaller and Pell the Chirurgeon —
through three flooded maps against the drowned court: rout the antechamber,
silence the Warden of the Ninth Bell, then seize the golden banner dais.

## How it plays

- **Speed-ordered turns.** Every unit acts once per round, fastest first, with
  friend and foe interleaved. The turn-order strip above the board always
  shows who is next; acted units grey out.
- **Readable planning.** Selecting a unit shows its blue move range and the
  red-edged tiles it could strike after moving. Hovering previews the path;
  targeting opens a forecast with damage, hit%, crit%, counterattack and
  every terrain modifier explained — misses are explained in the log too
  ("missed — Reed forest cover +20 evade").
- **Combos.** Mira's rally banner grants adjacent allies +10 hit. Tobin's
  charge adds +1 damage per tile ridden. Sella shoots one tile farther from
  hills. Ondine's Tideburst splashes clustered foes (3-round cooldown).
  Pell mends 12 HP. The Warden's Bell Toll punishes clustering the same way.
- **Terrain matters.** Reed forest (+2 def, +20 evade), broken stairs/hills
  (+1 def, ranged +1 range/+10 hit), shallow water (−2 def, slow), banner
  tiles (+2 def, heal 4), fallen masonry (impassable).
- **Enemy AI** focuses wounded units and your healer, secures kills, uses
  cover, heals its own, and splashes clusters. Three difficulties
  (Story/Standard/Hard), intermission choice between resting (full heal) and
  pressing on (half heal, daring bonus), generated WebAudio sound with mute,
  and a `?seed=` parameter for reproducible battles.
- **Controls:** mouse, or Arrows/WASD + Enter, Esc to cancel/undo, Tab to
  cycle the company.

## Run it

```sh
node serve.ts          # then open http://localhost:8321/
```

No build step and no network requests: `game/` is plain HTML/CSS/JS modules
with all art drawn in code. Screenshot scenes are reproducible via
`?shot=cover|forecast|boss|victory` (see `shots.json`).

`node main.ts` copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR`
(default `/output`) and writes `dossier.json` for the make.fun harness.

## Layout

- `game/src/data-units.js` — classes, abilities, silhouettes
- `game/src/data-maps.js` — terrain table and the three campaign maps
- `game/src/board.js` — grid, Dijkstra movement, ranges
- `game/src/combat.js` — forecast, hit/miss/crit, counters, splash, healing
- `game/src/ai.js` — enemy planning (kills, focus fire, cover, healing)
- `game/src/render.js` — canvas terrain, overlays, unit art, HP bars
- `game/src/input.js` — mouse/keyboard intents
- `game/src/audio.js` — generated WebAudio effects
- `game/src/rng.js` — seeded RNG
- `game/src/main.js` — screens, turn queue, commands, animation, staging

MIT licensed. All names, art and maps are original.
