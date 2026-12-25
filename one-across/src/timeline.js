import { STORY } from './data.js';
import { PLACED, W, H } from './grid.js';
export const BEAT = 0.5, INTRO = 2, SLOT = 2;
export const ENTRIES = STORY.map((s, i) => {
  const last = i === STORY.length - 1;
  return { ...s, ...PLACED[s.w], i, t0: INTRO + i * SLOT, step: last ? BEAT : s.w.length > 8 ? BEAT / 4 : BEAT / 2 };
});
export const META = ENTRIES.at(-1);
export const T_FULL = INTRO + STORY.length * SLOT + 3.5;  // city complete
export const T_FLAT = T_FULL + 0.5, T_SOLVED = T_FLAT + 2.5, T_END = T_SOLVED + 4;
export const CELLS = [], AT = new Map();
for (const e of ENTRIES) [...e.w].forEach((ch, k) => {
  const x = e.x + (e.d ? 0 : k), y = e.y + (e.d ? k : 0), key = x + ',' + y;
  let c = AT.get(key);
  if (!c) { c = { x, y, ch, key, uses: [], X: x - W / 2 + .5, Z: y - H / 2 + .5, id: CELLS.length }; AT.set(key, c); CELLS.push(c); }
  c.uses.push({ e, t: e.t0 + k * e.step });
  if (k === 0) c.num = e.n;
});
export const label = e => e.n + (e.d ? 'D' : 'A');
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const back = v => { v = clamp(v); const c = 1.9; return v === 0 ? 0 : 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2; };
export const rnd = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
