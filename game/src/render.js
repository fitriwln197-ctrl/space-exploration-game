// Everything on screen, drawn on one canvas: a parallax starfield and nebulae,
// glowing planets with rings, the salvage ship, asteroids, the HUD (score, best,
// fuel, hull, timer, combo, discovery log, minimap) and the title / pause /
// game-over screens. All art is vector canvas drawing — no image files.

import { DEPOTS, FIELD, FONT, FONT_MONO, HOME, PALETTE, WORLD } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** On-canvas buttons in logical coordinates; input.js hit-tests these rects. */
export const BUTTONS = [
  { id: 'scan', x: 1106, y: 640, w: 158, h: 56 },
  { id: 'mute', x: 1220, y: 12, w: 48, h: 40 },
];

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = FIELD.width * dpr;
  canvas.height = FIELD.height * dpr;
  ctx.scale(dpr, dpr);

  // --- pre-rendered background layers (built once, drawn every frame) ---
  const stars = [];
  {
    const rng = createRandom(20261204);
    for (let i = 0; i < 900; i += 1) {
      stars.push({
        x: rng.range(0, WORLD.width),
        y: rng.range(0, WORLD.height),
        size: rng.range(0.6, 2.2),
        layer: rng.pick([0.25, 0.5, 1]),
        twinkle: rng.range(0, TAU),
      });
    }
  }
  const nebulae = [
    { x: 700, y: 500, r: 520, color: 'rgba(59, 130, 246, 0.13)' },
    { x: 2900, y: 2000, r: 620, color: 'rgba(244, 114, 182, 0.10)' },
    { x: 1900, y: 700, r: 480, color: 'rgba(52, 211, 153, 0.09)' },
    { x: 600, y: 2200, r: 540, color: 'rgba(167, 139, 250, 0.11)' },
  ];

  function cameraFor(ship) {
    const x = Math.max(0, Math.min(WORLD.width - FIELD.width, ship.x - FIELD.width / 2));
    const y = Math.max(0, Math.min(WORLD.height - FIELD.height, ship.y - FIELD.height / 2));
    return { x, y };
  }

  function drawBackground(cam, time) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const nx = nebula.x - cam.x * 0.4;
      const ny = nebula.y - cam.y * 0.4;
      const gradient = ctx.createRadialGradient(nx, ny, 0, nx, ny, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(nx - nebula.r, ny - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of stars) {
      const sx = star.x - cam.x * star.layer;
      const sy = star.y - cam.y * star.layer;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.6 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(site, cam, time) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (x < -160 || x > FIELD.width + 160 || y < -160 || y > FIELD.height + 160) return;
    const pulse = site.scanned ? 0 : 0.5 + 0.5 * Math.sin(time * 2.2);
    if (!site.scanned) {
      ctx.strokeStyle = `rgba(248, 250, 252, ${0.25 + pulse * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(x, y, site.radius + 16, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const gradient = ctx.createRadialGradient(x - site.radius * 0.35, y - site.radius * 0.35, site.radius * 0.1, x, y, site.radius);
    gradient.addColorStop(0, site.color);
    gradient.addColorStop(1, '#0b0b10');
    ctx.fillStyle = gradient;
    ctx.shadowColor = site.color;
    ctx.shadowBlur = 34;
    ctx.beginPath();
    ctx.arc(x, y, site.radius, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Surface bands, so each planet reads as a place, not a flat disc.
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x, y - site.radius * 0.3, site.radius * 0.85, site.radius * 0.2, 0.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + site.radius * 0.35, site.radius * 0.7, site.radius * 0.16, -0.15, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (site.ring) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, site.radius * 1.55, site.radius * 0.42, -0.35, 0, TAU);
      ctx.stroke();
    }
    // Label + scanned check.
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = site.scanned ? PALETTE.hull : PALETTE.text;
    ctx.shadowColor = site.color;
    ctx.shadowBlur = 8;
    ctx.fillText(site.scanned ? `✓ ${site.name}` : site.name, x, y + site.radius + 34);
    ctx.shadowBlur = 0;
  }

  function drawHomeAndDepots(cam, time) {
    // Home station: a ringed hub with a beacon pulse.
    const hx = HOME.x - cam.x;
    const hy = HOME.y - cam.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2);
    ctx.strokeStyle = `rgba(96, 165, 250, ${0.5 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 96, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = PALETTE.accentSoft;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy, 34, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.beginPath();
    ctx.arc(hx, hy, 8, 0, TAU);
    ctx.fill();
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.fillText('HOME BASE', hx, hy + 118);
    for (const depot of DEPOTS) {
      const dx = depot.x - cam.x;
      const dy = depot.y - cam.y;
      if (dx < -90 || dx > FIELD.width + 90 || dy < -90 || dy > FIELD.height + 90) continue;
      ctx.strokeStyle = PALETTE.fuel;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(dx, dy, depot.radius, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0e7490';
      ctx.beginPath();
      ctx.arc(dx, dy, 16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.fuel;
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('FUEL DEPOT', dx, dy + depot.radius + 20);
    }
  }

  function drawAsteroid(rock, cam) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -60 || x > FIELD.width + 60 || y < -60 || y > FIELD.height + 60) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.rotation);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TAU;
      const r = rock.radius * (0.82 + 0.18 * Math.sin(rock.seed + i * 2.4));
      if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(-rock.radius * 0.25, rock.radius * 0.15, rock.radius * 0.28, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPickup(pickup, cam, time) {
    const x = pickup.x - cam.x;
    const y = pickup.y - cam.y + Math.sin(pickup.bob) * 4;
    if (x < -40 || x > FIELD.width + 40 || y < -40 || y > FIELD.height + 40) return;
    const glow = 0.6 + 0.4 * Math.sin(time * 3 + pickup.bob);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.gold;
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 14 * glow;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`+${pickup.value}`, x, y + 26);
  }

  function drawShip(ship, cam, time, invulnerable) {
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    // Thruster flame: flickers while thrusting, scaled by fuel.
    if (ship.thrusting && ship.fuel > 0) {
      const flicker = 0.8 + Math.random() * 0.5;
      const flameLength = 34 * flicker;
      const gradient = ctx.createLinearGradient(0, 0, -flameLength, 0);
      gradient.addColorStop(0, 'rgba(251, 191, 36, 0.95)');
      gradient.addColorStop(0.5, 'rgba(249, 115, 22, 0.8)');
      gradient.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-12, 7);
      ctx.lineTo(-flameLength, 0);
      ctx.lineTo(-12, -7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.rotate(ship.angle);
    const blink = invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    // The ship: a dart silhouette with a cyan canopy, readable at a glance.
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, 11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.fuel;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(6, 0, 4.5, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawScanRing(state, cam) {
    if (!state.scanRing) return;
    const age = state.scanRing.age;
    const radius = 40 + age * 320;
    const alpha = Math.max(0, 1 - age / 1.1);
    const x = state.scanRing.x - cam.x;
    const y = state.scanRing.y - cam.y;
    ctx.strokeStyle = `rgba(244, 114, 182, ${alpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(244, 114, 182, ${alpha * 0.5})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.7, 0, TAU);
    ctx.stroke();
  }

  function bar(x, y, w, h, fraction, color, label, valueText) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.fillStyle = color;
    const inner = Math.max(0, Math.min(1, fraction)) * (w - 4);
    if (inner > 0) {
      roundRect(ctx, x + 2, y + 2, inner, h - 4, 4);
      ctx.fill();
    }
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(label, x + 8, y + h / 2 + 4);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w - 8, y + h / 2 + 4);
  }

  function drawHud(state, best, muted, time) {
    // Top strip.
    ctx.fillStyle = 'rgba(2, 6, 23, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, 52);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 52, FIELD.width, 1);
    ctx.textAlign = 'left';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${state.score}`, 16, 35);
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SCORE', 16, 14);
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST ${best}`, 150, 35);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`◆ SALVAGE ${state.salvage}`, 300, 35);
    ctx.fillStyle = state.discoveries > 0 ? PALETTE.hull : PALETTE.muted;
    ctx.fillText(`✦ DISCOVERED ${state.discoveries}/7`, 470, 35);
    // Timer, centred, turns red under 30 seconds.
    ctx.textAlign = 'center';
    ctx.font = `800 26px ${FONT_MONO}`;
    ctx.fillStyle = state.timeLeft <= 30 ? PALETTE.danger : PALETTE.text;
    ctx.fillText(formatTime(state.timeLeft), FIELD.width / 2, 35);
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('MISSION CLOCK', FIELD.width / 2, 14);
    // Combo badge.
    if (state.combo > 1) {
      const pulse = 1 + 0.08 * Math.sin(time * 8);
      ctx.save();
      ctx.translate(660, 32);
      ctx.scale(pulse, pulse);
      ctx.font = `800 18px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.shadowColor = PALETTE.gold;
      ctx.shadowBlur = 12;
      ctx.textAlign = 'left';
      ctx.fillText(`COMBO ×${state.combo}`, 0, 0);
      ctx.restore();
      ctx.shadowBlur = 0;
    }
    // Mute button: a drawn speaker icon (no emoji — headless fonts lack it).
    const muteButton = BUTTONS.find((button) => button.id === 'mute');
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    roundRect(ctx, muteButton.x, muteButton.y, muteButton.w, muteButton.h, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    const mx = muteButton.x;
    const my = muteButton.y;
    ctx.fillStyle = PALETTE.text;
    ctx.beginPath();
    ctx.moveTo(mx + 13, my + 16);
    ctx.lineTo(mx + 13, my + 25);
    ctx.lineTo(mx + 19, my + 25);
    ctx.lineTo(mx + 26, my + 31);
    ctx.lineTo(mx + 26, my + 10);
    ctx.lineTo(mx + 19, my + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.text;
    ctx.lineWidth = 2;
    if (muted) {
      ctx.beginPath();
      ctx.moveTo(mx + 30, my + 15);
      ctx.lineTo(mx + 38, my + 26);
      ctx.moveTo(mx + 38, my + 15);
      ctx.lineTo(mx + 30, my + 26);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(mx + 30, my + 20, 5, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx + 30, my + 20, 9, -0.9, 0.9);
      ctx.stroke();
    }

    // Discovery log, left panel.
    ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
    roundRect(ctx, 12, 64, 336, 24 + state.log.length * 20, 8);
    ctx.fill();
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.fillText('— DISCOVERY LOG —', 24, 80);
    ctx.font = `11px ${FONT_MONO}`;
    state.log.forEach((line, index) => {
      ctx.fillStyle = index === 0 ? PALETTE.text : PALETTE.muted;
      ctx.fillText(line.slice(0, 38), 24, 100 + index * 20);
    });

    // Minimap, top right: the whole system at a glance.
    const mapX = 1096;
    const mapY = 64;
    const mapW = 172;
    const mapH = 124;
    const scaleX = mapW / WORLD.width;
    const scaleY = mapH / WORLD.height;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.66)';
    roundRect(ctx, mapX, mapY, mapW, mapH, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.beginPath();
    ctx.arc(mapX + HOME.x * scaleX, mapY + HOME.y * scaleY, 4, 0, TAU);
    ctx.fill();
    for (const depot of DEPOTS) {
      ctx.fillStyle = PALETTE.fuel;
      ctx.fillRect(mapX + depot.x * scaleX - 2, mapY + depot.y * scaleY - 2, 4, 4);
    }
    for (const site of state.sites) {
      ctx.fillStyle = site.scanned ? PALETTE.hull : site.color;
      ctx.beginPath();
      ctx.arc(mapX + site.x * scaleX, mapY + site.y * scaleY, site.scanned ? 3 : 4.5, 0, TAU);
      ctx.fill();
      if (!site.scanned && Math.floor(time * 2) % 2 === 0) {
        ctx.strokeStyle = site.color;
        ctx.beginPath();
        ctx.arc(mapX + site.x * scaleX, mapY + site.y * scaleY, 7, 0, TAU);
        ctx.stroke();
      }
    }
    for (const pickup of state.pickups) {
      if (!pickup.active) continue;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(mapX + pickup.x * scaleX - 1, mapY + pickup.y * scaleY - 1, 2, 2);
    }
    // Ship arrow on the map.
    ctx.save();
    ctx.translate(mapX + state.ship.x * scaleX, mapY + state.ship.y * scaleY);
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, 4);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('SYSTEM MAP', mapX + 6, mapY + mapH - 8);

    // Fuel + hull bars, bottom left.
    bar(16, 640, 300, 26, state.ship.fuel / 100, PALETTE.fuel, 'FUEL', `${Math.round(state.ship.fuel)}%`);
    bar(16, 674, 300, 26, state.ship.hull / 100, state.ship.hull > 30 ? PALETTE.hull : PALETTE.danger, 'HULL', `${Math.round(state.ship.hull)}%`);

    // SCAN button, bottom right.
    const scanButton = BUTTONS.find((button) => button.id === 'scan');
    const ready = state.scanCooldown <= 0 && state.ship.fuel >= 4;
    ctx.fillStyle = ready ? PALETTE.scan : '#3f3f46';
    ctx.shadowColor = ready ? PALETTE.scan : 'transparent';
    ctx.shadowBlur = ready ? 16 : 0;
    roundRect(ctx, scanButton.x, scanButton.y, scanButton.w, scanButton.h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('◉ SCAN', scanButton.x + scanButton.w / 2, scanButton.y + 35);
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SPACE / E — 4 fuel', scanButton.x + scanButton.w / 2, scanButton.y + scanButton.h + 16);

    // Hint line.
    ctx.font = `12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'center';
    ctx.fillText('↑/W thrust · ←/→ steer · SPACE scan · drag mouse / touch to steer · P pause · M mute', FIELD.width / 2, 712);
  }

  function drawWorld(state, cam, time, particles) {
    drawBackground(cam, time);
    drawHomeAndDepots(cam, time);
    for (const site of state.sites) drawPlanet(site, cam, time);
    for (const rock of state.asteroids) drawAsteroid(rock, cam);
    for (const pickup of state.pickups) drawPickup(pickup, cam, time);
    drawScanRing(state, cam);
    drawShip(state.ship, cam, time, state.invulnerable || 0);
    particles.draw(ctx);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawTitle(state, best, time) {
    // The world drifts behind the title (attract mode), dimmed.
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const bob = Math.sin(time * 1.2) * 6;
    ctx.textAlign = 'center';
    ctx.font = `800 72px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 32;
    ctx.fillText('STARLIGHT', FIELD.width / 2, 218 + bob);
    ctx.fillStyle = PALETTE.gold;
    ctx.shadowColor = PALETTE.gold;
    ctx.fillText('SALVAGE', FIELD.width / 2, 292 + bob);
    ctx.shadowBlur = 0;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Chart seven worlds. Salvage the drift. Mind your fuel.', FIELD.width / 2, 338 + bob);
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('↑ / W THRUST    ← → STEER    SPACE SCAN    180 SECONDS ON THE CLOCK', FIELD.width / 2, 378 + bob);
    // START button (pulses gently; one entrance, no stagger).
    const pulse = 1 + 0.04 * Math.sin(time * 3);
    ctx.save();
    ctx.translate(FIELD.width / 2, 452);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = PALETTE.accent;
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 24;
    roundRect(ctx, -130, -30, 260, 60, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillStyle = '#fff';
    ctx.fillText('▶  LAUNCH', 0, 8);
    ctx.restore();
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(best > 0 ? `BEST SCORE ${best} — CLICK OR PRESS SPACE` : 'CLICK OR PRESS SPACE TO LAUNCH', FIELD.width / 2, 522);
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText('An original game for the make.fun space exploration bounty · all art & sound drawn and synthesized in code', FIELD.width / 2, 690);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(FIELD.width / 2 - 260, 250, 520, 200);
    ctx.textAlign = 'center';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, 330);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or click to keep flying.', FIELD.width / 2, 372);
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.fillText('M — MUTE    ·    ESC — RESUME', FIELD.width / 2, 408);
  }

  function drawOver(state, best, time) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const won = state.overReason === 'time';
    panel(FIELD.width / 2 - 320, 130, 640, 460);
    ctx.textAlign = 'center';
    ctx.font = `800 46px ${FONT}`;
    ctx.fillStyle = won ? PALETTE.hull : PALETTE.danger;
    ctx.fillText(won ? 'MISSION COMPLETE' : 'SHIP LOST', FIELD.width / 2, 208);
    ctx.font = `400 17px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      won ? 'The clock ran out — the salvage bay is full of stories.' : 'Your hull gave out among the rocks. The stars keep the wreck.',
      FIELD.width / 2, 244,
    );
    ctx.font = `800 56px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 18;
    ctx.fillText(`${state.score}`, FIELD.width / 2, 316);
    ctx.shadowBlur = 0;
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST ${best}`, FIELD.width / 2, 344);
    const rows = [
      `◆ SALVAGE COLLECTED   ${state.salvage}`,
      `✦ WORLDS DISCOVERED   ${state.discoveries} / 7`,
      `FUEL LEFT             ${Math.round(state.ship.fuel)}%`,
    ];
    ctx.font = `15px ${FONT_MONO}`;
    rows.forEach((row, i) => {
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(row, FIELD.width / 2, 384 + i * 26);
    });
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.accentSoft;
    ctx.fillText('— DISCOVERY LOG —', FIELD.width / 2, 478);
    ctx.font = `12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    state.log.slice(0, 3).forEach((line, i) => {
      ctx.fillText(line.slice(0, 58), FIELD.width / 2, 498 + i * 18);
    });
    // PLAY AGAIN button.
    const pulse = 1 + 0.04 * Math.sin(time * 3);
    ctx.save();
    ctx.translate(FIELD.width / 2, 556);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = PALETTE.accent;
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 20;
    roundRect(ctx, -140, -26, 280, 52, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillStyle = '#fff';
    ctx.fillText('↻  PLAY AGAIN', 0, 7);
    ctx.restore();
  }

  return {
    draw(state, screen, best, particles, muted, time) {
      const cam = cameraFor(state.ship);
      const shake = particles.shakeOffset();
      ctx.save();
      ctx.translate(shake.x, shake.y);
      drawWorld(state, cam, time, particles);
      if (screen === SCREEN_TITLE) drawTitle(state, best, time);
      else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
        drawHud(state, best, muted, time);
        if (screen === SCREEN_PAUSED) drawPaused();
      } else if (screen === SCREEN_OVER) {
        drawHud(state, best, muted, time);
        drawOver(state, best, time);
      }
      ctx.restore();
    },
  };
}
