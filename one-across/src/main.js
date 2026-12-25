import { City } from './city.js';
import { render } from './music.js';
import { W, H } from './grid.js';
import { ENTRIES, META, INTRO, T_FULL, T_FLAT, T_SOLVED, T_END, label, clamp, smooth } from './timeline.js';
const $ = s => document.querySelector(s), body = document.body, Q = new URLSearchParams(location.search), HERO = Q.has('hero'), EMBED = HERO || Q.has('embed'), SITE = Q.has('intro'), ROAM = SITE && Q.has('walk'); // SITE: the intro to the personal site, in a full-screen frame. ROAM: coming back to it, straight into the finished city
const tell = m => { if ((HERO || SITE) && parent !== window) parent.postMessage({ oa: m.type, ...m }, location.origin); };
await Promise.race([Promise.all(['600 40px "Barlow Condensed"', '700 122px "Barlow Condensed"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
let city; try { city = new City($('#c'), HERO, SITE); } catch (e) { tell({ type: 'error' }); throw e; }
city.resize(); addEventListener('resize', () => city.resize());
let mode = 'start', t = 0, last = performance.now(), live = 0, muted = false, ac, buf, src, gain, drag = null, mix = 0, run = 0, zero = 0, hidAt = 0, hidT = 0, touched = false;
const ex = { az: .6, el: .62, size: 17 };
if (EMBED) body.classList.add('embed'); if (HERO) document.documentElement.classList.add('hero');
if (/\/one-across\//.test(location.pathname) && !EMBED && !SITE) body.classList.add('on-site');
if (SITE) { document.documentElement.classList.add('dark'); body.classList.add('site'); $('h1').textContent = 'Hi, I’m Akhil'; $('.lede').textContent = 'This is my life so far, as a crossword.'; }
// audio
// The recorded score loads fast; if it can't, synthesize it here. ?synth forces the synth (used by the export tool).
const recorded = async () => { if (Q.has('synth')) throw 0; const r = await fetch('soundtrack/one-across.m4a'); if (!r.ok) throw 0; return new OfflineAudioContext(2, 1, 44100).decodeAudioData(await r.arrayBuffer()); };
const m0 = performance.now(), music = EMBED ? Promise.resolve(null) : recorded().catch(render).then(b => { window.__renderMs = performance.now() - m0; return buf = b; }).catch(() => null);
function stopSound() { try { src?.stop(); } catch {} src = null; }
// iPhones: audio must be unlocked inside the tap itself, and 'playback' keeps the ringer switch from muting it.
let hush;
function unlock() {
  if (EMBED) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ac ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state !== 'running') ac.resume().catch(() => {});
  const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start();
  if (!navigator.audioSession && /iP(hone|ad|od)/.test(navigator.userAgent)) { // older iOS: a silent <audio> does the same job
    if (!hush) { const n = 8000, d = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); for (let i = 0; i < n; i++) d.setUint8(44 + i, 128); hush = new Audio(URL.createObjectURL(new Blob([d], { type: 'audio/wav' }))); hush.loop = true; }
    hush.play().catch(() => {});
  }
}
async function startSound() { stopSound(); const id = ++run; if (EMBED) return; unlock(); await music; if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 1500))]).catch(() => {}); if (!buf || id !== run || mode !== 'play') return; gain ??= ac.createGain(); gain.connect(ac.destination); gain.gain.value = muted ? 0 : .9; src = ac.createBufferSource(); src.buffer = buf; src.connect(gain); src.start(0, clamp(t, 0, buf.duration)); zero = ac.currentTime - t; }
function set(m) { mode = m; body.dataset.mode = m; $('#pause').textContent = m === 'pause' ? 'Play' : 'Pause'; $('#pause').classList.toggle('on', m === 'pause'); if (m !== 'play') { run++; stopSound(); hush?.pause(); } last = performance.now(); }
const play = async (from = 0) => { unlock(); if (!EMBED && !buf) { $('#play').textContent = 'Tuning up'; await music; $('#play').textContent = 'Start the clock'; if (left) return; } t = from; city.highlight = null; set('play'); startSound(); };
const toggle = () => { if (mode === 'play') set('pause'); else if (mode === 'pause') { set('play'); startSound(); } };
// camera path
const keys = ENTRIES.map((e, i) => { const k = (e.w.length - 1) / 2; return { t: e.t0 + .3, x: (e.x + (e.d ? 0 : k) - W / 2 + .5) * .75, z: (e.y + (e.d ? k : 0) - H / 2 + .5) * .75, size: i === ENTRIES.length - 1 ? 9.5 : 8.2 + i * .28, az: i === ENTRIES.length - 1 ? .5 : .6 + .24 * Math.sin(i * .8), el: .6 + .08 * Math.cos(i) }; });
keys.push({ ...keys[ENTRIES.length - 1], t: T_FULL - 2.7, size: 10.5, az: .62 }, { t: T_FULL - .4, x: 0, z: 0, size: 16.5, az: .78, el: .62 });
const wide = () => innerWidth > innerHeight * 1.15;
const TOP = () => ({ x: 0, z: 0, az: 0, el: Math.PI / 2, size: wide() ? 17.5 : 17.2, ox: wide() ? .36 : 0, oy: wide() ? 0 : -.12 });
// On tall screens the puzzle fits whatever space is left under the title and buttons.
let fit = null;
function tallTop() {
  const r = $('#panel').getBoundingClientRect(), y0 = r.bottom + 14, y1 = innerHeight - (mode === 'start' ? 16 : 48), px = Math.min(innerWidth / 17.2, Math.max(120, y1 - y0) / 16.2);
  const want = { size: Math.min(innerWidth, innerHeight) / px, oy: 1 - 2 * (y0 + Math.min((y1 - y0) / 2, px * 8.1 + 60)) / innerHeight };
  fit = fit ? { size: fit.size + (want.size - fit.size) * .15, oy: fit.oy + (want.oy - fit.oy) * .15 } : want; return fit;
}
const lerp = (a, b, f) => { const o = {}; for (const k of ['x', 'z', 'az', 'el', 'size', 'ox', 'oy']) o[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * f; return o; };
function path(t) {
  let v = keys[0]; for (let i = 0; i < keys.length - 1; i++) if (t > keys[i].t) v = lerp(keys[i], keys[i + 1], smooth(keys[i].t, keys[i + 1].t, t)); if (t >= keys.at(-1).t) v = keys.at(-1);
  if (EMBED || !wide()) v = { ...v, oy: 0 };
  const top = EMBED ? { ...TOP(), ox: 0, oy: 0 } : wide() ? TOP() : { ...TOP(), ...tallTop() };
  if (HERO) { v = { ...v, size: v.size * (wide() ? 1.15 : 1.3), oy: wide() ? .03 : .16 }; top.size = wide() ? 21 : 17.6; top.oy = wide() ? .03 : .16; }
  v = lerp(top, v, smooth(.2, INTRO + .4, t)); const f = smooth(T_FLAT, T_SOLVED, t); v = lerp(v, SITE ? { ...TOP(), ox: 0, oy: 0 } : top, f); v.flat = f; v.oy += shake(t); return v;
}
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
function shake(t) { const q = (t - META.t0 - .1) % META.step; return CALM || t < META.t0 + .1 || t > META.t0 + 2 ? 0 : .006 * Math.exp(-q * 9) * Math.cos(q * 50); }
// clue bar
let shown = null; const bar = $('#clue');
function clue(e) { if (e !== shown) { shown = e; bar.hidden = !e; if (e) { $('#num').textContent = label(e); $('#text').textContent = `${e.clue} (${e.w.length})`; $('#boxes').replaceChildren(...[...e.w].map(() => document.createElement('i'))); } } if (e) [...e.w].forEach((c, k) => { const b = $('#boxes').children[k], on = t >= e.t0 + k * e.step ? c : ''; if (b.textContent !== on) b.textContent = on; }); }
for (const d of [0, 1]) { const ol = $(d ? '#down' : '#across'); ENTRIES.filter(e => e.d === d).sort((a, b) => a.n - b.n).forEach(e => { const li = document.createElement('li'); li.innerHTML = `<button><b></b><span></span></button>`; li.querySelector('b').textContent = e.n; li.querySelector('span').textContent = e.clue; const b = li.firstChild; b.onmouseenter = b.onfocus = () => { if (mode === 'end') city.highlight = e; }; b.onmouseleave = b.onblur = () => { city.highlight = null; }; ol.append(li); }); }
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; $('#solved').textContent = `Solved in ${fmt(T_SOLVED)}`;
$('#play').onclick = () => play(); document.querySelectorAll('.replay').forEach(b => b.onclick = () => play());
$('#walk').onclick = () => { t = T_FULL; city.highlight = null; live = 3; set('walk'); }; $('#again').onclick = () => play(); $('#back').onclick = () => { if (SITE) return leave(); t = T_END; city.highlight = null; set('end'); };
$('#pause').onclick = toggle; $('#skip').onclick = () => { if (SITE) return leave(); t = T_END; set('end'); }; $('#mute').onclick = () => { muted = !muted; if (gain) gain.gain.value = muted ? 0 : .9; $('#mute').textContent = muted ? 'Unmute' : 'Mute'; $('#mute').classList.toggle('on', muted); if (!muted && mode === 'play') startSound(); };
let left = false; function leave(now = true) { if (left) return; left = true; if (now && mode !== 'start' && mode !== 'walk') set('gone'); // 'gone' shows no controls, so nothing pops up on the way out
  tell({ type: 'done', now }); }
$('#enter').onclick = () => leave();
addEventListener('keydown', e => { if (SITE && e.key === 'Escape') return leave(); if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; if (e.key === ' ') { e.preventDefault(); mode === 'start' || mode === 'end' ? play() : toggle(); } if (e.key === 'm') $('#mute').click(); });
// Switching tabs doesn't pause: the music plays on, and the picture catches up to it on the way back.
document.addEventListener('visibilitychange', async () => {
  if (EMBED || mode !== 'play') return;
  if (document.hidden) { hidAt = performance.now(); hidT = t; return; }
  if (src && ac.state !== 'running') await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 800))]).catch(() => {}); // phones stop the music in the background
  if (mode !== 'play') return;
  const now = performance.now(); if (src) t = ac.currentTime - zero; else t = hidT + (now - hidAt) / 1000; last = now;
});
const cv = $('#c'), pts = new Map(); let pinch = 0;
cv.onpointerdown = e => { touched = true; pts.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); if (mode === 'walk') pickAt(e); };
cv.onpointermove = e => { if (mode !== 'walk') return; if (pts.has(e.pointerId)) pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) ex.size = clamp(ex.size * pinch / d, 6, 24); pinch = d; return; } if (drag) { ex.az -= (e.clientX - drag.x) * .006; ex.el = clamp(ex.el + (e.clientY - drag.y) * .005, .25, 1.5); drag = { x: e.clientX, y: e.clientY }; } else pickAt(e); };
cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); drag = null; pinch = 0; };
cv.addEventListener('wheel', e => { if (mode === 'walk') { e.preventDefault(); ex.size = clamp(ex.size * Math.exp(e.deltaY * .001), 6, 24); } }, { passive: false });
function pickAt(e) { const c = city.pick(e.clientX, e.clientY); if (!c) return; const es = c.uses.map(u => u.e); if (!es.includes(city.highlight)) city.highlight = es.at(-1); }
let halted = false, said = '';
function frame(now) {
  if (halted) return;
  const dt = Math.min((now - last) / 1000, EMBED ? .1 : 5); last = now; live += Math.min(dt, .1);
  if (mode === 'play') { t += dt; if (t >= T_END) { if (EMBED) t = 0; else { t = T_END; set('end'); } } }
  mix += ((mode === 'walk' ? 1 : 0) - mix) * (1 - Math.exp(-Math.min(dt, .1) * 4)); if (mode === 'play') mix = 0;
  if (mode === 'walk' && !drag && !city.highlight && !CALM) ex.az += dt * .04;
  let v = path(mode === 'walk' ? T_END : t); if (mix > .002) { v = { ...lerp(v, { x: 0, z: 0, ...ex, size: wide() ? ex.size : ex.size * .95 }, mix), flat: v.flat * (1 - mix), explore: true }; }
  city.update(mix > .002 ? T_FULL : t, v, live);
  if (SITE && t > T_SOLVED + 1.2) leave(false);
  body.classList.toggle('titled', SITE ? mode === 'start' : mode === 'start' || mode === 'end' || (t > T_SOLVED && mode !== 'walk'));
  $('#hint').hidden = !SITE || mode !== 'walk' || touched || !!city.highlight;
  clue(mode === 'walk' ? city.highlight : (mode === 'play' || mode === 'pause') && t < T_FULL ? ENTRIES.findLast(e => t >= e.t0 - .05) || null : null);
  $('#timer').textContent = fmt(Math.min(t, T_SOLVED)); $('#prog').style.transform = `scaleX(${clamp(t / T_SOLVED)})`;
  if (HERO) {
    $('#c').style.opacity = CALM ? 1 : Math.min(smooth(0, .8, t), 1 - smooth(T_END - .9, T_END - .1, t));
    const e = shown, got = e ? [...e.w].map((c, k) => t >= e.t0 + k * e.step ? c : '_').join('') : '', key = e ? e.w + got : t >= T_SOLVED ? 'solved' : t < INTRO ? 'start' : said;
    if (key !== said) { said = key; tell({ type: 'clue', num: e ? label(e) : '', text: e ? `${e.clue} (${e.w.length})` : key === 'solved' ? `solved in ${fmt(T_SOLVED)}` : 'my life so far, as a crossword', got }); }
    if (CALM) return;
  }
  requestAnimationFrame(frame);
}
if (HERO) {
  addEventListener('message', e => { if (e.origin !== location.origin || !e.data?.oaDo) return; const stop = e.data.oaDo === 'pause'; if (stop === halted) return; halted = stop; if (!stop) { last = performance.now(); requestAnimationFrame(frame); } });
  if (CALM) addEventListener('resize', () => requestAnimationFrame(frame));
}
set('start'); window.__oa = { seek(x) { t = x; set(x >= T_END ? 'end' : 'pause'); }, walk: () => $('#walk').click(), music, get buf() { return buf; }, get t() { return t; }, audio: () => `${ac?.state} ${src ? 'playing' : 'silent'} gain ${gain?.gain.value.toFixed(1)}`, gridTop: () => { const c = city.cam, k = innerHeight / (c.top - c.bottom); return innerHeight / 2 + ((c.top + c.bottom) / 2 - (H + 3.6) / 2) * k; }, play: () => play(t), jump: x => { t = x; startSound(); }, T_END };
if (ROAM) { if (!wide()) ex.size = 22.5; t = T_FULL; live = 3; mix = 1; $('#back').textContent = '↓ Back to the site'; set('walk'); }
if (HERO && CALM) { t = T_FULL - .6; set('pause'); } else if (EMBED) play();
requestAnimationFrame(n => { frame(n); tell({ type: 'ready' }); });
