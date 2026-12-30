// HUD 与操作 UI（昵称/花色/回合 pill/旋转盘/力度条）
import { S } from './state.js';
import { elP1Card, elP2Card, elP1Name, elP2Name, elP2Avatar, elP1Group, elP2Group, elP1Balls, elP2Balls, elTurnPill, elToast, elSpinPad, elSpinDot, elSpinReadout, elPowerTrack, elPowerFill, elPowerHandle, elPowerVal } from './dom.js';
import { NET } from './netstate.js';
import { AVATAR_URLS } from './assets.js';
import { BALL_COLORS } from './constants.js';
import { groupOf, canTargetEight } from './balls.js';

let toastTimer = null;

const AVATAR_ORDER = ["p1", "p2", "gent", "ai"];

function applyAvatars() {
  const img1 = document.getElementById("p1AvatarImg");
  const img2 = document.getElementById("p2AvatarImg");
  if (img1) img1.src = AVATAR_URLS[S.p1AvatarKey];
  if (img2) img2.src = AVATAR_URLS[S.p2AvatarKey];
}
document.getElementById("p1Avatar").addEventListener("click", () => {
  S.p1AvatarKey = AVATAR_ORDER[(AVATAR_ORDER.indexOf(S.p1AvatarKey) + 1) % AVATAR_ORDER.length];
  applyAvatars();
});
document.getElementById("p2Avatar").addEventListener("click", () => {
  elP2Avatar.dataset.manual = "1";
  S.p2AvatarKey = AVATAR_ORDER[(AVATAR_ORDER.indexOf(S.p2AvatarKey) + 1) % AVATAR_ORDER.length];
  applyAvatars();
});

export { showToast, updateHUD, setSpin, updatePowerUI, applyAvatars };

function showToast(msg, kind = "") {
  elToast.textContent = msg;
  elToast.className = "toast show" + (kind ? " " + kind : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { elToast.classList.remove("show"); }, 2200);
}

// ============================================================
// 5. RACK SETUP
// ============================================================

function updateHUD() {
  const isP2AI = S.mode === "ai";
  if (S.mode === "online") {
    const n0 = NET.mySeat === 0 ? NET.myName : NET.peerName;
    const n1 = NET.mySeat === 1 ? NET.myName : NET.peerName;
    elP1Name.textContent = (n0 || "房主") + (NET.mySeat === 0 ? " · 你" : "");
    elP2Name.textContent = NET.peerJoined ? (n1 || "对手") + (NET.mySeat === 1 ? " · 你" : "") : "等待对手...";
  } else {
    elP1Name.textContent = S.mode === "practice" ? "自由练习" : "玩家 1";
    elP2Name.textContent = S.mode === "practice" ? "—" : (isP2AI ? `AI (${({ novice: "入门", easy: "休闲", normal: "进阶", master: "大师", grandmaster: "宗师" })[S.aiDiff] || "进阶"})` : "玩家 2");
  }
  if (S.mode === "ai" && S.p2AvatarKey !== "ai" && !elP2Avatar.dataset.manual) S.p2AvatarKey = "ai";
  else if (S.mode === "pvp" && S.p2AvatarKey === "ai") S.p2AvatarKey = "p2";
  applyAvatars();
  elP2Card.style.opacity = S.mode === "practice" ? "0.35" : "1";

  elP1Card.classList.toggle("active", !S.gameOver && (S.turn === 0 || S.mode === "practice"));
  elP2Card.classList.toggle("active", !S.gameOver && S.mode !== "practice" && S.turn === 1);

  [elP1Group, elP2Group].forEach((el, idx) => {
    const g = S.groups[idx];
    el.className = "group-tag" + (g ? " " + g : "");
    el.textContent = g === "solids" ? "全色 1-7" : g === "stripes" ? "花色 9-15" : "未分色";
  });

  [elP1Balls, elP2Balls].forEach((container, idx) => {
    container.innerHTML = "";
    if (S.mode === "practice" && idx === 1) return;
    const g = S.groups[idx];
    if (!g) return;
    const list = S.balls.filter(b => !b.potted && groupOf(b.id) === g).sort((a, b) => a.id - b.id);
    if (list.length === 0) {
      const dot = document.createElement("span");
      dot.className = "mini-ball";
      dot.style.background = BALL_COLORS[8];
      dot.title = "黑 8";
      container.appendChild(dot);
    } else {
      list.forEach(b => {
        const dot = document.createElement("span");
        dot.className = "mini-ball" + (g === "stripes" ? " stripe" : "");
        dot.style.background = BALL_COLORS[b.id];
        dot.style.setProperty("--c", BALL_COLORS[b.id]);
        container.appendChild(dot);
      });
    }
  });

  elTurnPill.className = "S.turn-pill" + (S.ballInHand ? " foul" : "");
  if (S.gameOver) {
    elTurnPill.textContent = "对局结束";
  } else if (S.state === "ai_thinking") {
    elTurnPill.textContent = "AI 思考中...";
  } else if (S.mode === "online" && (!NET.peerJoined || NET.peerGone)) {
    elTurnPill.textContent = NET.peerGone ? "对方已离开" : (NET.connected ? "等待对手加入..." : "未连接房间");
  } else if (S.ballInHand) {
    elTurnPill.textContent = S.mode === "online"
      ? `自由球：${S.turn === NET.mySeat ? "拖动摆母球" : "对方摆球中"}${S.kitchenOnly ? " (开球区)" : ""}`
      : `自由球：拖动摆母球${S.kitchenOnly ? " (开球区)" : ""}`;
  } else if (S.isBreakShot) {
    elTurnPill.textContent = S.mode === "online"
      ? `开球 · ${S.turn === NET.mySeat ? "你" : "对方"}`
      : `开球 · ${S.turn === 0 ? "玩家 1" : (S.mode === "ai" ? "AI" : "玩家 2")}`;
  } else {
    const who = S.mode === "practice"
      ? "练习中"
      : S.mode === "online"
        ? (S.turn === NET.mySeat ? "轮到你" : "对方击球中")
        : (S.turn === 0 ? "玩家 1" : (S.mode === "ai" ? "AI" : "玩家 2"));
    const gTxt = S.groups[S.turn] === "solids" ? " · 全色" : S.groups[S.turn] === "stripes" ? " · 花色" : "";
    const eightTxt = canTargetEight(S.turn) && S.mode !== "practice" ? " · 打黑 8" : "";
    elTurnPill.textContent = who + (eightTxt || gTxt);
  }
}

// ============================================================
// 7. SPIN & POWER UI
// ============================================================
function setSpin(sx, sy) {
  const dist = Math.hypot(sx, sy);
  if (dist > 0.85) {
    sx = (sx / dist) * 0.85;
    sy = (sy / dist) * 0.85;
  }
  S.spinX = sx;
  S.spinY = sy;
  elSpinDot.style.left = `${50 + sx * 38}%`;
  elSpinDot.style.top = `${50 - sy * 38}%`;
  const parts = [];
  if (sy > 0.25) parts.push("高杆");
  else if (sy < -0.25) parts.push("低杆");
  if (sx < -0.25) parts.push("左塞");
  else if (sx > 0.25) parts.push("右塞");
  elSpinReadout.textContent = parts.length ? parts.join(" ") : "中杆";
}

function updatePowerUI() {
  const pct = Math.round(S.power * 100);
  elPowerVal.textContent = pct + "%";
  const isMobileRow = window.matchMedia("(max-width: 820px), (max-height: 520px) and (pointer: coarse)").matches;
  if (isMobileRow) {
    elPowerFill.style.width = pct + "%";
    elPowerFill.style.height = "100%";
    elPowerHandle.style.left = `calc(${pct * 0.82}% + 6px)`;
    elPowerHandle.style.top = "50%";
  } else {
    elPowerFill.style.height = pct + "%";
    elPowerFill.style.width = "100%";
    elPowerHandle.style.top = `calc(${pct * 0.88}% + 6px)`;
    elPowerHandle.style.left = "50%";
  }
}

// Spin pad interaction

