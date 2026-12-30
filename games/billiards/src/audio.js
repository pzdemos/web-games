// 物理模型 WAV 音效引擎（立体声 pan；素材 URL 见 assets.js）
import { SFX_URLS } from './assets.js';
import { FELT_L, FELT_W } from './constants.js';

let audioCtx = null;
let masterGain = null;
let sfxBuffers = {};
let sfxDecoded = false;
let soundEnabled = true;
let lastChalkAt = 0;

function b64ToArrayBuffer(dataUri) {
  const idx = dataUri.indexOf(",");
  const bin = atob(idx >= 0 ? dataUri.slice(idx + 1) : dataUri);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function decodeAllSfx(ctx) {
  if (sfxDecoded) return;
  sfxDecoded = true;
  Object.keys(SFX_URLS).forEach(key => {
    const uri = SFX_URLS[key];
    if (uri.startsWith("data:")) {
      try {
        const ab = b64ToArrayBuffer(uri);
        ctx.decodeAudioData(ab).then(decoded => {
          sfxBuffers[key] = decoded;
        }).catch(() => {});
      } catch (_) {}
    }
  });
}

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.92;
    // Soft limiter compressor so 15-ball break shots sound huge without clipping
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    masterGain.connect(comp);
    comp.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  decodeAllSfx(audioCtx);
  return audioCtx;
}

function worldXToPan(x) {
  if (typeof x !== "number") return 0;
  return Math.max(-0.85, Math.min(0.85, ((x - FELT_L) / FELT_W) * 2 - 1));
}

function playBuffer(key, gainVal, rate = 1.0, pan = 0) {
  const ctx = ensureAudio();
  if (!ctx || !masterGain) return false;
  const buf = sfxBuffers[key];
  if (!buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = Math.max(0.55, Math.min(1.65, rate));
  const g = ctx.createGain();
  g.gain.value = Math.max(0.01, Math.min(1.4, gainVal));
  src.connect(g);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(masterGain);
  } else {
    g.connect(masterGain);
  }
  src.start();
  return true;
}

function playCueStrike(pw, x) {
  const pan = worldXToPan(x);
  const vol = 0.35 + pw * 0.72;
  const rate = 0.92 + pw * 0.16;
  if (!playBuffer("cue_strike", vol, rate, pan)) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190 + pw * 180, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.065);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22 + pw * 0.3, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g); g.connect(masterGain);
    osc.start(now); osc.stop(now + 0.09);
  }
}

function playBallClack(speed, x, isBreakHit = false) {
  const pan = worldXToPan(x);
  const norm = Math.min(1, Math.max(0.06, speed / 900));
  const key = norm > 0.34 ? (Math.random() < 0.5 ? "clack_hard" : "clack_hard_2") : "clack_soft";
  const rate = 0.93 + Math.random() * 0.15;
  playBuffer(key, 0.22 + norm * 0.85, rate, pan);
  if (isBreakHit && norm > 0.45) {
    playBuffer("break_cascade", 0.52 + norm * 0.45, 0.96 + Math.random() * 0.08, pan);
  }
}

function playCushionThump(speed, x) {
  const pan = worldXToPan(x);
  const norm = Math.min(1, Math.max(0.06, speed / 820));
  playBuffer("cushion", 0.18 + norm * 0.72, 0.90 + norm * 0.18 + Math.random() * 0.06, pan);
}

function playPocketDrop(x, speed = 400) {
  const vol = Math.min(1.0, 0.68 + (speed / 2200) * 0.32);
  const rate = 0.95 + Math.min(0.10, speed / 9000) + Math.random() * 0.06;
  playBuffer("pocket", vol, rate, worldXToPan(x));
}

function playChalkScuff() {
  const now = performance.now();
  if (now - lastChalkAt < 180) return;
  lastChalkAt = now;
  playBuffer("chalk", 0.34, 0.92 + Math.random() * 0.22, 0);
}

function playChime(type) {
  const ctx = ensureAudio();
  if (!ctx || !masterGain) return;
  const now = ctx.currentTime;
  const notes = type === "win" ? [523.25, 659.25, 783.99, 1046.5] : [220, 185];
  notes.forEach((n, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = n;
    g.gain.setValueAtTime(0.001, now + i * 0.09);
    g.gain.linearRampToValueAtTime(0.14, now + i * 0.09 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now + i * 0.09);
    osc.stop(now + i * 0.09 + 0.38);
  });
}

// ============================================================
// 3. 3D QUATERNION HELPERS FOR TRUE ROLLING BALL ROTATION
export { ensureAudio };
export { playCueStrike };
export { playBallClack };
export { playCushionThump };
export { playPocketDrop };
export { playChalkScuff };
export { playChime };

export function toggleSound() {
  soundEnabled = !soundEnabled;
  return soundEnabled;
}
