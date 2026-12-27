{
const {S, rad, fromAltaz, mix} = Ceu, $ = id => document.getElementById(id), PI2 = Math.PI * 2;

const SIZES = [['20 × 25 cm', 20, 25], ['20 × 30 cm', 20, 30], ['30 × 40 cm', 30, 40], ['40 × 50 cm', 40, 50], ['40 × 60 cm', 40, 60], ['50 × 70 cm', 50, 70], ['60 × 90 cm', 60, 90], ['A4 (21 × 29,7 cm)', 21, 29.7], ['A3 (29,7 × 42 cm)', 29.7, 42], ['A2 (42 × 59,4 cm)', 42, 59.4], ['Quadrado 20 × 20 cm', 20, 20], ['Quadrado 30 × 30 cm', 30, 30], ['Quadrado 40 × 40 cm', 40, 40]];
const FRAMES = {preta: ['Preta', '#17191a', '#3a3e40'], madeira: ['Madeira', '#8a5a34', '#b98250'], branca: ['Branca', '#f4f2ec', '#fff'], dourada: ['Dourada', '#a8823a', '#e2c47c'], sem: ['Sem moldura', '', '']};
const LETTER = {estilo: 'Do estilo', classica: 'Clássica', manuscrita: 'Manuscrita', moderna: 'Moderna'};
const FONT = {classica: ['"Cormorant Garamond"', '500', 1.12], manuscrita: ['"Great Vibes"', '400', 1.35], moderna: ['Jost', '400', .92], fell: ['"IM Fell English"', '400', 1.05], deco: ['"Poiret One"', '400', 1.05], cordel: ['"Alfa Slab One"', '400', .86]};
const IDEAS = [
  ['Casamento', 'O céu do nosso sim', 'Sob estas estrelas,\nprometemos caminhar juntos.'],
  ['Namoro', 'A noite em que nos conhecemos', 'De todas as noites do mundo, esta.'],
  ['Nascimento', 'O céu do dia em que você nasceu', 'Estas estrelas já estavam aqui,\nesperando por você.'],
  ['Mãe ou pai', 'O dia em que nasceu nossa família', 'Foi assim que o céu nos recebeu.'],
  ['Saudade', 'Para sempre em nosso céu', 'Quem amamos continua a iluminar o caminho.'],
  ['Salmo', 'Os céus declaram a glória de Deus', 'Salmo 19:1'],
  ['Poesia', 'Ora (direis) ouvir estrelas!', 'Olavo Bilac'],
];

// Cada estilo: papel, tinta, céu, estrelas, linhas, Via Láctea, letra.
const STYLES = {
  noite: {n: 'Noite clássica', bg: '#0b1a24', ink: '#f2efe6', soft: '#b9c5c8', sky: ['#0f2836', '#17394a'], star: '#fffdf4', line: 'rgba(222,232,228,.5)', mw: [200, 222, 226], ma: .055, font: 'classica'},
  linha: {n: 'Linha fina', bg: '#fbfaf7', ink: '#17191b', soft: '#5d6265', sky: ['#fbfaf7', '#fbfaf7'], star: '#17191b', line: 'rgba(23,25,27,.42)', mw: [60, 70, 76], ma: .018, font: 'moderna'},
  paisagem: {n: 'Paisagem', bg: '#0c2430', ink: '#fff6ea', soft: '#e7cfc4', sky: ['#071823', '#1d5160'], star: '#fffdf2', line: 'rgba(222,236,232,.4)', mw: [216, 220, 226], ma: .06, font: 'classica', full: true},
  aquarela: {n: 'Aquarela', bg: '#fdfbf6', ink: '#1f3250', soft: '#5b6a80', sky: ['#1c3565', '#1c3565'], star: '#ffffff', line: 'rgba(255,255,255,.55)', mw: [255, 226, 236], ma: .04, font: 'manuscrita'},
  carta: {n: 'Carta antiga', bg: '#ead9b3', ink: '#3f2716', soft: '#6d4c30', sky: ['#f0e2c0', '#e2cd9f'], star: '#3a2212', line: 'rgba(90,52,26,.6)', mw: [130, 84, 44], ma: .03, font: 'fell'},
  cordel: {n: 'Xilogravura', bg: '#f3e6c8', ink: '#1a1512', soft: '#1a1512', sky: ['#1a1512', '#1a1512'], star: '#f3e6c8', line: 'rgba(243,230,200,.6)', mw: [243, 230, 200], ma: .035, font: 'cordel'},
  deco: {n: 'Art déco', bg: '#0c2c28', ink: '#e6c987', soft: '#d3bd8c', sky: ['#081d1b', '#0f3a34'], star: '#fbeecb', line: 'rgba(230,201,135,.55)', mw: [230, 206, 150], ma: .04, font: 'deco'},
  planta: {n: 'Planta técnica', bg: '#17477f', ink: '#f3f8ff', soft: '#c9dcf2', sky: ['#17477f', '#17477f'], star: '#ffffff', line: 'rgba(243,248,255,.6)', mw: [220, 234, 252], ma: .035, font: 'moderna'},
};

const Q = S.q = Object.assign({on: false, style: 'noite', size: '30 × 40 cm', land: false, shape: 'circulo', frame: 'preta', letter: 'estilo', title: IDEAS[1][1], phrase: IDEAS[1][2], where: '',
  lines: true, names: false, mw: true, planets: true, date: true, coord: true, az: 180, t: 0}, S.q);
const TOG = {qLines: 'lines', qNames: 'names', qMw: 'mw', qPlanets: 'planets', qDate: 'date', qCoord: 'coord'};

const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const puffs = {};
function puff(c) {
  if (puffs[c]) return puffs[c];
  const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, `rgba(${c},1)`); q.addColorStop(.5, `rgba(${c},.42)`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect(0, 0, 64, 64);
  return puffs[c] = k;
}
// Projeção estereográfica: a mesma do mapa interativo.
function cam(az, alt, x0, y0, s) {
  const a = az * rad, h = alt * rad, ca = Math.cos(a), sa = Math.sin(a), ch = Math.cos(h), sh = Math.sin(h);
  return v => { const d = 1 + v[0] * ch * ca + v[1] * ch * sa + v[2] * sh; if (d < .05) return null;
    return [x0 + 2 * s * (v[1] * ca - v[0] * sa) / d, y0 - 2 * s * (v[2] * ch - v[0] * sh * ca - v[1] * sh * sa) / d] };
}
const outline = (g, x, y, R, shape) => {
  g.beginPath();
  if (shape !== 'coracao') return g.arc(x, y, R, 0, PI2);
  const p = (a, b) => [x + a * R, y + b * R];
  g.moveTo(...p(0, -.5));
  g.bezierCurveTo(...p(-.2, -.98), ...p(-.95, -.95), ...p(-.95, -.3)); g.bezierCurveTo(...p(-.95, .25), ...p(-.35, .6), ...p(0, .98));
  g.bezierCurveTo(...p(.35, .6), ...p(.95, .25), ...p(.95, -.3)); g.bezierCurveTo(...p(.95, -.95), ...p(.2, -.98), ...p(0, -.5)); g.closePath();
};
const spark = (g, x, y, r, n, k = .32) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } g.closePath(); g.fill() };

function sky(g, P, R, st, sid, D, o, W, H) { // P: projeção; R: tamanho de referência
  if (o.mw) { const p = puff(st.mw.join()), r = R * .085;
    for (const m of D.mw) if (m.h[2] > -.05) { const c = P(m.h); if (!c || c[0] < -r || c[1] < -r || c[0] > W + r || c[1] > H + r) continue; g.globalAlpha = st.ma * (.5 + m.k * .48); g.drawImage(p, c[0] - r, c[1] - r, r * 2, r * 2) }
    g.globalAlpha = 1 }
  if (o.lines) { g.beginPath();
    for (const c of D.cons) for (const l of c.hl) for (let i = 1; i < l.length; i++) {
      if (l[i][2] < -.2 && l[i - 1][2] < -.2) continue;
      const a = P(l[i - 1]), b = P(l[i]); if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy), f = Math.min(.3, R * .013 / n); // folga junto às estrelas
      g.moveTo(a[0] + dx * f, a[1] + dy * f); g.lineTo(b[0] - dx * f, b[1] - dy * f) }
    g.strokeStyle = st.line; g.lineWidth = R * (sid === 'cordel' ? .0055 : .0028); g.lineCap = 'round'; g.stroke() }
  g.fillStyle = st.star;
  const pointy = {carta: 6, cordel: 8, deco: 4}[sid];
  for (const s of D.stars) { if (s.h[2] < 0) continue; const c = P(s.h); if (!c || c[0] < 0 || c[1] < 0 || c[0] > W || c[1] > H) continue;
    const r = R * .0021 * 1.28 ** (5 - s.mag) * (sid === 'cordel' ? 1.25 : 1);
    g.globalAlpha = Math.max(.45, Math.min(1, 1.3 - s.mag * .13));
    if (pointy && s.mag < 2.6) spark(g, c[0], c[1], r * 2, pointy, pointy > 4 ? .5 : .24); else { g.beginPath(); g.arc(c[0], c[1], r, 0, PI2); g.fill() }
    if (s.mag < 1.6 && /noite|paisagem|aquarela/.test(sid)) { g.globalAlpha = .16; g.beginPath(); g.arc(c[0], c[1], r * 2.6, 0, PI2); g.fill() } }
  g.globalAlpha = 1;
  const fam = {carta: '"IM Fell English"', cordel: 'Jost', planta: 'Jost', linha: 'Jost', deco: 'Jost'}[sid] || '"Cormorant Garamond"', boxes = [];
  const tag = (t, x, y, z, w, c) => { g.font = `${w} ${z}px ${fam},serif`; const n = g.measureText(t).width / 2, b = [x - n, y - z * .6, x + n, y + z * .6];
    if (b[0] < W * .02 || b[2] > W * .98 || boxes.some(k => b[0] < k[2] && b[2] > k[0] && b[1] < k[3] && b[3] > k[1])) return; boxes.push(b); g.fillStyle = c; g.textAlign = 'center'; g.fillText(t, x, y) };
  g.textBaseline = 'middle';
  if (o.planets) for (const b of D.bodies) { if (b.h[2] < 0 || b.mag > 6) continue; const c = P(b.h); if (!c) continue;
    const big = b.id === 'Sun' || b.id === 'Moon', r = R * (big ? .024 : .0105);
    if (b.id === 'Moon') { // disco com a fase daquele instante
      const s = D.bodies[0].h, q = b.h.map((v, i) => v + (s[i] - v) * .01), n = Math.hypot(...q), e = P(q.map(v => v / n));
      g.save(); g.translate(...c); g.fillStyle = st.sky[0]; g.beginPath(); g.arc(0, 0, r, 0, PI2); g.fill(); g.strokeStyle = st.star; g.lineWidth = R * .0025; g.stroke();
      if (e) g.rotate(Math.atan2(e[1] - c[1], e[0] - c[0])); g.fillStyle = st.star; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      g.ellipse(0, 0, Math.abs(1 - 2 * b.frac) * r, r, 0, Math.PI / 2, b.frac < .5 ? -Math.PI / 2 : 1.5 * Math.PI, b.frac < .5); g.fill(); g.restore();
    } else { g.fillStyle = st.star; g.beginPath(); g.arc(...c, r, 0, PI2); g.fill(); g.strokeStyle = st.star; g.lineWidth = R * .002; g.beginPath(); g.arc(...c, r * 1.6, 0, PI2); g.stroke() }
    if (o.names) tag(b.name, c[0], c[1] + r + R * .034, R * .032, '600', st.star) }
  if (o.names) for (const c of D.cons) if (c.h[2] > .12 && c.la !== 'Serpens Cauda') { const p = P(c.h); if (p) tag(c.name, p[0], p[1], R * .031, sid === 'carta' || fam[1] === 'C' ? 'italic 500' : '400', st.star) }
}

/* ---------- arte de cada estilo ---------- */
function ring(g, x, y, R, st, letters, ticks) {
  g.strokeStyle = g.fillStyle = st.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (ticks) { g.lineWidth = R * .0025; g.beginPath();
    for (let i = 0; i < 360; i += ticks) { const a = i * rad, l = i % 30 ? i % 10 ? .018 : .03 : .045; g.moveTo(x + Math.cos(a) * R * 1.015, y + Math.sin(a) * R * 1.015); g.lineTo(x + Math.cos(a) * R * (1.015 + l), y + Math.sin(a) * R * (1.015 + l)) } g.stroke();
    for (const k of [1.015, 1.06]) { g.beginPath(); g.arc(x, y, R * k, 0, PI2); g.stroke() } }
  g.font = `600 ${R * .06}px ${letters},serif`;
  const d = ticks ? 1.115 : 1.075; [['N', 0, -1], ['L', -1, 0], ['S', 0, 1], ['O', 1, 0]].forEach(([t, a, b]) => g.fillText(t, x + a * R * d, y + b * R * d));
}
function frame(g, w, h, m, lw, color) { g.strokeStyle = color; g.lineWidth = lw; g.strokeRect(m, m, w - 2 * m, h - 2 * m) }
function ridge(az, k) { const f = [[3, 1.1], [7, .7], [13, .45], [29, .22], [61, .1]]; return f.reduce((a, [n, c], i) => a + c * Math.sin(n * az * rad + k * (i * 2.1 + 1.7)), 0) }

function backdrop(g, w, h, u, st, sid, c) {
  g.fillStyle = st.bg; g.fillRect(0, 0, w, h);
  const r = rng(7);
  if (sid === 'carta') {
    for (let i = 0; i < 26; i++) { g.globalAlpha = .035 + r() * .05; const z = (12 + r() * 40) * u; g.drawImage(puff(r() < .5 ? '150,100,50' : '255,246,220'), r() * w - z, r() * h - z, z * 2, z * 2) } g.globalAlpha = 1;
    const q = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .4, w / 2, h / 2, Math.hypot(w, h) * .55); q.addColorStop(0, 'rgba(120,72,30,0)'); q.addColorStop(1, 'rgba(120,72,30,.38)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    frame(g, w, h, 4 * u, .5 * u, st.ink); frame(g, w, h, 5.2 * u, .14 * u, st.ink);
  }
  if (sid === 'noite') frame(g, w, h, 4.5 * u, .16 * u, 'rgba(242,239,230,.55)');
  if (sid === 'planta') {
    g.lineWidth = .07 * u; for (const [s, a] of [[2.5, .1], [12.5, .2]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.beginPath(); for (let x = (w / 2) % (s * u); x < w; x += s * u) { g.moveTo(x, 0); g.lineTo(x, h) } for (let y = c.y % (s * u); y < h; y += s * u) { g.moveTo(0, y); g.lineTo(w, y) } g.stroke() }
    frame(g, w, h, 4 * u, .3 * u, st.ink);
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = .12 * u; g.setLineDash([2 * u, .8 * u, .4 * u, .8 * u]); g.beginPath(); g.moveTo(c.x - c.R * 1.2, c.y); g.lineTo(c.x + c.R * 1.2, c.y); g.moveTo(c.x, c.y - c.R * 1.2); g.lineTo(c.x, c.y + c.R * 1.2); g.stroke(); g.setLineDash([]);
  }
  if (sid === 'deco') {
    g.save(); g.beginPath(); g.rect(6 * u, 6 * u, w - 12 * u, h - 12 * u); g.clip(); const far = Math.hypot(w, h);
    for (let i = 0; i < 48; i++) { const a = i / 48 * PI2, b = a + PI2 / 96; g.fillStyle = i % 2 ? 'rgba(230,201,135,.13)' : 'rgba(230,201,135,.06)'; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + Math.cos(a) * far, c.y + Math.sin(a) * far); g.lineTo(c.x + Math.cos(b) * far, c.y + Math.sin(b) * far); g.fill() }
    const q = g.createLinearGradient(0, c.end, 0, h); q.addColorStop(0, 'rgba(12,44,40,0)'); q.addColorStop(.18, st.bg); q.addColorStop(1, st.bg); if (!c.side) { g.fillStyle = q; g.fillRect(0, c.end, w, h) } g.restore();
    frame(g, w, h, 3.6 * u, .5 * u, st.ink); frame(g, w, h, 6 * u, .15 * u, st.ink);
    g.fillStyle = st.bg; g.strokeStyle = st.ink; g.lineWidth = .3 * u;
    for (const [x, y, a, b] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) for (const s of [11, 8.6, 6.2]) { g.beginPath(); g.rect(x + a * 3.6 * u, y + b * 3.6 * u, a * s * u, b * s * u); g.fill(); g.stroke() }
  }
  if (sid === 'cordel') {
    frame(g, w, h, 4.4 * u, 1.3 * u, st.ink);
    g.fillStyle = '#b8331d'; const n = 36, a0 = Math.PI / n;
    for (let i = 0; i < n; i++) { const a = i * PI2 / n, l = i % 2 ? 1.11 : 1.165, k = a0 * .62; g.beginPath(); g.moveTo(c.x + Math.cos(a - k) * c.R * 1.035, c.y + Math.sin(a - k) * c.R * 1.035); g.lineTo(c.x + Math.cos(a) * c.R * l, c.y + Math.sin(a) * c.R * l); g.lineTo(c.x + Math.cos(a + k) * c.R * 1.035, c.y + Math.sin(a + k) * c.R * 1.035); g.fill() }
  }
  if (sid === 'aquarela') for (let i = 0; i < 46; i++) { const a = r() * PI2, d = c.R * (1.06 + r() ** 2 * .34); g.globalAlpha = .12 + r() * .4; g.fillStyle = ['#2f5fa8', '#d1608f', '#2b9aa0', '#6f5fb0'][i % 4]; g.beginPath(); g.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, (.15 + r() ** 3 * 1.1) * u, 0, PI2); g.fill() }
  g.globalAlpha = 1;
}
function cactus(g, x, y, s, flip) { // mandacaru
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.strokeStyle = '#1a1512'; g.lineCap = g.lineJoin = 'round';
  const arm = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke() };
  arm(2.6, 0, 0, 0, -8, 0, -17); arm(2, 0, -5, 5, -5, 5, -8, 5, -10, 5, -13); arm(2, 0, -7, -4.4, -7, -4.4, -10, -4.4, -12, -4.4, -15);
  g.strokeStyle = '#f3e6c8'; arm(.28, 0, -1, 0, -8, 0, -16.4); g.fillStyle = '#b8331d'; for (const [a, b] of [[0, -18.6], [5, -14.4], [-4.4, -16.4]]) spark(g, a, b, 1.3, 5, .5); g.restore();
}
function wash(g, c, u) { // mancha de tinta com borda irregular
  const r = rng(21), k = [r() * 6, r() * 6, r() * 6];
  if (Q.shape === 'coracao') outline(g, c.x, c.y, c.R * 1.03, 'coracao'); else { g.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * PI2, q = c.R * (1.035 + .014 * Math.sin(5 * a + k[0]) + .01 * Math.sin(11 * a + k[1]) + .006 * Math.sin(23 * a + k[2])); g.lineTo(c.x + Math.cos(a) * q, c.y + Math.sin(a) * q) } g.closePath() }
  g.save(); g.clip(); g.fillStyle = '#1f3d74'; g.fillRect(c.x - c.R * 1.2, c.y - c.R * 1.2, c.R * 2.4, c.R * 2.4);
  const col = ['28,120,140', '196,78,132', '92,70,160', '20,44,98', '38,96,170', '14,32,74'];
  for (let i = 0; i < 70; i++) { const a = r() * PI2, d = Math.sqrt(r()) * c.R, z = c.R * (.2 + r() * .4); g.globalAlpha = .2 + r() * .32; g.drawImage(puff(col[i % 6]), c.x + Math.cos(a) * d - z, c.y + Math.sin(a) * d - z, z * 2, z * 2) }
  g.globalAlpha = .35; g.strokeStyle = '#0d1f4a'; g.lineWidth = 1.1 * u; g.stroke(); g.restore();
}
function scenery(g, w, h, u, P, y0) { // três serras; a altura delas é ilustrativa
  [['#2a6470', 4.2, 1.5, 1], ['#16414d', 2.2, 1.2, 4], ['#081a22', -1.2, 1, 9]].forEach(([col, base, amp, k]) => {
    g.beginPath(); g.moveTo(-w, h * 2); let on = 0;
    for (let i = -95; i <= 95; i += .5) { const p = P(fromAltaz(base + amp * ridge(i * 1.4, k), Q.az + i)); if (p && p[0] > -w * .5 && p[0] < w * 1.5) { g.lineTo(on ? p[0] : -w * .5, p[1]); on = 1 } }
    g.lineTo(w * 1.5, h * 2); g.closePath(); g.fillStyle = col; g.fill() });
}

/* ---------- texto ---------- */
function meta() {
  const n = (x, a, b) => Math.abs(x).toFixed(2).replace('.', ',') + '° ' + (x < 0 ? a : b), out = [];
  if (Q.date) out.push(Q.where.trim() || S.place, Ceu.when());
  if (Q.coord) out.push(`${n(S.lat, 'S', 'N')}, ${n(S.lon, 'O', 'L')}`);
  return out;
}
function words(g, st, sid, box, u) {
  const key = Q.letter === 'estilo' ? st.font : Q.letter, [tf, tw, tk] = FONT[key], bf = {manuscrita: '"Cormorant Garamond"', classica: '"Cormorant Garamond"', fell: '"IM Fell English"'}[key] || 'Jost';
  const wrap = (txt, w) => txt.split('\n').flatMap(l => { const o = ['']; for (const t of l.split(/\s+/)) { const c = (o.at(-1) + ' ' + t).trim(); if (g.measureText(c).width <= w || !o.at(-1)) o[o.length - 1] = c; else o.push(t) } return o });
  let L, tot;
  for (let k = 1; k > .3; k -= .04) { // reduz até caber
    L = []; tot = 0;
    const add = (txt, font, z, lh, col, gap) => { if (!txt.trim()) return; g.font = `${font[1]} ${z}px ${font[0]},serif`; wrap(txt, box.w).forEach((t, i) => { if (!i && L.length) tot += gap; tot += z * lh; L.push([t, g.font, col, tot - z * lh / 2]) }) };
    add(Q.title, [tf, tw], 7 * u * tk * k, 1.08, st.ink, 0);
    add(Q.phrase, [bf, bf === 'Jost' ? '400' : 'italic 500'], 3.7 * u * k, 1.3, st.ink, 2.4 * u * k);
    meta().forEach((m, i) => add(m, [bf, '500'], 2.6 * u * k, 1.45, st.soft, i ? 0 : 3 * u * k));
    if (tot <= box.h && L.every(l => (g.font = l[1], g.measureText(l[0]).width <= box.w * 1.01))) break;
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const y0 = box.y + (box.h - tot) / 2;
  for (const [t, f, c, y] of L) { g.font = f; g.fillStyle = c; g.fillText(t, box.x + box.w / 2, y0 + y) }
}

function poster(g, w, h, sid = Q.style, withText = true) {
  const st = STYLES[sid], u = Math.min(w, h) / 100 * (w === h ? .86 : 1), D = Ceu.data(), side = w > h * 1.05;
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  if (st.full) {
    const hor = h * (side ? .62 : .67), s = Math.max(hor / 1.72, w / 2.7), P = cam(Q.az, 35, w / 2, hor - s * 2 * Math.tan(17.5 * rad), s), q = g.createLinearGradient(0, 0, 0, hor);
    q.addColorStop(0, st.sky[0]); q.addColorStop(.7, st.sky[1]); q.addColorStop(1, '#c98a78'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    sky(g, P, s * 1.15, st, sid, D, Q, w, h); scenery(g, w, h, u, P, hor);
    g.fillStyle = '#081a22'; g.fillRect(0, hor + h * .035, w, h);
    if (withText) words(g, st, sid, {x: 9 * u, w: w - 18 * u, y: hor + h * .05, h: h * .95 - hor - 5 * u}, u);
    return g.restore();
  }
  const R = side ? Math.min(h * .385, w * .27) : Math.min(w * .385, h * (w === h ? .285 : .29)), c = {R, side, x: side ? w * .06 + R * 1.2 : w / 2, y: side ? h / 2 : 8 * u + R * 1.17};
  c.end = c.y + R * 1.2;
  backdrop(g, w, h, u, st, sid, c);
  const heart = Q.shape === 'coracao';
  if (sid === 'aquarela') wash(g, c, u);
  else { const q = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, R); q.addColorStop(0, st.sky[0]); q.addColorStop(1, st.sky[1]);
    if (sid === 'deco' || sid === 'cordel') { g.fillStyle = st.bg; if (sid === 'deco') { g.beginPath(); g.arc(c.x, c.y, R * 1.13, 0, PI2); g.fill() } }
    if (sid !== 'planta') { outline(g, c.x, c.y, R, Q.shape); g.fillStyle = q; g.fill() } }
  g.save(); outline(g, c.x, c.y, R, Q.shape); g.clip(); sky(g, cam(180, 90, c.x, c.y, R / 2), R, st, sid, D, Q, w, h); g.restore();
  if (sid !== 'aquarela') { outline(g, c.x, c.y, R, Q.shape); g.strokeStyle = st.ink; g.lineWidth = R * {cordel: .022, deco: .012, linha: .005}[sid] || R * .007; g.stroke() }
  if (heart) { if (sid === 'deco') { g.beginPath(); g.arc(c.x, c.y, R * 1.13, 0, PI2); g.strokeStyle = st.ink; g.lineWidth = R * .006; g.stroke() } }
  else if (sid === 'carta') ring(g, c.x, c.y, R, st, '"IM Fell English"', 2);
  else if (sid === 'planta') ring(g, c.x, c.y, R, st, 'Jost', 5);
  else if (sid === 'noite') ring(g, c.x, c.y, R, st, '"Cormorant Garamond"');
  else if (sid === 'deco') for (const k of [1.05, 1.13]) { g.beginPath(); g.arc(c.x, c.y, R * k, 0, PI2); g.strokeStyle = st.ink; g.lineWidth = R * .006; g.stroke() }
  if (sid === 'cordel' && !side) { const y = c.end + 4 * u; g.fillStyle = st.ink; g.beginPath(); g.moveTo(4.4 * u, y + 1.6 * u); for (let x = 4.4 * u; x <= w - 4.4 * u; x += u) g.lineTo(x, y - .5 * u * Math.sin(x / u * .55)); g.lineTo(w - 4.4 * u, y + 1.6 * u); g.fill(); cactus(g, 13 * u, y, u * .98); cactus(g, w - 13 * u, y, u * .98, true) }
  const top = c.end + (sid === 'cordel' ? 7 : 1.5) * u, x = side ? c.x + R * 1.3 : 10 * u;
  if (withText) words(g, st, sid, side ? {x, w: w - x - 9 * u, y: 14 * u, h: h - 28 * u} : {x, w: w - 20 * u, y: top, h: h - top - 8.5 * u}, u);
  g.restore();
}

/* ---------- prévia ---------- */
const dims = () => { const [, a, b] = SIZES.find(s => s[0] === Q.size) || SIZES[2]; return Q.land ? [b, a] : [a, b] };
const pc = $('pc'), stage = $('stage'); let due = 0, thumbs = 0;
function fit(cn, w, h) { const d = Math.min(devicePixelRatio || 1, 2.5); cn.width = Math.round(w * d); cn.height = Math.round(h * d); return cn.getContext('2d') }
function render() {
  due = 0; if (!Q.on || !Ceu.ready()) return;
  const [a, b] = dims(), bare = Q.frame === 'sem', fw = bare ? 0 : Math.max(9, stage.clientHeight * .022), k = Math.min((stage.clientWidth - 48) / a, (stage.clientHeight - 48) / b) - 2 * fw / Math.max(a, b);
  const w = a * k, h = b * k; if (!(w > 20)) return;
  pc.style.width = w + 'px'; pc.style.height = h + 'px';
  const [, c1, c2] = FRAMES[Q.frame]; pc.style.border = bare ? '0' : `${fw}px solid ${c1}`; pc.style.borderTopColor = pc.style.borderLeftColor = c2 || '';
  const g = fit(pc, w, h); poster(g, pc.width, pc.height);
  pc.setAttribute('aria-label', `Prévia do quadro, estilo ${STYLES[Q.style].n}: ${Q.title}. ${meta().join(', ')}`);
  const e = resolution(); $('qInfo').textContent = `${Q.size.replace(/^Quadrado /, '')}${Q.land ? ', deitado' : ''}: ${e.w} × ${e.h} pixels, ${e.dpi} dpi. A moldura aparece só na prévia.`;
  $('qDay').hidden = Ceu.sun() < -.8;
  $('qAzBox').hidden = !STYLES[Q.style].full; $('qShapeBox').hidden = !!STYLES[Q.style].full; $('qWhere').placeholder = S.place;
  clearTimeout(thumbs); thumbs = setTimeout(() => document.querySelectorAll('#styles canvas').forEach(cn => poster(fit(cn, 72, 96), cn.width, cn.height, cn.dataset.s, false)), 250);
}
const later = () => { due ||= requestAnimationFrame(render) };
const keep = () => { Q.t = S.t; Ceu.save(); later() };
window.onCeu = () => { Q.t = S.t; if (Q.on) { Ceu.save(); later() } };

/* ---------- arquivos ---------- */
function resolution() {
  const [a, b] = dims(), touch = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)), max = touch ? 16e6 : 6e7;
  const dpi = Math.floor(Math.min(300, 2.54 * Math.sqrt(max / (a * b)))); return {dpi, w: Math.round(a / 2.54 * dpi), h: Math.round(b / 2.54 * dpi), a, b};
}
const blob = (cn, type, q) => new Promise((ok, no) => cn.toBlob(b => b ? ok(b) : no(Error('blob')), type, q));
async function pdf(cn, e) { // PDF de uma página no tamanho exato do quadro
  const img = new Uint8Array(await (await blob(cn, 'image/jpeg', .95)).arrayBuffer()), W = (e.a / 2.54 * 72).toFixed(2), H = (e.b / 2.54 * 72).toFixed(2), enc = new TextEncoder(), out = [], pos = []; let n = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; out.push(b); n += b.length }, ob = (i, ...x) => { pos[i] = n; put(i + ' 0 obj\n'); x.forEach(put); put('\nendobj\n') }, body = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
  put('%PDF-1.4\n'); ob(1, '<</Type/Catalog/Pages 2 0 R>>'); ob(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); ob(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>`);
  ob(4, `<</Length ${body.length}>>stream\n${body}\nendstream`); ob(5, `<</Type/XObject/Subtype/Image/Width ${cn.width}/Height ${cn.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>stream\n`, img, '\nendstream');
  const x = n; put('xref\n0 6\n0000000000 65535 f \n' + pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(out, {type: 'application/pdf'});
}
const say = t => { $('qMsg').textContent = t };
let saver; const inClaude = !!window.claude?.use;
if (inClaude) claude.use('downloads').then(d => { saver = d });
async function file(kind) {
  const bs = [$('qPdf'), $('qPng')]; bs.forEach(b => b.disabled = true); say('Preparando o arquivo em alta resolução…');
  await new Promise(r => setTimeout(r, 60));
  const cn = document.createElement('canvas');
  try {
    await fonts; const e = resolution(); cn.width = e.w; cn.height = e.h; poster(cn.getContext('2d'), e.w, e.h);
    const data = kind === 'pdf' ? await pdf(cn, e) : await blob(cn, 'image/png'), filename = `quadro-ceu-${Ceu.iso()}-${e.a}x${e.b}cm.${kind}`;
    if (inClaude) { if (!saver) return say('O download não está disponível aqui. Abra hanseat.com.br/estrela para baixar.'); await saver.save({filename, data}) }
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(data); l.download = filename; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 6e4) }
    say('Arquivo pronto. Imprima em "tamanho real", sem ajustar à página.');
  } catch { say('Não foi possível gerar o arquivo. Tente um tamanho menor.') }
  finally { cn.width = cn.height = 0; bs.forEach(b => b.disabled = false) }
}
$('qPdf').onclick = () => file('pdf'); $('qPng').onclick = () => file('png');

/* ---------- controles ---------- */
const opts = (id, list) => { $(id).replaceChildren(...list.map(([v, t]) => new Option(t, v))) };
opts('qSize', SIZES.map(s => [s[0], s[0]])); opts('qFrame', Object.entries(FRAMES).map(([k, v]) => [k, v[0]])); opts('qLetter', Object.entries(LETTER));
if (!STYLES[Q.style]) Q.style = 'noite'; if (!FRAMES[Q.frame]) Q.frame = 'preta'; if (!LETTER[Q.letter]) Q.letter = 'estilo'; if (!SIZES.some(s => s[0] === Q.size)) Q.size = SIZES[2][0];
const SEL = {qSize: 'size', qFrame: 'frame', qLetter: 'letter', qShape: 'shape', qTitle: 'title', qPhrase: 'phrase', qWhere: 'where'};
for (const [id, k] of Object.entries(SEL)) $(id).addEventListener('input', () => { Q[k] = $(id).value; keep() });
for (const [id, k] of Object.entries(TOG)) $(id).onchange = () => { Q[k] = $(id).checked; keep() };
$('qLand').addEventListener('input', () => { Q.land = $('qLand').value === '1'; keep() }); $('qAz').addEventListener('input', () => { Q.az = +$('qAz').value; keep() });
$('styles').replaceChildren(...Object.entries(STYLES).map(([k, s]) => { const b = document.createElement('button'), c = document.createElement('canvas'); c.dataset.s = k; b.append(c, s.n); b.dataset.k = k; b.onclick = () => { Q.style = k; sync(); keep() }; return b }));
$('ideas').replaceChildren(...IDEAS.map(([n, t, p]) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { Q.title = t; Q.phrase = p; sync(); keep() }; return b }));
function sync() {
  for (const [id, k] of Object.entries(SEL)) $(id).value = Q[k]; for (const [id, k] of Object.entries(TOG)) $(id).checked = Q[k];
  $('qLand').value = Q.land ? '1' : '0'; $('qAz').value = Q.az; document.querySelectorAll('#styles button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === Q.style));
}
function mode(on, hash = true) {
  Q.on = on; document.body.classList.toggle('quadro', on); $('tSky').setAttribute('aria-pressed', !on); $('tArt').setAttribute('aria-pressed', on);
  if (hash) try { history.replaceState(null, '', on ? '#quadro' : '#ceu') } catch {}
  if (on) Ceu.stop(); keep(); Ceu.paint();
}
$('tSky').onclick = () => mode(false); $('tArt').onclick = () => { mode(true); if (innerWidth < 900) scrollTo(0, 0) };
addEventListener('hashchange', () => mode(location.hash === '#quadro', false));
const fonts = Promise.all(Object.values(FONT).map(([f, w]) => document.fonts.load(`${w} 40px ${f}`, 'Ação')).concat(['italic 500', '500', '600'].map(w => document.fonts.load(`${w} 40px "Cormorant Garamond"`)), document.fonts.load('italic 400 40px "IM Fell English"'), ['500', '600'].map(w => document.fonts.load(`${w} 40px Jost`)))).catch(() => {});
fonts.then(later);
const so = new ResizeObserver(later); so.observe(stage);
Ceu.restore = () => { Object.assign(Q, S.q); S.q = Q; sync(); mode(location.hash === '#quadro' || (Q.on && location.hash !== '#ceu'), false) };
sync();
}
