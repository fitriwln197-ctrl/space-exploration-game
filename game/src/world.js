// The simulation: one ship, a star system worth exploring, and the rules that
// make a route a decision. Fuel and the mission clock force choices; scanning a
// site logs a discovery, pays credits and reveals rich salvage nearby, so what
// you find changes where you go next; salvage is worth more the farther from
// home you pick it up, so the map rewards going further.

import { ASTEROID, DEPOTS, DISCOVERY, HOME, MISSION_SECONDS, SALVAGE, SHIP, SITES, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_SCAN = 16;
export const EVENT_REFUEL = 32;

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** 0 near home, 3 at the rim: salvage value and discovery pay scale with this. */
export function distanceTier(x, y) {
  const d = distance(x, y, HOME.x, HOME.y);
  if (d < 700) return 0;
  if (d < 1200) return 1;
  if (d < 1700) return 2;
  return 3;
}

export function createWorld(random) {
  const state = {
    ship: { x: HOME.x, y: HOME.y + 160, vx: 0, vy: 0, angle: -Math.PI / 2, hull: SHIP.hull, fuel: SHIP.fuel },
    score: 0,
    salvage: 0,
    discoveries: 0,
    combo: 0,
    comboTimer: 0,
    timeLeft: MISSION_SECONDS,
    elapsed: 0,
    sites: [],
    asteroids: [],
    pickups: [],
    log: [],
    scanCooldown: 0,
    scanRing: null,
    lastScan: null,
    overReason: null,
    refuelTimer: 0,
    spawnTimer: 0,
  };

  function logDiscovery(text) {
    state.log.unshift(text);
    if (state.log.length > 5) state.log.pop();
  }

  function makeAsteroid(farFromShip) {
    let x;
    let y;
    if (farFromShip) {
      const angle = random.next() * TAU;
      const dist = random.range(560, 900);
      x = state.ship.x + Math.cos(angle) * dist;
      y = state.ship.y + Math.sin(angle) * dist;
    } else {
      x = random.range(120, WORLD.width - 120);
      y = random.range(120, WORLD.height - 120);
    }
    x = Math.max(60, Math.min(WORLD.width - 60, x));
    y = Math.max(60, Math.min(WORLD.height - 60, y));
    const angle = random.next() * TAU;
    const speed = ASTEROID.speed + state.discoveries * ASTEROID.speedPerDiscovery;
    return {
      x, y,
      vx: Math.cos(angle) * speed * random.range(0.6, 1.4),
      vy: Math.sin(angle) * speed * random.range(0.6, 1.4),
      radius: random.range(ASTEROID.minRadius, ASTEROID.maxRadius),
      spin: random.range(-1.2, 1.2),
      rotation: random.next() * TAU,
      seed: random.next() * TAU,
    };
  }

  function makePickup(x, y) {
    const tier = distanceTier(x, y);
    return {
      x, y,
      value: SALVAGE.baseValue + tier * SALVAGE.tierBonus,
      tier,
      bob: random.next() * TAU,
      active: true,
    };
  }

  function spawnPickupNear(x, y) {
    const angle = random.next() * TAU;
    const dist = random.range(120, 320);
    const px = Math.max(80, Math.min(WORLD.width - 80, x + Math.cos(angle) * dist));
    const py = Math.max(80, Math.min(WORLD.height - 80, y + Math.sin(angle) * dist));
    state.pickups.push(makePickup(px, py));
  }

  function reset() {
    state.ship = { x: HOME.x, y: HOME.y + 160, vx: 0, vy: 0, angle: -Math.PI / 2, hull: SHIP.hull, fuel: SHIP.fuel };
    state.score = 0;
    state.salvage = 0;
    state.discoveries = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.timeLeft = MISSION_SECONDS;
    state.elapsed = 0;
    state.sites = SITES.map((site) => ({ ...site, scanned: false }));
    state.asteroids = [];
    for (let i = 0; i < ASTEROID.countStart; i += 1) state.asteroids.push(makeAsteroid(false));
    state.pickups = [];
    for (let i = 0; i < SALVAGE.count; i += 1) {
      const site = state.sites[i % state.sites.length];
      spawnPickupNear(site.x, site.y);
    }
    state.log = ['MISSION START — scan a planet, salvage the drift.'];
    state.scanCooldown = 0;
    state.scanRing = null;
    state.lastScan = null;
    state.overReason = null;
    state.refuelTimer = 0;
    state.spawnTimer = 0;
    state.invulnerable = 0;
  }

  function doScan() {
    const ship = state.ship;
    state.scanRing = { x: ship.x, y: ship.y, age: 0 };
    let nearest = null;
    let nearestDist = Infinity;
    for (const site of state.sites) {
      if (site.scanned) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = site;
      }
    }
    if (nearest && nearestDist <= SHIP.scanRange + nearest.radius) {
      nearest.scanned = true;
      state.discoveries += 1;
      const tier = distanceTier(nearest.x, nearest.y);
      const points = DISCOVERY.basePoints + tier * DISCOVERY.tierBonus;
      state.score += points;
      state.lastScan = { found: true, site: nearest, points };
      logDiscovery(`SCANNED ${nearest.name} — ${nearest.blurb} (+${points})`);
      for (let i = 0; i < DISCOVERY.revealsSalvage; i += 1) spawnPickupNear(nearest.x, nearest.y);
      return EVENT_SCAN | EVENT_DISCOVERY;
    }
    state.lastScan = { found: false, site: null, points: 0 };
    return EVENT_SCAN;
  }

  /**
   * Advance the world one fixed step. `controls` is { turn, thrust, brake, scan,
   * steerAngle } — steerAngle (radians, world space) overrides turn when set,
   * so the mouse/touch can point the ship. Returns an event bitmask.
   */
  function step(dt, controls, attract = false) {
    const ship = state.ship;
    let events = EVENT_NONE;

    if (!attract) {
      state.elapsed += dt;
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.overReason = 'time';
        return EVENT_OVER;
      }
    }
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.invulnerable > 0) state.invulnerable -= dt;
    if (state.scanRing) {
      state.scanRing.age += dt;
      if (state.scanRing.age > 1.1) state.scanRing = null;
    }

    // --- steering: keyboard turn, or point at the pointer ---
    if (typeof controls.steerAngle === 'number') {
      let diff = controls.steerAngle - ship.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      const maxTurn = SHIP.turn * dt;
      ship.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
    } else if (controls.turn) {
      ship.angle += controls.turn * SHIP.turn * dt;
    }

    // --- thrust, brake, drift ---
    const thrusting = controls.thrust && (attract || ship.fuel > 0);
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      if (!attract) ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    } else if (controls.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(40, Math.min(WORLD.width - 40, ship.x));
    ship.y = Math.max(40, Math.min(WORLD.height - 40, ship.y));

    // --- refuel at home or a depot ---
    const nearDepot = DEPOTS.some((depot) => distance(ship.x, ship.y, depot.x, depot.y) < depot.radius + 30);
    const nearHome = distance(ship.x, ship.y, HOME.x, HOME.y) < 150;
    if ((nearDepot || nearHome) && ship.fuel < SHIP.fuel) {
      ship.fuel = Math.min(SHIP.fuel, ship.fuel + 55 * dt);
      state.refuelTimer -= dt;
      if (state.refuelTimer <= 0) {
        state.refuelTimer = 0.6;
        events |= EVENT_REFUEL;
      }
    }

    // --- scan ---
    if (controls.scan && !attract && state.scanCooldown <= 0 && ship.fuel >= SHIP.scanCost) {
      ship.fuel -= SHIP.scanCost;
      state.scanCooldown = SHIP.scanCooldown;
      events |= doScan();
    }

    // --- asteroids drift, wrap at the world edge, grow with discoveries ---
    const targetCount = Math.min(ASTEROID.countMax, ASTEROID.countStart + state.discoveries * ASTEROID.countPerDiscovery);
    while (state.asteroids.length < targetCount) state.asteroids.push(makeAsteroid(true));
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += rock.spin * dt;
      if (rock.x < -60) rock.x = WORLD.width + 50;
      if (rock.x > WORLD.width + 60) rock.x = -50;
      if (rock.y < -60) rock.y = WORLD.height + 50;
      if (rock.y > WORLD.height + 60) rock.y = -50;
      if (!attract && state.invulnerable <= 0) {
        const d = distance(ship.x, ship.y, rock.x, rock.y);
        if (d < rock.radius + SHIP.radius - 2) {
          ship.hull -= ASTEROID.damage;
          state.invulnerable = SHIP.invulnerable;
          state.combo = 0;
          const push = 260;
          const nx = (ship.x - rock.x) / (d || 1);
          const ny = (ship.y - rock.y) / (d || 1);
          ship.vx += nx * push;
          ship.vy += ny * push;
          events |= EVENT_HIT;
          if (ship.hull <= 0) {
            ship.hull = 0;
            state.overReason = 'lost';
            return events | EVENT_OVER;
          }
        }
      }
    }

    // --- salvage pickups bob and get collected ---
    for (const pickup of state.pickups) {
      pickup.bob += dt * 2;
      if (!pickup.active || attract) continue;
      if (distance(ship.x, ship.y, pickup.x, pickup.y) < SHIP.radius + 22) {
        pickup.active = false;
        state.combo = state.comboTimer > 0 ? Math.min(SALVAGE.comboMax, state.combo + 1) : 1;
        state.comboTimer = SALVAGE.comboWindow;
        const points = pickup.value * state.combo;
        state.score += points;
        state.salvage += 1;
        state.lastPickup = { x: pickup.x, y: pickup.y, points, combo: state.combo };
        events |= EVENT_PICKUP;
      }
    }
    state.pickups = state.pickups.filter((pickup) => pickup.active);
    if (!attract) {
      state.spawnTimer -= dt;
      if (state.pickups.length < SALVAGE.count && state.spawnTimer <= 0) {
        state.spawnTimer = SALVAGE.respawn;
        const site = state.sites[Math.floor(random.next() * state.sites.length)];
        spawnPickupNear(site.x, site.y);
      }
    }

    state.thrusting = thrusting;
    return events;
  }

  reset();
  return { state, reset, step };
}
