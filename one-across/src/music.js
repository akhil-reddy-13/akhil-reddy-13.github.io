// Original score, synthesized once into a buffer. Every letter that lands plays a note chosen by that letter.
import { ENTRIES, META, BEAT, INTRO, T_FULL, T_FLAT, T_SOLVED, T_END } from './timeline.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);
const CHORDS = [ [50, [65, 69, 72, 76]], [43, [65, 69, 71, 76]], [48, [64, 67, 71, 74]], [45, [64, 67, 73, 76]] ];
export async function render() {
  const sr = 32000, len = T_END + 1, ac = new OfflineAudioContext(2, sr * len, sr);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ac.destination);
  const out = ac.createGain(); out.gain.value = .8; out.connect(comp);
  const echo = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(); echo.delayTime.value = BEAT * .75; fb.gain.value = .32; wet.gain.value = .3;
  echo.connect(fb).connect(echo); echo.connect(wet).connect(out);
  const nb = ac.createBuffer(1, sr, sr), nd = nb.getChannelData(0); let s = 9; for (let i = 0; i < sr; i++) { s = (s * 16807) % 2147483647; nd[i] = s / 1073741823.5 - 1; }
  const env = (t, v, d, dest = out, pan = 0) => { const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + d); g.connect(p).connect(dest); return g; };
  const osc = (type, f, t, d, g) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); o.start(t); o.stop(t + d + .02); return o; };
  const noise = (t, v, d, type, f, pan = 0) => { const n = ac.createBufferSource(), q = ac.createBiquadFilter(); n.buffer = nb; q.type = type; q.frequency.value = f; n.connect(q).connect(env(t, v, d, out, pan)); n.start(t, .1); n.stop(t + d); };
  const kick = t => osc('sine', 150, t, .3, env(t, .8, .3)).frequency.exponentialRampToValueAtTime(42, t + .11);
  const clap = t => { noise(t, .3, .16, 'bandpass', 1700); noise(t + .012, .2, .1, 'bandpass', 2300); };
  const hat = (t, v) => noise(t, v, .045, 'highpass', 8500, .25);
  const pluck = (m, t, v, pan) => { const g = env(t, v, .42, out, pan); g.connect(echo); osc('triangle', hz(m), t, .42, g); const h = env(t, v * .35, .09, out, pan); osc('sine', hz(m) * 3.99, t, .09, h); };
  const bass = (m, t, d) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 7; f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(170, t + d); f.connect(env(t, .34, d)); osc('sawtooth', hz(m), t, d, f); osc('square', hz(m - 12), t, d, f); };
  const stab = (notes, t, v, d) => notes.forEach((m, i) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; f.connect(env(t, v, d, out, i % 2 ? .4 : -.4)); osc('sawtooth', hz(m) * (1 + (i - 1.5) * .002), t, d, f); });
  // intro: a clock ticking down the empty grid
  for (let b = 0; b < 4; b++) { noise(b * BEAT, .22, .03, 'bandpass', b % 2 ? 2600 : 3400); if (b > 1) stab(CHORDS[0][1], b * BEAT + BEAT / 2, .05, .12); }
  for (let t = INTRO, b = 0; t < T_FULL - .01; t += BEAT, b++) {
    const bar = Math.floor(b / 4), [root, ch] = CHORDS[bar % 4], q = BEAT / 4, drop = bar === ENTRIES.length - 2;
    if (!drop) { kick(t); if (b % 2) clap(t); }
    if (bar > 1) { hat(t + BEAT / 2, .16); if (bar > 5) { hat(t + q, .06); hat(t + 3 * q, .08); } }
    const pat = [[0, 0], [2, 12], [3, 0]], alt = [[1, 0], [2, 7], [3, 10]];
    if (bar > 0) for (const [k, o] of b % 2 ? alt : pat) bass(root - 12 + o, t + k * q, q * 1.5);
    if (bar > 2) stab(ch, t + BEAT / 2, .045, .13);
    if (bar > 8 && b % 4 === 0) stab(ch.map(m => m + 12), t, .022, 1.5);
  }
  for (const e of ENTRIES) [...e.w].forEach((c, k) => { const ch = CHORDS[e.i % 4][1], n = c.charCodeAt(0), t = e.t0 + k * e.step; pluck(ch[n % 4] + (n % 3 === 0 ? 24 : 12), t, .26, (k % 2 ? 1 : -1) * .3); });
  // a soft thump under each META letter, a bigger one when the word is done
  const boom = (t, v) => osc('sine', 90, t, .9, env(t, v, .9)).frequency.exponentialRampToValueAtTime(32, t + .4);
  for (let k = 0; k < 4; k++) boom(META.t0 + k * META.step, .38); boom(META.t0 + 2, .55);
  // finale: the city folds flat, then the last chord
  for (let k = 0; k < 16; k++) pluck(96 - [0, 3, 5, 8, 12, 15, 17, 20][k % 8] - (k > 7 ? 12 : 0), T_FLAT + k * .125, .13, k % 2 ? .5 : -.5);
  kick(T_SOLVED); clap(T_SOLVED); bass(36, T_SOLVED, 2.2); stab([60, 64, 67, 71, 74], T_SOLVED, .09, 3.4); [72, 76, 79, 83, 86].forEach((m, i) => pluck(m, T_SOLVED + i * .06, .2, (i - 2) * .3));
  return ac.startRendering();
}
