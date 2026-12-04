# STARLIGHT SALVAGE — Build Log

Game: **Starlight Salvage** — original top-down space exploration game for the
make.fun bounty "Make the best space exploration game"
(best-space-exploration-game-20261204-1200). Built in the builder subagent
session that started after the bounty opened (4 Dec 2026 19:00 WIB).

## Concept

Pilot a salvage ship through a seven-world star system (3600×2600). Scan
planets and anomalies to log discoveries, collect drifting salvage, manage
fuel and a 180-second mission clock. Salvage is worth more the farther from
home you pick it up; scanning a site reveals rich salvage nearby, so each
discovery changes the next route; asteroid fields get thicker with every
discovery. Depth: fuel + clock force route decisions; the minimap rewards
going further.

## Design inputs

- Palette + style from ui-ux-pro-max search: HUD / Sci-Fi FUI, deep space
  `#0B0B10`, star white `#F8FAFC`, launch blue `#3B82F6`, salvage gold
  `#F59E0B`, fuel cyan `#22D3EE`. Typography: system sans + ui-monospace
  (no external fonts — offline rule).
- Animation (animate / choreograph / animation-performance): ease-out
  pop-ups, trauma-squared screen shake, one entrance per screen, no
  stagger on high-frequency UI, transform/opacity-only motion, particles
  from a fixed pool (no per-frame allocation).
- Anti-slop (design-taste-frontend): one clear visual system, real
  in-fiction UI, no generic template look.

## Structure (one file, one job)

- `game/index.html` — page shell, canvas, data-URI favicon
- `game/src/config.js` — all tuning numbers + palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/audio.js` — procedural Web Audio SFX + mute
- `game/src/input.js` — keyboard + mouse + touch, on-canvas buttons
- `game/src/world.js` — simulation: ship physics, fuel, scan, salvage,
  asteroids, discoveries, log, difficulty ramp
- `game/src/particles.js` — particle pool, floating scores, screen shake
- `game/src/render.js` — all canvas drawing: parallax starfield, nebulae,
  planets, ship, HUD, minimap, title/pause/game-over screens
- `game/src/shots.js` — staged screenshot scenes + autopilot
- `game/src/main.js` — boot + fixed-timestep loop + shot mode
- `main.ts` — written from scratch (copies game/ + screenshots/, writes
  dossier.json via vendor/makefun-game.ts); `serve.ts` — tiny static server
- `vendor/makefun-game.ts` — copied whole from the kit, unchanged

## Testing

Headless Chromium (Playwright stock Chromium 140, CDP via Node's built-in
WebSocket). Note: the VM's bundled Hatch Chromium blocks loopback
navigation (Local Network Access checks), so play-testing used the stock
Playwright build instead.

### v1 (4 Dec ~19:40 WIB)
- All 4 staged screenshots rendered (`__shotReady`), 0 console errors.
- Interactive: Space starts, thrust moves the ship, fuel drains, P
  pauses/resumes, clock expiry → game over, Space → Play Again.
- BUG FOUND: `ReferenceError: site is not defined` in `world.js doScan`
  (shorthand `{ found: true, site, points }` — variable is `nearest`).
  Fixed; play/action/end shots then staged cleanly.
- BALANCE ISSUES SEEN IN THE FRAMES: autopilot burned all fuel by 30 s
  (FUEL 0%, SCAN greyed out), took 2 asteroid hits (HULL 68%), action
  shot was mostly empty black space, discovery-log lines truncated,
  emoji ⛽/🔊 rendered as tofu boxes in headless Chrome.

### v2 (4 Dec ~20:00 WIB) — the required real revision
- Fuel burn 5.5 → 3.2/s; refuel 42 → 55/s.
- Autopilot: fuel emergency (under 30% → fly to nearest depot/home and
  wait until 70%), asteroid avoidance (steer away from rocks <170 px),
  thrust only when aligned and far out.
- Emoji removed: depot label "FUEL DEPOT", mute button is a drawn
  speaker icon, "FUEL LEFT" plain text.
- Stars 420 → 900, nebulae slightly stronger; log font 12 → 11 px,
  slice 44 → 38 chars so lines fit the panel.
- Cover reordered: 1-play.jpg is now the gameplay cover (was title).

### v2 re-test (4 Dec ~20:05 WIB)
- All 4 shots ready=true; 0 console errors; 0 failed requests.
- Play shot: score 190, 1 discovery (Ember-3 +150), 3 salvage, fuel 77%.
- Action shot: score 437, 2 discoveries (Ember-3 + Hollow Rock), 4 salvage.
- End shot: Mission Complete, score 150, fuel 92%.
- Interactive re-test: title → Space → play; 3 s thrust moves ship
  (1984, 1439), fuel 94%; scan out of range correctly finds nothing;
  P pause/resume; clock expiry → over; Space → Play Again.
- Screenshots: 4 × JPEG 1280×720, 48–64 KB each (limit 256 KiB).
- `main.ts` run twice (MAKEFUN_OUTPUT_DIR=out / out2): both OK,
  `diff -r` clean — byte-identical. dossier.json 359,867 bytes.

## Repo

- https://github.com/fitriwln197-ctrl/space-exploration-game
- License MIT; `.makefun/owner.json` wallet
  `5wsMjS8bU9U1y3xn425bGPxuKTJWfMg3LhCwCg52vy9`
- README carries the 3 make.fun badges (owner fitriwln197-ctrl, repo
  space-exploration-game, slug best-space-exploration-game-20261204-1200);
  About: website = bounty page, topic `makefun`.

## Handoff note

Builder stops here by design: no bundle, no kit check, no submit — the
parent agent does those. The CLI network failure ("client is closed") was
not hit by the builder because no CLI command was run.
