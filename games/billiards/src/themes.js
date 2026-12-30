// 主题：呢面/球杆独立混搭 + 头像
import { S } from './state.js';
import { tableImgs, cueImgs, render } from './render.js';
import { showToast } from './ui.js';
import { FELT_L, FELT_T, FELT_W, FELT_H } from './constants.js';

export { THEME_META, setFelt, setCue, drawThemePreviews };

const THEME_META = {
  emerald:  { name: "胡桃祖母绿", cueName: "枫木经典" },
  blue:     { name: "钛银赛蓝色", cueName: "钛银蓝赛" },
  burgundy: { name: "红木酒红色", cueName: "红木鎏金" },
  slate:    { name: "碳纤曜石灰", cueName: "黑碳竞技" },
  amber:    { name: "白橡琥珀金", cueName: "白橡香槟" }
};
const FELT_ORDER = ["emerald", "blue", "burgundy", "slate", "amber"];

function setFelt(key, syncCue = false) {
  if (!THEME_META[key]) return;
  S.currentFelt = key;
  document.querySelectorAll(".felt-chip[data-felt]").forEach(c => {
    c.classList.toggle("active", c.dataset.felt === key);
  });
  const curFeltLabel = document.getElementById("curFeltName");
  if (curFeltLabel) curFeltLabel.textContent = THEME_META[key].name;
  if (syncCue) {
    S.currentCue = key;
    document.querySelectorAll(".felt-chip[data-cue]").forEach(c => {
      c.classList.toggle("active", c.dataset.cue === key);
    });
    const curCueLabel = document.getElementById("curCueName");
    if (curCueLabel) curCueLabel.textContent = THEME_META[key].cueName;
    showToast(`整套主题：${THEME_META[key].name} + ${THEME_META[key].cueName}杆`, "good");
  } else {
    showToast(`已切换整桌：${THEME_META[key].name}`, "good");
  }
  render();
}

function setCue(key) {
  if (!THEME_META[key]) return;
  S.currentCue = key;
  document.querySelectorAll(".felt-chip[data-cue]").forEach(c => {
    c.classList.toggle("active", c.dataset.cue === key);
  });
  const curCueLabel = document.getElementById("curCueName");
  if (curCueLabel) curCueLabel.textContent = THEME_META[key].cueName;
  showToast(`已切换球杆：${THEME_META[key].cueName}`, "good");
  render();
}

function drawThemePreviews() {
  document.querySelectorAll("#themeModal canvas[data-preview]").forEach(cv => {
    const kind = cv.dataset.preview;
    const chip = cv.parentElement;
    const key = kind === "felt" ? chip.dataset.felt : chip.dataset.cue;
    const src = kind === "felt" ? tableImgs[key] : cueImgs[key];
    const c2 = cv.getContext("2d");
    c2.clearRect(0, 0, cv.width, cv.height);
    if (!src || !src.complete || src.naturalWidth === 0) {
      src.addEventListener("load", drawThemePreviews, { once: true });
      return;
    }
    if (kind === "felt") {
      c2.drawImage(src, FELT_L, FELT_T, FELT_W, FELT_H * 0.55, 0, 0, cv.width, cv.height);
    } else {
      const s = Math.min(cv.width / src.naturalWidth, cv.height / src.naturalHeight);
      const w = src.naturalWidth * s, h = src.naturalHeight * s;
      c2.drawImage(src, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
    }
  });
}
