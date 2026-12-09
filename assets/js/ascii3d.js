/*
 * ascii3d — a tiny dependency-free ASCII point-cloud renderer.
 *
 * Scenes are clouds of 3D points. Each frame the points are rotated, projected
 * onto a character grid, z-buffered (nearest point wins a cell), shaded, and
 * drawn from a glyph atlas. Rotation is click-and-drag only (no hover parallax). Glowing materials are also written into a 1px-per-
 * cell bloom layer that CSS blurs and screens over the top.
 */

const MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const LEVELS = 24;          // brightness levels per glyph
const LMAX = 1.6;           // brightness above 1 mixes toward white ("hot")
const UBINS = 10;           // gradient bins for gradient materials
const LIGHT = norm([-0.5, 0.68, -0.54]);
// soft fill from the opposite side so back faces aren't dead when the scene spins around
const FILL = norm([0.55, 0.25, 0.6]);
// angle bins (π/8 each) → index into a '-/|\\' ramp
const DIRBIN = [0, 1, 1, 2, 2, 3, 3, 0];

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/* ── Geometry builder ─────────────────────────────────────── */

export class Builder {
  constructor(step, matIndex) {
    this.step = step;
    this.mi = matIndex;
    this.x = []; this.y = []; this.z = [];
    this.nx = []; this.ny = []; this.nz = [];
    this.m = []; this.s = []; this.u = []; this.g = [];
    this.tx = []; this.ty = []; this.tz = [];
  }

  mat(name) {
    const i = this.mi[name];
    if (i === undefined) throw new Error(`ascii3d: unknown material "${name}"`);
    return i;
  }

  /** Add one point. n = normal (or null for unlit), opts: {shade, u, group} */
  add(x, y, z, mat, n = null, o = {}) {
    this.x.push(x); this.y.push(y); this.z.push(z);
    this.nx.push(n ? n[0] : 0); this.ny.push(n ? n[1] : 0); this.nz.push(n ? n[2] : 0);
    this.m.push(typeof mat === 'number' ? mat : this.mat(mat));
    this.s.push(o.shade ?? 1);
    this.u.push(o.u ?? 0);
    this.g.push(o.group ?? 0);
    const tn = o.tan;
    this.tx.push(tn ? tn[0] : 0); this.ty.push(tn ? tn[1] : 0); this.tz.push(tn ? tn[2] : 0);
  }

  line(a, b, mat, o = {}) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(len / (this.step * (o.spacing ?? 1))));
    o = { ...o, tan: [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len] };
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.add(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, mat, null, o);
    }
  }

  /** fn(t) → [x,y,z] for t∈[0,1]; o.normal(t,p) optional */
  curve(fn, mat, o = {}) {
    let len = 0, prev = fn(0);
    for (let i = 1; i <= 64; i++) {
      const p = fn(i / 64);
      len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      prev = p;
    }
    const n = Math.max(2, Math.ceil(len / (this.step * (o.spacing ?? 1))));
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = fn(t);
      const pa = fn(Math.max(0, t - 0.002)), pb = fn(Math.min(1, t + 0.002));
      const tan = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
      this.add(p[0], p[1], p[2], mat, o.normal ? o.normal(t, p) : null, { ...o, tan });
    }
  }

  /** Axis-aligned box. o.filter(x,y,z,faceNormal,u,v) → material name/index, or null to skip. */
  box(c, h, mat, o = {}) {
    const st = this.step * (o.spacing ?? 1);
    const faces = [
      [0, 1, 2], [0, -1, 2], [1, 1, 0], [1, -1, 0], [2, 1, 0], [2, -1, 0],
    ];
    const skip = o.skipFaces || '';
    for (const [ax, sgn] of faces) {
      const key = 'xyz'[ax] + (sgn > 0 ? '+' : '-');
      if (skip.includes(key)) continue;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
      const n1 = Math.max(1, Math.ceil((2 * h[a1]) / st));
      const n2 = Math.max(1, Math.ceil((2 * h[a2]) / st));
      const nrm = [0, 0, 0]; nrm[ax] = sgn;
      for (let i = 0; i <= n1; i++) {
        for (let j = 0; j <= n2; j++) {
          const p = [0, 0, 0];
          p[ax] = c[ax] + sgn * h[ax];
          p[a1] = c[a1] - h[a1] + (2 * h[a1] * i) / n1;
          p[a2] = c[a2] - h[a2] + (2 * h[a2] * j) / n2;
          let m = mat;
          if (o.filter) {
            m = o.filter(p[0], p[1], p[2], nrm, key);
            if (m == null) continue;
          }
          this.add(p[0], p[1], p[2], m, nrm, o);
        }
      }
    }
  }

  /** Ellipsoid / sphere (o.ry for vertical radius, o.hemi for top half only) */
  sphere(c, r, mat, o = {}) {
    const ry = o.ry ?? r;
    const area = 4 * Math.PI * r * Math.max(r, ry);
    const st = this.step * (o.spacing ?? 1);
    const N = Math.max(12, Math.ceil(area / (st * st)));
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const yy = 1 - (2 * (i + 0.5)) / N;
      if (o.hemi && yy < 0) continue;
      const rr = Math.sqrt(1 - yy * yy), th = ga * i;
      const ux = Math.cos(th) * rr, uz = Math.sin(th) * rr;
      this.add(c[0] + ux * r, c[1] + yy * ry, c[2] + uz * r, mat, norm([ux / r, yy / ry, uz / r]), o);
    }
  }

  cylinder(c, r, y0, y1, mat, o = {}) {
    const st = this.step * (o.spacing ?? 1);
    const nA = Math.max(8, Math.ceil((2 * Math.PI * r) / st));
    const nY = Math.max(1, Math.ceil((y1 - y0) / st));
    for (let j = 0; j <= nY; j++) {
      const y = y0 + ((y1 - y0) * j) / nY;
      for (let i = 0; i < nA; i++) {
        const a = (i / nA) * Math.PI * 2;
        const nx = Math.cos(a), nz = Math.sin(a);
        this.add(c[0] + nx * r, y, c[2] + nz * r, mat, [nx, 0, nz], o);
      }
    }
  }

  finish(mats) {
    const N = this.x.length;
    const out = {
      N,
      x: new Float32Array(this.x), y: new Float32Array(this.y), z: new Float32Array(this.z),
      m: new Uint8Array(this.m), s: new Float32Array(N), u: new Float32Array(this.u), g: new Uint16Array(this.g),
      tx: new Float32Array(this.tx), ty: new Float32Array(this.ty), tz: new Float32Array(this.tz),
    };
    for (let i = 0; i < N; i++) {
      const mat = mats[out.m[i]];
      let s = this.s[i];
      if (mat.lit && (this.nx[i] || this.ny[i] || this.nz[i])) {
        const d = this.nx[i] * LIGHT[0] + this.ny[i] * LIGHT[1] + this.nz[i] * LIGHT[2];
        const f = this.nx[i] * FILL[0] + this.ny[i] * FILL[1] + this.nz[i] * FILL[2];
        s *= mat.amb + (1 - mat.amb) * Math.min(1, Math.max(0, d) + mat.fill * Math.max(0, f));
      }
      out.s[i] = s;
    }
    return out;
  }
}

/* ── Renderer ─────────────────────────────────────────────── */

function normalizeMaterials(defs) {
  const list = [], index = {};
  for (const [name, d] of Object.entries(defs)) {
    index[name] = list.length;
    list.push({
      name,
      ramp: [...(d.ramp || '#')],
      color: d.color || [255, 255, 255],
      gradient: d.gradient || null,
      glow: d.glow || 0,
      lit: !!d.lit,
      amb: d.amb ?? 0.3,
      fill: d.fill ?? 0.45,
      wave: d.wave || null,
      blink: d.blink || 0,
      soft: !!d.soft,
      dir: !!d.dir,   // ramp is '-/|\\' picked by on-screen line direction
      fog: d.fog ?? 1,
    });
  }
  return { list, index };
}

export class AsciiStage {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ascii3d__chars';
    this.glowCanvas = document.createElement('canvas');
    this.glowCanvas.className = 'ascii3d__glow';
    el.append(this.canvas, this.glowCanvas);
    this.ctx = this.canvas.getContext('2d');
    this.gctx = this.glowCanvas.getContext('2d');
    this.atlas = document.createElement('canvas');
    this.actx = this.atlas.getContext('2d');

    // view state
    this.yaw = 0; this.yawVel = 0; this.pitchDrag = 0;
    this.dragging = false; this.lastInteract = -1e9;
    this.spinK = 1;
    this.time = 0; this.reveal = 1;
    this.visible = true; this.running = false;
    this.dyn = { x: [], y: [], z: [], m: [], s: [], u: [], soft: [] };

    this._bind();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(el);
    this._io = new IntersectionObserver((es) => {
      this.visible = es[0].isIntersecting;
      if (this.visible) this.start();
    }, { rootMargin: '80px' });
    this._io.observe(el);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.start(); });
  }

  setScene(scene) {
    this.scene = scene;
    const { list, index } = normalizeMaterials(scene.materials);
    this.mats = list; this.matIndex = index;
    this.matFlags = list.map((m) => m);
    this.groupGain = new Float32Array(4096).fill(1);
    this.state = {};
    scene.init?.(this.state, this);
    const cam = scene.camera;
    this.yaw = cam.yaw ?? 0;
    this.yawVel = 0;
    this.time = 0;
    this.reveal = 0;
    this.points = null;
    this._glyphKey = null;
    this.resize(true);
    this.start();
  }

  resize(force = false) {
    if (!this.scene) return;
    const r = this.el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fontPx = r.width < 520 ? 8 : r.width < 900 ? 9 : r.width < 1500 ? 10 : 11;

    this.actx.font = `${fontPx * dpr}px ${MONO}`;
    const gw = Math.max(2, Math.round(this.actx.measureText('M').width));
    const gh = Math.round(fontPx * 1.24 * dpr);
    const cols = Math.floor((r.width * dpr) / gw);
    const rows = Math.floor((r.height * dpr) / gh);
    if (!force && cols === this.cols && rows === this.rows && dpr === this.dpr) return;

    Object.assign(this, { dpr, fontPx, gw, gh, cols, rows });
    const cssW = (cols * gw) / dpr, cssH = (rows * gh) / dpr;
    this.canvas.width = cols * gw; this.canvas.height = rows * gh;
    for (const c of [this.canvas, this.glowCanvas]) {
      c.style.width = `${cssW}px`; c.style.height = `${cssH}px`;
    }
    this.glowCanvas.width = cols; this.glowCanvas.height = rows;
    this.glowImg = this.gctx.createImageData(cols, rows);

    const n = cols * rows;
    this.zb = new Float32Array(n);
    this.cp = new Int32Array(n);

    // projection scale: world units → cells
    const cam = this.scene.camera;
    const ppu = Math.min(r.width / (2 * cam.fitW), r.height / (2 * cam.fitH)) * (cam.zoom ?? 1) * (this.opts.zoom ?? 1)
      * (r.height > r.width * 1.25 ? (this.opts.portraitZoom ?? 1) : 1);
    this.kx = (ppu * dpr) / gw;
    this.ky = (ppu * dpr) / gh;
    this.el.style.setProperty('--ascii-blur', `${Math.max(4, (gw / dpr) * 1.4)}px`);

    // rebuild geometry if density changed noticeably
    const step = (0.5 / this.kx) * (cam.density ?? 1);
    if (!this.points || Math.abs(step - this.step) / this.step > 0.18) {
      this.step = step;
      const b = new Builder(step, this.matIndex);
      this.scene.build(b, this.state);
      this.points = b.finish(this.mats);
    }
    this._resetAtlas();
    if (!this.running) this.frame(performance.now(), true);
  }

  _resetAtlas() {
    this.atlasCols = 48;
    this.atlasSlots = new Map();
    this.atlasNext = 0;
    this.atlas.width = this.atlasCols * this.gw;
    this.atlas.height = 40 * this.gh;
    this.actx.font = `${this.fontPx * this.dpr}px ${MONO}`;
    this.actx.textAlign = 'center';
    this.actx.textBaseline = 'middle';
  }

  _growAtlas() {
    const old = document.createElement('canvas');
    old.width = this.atlas.width; old.height = this.atlas.height;
    old.getContext('2d').drawImage(this.atlas, 0, 0);
    this.atlas.height *= 2;
    this.actx.drawImage(old, 0, 0);
    this.actx.font = `${this.fontPx * this.dpr}px ${MONO}`;
    this.actx.textAlign = 'center';
    this.actx.textBaseline = 'middle';
  }

  _glyph(m, ci, lv, ub) {
    const key = ((m * 16 + ci) * LEVELS + lv) * UBINS + ub;
    let slot = this.atlasSlots.get(key);
    if (slot !== undefined) return slot;
    slot = this.atlasNext++;
    const row = Math.floor(slot / this.atlasCols);
    if ((row + 1) * this.gh > this.atlas.height) this._growAtlas();
    const mat = this.mats[m];
    let c = mat.color;
    if (mat.gradient) {
      const t = ub / (UBINS - 1), g = mat.gradient;
      const k = t * (g.length - 1), i0 = Math.min(g.length - 2, Math.floor(k)), f = k - i0;
      c = [0, 1, 2].map((j) => g[i0][j] + (g[i0 + 1][j] - g[i0][j]) * f);
    }
    const L = (lv / (LEVELS - 1)) * LMAX;
    const k = Math.min(L, 1), hot = Math.max(0, (L - 1) / (LMAX - 1)) * 0.75;
    const col = c.map((v) => Math.round(v * (0.16 + 0.84 * k) * (1 - hot) + 255 * hot));
    const sx = (slot % this.atlasCols) * this.gw, sy = row * this.gh;
    this.actx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    this.actx.fillText(mat.ramp[ci], sx + this.gw / 2, sy + this.gh / 2 + this.dpr * 0.5);
    this.atlasSlots.set(key, slot);
    return slot;
  }

  /* — dynamic points: scenes call these from update() — */
  emit(x, y, z, mat, shade = 1, u = 0, soft = false) {
    const d = this.dyn;
    d.x.push(x); d.y.push(y); d.z.push(z);
    d.m.push(typeof mat === 'number' ? mat : this.matIndex[mat]);
    d.s.push(shade); d.u.push(u); d.soft.push(soft);
  }
  mat(name) { return this.matIndex[name]; }

  start() {
    if (this.running || !this.visible || document.hidden || !this.scene) return;
    this.running = true;
    this._last = performance.now();
    const loop = (now) => {
      if (!this.visible || document.hidden) { this.running = false; return; }
      this.frame(now);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  frame(now, still = false) {
    if (!this.points) return; // container not measurable yet (e.g. hidden)
    const dt = still ? 0 : Math.max(0, Math.min(0.05, (now - (this._last || now)) / 1000));
    this._last = now;
    const cam = this.scene.camera;
    const t = (this.time += this.reduced ? 0 : dt);

    // motion: inertia + idle auto-spin + cursor parallax
    if (!this.dragging) {
      this.yawVel *= Math.pow(0.04, dt);
      const idle = now - this.lastInteract > 1800;
      this.spinK += ((idle ? 1 : 0) - this.spinK) * Math.min(1, dt * 0.8);
      const spin = this.reduced ? 0 : (cam.spin ?? 0.12) * this.spinK;
      this.yaw += (this.yawVel + spin) * dt;
    }
    this.reveal = Math.min(1, this.reveal + (this.reduced ? 1 : dt / 1.1));

    const yaw = this.yaw;
    const pmin = cam.pitchMin ?? -0.05, pmax = cam.pitchMax ?? 0.75;
    const pitch = clamp((cam.pitch ?? 0.2) + this.pitchDrag, pmin, pmax);

    // scene animation
    const d = this.dyn;
    d.x.length = d.y.length = d.z.length = d.m.length = d.s.length = d.u.length = d.soft.length = 0;
    this.scene.update?.(t, dt, this.state, this);

    const t0 = performance.now();
    this.render(yaw, pitch, t);
    this._ms = (this._ms ?? 0) * 0.9 + (performance.now() - t0) * 0.1;
  }

  render(yaw, pitch, t) {
    const { cols, rows, zb, cp, kx, ky, points: P, mats } = this;
    const cam = this.scene.camera;
    const dist = cam.dist, [tx, ty, tz] = cam.target;
    const cy0 = Math.cos(yaw), sy0 = Math.sin(yaw), cp0 = Math.cos(pitch), sp0 = Math.sin(pitch);
    const hc = cols / 2, hr = rows / 2 + (cam.shiftRows ?? 0) * rows;
    zb.fill(1e9); cp.fill(-1);

    const N = P.N, D = this.dyn, DN = D.x.length;
    const project = (x, y, z, id) => {
      x -= tx; y -= ty; z -= tz;
      const x1 = x * cy0 + z * sy0, z1 = -x * sy0 + z * cy0;
      const y2 = y * cp0 + z1 * sp0, z2 = -y * sp0 + z1 * cp0;
      const dd = z2 + dist;
      if (dd < 0.15) return;
      const inv = dist / dd;
      const c = (hc + x1 * inv * kx) | 0, r = (hr - y2 * inv * ky) | 0;
      if (c < 0 || r < 0 || c >= cols || r >= rows) return;
      const k = r * cols + c;
      if (dd < zb[k]) { zb[k] = dd; cp[k] = id; }
    };
    const px = P.x, py = P.y, pz = P.z;
    for (let i = 0; i < N; i++) project(px[i], py[i], pz[i], i);
    for (let j = 0; j < DN; j++) if (!D.soft[j]) project(D.x[j], D.y[j], D.z[j], N + j);
    // soft points only fill empty cells
    for (let j = 0; j < DN; j++) {
      if (!D.soft[j]) continue;
      let x = D.x[j] - tx, y = D.y[j] - ty, z = D.z[j] - tz;
      const x1 = x * cy0 + z * sy0, z1 = -x * sy0 + z * cy0;
      const y2 = y * cp0 + z1 * sp0, z2 = -y * sp0 + z1 * cp0;
      const dd = z2 + dist; if (dd < 0.15) continue;
      const inv = dist / dd;
      const c = (hc + x1 * inv * kx) | 0, r = (hr - y2 * inv * ky) | 0;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const k = r * cols + c;
      if (cp[k] === -1 || (cp[k] >= N && D.soft[cp[k] - N] && dd < zb[k])) { zb[k] = dd; cp[k] = N + j; }
    }

    // resolve + draw
    const ctx = this.ctx, atlas = this.atlas, gw = this.gw, gh = this.gh, AC = this.atlasCols;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const gimg = this.glowImg.data; gimg.fill(0);
    const R = cam.radius ?? 1.5, dNear = dist - R, dFar = dist + R;
    const fogAmt = cam.fog ?? 0.6, gain = this.groupGain;
    const reveal = this.reveal;
    const pm = P.m, ps = P.s, pu = P.u, pg = P.g;

    for (let k = 0, n = cols * rows; k < n; k++) {
      const id = cp[k];
      if (id < 0) continue;
      if (reveal < 1 && hash2(k % cols, (k / cols) | 0) > reveal * 1.15 - 0.1) continue;
      let m, s, u, x, z;
      if (id < N) { m = pm[id]; s = ps[id] * gain[pg[id]]; u = pu[id]; x = px[id]; z = pz[id]; }
      else { const j = id - N; m = D.m[j]; s = D.s[j]; u = D.u[j]; x = D.x[j]; z = D.z[j]; }
      const mat = mats[m];
      if (mat.wave) {
        const w = mat.wave;
        const ph = 0.5 + 0.5 * Math.sin(x * w[0] + z * w[1] + t * w[2]) * Math.cos(z * w[0] * 0.7 - t * w[2] * 0.6);
        s *= 0.25 + 0.95 * ph * ph;
      }
      if (mat.blink) s *= 0.55 + 0.45 * Math.sin(t * mat.blink);
      const fog = 1 - fogAmt * mat.fog * clamp((zb[k] - dNear) / (dFar - dNear), 0, 1);
      const L = s * fog;
      const ramp = mat.ramp;
      let ci;
      if (mat.dir && id < N) {
        const ax = P.tx[id], ay = P.ty[id], az = P.tz[id];
        const sx = ax * cy0 + az * sy0, z1 = -ax * sy0 + az * cy0, sy = ay * cp0 + z1 * sp0;
        let ang = Math.atan2(sy, sx); if (ang < 0) ang += Math.PI;
        ci = DIRBIN[Math.floor((ang / Math.PI) * 8) & 7];
      } else ci = clamp(Math.round(Math.min(s, 1) * (ramp.length - 1)), 0, ramp.length - 1);
      const lv = clamp(Math.round((L / LMAX) * (LEVELS - 1)), 0, LEVELS - 1);
      if (lv === 0) continue;
      const ub = mat.gradient ? clamp(Math.round(u * (UBINS - 1)), 0, UBINS - 1) : 0;
      const slot = this._glyph(m, ci, lv, ub);
      const col = k % cols, row = (k / cols) | 0;
      ctx.drawImage(atlas, (slot % AC) * gw, ((slot / AC) | 0) * gh, gw, gh, col * gw, row * gh, gw, gh);
      if (mat.glow) {
        const c = mat.color, gk = mat.glow * Math.min(L, 1.5), o = k * 4;
        gimg[o] = Math.min(255, c[0] * gk); gimg[o + 1] = Math.min(255, c[1] * gk); gimg[o + 2] = Math.min(255, c[2] * gk); gimg[o + 3] = 255;
      }
    }
    this.gctx.putImageData(this.glowImg, 0, 0);
  }

  _bind() {
    const el = this.el;
    let lastX = 0, lastY = 0, lastT = 0, pid = null, startX = 0, startY = 0, axis = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      pid = e.pointerId; lastX = startX = e.clientX; lastY = startY = e.clientY; lastT = performance.now();
      axis = e.pointerType === 'mouse' ? 'x' : null;
      this.dragging = e.pointerType === 'mouse';
      if (this.dragging) { el.setPointerCapture(pid); el.classList.add('is-dragging'); }
      this.yawVel = 0; this.lastInteract = lastT;
    });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      if (e.pointerId !== pid) return;
      // touch: decide whether this is a horizontal rotate or a vertical page scroll
      if (!axis) {
        const dx = Math.abs(e.clientX - startX), dy = Math.abs(e.clientY - startY);
        if (dx + dy < 6) return;
        axis = dx > dy ? 'x' : 'y';
        if (axis === 'x') { this.dragging = true; el.setPointerCapture(pid); el.classList.add('is-dragging'); }
      }
      if (!this.dragging) return;
      const now = performance.now(), dx = e.clientX - lastX, dy = e.clientY - lastY;
      const k = 3.2 / Math.max(320, r.width);
      this.yaw -= dx * k; // drag left → scene turns left
      this.yawVel = this.yawVel * 0.6 + ((-dx * k) / Math.max(1, now - lastT)) * 1000 * 0.4;
      this.pitchDrag = clamp(this.pitchDrag + dy * k * 0.5, -0.4, 0.5);
      lastX = e.clientX; lastY = e.clientY; lastT = now; this.lastInteract = now;
    });
    const end = (e) => {
      if (e.pointerId !== pid) return;
      pid = null; this.dragging = false; el.classList.remove('is-dragging');
      if (performance.now() - lastT > 80) this.yawVel *= 0.2;
      this.lastInteract = performance.now();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => {
      const kick = { ArrowLeft: 1.6, ArrowRight: -1.6 }[e.key];
      if (kick) { this.yawVel += kick; this.lastInteract = performance.now(); e.preventDefault(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        this.pitchDrag = clamp(this.pitchDrag + (e.key === 'ArrowUp' ? -0.06 : 0.06), -0.4, 0.5);
        this.lastInteract = performance.now(); e.preventDefault();
      }
    });
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    this._ro.disconnect(); this._io.disconnect();
    this.canvas.remove(); this.glowCanvas.remove();
  }
}
