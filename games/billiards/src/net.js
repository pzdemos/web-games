// 在线对战：WebSocket 房间客户端（确定性物理回放 + 权威快照对齐）
import { S } from './state.js';
import { NET } from './netstate.js';
import { winModal, menuModal } from './dom.js';
import { makeBall } from './balls.js';
import { showToast, updateHUD, updatePowerUI } from './ui.js';
import { render } from './render.js';

let _hooks = {};
export function initNet(hooks) { _hooks = hooks; }

export function wsUrl() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return proto + "://" + location.host + "/ws";
}

export function netSend(obj) {
  if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(obj));
}

export function ensureWs() {
  if (NET.ws && NET.ws.readyState <= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let settled = false;
    let ws;
    try { ws = new WebSocket(wsUrl()); } catch (err) { reject(err); return; }
    NET.ws = ws;
    ws.onopen = () => { if (!settled) { settled = true; resolve(); } };
    ws.onerror = () => { if (!settled) { settled = true; reject(new Error("connect failed")); } };
    ws.onclose = () => {
      const wasLive = NET.connected;
      if (NET.ws === ws) NET.ws = null;
      if (wasLive) {
        NET.connected = false;
        NET.peerJoined = false;
        showToast("与服务器的连接已断开", "warn");
        setNetStatus("err", "连接断开");
        updateHUD();
      }
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      handleServerMsg(m);
    };
    setTimeout(() => {
      if (!settled) { settled = true; try { ws.close(); } catch {} reject(new Error("timeout")); }
    }, 8000);
  });
}

export function serializeBalls() {
  return S.balls.map(b => ({
    i: b.id,
    x: Math.round(b.x * 10) / 10,
    y: Math.round(b.y * 10) / 10,
    p: b.potted ? 1 : 0,
    q: [b.q.w, b.q.x, b.q.y, b.q.z].map(v => Math.round(v * 1000) / 1000)
  }));
}

export function adoptBalls(list) {
  S.balls = list.map(s => {
    const b = makeBall(s.i, s.x, s.y);
    b.potted = !!s.p;
    b.pocketAnim = s.p ? 1 : 0;
    b.q = { w: s.q[0], x: s.q[1], y: s.q[2], z: s.q[3] };
    return b;
  });
}

export function sendInit() {
  netSend({ t: "data", payload: { k: "init", balls: serializeBalls(), groups: S.groups, turn: S.turn, isBreak: S.isBreakShot, bih: S.ballInHand, kitchen: S.kitchenOnly, sc: S.shotCount } });
}

export function sendShot() {
  netSend({ t: "data", payload: { k: "shot", balls: serializeBalls(), a: S.strikeAngle, p: S.strikePower, sx: S.spinX, sy: S.spinY } });
}

export function sendSettled() {
  netSend({ t: "data", payload: { k: "settled", balls: serializeBalls(), groups: S.groups, turn: S.turn, isBreak: S.isBreakShot, bih: S.ballInHand, kitchen: S.kitchenOnly, over: S.gameOver, win: S.lastWinIdx, reason: S.lastWinReason, sc: S.shotCount } });
}

export function adoptRound(p) {
  adoptBalls(p.balls);
  S.groups = p.groups;
  S.turn = p.turn;
  S.isBreakShot = p.isBreak;
  S.ballInHand = p.bih;
  S.kitchenOnly = p.kitchen;
  S.gameOver = false;
  S.state = "aiming";
  S.shotCount = p.sc || 0;
  S.pottedThisTurn = [];
  S.firstHitBall = null;
  S.power = 0;
  winModal.classList.remove("open");
  menuModal.classList.remove("open");
  updatePowerUI();
  updateHUD();
  render();
}

export function applyRemoteShot(p) {
  NET.shotBySeat = 1 - NET.mySeat;
  adoptBalls(p.balls);
  S.ballInHand = false;
  S.kitchenOnly = false;
  S.strikeAngle = p.a;
  S.strikePower = Math.max(0.06, Math.min(1, p.p));
  S.spinX = p.sx;
  S.spinY = p.sy;
  S.firstHitBall = null;
  S.railHitAfterContact = false;
  S.pottedThisTurn = [];
  S.breakCascadePlayed = false;
  S.state = "strike_anim";
  S.strikeAnimT = 0;
  S.power = 0;
  updatePowerUI();
  updateHUD();
}

export function adoptSettled(p) {
  NET.shotBySeat = -1;
  adoptBalls(p.balls);
  S.groups = p.groups;
  S.turn = p.turn;
  S.isBreakShot = p.isBreak;
  S.ballInHand = p.bih;
  S.kitchenOnly = p.kitchen;
  S.shotCount = p.sc || S.shotCount;
  if (p.over) {
    if (!S.gameOver) _hooks.declareWin(p.win, p.reason || "黑 8 落袋");
    S.state = "gameover";
  } else {
    S.gameOver = false;
    if (S.state === "moving" || S.state === "strike_anim") S.state = "aiming";
  }
  updatePowerUI();
  updateHUD();
  render();
}

export function handlePeerData(p) {
  if (!p || typeof p !== "object") return;
  if (p.k === "init") {
    adoptRound(p);
  } else if (p.k === "shot") {
    if (S.state !== "moving") applyRemoteShot(p);
  } else if (p.k === "settled") {
    adoptSettled(p);
  } else if (p.k === "aim") {
    S.aimAngle = p.a;
    S.power = p.p;
    updatePowerUI();
  } else if (p.k === "rematch") {
    if (NET.mySeat === 0) {
      showToast("对方想再来一局，已重开", "good");
      startOnlineRound();
    }
  }
}

export function handleServerMsg(m) {
  switch (m.t) {
    case "created":
      NET.room = m.code;
      NET.mySeat = 0;
      NET.connected = true;
      NET.peerGone = false;
      S.mode = "online";
      S.pendingMode = "online";
      syncModeSegUI();
      showRoomPanel(m.code);
      setNetStatus("wait", "等待对手加入...");
      updateHUD();
      break;
    case "joined":
      NET.room = m.code;
      NET.mySeat = 1;
      NET.connected = true;
      NET.peerGone = false;
      NET.peerName = m.host || "房主";
      NET.peerJoined = true;
      S.mode = "online";
      S.pendingMode = "online";
      syncModeSegUI();
      showRoomPanel(m.code);
      setNetStatus("ok", "已连接 · 等待房主开局");
      updateHUD();
      break;
    case "peerJoined":
      NET.peerName = m.name || "对手";
      NET.peerJoined = true;
      NET.peerGone = false;
      setNetStatus("ok", "对手已加入");
      showToast(`对手 ${NET.peerName} 已加入，开局！`, "good");
      if (NET.mySeat === 0) startOnlineRound();
      updateHUD();
      break;
    case "peerLeft":
      NET.peerJoined = false;
      NET.peerGone = true;
      showToast("对方已离开房间", "warn");
      setNetStatus("err", "对方已离开");
      updateHUD();
      break;
    case "full":
      showToast("房间已满员（2 人）", "warn");
      setNetStatus("err", "房间已满");
      hideRoomPanel();
      break;
    case "badcode":
      showToast("房间号不存在，检查一下再试", "warn");
      setNetStatus("err", "房间不存在");
      break;
    case "data":
      handlePeerData(m.payload);
      break;
  }
}

export function setNetStatus(kind, text) {
  const dot = document.getElementById("netDot");
  if (dot) dot.className = "status-dot" + (kind === "ok" ? " ok" : kind === "err" ? " err" : "");
  const txt = document.getElementById("netStatusText");
  if (txt) txt.textContent = text;
}

export function showRoomPanel(code) {
  document.getElementById("roomPanel").style.display = "flex";
  document.getElementById("onlineSetup").style.display = "none";
  document.getElementById("joinRow").style.display = "none";
  document.getElementById("roomCodeText").textContent = code;
}

export function hideRoomPanel() {
  document.getElementById("roomPanel").style.display = "none";
  document.getElementById("onlineSetup").style.display = "flex";
  document.getElementById("joinRow").style.display = "flex";
}

export function syncModeSegUI() {
  document.querySelectorAll("#modeGroup .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === S.pendingMode));
  document.getElementById("aiDiffWrap").style.display = S.pendingMode === "ai" ? "block" : "none";
  document.getElementById("onlineWrap").style.display = S.pendingMode === "online" ? "block" : "none";
}

export function myNick() {
  const v = (document.getElementById("nickInput").value || "").trim();
  return (v || "玩家").slice(0, 8);
}

export function startOnlineRound() {
  winModal.classList.remove("open");
  _hooks.setupRack();
}

export function leaveRoom() {
  netSend({ t: "leave" });
  if (NET.ws) { try { NET.ws.close(); } catch {} NET.ws = null; }
  NET.room = null;
  NET.connected = false;
  NET.peerJoined = false;
  NET.peerGone = false;
  NET.mySeat = -1;
  NET.peerName = "";
  hideRoomPanel();
  setNetStatus("wait", "");
  if (S.mode === "online") {
    S.mode = "ai";
    S.pendingMode = "ai";
    syncModeSegUI();
    _hooks.setupRack();
  }
  showToast("已退出房间", "good");
}

export function fallbackCopy(text, done) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); done(); } catch { showToast("复制失败，手动复制房号也可", "warn"); }
  ta.remove();
}

document.getElementById("btnCreateRoom").addEventListener("click", async () => {
  try {
    await ensureWs();
    NET.myName = myNick();
    localStorage.setItem("pb_nick", NET.myName);
    netSend({ t: "create", name: NET.myName });
    showRoomPanel("----");
    setNetStatus("wait", "正在创建房间...");
  } catch {
    setNetStatus("err", "连接服务器失败");
    showToast("连不上服务器，稍后再试", "warn");
  }
});

document.getElementById("btnJoinRoom").addEventListener("click", async () => {
  const code = document.getElementById("joinCodeInput").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) { showToast("房间号是 4 位字符", "warn"); return; }
  try {
    await ensureWs();
    NET.myName = myNick();
    localStorage.setItem("pb_nick", NET.myName);
    netSend({ t: "join", code, name: NET.myName });
    showRoomPanel(code);
    setNetStatus("wait", "正在加入房间...");
  } catch {
    setNetStatus("err", "连接服务器失败");
    showToast("连不上服务器，稍后再试", "warn");
  }
});

document.getElementById("btnCopyInvite").addEventListener("click", () => {
  if (!NET.room) return;
  const link = location.origin + location.pathname + "?room=" + NET.room;
  const done = () => showToast("邀请链接已复制，发给好友就能开打", "good");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(link).then(done).catch(() => fallbackCopy(link, done));
  } else {
    fallbackCopy(link, done);
  }
});

document.getElementById("btnLeaveRoom").addEventListener("click", () => {
  leaveRoom();
});

// ============================================================
