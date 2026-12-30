// 高仿真 8 球台球 · 在线对战房间服务器
// 职责：静态托管 index.html + /ws WebSocket 房间（创建/加入/消息转发/心跳）
// 服务器不做游戏逻辑仲裁，只在两端玩家间转发确定性物理所需的载荷。

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = 2148;
const HOST = "127.0.0.1";

const server = http.createServer((req, res) => {
  const pathname = (req.url || "/").split("?")[0];
  if (pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  if (pathname === "/" || pathname === "/index.html") {
    fs.readFile(path.join(__dirname, "index.html"), (err, buf) => {
      if (err) {
        res.writeHead(500);
        res.end("index.html missing");
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache, must-revalidate"
      });
      res.end(buf);
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server, path: "/ws" });

// code -> { players: [ws|null, ws|null], names: [string, string] }
const rooms = new Map();
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function cleanName(v, fallback) {
  const s = String(v || "").trim().slice(0, 8);
  return s || fallback;
}

function detach(ws) {
  const code = ws.roomCode;
  if (!code) return;
  ws.roomCode = null;
  const room = rooms.get(code);
  if (!room) return;
  const idx = room.players.indexOf(ws);
  if (idx === -1) return;
  room.players[idx] = null;
  const other = room.players[idx ^ 1];
  if (other && other.readyState === 1) send(other, { t: "peerLeft" });
  if (!room.players[0] && !room.players[1]) rooms.delete(code);
}

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.roomCode = null;
  ws.seat = -1;

  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== "string") return;

    if (msg.t === "create") {
      detach(ws);
      const code = newCode();
      rooms.set(code, { players: [ws, null], names: [cleanName(msg.name, "房主"), ""] });
      ws.roomCode = code;
      ws.seat = 0;
      send(ws, { t: "created", code });
    } else if (msg.t === "join") {
      detach(ws);
      const code = String(msg.code || "").toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) { send(ws, { t: "badcode" }); return; }
      if (room.players[1]) { send(ws, { t: "full" }); return; }
      room.players[1] = ws;
      room.names[1] = cleanName(msg.name, "玩家");
      ws.roomCode = code;
      ws.seat = 1;
      send(ws, { t: "joined", code, host: room.names[0] });
      send(room.players[0], { t: "peerJoined", name: room.names[1] });
    } else if (msg.t === "leave") {
      detach(ws);
    } else if (msg.t === "data") {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const idx = room.players.indexOf(ws);
      if (idx === -1) return;
      const peer = room.players[idx ^ 1];
      if (peer && peer.readyState === 1 && msg.payload && typeof msg.payload === "object") {
        send(peer, { t: "data", payload: msg.payload });
      }
    }
  });

  ws.on("close", () => detach(ws));
  ws.on("error", () => detach(ws));
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) { ws.terminate(); return; }
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

server.listen(PORT, HOST, () => {
  console.log(`[billiards] listening on http://${HOST}:${PORT}`);
});
