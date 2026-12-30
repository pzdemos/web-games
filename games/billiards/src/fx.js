// 打击特效（冲击波/巧粉烟/火花）与拖尾
import { S } from './state.js';
import { ctx } from './dom.js';
import { BALL_R } from './constants.js';

export { impacts, particles, spawnImpact, spawnChalkPuff, spawnCollisionSparks, stepFx, drawFxLayer, drawSpeedTrails };

let impacts = [];   // shockwave rings / contact flashes
let particles = []; // chalk dust & micro impact sparks

function spawnImpact(x, y, intensity, color = "255,250,235") {
  impacts.push({
    x, y,
    r: 4,
    maxR: 14 + intensity * 26,
    alpha: Math.min(0.95, 0.35 + intensity * 0.6),
    life: 0,
    dur: 0.14 + intensity * 0.10,
    color
  });
}

function spawnChalkPuff(x, y, shotAngle, pwr) {
  const count = 6 + Math.round(pwr * 10);
  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * 1.9;
    const ang = shotAngle + Math.PI + spread;
    const spd = 25 + Math.random() * (65 + pwr * 85);
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r: 1.8 + Math.random() * 2.8,
      life: 0,
      dur: 0.28 + Math.random() * 0.26,
      color: Math.random() > 0.25 ? "95, 185, 245" : "235, 245, 255"
    });
  }
}

function spawnCollisionSparks(x, y, nx, ny, intensity) {
  const count = 2 + Math.round(intensity * 6);
  for (let i = 0; i < count; i++) {
    const baseAng = Math.atan2(ny, nx) + (Math.random() > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5);
    const ang = baseAng + (Math.random() - 0.5) * 1.1;
    const spd = 40 + Math.random() * (90 + intensity * 120);
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r: 1.2 + Math.random() * 1.8,
      life: 0,
      dur: 0.14 + Math.random() * 0.14,
      color: "255, 250, 225"
    });
  }
}

function stepFx(dt) {
  S.shakeMag *= Math.pow(0.001, dt);
  if (S.shakeMag < 0.08) S.shakeMag = 0;

  for (let i = impacts.length - 1; i >= 0; i--) {
    const im = impacts[i];
    im.life += dt;
    if (im.life >= im.dur) impacts.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.08, dt);
    p.vy *= Math.pow(0.08, dt);
    if (p.life >= p.dur) particles.splice(i, 1);
  }
}

// Exact pocket mouth zones so flat rails NEVER block S.balls heading into any of the 6 pockets

function drawFxLayer() {
  // Shockwave rings & contact flashes
  for (const im of impacts) {
    const t = im.life / im.dur;
    const ease = 1 - Math.pow(1 - t, 3);
    const rr = im.r + (im.maxR - im.r) * ease;
    const al = im.alpha * (1 - t);
    ctx.save();
    ctx.strokeStyle = `rgba(${im.color}, ${al * 0.9})`;
    ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
    ctx.beginPath();
    ctx.arc(im.x, im.y, rr, 0, Math.PI * 2);
    ctx.stroke();

    if (t < 0.35) {
      const fa = (1 - t / 0.35) * im.alpha * 0.85;
      const fg = ctx.createRadialGradient(im.x, im.y, 0, im.x, im.y, 14);
      fg.addColorStop(0, `rgba(255,255,255,${fa})`);
      fg.addColorStop(1, `rgba(${im.color},0)`);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(im.x, im.y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Chalk dust & micro impact sparks
  for (const p of particles) {
    const t = p.life / p.dur;
    const al = (1 - t) * 0.72;
    ctx.fillStyle = `rgba(${p.color}, ${al})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (0.7 + t * 0.65), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpeedTrails() {
  for (const b of S.balls) {
    if (b.potted) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 380) continue;
    const norm = Math.min(1, (spd - 380) / 1000);
    const len = Math.min(72, spd * 0.026);
    const ux = b.vx / spd;
    const uy = b.vy / spd;
    const grad = ctx.createLinearGradient(b.x, b.y, b.x - ux * len, b.y - uy * len);
    grad.addColorStop(0, `rgba(255,255,255,${0.26 * norm})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = BALL_R * 1.45;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - ux * len, b.y - uy * len);
    ctx.stroke();
    ctx.restore();
  }
}
