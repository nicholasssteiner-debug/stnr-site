/* ===================== O Caminho 3D — jogo ===================== */
import { THREE, S, buildHeights, groundY, tileAt, buildTerrain, buildStatic, makeChar, animChar, nameSprite, G3, flatMat, Merger, shade } from './gfx.js';
import { RATE, EVENTS, LEGS, buildTimeline, JOIN_FROM, ARREST_AT, END_AT, ndFor, sinceArrest, MISSIONS, missionEvent, INVITE, INVITE2, SEVENTY, travelMin } from './timeline.js';
const $ = id => document.getElementById(id);
const KEY = 'o-caminho-3d-v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/* ---------------- renderização ---------------- */
const cv = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x9cc4e4, 60, 210); scene.background = new THREE.Color(0x9cc4e4);
const cam = new THREE.PerspectiveCamera(62, 1, .1, 420);
const hemi = new THREE.HemisphereLight(0xe6f0ff, 0x6a5a40, 1.4), sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
const amb = new THREE.AmbientLight(0xfff4e0, .9); scene.add(hemi, sun, sun.target, amb);
let RETRO = localStorage.getItem('oc3d-retro') !== '0';
function resize() {
  const w = innerWidth, h = innerHeight, k = RETRO ? Math.min(1, 460 / h) : Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(1); renderer.setSize(Math.round(w * k), Math.round(h * k), false);
  cv.style.imageRendering = RETRO ? 'pixelated' : 'auto';
  cam.aspect = w / h; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------------- mundo ---------------- */
buildHeights();
const { water } = buildTerrain(scene);
const STATIC = buildStatic(scene);
buildTimeline();
const stars = (() => { const n = 600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = hsh(i, 1, 5) * TAU, e = hsh(i, 2, 5) * 1.3 + .1; p[i * 3] = Math.cos(a) * Math.cos(e) * 380; p[i * 3 + 1] = Math.sin(e) * 380; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 380; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, fog: false })); scene.add(m); return m; })();
const rain = (() => { const n = 900, p = new Float32Array(n * 6); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8b8c8, transparent: true, opacity: .55 })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; })();
const tW = (tx, ty) => [tx * S, ty * S];
const blockedW = (x, z) => blockedAt(x / S, z / S);
const isWaterW = (x, z) => isWater(tileAt(x, z));

/* ---------------- objetos de missão (malhas simples) ---------------- */
function mk(fn) { const M = new Merger(); fn(M); const m = M.build(flatMat); return m; }
const MESH = {
  jar: () => mk(M => { M.add(G3.cyl, 0, 0, 0, 0, .32, .9, .32, '#bdb29c'); M.add(G3.cyl, 0, .9, 0, 0, .22, .12, .22, '#a99e88'); }),
  water: () => mk(M => M.add(G3.disc, 0, .93, 0, 0, .2, .02, .2, '#4fa3b0')),
  wine: () => mk(M => M.add(G3.disc, 0, .93, 0, 0, .2, .02, .2, '#7a1f3a')),
  pitcher: () => mk(M => { M.add(G3.cyl, 0, 0, 0, 0, .14, .32, .14, '#b98a5a'); M.add(G3.cyl, 0, .32, 0, 0, .08, .08, .08, '#a87a4a'); }),
  basket: () => mk(M => { M.add(G3.cyl, 0, 0, 0, 0, .3, .32, .3, '#a5814a'); for (let i = 0; i < 4; i++) M.add(G3.ico, Math.cos(i * 1.6) * .14, .34, Math.sin(i * 1.6) * .14, i, .1, .07, .1, '#e3b867'); }),
  branch: () => mk(M => { M.add(G3.box, 0, .05, 0, .4, .06, .06, 1.6, '#4f7d34'); for (let i = 0; i < 8; i++) M.add(G3.boxc, Math.sin(.4) * (i * .18 - .6), .08, Math.cos(.4) * (i * .18 - .6), .4 + (i % 2 ? .9 : -.9), .5, .02, .08, '#5f9a3a'); }),
  stretcher: () => mk(M => { M.add(G3.box, 0, 0, 0, 0, .75, .08, 2.1, '#c9b48e'); M.add(G3.box, -.42, -.02, 0, 0, .06, .06, 2.6, '#6b4a2a'); M.add(G3.box, .42, -.02, 0, 0, .06, .06, 2.6, '#6b4a2a'); }),
  boat: () => mk(M => { M.add(G3.box, 0, -.35, 0, 0, 1.7, .6, 5, '#6b4a2c'); M.add(G3.box, 0, .25, 0, 0, 1.5, .08, 4.6, '#4a3220'); M.add(G3.box, 0, -.1, 2.55, 0, .9, .5, .3, '#5b3d22'); M.add(G3.cyl, 0, 0, .9, 0, .07, 3.2, .07, '#5a3c22'); M.add(G3.box, 0, 2.9, .9, 0, 1.8, .12, .12, '#c9bc9c'); }),
  torch: () => mk(M => { M.add(G3.cyl, 0, 0, 0, 0, .03, .7, .03, '#5a3c22'); }),
  marker: () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#40c4b6'; g.strokeStyle = '#0d3b36'; g.lineWidth = 5; g.beginPath(); g.moveTo(32, 4); g.lineTo(58, 32); g.lineTo(32, 60); g.lineTo(6, 32); g.closePath(); g.stroke(); g.fill(); const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); s.renderOrder = 20; return s; },
  bang: () => { const c = document.createElement('canvas'); c.width = 48; c.height = 64; const g = c.getContext('2d'); g.font = '900 56px Cinzel, serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#3a2410'; g.strokeText('!', 24, 54); g.fillStyle = '#f2c14e'; g.fillText('!', 24, 54); const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(.5, .66, 1); s.renderOrder = 21; return s; },
  cross: () => mk(M => { M.add(G3.box, 0, 0, 0, 0, .3, 5.2, .3, '#6a4a2e'); M.add(G3.box, 0, 3.6, 0, 0, 2.6, .28, .28, '#6a4a2e'); }),
};
const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040 });
function makeDonkey() {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const M = new Merger(), c = '#8f857a';
  M.add(G3.boxc, 0, .95, 0, 0, .5, .5, 1.2, c); M.add(G3.boxc, 0, 1.25, .75, -.6, .25, .3, .55, c); M.add(G3.boxc, 0, 1.5, 1.0, 0, .26, .26, .45, '#a39a8e');
  M.add(G3.boxc, -.08, 1.78, .9, 0, .06, .3, .08, c, -.2); M.add(G3.boxc, .08, 1.78, .9, 0, .06, .3, .08, c, -.2); M.add(G3.boxc, 0, .95, -.65, 0, .06, .45, .06, '#4a423a', .4);
  g.add(new THREE.Mesh(M.build(flatMat).geometry, flatMat));
  const legs = []; for (const [x, z] of [[-.17, .45], [.17, .45], [-.17, -.45], [.17, -.45]]) { const L = new THREE.Mesh(G3.box, new THREE.MeshLambertMaterial({ color: 0x5a524a, flatShading: true })); L.scale.set(.1, .72, .1); L.position.set(x, 0, z); g.add(L); legs.push(L); }
  return { root, g, legs, ph: 0, donkey: true, aL: { rotation: { set() { } } }, aR: { rotation: { set() { } } } };
}

/* ---------------- estado ---------------- */
let ST = null, MODE = 'title';
const PLOOK = {
  skin: ['#e3b98f', '#cf9a6c', '#b98358', '#9c6a42', '#7d5032', '#5c3a22'], hair: ['#1c1410', '#3b2a1c', '#6a4a2e', '#9a6a3a', '#c9a06a', '#8a8580'],
  robe: ['#4d6a78', '#8a6a4a', '#6f7d4e', '#9a4e3a', '#5b4d3c', '#c9b48e', '#6a4a6a', '#3f5a6e'], hc: ['#e8dcc0', '#c9b48e', '#b9653f', '#5a6e9a', '#d0b070', '#6a8a6a'],
};
const HOMES = [['cafarnaum', 'Cafarnaum'], ['nazare', 'Nazaré'], ['betsaida', 'Betsaida'], ['magdala', 'Magdala'], ['naim', 'Naim'], ['jerico', 'Jericó'], ['betania', 'Betânia'], ['jerusalem', 'Jerusalém']];
function defLook(fem) { return fem ? { skin: '#b98358', hair: '#2a1d14', hs: 'longo', bs: '', robe: '#8a6a4a', head: 'veu', hc: '#5a6e9a' } : { skin: '#b98358', hair: '#2a1d14', hs: 'curto', bs: 'cheia', robe: '#4d6a78', head: 'pano', hc: '#e8dcc0' }; }
function lookFrom(P, fem) { const b = { robe: P.robe, sash: '#c9b27a', skin: P.skin, hair: P.hair, hs: P.hs }; if (fem) b.f = 1; if (P.head === 'veu') b.veil = P.hc; else if (P.head === 'pano') b.cover = P.hc; if (!fem && P.bs) { b.beard = 1; b.bs = P.bs; } return b; }
const day = t => Math.floor(t / 1440) + 1, mod = t => ((t % 1440) + 1440) % 1440;
function clockStr(t) { const m = mod(t), h = Math.floor(m / 60), mm = Math.floor(m % 60); const p = h < 5 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite'; return `Dia ${day(t)} · ${String(h).padStart(2, '0')}h${String(mm).padStart(2, '0')} · ${p}`; }
const isNightT = t => { const h = mod(t) / 60; return h >= 20.5 || h < 5; };
function save() { if (!ST || MODE !== 'play') return; ST.x = P.x; ST.z = P.z; try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { } }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && s.v === 1 ? s : null; } catch (e) { return null; } }

/* ---------------- entrada ---------------- */
const K = {}; let mouseDrag = false, lastMX = 0, lastMY = 0, camIdle = 0;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase(); if (!K[k]) onPress(k); K[k] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
});
addEventListener('keyup', e => { K[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; mouseDrag = true; lastMX = e.clientX; lastMY = e.clientY; });
addEventListener('pointerup', e => { if (e.pointerType !== 'touch') mouseDrag = false; });
addEventListener('pointermove', e => { if (!mouseDrag || e.pointerType === 'touch') return; CAM.yaw -= (e.clientX - lastMX) * .006; CAM.pitch = clamp(CAM.pitch + (e.clientY - lastMY) * .004, .05, 1.25); lastMX = e.clientX; lastMY = e.clientY; camIdle = 0; });
cv.addEventListener('wheel', e => { CAM.dist = clamp(CAM.dist + Math.sign(e.deltaY) * .6, 2.4, 11); e.preventDefault(); }, { passive: false });
// toque: joystick à esquerda, arrastar à direita gira a câmera
const TJ = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 }, TC = { id: null, x: 0, y: 0 };
addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (t.target.closest && t.target.closest('button,#panel,#dlg,#title,input')) continue;
    if (t.clientX < innerWidth * .45 && TJ.id === null) { TJ.id = t.identifier; TJ.x0 = t.clientX; TJ.y0 = t.clientY; TJ.dx = TJ.dy = 0; $('joy').style.display = 'block'; $('joy').style.left = (t.clientX - 55) + 'px'; $('joy').style.top = (t.clientY - 55) + 'px'; }
    else if (TC.id === null) { TC.id = t.identifier; TC.x = t.clientX; TC.y = t.clientY; }
  }
}, { passive: true });
addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === TJ.id) { TJ.dx = clamp((t.clientX - TJ.x0) / 50, -1, 1); TJ.dy = clamp((t.clientY - TJ.y0) / 50, -1, 1); $('knob').style.transform = `translate(${TJ.dx * 34}px,${TJ.dy * 34}px)`; }
    if (t.identifier === TC.id) { CAM.yaw -= (t.clientX - TC.x) * .008; CAM.pitch = clamp(CAM.pitch + (t.clientY - TC.y) * .005, .05, 1.25); TC.x = t.clientX; TC.y = t.clientY; camIdle = 0; }
  }
}, { passive: true });
addEventListener('touchend', e => { for (const t of e.changedTouches) { if (t.identifier === TJ.id) { TJ.id = null; TJ.dx = TJ.dy = 0; $('joy').style.display = 'none'; $('knob').style.transform = ''; } if (t.identifier === TC.id) TC.id = null; } });
let RUNT = false;
$('bAct').onclick = () => onPress('e'); $('bRun').onclick = () => { RUNT = !RUNT; $('bRun').classList.toggle('on', RUNT); };
$('bGo').onclick = () => onPress('f'); $('bJ').onclick = () => onPress('j'); $('bM').onclick = () => onPress('m'); $('bT').onpointerdown = () => K.t = true; $('bT').onpointerup = $('bT').onpointerleave = () => K.t = false;

/* ---------------- jogador e câmera ---------------- */
const P = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, ch: null, v: 0, carry: null, boat: null, frozen: false };
const CAM = { yaw: 0, pitch: .32, dist: 5.2, x: 0, y: 0, z: 0 };
let PLOOKKEY = '';
function rebuildPlayer() {
  const L = lookFrom(ST.look, ST.fem), k = JSON.stringify(L);
  if (k === PLOOKKEY && P.ch) return; PLOOKKEY = k;
  if (P.ch) scene.remove(P.ch.root);
  P.ch = makeChar(L); scene.add(P.ch.root);
}
function tryMove(x, z, nx, nz) {
  const r = .32, ok = (X, Z) => !blockedW(X - r, Z - r) && !blockedW(X + r, Z - r) && !blockedW(X - r, Z + r) && !blockedW(X + r, Z + r);
  if (ok(nx, nz)) return [nx, nz];
  if (ok(nx, z)) return [nx, z];
  if (ok(x, nz)) return [x, nz];
  return [x, z];
}
function updatePlayer(dt) {
  let f = 0, r = 0;
  if (!P.frozen && !DLG.open && MODE === 'play') {
    if (K.w || K.arrowup) f += 1; if (K.s || K.arrowdown) f -= 1; if (K.d) r += 1; if (K.a) r -= 1;
    if (K.arrowleft) CAM.yaw += dt * 2; if (K.arrowright) CAM.yaw -= dt * 2;
    if (TJ.id !== null) { f -= TJ.dy; r += TJ.dx; }
  }
  if (P.boat) { updateBoat(dt, f, r); return; }
  const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
  const manual = Math.abs(f) + Math.abs(r) > .05; if (manual && AUTO) { AUTO = null; toast("Você retomou o controle."); }
  let mx = fx * f + rx * r, mz = fz * f + rz * r;
  if (!manual && AUTO && !P.frozen && !DLG.open && MODE === "play" && PANEL !== "mapa") { const a = autoStep(dt); if (a) { mx = a[0]; mz = a[1]; } }
  const ml = Math.hypot(mx, mz);
  const t = tileAt(P.x, P.z), wade = t === SHAL;
  let spd = (K.shift || RUNT || (AUTO && AUTO.fast) ? 6.2 : 2.9) * (wade ? .55 : 1) * (P.carry ? .85 : 1);
  if (ml > .05) {
    mx /= Math.max(1, ml); mz /= Math.max(1, ml);
    const [nx, nz] = tryMove(P.x, P.z, P.x + mx * spd * dt, P.z + mz * spd * dt);
    P.v = Math.hypot(nx - P.x, nz - P.z) / dt; P.x = nx; P.z = nz;
    const ty = Math.atan2(mx, mz); let d = ty - P.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; P.yaw += d * Math.min(1, dt * 12);
  } else P.v = 0;
  const g = Math.max(groundY(P.x, P.z), -1);
  if (P.y > g + .01 || P.vy > 0) { P.vy -= 14 * dt; P.y += P.vy * dt; if (P.y <= g) { P.y = g; P.vy = 0; } } else P.y = g;
  const c = P.ch; c.root.position.set(P.x, P.y, P.z); c.root.rotation.y = P.yaw; c.sh.position.y = g - P.y + .03;
  animChar(c, dt, P.v, P.carry ? 'carry' : (MIS.pose || ''), NOW);
  if (P.carry) { P.carry.position.set(P.x, P.y + 2.15 * c.sc, P.z); P.carry.rotation.y = P.yaw; }
}
function updateCamera(dt) {
  const tx = P.boat ? P.boat.x : P.x, tz = P.boat ? P.boat.z : P.z, ty = (P.boat ? -.2 : P.y) + 1.55;
  camIdle += dt;
  if (camIdle > 1.6 && P.v > .5 && !P.boat) { let d = (P.yaw + Math.PI) - CAM.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; CAM.yaw += d * Math.min(1, dt * 1.2); }
  if (P.boat && camIdle > 1.2) { let d = (P.boat.yaw + Math.PI) - CAM.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; CAM.yaw += d * Math.min(1, dt * 1.5); }
  const dist = CAM.dist * (P.boat ? 2.1 : 1), pit = P.boat ? Math.max(CAM.pitch, .5) : CAM.pitch, cp = Math.cos(pit);
  let x = tx + Math.sin(CAM.yaw) * cp * dist, z = tz + Math.cos(CAM.yaw) * cp * dist, y = ty + Math.sin(pit) * dist;
  y = Math.max(y, groundY(x, z) + .5, -.05);
  const k = Math.min(1, dt * 10); CAM.x = lerp(CAM.x, x, k); CAM.y = lerp(CAM.y, y, k); CAM.z = lerp(CAM.z, z, k);
  if (MODE === 'title') { const a = NOW * .15; CAM.x = tx + Math.sin(a) * 4.2; CAM.z = tz + Math.cos(a) * 4.2; CAM.y = ty + .2; }
  cam.position.set(CAM.x, CAM.y, CAM.z); cam.lookAt(tx, ty - (MODE === 'title' ? .45 : 0), tz);
}

/* ---------------- NPCs ---------------- */
const NP = new Map();
const NAMES = { amigo1: 'Amigo do paralítico', amigo2: 'Outro amigo', ferido: 'Homem ferido', estalajadeiro: 'Estalajadeiro', dono: 'Dono da casa', anfitriao: 'Dono da casa', eleazar: 'Eleazar', povo1: 'Alguém na multidão', cantaro: 'Homem do cântaro', colt: 'Jumentinho', paralitico: 'Paralítico', doente: 'Mulher doente' };
function nameOf(id) { if (id === '@') return ST.name; if (!id) return ''; const b = id.split(':').pop(); return NAMES[b] || (SPK[b] && SPK[b].n) || (b.charAt(0).toUpperCase() + b.slice(1)); }
function lookOf(id, o) { if (o && o.look) return o.look; const b = id.split(':').pop(); if (LOOKS[b]) return LOOKS[b]; return randLook(Math.abs(hashStr(id)) % 9973, o); }
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function spawn(key, base, look, x, z, o = {}) {
  let n = NP.get(key); if (n) return n;
  const ch = look === 'donkey' ? makeDonkey() : makeChar(look);
  n = { key, base, name: o.name || nameOf(base), look, ch, x, z, y: groundY(x, z), tx: x, tz: z, yaw: o.yaw ?? hsh(x, z, 2) * TAU, v: 0, vmax: o.vmax || 2.4, pose: o.pose || '', kind: o.kind || 'ev', lines: o.lines, faceTo: null, seen: 0, label: null, mark: null, wait: 0, home: [x, z], wr: o.wr || 0, alive: true, yoff: 0 };
  ch.root.position.set(x, n.y, z); scene.add(ch.root); NP.set(key, n); return n;
}
function despawn(key) { const n = NP.get(key); if (!n) return; scene.remove(n.ch.root); if (n.label) scene.remove(n.label); if (n.mark) scene.remove(n.mark); NP.delete(key); }
function npcWalk(n, dt) {
  const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
  if (d > 45) { n.x = n.tx; n.z = n.tz; n.v = 0; return; }
  if (d > .08) { const s = Math.min(n.vmax, d * 2.5) * dt; n.x += dx / d * s; n.z += dz / d * s; n.v = s / dt; const ty = Math.atan2(dx, dz); let a = ty - n.yaw; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; n.yaw += a * Math.min(1, dt * 8); }
  else { n.v = 0; if (n.faceTo) { const ty = Math.atan2(n.faceTo[0] - n.x, n.faceTo[1] - n.z); let a = ty - n.yaw; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; n.yaw += a * Math.min(1, dt * 3); } }
}
function updateNPCs(dt) {
  for (const n of NP.values()) {
    npcWalk(n, dt);
    const dc = Math.hypot(n.x - P.x, n.z - P.z);
    n.ch.root.visible = dc < (n.kind === "com" ? 260 : n.kind === "vil" ? 110 : 150) && !n.hidden;
    if (!n.ch.root.visible) continue;
    const gy = n.fixY != null ? n.fixY : Math.max(groundY(n.x, n.z), -1); n.y = gy;
    n.ch.root.position.set(n.x, gy + n.yoff, n.z); n.ch.root.rotation.y = n.yaw;
    if (n.ch.donkey) { n.ch.ph += dt * n.v * 3; n.ch.legs.forEach((l, i) => l.rotation.x = Math.sin(n.ch.ph + (i % 2 ? Math.PI : 0)) * Math.min(1, n.v) * .5); }
    else if (dc < 70) { n.ch.sh.position.y = .03; animChar(n.ch, dt, n.v, n.v > .3 ? '' : (n.talking ? 'talk' : n.pose), NOW); }
    if (dc < 9 && n.kind !== 'crowd') { if (!n.label) { n.label = nameSprite(n.name, n.base === 'jesus' ? '#ffe7a8' : '#f4ead5'); scene.add(n.label); } n.label.visible = true; n.label.position.set(n.x, gy + n.yoff + 2.15 * (n.ch.sc || 1) + (n.ch.donkey ? 0 : .02), n.z); }
    else if (n.label) n.label.visible = false;
    if (n.mark) { n.mark.position.set(n.x, gy + n.yoff + 2.6, n.z + 0); n.mark.visible = true; }
  }
}

/* ---------------- grupo de Jesus ---------------- */
const COM = EVENTS.filter(e => e.jesus && e.t0 < ARREST_AT);
function legAt(t) { for (const L of LEGS) if (t >= L.dep && t < L.arr) return L; return null; }
function pathFor(L) {
  if (L.path) return L.path;
  let p = L.boat ? null : astar(L.a[0], L.a[1], L.b[0], L.b[1]);
  p = [L.a.slice(), ...(p || []), L.b.slice()];
  const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  L.path = p; L.cum = cum; L.plen = cum[cum.length - 1] || 1; return p;
}
function alongLeg(L, t) {
  const p = pathFor(L), u = clamp((t - L.dep) / (L.arr - L.dep), 0, 1), d = u * L.plen;
  let i = 1; while (i < p.length - 1 && L.cum[i] < d) i++;
  const a = p[i - 1], b = p[i], seg = (L.cum[i] - L.cum[i - 1]) || 1, k = clamp((d - L.cum[i - 1]) / seg, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
}
function evAt(t) { let last = null; for (const e of COM) { if (e.t0 - 30 <= t) last = e; else break; } return last; }
function leaderAt(t) {
  if (t >= ARREST_AT) return null;
  const L = legAt(t); if (L) return { p: alongLeg(L, t), moving: true, boat: L.boat, ev: null, nd: L.eb.nd };
  const e = evAt(t); if (!e) return { p: placePos('nazare', 1, 1), moving: false, ev: null, nd: 0, home: 1 };
  const active = t >= e.t0 - 30 && t <= e.t1 + 10;
  return { p: (e.jpos || e.pos).slice(), moving: false, ev: active ? e : null, last: e, nd: e.nd };
}
let COMBOAT = null;
function updateCompany() {
  const t = ST.t, L = leaderAt(t), want = new Set();
  if (L && !(MIS.crew && MIS.crew.has('jesus'))) {
    const [jx, jz] = tW(L.p[0], L.p[1]), near = Math.hypot(jx - P.x, jz - P.z) < 230;
    const night = isNightT(t) && !L.moving && !L.ev;
    if (near) {
      want.add('c:jesus'); const J = spawn('c:jesus', 'jesus', LOOKS.jesus, jx, jz, { kind: 'com', vmax: 3 }); J.tx = jx; J.tz = jz; J.pose = night ? 'pray' : ''; J.fixY = L.boat ? -.15 : null;
      const ids = DISC.slice(0, L.nd || 0).filter(d => !(MIS.crew && MIS.crew.has(d)));
      ids.forEach((d, i) => {
        let p;
        const ov = L.ev && L.ev.cast.find(c => c[0].split(':')[0] === d);
        if (ov) { const q = castPosOf(L.ev, ov); if (q) p = q; }
        if (!p && L.moving && !L.boat) p = (leaderAt(t - (i + 1) * 3.4) || L).p;
        if (!p) { const a = i / Math.max(1, ids.length) * TAU + .4, r = (L.boat ? .9 : 2.3 + (i % 3) * .7); p = [L.p[0] + Math.cos(a) * r * (L.boat ? .5 : 1), L.p[1] + Math.sin(a) * r]; if (!L.boat && blockedAt(p[0], p[1])) p = nearestFree(p[0], p[1]); }
        const [x, z] = tW(p[0], p[1]); want.add('c:' + d);
        const n = spawn('c:' + d, d, LOOKS[d], x, z, { kind: 'com', vmax: 3.2 }); n.tx = x; n.tz = z; n.pose = night ? 'lie' : L.boat ? 'sit' : ''; n.faceTo = [jx, jz]; n.fixY = L.boat ? -.15 : null;
      });
      if (L.ev) J.faceTo = tW(L.ev.pos[0], L.ev.pos[1] + 2);
      if (L.boat) { if (!COMBOAT) { COMBOAT = MESH.boat(); scene.add(COMBOAT); } COMBOAT.visible = true; COMBOAT.position.set(jx, -.25, jz); COMBOAT.rotation.y = Math.atan2(L.p[0] - (leaderAt(t - 2) || L).p[0], L.p[1] - (leaderAt(t - 2) || L).p[1]) || 0; }
      else if (COMBOAT) COMBOAT.visible = false;
    }
    if (Math.hypot(jx - P.x, jz - P.z) < 40) { ST.lastJ = [L.p[0], L.p[1], t]; }
  }
  for (const k of [...NP.keys()]) if (k.startsWith('c:') && !want.has(k)) despawn(k);
  if (!L && COMBOAT) COMBOAT.visible = false;
}
function castPosOf(ev, c) {
  const [idb, pl, dx = 0, dy = 0] = c;
  const res = (pl, dx, dy, d = 0) => { if (Array.isArray(pl)) return [pl[0] + dx, pl[1] + dy]; if (PLACES[pl]) return placePos(pl, dx, dy); if (pl === '@') return [ev.pos[0] + dx, ev.pos[1] + dy]; const o = ev.cast.find(e => e[0].split(':')[0] === pl); if (o && d < 3) { const q = res(o[1], o[2] || 0, o[3] || 0, d + 1); return q && [q[0] + dx, q[1] + dy]; } return [ev.pos[0] + dx, ev.pos[1] + dy]; };
  return res(pl, dx, dy);
}

/* ---------------- eventos: elenco, falas, notícias ---------------- */
const EVSP = new Map(); // ev.id -> [keys]
const crossM = []; let PROPS = null;
function companyActive(t) { return t < ARREST_AT && t >= (COM[0] ? COM[0].t0 - 30 : 0); }
function evCastSpawn(ev) {
  const keys = [], t = ST.t, comp = companyActive(t) && ev.jesus;
  for (const c of ev.cast) {
    const [idb, , , , o = {}] = c; const [id, base0] = idb.split(':'), base = base0 || id;
    if (id === 'jesus' && comp) continue;
    if (id === 'disc') { if (comp) continue; DISC.slice(0, o.n != null ? o.n : ev.nd).filter(d => !(o.not || []).includes(d) && !(sinceArrest(ev.qid) && d === 'judas')).forEach((d, i) => { const p = castPosOf(ev, c), a = i * .62 + 1.9, r = 2 + (i % 3) * .7; const q = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r * .8]; const k = 'e:' + ev.id + ':' + d; const [x, z] = tW(q[0], q[1]); spawn(k, d, LOOKS[d], x, z, { kind: 'ev' }); keys.push(k); }); continue; }
    if (comp && DISC.includes(id)) continue;
    if (id === 'crowd') {
      const n = Math.min(26, o.n || 10), r = o.r || 4, p = castPosOf(ev, c);
      for (let i = 0; i < n; i++) {
        const a = hsh(i, n, 7 + (o.seed || 0)) * TAU, d = Math.sqrt(hsh(i, n, 8 + (o.seed || 0))) * r + (o.min || 0);
        let px = p[0] + Math.cos(a) * d, py = p[1] + Math.sin(a) * d * .75; if (blockedAt(px, py)) [px, py] = nearestFree(px, py);
        const k = 'e:' + ev.id + ':' + (o.pre || 'povo') + i, [x, z] = tW(px, py);
        const L = (o.each && o.each.look) || randLook(i * 13 + (o.seed || 0) * 7 + 1, o.each);
        const nn = spawn(k, (o.pre || 'povo') + i, L, x, z, { kind: 'crowd', name: o.name || 'Multidão', pose: (o.each && o.each.sit) || o.sit ? 'sit' : '' }); nn.faceTo = tW(ev.pos[0], ev.pos[1]); keys.push(k);
      }
      continue;
    }
    if (o.hidden) continue;
    const p = castPosOf(ev, c), k = 'e:' + ev.id + ':' + id, [x, z] = tW(p[0], p[1]);
    const n = spawn(k, base, lookOf(base, o), x, z, { kind: 'ev', name: o.name, pose: o.lie ? 'lie' : o.sit ? 'sit' : o.pray ? 'pray' : o.arms ? 'arms' : '' });
    if (o.lines) n.lines = o.lines; keys.push(k);
  }
  EVSP.set(ev.id, keys);
}
function evDespawn(ev) { for (const k of EVSP.get(ev.id) || []) despawn(k); EVSP.delete(ev.id); }
function speakerNPC(ev, who) {
  if (!who) return null;
  return NP.get('e:' + ev.id + ':' + who) || NP.get('c:' + who) || [...NP.values()].find(n => n.base === who && Math.hypot(n.x - ev.pos[0] * S, n.z - ev.pos[1] * S) < 60) || null;
}
let SUB = { text: '', until: 0 }, FAR = '';
function updateEvents() {
  const t = ST.t; FAR = '';
  for (const ev of EVENTS) {
    const [ex, ez] = tW(ev.pos[0], ev.pos[1]), dP = Math.hypot(ex - P.x, ez - P.z);
    const inWin = t >= ev.t0 - 60 && t <= ev.t1 + 40;
    if (inWin && dP < 230) { if (!EVSP.has(ev.id)) evCastSpawn(ev); }
    else if (EVSP.has(ev.id)) evDespawn(ev);
    if (t < ev.t0 || t > ev.t1) { for (const k of EVSP.get(ev.id) || []) { const n = NP.get(k); if (n) n.talking = false; } continue; }
    let idx = -1; for (let i = 0; i < ev.lt.length; i++) if (t - ev.t0 >= ev.lt[i]) idx = i;
    for (const n of NP.values()) n.talking = false;
    if (idx < 0) continue;
    const L = ev.lines[idx], sp = speakerNPC(ev, L.who), sx = sp ? sp.x : ex, sz = sp ? sp.z : ez, d = Math.hypot(sx - P.x, sz - P.z);
    if (sp) sp.talking = true;
    if (d < 34 || dP < 30) {
      const key = ev.id + ':' + idx; if (SUB.key !== key) { SUB = { key, who: L.who ? nameOf(L.who) : '', text: L.text, ref: L.ref, until: ev.t0 + (ev.lt[idx + 1] ?? (ev.t1 - ev.t0)) + 2 }; }
      if (!ST.wit[ev.qid]) { ST.wit[ev.qid] = day(t); ST.log.unshift({ k: 'viu', d: day(t), t: ev.title, r: ev.refs, p: placeName(ev.pos) }); toast(`Você testemunhou: ${ev.title}`, 'ok'); }
    } else if (dP < 120) FAR = 'Algo acontece ali adiante. Chegue mais perto para ouvir.';
  }
  if (t > SUB.until) SUB.text = '';
  // notícias do que você não viu
  for (const ev of EVENTS) if (ev.last && !ST.rum[ev.qid] && t >= ev.t1 + 90) {
    ST.rum[ev.qid] = 1; if (ST.wit[ev.qid]) continue;
    if (t - ev.t1 > 1440 * 2) continue;
    const msg = ev.rumor || `Dizem que algo aconteceu em ${placeName(ev.pos)}.`;
    ST.log.unshift({ k: 'ouviu', d: day(t), t: ev.title, r: ev.refs, p: placeName(ev.pos), m: msg }); ST.news = { m: msg, t };
    if (ev.jesus || ev.jpos) ST.lastJ = [ev.pos[0], ev.pos[1], t];
    toast(`Notícias de ${placeName(ev.pos)}: ${msg}`, 'news', 9000);
  }
  // cenário que muda com a história
  const calv = EVENTS.filter(e => e.qid === 'calvario'), tum = EVENTS.find(e => e.qid === 'tumulo');
  if (calv.length > 1) {
    const on = t >= calv[1].t0 && t < (tum ? tum.t0 : 1e9);
    if (on && !crossM.length) { const g = placePos('golgota'); for (let i = -1; i <= 1; i++) { const m = MESH.cross(); const [x, z] = tW(g[0] + i * 1.6, g[1] - .5); m.position.set(x, groundY(x, z) - .3, z); scene.add(m); crossM.push(m); } }
    if (!on && crossM.length) { crossM.forEach(m => scene.remove(m)); crossM.length = 0; }
    const jc = NP.get('e:' + calv[1].id + ':jesus'); if (jc && crossM[1]) { const ev = calv[1]; const onc = t >= ev.t0 + 4 && t <= ev.t1; if (onc) { jc.tx = jc.x = crossM[1].position.x; jc.tz = jc.z = crossM[1].position.z + .25; jc.yoff = 1.75; jc.pose = 'arms'; jc.fixY = crossM[1].position.y; } }
  }
  if (tum) { const open = t >= tum.t0 - 20; const jp = placePos('jardim'); for (const s of STATIC.stones) { const near = Math.hypot(s.o.x - jp[0], s.o.y - jp[1]) < 6; if (near) s.m.position.x = s.x0 + (open ? 2 : 0); } }
}
function placeName(p) {
  let best = null, bd = 1e9; for (const id in PLACES) { const q = PLACES[id]; const d = Math.hypot(q.x - p[0], q.y - p[1]); if (d < bd) { bd = d; best = q; } }
  return best ? best.n : 'algum lugar';
}
function regionAt(tx, ty) { return ty < 92 ? (tx > 140 ? 'decapolis' : tx < 60 ? 'fenicia' : 'galileia') : ty < 150 ? 'samaria' : 'judeia'; }
function hereName() {
  const tx = P.x / S, ty = P.z / S; let best = null, bd = 1e9;
  for (const id in PLACES) { const q = PLACES[id]; const d = Math.hypot(q.x - tx, q.y - ty) - (q.r || q.tr || 3) * 1.6; if (d < bd) { bd = d; best = q; } }
  if (best && bd < 4) return best.n;
  return { galileia: 'Galileia', samaria: 'Samaria', judeia: 'Judeia', decapolis: 'Decápolis', fenicia: 'Fenícia' }[regionAt(tx, ty)];
}

/* ---------------- moradores ---------------- */
const TOWNS = Object.entries(PLACES).filter(([, p]) => p.tr);
function updateVillagers(dt) {
  const night = isNightT(ST.t);
  for (const [id, p] of TOWNS) {
    const [cx, cz] = tW(p.x, p.y), d = Math.hypot(cx - P.x, cz - P.z), n = Math.min(16, p.tr * 2 + 3) * (night ? .3 : 1) | 0;
    for (let i = 0; i < 16; i++) {
      const k = 'v:' + id + ':' + i;
      if (d > 125 || i >= n) { if (NP.has(k)) despawn(k); continue; }
      let v = NP.get(k);
      if (!v) { const a = hsh(i, p.x, 4) * TAU, r = Math.sqrt(hsh(i, p.y, 5)) * p.tr * 1.7; let [hx, hy] = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]; [hx, hy] = nearestFree(hx, hy); const [x, z] = tW(hx, hy); v = spawn(k, 'morador', randLook(p.x * 31 + i * 7), x, z, { kind: 'vil', vmax: 1.2, name: 'Morador' + (p.reg ? '' : '') }); v.reg = p.reg || regionAt(p.x, p.y); v.town = id; v.wr = p.tr * 1.8 * S; v.home = [cx, cz]; }
      v.wait -= dt;
      if (v.wait <= 0 && Math.hypot(v.tx - v.x, v.tz - v.z) < .2) {
        v.wait = 2 + hsh(i, NOW | 0, 3) * 6;
        const ev = activeNear(v.x, v.z, 70);
        let tx, tz;
        if (ev && i % 3 !== 0) { const [ex, ez] = tW(ev.pos[0], ev.pos[1]); const a = hsh(i, ev.t0, 9) * TAU, r = 5 + hsh(i, 3, ev.t0) * 7; tx = ex + Math.cos(a) * r; tz = ez + Math.sin(a) * r; v.faceTo = [ex, ez]; }
        else { const a = Math.random() * TAU, r = Math.random() * v.wr; tx = v.home[0] + Math.cos(a) * r; tz = v.home[1] + Math.sin(a) * r; v.faceTo = null; }
        if (!blockedW(tx, tz) && clearLine(v.x, v.z, tx, tz)) { v.tx = tx; v.tz = tz; }
      }
    }
  }
}
function clearLine(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s <= L; s += 1) { const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; if (blockedW(x, z)) return false; } return true; }
function activeNear(x, z, r) { const t = ST.t; for (const ev of EVENTS) if (t >= ev.t0 - 20 && t <= ev.t1) { const [ex, ez] = tW(ev.pos[0], ev.pos[1]); if (Math.hypot(ex - x, ez - z) < r) return ev; } return null; }

/* ---------------- diálogo ---------------- */
const DLG = { open: false, q: [], res: null, choices: null };
function dialog(lines, choices) {
  return new Promise(res => { DLG.open = true; DLG.q = lines.slice(); DLG.res = res; DLG.choices = choices || null; nextLine(); });
}
function nextLine() {
  const box = $('dlg'), ch = $('dch');
  if (!DLG.q.length) {
    if (DLG.choices) { ch.innerHTML = ''; DLG.choices.forEach((c, i) => { const b = document.createElement('button'); b.textContent = c; b.onclick = () => endDlg(i); ch.appendChild(b); }); $('dnext').hidden = true; DLG.choices = null; DLG.waitChoice = true; return; }
    if (DLG.waitChoice) return; endDlg(-1); return;
  }
  const [who, text, ref] = DLG.q.shift();
  box.hidden = false; ch.innerHTML = ''; $('dnext').hidden = false;
  $('dwho').textContent = who === '' ? '' : nameOf(who); $('dwho').className = who === 'jesus' ? 'j' : '';
  $('dtxt').textContent = text; $('dtxt').className = who === '' ? 'nar' : ''; $('dref').textContent = ref || '';
}
function endDlg(i) { $('dlg').hidden = true; DLG.open = false; DLG.waitChoice = false; const r = DLG.res; DLG.res = null; r && r(i); }
$('dnext').onclick = () => nextLine();

/* ---------------- interação ---------------- */
let PROMPT = null;
function findPrompt() {
  PROMPT = null; if (DLG.open || MODE !== 'play') return;
  if (MIS.bar && MIS.onPress) { const L = MIS.bar.label; PROMPT = { label: L === 'Sono' ? 'Resistir ao sono: aperte várias vezes' : L === 'Água no barco' ? 'Tirar água do barco: aperte várias vezes' : L + ': aperte várias vezes, rápido!', fn: () => { } }; return; }
  if (P.boat) return;
  const mp = missionPrompt(); if (mp) { PROMPT = mp; return; }
  let best = null, bd = 3.2;
  for (const n of NP.values()) { if (n.kind === 'crowd' && !n.lines) continue; const d = Math.hypot(n.x - P.x, n.z - P.z); if (d < bd) { bd = d; best = n; } }
  if (best) PROMPT = { label: (best.mark ? 'Falar com ' : 'Falar com ') + best.name, fn: () => talkTo(best) };
}
async function talkTo(n) {
  n.faceTo = [P.x, P.z];
  if (!MIS.id && MIS.offer && (MIS.giverKey === n.key || (n.base === MIS.offer.M.giver && n.kind !== "vil"))) { startMission(MIS.offer); return; }
  if (MIS.talkn && n.kind === 'vil') { MIS.talkn(n); return; }
  if (n.base === 'jesus' && n.kind === 'com') { await talkJesus(n); return; }
  const ev = activeNear(n.x, n.z, 40);
  if (ev && n.base === 'jesus') { await dialog([['', 'Ele está ensinando. Todos escutam em silêncio.']]); return; }
  let lines;
  if (n.lines) lines = n.lines.map(l => Array.isArray(l) ? [n.base, l[0], l[1]] : [n.base, l]);
  else if (IDLE[n.base]) { const l = IDLE[n.base][(Math.random() * IDLE[n.base].length) | 0]; lines = [[n.base, l[0], l[1]]]; }
  else if (n.kind === 'vil' || n.kind === 'crowd') {
    if (ST.news && ST.t - ST.news.t < 1440 * 3 && Math.random() < .55) lines = [[n.base, 'Você soube? ' + ST.news.m]];
    else { const L = LINES[n.reg] || LINES.galileia; lines = [[n.base, L[(Math.random() * L.length) | 0]]]; }
  } else { const l = IDLE._[(Math.random() * IDLE._.length) | 0]; lines = [[n.base, l[0]]]; }
  lines = lines.map(([w, t, r]) => [n.key, t, r]); NAMES[n.key] = n.name;
  await dialog(lines);
}
async function talkJesus(n) {
  const t = ST.t;
  if (ST.follower) { const l = IDLE.jesus[(Math.random() * IDLE.jesus.length) | 0]; await dialog([['jesus', l[0], l[1]]]); return; }
  if (t < JOIN_FROM) { await dialog([['', 'Um carpinteiro de Nazaré. Ele te cumprimenta com um aceno e volta ao trabalho.'], ['jesus', 'Paz seja contigo.']]); return; }
  const r = await dialog([['jesus', 'Paz seja contigo.']], ['“Mestre, quero seguir-te.”', '“Só queria ouvir-te de perto.”']);
  if (r !== 0) { await dialog([['', 'Ele sorri, como quem sabe que você voltará.']]); return; }
  const r2 = await dialog(INVITE, ['“Ainda assim, eu te seguirei.”', '“Deixa-me primeiro despedir-me dos de casa.”']);
  if (r2 === 1) { await dialog([['jesus', 'Ninguém que lança mão do arado e olha para trás é apto para o Reino de Deus.', 'Lc 9:62'], ['', 'Ele segue caminho. A porta continua aberta: quando quiser, volte a ele.']]); return; }
  await dialog(INVITE2);
  ST.follower = true; ST.joinT = t; ST.log.unshift({ k: 'seguiu', d: day(t), t: 'Você deixou tudo para segui-lo', r: 'Lc 9:57-62; 10:1', p: hereName() });
  const um = upcomingMission();
  await dialog([['', 'O que fazer agora: fique perto do grupo. No minimapa (canto da tela), o círculo dourado é Jesus, e a caixa abaixo dele diz sempre o próximo passo.'], ['', um ? `Quando houver algo para você fazer, alguém marcado com ! vai chamar você. A primeira tarefa: «${um.M.title}», em ${placeName(um.ev.pos)}, ${whenStr(um.at)}. Até lá, ande com ele e ouça.` : 'Quando houver algo para você fazer, alguém marcado com ! vai chamar você.'], ['', 'Se ficar para trás, aperte F para caminhar até ele, ou G para alcançá-lo de uma vez. No mapa (M) você pode marcar qualquer destino.']]);
  toast('Agora você segue Jesus.', 'ok', 6000); save();
}
function onPress(k) {
  if (MODE !== 'play') return;
  if (DLG.open) { if (k === 'e' || k === ' ' || k === 'enter') nextLine(); return; }
  if (k === 'j' || k === 'm') { togglePanel(k === 'j' ? 'diario' : 'mapa'); return; }
  if (k === 'escape') { if (!$('panel').hidden) togglePanel(null); return; }
  if (!$('panel').hidden) return;
  if (MIS.onPress && MIS.onPress(k)) return;
  if (k === 'e') { if (PROMPT) PROMPT.fn(); return; }
  if (k === ' ' && P.y <= groundY(P.x, P.z) + .02 && !P.boat) { P.vy = 5; return; }
  if (k === 'z') sleep();
  if (k === 'g') joinGroup();
  if (k === 'f') goGuide();
  if (k === 'r') { RETRO = !RETRO; localStorage.setItem('oc3d-retro', RETRO ? '1' : '0'); resize(); toast(RETRO ? 'Gráficos retrô (estilo PS2)' : 'Gráficos nítidos'); }
}
async function sleep() {
  if (MIS.id) { toast('Agora não: termine o que começou.'); return; }
  if (!isNightT(ST.t)) { toast('Só dá para dormir à noite (depois das 20h30).'); return; }
  await fade(1); let t = ST.t; const m = mod(t); t += (m >= 300 ? 1440 - m + 330 : 330 - m); ST.t = t; ST.slept = (ST.slept || 0) + 1; await fade(0); toast('Você dorme até o amanhecer.'); save();
}
async function joinGroup() {
  if (!ST.follower) { toast('Você ainda não segue Jesus.'); return; }
  if (MIS.id) { toast('Termine a missão primeiro.'); return; }
  const L = leaderAt(ST.t); if (!L) { toast('O grupo se dispersou. Ninguém sabe onde ele está.'); return; }
  const [jx, jz] = tW(L.p[0], L.p[1]); if (Math.hypot(jx - P.x, jz - P.z) < 30) { toast('Você já está com o grupo.'); return; }
  await fade(1); const q = nearestFree(L.p[0] + 1.5, L.p[1] + 1.8); [P.x, P.z] = tW(q[0], q[1]); P.y = groundY(P.x, P.z);
  ST.t += Math.min(240, travelMin([P.x / S, P.z / S], L.p) * .25); await fade(0);
}
function fade(to) { return new Promise(r => { const f = $('fade'); f.style.opacity = to; setTimeout(r, 450); }); }

/* ---------------- missões ---------------- */
let MIS = { id: null };
const MK = [];
function marker(x, y, z) { const m = MESH.marker(); m.position.set(x, y, z); m.scale.set(.6, .6, 1); scene.add(m); MK.push(m); return m; }
function clearMarkers() { MK.forEach(m => scene.remove(m)); MK.length = 0; }
function missionPrompt() { return MIS.prompt ? MIS.prompt() : null; }
function updateMissionOffers() {
  if (MIS.id) return;
  const t = ST.t; let offer = null;
  for (const M of MISSIONS) {
    if (ST.miss[M.id]) continue;
    const ev = missionEvent(M); if (!ev) continue;
    if (t > ev.t1 + 60) { ST.miss[M.id] = 'perdida'; if (t - ev.t1 < 400 && (ST.follower || M.need === 'aberta')) toast(`Você perdeu a chance: «${M.title}». A história seguiu sem você.`, 'news', 7000); continue; }
    if (t < ev.t0 - M.lead) continue;
    if (M.need === 'seguidor' && !ST.follower) continue;
    offer = { M, ev }; break;
  }
  const old = MIS.offer;
  if (!offer) { if (old) { const g = NP.get(MIS.giverKey); if (g && g.mark) { scene.remove(g.mark); g.mark = null; } if (MIS.giverKey && MIS.giverKey.startsWith('m:')) despawn(MIS.giverKey); MIS.offer = null; MIS.giverKey = null; } return; }
  if (old && old.M === offer.M) { let g = NP.get(MIS.giverKey); const cast = offer.M.giver === 'jesus' || offer.M.stages.some(s => s.t === 'escort' && s.npc === offer.M.giver) ? null : NP.get('e:' + offer.ev.id + ':' + offer.M.giver); if (g && cast && g !== cast && MIS.giverKey.startsWith('m:')) { despawn(MIS.giverKey); MIS.giverKey = cast.key; g = cast; } if (g) { if (!g.mark) { g.mark = MESH.bang(); scene.add(g.mark); } return; } }
  MIS.offer = offer; MIS.giverKey = null;
  const { M, ev } = offer, gid = M.giver;
  let g = gid === 'jesus' ? NP.get('c:jesus') || NP.get('e:' + ev.id + ':jesus') : NP.get('e:' + ev.id + ':' + gid) || NP.get('c:' + gid);
  const [ex, ez] = tW(ev.pos[0], ev.pos[1]);
  if (!g && Math.hypot(ex - P.x, ez - P.z) < 200) {
    let p = M.where ? placePos(M.where[0], M.where[1], M.where[2]) : null;
    if (!p) { const c = ev.cast.find(c => c[0].split(':')[0] === gid); p = c ? castPosOf(ev, c) : [ev.pos[0] + 2, ev.pos[1] + 2]; }
    p = nearestFree(p[0], p[1]); const [x, z] = tW(p[0], p[1]);
    g = spawn('m:' + M.id, gid, lookOf(gid), x, z, { kind: 'mis', pose: gid === 'ferido' ? 'lie' : gid === 'bartimeu' ? 'sit' : '' });
  }
  if (g) { MIS.giverKey = g.key; if (!g.mark) { g.mark = MESH.bang(); scene.add(g.mark); } }
}
function startMission(offer) {
  const { M, ev } = offer, g = NP.get(MIS.giverKey); if (g && g.mark) { scene.remove(g.mark); g.mark = null; }
  MIS = { id: M.id, M, ev, si: -1, stages: M.stages.slice(), objs: [], npcs: [], giverKey: MIS.giverKey };
  ST.act = { id: M.id }; toast(`Missão: ${M.title}`, 'ok'); nextStage();
}
function cleanStage() {
  clearMarkers(); for (const o of MIS.objs || []) scene.remove(o); MIS.objs = [];
  for (const k of MIS.tmpNpcs || []) despawn(k); MIS.tmpNpcs = [];
  MIS.prompt = MIS.onPress = MIS.update = MIS.talkn = MIS.tgt = MIS.how2 = MIS.tgtXZ = null; MIS.warn = ''; MIS.pose = ''; MIS.bar = null; MIS.obj = '';
  if (P.carry) { scene.remove(P.carry); P.carry = null; }
  $('veil').style.opacity = 0;
}
function endMission(ok = true) {
  cleanStage(); for (const k of MIS.npcs || []) despawn(k);
  if (P.boat) leaveBoat();
  if (MIS.giverKey && MIS.giverKey.startsWith('m:')) despawn(MIS.giverKey);
  const M = MIS.M; ST.miss[M.id] = ok ? 'feita' : 'perdida'; ST.act = null;
  if (ok) { ST.log.unshift({ k: 'fez', d: day(ST.t), t: M.title, r: M.refs, p: hereName() }); toast(`Missão cumprida: ${M.title}`, 'ok', 6000); }
  MIS = { id: null }; save();
}
function nextStage() { if (!MIS.id) return; cleanStage(); MIS.si++; const st = MIS.stages[MIS.si]; if (!st) { endMission(true); return; } runStage(st); }
function tmpNPC(k, base, look, x, z, o) { const n = spawn(k, base, look, x, z, Object.assign({ kind: 'mis' }, o)); MIS.tmpNpcs.push(k); return n; }
function persistNPC(k, base, look, x, z, o) { const n = spawn(k, base, look, x, z, Object.assign({ kind: 'mis' }, o)); if (!MIS.npcs.includes(k)) MIS.npcs.push(k); return n; }
function anchorT() { return MIS.ev.pos; }
function freePts(c, n, r, seed) { const out = []; let i = 0; while (out.length < n && i < n * 40) { i++; const a = hsh(i, seed, 3) * TAU, d = 2 + Math.sqrt(hsh(i, seed, 4)) * r; let p = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]; if (blockedAt(p[0], p[1]) || isWater(at(p[0] | 0, p[1] | 0))) continue; if (out.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.6)) continue; out.push(p); } return out; }
function resolveT(spec) {
  if (!spec) return null; if (spec === 'jesus') { const j = NP.get('c:jesus') || [...NP.values()].find(n => n.base === 'jesus'); return j ? [j.x / S, j.z / S] : (leaderAt(ST.t) || {}).p || anchorT(); }
  if (spec === 'house') return anchorT(); if (Array.isArray(spec) && typeof spec[0] === 'string') return placePos(spec[0], spec[1] || 0, spec[2] || 0); if (Array.isArray(spec)) return spec; return null;
}
async function runStage(st) {
  const ev = MIS.ev;
  MIS.obj = st.o || ''; MIS.how = st.how || HOW[st.t] || ''; MIS.tgt = null;
  if (st.t !== 'say') { const real = MIS.stages.filter(s => s.t !== 'say' && s.t !== 'seventy'); MIS.stepN = real.indexOf(st) + 1; MIS.stepOf = real.length; if (st.o) toast('Agora: ' + st.o, 'ok', 5000); }
  if (st.t === 'say') { P.frozen = true; await dialog(st.lines.map(l => [l[0], l[1], l[2]])); P.frozen = false; nextStage(); return; }
  if (st.t === 'go') {
    const tp = resolveT(st.at), [x, z] = tW(tp[0], tp[1]); marker(x, groundY(x, z) + 2.4, z);
    if (st.spawn === 'colt') { const p = nearestFree(tp[0] + 1, tp[1]); const [cx, cz] = tW(p[0], p[1]); persistNPC('m:colt', 'colt', 'donkey', cx, cz, { name: 'Jumentinho' }); const q = nearestFree(tp[0] - 1.2, tp[1] + .6); const [dx, dz] = tW(q[0], q[1]); tmpNPC('m:dono', 'dono', randLook(4242, { f: false, kid: false }), dx, dz, { name: 'Dono do jumentinho' }); }
    MIS.tgt = () => [x, z];
    MIS.update = () => { if (Math.hypot(P.x - x, P.z - z) < (st.r || 3) * S) nextStage(); }; return;
  }
  if (st.t === 'fetch') {
    let well = null, bd = 1e9; for (const o of OBJS) if (o.k === 'well') { const d = Math.hypot(o.x - ev.pos[0], o.y - ev.pos[1]); if (d < bd) { bd = d; well = o; } }
    let wp = well && bd < 30 ? [well.x + .5, well.y + 1.6] : nearestFree(ev.pos[0] - 4, ev.pos[1] + 3);
    const [wx, wz] = tW(wp[0], wp[1]); marker(wx, groundY(wx, wz) + 2.6, wz);
    const base = nearestFree(ev.pos[0], ev.pos[1] + 2.5), jars = [];
    for (let i = 0; i < st.n; i++) { const m = MESH.jar(); let jp = [base[0] - 1.6 + i * .65, base[1]]; if (blockedAt(jp[0] - .2, jp[1]) || blockedAt(jp[0] + .2, jp[1]) || isWater(at(jp[0] | 0, jp[1] | 0))) jp = nearestFree(jp[0], jp[1] + .6); const x = jp[0] * S, z = jp[1] * S; m.position.set(x, groundY(x, z), z); scene.add(m); MIS.objs.push(m); jars.push({ m, x, z, full: false }); }
    MIS.count = 0;
    MIS.prompt = () => {
      if (!P.carry && Math.hypot(P.x - wx, P.z - wz) < 3.4) return { label: 'Tirar água do poço', fn: () => { P.carry = MESH.pitcher(); scene.add(P.carry); } };
      if (P.carry) { const j = jars.find(j => !j.full && Math.hypot(P.x - j.x, P.z - j.z) < 2.4); if (j) return { label: 'Encher a talha', fn: () => { j.full = true; const w = MESH.water(); w.position.copy(j.m.position); scene.add(w); MIS.objs.push(w); scene.remove(P.carry); P.carry = null; MIS.count++; if (MIS.count >= st.n) { MIS.objs.filter(o => o !== w).length; setTimeout(nextStage, 400); } } }; }
      return null;
    };
    MIS.tgt = () => { if (!P.carry) return [wx, wz]; const j = jars.find(j => !j.full); return j ? [j.x, j.z] : null; };
    MIS.how2 = () => P.carry ? 'Leve o jarro até uma talha vazia e aperte E.' : 'Vá ao poço (marcador) e aperte E para tirar água.';
    MIS.status = () => `${MIS.count}/${st.n} talhas`; return;
  }
  if (st.t === 'collect') {
    const c = st.palms ? (leaderAt(ST.t) || {}).p || anchorT() : anchorT(); const pts = freePts(c, st.n, st.r || 12, ST.t | 0); MIS.count = 0; const items = [];
    for (const p of pts) { const m = st.item === 'ramo' ? MESH.branch() : MESH.basket(); const [x, z] = tW(p[0], p[1]); m.position.set(x, groundY(x, z), z); scene.add(m); MIS.objs.push(m); items.push({ m, x, z, got: false, mk: marker(x, groundY(x, z) + 1.4, z) }); }
    MIS.update = () => { for (const it of items) if (!it.got && Math.hypot(P.x - it.x, P.z - it.z) < 1.5) { it.got = true; it.m.visible = false; it.mk.visible = false; MIS.count++; beep(); if (MIS.count >= st.n) nextStage(); } };
    MIS.tgt = () => nearestOf(items.filter(i => !i.got)); MIS.status = () => `${MIS.count}/${st.n} ${st.item === 'ramo' ? 'ramos' : 'cestos'}`; return;
  }
  if (st.t === 'visit') {
    const pts = freePts(anchorT(), st.n, st.r || 14, 77); MIS.count = 0; const gs = [];
    pts.forEach((p, i) => { const keys = []; for (let j = 0; j < 3; j++) { const a = j * 2.1, [x, z] = tW(p[0] + Math.cos(a) * .7, p[1] + Math.sin(a) * .7); const k = 'm:g' + i + ':' + j; tmpNPC(k, 'povo', randLook(i * 9 + j * 3 + 5), x, z, { kind: 'crowd', pose: 'sit', name: 'Família' }).faceTo = tW(p[0], p[1]); keys.push(k); } const [x, z] = tW(p[0], p[1]); gs.push({ x, z, done: false, mk: marker(x, groundY(x, z) + 1.8, z) }); });
    MIS.prompt = () => { const g = gs.find(g => !g.done && Math.hypot(P.x - g.x, P.z - g.z) < 2.6); return g ? { label: st.label, fn: () => { g.done = true; g.mk.visible = false; MIS.count++; beep(); if (MIS.count >= st.n) nextStage(); } } : null; };
    MIS.tgt = () => nearestOf(gs.filter(g => !g.done)); MIS.status = () => `${MIS.count}/${st.n} grupos`; return;
  }
  if (st.t === 'mash') {
    MIS.bar = { v: 0, label: st.label }; MIS.pose = 'carry';
    MIS.onPress = k => { if (k !== 'e' && k !== ' ') return false; MIS.bar.v = Math.min(1, MIS.bar.v + 1 / st.n * 1.3); beep(); if (MIS.bar.v >= 1) { if (st.fish) ST.fish = (ST.fish || 0) + st.fish; nextStage(); } return true; };
    MIS.update = dt => { MIS.bar.v = Math.max(0, MIS.bar.v - dt * .05); };
    MIS.status = () => st.fish > 1 ? `${Math.round(MIS.bar.v * st.fish)} peixes` : ''; return;
  }
  if (st.t === 'boat') { startBoat(st); return; }
  if (st.t === 'escort') {
    const tp = () => resolveT(st.to); let n = NP.get('m:' + st.npc);
    if (!n) { const p = nearestFree(P.x / S + 1, P.z / S + 1); const [x, z] = tW(p[0], p[1]); n = persistNPC('m:' + st.npc, st.npc, st.npc === 'colt' ? 'donkey' : lookOf(st.npc), x, z, { name: nameOf(st.npc) }); }
    if (MIS.giverKey === 'm:' + MIS.M.id && st.npc === MIS.M.giver) { /* o próprio doador segue você */ const g = NP.get(MIS.giverKey); if (g) { n = g; } }
    n.pose = ''; n.vmax = st.slow ? 1.6 : 3; let stretcher = null;
    if (st.carried) { n.pose = 'lie'; stretcher = MESH.stretcher(); scene.add(stretcher); MIS.objs.push(stretcher); for (let j = 0; j < 2; j++) tmpNPC('m:amigo' + j, 'amigo' + (j + 1), randLook(700 + j), n.x, n.z, { name: nameOf('amigo' + (j + 1)) }); }
    MIS.update = () => {
      const d = Math.hypot(n.x - P.x, n.z - P.z);
      if (d > 2) { n.tx = P.x - Math.sin(P.yaw) * 1.6; n.tz = P.z - Math.cos(P.yaw) * 1.6; } else { n.tx = n.x; n.tz = n.z; }
      if (stretcher) { n.yoff = .65; stretcher.position.set(n.x, groundY(n.x, n.z) + .62, n.z); stretcher.rotation.y = n.yaw; for (let j = 0; j < 2; j++) { const a = NP.get('m:amigo' + j); if (a) { a.tx = n.x + Math.sin(n.yaw) * (j ? -1.2 : 1.2); a.tz = n.z + Math.cos(n.yaw) * (j ? -1.2 : 1.2); a.pose = 'carry'; } } }
      const t2 = tp(), [x, z] = tW(t2[0], t2[1]); MIS.tgtXZ = Math.hypot(n.x - P.x, n.z - P.z) > 8 ? [n.x, n.z] : [x, z];
      if (!MIS.mk) MIS.mk = marker(x, 0, z); MIS.mk.position.set(x, groundY(x, z) + 2.8, z);
      if (Math.hypot(P.x - x, P.z - z) < st.r * S && Math.hypot(n.x - x, n.z - z) < st.r * S + 3) { MIS.mk = null; n.tx = n.x; n.tz = n.z; if (!stretcher) n.yoff = 0; nextStage(); }
    };
    MIS.tgt = () => MIS.tgtXZ || null;
    MIS.status = () => { const n2 = NP.get('m:' + st.npc) || n; return Math.hypot(n2.x - P.x, n2.z - P.z) > 8 ? 'Espere: ele ficou para trás' : ''; }; return;
  }
  if (st.t === 'follow') {
    const a = placePos(st.from[0], st.from[1], st.from[2]), b = placePos(st.to[0], st.to[1], st.to[2]);
    const path = [a, ...(astar(a[0], a[1], b[0], b[1]) || []), b];
    const [x, z] = tW(a[0], a[1]); const m = tmpNPC('m:cantaro', 'cantaro', randLook(333, { f: false, kid: false }), x, z, { vmax: 1.55, name: 'Homem do cântaro' });
    const pit = MESH.pitcher(); scene.add(pit); MIS.objs.push(pit);
    let i = 0, started = false, lost = 0; MIS.tgt = () => [m.x, m.z];
    MIS.update = dt => {
      pit.position.set(m.x, m.y + 2.12, m.z); m.pose = 'carry';
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (!started) { if (d < 9) started = true; else return; }
      if (Math.hypot(m.tx - m.x, m.tz - m.z) < .15) { i++; if (i < path.length) [m.tx, m.tz] = tW(path[i][0], path[i][1]); }
      if (d > st.max) { lost += dt; MIS.warn = `Você está perdendo o homem de vista! (${Math.max(0, 6 - lost).toFixed(0)})`; if (lost > 6) { P.frozen = true; dialog([['', 'Ele dobra uma esquina e some na multidão. Você volta ao tanque e espera que ele passe de novo.']]).then(() => { P.frozen = false; MIS.si--; nextStage(); }); MIS.update = null; } }
      else { lost = 0; MIS.warn = ''; }
      if (i >= path.length && d < 10) nextStage();
    }; return;
  }
  if (st.t === 'escape') {
    const c = anchorT(), [cx, cz] = tW(c[0], c[1]); const sold = [];
    for (let i = 0; i < st.n; i++) { const a = i / st.n * TAU, r = 9 + (i % 2) * 6; let p = nearestFree(c[0] + Math.cos(a) * r / S * 1.0, c[1] + Math.sin(a) * r / S); const [x, z] = tW(p[0], p[1]); const k = 'm:sold' + i; const s = tmpNPC(k, 'soldado', LOOKS.soldado, x, z, { vmax: 4.3, name: 'Soldado' }); const tor = MESH.torch(); const fl = new THREE.Mesh(G3.cone, fireMat); fl.scale.set(.12, .3, .12); fl.position.y = .7; tor.add(fl); scene.add(tor); MIS.objs.push(tor); sold.push({ s, tor, home: [x, z] }); }
    const start = [P.x, P.z]; let caught = false;
    MIS.update = dt => {
      for (const o of sold) { const s = o.s, d = Math.hypot(s.x - P.x, s.z - P.z); if (d < 16) { s.tx = P.x; s.tz = P.z; } else if (Math.hypot(s.tx - s.x, s.tz - s.z) < .3) { const a = Math.random() * TAU; s.tx = o.home[0] + Math.cos(a) * 5; s.tz = o.home[1] + Math.sin(a) * 5; } o.tor.position.set(s.x + Math.cos(s.yaw) * .3, s.y + 1.1, s.z - Math.sin(s.yaw) * .3); if (d < 1.1 && !caught) { caught = true; P.frozen = true; dialog([['', 'Uma mão agarra seu manto. Você se torce, larga o manto nas mãos do soldado e escapa por entre as oliveiras… mas eles já cercam a saída. Tente de novo.']]).then(() => { P.frozen = false; MIS.si--; nextStage(); P.x = start[0]; P.z = start[1]; }); } }
      if (Math.hypot(P.x - cx, P.z - cz) > st.safe && !caught) nextStage();
    }; return;
  }
  if (st.t === 'race') {
    const g = resolveT(st.to), [gx, gz] = tW(g[0], g[1]); marker(gx, groundY(gx, gz) + 2.6, gz);
    const path = [[P.x / S, P.z / S], ...(astar(P.x / S, P.z / S, g[0], g[1]) || []), g]; const R = [];
    st.rivals.forEach(([id, sp], j) => { const n = tmpNPC('m:r' + id, id, LOOKS[id], P.x + (j ? 1.4 : -1.4), P.z + .8, { vmax: sp * .82 }); R.push({ n, i: 0, id }); });
    MIS.arrived = {}; MIS.tgt = () => [gx, gz];
    MIS.update = () => {
      for (const r of R) { if (Math.hypot(r.n.tx - r.n.x, r.n.tz - r.n.z) < .2) { r.i++; if (r.i < path.length) { const [x, z] = tW(path[r.i][0], path[r.i][1]); r.n.tx = x + (r.id === 'pedro' ? .5 : -.5); r.n.tz = z; } else if (!MIS.arrived[r.id]) MIS.arrived[r.id] = 1; } }
      if (Math.hypot(P.x - gx, P.z - gz) < 3 * S) { const lost = MIS.arrived.pedro; MIS.stages.splice(MIS.si + 1, 0, { t: 'say', lines: [['', lost ? 'Pedro chega antes de você, ofegante. Ele entra primeiro, como sempre.' : 'Você chega antes de Pedro. João já está ali, parado à entrada, sem coragem de entrar.']] }); nextStage(); }
    }; return;
  }
  if (st.t === 'vigil') {
    MIS.bar = { v: 0, label: 'Sono' }; let el = 0, naps = 0; MIS.pose = 'pray';
    MIS.onPress = k => { if (k === 'e' || k === ' ') { MIS.bar.v = Math.max(0, MIS.bar.v - .3); return true; } return false; };
    MIS.update = dt => { el += dt; MIS.bar.v += dt * (.11 + el * .002); $('veil').style.opacity = clamp((MIS.bar.v - .45) * 1.8, 0, .95); if (MIS.bar.v >= 1) { MIS.bar.v = .2; naps++; P.frozen = true; dialog([['jesus', 'Simão, dormes? Não podes vigiar uma hora?', 'Mc 14:37'], ['jesus', 'O espírito, na verdade, está pronto, mas a carne é fraca.', 'Mc 14:38']]).then(() => { P.frozen = false; }); } if (el > st.dur) { $('veil').style.opacity = 0; nextStage(); } };
    MIS.status = () => `${Math.max(0, st.dur - el).toFixed(0)} s`; return;
  }
  if (st.t === 'seventy') { buildSeventy(); nextStage(); return; }
  if (st.t === 'talkn') {
    MIS.count = 0; const talked = new Set();
    MIS.tgt = () => nearestOf([...NP.values()].filter(n => n.kind === 'vil' && !talked.has(n.key)));
    MIS.talkn = async n => { if (talked.has(n.key)) { await dialog([[n.key, 'Já disse: aqui não.']]); return; } talked.add(n.key); NAMES[n.key] = n.name; MIS.count++; const rej = ['Forasteiros? Sigam caminho.', 'Não tenho lugar. Tente mais adiante.', 'Hum. Galileus…', 'Agora não, estou ocupado.']; if (MIS.count >= st.n) { await dialog([[n.key, st.final || 'Vocês… são dele? Entrem na minha casa.']]); nextStage(); } else await dialog([[n.key, rej[MIS.count % rej.length]]]); };
    MIS.status = () => `${MIS.count}/${st.n} conversas`; return;
  }
  if (st.t === 'press') { const tp = resolveT(st.at), [x, z] = tW(tp[0], tp[1]); marker(x, groundY(x, z) + 2.2, z); MIS.tgt = () => [x, z]; MIS.prompt = () => Math.hypot(P.x - x, P.z - z) < 3 ? { label: st.label, fn: () => nextStage() } : null; return; }
  if (st.t === 'sick') { const tp = resolveT(st.at), p = nearestFree(tp[0] + 1, tp[1] + 1), [x, z] = tW(p[0], p[1]); tmpNPC('m:doente', 'doente', randLook(999 + MIS.si, { f: true, kid: false }), x, z, { pose: 'lie', name: 'Mulher doente' }); marker(x, groundY(x, z) + 1.6, z); MIS.tgt = () => [x, z]; MIS.prompt = () => Math.hypot(P.x - x, P.z - z) < 2.5 ? { label: 'Impor as mãos e orar', fn: () => nextStage() } : null; return; }
}
function buildSeventy() {
  const jp = (leaderAt(ST.t) || {}).p || MIS.ev.pos;
  const towns = TOWNS.map(([id, p]) => [id, p, Math.hypot(p.x - jp[0], p.y - jp[1])]).filter(t => t[2] > 8).sort((a, b) => a[2] - b[2]).slice(0, 3);
  const st = [{ t: 'say', lines: SEVENTY.send }];
  const pal = randLook(555, { f: false, kid: false });
  st.push({ t: 'say', lines: [['eleazar', 'Vamos, então. Dois a dois, como ele disse.']], pre: () => { const p = nearestFree(P.x / S + 1, P.z / S); const [x, z] = tW(p[0], p[1]); persistNPC('m:eleazar', 'eleazar', pal, x, z, { name: 'Eleazar', vmax: 3.4 }); } });
  towns.forEach(([id, p], i) => {
    st.push({ t: 'go', o: `Vá com Eleazar até ${p.n}`, at: [id, 0, 0], r: 5 });
    if (i < 2) { st.push({ t: 'talkn', o: `Em ${p.n}, procure quem os receba (fale com os moradores)`, n: 2 }); st.push({ t: 'say', lines: SEVENTY.peace }); st.push({ t: 'sick', o: 'Ore pela mãe do anfitrião', at: [id, 0, 0] }); st.push({ t: 'say', lines: SEVENTY.heal }); }
    else { st.push({ t: 'say', lines: SEVENTY.reject }); st.push({ t: 'press', o: `Na saída de ${p.n}, sacuda o pó das sandálias`, at: [id, (jp[0] - p.x) > 0 ? 6 : -6, 2], label: 'Sacudir o pó dos pés' }); st.push({ t: 'say', lines: SEVENTY.dust }); }
  });
  st.push({ t: 'escort', o: 'Volte com alegria e encontre Jesus', npc: 'eleazar', to: 'jesus', r: 4 });
  st.push({ t: 'say', lines: SEVENTY.back });
  MIS.stages.splice(MIS.si + 1, 0, ...st);
  ST.seventy = 1;
}
function updateMission(dt) {
  if (!MIS.id) return;
  const st = MIS.stages[MIS.si]; if (st && st.pre && !st._pre) { st._pre = 1; st.pre(); }
  const e = NP.get('m:eleazar'); if (e && !(st && st.t === 'escort' && st.npc === 'eleazar')) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 2.2) { e.tx = P.x - Math.sin(P.yaw + .6) * 1.8; e.tz = P.z - Math.cos(P.yaw + .6) * 1.8; } }
  const c = NP.get('m:colt'); if (c && st && st.t !== 'escort' && MIS.si > 3) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 2.4) { c.tx = P.x - Math.sin(P.yaw) * 2; c.tz = P.z - Math.cos(P.yaw) * 2; } }
  MIS.update && MIS.update(dt);
}

/* ---------------- barco ---------------- */
function nearestWater(tx, ty, maxR, deep) { for (let r = 0; r <= maxR; r += .5) for (let a = 0; a < 24; a++) { const x = tx + Math.cos(a / 24 * TAU) * r, y = ty + Math.sin(a / 24 * TAU) * r, t = at(x | 0, y | 0); if (deep ? t === DEEP : isWater(t)) { let ok = 0; for (let k = 0; k < 8; k++) if (isWater(at((x + Math.cos(k) * 1.5) | 0, (y + Math.sin(k) * 1.5) | 0))) ok++; if (ok >= 6) return [x, y]; } } return null; }
function nearestLand(tx, ty) { for (let r = 0; r <= 12; r += .5) for (let a = 0; a < 24; a++) { const x = tx + Math.cos(a / 24 * TAU) * r, y = ty + Math.sin(a / 24 * TAU) * r; if (!blockedAt(x, y) && !isWater(at(x | 0, y | 0))) return [x, y]; } return [tx, ty]; }
function startBoat(st) {
  let start = MIS.boatHome || nearestWater(P.x / S, P.z / S, 14);
  if (!start) start = nearestWater(MIS.ev.pos[0], MIS.ev.pos[1], 20) || [P.x / S, P.z / S];
  MIS.boatHome = MIS.boatHome || start.slice();
  let goal;
  if (st.to === 'shore') goal = MIS.boatHome;
  else if (st.to === 'deep') { let best = null, bs = -1; for (let a = 0; a < 16; a++) { const x = start[0] + Math.cos(a / 16 * TAU) * 11, y = start[1] + Math.sin(a / 16 * TAU) * 11; if (at(x | 0, y | 0) !== DEEP) continue; let s = 0; for (let k = 0; k < 12; k++) if (isWater(at((x + Math.cos(k) * 4) | 0, (y + Math.sin(k) * 4) | 0))) s++; if (s > bs) { bs = s; best = [x, y]; } } goal = best || nearestWater(start[0], start[1] + 8, 15, true) || start; }
  else { const p = PLACES[st.to]; goal = nearestWater(p.x, p.y, 25) || start; }
  const B = P.boat || { x: start[0] * S, z: start[1] * S, yaw: Math.atan2(goal[0] - start[0], goal[1] - start[1]), v: 0, mesh: MESH.boat(), crew: [] };
  if (!P.boat) { scene.add(B.mesh); P.boat = B; MIS.crew = new Set(st.crew || []); (st.crew || []).forEach((id, i) => { const k = 'm:crew:' + id; persistNPC(k, id, LOOKS[id], B.x, B.z, { name: nameOf(id) }); }); }
  const [gx, gz] = tW(goal[0], goal[1]); marker(gx, 2.2, gz); MIS.tgt = () => [gx, gz];
  B.storm = !!st.storm; B.water = 0; B.calmed = false; B.startD = Math.hypot(gx - B.x, gz - B.z);
  MIS.bar = st.storm ? { v: 0, label: 'Água no barco' } : null;
  MIS.onPress = k => { if ((k === 'e' || k === ' ') && B.storm) { B.water = Math.max(0, B.water - .07); beep(); return true; } return false; };
  MIS.update = () => {
    if (MIS.bar) MIS.bar.v = B.water;
    if (Math.hypot(gx - B.x, gz - B.z) < 7) { if (st.to === 'shore' || !['deep'].includes(st.to)) { if (st.to !== 'deep') leaveBoat(); } nextStage(); return; }
    if (B.storm && !B.calmed && Math.hypot(gx - B.x, gz - B.z) < B.startD * .5) { B.calmed = true; P.frozen = true; dialog([['', 'Jesus dorme na popa, sobre a almofada.', 'Mc 4:38'], ['pedro', 'Mestre, não se te dá que pereçamos?', 'Mc 4:38'], ['jesus', 'Cala-te, aquieta-te.', 'Mc 4:39'], ['', 'E o vento se aquietou, e houve grande bonança.', 'Mc 4:39'], ['jesus', 'Por que sois tão tímidos? Ainda não tendes fé?', 'Mc 4:40']]).then(() => { P.frozen = false; B.storm = false; MIS.bar = null; }); }
  };
  MIS.status = () => B.storm ? 'Aperte E para tirar a água do barco' : '';
}
function updateBoat(dt, f, r) {
  const B = P.boat; const storm = B.storm;
  B.v = clamp(B.v + f * dt * 2.2 - B.v * dt * .6, -1.2, 4.2 * (1 - B.water * .6));
  B.yaw -= r * dt * .9 * (0.4 + Math.min(1, Math.abs(B.v) / 2));
  let wx = 0, wz = 0; if (storm) { const a = NOW * .3; wx = Math.sin(a * 1.7) * 1.6; wz = Math.cos(a * 1.1) * 1.6; B.water = Math.min(1, B.water + dt * (.045 + Math.max(0, Math.sin(NOW * 1.3)) * .05)); }
  const nx = B.x + (Math.sin(B.yaw) * B.v + wx) * dt, nz = B.z + (Math.cos(B.yaw) * B.v + wz) * dt;
  const okW = (x, z) => isWaterW(x, z) && isWaterW(x + Math.sin(B.yaw) * 2.2, z + Math.cos(B.yaw) * 2.2);
  if (okW(nx, nz)) { B.x = nx; B.z = nz; } else B.v *= .3;
  const rock = storm ? Math.sin(NOW * 2.1) * .14 : Math.sin(NOW * 1.2) * .03, pitch = storm ? Math.sin(NOW * 1.6) * .1 : 0;
  B.mesh.position.set(B.x, -.25 + (storm ? Math.sin(NOW * 2.4) * .25 : 0), B.z); B.mesh.rotation.set(pitch, B.yaw, rock);
  P.x = B.x - Math.sin(B.yaw) * 1.6; P.z = B.z - Math.cos(B.yaw) * 1.6; P.y = B.mesh.position.y + .15; P.yaw = B.yaw;
  P.ch.root.position.set(P.x, P.y, P.z); P.ch.root.rotation.y = P.yaw; P.ch.sh.visible = false; animChar(P.ch, dt, 0, 'row', NOW);
  let i = 0; for (const id of MIS.crew || []) { const n = NP.get('m:crew:' + id); if (!n) continue; const off = [.9, -.2, -.9, .4][i] || 0, side = i % 2 ? .35 : -.35; n.x = n.tx = B.x + Math.sin(B.yaw) * off + Math.cos(B.yaw) * side; n.z = n.tz = B.z + Math.cos(B.yaw) * off - Math.sin(B.yaw) * side; n.fixY = B.mesh.position.y + .15; n.yaw = B.yaw + (id === 'jesus' ? Math.PI : 0); n.pose = id === 'jesus' && storm ? 'lie' : 'sit'; i++; }
}
function leaveBoat() {
  const B = P.boat; if (!B) return; scene.remove(B.mesh); P.boat = null; P.ch.sh.visible = true;
  const l = nearestLand(B.x / S, B.z / S); [P.x, P.z] = tW(l[0], l[1]); P.y = groundY(P.x, P.z);
  for (const id of MIS.crew || []) despawn('m:crew:' + id); MIS.crew = null; MIS.boatHome = null;
}

/* ---------------- luz do dia, chuva, água ---------------- */
const SKY = { night: new THREE.Color(0x0b1424), dawn: new THREE.Color(0xe39a6a), day: new THREE.Color(0x9cc6e6), storm: new THREE.Color(0x4c5866) };
const tmpC = new THREE.Color();
function updateSky(dt) {
  const m = mod(ST ? ST.t : 600), a = (m - 360) / 720 * Math.PI, e = Math.sin(a), d = clamp(e * 2.4 + .25, 0, 1);
  tmpC.copy(SKY.night).lerp(SKY.day, d); const dusk = clamp(1 - Math.abs(e) * 4, 0, 1) * (d > .02 ? 1 : 0); tmpC.lerp(SKY.dawn, dusk * .55);
  const storm = P.boat && P.boat.storm; if (storm) tmpC.lerp(SKY.storm, .75);
  scene.background.copy(tmpC); scene.fog.color.copy(tmpC);
  scene.fog.near = storm ? 15 : lerp(18, 60, d); scene.fog.far = storm ? 80 : lerp(110, 230, d);
  hemi.intensity = .35 + 1.15 * d; amb.intensity = .25 + .85 * d; sun.intensity = 2.3 * d + (d < .1 ? .35 : 0);
  sun.color.set(d < .1 ? 0x8aa0d0 : dusk > .4 ? 0xffc89a : 0xfff0d8);
  sun.position.set(P.x + Math.cos(a) * 100, Math.max(15, Math.abs(e) * 120), P.z + 40); sun.target.position.set(P.x, 0, P.z);
  stars.material.opacity = clamp(1 - d * 3, 0, 1); stars.visible = stars.material.opacity > .02; stars.position.copy(cam.position);
  water.material.map.offset.x += dt * .004; water.material.map.offset.y += dt * .002;
  rain.visible = !!storm; if (storm) { const p = rain.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 6) { const x = P.x + (hsh(i, 1, 2) - .5) * 60, z = P.z + (hsh(i, 2, 2) - .5) * 60, y = 20 - ((NOW * 22 + hsh(i, 3, 2) * 20) % 22); p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = x + .3; p[i + 4] = y - .9; p[i + 5] = z; } rain.geometry.attributes.position.needsUpdate = true; }
  for (const f of STATIC.fires) { const s = 1 + Math.sin(NOW * 9 + f.x) * .15; f.f.scale.set(.35 * s, .8 * s, .35 * s); f.f2.scale.set(.2, .5 * (2 - s), .2); }
}

/* ---------------- interface ---------------- */
let TOAST_ID = 0;
function toast(msg, cls = '', ms = 4500) { const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = msg; $('toasts').prepend(d); setTimeout(() => d.classList.add('out'), ms); setTimeout(() => d.remove(), ms + 600); while ($('toasts').children.length > 4) $('toasts').lastChild.remove(); }
let AC = null; function beep(f = 660) { try { AC = AC || new AudioContext(); const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; o.type = 'triangle'; g.gain.value = .05; g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + .15); o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + .16); } catch (e) { } }
let hudT = 0;
function updateHUD(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = .1;
  $('clock').textContent = clockStr(ST.t);
  $('where').textContent = hereName();
  $('status').textContent = ST.follower ? (ST.seventy || ST.t > (EVENTS.find(e => e.qid === 'setenta') || { t1: 1e9 }).t1 ? 'Discípul' + (ST.fem ? 'a' : 'o') + ' · um dos setenta e dois' : 'Segue Jesus') : (ST.t < ARREST_AT ? 'Cidadã' + (ST.fem ? '' : 'o') + ' comum' : 'Testemunha');
  // objetivo
  const o = $('obj'), G = GUIDE;
  if (G) { o.hidden = false; $('objt').innerHTML = esc(G.t) + (G.step ? `<span class="st">${esc(G.step)}</span>` : ''); $('objo').textContent = G.o; $('objh').textContent = AUTO ? `Caminhando até ${AUTO.label}… (mexa-se para parar)` : G.h; $('objs').textContent = G.s; } else o.hidden = true;
  // barra
  const b = $('bar'); if (MIS.bar) { b.hidden = false; $('barl').textContent = MIS.bar.label; $('barf').style.width = (MIS.bar.v * 100).toFixed(0) + '%'; } else b.hidden = true;
  // legendas
  const sb = $('sub');
  if (SUB.text) { sb.hidden = false; $('subw').textContent = SUB.who; $('subw').className = SUB.who === 'Jesus' ? 'j' : ''; $('subt').textContent = SUB.text; $('subt').className = SUB.who ? '' : 'nar'; $('subr').textContent = SUB.ref || ''; } else sb.hidden = true;
  $('far').textContent = SUB.text ? '' : FAR;
  $('prompt').hidden = !PROMPT || DLG.open; if (PROMPT) $('promptl').textContent = PROMPT.label;
  // etiqueta no mundo: destino marcado, senão o alvo do guia
  const jt = $('jtag'); let tg = null, tl = '';
  if (ST.wp) { tg = ST.wp; tl = 'Destino'; } else if (G && G.tgt) { tg = G.tgt; tl = G.kind === 'jesus' ? 'Jesus' : G.kind === 'mis' ? 'Objetivo' : G.kind === 'offer' ? 'Missão' : G.lbl; }
  if (tg && !DLG.open) { const [jx, jz] = tW(tg[0], tg[1]); const d = Math.hypot(jx - P.x, jz - P.z); if (d > (G && G.kind === 'mis' && !ST.wp ? 10 : 22)) { jt.hidden = false; const v = new THREE.Vector3(jx, groundY(jx, jz) + 3, jz).project(cam); const ang = Math.atan2(jx - P.x, jz - P.z) - CAM.yaw; jt.textContent = `${tl} · ${Math.round(d)} m`; if (v.z < 1 && Math.abs(v.x) < .95 && Math.abs(v.y) < .9) { jt.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; jt.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; } else { jt.style.left = (innerWidth / 2 - Math.sin(ang) * innerWidth * .4) + 'px'; jt.style.top = (innerHeight / 2 + Math.cos(ang) * innerHeight * .38) + 'px'; } } else jt.hidden = true; } else jt.hidden = true;
}
/* ---------------- navegação: guia, minimapa, destino, caminhada automática ---------------- */
const HOW = {
  go: 'Siga o marcador (◆ no minimapa). Aperte F para caminhar sozinho até lá.',
  collect: 'Passe por cima de cada item marcado para pegá-lo.',
  visit: 'Chegue perto de cada grupo marcado e aperte E.',
  mash: 'Aperte E (ou Agir) várias vezes, rápido! Se parar, a barra desce.',
  boat: 'W/S remam, A/D viram o barco. Siga o marcador.',
  escort: 'Caminhe até o marcador: ele vem atrás de você. Não corra demais.',
  follow: 'Siga o homem do cântaro de perto, sem perdê-lo de vista.',
  escape: 'Fuja das tochas! Segure Shift e corra para longe do jardim.',
  race: 'Segure Shift e corra até o marcador.',
  vigil: 'O sono vem. Aperte E sempre que a barra subir.',
  talkn: 'Fale (E) com os moradores da cidade.',
  press: 'Vá até o marcador e aperte E.',
  sick: 'Vá até a doente (marcador) e aperte E.',
};
function nearestOf(list) { let b = null, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x - P.x, o.z - P.z); if (d < bd) { bd = d; b = o; } } return b ? [b.x, b.z] : null; }
function whenStr(t) { const dd = day(t) - day(ST.t), h = Math.floor(mod(t) / 60), hs = `${String(h).padStart(2, '0')}h`; return t <= ST.t ? 'agora' : dd <= 0 ? 'hoje, ' + hs : dd === 1 ? 'amanhã, ' + hs : `dia ${day(t)}, ${hs}`; }
function fmtDur(m) { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? String(r).padStart(2, '0') : ''}` : `${r} min`; }
function upcomingMission() {
  let best = null;
  for (const M of MISSIONS) { if (ST.miss[M.id]) continue; if (M.need === 'seguidor' && !ST.follower) continue; const ev = missionEvent(M); if (!ev || ev.t1 + 60 < ST.t) continue; const at = ev.t0 - M.lead; if (!best || at < best.at) best = { M, ev, at }; }
  return best;
}
function nextEventAfter(t) { for (const e of EVENTS) if (e.t1 > t) return e; return null; }
function jesusPos() { if (!ST || !companyActive(ST.t)) return null; const L = leaderAt(ST.t); return L ? L.p : null; }
let GUIDE = null;
function computeGuide() {
  const t = ST.t, me = [P.x / S, P.z / S], dm = p => Math.round(Math.hypot(p[0] - me[0], p[1] - me[1]) * S);
  if (MIS.id) {
    const tg = MIS.tgt ? MIS.tgt() : null;
    return { t: MIS.M.title, step: MIS.stepOf > 1 ? `etapa ${Math.max(1, MIS.stepN)} de ${MIS.stepOf}` : '', o: MIS.obj || '', h: (MIS.how2 ? MIS.how2() : MIS.how) || '', s: (MIS.warn || (MIS.status ? MIS.status() : '')) || '', tgt: tg ? [tg[0] / S, tg[1] / S] : null, kind: 'mis', lbl: 'Objetivo' };
  }
  if (MIS.offer) {
    const g = MIS.giverKey && NP.get(MIS.giverKey), O = MIS.offer, p = g ? [g.x / S, g.z / S] : (O.M.where ? placePos(O.M.where[0], O.M.where[1], O.M.where[2]) : O.ev.pos);
    return { t: 'Missão disponível', o: `«${O.M.title}»: fale com ${nameOf(O.M.giver)} (marcado com !) em ${placeName(p)}.`, h: dm(p) > 20 ? `Fica a ${dm(p)} m. Aperte F para caminhar até lá.` : 'Chegue perto e aperte E.', s: '', tgt: p, kind: 'offer', lbl: nameOf(O.M.giver) };
  }
  const um = upcomingMission(), ne = nextEventAfter(t), jp = jesusPos();
  const umS = um && um.at - t < 1440 * 3 ? `Próxima missão: «${um.M.title}», em ${placeName(um.ev.pos)}, ${whenStr(um.at)}.` : '';
  const neS = ne ? `Próximo acontecimento: «${ne.title}», em ${placeName(ne.pos)}, ${whenStr(ne.t0)}.` : '';
  if (ST.follower && jp) {
    const d = dm(jp);
    return { t: 'Siga Jesus', o: d > 60 ? `O grupo está em ${placeName(jp)}, a ${d} m. Aperte F para caminhar até ele, ou G para alcançá-lo de uma vez.` : 'Fique perto dele. Os acontecimentos se dão ao redor dele, e quem precisar de você aparecerá marcado com !', h: '', s: umS || neS, tgt: jp, kind: 'jesus', lbl: 'Jesus' };
  }
  if (!ST.follower && jp && t >= JOIN_FROM && t < ARREST_AT) {
    const d = dm(jp);
    return { t: 'Você é ' + (ST.fem ? 'uma moradora comum' : 'um morador comum'), o: `Jesus está em ${placeName(jp)}${d > 40 ? `, a ${d} m` : ''}. Se quiser segui-lo, vá até ele e fale com ele (E). Ou só observe de longe.`, h: '', s: umS || neS, tgt: jp, kind: 'jesus', lbl: 'Jesus' };
  }
  if (ne) {
    const live = t >= ne.t0 - 30, d = dm(ne.pos);
    return { t: live ? 'Acontecendo agora' : 'Próximo acontecimento', o: `«${ne.title}», em ${placeName(ne.pos)}${live ? '' : ', ' + whenStr(ne.t0)}.`, h: d > 60 ? `Fica a ${d} m. Vá até lá (F) para ver, ou siga sua vida e ouça as notícias.${t < ne.t0 - 120 ? ' Segure T para o tempo passar.' : ''}` : 'Você está perto. Fique e observe.', s: umS && um.ev !== ne ? umS : '', tgt: ne.pos, kind: 'ev', lbl: placeName(ne.pos) };
  }
  return { t: 'O Caminho', o: 'A história dos Evangelhos terminou. Você pode continuar andando pela terra.', h: '', s: '', tgt: null, kind: '', lbl: '' };
}
/* caminhada automática */
let AUTO = null;
function autoTo(tp, label, dyn) {
  if (P.boat) { toast('No barco, reme você mesmo (W/S e A/D).'); return false; }
  const path = astar(P.x / S, P.z / S, tp[0], tp[1]);
  if (!path) { toast('Não há caminho por terra até lá.'); return false; }
  const esc = MIS.id && MIS.stages[MIS.si] && ['escort', 'follow'].includes(MIS.stages[MIS.si].t);
  AUTO = { path, i: 0, goal: tp.slice(), label, dyn, near: label === 'Jesus' ? 4 : dyn ? 1.3 : 2.5, re: 0, stuck: 0, lx: P.x, lz: P.z, fast: !esc && Math.hypot(tp[0] * S - P.x, tp[1] * S - P.z) > 12 };
  toast(`Caminhando até ${label}. Mexa-se para retomar o controle.`, 'ok', 3500); return true;
}
function autoStep(dt) {
  if (!AUTO) return null;
  AUTO.re += dt;
  if (AUTO.dyn && AUTO.re > .6) { AUTO.re = 0; const g = AUTO.dyn(); if (!g) { AUTO = null; return null; } if (Math.hypot(g[0] - AUTO.goal[0], g[1] - AUTO.goal[1]) > 3) { const p = astar(P.x / S, P.z / S, g[0], g[1]); if (p) { AUTO.path = p; AUTO.i = 0; AUTO.goal = g.slice(); } } }
  const [gx, gz] = tW(AUTO.goal[0], AUTO.goal[1]);
  if (Math.hypot(gx - P.x, gz - P.z) < AUTO.near || (AUTO.i >= AUTO.path.length && Math.hypot(gx - P.x, gz - P.z) < 3.5)) { const l = AUTO.label, dy = AUTO.dyn; AUTO = null; if (dy && MIS.id) return null; if (ST.wp && Math.hypot(ST.wp[0] * S - P.x, ST.wp[1] * S - P.z) < 8) ST.wp = null; toast(`Você chegou${l ? ': ' + l : ''}.`, 'ok'); return null; }
  let pt = AUTO.path[AUTO.i] || AUTO.goal; let [tx, tz] = tW(pt[0], pt[1]);
  if (Math.hypot(tx - P.x, tz - P.z) < 1.2 && AUTO.i < AUTO.path.length) { AUTO.i++; pt = AUTO.path[AUTO.i] || AUTO.goal;[tx, tz] = tW(pt[0], pt[1]); }
  AUTO.stuck += dt; if (AUTO.stuck > 1.5) { if (Math.hypot(P.x - AUTO.lx, P.z - AUTO.lz) < .6) { const p = astar(P.x / S, P.z / S, AUTO.goal[0], AUTO.goal[1]); if (p) { AUTO.path = p; AUTO.i = 0; } } AUTO.stuck = 0; AUTO.lx = P.x; AUTO.lz = P.z; }
  const dx = tx - P.x, dz = tz - P.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l];
}
function goGuide() {
  if (AUTO) { AUTO = null; toast('Caminhada automática parada.'); return; }
  if (ST.wp) { autoTo(ST.wp, ST.wpn || 'o destino marcado'); return; }
  const G = computeGuide();
  if (!G.tgt) { toast(G.h || G.o || 'Nenhum lugar para ir agora.'); return; }
  autoTo(G.tgt, G.lbl || 'o objetivo', G.kind === 'jesus' || G.kind === 'mis' ? () => { const g = computeGuide(); return g.tgt; } : null);
}
async function travelTo(tp, label) {
  if (MIS.id) { toast('Termine a missão antes de viajar.'); return; }
  if (MIS.bar && MIS.onPress) { const L = MIS.bar.label; PROMPT = { label: L === 'Sono' ? 'Resistir ao sono: aperte várias vezes' : L === 'Água no barco' ? 'Tirar água do barco: aperte várias vezes' : L + ': aperte várias vezes, rápido!', fn: () => { } }; return; }
  if (P.boat) return;
  const mins = travelMin([P.x / S, P.z / S], tp);
  if (mins < 25) { togglePanel(null); autoTo(tp, label); return; }
  togglePanel(null); AUTO = null; await fade(1);
  const q = nearestFree(tp[0], tp[1]); [P.x, P.z] = tW(q[0], q[1]); P.y = groundY(P.x, P.z); ST.t += mins; ST.wp = null;
  await fade(0); toast(`A viagem até ${label} levou ${fmtDur(mins)}. O tempo passou.`, 'ok', 6000); save();
}
/* marcadores 3D de destino */
const mkBeam = c => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 70, 8, 1, true).translate(0, 35, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .3, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.visible = false; scene.add(m); return m; };
const WPBEAM = mkBeam(0xff7a50), GBEAM = mkBeam(0x40e0d0);
function updateBeams() {
  if (ST.wp) { const [x, z] = tW(ST.wp[0], ST.wp[1]); WPBEAM.visible = Math.hypot(x - P.x, z - P.z) > 6; WPBEAM.position.set(x, groundY(x, z), z); } else WPBEAM.visible = false;
  const G = GUIDE; if (G && G.tgt && (G.kind === 'mis' || G.kind === 'offer' || G.kind === 'ev')) { const [x, z] = tW(G.tgt[0], G.tgt[1]); GBEAM.visible = Math.hypot(x - P.x, z - P.z) > 18; GBEAM.position.set(x, groundY(x, z), z); GBEAM.material.opacity = .22 + Math.sin(NOW * 3) * .08; } else GBEAM.visible = false;
}
/* imagem do mapa */
const MK3 = 3; let MAPIMG = null;
function mapImg() {
  if (MAPIMG) return MAPIMG;
  MAPIMG = document.createElement('canvas'); MAPIMG.width = W * MK3; MAPIMG.height = H * MK3; const m = MAPIMG.getContext('2d');
  const CO = { [DEEP]: '#3d6f7d', [SHAL]: '#6a9a92', [SAND]: '#d9c38e', [GRASS]: '#8ba65a', [STEP]: '#b0aa6a', [DES]: '#d6bb86', [ROCK]: '#a89880', [MNT]: '#7f725f', [ROAD]: '#a8865c', [PAVE]: '#cfc09c', [FIELD]: '#c9ae5a', [VINE]: '#6f8a3c', [MARSH]: '#6a8450', [SNOW]: '#eef', [WALL]: '#8a7a5a', [DIRT]: '#a88a62' };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { m.fillStyle = CO[MAP[y * W + x]] || '#888'; m.fillRect(x * MK3, y * MK3, MK3, MK3); }
  for (const o of OBJS) if (o.k === 'house' || o.k === 'temple' || o.k === 'fort' || o.k === 'palace') { m.fillStyle = '#6b5236'; m.fillRect(o.x * MK3, o.y * MK3, (o.w || 1) * MK3, (o.h || 1) * MK3); }
  return MAPIMG;
}
/* símbolos comuns ao minimapa e ao mapa grande */
function symJesus(g, x, y, r = 6) { g.fillStyle = '#ffe08a'; g.strokeStyle = '#7a3b10'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke(); }
function symDiamond(g, x, y, r = 7, col = '#40e0d0') { g.fillStyle = col; g.strokeStyle = '#0d2b28'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); g.stroke(); }
function symBang(g, x, y) { symDiamond(g, x, y, 8, '#ffb03a'); g.fillStyle = '#2a1206'; g.font = '700 11px Alegreya, serif'; g.textAlign = 'center'; g.fillText('!', x, y + 4); }
function symEvent(g, x, y, r = 6) { g.fillStyle = '#fff3c0'; g.strokeStyle = '#a05a10'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); }
function symFlag(g, x, y) { g.strokeStyle = '#2a1206'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 14); g.stroke(); g.fillStyle = '#ff6a40'; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 10, y - 10.5); g.lineTo(x, y - 7); g.closePath(); g.fill(); g.stroke(); }
function symPlayer(g, x, y, ang, s = 1) { g.save(); g.translate(x, y); g.rotate(ang); g.scale(s, s); g.fillStyle = '#40c4b6'; g.strokeStyle = '#06201d'; g.lineWidth = 2; g.beginPath(); g.moveTo(9, 0); g.lineTo(-7, 6); g.lineTo(-3, 0); g.lineTo(-7, -6); g.closePath(); g.fill(); g.stroke(); g.restore(); }
function liveEvents() { return EVENTS.filter(ev => ST.t >= ev.t0 - 30 && ST.t <= ev.t1); }
const MINI = $('mini'), mg = MINI.getContext('2d');
MINI.addEventListener('click', () => togglePanel('mapa'));
function drawMini() {
  const Wd = MINI.width, c = Wd / 2, k = 1.9, px = P.x / S, pz = P.z / S, a = CAM.yaw, ca = Math.cos(a), sa = Math.sin(a);
  mg.save(); mg.clearRect(0, 0, Wd, Wd); mg.beginPath(); mg.arc(c, c, c, 0, TAU); mg.clip(); mg.fillStyle = '#3d6f7d'; mg.fillRect(0, 0, Wd, Wd);
  mg.save(); mg.translate(c, c); mg.rotate(a); mg.scale(k / MK3, k / MK3); mg.translate(-px * MK3, -pz * MK3); mg.imageSmoothingEnabled = false; mg.drawImage(mapImg(), 0, 0); mg.restore();
  const pr = (tx, ty) => { const dx = (tx - px) * k, dy = (ty - pz) * k; return [c + dx * ca - dy * sa, c + dx * sa + dy * ca]; };
  const edge = (p, m = 11) => { const dx = p[0] - c, dy = p[1] - c, d = Math.hypot(dx, dy), R = c - m; return d > R ? [c + dx / d * R, c + dy / d * R] : p; };
  mg.font = '600 11px Alegreya, serif'; mg.textAlign = 'center'; mg.lineWidth = 3;
  for (const id in PLACES) { const p = PLACES[id]; if (p.hide || !p.tr) continue; const q = pr(p.x, p.y); if (Math.hypot(q[0] - c, q[1] - c) > c - 16) continue; mg.strokeStyle = 'rgba(30,18,8,.85)'; mg.fillStyle = '#fff6e0'; mg.strokeText(p.n, q[0], q[1]); mg.fillText(p.n, q[0], q[1]); }
  if (AUTO) { mg.strokeStyle = 'rgba(255,255,255,.75)'; mg.lineWidth = 2; mg.setLineDash([3, 3]); mg.beginPath(); mg.moveTo(c, c); for (let i = AUTO.i; i < AUTO.path.length; i++) { const q = pr(AUTO.path[i][0], AUTO.path[i][1]); mg.lineTo(q[0], q[1]); } mg.stroke(); mg.setLineDash([]); }
  for (const ev of liveEvents()) { const q = edge(pr(ev.pos[0], ev.pos[1])); symEvent(mg, q[0], q[1]); }
  const jp = jesusPos(); if (jp) { const q = edge(pr(jp[0], jp[1])); symJesus(mg, q[0], q[1]); }
  const G = GUIDE; if (G && G.tgt && G.kind !== 'jesus' && G.kind !== 'ev') { const q = edge(pr(G.tgt[0], G.tgt[1])), s = 1 + Math.sin(NOW * 5) * .15; if (G.kind === 'offer') symBang(mg, q[0], q[1]); else symDiamond(mg, q[0], q[1], 7 * s); }
  if (ST.wp) { const q = edge(pr(ST.wp[0], ST.wp[1]), 16); symFlag(mg, q[0], q[1] + 6); }
  const vx = Math.sin(P.yaw), vz = Math.cos(P.yaw); symPlayer(mg, c, c, Math.atan2(vx * sa + vz * ca, vx * ca - vz * sa));
  const nx = c + sa * (c - 10), ny = c - ca * (c - 10); mg.fillStyle = 'rgba(26,17,11,.85)'; mg.beginPath(); mg.arc(nx, ny, 8, 0, TAU); mg.fill(); mg.fillStyle = '#f2d38a'; mg.font = '700 11px Cinzel, serif'; mg.fillText('N', nx, ny + 4);
  mg.restore();
}
/* diário e mapa */
let PANEL = null;
function togglePanel(which) {
  const p = $('panel'); if (!which || PANEL === which) { p.hidden = true; PANEL = null; return; }
  PANEL = which; p.hidden = false;
  document.querySelectorAll('#ptabs button').forEach(b => b.classList.toggle('on', b.dataset.p === which));
  if (which === 'diario') renderJournal(); else renderMap();
}
document.querySelectorAll('#ptabs button').forEach(b => b.onclick = () => { if (b.dataset.p === 'fechar') togglePanel(null); else { PANEL = null; togglePanel(b.dataset.p); } });
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function renderJournal() {
  const pc = $('pcont'); const done = MISSIONS.filter(m => ST.miss[m.id] === 'feita').length;
  const K = { viu: 'Você viu', ouviu: 'Você ouviu falar', fez: 'Você fez', seguiu: 'Você decidiu' };
  let h = `<div class="jhead"><b>${esc(ST.name)}</b> · ${esc(document.getElementById('status').textContent)} · ${clockStr(ST.t)}</div>`;
  h += `<p class="jhint">${ST.follower ? 'Você anda com Jesus. As missões aparecem perto dele (marcadas com !). Aperte G para alcançar o grupo.' : 'Você é ' + (ST.fem ? 'uma moradora comum' : 'um morador comum') + '. A história acontece com ou sem você: procure-o, ouça as notícias, ou simplesmente viva. Quando quiser, vá até Jesus e fale com ele.'}</p>`;
  h += `<p class="jhint">Missões cumpridas: ${done} de ${MISSIONS.length}. Testemunhados: ${Object.keys(ST.wit).length} de ${new Set(EVENTS.map(e => e.qid)).size} episódios.</p>`;
  const um = upcomingMission(), ne = nextEventAfter(ST.t); if (GUIDE || um || ne) { h += '<div class="jsec">Agora</div>'; if (GUIDE) h += `<div class="jnext"><b>${esc(GUIDE.t)}</b><br>${esc(GUIDE.o)}${GUIDE.h ? '<br><span class="jp">' + esc(GUIDE.h) + '</span>' : ''}</div>`; if (ne) h += `<div class="jnext">Próximo acontecimento: <b>${esc(ne.title)}</b>, em ${esc(placeName(ne.pos))}, ${whenStr(ne.t0)}.</div>`; if (um) h += `<div class="jnext">Próxima missão: <b>${esc(um.M.title)}</b> (${esc(um.M.refs)}), em ${esc(placeName(um.ev.pos))}, ${whenStr(um.at)}.${um.M.need === 'seguidor' ? '' : ' Aberta a qualquer pessoa.'}</div>`; h += '<div class="jsec">Sua história</div>'; }
  h += ST.log.length ? ST.log.map(l => `<div class="jent ${l.k}"><span class="jk">Dia ${l.d} · ${K[l.k] || ''}</span><b>${esc(l.t)}</b> <i>${esc(l.r || '')}</i><br><span class="jp">${esc(l.p || '')}</span>${l.m ? `<br>${esc(l.m)}` : ''}</div>`).join('') : '<p class="jhint">Nada ainda. O primeiro sinal virá do Jordão, ao sul: um homem que batiza no deserto.</p>';
  pc.innerHTML = h;
}
function renderMap() {
  const pc = $('pcont');
  pc.innerHTML = '<p class="jhint" style="margin-top:0">Clique (ou toque) no mapa para marcar um destino. Clicar perto de uma cidade marca a cidade.</p><div id="mapbar"></div><canvas id="mapc" width="540" height="720"></canvas><p class="jhint" id="mapk"></p>';
  const c = $('mapc');
  c.onclick = e => {
    const r = c.getBoundingClientRect(), tx = (e.clientX - r.left) / r.width * W, ty = (e.clientY - r.top) / r.height * H;
    let best = null, bd = 5; for (const id in PLACES) { const p = PLACES[id]; if (p.hide) continue; const d = Math.hypot(p.x - tx, p.y - ty); if (d < bd) { bd = d; best = p; } }
    if (best) { const q = nearestFree(best.x + .5, best.y + 1.5); ST.wp = q; ST.wpn = best.n; }
    else { if (isWater(at(tx | 0, ty | 0))) { toast('Isso é água. Escolha um ponto em terra.'); return; } ST.wp = nearestFree(tx, ty); ST.wpn = 'perto de ' + placeName([tx, ty]); }
    drawBigMap();
  };
  drawBigMap();
}
function drawBigMap() {
  const c = $('mapc'); if (!c) return; const g = c.getContext('2d'), k = MK3;
  g.imageSmoothingEnabled = false; g.drawImage(mapImg(), 0, 0);
  g.font = '600 13px Alegreya, serif'; g.textAlign = 'center';
  for (const id in PLACES) { const p = PLACES[id]; if (p.hide) continue; g.fillStyle = '#2a1d14'; g.beginPath(); g.arc(p.x * k, p.y * k, 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,250,235,.95)'; g.strokeStyle = 'rgba(40,25,15,.85)'; g.lineWidth = 3; g.strokeText(p.n, p.x * k, p.y * k - 6); g.fillText(p.n, p.x * k, p.y * k - 6); }
  const hp = PLACES[ST.home]; if (hp) { g.fillStyle = '#fff'; g.strokeStyle = '#2a1d14'; g.lineWidth = 2; g.fillRect(hp.x * k - 4, hp.y * k - 4, 8, 8); g.strokeRect(hp.x * k - 4, hp.y * k - 4, 8, 8); }
  if (AUTO) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(P.x / S * k, P.z / S * k); for (let i = AUTO.i; i < AUTO.path.length; i++) g.lineTo(AUTO.path[i][0] * k, AUTO.path[i][1] * k); g.stroke(); g.setLineDash([]); }
  for (const ev of liveEvents()) symEvent(g, ev.pos[0] * k, ev.pos[1] * k, 8);
  const G = GUIDE || computeGuide(), jp = jesusPos();
  let leg = ['Seta verde: você', 'quadrado branco: sua casa'];
  if (jp) { symJesus(g, jp[0] * k, jp[1] * k, 7); leg.push('círculo dourado: Jesus agora'); }
  else if (ST.lastJ) { g.globalAlpha = .6; symJesus(g, ST.lastJ[0] * k, ST.lastJ[1] * k, 7); g.globalAlpha = 1; leg.push(`círculo claro: onde Jesus foi visto (dia ${day(ST.lastJ[2])})`); }
  if (liveEvents().length) leg.push('estrela: algo acontecendo agora');
  if (G.tgt && G.kind !== 'jesus') { if (G.kind === 'offer') symBang(g, G.tgt[0] * k, G.tgt[1] * k); else if (G.kind === 'ev') symEvent(g, G.tgt[0] * k, G.tgt[1] * k, 9); else symDiamond(g, G.tgt[0] * k, G.tgt[1] * k, 8); leg.push(G.kind === 'offer' ? '! laranja: missão disponível' : G.kind === 'mis' ? 'losango: objetivo da missão' : 'estrela grande: próximo acontecimento'); }
  if (ST.wp) { symFlag(g, ST.wp[0] * k, ST.wp[1] * k); leg.push('bandeira: seu destino'); }
  symPlayer(g, P.x / S * k, P.z / S * k, Math.atan2(Math.cos(P.yaw), Math.sin(P.yaw)), 1.2);
  $('mapk').textContent = leg.join(' · ') + '.';
  // botões
  const bar = $('mapbar'), B = [];
  if (ST.wp) {
    const mins = travelMin([P.x / S, P.z / S], ST.wp);
    B.push(['Caminhar até lá', 'pri', () => { togglePanel(null); autoTo(ST.wp, ST.wpn || 'o destino'); }]);
    if (mins >= 25) B.push([`Viajar (passam ~${fmtDur(mins)})`, '', () => travelTo(ST.wp, ST.wpn || 'o destino'), !!MIS.id]);
    B.push(['Apagar destino', '', () => { ST.wp = null; AUTO = null; drawBigMap(); }]);
  }
  if (G.tgt) B.push([G.kind === 'jesus' ? 'Marcar Jesus' : G.kind === 'mis' ? 'Marcar objetivo' : G.kind === 'offer' ? 'Marcar missão' : 'Marcar acontecimento', '', () => { ST.wp = nearestFree(G.tgt[0], G.tgt[1]); ST.wpn = G.lbl || placeName(G.tgt); drawBigMap(); }]);
  else if (jp) B.push(['Marcar Jesus', '', () => { ST.wp = nearestFree(jp[0], jp[1]); ST.wpn = 'Jesus'; drawBigMap(); }]);
  if (hp) B.push(['Marcar minha casa', '', () => { ST.wp = nearestFree(hp.x + .5, hp.y + 2.5); ST.wpn = hp.n; drawBigMap(); }]);
  bar.innerHTML = ''; for (const [l, cls, fn, dis] of B) { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; if (cls) b.className = cls; if (dis) { b.disabled = true; b.title = 'Termine a missão antes'; } b.onclick = fn; bar.appendChild(b); }
  if (ST.wp) { const s = document.createElement('span'); s.className = 'jp'; s.style.alignSelf = 'center'; s.textContent = `Destino: ${ST.wpn || ''} · ${Math.round(Math.hypot(ST.wp[0] * S - P.x, ST.wp[1] * S - P.z))} m`; bar.appendChild(s); }
}

/* ---------------- título e aparência ---------------- */
function swatches(box, key, list, labels) {
  box.innerHTML = '';
  list.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; if (labels) { b.textContent = labels[i]; b.className = 'opt'; } else { b.className = 'sw'; b.style.background = v; b.setAttribute('aria-label', key + ' ' + (i + 1)); } b.classList.toggle('on', TL.look[key] === v); b.onclick = () => { TL.look[key] = v; refreshTitle(); }; box.appendChild(b); });
}
const TL = { fem: false, look: defLook(false), home: 'cafarnaum' };
function refreshTitle() {
  swatches($('tskin'), 'skin', PLOOK.skin); swatches($('thair'), 'hair', PLOOK.hair); swatches($('trobe'), 'robe', PLOOK.robe);
  swatches($('ths'), 'hs', ['curto', 'longo', 'cacheado', 'preso', 'raspado'], ['Curto', 'Longo', 'Cacheado', 'Preso', 'Raspado']);
  swatches($('thead'), 'head', ['pano', 'veu', ''], ['Pano', 'Véu', 'Nada']); swatches($('thc'), 'hc', PLOOK.hc);
  $('rbs').hidden = TL.fem; if (!TL.fem) swatches($('tbs'), 'bs', ['cheia', 'curta', ''], ['Cheia', 'Curta', 'Sem barba']);
  $('rhc').hidden = !TL.look.head;
  document.querySelectorAll('#tgen button').forEach(b => b.classList.toggle('on', (b.dataset.g === '1') === TL.fem));
  ST = ST || {}; ST.look = TL.look; ST.fem = TL.fem; rebuildPlayer(); placeAtHome();
}
function placeAtHome() { const p = PLACES[$('thome').value] || PLACES.cafarnaum; const q = nearestFree(p.x + .5, p.y + 2.5); [P.x, P.z] = tW(q[0], q[1]); P.y = groundY(P.x, P.z); P.yaw = 0; P.ch.root.position.set(P.x, P.y, P.z); P.ch.root.rotation.y = .4; }
HOMES.forEach(([id, n]) => { const o = document.createElement('option'); o.value = id; o.textContent = n; $('thome').appendChild(o); });
$('thome').onchange = () => placeAtHome();
document.querySelectorAll('#tgen button').forEach(b => b.onclick = () => { TL.fem = b.dataset.g === '1'; const d = defLook(TL.fem); Object.assign(TL.look, { hs: d.hs, bs: d.bs, head: d.head, hc: d.hc }); refreshTitle(); });
$('tstart').onclick = () => {
  const name = ($('tname').value || '').trim() || (TL.fem ? 'Míriam' : 'Tobias');
  ST = { v: 1, name, fem: TL.fem, look: TL.look, home: $('thome').value, t: 7 * 60, x: P.x, z: P.z, follower: false, wit: {}, rum: {}, miss: {}, log: [], news: null, lastJ: null, act: null };
  beginPlay(true);
};
$('tcont').onclick = () => { const s = loadSave(); if (!s) return; ST = s; TL.fem = s.fem; TL.look = s.look; rebuildPlayer(); P.x = s.x; P.z = s.z; P.y = groundY(P.x, P.z); if (s.act) { ST.miss[s.act.id] = undefined; delete ST.miss[s.act.id]; ST.act = null; } beginPlay(false); };
function beginPlay(fresh) {
  MODE = 'play'; $('title').hidden = true; $('hud').hidden = false; CAM.yaw = P.yaw + Math.PI; CAM.x = P.x; CAM.z = P.z + 6; CAM.y = P.y + 3;
  if (fresh) { dialog([['', `Ano quinze do reinado de Tibério César. Você é ${ST.fem ? 'uma moradora' : 'um morador'} de ${PLACES[ST.home].n}, na terra de Israel.`, 'Lc 3:1'], ['', 'Corre a notícia de que um homem chamado João batiza no rio Jordão, perto de Jericó, e chama todos ao arrependimento. Dizem que um maior do que ele está para vir.', 'Lc 3:2-16'], ['', 'O tempo vai passar, quer você faça algo ou não. Você pode viver a sua vida, ir atrás das notícias, ou procurar esse homem. A escolha é sua.']]); }
  save();
}
if (loadSave()) $('tcont').hidden = false;

/* ---------------- laço principal ---------------- */
let NOW = 0, last = performance.now(), saveT = 0, guideT = 0;
ST = null; P.ch = null;
(() => { ST = { look: TL.look, fem: false }; rebuildPlayer(); placeAtHome(); refreshTitle(); ST = null; })();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; NOW += dt;
  if (MODE === 'play' && ST) {
    const busy = MIS.id || activeNear(P.x, P.z, 90);
    const fast = K.t && !busy && !DLG.open;
    if (!DLG.open) ST.t += dt * RATE * (fast ? 14 : 1);
    $('ff').hidden = !fast;
    updatePlayer(dt); updateCompany(); updateEvents(); updateVillagers(dt); updateMissionOffers(); updateMission(dt); updateNPCs(dt); findPrompt();
    guideT -= dt; if (guideT <= 0) { guideT = .25; GUIDE = computeGuide(); } updateHUD(dt); updateBeams(); drawMini();
    saveT += dt; if (saveT > 15) { saveT = 0; save(); }
  } else if (P.ch) { animChar(P.ch, dt, 0, '', NOW); }
  updateCamera(dt); updateSky(dt);
  renderer.render(scene, cam);
  requestAnimationFrame(frame);
}
$("load").remove(); requestAnimationFrame(frame);
window.__oc = { get ST() { return ST; }, P, NP, EVENTS, LEGS, MIS: () => MIS, leaderAt, save, dialog, scene, cam, renderer, startMission, updateMissionOffers, nextStage, missionEvent, MISSIONS };

/* ---------------- A* (mesma lógica do jogo 2D) ---------------- */
function astar(sx, sy, gx, gy) {
  sx = Math.floor(sx); sy = Math.floor(sy); gx = Math.floor(gx); gy = Math.floor(gy);
  if (blockedT(gx, gy)) { const f = nearestFree(gx + .5, gy + .5); gx = Math.floor(f[0]); gy = Math.floor(f[1]); }
  if (blockedT(sx, sy)) { const f = nearestFree(sx + .5, sy + .5); sx = Math.floor(f[0]); sy = Math.floor(f[1]); }
  const N = W * H, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), cl = new Uint8Array(N), hp = [], hf = [];
  const push = (i, f) => { hp.push(i); hf.push(f); let c = hp.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (hf[p] <= hf[c]) break;[hp[p], hp[c]] = [hp[c], hp[p]];[hf[p], hf[c]] = [hf[c], hf[p]]; c = p; } };
  const pop = () => { const top = hp[0], li = hp.pop(), lf = hf.pop(); if (hp.length) { hp[0] = li; hf[0] = lf; let c = 0; for (; ;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < hp.length && hf[l] < hf[m]) m = l; if (r < hp.length && hf[r] < hf[m]) m = r; if (m === c) break;[hp[m], hp[c]] = [hp[c], hp[m]];[hf[m], hf[c]] = [hf[c], hf[m]]; c = m; } } return top; };
  const s = sy * W + sx, goal = gy * W + gx; gs[s] = 0; push(s, 0); let it = 0;
  const cost = t => t === ROAD ? .45 : (t === PAVE || t === DIRT) ? .7 : t === SHAL ? 3 : t === MARSH ? 1.5 : 1;
  while (hp.length && it++ < 90000) {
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
  pts.reverse(); const out = []; for (let i = 0; i < pts.length; i++) if (i % 2 === 1 || i === pts.length - 1) out.push(pts[i]); return out;
}
