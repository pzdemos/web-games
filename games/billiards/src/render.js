// 渲染：实拍桌面/3D 四元数球体/球杆/辅助线
import { S } from './state.js';
import { canvas, ctx, cueCanvas, cueCtx, fitCueOverlay } from './dom.js';
import { WORLD_W, WORLD_H, FELT_L, FELT_R, FELT_T, FELT_B, FELT_W, FELT_H, BALL_R, HEAD_STRING_X, FOOT_SPOT_X, CENTER_Y, POCKETS, BALL_COLORS, BALL_PALETTES, FELT_BOUNCE_RGB, PRO_CUP_DOTS } from './constants.js';
import { FELT_URLS, FELT_PORTRAIT_URLS, CUE_URLS } from './assets.js';
import { drawFxLayer, drawSpeedTrails } from './fx.js';
import { qRotateVec } from './physics.js';
import { FELT_ORDER } from './constants.js';
import { isPortraitTable, onDeviceChange } from './device.js';
import { canLocalAim } from './netstate.js';
import { updatePowerUI } from './ui.js';
import { groupOf, getCueBall, canTargetEight } from './balls.js';
import { winModal, keysModal, menuModal } from './dom.js';
import { NET } from './netstate.js';

export { tableImgs, tablePortraitImgs, cueImgs, render, fitCanvas };

const tableImgs = {};
const tablePortraitImgs = {};
const cueImgs = {};

FELT_ORDER.forEach(key => {
  const ti = new Image();
  ti.onload = () => { if (key === S.currentFelt) render(); };
  ti.src = FELT_URLS[key];
  tableImgs[key] = ti;

  const pi = new Image();
  pi.onload = () => { if (key === S.currentFelt) render(); };
  pi.src = FELT_PORTRAIT_URLS[key];
  tablePortraitImgs[key] = pi;

  const ci = new Image();
  ci.onload = () => { if (key === S.currentCue) render(); };
  ci.src = CUE_URLS[key];
  cueImgs[key] = ci;
});

function drawFallbackTable() {
  ctx.fillStyle = "#3a261c";
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const grad = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 80, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.55);
  grad.addColorStop(0, "#1c8070");
  grad.addColorStop(1, "#0d4a41");
  ctx.fillStyle = grad;
  ctx.fillRect(FELT_L, FELT_T, FELT_W, FELT_H);
  ctx.fillStyle = "#08090a";
  for (const p of POCKETS) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Rich Aramith Tournament phenolic resin palettes (core glow -> saturated body -> deep lacquer rim)

function drawNumberDisc(x, y, r, b, nVec, xAxisVec) {
  const dx = nVec.x * r * 0.71;
  const dy = nVec.y * r * 0.71;
  const zVis = Math.max(0.18, nVec.z);
  const rot = Math.atan2(xAxisVec.y, xAxisVec.x);

  ctx.save();
  ctx.translate(x + dx, y + dy);
  if (isPortrait()) ctx.rotate(Math.PI / 2);    // 竖屏 CTM 为 R(−π/2)，局部 +π/2 回正让数字与横屏同向
  ctx.rotate(rot);
  ctx.scale(1, Math.max(0.24, Math.min(1, zVis * 1.12)));

  // Subtle recessed enamel rim shadow
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.455, 0, Math.PI * 2);
  ctx.fill();

  // Warm ivory enamel disc
  const dg = ctx.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.04, 0, 0, r * 0.43);
  dg.addColorStop(0, "#fffdf9");
  dg.addColorStop(0.82, "#f4eee0");
  dg.addColorStop(1, "#dfd5c0");
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.425, 0, Math.PI * 2);
  ctx.fill();

  // Ultra-crisp inner ring border
  ctx.strokeStyle = "rgba(25, 22, 18, 0.24)";
  ctx.lineWidth = Math.max(0.6, r * 0.04);
  ctx.stroke();

  // Crisp tournament typography
  ctx.fillStyle = "#111317";
  ctx.font = `800 ${Math.round(r * 0.50)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = String(b.id);
  ctx.fillText(label, 0, r * 0.02);

  // Classic underline bar for 6 and 9
  if (b.id === 6 || b.id === 9) {
    ctx.fillRect(-r * 0.11, r * 0.21, r * 0.22, Math.max(0.9, r * 0.06));
  }
  ctx.restore();
}

function drawBall(b) {
  if (b.potted && b.pocketAnim >= 1) return;
  const tDrop = b.potted ? b.pocketAnim : 0;
  const scale = b.potted ? Math.max(0.18, 1 - 0.62 * tDrop * tDrop) : 1;
  const r = BALL_R * scale;
  const x = b.x;
  const y = b.y;
  const clippedDrop = b.potted && b.pocketTarget;
  if (clippedDrop) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.pocketTarget.x, b.pocketTarget.y, (b.pocketTarget.r || 30) * 1.05, 0, Math.PI * 2);
    ctx.clip();
  }

  const lx = (x - WORLD_W * 0.5) / (WORLD_W * 0.5);
  const ly = (y - WORLD_H * 0.5) / (WORLD_H * 0.5);

  // 竖屏 CTM 为 R(−π/2)：给定的屏幕偏移 (dx,dy) 需先逆变换到世界 (−dy, dx) 才能在屏幕上落在同一侧；光源左上
  const P = isPortrait();
  const ox = (dx, dy) => (P ? -dy : dx);
  const oy = (dx, dy) => (P ? dx : dy);

  // 1. Two-layer studio shadow: soft directional lamp shadow + tight contact AO underneath
  if (!b.potted) {
    const sx = x + lx * 4.4 + ox(2.4, 3.6);
    const sy = y + ly * 4.4 + oy(2.4, 3.6);
    const sg = ctx.createRadialGradient(sx, sy, r * 0.12, sx, sy, r * 1.32);
    sg.addColorStop(0, "rgba(0,0,0,0.48)");
    sg.addColorStop(0.55, "rgba(0,0,0,0.22)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.32, 0, Math.PI * 2);
    ctx.fill();

    const ax = x + ox(0.6, 1.4), ay = y + oy(0.6, 1.4);
    const ao = ctx.createRadialGradient(ax, ay, r * 0.08, ax, ay, r * 0.96);
    ao.addColorStop(0, "rgba(0,0,0,0.58)");
    ao.addColorStop(0.65, "rgba(0,0,0,0.20)");
    ao.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.96, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();

  const isStripe = b.id >= 9 && b.id <= 15;
  const pal = BALL_PALETTES[b.id] || BALL_PALETTES[0];

  // 2. Phenolic resin base sphere with rich radial pigment depth
  if (isStripe) {
    const bg = ctx.createRadialGradient(x + ox(-r * 0.30, -r * 0.34), y + oy(-r * 0.30, -r * 0.34), r * 0.08, x, y, r * 1.06);
    bg.addColorStop(0, "#fffdf8");
    bg.addColorStop(0.64, "#f4eee0");
    bg.addColorStop(0.90, "#dcd2bc");
    bg.addColorStop(1, "#b4a890");
    ctx.fillStyle = bg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // True 3D equatorial stripe band with rich internal color gradient
    const axis = qRotateVec(b.q, { x: 0, y: 1, z: 0 });
    const angle2D = Math.atan2(axis.y, axis.x);
    const tiltZ = Math.max(-0.96, Math.min(0.96, axis.z));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle2D - Math.PI * 0.5);
    const shift = tiltZ * r * 0.72;
    const bandH = r * 0.62 * Math.sqrt(Math.max(0.18, 1 - tiltZ * tiltZ * 0.52));
    const stg = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.08, 0, shift, r * 1.25);
    stg.addColorStop(0, pal.hi);
    stg.addColorStop(0.52, pal.mid);
    stg.addColorStop(1, pal.lo);
    ctx.fillStyle = stg;
    ctx.beginPath();
    ctx.ellipse(0, shift, r * 1.48, bandH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    const bg = ctx.createRadialGradient(x + ox(-r * 0.30, -r * 0.34), y + oy(-r * 0.30, -r * 0.34), r * 0.08, x, y, r * 1.08);
    bg.addColorStop(0, pal.hi);
    bg.addColorStop(0.50, pal.mid);
    bg.addColorStop(0.88, pal.lo);
    bg.addColorStop(1, "#0b0c10");
    ctx.fillStyle = bg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 3. Dual-sided 3D number discs (object S.balls) or 6-dot Aramith Pro-Cup measle cue ball
  if (b.id > 0) {
    const nFront = qRotateVec(b.q, { x: 0, y: 0, z: 1 });
    const xAxis = qRotateVec(b.q, { x: 1, y: 0, z: 0 });
    if (nFront.z > -0.10) {
      drawNumberDisc(x, y, r, b, nFront, xAxis);
    }
    const nBack = { x: -nFront.x, y: -nFront.y, z: -nFront.z };
    if (nBack.z > -0.10) {
      drawNumberDisc(x, y, r, b, nBack, { x: -xAxis.x, y: xAxis.y, z: -xAxis.z });
    }
  } else {
    // 6 symmetric crimson measle spots so English/spin is vividly visible in 3D
    for (const v of PRO_CUP_DOTS) {
      const rv = qRotateVec(b.q, v);
      if (rv.z > -0.05) {
        const dotR = r * 0.145 * Math.max(0.45, rv.z);
        const px = x + rv.x * r * 0.78;
        const py = y + rv.y * r * 0.78;
        ctx.save();
        ctx.translate(px, py);
        ctx.fillStyle = `rgba(196, 26, 26, ${Math.min(0.92, 0.35 + rv.z * 0.62)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, dotR * (0.65 + rv.z * 0.35), dotR, Math.atan2(rv.y, rv.x), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 4. Spherical ambient occlusion & subtle table-felt bounce rim light
  const shade = ctx.createRadialGradient(x + ox(-r * 0.28, -r * 0.32), y + oy(-r * 0.28, -r * 0.32), r * 0.12, x, y, r * 1.03);
  shade.addColorStop(0, "rgba(255,255,255,0.16)");
  shade.addColorStop(0.50, "rgba(255,255,255,0)");
  shade.addColorStop(0.80, "rgba(0,0,0,0.18)");
  shade.addColorStop(1, "rgba(0,0,0,0.52)");
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  const bounceRgb = FELT_BOUNCE_RGB[S.currentFelt] || FELT_BOUNCE_RGB.emerald;
  const rim = ctx.createRadialGradient(x + ox(r * 0.24, r * 0.34), y + oy(r * 0.24, r * 0.34), r * 0.45, x, y, r * 1.02);
  rim.addColorStop(0, `rgba(${bounceRgb}, 0)`);
  rim.addColorStop(0.82, `rgba(${bounceRgb}, 0.20)`);
  rim.addColorStop(1, `rgba(${bounceRgb}, 0.36)`);
  ctx.fillStyle = rim;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  // 5. Dual-layer clearcoat lacquer specular highlights (shifts subtly relative to overhead lamp)
  const hx = x + ox(-r * 0.30, -r * 0.33) - lx * r * 0.08;
  const hy = y + oy(-r * 0.30, -r * 0.33) - ly * r * 0.08;
  const specHalo = ctx.createRadialGradient(hx, hy, r * 0.02, hx, hy, r * 0.42);
  specHalo.addColorStop(0, "rgba(255,255,255,0.86)");
  specHalo.addColorStop(0.32, "rgba(255,255,255,0.36)");
  specHalo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = specHalo;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Crisp curved softbox window reflection
  ctx.save();
  ctx.translate(hx + ox(r * 0.02, r * 0.01), hy + oy(r * 0.02, r * 0.01));
  ctx.rotate((P ? Math.PI / 2 : 0) - Math.PI * 0.24);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.20, r * 0.105, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle secondary cool rim specular on lower-right curve
  ctx.fillStyle = "rgba(220,238,255,0.22)";
  ctx.beginPath();
  ctx.ellipse(x + ox(r * 0.38, r * 0.36), y + oy(r * 0.38, r * 0.36), r * 0.14, r * 0.06, (P ? Math.PI / 2 : 0) - Math.PI * 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Darkening as ball drops into pocket
  if (b.potted) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.92, tDrop * 1.15)})`;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
  if (clippedDrop) ctx.restore();
}

function computeGhostBallHit(cue, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let bestT = 1600;
  let hitBall = null;

  // Distance to cushions
  if (dx > 0.0001) bestT = Math.min(bestT, (FELT_R - BALL_R - cue.x) / dx);
  if (dx < -0.0001) bestT = Math.min(bestT, (FELT_L + BALL_R - cue.x) / dx);
  if (dy > 0.0001) bestT = Math.min(bestT, (FELT_B - BALL_R - cue.y) / dy);
  if (dy < -0.0001) bestT = Math.min(bestT, (FELT_T + BALL_R - cue.y) / dy);

  // Ray vs expanded ball circles (radius 2*BALL_R)
  const R2 = BALL_R * 2;
  for (const b of S.balls) {
    if (b.id === 0 || b.potted) continue;
    const ox = cue.x - b.x;
    const oy = cue.y - b.y;
    const proj = ox * dx + oy * dy;
    const c = ox * ox + oy * oy - R2 * R2;
    const disc = proj * proj - c;
    if (disc >= 0) {
      const t = -proj - Math.sqrt(disc);
      if (t > 1 && t < bestT) {
        bestT = t;
        hitBall = b;
      }
    }
  }
  return {
    t: Math.max(0, bestT),
    gx: cue.x + dx * bestT,
    gy: cue.y + dy * bestT,
    hitBall
  };
}

function drawAimGuide(cue) {
  if (!S.showGuide || S.state !== "aiming") return;
  const spectating = S.mode === "online" && NET.peerJoined && S.turn !== NET.mySeat;
  if (!canLocalAim() && !spectating) return;
  const hit = computeGhostBallHit(cue, S.aimAngle);

  ctx.save();
  // Dashed main line
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(cue.x + Math.cos(S.aimAngle) * (BALL_R + 2), cue.y + Math.sin(S.aimAngle) * (BALL_R + 2));
  ctx.lineTo(hit.gx, hit.gy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ghost ball ring
  const legal = !hit.hitBall || S.groups[S.turn] === null || S.mode === "practice" ||
    (canTargetEight(S.turn) ? hit.hitBall.id === 8 : groupOf(hit.hitBall.id) === S.groups[S.turn]);
  ctx.strokeStyle = S.aimLocked ? "rgba(245, 185, 66, 0.95)" : (legal ? "rgba(255, 255, 255, 0.88)" : "rgba(239, 83, 80, 0.9)");
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hit.gx, hit.gy, BALL_R, 0, Math.PI * 2);
  ctx.stroke();

  // Object ball target direction preview
  if (hit.hitBall) {
    const nx = hit.hitBall.x - hit.gx;
    const ny = hit.hitBall.y - hit.gy;
    const nl = Math.hypot(nx, ny) || 1;
    const ux = nx / nl;
    const uy = ny / nl;
    ctx.strokeStyle = legal ? "rgba(34, 224, 154, 0.92)" : "rgba(239, 83, 80, 0.85)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(hit.hitBall.x, hit.hitBall.y);
    ctx.lineTo(hit.hitBall.x + ux * 115, hit.hitBall.y + uy * 115);
    ctx.stroke();

    // Subtle cue ball tangent line
    const dx = Math.cos(S.aimAngle);
    const dy = Math.sin(S.aimAngle);
    const dot = dx * ux + dy * uy;
    const tx = dx - dot * ux;
    const ty = dy - dot * uy;
    const tl = Math.hypot(tx, ty);
    if (tl > 0.08) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hit.gx, hit.gy);
      ctx.lineTo(hit.gx + (tx / tl) * 58, hit.gy + (ty / tl) * 58);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function isPortrait() { return canvas.dataset.portrait === "1"; }

function drawCueStick(cue) {
  // Clear full-viewport overlay every frame
  cueCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!cue || cue.potted) return;
  if (S.state !== "aiming" && S.state !== "strike_anim" && S.state !== "ai_thinking") return;
  if (menuModal.classList.contains("open") || winModal.classList.contains("open") || keysModal.classList.contains("open")) return;

  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const portrait = canvas.dataset.portrait === "1";
  const scale = portrait ? rect.width / WORLD_H : rect.width / WORLD_W;

  const angle = S.state === "strike_anim" ? S.strikeAngle : S.aimAngle;
  let pullback = 24 + S.power * 135;
  if (S.state === "strike_anim") {
    const startPull = 24 + S.strikePower * 135;
    const ease = Math.min(1, S.strikeAnimT * S.strikeAnimT);
    pullback = startPull * (1 - ease) + 12 * ease;
  } else if (S.state === "ai_thinking") {
    pullback = 36 + Math.sin(performance.now() * 0.008) * 14;
  }

  const cueLen = 470;
  const cueThick = 20;

  cueCtx.save();
  if (portrait) {
    cueCtx.translate(rect.left + cue.y * scale, rect.top + (WORLD_W - cue.x) * scale);
    cueCtx.rotate(-Math.PI / 2);   // 竖屏 CTM 为 R(−π/2)：杆本地系需 M·R(angle+π) = R(angle+π/2)
  } else {
    cueCtx.translate(rect.left + cue.x * scale, rect.top + cue.y * scale);
  }
  cueCtx.scale(scale, scale);
  // Apply matching micro screen shake if active
  if (S.shakeMag > 0.1) {
    cueCtx.translate((Math.random() - 0.5) * S.shakeMag * 1.2, (Math.random() - 0.5) * S.shakeMag * 1.2);
  }
  // cue_*.png has tip on the LEFT (x=0), so rotate by angle + PI so tip faces the cue ball!
  cueCtx.rotate(angle + Math.PI);

  // Soft cast shadow on felt & extending across outer frame
  cueCtx.save();
  cueCtx.translate(0, 7);
  cueCtx.fillStyle = "rgba(0,0,0,0.34)";
  cueCtx.beginPath();
  cueCtx.roundRect(pullback, -cueThick * 0.25, cueLen, cueThick * 0.55, 4);
  cueCtx.fill();
  cueCtx.restore();

  const activeCue = cueImgs[S.currentCue];
  if (activeCue && activeCue.complete && activeCue.naturalWidth > 0) {
    cueCtx.drawImage(activeCue, pullback, -cueThick * 0.5, cueLen, cueThick);
  } else {
    const g = cueCtx.createLinearGradient(pullback, 0, pullback + cueLen, 0);
    g.addColorStop(0, "#1d75bd");
    g.addColorStop(0.02, "#eee8d5");
    g.addColorStop(0.42, "#d8b888");
    g.addColorStop(0.45, "#2b2b2b");
    g.addColorStop(1, "#3d2217");
    cueCtx.fillStyle = g;
    cueCtx.fillRect(pullback, -4, cueLen, 8);
  }
  cueCtx.restore();
}

function render() {
  const portrait = isPortrait();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  if (S.shakeMag > 0.1) {
    ctx.translate((Math.random() - 0.5) * S.shakeMag * 2, (Math.random() - 0.5) * S.shakeMag * 2);
  }

  // 1. Real generated pool table background
  if (portrait) {
    const img = tablePortraitImgs[S.currentFelt];
    const feltReady = img && img.complete && img.naturalWidth;
    if (feltReady) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.transform(0, -1, 1, 0, 0, WORLD_W); // 世界(x,y) → 画布(y, W−x)
    if (!feltReady) drawFallbackTable();
  } else {
    const activeTable = tableImgs[S.currentFelt];
    if (activeTable && activeTable.complete && activeTable.naturalWidth > 0) {
      ctx.drawImage(activeTable, 0, 0, WORLD_W, WORLD_H);
    } else {
      drawFallbackTable();
    }
  }

  // 2. Highlight head string when placing break/kitchen ball-in-hand
  if (S.ballInHand && S.kitchenOnly) {
    ctx.save();
    ctx.fillStyle = "rgba(34, 197, 139, 0.08)";
    ctx.fillRect(FELT_L, FELT_T, HEAD_STRING_X - FELT_L, FELT_H);
    ctx.strokeStyle = "rgba(34, 197, 139, 0.55)";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(HEAD_STRING_X, FELT_T);
    ctx.lineTo(HEAD_STRING_X, FELT_B);
    ctx.stroke();
    ctx.restore();
  }

  const cue = getCueBall();
  // 3. Aiming guide
  if (cue && !cue.potted) drawAimGuide(cue);

  // 3.5 Subtle high-speed motion trails
  drawSpeedTrails();

  // 4. All S.balls (dropping S.balls first so they fall under live S.balls & pocket rim)
  for (const b of S.balls) if (b.potted) drawBall(b);
  for (const b of S.balls) if (!b.potted) drawBall(b);

  // 4.5 Impact flashes, shockwaves & chalk dust
  drawFxLayer();

  // 5. Ball-in-hand pulse ring around cue ball
  if (S.ballInHand && cue && !cue.potted) {
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
    ctx.strokeStyle = `rgba(34, 197, 139, ${0.45 + pulse * 0.45})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cue.x, cue.y, BALL_R + 7 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 6. Real transparent cue stick on unclipped viewport overlay
  ctx.restore();
  drawCueStick(cue);
}

// ============================================================
// 13. RESPONSIVE CANVAS FIT (PC & MOBILE)
// ============================================================
function fitCanvas() {
  const wrap = document.getElementById("tableWrap");
  const rect = wrap.getBoundingClientRect();
  const portrait = isPortraitTable() && rect.height > rect.width;
  canvas.dataset.portrait = portrait ? "1" : "";
  const aspect = WORLD_W / WORLD_H;
  let cw, ch;
  if (portrait) {
    canvas.width = WORLD_H; canvas.height = WORLD_W;
    const availW = rect.width, availH = rect.height;
    let cw = availW, ch = cw * (WORLD_W / WORLD_H);
    if (ch > availH) { ch = availH; cw = ch * (WORLD_H / WORLD_W); }
    canvas.style.width = Math.max(135, Math.floor(cw)) + "px";
    canvas.style.height = Math.max(240, Math.floor(ch)) + "px";
  } else {
    canvas.width = WORLD_W; canvas.height = WORLD_H;
    cw = rect.width;
    ch = cw / aspect;
    if (ch > rect.height) {
      ch = rect.height;
      cw = ch * aspect;
    }
    canvas.style.width = Math.max(240, Math.floor(cw)) + "px";
    canvas.style.height = Math.max(135, Math.floor(ch)) + "px";
  }
  fitCueOverlay();
  updatePowerUI();
}
window.addEventListener("resize", fitCanvas);
onDeviceChange(fitCanvas);

// ============================================================
// 14. MAIN LOOP
// ============================================================
