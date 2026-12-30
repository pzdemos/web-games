// 全局可变游戏状态（单一来源；跨模块共享用 S，模块私有状态不入此）
export const S = {
  mode: "ai",            // "ai" | "pvp" | "practice" | "online"
  aiDiff: "normal",      // "easy" | "normal" | "pro"
  showGuide: true,

  balls: [],
  turn: 0,               // 0 = P1, 1 = P2 / AI / 对手
  groups: [null, null],  // "solids" | "stripes" | null
  isBreakShot: true,
  ballInHand: false,
  kitchenOnly: false,
  gameOver: false,
  state: "aiming",       // "aiming" | "moving" | "ai_thinking" | "strike_anim" | "gameover"
  firstHitBall: null,
  railHitAfterContact: false,
  pottedThisTurn: [],
  shotCount: 0,
  potCount: 0,
  curStreak: 0,
  maxStreak: 0,

  aimLocked: false,
  aimAngle: 0,
  power: 0,
  spinX: 0,
  spinY: 0,
  aimLocked: false,
  strikeAnimT: 0,
  strikePower: 0,
  strikeAngle: 0,

  breakCascadePlayed: false,
  shakeMag: 0,

  currentFelt: "emerald",
  currentCue: "emerald",
  p1AvatarKey: "p1",
  p2AvatarKey: "ai",

  pendingMode: "ai",
  pendingDiff: "normal",
  lastWinIdx: 0,
  lastWinReason: "",
};
