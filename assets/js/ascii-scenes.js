/*
 * Scenes for the ASCII stage. Each scene = materials + camera + build() for
 * static geometry, plus an optional update() that animates group gains or
 * emits per-frame points.
 */
import { rng, hash2 } from './ascii3d.js';

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ── Golden Gate Bridge ───────────────────────────────────── */

const GG = { TX: 0.6, TOP: 0.86, DECK: 0.2, ZL: 0.075, XA: 1.18, ANCH: 0.27 };
function ggCable(x) {
  const { TX, TOP, DECK, XA, ANCH } = GG, ax = Math.abs(x);
  if (ax <= TX) return DECK + 0.035 + (TOP - 0.01 - (DECK + 0.035)) * (ax / TX) ** 2;
  const t = (ax - TX) / (XA - TX);
  return lerp(TOP - 0.01, ANCH, t) - 0.05 * Math.sin(Math.PI * t);
}

const goldenGate = {
  id: 'golden-gate',
  label: 'golden gate',
  caption: 'Golden Gate Bridge · 1,280 m main span · 1937',
  camera: { dist: 4.4, pitch: 0.16, target: [0, 0.38, 0], fitW: 1.36, fitH: 0.66, radius: 1.6, spin: 0.11, yaw: 0.25, fog: 0.55 },
  materials: {
    tower: { ramp: ':+###', color: [255, 182, 82], lit: true, amb: 0.5, fill: 0.7, glow: 0.38 },
    strut: { ramp: ':+###', color: [250, 164, 72], lit: true, amb: 0.45, fill: 0.7, glow: 0.2 },
    cable: { ramp: '**', color: [218, 106, 54], glow: 0.08 },
    hanger: { ramp: '::', color: [206, 120, 58], glow: 0.06 },
    truss: { ramp: '::', color: [140, 70, 40], fog: 1.2 },
    deck: { ramp: '-==', color: [214, 114, 62], lit: true, amb: 0.45, glow: 0.04 },
    lamp: { ramp: '··', color: [255, 228, 170], glow: 0.9 },
    beacon: { ramp: 'oo', color: [255, 70, 50], glow: 1.8, blink: 2.2 },
    pier: { ramp: '.:=#', color: [120, 100, 90], lit: true },
    water: { ramp: '-~~', color: [170, 132, 98], wave: [6, 4.5, 1.4] },
    fog: { ramp: '.,:', color: [176, 176, 192], fog: 0.4 },
  },
  build(b) {
    const { TX, TOP, DECK, ZL, XA } = GG;
    for (const sx of [-1, 1]) {
      const x = sx * TX;
      // legs, stepping in as they rise (the real towers taper in setbacks)
      const segs = [[-0.04, 0.4, 0.03, 0.022], [0.4, 0.55, 0.027, 0.02], [0.55, 0.69, 0.024, 0.018], [0.69, TOP, 0.022, 0.016]];
      for (const sz of [-1, 1]) {
        for (const [y0, y1, hx, hz] of segs) b.box([x, (y0 + y1) / 2, sz * ZL], [hx, (y1 - y0) / 2, hz], 'tower');
        b.add(x, TOP + 0.025, sz * ZL, 'beacon');
      }
      for (const [y, hy] of [[0.835, 0.03], [0.69, 0.016], [0.545, 0.016], [0.4, 0.016], [0.12, 0.02]]) {
        b.box([x, y, 0], [0.02, hy, ZL - 0.016], 'strut');
      }
      b.box([x, -0.01, 0], [0.075, 0.05, 0.13], 'pier');
      // anchorages + approach piers
      b.box([sx * XA, 0.12, 0], [0.06, 0.13, 0.11], 'pier');
      for (const px of [1.28, 1.38]) b.box([sx * px, DECK / 2, 0], [0.015, DECK / 2, 0.06], 'pier');
    }
    // main cables (doubled for thickness)
    for (const sz of [-1, 1]) {
      for (const dy of [0, 0.008]) b.curve((t) => { const x = lerp(-XA, XA, t); return [x, ggCable(x) + dy, sz * ZL]; }, 'cable', { spacing: 0.5 });
    }
    // suspender cables
    for (let x = -XA + 0.03; x < XA - 0.02; x += 0.032) {
      if (Math.abs(Math.abs(x) - TX) < 0.03) continue;
      const y1 = ggCable(x);
      if (y1 - DECK > 0.04) for (const sz of [-1, 1]) b.line([x, DECK + 0.018, sz * ZL], [x, y1, sz * ZL], 'hanger', { spacing: 0.8 });
    }
    // deck + stiffening truss
    b.box([0, DECK, 0], [1.45, 0.016, 0.088], 'deck');
    for (const sz of [-1, 1]) {
      for (let x = -1.44; x < 1.42; x += 0.06) {
        b.line([x, DECK - 0.016, sz * 0.088], [x + 0.03, DECK - 0.05, sz * 0.088], 'truss');
        b.line([x + 0.03, DECK - 0.05, sz * 0.088], [x + 0.06, DECK - 0.016, sz * 0.088], 'truss');
      }
      b.line([-1.44, DECK - 0.05, sz * 0.088], [1.44, DECK - 0.05, sz * 0.088], 'truss', { spacing: 0.8 });
      for (let x = -1.4; x <= 1.41; x += 0.1) b.add(x, DECK + 0.03, sz * 0.092, 'lamp');
    }
    // the bay
    const W = 0.062;
    for (let x = -2.3; x <= 2.3; x += W) {
      for (let z = -2.0; z <= 2.0; z += W) {
        const h = hash2(x * 13.1, z * 7.7);
        const r = Math.hypot(x, z);
        if (h > 0.55 || r > 2.15) continue;
        const jx = (hash2(z, x) - 0.5) * W * 0.8;
        b.add(x + jx, -0.03, z, 'water', null, { shade: 0.9 * (1 - (r / 2.15) ** 3) });
      }
    }
  },
  init(st) {
    const r = rng(7);
    st.fog = Array.from({ length: 420 }, () => ({
      x: lerp(-2.2, 2.2, r()), y: 0.02 + 0.32 * r() ** 2, z: (r() < 0.5 ? -1 : 1) * lerp(0.25, 1.6, r()), s: 0.18 + 0.32 * r(), v: 0.04 + 0.05 * r(),
    }));
  },
  update(t, dt, st, stage) {
    const m = stage.mat('fog');
    for (const p of st.fog) {
      p.x += p.v * dt;
      if (p.x > 2.2) p.x -= 4.4;
      const edge = 1 - Math.min(1, Math.abs(p.x) / 2.2) ** 4;
      stage.emit(p.x, p.y + 0.02 * Math.sin(t * 0.7 + p.z * 3), p.z, m, p.s * edge * (0.7 + 0.3 * Math.sin(t + p.x * 4)), 0, true);
    }
  },
};

/* ── Hoover Tower (Stanford) ──────────────────────────────── */

const hooverTower = {
  id: 'hoover-tower',
  label: 'hoover tower',
  caption: 'Hoover Tower · Stanford · 285 ft · the carillon is lit',
  camera: { dist: 4.4, pitch: 0.12, target: [0, 0.84, 0], fitW: 1.1, fitH: 1.0, radius: 1.4, spin: 0.14, yaw: 0.7, fog: 0.5 },
  materials: {
    stone: { ramp: '.:=+#', color: [232, 206, 166], lit: true, amb: 0.32, glow: 0.06 },
    trim: { ramp: '.:=+#', color: [212, 186, 150], lit: true, amb: 0.32 },
    window: { ramp: '.:|', color: [96, 86, 80], lit: true, amb: 0.6 },
    belfry: { ramp: '::', color: [255, 196, 120], glow: 0.9 },
    dome: { ramp: '.:=*#', color: [222, 98, 70], lit: true, amb: 0.3, glow: 0.12 },
    trunk: { ramp: '|', color: [150, 116, 84], lit: true, amb: 0.5 },
    frond: { ramp: '~*', color: [110, 196, 120], glow: 0.1 },
    ground: { ramp: '.·', color: [130, 120, 104] },
    star: { ramp: '.+', color: [200, 210, 255], glow: 0.5, wave: [9, 7, 1.2] },
  },
  build(b) {
    // library wings + base
    b.box([0, 0.09, 0], [0.55, 0.09, 0.22], 'stone', {
      filter: (x, y, z, n) => {
        const u = n[0] !== 0 ? z : x;
        const inBand = (y > 0.04 && y < 0.07) || (y > 0.11 && y < 0.14);
        return inBand && Math.abs(((u * 18) % 1 + 1) % 1 - 0.5) < 0.22 ? 'window' : 'stone';
      },
    });
    b.box([0, 0.205, 0], [0.22, 0.025, 0.2], 'trim');
    // shaft with three recessed window bays per face
    b.box([0, 0.7, 0], [0.13, 0.47, 0.13], 'stone', {
      skipFaces: 'y-',
      filter: (x, y, z, n) => {
        const u = n[0] !== 0 ? z : x;
        for (const c of [-0.065, 0, 0.065]) if (Math.abs(u - c) < 0.017 && y > 0.3 && y < 1.12) return 'window';
        return 'stone';
      },
    });
    // carillon level: arched openings with a warm core behind
    const arches = [-0.085, 0, 0.085];
    b.box([0, 1.27, 0], [0.15, 0.11, 0.15], 'stone', {
      skipFaces: 'y-',
      filter: (x, y, z, n, key) => {
        if (key[0] === 'y') return 'trim';
        const u = n[0] !== 0 ? z : x;
        for (const c of arches) {
          const du = Math.abs(u - c);
          if (du < 0.03 && y > 1.19 && (y < 1.3 || (y - 1.3) ** 2 + du * du < 0.03 ** 2)) return null;
        }
        return 'stone';
      },
    });
    b.box([0, 1.27, 0], [0.1, 0.105, 0.1], 'belfry', { spacing: 1.2 });
    b.box([0, 1.395, 0], [0.172, 0.016, 0.172], 'trim');
    b.box([0, 1.428, 0], [0.135, 0.018, 0.135], 'trim');
    b.cylinder([0, 0, 0], 0.118, 1.445, 1.47, 'stone');
    b.sphere([0, 1.47, 0], 0.118, 'dome', { ry: 0.13, hemi: true });
    b.cylinder([0, 0, 0], 0.03, 1.6, 1.66, 'trim');
    b.sphere([0, 1.66, 0], 0.03, 'dome', { ry: 0.025, hemi: true });
    b.line([0, 1.685, 0], [0, 1.74, 0], 'trim');
    // palms
    const r = rng(5);
    for (const [px, pz] of [[-0.92, 0.34], [0.88, 0.42], [-0.82, -0.5], [0.96, -0.32], [-1.15, -0.05]]) {
      const h = 0.48 + 0.18 * r(), lean = [(r() - 0.5) * 0.12, (r() - 0.5) * 0.12];
      const top = [px + lean[0], h, pz + lean[1]];
      b.curve((t) => [px + lean[0] * t * t, h * t, pz + lean[1] * t * t], 'trunk', { spacing: 0.6 });
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + r(), L = 0.13 + 0.05 * r();
        b.curve((t) => [top[0] + Math.cos(a) * L * t, top[1] + 0.045 * Math.sin(Math.PI * t * 0.6) - 0.2 * t * t, top[2] + Math.sin(a) * L * t], 'frond', { spacing: 0.7 });
      }
    }
    // plaza
    const W = 0.07;
    for (let x = -1.5; x <= 1.5; x += W) for (let z = -1.5; z <= 1.5; z += W) {
      const rr = Math.hypot(x, z);
      if (rr > 1.5 || hash2(x * 9.1, z * 3.3) > 0.5) continue;
      b.add(x, 0, z, 'ground', null, { shade: 0.8 * (1 - (rr / 1.5) ** 2) });
    }
    // a few stars
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, el = 0.25 + r() * 0.9, R = 2.2;
      b.add(Math.cos(a) * R * Math.cos(el), 0.6 + Math.sin(el) * R * 0.8, Math.sin(a) * R * Math.cos(el), 'star', null, { shade: 0.4 + 0.6 * r() });
    }
  },
};

/* ── helpers for objects built in local space then placed ─── */

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Rodrigues rotation of v about unit axis k by angle a */
function rot(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  return [
    v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d * (1 - c),
    v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d * (1 - c),
    v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d * (1 - c),
  ];
}
/** A builder view whose add() maps local coords through pt() and normals/tangents through dir(). */
function placed(b, pt, dir) {
  const sub = Object.create(b);
  sub.add = (x, y, z, m, n, o = {}) => {
    const p = pt([x, y, z]);
    b.add(p[0], p[1], p[2], m, n ? dir(n) : null, o.tan ? { ...o, tan: dir(o.tan) } : o);
  };
  return sub;
}
function dots(b, mat, { R, W, keep = 0.5, h = () => 0, shade = 0.85, seed = 1 }) {
  for (let x = -R; x <= R; x += W) for (let z = -R; z <= R; z += W) {
    const r = Math.hypot(x, z);
    if (r > R || hash2(x * 9.1 + seed, z * 3.3 - seed) > keep) continue;
    const jx = (hash2(z * 5.1, x * 2.7 + seed) - 0.5) * W * 0.8;
    b.add(x + jx, h(x + jx, z), z, mat, null, { shade: shade * (1 - (r / R) ** 3) });
  }
}

/* ── The Dish (Stanford foothills) ────────────────────────── */

const DISH = { R: 0.4, depth: 0.12, el: 0.95, C: [0, 0.56, 0.02] };
const dishGround = (x, z) => -0.02 + 0.06 * Math.sin(1.6 * x + 0.8) * Math.cos(1.3 * z) + 0.04 * Math.sin(2.7 * z + 1);

const theDish = {
  id: 'the-dish',
  label: 'the dish',
  caption: 'The Dish · Stanford foothills · 150 ft radio telescope, 1961',
  camera: { dist: 4.6, pitch: 0.2, target: [0, 0.42, 0], fitW: 1.15, fitH: 0.82, radius: 1.4, spin: 0.13, yaw: 0.3, fog: 0.5 },
  materials: {
    dish: { ramp: '.:=##', color: [232, 232, 226], lit: true, amb: 0.4, glow: 0.08 },
    back: { ramp: '.::=', color: [150, 150, 146], lit: true, amb: 0.35 },
    seam: { ramp: '-/|\\', dir: true, color: [178, 178, 172] },
    frame: { ramp: '-/|\\', dir: true, color: [212, 210, 202], glow: 0.06 },
    feed: { ramp: 'oO@', color: [240, 236, 226], lit: true, amb: 0.5, glow: 0.3 },
    grass: { ramp: ".,'", color: [214, 176, 98] },
    trail: { ramp: '·:', color: [240, 222, 180], glow: 0.15 },
    oak: { ramp: '.:*%', color: [96, 136, 74], lit: true, amb: 0.35 },
    trunk: { ramp: '|', color: [130, 100, 70] },
  },
  build(b) {
    const { R, depth, el, C } = DISH, f = (R * R) / (4 * depth);
    const e3 = [0, Math.sin(el), -Math.cos(el)], e1 = [1, 0, 0], e2 = cross(e3, e1);
    const W = (u, v, h) => [C[0] + u * e1[0] + v * e2[0] + h * e3[0], C[1] + u * e1[1] + v * e2[1] + h * e3[1], C[2] + u * e1[2] + v * e2[2] + h * e3[2]];
    const D = (n) => norm3([n[0] * e1[0] + n[1] * e2[0] + n[2] * e3[0], n[0] * e1[1] + n[1] * e2[1] + n[2] * e3[1], n[0] * e1[2] + n[1] * e2[2] + n[2] * e3[2]]);
    const st = b.step * 0.9;
    for (let u = -R; u <= R; u += st) for (let v = -R; v <= R; v += st) {
      const rr = u * u + v * v;
      if (rr > R * R) continue;
      const h = rr / (4 * f), n = [-u / (2 * f), -v / (2 * f), 1];
      b.add(...W(u, v, h), 'dish', D(n));
      b.add(...W(u, v, h - 0.014), 'back', D(n.map((c) => -c)));
    }
    // panel seams on the face: radial ribs + two rings
    const surf = (rho, a, lift = 0.006) => W(rho * Math.cos(a), rho * Math.sin(a), (rho * rho) / (4 * f) + lift);
    for (const rho of [R * 0.55, R]) b.curve((t) => surf(rho, t * Math.PI * 2), 'seam', { spacing: 1.2 });
    // backing truss
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.line(W(0, 0, -0.12), surf(R * 0.92, a, -0.016), 'frame', { spacing: 1.2 }); }
    // quadripod to the feed at the focus
    const F = W(0, 0, f * 0.82);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; b.line(surf(R * 0.98, a), F, 'frame', { spacing: 0.8 }); }
    b.sphere(F, 0.03, 'feed', { spacing: 0.8 });
    // alt-az mount: two A-frames up to the elevation axle behind the dish
    const A = W(0, 0, -0.12);
    for (const sx of [-1, 1]) {
      const top = [sx * 0.2, A[1], A[2]];
      const g1 = [sx * 0.28, dishGround(sx * 0.28, -0.24), -0.24], g2 = [sx * 0.28, dishGround(sx * 0.28, 0.26), 0.26];
      b.line(g1, top, 'frame', { spacing: 0.7 }); b.line(g2, top, 'frame', { spacing: 0.7 });
      for (const t of [0.33, 0.66]) b.line(lerp3(g1, top, t), lerp3(g2, top, t), 'frame');
      b.line(g1, lerp3(g2, top, 0.33), 'frame'); b.line(g2, lerp3(g1, top, 0.66), 'frame');
    }
    b.line([-0.2, A[1], A[2]], [0.2, A[1], A[2]], 'frame', { spacing: 0.6 });
    b.curve((t) => { const a = t * Math.PI * 2, x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3; return [x, dishGround(x, z) + 0.01, z]; }, 'frame', { spacing: 1.0 });
    // golden foothills, the loop trail, a few oaks
    dots(b, 'grass', { R: 1.75, W: 0.058, keep: 0.55, h: dishGround, seed: 3 });
    b.curve((t) => { const a = t * Math.PI * 2, x = Math.cos(a) * 1.05 + 0.1 * Math.sin(3 * a), z = Math.sin(a) * 0.78; return [x, dishGround(x, z) + 0.01, z]; }, 'trail', { spacing: 1.4 });
    for (const [x, z, s] of [[-0.95, 0.35, 1], [0.92, -0.45, 0.85], [-0.55, -0.85, 0.75], [1.1, 0.6, 0.9]]) {
      const g = dishGround(x, z);
      b.line([x, g, z], [x, g + 0.1 * s, z], 'trunk');
      b.sphere([x, g + 0.16 * s, z], 0.09 * s, 'oak', { ry: 0.065 * s, spacing: 0.8 });
      b.sphere([x + 0.06 * s, g + 0.14 * s, z + 0.03], 0.06 * s, 'oak', { ry: 0.05 * s, spacing: 0.8 });
    }
  },
};

/* ── Shuttlecocks (Nelson-Atkins, Kansas City) ───────────── */

function shuttlecock(b) {
  // local space: nose at the origin, axis +y, ~0.5 tall
  b.sphere([0, 0.075, 0], 0.075, 'cork');
  b.cylinder([0, 0, 0], 0.07, 0.1, 0.14, 'band');
  const N = 16, r0 = 0.07, r1 = 0.25, y0 = 0.14, y1 = 0.5;
    for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const P = (t, da) => { const r = lerp(r0, r1, t), aa = a + da; return [Math.cos(aa) * r, lerp(y0, y1, t), Math.sin(aa) * r]; };
    b.line(P(0, 0), P(1.02, 0), 'shaft', { spacing: 0.7 });
  }
  // scalloped feather rim
  b.curve((s) => { const a = s * Math.PI * 2, r = r1 + 0.012 * Math.cos(a * N); return [Math.cos(a) * r, y1 + 0.03 * (0.5 + 0.5 * Math.cos(a * N)), Math.sin(a) * r]; }, 'shaft', { spacing: 0.6 });
  for (const t of [0.32, 0.58]) {
    const r = lerp(r0, r1, t) + 0.004, y = lerp(y0, y1, t);
    b.curve((s) => [Math.cos(s * Math.PI * 2) * r, y, Math.sin(s * Math.PI * 2) * r], 'band', { spacing: 0.8 });
  }
}

const shuttlecocks = {
  id: 'shuttlecocks',
  label: 'shuttlecocks',
  caption: 'Shuttlecocks · Nelson-Atkins lawn, Kansas City · 18 ft each',
  camera: { dist: 4.6, pitch: 0.34, target: [0, 0.16, 0.2], fitW: 1.3, fitH: 0.66, radius: 1.5, spin: 0.12, yaw: 0.2, fog: 0.5 },
  materials: {
    feather: { ramp: '.:-=+#', color: [242, 242, 246], lit: true, amb: 0.3, glow: 0.1 },
    shaft: { ramp: '-/|\\', dir: true, color: [210, 206, 200] },
    cork: { ramp: '.:oO@', color: [236, 222, 196], lit: true, amb: 0.35, glow: 0.12 },
    band: { ramp: ':=', color: [214, 150, 90], lit: true, amb: 0.5 },
    museum: { ramp: '.:=#', color: [218, 206, 184], lit: true, amb: 0.32, glow: 0.04, fog: 1.3 },
    column: { ramp: '|', color: [236, 226, 206], glow: 0.1 },
    recess: { ramp: '.:', color: [120, 112, 100] },
    lawn: { ramp: ".,'", color: [104, 174, 98] },
    tree: { ramp: '.:*%', color: [82, 140, 82], lit: true, amb: 0.35 },
  },
  build(b) {
    // [x, z, tilt, tilt-axis heading] — they lie scattered across the lawn
    const SC = 0.62;
    for (const [x, z, tilt, head] of [[-0.6, 0.2, 0, 0], [0.5, -0.1, 1.35, 0.4], [0.08, 0.55, 0.5, 2.1], [-0.15, -0.5, 1.22, 4.2]]) {
      const k = [Math.cos(head), 0, Math.sin(head)];
      const probe = [[0, 0, 0], ...Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.39) * 0.25, 0.5, Math.sin(i * 0.39) * 0.25])];
      const ys = probe.map((p) => rot(p.map((c) => c * SC), k, tilt)[1]);
      const lift = -Math.min(...ys) + 0.005;
      shuttlecock(placed(b, (p) => { const q = rot(p.map((c) => c * SC), k, tilt); return [q[0] + x, q[1] + lift, q[2] + z]; }, (d) => rot(d, k, tilt)));
    }
    // the 1933 building behind, with its colonnade
    b.box([0, 0.12, 1.5], [0.66, 0.12, 0.11], 'museum', {
      filter: (x, y, z, n) => {
        if (n[2] === -1 && y > 0.035 && y < 0.19 && Math.abs(x) < 0.3) return ((x / 0.06) % 1 + 1) % 1 < 0.42 ? 'column' : 'recess';
        return 'museum';
      },
    });
    b.box([0, 0.252, 1.5], [0.68, 0.012, 0.12], 'museum');
    b.box([0, 0.28, 1.5], [0.32, 0.016, 0.1], 'museum');
    for (let i = 0; i < 3; i++) b.box([0, 0.008 + i * 0.012, 1.37 - i * 0.025], [0.3 - i * 0.015, 0.006, 0.03], 'museum');
    dots(b, 'lawn', { R: 1.75, W: 0.056, keep: 0.55, seed: 7 });
    for (const [x, z] of [[-1.25, 0.9], [1.25, 0.85], [-1.35, -0.3], [1.3, -0.4]]) {
      b.line([x, 0, z], [x, 0.12, z], 'tree');
      b.sphere([x, 0.2, z], 0.11, 'tree', { ry: 0.09, spacing: 0.8 });
    }
  },
};

/* Grouped by place: SF → Stanford → Kansas City */
export const SCENES = [goldenGate, hooverTower, theDish, shuttlecocks];
