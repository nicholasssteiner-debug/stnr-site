// Cálculos do Relatório Final (sem tela nem PDF). Tudo em centavos inteiros.
//
// Convenções:
//  - os lançamentos atualizados são somados uma vez por (mês, departamento, conta) e tudo sai dessa base;
//  - saldos incluem os lotes de encerramento; receitas, despesas e resultado do período os ignoram;
//  - "líquido" (net) = débito − crédito nas contas patrimoniais e crédito − débito nas de resultado.
import { state, DRE_GROUPS } from './state.js';
import { toCents, compareCodes } from './utils.js';
import { sortedAccounts, isReducing } from './accounts.js';
import { postedBatches } from './batchMeta.js';

const MINOR = new Set(['a', 'à', 'às', 'ao', 'aos', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'com', 'para', 'por', 'sem', 'sobre', 's/', 'c/', 'p/']);
// "CONTAS A RECEBER" -> "Contas a Receber" (o plano religioso traz os grupos em maiúsculas)
export const titleCase = (name) => {
    const s = String(name || '').trim();
    if (s === 'CAIXA E EQUIVALENTES DE') return 'Caixa e Equivalentes de Caixa';   // nome cortado no AASI
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().split(' ').map((w, i) => (i && MINOR.has(w)) ? w : w.replace(/\p{L}/u, c => c.toUpperCase())).join(' ');
};

export const addMonths = (ym, n) => {
    const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
    return `${String(Math.floor(t / 12)).padStart(4, '0')}-${String(t % 12 + 1).padStart(2, '0')}`;
};

const lvl3 = (code) => code.split('.').slice(0, 3).join('.');
const under = (code, prefix) => code === prefix || code.startsWith(prefix + '.');
const sumOf = (list) => list.reduce((s, v) => s + v, 0);

// Contas com papel próprio em cada plano
const PROFILES = {
    religioso: { cash: ['1.1.1'], invest: ['1.1.2'], recv: ['1.1.3'], stock: ['1.1.4'], rlp: ['1.2.1'], reserve: ['2.3.2'], depr: ['4.1.2.3'] },
    padrao: { cash: ['1.1.01'], invest: [], recv: ['1.1.02'], stock: ['1.1.03'], rlp: ['1.2.01'], reserve: [], depr: ['4.2.02.021', '4.2.02.022'] },
};

// ---------- Linhas da demonstração do resultado ----------
// Cada conta de resultado cai em exatamente uma linha; os totais são somas de linhas.
// nat = sentido em que a linha é exibida: +1 receita, −1 despesa/dedução.
export const buildResultLines = () => {
    const religious = state.chartId === 'religioso';
    const byCode = new Map(state.accounts.map(a => [a.code, a]));
    const groupByCode = new Map();
    for (const g of DRE_GROUPS) for (const c of state.dreConfig[g.id] || []) groupByCode.set(c, g);
    const dreGroup = (code) => {
        for (let c = code; c; c = c.includes('.') ? c.slice(0, c.lastIndexOf('.')) : '') if (groupByCode.has(c)) return groupByCode.get(c);
        return null;
    };
    const place = (acc) => {
        const c = acc.code, l3 = lvl3(c);
        if (religious) {
            if (under(c, '3.1.8.1')) return { id: '3.1.8.1', sec: 'rec' };
            if (under(c, '3.1.9')) return { id: '3.1.9', sec: 'subv' };
            if (under(c, '3.1')) return { id: l3, sec: 'rec', label: l3 === '3.1.8' ? 'Outras Receitas Recorrentes' : '' };
            if (under(c, '4.1')) return { id: l3, sec: 'desp' };
            if (under(c, '3.2')) return { id: '3.2', sec: 'nop' };
            if (under(c, '4.2')) return { id: '4.2', sec: 'nop' };
            return { id: 'controle', sec: 'nop', label: 'Contas de Controle e Outras', nat: 1 };
        }
        const g = dreGroup(c);
        if (!g) return { id: `nc|${l3}`, sec: 'nc', acc: l3 };
        return { id: `${g.id}|${l3}`, sec: g.id, acc: l3, nat: g.nature === 'D' ? -1 : 0 };
    };
    const lines = new Map(), lineOf = new Map();
    // Sintéticas não têm linha própria (salvo se tiverem lançamento direto, em atividades antigas)
    const parents = new Set(state.accounts.filter(a => !a.sub).map(a => a.code.slice(0, a.code.lastIndexOf('.'))));
    const used = new Set(postedBatches().flatMap(b => b.entries.map(e => e.accountCode)));
    for (const acc of sortedAccounts()) {
        if (acc.type !== 'Receita' && acc.type !== 'Despesa') continue;
        if (parents.has(acc.code) && !used.has(acc.code)) continue;
        const p = place(acc);
        lineOf.set(acc.code, p.id);
        if (lines.has(p.id)) continue;
        const head = byCode.get(p.acc || p.id) || byCode.get(lvl3(acc.code)) || acc;
        const reducing = isReducing(head);
        // No plano religioso as deduções aparecem positivas com "(-)" no nome e abatem o total, como no AASI
        const nat = p.nat || ((acc.type === 'Receita') !== (reducing && acc.type === 'Receita') ? 1 : -1);
        lines.set(p.id, { id: p.id, code: p.id === 'controle' ? '' : (p.acc || p.id), label: p.label || titleCase(head.name), sec: p.sec, nat });
    }
    const list = [...lines.values()].sort((a, b) => compareCodes(a.code || '9', b.code || '9'));
    const of = (...secs) => list.filter(l => secs.includes(l.sec));
    const ids = (...secs) => of(...secs).map(l => l.id);
    const L = (sec) => of(sec).map(l => ({ k: 'L', id: l.id, code: l.code, label: l.label, ids: [l.id], sgn: l.nat }));
    const T = (label, secs, k = 'T', sgn = 1) => ({ k, label, ids: ids(...secs), sgn });

    let rows, op, base = null;
    if (religious) {
        op = { rec: ids('rec'), desp: ids('desp') };
        rows = [
            { k: 'S', label: 'OPERACIONAL' },
            T('RECEITAS', ['rec'], 'H'), ...L('rec'),
            T('DESPESAS', ['desp'], 'H', -1), ...L('desp'),
            T('RESULTADO OPERACIONAL S/ SUBVENÇÕES', ['rec', 'desp']),
            ...L('subv'),
            T('RESULTADO OPERACIONAL C/ SUBVENÇÕES', ['rec', 'desp', 'subv']),
            { k: 'S', label: 'NÃO OPERACIONAL' }, ...L('nop'),
            T('RESULTADO NÃO OPERACIONAL', ['nop']),
            T('RESULTADO DO EXERCÍCIO', ['rec', 'desp', 'subv', 'nop']),
        ];
        base = ids('rec').filter(id => /^3\.1\.[1-5]$/.test(id));   // candidatas a receita principal (100%)
    } else {
        op = { rec: ids('receitaBruta', 'deducoes'), desp: ids('custos', 'despesasOperacionais') };
        const upto = (n) => ['receitaBruta', 'deducoes', 'custos', 'despesasOperacionais', 'resultadoFinanceiro', 'outrasReceitasDespesas', 'impostosResultado', 'nc'].slice(0, n);
        rows = [
            T('RECEITA OPERACIONAL BRUTA', ['receitaBruta'], 'H'), ...L('receitaBruta'),
            T('(-) DEDUÇÕES DA RECEITA BRUTA', ['deducoes'], 'H', -1), ...L('deducoes'),
            T('RECEITA OPERACIONAL LÍQUIDA', upto(2)),
            T('(-) CUSTOS DAS VENDAS E SERVIÇOS', ['custos'], 'H', -1), ...L('custos'),
            T('RESULTADO BRUTO', upto(3)),
            T('(-) DESPESAS OPERACIONAIS', ['despesasOperacionais'], 'H', -1), ...L('despesasOperacionais'),
            T('RESULTADO OPERACIONAL', upto(4)),
            T('RESULTADO FINANCEIRO', ['resultadoFinanceiro'], 'H'), ...L('resultadoFinanceiro'),
            T('OUTRAS RECEITAS E DESPESAS', ['outrasReceitasDespesas'], 'H'), ...L('outrasReceitasDespesas'),
            T('RESULTADO ANTES DO IRPJ E DA CSLL', upto(6)),
            T('(-) IRPJ E CSLL', ['impostosResultado'], 'H', -1), ...L('impostosResultado'),
            // só aparece se houver conta de resultado fora da estrutura da DRE: sem ela o resultado não bateria com o Balanço
            ...(ids('nc').length ? [{ ...T('CONTAS FORA DA ESTRUTURA DA DRE', ['nc'], 'H'), optional: true }, ...L('nc').map(r => ({ ...r, optional: true }))] : []),
            T('RESULTADO DO EXERCÍCIO', upto(8)),
        ];
    }
    // Despesas dentro de um grupo misto (financeiro, outras, não operacional): identificadas com "(-)"
    const mixed = new Set(ids('nop', 'resultadoFinanceiro', 'outrasReceitasDespesas', 'nc'));
    for (const r of rows) if (r.k === 'L' && r.sgn < 0 && mixed.has(r.id) && !r.label.startsWith('(-)')) r.label = `(-) ${r.label}`;
    return { rows, lineOf, op, base, religious };
};

// ---------- Base mensal ----------
const buildCube = () => {
    const known = new Map(state.accounts.map(a => [a.code, a]));
    const cube = new Map();   // ym -> Map(`cc\tcode` -> { d, c, kd, kc })  (k* = parte de lotes de encerramento)
    let first = '';
    for (const b of postedBatches()) {
        const ym = String(b.date || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(ym)) continue;
        if (!cube.has(ym)) cube.set(ym, new Map());
        const m = cube.get(ym);
        for (const e of b.entries) {
            const acc = known.get(e.accountCode);
            if (!acc) continue;
            const key = `${e.ccId}\t${e.accountCode}`;
            let v = m.get(key);
            if (!v) m.set(key, v = { cc: e.ccId, acc, d: 0, c: 0, kd: 0, kc: 0 });
            const cents = toCents(e.value);
            if (e.type === 'D') v.d += cents; else v.c += cents;
            if (b.kind === 'closing') { if (e.type === 'D') v.kd += cents; else v.kc += cents; }
            else if (acc.type === 'Despesa' && (!first || ym < first)) first = ym;   // 1º mês com despesa
        }
    }
    return { cube, first };
};

export const pctOf = (v, base) => base ? v / base * 100 : 0;
export const pctVar = (cur, prev) => prev ? (cur - prev) / Math.abs(prev) * 100 : 0;

// Calcula todos os números do relatório para o mês `ym` ('AAAA-MM').
export const computeFinalReport = (ym, cfg) => {
    const year = ym.slice(0, 4), jan = `${year}-01`, mm = Number(ym.slice(5, 7));
    const prevDec = addMonths(jan, -1), prevJan = addMonths(jan, -12), prev2Dec = addMonths(jan, -13);
    const samePrev = addMonths(ym, -12);
    const prof = PROFILES[state.chartId] || PROFILES.padrao;
    const inAny = (code, list) => list.some(p => under(code, p));
    const accounts = sortedAccounts();
    const byCode = new Map(accounts.map(a => [a.code, a]));
    const { cube, first } = buildCube();
    const cells = (from, to) => [...cube].filter(([k]) => (!from || k >= from) && k <= to).flatMap(([, m]) => [...m.values()]);

    const blockOf = (acc) => {
        const l2 = acc.code.split('.').slice(0, 2).join('.');
        if (acc.type === 'Ativo') return l2 === '1.1' ? 'AC' : 'ANC';
        if (acc.type === 'Passivo') return l2 === '2.1' ? 'PC' : (l2 === '2.3' ? 'PL' : 'PNC');
        return 'RES';
    };
    const isRlp = (code) => inAny(code, prof.rlp);

    // ---------- Posição patrimonial até o mês ----------
    const posCache = new Map();
    const position = (until, cc = null) => {
        const key = `${until}|${cc}`;
        if (posCache.has(key)) return posCache.get(key);
        const p = { AC: 0, ANC: 0, PC: 0, PNC: 0, PLc: 0, res: 0, cash: 0, recv: 0, stock: 0, rlp: 0, perm: 0, reserve: 0, l3: new Map(), acc: new Map() };
        for (const v of cells('', until)) {
            if (cc !== null && v.cc !== cc) continue;
            const { acc } = v, b = blockOf(acc), code = acc.code;
            if (b === 'RES') { p.res += v.c - v.d; continue; }
            const net = acc.type === 'Ativo' ? v.d - v.c : v.c - v.d;
            if (b === 'PL') p.PLc += net; else p[b] += net;
            if (b === 'AC') {
                if (inAny(code, prof.cash) || inAny(code, prof.invest)) p.cash += net;
                else if (inAny(code, prof.recv)) p.recv += net;
                else if (inAny(code, prof.stock)) p.stock += net;
            }
            if (b === 'ANC') { if (isRlp(code)) p.rlp += net; else p.perm += net; }
            if (inAny(code, prof.reserve)) p.reserve += net;
            p.l3.set(lvl3(code), (p.l3.get(lvl3(code)) || 0) + net);
            p.acc.set(code, (p.acc.get(code) || 0) + net);
        }
        p.PL = p.PLc + p.res;                 // PL com o resultado ainda não encerrado
        p.ativo = p.AC + p.ANC;
        p.passivo = p.PC + p.PNC + p.PL;
        p.co = p.AC - p.PC - p.reserve;       // capital operativo disponível
        posCache.set(key, p);
        return p;
    };

    // ---------- Resultado por linha ----------
    const struct = buildResultLines();
    const netCache = new Map();
    const resultNet = (from, to) => {          // Map(linha -> crédito − débito), sem encerramento
        const key = `${from}|${to}`;
        if (!netCache.has(key)) {
            const m = new Map();
            for (const v of cells(from, to)) {
                const id = struct.lineOf.get(v.acc.code);
                if (id) m.set(id, (m.get(id) || 0) + (v.c - v.kc) - (v.d - v.kd));
            }
            netCache.set(key, m);
        }
        return netCache.get(key);
    };
    const pick = (net, ids) => sumOf(ids.map(id => net.get(id) || 0));
    const resultTotal = (from, to) => sumOf([...resultNet(from, to).values()]);

    const cur = resultNet(jan, ym), prev = resultNet(prevJan, samePrev), month = resultNet(ym, ym);
    // Receita principal (100% da análise vertical): receita líquida no plano padrão; no religioso, o maior grupo de receita do ano
    const rpIds = struct.base
        ? [struct.base.reduce((best, id) => (cur.get(id) || 0) > (cur.get(best) || 0) ? id : best, struct.base.find(id => id === '3.1.4') || struct.base[0])].filter(Boolean)
        : struct.op.rec;
    const rp = (net) => pick(net, rpIds);

    const show = (row, values) => row.k !== 'L' && !row.optional ? true : (cfg.zeros && !row.optional) || values.some(Boolean);
    const dre = struct.rows.map(r => {
        if (r.k === 'S') return r;
        const a = r.sgn * pick(cur, r.ids), b = r.sgn * pick(prev, r.ids);
        return { ...r, cur: a, prev: b, avCur: pctOf(a, rp(cur)), avPrev: pctOf(b, rp(prev)), ah: pctVar(a, b) };
    }).filter(r => r.k === 'S' || show(r, [r.cur, r.prev]));

    // ---------- Movimento do ativo permanente (investimentos, imobilizado, intangível) ----------
    const classes = state.assetClasses || [];
    const accumOwners = new Map();
    for (const c of classes) if (c.accum) accumOwners.set(c.accum, [...(accumOwners.get(c.accum) || []), c.code]);
    // Conta de depreciação usada por uma só classe soma na linha do bem; compartilhada fica em linha própria
    const ownerOf = (code) => { const o = accumOwners.get(code); return o?.length === 1 && byCode.has(o[0]) ? o[0] : code; };
    const mainAcc = (acc) => acc.sub ? (byCode.get(acc.parent) || acc) : acc;
    const isAccum = (acc) => accumOwners.has(acc.code) || isReducing(acc);
    const permMov = (from, to) => {
        const rows = new Map(), start = addMonths(from, -1);
        const row = (code) => { if (!rows.has(code)) rows.set(code, { code, cost0: 0, dep0: 0, acq: 0, low: 0, dep: 0 }); return rows.get(code); };
        for (const [k, m] of cube) {
            if (k > to) continue;
            for (const v of m.values()) {
                if (blockOf(v.acc) !== 'ANC' || isRlp(v.acc.code)) continue;
                const main = mainAcc(v.acc), accum = isAccum(main);
                const r = row(accum ? ownerOf(main.code) : main.code);
                if (k <= start) r[accum ? 'dep0' : 'cost0'] += v.d - v.c;
                else if (accum) { r.dep -= v.c; r.low += v.d; } else { r.acq += v.d; r.low -= v.c; }
            }
        }
        for (const r of rows.values()) r.end = r.cost0 + r.dep0 + r.acq + r.low + r.dep;
        return rows;
    };
    const permSum = (rows) => [...rows].reduce((t, r) => { for (const k of ['cost0', 'dep0', 'acq', 'low', 'dep', 'end']) t[k] += r[k]; return t; }, { cost0: 0, dep0: 0, acq: 0, low: 0, dep: 0, end: 0 });
    const permCur = permMov(jan, ym), permPrev = permMov(prevJan, prevDec), permMonth = permMov(ym, ym);
    const investOf = (rows) => { const t = permSum(rows.values()); return -(t.acq + t.low); };
    const permanente = accounts.filter(a => a.code.split('.').length === 3 && blockOf(a) === 'ANC' && !isRlp(a.code)).map(g => {
        const seen = accounts.filter(a => !a.sub && under(a.code, g.code) && a.code !== g.code
            && (permCur.has(a.code) || (cfg.zeros && classes.some(c => c.code === a.code))));
        const rows = seen.map(a => ({ label: a.name, ...(permCur.get(a.code) || { code: a.code, ...permSum([]) }) }));
        return { label: titleCase(g.name).toUpperCase(), total: permSum([...permCur.values()].filter(r => under(r.code, g.code))), rows };
    });

    // ---------- Orçamento (valor anual por linha, em 12 parcelas iguais) ----------
    const budgetYear = cfg.budget?.[year] || {};
    const hasBudget = Object.values(budgetYear).some(Boolean);
    const lineRows = struct.rows.filter(r => r.k === 'L');
    const budgetNet = (months) => new Map(lineRows.map(r => [r.id, r.sgn * Math.round(toCents(budgetYear[r.id]) * months / 12)]));
    const budgetTable = (net, bud, invest) => {
        const mk = (label, real, orc, effect) => ({ real, orc, dif: effect, difPct: orc ? effect / Math.abs(orc) * 100 : 0, rp: pctOf(real, rp(net)), label });
        const rows = struct.rows.map(r => {
            if (r.k === 'S') return r;
            const a = pick(net, r.ids), b = pick(bud, r.ids);
            return { ...r, ...mk(r.label, r.sgn * a, r.sgn * b, a - b) };   // variação positiva = favorável ao resultado
        }).filter(r => r.k === 'S' || show(r, [r.real, r.orc]));
        const res = sumOf([...net.values()]), resB = sumOf([...bud.values()]);
        rows.push({ k: 'L', code: '', ...mk('(-) Investimentos / Imobilizações *', invest, 0, invest) });
        rows.push({ k: 'T', ...mk('ATUALIZAÇÃO/(REDUÇÃO) CAPITAL OPERATIVO', res + invest, resB, res + invest - resB) });
        return rows;
    };

    // ---------- Balanço ----------
    const P1 = position(ym), P0 = position(prevDec), P00 = position(prev2Dec);
    const groups = (block) => accounts.filter(a => a.code.split('.').length === 3 && blockOf(a) === block);
    const balRow = (k, code, label, a, b) => ({ k, code, label, cur: a, prev: b, avCur: pctOf(a, P1.ativo), avPrev: pctOf(b, P0.ativo), ah: pctVar(a, b) });
    const balBlock = (title, key, block) => [
        balRow('H', '', title, P1[key], P0[key]),
        ...groups(block).filter(a => a.role !== 'result').map(a => balRow('L', a.code, titleCase(a.name), P1.l3.get(a.code) || 0, P0.l3.get(a.code) || 0))
            .filter(r => show(r, [r.cur, r.prev])),
    ];
    // Resultado do ano ainda não encerrado, separado do que sobrou de exercícios anteriores sem encerramento
    const closedIn = (from, to) => cells(from, to).some(v => v.kd || v.kc);
    const openResult = (p, before, from, to) => (before.res && !closedIn(from, to)) ? { old: before.res, now: p.res - before.res } : { old: 0, now: p.res };
    const r1 = openResult(P1, P0, jan, ym), r0 = openResult(P0, P00, prevJan, prevDec);

    // Mutação do PL no ano: saldo inicial, outras movimentações por conta e resultado do exercício
    const plYear = (from, to) => {
        const p0 = position(addMonths(from, -1)), p1 = position(to), result = resultTotal(from, to);
        return { start: p0.PL, end: p1.PL, result, other: p1.PL - p0.PL - result };
    };
    const y1 = plYear(jan, ym), y0 = plYear(prevJan, prevDec);

    const balanco = [
        { k: 'S', label: 'ATIVO' },
        ...balBlock('ATIVO CIRCULANTE', 'AC', 'AC'),
        ...balBlock('ATIVO NÃO CIRCULANTE', 'ANC', 'ANC'),
        balRow('T', '', 'TOTAL DO ATIVO', P1.ativo, P0.ativo),
        { k: 'S', label: 'PASSIVO' },
        ...balBlock('PASSIVO CIRCULANTE', 'PC', 'PC'),
        ...balBlock('PASSIVO NÃO CIRCULANTE', 'PNC', 'PNC'),
        balRow('H', '', 'PATRIMÔNIO LÍQUIDO', P1.PL, P0.PL),
        ...(struct.religious ? [
            balRow('L', '2.3', 'Saldo Inicial 01/01', y1.start, y0.start),
            balRow('L', '', 'Ajustes e Outras Mutações do Patrimônio', y1.other, y0.other),
            balRow('L', '', 'Variação Patrimonial (Resultado do Exercício)', y1.result, y0.result),
        ] : [
            ...balBlock('', 'PL', 'PL').slice(1),
            ...(r1.old || r0.old ? [balRow('L', '', 'Resultados Anteriores a Encerrar', r1.old, r0.old)] : []),
            balRow('L', '', 'Resultado do Exercício', r1.now, r0.now),
        ]),
        balRow('T', '', 'TOTAL DO PASSIVO E PATR. LÍQUIDO', P1.passivo, P0.passivo),
    ];

    // ---------- Mutações financeiras (origens e aplicações de caixa) ----------
    const isCash = (code) => inAny(code, prof.cash) || inAny(code, prof.invest);
    const flowOf = (from, to) => {
        const a = position(addMonths(from, -1)), b = position(to), pl = plYear(from, to);
        const d = (code) => (b.l3.get(code) || 0) - (a.l3.get(code) || 0);
        return { start: a.cash, end: b.cash, pl, d };
    };
    const f1 = flowOf(jan, ym), f0 = flowOf(prevJan, prevDec);
    const assetGroups = [...groups('AC'), ...groups('ANC')].filter(a => !isCash(a.code));
    const liabGroups = [...groups('PC'), ...groups('PNC')];
    const two = (k, label, a, b, extra = {}) => ({ k, label, cur: a, prev: b, ...extra });
    const keep = (rows) => rows.filter(r => show(r, [r.cur, r.prev]));
    const part = (list, fn) => keep(list.map(g => two('L', titleCase(g.name), fn(f1.d(g.code)), fn(f0.d(g.code)), { ind: 2 })));
    const down = (v) => Math.max(0, -v), up = (v) => Math.max(0, v);
    const tot = (rows, key) => sumOf(rows.map(r => r[key]));
    const gA = part(assetGroups, down), gP = part(liabGroups, up), iA = part(assetGroups, up), iP = part(liabGroups, down);
    const other1 = tot(gA, 'cur') + tot(gP, 'cur'), other0 = tot(gA, 'prev') + tot(gP, 'prev');
    const byPl1 = f1.pl.result + f1.pl.other, byPl0 = f0.pl.result + f0.pl.other;
    const inv1 = tot(iA, 'cur') + tot(iP, 'cur'), inv0 = tot(iA, 'prev') + tot(iP, 'prev');
    const mutFin = [
        two('T', 'SALDO ANTERIOR', f1.start, f0.start),
        two('G', 'RECURSOS GERADOS', byPl1 + other1, byPl0 + other0),
        two('H', 'Pelo Patrimônio', byPl1, byPl0),
        two('L', 'Resultado do Exercício', f1.pl.result, f0.pl.result, { ind: 2 }),
        ...keep([two('L', 'Ajustes e Outras Mutações do Patrimônio', f1.pl.other, f0.pl.other, { ind: 2 })]),
        two('H', 'Pelas Demais Contas', other1, other0),
        ...(gA.length ? [{ k: 'B', label: 'Diminuição de:' }, ...gA] : []),
        ...(gP.length ? [{ k: 'B', label: 'Aumento de:' }, ...gP] : []),
        two('G', 'RECURSOS INVESTIDOS', inv1, inv0),
        ...(iA.length ? [{ k: 'B', label: 'Aumento de:' }, ...iA] : []),
        ...(iP.length ? [{ k: 'B', label: 'Diminuição de:' }, ...iP] : []),
        two('T', 'SALDO ATUAL', f1.end, f0.end),
        two('T', 'DIFERENÇA RECURSOS GERADOS - RECURSOS INVESTIDOS', byPl1 + other1 - inv1, byPl0 + other0 - inv0),
    ];

    // ---------- Despesas essenciais (12 meses), capital operativo e liquidez ----------
    const deprCodes = [...prof.depr, ...new Set(classes.map(c => c.expense).filter(Boolean))];
    const essCache = new Map();
    const essential = (until) => {
        if (essCache.has(until)) return essCache.get(until);
        let from = addMonths(until, -11), oper = 0, depr = 0, subEnv = 0, subRec = 0;
        const opIds = new Set(struct.op.desp);
        for (const v of cells(from, until)) {
            const code = v.acc.code, id = struct.lineOf.get(code);
            if (!id) continue;
            const val = (v.d - v.kd) - (v.c - v.kc);
            if (struct.religious && under(code, '4.1.9')) subEnv += val;
            else if (struct.religious && under(code, '3.1.9')) subRec -= val;
            else if (opIds.has(id)) { if (inAny(code, deprCodes)) depr += val; else oper += val; }
        }
        // Menos de 12 meses de escrituração: projeta a média dos meses existentes para 12
        const have = first && first <= until ? Math.min(12, (Number(until.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(until.slice(5)) - Number(first.slice(5)) + 1) : 0;
        const k = have ? 12 / have : 1;
        const r = { oper: Math.round(oper * k), depr: Math.round(depr * k), sub: Math.round(Math.max(0, subEnv - subRec) * k), months: have };
        r.total = r.oper + r.depr + r.sub;
        essCache.set(until, r);
        return r;
    };
    const liquidity = (until, pct) => {
        const p = position(until), e = essential(until);
        const min = Math.round(e.total * pct / 100), cashEss = e.oper + e.sub, ald = p.cash - p.PC - p.reserve, min90 = Math.round(cashEss / 4);
        return {
            p, e, pct, min, over: p.co - min, months: e.total ? p.co / (e.total / 12) : 0, pctCo: pctOf(p.co, min),
            ald, min90, over90: ald - min90, days: cashEss ? ald / (cashEss / 360) : 0, pct90: pctOf(ald, min90),
        };
    };
    const liq1 = liquidity(ym, cfg.pctCur), liq0 = liquidity(prevDec, cfg.pctPrev);
    const composition = [
        { label: 'Disponível (menos o passivo circulante)', cur: pctOf(P1.cash - P1.PC - P1.reserve, P1.co), prev: pctOf(P0.cash - P0.PC - P0.reserve, P0.co) },
        ...groups('AC').filter(a => !isCash(a.code)).map(a => ({ label: titleCase(a.name), cur: pctOf(P1.l3.get(a.code) || 0, P1.co), prev: pctOf(P0.l3.get(a.code) || 0, P0.co) }))
            .filter(r => cfg.zeros || r.cur || r.prev),
    ];

    // ---------- Mutações no circulante e evolução do capital operativo ----------
    const varRows = (list) => keep(list.map(g => two('L', `Variação ${titleCase(g.name)}`, f1.d(g.code), f0.d(g.code), { ind: 1 })));
    const evo = (from, to, perm) => {
        const a = position(addMonths(from, -1)), b = position(to), pl = plYear(from, to), t = permSum(perm.values());
        return { start: a.co, rlp: a.rlp - b.rlp, perm: -(t.acq + t.low), depr: -t.dep, pnc: b.PNC - a.PNC, reserve: a.reserve - b.reserve, other: pl.other, result: pl.result, end: b.co };
    };
    const e1 = evo(jan, ym, permCur), e0 = evo(prevJan, prevDec, permPrev);
    const e2 = (label, key) => two('L', label, e1[key], e0[key], { ind: 1 });
    const capName = struct.religious ? 'CAPITAL OPERATIVO' : 'CAPITAL DE GIRO';
    const mutCirc = [
        { k: 'S', label: 'CAPITAL LÍQUIDO CIRCULANTE' },
        two('H', 'ATIVO CIRCULANTE', P1.AC, P0.AC),
        two('L', 'Saldo Inicial 01/01', P0.AC, P00.AC, { ind: 1 }), ...varRows(groups('AC')),
        two('T', 'Variação Ativo Circulante', P1.AC - P0.AC, P0.AC - P00.AC, { ind: 1 }),
        two('H', 'PASSIVO CIRCULANTE', P1.PC, P0.PC),
        two('L', 'Saldo Inicial 01/01', P0.PC, P00.PC, { ind: 1 }), ...varRows(groups('PC')),
        two('T', 'Variação Passivo Circulante', P1.PC - P0.PC, P0.PC - P00.PC, { ind: 1 }),
        two('T', 'CAPITAL LÍQUIDO CIRCULANTE', P1.AC - P1.PC, P0.AC - P0.PC),
        two('T', 'VARIAÇÃO DO CAPITAL LÍQUIDO CIRCULANTE', (P1.AC - P1.PC) - (P0.AC - P0.PC), (P0.AC - P0.PC) - (P00.AC - P00.PC)),
        { k: 'S', label: `EVOLUÇÃO DO ${capName}` },
        e2('Saldo Inicial 01/01', 'start'), e2('Variação Realizável a Longo Prazo', 'rlp'), e2('Variação Imobilizado/Intangível - Aquisição/Baixas', 'perm'),
        e2('Depreciação do Exercício', 'depr'), e2('Variação Exigível a Longo Prazo', 'pnc'),
        ...(prof.reserve.length ? [e2('Variação Verbas Disponíveis', 'reserve')] : []),
        e2('Ajustes e Outras Mutações do Patrimônio', 'other'), e2('Resultado do Exercício', 'result'),
        two('T', `${capName} ATUAL`, e1.end, e0.end),
        two('L', `Mínimo recomendado (${cfg.pctCur}% / ${cfg.pctPrev}% das despesas essenciais)`, liq1.min, liq0.min, { ind: 1 }),
        two('T', 'SUPERÁVIT OU (DÉFICIT)', liq1.over, liq0.over),
    ];

    // ---------- Patrimônio líquido por conta ----------
    const plRows = accounts.filter(a => blockOf(a) === 'PL' && a.role !== 'result' && (P0.acc.get(a.code) || P1.acc.get(a.code)))
        .map(a => ({ code: a.sub ? `${a.parent}\\${a.sub}` : a.code, label: a.name, start: P0.acc.get(a.code) || 0, end: P1.acc.get(a.code) || 0 }));
    plRows.push({ code: '', label: 'SUPERÁVIT/(DÉFICIT) DO EXERCÍCIO', start: P0.res, end: P1.res });

    // ---------- Índices mês a mês ----------
    const months = Array.from({ length: 12 }, (_, i) => {
        if (i + 1 > mm) return null;
        const m = addMonths(jan, i), p = position(m), l = liquidity(m, cfg.pctCur), acc = resultNet(jan, m), mon = resultNet(m, m);
        const old = resultNet(prevJan, addMonths(m, -12));
        const rec = (n) => pick(n, struct.op.rec), desp = (n) => -pick(n, struct.op.desp);
        const div = (a, b) => b ? a / b : null;
        return {
            pctCo: l.pctCo, months: l.months, days: l.days, pct90: l.pct90, sustent: div(rec(acc) * 100, desp(acc)),
            imediata: div(p.cash, p.PC), corrente: div(p.AC, p.PC), seca: div(p.AC - p.stock, p.PC), geral: div(p.AC + p.rlp, p.PC + p.PNC),
            endiv: pctOf(p.PC + p.PNC, p.ativo), rentab: pctOf(resultTotal(jan, m), p.ativo),
            vRec: pctVar(rec(acc), rec(old)), vRp: pctVar(rp(acc), rp(old)), vDesp: pctVar(desp(acc), desp(old)),
            cash: p.cash, ald: l.ald, geralV: p.AC + p.rlp - p.PC - p.PNC, co: p.co,
            acc, mon, rp: rp(acc), invAcc: investOf(permMov(jan, m)), invMon: investOf(permMov(m, m)),
        };
    });
    const econ = (key, val) => [
        ...struct.rows.filter(r => r.k !== 'S').map(r => ({ ...r, v: months.map(m => m && val(r.sgn * pick(m[key], r.ids), m)) })),
        { k: 'L', label: '(-) Investimentos / Imobilizações', v: months.map(m => m && val(key === 'acc' ? m.invAcc : m.invMon, m)) },
    ].filter(r => show(r, r.v));

    // ---------- Departamentos ----------
    const deptRow = (cc, label) => {
        const a = position(prevDec, cc), b = position(ym, cc);
        let rec = 0, desp = 0;
        for (const v of cells(jan, ym)) {
            if (cc !== null && v.cc !== cc) continue;
            const net = (v.c - v.kc) - (v.d - v.kd);
            if (v.acc.type === 'Receita') rec += net; else if (v.acc.type === 'Despesa') desp += net;
        }
        const inv = a.perm - b.perm;
        return { code: cc === null ? '0' : cc, label, start: a.co, rec, desp, res: rec + desp, inv, other: b.co - a.co - rec - desp - inv, end: b.co };
    };
    const ccs = state.costCenters.map(c => [c.id, c.name]);
    const extra = new Set(cells('', ym).map(v => v.cc).filter(id => !ccs.some(([c]) => c === id)));
    const deptos = [{ ...deptRow(null, 'CONSOLIDADO'), k: 'T' }, ...[...ccs, ...[...extra].map(id => [id, '(sem cadastro)'])].map(([id, name]) => ({ ...deptRow(id, name), k: 'L' }))
        .filter(r => cfg.zeros || r.start || r.rec || r.desp || r.inv || r.other || r.end)];

    // ---------- Contas detalhadas ----------
    const detail = (types, valCur, valPrev) => {
        const out = [];
        const top = new Map();   // conta (sem subconta) -> { cur, prev, subs }
        for (const a of accounts) {
            if (!types.includes(a.type)) continue;
            const c = valCur(a), p = valPrev(a);
            if (!c && !p) continue;
            const main = mainAcc(a);
            if (!top.has(main.code)) top.set(main.code, { main, cur: 0, prev: 0, subs: [] });
            const t = top.get(main.code);
            t.cur += c; t.prev += p;
            if (a.sub) t.subs.push({ k: 'U', code: `${main.code}\\${a.sub}`, label: a.name, cur: c, prev: p });
        }
        const groupsMap = new Map();
        for (const t of [...top.values()].sort((x, y) => compareCodes(x.main.code, y.main.code))) {
            const g = lvl3(t.main.code);
            if (!groupsMap.has(g)) groupsMap.set(g, []);
            groupsMap.get(g).push(t);
        }
        for (const [g, list] of groupsMap) {
            out.push({ k: 'S', label: `${g} - ${titleCase(byCode.get(g)?.name || list[0].main.name).toUpperCase()}` });
            for (const t of list) {
                out.push({ k: 'L', code: t.main.code, label: t.main.name, cur: t.cur, prev: t.prev });
                if (cfg.subs) out.push(...t.subs);
            }
            out.push({ k: 'T', label: '', cur: sumOf(list.map(t => t.cur)), prev: sumOf(list.map(t => t.prev)) });
        }
        return out;
    };
    const accNet = (from, to) => {
        const m = new Map();
        for (const v of cells(from, to)) m.set(v.acc.code, (m.get(v.acc.code) || 0) + (v.c - v.kc) - (v.d - v.kd));
        return m;
    };
    const n1 = accNet(jan, ym), n0 = accNet(prevJan, samePrev);
    const side = (a) => a.type === 'Receita' ? 1 : -1;

    return {
        ym, prevDec, samePrev, religious: struct.religious, hasBudget, balanco, dre, mutFin, permanente, permTotal: permSum(permCur.values()), mutCirc, plRows, deptos,
        diff: P1.ativo - P1.passivo, diffPrev: P0.ativo - P0.passivo,
        capital: { cur: liq1, prev: liq0, composition },
        orcAcum: budgetTable(cur, budgetNet(mm), investOf(permCur)),
        orcMes: budgetTable(month, budgetNet(1), investOf(permMonth)),
        months, econPct: econ('acc', (v, m) => pctOf(v, m.rp)), econVal: econ('mon', v => v),
        contasBal: detail(['Ativo', 'Passivo'], a => P1.acc.get(a.code) || 0, a => P0.acc.get(a.code) || 0),
        contasRes: detail(['Receita', 'Despesa'], a => side(a) * (n1.get(a.code) || 0), a => side(a) * (n0.get(a.code) || 0)),
        rpCur: rp(cur), rpPrev: rp(prev), rpLabel: struct.religious ? titleCase(byCode.get(rpIds[0])?.name || '') : 'Receita Operacional Líquida',
        empty: cube.size === 0,
    };
};
