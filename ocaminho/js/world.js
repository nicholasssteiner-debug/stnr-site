'use strict';
/* ===================== O Caminho — o mundo (Galileia, Samaria, Judeia) ===================== */
const W = 180, H = 240, TS = 16, CH = 16;
const DEEP = 0, SHAL = 1, SAND = 2, GRASS = 3, STEP = 4, DES = 5, ROCK = 6, MNT = 7, ROAD = 8, PAVE = 9,
  FIELD = 10, VINE = 11, MARSH = 12, SNOW = 13, WALL = 14, DIRT = 15;
const MAP = new Uint8Array(W * H), SOLID = new Uint8Array(W * H), RES = new Uint8Array(W * H);
const OBJS = [], BUCK = new Map();

function hsh(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function vn(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, f = t => t * t * (3 - 2 * t);
  const a = hsh(xi, yi, s), b = hsh(xi + 1, yi, s), c = hsh(xi, yi + 1, s), d = hsh(xi + 1, yi + 1, s), U = f(u), V = f(v);
  return a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V;
}
function fbm(x, y, s = 0) { return vn(x, y, s) * .55 + vn(x * 2.03, y * 2.03, s + 11) * .3 + vn(x * 4.1, y * 4.1, s + 23) * .15; }
const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? MNT : MAP[y * W + x];
const setT = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) MAP[y * W + x] = t; };
const isWater = t => t === DEEP || t === SHAL;
let RS = 20261218;
function rnd() { RS = (Math.imul(RS, 1664525) + 1013904223) >>> 0; return RS / 4294967296; }

const LAKE = { x: 131, y: 47, rx: 12, ry: 17 }, DEAD = { x: 138, y: 213, rx: 7, ry: 22 };
function ell(e, x, y) { const dx = (x - e.x) / e.rx, dy = (y - e.y) / e.ry; return Math.sqrt(dx * dx + dy * dy) + (fbm(x / 4, y / 4, 9) - .5) * .16; }
function riverX(y) {
  if (y >= 12 && y < 31) { const t = (y - 12) / 18; return 139 - 8 * t + 1.2 * Math.sin(y * .5) * Math.sin(Math.PI * t); }
  if (y >= 62 && y <= 193) { const t = (y - 62) / 131; return 131 + 7 * t + 2.6 * Math.sin(y * .13) * Math.sin(Math.PI * t); }
  return null;
}
function coastX(y) { return 27 + y * .11 + (fbm(1.5, y / 9, 4) - .5) * 7; }

/* Lugares (coordenadas em ladrilhos). tr = raio da aldeia; r = raio de descoberta */
const PLACES = {
  belem: { n: 'Belém', x: 98, y: 214, tr: 5, reg: 'judeia' },
  pastores: { n: 'Campo dos Pastores', x: 108, y: 218, r: 6, reg: 'judeia' },
  jerusalem: { n: 'Jerusalém', x: 99, y: 191, r: 12, reg: 'jerusalem' },
  templo: { n: 'O Templo', x: 104, y: 188, hide: 1 },
  gabata: { n: 'Pretório', x: 94, y: 187, hide: 1 },
  caifas: { n: 'Pátio de Caifás', x: 93, y: 197, hide: 1 },
  cenaculo: { n: 'Cenáculo', x: 96, y: 200, hide: 1 },
  siloe: { n: 'Tanque de Siloé', x: 104, y: 197, hide: 1 },
  rico: { n: 'Casa do rico', x: 103, y: 196, hide: 1 },
  getsemani: { n: 'Getsêmani', x: 112, y: 194, r: 3, reg: 'judeia' },
  oliveiras: { n: 'Monte das Oliveiras', x: 115, y: 187, r: 4, reg: 'judeia' },
  betania: { n: 'Betânia', x: 121, y: 196, tr: 4, reg: 'judeia' },
  betfage: { n: 'Betfagé', x: 118, y: 184, tr: 3, reg: 'judeia' },
  golgota: { n: 'Gólgota', x: 85, y: 184, r: 3, reg: 'judeia' },
  jardim: { n: 'Jardim do Sepulcro', x: 82, y: 189, r: 3, reg: 'judeia' },
  emaus: { n: 'Emaús', x: 69, y: 186, tr: 4, reg: 'judeia' },
  jerico: { n: 'Jericó', x: 126, y: 176, tr: 6, reg: 'judeia' },
  jordao: { n: 'Betânia além do Jordão', x: 133, y: 171, r: 5, reg: 'judeia' },
  estrada: { n: 'Estrada de Jericó', x: 123, y: 186, r: 3, reg: 'judeia', hide: 1 },
  deserto: { n: 'Deserto da Judeia', x: 124, y: 212, r: 7, reg: 'judeia' },
  sicar: { n: 'Sicar', x: 103, y: 123, tr: 5, reg: 'samaria' },
  poco: { n: 'Poço de Jacó', x: 108, y: 128, r: 3, reg: 'samaria' },
  fronteira: { n: 'Aldeia da fronteira', x: 103, y: 96, tr: 3, reg: 'samaria' },
  naim: { n: 'Naim', x: 106, y: 79, tr: 4, reg: 'galileia' },
  nazare: { n: 'Nazaré', x: 95, y: 67, tr: 6, reg: 'galileia' },
  precipicio: { n: 'Precipício de Nazaré', x: 90, y: 73, hide: 1 },
  tabor: { n: 'Monte Tabor', x: 110, y: 67, r: 4, reg: 'galileia' },
  cana: { n: 'Caná', x: 96, y: 46, tr: 5, reg: 'galileia' },
  magdala: { n: 'Magdala', x: 111, y: 47, tr: 5, reg: 'galileia' },
  cafarnaum: { n: 'Cafarnaum', x: 118, y: 32, tr: 6, reg: 'galileia' },
  monte: { n: 'Monte das Bem-aventuranças', x: 123, y: 21, r: 4, reg: 'galileia' },
  betsaida: { n: 'Betsaida', x: 141, y: 25, tr: 5, reg: 'galileia' },
  campo: { n: 'Campo verde de Betsaida', x: 149, y: 37, r: 6, reg: 'galileia' },
  gadara: { n: 'Gadara', x: 153, y: 58, tr: 5, reg: 'decapolis' },
  sepulcros: { n: 'Sepulcros de Gadara', x: 146, y: 55, hide: 1 },
  cesareia: { n: 'Cesareia de Filipe', x: 135, y: 13, tr: 5, reg: 'galileia' },
  tiro: { n: 'Tiro', x: 41, y: 15, tr: 6, reg: 'fenicia' },
};

const ROADS = [
  [[41, 15], [60, 23], [80, 34], [96, 46]],
  [[96, 46], [104, 45], [111, 47]],
  [[111, 47], [114, 40], [118, 33]],
  [[118, 33], [124, 27], [131, 26], [141, 25]],
  [[124, 27], [123, 23]],
  [[141, 25], [138, 19], [135, 13]],
  [[141, 25], [146, 31], [149, 37]],
  [[149, 37], [151, 46], [153, 58]],
  [[96, 46], [95, 56], [95, 67]],
  [[95, 67], [101, 73], [106, 79]],
  [[106, 79], [110, 70]],
  [[111, 47], [116, 58], [124, 66], [127, 75], [127, 100], [129, 130], [130, 155], [126, 176]],
  [[95, 67], [99, 85], [103, 96], [103, 108], [103, 123]],
  [[103, 123], [108, 128]],
  [[103, 123], [103, 145], [101, 165], [99, 181]],
  [[126, 176], [131, 173], [133, 171]],
  [[109, 191], [114, 191], [118, 193], [121, 195]],
  [[121, 195], [123, 188], [124, 182], [126, 176]],
  [[116, 191], [118, 185]],
  [[109, 190], [112, 193]],
  [[89, 190], [80, 189], [69, 186]],
  [[89, 189], [86, 185]],
  [[99, 201], [99, 207], [98, 214]],
  [[98, 214], [108, 218]],
  [[108, 218], [118, 211], [124, 212]],
  [[95, 67], [90, 72]],
];

function addObj(o) {
  OBJS.push(o);
  const k = Math.floor(o.x / CH) + Math.floor((o.y + (o.h || 1)) / CH) * 64;
  if (!BUCK.has(k)) BUCK.set(k, []);
  BUCK.get(k).push(o);
  if (o.solid !== false) {
    const w = o.w || 1, h = o.h || 1;
    if (o.k === 'house' || o.big) { for (let y = o.y; y < o.y + h; y++) for (let x = o.x; x < o.x + w; x++) SOLID[y * W + x] = 1; }
    else SOLID[Math.floor(o.y) * W + Math.floor(o.x)] = 1;
  }
  return o;
}
function reserve(x, y, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.round(x + i), Y = Math.round(y + j); if (X >= 0 && Y >= 0 && X < W && Y < H && i * i + j * j <= r * r + 1) RES[Y * W + X] = 1; } }
function fillT(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, t); }
function freeRect(x, y, w, h, gap) {
  for (let j = y - gap; j < y + h + gap; j++) for (let i = x - gap; i < x + w + gap; i++) {
    if (i < 0 || j < 0 || i >= W || j >= H) return false;
    const t = MAP[j * W + i]; if (SOLID[j * W + i]) return false;
    if (j >= y && j < y + h && i >= x && i < x + w) { if (t !== DIRT && t !== PAVE) return false; }
    else if (t === ROAD || isWater(t) || t === WALL) { if (j >= y - 1 && j <= y + h && i >= x && i < x + w) return false; }
  }
  return true;
}
const HCOL = [
  { wall: '#d9c6a0', roof: '#cdb68f' }, { wall: '#c8a57c', roof: '#bb9a70' }, { wall: '#e3d5b6', roof: '#d6c49e' },
  { wall: '#b99572', roof: '#a98866' }, { wall: '#d2b994', roof: '#c3a985' }, { wall: '#ccb08a', roof: '#ab9067' },
];
function house(x, y, w, h, extra) { return addObj(Object.assign({ k: 'house', x, y, w, h, v: (hsh(x, y, 3) * HCOL.length) | 0 }, extra || {})); }

function genWorld() {
  // ---- base do terreno
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x / 13, y / 13, 1), m = fbm(x / 9, y / 9, 5);
    let dry = (y - 50) / 230 + (n - .5) * .9;
    if (y > 150 && x > 111) dry += (x - 111) / 16;
    if (x > 146 && y > 60) dry += .15;
    let t = dry < .3 ? GRASS : dry < .82 ? STEP : DES;
    if (m > .675) t = MNT; else if (m > .615) t = ROCK;
    if (y < 3 || y > H - 3 || x > W - 3) t = MNT;
    MAP[y * W + x] = t;
  }
  // Hermom e Tabor
  for (let y = 0; y < 22; y++) for (let x = 130; x < W; x++) { const d = Math.hypot(x - 148, y - 5); if (d < 4) setT(x, y, SNOW); else if (d < 9 + (fbm(x / 3, y / 3, 2) - .5) * 3) setT(x, y, MNT); }
  for (let y = 54; y < 70; y++) for (let x = 105; x < 121; x++) { const d = Math.hypot(x - 113, (y - 61) * 1.1); if (d < 4.2) setT(x, y, MNT); else if (d < 5.2 && at(x, y) !== MNT) setT(x, y, GRASS); }
  // ---- águas
  for (let y = 0; y < H; y++) {
    const cx = coastX(y);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x < cx) MAP[i] = DEEP; else if (x < cx + 1.3) MAP[i] = SHAL; else if (x < cx + 3.2) MAP[i] = SAND;
      for (const e of [LAKE, DEAD]) {
        const d = ell(e, x, y);
        if (d < .9) MAP[i] = DEEP; else if (d < 1) MAP[i] = SHAL; else if (d < 1.1 && MAP[i] !== DEEP && MAP[i] !== SHAL) MAP[i] = e === DEAD ? DES : SAND;
      }
      const rx = riverX(y);
      if (rx !== null) {
        const d = Math.abs(x - rx);
        if (d < 1.25) MAP[i] = SHAL; else if (d < 3.6 && MAP[i] !== DEEP && MAP[i] !== SHAL && MAP[i] !== SNOW) MAP[i] = MARSH;
      }
    }
  }
  // ---- limpar arredores dos lugares
  for (const id in PLACES) {
    const p = PLACES[id], r = (p.tr || 2) + 4;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = p.x + i, y = p.y + j, t = at(x, y);
      if (i * i + j * j <= r * r && (t === MNT || t === ROCK)) setT(x, y, y < 130 ? GRASS : STEP);
    }
  }
  // ---- estradas
  for (const R of ROADS) for (let s = 0; s < R.length - 1; s++) {
    const [ax, ay] = R[s], [bx, by] = R[s + 1], L = Math.hypot(bx - ax, by - ay);
    for (let t = 0; t <= L; t += .25) {
      const x = ax + (bx - ax) * t / L, y = ay + (by - ay) * t / L;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const X = Math.round(x + i * .5), Y = Math.round(y + j * .5);
        const d = Math.hypot(i * .5, j * .5);
        const tt = at(X, Y);
        if (d <= .6 && tt !== DEEP) setT(X, Y, ROAD);
        else if (d <= 1 && (tt === MNT || tt === SNOW)) setT(X, Y, STEP);
      }
      reserve(x, y, 1);
    }
  }
  // ---- Jerusalém
  const x0 = 89, x1 = 109, y0 = 181, y1 = 201;
  for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { const t = at(x, y); if (t === MNT || t === ROCK) setT(x, y, STEP); }
  fillT(x0, y0, x1, y1, PAVE);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { RES[y * W + x] = 1; if (x === x0 || x === x1 || y === y0 || y === y1) setT(x, y, WALL); }
  for (const [x, y] of [[x1, 190], [x1, 191], [x0, 189], [x0, 190], [x0, 191], [99, y0], [100, y0], [99, y1], [100, y1]]) setT(x, y, PAVE);
  // Siloé
  fillT(104, 198, 106, 199, SHAL);
  addObj({ k: 'temple', x: 103, y: 182, w: 4, h: 4, big: 1 });
  addObj({ k: 'fort', x: 91, y: 182, w: 4, h: 3, big: 1 });
  addObj({ k: 'palace', x: 91, y: 192, w: 4, h: 3, big: 1, id: 'palacio' });
  house(95, 197, 3, 3, { id: 'cenaculo', two: 1 });
  house(101, 193, 4, 3, { id: 'casa_rico', c: { wall: '#ece2c8', roof: '#d9cba8' } });
  addObj({ k: 'fire', x: 93, y: 196, solid: false, id: 'fogo_caifas' });
  const keep = [[x0 + 1, y0 + 1, x1 - 1, y0 + 1], [98, y0, 101, y1], [x0, 189, x1, 192], [101, 182, 108, 189], [90, 185, 98, 189], [90, 195, 95, 197], [94, 200, 99, 200], [102, 196, 107, 200]];
  const kept = (x, y) => keep.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
  for (let k = 0; k < 400; k++) {
    const w = 2 + (rnd() * 2 | 0), h = 2 + (rnd() * 2 | 0), x = x0 + 1 + (rnd() * (x1 - x0 - w) | 0), y = y0 + 1 + (rnd() * (y1 - y0 - h) | 0);
    let ok = freeRect(x, y, w, h, 1);
    for (let j = y - 1; ok && j <= y + h; j++) for (let i = x; i < x + w; i++) if (kept(i, j)) { ok = false; break; }
    if (ok) house(x, y, w, h);
  }
  // Gólgota e jardim
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j < 9) { const t = at(85 + i, 183 + j); if (t !== ROAD) setT(85 + i, 183 + j, ROCK); }
  reserve(85, 184, 3);
  addObj({ k: 'tomb', x: 81, y: 186, w: 3, h: 2, big: 1, id: 'tumulo' });
  reserve(82, 188, 2);
  for (const [x, y] of [[78, 186], [86, 187], [79, 191], [85, 191], [77, 188]]) addObj({ k: 'olive', x, y });

  // ---- aldeias
  for (const id in PLACES) {
    const p = PLACES[id]; if (!p.tr) continue;
    const r = p.tr;
    for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) {
      const x = p.x + i, y = p.y + j, t = at(x, y), d = Math.hypot(i, j * 1.15) + (fbm(x / 3, y / 3, 6) - .5) * 1.6;
      if (d < r && !isWater(t) && t !== ROAD) { setT(x, y, DIRT); RES[y * W + x] = 1; }
    }
    reserve(p.x, p.y, 2);
    const specials = TOWNX[id] ? TOWNX[id](p) : null;
    for (let k = 0; k < r * 14; k++) {
      const w = 2 + (rnd() * 2.2 | 0), h = 2 + (rnd() * 1.6 | 0), a = rnd() * 6.283, dd = 2 + rnd() * (r - 1.5);
      const x = Math.round(p.x + Math.cos(a) * dd - w / 2), y = Math.round(p.y + Math.sin(a) * dd * .85 - h / 2);
      if (Math.hypot(x + w / 2 - p.x, y + h / 2 - p.y) < 2.6) continue;
      if (freeRect(x, y, w, h, 1)) house(x, y, w, h);
    }
    // campos ao redor
    for (let k = 0; k < 4; k++) {
      const a = hsh(k, p.x, 4) * 6.283, d = r + 3 + hsh(k, p.y, 5) * 4, cx = Math.round(p.x + Math.cos(a) * d), cy = Math.round(p.y + Math.sin(a) * d);
      const tt = (id === 'cana' || id === 'nazare' || id === 'betania' || id === 'belem') && k % 2 ? VINE : FIELD;
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const x = cx + i, y = cy + j, t = at(x, y); if ((t === GRASS || t === STEP) && !RES[y * W + x]) { setT(x, y, tt); RES[y * W + x] = 1; } }
    }
  }
  // ---- objetos especiais fora das aldeias
  for (const [x, y] of [[146, 54], [145, 56], [147, 57]]) addObj({ k: 'tomb2', x, y, w: 2, h: 1, big: 1 });
  reserve(146, 56, 3);
  addObj({ k: 'tomb2', x: 124, y: 198, w: 2, h: 1, big: 1, id: 'tumulo_lazaro' });
  reserve(124, 199, 2);
  addObj({ k: 'stable', x: 102, y: 217, w: 3, h: 2, big: 1, id: 'estabulo' });
  reserve(103, 219, 2);
  addObj({ k: 'well', x: 108, y: 127, id: 'poco_jaco' });
  reserve(108, 128, 3);
  addObj({ k: 'syc', x: 123, y: 180, id: 'sicomoro' });
  reserve(124, 181, 1);
  // Nazaré — precipício
  for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) { const t = at(90 + i, 75 + j); if (t !== ROAD && j >= 0) setT(90 + i, 75 + j, MNT); }
  fillT(88, 72, 92, 73, ROCK); reserve(90, 72, 2);
  // Monte das Bem-aventuranças e Oliveiras: grama e flores
  for (let j = -5; j <= 5; j++) for (let i = -6; i <= 6; i++) { const x = 123 + i, y = 20 + j; if (at(x, y) !== ROAD && !isWater(at(x, y))) setT(x, y, GRASS); }
  reserve(123, 20, 4);
  for (let y = 181; y < 198; y++) for (let x = 110; x < 120; x++) { const t = at(x, y); if (t === DES || t === STEP || t === ROCK || t === MNT) setT(x, y, GRASS); }
  reserve(112, 194, 2);
  // Campo verde de Betsaida
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 7; i++) { const x = 149 + i, y = 37 + j; if (!isWater(at(x, y)) && at(x, y) !== ROAD) setT(x, y, GRASS); }
  reserve(149, 37, 5);
  // Campo dos pastores
  for (let j = -5; j <= 5; j++) for (let i = -6; i <= 6; i++) { const x = 108 + i, y = 218 + j; if (at(x, y) !== ROAD) setT(x, y, STEP); }
  reserve(108, 218, 3);

  // ---- vegetação e pedras
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (RES[i] || SOLID[i]) continue;
    const t = MAP[i], r = hsh(x, y, 77), grove = fbm(x / 6, y / 6, 31) > .63;
    const nearJer = x >= 109 && x <= 120 && y >= 181 && y <= 198;
    const jerico = Math.hypot(x - 126, y - 176) < 11;
    let k = null;
    if (t === GRASS) { if (nearJer && r < .2) k = 'olive'; else if (grove && r < .2) k = 'olive'; else if (r < .025) k = 'olive'; else if (r < .04) k = 'tree'; else if (r < .048) k = 'bush'; else if (r < .052) k = 'cypress'; }
    else if (t === STEP) { if (jerico && r < .16) k = 'palm'; else if (grove && r < .08) k = 'olive'; else if (r < .012) k = 'olive'; else if (r < .026) k = 'bush'; else if (r < .034) k = 'rock'; }
    else if (t === DES) { if (jerico && r < .14) k = 'palm'; else if (r < .014) k = 'rock'; else if (r < .02) k = 'dbush'; }
    else if (t === ROCK) { if (r < .14) k = 'rock'; }
    else if (t === MARSH) { if (r < .06) k = r < .03 ? 'tam' : 'palm'; }
    else if (t === SAND) { if (r < .015) k = 'palm'; }
    if (k) addObj({ k, x, y, solid: k !== 'bush' && k !== 'dbush' });
  }
}

/* extras por aldeia: devolvem nada; criam objetos fixos e reservam espaço */
const TOWNX = {
  cafarnaum(p) {
    house(113, 27, 4, 3, { id: 'sinagoga_caf', syn: 1 }); reserve(115, 31, 1);
    house(118, 35, 3, 2, { id: 'casa_pedro' }); reserve(119, 37, 1);
    house(112, 34, 3, 2, { id: 'casa_centuriao', c: { wall: '#e8dcc4', roof: '#cbb48c' } });
    addObj({ k: 'booth', x: 125, y: 29, solid: false, id: 'coletoria' });
    house(114, 37, 3, 2, { id: 'casa_jairo' }); reserve(115, 39, 1);
    shoreBoats(p, 2, 1);
  },
  betsaida(p) { shoreBoats(p, 0, 1); },
  magdala(p) { shoreBoats(p, 1, 0); addObj({ k: 'rack', x: p.x + 3, y: p.y + 2, solid: false }); addObj({ k: 'rack', x: p.x + 3, y: p.y - 1, solid: false }); },
  tiro(p) { shoreBoats(p, -1, 0); },
  campo(p) { },
  cana(p) { addObj({ k: 'well', x: p.x - 2, y: p.y + 2, id: 'poco_cana' }); reserve(p.x - 2, p.y + 3, 1); },
  nazare(p) { house(p.x + 2, p.y - 4, 4, 3, { id: 'sinagoga_naz', syn: 1 }); reserve(p.x + 4, p.y - 1, 1); addObj({ k: 'well', x: p.x - 3, y: p.y + 1, id: 'poco_naz' }); },
  sicar(p) { addObj({ k: 'well', x: p.x - 2, y: p.y - 2, id: 'poco_sicar' }); },
  jerico(p) { house(p.x + 2, p.y - 4, 4, 3, { id: 'casa_zaqueu', c: { wall: '#e9dcc0', roof: '#cfa77a' } }); reserve(p.x + 4, p.y - 1, 1); house(p.x - 5, p.y - 1, 3, 2, { id: 'estalagem' }); reserve(p.x - 4, p.y + 1, 1); },
  betania(p) { house(p.x - 1, p.y - 3, 3, 2, { id: 'casa_marta' }); reserve(p.x, p.y - 1, 1); },
  emaus(p) { house(p.x - 1, p.y - 3, 3, 2, { id: 'casa_emaus' }); reserve(p.x, p.y - 1, 1); },
  gadara(p) { },
  belem(p) { },
};
function shoreBoats(p, dx, dy) {
  // procura a água a partir do centro da aldeia, em direção ao lago ou ao mar
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 0], [1, -1], [-1, 1]];
  for (const [ax, ay] of dirs) {
    let x = p.x, y = p.y;
    for (let s = 0; s < 14; s++) {
      x += ax; y += ay; const t = at(x, y);
      if (isWater(t)) {
        addObj({ k: 'boat', x: x + (ax > 0 ? .5 : -1), y: y, solid: false, id: 'barco_' + p.n });
        addObj({ k: 'boat', x: x + ax + (ay ? 1.5 : 0), y: y + 2 + ay, solid: false, id: 'barco2_' + p.n });
        p.shore = [x - ax, y - ay]; p.water = [x + ax * 2, y + ay * 2];
        return;
      }
    }
  }
}
genWorld();

/* utilidades de lugar */
function placePos(id, dx = 0, dy = 0) { const p = PLACES[id]; return [p.x + .5 + dx, p.y + .5 + dy]; }
function nearestFree(x, y) {
  if (!blockedAt(x, y)) return [x, y];
  for (let r = 1; r < 8; r++) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a / 16 * 6.283) * r, Y = y + Math.sin(a / 16 * 6.283) * r; if (!blockedAt(X, Y)) return [X, Y]; }
  return [x, y];
}
function blockedT(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
  const i = ty * W + tx; if (SOLID[i]) return true; const t = MAP[i];
  return t === DEEP || t === MNT || t === WALL || t === SNOW;
}
function blockedAt(x, y) { return blockedT(Math.floor(x), Math.floor(y)); }
