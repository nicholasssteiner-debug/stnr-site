// Emissor de RPS (Simples Nacional): calcula o ISS da nota, gera o recibo provisório em PDF
// (duas vias, espelho da NFS-e) e lança na atividade aberta, por competência:
//   D Clientes / C Receita de serviços            (valor do serviço)
//   D (-) Simples Nacional / C Simples a recolher  (DAS estimado desta nota)
// No PGDAS-D, o "Acerto do DAS" lança a diferença entre o provisionado e o apurado.
// RBT12 = receita bruta (grupo "Receita Operacional Bruta" da DRE) dos lotes atualizados.
import { state } from './state.js';
import { toCents, fromCents, formatCents, formatCentsPlain, parseCentsInput, applyMoneyMask, todayISO, formatDateBR, escapeHtml } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistState, persistBatch, removeBatch } from './workspaces.js';
import { getAccount, getSubAccounts, isPostingAccount, requiredSubType, hasDirectEntries, codeFromInput } from './accounts.js';
import { nextBatchId, nextDocNum, isPosted, isMonthClosed, closedMsg, hasAllocatedEntries, batchRef } from './batchMeta.js';
import { normalizeRps } from './rpsData.js';

// ---------- Tabelas do Simples (LC 123/2006, Anexos III e V) ----------
const LIM = [180000, 360000, 720000, 1800000, 3600000, 4800000];
const TAB = {
    III: { nom: [.06, .112, .135, .16, .21, .33], pd: [0, 9360, 17640, 35640, 125640, 648000], iss: [.335, .32, .325, .325, .335, 0] },
    V: { nom: [.155, .18, .195, .205, .23, .305], pd: [0, 4500, 9900, 17100, 62100, 540000], iss: [.14, .17, .19, .21, .235, 0] },
};
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const CONTA_LABELS = {
    clientes: 'Clientes (a receber)', receita: 'Receita de serviços', simplesDed: '(-) Simples Nacional (dedução)',
    simplesPass: 'Simples Nacional a recolher (passivo)', issRet: '(-) ISS retido pela contratante',
};

const R =() => { if (!state.rps) state.rps = normalizeRps(); return state.rps; };

// ---------- Utilidades ----------
const P = (v, d = 2) => ((v || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
const N = (reais) => formatCentsPlain(toCents(reais));
const $ = (id) => document.getElementById(id);
const addM = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
const diffM = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const mLab = (ym) => `${MESES[+ym.slice(5) - 1]}/${ym.slice(0, 4)}`;
const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };

// ---------- Valor por extenso ----------
const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const ate999 = (n) => { if (n === 100) return 'cem'; const c = Math.floor(n / 100), r = n % 100, p = []; if (c) p.push(C[c]); if (r < 20) { if (r) p.push(U[r]); } else p.push(D[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : '')); return p.join(' e '); };
const inteiro = (n) => {
    if (n === 0) return 'zero';
    const p = []; let r = n;
    for (const [v, s, pl] of [[1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil']]) {
        const q = Math.floor(r / v); if (q) { p.push(v === 1e3 && q === 1 ? 'mil' : ate999(q) + ' ' + (q === 1 ? s : pl)); r %= v; }
    }
    if (r) p.push(ate999(r));
    if (p.length > 1) { const last = n % 1000; return p.slice(0, -1).join(' ') + ((last <= 100 || last % 100 === 0) && last ? ' e ' : ' ') + p[p.length - 1]; }
    return p[0];
};
export const extenso = (reais) => {
    const t = toCents(reais), i = Math.floor(t / 100), c = t % 100; if (!t) return 'Zero reais.';
    let s = ''; if (i) s = inteiro(i) + (i % 1e6 === 0 ? ' de' : '') + (i === 1 ? ' real' : ' reais');
    if (c) s += (i ? ' e ' : '') + inteiro(c) + (c === 1 ? ' centavo' : ' centavos');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
};

// ---------- Receita, RBT12 e alíquotas ----------
const isRevenue = (code) => (state.dreConfig?.receitaBruta || []).some(c => code === c || code.startsWith(c + '.'));
const revByMonth = () => {
    const m = {};
    for (const b of state.batches) {
        if (!isPosted(b) || b.kind === 'closing' || !b.date) continue;
        const ym = b.date.slice(0, 7);
        for (const e of b.entries) if (isRevenue(e.accountCode)) m[ym] = (m[ym] || 0) + (e.type === 'C' ? 1 : -1) * toCents(e.value);
    }
    return m;   // centavos
};
const rbtFor = (A, rev) => {
    const ini = R().inicio, n = diffM(ini, A);
    if (n <= 0) return { rbt: fromCents(rev[A] || 0) * 12, modo: `receita de ${mLab(A)} × 12 (1º mês)`, meses: [A] };
    if (n < 12) {
        const ms = Array.from({ length: n }, (_, k) => addM(ini, k));
        return { rbt: Math.round(ms.reduce((t, k) => t + (rev[k] || 0), 0) / n * 12) / 100, modo: `média de ${n} ${n === 1 ? 'mês' : 'meses'} × 12`, meses: ms };
    }
    const ms = Array.from({ length: 12 }, (_, k) => addM(A, k - 12));
    return { rbt: fromCents(ms.reduce((t, k) => t + (rev[k] || 0), 0)), modo: 'soma dos 12 meses anteriores', meses: ms };
};
const simples = (rbt, fol) => {
    const r = fol > 0 && rbt === 0 ? .28 : fol === 0 ? .01 : fol / rbt, ax = r >= .28 ? 'III' : 'V';
    let i = LIM.findIndex(l => rbt <= l); if (i < 0) i = 5;
    const t = TAB[ax], ef = rbt > 0 ? (rbt * t.nom[i] - t.pd[i]) / rbt : t.nom[i];
    let raw = ef * t.iss[i]; if (ax === 'III' && i === 4 && raw > .05) raw = .05;
    return { r, ax, i, ef, share: t.iss[i], raw, iss: Math.min(.05, Math.max(.02, raw)) };
};
// b = valor do serviço (reais); date = AAAA-MM-DD
export const calcRps = (b, date, ret) => {
    const M = /^\d{4}-\d{2}/.test(date || '') ? date.slice(0, 7) : todayISO().slice(0, 7);
    const fol = (R().pl || 0) * 12, rev = revByMonth();
    // Retenção: alíquota do ISS da faixa do mês anterior (LC 123, art. 21, §4º); 2% no mês de início
    let ret0;
    if (M <= R().inicio) ret0 = { al: .02, first: true, why: `${mLab(M)} é o mês de início: ISS retido a 2%.` };
    else {
        const A = addM(M, -1), q = rbtFor(A, rev), s = simples(q.rbt, fol);
        ret0 = { al: s.iss, first: false, q, s, why: `ISS retido a ${P(s.iss)}: Anexo ${s.ax}, faixa ${s.i + 1}, RBT12 de ${formatCents(toCents(q.rbt))} em ${mLab(A)}.` };
    }
    // DAS do próprio mês, já contando esta nota
    const revM = { ...rev, [M]: (rev[M] || 0) + toCents(b) };
    const q = rbtFor(M, revM), s = simples(q.rbt, fol);
    const bc = toCents(b);
    let al, issC, dasC;
    if (ret) { al = ret0.al; issC = Math.round(bc * al); dasC = Math.round(bc * s.ef * (1 - s.share)); }
    else { al = s.raw; issC = Math.round(bc * al); dasC = Math.round(bc * s.ef); }
    return { M, b, bc, ret, al, issC, dasC, liqC: bc - (ret ? issC : 0), tribC: ret ? dasC + issC : dasC, ret0, q, s };
};

// ---------- Recibo: lista de operações em mm (prévia SVG e PDF) ----------
const cv = document.createElement('canvas').getContext('2d');
const mw = (t, s, b) => { cv.font = `${b ? 'bold ' : ''}100px Arial, Helvetica, sans-serif`; return cv.measureText(t).width / 100 * s * .3528; };
const slip = (d, Y) => {
    const o = [], c = d.c, src = c.ret ? c.ret0 : { first: false, q: c.q, s: c.s }, pr = R().prest;
    const T = (x, y, s, txt, a = {}) => { txt = String(txt ?? ''); if (a.max) { const w = mw(txt, s, a.b); if (w > a.max) s = s * a.max / w; } o.push({ k: 't', x, y: Y + y, s, txt, b: !!a.b, al: a.a || 'l', c: a.c || '#000' }); return mw(txt, s, a.b); };
    const L = (x1, y1, x2, y2) => o.push({ k: 'l', x1, y1: Y + y1, x2, y2: Y + y2 });
    const B = (x, y, w, h, f) => o.push({ k: 'r', x, y: Y + y, w, h, f });
    const V = (y, lab, val, sig) => { T(118, y, 6.8, lab); if (sig) T(166, y, 6.8, sig); T(197, y, 6.8, val, { a: 'r' }); };
    const I = (y, lab, val) => { T(13, y, 6.3, lab); T(110, y, 6.3, val, { a: 'r' }); };
    const strip = (y, txt) => { B(11, y, 101, 4.2, '#e3e3e3'); L(11, y, 112, y); L(11, y + 4.2, 112, y + 4.2); T(61.5, y + 3.2, 7.5, txt, { a: 'c' }); };
    const NEG = (cents) => `(${formatCentsPlain(cents)})`, F = (cents) => formatCentsPlain(cents);
    T(85, 9, 12.5, 'RECIBO PROVISÓRIO DE SERVIÇOS - RPS', { b: 1, a: 'c', max: 146 });
    B(160, 2, 39, 14); L(160, 7, 199, 7); T(179.5, 5.9, 8, 'Nº DO RPS', { a: 'c' }); T(179.5, 14, 15, d.num, { b: 1, a: 'c', c: '#e00000', max: 36 });
    B(11, 18, 188, 4.5, '#ececec'); B(11, 18, 188, 12); L(11, 22.5, 199, 22.5); L(158, 18, 158, 30);
    T(84.5, 21.4, 7.5, 'NOME OU RAZÃO SOCIAL DO TOMADOR', { b: 1, a: 'c' }); T(178.5, 21.4, 7, 'CNPJ / CPF DO TOMADOR', { b: 1, a: 'c' });
    T(13, 27.6, 8.5, d.tom, { b: 1, max: 143 }); T(178.5, 27.4, 8, d.cnpj, { b: 1, a: 'c', max: 38 });
    const w1 = T(11, 34.2, 7.5, 'RECEBI DA EMPRESA ACIMA IDENTIFICADA, PELA PRESTAÇÃO DOS SERVIÇOS DE');
    T(12.5 + w1, 34.2, 7.5, d.serv, { b: 1, max: 186 - w1 });
    B(62, 36, 137, 4.6, '#e3e3e3'); const w3 = T(11, 39.4, 7.5, 'A IMPORTÂNCIA DE'); T(13 + w3, 39.4, 8, F(c.liqC), { b: 1, max: 46 - w3 }); T(64, 39.4, 8, extenso(fromCents(c.liqC)), { b: 1, max: 133 });
    const w2 = T(11, 44.6, 7.5, 'NO DIA'); T(12.5 + w2, 44.6, 8, formatDateBR(d.date), { b: 1 });
    T(11, 49.6, 7.5, 'CONFORME DISCRIMINATIVO ABAIXO:');
    B(11, 52, 101, 68);
    I(55.4, '** SIMPLES NACIONAL **', ''); I(58.2, 'Anexo / Faixa :', src.first ? 'Início de atividade' : `${src.s.ax} / ${src.s.i + 1}ª`); I(61, 'Fator R :', src.first ? '-' : P(src.s.r));
    I(63.8, 'RBT12 :', src.first ? '-' : N(src.q.rbt)); I(66.6, 'Alíquota efetiva DAS :', src.first ? '-' : P(src.s.ef, 4)); L(13, 67.8, 110, 67.8);
    I(70.6, '** ISS **', ''); I(73.4, 'Base de Cálculo :', F(c.bc)); I(76.2, '% ISS na repartição :', src.first ? '-' : P(src.s.share, 1));
    I(79, 'Alíquota ISS :', P(c.al)); I(81.8, 'Valor do ISS :', F(c.issC)); I(84.6, 'ISS retido pelo tomador :', c.ret ? 'Sim' : 'Não');
    I(87.4, 'Recolhimento do ISS :', c.ret ? 'Tomador (LC 123/06, art. 21, §4º)' : 'Prestador, no DAS');
    strip(89, 'PRESTADOR DO SERVIÇO');
    T(13, 96.6, 7.5, 'CNPJ: ' + pr.cnpj, { max: 47 }); T(62, 96.6, 7.5, 'Insc. Municipal: ' + pr.im, { max: 48 }); T(13, 100.6, 7.5, 'Razão social: ' + pr.nome, { max: 97 });
    strip(102, 'ENDEREÇO');
    T(13, 110, 7.2, pr.end, { max: 97 }); T(13, 114, 7.2, `Bairro: ${pr.bairro} - CEP: ${pr.cep}`, { max: 97 }); T(13, 118, 7.2, pr.mun, { max: 97 });
    B(116, 52, 83, 41); B(143, 50.4, 29, 3.4, '#fff'); T(157.5, 53, 7.5, 'ESPECIFICAÇÃO', { a: 'c' });
    V(56.6, 'PROVENTOS', ''); V(59.4, 'Valor dos Serviços', F(c.bc), 'P+');
    V(63.6, 'DESCONTOS', ''); V(66.4, 'ISSQN Retido', NEG(c.ret ? c.issC : 0), 'D-'); V(69.2, 'INSS / IRRF', NEG(0), 'D-'); V(72, 'PIS / Cofins / CSLL', NEG(0), 'D-');
    L(118, 73.4, 197, 73.4); V(76.4, 'VALOR LÍQUIDO', F(c.liqC));
    V(80.6, 'INFORMAÇÕES ADICIONAIS', ''); V(83.4, 'Tributos aprox. (Lei 12.741/12)', F(c.tribC), 'O+'); V(86.2, c.ret ? 'ISS a recolher pelo tomador' : 'ISS incluído no DAS', F(c.issC), 'O+');
    L(116, 88.6, 199, 88.6); T(118, 91.8, 7.5, 'Observação: ' + d.obs, { max: 79 });
    B(116, 97, 83, 23); B(147, 95.4, 21, 3.4, '#fff'); T(157.5, 98, 7.5, 'ASSINATURA', { a: 'c' });
    L(118, 110, 197, 110); B(144, 108.6, 27, 2.8, '#fff'); T(157.5, 110.9, 7, 'PRESTADOR', { a: 'c' });
    T(157.5, 116, 9, pr.nome, { b: 1, a: 'c', max: 79 });
    T(11, 123.4, 5.5, 'DOCUMENTO EMITIDO POR ME OU EPP OPTANTE PELO SIMPLES NACIONAL. NÃO GERA DIREITO A CRÉDITO FISCAL DE IPI. Não sujeito à retenção de IRRF, PIS, Cofins e CSLL.', { max: 188 });
    return o;
};
const toSvg = (ops) => {
    const A = { l: 'start', c: 'middle', r: 'end' };
    return ops.map(p => p.k === 't' ? `<text x="${p.x}" y="${p.y}" font-size="${(p.s * .3528).toFixed(3)}" text-anchor="${A[p.al]}" fill="${p.c}"${p.b ? ' font-weight="700"' : ''}>${escapeHtml(p.txt)}</text>`
        : p.k === 'l' ? `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="#000" stroke-width=".22"/>`
        : `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" ${p.f ? `fill="${p.f}"` : 'fill="none" stroke="#000" stroke-width=".25"'}/>`).join('');
};
const toPdf = (ops, doc) => {
    const A = { l: 'left', c: 'center', r: 'right' };
    for (const p of ops) {
        if (p.k === 't') { doc.setFont('helvetica', p.b ? 'bold' : 'normal'); doc.setFontSize(p.s); doc.setTextColor(p.c); doc.text(p.txt, p.x, p.y, { align: A[p.al] }); }
        else if (p.k === 'l') { doc.setLineWidth(.22); doc.setDrawColor('#000000'); doc.line(p.x1, p.y1, p.x2, p.y2); }
        else if (p.f) { doc.setFillColor(p.f === '#fff' ? '#ffffff' : p.f); doc.rect(p.x, p.y, p.w, p.h, 'F'); }
        else { doc.setLineWidth(.25); doc.setDrawColor('#000000'); doc.rect(p.x, p.y, p.w, p.h, 'S'); }
    }
};
const savePdf = (d) => {
    if (!window.jspdf) { showToast('O gerador de PDF não carregou. Recarregue a página.', 'error'); return false; }
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    toPdf(slip(d, 8), doc);
    doc.setLineDashPattern([1.2, 1], 0); doc.setLineWidth(.2); doc.line(11, 142, 199, 142); doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor('#666666'); doc.text('corte aqui', 199, 141, { align: 'right' });
    toPdf(slip(d, 148), doc);
    const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, '').slice(0, 40).trim();
    doc.save(`RPS ${safe(d.num || 's-n')} - ${safe(d.tom || 'contratante')} - ${formatDateBR(d.date).replace(/\//g, '-')}.pdf`);
    return true;
};

// ---------- Lançamentos ----------
const ccId = () => (state.costCenters.some(c => c.id === R().cc) ? R().cc : state.costCenters[0]?.id || '');
const entriesFor = (c) => {
    const k = R().contas, cc = ccId(), e = [];
    e.push({ accountCode: k.clientes, ccId: cc, type: 'D', value: fromCents(c.liqC) });
    if (c.ret && c.issC) e.push({ accountCode: k.issRet, ccId: cc, type: 'D', value: fromCents(c.issC) });
    e.push({ accountCode: k.receita, ccId: cc, type: 'C', value: fromCents(c.bc) });
    if (c.dasC) {
        e.push({ accountCode: k.simplesDed, ccId: cc, type: 'D', value: fromCents(c.dasC), memo: 'Provisão do DAS (estimado)' });
        e.push({ accountCode: k.simplesPass, ccId: cc, type: 'C', value: fromCents(c.dasC), memo: 'Provisão do DAS (estimado)' });
    }
    return e;
};
const checkAccount = (code, label) => {
    const acc = getAccount(code);
    if (!acc) return `${label}: a conta ${code || '(vazia)'} não existe nesta atividade.`;
    if (getSubAccounts(code).length) return `${label}: a conta ${code} tem subcontas; informe a subconta em Configuração.`;
    if (!acc.sub && !isPostingAccount(code)) return `${label}: a conta ${code} não recebe lançamento (use uma conta de 7 dígitos).`;
    if (!acc.sub && requiredSubType(code) && !hasDirectEntries(code)) return `${label}: a conta ${code} exige subconta; informe a subconta em Configuração.`;
    return '';
};
const addBatch = async (date, description, entries) => {
    const { id, seq } = nextBatchId();
    const batch = { id, date, description, entries, createdAt: Date.now(), docType: 'MI', docNum: nextDocNum('MI', date), postedAt: Date.now() };
    state.batches.unshift(batch);
    state.nextBatchSeq = seq + 1;
    await persistBatch(batch);
    return batch;
};

// ---------- Tela ----------
const form = () => ({
    num: $('rps-num').value.trim(), date: $('rps-date').value, tom: $('rps-tom').value.trim(), cnpj: $('rps-cnpj').value.trim(),
    serv: $('rps-serv').value.trim(), obs: $('rps-obs').value.trim(), ret: $('rps-ret').checked, bc: parseCentsInput($('rps-val').value),
});
let cur = null, bound = false;

const render = () => {
    const f = form(), c = calcRps(fromCents(f.bc), f.date, f.ret);
    cur = { ...f, c };
    $('rps-paga').textContent = formatCents(c.liqC);
    $('rps-flow').innerHTML = [
        ['Valor do serviço', formatCents(c.bc), ''],
        [c.ret ? 'ISS retido (a contratante recolhe)' : 'ISS (a Hanseat paga no DAS)', (c.ret ? '− ' : '') + formatCents(c.issC), 'text-danger'],
        ['DAS a provisionar', formatCents(c.dasC), 'text-accent'],
    ].map(([k, v, cls]) => `<div class="card p-3"><div class="text-xs muted">${k}</div><div class="text-lg font-bold ${cls}">${v}</div></div>`).join('');
    $('rps-why').textContent = `${c.ret ? c.ret0.why + ' ' : ''}DAS de ${mLab(c.M)}: Anexo ${c.s.ax}, faixa ${c.s.i + 1}, alíquota efetiva ${P(c.s.ef)}, RBT12 de ${formatCents(toCents(c.q.rbt))} (${c.q.modo}). O valor final sai no PGDAS-D.`;
    $('rps-prev').innerHTML = toSvg(slip(cur, 0));
    // Partidas que serão lançadas
    const ents = c.bc ? entriesFor(c) : [];
    const name = (code) => escapeHtml(getAccount(code)?.name || 'conta inexistente');
    $('rps-lanc').innerHTML = ents.length ? ents.map(e => `<tr><td class="font-mono">${escapeHtml(e.accountCode)}</td><td>${name(e.accountCode)}</td><td class="text-right">${e.type === 'D' ? formatCents(toCents(e.value)) : ''}</td><td class="text-right">${e.type === 'C' ? formatCents(toCents(e.value)) : ''}</td></tr>`).join('')
        : '<tr><td colspan="4" class="empty">Informe o valor do serviço.</td></tr>';
    const errs = Object.keys(CONTA_LABELS).filter(k => k !== 'issRet' || c.ret).map(k => checkAccount(R().contas[k], CONTA_LABELS[k])).filter(Boolean);
    if (!ccId()) errs.push('Cadastre um centro de custo em Configurações.');
    if (f.date && isMonthClosed(f.date)) errs.push(closedMsg(f.date));
    const warn = [...errs];
    if (!R().prest.im) warn.push('Inscrição municipal da Hanseat em branco (Configuração do emissor): a NFS-e de Maringá exige esse dado.');
    $('rps-warn').innerHTML = warn.map(w => `<p class="text-sm text-danger mt-1">${escapeHtml(w)}</p>`).join('');
    $('rps-emitir').disabled = !c.bc || !f.tom || !f.date || errs.length > 0;
    $('rps-pdf').disabled = !c.bc;
    renderFat(c);
};

const renderFat = (c) => {
    const rev = revByMonth(); rev[c.M] = (rev[c.M] || 0) + c.bc;
    const ini = R().inicio, start = diffM(ini, c.M) > 12 ? addM(c.M, -12) : ini, rows = [];
    for (let k = start; diffM(k, c.M) >= 0; k = addM(k, 1)) rows.push(k);
    const used = new Set(c.q.meses);
    $('rps-fat').innerHTML = rows.map(k => `<tr><td>${mLab(k)}${k === c.M ? ' <span class="muted">(com este RPS)</span>' : ''}</td><td class="text-right">${formatCents(rev[k] || 0)}${used.has(k) ? ' ✓' : ''}</td></tr>`).join('')
        + `<tr class="row-synth"><td>RBT12 do DAS de ${mLab(c.M)}</td><td class="text-right">${formatCents(toCents(c.q.rbt))}</td></tr>`;
};

const renderEmitidos = () => {
    const list = R().emitidos;
    $('rps-dl-tom').innerHTML = [...new Set(list.map(e => e.tom).filter(Boolean))].map(t => `<option value="${escapeHtml(t)}"></option>`).join('');
    $('rps-emitidos').innerHTML = list.length ? list.map((e, i) => {
        const b = state.batches.find(x => x.id === e.batchId);
        return `<tr><td class="font-mono">${escapeHtml(e.num)}</td><td>${formatDateBR(e.date)}</td><td>${escapeHtml(e.tom)}</td>
            <td class="text-right">${formatCents(toCents(e.b))}</td><td class="text-right">${formatCents(toCents(e.iss))}${e.ret ? ' <span class="badge badge-orange">retido</span>' : ''}</td>
            <td class="text-right">${formatCents(toCents(e.das))}</td><td>${b ? escapeHtml(batchRef(b)) : '<span class="muted">lote excluído</span>'}</td>
            <td class="text-right whitespace-nowrap"><button class="icon-btn" title="Baixar o PDF de novo" data-rps-pdf="${i}"><i data-lucide="download" class="w-4 h-4"></i></button>
            <button class="icon-btn danger" title="Excluir o RPS e o lote" data-rps-del="${i}"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td></tr>`;
    }).join('') : '<tr><td colspan="8" class="empty">Nenhum RPS emitido nesta atividade.</td></tr>';
};

// Acerto do DAS: provisionado no mês x apurado no PGDAS-D
const provisionado = (ym) => R().emitidos.filter(e => (e.date || '').startsWith(ym) && state.batches.some(b => b.id === e.batchId)).reduce((t, e) => t + toCents(e.das), 0);
const renderAcerto = () => {
    const sel = $('rps-aj-mes'), months = [...new Set(R().emitidos.map(e => (e.date || '').slice(0, 7)).filter(Boolean))].sort().reverse();
    const prev = sel.value;
    sel.innerHTML = months.length ? months.map(m => `<option value="${m}">${mLab(m)}</option>`).join('') : '<option value="">sem RPS emitidos</option>';
    if (months.includes(prev)) sel.value = prev;
    const ym = sel.value, aj = ym ? R().ajustes[ym] : null, prov = ym ? provisionado(ym) : 0, apur = parseCentsInput($('rps-aj-val').value);
    $('rps-aj-prov').textContent = formatCents(prov);
    const dif = apur - prov;
    $('rps-aj-dif').textContent = apur ? `${dif > 0 ? '+' : ''}${formatCents(dif)}` : '--';
    $('rps-aj-dif').className = `text-lg font-bold ${dif > 0 ? 'text-danger' : dif < 0 ? 'text-ok' : ''}`;
    $('rps-aj-status').innerHTML = aj ? `Acerto já lançado: apurado ${formatCents(toCents(aj.apurado))}${aj.batchId ? ` (lote ${escapeHtml(batchRef(state.batches.find(b => b.id === aj.batchId)) || 'excluído')})` : ' (sem diferença)'}. <button class="btn btn-ghost btn-sm ml-2" id="rps-aj-undo">Desfazer acerto</button>` : '';
    $('rps-aj-btn').disabled = !ym || !apur || !!aj;
};

const renderConfig = () => {
    const r = R();
    $('rps-cfg-contas').innerHTML = Object.keys(CONTA_LABELS).map(k => `<div><label class="lbl">${CONTA_LABELS[k]}</label><input class="input" list="dl-contas" data-rps-conta="${k}" value="${escapeHtml(r.contas[k])}"></div>`).join('');
    $('rps-cfg-cc').innerHTML = state.costCenters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} - ${escapeHtml(c.name)}</option>`).join('');
    $('rps-cfg-cc').value = ccId();
    for (const k of Object.keys(r.prest)) { const el = $(`rps-p-${k}`); if (el) el.value = r.prest[k]; }
    $('rps-cfg-inicio').value = r.inicio;
    $('rps-cfg-pl').value = r.pl ? formatCentsPlain(toCents(r.pl)) : '';
};

const resetForm = () => {
    $('rps-num').value = String(R().seq); $('rps-date').value = todayISO();
    for (const id of ['rps-val', 'rps-tom', 'rps-cnpj', 'rps-serv', 'rps-obs']) $(id).value = '';
    $('rps-ret').checked = false;
};

const emitir = async () => {
    const d = cur; if (!d || !d.c.bc) return;
    if (R().emitidos.some(e => e.num === d.num)) { showToast(`Já existe o RPS nº ${d.num}. Use outro número.`, 'error'); return; }
    if (isMonthClosed(d.date)) { showToast(closedMsg(d.date), 'error'); return; }
    const batch = await addBatch(d.date, `RPS nº ${d.num} - ${d.tom}${d.serv ? ' - ' + d.serv : ''}`, entriesFor(d.c));
    const r = R();
    r.emitidos.unshift({ num: d.num, date: d.date, tom: d.tom, cnpj: d.cnpj, serv: d.serv, obs: d.obs, b: fromCents(d.c.bc), al: d.c.al, iss: fromCents(d.c.issC), ret: d.c.ret, liq: fromCents(d.c.liqC), das: fromCents(d.c.dasC), batchId: batch.id });
    r.emitidos.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (parseInt(b.num) || 0) - (parseInt(a.num) || 0));
    const n = parseInt(d.num); if (n && n >= r.seq) r.seq = n + 1;
    persistState();
    savePdf(d);
    showToast(`RPS nº ${d.num} emitido e lançado no lote ${batchRef(batch)}.`);
    resetForm(); renderEmitidos(); renderAcerto(); render();
};

const excluir = (i) => {
    const e = R().emitidos[i]; if (!e) return;
    const b = state.batches.find(x => x.id === e.batchId);
    if (b && isMonthClosed(b.date)) { showToast(closedMsg(b.date), 'error'); return; }
    if (b && hasAllocatedEntries(b)) { showToast('O lote do RPS tem partidas alocadas: desaloque na tela Alocação antes.', 'error'); return; }
    showConfirm(`Excluir o RPS nº ${e.num}${b ? ` e o lote ${batchRef(b)}` : ''}? A receita e a provisão do DAS saem da contabilidade.`, async () => {
        if (b) { state.batches.splice(state.batches.indexOf(b), 1); await removeBatch(b.id); }
        R().emitidos.splice(i, 1); persistState();
        showToast(`RPS nº ${e.num} excluído.`);
        renderEmitidos(); renderAcerto(); render();
    });
};

const reemitirPdf = (i) => {
    const e = R().emitidos[i]; if (!e) return;
    const c = calcRps(e.b, e.date, e.ret);
    // Mantém os valores gravados na emissão (o RBT12 pode ter mudado depois)
    Object.assign(c, { al: e.al, issC: toCents(e.iss), dasC: toCents(e.das), liqC: toCents(e.liq), tribC: toCents(e.ret ? e.das + e.iss : e.das) });
    savePdf({ num: e.num, date: e.date, tom: e.tom, cnpj: e.cnpj, serv: e.serv, obs: e.obs || '', c });
};

const lancarAcerto = async () => {
    const ym = $('rps-aj-mes').value, apur = parseCentsInput($('rps-aj-val').value);
    if (!ym || !apur) return;
    const date = lastDay(ym);
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }
    const prov = provisionado(ym), dif = apur - prov, k = R().contas, cc = ccId();
    let batch = null;
    if (dif) {
        const v = fromCents(Math.abs(dif)), memo = `Acerto do DAS ${mLab(ym)}: apurado ${formatCents(apur)}, provisionado ${formatCents(prov)}`;
        batch = await addBatch(date, `Acerto do DAS de ${mLab(ym)} (PGDAS-D)`, dif > 0
            ? [{ accountCode: k.simplesDed, ccId: cc, type: 'D', value: v, memo }, { accountCode: k.simplesPass, ccId: cc, type: 'C', value: v, memo }]
            : [{ accountCode: k.simplesPass, ccId: cc, type: 'D', value: v, memo }, { accountCode: k.simplesDed, ccId: cc, type: 'C', value: v, memo }]);
    }
    R().ajustes[ym] = { apurado: fromCents(apur), provisionado: fromCents(prov), batchId: batch?.id || '' };
    persistState();
    showToast(dif ? `Acerto de ${formatCents(Math.abs(dif))} lançado no lote ${batchRef(batch)}.` : 'DAS conferido: sem diferença para lançar.');
    $('rps-aj-val').value = ''; renderAcerto();
};

const desfazerAcerto = () => {
    const ym = $('rps-aj-mes').value, aj = R().ajustes[ym]; if (!aj) return;
    const b = state.batches.find(x => x.id === aj.batchId);
    if (b && isMonthClosed(b.date)) { showToast(closedMsg(b.date), 'error'); return; }
    showConfirm(`Desfazer o acerto do DAS de ${mLab(ym)}${b ? ` (exclui o lote ${batchRef(b)})` : ''}?`, async () => {
        if (b) { state.batches.splice(state.batches.indexOf(b), 1); await removeBatch(b.id); }
        delete R().ajustes[ym]; persistState(); renderAcerto();
    });
};

const bind = () => {
    if (bound) return; bound = true;
    const view = $('view-rps');
    view.addEventListener('input', (ev) => {
        const t = ev.target;
        if (t.id === 'rps-val' || t.id === 'rps-aj-val' || t.id === 'rps-cfg-pl') applyMoneyMask(t);
        if (t.id === 'rps-aj-val') { renderAcerto(); return; }
        if (t.dataset.rpsConta) { R().contas[t.dataset.rpsConta] = codeFromInput(t.value); persistState(); }
        else if (t.id?.startsWith('rps-p-')) { R().prest[t.id.slice(6)] = t.value.trim(); persistState(); }
        else if (t.id === 'rps-cfg-pl') { R().pl = fromCents(parseCentsInput(t.value)); persistState(); }
        else if (t.id === 'rps-cfg-inicio' && /^\d{4}-\d{2}$/.test(t.value)) { R().inicio = t.value; persistState(); }
        render();
    });
    view.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t.id === 'rps-cfg-cc') { R().cc = t.value; persistState(); }
        if (t.id === 'rps-aj-mes') { renderAcerto(); return; }
        render();
    });
    view.addEventListener('click', (ev) => {
        const t = ev.target.closest('button'); if (!t) return;
        if (t.id === 'rps-emitir') emitir();
        else if (t.id === 'rps-pdf' && cur) savePdf(cur);
        else if (t.id === 'rps-novo') { resetForm(); render(); }
        else if (t.id === 'rps-aj-btn') lancarAcerto();
        else if (t.id === 'rps-aj-undo') desfazerAcerto();
        else if (t.dataset.rpsDel) excluir(+t.dataset.rpsDel);
        else if (t.dataset.rpsPdf) reemitirPdf(+t.dataset.rpsPdf);
    });
};

export const initRps = () => {
    bind();
    if (!$('rps-date').value) resetForm();
    if (R().emitidos.some(e => e.num === $('rps-num').value.trim())) $('rps-num').value = String(R().seq);
    renderConfig(); renderEmitidos(); renderAcerto(); render();
    refreshIcons();
};
