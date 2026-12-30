// AI 对手（三档难度：选球/ghost ball 瞄准/力度与噪声）
import { S } from './state.js';
import { BALL_R, POCKETS, FELT_L, FELT_T, FELT_W, FELT_H, HEAD_STRING_X, BALL_COLORS } from './constants.js';
import { getCueBall, groupOf, canTargetEight, isValidCuePlacement } from './balls.js';

export { computeAIShot };

function lineBlocked(ax, ay, bx, by, ignoreIds) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1) return false;
  const ux = dx / len;
  const uy = dy / len;
  for (const b of S.balls) {
    if (b.potted || ignoreIds.includes(b.id)) continue;
    const t = (b.x - ax) * ux + (b.y - ay) * uy;
    if (t <= BALL_R * 0.5 || t >= len - BALL_R * 0.5) continue;
    const px = ax + ux * t;
    const py = ay + uy * t;
    if (Math.hypot(b.x - px, b.y - py) < BALL_R * 2.02) return true;
  }
  return false;
}

function computeAIShot() {
  const cue = getCueBall();
  if (S.ballInHand) {
    // Place cue ball nicely behind a random open shot spot
    for (let tries = 0; tries < 25; tries++) {
      const tx = FELT_L + 80 + Math.random() * (S.kitchenOnly ? HEAD_STRING_X - FELT_L - 90 : FELT_W * 0.65);
      const ty = FELT_T + 80 + Math.random() * (FELT_H - 160);
      if (isValidCuePlacement(tx, ty)) {
        cue.x = tx; cue.y = ty;
        break;
      }
    }
    S.ballInHand = false;
    S.kitchenOnly = false;
  }

  const legalTargets = S.balls.filter(b => {
    if (b.potted || b.id === 0) return false;
    if (canTargetEight(1)) return b.id === 8;
    if (S.groups[1] === null) return b.id !== 8;
    return groupOf(b.id) === S.groups[1];
  });

  let best = null;
  for (const obj of legalTargets) {
    for (const p of POCKETS) {
      const dx = p.x - obj.x;
      const dy = p.y - obj.y;
      const dObjP = Math.hypot(dx, dy);
      const ux = dx / dObjP;
      const uy = dy / dObjP;
      const ghostX = obj.x - ux * (BALL_R * 2);
      const ghostY = obj.y - uy * (BALL_R * 2);

      if (lineBlocked(obj.x, obj.y, p.x, p.y, [obj.id])) continue;
      if (lineBlocked(cue.x, cue.y, ghostX, ghostY, [0, obj.id])) continue;

      const cdx = ghostX - cue.x;
      const cdy = ghostY - cue.y;
      const dCueG = Math.hypot(cdx, cdy);
      const cux = cdx / dCueG;
      const cuy = cdy / dCueG;
      const cutDot = cux * ux + cuy * uy;
      if (cutDot < 0.25) continue;

      const score = cutDot * 1.4 - (dObjP + dCueG * 0.6) / 1400;
      if (!best || score > best.score) {
        best = {
          angle: Math.atan2(cdy, cdx),
          power: Math.min(0.68, Math.max(0.22, (dCueG + dObjP) / 1650)),
          score
        };
      }
    }
  }

  const AI_TIERS = {
    novice:      { noise: 0.140, spinMax: 0.00, cutMin: 0.45, pwrJitter: 0.20, smartPos: false },
    easy:        { noise: 0.072, spinMax: 0.10, cutMin: 0.35, pwrJitter: 0.12, smartPos: false },
    normal:      { noise: 0.030, spinMax: 0.22, cutMin: 0.25, pwrJitter: 0.07, smartPos: false },
    master:      { noise: 0.011, spinMax: 0.48, cutMin: 0.18, pwrJitter: 0.03, smartPos: true  },
    grandmaster: { noise: 0.0025,spinMax: 0.65, cutMin: 0.14, pwrJitter: 0.012,smartPos: true  }
  };
  const tier = AI_TIERS[S.aiDiff] || AI_TIERS.normal;
  if (best) {
    // Master & Grandmaster gently apply top/back spin for better cue ball control
    const smartSy = tier.smartPos ? (best.power > 0.52 ? -0.35 : 0.28) : (Math.random() - 0.5) * tier.spinMax;
    const pwr = Math.min(0.86, Math.max(0.20, best.power + (Math.random() - 0.5) * tier.pwrJitter));
    return {
      angle: best.angle + (Math.random() - 0.5) * tier.noise,
      power: S.isBreakShot ? (S.aiDiff === "novice" ? 0.65 : 0.96) : pwr,
      sx: 0,
      sy: smartSy
    };
  }

  // Fallback: hit closest legal ball directly
  const target = legalTargets[0] || S.balls.find(b => b.id !== 0 && !b.potted);
  if (target) {
    return {
      angle: Math.atan2(target.y - cue.y, target.x - cue.x) + (Math.random() - 0.5) * tier.noise * 0.6,
      power: 0.44,
      sx: 0,
      sy: 0
    };
  }
  return { angle: 0, power: 0.5, sx: 0, sy: 0 };
}

// ============================================================
// 12. RENDERING (Real Table + 3D Quaternion Balls + Real Cue)
// ============================================================
