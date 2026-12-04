// The screenshot scenes behind ?shot=title|play|action|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (head for the nearest unscanned site or salvage, thrust,
// scan in range, brake near rocks), so the frame is what a short game really
// looks like and the same seed always gives the same frame.

import { DEPOTS, HOME, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const PLAY_SECONDS = 30;
const ACTION_SECONDS = 60;
const END_LIMIT_SECONDS = 600;
const TAU = Math.PI * 2;

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angleDiff(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  return diff;
}

/** Pick the most valuable thing to fly to: nearest unscanned site, else nearest salvage. */
function pickTarget(state) {
  let best = null;
  let bestScore = Infinity;
  for (const site of state.sites) {
    if (site.scanned) continue;
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    const score = d - 400; // sites are worth the detour
    if (score < bestScore) {
      bestScore = score;
      best = { x: site.x, y: site.y, site };
    }
  }
  for (const pickup of state.pickups) {
    if (!pickup.active) continue;
    const d = Math.hypot(pickup.x - state.ship.x, pickup.y - state.ship.y);
    if (d < bestScore) {
      bestScore = d;
      best = { x: pickup.x, y: pickup.y, site: null };
    }
  }
  return best;
}

/** Steer toward the target, thrust only when aligned, scan in range, and
 *  mind the fuel: under 30% the pilot flies to the nearest refuel point and
 *  waits there until the tank is over 70%. Asteroids close ahead are dodged
 *  by steering away from them instead of into them. */
function autopilot(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);

  // --- fuel emergency: nearest depot, else home ---
  let target = null;
  if (ship.fuel < 30) {
    let best = null;
    let bestDist = Infinity;
    for (const depot of DEPOTS) {
      const d = Math.hypot(depot.x - ship.x, depot.y - ship.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: depot.x, y: depot.y, site: null, refuel: true };
      }
    }
    const homeDist = Math.hypot(HOME.x - ship.x, HOME.y - ship.y);
    if (homeDist < bestDist) {
      bestDist = homeDist;
      best = { x: HOME.x, y: HOME.y, site: null, refuel: true };
    }
    target = best;
    // Parked at a refuel point: sit still until the tank is mostly full.
    if (bestDist < 100 && ship.fuel < 70) {
      return { turn: 0, thrust: false, brake: speed > 40, scan: false };
    }
  } else {
    target = pickTarget(state);
  }
  if (!target) return { turn: 0, thrust: false, brake: false, scan: false };

  let wanted = angleTo(ship.x, ship.y, target.x, target.y);
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);

  // --- asteroid avoidance: a rock close ahead wins over the target ---
  let nearestRock = null;
  let nearestRockDist = Infinity;
  for (const rock of state.asteroids) {
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < nearestRockDist) {
      nearestRockDist = d;
      nearestRock = rock;
    }
  }
  if (nearestRock && nearestRockDist < 170) {
    const away = angleTo(nearestRock.x, nearestRock.y, ship.x, ship.y);
    const diff = angleDiff(away, ship.angle);
    return {
      turn: diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0,
      thrust: Math.abs(diff) < 0.7,
      brake: false,
      scan: false,
    };
  }

  const diff = angleDiff(wanted, ship.angle);
  const turn = diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0;
  // Thrust in short disciplined bursts: only when aligned and still far out.
  const thrust = Math.abs(diff) < 0.5 && dist > 120;
  const brake = dist < 110 && speed > 160;
  const scan = !target.refuel && target.site !== null && dist < 300;
  return { turn, thrust, brake, scan };
}

/**
 * Set `world` to the named scene (title, play, action or end; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
      world.step(STEP, { turn: 0.2, thrust: true, brake: false, scan: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    // A short clock, so the staged run ends on the tally screen.
    state.timeLeft = 5;
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'action' ? ACTION_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const controls = autopilot(state);
    if (world.step(STEP, controls, false) & EVENT_OVER) break;
  }
  const over = state.overReason !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
