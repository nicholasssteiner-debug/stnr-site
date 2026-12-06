// Utilidades comuns dos módulos fiscais (Emissor de RPS e Pró-labore):
// meses, porcentagem, valor por extenso, validação de conta e criação de lote atualizado.
import { state } from './state.js';
import { toCents } from './utils.js';
import { persistBatch } from './workspaces.js';
import { getAccount, getSubAccounts, isPostingAccount, requiredSubType, hasDirectEntries } from './accounts.js';
import { nextBatchId, nextDocNum } from './batchMeta.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const P = (v, d = 2) => ((v || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
export const addM = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
export const diffM = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
export const mLab = (ym) => `${MESES[+ym.slice(5) - 1]}/${ym.slice(0, 4)}`;
export const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };

// Base de 12 meses com a regra de início de atividade do Simples (Res. CGSN 140/2018, art. 22):
// 1º mês = valor do mês × 12; do 2º ao 12º = média dos meses anteriores × 12; depois, soma dos 12 anteriores.
// `byMonth` em centavos; devolve reais.
export const base12 = (A, byMonth, inicio) => {
    const n = diffM(inicio, A);
    if (n <= 0) return { v: (byMonth[A] || 0) * 12 / 100, modo: `${mLab(A)} × 12 (1º mês)`, meses: [A] };
    if (n < 12) {
        const ms = Array.from({ length: n }, (_, k) => addM(inicio, k));
        return { v: Math.round(ms.reduce((t, k) => t + (byMonth[k] || 0), 0) / n * 12) / 100, modo: `média de ${n} ${n === 1 ? 'mês' : 'meses'} × 12`, meses: ms };
    }
    const ms = Array.from({ length: 12 }, (_, k) => addM(A, k - 12));
    return { v: ms.reduce((t, k) => t + (byMonth[k] || 0), 0) / 100, modo: 'soma dos 12 meses anteriores', meses: ms };
};

// Prazo em dia fixo do mês seguinte; se cair em fim de semana, antecipa para a sexta (feriados não são considerados)
export const dueDay = (ym, day) => {
    const [y, m] = addM(ym, 1).split('-').map(Number);
    const d = new Date(y, m - 1, day);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const lastBusinessDay = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m, 0);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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

// ---------- Contas e lotes ----------
export const checkAccount = (code, label) => {
    const acc = getAccount(code);
    if (!acc) return `${label}: a conta ${code || '(vazia)'} não existe nesta atividade.`;
    if (getSubAccounts(code).length) return `${label}: a conta ${code} tem subcontas; informe a subconta na configuração.`;
    if (!acc.sub && !isPostingAccount(code)) return `${label}: a conta ${code} não recebe lançamento (use uma conta de 7 dígitos).`;
    if (!acc.sub && requiredSubType(code) && !hasDirectEntries(code)) return `${label}: a conta ${code} exige subconta; informe a subconta na configuração.`;
    return '';
};
export const ccOrFirst = (id) => (state.costCenters.some(c => c.id === id) ? id : state.costCenters[0]?.id || '');

// Cria um lote atualizado (docType MI, PG...) e grava na nuvem
export const addBatch = async (date, description, entries, docType = 'MI') => {
    const { id, seq } = nextBatchId();
    const batch = { id, date, description, entries, createdAt: Date.now(), docType, docNum: nextDocNum(docType, date), postedAt: Date.now() };
    state.batches.unshift(batch);
    state.nextBatchSeq = seq + 1;
    await persistBatch(batch);
    return batch;
};
