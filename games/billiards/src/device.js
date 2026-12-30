// 设备能力判定：集中管理布局断点与纵桌判据，避免 matchMedia 字符串散落
// DESKTOP_MQ 必须与 style.css 末尾「桌面增强」块的 @media 条件完全一致：
// CSS 以「命中桌面块」为桌面布局，JS 以「!DESKTOP_MQ」为移动行 UI，两端互补于构造。
export const DESKTOP_MQ = '(min-width: 821px) and (hover: hover) and (pointer: fine)';
export const PORTRAIT_TABLE_MQ = '(max-width: 820px) and (orientation: portrait) and (pointer: coarse)';

const desktopMql = window.matchMedia(DESKTOP_MQ);
const portraitTableMql = window.matchMedia(PORTRAIT_TABLE_MQ);

// 移动行 UI（横向蓄力条、底部控制条）= 非桌面
export function isMobileRow() {
  return !desktopMql.matches;
}

export function isPortraitTable() {
  return portraitTableMql.matches;
}

// 设备能力变化（旋转、接鼠标）时触发回调；MQL 的 change 只在求值结果翻转后派发
export function onDeviceChange(cb) {
  desktopMql.addEventListener('change', cb);
  portraitTableMql.addEventListener('change', cb);
}
