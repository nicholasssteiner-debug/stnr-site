'use strict';
/* ===================== O Caminho — motor ===================== */
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const lightC = document.createElement('canvas'), lctx = lightC.getContext('2d');
let VW = 0, VH = 0, DPR = 1, Z = 3, SC = 3, FRAME = 0, NOW = 0;
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  Z = VW < 560 ? 2.3 : VW < 900 ? 2.6 : 3; SC = Z * DPR;
  lightC.width = Math.ceil(VW / 4); lightC.height = Math.ceil(VH / 4);
}
addEventListener('resize', resize); resize();

const shadeCache = new Map();
function shade(h, a) {
  const k = h + a; let r = shadeCache.get(k); if (r) return r;
  const n = parseInt(h.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a)));
  r = '#' + ((1 << 24) | (f(n >> 16) << 16) | (f(n >> 8 & 255) << 8) | f(n & 255)).toString(16).slice(1);
  shadeCache.set(k, r); return r;
}
const fmt = s => String(s).replace(/\{([^|{}]*)\|([^{}]*)\}/g, (m, a, b) => G.fem ? b : a).replace(/\{nome\}/g, G.name);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------------- terreno pintado ---------------- */
const TC = [
  ['#2a6f86'], ['#4aa7aa'], ['#e3cd9b'], ['#8aa553'], ['#b4a862'], ['#ddc085'],
  ['#a99a85'], ['#8c7563'], ['#d2b88d'], ['#cdbb98'], ['#d8bb5c'], ['#7f9a48'],
  ['#62904c'], ['#eef0f2'], ['#b39c76'], ['#c9ab80'],
];
const TRGB = TC.map(c => { const n = parseInt(c[0].slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
const NT = (() => { const a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = hsh(i & 255, i >> 8, 77); return a; })();
function nz(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v);
  const x0 = xi & 255, y0 = yi & 255, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255;
  const a = NT[y0 * 256 + x0], b = NT[y0 * 256 + x1], c = NT[y1 * 256 + x0], d = NT[y1 * 256 + x1];
  return a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V;
}
// tipo de terreno num ponto (px do mundo), com bordas onduladas; muralhas e calçamento ficam retos
function terrainAt(wx, wy) {
  const t0 = at(Math.floor(wx / 16), Math.floor(wy / 16));
  if (t0 === WALL || t0 === PAVE) return t0;
  const ox = (nz(wx * .045, wy * .045) - .5) * 14 + (nz(wx * .17 + 40, wy * .17) - .5) * 5;
  const oy = (nz(wx * .045 + 91, wy * .045 + 17) - .5) * 14 + (nz(wx * .17, wy * .17 + 40) - .5) * 5;
  const t = at(Math.floor((wx + ox) / 16), Math.floor((wy + oy) / 16));
  return (t === WALL || t === PAVE) ? t0 : t;
}
const CR = 2, chunks = new Map();
const VEG = (() => { const a = new Uint8Array(16); for (const t of [GRASS, STEP, MARSH, FIELD, VINE]) a[t] = 1; for (const t of [MNT, SNOW, WALL]) a[t] = 2; return a; })();
function* buildChunkG(cx, cy) {
  const S = CH * TS * CR, bx = cx * CH * TS, by = cy * CH * TS;
  const can = document.createElement('canvas'); can.width = can.height = S;
  const g = can.getContext('2d'), img = g.createImageData(S, S), d = img.data, P = 24, SP = S + 2 * P, T = new Uint8Array(SP * SP);
  for (let j = 0; j < SP; j++) { for (let i = 0; i < SP; i++) T[j * SP + i] = terrainAt(bx + (i - P + .5) / CR, by + (j - P + .5) / CR); if ((j & 31) === 31) yield; }
  const wat = t => t === DEEP || t === SHAL;
  for (let j = 0; j < S; j++) { if (j && (j & 31) === 0) yield; for (let i = 0; i < S; i++) {
    const k = (j + P) * SP + i + P, t = T[k], wx = bx + i / CR, wy = by + j / CR, c = TRGB[t];
    let r = c[0], gg = c[1], b = c[2];
    let m = 1 + (nz(wx * .028, wy * .028 + 300) - .5) * .16 + (nz(wx * .2 + 500, wy * .2) - .5) * .07;
    if (t === GRASS || t === STEP || t === MARSH) {
      const p = nz(wx * .07 + 700, wy * .07); m += (p - .5) * .16;
      const y = nz(wx * .02 + 33, wy * .02 + 61); if (y > .6) { const f = (y - .6) * .5; r += 40 * f; gg += 18 * f; }
    } else if (wat(t)) {
      m = 1 + (nz(wx * .05, wy * .05 + 900) - .5) * .09 + (nz(wx * .3, wy * .12 + 50) - .5) * .05;
      let near = 0; for (const s of [3, 6, 10]) { if (!wat(T[k + s]) || !wat(T[k - s]) || !wat(T[k + s * SP]) || !wat(T[k - s * SP])) { near = s; break; } }
      if (near === 3) { r = 236; gg = 244; b = 236; m = 1; } else if (near) { const f = near === 6 ? .45 : .22; r += (205 - r) * f; gg += (232 - gg) * f; b += (220 - b) * f; }
    } else if (t === MNT || t === ROCK || t === DES || t === SNOW) {
      const fq = t === DES ? .035 : .06, amp = t === DES ? .9 : t === ROCK ? .9 : .75;
      m += (nz((wx - 3) * fq + 11, wy * fq) - nz((wx + 3) * fq + 11, wy * fq) + nz(wx * fq + 11, (wy - 3) * fq) - nz(wx * fq + 11, (wy + 3) * fq)) * amp;
      if (t === MNT || t === SNOW) {
        m += (nz(wx * .25, wy * .06) - .5) * .08 + .06;
        const up = t, isM = q => q === MNT || q === SNOW; let face = 0;
        for (let s = 2; s <= 14; s += 4) if (!isM(T[k + s * SP])) { face = s; break; }
        if (face) { m = .74 + (nz(wx * .6, wy * .08) - .5) * .14 - (14 - face) * .006; if (face <= 2) m = .62; }
      }
    } else if (t === FIELD) { m += Math.sin(wx * .7 + nz(wx * .05, wy * .05) * 3) * .05; }
    else if (t === VINE) { const row = (wy % 8) / 8; if (row < .5) { r = 92; gg = 128; b = 58; m += (nz(wx * .5, wy * .5) - .5) * .25; } }
    else if (t === PAVE) {
      const row = Math.floor(wy / 7), sx = wx + (row & 1) * 5, gx = sx % 10, gy = wy % 7;
      if (gx < .8 || gy < .8) m = .8; else m += (hsh(Math.floor(sx / 10), row, 5) - .5) * .12;
    } else if (t === WALL) {
      const row = Math.floor(wy / 5), sx = wx + (row & 1) * 6, gx = sx % 12, gy = wy % 5;
      if (gx < .8 || gy < .8) m = .76; else m += (hsh(Math.floor(sx / 12), row, 6) - .5) * .12;
      if (at(Math.floor(wx / 16), Math.floor(wy / 16) - 1) !== WALL && (wy % 16) < 3) m += .18;
    } else if (t === ROAD || t === DIRT) { m += (nz(wx * .4, wy * .4 + 77) - .5) * .08; }
    // contorno pintado entre terrenos diferentes (água tem espuma no lugar)
    if (!wat(t)) {
      const tr = T[k + 1], td = T[k + SP], tl = T[k - 1], tu = T[k - SP];
      const vg = VEG[t]; if ((VEG[tr] !== vg && tr !== t) || (VEG[td] !== vg && td !== t) || (VEG[tl] !== vg && tl !== t) || (VEG[tu] !== vg && tu !== t)) m *= vg ? .84 : .93;
      else if (wat(T[k + 3 * SP])) m *= .9;
    }
    const p = (j * S + i) * 4; d[p] = r * m; d[p + 1] = gg * m; d[p + 2] = b * m; d[p + 3] = 255;
  } }
  yield;
  g.putImageData(img, 0, 0);
  // detalhes em traço: tufos, flores, pedras, juncos, trigo, uvas
  g.setTransform(CR, 0, 0, CR, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {
    const TX = cx * CH + tx, TY = cy * CH + ty; if (TX >= W || TY >= H) continue;
    for (let n = 0; n < 4; n++) {
      const lx = tx * 16 + hsh(TX, TY, 300 + n) * 16, ly = ty * 16 + hsh(TX, TY, 310 + n) * 16, t = terrainAt(bx + lx, by + ly), R = hsh(TX, TY, 320 + n);
      if (t === GRASS || t === STEP) {
        if (R < .55) { g.strokeStyle = t === GRASS ? (R < .3 ? '#5f7d34' : '#a2bb62') : '#8f8448'; g.lineWidth = .6; g.beginPath(); g.moveTo(lx - 1.4, ly - 1.8); g.quadraticCurveTo(lx - .8, ly - .4, lx, ly); g.lineTo(lx + .2, ly - 2.6); g.moveTo(lx, ly); g.quadraticCurveTo(lx + .9, ly - .5, lx + 1.6, ly - 1.7); g.stroke(); }
        else if (t === GRASS && R > .9) { g.fillStyle = ['#f4ecdc', '#e0685a', '#f0cf55', '#c29ad8'][(hsh(TX, TY, 330 + n) * 4) | 0]; for (let q = 0; q < 3; q++) { g.beginPath(); g.arc(lx + (q - 1) * 1.1, ly + (q === 1 ? -.9 : 0), .65, 0, TAU); g.fill(); } }
      } else if ((t === DES || t === SAND || t === ROAD) && R < (t === DES ? .3 : .12)) {
        g.fillStyle = shade(TC[t][0], -.22); g.beginPath(); g.ellipse(lx, ly, 1.3, .8, 0, 0, TAU); g.fill(); g.fillStyle = shade(TC[t][0], .18); g.beginPath(); g.ellipse(lx - .3, ly - .3, .6, .3, 0, 0, TAU); g.fill();
      } else if (t === ROCK && R < .6) {
        const rr = 1.6 + R * 2.6; g.beginPath(); g.ellipse(lx, ly, rr, rr * .7, 0, 0, TAU); g.fillStyle = '#8f8270'; g.fill(); g.lineWidth = .5; g.strokeStyle = '#5e5446'; g.stroke();
        g.fillStyle = '#b9ad98'; g.beginPath(); g.ellipse(lx - rr * .3, ly - rr * .3, rr * .45, rr * .25, 0, 0, TAU); g.fill();
      } else if (t === MARSH && R < .7) { g.strokeStyle = R < .35 ? '#3f6a2e' : '#6f9a4a'; g.lineWidth = .6; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx - .6, ly - 5); g.moveTo(lx + .8, ly); g.lineTo(lx + 1.2, ly - 4); g.stroke(); if (R < .15) { g.fillStyle = '#6a4a2a'; g.beginPath(); g.ellipse(lx - .6, ly - 5.4, .5, 1.1, 0, 0, TAU); g.fill(); } }
      else if (t === FIELD) { g.strokeStyle = R < .5 ? '#b6932e' : '#f0d77c'; g.lineWidth = .6; g.beginPath(); g.moveTo(lx, ly + 1); g.lineTo(lx + .3, ly - 2.2); g.stroke(); g.fillStyle = '#e8c860'; g.beginPath(); g.ellipse(lx + .35, ly - 2.8, .55, 1, 0, 0, TAU); g.fill(); }
      else if (t === VINE && n < 2) { const ry = Math.floor((by + ly) / 8) * 8 - by + 2; g.fillStyle = '#4f7a2e'; g.beginPath(); g.arc(lx, ry, 1.6, 0, TAU); g.fill(); g.fillStyle = '#6a3a6a'; g.beginPath(); g.arc(lx + 1, ry + 1.4, .7, 0, TAU); g.arc(lx + .3, ry + 2, .7, 0, TAU); g.fill(); }
      else if (t === MNT && R < .35) { g.strokeStyle = 'rgba(60,45,35,.45)'; g.lineWidth = .6; g.beginPath(); g.moveTo(lx - 2, ly); g.lineTo(lx, ly - 2); g.lineTo(lx + 2.4, ly - .6); g.stroke(); }
    }
  }
  return can;
}
function buildChunk(cx, cy) { const it = buildChunkG(cx, cy); let r; while (!(r = it.next()).done); return r.value; }
let WARM = null;
function chunk(cx, cy) {
  const k = cx + cy * 64; let c = chunks.get(k);
  if (c) { c.t = FRAME; return c.c; }
  const can = WARM && WARM.k === k ? (() => { let r; while (!(r = WARM.it.next()).done); WARM = null; return r.value; })() : buildChunk(cx, cy);
  chunks.set(k, { c: can, t: FRAME });
  if (chunks.size > 40) { let ok, ot = 1e18; for (const [kk, v] of chunks) if (v.t < ot) { ot = v.t; ok = kk; } chunks.delete(ok); }
  return can;
}
// prepara um pedaço vizinho por quadro, antes de ele entrar na tela
function warmChunks(x0, y0, x1, y1) {
  if (!WARM) {
    outer: for (let j = y0 - 1; j <= y1 + 1; j++) for (let i = x0 - 1; i <= x1 + 1; i++) {
      if (i < 0 || j < 0 || i * CH >= W || j * CH >= H || chunks.has(i + j * 64)) continue;
      WARM = { k: i + j * 64, it: buildChunkG(i, j) }; break outer;
    }
    if (!WARM) return;
  }
  const t0 = performance.now();
  while (performance.now() - t0 < 5) {
    const r = WARM.it.next();
    if (r.done) { chunks.set(WARM.k, { c: r.value, t: FRAME }); WARM = null; return; }
  }
}
/* ---------------- sprites de vegetação (pintados em alta resolução) ---------------- */
const SPR = new Map(), SPRK = 5;
function spr(key, w, h, fn) { let c = SPR.get(key); if (c) return c; c = document.createElement('canvas'); c.width = w * SPRK; c.height = h * SPRK; const g = c.getContext('2d'); g.scale(SPRK, SPRK); g.lineJoin = 'round'; g.lineCap = 'round'; fn(g, w, h); SPR.set(key, c); return c; }
function blob(g, cx, cy, r, col) { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.fill(); }
// copa feita de várias bolas: contorno, base, sombra embaixo/direita, luz em cima/esquerda e pinceladas
function canopy(g, balls, base, R, dabs) {
  const path = () => { g.beginPath(); for (const [x, y, r] of balls) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } };
  path(); g.lineWidth = 1.3; g.strokeStyle = ink(base); g.stroke(); g.fillStyle = base; g.fill();
  g.save(); path(); g.clip();
  g.fillStyle = shade(base, -.2); for (const [x, y, r] of balls) { g.beginPath(); g.arc(x + r * .35, y + r * .45, r * .78, 0, TAU); g.fill(); }
  g.fillStyle = base; for (const [x, y, r] of balls) { g.beginPath(); g.arc(x - r * .12, y - r * .1, r * .62, 0, TAU); g.fill(); }
  g.fillStyle = shade(base, .17); for (const [x, y, r] of balls) { g.beginPath(); g.arc(x - r * .32, y - r * .36, r * .4, 0, TAU); g.fill(); }
  if (dabs) { g.fillStyle = dabs; for (let i = 0; i < 14; i++) { const b = balls[(R(i) * balls.length) | 0]; g.beginPath(); g.ellipse(b[0] + (R(i + 20) - .5) * b[2] * 1.4, b[1] + (R(i + 40) - .5) * b[2] * 1.4, .9, .6, R(i + 60) * 3, 0, TAU); g.fill(); } }
  g.restore();
}
function trunk(g, pts, w, col) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.lineWidth = w + 1.1; g.strokeStyle = ink(col); g.stroke(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); g.lineWidth = w * .35; g.strokeStyle = shade(col, .15); g.stroke(); }
function groundShadow(g, x, y, rx, ry) { g.fillStyle = 'rgba(40,30,20,.22)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
function treeSprite(k, v) {
  return spr(k + v, 34, 40, (g) => {
    const R = i => hsh(v, i, 41), j = i => (R(i) - .5) * 2.4;
    if (k === 'olive') {
      groundShadow(g, 18, 37.5, 11, 2.6);
      trunk(g, [[16, 38], [15.4, 33], [17.6, 29], [16, 24]], 3, '#6a5038'); trunk(g, [[17.4, 30], [21, 26]], 1.6, '#6a5038');
      canopy(g, [[17 + j(1), 18, 9], [10.5, 18 + j(2), 6.2], [23.5, 16 + j(3), 6.6], [16 + j(4), 11.5, 6.2], [21, 21, 5]], '#7f9566', R, '#b3c39a');
    } else if (k === 'tree') {
      groundShadow(g, 17, 37.5, 11, 2.8);
      trunk(g, [[17, 38], [17, 25]], 3.4, '#5a4230');
      canopy(g, [[17, 17, 10.5], [10.5, 16 + j(1), 7], [23.5, 14 + j(2), 7.2], [17 + j(3), 9.5, 6.6], [12.5, 22, 5.6], [22, 22, 5.6]], '#5a8239', R, '#8eb35a');
    } else if (k === 'cypress') {
      groundShadow(g, 17, 37.5, 6, 2);
      trunk(g, [[17, 38], [17, 32]], 2.4, '#5a4230');
      g.beginPath(); g.moveTo(17, 2.5); g.bezierCurveTo(25, 12, 24.5, 28, 17, 34); g.bezierCurveTo(9.5, 28, 9, 12, 17, 2.5); g.lineWidth = 1.2; paint(g, '#3c5e30', [17.6, 0, 10, 36], [12, 6, 2.6, 22], ink('#3c5e30'));
      g.strokeStyle = '#2f4a26'; g.lineWidth = .6; for (let y = 9; y < 32; y += 4.4) { g.beginPath(); g.moveTo(13.4, y + 1.6); g.quadraticCurveTo(17, y - .4, 20.6, y + 1.6); g.stroke(); }
    } else if (k === 'palm') {
      groundShadow(g, 18, 37.5, 8, 2.2);
      const s = Math.sin(v) * 2.2;
      g.beginPath(); g.moveTo(15.6, 38); g.quadraticCurveTo(16 + s, 24, 17 + s, 13); g.lineTo(19 + s, 13); g.quadraticCurveTo(18 + s, 24, 18.6, 38); g.closePath(); g.lineWidth = .8; paint(g, '#8a6a46', [17.6 + s, 10, 3, 30]);
      g.strokeStyle = '#6a4e32'; g.lineWidth = .5; for (let y = 16; y < 37; y += 2.6) { g.beginPath(); g.moveTo(16 + s * (38 - y) / 25, y); g.lineTo(18.4 + s * (38 - y) / 25, y + .7); g.stroke(); }
      const hx = 18 + s, hy = 12.5;
      for (let a = 0; a < 8; a++) {
        const an = a / 8 * TAU + v, ex = hx + Math.cos(an) * 12, ey = hy + Math.sin(an) * 6 + 4, mx = hx + Math.cos(an) * 6, my = hy + Math.sin(an) * 3 - 3;
        g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(mx - Math.sin(an) * 2.4, my, ex, ey); g.quadraticCurveTo(mx + Math.sin(an) * 2.4, my + 2.6, hx, hy); g.closePath();
        g.lineWidth = .8; paint(g, a % 2 ? '#5f8f3a' : '#4f7d32', null, null, '#2f4a20');
      }
      blob(g, hx, hy, 1.6, '#6a4e32');
    } else if (k === 'syc') {
      groundShadow(g, 17, 37.5, 13, 3);
      trunk(g, [[16, 38], [16.6, 22]], 4.2, '#6a5038'); trunk(g, [[16.4, 27], [10, 22]], 2, '#6a5038'); trunk(g, [[16.6, 28], [23, 23]], 2, '#6a5038');
      canopy(g, [[17, 14, 11], [8.5, 15 + j(1), 7.4], [25.5, 14 + j(2), 7.4], [17 + j(3), 7, 6.8], [11, 21, 5.4], [23, 21, 5.4]], '#5a7a34', R, '#86a650');
      for (let i = 0; i < 9; i++) blob(g, 6 + R(i) * 22, 5 + R(i + 9) * 18, .9, '#d8c06a');
    } else if (k === 'fig') {
      groundShadow(g, 17, 37.5, 10, 2.6);
      trunk(g, [[16.4, 38], [17, 26]], 3, '#7a6048');
      canopy(g, [[17, 18, 9.4], [11, 16 + j(1), 6.4], [23, 15 + j(2), 6.4], [17, 10.5, 6]], '#4f8a32', R, '#86bd55');
      g.strokeStyle = 'rgba(40,70,25,.5)'; g.lineWidth = .5; for (let i = 0; i < 6; i++) { const x = 10 + R(i) * 14, y = 10 + R(i + 7) * 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1.6, y - 1.6); g.stroke(); }
    } else if (k === 'figdry') {
      groundShadow(g, 17, 37.5, 8, 2.2);
      trunk(g, [[16.6, 38], [17, 21]], 3, '#7a6550');
      for (let i = 0; i < 6; i++) { const an = -2.65 + i * .45, l = 8 + R(i) * 4; trunk(g, [[17, 22], [17 + Math.cos(an) * l, 22 + Math.sin(an) * l]], 1.1, '#7a6550'); }
    } else if (k === 'tam') {
      groundShadow(g, 17, 37.5, 10, 2.6);
      trunk(g, [[17, 38], [17, 26]], 2.6, '#6b5440');
      canopy(g, [[17, 18, 8.6], [11, 20, 5.8], [23, 19, 5.8], [17, 11, 6]], '#869a7a', R, '#b4c3a6');
      g.strokeStyle = 'rgba(80,95,70,.55)'; g.lineWidth = .45; for (let i = 0; i < 12; i++) { const x = 9 + R(i) * 16, y = 9 + R(i + 30) * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + .4, y + 3); g.stroke(); }
    } else if (k === 'bush' || k === 'dbush') {
      groundShadow(g, 17, 37, 8, 2);
      canopy(g, [[17, 32.5, 5.4], [12.2, 33.4, 3.8], [21.8, 33, 4], [16, 29.4, 3.6]], k === 'bush' ? '#62803c' : '#9a8a54', R, k === 'bush' ? '#94b25e' : '#c4b47a');
      if (k === 'bush' && R(9) < .4) for (let i = 0; i < 4; i++) blob(g, 12 + R(i + 3) * 10, 29 + R(i + 6) * 6, .7, '#d9554a');
    } else if (k === 'rock') {
      groundShadow(g, 17, 37, 8, 2);
      g.beginPath(); g.moveTo(10.6, 36.6); g.bezierCurveTo(9.6, 30, 14, 27, 17.4, 27.4); g.bezierCurveTo(22, 27.6, 24.6, 31, 23.6, 36.6); g.quadraticCurveTo(17, 38, 10.6, 36.6); g.closePath();
      g.lineWidth = 1; paint(g, '#9a8d7a', [19, 26, 6, 12], [12, 28, 5, 2.4]);
      g.strokeStyle = '#6e6252'; g.lineWidth = .5; g.beginPath(); g.moveTo(15, 30); g.lineTo(16.6, 33); g.lineTo(15.8, 35.6); g.stroke();
    }
  });
}

/* ---------------- personagens (traço vetorial, proporções de cabeça grande) ---------------- */
function hairStyle(L) { return L.hs || (L.wild ? 'cacheado' : (L.long || L.f) ? 'longo' : 'curto'); }
const TAU = 6.2832;
function ink(c) { return shade(c, -.5); }
// pinta o caminho atual: base, sombra (dr) e luz (lr) recortadas no formato, depois o contorno
function paint(g, c, dr, lr, line) {
  g.fillStyle = c; g.fill();
  if (dr || lr) { g.save(); g.clip(); if (dr) { g.fillStyle = shade(c, -.2); g.fillRect(dr[0], dr[1], dr[2], dr[3]); } if (lr) { g.fillStyle = shade(c, .16); g.fillRect(lr[0], lr[1], lr[2], lr[3]); } g.restore(); }
  g.strokeStyle = line || ink(c); g.stroke();
}
function ellP(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); }
function limb(g, c, x1, y1, x2, y2, w) { // manga: traço grosso com contorno
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.lineWidth = w + .9; g.strokeStyle = ink(c); g.stroke(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.lineWidth = .55;
}
function hand(g, S, x, y) { ellP(g, x, y, 1.05, 1.05); paint(g, S); }

function drawChar(g, L, x, y, dir, fr, o) {
  o = o || {};
  const sc = (L.kid ? .8 : L.small ? .88 : 1) * (L.kid ? 1 : (L.h || 1)) * (o.s || 1);
  g.save(); g.translate(x, y); if (sc !== 1) g.scale(sc, sc);
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  if (L.angel || o.glow) {
    const gr = g.createRadialGradient(0, -12, 2, 0, -12, 26); gr.addColorStop(0, 'rgba(255,248,220,.55)'); gr.addColorStop(1, 'rgba(255,248,220,0)');
    g.fillStyle = gr; g.fillRect(-26, -38, 52, 52);
  }
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = .55;
  if (o.lie) { drawLying(g, L, o); g.restore(); return; }
  if (!L.angel) { g.fillStyle = 'rgba(0,0,0,.22)'; ellP(g, 0, 0, 6.4 + (L.build ? 1 : 0), 2.1); g.fill(); }
  else g.translate(0, -4 + Math.sin(NOW / 400) * 1.5);
  const st = fr ? (fr % 2 ? 1 : -1) : 0;
  if (dir === 1) g.scale(-1, 1);
  if (o.sit) g.translate(0, 3);
  if (dir === 1 || dir === 2) drawSide(g, L, st, o); else drawFront(g, L, st, o, dir === 3);
  g.restore();
}

function drawLying(g, L, o) {
  const S = L.skin, H = L.hair;
  g.fillStyle = 'rgba(0,0,0,.2)'; ellP(g, 0, 0, 12, 2); g.fill();
  g.beginPath(); g.roundRect(-12.5, -4.6, 25, 4.6, 1.6); paint(g, o.mat || '#c9b48a', [-12.5, -1.6, 25, 2]);
  g.beginPath(); g.moveTo(-4.5, -7.6); g.quadraticCurveTo(4, -8.8, 10.5, -6.4); g.quadraticCurveTo(11.4, -4.2, 9.8, -3.2); g.lineTo(-4.5, -3.4); g.closePath(); paint(g, L.robe, [-5, -5, 17, 2]);
  ellP(g, -7.6, -6.4, 3.9, 3.6); paint(g, S, [-7.6, -4.3, 5, 3]);
  g.beginPath(); g.moveTo(-11.4, -5.2); g.bezierCurveTo(-12.2, -11.6, -4, -11.6, -4.6, -7.4); g.quadraticCurveTo(-7.4, -8.6, -11.4, -5.2); paint(g, H);
  g.strokeStyle = ink(S); g.beginPath(); g.moveTo(-8.4, -5.6); g.lineTo(-7.2, -5.6); g.stroke();
}

function drawFront(g, L, st, o, back) {
  const S = L.skin, R = L.robe, bw = L.build ? 1 : 0, sw = st * 1.1;
  // pés
  if (!L.angel && !o.sit) for (const s of [-1, 1]) { const lift = (s === -1 ? st > 0 : st < 0) ? -.7 : 0; ellP(g, s * 1.9, -.8 + lift, 1.45, .95); paint(g, back ? '#5a3d26' : S, null, null, '#3a2616'); if (!back) { g.strokeStyle = '#5a3d26'; g.beginPath(); g.moveTo(s * 1.9 - 1.1, -.9 + lift); g.lineTo(s * 1.9 + 1.1, -.9 + lift); g.stroke(); } }
  // túnica
  g.beginPath(); g.moveTo(-3.3 - bw, -12.5); g.quadraticCurveTo(-4.7 - bw, -11.7, -5 - bw, -8);
  g.lineTo(-5.8 - bw, -2.3); g.quadraticCurveTo(0, -.9, 5.8 + bw, -2.3); g.lineTo(5 + bw, -8); g.quadraticCurveTo(4.7 + bw, -11.7, 3.3 + bw, -12.5); g.closePath();
  paint(g, R, [1.9 + bw, -14, 6, 14], [-4.6 - bw, -12, 1.5, 9]);
  g.lineWidth = .9; g.strokeStyle = L.trim || shade(R, -.24); g.beginPath(); g.moveTo(-5.5 - bw, -3); g.quadraticCurveTo(0, -1.7, 5.5 + bw, -3); g.stroke(); g.lineWidth = .55;
  if (!back) {
    g.strokeStyle = shade(R, -.3); g.lineWidth = .35; g.beginPath(); g.moveTo(.9, -8); g.quadraticCurveTo(1.4, -5, 1.1, -2.2); g.moveTo(-1.8, -6.5); g.lineTo(-2.4, -2.4); g.stroke(); g.lineWidth = .55;
    g.beginPath(); g.moveTo(-1.3, -12.5); g.lineTo(0, -10.7); g.lineTo(1.3, -12.5); g.closePath(); paint(g, shade(S, -.12));
  }
  if (L.mantle) {
    const M = L.mantle; g.beginPath();
    if (back) { g.moveTo(-3.6 - bw, -12.6); g.quadraticCurveTo(-5.6 - bw, -8, -5.2 - bw, -3.6); g.quadraticCurveTo(0, -2.4, 5.2 + bw, -3.6); g.quadraticCurveTo(5.6 + bw, -8, 3.6 + bw, -12.6); g.closePath(); }
    else { g.moveTo(-3.5 - bw, -12.6); g.quadraticCurveTo(-5.6 - bw, -8, -5.4 - bw, -2.8); g.lineTo(-2.4, -2.5); g.quadraticCurveTo(-.8, -7.4, 3.2 + bw, -12.4); g.closePath(); }
    paint(g, M, back ? [2 + bw, -13, 6, 11] : [-3.6, -12, 3, 10]);
  }
  if (L.sash) {
    g.beginPath(); g.moveTo(-5.05 - bw, -7.7); g.quadraticCurveTo(0, -6.9, 5.05 + bw, -7.7); g.lineTo(5.15 + bw, -6.4); g.quadraticCurveTo(0, -5.6, -5.15 - bw, -6.4); g.closePath(); paint(g, L.sash);
    if (!back) { g.beginPath(); g.moveTo(1.4, -6.2); g.lineTo(2.6, -6.2); g.lineTo(2.9, -3.4); g.lineTo(1.7, -3.6); g.closePath(); paint(g, shade(L.sash, -.1)); }
  }
  if (L.bag) { ellP(g, -4.8 - bw, -5.6, 1.7, 1.9); paint(g, '#6a4a2a'); }
  drawArms(g, L, st, o, back);
  if (o.carry === 'basket' || o.carry === 'cross') carryItem(g, o.carry);
  drawHead(g, L, o, back ? 3 : 0);
  if (o.carry && o.carry !== 'basket' && o.carry !== 'cross') carryItem(g, o.carry);
  if (L.staff) staff(g, back ? -6.8 : 6.8);
  if (L.spear) spear(g, 6.8);
}
function drawArms(g, L, st, o, back) {
  const A = shade(L.mantle || L.robe, -.06), S = L.skin, bw = L.build ? 1 : 0, sw = st * 1.1;
  if (o.pray && !back) { limb(g, A, -4 - bw, -11, -.8, -8.4, 2.2); limb(g, A, 4 + bw, -11, .8, -8.4, 2.2); ellP(g, 0, -9.6, 1, 1.5); paint(g, S); return; }
  if (o.arms) { limb(g, A, -4.2 - bw, -11.2, -6.8 - bw, -16.6, 2.2); limb(g, A, 4.2 + bw, -11.2, 6.8 + bw, -16.6, 2.2); hand(g, S, -7 - bw, -17.6); hand(g, S, 7 + bw, -17.6); return; }
  limb(g, A, -4.3 - bw, -11.2, -5.4 - bw, -6 + sw, 2.3); limb(g, A, 4.3 + bw, -11.2, 5.4 + bw, -6 - sw, 2.3);
  if (!back) { hand(g, S, -5.5 - bw, -5.1 + sw); hand(g, S, 5.5 + bw, -5.1 - sw); }
}

function drawSide(g, L, st, o) { // virado para a direita (a esquerda é espelhada)
  const S = L.skin, R = L.robe, bw = L.build ? 1 : 0, A = shade(L.mantle || R, -.06), sw = st * 1.6;
  limb(g, shade(A, -.14), -.4, -11, -1.4 - sw, -5.6, 2.2);
  if (!L.angel && !o.sit) { ellP(g, -.8 - st * 1.5, -.8, 1.9, .9); paint(g, shade(S, -.1), null, null, '#3a2616'); ellP(g, .9 + st * 1.5, -.8, 1.9, .9); paint(g, S, null, null, '#3a2616'); }
  g.beginPath(); g.moveTo(-2.6 - bw / 2, -12.5); g.quadraticCurveTo(-4.4 - bw, -9, -4.6 - bw, -2.3); g.quadraticCurveTo(0, -1, 4.4 + bw / 2, -2.4);
  g.quadraticCurveTo(3.6 + bw / 2, -8, 2.8, -11.6); g.quadraticCurveTo(.4, -13, -2.6 - bw / 2, -12.5); g.closePath();
  paint(g, R, [-5 - bw, -13, 2.4, 12], [1.4, -11, 1.3, 8]);
  g.lineWidth = .9; g.strokeStyle = L.trim || shade(R, -.24); g.beginPath(); g.moveTo(-4.4 - bw, -3); g.quadraticCurveTo(0, -1.8, 4.3 + bw / 2, -3.1); g.stroke(); g.lineWidth = .55;
  if (L.mantle) { g.beginPath(); g.moveTo(-2.4, -12.6); g.quadraticCurveTo(-5 - bw, -8, -4.4 - bw, -3.6); g.lineTo(-1, -3.4); g.quadraticCurveTo(-.4, -8, 1.2, -12.4); g.closePath(); paint(g, L.mantle, [-5, -13, 2, 10]); }
  if (L.sash) { g.beginPath(); g.moveTo(-4.3 - bw, -7.6); g.lineTo(3.8 + bw / 2, -7.4); g.lineTo(3.9 + bw / 2, -6.2); g.lineTo(-4.4 - bw, -6.4); g.closePath(); paint(g, L.sash); }
  if (L.bag) { ellP(g, -3.6 - bw, -5.4, 1.6, 1.9); paint(g, '#6a4a2a'); }
  if (o.pray) { limb(g, A, .4, -11, 2.8, -8.8, 2.2); ellP(g, 3.4, -9.8, 1, 1.4); paint(g, S); }
  else if (o.arms) { limb(g, A, .4, -11.2, 3.6, -16.8, 2.2); hand(g, S, 3.9, -17.8); }
  else { limb(g, A, .4, -11, 1.5 + sw, -5.8, 2.3); hand(g, S, 1.6 + sw, -5); }
  if (o.carry === 'basket' || o.carry === 'cross') carryItem(g, o.carry);
  drawHead(g, L, o, 2);
  if (o.carry && o.carry !== 'basket' && o.carry !== 'cross') carryItem(g, o.carry);
  if (L.staff) staff(g, 5.4);
  if (L.spear) spear(g, 5.4);
}

function drawHead(g, L, o, v) { // v: 0 frente, 2 lado (direita), 3 costas
  const S = L.skin, H = L.hair, hs = hairStyle(L), hy = -17.6, r = 6.2, Hi = shade(H, .22);
  const longLen = L.f ? -8.8 : -11;
  // camadas de cabelo que ficam atrás da cabeça
  if (!(L.veil || L.cover || L.helm)) {
    if (hs === 'longo') {
      g.beginPath();
      if (v === 0) { g.moveTo(-6.6, -19); g.quadraticCurveTo(-7.8, -13, -6.2, longLen); g.lineTo(6.2, longLen); g.quadraticCurveTo(7.8, -13, 6.6, -19); g.closePath(); }
      else if (v === 2) { g.moveTo(-1, -22); g.quadraticCurveTo(-8.2, -18, -6.4, longLen); g.lineTo(-1.6, longLen + .6); g.quadraticCurveTo(-1.4, -14, 1, -16); g.closePath(); }
      else { g.moveTo(-6.6, -19); g.quadraticCurveTo(-7.4, -12, -6, longLen); g.quadraticCurveTo(0, longLen + 1.2, 6, longLen); g.quadraticCurveTo(7.4, -12, 6.6, -19); g.closePath(); }
      paint(g, shade(H, -.08));
    }
    if (hs === 'preso') { const bx = v === 2 ? -6.4 : 0, by = v === 2 ? -20.4 : v === 3 ? -18.6 : -24.4; ellP(g, bx, by, 2.2, 2); paint(g, H, null, [bx - 1.4, by - 1.6, 1.4, 1]); }
  }
  // orelhas e nariz
  if (v === 0) { ellP(g, -6.1, -16.9, 1.1, 1.4); paint(g, S); ellP(g, 6.1, -16.9, 1.1, 1.4); paint(g, shade(S, -.08)); }
  if (v === 2) { ellP(g, 6.1, -16.4, .95, .85); paint(g, S); }
  // cabeça
  ellP(g, 0, hy, r, r * .98); paint(g, S, v === 3 ? null : v === 2 ? [-6.4, -24, 2.4, 13] : [3.4, -24, 4, 13], v === 0 ? [-4.6, -22, 1.4, 4] : null);
  if (v === 2) { ellP(g, -.9, -16.8, 1.1, 1.4); paint(g, shade(S, -.08)); }
  // rosto
  if (v !== 3) {
    const E = L.eye || '#2a1a12', ex = v === 0 ? [-2.25, 2.25] : [3.3];
    g.fillStyle = 'rgba(215,90,80,.22)'; for (const x of v === 0 ? [-3.5, 3.5] : [3.4]) { ellP(g, x, -15.3, 1.15, .65); g.fill(); }
    if (o.blind) { g.strokeStyle = ink(S); g.lineWidth = .5; for (const x of ex) { g.beginPath(); g.moveTo(x - .8, -17); g.quadraticCurveTo(x, -16.4, x + .8, -17); g.stroke(); } g.lineWidth = .55; }
    else for (const x of ex) {
      ellP(g, x, -17.1, v === 0 ? .72 : .62, 1.05); g.fillStyle = E; g.fill();
      ellP(g, x - .22, -17.5, .27, .3); g.fillStyle = '#fff'; g.fill();
      if (L.f && !L.kid) { g.strokeStyle = E; g.lineWidth = .35; g.beginPath(); g.moveTo(x + .55, -17.9); g.lineTo(x + 1.05, -18.4); g.stroke(); g.lineWidth = .55; }
    }
    g.strokeStyle = shade(H, -.15); g.lineWidth = .5;
    for (const x of ex) { g.beginPath(); g.moveTo(x - .9, -19.1); g.quadraticCurveTo(x, -19.6, x + .9, -19.2); g.stroke(); }
    g.lineWidth = .55;
  }
  // cabelo por cima
  if (!(L.veil || L.cover || L.helm)) {
    if (v === 3) { if (hs === 'raspado') g.globalAlpha *= .55; ellP(g, 0, -18, 6.5, 6.5); paint(g, H, [2.8, -25, 4, 14], [-3, -24, 2.2, 1.2]); if (hs === 'raspado') g.globalAlpha /= .55; if (hs === 'preso') { ellP(g, 0, -18.6, 2.2, 2); paint(g, H); } }
    else if (hs === 'raspado') { g.globalAlpha *= .55; g.beginPath(); g.ellipse(0, hy, r, r * .98, 0, Math.PI * 1.06, Math.PI * 1.94); g.quadraticCurveTo(0, -21.2, -r * .97, -19.6); paint(g, H); g.globalAlpha /= .55; }
    else if (v === 0) {
      g.beginPath(); g.moveTo(-6.5, -16.4); g.bezierCurveTo(-7, -25.8, 7, -25.8, 6.5, -16.4);
      g.quadraticCurveTo(5.5, -19.6, 3.5, -19.4); g.quadraticCurveTo(2, -20.7, .3, -19.8); g.quadraticCurveTo(-1.6, -20.8, -3.3, -19.4); g.quadraticCurveTo(-5.4, -19.8, -6.5, -16.4); g.closePath();
      paint(g, H, [3.4, -26, 4, 10], null); g.strokeStyle = Hi; g.lineWidth = .5; g.beginPath(); g.moveTo(-3.6, -23); g.quadraticCurveTo(-1.6, -24.1, .4, -23.6); g.stroke(); g.lineWidth = .55;
    } else {
      g.beginPath(); g.moveTo(4.6, -21.8); g.bezierCurveTo(2.4, -26.2, -7.6, -25.4, -6.6, -16.6); g.quadraticCurveTo(-6.2, -13.8, -4.6, -13.6);
      g.quadraticCurveTo(-3.6, -16.2, -1.6, -17.4); g.quadraticCurveTo(.2, -18.4, 1.4, -20); g.quadraticCurveTo(3, -19.6, 4.6, -21.8); g.closePath();
      paint(g, H, [-7, -25, 2.6, 12]); g.strokeStyle = Hi; g.lineWidth = .5; g.beginPath(); g.moveTo(-3.8, -23.2); g.quadraticCurveTo(-1.4, -24.2, 1.2, -23.6); g.stroke(); g.lineWidth = .55;
    }
    if (hs === 'cacheado') {
      const pts = v === 3 ? [[-6, -21], [-3.4, -23.8], [0, -24.6], [3.4, -23.8], [6, -21], [6.6, -17.4], [-6.6, -17.4], [-5.4, -14], [5.4, -14]]
        : v === 0 ? [[-6.2, -20.4], [-4.4, -23.4], [-1.4, -24.8], [1.8, -24.6], [4.6, -23], [6.3, -20], [-6.7, -17.2], [6.7, -17.2]]
          : [[3.6, -23.4], [.8, -24.9], [-2.4, -24.8], [-5.2, -23], [-6.8, -20], [-7, -16.6], [-5.6, -13.8]];
      if (!(L.veil || L.cover || L.helm)) for (const [x, y] of pts) { ellP(g, x, y, 2, 1.9); paint(g, H, null, [x - 1.2, y - 1.4, 1.2, .9]); }
    }
  }
  // barba
  if (L.beard && v !== 3) {
    const B = L.beardc || H; g.beginPath();
    if (v === 0) {
      if (L.bs === 'curta') { g.moveTo(-5.6, -16.4); g.quadraticCurveTo(-5, -12.2, 0, -11.8); g.quadraticCurveTo(5, -12.2, 5.6, -16.4); g.quadraticCurveTo(3.6, -14.4, 0, -14.6); g.quadraticCurveTo(-3.6, -14.4, -5.6, -16.4); }
      else { g.moveTo(-5.9, -17.2); g.quadraticCurveTo(-6, -11, 0, -9.8); g.quadraticCurveTo(6, -11, 5.9, -17.2); g.quadraticCurveTo(3.8, -14.6, 0, -15.2); g.quadraticCurveTo(-3.8, -14.6, -5.9, -17.2); }
      g.closePath(); paint(g, B, [2.6, -18, 4, 9]);
      g.strokeStyle = ink(B); g.beginPath(); g.moveTo(-1, -14.1); g.quadraticCurveTo(0, -13.6, 1, -14.1); g.stroke();
    } else {
      const len = L.bs === 'curta' ? -12.4 : -10.6;
      g.moveTo(-.4, -16.6); g.quadraticCurveTo(-.6, -12.6, 2.4, len); g.quadraticCurveTo(5.4, len + .6, 5.6, -15.2); g.quadraticCurveTo(3.8, -14.4, 2.6, -15.6); g.closePath(); paint(g, B, [-1, -17, 2, 7]);
    }
  } else if (v !== 3) { g.strokeStyle = ink(S); g.lineWidth = .42; g.beginPath(); if (v === 0) { g.moveTo(-.8, -14.5); g.quadraticCurveTo(0, -14, .8, -14.5); } else { g.moveTo(4, -14.4); g.lineTo(5, -14.6); } g.stroke(); g.lineWidth = .55; }
  // véu / pano / elmo / coroa
  if (L.veil || L.cover) {
    const V = L.veil || L.cover, low = L.veil ? -8.6 : -12.2; g.beginPath();
    if (v === 0) { g.moveTo(-7.4, low); g.bezierCurveTo(-8.8, -28.6, 8.8, -28.6, 7.4, low); g.lineTo(5.4, low + .2); g.bezierCurveTo(6.4, -24, -6.4, -24, -5.4, low + .2); g.closePath(); paint(g, V, [4.6, -27, 4, 20], [-5.6, -25, 2.4, 3]); }
    else if (v === 3) { g.moveTo(-7.4, low); g.bezierCurveTo(-9, -28.6, 9, -28.6, 7.4, low); g.quadraticCurveTo(0, low + 1.4, -7.4, low); g.closePath(); paint(g, V, [2.8, -28, 5, 20], [-5, -25, 2.4, 2]); }
    else { g.moveTo(4.9, -21.4); g.bezierCurveTo(3, -27.4, -8.4, -26.6, -7.6, -17); g.lineTo(-7, low); g.quadraticCurveTo(-3.6, low + 1, -1.6, low - .6); g.quadraticCurveTo(-1.6, -15, 1, -19.6); g.quadraticCurveTo(3, -20.6, 4.9, -21.4); g.closePath(); paint(g, V, [-8, -26, 2.6, 20], [0, -25, 3, 2]); }
    if (L.band || L.cover) { g.lineWidth = .95; g.strokeStyle = L.band || shade(V, -.35); g.beginPath(); if (v === 2) { g.moveTo(4.6, -21.2); g.quadraticCurveTo(-1, -23.4, -7.4, -19.4); } else { g.moveTo(-6.8, -20.6); g.quadraticCurveTo(0, -23.6, 6.8, -20.6); } g.stroke(); g.lineWidth = .55; }
  }
  if (L.helm) {
    const M = '#9a9a9a'; g.beginPath();
    if (v === 2) { g.moveTo(5, -19.6); g.bezierCurveTo(4.6, -26.4, -7.6, -26.2, -6.8, -17.4); g.lineTo(-6.6, -14); g.lineTo(-4.2, -14.2); g.lineTo(-3.6, -18.6); g.lineTo(5, -19.6); }
    else { g.moveTo(-6.8, -15); g.bezierCurveTo(-7.6, -27, 7.6, -27, 6.8, -15); g.lineTo(5, -15); g.lineTo(5, -19.4); g.lineTo(-5, -19.4); g.lineTo(-5, -15); }
    g.closePath(); paint(g, M, v === 2 ? [-7, -26, 3, 12] : [3, -26, 5, 12], [-3.6, -25, 2, 2]);
    if (L.crest) { g.beginPath(); g.moveTo(v === 2 ? 2 : -3.4, -24.2); g.quadraticCurveTo(0, -29.4, v === 2 ? -5.4 : 3.4, -24.2); g.closePath(); paint(g, '#b8322a'); }
  }
  if (L.crown) {
    g.lineWidth = .9; g.strokeStyle = '#5a4026'; ellP(g, 0, -22, 6.6, 1.7); g.stroke();
    g.lineWidth = .4; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.cos(a) * 6.6, y = -22 + Math.sin(a) * 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (i % 2 ? .8 : -.8), y - 1.2); g.stroke(); } g.lineWidth = .55;
  }
}

function staff(g, x) { g.lineWidth = 1.1; g.strokeStyle = '#4a3220'; g.beginPath(); g.moveTo(x, -.5); g.lineTo(x, -25); g.arc(x - 1.6, -25, 1.6, 0, Math.PI, true); g.stroke(); g.lineWidth = .6; g.strokeStyle = '#8a6440'; g.beginPath(); g.moveTo(x, -1); g.lineTo(x, -24.6); g.stroke(); g.lineWidth = .55; }
function spear(g, x) { g.lineWidth = 1; g.strokeStyle = '#4a3220'; g.beginPath(); g.moveTo(x, -.5); g.lineTo(x, -28); g.stroke(); g.beginPath(); g.moveTo(x - 1.3, -28); g.lineTo(x, -32.4); g.lineTo(x + 1.3, -28); g.closePath(); g.lineWidth = .55; paint(g, '#c9c9c9'); }
function carryItem(g, k) {
  if (k === 'cross') {
    g.beginPath(); g.rect(3.4, -27, 2.8, 28); paint(g, '#7a5532', [5, -27, 1.2, 28]);
    g.beginPath(); g.rect(-11, -19.6, 22, 2.8); paint(g, '#7a5532', [-11, -17.6, 22, .8]);
  } else if (k === 'jar') {
    ellP(g, 6.4, -20.4, 2.7, 3.3); paint(g, '#b8774a', [7.4, -24, 2, 7]); g.beginPath(); g.rect(5.4, -24.8, 2, 1.6); paint(g, '#9a5e36');
  } else if (k === 'basket') {
    g.beginPath(); g.moveTo(-4.4, -9); g.quadraticCurveTo(0, -3.2, 4.4, -9); g.closePath(); paint(g, '#b8955a', [1.6, -9, 3, 6]);
    for (const x of [-2.2, .2, 2.4]) { ellP(g, x, -9.3, 1.3, .9); paint(g, '#d9a85a'); }
  } else if (k === 'lamp') {
    ellP(g, 6.4, -6, 1.8, .9); paint(g, '#c9a54a');
    const gr = g.createRadialGradient(7.6, -7.6, .2, 7.6, -7.6, 4); gr.addColorStop(0, 'rgba(255,220,120,.8)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(3.6, -11.6, 8, 8);
    ellP(g, 7.6, -7.6, .5, .9); g.fillStyle = '#ffe9a8'; g.fill();
  } else if (k === 'branch') {
    g.strokeStyle = '#4f7d34'; g.lineWidth = .7; g.beginPath(); g.moveTo(5.6, -5); g.quadraticCurveTo(7.6, -15, 6.4, -25); g.stroke();
    g.lineWidth = .5; for (let i = 0; i < 7; i++) { const y = -10 - i * 2.2, x = 6.4 + (i < 4 ? .6 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2.6, y + 1.4); g.moveTo(x, y); g.lineTo(x + 2.6, y + 1.4); g.stroke(); } g.lineWidth = .55;
  }
}
function drawAnimal(g, k, x, y, dir, fr) {
  g.save(); g.translate(x, y); if (dir === 1) g.scale(-1, 1);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = .55;
  if (k !== 'dove') { g.fillStyle = 'rgba(0,0,0,.2)'; ellP(g, 0, 0, 6, 1.9); g.fill(); }
  const b = fr % 2 ? .8 : 0;
  const leg = (x1, c) => { g.lineWidth = 1.1; g.strokeStyle = c; g.beginPath(); g.moveTo(x1, -3); g.lineTo(x1, -.3); g.stroke(); g.lineWidth = .55; };
  if (k === 'sheep') {
    leg(-3.4, '#3a3028'); leg(3 - b, '#3a3028'); leg(-1.6 + b, '#3a3028'); leg(1.6, '#3a3028');
    const wool = [[-3, -6.2, 2.6], [0, -7, 3], [3, -6.2, 2.5], [-1.5, -4.6, 2.4], [1.6, -4.6, 2.4], [-1, -8.6, 2]];
    g.beginPath(); for (const [cx, cy, r] of wool) { g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, TAU); } g.strokeStyle = '#8a8070'; g.lineWidth = 1; g.stroke(); g.fillStyle = '#f3eee2'; g.fill(); g.lineWidth = .55;
    g.fillStyle = '#ffffff'; for (const [cx, cy, r] of wool) { g.beginPath(); g.arc(cx - r * .3, cy - r * .35, r * .45, 0, TAU); g.fill(); }
    ellP(g, 5.4, -7.6, 1.9, 2.3); paint(g, '#3e342c'); ellP(g, 4.4, -9, .9, .5); paint(g, '#3e342c');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(6, -8.2, .35, 0, TAU); g.fill();
  } else if (k === 'pig') {
    leg(-3.4, '#4a3430'); leg(3 - b, '#4a3430'); leg(-1.6 + b, '#4a3430'); leg(1.8, '#4a3430');
    ellP(g, 0, -6, 6, 3.6); paint(g, '#5a443e', [-6, -5, 12, 3], [-4, -9, 5, 1.4]);
    ellP(g, 6, -6.4, 1.4, 1.6); paint(g, '#7a5a52'); g.fillStyle = '#2a1a16'; g.beginPath(); g.arc(4.4, -7.6, .4, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(3.4, -9.2); g.lineTo(4.4, -11); g.lineTo(5, -9); g.closePath(); paint(g, '#5a443e');
  } else if (k === 'donkey') {
    leg(-4.4, '#4a423a'); leg(4 - b, '#4a423a'); leg(-2.6 + b, '#4a423a'); leg(2.6, '#4a423a');
    ellP(g, 0, -7, 6.4, 3.4); paint(g, '#8f857a', [-6.5, -6, 13, 3], [-4, -10, 6, 1.2]);
    g.beginPath(); g.moveTo(4, -9); g.lineTo(6, -14.6); g.lineTo(8.6, -13.4); g.lineTo(7, -8); g.closePath(); paint(g, '#8f857a');
    ellP(g, 8.4, -14, 2, 1.6); paint(g, '#a39a8e'); ellP(g, 9.8, -13.6, .9, .8); paint(g, '#6a625a');
    for (const ex of [6, 7.6]) { g.beginPath(); g.ellipse(ex, -17.6, .8, 2.6, .2, 0, TAU); paint(g, '#8f857a'); }
    g.strokeStyle = '#4a423a'; g.lineWidth = 1; g.beginPath(); g.moveTo(-6.2, -7.4); g.quadraticCurveTo(-8, -6, -7.4, -3.4); g.stroke(); g.lineWidth = .55;
    g.fillStyle = '#2a2420'; g.beginPath(); g.arc(8.6, -14.6, .4, 0, TAU); g.fill();
  } else if (k === 'dove') {
    const f = fr % 2;
    ellP(g, 0, -1, 3.2, 1.8); paint(g, '#ffffff', null, null, '#9aa4ae');
    g.beginPath(); g.moveTo(-1.6, -1.6); g.quadraticCurveTo(-1, f ? -7 : -4.6, 2, f ? -5 : -2.4); g.closePath(); paint(g, '#f2f4f6', null, null, '#9aa4ae');
    ellP(g, 3, -2.4, 1.3, 1.2); paint(g, '#ffffff', null, null, '#9aa4ae'); g.fillStyle = '#e0a050'; g.beginPath(); g.moveTo(4.2, -2.5); g.lineTo(5.2, -2.2); g.lineTo(4.2, -1.9); g.fill();
  } else if (k === 'rooster') {
    leg(-1, '#c9902a'); leg(1.2, '#c9902a');
    g.beginPath(); g.moveTo(-1.6, -6); g.quadraticCurveTo(-6, -11, -5.4, -5); g.quadraticCurveTo(-4, -3.4, -1.6, -4); g.closePath(); paint(g, '#2f5a3a');
    ellP(g, 0, -5.4, 3.2, 2.4); paint(g, '#a04a22', [-3, -4.4, 6, 2]);
    ellP(g, 2.6, -8.6, 1.5, 1.6); paint(g, '#b8562a'); g.beginPath(); g.moveTo(1.6, -10); g.quadraticCurveTo(2.6, -11.6, 3.6, -10); g.closePath(); paint(g, '#d63a30');
    g.fillStyle = '#e0a050'; g.beginPath(); g.moveTo(4, -8.8); g.lineTo(5, -8.4); g.lineTo(4, -8); g.fill();
  }
  g.restore();
}

/* ---------------- objetos ---------------- */
const softShadow = (g, x, y, w, h) => { g.fillStyle = 'rgba(40,28,18,.2)'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
function arch(g, x, y, w, h) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h + w / 2); g.arc(x + w / 2, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y); g.closePath(); }
function stones(g, X, Y, w, h, c, seed) { g.fillStyle = shade(c, -.07); for (let i = 0; i < w * h / 40; i++) { const x = X + 1 + hsh(seed, i, 61) * (w - 5), y = Y + 1 + hsh(seed, i, 62) * (h - 3); g.beginPath(); g.roundRect(x, y, 2.4 + hsh(seed, i, 63) * 2.4, 1.4, .6); g.fill(); } }
function drawHouse(g, o) {
  const X = o.x * 16, Y = o.y * 16, w = o.w * 16, h = o.h * 16, c = o.c || HCOL[o.v || 0], fh = 15, sd = o.x * 31 + o.y;
  g.lineJoin = 'round'; g.lineWidth = .7;
  softShadow(g, X + 2, Y + h - 2.6, w + 3, 5.2);
  const wall = o.syn ? '#efe6d3' : c.wall, roof = o.syn ? '#e2d6bd' : c.roof;
  if (o.two) {
    g.beginPath(); g.rect(X + 4, Y - 18, w - 8, 18); paint(g, shade(wall, -.06), [X + w - 10, Y - 18, 6, 18]);
    arch(g, X + 9, Y - 6, 4, 6.5); paint(g, '#3b2a1d'); arch(g, X + w - 13, Y - 6, 4, 6.5); paint(g, '#3b2a1d');
    g.beginPath(); g.roundRect(X + 3, Y - 25, w - 6, 8, 1.5); paint(g, roof, [X + 3, Y - 19, w - 6, 2], [X + 3, Y - 25, w - 6, 1.6]);
  }
  // telhado plano com parapeito
  g.beginPath(); g.roundRect(X, Y - 6, w, h - fh + 6, 2); paint(g, roof, [X, Y + h - fh - 3, w, 3], [X, Y - 6, w, 1.8]);
  g.strokeStyle = shade(roof, -.16); g.lineWidth = .5; g.beginPath(); g.roundRect(X + 2.2, Y - 3.8, w - 4.4, h - fh + 1.6, 1.2); g.stroke(); g.lineWidth = .7;
  if (!o.syn && !o.two && hsh(o.x, o.y, 8) < .55) { // esteira com linho secando no telhado
    const mx = X + 4 + hsh(o.x, o.y, 4) * (w - 16); g.beginPath(); g.roundRect(mx, Y - 1, 9, 5, 1); paint(g, '#c9a96e'); g.strokeStyle = '#a5844e'; g.lineWidth = .4; for (let i = 1; i < 9; i += 2) { g.beginPath(); g.moveTo(mx + i, Y - .6); g.lineTo(mx + i, Y + 3.6); g.stroke(); } g.lineWidth = .7;
  }
  // parede da frente
  g.beginPath(); g.rect(X, Y + h - fh, w, fh); paint(g, wall, [X + w - 4, Y + h - fh, 4, fh], [X, Y + h - fh, w, 1.4]);
  if (!o.syn) stones(g, X, Y + h - fh + 1.5, w, fh - 3, wall, sd);
  else { for (let i = 5; i < w - 3; i += 8) { g.beginPath(); g.roundRect(X + i, Y + h - fh + 2, 2.6, fh - 3, 1); paint(g, '#faf5ea', [X + i + 1.6, Y + h - fh, 1, fh]); } }
  const dx = X + Math.floor(o.w / 2) * 16 + (o.w % 2 ? 4 : -4);
  arch(g, dx - 1, Y + h, 10, 13); paint(g, shade(wall, -.22));
  arch(g, dx, Y + h, 8, 11.5); paint(g, '#5a3d26', [dx + 5, Y + h - 12, 3, 12]);
  g.strokeStyle = '#3e2a1a'; g.lineWidth = .4; g.beginPath(); g.moveTo(dx + 2.7, Y + h - 9); g.lineTo(dx + 2.7, Y + h); g.moveTo(dx + 5.3, Y + h - 9); g.lineTo(dx + 5.3, Y + h); g.stroke(); g.lineWidth = .7;
  const lit = isNight() && hsh(o.x, o.y, 9) < .5;
  if (o.w > 2) for (const wx of [X + 4, X + w - 8]) { arch(g, wx, Y + h - 6, 4, 5); paint(g, lit ? '#ffcf6a' : '#2e2016'); }
  if (!o.syn && !o.two && o.w > 2 && hsh(o.x, o.y, 6) < .5) { // escada externa para o terraço
    g.fillStyle = shade(wall, -.12); g.strokeStyle = ink(wall); g.lineWidth = .5;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.rect(X + w - 3.2 - i * 1.6, Y + h - 3 - i * 2.6, 3.2 + i * 1.6, 2.6); g.fill(); g.stroke(); }
    g.lineWidth = .7;
  }
}
function drawBig(g, o) {
  const X = o.x * 16, Y = o.y * 16, w = o.w * 16, h = o.h * 16;
  g.lineJoin = 'round'; g.lineWidth = .8;
  if (o.k === 'temple') {
    softShadow(g, X - 4, Y + h - 3, w + 12, 7);
    g.beginPath(); g.rect(X - 6, Y - 34, w + 12, h + 4); paint(g, '#efe7d3', [X + w - 2, Y - 34, 8, h + 4], [X - 6, Y - 34, w + 12, 3]);
    for (let i = 0; i < w + 8; i += 6) { g.beginPath(); g.rect(X - 4 + i, Y - 40, 3.4, 5); paint(g, '#e6dcc4'); }
    g.beginPath(); g.rect(X - 6, Y - 36, w + 12, 3); paint(g, '#d4b04e', null, [X - 6, Y - 36, w + 12, 1]);
    g.beginPath(); g.rect(X - 6, Y + h - 30, w + 12, 30); paint(g, '#ddd2b8', [X + w - 2, Y + h - 30, 8, 30]);
    g.beginPath(); g.rect(X - 6, Y + h - 32, w + 12, 2.4); paint(g, '#d4b04e');
    for (let i = 0; i < 7; i++) { const cx = X - 3 + i * ((w + 4) / 6); g.beginPath(); g.roundRect(cx, Y + h - 29, 3.6, 27, 1); paint(g, '#fbf7ec', [cx + 2.4, Y + h - 30, 1.4, 30]); g.beginPath(); g.rect(cx - .8, Y + h - 30, 5.2, 1.8); paint(g, '#efe4c8'); }
    arch(g, X + w / 2 - 8, Y + h, 16, 26); paint(g, '#d4b04e'); arch(g, X + w / 2 - 6.5, Y + h, 13, 24); paint(g, '#5a3a24', [X + w / 2 + 2, Y + h - 24, 4.5, 24]);
  } else if (o.k === 'fort' || o.k === 'palace') {
    const wc = o.k === 'fort' ? '#b8a27e' : '#ddd0b0', rc = o.k === 'fort' ? '#a48e6a' : '#cbbd9a';
    softShadow(g, X + 2, Y + h - 3, w + 4, 6);
    g.beginPath(); g.roundRect(X, Y - 10, w, h - 12, 2); paint(g, rc, [X, Y + h - 26, w, 4], [X, Y - 10, w, 2]);
    g.beginPath(); g.rect(X, Y + h - 22, w, 22); paint(g, wc, [X + w - 5, Y + h - 22, 5, 22]); stones(g, X, Y + h - 20, w, 18, wc, X);
    if (o.k === 'fort') {
      for (const tx of [X - 4, X + w - 8]) { g.beginPath(); g.rect(tx, Y - 22, 12, h + 22); paint(g, shade(wc, -.08), [tx + 8, Y - 22, 4, h + 22], [tx, Y - 22, 12, 2]); for (let i = 0; i < 3; i++) { g.beginPath(); g.rect(tx + i * 4.4, Y - 25, 3, 3.4); paint(g, shade(wc, -.08)); } }
      g.beginPath(); g.roundRect(X + w / 2 - 3.5, Y + h - 21, 7, 10, 1); paint(g, '#9b2f2a', [X + w / 2 + 1.5, Y + h - 21, 2, 10]); g.fillStyle = '#d4b04e'; g.beginPath(); g.arc(X + w / 2, Y + h - 17.6, 1.3, 0, TAU); g.fill();
    } else for (let i = 4; i < w - 2; i += 10) { g.beginPath(); g.roundRect(X + i, Y + h - 20, 3.4, 18, 1); paint(g, '#f6f0e4', [X + i + 2.2, Y + h - 20, 1.2, 18]); }
    arch(g, X + w / 2 - 5, Y + h, 10, 15); paint(g, '#3b2a1d');
  } else if (o.k === 'tomb' || o.k === 'tomb2' || o.k === 'stable') {
    softShadow(g, X - 4, Y + h - 3, w + 10, 6);
    g.beginPath(); g.moveTo(X - 5, Y + h); g.bezierCurveTo(X - 6, Y + h - 22, X + w * .3, Y + h - 30 - w * .1, X + w / 2 + 2, Y + h - 28); g.bezierCurveTo(X + w + 6, Y + h - 26, X + w + 8, Y + h - 10, X + w + 5, Y + h); g.closePath();
    paint(g, '#9a8d79', [X + w * .6, Y + h - 32, w, 34], [X, Y + h - 26, w * .4, 4]);
    g.strokeStyle = '#6e6252'; g.lineWidth = .5; g.beginPath(); g.moveTo(X + 2, Y + h - 16); g.quadraticCurveTo(X + 6, Y + h - 19, X + 9, Y + h - 17); g.moveTo(X + w - 4, Y + h - 20); g.lineTo(X + w, Y + h - 15); g.stroke(); g.lineWidth = .8;
    if (o.k === 'stable') {
      arch(g, X + w / 2 - 10, Y + h, 20, 18); paint(g, '#2e241b');
      g.beginPath(); g.roundRect(X + w / 2 - 7, Y + h - 6.5, 14, 5.5, 1.5); paint(g, '#8a6a40'); g.fillStyle = '#d9b874'; g.beginPath(); g.ellipse(X + w / 2, Y + h - 6.4, 6.2, 1.6, 0, 0, TAU); g.fill();
      if (G.f.bebe) { g.beginPath(); g.ellipse(X + w / 2 + .5, Y + h - 7.6, 3.2, 1.6, 0, 0, TAU); paint(g, '#f2ead8'); g.beginPath(); g.arc(X + w / 2 - 2.6, Y + h - 8, 1.3, 0, TAU); paint(g, '#d9a07a'); }
    } else {
      arch(g, X + w / 2 - 6, Y + h, 12, 15); paint(g, '#1e1813');
      const open = o.id && G.f['aberto_' + o.id], sx = X + w / 2 + (open ? 15 : 0);
      g.beginPath(); g.arc(sx, Y + h - 8, 8, 0, TAU); paint(g, '#a89b86', [sx + 2, Y + h - 16, 7, 16], [sx - 6, Y + h - 14, 4, 3]);
      g.beginPath(); g.arc(sx, Y + h - 8, 2.4, 0, TAU); g.strokeStyle = '#7d705e'; g.stroke();
    }
  }
}
function drawObj(g, o) {
  const X = o.x * 16, Y = o.y * 16;
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = .7;
  switch (o.k) {
    case 'house': drawHouse(g, o); break;
    case 'temple': case 'fort': case 'palace': case 'tomb': case 'tomb2': case 'stable': drawBig(g, o); break;
    case 'olive': case 'tree': case 'palm': case 'syc': case 'cypress': case 'tam': case 'bush': case 'dbush': case 'rock': case 'fig': case 'figdry':
      g.drawImage(treeSprite(o.k, (hsh(o.x, o.y, 12) * 3) | 0), X - 9, Y - 24, 34, 40); break;
    case 'well':
      softShadow(g, X, Y + 12.4, 18, 4);
      g.beginPath(); g.moveTo(X + 1, Y + 7); g.lineTo(X + 1, Y + 13); g.quadraticCurveTo(X + 8, Y + 16, X + 15, Y + 13); g.lineTo(X + 15, Y + 7); g.closePath(); paint(g, '#a89880', [X + 11, Y + 6, 5, 10]);
      stones(g, X + 1, Y + 8.5, 14, 5, '#a89880', X + Y);
      g.beginPath(); g.ellipse(X + 8, Y + 7, 7, 2.8, 0, 0, TAU); paint(g, '#c4b59c'); g.beginPath(); g.ellipse(X + 8, Y + 7, 5, 1.8, 0, 0, TAU); paint(g, '#2a4048');
      trunk(g, [[X + 1.6, Y + 7.5], [X + 1.6, Y - 6]], 1.4, '#6b4a2a'); trunk(g, [[X + 14.4, Y + 7.5], [X + 14.4, Y - 6]], 1.4, '#6b4a2a'); trunk(g, [[X + .6, Y - 6], [X + 15.4, Y - 6]], 1.4, '#6b4a2a');
      g.strokeStyle = '#c9b48a'; g.lineWidth = .4; g.beginPath(); g.moveTo(X + 8, Y - 6); g.lineTo(X + 8, Y + 4); g.stroke();
      g.beginPath(); g.roundRect(X + 6.6, Y + 2.4, 2.8, 2.6, .6); g.lineWidth = .5; paint(g, '#8a6440'); break;
    case 'boat': {
      g.fillStyle = 'rgba(0,30,40,.2)'; g.beginPath(); g.ellipse(X + 8, Y + 11, 21, 3, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(X - 13, Y + 3); g.lineTo(X + 29, Y + 3); g.quadraticCurveTo(X + 27, Y + 11, X + 20, Y + 11.4); g.lineTo(X - 5, Y + 11.4); g.quadraticCurveTo(X - 12, Y + 11, X - 13, Y + 3); g.closePath();
      paint(g, '#6b4a2c', [X - 13, Y + 8, 42, 4], [X - 13, Y + 3, 42, 1.6]);
      g.strokeStyle = '#4a3220'; g.lineWidth = .4; g.beginPath(); g.moveTo(X - 10, Y + 6.4); g.lineTo(X + 26, Y + 6.4); g.stroke();
      g.beginPath(); g.roundRect(X - 7, Y + 3.6, 30, 3, 1); paint(g, '#4a3220');
      trunk(g, [[X + 8, Y + 4], [X + 8, Y - 19]], 1.4, '#5a3c22');
      g.beginPath(); g.moveTo(X + 9, Y - 17); g.quadraticCurveTo(X + 17, Y - 12, X + 18, Y - 4); g.lineTo(X + 9, Y - 3); g.closePath(); g.lineWidth = .6; paint(g, '#e2d6b8', [X + 14, Y - 17, 6, 14]); break;
    }
    case 'booth':
      g.beginPath(); g.roundRect(X - 1, Y + 4, 18, 9, 1); paint(g, '#7a5a3a', [X - 1, Y + 10, 18, 3], [X - 1, Y + 4, 18, 1.6]);
      trunk(g, [[X + .6, Y + 5], [X + .6, Y - 8]], 1.3, '#5a3a24'); trunk(g, [[X + 15.4, Y + 5], [X + 15.4, Y - 8]], 1.3, '#5a3a24');
      g.beginPath(); g.moveTo(X - 3, Y - 6); g.lineTo(X + 19, Y - 6); g.lineTo(X + 18, Y - 11); g.lineTo(X - 2, Y - 11); g.closePath(); paint(g, '#b8473a');
      g.fillStyle = '#e8dcc0'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(X - 1.6 + i * 4.4, Y - 11); g.lineTo(X + .6 + i * 4.4, Y - 11); g.lineTo(X + .6 + i * 4.4 - .2, Y - 6); g.lineTo(X - 1.8 + i * 4.4, Y - 6); g.fill(); }
      for (const [cx, cy] of [[X + 5, Y + 3.4], [X + 10, Y + 3.2], [X + 7.4, Y + 2.6]]) { g.beginPath(); g.arc(cx, cy, 1.2, 0, TAU); g.lineWidth = .4; paint(g, '#e2bf52'); } break;
    case 'rack':
      trunk(g, [[X + 1, Y + 12], [X + 1, Y - 6]], 1.3, '#6b4a2a'); trunk(g, [[X + 23, Y + 12], [X + 23, Y - 6]], 1.3, '#6b4a2a'); trunk(g, [[X, Y - 6], [X + 24, Y - 6]], 1, '#6b4a2a');
      for (let i = 3; i < 22; i += 4) { g.beginPath(); g.moveTo(X + i + 1, Y - 5.6); g.quadraticCurveTo(X + i + 2.6, Y - 2, X + i + 1, Y + 1.6); g.quadraticCurveTo(X + i - .4, Y - 2, X + i + 1, Y - 5.6); g.lineWidth = .5; paint(g, '#b8b0a0', [X + i + 1.2, Y - 6, 2, 8]); } break;
    case 'fire': {
      g.fillStyle = 'rgba(40,28,18,.25)'; g.beginPath(); g.ellipse(X + 8, Y + 12.4, 8, 2.4, 0, 0, TAU); g.fill();
      trunk(g, [[X + 2.4, Y + 12.6], [X + 13.6, Y + 10]], 1.8, '#5a4030'); trunk(g, [[X + 2.8, Y + 10], [X + 13.4, Y + 12.8]], 1.8, '#6a4a36');
      const f = Math.sin(NOW / 90 + o.x) * 1.2, f2 = Math.cos(NOW / 70 + o.y) * .8;
      const gr = g.createRadialGradient(X + 8, Y + 7, 1, X + 8, Y + 7, 14); gr.addColorStop(0, 'rgba(255,190,90,.35)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(X - 6, Y - 7, 28, 28);
      g.beginPath(); g.moveTo(X + 3.4, Y + 11); g.quadraticCurveTo(X + 3 + f2, Y + 4, X + 8 + f, Y - 1 + f); g.quadraticCurveTo(X + 13 + f2, Y + 4, X + 12.6, Y + 11); g.closePath(); g.fillStyle = '#e8702a'; g.fill();
      g.beginPath(); g.moveTo(X + 5.6, Y + 11); g.quadraticCurveTo(X + 5.4, Y + 6, X + 8 + f * .6, Y + 3 + f); g.quadraticCurveTo(X + 10.6, Y + 6, X + 10.4, Y + 11); g.closePath(); g.fillStyle = '#ffd16a'; g.fill(); break;
    }
    case 'jar':
      softShadow(g, X + 2.4, Y + 12.6, 12, 2.8);
      g.beginPath(); g.moveTo(X + 4, Y + 1.4); g.lineTo(X + 12, Y + 1.4); g.quadraticCurveTo(X + 14.6, Y + 7, X + 12.4, Y + 13.6); g.lineTo(X + 3.6, Y + 13.6); g.quadraticCurveTo(X + 1.4, Y + 7, X + 4, Y + 1.4); g.closePath();
      paint(g, '#bdb29c', [X + 10, Y, 5, 15], [X + 4.4, Y + 2, 1.6, 10]);
      g.beginPath(); g.ellipse(X + 8, Y + 1.4, 4.6, 1.3, 0, 0, TAU); paint(g, (o.full || G.f[o.id]) ? (G.f.vinho ? '#7a1f3a' : '#4fa3b0') : '#4a4034', null, null, '#8a7f6a'); break;
    case 'basket':
      g.beginPath(); g.moveTo(X + 2.6, Y + 7); g.lineTo(X + 13.4, Y + 7); g.lineTo(X + 12.2, Y + 14); g.lineTo(X + 3.8, Y + 14); g.closePath(); paint(g, '#a5814a', [X + 9.6, Y + 7, 4, 7]);
      g.strokeStyle = '#7d6034'; g.lineWidth = .4; for (let y = 9; y < 14; y += 2) { g.beginPath(); g.moveTo(X + 3, Y + y); g.lineTo(X + 13, Y + y); g.stroke(); }
      for (const cx of [5.6, 8, 10.4]) { g.beginPath(); g.ellipse(X + cx, Y + 6.4, 1.6, 1.1, 0, 0, TAU); g.lineWidth = .4; paint(g, '#e3b867'); } break;
    case 'branch':
      g.strokeStyle = '#4f7d34'; g.lineWidth = .7; g.beginPath(); g.moveTo(X + 2, Y + 12); g.quadraticCurveTo(X + 8, Y + 9, X + 14, Y + 11); g.stroke();
      g.lineWidth = .5; for (let i = 0; i < 6; i++) { const x = X + 4 + i * 1.8, y = Y + 10.6 - Math.sin(i / 5 * 3) * 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1, y - 2.4); g.moveTo(x, y); g.lineTo(x + .6, y + 2.2); g.stroke(); } break;
    case 'table':
      softShadow(g, X + 1, Y + 11, 22, 3);
      g.beginPath(); g.roundRect(X, Y + 4.6, 22, 7, 1.2); paint(g, '#7a5a3a', [X, Y + 9, 22, 3], [X, Y + 4.6, 22, 1.8]);
      for (let i = 3; i < 20; i += 4.4) { g.beginPath(); g.arc(X + i, Y + 5, .9, 0, TAU); g.lineWidth = .3; paint(g, '#e2bf52'); }
      if (o.over) { g.beginPath(); g.rect(X, Y + 9, 22, 4); g.lineWidth = .6; paint(g, '#6a4c30'); } break;
    case 'cage':
      g.beginPath(); g.roundRect(X + 2, Y + 3, 12, 10, 2); paint(g, '#8a6a40', [X + 10, Y + 3, 4, 10]);
      ellP(g, X + 6, Y + 8, 2.2, 1.6); paint(g, '#f2efe6'); ellP(g, X + 10.4, Y + 7.4, 2, 1.5); paint(g, '#f2efe6');
      g.strokeStyle = '#5a4026'; g.lineWidth = .5; for (let i = 3.4; i < 14; i += 2.6) { g.beginPath(); g.moveTo(X + i, Y + 3.4); g.lineTo(X + i, Y + 12.6); g.stroke(); } break;
    case 'cross':
      softShadow(g, X + 1, Y + 12.6, 16, 3.4);
      g.beginPath(); g.rect(X + 7, Y - 42, 4, 56); paint(g, '#6a4a2e', [X + 9.6, Y - 42, 1.4, 56], [X + 7, Y - 42, 1, 56]);
      g.beginPath(); g.rect(X - 4, Y - 34, 26, 4); paint(g, '#6a4a2e', [X - 4, Y - 31.4, 26, 1.4]);
      if (o.titulus) { g.beginPath(); g.rect(X + 3, Y - 47.6, 12, 5); g.lineWidth = .5; paint(g, '#e8dcc0'); g.strokeStyle = '#5a4026'; g.lineWidth = .35; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X + 4.4, Y - 46.4 + i * 1.3); g.lineTo(X + 13.6 - i, Y - 46.4 + i * 1.3); g.stroke(); } } break;
    case 'grave': g.beginPath(); g.roundRect(X + 2, Y + 4, 12, 9, 2); paint(g, '#e8e2d4', [X + 10, Y + 4, 4, 9]); break;
    case 'cloths':
      g.beginPath(); g.moveTo(X + 1.6, Y + 9); g.quadraticCurveTo(X + 7, Y + 7, X + 13, Y + 9); g.lineTo(X + 13, Y + 11.4); g.quadraticCurveTo(X + 7, Y + 10, X + 1.6, Y + 11.4); g.closePath(); paint(g, '#f2ece0');
      g.beginPath(); g.roundRect(X + 10.6, Y + 3, 4.4, 3.4, 1); paint(g, '#f2ece0'); break;
    case 'coin': g.beginPath(); g.ellipse(X + 8, Y + 10.4, 2.2, 1.5, 0, 0, TAU); g.lineWidth = .5; paint(g, '#e8c45a', null, [X + 6.4, Y + 9, 1.4, .8]); break;
    case 'mark': { const b = Math.sin(NOW / 200) * 2; g.fillStyle = '#40c4b6'; g.save(); g.translate(X + 8, Y - 4 + b); g.rotate(.785); g.fillRect(-2.2, -2.2, 4.4, 4.4); g.restore(); break; }
  }
}

/* ---------------- estado ---------------- */
const G = {
  mode: 'title', name: 'Tobias', fem: 0, q: 0, s: 0, f: {}, c: {}, v: { fe: 0, amor: 0, hum: 0 }, coins: 3,
  inv: { pao: 1, peixe: 0, oleo: 0 }, disc: {}, ev: {}, side: {}, track: 'main', time: 1320, day: 1, px: 0, py: 0, dir: 0,
};
const PL = { x: 108, y: 220, dir: 0, fr: 0, ft: 0, moving: false, trail: [], spd: 5.4, head: 180 };
let CAM = { x: 100, y: 200 }, SHAKE = 0, FLASH = 0, FADE = 0, FADET = 0, DARKX = 0, DARKT = 0, WEATHER = null, INSIDE = null, MINI = null;
const NPCS = [], DYN = [], FX = [];
let BUSY = false;

/* aparência do jogador (escolhida no criador) */
const PLOOK = {
  skin: ['#e3b98f', '#cf9a6c', '#b98358', '#9c6a42', '#7d5032', '#5c3a22'],
  hair: ['#1c1410', '#3b2a1c', '#6a4a2e', '#9a6a3a', '#c9a06a', '#8a8580'],
  hs: [['curto', 'Curto'], ['longo', 'Longo'], ['cacheado', 'Cacheado'], ['preso', 'Preso'], ['raspado', 'Raspado']],
  bs: [['cheia', 'Cheia'], ['curta', 'Curta'], ['', 'Sem barba']],
  robe: ['#4d6a78', '#8a6a4a', '#6f7d4e', '#9a4e3a', '#5b4d3c', '#c9b48e', '#6a4a6a', '#3f5a6e'],
  sash: ['#c9b27a', '#a5523a', '#4a6a8a', '#6a4a2a', '#e8dcc0'],
  head: [['pano', 'Pano'], ['veu', 'Véu'], ['', 'Nada']],
  hc: ['#e8dcc0', '#c9b48e', '#b9653f', '#5a6e9a', '#d0b070', '#6a8a6a'],
  build: [[0, 'Esguio'], [1, 'Robusto']],
  h: [[.94, 'Baixo'], [1, 'Médio'], [1.06, 'Alto']],
};
function defLook(fem) {
  return fem ? { skin: '#b98358', hair: '#2a1d14', hs: 'longo', bs: '', robe: '#8a6a4a', sash: '#c9b27a', head: 'veu', hc: '#5a6e9a', build: 0, h: 1 }
    : { skin: '#b98358', hair: '#2a1d14', hs: 'curto', bs: 'cheia', robe: '#4d6a78', sash: '#c9b27a', head: 'pano', hc: '#e8dcc0', build: 0, h: 1 };
}
let PLK = '', PLV = null;
function lookFrom(P, fem, kid) {
  const b = { robe: P.robe, sash: P.sash, skin: P.skin, hair: P.hair, hs: P.hs, build: P.build, h: P.h };
  if (fem) b.f = 1;
  if (P.head === 'veu') b.veil = P.hc; else if (P.head === 'pano') b.cover = P.hc;
  if (!fem && !kid && P.bs) { b.beard = 1; b.bs = P.bs; }
  if (kid) b.kid = 1;
  return b;
}
function playerLook() {
  const P = G.look || defLook(G.fem), k = JSON.stringify(P) + G.fem + !!G.f.crianca;
  if (k !== PLK) { PLK = k; PLV = lookFrom(P, G.fem, !!G.f.crianca); }
  return PLV;
}

/* ---------------- entrada ---------------- */
const KEYS = new Set(); let JOY = { x: 0, y: 0, on: false }, HOLD = false;
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  KEYS.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'e' || k === ' ' || k === 'enter') onAction();
  else if (k === 'j') togglePanel('diario');
  else if (k === 'm') togglePanel('mapa');
  else if (k === 'escape') closePanel();
  else if (/^[1-4]$/.test(k) && CHOICE) pickChoice(+k - 1);
  else if ((k === 'arrowdown' || k === 'arrowup') && CHOICE) moveChoice(k === 'arrowdown' ? 1 : -1);
});
addEventListener('keyup', e => KEYS.delete(e.key.toLowerCase()));
addEventListener('blur', () => { KEYS.clear(); HOLD = false; });
function inputVec() {
  let x = 0, y = 0;
  if (KEYS.has('a') || KEYS.has('arrowleft')) x--; if (KEYS.has('d') || KEYS.has('arrowright')) x++;
  if (KEYS.has('w') || KEYS.has('arrowup')) y--; if (KEYS.has('s') || KEYS.has('arrowdown')) y++;
  if (JOY.on) { x = JOY.x; y = JOY.y; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x, y, run: KEYS.has('shift') || (JOY.on && Math.hypot(JOY.x, JOY.y) > .92) };
}
const holding = () => HOLD || KEYS.has(' ') || KEYS.has('e');
{
  const joy = $('joy'), knob = joy.querySelector('i'); let jid = null;
  const setJ = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } JOY = { x: dx, y: dy, on: true }; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); setJ(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) setJ(e); });
  const end = e => { if (e.pointerId === jid) { jid = null; JOY = { x: 0, y: 0, on: false }; knob.style.transform = ''; } };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  const act = $('act');
  act.addEventListener('pointerdown', e => { e.preventDefault(); HOLD = true; onAction(); });
  act.addEventListener('pointerup', () => HOLD = false); act.addEventListener('pointerleave', () => HOLD = false);
  cv.addEventListener('pointerdown', e => {
    if (MINI && MINI.click) { MINI.click(e.clientX, e.clientY); return; }
    if (G.mode === 'scene' && !CHOICE) advanceDlg();
  });
  $('dlg').addEventListener('click', e => { if (!e.target.closest('button')) advanceDlg(); });
}
function onAction() {
  ac();
  if (G.mode === 'title') return;
  if (PANEL) return;
  if (MINI) { MINI.act && MINI.act(); return; }
  if (G.mode === 'scene') { if (!CHOICE) advanceDlg(); return; }
  if (G.mode === 'play') interact();
}

/* ---------------- áudio ---------------- */
let AC = null, MUTED = false, AMB = 0;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === 'suspended') AC.resume().catch(() => { }); return AC; }
function pluck(f, t0 = 0, dur = 1.4, vol = .14, type = 'triangle') {
  const a = AC; if (!a || MUTED) return;
  const t = a.currentTime + t0, o = a.createOscillator(), g = a.createGain(), fl = a.createBiquadFilter();
  o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 7, t); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(fl); fl.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
const SCALE = [146.83, 155.56, 185, 196, 220, 233.08, 261.63, 293.66];
function chime(seq, gap = .16, vol = .12) { seq.forEach((n, i) => pluck(SCALE[n % 8] * (2 ** (1 + Math.floor(n / 8))), i * gap, 1.8, vol)); }
function noiseBurst(dur, freq, vol) {
  const a = AC; if (!a || MUTED) return;
  const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(a.destination); s.start();
}
function sfx(k) {
  if (!AC || MUTED) return;
  if (k === 'galo') { const a = AC, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(600, t); o.frequency.linearRampToValueAtTime(900, t + .15); o.frequency.linearRampToValueAtTime(820, t + .6); o.frequency.linearRampToValueAtTime(500, t + 1.1); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + 1.2); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 1.3); }
  else if (k === 'trovao') noiseBurst(2.5, 180, .5);
  else if (k === 'agua') noiseBurst(.35, 1200, .15);
  else if (k === 'passo') noiseBurst(.06, 600, .05);
  else if (k === 'moeda') { pluck(1318, 0, .3, .08, 'square'); pluck(1760, .06, .4, .06, 'square'); }
  else if (k === 'ok') chime([0, 2, 4, 7], .1, .1);
  else if (k === 'missao') chime([0, 4, 7, 9, 11], .18, .12);
  else if (k === 'descoberta') chime([4, 7, 11], .22, .1);
  else if (k === 'gloria') chime([7, 9, 11, 12, 14, 16, 14, 12], .2, .1);
}
function ambient(dt) {
  if (!AC || MUTED || G.mode === 'title') return;
  AMB -= dt; if (AMB > 0) return;
  AMB = 2.5 + Math.random() * 4.5;
  const n = [0, 2, 3, 4, 5, 7][Math.random() * 6 | 0]; pluck(SCALE[n] * (Math.random() < .5 ? 1 : 2), 0, 2.4, .035);
  if (Math.random() < .3) pluck(SCALE[(n + 2) % 8], .4, 2.4, .025);
}

/* ---------------- tempo ---------------- */
function isNight() { const t = G.time; return t > 1170 || t < 330; }
function darkness() {
  const t = G.time; let d;
  if (t < 300) d = 1; else if (t < 420) d = 1 - (t - 300) / 120; else if (t < 1080) d = 0; else if (t < 1200) d = (t - 1080) / 120; else d = 1;
  return d;
}
function clockText() {
  const t = Math.floor(G.time), h = Math.floor(t / 60), m = t % 60;
  const p = h < 5 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite';
  return `Dia ${G.day} · ${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')} · ${p}`;
}
function addTime(min) { G.time += min; while (G.time >= 1440) { G.time -= 1440; G.day++; } }

/* ---------------- NPCs ---------------- */
function mkNPC(o) { const n = Object.assign({ x: 0, y: 0, dir: 0, fr: 0, ft: 0, spd: 3.2, mode: 'stand', path: null, trail: [], tag: 'amb', fi: 0 }, o); NPCS.push(n); return n; }
const npc = id => NPCS.find(n => n.id === id);
function pos(pl, dx = 0, dy = 0) {
  if (Array.isArray(pl)) return [pl[0] + dx, pl[1] + dy];
  if (pl === '@') return [PL.x + dx, PL.y + dy];
  if (PLACES[pl]) return placePos(pl, dx, dy);
  const n = npc(pl); if (n) return [n.x + dx, n.y + dy];
  const d = DYN.find(o => o.id === pl); if (d) return [d.x + .5 + dx, d.y + .5 + dy];
  return [PL.x, PL.y];
}
function expandCast(list) {
  const out = [];
  for (const e of list) {
    const [idb, pl, dx = 0, dy = 0, o = {}] = e, p = pos(pl, dx, dy);
    if (idb === 'disc') {
      const nd = o.n != null ? o.n : (G.f.nd || 0);
      DISC.slice(0, nd).filter(d => !(o.not || []).includes(d)).forEach((d, i) => {
        const a = i * .62 + 1.9, r = 2 + (i % 3) * .7;
        out.push({ id: d, base: d, pos: [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r * .8], o: Object.assign({ follow: o.follow === undefined ? 'jesus' : o.follow }, o.each || {}), fi: i });
      });
    } else if (idb === 'crowd') {
      const n = o.n || 10, r = o.r || 4;
      for (let i = 0; i < n; i++) {
        const a = hsh(i, n, 7 + (o.seed || 0)) * 6.283, d = Math.sqrt(hsh(i, n, 8 + (o.seed || 0))) * r + (o.min || 0);
        let px = p[0] + Math.cos(a) * d, py = p[1] + Math.sin(a) * d * .75; if (blockedAt(px, py)) [px, py] = nearestFree(px, py);
        out.push({ id: (o.pre || 'povo') + i, base: '', pos: [px, py], o: Object.assign({ wander: o.still ? 0 : .7, seed: i * 13 + (o.seed || 0) * 7 + 1, name: o.name || 'Multidão', lines: o.lines }, o.each || {}), fi: i });
      }
    } else { const [id, base] = idb.split(':'); out.push({ id, base: base || id, pos: p, o, fi: o.fi || 0 }); }
  }
  return out;
}
function applyCast(tag, list) {
  const want = expandCast(list), ids = new Set(want.map(e => e.id));
  for (let i = NPCS.length - 1; i >= 0; i--) { const n = NPCS[i]; if (n.tag === tag && !ids.has(n.id)) NPCS.splice(i, 1); }
  for (const e of want) {
    let n = NPCS.find(m => m.id === e.id && m.tag === tag);
    const [x, y] = e.pos, o = e.o;
    if (!n) n = mkNPC({ id: e.id, tag, x, y });
    else if (o.walk && Math.hypot(n.x - x, n.y - y) > .5 && Math.hypot(PL.x - n.x, PL.y - n.y) < 30) walkTo(n, x, y);
    else if (!o.follow || Math.hypot(n.x - x, n.y - y) > 25) { n.x = x; n.y = y; n.path = null; }
    n.base = e.base;
    n.look = o.look || LOOKS[e.base] || randLook(o.seed || hsh(e.id.length, e.id.charCodeAt(0), 3) * 1000 | 0, o);
    n.name = o.name || (SPK[e.base] && SPK[e.base].n) || 'Morador';
    n.k = o.k || null; n.follow = o.follow || null; n.fi = e.fi; n.mode = o.follow ? 'follow' : o.wander ? 'wander' : 'stand';
    n.home = { x, y }; n.wr = o.wander || 0; if (o.dir != null) n.dir = o.dir; n.glow = o.glow; n.sit = o.sit; n.ride = o.ride; n.lines = o.lines;
    n.carry = o.carry; n.lie = o.lie; n.pray = o.pray; n.arms = o.arms; n.blind = o.blind; n.lead = o.lead; n.spd = o.spd || (o.follow ? 4.6 : 3.2); n.hidden = o.hidden; n.alpha = o.alpha;
    n.talk = o.talk || null; n.noface = o.noface; n.up = o.up || 0; n.torch = o.torch;
  }
}
function walkTo(n, x, y, cb) {
  const p = astar(n.x, n.y, x, y);
  if (!p) { n.x = x; n.y = y; n.path = null; cb && cb(); return; }
  p.push([x, y]); n.path = p; n.onArrive = cb || null;
}
function walkWait(n, x, y, maxMs = 20000) { return new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; walkTo(n, x, y, fin); setTimeout(() => { if (!done) { n.x = x; n.y = y; n.path = null; fin(); } }, maxMs); }); }
function updNPC(n, dt) {
  let tx = null, ty = null, sp = n.spd;
  if (n.path && n.path.length) {
    if (n.lead && Math.hypot(PL.x - n.x, PL.y - n.y) > 7) { n.moving = false; n.fr = 0; faceTo(n, PL.x, PL.y); return; }
    const p = n.path[0]; tx = p[0]; ty = p[1];
    if (Math.hypot(tx - n.x, ty - n.y) < .2) { n.path.shift(); if (!n.path.length) { n.path = null; const cb = n.onArrive; n.onArrive = null; cb && cb(); } }
  } else if (n.mode === 'follow') {
    const L = n.follow === '@' ? PL : npc(n.follow);
    if (L) {
      const d = Math.hypot(L.x - n.x, L.y - n.y);
      if (d > 26) { const [fx, fy] = nearestFree(L.x - 1 + Math.random() * 2, L.y + 1); n.x = fx; n.y = fy; }
      const lag = (n.fi + 1) * 4, tr = L.trail;
      if (L.moving && tr.length > lag) { const p = tr[tr.length - 1 - lag]; tx = p[0]; ty = p[1]; sp = Math.max(sp, (L === PL ? (PL.run ? 8 : 5.4) : (L.spd || 4)) * 1.08); }
      else {
        const a = n.fi * 2.39996 + 1.2, r = 1.5 + (n.fi % 3) * .75; tx = L.x + Math.cos(a) * r; ty = L.y + Math.sin(a) * r * .8;
        if (Math.hypot(tx - n.x, ty - n.y) < .5 || blockedAt(tx, ty)) { tx = null; if (!n.noface) faceTo(n, L.x, L.y); }
      }
    }
  } else if (n.mode === 'wander' && n.wr > 0) {
    n.wt = (n.wt || 0) - dt;
    if (n.wt <= 0) { n.wt = 2 + Math.random() * 4; n.wx = null; if (Math.random() < .6) { const a = Math.random() * 6.283, r = n.wr * Math.random(); const wx = n.home.x + Math.cos(a) * r, wy = n.home.y + Math.sin(a) * r; if (!blockedAt(wx, wy)) { n.wx = wx; n.wy = wy; } } }
    if (n.wx != null) { tx = n.wx; ty = n.wy; sp = 1.1; if (Math.hypot(tx - n.x, ty - n.y) < .1) { n.wx = null; tx = null; } }
  }
  if (tx != null) {
    const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy), s = Math.min(d, sp * dt);
    if (d > .001) {
      const nx = n.x + dx / d * s, ny = n.y + dy / d * s;
      if (n.mode === 'wander' && !n.path && blockedAt(nx, ny)) { n.wx = null; } else { n.x = nx; n.y = ny; }
      n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    }
    n.moving = true; n.ft += dt * sp; n.fr = (n.ft * 1.6 | 0) % 4;
  } else { n.moving = false; n.fr = 0; }
  if (n.moving) { const l = n.trail[n.trail.length - 1]; if (!l || Math.hypot(l[0] - n.x, l[1] - n.y) > .25) { n.trail.push([n.x, n.y]); if (n.trail.length > 120) n.trail.shift(); } }
}
function faceTo(n, x, y) { const dx = x - n.x, dy = y - n.y; n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }

/* A* sobre a grade */
function astar(sx, sy, gx, gy) {
  sx = Math.floor(sx); sy = Math.floor(sy); gx = Math.floor(gx); gy = Math.floor(gy);
  if (blockedT(gx, gy)) { const f = nearestFree(gx + .5, gy + .5); gx = Math.floor(f[0]); gy = Math.floor(f[1]); }
  if (blockedT(sx, sy)) { const f = nearestFree(sx + .5, sy + .5); sx = Math.floor(f[0]); sy = Math.floor(f[1]); }
  const N = W * H, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), cl = new Uint8Array(N);
  const hp = [], hf = [];
  const push = (i, f) => { hp.push(i); hf.push(f); let c = hp.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (hf[p] <= hf[c]) break; [hp[p], hp[c]] = [hp[c], hp[p]];[hf[p], hf[c]] = [hf[c], hf[p]]; c = p; } };
  const pop = () => { const top = hp[0], li = hp.pop(), lf = hf.pop(); if (hp.length) { hp[0] = li; hf[0] = lf; let c = 0; for (; ;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < hp.length && hf[l] < hf[m]) m = l; if (r < hp.length && hf[r] < hf[m]) m = r; if (m === c) break; [hp[m], hp[c]] = [hp[c], hp[m]];[hf[m], hf[c]] = [hf[c], hf[m]]; c = m; } } return top; };
  const s = sy * W + sx, goal = gy * W + gx; gs[s] = 0; push(s, 0); let it = 0;
  const cost = t => t === ROAD ? .45 : (t === PAVE || t === DIRT) ? .7 : t === SHAL ? 3 : t === MARSH ? 1.5 : 1;
  while (hp.length && it++ < 70000) {
    const c = pop(); if (c === goal) break; if (cl[c]) continue; cl[c] = 1;
    const cx = c % W, cy = (c / W) | 0;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k], nx = cx + dx, ny = cy + dy;
      if (blockedT(nx, ny)) continue; if (k > 3 && (blockedT(cx + dx, cy) || blockedT(cx, cy + dy))) continue;
      const ni = ny * W + nx, g = gs[c] + cost(MAP[ni]) * (k > 3 ? 1.414 : 1);
      if (g < gs[ni]) { gs[ni] = g; from[ni] = c; push(ni, g + Math.hypot(gx - nx, gy - ny) * .45); }
    }
  }
  if (from[goal] < 0 && goal !== s) return null;
  const pts = []; let c = goal; while (c !== s && c >= 0) { pts.push([c % W + .5, ((c / W) | 0) + .5]); c = from[c]; }
  pts.reverse();
  const out = []; for (let i = 0; i < pts.length; i++) if (i % 3 === 2 || i === pts.length - 1) out.push(pts[i]);
  return out;
}

/* ---------------- objetos dinâmicos de missão ---------------- */
function spawnItems(tag, list) {
  for (let i = DYN.length - 1; i >= 0; i--) if (DYN[i].tag === tag) DYN.splice(i, 1);
  for (const it of list) { const [k, pl, dx = 0, dy = 0, o = {}] = it; if (o.once && G.f[o.id]) continue; const [x, y] = pos(pl, dx, dy); DYN.push(Object.assign({ k, x: x - .5, y: y - .5, tag, id: o.id || (k + DYN.length) }, o)); }
}
const dyn = id => DYN.find(o => o.id === id);

/* ---------------- missões ---------------- */
const SIDEMAP = {}; SIDES.forEach(s => SIDEMAP[s.id] = s);
const QI = id => QUESTS.findIndex(q => q.id === id);
const mainQ = () => QUESTS[G.q];
const curStep = () => { const q = mainQ(); return q && q.steps[G.s]; };
function stepOf(tag) { if (tag === 'main') return curStep(); const id = tag.slice(5), s = SIDEMAP[id], d = G.side[id]; return s && d && !d.done ? s.steps[d.s] : null; }
function lastDefined(steps, s, key) { for (let i = s; i >= 0; i--) if (steps[i][key] !== undefined) return steps[i][key]; return undefined; }
function startStep(tag, restoring) {
  const q = tag === 'main' ? mainQ() : SIDEMAP[tag.slice(5)];
  const si = tag === 'main' ? G.s : G.side[tag.slice(5)].s;
  const st = q && q.steps[si];
  if (!st) return;
  const cast = restoring ? lastDefined(q.steps, si, 'cast') : st.cast;
  if (cast !== undefined) applyCast(tag, cast);
  const items = restoring ? lastDefined(q.steps, si, 'items') : st.items;
  if (items !== undefined) spawnItems(tag, items);
  if (restoring) for (let i = 0; i <= si; i++) if (q.steps[i].keep) q.steps[i].keep();
  if (st.time != null && !restoring) G.time = st.time;
  if (st.skip && st.skip()) { advanceTag(tag); return; }
  if (st.start) st.start(restoring);
  hud();
  if (st.auto) setTimeout(() => completeStep(st, tag), restoring ? 400 : 250);
  else if (!restoring && st.o) toast(fmt(st.o), 'obj');
}
async function completeStep(st, tag) {
  if (BUSY) return; BUSY = true;
  try { await runScene(st.sc); } catch (e) { console.error(e); }
  BUSY = false;
  if (G.f._repeat) { G.f._repeat = 0; hud(); return; }
  if (stepOf(tag) === st) advanceTag(tag);
}
function advanceTag(tag) {
  if (tag === 'main') {
    const q = mainQ(); G.s++;
    if (G.s >= q.steps.length) { finishQuest(q, tag); G.q++; G.s = 0; const nq = mainQ(); if (nq) { if (nq.act !== q.act) actCard(nq.act); else questCard(nq); } else { applyCast('main', []); } }
  } else {
    const id = tag.slice(5), d = G.side[id], S = SIDEMAP[id]; d.s++;
    if (d.s >= S.steps.length) { d.done = 1; finishQuest(S, tag); applyCast(tag, []); spawnItems(tag, []); if (G.track === id) G.track = 'main'; hud(); save(); return; }
  }
  save(); startStep(tag);
}
function finishQuest(q, tag) {
  (q.ev || []).forEach(e => unlock(e, 1));
  if (q.done) q.done();
  sfx('missao');
  banner('Missão concluída', q.title);
}
function questCard(q) { setTimeout(() => banner(ACTS[q.act].n, q.title), 1800); }
function actCard(a) { setTimeout(() => { banner(ACTS[a].n, ACTS[a].t, 1); }, 1400); }
function checkStep(st, tag) {
  if (!st || BUSY || G.mode !== 'play') return;
  let ok = false;
  if (st.go) { const [pl, dx, dy, r] = st.go, p = pos(pl, dx || 0, dy || 0); ok = Math.hypot(PL.x - p[0], PL.y - p[1]) < (r || 3); }
  if (st.cnt) ok = (G.c[st.cnt[0]] || 0) >= st.cnt[1];
  if (st.cond) ok = (st.go ? ok : true) && st.cond();
  if (st.need && !st.need()) ok = false;
  if (ok) completeStep(st, tag);
}
function stepTarget(st, tag) {
  if (!st) return null;
  if (st.mark) { const m = st.mark(); if (m) return m; }
  if (st.talk) { const n = NPCS.find(n => n.id === st.talk); if (n) return [n.x, n.y]; }
  if (st.use) { const d = dyn(st.use) || OBJS.find(o => o.id === st.use); if (d) return [d.x + (d.w || 1) / 2, d.y + (d.h || 1)]; }
  if (st.go) return pos(st.go[0], st.go[1] || 0, st.go[2] || 0);
  return null;
}
function trackTarget() { const tag = G.track === 'main' ? 'main' : 'side:' + G.track; return stepTarget(stepOf(tag), tag); }
function availSides() { return SIDES.filter(s => !G.side[s.id] && s.req()); }
function refreshGivers() {
  for (const s of SIDES) {
    const tag = 'giver:' + s.id, has = NPCS.some(n => n.tag === tag);
    const want = !G.side[s.id] && s.req();
    if (want && !has) applyCast(tag, [s.giver]); else if (!want && has) applyCast(tag, []);
  }
}
async function offerSide(s) {
  BUSY = true;
  await runScene(s.offer);
  const r = await runScene([{ c: [{ t: 'Aceitar a tarefa', ok: 1 }, { t: 'Agora não' }] }]);
  BUSY = false;
  if (LASTCHOICE && LASTCHOICE.ok) {
    G.side[s.id] = { s: 0 }; G.track = s.id; applyCast('giver:' + s.id, []);
    sfx('ok'); banner('Nova missão', s.title); startStep('side:' + s.id); save();
  }
}

/* ---------------- eventos dos evangelhos ---------------- */
const EVMAP = {}; EVENTS.forEach(e => EVMAP[e.id] = e);
function unlock(id, how) {
  if (!EVMAP[id] || G.ev[id]) return;
  G.ev[id] = how || 1;
  const e = EVMAP[id];
  toast(`${how === 2 ? 'Relato registrado' : 'Testemunhado'}: ${e.t} — ${e.r}`, 'ev');
  hud();
}
function gospelCount() {
  const tot = { Mt: 0, Mc: 0, Lc: 0, Jo: 0 }, got = { Mt: 0, Mc: 0, Lc: 0, Jo: 0 };
  for (const e of EVENTS) for (const g of ['Mt', 'Mc', 'Lc', 'Jo']) if (new RegExp('(^|; )' + g + ' ').test(e.r)) { tot[g]++; if (G.ev[e.id]) got[g]++; }
  return { tot, got };
}

/* ---------------- interação ---------------- */
let NEAR = null;
function findNear() {
  const fx = [0, -1, 1, 0][PL.dir] * .5, fy = [1, 0, 0, -1][PL.dir] * .5;
  let best = null, bd = 1.9;
  for (const n of NPCS) { if (n.hidden) continue; const d = Math.hypot(n.x - (PL.x + fx), n.y - (PL.y + fy)); if (d < bd) { bd = d; best = { t: 'npc', n }; } }
  for (const o of DYN) { if (o.done || o.k === 'mark') continue; const d = Math.hypot(o.x + .5 - (PL.x + fx), o.y + .6 - (PL.y + fy)); if (d < bd) { bd = d; best = { t: 'dyn', o }; } }
  const tx = Math.floor(PL.x), ty = Math.floor(PL.y);
  for (const k of [tx + ',' + ty]) { }
  for (const o of nearObjs(PL.x, PL.y, 3)) {
    if (!USEKIND[o.k] && !(o.id && USEID[o.id])) continue;
    const cx = o.x + (o.w || 1) / 2, cy = o.y + (o.h || 1) + .2;
    const d = Math.hypot(cx - (PL.x + fx), cy - (PL.y + fy)) - (o.w ? o.w / 3 : 0);
    if (d < bd) { bd = d; best = { t: 'obj', o }; }
  }
  return best;
}
function nearObjs(x, y, r) {
  const out = [], cx = Math.floor(x / CH), cy = Math.floor(y / CH);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const b = BUCK.get(cx + i + (cy + j) * 64); if (b) for (const o of b) if (Math.abs(o.x - x) < r + (o.w || 1) && Math.abs(o.y - y) < r + (o.h || 1)) out.push(o); }
  return out;
}
function promptText(b) {
  if (!b) return '';
  if (b.t === 'npc') { const n = b.n; return (n.k ? 'Interagir' : 'Falar com') + ' ' + (n.k ? (n.name || 'animal') : n.name); }
  if (b.t === 'dyn') return DYNLABEL[b.o.k] ? DYNLABEL[b.o.k](b.o) : 'Interagir';
  if (b.t === 'obj') { const u = (b.o.id && USEID[b.o.id]) || USEKIND[b.o.k]; return u.label ? u.label(b.o) : 'Usar'; }
  return '';
}
async function interact() {
  const b = NEAR; if (!b || BUSY) return;
  // missões que esperam este alvo
  const tags = ['main', ...Object.keys(G.side).filter(id => !G.side[id].done).map(id => 'side:' + id)];
  for (const tag of tags) {
    const st = stepOf(tag); if (!st) continue;
    if (b.t === 'npc' && st.talk === b.n.id) { if (!b.n.noface) faceTo(b.n, PL.x, PL.y); if (st.req && !st.req()) { await sayAlone(st.reqMsg); return; } completeStep(st, tag); return; }
    if ((b.t === 'dyn' || b.t === 'obj') && st.use && st.use === b.o.id) { if (st.req && !st.req()) { await sayAlone(st.reqMsg); return; } completeStep(st, tag); return; }
  }
  if (b.t === 'npc') {
    const n = b.n;
    if (n.tag.startsWith('giver:')) { faceTo(n, PL.x, PL.y); offerSide(SIDEMAP[n.tag.slice(6)]); return; }
    if (!n.noface) faceTo(n, PL.x, PL.y);
    if (n.talk) { BUSY = true; await runScene(typeof n.talk === 'function' ? n.talk() : n.talk); BUSY = false; return; }
    if (n.k) { await sayAlone(ANIMAL[n.k] || '…'); return; }
    if (n.lines) { const l = n.lines[(Math.random() * n.lines.length) | 0]; BUSY = true; await runScene([[n.id, l]]); BUSY = false; return; }
    if (n.tag === 'amb') { BUSY = true; await villagerTalk(n); BUSY = false; return; }
    BUSY = true; const il = idleLine(n); await runScene([[n.id, il[0], il[1]]]); BUSY = false; return;
  }
  if (b.t === 'dyn') { const h = DYNUSE[b.o.k]; if (h) { BUSY = true; await h(b.o); BUSY = false; } return; }
  if (b.t === 'obj') { const u = (b.o.id && USEID[b.o.id]) || USEKIND[b.o.k]; if (u) { BUSY = true; await u.use(b.o); BUSY = false; } }
}
function idleLine(n) {
  const L = IDLE[n.base] || IDLE._; return L[(hsh(n.x | 0, FRAME, 1) * L.length) | 0];
}
async function sayAlone(t) { BUSY = true; await runScene([['', t]]); BUSY = false; }
async function villagerTalk(n) {
  const here = n.place;
  const pend = RELATOS.find(r => r.p === here && !G.ev[r.ev] && G.q >= QI(r.q));
  if (pend) { await runScene(pend.l.map(x => typeof x === 'string' ? [n.id, x] : x)); unlock(pend.ev, 2); return; }
  if (n.shop) { await shop(n); return; }
  const reg = PLACES[here] ? PLACES[here].reg : 'galileia';
  const rum = RUMOR(G.q);
  const pool = (LINES[reg] || LINES.galileia).concat(rum ? [rum] : []);
  const line = pool[(Math.random() * pool.length) | 0];
  await runScene([[n.id, line]]);
}
async function shop(n) {
  await runScene([[n.id, 'Pão fresco, azeite, e compro peixe bom. Que vai ser?']]);
  for (; ;) {
    const o = await runScene([{ c: [{ t: 'Comprar pão (1 denário)', b: 'pao' }, { t: 'Comprar óleo (2 denários)', b: 'oleo' }, { t: `Vender peixes (${G.inv.peixe} × 1 denário)`, b: 'vender' }, { t: 'Nada, obrigado' }] }]);
    const c = LASTCHOICE;
    if (!c || !c.b) break;
    if (c.b === 'pao') { if (G.coins >= 1) { G.coins--; G.inv.pao++; sfx('moeda'); toast('+1 pão'); } else toast('Denários insuficientes'); }
    if (c.b === 'oleo') { if (G.coins >= 2) { G.coins -= 2; G.inv.oleo++; sfx('moeda'); toast('+1 óleo'); } else toast('Denários insuficientes'); }
    if (c.b === 'vender') { if (G.inv.peixe > 0) { G.coins += G.inv.peixe; toast(`+${G.inv.peixe} denários`); G.inv.peixe = 0; sfx('moeda'); } else toast('Você não tem peixes'); }
    hud();
  }
}

/* ---------------- diálogo ---------------- */
let DLGRES = null, TYPING = null, CHOICE = null, CHIDX = 0, LASTCHOICE = null;
const por = $('por'), pctx = por.getContext('2d');
function speaker(who) {
  if (!who) return null;
  if (who === '@') return { n: G.name, L: playerLook() };
  const n = NPCS.find(m => m.id === who);
  if (n && !SPK[who]) return { n: n.name, L: n.look };
  const s = SPK[who]; if (s) return { n: s.n, L: LOOKS[who] || (n && n.look) };
  if (n) return { n: n.name, L: n.look };
  return { n: who, L: null };
}
function drawPortrait(L) {
  pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, 144, 144);
  if (!L) return;
  pctx.setTransform(7, 0, 0, 7, 72, 190);
  drawChar(pctx, Object.assign({}, L, { kid: 0, small: 0 }), 0, 0, 0, 0, {});
}
function say(who, text, ref) {
  return new Promise(res => {
    const d = $('dlg'); d.hidden = false; d.classList.toggle('narr', !who); $('dc').innerHTML = '';
    const sp = speaker(who);
    $('dn').textContent = sp ? sp.n : ''; drawPortrait(sp && sp.L); por.style.display = sp && sp.L ? '' : 'none';
    $('dr').textContent = ref || '';
    const full = fmt(text); let i = 0; const el = $('dt'); el.textContent = '';
    clearInterval(TYPING);
    TYPING = setInterval(() => { i += 2; el.textContent = full.slice(0, i); if (i >= full.length) { clearInterval(TYPING); TYPING = null; } }, 18);
    DLGRES = () => { if (TYPING) { clearInterval(TYPING); TYPING = null; el.textContent = full; return false; } res(); return true; };
    if (who && who !== '@' && who !== '') { const n = npc(who); if (n && !n.noface && !INSIDE) faceTo(n, PL.x, PL.y); }
  });
}
function advanceDlg() { if (DLGRES) { const r = DLGRES; if (r()) DLGRES = null; } }
function choose(opts) {
  return new Promise(res => {
    const d = $('dlg'); d.hidden = false;
    const box = $('dc'); box.innerHTML = '';
    const vis = opts.filter(o => !o.show || o.show());
    CHOICE = { opts: vis, res }; CHIDX = 0;
    vis.forEach((o, i) => {
      const lock = o.req && !meets(o.req);
      const b = document.createElement('button');
      b.className = 'ch'; b.disabled = !!lock;
      b.innerHTML = `<span class="k">${i + 1}</span>${o.req ? `<em>[${reqText(o.req)}]</em> ` : ''}${esc(fmt(typeof o.t === 'function' ? o.t() : o.t))}`;
      b.onclick = () => pickChoice(i); box.appendChild(b);
    });
    const first = box.querySelector('button:not(:disabled)'); first && first.focus({ preventScroll: true });
  });
}
function pickChoice(i) {
  if (!CHOICE) return; const o = CHOICE.opts[i]; if (!o || (o.req && !meets(o.req))) return;
  const r = CHOICE.res; CHOICE = null; $('dc').innerHTML = ''; r(o);
}
function moveChoice(d) { const bs = [...$('dc').querySelectorAll('button:not(:disabled)')]; if (!bs.length) return; CHIDX = (CHIDX + d + bs.length) % bs.length; bs[CHIDX].focus(); }
const VN = { fe: 'Fé', amor: 'Amor', hum: 'Humildade' };
const meets = r => Object.keys(r).every(k => (G.v[k] || 0) >= r[k]);
const reqText = r => Object.keys(r).map(k => VN[k] + ' ' + r[k]).join(', ');
function addV(v) { for (const k in v) { G.v[k] = (G.v[k] || 0) + v[k]; if (v[k] > 0) toast(`+${v[k]} ${VN[k]}`, 'v'); } hud(); }

async function runScene(sc) {
  if (!sc) return;
  const prev = G.mode; G.mode = 'scene'; LASTCHOICE = null;
  try { await runSteps(typeof sc === 'function' ? sc() : sc); }
  finally { $('dlg').hidden = true; DLGRES = null; if (G.mode === 'scene') G.mode = prev === 'scene' ? 'play' : prev; if (G.mode === 'title') G.mode = 'play'; }
  return LASTCHOICE;
}
async function runSteps(arr) {
  for (const s of arr) {
    if (s == null) continue;
    if (Array.isArray(s)) await say(s[0], s[1], s[2]);
    else if (typeof s === 'string') await say('', s);
    else if (typeof s === 'function') { const r = await s(); if (Array.isArray(r)) await runSteps(r); }
    else if (s.c) {
      const o = await choose(s.c); LASTCHOICE = o;
      if (o.v) addV(o.v);
      if (o.f) [].concat(o.f).forEach(f => G.f[f] = (G.f[f] || 0) + 1);
      if (o.then) await runSteps(typeof o.then === 'function' ? o.then() : o.then);
    } else await doStep(s);
  }
}
async function doStep(s) {
  if (s.if !== undefined) { const ok = typeof s.if === 'function' ? s.if() : s.if; await runSteps((ok ? s.then : s.else) || []); return; }
  if (s.fx) await doFx(s);
  if (s.ev) [].concat(s.ev).forEach(e => unlock(e, s.how || 1));
  if (s.v) addV(s.v);
  if (s.f) [].concat(s.f).forEach(f => G.f[f] = 1);
  if (s.give) { for (const k in s.give) { if (k === 'coins') G.coins += s.give[k]; else G.inv[k] = (G.inv[k] || 0) + s.give[k]; toast(`${s.give[k] > 0 ? '+' : ''}${s.give[k]} ${ITEMN[k] || k}`); } hud(); }
  if (s.time != null) G.time = s.time;
  if (s.add) { const tag = s.tag || 'main'; const cur = NPCS.filter(n => n.tag === tag); applyCastAdd(tag, s.add); }
  if (s.rm) for (const id of [].concat(s.rm)) { const i = NPCS.findIndex(n => n.id === id); if (i >= 0) NPCS.splice(i, 1); }
  if (s.cast) applyCast(s.tag || 'main', s.cast);
  if (s.items) spawnItems(s.tag || 'main', s.items);
  if (s.set) for (const id in s.set) { const n = npc(id); if (n) Object.assign(n, s.set[id]); }
  if (s.tp) { const [x, y] = pos(s.tp[0], s.tp[1] || 0, s.tp[2] || 0); const f = nearestFree(x, y); PL.x = f[0]; PL.y = f[1]; CAM.x = PL.x; CAM.y = PL.y; PL.trail = []; for (const n of NPCS) if (n.mode === 'follow' && n.follow === '@') { n.x = PL.x; n.y = PL.y + .5; } }
  if (s.face != null) PL.dir = s.face;
  if (s.walk) { const [id, pl, dx, dy] = s.walk, n = npc(id); if (n) { const [x, y] = pos(pl, dx || 0, dy || 0); const p = walkWait(n, x, y, s.max || 15000); if (s.wait) await p; } }
  if (s.game) { const r = await GAMES[s.game](s.opt || {}); G.c['res_' + s.game] = r; if (s.after) await runSteps(s.after(r)); }
  if (s.wait) { if (!s.walk) await sleep(s.wait); }
  if (s.weather !== undefined) WEATHER = s.weather;
  if (s.sfx) sfx(s.sfx);
  if (s.title) await titleCard(s.title, s.sub);
  if (s.in !== undefined) INSIDE = s.in ? Object.assign({ room: 'casa' }, s.in) : null;
  if (s.dark !== undefined) DARKT = s.dark;
  if (s.fn) await s.fn();
  if (s.save) save();
}
function applyCastAdd(tag, list) { const cur = NPCS.filter(n => n.tag === tag).map(n => [n.id + (n.base && n.base !== n.id ? ':' + n.base : ''), [n.x, n.y], 0, 0, keepOpts(n)]); applyCast(tag, cur.concat(list)); }
function keepOpts(n) { return { up: n.up, torch: n.torch, fi: n.fi, look: n.look, name: n.name, k: n.k, follow: n.follow, wander: n.wr, dir: n.dir, glow: n.glow, sit: n.sit, ride: n.ride, lines: n.lines, carry: n.carry, lie: n.lie, pray: n.pray, arms: n.arms, blind: n.blind, lead: n.lead, spd: n.spd, hidden: n.hidden, talk: n.talk, noface: n.noface }; }
const ITEMN = { pao: 'pão', peixe: 'peixe', oleo: 'óleo', coins: 'denários' };

/* ---------------- efeitos ---------------- */
async function doFx(s) {
  const k = s.fx;
  if (k === 'fade') { FADET = s.to == null ? 1 : s.to; await sleep(s.ms || 700); }
  else if (k === 'flash') { FLASH = 1; sfx('gloria'); await sleep(300); }
  else if (k === 'shake') { SHAKE = s.t || 1.2; if (s.snd !== false) sfx('trovao'); }
  else if (k === 'dove') { const n = npc(s.to || 'jesus'); if (n) { const o = { k: 'dove', x: n.x, y: n.y - 14, tx: n.x, ty: n.y - 1.6, t: 0 }; FX.push(o); await sleep(2600); } }
  else if (k === 'rise') { const n = npc(s.who || 'jesus'); if (n) { n.rise = 0.001; await sleep(4200); } }
  else if (k === 'vanish') { const n = npc(s.who); if (n) { n.fade = 1; await sleep(900); const i = NPCS.indexOf(n); if (i >= 0) NPCS.splice(i, 1); } }
  else if (k === 'pigs') { for (const n of NPCS) if (n.k === 'pig') walkTo(n, 140 + Math.random() * 2, 54 + Math.random() * 3, () => { n.hidden = 1; }); await sleep(3000); }
  else if (k === 'star') { G.f.estrela = 1; }
}
function titleCard(t, sub) { return new Promise(r => { banner(t, sub || '', 1); setTimeout(r, 3200); }); }

/* ---------------- minijogos ---------------- */
function startMini(m) { return new Promise(res => { MINI = m; m.prev = G.mode; G.mode = 'mini'; m.t = 0; m.end = v => { MINI = null; G.mode = m.prev; $('mhelp').hidden = true; res(v); }; m.init && m.init(); $('mhelp').hidden = false; $('mhelp').textContent = m.help || ''; }); }
function miniRect() { const s = Math.min(VW * .92, VH * .78, 620); return { x: (VW - s) / 2, y: (VH - s) / 2 - 20, s }; }
const GAMES = {
  pesca(o) { // o.modo: 'noite' | 'direita' | '153' | 'livre'
    const mode = o.modo || 'livre';
    const m = {
      help: mode === 'noite' ? 'Mire com as setas/arraste e lance a rede (Espaço ou toque).' : mode === 'livre' ? 'Mire nos cardumes e lance a rede (Espaço ou toque). 5 lances.' : 'Lance a rede do lado DIREITO do barco!',
      casts: 0, max: mode === 'noite' ? 4 : mode === 'livre' ? 5 : 3, caught: 0, fish: [], aim: { x: .3, y: .5 }, net: null, msg: '', fin: 0,
      init() {
        const n = mode === 'noite' ? 0 : mode === 'livre' ? 10 : 160;
        for (let i = 0; i < n; i++) this.fish.push({ x: mode === 'livre' ? Math.random() : .58 + Math.random() * .38, y: .08 + Math.random() * .84, a: Math.random() * 6.3, v: .04 + Math.random() * .05, big: Math.random() < .3 });
      },
      update(dt) {
        const iv = inputVec(); this.aim.x = clamp(this.aim.x + iv.x * dt * .6, .04, .96); this.aim.y = clamp(this.aim.y + iv.y * dt * .6, .04, .96);
        for (const f of this.fish) { f.a += (Math.random() - .5) * dt * 3; f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt; if (mode !== 'livre') f.x = clamp(f.x, .56, .97); else f.x = clamp(f.x, .03, .97); f.y = clamp(f.y, .05, .95); }
        if (this.net) {
          this.net.t += dt;
          if (this.net.t > .55 && !this.net.done) {
            this.net.done = 1; const R = .14; let c = 0;
            this.fish = this.fish.filter(f => { if (Math.hypot(f.x - this.net.x, f.y - this.net.y) < R) { c++; return false; } return true; });
            if (mode === '153') c = Math.min(c * 2 + 20, 153 - this.caught);
            if (mode === 'direita') c = c * 3 + 12;
            this.caught += c; sfx('agua');
            this.msg = c ? (mode === 'direita' ? 'A rede começa a se romper!' : `+${c} peixes`) : (mode === 'noite' ? 'Nada. Só água e algas.' : 'Rede vazia…');
            if (mode === '153' && this.caught >= 153) { this.caught = 153; this.casts = this.max; }
          }
          if (this.net.t > 1.3) this.net = null;
        }
        if (this.casts >= this.max && !this.net) { this.fin += dt; if (this.fin > 1.6) this.end(this.caught); }
      },
      act() { if (this.net || this.casts >= this.max) return; this.casts++; this.net = { x: this.aim.x, y: this.aim.y, t: 0 }; },
      click(cx, cy) { const r = miniRect(); const x = (cx - r.x) / r.s, y = (cy - r.y) / r.s; if (x < 0 || y < 0 || x > 1 || y > 1) return; this.aim = { x, y }; this.act(); },
      draw(g) {
        const r = miniRect(), s = r.s, night = mode === 'noite' || (mode === '153' && this.casts === 0 && false);
        g.fillStyle = 'rgba(10,14,20,.72)'; g.fillRect(0, 0, VW, VH);
        g.fillStyle = night ? '#123448' : '#2a7f93'; g.fillRect(r.x, r.y, s, s);
        g.fillStyle = night ? '#1a4560' : '#3a95a6'; for (let i = 0; i < 40; i++) { const y = (i * 37 % 100) / 100, x = ((i * 53 + NOW / 40) % 100) / 100; g.fillRect(r.x + x * s, r.y + y * s, 14, 2); }
        for (const f of this.fish) { g.fillStyle = 'rgba(10,40,50,.55)'; g.save(); g.translate(r.x + f.x * s, r.y + f.y * s); g.rotate(f.a); g.fillRect(-7, -2, f.big ? 14 : 10, 4); g.fillRect(-10, -3, 3, 6); g.restore(); }
        // barco
        g.save(); g.translate(r.x + s / 2, r.y + s / 2);
        g.fillStyle = '#5a3c22'; g.beginPath(); g.ellipse(0, 0, s * .07, s * .22, 0, 0, 6.3); g.fill(); g.fillStyle = '#8a6440'; g.beginPath(); g.ellipse(0, 0, s * .055, s * .2, 0, 0, 6.3); g.fill();
        g.fillStyle = '#4a3220'; g.fillRect(-s * .05, -s * .02, s * .1, s * .015); g.fillRect(-s * .05, s * .08, s * .1, s * .015);
        if (night) { const gr = g.createRadialGradient(0, -s * .1, 2, 0, -s * .1, s * .2); gr.addColorStop(0, 'rgba(255,210,120,.5)'); gr.addColorStop(1, 'rgba(255,210,120,0)'); g.fillStyle = gr; g.fillRect(-s * .2, -s * .3, s * .4, s * .4); }
        g.restore();
        g.fillStyle = 'rgba(244,234,213,.8)'; g.font = `600 ${Math.max(12, s * .028)}px Alegreya, serif`; g.textAlign = 'center';
        g.fillText('ESQUERDA', r.x + s * .2, r.y + s * .05); g.fillText('DIREITA', r.x + s * .8, r.y + s * .05);
        if (this.net) { const k = Math.min(1, this.net.t / .5), R = .14 * s * k; g.strokeStyle = 'rgba(240,230,200,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(r.x + this.net.x * s, r.y + this.net.y * s, R, 0, 6.3); g.stroke(); for (let a = 0; a < 6.28; a += .5) { g.beginPath(); g.moveTo(r.x + this.net.x * s, r.y + this.net.y * s); g.lineTo(r.x + this.net.x * s + Math.cos(a) * R, r.y + this.net.y * s + Math.sin(a) * R); g.stroke(); } }
        g.strokeStyle = '#40c4b6'; g.lineWidth = 2; g.beginPath(); g.arc(r.x + this.aim.x * s, r.y + this.aim.y * s, .14 * s, 0, 6.3); g.stroke();
        if (night) { g.fillStyle = 'rgba(5,10,30,.35)'; g.fillRect(r.x, r.y, s, s); }
        g.fillStyle = '#f4ead5'; g.font = `700 ${Math.max(15, s * .034)}px Alegreya, serif`;
        g.fillText(`Lances ${this.casts}/${this.max} · Peixes ${this.caught}`, VW / 2, r.y + s + 30);
        if (this.msg) { g.fillStyle = '#40c4b6'; g.fillText(this.msg, VW / 2, r.y + s + 56); }
      },
    };
    return startMini(m);
  },
  baldear() {
    const m = {
      help: 'A tempestade enche o barco! Toque / Espaço para tirar água.', w: .25, splash: 0, bolt: 0,
      update(dt) { this.w += dt * (.05 + this.t * .007) + (Math.sin(this.t * 2.3) > .97 ? .02 : 0); this.splash = Math.max(0, this.splash - dt * 3); this.bolt = Math.max(0, this.bolt - dt * 2); if (Math.random() < dt * .35) { this.bolt = 1; sfx('trovao'); } if (this.w >= 1 || this.t > 18) this.end(this.w); },
      act() { this.w = Math.max(.08, this.w - .03); this.splash = 1; if (Math.random() < .3) sfx('agua'); },
      click() { this.act(); },
      draw(g) {
        const r = miniRect(), s = r.s, cx = VW / 2, cy = r.y + s * .55, rock = Math.sin(this.t * 1.7) * .12;
        g.fillStyle = this.bolt > .5 ? '#9aa8b8' : '#0f1a24'; g.fillRect(0, 0, VW, VH);
        g.strokeStyle = 'rgba(180,200,220,.35)'; g.lineWidth = 1; for (let i = 0; i < 90; i++) { const x = (i * 97 + this.t * 900) % VW, y = (i * 53 + this.t * 1400) % VH; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 18); g.stroke(); }
        g.fillStyle = '#1c3a4a'; g.beginPath(); g.moveTo(0, VH); for (let x = 0; x <= VW; x += 20) g.lineTo(x, cy + 30 + Math.sin(x / 60 + this.t * 3) * 34 * (1 + this.t / 10)); g.lineTo(VW, VH); g.fill();
        g.save(); g.translate(cx, cy); g.rotate(rock);
        g.fillStyle = '#5a3c22'; g.beginPath(); g.moveTo(-s * .38, -s * .06); g.quadraticCurveTo(0, s * .26, s * .38, -s * .06); g.closePath(); g.fill();
        g.save(); g.beginPath(); g.moveTo(-s * .36, -s * .05); g.quadraticCurveTo(0, s * .23, s * .36, -s * .05); g.closePath(); g.clip();
        g.fillStyle = '#2f5d6a'; g.fillRect(-s * .4, s * .2 - this.w * s * .26, s * .8, s * .3); g.restore();
        g.fillStyle = '#c9b48a'; g.fillRect(s * .2, -s * .07, s * .1, s * .03);
        drawChar(g, LOOKS.jesus, s * .25, -s * .055, 1, 0, { lie: 1, s: s / 220 });
        g.fillStyle = '#3a2818'; g.fillRect(-2, -s * .5, 4, s * .46);
        g.restore();
        if (this.splash) { g.fillStyle = `rgba(200,230,240,${this.splash})`; for (let i = 0; i < 8; i++) g.fillRect(cx - 30 + i * 9, cy - 40 - this.splash * 30 - (i % 3) * 8, 4, 4); }
        g.fillStyle = '#f4ead5'; g.font = `700 ${Math.max(15, s * .034)}px Alegreya, serif`; g.textAlign = 'center';
        g.fillText(`Água no barco: ${Math.round(this.w * 100)}%`, cx, r.y + 30);
        g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(cx - 120, r.y + 42, 240, 10); g.fillStyle = this.w > .7 ? '#e07a6a' : '#40c4b6'; g.fillRect(cx - 120, r.y + 42, 240 * Math.min(1, this.w), 10);
      },
    };
    return startMini(m);
  },
  vigia(o) {
    const m = {
      help: 'Vigie! Toque / Espaço para manter os olhos abertos.', e: 1, rate: o.rate || .1,
      update(dt) { this.e -= dt * (this.rate + this.t * .075); if (this.e <= 0) { this.e = 0; this.fin = (this.fin || 0) + dt; if (this.fin > 1.2) this.end('dormiu'); } },
      act() { if (this.e > 0) this.e = Math.min(1, this.e + .1); }, click() { this.act(); },
      draw(g) {
        const cx = VW / 2, cy = VH / 2;
        g.fillStyle = '#0a1020'; g.fillRect(0, 0, VW, VH);
        for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,240,${.3 + (i % 5) / 8})`; g.fillRect((i * 131) % VW, (i * 71) % (VH * .5), 2, 2); }
        g.fillStyle = '#121b18'; for (let i = 0; i < 7; i++) { const x = (i / 6) * VW; blob(g, x, VH * .62, 70 + (i % 3) * 20, '#152520'); }
        g.fillStyle = '#0d1512'; g.fillRect(0, VH * .7, VW, VH * .3);
        const gr = g.createRadialGradient(cx + 80, VH * .62, 4, cx + 80, VH * .62, 90); gr.addColorStop(0, 'rgba(255,240,200,.35)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(cx - 20, VH * .4, 200, 200);
        drawChar(g, LOOKS.jesus, cx + 80, VH * .7, 3, 0, { pray: 1, s: 3 });
        const lid = (1 - this.e) * VH * .52; g.fillStyle = '#000'; g.fillRect(0, 0, VW, lid); g.fillRect(0, VH - lid, VW, lid);
        g.fillStyle = '#f4ead5'; g.font = '700 18px Alegreya, serif'; g.textAlign = 'center';
        g.fillText(this.e > 0 ? 'Vigiai e orai…' : 'O sono vence…', cx, VH - 40 - (this.e > 0 ? 0 : 0));
      },
    };
    return startMini(m);
  },
  aguas() {
    const m = {
      help: 'Segure ↑ (ou o joystick) para andar. Quando o vento vier, segure ESPAÇO / o botão para olhar para Jesus.', d: 0, fear: 0, gust: 0, gt: 3, res: null,
      update(dt) {
        const iv = inputVec(), look = holding(), fwd = iv.y < -.3 && !look;
        this.gt -= dt; if (this.gt <= 0) { if (this.gust > 0) { this.gust = 0; this.gt = 1.6 + Math.random() * 1.8; } else { this.gust = 1; this.gt = 1.3 + Math.random() * .8; sfx('trovao'); } }
        if (fwd) this.d += dt * .085;
        let fr = look ? -.55 : (this.gust ? 1.1 : .06); if (fwd && this.gust) fr += .4;
        this.fear = clamp(this.fear + fr * dt, 0, 1);
        if (this.fear >= 1 && !this.res) { this.res = 'afundou'; this.rt = 0; }
        if (this.d >= 1 && !this.res) { this.res = 'chegou'; this.rt = 0; }
        if (this.res) { this.rt += dt; if (this.rt > 1.4) this.end(this.res); }
      },
      draw(g) {
        const cx = VW / 2;
        g.fillStyle = '#0d1a28'; g.fillRect(0, 0, VW, VH);
        for (let y = 0; y < 14; y++) { const yy = VH * .35 + y * y * 3.2; g.fillStyle = y % 2 ? '#173246' : '#1d3d52'; g.beginPath(); g.moveTo(0, yy + 30); for (let x = 0; x <= VW; x += 16) g.lineTo(x, yy + Math.sin(x / (40 + y * 6) + NOW / 300 + y) * (4 + y + this.gust * 10)); g.lineTo(VW, yy + 40); g.fill(); }
        const jy = VH * .38, py = VH * .82 - this.d * VH * .38;
        const gr = g.createRadialGradient(cx, jy - 30, 4, cx, jy - 30, 110); gr.addColorStop(0, 'rgba(255,244,214,.45)'); gr.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = gr; g.fillRect(cx - 120, jy - 150, 240, 240);
        drawChar(g, LOOKS.jesus, cx, jy, 0, 0, { s: 2.6, arms: this.res === 'afundou' });
        const sink = this.res === 'afundou' ? Math.min(1, this.rt) * 30 : this.fear * 10;
        g.save(); g.beginPath(); g.rect(0, 0, VW, py - 2 + 3); g.clip(); drawChar(g, playerLook(), cx, py + sink, 3, (NOW / 200 | 0) % 4, { s: 3.2 }); g.restore();
        g.fillStyle = 'rgba(29,61,82,.9)'; g.fillRect(cx - 30, py, 60, 8);
        if (this.gust) { g.strokeStyle = 'rgba(220,235,245,.5)'; for (let i = 0; i < 30; i++) { const y = (i * 41) % VH, x = (i * 89 + NOW * .9) % VW; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 60, y + 8); g.stroke(); } }
        g.fillStyle = '#f4ead5'; g.font = '700 18px Alegreya, serif'; g.textAlign = 'center';
        g.fillText(this.res === 'afundou' ? '“Senhor, salva-me!”' : this.res === 'chegou' ? 'Você chegou até ele.' : this.gust ? 'O VENTO! Olhe para Jesus!' : 'Ande sobre as águas…', cx, 44);
        g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(cx - 120, 58, 240, 8); g.fillStyle = '#e07a6a'; g.fillRect(cx - 120, 58, 240 * this.fear, 8);
        g.font = '14px Alegreya, serif'; g.fillText('medo', cx, 82);
      },
    };
    return startMini(m);
  },
  dracma() {
    const m = {
      help: 'Mova a lâmpada (setas / arraste) e procure a moeda. Espaço ou toque para varrer e pegar.', l: { x: .5, y: .5 }, c: { x: .15 + Math.random() * .7, y: .2 + Math.random() * .65 }, sw: [], got: 0,
      update(dt) { const iv = inputVec(); this.l.x = clamp(this.l.x + iv.x * dt * .5, 0, 1); this.l.y = clamp(this.l.y + iv.y * dt * .5, 0, 1); if (this.got) { this.gt = (this.gt || 0) + dt; if (this.gt > 1.4) this.end(1); } },
      act() { this.sw.push({ x: this.l.x, y: this.l.y, t: NOW }); if (Math.hypot(this.l.x - this.c.x, this.l.y - this.c.y) < .07 && !this.got) { this.got = 1; sfx('moeda'); } },
      click(cx, cy) { const r = miniRect(); this.l = { x: clamp((cx - r.x) / r.s, 0, 1), y: clamp((cy - r.y) / r.s, 0, 1) }; this.act(); },
      draw(g) {
        const r = miniRect(), s = r.s;
        g.fillStyle = '#05070a'; g.fillRect(0, 0, VW, VH);
        g.save(); g.beginPath(); g.arc(r.x + this.l.x * s, r.y + this.l.y * s, s * .17, 0, 6.3); g.clip();
        g.fillStyle = '#8a7356'; g.fillRect(r.x, r.y, s, s);
        g.fillStyle = '#7a6448'; for (let i = 0; i < 60; i++) g.fillRect(r.x + ((i * 61) % 100) / 100 * s, r.y + ((i * 37) % 100) / 100 * s, 18, 3);
        g.fillStyle = '#5a4a36'; g.fillRect(r.x + s * .05, r.y + s * .05, s * .2, s * .12); g.fillRect(r.x + s * .7, r.y + s * .7, s * .18, s * .2);
        g.fillStyle = '#a47b4e'; g.beginPath(); g.ellipse(r.x + s * .8, r.y + s * .2, s * .05, s * .07, 0, 0, 6.3); g.fill();
        g.fillStyle = '#c9a86a'; g.fillRect(r.x + s * .35, r.y + s * .45, s * .25, s * .12);
        if (!this.got) { g.fillStyle = '#e8c45a'; g.beginPath(); g.arc(r.x + this.c.x * s, r.y + this.c.y * s, 5, 0, 6.3); g.fill(); if (Math.hypot(this.l.x - this.c.x, this.l.y - this.c.y) < .12 && Math.sin(NOW / 120) > 0) { g.fillStyle = '#fff'; g.fillRect(r.x + this.c.x * s - 1, r.y + this.c.y * s - 9, 2, 6); } }
        for (const w of this.sw) { const a = 1 - (NOW - w.t) / 700; if (a > 0) { g.fillStyle = `rgba(220,200,160,${a * .5})`; g.fillRect(r.x + w.x * s - 20, r.y + w.y * s + 4, 40, 4); } }
        g.restore();
        const gr = g.createRadialGradient(r.x + this.l.x * s, r.y + this.l.y * s, 2, r.x + this.l.x * s, r.y + this.l.y * s, s * .17); gr.addColorStop(0, 'rgba(255,200,110,.25)'); gr.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
        g.fillStyle = '#f4ead5'; g.font = '700 18px Alegreya, serif'; g.textAlign = 'center'; g.fillText(this.got ? 'Achei a dracma que tinha perdido!' : 'Acenda a candeia, varra a casa…', VW / 2, r.y + s + 32);
      },
    };
    return startMini(m);
  },
};

/* ---------------- HUD ---------------- */
let PANEL = null;
function hud() {
  const tag = G.track === 'main' ? 'main' : 'side:' + G.track;
  const q = G.track === 'main' ? mainQ() : SIDEMAP[G.track];
  const st = stepOf(tag);
  $('qt').textContent = q ? (G.track === 'main' ? ACTS[q.act].n + ' · ' : 'Parábola · ') + q.title : 'O Caminho continua';
  $('qo').textContent = st && st.o ? fmt(st.o) : (q ? '' : 'Explore a terra e complete a Harmonia dos Evangelhos.');
  $('coins').textContent = `${G.coins} den. · ${G.inv.pao} pão · ${G.inv.peixe} peixe${G.inv.oleo ? ' · ' + G.inv.oleo + ' óleo' : ''}`;
  const n = Object.keys(G.ev).length; $('hev').textContent = `Harmonia ${n}/${EVENTS.length}`;
}
let TOASTS = [];
function toast(t, k) {
  const el = document.createElement('div'); el.className = 'tst ' + (k || ''); el.textContent = t;
  $('toasts').appendChild(el); setTimeout(() => el.classList.add('out'), k === 'ev' ? 4200 : 2600); setTimeout(() => el.remove(), k === 'ev' ? 5000 : 3300);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
let BANT = null;
function banner(a, b, big) {
  const el = $('banner'); el.innerHTML = `<small>${esc(a)}</small><b>${esc(b || '')}</b>`; el.className = big ? 'show big' : 'show';
  clearTimeout(BANT); BANT = setTimeout(() => el.className = '', big ? 3400 : 2800);
}
function compass() {
  const h = PL.head; $('cstrip').style.transform = `translateX(${-(h + 360) * 2 + 180}px)`;
  const t = trackTarget(), mk = $('cmark');
  if (t) { const b = (Math.atan2(t[0] - PL.x, -(t[1] - PL.y)) * 180 / Math.PI + 360) % 360; let d = ((b - h + 540) % 360) - 180; mk.style.display = Math.abs(d) < 92 ? '' : 'none'; mk.style.left = (180 + d * 2) + 'px'; const dist = Math.round(Math.hypot(t[0] - PL.x, t[1] - PL.y)); $('cdist').textContent = dist > 3 ? dist * 30 + ' passos' : 'aqui'; }
  else { mk.style.display = 'none'; $('cdist').textContent = ''; }
}
(function buildCompass() { const L = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO']; let h = ''; for (let c = 0; c < 3; c++) for (let i = 0; i < 8; i++) { const deg = c * 360 + i * 45; h += `<span style="left:${deg * 2}px" class="${i % 2 ? 'm' : ''}">${L[i]}</span>`; for (let t = 1; t < 3; t++) h += `<i style="left:${(deg + t * 15) * 2}px"></i>`; } $('cstrip').innerHTML = h; })();

/* ---------------- painéis ---------------- */
function togglePanel(k) { if (G.mode === 'title' || G.mode === 'mini') return; if (PANEL === k) closePanel(); else openPanel(k); }
function closePanel() { if (!PANEL) return; PANEL = null; $('panel').hidden = true; if (G.mode === 'menu') G.mode = 'play'; }
function openPanel(k, tab) {
  if (G.mode === 'scene') return;
  PANEL = k; G.mode = 'menu'; $('panel').hidden = false;
  if (k === 'mapa') renderMap(); else renderJournal(tab || 'missoes');
}
function renderJournal(tab) {
  const tabs = [['missoes', 'Missões'], ['harmonia', 'Harmonia dos Evangelhos'], ['virtudes', 'Virtudes e bolsa'], ['aparencia', 'Aparência']];
  let h = `<header><h2>Diário de ${esc(G.name)}</h2><button class="x" data-close>Fechar</button></header><nav class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</nav><div class="pbody">`;
  if (tab === 'missoes') {
    const q = mainQ(), st = curStep();
    h += `<section><h3>Jornada principal</h3>`;
    if (q) h += `<article class="${G.track === 'main' ? 'trk' : ''}"><small>${ACTS[q.act].n} — ${esc(ACTS[q.act].t)}</small><b>${esc(q.title)}</b><span class="ref">${esc(q.refs)}</span><p>${esc(fmt(st && st.o || ''))}</p>${G.track !== 'main' ? '<button data-track="main">Acompanhar</button>' : '<em>Acompanhando</em>'}</article>`;
    else h += `<article><b>O Evangelho foi vivido.</b><p>Continue explorando: há relatos e parábolas pela terra.</p></article>`;
    h += `</section><section><h3>Parábolas vivas</h3>`;
    const act = SIDES.filter(s => G.side[s.id] && !G.side[s.id].done), av = availSides(), dn = SIDES.filter(s => G.side[s.id] && G.side[s.id].done);
    if (!act.length && !av.length) h += `<p class="dim">Nenhuma parábola disponível agora. Avance na jornada e converse com as pessoas.</p>`;
    for (const s of act) { const ss = s.steps[G.side[s.id].s]; h += `<article class="${G.track === s.id ? 'trk' : ''}"><b>${esc(s.title)}</b><span class="ref">${esc(s.refs)}</span><p>${esc(fmt(ss.o || ''))}</p>${G.track !== s.id ? `<button data-track="${s.id}">Acompanhar</button>` : '<em>Acompanhando</em>'}</article>`; }
    for (const s of av) h += `<article class="dim"><b>${esc(s.title)}</b><p>Alguém em ${esc(PLACES[s.giver[1]].n)} precisa de ajuda.</p></article>`;
    for (const s of dn) h += `<article class="done"><b>✓ ${esc(s.title)}</b><span class="ref">${esc(s.refs)}</span></article>`;
    h += `</section><section><h3>Concluídas</h3><ol class="doneq">${QUESTS.slice(0, G.q).map(q => `<li>${esc(q.title)} <span class="ref">${esc(q.refs)}</span></li>`).join('')}</ol></section>`;
  } else if (tab === 'harmonia') {
    const { tot, got } = gospelCount(), nm = { Mt: 'Mateus', Mc: 'Marcos', Lc: 'Lucas', Jo: 'João' };
    h += `<div class="gbars">${['Mt', 'Mc', 'Lc', 'Jo'].map(g => `<div><span>${nm[g]}</span><i><b style="width:${tot[g] ? got[g] / tot[g] * 100 : 0}%"></b></i><em>${got[g]}/${tot[g]}</em></div>`).join('')}</div>`;
    h += `<p class="dim">Eventos testemunhados (●) ou ouvidos em relatos (◐). Os que faltam mostram onde procurar.</p><ul class="evl">`;
    for (const e of EVENTS) {
      const s = G.ev[e.id]; const rel = RELATOS.find(r => r.ev === e.id);
      const hint = !s ? (rel ? (G.q >= QI(rel.q) ? `Converse com moradores em ${PLACES[rel.p].n}` : 'Ainda não') : SIDES.find(x => (x.ev || []).includes(e.id)) ? 'Parábola viva' : 'Na jornada') : '';
      h += `<li class="${s ? 'got' : ''}"><span class="dot">${s === 2 ? '◐' : s ? '●' : '○'}</span><div><b>${esc(e.t)}</b><span class="ref">${esc(e.r)}</span>${s ? `<p>${esc(e.s)}</p>` : `<p class="dim">${esc(hint)}</p>`}</div></li>`;
    }
    h += `</ul>`;
  } else if (tab === 'aparencia') {
    h += `<p class="dim">Mude como você aparece no mundo. As escolhas são salvas na hora.</p><div id="crbox"></div>`;
  } else {
    const mx = Math.max(6, G.v.fe, G.v.amor, G.v.hum);
    h += `<div class="virt">${['fe', 'amor', 'hum'].map(k => `<div><span>${VN[k]}</span><i><b style="width:${Math.max(0, G.v[k]) / mx * 100}%"></b></i><em>${G.v[k]}</em></div>`).join('')}</div>
    <p class="dim">As virtudes crescem com suas escolhas e abrem falas marcadas com [Fé 2], [Amor 3]…</p>
    <h3>Bolsa</h3><ul class="bag"><li><b>${G.coins}</b> denários</li><li><b>${G.inv.pao}</b> pães</li><li><b>${G.inv.peixe}</b> peixes</li><li><b>${G.inv.oleo}</b> frascos de óleo</li></ul>
    <h3>Marcas da jornada</h3><ul class="marks">${MARKS.filter(m => m.c()).map(m => `<li>${esc(m.t)}</li>`).join('') || '<li class="dim">Ainda nenhuma.</li>'}</ul>
    <h3>Jogo</h3><p><button data-act="restart" class="warn">Recomeçar do início</button></p>`;
  }
  h += `</div>`;
  $('panel').innerHTML = h;
  if (tab === 'aparencia') mountCreator($('crbox'));
}
$('panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.close != null) closePanel();
  else if (b.dataset.tab) renderJournal(b.dataset.tab);
  else if (b.dataset.track) { G.track = b.dataset.track; hud(); renderJournal('missoes'); }
  else if (b.dataset.fast) fastTravel(b.dataset.fast);
  else if (b.dataset.act === 'restart') { if (b.dataset.sure) { try { localStorage.removeItem(SAVEKEY); } catch (e) { } location.reload(); } else { b.dataset.sure = 1; b.textContent = 'Tem certeza? Toque de novo para apagar o progresso'; } }
});
let MAPC = null;
function mapCanvas() {
  if (MAPC) return MAPC;
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = MAP[y * W + x]; g.fillStyle = t === DIRT || t === PAVE ? '#a88a64' : t === ROAD ? '#c4a67a' : TC[t][0]; g.fillRect(x * 2, y * 2, 2, 2); }
  return MAPC = c;
}
function renderMap() {
  const st = curStep(), nofast = st && st.nofast;
  $('panel').innerHTML = `<header><h2>Mapa da terra</h2><button class="x" data-close>Fechar</button></header><div class="mapwrap"><canvas id="mapcv"></canvas></div><p class="dim">${nofast ? 'Agora não é hora de viajar rápido — siga o caminho a pé.' : 'Toque num lugar descoberto para viajar rápido.'}</p><div class="fast">${Object.keys(PLACES).filter(id => G.disc[id]).map(id => `<button data-fast="${id}" ${nofast ? 'disabled' : ''}>${esc(PLACES[id].n)}</button>`).join('')}</div>`;
  const c = $('mapcv'), g = c.getContext('2d'), mc = mapCanvas();
  const s = 2; c.width = W * s; c.height = H * s;
  g.drawImage(mc, 0, 0);
  g.font = '600 11px Alegreya, serif'; g.textAlign = 'center';
  for (const id in PLACES) {
    const p = PLACES[id]; if (p.hide || !G.disc[id]) continue;
    g.fillStyle = '#2a1a10'; g.fillRect(p.x * s - 3, p.y * s - 3, 6, 6); g.fillStyle = '#f4ead5'; g.fillRect(p.x * s - 2, p.y * s - 2, 4, 4);
    g.lineWidth = 3; g.strokeStyle = 'rgba(30,20,12,.8)'; g.strokeText(p.n, p.x * s, p.y * s - 6); g.fillStyle = '#f4ead5'; g.fillText(p.n, p.x * s, p.y * s - 6);
  }
  const t = trackTarget(); if (t) { g.fillStyle = '#40c4b6'; g.save(); g.translate(t[0] * s, t[1] * s); g.rotate(.785); g.fillRect(-5, -5, 10, 10); g.restore(); }
  g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(PL.x * s, PL.y * s, 5, 0, 6.3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  c.onclick = e => {
    if (nofast) return;
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    let best = null, bd = 8; for (const id in PLACES) { if (!G.disc[id] || PLACES[id].hide) continue; const d = Math.hypot(PLACES[id].x - x, PLACES[id].y - y); if (d < bd) { bd = d; best = id; } }
    if (best) fastTravel(best);
  };
}
function fastTravel(id) {
  const st = curStep(); if (st && st.nofast) { toast('Agora não é hora de viajar rápido.'); return; }
  const p = PLACES[id], d = Math.hypot(p.x - PL.x, p.y - PL.y);
  closePanel();
  FADE = 1; const [x, y] = nearestFree(p.x + .5, p.y + 1.5); PL.x = x; PL.y = y; CAM.x = x; CAM.y = y; PL.trail = [];
  for (const n of NPCS) if (n.follow === '@') { n.x = x; n.y = y + 1; }
  addTime(Math.round(d * 2.4)); FADET = 0; toast(`Viagem até ${p.n} · ${Math.round(d * 2.4 / 60 * 10) / 10} h de caminhada`); save();
}

/* ---------------- salvar ---------------- */
const SAVEKEY = 'o-caminho-v1';
function snapshot() { G.px = PL.x; G.py = PL.y; G.dir = PL.dir; return JSON.parse(JSON.stringify(G)); }
function save() { if (G.mode === 'title') return; try { localStorage.setItem(SAVEKEY, JSON.stringify(snapshot())); } catch (e) { } }
function loadSave() { try { const s = localStorage.getItem(SAVEKEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function restore(d) {
  Object.assign(G, d); G.v = Object.assign({ fe: 0, amor: 0, hum: 0 }, d.v); G.inv = Object.assign({ pao: 0, peixe: 0, oleo: 0 }, d.inv);
  PL.x = d.px; PL.y = d.py; PL.dir = d.dir || 0; CAM.x = PL.x; CAM.y = PL.y;
}

/* ---------------- atualização ---------------- */
let DISCT = 0, SAVET = 0;
function update(dt) {
  FRAME++;
  if (MINI) { MINI.t += dt; MINI.update(dt); return; }
  const playing = G.mode === 'play' || G.mode === 'scene';
  if (G.mode === 'title') { CAM.x = 128 + Math.sin(NOW / 9000) * 10; CAM.y = 42 + Math.cos(NOW / 11000) * 5; G.time = 1110; }
  else if (playing) addTime(dt * (G.mode === 'scene' ? .4 : 2));
  if (G.mode === 'play') {
    const iv = inputVec(); PL.run = iv.run;
    if (iv.x || iv.y) {
      const t = at(Math.floor(PL.x), Math.floor(PL.y));
      const sp = (iv.run ? 8.4 : 5.4) * (t === SHAL ? .55 : t === MARSH ? .82 : t === ROAD || t === PAVE ? 1.1 : 1);
      const nx = PL.x + iv.x * sp * dt, ny = PL.y + iv.y * sp * dt;
      const fits = (x, y) => !blockedAt(x - .26, y - .2) && !blockedAt(x + .26, y - .2) && !blockedAt(x - .26, y + .05) && !blockedAt(x + .26, y + .05);
      if (fits(nx, PL.y)) PL.x = nx; if (fits(PL.x, ny)) PL.y = ny;
      PL.dir = Math.abs(iv.x) > Math.abs(iv.y) ? (iv.x < 0 ? 1 : 2) : (iv.y < 0 ? 3 : 0);
      const th = (Math.atan2(iv.x, -iv.y) * 180 / Math.PI + 360) % 360; let dh = ((th - PL.head + 540) % 360) - 180; PL.head = (PL.head + dh * Math.min(1, dt * 6) + 360) % 360;
      PL.moving = true; PL.ft += dt * sp; PL.fr = (PL.ft * 1.6 | 0) % 4;
      const l = PL.trail[PL.trail.length - 1]; if (!l || Math.hypot(l[0] - PL.x, l[1] - PL.y) > .25) { PL.trail.push([PL.x, PL.y]); if (PL.trail.length > 120) PL.trail.shift(); }
    } else { PL.moving = false; PL.fr = 0; }
    NEAR = findNear(); const pt = promptText(NEAR); const pe = $('prompt'); if (pt) { pe.hidden = false; pe.innerHTML = `<kbd>E</kbd> ${esc(pt)}`; } else pe.hidden = true;
    checkStep(curStep(), 'main');
    for (const id in G.side) if (!G.side[id].done) checkStep(stepOf('side:' + id), 'side:' + id);
    DISCT -= dt; if (DISCT < 0) { DISCT = .5; discover(); }
    SAVET += dt; if (SAVET > 20) { SAVET = 0; save(); }
  } else $('prompt').hidden = true;
  for (const n of NPCS) { updNPC(n, dt); if (n.rise) n.rise += dt * 6; if (n.fade) n.fade = Math.max(0, n.fade - dt * 1.4); }
  for (let i = FX.length - 1; i >= 0; i--) { const f = FX[i]; f.t += dt; if (f.k === 'dove') { const k = Math.min(1, f.t / 2.2); f.cx = f.x + (f.tx - f.x) * k + Math.sin(f.t * 5) * .3 * (1 - k); f.cy = f.y + (f.ty - f.y) * (1 - (1 - k) * (1 - k)); if (f.t > 4.5) FX.splice(i, 1); } }
  if (G.mode !== 'title') { const k = Math.min(1, dt * 6); CAM.x += (PL.x - CAM.x) * k; CAM.y += (PL.y - .6 - CAM.y) * k; }
  SHAKE = Math.max(0, SHAKE - dt); FLASH = Math.max(0, FLASH - dt * .9);
  FADE += (FADET - FADE) * Math.min(1, dt * 4); DARKX += (DARKT - DARKX) * Math.min(1, dt * .8);
  ambient(dt);
  if (FRAME % 15 === 0 && G.mode !== 'title') { $('clock').textContent = clockText(); compass(); }
}
function discover() {
  for (const id in PLACES) {
    const p = PLACES[id]; if (G.disc[id] || p.hide) continue;
    if (Math.hypot(PL.x - p.x, PL.y - p.y) < (p.r || (p.tr ? p.tr + 2 : 4))) { G.disc[id] = 1; banner('Descoberto', p.n); sfx('descoberta'); spawnVillagers(id); }
  }
}

/* ---------------- moradores ---------------- */
const VILLAGED = new Set();
function spawnVillagers(id) {
  if (VILLAGED.has(id)) return; const p = PLACES[id]; if (!p.tr && id !== 'jerusalem') return; VILLAGED.add(id);
  const n = id === 'jerusalem' ? 14 : Math.round(p.tr * .9) + 1, r = id === 'jerusalem' ? 9 : p.tr - 1;
  for (let i = 0; i < n; i++) {
    const a = hsh(i, p.x, 21) * 6.283, d = 1.5 + hsh(i, p.y, 22) * r; let [x, y] = nearestFree(p.x + .5 + Math.cos(a) * d, p.y + .5 + Math.sin(a) * d * .8);
    const v = mkNPC({ id: 'm_' + id + i, tag: 'amb', x, y, mode: 'wander', wr: 2.5, home: { x, y }, place: id, look: randLook(p.x * 31 + i * 7), name: 'Morador de ' + p.n });
    if (i === 0 && ['cafarnaum', 'jerusalem', 'jerico', 'magdala', 'betsaida', 'tiro', 'sicar', 'nazare'].includes(id)) { v.shop = 1; v.name = 'Vendedor de ' + p.n; v.mode = 'stand'; }
    if (id === 'jerusalem' && i % 5 === 4) { v.look = LOOKS.soldado; v.name = 'Soldado romano'; v.lines = LINES.soldado; }
  }
  if (id === 'pastores' || id === 'belem') for (let i = 0; i < 6; i++) mkNPC({ id: 'ov' + id + i, tag: 'amb', k: 'sheep', name: 'Ovelha', x: 108 + hsh(i, 1, 3) * 6 - 3, y: 220 + hsh(i, 2, 3) * 3, mode: 'wander', wr: 3, home: { x: 108 + hsh(i, 1, 3) * 6 - 3, y: 220 }, look: {} });
}

/* ---------------- render ---------------- */
function render() {
  const g = ctx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  if (INSIDE) { renderInterior(g); overlays(g); return; }
  const sx = SHAKE ? (Math.random() - .5) * SHAKE * 6 : 0, sy = SHAKE ? (Math.random() - .5) * SHAKE * 6 : 0;
  const vw = VW / Z / TS, vh = VH / Z / TS;
  let cx = clamp(CAM.x, vw / 2, W - vw / 2), cy = clamp(CAM.y, vh / 2, H - vh / 2);
  const ox = Math.round((cx * TS - VW / Z / 2) * SC) / SC + sx, oy = Math.round((cy * TS - VH / Z / 2) * SC) / SC + sy;
  g.setTransform(SC, 0, 0, SC, -ox * SC, -oy * SC);
  const x0 = Math.floor(ox / TS / CH), y0 = Math.floor(oy / TS / CH), x1 = Math.floor((ox + VW / Z) / TS / CH), y1 = Math.floor((oy + VH / Z) / TS / CH);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { if (i < 0 || j < 0 || i * CH >= W || j * CH >= H) continue; g.drawImage(chunk(i, j), i * CH * TS, j * CH * TS, CH * TS + .5, CH * TS + .5); }
  warmChunks(x0, y0, x1, y1);
  // brilhos na água
  const tx0 = Math.max(0, Math.floor(ox / TS)), ty0 = Math.max(0, Math.floor(oy / TS)), tx1 = Math.min(W - 1, Math.ceil((ox + VW / Z) / TS)), ty1 = Math.min(H - 1, Math.ceil((oy + VH / Z) / TS));
  g.fillStyle = 'rgba(235,250,248,.55)';
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) { const t = MAP[y * W + x]; if (t !== DEEP && t !== SHAL) continue; const ph = (NOW / 1400 + hsh(x, y, 3) * 6) % 6; if (ph < 1) { g.globalAlpha = Math.sin(ph * Math.PI); g.beginPath(); g.ellipse(x * 16 + 2 + hsh(x, y, 4) * 12, y * 16 + 1 + hsh(x, y, 5) * 14, 1.6 + ph * 1.6, .45, 0, 0, 6.2832); g.fill(); g.globalAlpha = 1; } }
  // lista de desenho ordenada
  const list = [];
  for (let j = y0 - 1; j <= y1 + 1; j++) for (let i = x0 - 1; i <= x1 + 1; i++) { const b = BUCK.get(i + j * 64); if (b) for (const o of b) list.push([(o.y + (o.h || 1)) * 16, 0, o]); }
  for (const o of DYN) if (o.x > tx0 - 4 && o.x < tx1 + 4 && o.y > ty0 - 4 && o.y < ty1 + 4) list.push([(o.y + 1) * 16, 0, o]);
  for (const n of NPCS) if (!n.hidden && n.x > tx0 - 3 && n.x < tx1 + 3 && n.y > ty0 - 3 && n.y < ty1 + 4) list.push([n.y * 16 - (n.rise || 0) * 0, 1, n]);
  list.push([PL.y * 16, 2, PL]);
  list.sort((a, b) => a[0] - b[0]);
  const pl = playerLook();
  for (const [, t, o] of list) {
    if (t === 0) drawObj(g, o);
    else if (t === 1) {
      const n = o, X = n.x * 16, Y = n.y * 16 - (n.rise ? n.rise * n.rise * 3 : 0) - (n.up || 0);
      if (n.k) drawAnimal(g, n.k, X, Y, n.dir, n.fr);
      else {
        if (n.ride) { drawAnimal(g, 'donkey', X, Y + 2, n.dir === 1 ? 1 : 2, n.fr); drawChar(g, n.look, X, Y - 6, n.dir, 0, { sit: 1, glow: n.glow }); }
        else drawChar(g, n.look, X, Y, n.dir, n.fr, { sit: n.sit, lie: n.lie, carry: n.carry, glow: n.glow || n.rise, pray: n.pray, arms: n.arms, blind: n.blind, alpha: n.fade != null ? n.fade : n.alpha });
      }
    } else drawChar(g, pl, PL.x * 16, PL.y * 16, PL.dir, PL.fr, { carry: G.f.carrega || null });
  }
  for (const f of FX) if (f.k === 'dove') { drawAnimal(g, 'dove', f.cx * 16, f.cy * 16, 2, (NOW / 120 | 0)); const gr = g.createRadialGradient(f.cx * 16, f.cy * 16 - 4, 1, f.cx * 16, f.cy * 16 - 4, 20); gr.addColorStop(0, 'rgba(255,250,230,.6)'); gr.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = gr; g.fillRect(f.cx * 16 - 20, f.cy * 16 - 24, 40, 40); }
  // marcador da missão
  const tgt = G.mode !== 'title' && trackTarget();
  if (tgt) {
    const X = tgt[0] * 16, Y = tgt[1] * 16 - 30 + Math.sin(NOW / 220) * 2;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.save(); g.translate(X + 1, Y + 1); g.rotate(.785); g.fillRect(-3, -3, 6, 6); g.restore();
    g.fillStyle = '#40c4b6'; g.save(); g.translate(X, Y); g.rotate(.785); g.fillRect(-3, -3, 6, 6); g.restore();
  }
  // giver markers
  for (const n of NPCS) if (n.tag.startsWith('giver:') && !n.hidden) { g.fillStyle = '#f4ead5'; g.fillRect(n.x * 16 - 1, n.y * 16 - 31 + Math.sin(NOW / 300) * 1.5, 2, 5); g.fillRect(n.x * 16 - 1, n.y * 16 - 24 + Math.sin(NOW / 300) * 1.5, 2, 2); }
  if (G.f.estrela && isNight()) { const sx2 = 99 * 16, sy2 = 207 * 16; const gr = g.createRadialGradient(sx2, sy2, 1, sx2, sy2, 50); gr.addColorStop(0, 'rgba(255,255,240,.95)'); gr.addColorStop(.1, 'rgba(255,250,220,.5)'); gr.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gr; g.fillRect(sx2 - 50, sy2 - 50, 100, 100); }
  // clima
  g.setTransform(1, 0, 0, 1, 0, 0);
  lighting(g, ox, oy);
  if (WEATHER === 'storm' || WEATHER === 'rain') { g.strokeStyle = 'rgba(190,210,230,.35)'; g.lineWidth = DPR; for (let i = 0; i < 120; i++) { const x = ((i * 97 + NOW * .7) % VW) * DPR, y = ((i * 53 + NOW * 1.3) % VH) * DPR; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5 * DPR, y + 16 * DPR); g.stroke(); } }
  // seta na borda
  if (tgt && G.mode === 'play') {
    const px = (tgt[0] * 16 - ox) * Z, py = (tgt[1] * 16 - oy) * Z;
    if (px < 0 || py < 0 || px > VW || py > VH) {
      const ccx = VW / 2, ccy = VH / 2, a = Math.atan2(py - ccy, px - ccx), m = 46;
      const ex = clamp(ccx + Math.cos(a) * VW, m, VW - m), ey = clamp(ccy + Math.sin(a) * VH, m + 70, VH - m - 40);
      g.save(); g.scale(DPR, DPR); g.translate(ex, ey); g.rotate(a); g.fillStyle = '#40c4b6'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -9); g.lineTo(-4, 0); g.lineTo(-8, 9); g.fill(); g.restore();
    }
  }
  overlays(g);
}
function lighting(g, ox, oy) {
  let d = darkness() * .8;
  const dk = Math.max(d, DARKX);
  if (dk <= .01 && G.time > 400 && (G.time < 1020 || G.time > 1250)) return;
  const L = lctx, w = lightC.width, h = lightC.height;
  L.globalCompositeOperation = 'source-over'; L.clearRect(0, 0, w, h);
  if (G.time > 1000 && G.time < 1200 && DARKX < .1) { const k = 1 - Math.abs(G.time - 1110) / 90; L.fillStyle = `rgba(255,120,50,${Math.max(0, k) * .16})`; L.fillRect(0, 0, w, h); }
  L.fillStyle = `rgba(8,12,34,${dk})`; L.fillRect(0, 0, w, h);
  L.globalCompositeOperation = 'destination-out';
  const light = (x, y, r, a) => { const X = (x * 16 - ox) * Z / 4, Y = (y * 16 - oy) * Z / 4, R = r * 16 * Z / 4; if (X < -R || Y < -R || X > w + R || Y > h + R) return; const gr = L.createRadialGradient(X, Y, 0, X, Y, R); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = gr; L.fillRect(X - R, Y - R, R * 2, R * 2); };
  if (dk > .05) {
    light(PL.x, PL.y - .5, 3.2, .8);
    for (const n of NPCS) { if (n.glow || n.look && n.look.angel) light(n.x, n.y - .8, 3.4, .85); else if (n.carry === 'lamp' || n.torch) light(n.x, n.y - .6, 3.5, .8); }
    const tx0 = Math.floor(ox / TS) - 2, ty0 = Math.floor(oy / TS) - 2, tx1 = tx0 + VW / Z / TS + 4, ty1 = ty0 + VH / Z / TS + 4;
    for (const o of OBJS) { if (o.x < tx0 || o.x > tx1 || o.y < ty0 || o.y > ty1) continue; if (o.k === 'fire') light(o.x + .5, o.y + .5, 3.6, .9); else if (o.k === 'house' && hsh(o.x, o.y, 9) < .5) light(o.x + .4, o.y + o.h - .5, 1.6, .5); }
    for (const o of DYN) if (o.k === 'fire') light(o.x + .5, o.y + .5, 4, .9);
    if (G.f.estrela && isNight()) light(99, 210, 9, .5);
  }
  L.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true; g.drawImage(lightC, 0, 0, w, h, 0, 0, VW * DPR, VH * DPR); g.imageSmoothingEnabled = false;
}
function overlays(g) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (FLASH > 0) { g.fillStyle = `rgba(255,252,240,${Math.min(1, FLASH)})`; g.fillRect(0, 0, cv.width, cv.height); }
  if (FADE > .01) { g.fillStyle = `rgba(12,8,6,${FADE})`; g.fillRect(0, 0, cv.width, cv.height); }
  if (MINI) { g.setTransform(DPR, 0, 0, DPR, 0, 0); MINI.draw(g); }
}
function renderInterior(g) {
  const I = INSIDE, k = Math.min(VW / 300, (VH - 170) / 170) * DPR, ox = (cv.width - 300 * k) / 2, oy = Math.max(8 * DPR, (cv.height - 170 * DPR - 170 * k) / 2);
  g.fillStyle = '#120c08'; g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(k, 0, 0, k, ox, oy);
  const room = I.room;
  const wall = room === 'sinagoga' ? '#d9ccb0' : room === 'ceia' ? '#b48d68' : '#a88462', floor = room === 'sinagoga' ? '#bfae8c' : '#8f7253';
  g.fillStyle = wall; g.fillRect(0, 0, 300, 60); g.fillStyle = shade(wall, -.2); g.fillRect(0, 56, 300, 4);
  g.fillStyle = floor; g.fillRect(0, 60, 300, 110);
  g.fillStyle = shade(floor, -.1); for (let y = 66; y < 170; y += 10) g.fillRect(0, y, 300, 1);
  g.fillStyle = '#2a1e14'; g.fillRect(40, 14, 16, 22); g.fillRect(244, 14, 16, 22);
  if (I.night !== false && isNight()) { g.fillStyle = '#1a2440'; g.fillRect(41, 15, 14, 20); g.fillRect(245, 15, 14, 20); } else { g.fillStyle = '#9ac4d8'; g.fillRect(41, 15, 14, 20); g.fillRect(245, 15, 14, 20); }
  if (room === 'sinagoga') { g.fillStyle = '#8a6a40'; g.fillRect(130, 30, 40, 28); g.fillStyle = '#c9a54a'; g.fillRect(134, 34, 32, 3); for (let i = 0; i < 5; i++) { g.fillStyle = '#efe6d3'; g.fillRect(10 + i * 64, 8, 6, 50); } }
  const lamps = [[80, 40], [220, 40], [150, 24]];
  for (const [x, y] of lamps) { g.fillStyle = '#7a5a2a'; g.fillRect(x - 3, y, 6, 3); g.fillStyle = '#ffd16a'; g.fillRect(x - 1, y - 3 + Math.sin(NOW / 120 + x) * .5, 2, 3); const gr = g.createRadialGradient(x, y, 1, x, y, 40); gr.addColorStop(0, 'rgba(255,200,110,.25)'); gr.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gr; g.fillRect(x - 40, y - 40, 80, 80); }
  if (I.table !== false && room !== 'sinagoga') {
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(84, 112, 136, 8);
    g.fillStyle = '#6b4a2c'; g.fillRect(80, 92, 140, 22); g.fillStyle = '#8a6440'; g.fillRect(80, 92, 140, 5);
    g.fillStyle = '#e9dcc0'; for (let i = 0; i < 5; i++) g.fillRect(96 + i * 26, 94, 8, 3);
    g.fillStyle = '#7a1f3a'; g.fillRect(148, 92, 5, 5);
  }
  const who = I.who || [];
  const n = who.length;
  who.forEach((w, i) => {
    const id = typeof w === 'string' ? w : w.id; const L = (typeof w === 'object' && w.look) || LOOKS[id] || (npc(id) && npc(id).look) || randLook(i + 5);
    let x, y, dir;
    if (w.x != null) { x = w.x; y = w.y; dir = w.dir || 0; }
    else { const a = Math.PI + (i + .5) / n * Math.PI; x = 150 + Math.cos(a) * 92; y = 104 + Math.sin(a) * 30; dir = Math.abs(Math.cos(a)) > .75 ? (Math.cos(a) < 0 ? 2 : 1) : 0; if (I.table === false) { y = 120 + (i % 2) * 18; x = 40 + i * (220 / Math.max(1, n - 1)); dir = 0; } }
    drawChar(g, L, x, y, dir, 0, { glow: id === 'jesus' && I.glow, lie: w.lie, pray: w.pray, sit: w.sit });
  });
  drawChar(g, playerLook(), I.px || 34, I.py || 150, I.pdir != null ? I.pdir : 2, 0, { carry: I.carry });
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * .2, cv.width / 2, cv.height / 2, cv.width * .7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, cv.width, cv.height);
  if (DARKX > .01) { g.fillStyle = `rgba(8,12,34,${DARKX})`; g.fillRect(0, 0, cv.width, cv.height); }
}

/* ---------------- laço principal ---------------- */
let LAST = performance.now();
function frame(ts) {
  NOW = ts; const dt = Math.min(.05, (ts - LAST) / 1000); LAST = ts;
  try { update(dt); render(); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}

/* ---------------- início ---------------- */
function newGame() {
  const name = ($('nome').value || '').trim().slice(0, 18) || (G.fem ? 'Tabita' : 'Tobias');
  Object.assign(G, { name, q: 0, s: 0, f: { crianca: 1 }, c: {}, v: { fe: 0, amor: 0, hum: 0 }, coins: 3, inv: { pao: 1, peixe: 0, oleo: 0 }, disc: {}, ev: {}, side: {}, track: 'main', time: 1290, day: 1 });
  const [x, y] = nearestFree(106.5, 219.5); PL.x = x; PL.y = y; CAM.x = x; CAM.y = y;
  enterGame(false);
}
function enterGame(restoring) {
  $('title').hidden = true; document.body.classList.add('playing'); G.mode = 'play'; FADE = 1; FADET = 0;
  for (const id in G.disc) spawnVillagers(id);
  startStep('main', restoring);
  for (const id in G.side) if (!G.side[id].done) startStep('side:' + id, true);
  refreshGivers(); hud(); compass(); $('clock').textContent = clockText();
  if (!restoring) setTimeout(() => banner(ACTS[0].n, ACTS[0].t, 1), 600);
  save();
}
setInterval(() => { if (G.mode !== 'title') refreshGivers(); }, 1500);
/* ---------------- criador de aparência ---------------- */
function mountCreator(box) {
  if (!G.look) G.look = defLook(G.fem);
  box.innerHTML = `<div class="cr"><div class="crp"><canvas class="crcv" width="240" height="300" aria-label="Prévia da sua aparência"></canvas><div class="crb"><button type="button" data-rot>Girar</button><button type="button" data-rnd>Sortear</button></div></div><div class="cro"></div></div>`;
  const pc = box.querySelector('canvas'), c2 = pc.getContext('2d'), opts = box.querySelector('.cro');
  const rows = [['skin', 'Pele'], ['hair', 'Cabelo'], ['hs', 'Penteado'], ['bs', 'Barba'], ['head', 'Cabeça'], ['hc', 'Cor do pano'], ['robe', 'Túnica'], ['sash', 'Faixa'], ['build', 'Porte'], ['h', 'Altura']];
  const ROT = [0, 2, 3, 1]; let dir = 0, fr = 0;
  const draw = () => {
    c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, 240, 300);
    c2.setTransform(8, 0, 0, 8, 120, 278); drawChar(c2, lookFrom(G.look, G.fem, 0), 0, 0, dir, fr, {});
  };
  const changed = () => { render(); if (G.mode !== 'title') save(); };
  function render() {
    opts.innerHTML = rows.filter(([k]) => !(k === 'bs' && G.fem) && !(k === 'hc' && !G.look.head)).map(([k, lab]) => `<div class="crr"><span>${lab}</span><div role="group" aria-label="${lab}">` + PLOOK[k].map((v, i) => {
      const val = Array.isArray(v) ? v[0] : v, on = G.look[k] === val;
      return Array.isArray(v) ? `<button type="button" class="crt" data-k="${k}" data-i="${i}" aria-pressed="${on}">${v[1]}</button>`
        : `<button type="button" class="crs" data-k="${k}" data-i="${i}" aria-pressed="${on}" aria-label="${lab}, tom ${i + 1}" style="background:${val}"></button>`;
    }).join('') + '</div></div>').join('');
    draw();
  }
  opts.onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; const v = PLOOK[b.dataset.k][+b.dataset.i]; G.look[b.dataset.k] = Array.isArray(v) ? v[0] : v; changed(); };
  box.querySelector('[data-rot]').onclick = () => { dir = ROT[(ROT.indexOf(dir) + 1) % 4]; draw(); };
  box.querySelector('[data-rnd]').onclick = () => {
    for (const k in PLOOK) { if (k === 'bs' && G.fem) continue; const a = PLOOK[k], v = a[(Math.random() * a.length) | 0]; G.look[k] = Array.isArray(v) ? v[0] : v; }
    changed();
  };
  const tick = setInterval(() => { if (!pc.isConnected) { clearInterval(tick); return; } fr = fr ? (fr % 4) + 1 : 1; if (fr > 4) fr = 1; draw(); }, 200);
  render();
  return { refresh: render };
}
function boot(data) {
  const sv = (data && data.G) || loadSave();
  $('cont').hidden = !sv;
  if (sv) $('cont').onclick = () => { ac(); restore(sv); enterGame(true); };
  $('start').onclick = () => { ac(); newGame(); };
  G.look = defLook(G.fem); const TC = mountCreator($('tcr'));
  document.querySelectorAll('#gen button').forEach(b => b.onclick = () => {
    G.fem = +b.dataset.g; document.querySelectorAll('#gen button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('nome').placeholder = G.fem ? 'Tabita' : 'Tobias';
    const d = defLook(G.fem); Object.assign(G.look, { hs: d.hs, bs: d.bs, head: d.head, hc: d.hc }); TC.refresh();
  });
  $('bJ').onclick = () => togglePanel('diario'); $('bM').onclick = () => togglePanel('mapa');
  $('bS').onclick = () => { MUTED = !MUTED; $('bS').textContent = MUTED ? 'Som: não' : 'Som: sim'; ac(); };
  if (data && data.G && data.live) { restore(data.G); enterGame(true); }
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => ({ G: G.mode === 'title' ? null : snapshot(), live: G.mode !== 'title' }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
