{
const A = Astronomy, $ = id => document.getElementById(id), rad = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mod = (x, n) => ((x % n) + n) % n;
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const num = (x, d = 0) => x.toFixed(d).replace('.', ',').replace('-', '−');
const DIR = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'], dir = az => DIR[Math.round(mod(az, 360) / 45) % 8];
const DIRL = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];

const CON = {And:'Andrômeda',Ant:'Máquina Pneumática',Aps:'Ave-do-Paraíso',Aqr:'Aquário',Aql:'Águia',Ara:'Altar',Ari:'Áries',Aur:'Cocheiro',Boo:'Boieiro',Cae:'Buril',Cam:'Girafa',Cnc:'Câncer',CVn:'Cães de Caça',CMa:'Cão Maior',CMi:'Cão Menor',Cap:'Capricórnio',Car:'Quilha',Cas:'Cassiopeia',Cen:'Centauro',Cep:'Cefeu',Cet:'Baleia',Cha:'Camaleão',Cir:'Compasso',Col:'Pomba',Com:'Cabeleira de Berenice',CrA:'Coroa Austral',CrB:'Coroa Boreal',Crv:'Corvo',Crt:'Taça',Cru:'Cruzeiro do Sul',Cyg:'Cisne',Del:'Delfim',Dor:'Dourado',Dra:'Dragão',Equ:'Cavalo Menor',Eri:'Erídano',For:'Fornalha',Gem:'Gêmeos',Gru:'Grou',Her:'Hércules',Hor:'Relógio',Hya:'Hidra',Hyi:'Hidra Macho',Ind:'Índio',Lac:'Lagarto',Leo:'Leão',LMi:'Leão Menor',Lep:'Lebre',Lib:'Libra',Lup:'Lobo',Lyn:'Lince',Lyr:'Lira',Men:'Mesa',Mic:'Microscópio',Mon:'Unicórnio',Mus:'Mosca',Nor:'Esquadro',Oct:'Oitante',Oph:'Ofiúco',Ori:'Órion',Pav:'Pavão',Peg:'Pégaso',Per:'Perseu',Phe:'Fênix',Pic:'Pintor',Psc:'Peixes',PsA:'Peixe Austral',Pup:'Popa',Pyx:'Bússola',Ret:'Retículo',Sge:'Flecha',Sgr:'Sagitário',Sco:'Escorpião',Scl:'Escultor',Sct:'Escudo',Ser:'Serpente',Sex:'Sextante',Tau:'Touro',Tel:'Telescópio',Tri:'Triângulo',TrA:'Triângulo Austral',Tuc:'Tucano',UMa:'Ursa Maior',UMi:'Ursa Menor',Vel:'Vela',Vir:'Virgem',Vol:'Peixe Voador',Vul:'Raposa'};
// Nomes em português; a busca aceita também o nome do catálogo.
const STAR = {'Rigil Kentaurus':'Alfa Centauri',Sirius:'Sírius',Canopus:'Canópus',Capella:'Capela',Procyon:'Prócion',Aldebaran:'Aldebarã',Pollux:'Pólux',Regulus:'Régulo',Polaris:'Estrela Polar'};
const TOWN = {'London,GB':'Londres','Lisbon,PT':'Lisboa','New York City,US':'Nova York','Rome,IT':'Roma','Tokyo,JP':'Tóquio','Beijing,CN':'Pequim','Shanghai,CN':'Xangai','Moscow,RU':'Moscou','Jerusalem,IL':'Jerusalém','Madrid,ES':'Madri','Berlin,DE':'Berlim','Mexico City,MX':'Cidade do México','New Delhi,IN':'Nova Délhi','Warsaw,PL':'Varsóvia','Vienna,AT':'Viena','Athens,GR':'Atenas','Cape Town,ZA':'Cidade do Cabo','Prague,CZ':'Praga','Geneva,CH':'Genebra','Zürich,CH':'Zurique','Milan,IT':'Milão','Florence,IT':'Florença','Venice,IT':'Veneza','Stockholm,SE':'Estocolmo','Copenhagen,DK':'Copenhague','Brussels,BE':'Bruxelas','Amsterdam,NL':'Amsterdã','Munich,DE':'Munique','Seoul,KR':'Seul','Istanbul,TR':'Istambul','Singapore,SG':'Singapura','Cairo,EG':'Cairo'};
const BODY = [['Sun','Sol','#ffe9b0'],['Moon','Lua','#f1f0e6'],['Mercury','Mercúrio','#d9c9b4'],['Venus','Vênus','#fff6da'],['Mars','Marte','#ff9468'],['Jupiter','Júpiter','#f7dfba'],['Saturn','Saturno','#ecd58f'],['Uranus','Urano','#a5e4e3'],['Neptune','Netuno','#8bb2ff']];

let stars = [], cons = [], mw = [], towns = [], index = [];
const S = {t: Date.now(), lat: -23.55, lon: -46.64, place: 'São Paulo, SP', A: 180, h: 90, z: 1, sel: null, mag: 6,
  oLines: true, oNames: true, oMw: true, oEcl: false, oGrid: false};
const KEEP = ['q', 'lat', 'lon', 'place', 'mag', 'oLines', 'oNames', 'oMw', 'oEcl', 'oGrid'], KEY = 'abobada-celeste';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(KEEP.map(k => [k, S[k]])))) } catch {} };

/* ---------- tempo ---------- */
let tz = 'UTC', fmt, fmtLong, fmtShort;
function setZone() {
  try { tz = tzlookup(S.lat, S.lon); new Intl.DateTimeFormat('en', {timeZone: tz}) } catch { tz = 'UTC' }
  fmt = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'});
  fmtLong = new Intl.DateTimeFormat('pt-BR', {timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset'});
  fmtShort = new Intl.DateTimeFormat('pt-BR', {timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset'});
}
const parts = t => { const o = {}; for (const p of fmt.formatToParts(t)) o[p.type] = +p.value; return o };
const offset = t => { const p = parts(t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000 };
const toUTC = (y, m, d, min) => { const g = Date.UTC(y, m - 1, d, 0, min), a = g - offset(g); return g - offset(a) };
const p2 = n => String(n).padStart(2, '0');
const hm = t => { const p = parts(t); return p2(p.hour) + ':' + p2(p.minute) };
const T0 = Date.UTC(1900, 0, 2), T1 = Date.UTC(2100, 11, 31);

/* ---------- posições ---------- */
let obs, R, bodies = [], sunAlt = 0, skyKey = '';
const refr = v => { // eleva o astro pela refração da atmosfera
  if (v[2] > .8 || v[2] < -.03) return v;
  const a = Math.asin(v[2]), b = a + A.Refraction('normal', a / rad) * rad, k = Math.cos(b) / Math.cos(a);
  return [v[0] * k, v[1] * k, Math.sin(b)];
};
const vec = (ra, de) => { const c = Math.cos(de * rad); return [c * Math.cos(ra * rad), c * Math.sin(ra * rad), Math.sin(de * rad)] };
const hor = v => refr([ // equatorial J2000 -> [norte, leste, zênite]
  R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2],
  -(R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2]),
  R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2]]);
const altaz = v => ({alt: Math.asin(clamp(v[2], -1, 1)) / rad, az: mod(Math.atan2(v[1], v[0]) / rad, 360)});
const fromAltaz = (alt, az) => { const c = Math.cos(alt * rad); return [c * Math.cos(az * rad), c * Math.sin(az * rad), Math.sin(alt * rad)] };

function compute() {
  const key = [S.t, S.lat, S.lon].join();
  if (key === skyKey) return;
  skyKey = key;
  obs = new A.Observer(S.lat, S.lon, 0);
  const time = A.MakeTime(new Date(S.t));
  R = A.Rotation_EQJ_HOR(time, obs).rot;
  for (const s of stars) s.h = hor(s.v);
  for (const c of cons) { c.h = hor(c.v); c.hl = c.lines.map(l => l.map(hor)) }
  for (const m of mw) m.h = hor(m.v);
  bodies = BODY.map(([id, name, col]) => {
    const e = A.Equator(id, time, obs, true, true), h = A.Horizon(time, obs, e.ra, e.dec, 'normal'), il = A.Illumination(id, time);
    return {id, name, col, h: fromAltaz(h.altitude, h.azimuth), mag: il.mag, frac: il.phase_fraction, dist: e.dist};
  });
  sunAlt = altaz(bodies[0].h).alt;
}

/* ---------- câmera (projeção estereográfica) ---------- */
const cv = $('cv'), g = cv.getContext('2d');
let W = 0, H = 0, F, X, U, sc;
function camera() {
  const a = S.A * rad, h = S.h * rad, ca = Math.cos(a), sa = Math.sin(a), ch = Math.cos(h), sh = Math.sin(h);
  F = [ch * ca, ch * sa, sh]; X = [-sa, ca, 0]; U = [-sh * ca, -sh * sa, ch];
  sc = (Math.min(W, H - 130) / 2 - 24) / 2 * S.z;
}
const cx = () => W / 2, cy = () => H / 2;
function proj(v) {
  const d = 1 + v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
  if (d < .04) return null;
  return [cx() + 2 * sc * (v[0] * X[0] + v[1] * X[1]) / d, cy() - 2 * sc * (v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) / d];
}
const on = (p, m = 20) => p && p[0] > -m && p[1] > -m && p[0] < W + m && p[1] < H + m;

/* ---------- desenho ---------- */
const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k)), rgb = c => `rgb(${c})`;
const SKY = [[-18, [4, 18, 26], [14, 52, 62]], [-6, [13, 48, 64], [150, 92, 84]], [2, [28, 82, 106], [140, 142, 130]], [12, [29, 88, 114], [82, 142, 158]]];
function skyColor() {
  if (sunAlt <= SKY[0][0]) return SKY[0].slice(1);
  for (let i = 1; i < SKY.length; i++) if (sunAlt < SKY[i][0]) {
    const k = (sunAlt - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
    return [mix(SKY[i - 1][1], SKY[i][1], k), mix(SKY[i - 1][2], SKY[i][2], k)];
  }
  return SKY[3].slice(1);
}
const BV = [[-.4, [165, 195, 255]], [0, [212, 226, 255]], [.4, [252, 250, 255]], [.8, [255, 238, 205]], [1.3, [255, 209, 160]], [2, [255, 172, 120]]];
function starColor(b) {
  b = clamp(b, -.4, 2);
  for (let i = 1; i < BV.length; i++) if (b <= BV[i][0]) return rgb(mix(BV[i - 1][1], BV[i][1], (b - BV[i - 1][0]) / (BV[i][0] - BV[i - 1][0])));
}
const puff = document.createElement('canvas'); puff.width = puff.height = 64;
{ const c = puff.getContext('2d'), q = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(190,222,220,1)'); q.addColorStop(.5, 'rgba(190,222,220,.42)'); q.addColorStop(1, 'rgba(190,222,220,0)');
  c.fillStyle = q; c.fillRect(0, 0, 64, 64) }

function path(pts) { // linha contínua, interrompida quando sai da projeção
  let pen = false;
  for (const v of pts) {
    const p = proj(v);
    if (!p || Math.abs(p[0]) > 9e3 || Math.abs(p[1]) > 9e3) { pen = false; continue }
    pen ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); pen = true;
  }
}
let boxes = [];
function label(txt, x, y, font, color, must, center) {
  g.font = font;
  const w = g.measureText(txt).width, l = center ? x - w / 2 : x, b = [l - 3, y - 9, l + w + 3, y + 9];
  if (!must && (b[0] < 0 || b[2] > W || boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]))) return;
  boxes.push(b); g.fillStyle = color; g.fillText(txt, l, y);
}
const radius = m => .62 * 1.31 ** (5 - m) * S.z ** .22;
const same = (k, i) => S.sel && S.sel.k === k && S.sel.i === i;
let ecl;

function draw() {
  if (!stars.length || !W || S.q?.on) return;
  compute(); camera(); boxes = [[0, 0, Math.min(W, 420), 62]];
  const [top, low] = skyColor(), h = Math.max(S.h, .5) * rad, hr = 2 / Math.sin(h) * sc, hy = cy() - 2 / Math.tan(h) * sc;
  const day = clamp((sunAlt + 10) / 14, 0, 1);
  const q = g.createRadialGradient(cx(), hy, Math.max(0, hr - sc * 1.15), cx(), hy, hr);
  q.addColorStop(0, rgb(top)); q.addColorStop(1, rgb(low));
  g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle';

  if (S.oMw && S.mag > 4) {
    const r = Math.max(6, sc * .085);
    for (const m of mw) if (m.h[2] > -.08) {
      const p = proj(m.h); if (!on(p, r)) continue;
      const k = 1 / Math.max(.5, (1 + m.h[0] * F[0] + m.h[1] * F[1] + m.h[2] * F[2]) / 2), rr = r * k;
      g.globalAlpha = (.035 + .04 * m.k) * (1 - day * .85) * (S.mag > 5 ? 1 : .4); g.drawImage(puff, p[0] - rr, p[1] - rr, rr * 2, rr * 2);
    }
    g.globalAlpha = 1;
  }
  if (S.oGrid) {
    g.strokeStyle = 'rgba(190,220,218,.2)'; g.lineWidth = 1; g.beginPath();
    for (const a of [30, 60]) path(Array.from({length: 121}, (_, i) => fromAltaz(a, i * 3)));
    for (let z = 0; z < 360; z += 45) path(Array.from({length: 31}, (_, i) => fromAltaz(i * 3, z)));
    g.stroke();
    for (const a of [30, 60]) { const p = proj(fromAltaz(a, S.A)); if (on(p)) label(a + '°', p[0] + 5, p[1] - 9, '13px Figtree,sans-serif', '#b9d2cf', true) }
  }
  if (S.oEcl) {
    ecl ||= Array.from({length: 181}, (_, i) => { const l = i * 2 * rad, e = 23.4393 * rad; return [Math.cos(l), Math.sin(l) * Math.cos(e), Math.sin(l) * Math.sin(e)] });
    g.strokeStyle = 'rgba(255,128,98,.75)'; g.lineWidth = 1.2; g.setLineDash([5, 5]); g.beginPath(); path(ecl.map(hor)); g.stroke(); g.setLineDash([]);
  }
  const selCon = S.sel && (S.sel.k === 'c' ? cons[S.sel.i].id : S.sel.k === 's' ? stars[S.sel.i].con : '');
  if (S.oLines || selCon) for (const pass of [0, 1]) {
    g.beginPath();
    for (const c of cons) if ((c.id === selCon) == pass && (pass || S.oLines)) c.hl.forEach(path);
    g.strokeStyle = pass ? '#ff8062' : 'rgba(126,190,190,.5)'; g.lineWidth = pass ? 1.6 : 1; g.stroke();
  }
  for (const s of stars) {
    if (s.mag > S.mag && !same('s', s.i)) break;
    s.p = null;
    if (s.h[2] < 0) continue;
    const p = proj(s.h); if (!on(p, 5)) continue;
    s.p = p;
    const r = radius(s.mag);
    g.globalAlpha = clamp(1.25 - s.mag * .13, .4, 1) * (1 - day * .35);
    g.fillStyle = s.col; g.beginPath(); g.arc(p[0], p[1], Math.max(r, .55), 0, 7); g.fill();
    if (s.mag < 1.6) { g.globalAlpha *= .16; g.beginPath(); g.arc(p[0], p[1], r * 2.6, 0, 7); g.fill() }
  }
  g.globalAlpha = 1;
  for (const b of [...bodies].reverse()) {
    b.p = null;
    if (b.h[2] < 0 || (b.mag > S.mag && !same('b', b.id) && S.z < 4)) continue;
    const p = proj(b.h); if (!on(p)) continue;
    b.p = p;
    if (b.id === 'Moon') moon(b); else {
      const r = b.r = b.id === 'Sun' ? Math.max(10, .0046 * sc) : Math.max(2.4, radius(b.mag) * 1.05);
      g.fillStyle = b.col; g.globalAlpha = .2; g.beginPath(); g.arc(p[0], p[1], r * 2, 0, 7); g.fill();
      g.globalAlpha = 1; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
    }
  }
  // chão: tudo fora do círculo do horizonte
  g.beginPath(); g.rect(-5, -5, W + 10, H + 10); g.arc(cx(), hy, hr, 0, 2 * Math.PI, true);
  g.fillStyle = rgb(mix([7, 26, 30], [20, 52, 54], day)); g.fill('evenodd');
  g.beginPath(); g.arc(cx(), hy, hr, 0, 2 * Math.PI); g.strokeStyle = 'rgba(200,225,220,.55)'; g.lineWidth = 1.2; g.stroke();
  for (let i = 0; i < 8; i++) {
    const p = proj(fromAltaz(0, i * 45)); if (!p) continue;
    const a = Math.atan2(p[1] - hy, p[0] - cx()), x = p[0] + Math.cos(a) * 13, y = p[1] + Math.sin(a) * 13;
    if (on([x, y], 0)) label(DIR[i], x, y, i % 2 ? '13px Figtree,sans-serif' : '600 17px Figtree,sans-serif', i % 2 ? '#a9c2c1' : '#ecf3ef', true, true);
  }
  if (S.sel) { // marca do astro escolhido
    const o = obj(S.sel), p = o.h[2] >= 0 && proj(o.h);
    if (on(p)) {
      if (S.sel.k !== 'c') { g.strokeStyle = '#ff8062'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], Math.max(12, (o.r || 0) + 6), 0, 7); g.stroke() }
      label(o.name, p[0] + (S.sel.k === 'c' ? 0 : 18), p[1], '600 15px Figtree,sans-serif', '#ffb09c', true, S.sel.k === 'c');
    }
  }
  if (S.oNames) {
    for (const b of bodies) if (b.p && !same('b', b.id)) label(b.name, b.p[0] + Math.max(8, b.r + 5), b.p[1], '600 14px Figtree,sans-serif', b.col);
    const lim = 1.3 + 1.5 * Math.log2(Math.max(1, S.z)) + (W > 700 ? .4 : 0);
    for (const s of stars) { if (s.mag > Math.min(lim, S.mag)) break; if (s.p && s.proper && !same('s', s.i)) label(s.name, s.p[0] + radius(s.mag) + 5, s.p[1], '13px Figtree,sans-serif', '#e3ece9') }
    if (S.oLines) for (const c of cons) if (c.h[2] > .05 && c.id !== selCon) { const p = proj(c.h); if (on(p)) label(c.name, p[0], p[1], `italic ${W > 700 || S.z > 1.5 ? 15 : 13}px Spectral,serif`, day > .5 ? '#d3ecea' : '#8fc4c2', false, true) }
  }
}
function moon(b) {
  const [x, y] = b.p, r = b.r = Math.max(8, .0046 * sc), s = bodies[0].h, q = b.h.map((c, i) => c + (s[i] - c) * .01), n = Math.hypot(...q), e = proj(q.map(c => c / n));
  g.save(); g.translate(x, y); g.fillStyle = '#48636a'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.rotate(e ? Math.atan2(e[1] - y, e[0] - x) : 0);
  g.fillStyle = b.col; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  g.ellipse(0, 0, Math.abs(1 - 2 * b.frac) * r, r, 0, Math.PI / 2, b.frac < .5 ? -Math.PI / 2 : 1.5 * Math.PI, b.frac < .5);
  g.fill(); g.restore();
}

/* ---------- objetos ---------- */
const obj = s => s.k === 's' ? stars[s.i] : s.k === 'c' ? cons[s.i] : bodies.find(b => b.id === s.i);
function handle(s) { // corpo que a biblioteca aceita nas buscas de nascer e pôr
  if (s.k === 'b') return s.i;
  const o = obj(s); A.DefineStar('Star1', mod(o.ra, 360) / 15, o.de, 1000); return 'Star1';
}
function riseSet(s) {
  const p = parts(S.t), t0 = new Date(toUTC(p.year, p.month, p.day, 0)), b = handle(s);
  const f = d => { try { const r = A.SearchRiseSet(b, obs, d, t0, 1.05); return r && r.date.getTime() } catch { return null } };
  const rise = f(1), set = f(-1);
  return {rise: rise ? hm(rise) : '–', set: set ? hm(set) : '–', always: !rise && !set && (obj(s).h[2] >= 0 ? 'Acima do horizonte o dia todo' : 'Não aparece neste local hoje')};
}
const pos = v => { const p = altaz(v); return p.alt < 0 ? 'Abaixo do horizonte' : `${num(p.alt)}° de altura, a ${DIRL[Math.round(p.az / 45) % 8]}` };

function card() {
  $('card').hidden = !S.sel; if (!S.sel) return;
  const o = obj(S.sel), k = S.sel.k, r = riseSet(S.sel), up = o.h[2] >= 0;
  $('cName').textContent = o.name;
  $('cSub').textContent = k === 'c' ? `Constelação (${o.la})` : k === 'b' ? (o.id === 'Sun' ? 'Estrela do Sistema Solar' : o.id === 'Moon' ? phase() : 'Planeta') : `Estrela${CON[o.con] ? ' em ' + CON[o.con] : ''}${o.proper && o.proper !== o.name ? ` (${o.proper})` : ''}`;
  const rows = [['Agora', pos(o.h)]];
  if (up) rows.push(['Azimute', num(altaz(o.h).az, 1) + '°']);
  if (r.always) rows.push(['Hoje', r.always]); else rows.push(['Nasce', r.rise], ['Se põe', r.set]);
  if (k !== 'c') rows.push(['Magnitude', num(o.mag, 1)]);
  $('cDl').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d] }));
  $('go').hidden = up || (k !== 'b' && Math.abs(S.lat - o.de) > 89);
}
function phase() {
  const a = A.MoonPhase(new Date(S.t)), f = Math.round(bodies[1].frac * 100);
  const n = a < 8 || a > 352 ? 'Lua nova' : a < 82 ? 'Lua crescente' : a < 98 ? 'Quarto crescente' : a < 172 ? 'Crescente gibosa' : a < 188 ? 'Lua cheia' : a < 262 ? 'Minguante gibosa' : a < 278 ? 'Quarto minguante' : 'Lua minguante';
  return `${n}, ${f}% iluminada`;
}
function table() {
  $('tb').replaceChildren(...bodies.map(b => {
    const r = riseSet({k: 'b', i: b.id}), p = altaz(b.h), tr = document.createElement('tr'), bt = document.createElement('button');
    bt.textContent = b.name; bt.onclick = () => pick({k: 'b', i: b.id}); tr.className = p.alt < 0 ? 'off' : '';
    const td = [bt, p.alt < 0 ? 'abaixo' : `${num(p.alt)}° ${dir(p.az)}`, r.rise, r.set].map(c => { const d = document.createElement('td'); d.append(c); return d });
    tr.append(...td); return tr;
  }));
  $('moon').textContent = phase() + '. Urano e Netuno pedem binóculo ou telescópio.';
}

/* ---------- atualização ---------- */
let slow = 0, raf = 0;
const paint = () => { raf ||= requestAnimationFrame(() => { raf = 0; draw(); const all = S.h > 85 && S.z < 1.05; $('vAll').setAttribute('aria-pressed', all); document.querySelectorAll('[data-az]').forEach(b => b.setAttribute('aria-pressed', !all && S.h < 60 && Math.abs(mod(S.A - b.dataset.az + 180, 360) - 180) < 8)) }) };
function details() { slow = 0; if (!stars.length) return; compute(); table(); card() }
function refresh() {
  S.t = clamp(S.t, T0, T1); compute(); clock(); paint(); window.onCeu?.();
  if (!slow) slow = setTimeout(details, playing ? 400 : 60);
}
function clock() {
  const p = parts(S.t);
  for (const [i, v] of [['date', `${p.year}-${p2(p.month)}-${p2(p.day)}`], ['time', p2(p.hour) + ':' + p2(p.minute)]]) if (document.activeElement !== $(i) || playing) $(i).value = v;
  $('slide').value = p.hour * 60 + p.minute; $('slide').setAttribute('aria-valuetext', p2(p.hour) + ':' + p2(p.minute));
  $('wPlace').textContent = S.place;
  $('wTime').textContent = (innerWidth < 560 ? fmtShort : fmtLong).format(S.t) + ' · ' + (sunAlt > -.8 ? 'dia' : sunAlt > -18 ? 'crepúsculo' : 'noite escura');
}
function place(name, lat, lon) {
  const p = parts(S.t); // mantém a hora do relógio ao trocar de fuso
  Object.assign(S, {place: name, lat, lon}); setZone();
  S.t = toUTC(p.year, p.month, p.day, p.hour * 60 + p.minute);
  fields(); save(); refresh();
}
function fields() { if (document.activeElement !== $('city')) $('city').value = S.place; $('lat').value = S.lat; $('lon').value = S.lon }

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let fly = 0;
function look(A1, h1, z1) {
  cancelAnimationFrame(fly);
  h1 = clamp(h1, 1, 90);
  const a = S.A, b = S.h, c = S.z, d = mod(A1 - a + 180, 360) - 180, t0 = performance.now(), T = calm.matches ? 0 : 500;
  const step = now => { const u = T ? clamp((now - t0) / T, 0, 1) : 1, k = u * u * (3 - 2 * u);
    S.A = mod(a + d * k, 360); S.h = b + (h1 - b) * k; S.z = c * (z1 / c) ** k; paint(); if (u < 1) fly = requestAnimationFrame(step) };
  step(performance.now());
}
const allSky = () => look(180, 90, 1);
function pick(s, move = true) {
  S.sel = s; card(); paint();
  if (!move || !s) return;
  const v = obj(s).h; if (v[2] < 0) return;
  const p = altaz(v); look(p.az, Math.max(p.alt, 12), Math.max(S.z, 2.2));
  if (innerWidth < 900) $('sky').scrollIntoView({block: 'start'});
}

/* ---------- controles ---------- */
function combo(input, find, choose) {
  const ul = document.createElement('ul'); ul.id = input.id + 'L'; ul.role = 'listbox'; ul.hidden = true; input.after(ul);
  for (const [k, v] of Object.entries({role: 'combobox', 'aria-controls': ul.id, 'aria-expanded': 'false', 'aria-autocomplete': 'list'})) input.setAttribute(k, v);
  let hits = [], cur = 0;
  const show = y => { ul.hidden = !y; input.setAttribute('aria-expanded', y) };
  const mark = () => { [...ul.children].forEach((l, i) => { if (hits.length) l.setAttribute('aria-selected', i === cur) }); const l = ul.children[cur]; if (l && hits.length) { input.setAttribute('aria-activedescendant', l.id); l.scrollIntoView({block: 'nearest'}) } };
  const take = i => { if (!hits[i]) return; show(false); input.blur(); choose(hits[i]) };
  input.addEventListener('input', () => {
    const q = plain(input.value.trim()); if (!q) return show(false);
    hits = find(q); cur = 0;
    ul.replaceChildren(...(hits.length ? hits : [{t: 'Nada encontrado', d: ''}]).map((o, i) => {
      const l = document.createElement('li'), s = document.createElement('small'); l.id = ul.id + i; l.role = 'option'; if (!hits.length) l.className = 'none';
      l.append(o.t, s); s.textContent = o.d; l.onpointerdown = e => e.preventDefault(); l.onclick = () => take(i); return l }));
    show(true); if (hits.length) mark();
  });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', () => show(false));
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') show(false);
    if (ul.hidden) return;
    if (e.key === 'Enter') { e.preventDefault(); take(cur) }
    if (/^Arrow(Up|Down)$/.test(e.key) && hits.length) { e.preventDefault(); cur = mod(cur + (e.key === 'ArrowDown' ? 1 : -1), hits.length); mark() }
  });
}
function search(list, q, n) { const x = [], a = [], b = []; for (const o of list) { const i = o.q.indexOf(q); if (i < 0) continue; const s = i === 0 || o.q[i - 1] === '|', e = o.q[i + q.length]; (s && (!e || e === '|') ? x : s ? a : b).push(o) } return x.concat(a, b).slice(0, n) }

combo($('city'), q => search(towns, q.split(',')[0].trim(), 8), o => place(o.t, o.lat, o.lon));
$('city').addEventListener('blur', () => { $('city').value = S.place });
combo($('find'), q => search(index, q, 8), o => { $('find').value = o.t; pick(o.s) });

const setLocal = () => {
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec($('date').value), h = /^(\d\d):(\d\d)/.exec($('time').value);
  if (!d || !h || d[1] < 1900 || d[1] > 2100) return;
  stop(); S.t = toUTC(+d[1], +d[2], +d[3], h[1] * 60 + +h[2]); refresh();
};
$('date').oninput = $('time').oninput = setLocal;
$('date').onblur = $('time').onblur = clock;
$('slide').oninput = () => { stop(); const p = parts(S.t); S.t = toUTC(p.year, p.month, p.day, +$('slide').value); refresh() };
const shift = n => { const p = parts(S.t); S.t = toUTC(p.year, p.month, p.day + n, p.hour * 60 + p.minute); refresh() };
$('dm').onclick = () => shift(-1); $('dp').onclick = () => shift(1);
$('now').onclick = () => { stop(); S.t = Date.now(); refresh() };
for (const i of ['lat', 'lon']) $(i).onchange = () => {
  const a = $('lat').valueAsNumber, o = $('lon').valueAsNumber;
  if (!(Math.abs(a) <= 90 && Math.abs(o) <= 180)) return fields();
  place(`${num(Math.abs(a), 2)}° ${a < 0 ? 'S' : 'N'}, ${num(Math.abs(o), 2)}° ${o < 0 ? 'O' : 'L'}`, a, o);
};
if (self === top && navigator.geolocation) {
  const b = $('gps'); b.hidden = false;
  b.onclick = () => { b.textContent = 'Localizando…'; navigator.geolocation.getCurrentPosition(
    p => { b.textContent = 'Usar minha localização'; place('Minha localização', +p.coords.latitude.toFixed(3), +p.coords.longitude.toFixed(3)) },
    () => { b.textContent = 'Localização não autorizada. Tentar de novo' }, {timeout: 15000}) };
}
let playing = 0, last = 0;
function stop() { cancelAnimationFrame(playing); playing = 0; $('play').setAttribute('aria-pressed', false); $('play').textContent = 'Animar' }
function tick(now) { S.t += Math.min(now - last, 100) * $('speed').value; last = now; if (S.t >= T1) stop(); else playing = requestAnimationFrame(tick); refresh() }
$('play').onclick = () => { if (playing) { stop(); return refresh() } last = performance.now(); playing = requestAnimationFrame(tick); $('play').setAttribute('aria-pressed', true); $('play').textContent = 'Pausar' };
for (const k of KEEP.filter(k => k[0] === 'o')) $(k).onchange = () => { S[k] = $(k).checked; save(); paint() };
$('mag').onchange = () => { S.mag = +$('mag').value; save(); paint() };
$('cX').onclick = () => pick(null);
$('go').onclick = () => { stop(); try { S.t = A.SearchHourAngle(handle(S.sel), obs, 0, new Date(S.t)).time.date.getTime() } catch { return } refresh(); pick(S.sel) };
$('vAll').onclick = allSky;
document.querySelectorAll('[data-az]').forEach(b => b.onclick = () => look(+b.dataset.az, 28, 1.9));
const zoom = k => { cancelAnimationFrame(fly); S.z = clamp(S.z * k, .9, 25); paint() };
$('zi').onclick = () => zoom(1.4); $('zo').onclick = () => zoom(1 / 1.4);

const pan = (dx, dy) => { cancelAnimationFrame(fly); camera(); S.A = mod(S.A - dx / sc / Math.max(Math.cos(S.h * rad), .4) / rad, 360); S.h = clamp(S.h + dy / sc / rad, 1, 90); paint() };
const ptr = new Map(); let moved = 0, pinch = 0;
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); if (!ptr.size) moved = 0; ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0 };
cv.onpointermove = e => {
  const o = ptr.get(e.pointerId); if (!o) return;
  const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) pan(dx, dy) }
  else { moved = 99; const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch); pinch = d }
};
cv.onpointercancel = e => { ptr.delete(e.pointerId); pinch = 0 };
cv.onpointerup = e => {
  if (!ptr.delete(e.pointerId)) return; pinch = 0; if (moved > 6 || ptr.size) return;
  const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d0 = 24;
  const test = (o, s, bonus) => { if (o.p) { const d = Math.hypot(o.p[0] - x, o.p[1] - y); if (d < 24 && d - bonus < d0) { d0 = d - bonus; best = s } } };
  bodies.forEach(o => test(o, {k: 'b', i: o.id}, 10));
  for (const s of stars) { if (s.mag > S.mag) break; test(s, {k: 's', i: s.i}, (6 - s.mag) * 1.6) }
  pick(best, false);
};
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016))) }, {passive: false});
cv.onkeydown = e => { const m = {ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40]}[e.key]; if (m) { e.preventDefault(); pan(...m) } else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(.8) };
const ro = new ResizeObserver(() => { const d = Math.min(devicePixelRatio || 1, 2.5); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw() });
ro.observe(cv); document.fonts?.ready.then(paint);

/* ---------- início ---------- */
const get = f => fetch(f + '.json').then(r => { if (!r.ok) throw Error(f); return r.json() });
async function start(hot) {
  let kept = false;
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && isFinite(o.lat) && isFinite(o.lon)) for (const k of KEEP) if (k in o) S[k] = o[k]; if (S.q?.on && isFinite(S.q.t) && S.q.t) { S.t = S.q.t; kept = true } } catch {}
  const back = hot && isFinite(hot.t);
  if (back) Object.assign(S, hot);
  setZone();
  for (const k of KEEP.filter(k => k[0] === 'o')) $(k).checked = S[k];
  $('mag').value = S.mag; fields();
  try {
    const [a, b, c] = await Promise.all([get('estrelas'), get('constelacoes'), get('via-lactea')]);
    cons = b.map(([id, la, ra, de, lines], i) => ({i, id, la, ra, de, name: CON[id] || la, v: vec(ra, de), lines: lines.map(l => l.map(p => vec(p[0], p[1])))}));
    mw = c.map(([ra, de, k]) => ({v: vec(ra, de), k}));
    stars = a.map(([ra, de, mag, bv, con, proper, des, hip], i) => ({i, ra, de, mag, con, proper, col: starColor(bv), v: vec(ra, de),
      name: STAR[proper] || proper || (des ? `${des} ${con}` : `HIP ${hip}`)}));
  } catch { $('load').textContent = 'Não foi possível carregar o catálogo de estrelas. Verifique a conexão e recarregue a página.'; return }
  index = [...BODY.map(([id, n]) => ({t: n, d: id === 'Sun' ? 'Sol' : id === 'Moon' ? 'Lua' : 'Planeta', q: plain(n), s: {k: 'b', i: id}})),
    ...cons.filter(c => c.la !== 'Serpens Cauda').map(c => ({t: c.name, d: 'Constelação', q: plain(c.name + '|' + c.la), s: {k: 'c', i: c.i}})),
    ...stars.filter(s => s.proper).map(s => ({t: s.name, d: 'Estrela em ' + (CON[s.con] || s.con), q: plain(s.name + '|' + s.proper), s: {k: 's', i: s.i}}))];
  skyKey = ''; compute();
  Ceu.restore?.();
  if (!back && !kept && sunAlt > -12) { const p = parts(S.t); S.t = toUTC(p.year, p.month, p.day, 21 * 60) } // de dia, abre na noite de hoje
  $('load').hidden = true; refresh();
  const land = new Intl.DisplayNames('pt-BR', {type: 'region'});
  get('cidades').then(l => { towns = l.map(([n, uf, cc, lat, lon]) => { const pt = TOWN[n + ',' + cc] || n; return {t: uf ? `${n}, ${uf}` : pt, d: land.of(cc), q: plain(pt === n ? n : pt + '|' + n), lat, lon} }) })
    .catch(() => { $('city').placeholder = 'Lista de cidades indisponível; use as coordenadas' });
}
// Ponte para o ateliê de quadros (quadro.js)
window.Ceu = {S, rad, fromAltaz, mix, save, paint, stop, ready: () => stars.length > 0, sun: () => sunAlt,
  data: () => { compute(); return {stars, cons, mw, bodies} },
  when: () => new Intl.DateTimeFormat('pt-BR', {timeZone: tz, day: 'numeric', month: 'long', year: 'numeric'}).format(S.t) + ', ' + hm(S.t).replace(':', 'h'),
  iso: () => { const p = parts(S.t); return `${p.year}-${p2(p.month)}-${p2(p.day)}` }};
const hot = window.claude?.hot;
hot?.snapshot?.(() => { const o = {}; for (const k in S) o[k] = S[k]; return o });
addEventListener('DOMContentLoaded', () => hot?.ready ? hot.ready(start) : start(hot?.data)); // depois de quadro.js
}
