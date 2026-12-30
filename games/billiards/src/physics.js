// 确定性物理引擎（碰撞/库边/袋口/旋转）——行为敏感区，保持逐行等价
import { S } from './state.js';
import { BALL_R, POCKETS, FELT_L, FELT_R, FELT_T, FELT_B, FELT_W, FELT_H, CENTER_Y, CORNER_MOUTH, SIDE_MOUTH_HALF, BALL_COLORS } from './constants.js';
import { playBallClack, playCushionThump, playPocketDrop, playChime } from './audio.js';
import { spawnImpact, spawnChalkPuff, spawnCollisionSparks } from './fx.js';

let lastClackAt = 0;

export { qNorm, qMul, qFromAxisAngle, qRotateVec, stepPhysics, allBallsStopped, randomQuatFacingUp };

function qNorm(q) {
  const l = Math.hypot(q.w, q.x, q.y, q.z) || 1;
  q.w /= l; q.x /= l; q.y /= l; q.z /= l;
  return q;
}

function qMul(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w
  };
}

function qFromAxisAngle(ax, ay, az, angle) {
  const h = angle * 0.5;
  const s = Math.sin(h);
  return { w: Math.cos(h), x: ax * s, y: ay * s, z: az * s };
}

function qRotateVec(q, v) {
  const u = { x: q.x, y: q.y, z: q.z };
  const s = q.w;
  const dotUV = u.x * v.x + u.y * v.y + u.z * v.z;
  const dotUU = u.x * u.x + u.y * u.y + u.z * u.z;
  const cx = u.y * v.z - u.z * v.y;
  const cy = u.z * v.x - u.x * v.z;
  const cz = u.x * v.y - u.y * v.x;
  return {
    x: 2 * dotUV * u.x + (s * s - dotUU) * v.x + 2 * s * cx,
    y: 2 * dotUV * u.y + (s * s - dotUU) * v.y + 2 * s * cy,
    z: 2 * dotUV * u.z + (s * s - dotUU) * v.z + 2 * s * cz
  };
}

function randomQuatFacingUp() {
  // Slightly tilted upright so numbers remain visible and readable at rack start
  const zAng = (Math.random() - 0.5) * 0.35;
  const xAng = (Math.random() - 0.5) * 0.25;
  const yAng = (Math.random() - 0.5) * 0.25;
  return qNorm(qMul(qFromAxisAngle(0, 0, 1, zAng), qMul(qFromAxisAngle(1, 0, 0, xAng), qFromAxisAngle(0, 1, 0, yAng))));
}

// ============================================================
// 4. GAME STATE
// ============================================================

function isInLeftRightMouth(y) {
  return (y < FELT_T + CORNER_MOUTH) || (y > FELT_B - CORNER_MOUTH);
}

function isInTopBottomMouth(x) {
  if (x < FELT_L + CORNER_MOUTH || x > FELT_R - CORNER_MOUTH) return true;
  if (Math.abs(x - 671.5) < SIDE_MOUTH_HALF) return true;
  return false;
}

function stepPhysics(dt) {
  const SUB = 16;
  const sdt = dt / SUB;
  const activeBalls = S.balls.filter(b => !b.potted);

  for (let s = 0; s < SUB; s++) {
    // Move + friction + 3D rolling quaternion
    for (const b of activeBalls) {
      b.x += b.vx * sdt;
      b.y += b.vy * sdt;

      const spd = Math.hypot(b.vx, b.vy);
      if (spd > 0.1) {
        // Gentle English swerve effect on cloth
        if (b.id === 0 && Math.abs(b.spinSide) > 0.01) {
          const perpX = -b.vy / spd;
          const perpY = b.vx / spd;
          const swerve = b.spinSide * 18 * sdt;
          b.vx += perpX * swerve;
          b.vy += perpY * swerve;
        }

        // Realistic worsted Simonis cloth resistance: long effortless glide at high speed, smooth settle at low speed
        // Open-table 100% shot travels ~4.5-5.5 table lengths (rebounding cleanly off K-66 cushions)
        let decelRate;
        if (spd > 1400) {
          decelRate = 290 + spd * 0.24;
        } else if (spd > 380) {
          decelRate = 175 + spd * 0.14;
        } else {
          decelRate = 155 + spd * 0.10;
        }
        const decel = Math.max(0, spd - decelRate * sdt);
        const scale = decel / spd;
        b.vx *= scale;
        b.vy *= scale;

        // True 3D rolling axis: cross((0,0,1), (vx,vy,0)) = (-vy, vx, 0)
        const dist = spd * sdt;
        const angle = dist / BALL_R;
        const dq = qFromAxisAngle(-b.vy / spd, b.vx / spd, 0, angle);
        b.q = qNorm(qMul(dq, b.q));
      } else {
        b.vx = 0;
        b.vy = 0;
        b.spinTop *= 0.85;
        b.spinSide *= 0.85;
      }
    }

    // Pocket capture & gentle leather-jaw funneling check
    for (const b of activeBalls) {
      if (b.potted) continue;
      for (const p of POCKETS) {
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const d = Math.hypot(dx, dy);
        const captureR = p.type === "corner" ? 32 : 30.5;
        const crossedSideEdge = (p.type === "side") && Math.abs(b.x - p.x) < (SIDE_MOUTH_HALF - 3) &&
          ((p.y < CENTER_Y && b.y < FELT_T + 4) || (p.y > CENTER_Y && b.y > FELT_B - 4));
        const crossedCornerEdge = (p.type === "corner") && d < 38 &&
          (b.x < FELT_L + 8 || b.x > FELT_R - 8 || b.y < FELT_T + 8 || b.y > FELT_B - 8);

        if (d < captureR || crossedSideEdge || crossedCornerEdge) {
          const entrySpeed = Math.hypot(b.vx, b.vy);
          b.potted = true;
          b.pocketAnim = 0.01;
          b.dropStartX = b.x;
          b.dropStartY = b.y;
          b.pocketTarget = { x: p.x, y: p.y, r: p.r };
          b.vx = 0;
          b.vy = 0;
          b.spinTop = 0;
          b.spinSide = 0;
          S.pottedThisTurn.push(b.id);
          playPocketDrop(p.x, entrySpeed);
          spawnImpact(p.x, p.y, Math.min(0.62, 0.28 + entrySpeed / 1800), "255,215,130");
          break;
        }
        // Smooth pocket rim gravity: never stalls slow S.balls overhanging the lip
        const funnelR = p.type === "corner" ? 54 : 56;
        if (d < funnelR && d > 1) {
          const toward = (b.vx * dx + b.vy * dy) / d;
          const onLip = d < (p.r + BALL_R * 0.72);
          if (onLip || toward > -5) {
            const pull = (onLip ? 880 : 560) * sdt;
            b.vx += (dx / d) * pull;
            b.vy += (dy / d) * pull;
          }
        }
      }
    }

    // Cushion collisions (per-rail mouth cutouts so S.balls roll cleanly into side & corner pockets!)
    for (const b of activeBalls) {
      if (b.potted) continue;
      let hitRail = false;
      const bounce = 0.85;
      const inLR = isInLeftRightMouth(b.y);
      const inTB = isInTopBottomMouth(b.x);

      if (!inLR && b.x - BALL_R < FELT_L) {
        b.x = FELT_L + BALL_R;
        const oldVx = Math.abs(b.vx);
        b.vx = oldVx * bounce;
        if (Math.abs(b.spinSide) > 0.02) {
          b.vy += b.spinSide * oldVx * 0.28;
          b.spinSide *= 0.45;
        }
        if (oldVx > 35) { playCushionThump(oldVx, b.x); if (oldVx > 220) spawnImpact(b.x, b.y, Math.min(1, oldVx/900), "140,255,210"); }
        hitRail = true;
      } else if (!inLR && b.x + BALL_R > FELT_R) {
        b.x = FELT_R - BALL_R;
        const oldVx = Math.abs(b.vx);
        b.vx = -oldVx * bounce;
        if (Math.abs(b.spinSide) > 0.02) {
          b.vy -= b.spinSide * oldVx * 0.28;
          b.spinSide *= 0.45;
        }
        if (oldVx > 35) { playCushionThump(oldVx, b.x); if (oldVx > 220) spawnImpact(b.x, b.y, Math.min(1, oldVx/900), "140,255,210"); }
        hitRail = true;
      }
      if (!inTB && b.y - BALL_R < FELT_T) {
        b.y = FELT_T + BALL_R;
        const oldVy = Math.abs(b.vy);
        b.vy = oldVy * bounce;
        if (Math.abs(b.spinSide) > 0.02) {
          b.vx -= b.spinSide * oldVy * 0.28;
          b.spinSide *= 0.45;
        }
        if (oldVy > 35) { playCushionThump(oldVy, b.x); if (oldVy > 220) spawnImpact(b.x, b.y, Math.min(1, oldVy/900), "140,255,210"); }
        hitRail = true;
      } else if (!inTB && b.y + BALL_R > FELT_B) {
        b.y = FELT_B - BALL_R;
        const oldVy = Math.abs(b.vy);
        b.vy = -oldVy * bounce;
        if (Math.abs(b.spinSide) > 0.02) {
          b.vx += b.spinSide * oldVy * 0.28;
          b.spinSide *= 0.45;
        }
        if (oldVy > 35) { playCushionThump(oldVy, b.x); if (oldVy > 220) spawnImpact(b.x, b.y, Math.min(1, oldVy/900), "140,255,210"); }
        hitRail = true;
      }
      if (hitRail && S.firstHitBall !== null) S.railHitAfterContact = true;
    }

    // Ball-to-ball elastic collisions
    const minDist = BALL_R * 2;
    for (let i = 0; i < activeBalls.length; i++) {
      const a = activeBalls[i];
      if (a.potted) continue;
      for (let j = i + 1; j < activeBalls.length; j++) {
        const b = activeBalls[j];
        if (b.potted) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < minDist && d > 0.0001) {
          const nx = dx / d;
          const ny = dy / d;
          // Resolve overlap
          const overlap = (minDist - d) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // Relative velocity along normal
          const rvx = a.vx - b.vx;
          const rvy = a.vy - b.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal > 0) {
            const e = 0.955; // phenolic resin restitution
            const impulse = ((1 + e) * velAlongNormal) * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;

            // Record first hit by cue ball & apply follow/draw spin!
            const cueHit = (a.id === 0 || b.id === 0);
            if (cueHit) {
              const cue = a.id === 0 ? a : b;
              const obj = a.id === 0 ? b : a;
              if (S.firstHitBall === null) {
                S.firstHitBall = obj.id;
                // Follow / Draw (高杆/低杆) impulse
                if (Math.abs(cue.spinTop) > 10) {
                  const dirX = a.id === 0 ? nx : -nx;
                  const dirY = a.id === 0 ? ny : -ny;
                  cue.vx += dirX * cue.spinTop * 0.58;
                  cue.vy += dirY * cue.spinTop * 0.58;
                  cue.spinTop *= 0.2;
                }
              }
            }

            const hitIntensity = Math.min(1, velAlongNormal / 950);
            if (velAlongNormal > 95) {
              const cx = (a.x + b.x) * 0.5;
              const cy = (a.y + b.y) * 0.5;
              spawnImpact(cx, cy, hitIntensity);
              if (hitIntensity > 0.32) spawnCollisionSparks(cx, cy, nx, ny, hitIntensity);
              S.shakeMag = Math.max(S.shakeMag, Math.min(7.5, hitIntensity * 5.8));
            }
            const now = performance.now();
            if (velAlongNormal > 22 && now - lastClackAt > 12) {
              const triggerBreak = S.isBreakShot && !S.breakCascadePlayed && velAlongNormal > 360;
              if (triggerBreak) S.breakCascadePlayed = true;
              playBallClack(velAlongNormal, (a.x + b.x) * 0.5, triggerBreak);
              lastClackAt = now;
            }
          }
        }
      }
    }
  }

  // Advance crisp gravity pocket drop animations (~135ms)
  for (const b of S.balls) {
    if (b.potted && b.pocketAnim > 0 && b.pocketAnim < 1) {
      b.pocketAnim = Math.min(1, b.pocketAnim + dt * 7.4);
      if (b.pocketTarget) {
        const t = b.pocketAnim;
        const ease = 1 - Math.pow(1 - t, 3);
        const sx = (typeof b.dropStartX === "number") ? b.dropStartX : b.x;
        const sy = (typeof b.dropStartY === "number") ? b.dropStartY : b.y;
        b.x = sx + (b.pocketTarget.x - sx) * ease;
        b.y = sy + (b.pocketTarget.y - sy) * ease;
      }
    }
  }
}

function allBallsStopped() {
  for (const b of S.balls) {
    if (b.potted && b.pocketAnim > 0 && b.pocketAnim < 1) return false;
    if (!b.potted && Math.hypot(b.vx, b.vy) > 4.5) return false;
  }
  return true;
}

// ============================================================
// 10. TURN RESOLUTION & OFFICIAL 8-BALL RULES
// ============================================================
