// 主模块：状态机 / 输入 / 对局流程 / 游戏循环 / 装配
import './style.css';
import { S } from './state.js';
import { initNet, netSend, sendInit, sendShot, sendSettled, syncModeSegUI, startOnlineRound, leaveRoom } from './net.js';
import { NET, canLocalAim } from './netstate.js';
import { canvas, ctx, cueCanvas, cueCtx, elPowerTrack, elPowerFill, elPowerHandle, elPowerVal, elSpinPad, elSpinDot, elSpinReadout, btnAimLock, btnShoot, keysModal, menuModal, winModal, themeModal, fitCueOverlay } from './dom.js';

// 打开 modal：.open 控制 display，同时重置内部滚动（矮视口下 modal 自身可滚，重开时回到顶部）
const openModal = (backdrop) => {
  backdrop.classList.add("open");
  backdrop.scrollTop = 0;
  const panel = backdrop.querySelector(".modal");   // 矮视口下实际滚动的是面板，display:none 期间浏览器会记住它的滚动位置
  if (panel) panel.scrollTop = 0;
};
import { WORLD_W, WORLD_H, FELT_L, FELT_R, FELT_T, FELT_B, FELT_W, FELT_H, BALL_R, HEAD_STRING_X, FOOT_SPOT_X, CENTER_Y, POCKETS, BALL_COLORS } from './constants.js';
import { makeBall, getCueBall, groupOf, remainingBallsFor, canTargetEight, isValidCuePlacement } from './balls.js';
import { stepPhysics, allBallsStopped } from './physics.js';
import { spawnChalkPuff, spawnImpact, spawnCollisionSparks, stepFx } from './fx.js';
import { render, fitCanvas } from './render.js';
import { setFelt, setCue, drawThemePreviews } from './themes.js';
import { showToast, updateHUD, setSpin, updatePowerUI, applyAvatars } from './ui.js';
import { computeAIShot } from './ai.js';
import { ensureAudio, toggleSound, playCueStrike, playChalkScuff, playChime } from './audio.js';
import { isMobileRow } from './device.js';

let draggingSpin = false;
let pointerMode = null; // "cueball" | "pull" | "touchaim"
let activePointerId = null;
let isDraggingPower = false;
let pullIsTouch = false;
let isDraggingAim = false;
let isDraggingCueBall = false;
let shiftCharging = false;
let shiftChargeDir = 1;
let dragStart = { x: 0, y: 0 };
let lastAimDragX = 0;
let lastAimDragY = 0;
let aiTimer = 0;
let aiTarget = null;
let pendingDiff = S.aiDiff;
let lastTime = 0;
let rafId = null;

export function setupRack() {
  S.balls = [];
  S.turn = 0;
  S.groups = [null, null];
  S.isBreakShot = true;
  shiftCharging = false;
  S.ballInHand = false;
  S.kitchenOnly = false;
  S.gameOver = false;
  S.state = "aiming";
  S.firstHitBall = null;
  S.railHitAfterContact = false;
  S.pottedThisTurn = [];
  S.shotCount = 0;
  S.potCount = 0;
  S.curStreak = 0;
  S.maxStreak = 0;
  S.power = 0;
  setSpin(0, 0);
  updatePowerUI();

  // Cue ball on head string
  const cue = makeBall(0, HEAD_STRING_X - 18, CENTER_Y);
  S.balls.push(cue);

  // Shuffle interior solids (1-7) and stripes (9-15)
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  shuffle(solids);
  shuffle(stripes);

  // Back corner rule: one solid, one stripe
  const cornerA = solids.pop();
  const cornerB = stripes.pop();
  const pool = shuffle([...solids, ...stripes]);

  // 15 positions in 5-row triangle
  const dx = BALL_R * Math.sqrt(3) + 0.35;
  const dy = BALL_R * 2 + 0.35;
  let pIdx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const bx = FOOT_SPOT_X + row * dx;
      const by = CENTER_Y + (col - row / 2) * dy;
      let id;
      if (row === 2 && col === 1) {
        id = 8; // 8-ball in center
      } else if (row === 4 && col === 0) {
        id = cornerA;
      } else if (row === 4 && col === 4) {
        id = cornerB;
      } else {
        id = pool[pIdx++];
      }
      S.balls.push(makeBall(id, bx, by));
    }
  }

  S.aimAngle = 0;
  NET.shotBySeat = -1;
  if (S.mode === "online" && NET.connected && NET.mySeat === 0 && NET.peerJoined) sendInit();
  updateHUD();
  render();
}

export function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (canvas.dataset.portrait === "1") {
    return {
      x: ((rect.bottom - clientY) / rect.height) * WORLD_W,
      y: ((clientX - rect.left) / rect.width) * WORLD_H
    };
  }
  return {
    x: ((clientX - rect.left) / rect.width) * WORLD_W,
    y: ((clientY - rect.top) / rect.height) * WORLD_H
  };
}

// Spin pad interaction
function handleSpinPointer(e) {
  const rect = elSpinPad.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const r = rect.width * 0.5;
  setSpin((e.clientX - cx) / r, -(e.clientY - cy) / r);
  if (draggingSpin) playChalkScuff();
}
elSpinPad.addEventListener("pointerdown", (e) => {
  ensureAudio();
  draggingSpin = true;
  try { elSpinPad.setPointerCapture(e.pointerId); } catch (_) {}
  handleSpinPointer(e);
});
elSpinPad.addEventListener("pointermove", (e) => {
  if (!draggingSpin) return;
  handleSpinPointer(e);
});
elSpinPad.addEventListener("pointerup", () => { draggingSpin = false; });
elSpinPad.addEventListener("pointercancel", () => { draggingSpin = false; });
elSpinPad.addEventListener("dblclick", () => setSpin(0, 0));

// Power track interaction
function handlePowerPointer(e) {
  const rect = elPowerTrack.getBoundingClientRect();
  const rowLayout = isMobileRow();
  const t = rowLayout ? (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height;
  S.power = Math.max(0, Math.min(1, t));
  updatePowerUI();
}
elPowerTrack.addEventListener("pointerdown", (e) => {
  if (S.state !== "aiming" || !canLocalAim()) return;
  ensureAudio();
  isDraggingPower = true;
  try { elPowerTrack.setPointerCapture(e.pointerId); } catch (_) {}
  handlePowerPointer(e);
});
elPowerTrack.addEventListener("pointermove", (e) => {
  if (!isDraggingPower) return;
  handlePowerPointer(e);
});
elPowerTrack.addEventListener("pointerup", () => {
  if (!isDraggingPower) return;
  isDraggingPower = false;
  if (S.power >= 0.05) {
    initiateShot(S.aimAngle, S.power, S.spinX, S.spinY);
  } else {
    S.power = 0;
    updatePowerUI();
  }
});
elPowerTrack.addEventListener("pointercancel", () => {
  if (!isDraggingPower) return;
  isDraggingPower = false;
  S.power = 0;
  updatePowerUI();
});

canvas.addEventListener("pointerdown", (e) => {
  if (S.state !== "aiming" || !canLocalAim()) return;
  ensureAudio();
  const pt = screenToWorld(e.clientX, e.clientY);
  const cue = getCueBall();
  if (!cue) return;
  activePointerId = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

  // Dragging cue ball in ball-in-hand
  if (S.ballInHand && Math.hypot(pt.x - cue.x, pt.y - cue.y) < BALL_R * 2.6) {
    pointerMode = "cueball";
    isDraggingCueBall = true;
    return;
  }

  if (e.pointerType === "mouse") {
    // 鼠标增强：按下即瞄准到点击点，拖动拉杆蓄力
    if (!S.aimLocked) S.aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    pointerMode = "pull";
    pullIsTouch = false;
    isDraggingPower = true;
    dragStart = { x: pt.x, y: pt.y };
    S.power = 0;
    updatePowerUI();
  } else if (!S.ballInHand && Math.hypot(pt.x - cue.x, pt.y - cue.y) < BALL_R * 3.4) {
    // 触屏默认：按在母球附近向后拉杆蓄力，松手即出杆（拉回母球可取消）
    pointerMode = "pull";
    pullIsTouch = true;
    isDraggingPower = true;
    dragStart = { x: pt.x, y: pt.y };
    S.power = 0;
    updatePowerUI();
  } else {
    // 触屏：拖动画布旋转瞄准
    pointerMode = "touchaim";
    isDraggingAim = true;
    lastAimDragX = pt.x;
    lastAimDragY = pt.y;
  }
});

canvas.addEventListener("pointermove", (e) => {
  const pt = screenToWorld(e.clientX, e.clientY);
  const cue = getCueBall();
  if (!cue || S.state !== "aiming" || !canLocalAim()) return;

  if (pointerMode === "cueball" && isDraggingCueBall) {
    const maxX = S.kitchenOnly ? HEAD_STRING_X : FELT_R - BALL_R - 2;
    const nx = Math.max(FELT_L + BALL_R + 2, Math.min(maxX, pt.x));
    const ny = Math.max(FELT_T + BALL_R + 2, Math.min(FELT_B - BALL_R - 2, pt.y));
    if (isValidCuePlacement(nx, ny)) {
      cue.x = nx;
      cue.y = ny;
    }
    return;
  }

  if (pointerMode === "touchaim" && isDraggingAim) {
    const dx = pt.x - lastAimDragX;
    const dy = pt.y - lastAimDragY;
    const a1 = Math.atan2(lastAimDragY - cue.y, lastAimDragX - cue.x);
    const a2 = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    let diff = a2 - a1;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // Slightly damped sensitivity for pro accuracy on phone
    S.aimAngle += diff * 0.72;
    lastAimDragX = pt.x;
    lastAimDragY = pt.y;
    return;
  }

  if (pointerMode === "pull" && isDraggingPower) {
    // Project drag vector opposite to S.aimAngle
    const dx = dragStart.x - pt.x;
    const dy = dragStart.y - pt.y;
    const pullback = dx * Math.cos(S.aimAngle) + dy * Math.sin(S.aimAngle);
    S.power = pullIsTouch
      ? Math.max(0, Math.min(1, (pullback - 40) / 180))
      : Math.max(0, Math.min(1, pullback / 220));
    updatePowerUI();
    return;
  }

  // Hover aim on PC
  if (e.pointerType === "mouse" && !isDraggingPower && !S.aimLocked) {
    S.aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
  }
});

canvas.addEventListener("pointerup", (e) => {
  if (e.pointerId !== activePointerId) return;
  if (pointerMode === "cueball") {
    isDraggingCueBall = false;
  } else if (pointerMode === "touchaim") {
    isDraggingAim = false;
  } else if (pointerMode === "pull") {
    isDraggingPower = false;
    if (S.power >= 0.05) {
      initiateShot(S.aimAngle, S.power, S.spinX, S.spinY);
    } else {
      S.power = 0;
      updatePowerUI();
    }
  }
  pointerMode = null;
  activePointerId = null;
});

const cancelPointer = (e) => {
  if (e.pointerId !== activePointerId) return;
  isDraggingCueBall = false;
  isDraggingAim = false;
  if (pointerMode === "pull") {
    isDraggingPower = false;
    S.power = 0;
    updatePowerUI();
  }
  pointerMode = null;
  activePointerId = null;
};
canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (pointerMode === "pull") {
    isDraggingPower = false;
    pointerMode = null;
    S.power = 0;
    updatePowerUI();
  }
});

canvas.addEventListener("wheel", (e) => {
  if (S.state !== "aiming" || !canLocalAim()) return;
  e.preventDefault();
  if (S.aimLocked) {
    S.power = Math.max(0, Math.min(1, S.power + (e.deltaY < 0 ? 1 : -1) * 0.03));
    updatePowerUI();
  } else {
    S.aimAngle += (e.deltaY > 0 ? 1 : -1) * 0.0065;
  }
}, { passive: false });

export function updateAimLockUI() {
  if (!btnAimLock) return;
  btnAimLock.classList.toggle("locked", S.aimLocked);
  btnAimLock.textContent = S.aimLocked ? "🔒 已锁定方向 L" : "🔓 锁定瞄准 L";
}

if (btnAimLock) {
  btnAimLock.addEventListener("click", () => {
    S.aimLocked = !S.aimLocked;
    updateAimLockUI();
    showToast(S.aimLocked ? "瞄准已锁定 · 用 ↑↓/滚轮调力度，Space 出杆" : "已解锁瞄准", "good");
  });
}
if (btnShoot) {
  btnShoot.addEventListener("click", () => {
    if (S.state !== "aiming" || !canLocalAim()) return;
    ensureAudio();
    const p = S.power >= 0.05 ? S.power : 0.45;
    initiateShot(S.aimAngle, p, S.spinX, S.spinY);
  });
}
document.getElementById("btnKeys").addEventListener("click", () => openModal(keysModal));
document.getElementById("btnCloseKeys").addEventListener("click", () => keysModal.classList.remove("open"));

window.addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === "g" || k === "G") {
    S.showGuide = !S.showGuide;
    document.getElementById("btnGuide").classList.toggle("on", S.showGuide);
    return;
  }
  if (k === "Escape" && keysModal.classList.contains("open")) {
    keysModal.classList.remove("open");
    return;
  }
  if (S.state !== "aiming" || !canLocalAim()) return;
  if (k === "Shift" && !e.repeat) {
    e.preventDefault();
    shiftCharging = true;
    return;
  }
  if (k === "ArrowLeft" || k === "a" || k === "A") {
    e.preventDefault();
    S.aimAngle -= 0.0065;
  } else if (k === "ArrowRight" || k === "d" || k === "D") {
    e.preventDefault();
    S.aimAngle += 0.0065;
  } else if (k === "ArrowUp" || k === "w" || k === "W") {
    e.preventDefault();
    S.power = Math.min(1, S.power + (e.shiftKey ? 0.02 : 0.06));
    updatePowerUI();
  } else if (k === "ArrowDown" || k === "s" || k === "S") {
    e.preventDefault();
    S.power = Math.max(0, S.power - (e.shiftKey ? 0.02 : 0.06));
    updatePowerUI();
  } else if (k === "l" || k === "L") {
    S.aimLocked = !S.aimLocked;
    updateAimLockUI();
    showToast(S.aimLocked ? "瞄准已锁定 · 用 ↑↓/滚轮调力度，Space 出杆" : "已解锁瞄准", "good");
  } else if (k === "r" || k === "R") {
    setSpin(0, 0);
    playChalkScuff();
    showToast("已回到中杆");
  } else if (k === " " || k === "Enter") {
    if (menuModal.classList.contains("open") || winModal.classList.contains("open") || keysModal.classList.contains("open")) return;
    e.preventDefault();
    ensureAudio();
    const p = S.power >= 0.05 ? S.power : 0.45;
    initiateShot(S.aimAngle, p, S.spinX, S.spinY);
  } else if (k === "Escape") {
    isDraggingPower = false;
    shiftCharging = false;
    S.power = 0;
    S.aimLocked = false;
    updateAimLockUI();
    updatePowerUI();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "Shift") {
    shiftCharging = false;
  }
});
window.addEventListener("blur", () => {
  shiftCharging = false;
});

// Fine-aim touch buttons (hold to repeat)
export function bindHoldBtn(id, delta) {
  const btn = document.getElementById(id);
  let timer = null;
  const step = () => {
    if (S.state === "aiming" && canLocalAim()) S.aimAngle += delta;
  };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    step();
    timer = setInterval(step, 40);
  });
  const stop = () => { clearInterval(timer); timer = null; };
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointercancel", stop);
  btn.addEventListener("pointerleave", stop);
}
bindHoldBtn("btnAimLeft", -0.006);
bindHoldBtn("btnAimRight", 0.006);

// Toolbar & modal buttons
document.getElementById("btnGuide").addEventListener("click", (e) => {
  S.showGuide = !S.showGuide;
  e.currentTarget.classList.toggle("on", S.showGuide);
});
document.getElementById("btnSound").addEventListener("click", (e) => {
  const on = toggleSound();
  e.currentTarget.classList.toggle("on", on);
  if (on) ensureAudio();
});

document.getElementById("btnMenu").addEventListener("click", () => openModal(menuModal));
document.getElementById("btnCloseMenu").addEventListener("click", () => menuModal.classList.remove("open"));
document.getElementById("btnWinMenu").addEventListener("click", () => {
  winModal.classList.remove("open");
  openModal(menuModal);
});

// 球房主题工坊：呢面/球杆独立混搭，真实材质缩略预览

document.querySelectorAll("#themeFeltGroup .felt-chip").forEach(btn => {
  btn.addEventListener("click", () => setFelt(btn.dataset.felt));
});
document.querySelectorAll("#themeCueGroup .felt-chip").forEach(btn => {
  btn.addEventListener("click", () => setCue(btn.dataset.cue));
});

document.getElementById("btnCloseTheme").addEventListener("click", () => themeModal.classList.remove("open"));
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && themeModal.classList.contains("open")) themeModal.classList.remove("open");
});

document.querySelectorAll("#modeGroup .seg-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    S.pendingMode = btn.dataset.mode;
    syncModeSegUI();
  });
});
document.querySelectorAll("#feltGroup .felt-chip").forEach(btn => {
  btn.addEventListener("click", () => setFelt(btn.dataset.felt));
});
document.querySelectorAll("#cueGroup .felt-chip").forEach(btn => {
  btn.addEventListener("click", () => setCue(btn.dataset.cue));
});
document.getElementById("btnFelt").addEventListener("click", () => {
  drawThemePreviews();
  openModal(themeModal);
});

document.querySelectorAll("#diffGroup .seg-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    pendingDiff = btn.dataset.diff;
    document.querySelectorAll("#diffGroup .seg-btn").forEach(b => b.classList.toggle("active", b === btn));
  });
});

document.getElementById("btnStartNew").addEventListener("click", () => {
  ensureAudio();
  if (S.pendingMode === "online") {
    if (!NET.connected || !NET.room) {
      showToast("先创建房间，或输入房号加入好友的房间", "warn");
      return;
    }
    if (!NET.peerJoined) {
      menuModal.classList.remove("open");
      showToast("房间已就绪，把邀请链接发给好友就能开打", "good");
      return;
    }
    menuModal.classList.remove("open");
    winModal.classList.remove("open");
    return;
  }
  if (S.mode === "online" && NET.connected) leaveRoom();
  S.mode = S.pendingMode;
  S.aiDiff = pendingDiff;
  menuModal.classList.remove("open");
  winModal.classList.remove("open");
  setupRack();
});
document.getElementById("btnPlayAgain").addEventListener("click", () => {
  ensureAudio();
  if (S.mode === "online" && NET.connected && NET.peerJoined) {
    if (NET.mySeat === 0) {
      startOnlineRound();
    } else {
      netSend({ t: "data", payload: { k: "rematch" } });
      showToast("已请求房主开新一局...", "good");
    }
    return;
  }
  winModal.classList.remove("open");
  setupRack();
});

export function initiateShot(angle, pwr, sx, sy) {
  if (S.state !== "aiming" && S.state !== "ai_thinking") return;
  S.ballInHand = false;
  S.kitchenOnly = false;
  S.strikeAngle = angle;
  S.strikePower = Math.max(0.06, Math.min(1, pwr));
  S.spinX = sx;
  S.spinY = sy;
  S.state = "strike_anim";
  S.strikeAnimT = 0;
  S.firstHitBall = null;
  S.railHitAfterContact = false;
  S.pottedThisTurn = [];
  S.breakCascadePlayed = false;
  if (S.mode === "online") {
    NET.shotBySeat = NET.mySeat;
    if (S.turn === NET.mySeat) S.shotCount++;
    sendShot();
  } else if (S.turn === 0 || S.mode === "practice") {
    S.shotCount++;
  }
  updateHUD();
}

export function executeStrike() {
  const cue = getCueBall();
  if (!cue) return;
  // Non-linear S.power curve: 0-50% fine position control, 75-100% explosive pro break (up to ~3850 px/s ≈ 25-35 mph game-scaled)
  const speed = 260 + Math.pow(S.strikePower, 1.32) * 3590;
  cue.vx = Math.cos(S.strikeAngle) * speed;
  cue.vy = Math.sin(S.strikeAngle) * speed;
  // Topspin (+) / Backspin (-) stored as extra impulse released after first ball impact
  cue.spinTop = S.spinY * speed * 0.58;
  cue.spinSide = S.spinX * 1.15;
  playCueStrike(S.strikePower, cue.x);
  // Spawn chalk dust puff behind cue ball contact point
  const backX = cue.x - Math.cos(S.strikeAngle) * BALL_R;
  const backY = cue.y - Math.sin(S.strikeAngle) * BALL_R;
  spawnChalkPuff(backX, backY, S.strikeAngle, S.strikePower);
  if (S.strikePower > 0.55) S.shakeMag = Math.max(S.shakeMag, (S.strikePower - 0.35) * 4.5);
  S.power = 0;
  S.aimLocked = false;
  updateAimLockUI();
  updatePowerUI();
  S.state = "moving";
}

export function endTurn() {
  const cue = getCueBall();
  const cueScratch = S.pottedThisTurn.includes(0);
  const eightPotted = S.pottedThisTurn.includes(8);
  const objectPotted = S.pottedThisTurn.filter(id => id !== 0 && id !== 8);

  if (S.mode === "practice") {
    if (cueScratch) {
      cue.potted = false;
      cue.pocketAnim = 0;
      cue.vx = cue.vy = 0;
      cue.x = HEAD_STRING_X - 18;
      cue.y = CENTER_Y;
      S.ballInHand = true;
      showToast("母球落袋 · 自由球重摆", "warn");
    } else if (objectPotted.length > 0) {
      S.potCount += objectPotted.length;
      S.curStreak += objectPotted.length;
      S.maxStreak = Math.max(S.maxStreak, S.curStreak);
      showToast(`漂亮！进球 ×${objectPotted.length}`, "good");
    } else {
      S.curStreak = 0;
    }
    S.isBreakShot = false;
    S.state = "aiming";
    updateHUD();
    return;
  }

  // 8-Ball Win / Loss Check
  if (eightPotted) {
    const allowed = canTargetEight(S.turn);
    if (allowed && !cueScratch) {
      declareWin(S.turn, "黑 8 稳稳落袋！");
    } else {
      declareWin(1 - S.turn, cueScratch ? "打进黑 8 时母球摔袋犯规！" : "提前误进黑 8 判负！");
    }
    if (S.mode === "online" && NET.connected && NET.shotBySeat === NET.mySeat) sendSettled();
    return;
  }

  // Check fouls
  let foul = false;
  let foulMsg = "";
  if (cueScratch) {
    foul = true;
    foulMsg = "犯规：母球摔袋！对方获得自由球";
  } else if (S.firstHitBall === null) {
    foul = true;
    foulMsg = "犯规：空杆未碰到目标球！";
  } else if (S.groups[S.turn] !== null) {
    const hitGroup = groupOf(S.firstHitBall);
    const needEight = canTargetEight(S.turn);
    if (needEight && hitGroup !== "eight") {
      foul = true;
      foulMsg = "犯规：必须先击中黑 8！";
    } else if (!needEight && hitGroup !== S.groups[S.turn]) {
      foul = true;
      foulMsg = "犯规：先碰到了对方花色的球！";
    }
  } else if (!S.isBreakShot && !S.railHitAfterContact && objectPotted.length === 0) {
    foul = true;
    foulMsg = "犯规：击球后无球落袋且未碰库！";
  }

  // Respawn cue ball if scratched
  if (cueScratch) {
    cue.potted = false;
    cue.pocketAnim = 0;
    cue.vx = cue.vy = 0;
    cue.x = HEAD_STRING_X - 18;
    cue.y = CENTER_Y;
    // Ensure no overlap
    for (let tries = 0; tries < 20 && !isValidCuePlacement(cue.x, cue.y); tries++) {
      cue.y = FELT_T + 80 + Math.random() * (FELT_H - 160);
      cue.x = FELT_L + 60 + Math.random() * (HEAD_STRING_X - FELT_L - 80);
    }
  }

  // Group assignment on first legal pot after break
  let keptTurn = false;
  if (!foul && objectPotted.length > 0) {
    if (S.groups[0] === null && !S.isBreakShot) {
      const assigned = groupOf(objectPotted[0]);
      S.groups[S.turn] = assigned;
      S.groups[1 - S.turn] = assigned === "solids" ? "stripes" : "solids";
      showToast(`${S.turn === 0 ? "玩家 1" : (S.mode === "ai" ? "AI" : "玩家 2")} 分到 ${assigned === "solids" ? "全色球 (1-7)" : "花色球 (9-15)"}`, "good");
      keptTurn = true;
    } else if (S.groups[S.turn] === null && S.isBreakShot) {
      keptTurn = true;
      showToast("开球进球！继续击球", "good");
    } else {
      // Did player pot at least one of their own group?
      if (objectPotted.some(id => groupOf(id) === S.groups[S.turn])) {
        keptTurn = true;
        showToast(objectPotted.length > 1 ? `连进 ${objectPotted.length} 球！` : "好球！继续击球", "good");
      }
    }
    if (S.turn === 0) {
      S.potCount += objectPotted.length;
      S.curStreak += objectPotted.length;
      S.maxStreak = Math.max(S.maxStreak, S.curStreak);
    }
  }

  if (foul) {
    playChime("foul");
    showToast(foulMsg, "warn");
    if (S.turn === 0) S.curStreak = 0;
    S.turn = 1 - S.turn;
    S.ballInHand = true;
    S.kitchenOnly = S.isBreakShot && cueScratch;
  } else if (!keptTurn) {
    if (S.turn === 0) S.curStreak = 0;
    S.turn = 1 - S.turn;
  }

  S.isBreakShot = false;
  if (S.mode === "ai" && S.turn === 1 && !S.gameOver) {
    S.state = "ai_thinking";
    aiTimer = 0.85;
    aiTarget = computeAIShot();
  } else {
    S.state = "aiming";
  }
  if (S.mode === "online" && NET.connected && NET.shotBySeat === NET.mySeat) sendSettled();
  updateHUD();
}

export function declareWin(winnerIdx, reason) {
  if (S.gameOver && S.state === "gameover") return;
  S.gameOver = true;
  S.state = "gameover";
  S.lastWinIdx = winnerIdx;
  S.lastWinReason = reason;
  playChime("win");
  const name = winnerIdx === 0
    ? (S.mode === "online" ? (NET.mySeat === 0 ? "你赢了！" : "对方获胜！") : "玩家 1 获胜！")
    : (S.mode === "ai" ? "AI 获胜！" : (S.mode === "online" ? (NET.mySeat === 1 ? "你赢了！" : "对方获胜！") : "玩家 2 获胜！"));
  document.getElementById("winTitle").textContent = name;
  document.getElementById("winReason").textContent = reason;
  document.getElementById("statShots").textContent = S.shotCount;
  document.getElementById("statPots").textContent = S.potCount;
  document.getElementById("statStreak").textContent = S.maxStreak;
  openModal(winModal);
  updateHUD();
}

// ============================================================
// 11. SMART AI OPPONENT
// ============================================================

export function loop(ts) {
  if (!lastTime) lastTime = ts;
  const dt = Math.min(0.033, Math.max(0.001, (ts - lastTime) / 1000));
  lastTime = ts;

  if (S.mode === "online" && NET.peerJoined && S.state === "aiming" && S.turn === NET.mySeat && ts - NET.lastAimSent > 90) {
    NET.lastAimSent = ts;
    netSend({ t: "data", payload: { k: "aim", a: S.aimAngle, p: S.power } });
  }

  stepFx(dt);
  if (shiftCharging && S.state === "aiming" && canLocalAim()) {
    // Linear single-direction charge up to 100% with NO auto bounce-back
    if (S.power < 1) {
      S.power = Math.min(1, S.power + dt * 0.90);
      updatePowerUI();
    }
  }
  if (S.state === "strike_anim") {
    S.strikeAnimT += dt * 7.5;
    if (S.strikeAnimT >= 1) {
      executeStrike();
    }
  } else if (S.state === "moving") {
    stepPhysics(dt);
    let maxSpd = 0, movingCnt = 0;
    for (const b of S.balls) {
      if (!b.potted) {
        const s = Math.hypot(b.vx, b.vy);
        if (s > 18) movingCnt++;
        if (s > maxSpd) maxSpd = s;
      }
    }
    if (allBallsStopped()) {
      endTurn();
    }
  } else if (S.state === "ai_thinking") {
    aiTimer -= dt;
    if (aiTarget) {
      let diff = aiTarget.angle - S.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      S.aimAngle += diff * Math.min(1, dt * 6);
    }
    if (aiTimer <= 0 && aiTarget) {
      initiateShot(aiTarget.angle, aiTarget.power, aiTarget.sx, aiTarget.sy);
    }
  } else {
  }

  render();
  rafId = requestAnimationFrame(loop);
}

// 调试/测试钩子
window.__rig = {
  state: () => ({
    mode: S.mode, state: S.state, turn: S.turn, groups: S.groups, ballInHand: S.ballInHand, gameOver: S.gameOver,
    felt: S.currentFelt, cue: S.currentCue,
    mySeat: NET.mySeat, room: NET.room, peerJoined: NET.peerJoined,
    shotCount: S.shotCount, power: S.power, aimAngle: S.aimAngle, potted: S.balls.filter(b => b.potted).map(b => b.id),
    balls: S.balls.map(b => ({ id: b.id, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, potted: b.potted }))
  }),
  aim: (a) => { S.aimAngle = a; },
  spin: (sx, sy) => setSpin(sx, sy),
  shoot: (a, p) => {
    S.power = Math.max(0.06, Math.min(1, p === undefined ? 0.6 : p));
    updatePowerUI();
    initiateShot(a === undefined ? S.aimAngle : a, S.power, S.spinX, S.spinY);
  },
  rack: setupRack,
  net: NET
};

// 分享链接 ?room=XXXX 自动入房 + 昵称记忆
const savedNick = localStorage.getItem("pb_nick");
if (savedNick) document.getElementById("nickInput").value = savedNick;
const urlRoom = new URLSearchParams(location.search).get("room");
if (urlRoom && /^[A-Za-z0-9]{4}$/.test(urlRoom)) {
  S.pendingMode = "online";
  syncModeSegUI();
  openModal(menuModal);
  document.getElementById("joinCodeInput").value = urlRoom.toUpperCase();
  setTimeout(() => document.getElementById("btnJoinRoom").click(), 350);
}

window.onload = () => {
  fitCanvas();
  setupRack();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
};

// 在线模块装配：把 main 的对局函数注入 net hooks
initNet({
  setupRack,
  declareWin
});

// 顶栏「在线对战」直达入口
// 手机端工具折叠栏
const hudEl = document.querySelector(".hud");
const toolsToggle = document.getElementById("btnTools");
function setToolsOpen(open) {
  hudEl.classList.toggle("tools-open", open);
  toolsToggle.setAttribute("aria-expanded", String(open));
  toolsToggle.textContent = open ? "\u2715" : "\u2630";
}
toolsToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  setToolsOpen(!hudEl.classList.contains("tools-open"));
});
document.getElementById("toolbarBtns").addEventListener("click", () => setToolsOpen(false));
document.addEventListener("pointerdown", (e) => {
  if (hudEl.classList.contains("tools-open") && !hudEl.contains(e.target)) setToolsOpen(false);
});

document.getElementById("btnOnlineTop").addEventListener("click", () => {
  S.pendingMode = "online";
  syncModeSegUI();
  openModal(menuModal);
});
