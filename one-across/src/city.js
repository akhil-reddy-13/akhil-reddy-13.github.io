import * as T from '../vendor/three.module.min.js';
import { W, H } from './grid.js';
import { ENTRIES, CELLS, AT, META, T_FULL, T_FLAT, T_SOLVED, BEAT, INTRO, clamp, smooth, back, rnd } from './timeline.js';
import { PROPS, tree, lamp, lampMat, car, airplane, sign } from './props.js';
const RX = W / 2 + .95, RZ = H / 2 + .95, C = s => new T.Color(s);
export class City {
  constructor(canvas, hero = false, dark = false) {
    this.dark = dark;  // dark: black sky, for the intro of the (black) personal site
    this.hero = hero;  // hero: always night, transparent sky, for sitting on a dark page
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: hero, preserveDrawingBuffer: false });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
    this.scene = new T.Scene(); this.sky = C('#9cc7d8'); if (!hero) this.scene.background = this.sky; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 120);
    this.hemi = new T.HemisphereLight('#ffffff', '#8a93a8', 1.7); this.sun = new T.DirectionalLight('#fff3dc', 2.4);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); this.sun.shadow.normalBias = .03;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.night = { value: 0 }; this.clock = { value: 0 }; this.ground(); this.buildings(); this.decor(); this.confetti(); this.beamsInit();
    this.ray = new T.Raycaster(); this.highlight = null;
  }
  mesh(g, c, x, y, z, parent = this.scene) { const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: c, roughness: .95 })); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; }
  ground() {
    this.mesh(new T.BoxGeometry(W + 3.6, .5, H + 3.6), '#e9edf0', 0, -.31, 0);
    this.mesh(new T.BoxGeometry(W + 2.7, .04, H + 2.7), '#4a5060', 0, -.06, 0);
    this.mesh(new T.BoxGeometry(W + 1.1, .06, H + 1.1), '#e9edf0', 0, -.05, 0);
    this.mesh(new T.BoxGeometry(W + .1, .06, H + .1), '#1d212b', 0, -.03, 0);
    const n = [], g = new T.PlaneGeometry(.3, .05); g.rotateX(-Math.PI / 2);
    for (let x = -RX; x <= RX; x += .7) n.push([x, -RZ, 0], [x, RZ, 0]); for (let z = -RZ; z <= RZ; z += .7) n.push([-RX, z, 1], [RX, z, 1]);
    const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#d7dbe2' }), n.length), o = new T.Object3D(); n.forEach(([x, z, q], i) => { o.position.set(x, -.03, z); o.rotation.y = q * Math.PI / 2; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); this.scene.add(m);
  }
  tile(c, on) { const k = document.createElement('canvas'); k.width = k.height = 160; const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 160); x.fillStyle = '#14161c'; if (c.num) { x.font = '600 40px "Barlow Condensed", sans-serif'; x.textBaseline = 'top'; x.fillText(c.num, 9, 8); } if (on) { x.font = '700 122px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(c.ch, 84, 142); } const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  buildings() {
    const g = new T.BoxGeometry(.94, 1, .94); g.translate(0, .5, 0); const style = new Float32Array(CELLS.length), meta = new Float32Array(CELLS.length).fill(1e6);
    const m = new T.MeshStandardMaterial({ roughness: .8 });
    m.onBeforeCompile = s => { s.uniforms.uNight = this.night; s.uniforms.uNow = this.clock;
      s.vertexShader = 'attribute float aStyle, aMeta; varying vec3 vW, vNo; varying float vSt, vSd, vMe;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vW = (instanceMatrix * vec4(transformed,1.)).xyz; vNo = normal; vSt = aStyle; vMe = aMeta; vSd = instanceMatrix[3].x*7.3 + instanceMatrix[3].z*3.1; vW.xz -= instanceMatrix[3].xz;`);
      s.fragmentShader = `uniform float uNight, uNow; varying vec3 vW, vNo; varying float vSt, vSd, vMe;
        float bx(vec2 p, vec2 h){ vec2 d = h-abs(p); vec2 w = fwidth(p); vec2 a = smoothstep(-w,w,d); return a.x*a.y; }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float win = 0., lit = 0.; if (abs(vNo.y) < .5) { float u = (abs(vNo.x) > .5 ? vW.z : vW.x) / .94 + .5; vec2 n = vec2(4.,.24), h = vec2(.3,.3);
          if (vSt > .5) { n = vec2(1.,.26); h = vec2(.44,.24); } if (vSt > 1.5) { n = vec2(5.,.62); h = vec2(.24,.43); } if (vSt > 2.5) { n = vec2(3.,.42); h = vec2(.28,.32); } if (vSt > 3.5) { n = vec2(5.,.2); h = vec2(.24,.26); }
          vec2 q = vec2(u*n.x, vW.y/n.y), id = floor(q), f = fract(q)-.5; win = bx(f,h); if (vSt > 2.5 && vSt < 3.5) { vec2 a = vec2(f.x, max(0.,f.y-.05)*.9); win *= 1.-smoothstep(.27,.3,length(a)); }
          lit = step(.38, fract(sin(dot(id+vSd+abs(vNo.x)*5., vec2(12.99,78.23)))*43758.5)); win *= step(.04, vW.y); }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.25+vec3(.05,.09,.14), win*.85);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n float me = step(vMe, uNow); totalEmissiveRadiance += mix(vec3(1.,.74,.36)*lit, vec3(.86,.9,1.), me)*win*uNight*1.1 + vec3(.01,.03,.12)*me*uNight;`); };
    const b = this.b = new T.InstancedMesh(g, m, CELLS.length); b.castShadow = b.receiveShadow = true; b.frustumCulled = false; b.boundingSphere = new T.Sphere(new T.Vector3(), 30);
    const pg = new T.PlaneGeometry(.94, .94); pg.rotateX(-Math.PI / 2);
    CELLS.forEach((c, i) => { const e = c.uses[0].e; style[i] = e.style; b.setColorAt(i, C(e.color).offsetHSL(0, 0, (rnd(i) - .5) * .07));
      c.h = c.uses.map((u, k) => k ? .7 + rnd(i + 50) * .4 : .55 + rnd(i * 3 + 1) * 1.15 + (u.e.tall || 0)); if (c.uses[1]?.e.tall) c.h[1] += c.uses[1].e.tall;
      const mu = c.uses.find(u => u.e === META); if (mu) { meta[i] = c.mt = mu.t; c.base = C(c.uses[0].e.color);
        // META tops out just above the K in AKHIL
        const K = CELLS[1].h[0] + CELLS[1].h[1], k = c.uses.indexOf(mu); c.h[k] = K + [.05, .45, .15, .35][c.x - META.x] - (k ? c.h[0] : 0); }
      c.blank = this.tile(c, false); c.full = this.tile(c, true); c.roof = new T.Mesh(pg, new T.MeshStandardMaterial({ map: c.blank, roughness: 1, emissive: '#fff', emissiveMap: c.blank, emissiveIntensity: 0 })); c.roof.receiveShadow = true; this.scene.add(c.roof); });
    g.setAttribute('aMeta', new T.InstancedBufferAttribute(meta, 1)); g.setAttribute('aStyle', new T.InstancedBufferAttribute(style, 1)); this.scene.add(b);
  }
  decor() {
    this.items = []; const free = new Map();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!AT.has(x + ',' + y)) free.set(x + ',' + y, { x, y });
    const put = (g, x, y, t) => { g.position.set(x - W / 2 + .5, 0, y - H / 2 + .5); this.scene.add(g); this.items.push({ g, t }); return g; };
    const near = e => { let best, bs = -1e9; for (const f of free.values()) { let d = 99; for (let k = 0; k < e.w.length; k++) d = Math.min(d, Math.hypot(f.x - e.x - (e.d ? 0 : k), f.y - e.y - (e.d ? k : 0))); let o = 0; for (const [a, b] of [[1, 0], [0, 1], [1, 1]]) if (AT.has((f.x + a) + ',' + (f.y + b))) o++; const s = -d * 3 - o * .8 + (f.x + f.y) * .03; if (s > bs) { bs = s; best = f; } } free.delete(best.x + ',' + best.y); return best; };
    for (const e of ENTRIES) { const f = near(e), g = put(PROPS[e.prop](), f.x, f.y, e.t0 + .6); g.rotation.y = .35; e.g = g; }
    for (const e of ENTRIES) if (e.sign) { const s = sign(e.sign, e.signColor || e.color), k = e.w.length >> 1, c = AT.get((e.x + (e.d ? 0 : k)) + ',' + (e.y + (e.d ? k : 0))); s.position.set(c.X, 0, c.Z); s.rotation.y = .55; this.scene.add(s); this.items.push({ g: s, t: e.t0 + .9 + (e.w === 'META' ? 1 : 0), roof: c, out: e.t0 + 5.5, keep: e.w === 'META' }); }
    let i = 0; for (const f of free.values()) { i++; const t = INTRO + rnd(i * 9) * 26; const g = rnd(i) > .22 ? tree(rnd(i + 4)) : lamp(); put(g, f.x + (rnd(i + 1) - .5) * .4, f.y + (rnd(i + 2) - .5) * .4, t); if (rnd(i + 7) > .4) put(rnd(i + 8) > .3 ? tree(rnd(i + 6)) : lamp(), f.x + .28, f.y - .25, t + .4); }
    this.cars = Array.from({ length: 16 }, (_, k) => { const g = car(['#c4473d', '#f2b632', '#fff', '#2f6fb5', '#5b9a57'][k % 5]); this.scene.add(g); return { g, t: INTRO + k * 1.6, o: rnd(k + 30), d: k % 2 ? 1 : -1, v: 2.2 + (k % 2) * .4 }; });
    this.plane = airplane(); this.scene.add(this.plane);
  }
  beamsInit() {
    const g = new T.CylinderGeometry(1.2, .06, 26, 24, 1, true); g.translate(0, 13, 0);
    this.beams = [0, 1].map(k => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#a9c4ff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.position.set(META.x - W / 2 + .3 + k * 3.4, 0, META.y - H / 2 - .8); this.scene.add(m); return m; });
  }
  confetti() { const n = this.cn = 260; this.conf = new T.InstancedMesh(new T.BoxGeometry(.09, .09, .02), new T.MeshBasicMaterial(), n); this.conf.frustumCulled = false; const p = ['#f2b632', '#2b62e3', '#c4473d', '#5b9a57', '#fff']; for (let i = 0; i < n; i++) this.conf.setColorAt(i, C(p[i % 5])); this.scene.add(this.conf); }
  // Everything is a pure function of story time t, so the film can be scrubbed.
  update(t, view, live = t) {
    const o = this.o ??= new T.Object3D(), fl = view.flat, up = 1 - fl; let act = this.highlight;
    if (!act && t < T_FULL) act = ENTRIES.findLast(e => t >= e.t0 - .05);
    const lv = view.explore ? live : t, cyc = view.explore ? 24 : 8; let nt = t < INTRO && !view.explore ? 0 : smooth(.1, .75, Math.sin((lv - INTRO) / cyc * 2 * Math.PI - Math.PI)); if (!view.explore) nt = Math.max(nt, smooth(ENTRIES.at(-1).t0 - 1.6, ENTRIES.at(-1).t0 - .8, t)); nt = this.hero ? 1 : nt * up; this.night.value = nt; this.clock.value = t;
    const sx = view.explore ? .5 : Math.cos((lv - INTRO) / cyc * 2 * Math.PI) * .8;
    this.sun.position.set((sx * up - .35 * fl) * 16, 18, 9); this.sun.intensity = 2.3 * (1 - nt * .8); this.sun.color.set('#fff3dc').lerp(C('#8fa6ff'), nt); this.hemi.intensity = 1.7 - nt * 1.05; this.hemi.color.set('#fff').lerp(C('#8c9cf0'), nt);
    this.dark ? this.sky.set('#0a0a0a') : this.sky.set('#9cc7d8').lerp(C('#1b2445'), nt); lampMat.emissiveIntensity = nt * 2;
    for (const c of CELLS) { let h = 0; c.uses.forEach((u, k) => { h += c.h[k] * back((t - u.t) / .55); }); h = Math.max(.02, h * up + .12 * fl * (h > 0 ? 1 : 0)); c.now = h;
      o.position.set(c.X, 0, c.Z); o.scale.set(1, h, 1); o.updateMatrix(); this.b.setMatrixAt(c.id, o.matrix); c.roof.position.set(c.X, h + .006, c.Z);
      if (c.mt !== undefined && c.was !== t >= c.mt) { c.was = t >= c.mt; this.b.setColorAt(c.id, c.was ? C(META.color) : c.base); this.b.instanceColor.needsUpdate = true; }
      const mp = t >= c.uses[0].t ? c.full : c.blank, m = c.roof.material; if (m.map !== mp) m.map = m.emissiveMap = mp; m.emissiveIntensity = nt * .5 + fl * .12;
      const hot = act && c.uses.some(u => u.e === act), hero = t > T_SOLVED && !this.highlight && ENTRIES[0] === c.uses.find(u => u.e === ENTRIES[0])?.e; m.color.set(hot || hero ? '#ffd95e' : '#fff'); m.emissive.set(hot || hero ? '#ffc21a' : '#fff'); if (hot) m.emissiveIntensity = nt * .85; }
    this.b.instanceMatrix.needsUpdate = true;
    for (const p of this.items) { let s = back((t - p.t) / .5) * smooth(1, .5, fl); if (p.out && !p.keep) s *= view.explore ? 1 : 1 - smooth(p.out, p.out + .4, t); p.g.visible = s > .01; if (p.g.visible) p.g.scale.setScalar(s); if (p.roof) p.g.position.y = p.roof.now; }
    for (const e of ENTRIES) { const u = e.g.userData; if (u.arm) u.arm.rotation.y = Math.sin(lv * .7) * .35 + .15; if (u.ball) { const f = lv * 1.25 % 2, k = f < 1 ? f : 2 - f, a = f % 1; u.ball.position.set(-.3 + .6 * k, .14 + Math.sin(a * Math.PI) * .3, Math.sin(lv * 1.9) * .1); u.players.forEach((p, i) => { p.position.z = u.ball.position.z; p.rotation.y = Math.max(0, 1 - Math.abs(k - i) * 5) * .9; }); }
      u.cones?.forEach(m => m.scale.setScalar(1 + .16 * Math.max(0, 1 - (lv % BEAT) * 5))); u.steam?.forEach((b, i) => { const f = (lv * .6 + i / 3) % 1; b.position.set(Math.sin(f * 5 + i) * .06, .68 + f * .6, 0); b.scale.setScalar(.5 + f); b.material.opacity = (1 - f) * .7; }); }
    const P = 4 * (RX + RZ);
    for (const c of this.cars) { const s = back((t - c.t) / .4) * up; c.g.visible = s > .01; if (!c.g.visible) continue; c.g.scale.setScalar(s); let d = (((c.o * P + c.d * c.v * lv) % P) + P) % P, x, z, a; const k = c.d * .17, X = RX + k, Z = RZ + k;
      if (d < 2 * RX) { x = -X + d / RX * X; z = -Z; a = 0; } else if ((d -= 2 * RX) < 2 * RZ) { x = X; z = -Z + d / RZ * Z; a = -Math.PI / 2; } else if ((d -= 2 * RZ) < 2 * RX) { x = X - d / RX * X; z = Z; a = Math.PI; } else { d -= 2 * RX; x = -X; z = Z - d / RZ * Z; a = Math.PI / 2; }
      c.g.position.set(x, -.03, z); c.g.rotation.y = a + (c.d < 0 ? Math.PI : 0); }
    const pf = (t - 6.2) / 3.4; this.plane.visible = pf > 0 && pf < 1; this.plane.position.set(11 - pf * 22, 3.6 + Math.sin(pf * 3) * .4, 5 - pf * 6); this.plane.rotation.y = Math.PI - .27;
    const cf = t - (T_FULL - 3.4); this.conf.visible = cf > 0 && cf < 4 && !view.explore;
    if (this.conf.visible) { const m = ENTRIES.at(-1); for (let i = 0; i < this.cn; i++) { const q = cf - (i % 3) * .5, a = rnd(i) * 6.28, v = 1 + rnd(i + 300) * 2.4; o.position.set(m.x + 1.5 - W / 2 + .5 + Math.cos(a) * v * q, 3 + (5 + rnd(i + 600) * 3) * q - 3.6 * q * q, m.y - H / 2 + .5 + Math.sin(a) * v * q); o.rotation.set(q * 6 + i, q * 5, i); o.scale.setScalar(q > 0 && o.position.y > 0 ? 1 : 0); o.updateMatrix(); this.conf.setMatrixAt(i, o.matrix); } o.rotation.set(0, 0, 0); this.conf.instanceMatrix.needsUpdate = true; }
    const bo = nt * up * (view.explore ? 1 : smooth(META.t0 + 1.8, META.t0 + 2.6, t)); this.beams.forEach((m, k) => { m.visible = bo > .01; m.material.opacity = .075 * bo; m.rotation.set(-.3, 0, (k ? -1 : 1) * (.12 + Math.sin(lv * .8 + k) * .22)); });
    const { az, el, x, z, size, ox = 0, oy = 0 } = view, A = innerWidth / innerHeight, cy = Math.cos(el), sy = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az), cam = this.cam;
    cam.position.set(x + sa * cy * 45, sy * 45 + .5, z + ca * cy * 45); cam.up.set(-sa * sy, cy, -ca * sy); cam.lookAt(x, .5, z);
    const hh = Math.max(size, size / A) / 2; Object.assign(cam, { left: -hh * A - ox * hh * A, right: hh * A - ox * hh * A, top: hh - oy * hh, bottom: -hh - oy * hh }); cam.updateProjectionMatrix();
    this.r.render(this.scene, cam);
  }
  resize() { this.r.setPixelRatio(Math.min(devicePixelRatio, this.hero ? 1.5 : 2)); this.r.setSize(innerWidth, innerHeight, false); }
  pick(px, py) { this.ray.setFromCamera({ x: px / innerWidth * 2 - 1, y: 1 - py / innerHeight * 2 }, this.cam); const h = this.ray.intersectObject(this.b)[0]; return h ? CELLS[h.instanceId] : null; }
}
