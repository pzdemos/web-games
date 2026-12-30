// 静态素材（Vite 构建处理 URL/hash），由原 base64 内联提取为文件
import feltemerald from '../assets/felt/emerald.jpeg';
import feltblue from '../assets/felt/blue.jpeg';
import feltburgundy from '../assets/felt/burgundy.jpeg';
import feltslate from '../assets/felt/slate.jpeg';
import feltamber from '../assets/felt/amber.jpeg';
import cueemerald from '../assets/cue/emerald.png';
import cueblue from '../assets/cue/blue.png';
import cueburgundy from '../assets/cue/burgundy.png';
import cueslate from '../assets/cue/slate.png';
import cueamber from '../assets/cue/amber.png';
import sfxclack_hard from '../assets/sfx/clack_hard.wav';
import sfxclack_hard_2 from '../assets/sfx/clack_hard_2.wav';
import sfxclack_soft from '../assets/sfx/clack_soft.wav';
import sfxcue_strike from '../assets/sfx/cue_strike.wav';
import sfxcushion from '../assets/sfx/cushion.wav';
import sfxpocket from '../assets/sfx/pocket.wav';
import sfxchalk from '../assets/sfx/chalk.wav';
import sfxbreak_cascade from '../assets/sfx/break_cascade.wav';
import avp1 from '../assets/avatar/p1.jpeg';
import avp2 from '../assets/avatar/p2.jpeg';
import avai from '../assets/avatar/ai.jpeg';
import avgent from '../assets/avatar/gent.jpeg';

export const FELT_URLS = {emerald: feltemerald, blue: feltblue, burgundy: feltburgundy, slate: feltslate, amber: feltamber};
export const CUE_URLS = {emerald: cueemerald, blue: cueblue, burgundy: cueburgundy, slate: cueslate, amber: cueamber};
export const SFX_URLS = {clack_hard: sfxclack_hard, clack_hard_2: sfxclack_hard_2, clack_soft: sfxclack_soft, cue_strike: sfxcue_strike, cushion: sfxcushion, pocket: sfxpocket, chalk: sfxchalk, break_cascade: sfxbreak_cascade};
export const AVATAR_URLS = {p1: avp1, p2: avp2, ai: avai, gent: avgent};
