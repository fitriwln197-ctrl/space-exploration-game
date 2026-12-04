// Particles, floating score pop-ups and trauma-based screen shake. One pool,
// allocated once: short-lived effects never allocate in the loop, so the frame
// budget stays flat over a long session.

export function createParticles(capacity = 320) {
  const particles = [];
  for (let i = 0; i < capacity; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', drag: 0, glow: false });
  }
  const popups = [];
  for (let i = 0; i < 24; i += 1) {
    popups.push({ active: false, x: 0, y: 0, life: 0, maxLife: 1, text: '', color: '#fff', size: 18 });
  }
  let trauma = 0;

  function spawn(x, y, vx, vy, life, size, color, drag = 0.9, glow = false) {
    for (const particle of particles) {
      if (particle.active) continue;
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = vx;
      particle.vy = vy;
      particle.life = life;
      particle.maxLife = life;
      particle.size = size;
      particle.color = color;
      particle.drag = drag;
      particle.glow = glow;
      return;
    }
  }

  return {
    /** A radial burst of sparks. */
    burst(x, y, count, color, speed = 220, life = 0.7) {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const power = speed * (0.3 + Math.random() * 0.7);
        spawn(x, y, Math.cos(angle) * power, Math.sin(angle) * power, life * (0.5 + Math.random() * 0.5), 1.5 + Math.random() * 2.5, color, 1.6, true);
      }
    },
    /** A ring of embers that reads as an explosion. */
    explosion(x, y) {
      this.burst(x, y, 42, '#f59e0b', 300, 0.9);
      this.burst(x, y, 26, '#ef4444', 190, 1.1);
      this.burst(x, y, 18, '#f8fafc', 120, 0.6);
      this.addTrauma(0.7);
    },
    /** A small exhaust puff behind the ship. */
    exhaust(x, y, vx, vy, color = '#60a5fa') {
      spawn(x, y, vx + (Math.random() - 0.5) * 40, vy + (Math.random() - 0.5) * 40, 0.35 + Math.random() * 0.2, 2 + Math.random() * 2, color, 2.2, true);
    },
    /** A rising number or label. ease-out rise, fade at the end. */
    popup(x, y, text, color = '#f8fafc', size = 18) {
      for (const item of popups) {
        if (item.active) continue;
        item.active = true;
        item.x = x;
        item.y = y;
        item.life = 1.1;
        item.maxLife = 1.1;
        item.text = text;
        item.color = color;
        item.size = size;
        return;
      }
    },
    addTrauma(amount) {
      trauma = Math.min(1, trauma + amount);
    },
    /** Trauma squared, so small bumps barely move and big hits really shake. */
    shakeOffset() {
      const t = trauma * trauma;
      return { x: (Math.random() * 2 - 1) * 14 * t, y: (Math.random() * 2 - 1) * 14 * t };
    },
    update(dt) {
      trauma = Math.max(0, trauma - dt * 1.6);
      for (const particle of particles) {
        if (!particle.active) continue;
        particle.life -= dt;
        if (particle.life <= 0) {
          particle.active = false;
          continue;
        }
        const drag = Math.exp(-particle.drag * dt);
        particle.vx *= drag;
        particle.vy *= drag;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
      }
      for (const item of popups) {
        if (!item.active) continue;
        item.life -= dt;
        if (item.life <= 0) item.active = false;
      }
    },
    draw(ctx) {
      for (const particle of particles) {
        if (!particle.active) continue;
        const alpha = Math.max(0, particle.life / particle.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = particle.color;
        if (particle.glow) ctx.shadowColor = particle.color;
        else ctx.shadowColor = 'transparent';
        ctx.shadowBlur = particle.glow ? 8 : 0;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      for (const item of popups) {
        if (!item.active) continue;
        const age = 1 - item.life / item.maxLife;
        // ease-out rise: fast at first, settling as it fades.
        const rise = 46 * (1 - (1 - age) * (1 - age));
        ctx.globalAlpha = Math.max(0, 1 - age * age);
        ctx.font = `700 ${item.size}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = item.color;
        ctx.shadowColor = item.color;
        ctx.shadowBlur = 10;
        ctx.fillText(item.text, item.x, item.y - rise);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    },
    reset() {
      for (const particle of particles) particle.active = false;
      for (const item of popups) item.active = false;
      trauma = 0;
    },
  };
}
