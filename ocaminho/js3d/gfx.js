/* ===================== O Caminho 3D — gráficos (estilo PS1/PS2) ===================== */
import * as THREE from './vendor/three.module.min.js';
export { THREE };
export const S = 2; // metros por ladrilho
const SHC = new Map();
export function shade(h, a) {
  const k = h + a; let r = SHC.get(k); if (r) return r;
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  const n = parseInt(h.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a)));
  r = '#' + ((1 << 24) | (f(n >> 16) << 16) | (f(n >> 8 & 255) << 8) | f(n & 255)).toString(16).slice(1); SHC.set(k, r); return r;
}
const VW = W + 1, VH = H + 1;
export const HGT = new Float32Array(VW * VH);
const col = new THREE.Color();
const jit = (c, a, s) => { col.set(c); const k = 1 + (hsh(s, 7, 3) - .5) * a; col.r *= k; col.g *= k; col.b *= k; return col.clone(); };

/* ---------------- relevo ---------------- */
const BASEH = { [DEEP]: -2.8, [SHAL]: -1.1, [SAND]: .25, [GRASS]: .7, [STEP]: 1, [DES]: .8, [ROCK]: 2.4, [MNT]: 4.6, [ROAD]: .55, [PAVE]: .6, [FIELD]: .65, [VINE]: .8, [MARSH]: .15, [SNOW]: 7, [WALL]: .6, [DIRT]: .55 };
const AMP = { [GRASS]: 1, [STEP]: 1.3, [DES]: 1.1, [ROCK]: 1.6, [MNT]: 2.2, [SNOW]: 2.2, [FIELD]: .4, [VINE]: .6, [SAND]: .25, [ROAD]: .3, [DIRT]: .3, [PAVE]: .08, [WALL]: .08, [MARSH]: .1 };
const HILLS = [['tabor', 7, 9], ['monte', 6, 4.5], ['oliveiras', 5, 4], ['golgota', 3, 1.6], ['cesareia', 6, 2], ['precipicio', 4, 6]];
export function buildHeights() {
  const tb = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = MAP[y * W + x]; let h = BASEH[t] ?? .6;
    if (!isWater(t)) h += (fbm(x / 14, y / 14, 31) - .45) * 2.4 * (AMP[t] ?? 1) + (t === MNT || t === SNOW ? fbm(x / 5, y / 5, 8) * 3.2 : 0);
    for (const [id, r, a] of HILLS) { const p = PLACES[id]; if (!p) continue; const d = Math.hypot(x - p.x, y - p.y); if (d < r * 1.6 && !isWater(t)) h += a * Math.max(0, 1 - d / (r * 1.6)) ** 1.5; }
    if (t === DES) h += Math.sin(x * .45 + fbm(x / 6, y / 6, 4) * 5) * .35;
    tb[y * W + x] = h;
  }
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    let s = 0, n = 0, wat = 0, land = 0;
    for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) { const x = i + dx, y = j + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; s += tb[y * W + x]; n++; if (isWater(MAP[y * W + x])) wat++; else land++; }
    let h = n ? s / n : 8; if (!wat && land) h = Math.max(h, .12); if (wat && !land) h = Math.min(h, -.5);
    HGT[j * VW + i] = h;
  }
  // suaviza um pouco mantendo a linha d'água
  const tmp = new Float32Array(HGT);
  for (let j = 1; j < VH - 1; j++) for (let i = 1; i < VW - 1; i++) {
    const k = j * VW + i; const a = (tmp[k] * 4 + tmp[k - 1] + tmp[k + 1] + tmp[k - VW] + tmp[k + VW]) / 8;
    HGT[k] = (tmp[k] > 0) === (a > 0) ? a : tmp[k];
  }
}
export function groundY(wx, wz) {
  const u = Math.max(0, Math.min(W - .001, wx / S)), v = Math.max(0, Math.min(H - .001, wz / S)), i = u | 0, j = v | 0, fu = u - i, fv = v - j;
  const a = HGT[j * VW + i], b = HGT[j * VW + i + 1], c = HGT[(j + 1) * VW + i], d = HGT[(j + 1) * VW + i + 1];
  return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
}
export const tileAt = (wx, wz) => at(Math.floor(wx / S), Math.floor(wz / S));

/* ---------------- texturas de detalhe (pixeladas) ---------------- */
function noiseTex(n, lo, hi, seed) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = (lo + (hi - lo) * (hsh(i % n, (i / n) | 0, seed) * .6 + vn((i % n) / 6, ((i / n) | 0) / 6, seed) * .4)) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- terreno ---------------- */
const TCOL = { [DEEP]: '#2f5d6a', [SHAL]: '#5a8a80', [SAND]: '#d9c38e', [GRASS]: '#7d9a4a', [STEP]: '#a3a05c', [DES]: '#cdb07a', [ROCK]: '#a39279', [MNT]: '#8f806c', [ROAD]: '#c2a274', [PAVE]: '#c9b994', [FIELD]: '#c9ae5a', [VINE]: '#6f8a3c', [MARSH]: '#5f7a48', [SNOW]: '#e8ecef', [WALL]: '#c9b994', [DIRT]: '#a88a62' };
export function buildTerrain(scene) {
  const pos = new Float32Array(VW * VH * 3), colr = new Float32Array(VW * VH * 3), uv = new Float32Array(VW * VH * 2);
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const k = j * VW + i; pos[k * 3] = i * S; pos[k * 3 + 1] = HGT[k]; pos[k * 3 + 2] = j * S; uv[k * 2] = i * S / 6; uv[k * 2 + 1] = j * S / 6;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) { const x = Math.min(W - 1, Math.max(0, i + dx)), y = Math.min(H - 1, Math.max(0, j + dy)); col.set(TCOL[MAP[y * W + x]] || '#888'); r += col.r; g += col.g; b += col.b; n++; }
    const v = .9 + vn(i / 5, j / 5, 77) * .2, hh = HGT[k];
    let sh = hh > 6 ? 1 + Math.min(.25, (hh - 6) * .03) : 1;
    colr[k * 3] = r / n * v * sh; colr[k * 3 + 1] = g / n * v * sh; colr[k * 3 + 2] = b / n * v * sh;
  }
  const idx = new Uint32Array(W * H * 6); let p = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * VW + i, b = a + 1, c = a + VW, d = c + 1; idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colr, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: noiseTex(64, .78, 1.08, 5) });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = false; scene.add(m);
  // água
  const wg = new THREE.PlaneGeometry(W * S + 400, H * S + 400, 60, 80); wg.rotateX(-Math.PI / 2); wg.translate(W * S / 2, -.25, H * S / 2);
  const wm = new THREE.MeshPhongMaterial({ color: 0x3f7f93, specular: 0x9fd6e0, shininess: 70, transparent: true, opacity: .82, map: noiseTex(32, .85, 1.1, 9) });
  wm.map.repeat.set(90, 120);
  const water = new THREE.Mesh(wg, wm); scene.add(water);
  return { terrain: m, water };
}

/* ---------------- fundidor de geometria (um só desenho por região) ---------------- */
const NI = new Map(); const ni = g => { let n = NI.get(g); if (!n) { n = g.index ? g.toNonIndexed() : g; NI.set(g, n); } return n; };
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
export class Merger {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, color = '#fff', rx = 0, rz = 0, shadeTop = 0) {
    const g = ni(geo), P = g.attributes.position, N = g.attributes.normal; col.set(color);
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); _n.getNormalMatrix(_m);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i).applyMatrix4(_m); b.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z);
      const k = shadeTop && b.y > .5 ? shadeTop : 1; this.c.push(col.r * k, col.g * k, col.b * k);
    }
  }
  build(mat) {
    if (!this.p.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
  }
}
export const G3 = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), boxc: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, .5, 0), cyl5: new THREE.CylinderGeometry(.7, 1, 1, 5, 1, true).translate(0, .5, 0),
  ico: new THREE.IcosahedronGeometry(1, 0), ico1: new THREE.IcosahedronGeometry(1, 1), dod: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 6).translate(0, .5, 0), sph: new THREE.SphereGeometry(1, 8, 6), hemi: new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new THREE.CylinderGeometry(1, 1, 1, 14), ring: new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, .5, 0),
};
export const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const smoothMat = new THREE.MeshLambertMaterial({ vertexColors: true });

/* ---------------- construções e vegetação ---------------- */
function tree(M, k, x, z, s) {
  const y = groundY(x, z) - .1, r = hsh(x, z, 3), ry = r * 6.28, sc = .85 + r * .35;
  const T = (h, w, c) => M.add(G3.cyl5, x, y, z, ry, w, h, w, c);
  if (k === 'olive') { T(1.5 * sc, .22, '#6a5038'); for (let i = 0; i < 4; i++) { const a = i * 1.9 + r * 5; M.add(G3.ico, x + Math.cos(a) * .7, y + 2 * sc + (i % 2) * .3, z + Math.sin(a) * .7, a, 1.1 * sc, .75 * sc, 1.1 * sc, jit('#7f9566', .2, s + i)); } }
  else if (k === 'tree' || k === 'syc' || k === 'fig' || k === 'tam') {
    const c = k === 'tree' ? '#5a8239' : k === 'syc' ? '#5a7a34' : k === 'fig' ? '#4f8a32' : '#869a7a', big = k === 'syc' ? 1.35 : k === 'tam' ? .85 : 1;
    T(2 * sc * big, .28 * big, k === 'fig' ? '#7a6048' : '#5a4230');
    M.add(G3.ico, x, y + 2.9 * sc * big, z, ry, 1.6 * sc * big, 1.25 * sc * big, 1.6 * sc * big, jit(c, .2, s));
    M.add(G3.ico, x + .6, y + 2.4 * sc * big, z + .3, ry + 1, 1 * sc * big, .9 * sc * big, 1 * sc * big, jit(c, .25, s + 1));
    M.add(G3.ico, x - .5, y + 3.3 * sc * big, z - .3, ry + 2, .9 * sc * big, .8 * sc * big, .9 * sc * big, jit(c, .25, s + 2));
  } else if (k === 'figdry') { T(2.2, .2, '#7a6550'); for (let i = 0; i < 4; i++) M.add(G3.cyl5, x, y + 1.8, z, i * 1.6, .06, 1.3, .06, '#7a6550', .7); }
  else if (k === 'cypress') { T(.6, .15, '#5a4230'); M.add(G3.cone, x, y + .4, z, ry, .7 * sc, 4.6 * sc, .7 * sc, jit('#3c5e30', .15, s)); }
  else if (k === 'palm') {
    const lean = (r - .5) * .3, h = 4.2 * sc; M.add(G3.cyl5, x, y, z, ry, .2, h, .2, '#8a6a46', lean, 0);
    const tx = x, ty = y + h, tz = z + Math.sin(lean) * h;
    for (let i = 0; i < 7; i++) M.add(G3.boxc, tx + Math.cos(i * .9) * .9, ty - .15, tz + Math.sin(i * .9) * .9, -i * .9, 2.1, .05, .42, i % 2 ? '#5f8f3a' : '#4f7d32', 0, -.35);
  } else if (k === 'bush' || k === 'dbush') { const c = k === 'bush' ? '#62803c' : '#9a8a54'; M.add(G3.ico, x, y + .35, z, ry, .8 * sc, .55 * sc, .8 * sc, jit(c, .2, s)); M.add(G3.ico, x + .4, y + .3, z + .2, ry, .5, .4, .5, jit(c, .25, s + 3)); }
  else if (k === 'rock') { M.add(G3.dod, x, y + .3, z, ry, .8 * sc, .55 * sc, .7 * sc, jit('#9a8d7a', .2, s)); }
}
const HCOL3 = HCOL;
function house(M, o) {
  const X = o.x * S, Z = o.y * S, w = o.w * S, d = o.h * S, cx = X + w / 2, cz = Z + d / 2;
  const y = Math.min(groundY(X, Z), groundY(X + w, Z), groundY(X, Z + d), groundY(X + w, Z + d)) - .25;
  const c = o.c || HCOL3[o.v || 0], wall = o.syn ? '#efe6d3' : c.wall, roof = o.syn ? '#e2d6bd' : c.roof, wh = o.syn ? 4.2 : 3;
  M.add(G3.box, cx, y, cz, 0, w, wh + .25, d, jit(wall, .08, o.x + o.y), 0, 0, 1.08);
  M.add(G3.box, cx, y + wh + .25, cz, 0, w + .2, .18, d + .2, roof);
  for (const [px, pz, sx, sz] of [[cx, Z - .05, w + .2, .14], [cx, Z + d + .05, w + .2, .14], [X - .05, cz, .14, d + .2], [X + w + .05, cz, .14, d + .2]]) M.add(G3.box, px, y + wh + .43, pz, 0, sx, .35, sz, shade(roof, -.08));
  if (o.two) { M.add(G3.box, cx - w * .1, y + wh + .43, cz - d * .1, 0, w * .6, 2.4, d * .55, jit(wall, .1, o.x)); M.add(G3.box, cx - w * .1, y + wh + 2.83, cz - d * .1, 0, w * .64, .16, d * .6, roof); }
  const dx = X + (Math.floor(o.w / 2) + (o.w % 2 ? .5 : 0)) * S;
  M.add(G3.box, dx, y + .2, Z + d + .02, 0, .95, 1.95, .1, '#4a3220');
  M.add(G3.box, dx, y + 2.1, Z + d + .04, 0, 1.2, .18, .12, shade(wall, -.25));
  if (o.w > 2) for (const wx of [X + 1, X + w - 1]) M.add(G3.box, wx, y + 1.5, Z + d + .02, 0, .5, .55, .08, '#2a1c12');
  if (o.syn) for (let i = X + .6; i < X + w; i += 1.6) M.add(G3.cyl, i, y, Z + d + .35, 0, .17, wh, .17, '#faf5ea');
  if (!o.syn && !o.two && o.w > 2 && hsh(o.x, o.y, 6) < .5) for (let i = 0; i < 5; i++) M.add(G3.box, X + w + .45, y + i * .6, Z + d - .4 - i * .5, 0, .9, .6, .5, shade(wall, -.1));
}
function big(M, o, dyn) {
  const X = o.x * S, Z = o.y * S, w = o.w * S, d = o.h * S, cx = X + w / 2, cz = Z + d / 2, y = groundY(cx, cz) - .3;
  if (o.k === 'temple') {
    M.add(G3.box, cx, y, cz - 3, 0, w + 6, 1.4, d + 8, '#e6dcc4');
    M.add(G3.box, cx, y + 1.4, cz - 4, 0, w * .7, 10, d * .8, '#f3ecda', 0, 0, 1.05);
    M.add(G3.box, cx, y + 11.4, cz - 4, 0, w * .72, .5, d * .82, '#d4b04e');
    for (let i = 0; i < 9; i++) M.add(G3.box, cx - w * .35 + i * w * .7 / 8, y + 11.9, cz - 4 + d * .4, 0, .35, .7, .35, '#d4b04e');
    M.add(G3.box, cx, y + 1.4, cz + d * .4 - 4 + 1.5, 0, w * .5, 7, 3, '#efe7d3');
    M.add(G3.box, cx, y + 1.4, cz + d * .4 - 4 + 3.05, 0, 3, 5.5, .1, '#c9a54a');
    for (let i = 0; i < 8; i++) M.add(G3.cyl, cx - w * .45 + i * w * .9 / 7, y + 1.4, cz + d / 2 + 1, 0, .4, 6, .4, '#fbf7ec');
    M.add(G3.box, cx, y + 7.4, cz + d / 2 + 1, 0, w + 1, .6, 1.4, '#e6dcc4');
  } else if (o.k === 'fort' || o.k === 'palace') {
    const wc = o.k === 'fort' ? '#b8a27e' : '#ddd0b0';
    M.add(G3.box, cx, y, cz, 0, w, 6, d, wc, 0, 0, 1.06);
    if (o.k === 'fort') for (const [tx, tz] of [[X, Z], [X + w, Z], [X, Z + d], [X + w, Z + d]]) { M.add(G3.box, tx, y, tz, 0, 2.6, 9, 2.6, shade(wc, -.06)); for (let i = 0; i < 4; i++) M.add(G3.box, tx - .9 + (i % 2) * 1.8, y + 9, tz - .9 + (i >> 1) * 1.8, 0, .6, .7, .6, wc); }
    else for (let i = X + 1; i < X + w; i += 2) M.add(G3.cyl, i, y, Z + d + .5, 0, .25, 5, .25, '#f6f0e4');
    M.add(G3.box, cx, y, Z + d + .02, 0, 2, 3, .15, '#3b2a1d');
  } else if (o.k === 'tomb' || o.k === 'tomb2' || o.k === 'stable') {
    M.add(G3.dod, cx, y + .6, cz - .6, hsh(o.x, o.y, 2) * 3, w * .62 + 1.2, 2.8, d * .7 + 1.6, jit('#9a8d79', .12, o.x));
    M.add(G3.box, cx, y + .3, Z + d + .55, 0, 1.4, 1.7, .3, '#1e1813');
    if (o.k === 'stable') { M.add(G3.box, cx, y + .3, Z + d + .3, 0, 2.6, 2.3, .3, '#2e241b'); M.add(G3.box, cx, y + .3, Z + d + 1.2, 0, 1.2, .5, .6, '#8a6a40'); }
    else dyn.push({ k: 'stone', o, x: cx, y, z: Z + d + .9 });
  }
}
function prop(M, o, dyn) {
  const x = (o.x + .5) * S, z = (o.y + .5) * S, y = groundY(x, z) - .05;
  switch (o.k) {
    case 'well': M.add(G3.ring, x, y, z, 0, .95, .85, .95, '#a89880'); M.add(G3.disc, x, y + .6, z, 0, .8, .05, .8, '#24343a'); M.add(G3.box, x - .9, y, z, 0, .14, 2.1, .14, '#6b4a2a'); M.add(G3.box, x + .9, y, z, 0, .14, 2.1, .14, '#6b4a2a'); M.add(G3.box, x, y + 2, z, 0, 2, .14, .14, '#6b4a2a'); break;
    case 'boat': { const ry = hsh(o.x, o.y, 5) * 6.28, wy = Math.max(y, -.35); M.add(G3.box, x, wy - .2, z, ry, 1.5, .55, 4.6, '#6b4a2c'); M.add(G3.box, x, wy + .3, z, ry, 1.3, .1, 4.2, '#4a3220'); M.add(G3.cyl, x, wy, z, 0, .07, 4.2, .07, '#5a3c22'); M.add(G3.box, x + Math.sin(ry) * .2, wy + 1.4, z + Math.cos(ry) * .2, ry, .05, 2.5, 1.6, '#e2d6b8'); break; }
    case 'booth': M.add(G3.box, x, y, z, 0, 1.8, .9, .9, '#7a5a3a'); for (const [a, b] of [[-.8, -.4], [.8, -.4], [-.8, .4], [.8, .4]]) M.add(G3.box, x + a, y, z + b, 0, .08, 2.1, .08, '#5a3a24'); M.add(G3.box, x, y + 2.1, z, 0, 2.1, .1, 1.2, hsh(o.x, o.y, 1) < .5 ? '#b8473a' : '#4a6a8a'); for (let i = 0; i < 4; i++) M.add(G3.ico, x - .6 + i * .4, y + 1, z, 0, .15, .12, .15, ['#e2bf52', '#a33', '#7a4', '#d8a050'][i]); break;
    case 'rack': M.add(G3.box, x - 1, y, z, 0, .1, 1.8, .1, '#6b4a2a'); M.add(G3.box, x + 1, y, z, 0, .1, 1.8, .1, '#6b4a2a'); M.add(G3.box, x, y + 1.75, z, 0, 2.1, .08, .08, '#6b4a2a'); M.add(G3.box, x, y + .5, z, 0, 1.9, 1.25, .04, '#a8a090'); break;
    case 'fire': for (let i = 0; i < 3; i++) M.add(G3.boxc, x, y + .08, z, i * 1.05, .9, .12, .14, '#4a3426'); dyn.push({ k: 'fire', x, y, z }); break;
  }
}
export function buildStatic(scene) {
  const R = 24, groups = new Map(), dyn = [];
  const getM = (tx, ty) => { const k = Math.floor(tx / R) + Math.floor(ty / R) * 100; let m = groups.get(k); if (!m) { m = new Merger(); groups.set(k, m); } return m; };
  for (const o of OBJS) {
    const M = getM(o.x, o.y);
    if (o.k === 'house') house(M, o);
    else if (['temple', 'fort', 'palace', 'tomb', 'tomb2', 'stable'].includes(o.k)) big(M, o, dyn);
    else if (['olive', 'tree', 'palm', 'syc', 'cypress', 'tam', 'bush', 'dbush', 'rock', 'fig', 'figdry'].includes(o.k)) tree(M, o.k, (o.x + .5) * S, (o.y + .5) * S, o.x * 7 + o.y);
    else prop(M, o, dyn);
  }
  // muralhas
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAP[y * W + x] === WALL) {
    const M = getM(x, y), cx = (x + .5) * S, cz = (y + .5) * S, gy = groundY(cx, cz) - .3;
    M.add(G3.box, cx, gy, cz, 0, S, 3.8, S, jit('#cbb892', .08, x * 3 + y), 0, 0, 1.06);
    if ((x + y) % 2) M.add(G3.box, cx, gy + 3.8, cz, 0, .8, .6, .8, '#cbb892');
  }
  const meshes = []; for (const M of groups.values()) { const m = M.build(flatMat); if (m) { scene.add(m); meshes.push(m); } }
  // pedras roladas e fogueiras (dinâmicas)
  const stones = [], fires = [];
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040 }), fireMat2 = new THREE.MeshBasicMaterial({ color: 0xffe080 });
  for (const d of dyn) {
    if (d.k === 'stone') { const m = new THREE.Mesh(G3.disc, new THREE.MeshLambertMaterial({ color: 0xa89b86, flatShading: true })); m.scale.set(1.05, .32, 1.05); m.rotation.x = Math.PI / 2; m.position.set(d.x, d.y + 1.05, d.z); scene.add(m); stones.push({ m, o: d.o, x0: d.x }); }
    else { const f = new THREE.Mesh(G3.cone, fireMat); f.position.set(d.x, d.y + .1, d.z); f.scale.set(.35, .8, .35); const f2 = new THREE.Mesh(G3.cone, fireMat2); f2.scale.set(.2, .5, .2); f2.position.set(d.x, d.y + .1, d.z); scene.add(f, f2); fires.push({ f, f2, x: d.x, y: d.y, z: d.z }); }
  }
  return { meshes, stones, fires };
}

/* ---------------- personagens low-poly ---------------- */
const BODY = new Map(), ARM = new Map();
const FOOT = (() => { const M = new Merger(); M.add(G3.box, 0, 0, .04, 0, .11, .08, .25, '#4a3426'); return M.build(flatMat).geometry; })();
function headwear(M, L, y0) {
  const hc = L.cover || L.veil;
  if (L.helm) { M.add(G3.hemi, 0, y0 + .02, 0, 0, .175, .17, .18, '#8a8a8a'); if (L.crest) M.add(G3.box, 0, y0 + .15, 0, 0, .05, .16, .3, '#b02a22'); return; }
  if (hc) {
    M.add(G3.hemi, 0, y0 - .01, -.005, 0, .172, .19, .175, hc);
    M.add(G3.box, 0, y0 - .42, -.12, 0, .34, .45, .08, hc);
    if (L.veil) { M.add(G3.box, -.15, y0 - .38, 0, 0, .05, .42, .2, hc); M.add(G3.box, .15, y0 - .38, 0, 0, .05, .42, .2, hc); M.add(G3.box, 0, y0 - .75, -.15, 0, .44, .5, .07, hc); }
    if (L.band) M.add(G3.ring, 0, y0 + .02, 0, 0, .175, .04, .178, L.band);
    else M.add(G3.ring, 0, y0 + .015, 0, 0, .174, .03, .177, shade(hc, -.2));
  }
}
function bodyGeo(L) {
  const key = JSON.stringify([L.robe, L.mantle, L.sash, L.cover, L.veil, L.band, L.skin, L.hair, L.beard, L.beardc, L.long, L.wild, L.hs, L.bs, L.f, L.helm, L.crest, L.bag, L.build, L.angel, L.spear, L.staff]);
  let g = BODY.get(key); if (g) return g;
  const M = new Merger(), robe = L.robe || '#8a6a4a', skin = L.skin || '#b98358', hair = L.hair || '#2a1d14', bw = L.build ? 1.15 : L.f ? .92 : 1;
  M.add(G3.cyl, 0, .05, 0, 0, .29 * bw, 1.0, .27 * bw, robe);
  M.add(G3.cyl5, 0, .05, 0, 0, .31 * bw, .55, .29 * bw, shade(robe, -.08));
  M.add(G3.cyl, 0, 1.03, 0, 0, .21 * bw, .45, .18 * bw, robe);
  if (L.sash) M.add(G3.cyl, 0, 1.02, 0, 0, .225 * bw, .1, .195 * bw, L.sash);
  if (L.mantle) { M.add(G3.box, 0, .55, -.2 * bw, 0, .5 * bw, .95, .07, L.mantle, -.06); M.add(G3.box, .05, 1.2, 0, 0, .46 * bw, .1, .4 * bw, L.mantle, 0, -.25); }
  M.add(G3.cyl, 0, 1.45, 0, 0, .065, .12, .065, skin);
  const hy = 1.67;
  M.add(G3.sph, 0, hy, 0, 0, .15, .165, .15, skin);
  M.add(G3.boxc, -.055, hy + .015, .138, 0, .035, .035, .02, '#1a1410'); M.add(G3.boxc, .055, hy + .015, .138, 0, .035, .035, .02, '#1a1410');
  M.add(G3.boxc, 0, hy - .02, .15, 0, .03, .05, .03, shade(skin, -.12));
  const hs = L.hs || (L.long ? 'longo' : 'curto');
  if (!L.helm && !(L.cover || L.veil)) {
    if (hs !== 'raspado') M.add(G3.hemi, 0, hy - .005, -.01, 0, .158 * (L.wild ? 1.12 : 1), .17 * (L.wild ? 1.1 : 1), .162, hair);
    if (hs === 'longo' || L.long || L.wild || L.f) M.add(G3.box, 0, hy - .33, -.09, 0, .3, .36, .1, hair);
    if (hs === 'cacheado') for (let i = 0; i < 5; i++) M.add(G3.ico, Math.cos(i * 1.25) * .14, hy + .06, Math.sin(i * 1.25) * .13 - .02, i, .06, .06, .06, hair);
    if (hs === 'preso') M.add(G3.sph, 0, hy + .02, -.16, 0, .07, .07, .07, hair);
  } else if (L.long || hs === 'longo') M.add(G3.box, 0, hy - .3, -.08, 0, .26, .3, .08, hair);
  if (L.beard) { const bc = L.beardc || hair, sm = L.bs === 'curta' ? .75 : 1; M.add(G3.sph, 0, hy - .09 * sm, .07, 0, .125 * sm + .01, .11 * sm, .09, bc); }
  headwear(M, L, hy);
  if (L.bag) M.add(G3.box, .25, .75, .05, 0, .14, .2, .1, '#6a4a2a');
  if (L.angel) { M.add(G3.box, -.32, 1.0, -.2, 0, .5, .9, .04, '#ffffff', 0, .4); M.add(G3.box, .32, 1.0, -.2, 0, .5, .9, .04, '#ffffff', 0, -.4); }
  g = M.build(flatMat).geometry; BODY.set(key, g); return g;
}
function armGeo(L, right) {
  const key = (L.robe || '') + (L.skin || '') + (L.mantle || '') + (right ? (L.staff ? 's' : L.spear ? 'p' : '') : '');
  let g = ARM.get(key); if (g) return g;
  const M = new Merger(), robe = L.robe || '#8a6a4a';
  M.add(G3.cyl, 0, -.52, 0, 0, .07, .54, .075, (L.mantle && !right) ? L.mantle : robe);
  M.add(G3.sph, 0, -.56, .02, 0, .055, .06, .055, L.skin || '#b98358');
  if (right && L.staff) M.add(G3.cyl, 0, -1.4, .05, 0, .025, 1.95, .025, '#6b4a2a');
  if (right && L.spear) { M.add(G3.cyl, 0, -1.5, .05, 0, .022, 2.6, .022, '#6b4a2a'); M.add(G3.cone, 0, 1.1, .05, 0, .05, .25, .05, '#bbb'); }
  g = M.build(flatMat).geometry; ARM.set(key, g); return g;
}
const shadowGeo = new THREE.CircleGeometry(.42, 10).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .28, depthWrite: false });
export function makeChar(L) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const body = new THREE.Mesh(bodyGeo(L), flatMat); g.add(body);
  const aL = new THREE.Group(), aR = new THREE.Group(); aL.position.set(-.25 * (L.build ? 1.12 : 1), 1.43, 0); aR.position.set(.25 * (L.build ? 1.12 : 1), 1.43, 0);
  aL.add(new THREE.Mesh(armGeo(L, false), flatMat)); aR.add(new THREE.Mesh(armGeo(L, true), flatMat)); g.add(aL, aR);
  const fL = new THREE.Mesh(FOOT, flatMat), fR = new THREE.Mesh(FOOT, flatMat); fL.position.x = -.1; fR.position.x = .1; g.add(fL, fR);
  const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.renderOrder = 1; root.add(sh);
  const sc = (L.kid ? .62 : L.small ? .82 : 1) * (L.kid ? 1 : L.h || 1);
  g.scale.setScalar(sc);
  return { root, g, aL, aR, fL, fR, sh, sc, ph: Math.random() * 6 };
}
// anima: v = velocidade (m/s), pose: '', 'talk', 'pray', 'lie', 'sit', 'arms', 'row', 'carry'
export function animChar(c, dt, v, pose, t) {
  c.ph += dt * (2 + v * 2.4);
  const sw = Math.min(1, v / 3) * .75, s = Math.sin(c.ph);
  c.g.rotation.set(0, 0, 0); c.g.position.y = 0;
  if (pose === 'lie') { c.g.rotation.x = -Math.PI / 2; c.g.position.y = .2; c.g.position.z = -.8; c.aL.rotation.set(0, 0, 0); c.aR.rotation.set(0, 0, 0); return; }
  c.g.position.z = 0;
  if (pose === 'sit') { c.g.position.y = -.45; c.aL.rotation.set(-.6, 0, .1); c.aR.rotation.set(-.6, 0, -.1); c.fL.position.z = c.fR.position.z = .35; return; }
  if (pose === 'pray') { c.g.position.y = -.35; c.aL.rotation.set(-1.25, 0, -.35); c.aR.rotation.set(-1.25, 0, .35); c.fL.position.z = c.fR.position.z = -.2; return; }
  if (pose === 'arms') { c.aL.rotation.set(0, 0, -1.45); c.aR.rotation.set(0, 0, 1.45); c.fL.position.z = c.fR.position.z = 0; return; }
  if (pose === 'carry') { c.aL.rotation.set(-2.6, 0, -.2); c.aR.rotation.set(-2.6, 0, .2); }
  else if (pose === 'row') { const r = Math.sin(t * 3); c.aL.rotation.set(-1 + r * .5, 0, 0); c.aR.rotation.set(-1 + r * .5, 0, 0); c.g.position.y = -.45; return; }
  else if (pose === 'talk' && v < .3) { c.aL.rotation.set(-.2, 0, -.1); c.aR.rotation.set(-.9 + Math.sin(t * 2.3) * .35, 0, .25 + Math.sin(t * 1.7) * .2); }
  else { c.aL.rotation.set(s * sw, 0, -.06); c.aR.rotation.set(-s * sw, 0, .06); }
  c.fL.position.z = -s * sw * .3; c.fR.position.z = s * sw * .3;
  c.g.position.y = Math.abs(Math.cos(c.ph)) * sw * .06 + (v < .3 ? Math.sin(t * 1.5 + c.ph) * .006 : 0);
}
export function nameSprite(text, color = '#f4ead5') {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '600 28px Alegreya, serif'; const w = Math.ceil(g.measureText(text).width) + 20;
  c.width = w; c.height = 40; g.font = '600 28px Alegreya, serif'; g.fillStyle = 'rgba(30,20,13,.6)'; g.beginPath(); g.roundRect(0, 2, w, 36, 10); g.fill(); g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 10, 21);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); s.scale.set(w / 40 * .32, .32, 1); s.renderOrder = 10; return s;
}
