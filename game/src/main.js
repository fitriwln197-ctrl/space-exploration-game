// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over.
//
// ?seed=N fixes the star system. ?shot=title|play|action|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_DISCOVERY, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_REFUEL, EVENT_SCAN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createParticles } from './particles.js';
import { BUTTONS, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const particles = createParticles();
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Test handle, as in runGame.
  window.__starlight = { world, particles, get screen() { return scene.screen; }, get best() { return scene.best; } };
  // Let the staged particles and scan ring settle for a few frames.
  for (let i = 0; i < 4; i += 1) particles.update(STEP);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, particles, false, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, BUTTONS);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let pendingScan = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    particles.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Scan a planet, salvage the drift, mind your fuel.');
  }

  function endGame() {
    audio.setThrust(false);
    audio.explosion();
    audio.gameOver();
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) pendingScan = true;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function controlsForPlay() {
    const pointer = input.pointer();
    const state = world.state;
    let steerAngle;
    // Mouse / touch: point the ship at the pointer while it is held down.
    if (pointer && pointer.down) {
      const camX = Math.max(0, Math.min(3600 - 1280, state.ship.x - 640));
      const camY = Math.max(0, Math.min(2600 - 720, state.ship.y - 360));
      steerAngle = Math.atan2(pointer.y + camY - state.ship.y, pointer.x + camX - state.ship.x);
    }
    return {
      turn: input.turn(),
      thrust: input.thrustKey() || (pointer !== null && pointer.down),
      brake: input.brakeKey(),
      scan: false, // scan is handled in step() below, one press at a time
      steerAngle,
    };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the ship drifts in a slow circle over home base.
      const angle = time * 0.12;
      world.step(STEP, { turn: 0, thrust: true, brake: false, scan: false, steerAngle: angle + Math.PI / 2 }, true);
      return;
    }
    const controls = controlsForPlay();
    controls.scan = pendingScan;
    pendingScan = false;
    const events = world.step(STEP, controls, false);
    const state = world.state;
    audio.setThrust(Boolean(state.thrusting));
    if (events & EVENT_PICKUP && state.lastPickup) {
      const pickup = state.lastPickup;
      particles.burst(pickup.x, pickup.y, 14, '#f59e0b', 180, 0.6);
      particles.popup(pickup.x, pickup.y - 10, `+${pickup.points}`, '#f59e0b', pickup.combo > 1 ? 22 : 18);
      if (pickup.combo > 1) particles.popup(pickup.x, pickup.y - 38, `COMBO ×${pickup.combo}`, '#f8fafc', 14);
      audio.pickup(pickup.combo);
      state.lastPickup = null;
    }
    if (events & EVENT_SCAN) {
      audio.scan();
      if (state.lastScan && state.lastScan.found) {
        particles.burst(state.ship.x, state.ship.y, 24, '#f472b6', 240, 0.8);
        particles.popup(state.ship.x, state.ship.y - 30, `+${state.lastScan.points} DISCOVERED`, '#f472b6', 20);
      }
    }
    if (events & EVENT_DISCOVERY) {
      audio.discovery();
      particles.addTrauma(0.15);
    }
    if (events & EVENT_REFUEL) audio.refuel();
    if (events & EVENT_HIT) {
      audio.hit();
      particles.explosion(state.ship.x, state.ship.y);
      particles.popup(state.ship.x, state.ship.y - 24, '-16 HULL', '#ef4444', 18);
      announce(state.ship.hull <= 20 ? 'Hull critical.' : `Hit. Hull ${Math.round(state.ship.hull)}%.`);
    }
    if (events & EVENT_OVER) {
      particles.explosion(state.ship.x, state.ship.y);
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    particles.update(dt);
    renderer.draw(world.state, screen, best, particles, audio.muted, time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  // A click anywhere starts the game from the title / game-over screens.
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  // Test handle: the play-test reads the live state through this, nothing else uses it.
  window.__starlight = { world, particles, get screen() { return screen; }, get best() { return best; } };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
