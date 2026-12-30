// 球体数据与摆位工具（无渲染）
import { S } from './state.js';
import { BALL_R, POCKETS, FELT_L, FELT_R, FELT_T, FELT_B, FELT_W, FELT_H, HEAD_STRING_X } from './constants.js';
import { randomQuatFacingUp } from './physics.js';

export { makeBall, getCueBall, groupOf, remainingBallsFor, canTargetEight, isValidCuePlacement };

function makeBall(id, x, y) {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    spinTop: 0,   // follow/draw velocity component along shot direction
    spinSide: 0,  // English affecting cushion rebound & curve
    q: id === 0 ? { w: 1, x: 0, y: 0, z: 0 } : randomQuatFacingUp(),
    potted: false,
    pocketAnim: 0,
    pocketTarget: null
  };
}

function getCueBall() {
  return S.balls.find(b => b.id === 0);
}

function groupOf(id) {
  if (id >= 1 && id <= 7) return "solids";
  if (id >= 9 && id <= 15) return "stripes";
  return "eight";
}

function remainingBallsFor(playerIdx) {
  const g = S.groups[playerIdx];
  if (!g) return S.balls.filter(b => b.id !== 0 && b.id !== 8 && !b.potted);
  return S.balls.filter(b => !b.potted && groupOf(b.id) === g);
}

function canTargetEight(playerIdx) {
  if (S.mode === "practice") return true;
  return S.groups[playerIdx] !== null && remainingBallsFor(playerIdx).length === 0;
}

// ============================================================
// 6. HUD UPDATES
// ============================================================

function isValidCuePlacement(x, y) {
  const maxX = S.kitchenOnly ? HEAD_STRING_X : FELT_R - BALL_R - 2;
  if (x < FELT_L + BALL_R + 2 || x > maxX || y < FELT_T + BALL_R + 2 || y > FELT_B - BALL_R - 2) {
    return false;
  }
  for (const b of S.balls) {
    if (b.id === 0 || b.potted) continue;
    if (Math.hypot(x - b.x, y - b.y) < BALL_R * 2 + 1) return false;
  }
  return true;
}
