// 全局几何与配色常量（像素值来自桌面实拍素材测量 1344x756）
      // Exact pixel geometry measured from watermarked_img_7444564752171756344.jpg (1344x756)
export const WORLD_W = 1344;
export const WORLD_H = 756;
export const FELT_L = 86;
export const FELT_R = 1257;
export const FELT_T = 88;
export const FELT_B = 668;
export const FELT_W = FELT_R - FELT_L; // 1171
export const FELT_H = FELT_B - FELT_T; // 580
export const BALL_R = 15.6;
export const HEAD_STRING_X = FELT_L + FELT_W * 0.25; // Baulk / Kitchen line
export const FOOT_SPOT_X = FELT_L + FELT_W * 0.75;
export const CENTER_Y = (FELT_T + FELT_B) * 0.5;

      // Exact pocket hole centers measured from the generated table asset
export const POCKETS = [
        { x: 76.4,   y: 75.9,  r: 31.5, type: "corner" },
        { x: 672.0,  y: 62.0,  r: 28.5, type: "side" },
        { x: 1266.4, y: 75.9,  r: 31.5, type: "corner" },
        { x: 76.5,   y: 678.9, r: 31.5, type: "corner" },
        { x: 670.8,  y: 692.7, r: 28.5, type: "side" },
        { x: 1266.0, y: 679.0, r: 31.5, type: "corner" }
      ];

      // Official American 8-ball colors
export const BALL_COLORS = {
        0:  "#f6f3ec",
        1:  "#f0b418",
        2:  "#1d58c4",
        3:  "#d92b2b",
        4:  "#6930a6",
        5:  "#ec641c",
        6:  "#187948",
        7:  "#781c22",
        8:  "#15171a",
        9:  "#f0b418",
        10: "#1d58c4",
        11: "#d92b2b",
        12: "#6930a6",
        13: "#ec641c",
        14: "#187948",
        15: "#781c22"
      };

      // ============================================================
      // 2. REAL PHYSICAL-MODEL WAV AUDIO ENGINE (Stereo Pan)

export const CORNER_MOUTH = 46; // distance from corner along each rail
export const SIDE_MOUTH_HALF = 36; // half-width of side pocket opening (72px total, ~2.3 ball diameters)

      function isInLeftRightMouth(y) {
        return (y < FELT_T + CORNER_MOUTH) || (y > FELT_B - CORNER_MOUTH);
      }

      function isInTopBottomMouth(x) {
        if (x < FELT_L + CORNER_MOUTH || x > FELT_R - CORNER_MOUTH) return true;
        if (Math.abs(x - 671.5) < SIDE_MOUTH_HALF) return true;
        return false;
      }

export const BALL_PALETTES = {
        0:  { hi: "#fffdf8", mid: "#f4efe2", lo: "#d5cbb8" },
        1:  { hi: "#ffe169", mid: "#f2a900", lo: "#9e5c00" },
        2:  { hi: "#4e8df5", mid: "#1349b8", lo: "#091e5e" },
        3:  { hi: "#ff5c5c", mid: "#d41c1c", lo: "#6e0808" },
        4:  { hi: "#a16ae8", mid: "#5c219e", lo: "#290a52" },
        5:  { hi: "#ff9a4f", mid: "#ea580c", lo: "#7c2100" },
        6:  { hi: "#38b377", mid: "#0f7a44", lo: "#04381e" },
        7:  { hi: "#b8434b", mid: "#7c1820", lo: "#3a070b" },
        8:  { hi: "#4a4e57", mid: "#15171c", lo: "#040507" },
        9:  { hi: "#ffe169", mid: "#f2a900", lo: "#9e5c00" },
        10: { hi: "#4e8df5", mid: "#1349b8", lo: "#091e5e" },
        11: { hi: "#ff5c5c", mid: "#d41c1c", lo: "#6e0808" },
        12: { hi: "#a16ae8", mid: "#5c219e", lo: "#290a52" },
        13: { hi: "#ff9a4f", mid: "#ea580c", lo: "#7c2100" },
        14: { hi: "#38b377", mid: "#0f7a44", lo: "#04381e" },
        15: { hi: "#b8434b", mid: "#7c1820", lo: "#3a070b" }
      };

export const FELT_BOUNCE_RGB = {
        emerald:  "22, 118, 86",
        blue:     "30, 96, 178",
        burgundy: "126, 30, 44",
        slate:    "92, 102, 118",
        amber:    "150, 106, 48"
      };

export const PRO_CUP_DOTS = [
        { x:  1, y:  0, z:  0 },
        { x: -1, y:  0, z:  0 },
        { x:  0, y:  1, z:  0 },
        { x:  0, y: -1, z:  0 },
        { x:  0, y:  0, z:  1 },
        { x:  0, y:  0, z: -1 }
      ];


export const FELT_ORDER = ["emerald", "blue", "burgundy", "slate", "amber"];
