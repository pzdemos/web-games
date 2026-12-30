import { S } from './state.js';

// 在线对战连接状态（纯数据；net/ui/main 共享，避免循环 import）
export const NET = {
  ws: null,
  room: null,
  mySeat: -1,      // 0 = 房主(先手), 1 = 客人
  myName: "",
  peerName: "",
  connected: false,
  peerJoined: false,
  peerGone: false,
  shotBySeat: -1,  // 当前一杆由哪个座位发起
  lastAimSent: 0,
  replaying: false
};



export function canLocalAim() {
  if (S.mode === "ai" && S.turn === 1) return false;
  if (S.mode === "online" && (!NET.peerJoined || S.turn !== NET.mySeat)) return false;
  return true;
}
