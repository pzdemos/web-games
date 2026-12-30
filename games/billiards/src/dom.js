// DOM 引用集中声明（命名导出，各模块按需 import，引用名与旧代码一致）
export const canvas = document.getElementById("gameCanvas");
export const ctx = canvas.getContext("2d");
export const cueCanvas = document.getElementById("cueOverlay");
export const cueCtx = cueCanvas.getContext("2d");

export const elP1Card = document.getElementById("p1Card");
export const elP2Card = document.getElementById("p2Card");
export const elP1Name = document.getElementById("p1Name");
export const elP2Name = document.getElementById("p2Name");
export const elP2Avatar = document.getElementById("p2Avatar");
export const elP1Group = document.getElementById("p1Group");
export const elP2Group = document.getElementById("p2Group");
export const elP1Balls = document.getElementById("p1Balls");
export const elP2Balls = document.getElementById("p2Balls");
export const elTurnPill = document.getElementById("turnPill");
export const elToast = document.getElementById("toast");
export const elSpinPad = document.getElementById("spinPad");
export const elSpinDot = document.getElementById("spinDot");
export const elSpinReadout = document.getElementById("spinReadout");
export const elPowerTrack = document.getElementById("powerTrack");
export const elPowerFill = document.getElementById("powerFill");
export const elPowerHandle = document.getElementById("powerHandle");
export const elPowerVal = document.getElementById("powerVal");
export const btnAimLock = document.getElementById("btnAimLock");
export const btnShoot = document.getElementById("btnShoot");
export const keysModal = document.getElementById("keysModal");
export const menuModal = document.getElementById("menuModal");
export const winModal = document.getElementById("winModal");
export const themeModal = document.getElementById("themeModal");

export function fitCueOverlay() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (cueCanvas.width !== Math.floor(w * dpr) || cueCanvas.height !== Math.floor(h * dpr)) {
    cueCanvas.width = Math.floor(w * dpr);
    cueCanvas.height = Math.floor(h * dpr);
  }
  cueCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
