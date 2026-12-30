// Desenho do Relatório Final em PDF (jsPDF, A4 retrato), no leiaute do Relatório Administrativo do AASI.
import { formatCentsPlain } from './utils.js';

const L = 10, R = 200, BOTTOM = 284, TOP = 10;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const RED = '#c00000', BLACK = '#000000', GRAY = '#555555';

export const monthName = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]}/${ym.slice(0, 4)}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const plain = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const paren = (text, neg) => neg ? `(${text})` : text;
export const money = (cents) => paren(formatCentsPlain(Math.abs(cents || 0)), cents < 0);
// Arredonda antes de testar o sinal, para não sair "(0,00)"
const pct = (v) => v === null || v === undefined ? '-' : paren(plain.format(Math.abs(v)), Math.round(v * 100) < 0);
const whole = (cents) => { const n = Math.round((cents || 0) / 100); return paren(integer.format(Math.abs(n)), n < 0); };

// As fontes padrão do PDF só têm os caracteres do Windows-1252
const clean = (s) => String(s ?? '').normalize('NFC').replace(/[\u2010\u2011\u2212]/g, '-').replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[^\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/g, '?');

export const buildFinalReportPdf = (rep, cfg, info) => {
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const on = (id) => !cfg.hidden.includes(id);
    const kind = rep.religious ? 'CAPITAL OPERATIVO' : 'CAPITAL DE GIRO';
    let y = TOP, started = false;

    const font = (size, bold = false, color = BLACK) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color); };
    // Texto que cabe em `w`: corta com reticências (rótulo) ou reduz a fonte (número)
    const clip = (text, w) => {
        let s = clean(text);
        if (doc.getTextWidth(s) <= w) return s;
        while (s.length > 1 && doc.getTextWidth(s + '...') > w) s = s.slice(0, -1);
        return s.trimEnd() + '...';
    };
    const center = (text, yy, size, bold, color) => {
        font(size, bold, color);
        const w = doc.getTextWidth(clean(text));
        if (w > R - L) doc.setFontSize(size * (R - L) / w);
        doc.text(clean(text), 105, yy, { align: 'center' });
    };
    const number = (text, right, yy, w, size, underline) => {
        const tw = doc.getTextWidth(text);
        if (tw > w) doc.setFontSize(size * w / tw);
        doc.text(text, right, yy, { align: 'right' });
        if (underline) { doc.setLineWidth(.2); doc.line(right - Math.min(tw, w), yy + .7, right + .4, yy + .7); }
        doc.setFontSize(size);
    };
    const newPage = () => { if (started) doc.addPage(); started = true; y = TOP; };
    const header = (...titles) => {
        newPage();
        center(info.company, y + 2, 11, true); y += 5;
        center(`${cfg.title} - ${cap(monthName(rep.ym))}`, y + 2, 10.5, true); y += 5;
        for (const t of titles) { center(t, y + 2, 10.5, true); y += 5; }
        y += 7;
    };
    // Assinaturas (balanço e resultado)
    const signatures = () => {
        const list = cfg.signers.filter(s => s.name.trim());
        if (!list.length) return;
        if (y > 258) newPage();
        list.forEach((s, i) => {
            const w = (R - L) / list.length, x = L + w * (i + .5);
            doc.setLineWidth(.2); doc.line(x - w * .4, 268, x + w * .4, 268);
            font(9); doc.text(clip(s.name, w - 4), x, 272.5, { align: 'center' });
            font(8.5, false, GRAY); doc.text(clip(s.role, w - 4), x, 277, { align: 'center' });
        });
    };

    // Tabela: cols = [{ t: título, r: borda direita, w: largura, f: linha -> texto, red? }].
    // Estilo da linha (k): S título de seção · H grupo · G grupo principal · B subtítulo · T total · L detalhe · U subconta.
    const table = (cols, rows, { size = 8.5, codeW = 12, labelW = null, limit = BOTTOM, max = 5.4, min = 3.7, under = true, redNeg = false } = {}) => {
        const gapOf = (r, i) => i === 0 ? 0 : (r.k === 'S' ? 1 : (r.k === 'H' || r.k === 'G') ? .8 : (r.k === 'T' && !r.tight) ? .5 : 0);
        const units = rows.reduce((s, r, i) => s + 1 + gapOf(r, i), 0);
        const room = limit - y - 6;
        const fit = room / Math.max(units, 1);
        const h = fit >= min ? Math.min(max, fit) : Math.min(max, 4.2);   // cabe numa página: ajusta a altura; senão, quebra
        const heads = () => {
            if (!cols.some(c => c.t)) return;
            font(size, true);
            for (const c of cols) if (c.t) number(clean(c.t), c.r, y, c.w, size, under);
            y += h * 1.1;
        };
        heads();
        const labelEnd = labelW ? L + labelW : Math.min(...cols.map(c => c.r - c.w)) - 1;
        rows.forEach((r, i) => {
            const next = rows[i + 1];
            y += gapOf(r, i) * h;
            // título nunca fica sozinho no fim da página
            if (y > limit - ((r.k === 'S' || r.k === 'H' || r.k === 'B') && next ? h * 1.6 : 0)) { newPage(); y += 2; heads(); }
            const bold = 'SHGTB'.includes(r.k), color = r.red ? RED : BLACK;
            font(size, bold, color);
            const ind = r.k === 'S' || r.k === 'T' || r.k === 'G' ? (r.ind || 0) * 5 : (r.ind ?? 0) * 5 + 4;
            const x = L + ind + (r.k === 'L' || r.k === 'U' ? (codeW || 0) : 0);
            if (r.code && codeW) doc.text(clip(r.code, codeW + ind - 5), L + (codeW > 20 ? (r.k === 'U' ? 3 : 0) : 4), y);
            if (r.label) {
                const label = clip(r.label, (r.k === 'S' ? R : labelEnd) - x);
                doc.text(label, x, y);
                if (r.k === 'S' || r.k === 'H' || r.k === 'G') { doc.setLineWidth(.2); doc.line(x, y + .7, x + doc.getTextWidth(label), y + .7); }
            }
            if (r.k !== 'S' && r.k !== 'B') for (const c of cols) {
                const text = c.f(r);
                if (text === '' || text === undefined) continue;
                doc.setTextColor(r.red || (redNeg && text.startsWith('(')) ? RED : BLACK);
                number(text, c.r, y, c.w, size, r.k === 'H' || r.k === 'G');
            }
            y += h;
        });
        doc.setTextColor(BLACK);
    };
    const note = (text, color = GRAY) => {
        font(7.5, false, color);
        for (const line of doc.splitTextToSize(clean(text), R - L)) { if (y > BOTTOM) newPage(); doc.text(line, L, y + 2); y += 3.6; }
    };

    // ---------- Capa ----------
    if (on('capa')) {
        newPage();
        center(info.company, 38, 18, true);
        if (cfg.logo) {
            const p = doc.getImageProperties(cfg.logo), k = Math.min(120 / p.width, 97 / p.height), w = p.width * k, ht = p.height * k;
            doc.addImage(cfg.logo, p.fileType, 105 - w / 2, 108.5 - ht / 2, w, ht, undefined, 'FAST');
        }
        center(cfg.title, 172, 20, true);
        center('Departamento: 0 - CONSOLIDADO', 180, 13, true);
        center(monthName(rep.ym), 199, 17, true);
        center('Moeda Padrão - Real', 205, 11, true);
        center('SysContábil - Portal STNR', 229, 9.5);
        center(`Atividade: ${info.workspace}`, 234, 9.5);
        center(`Plano de contas: ${info.chart}`, 239, 9.5);
        if (info.user) center(`Usuário: ${info.user}`, 244, 9.5);
        center(info.closed ? 'Mês fechado' : 'Mês em aberto - valores sujeitos a alteração', 254, 9.5, true, info.closed ? BLACK : RED);
    }

    // ---------- Balanço ----------
    const compareCols = (a, b) => [
        { t: a, r: 118, w: 27, f: r => money(r.cur) }, { t: '% AV', r: 134, w: 14, f: r => pct(r.avCur) },
        { t: b, r: 163, w: 27, f: r => money(r.prev) }, { t: '% AV', r: 179, w: 14, f: r => pct(r.avPrev) },
        { t: '% AH', r: R, w: 18, f: r => pct(r.ah) },
    ];
    const signLimit = cfg.signers.some(s => s.name.trim()) ? 258 : BOTTOM;
    if (on('balanco')) {
        header('BALANÇO PATRIMONIAL');
        table(compareCols(monthName(rep.ym), monthName(rep.prevDec)), rep.balanco, { limit: signLimit });
        if (rep.diff || rep.diffPrev) note(`Atenção: o balanço não fecha. Diferença entre Ativo e Passivo + PL: ${money(rep.diff)} (atual) e ${money(rep.diffPrev)} (anterior).`, RED);
        signatures();
    }
    if (on('dre')) {
        header('DEMONSTRATIVO DE RESULTADOS');
        table(compareCols(monthName(rep.ym), monthName(rep.samePrev)), rep.dre, { limit: signLimit - 5 });
        note(`Valores acumulados no exercício. % AV sobre ${rep.rpLabel} (100%).`);
        signatures();
    }

    // ---------- Orçamento ----------
    const budgetPage = (title, rows, t1, t2) => {
        header(title);
        table([
            { t: t1, r: 112, w: 25, f: r => money(r.real) }, { t: t2, r: 138, w: 25, f: r => money(r.orc) },
            { t: 'Variação Total', r: 164, w: 25, f: r => money(r.dif) }, { t: 'Variação %', r: 183, w: 18, f: r => pct(r.difPct) },
            { t: '% RP', r: R, w: 16, f: r => pct(r.rp) },
        ], rows, { limit: 272, size: 8.2 });
        note('Variação positiva é favorável ao resultado. Orçado: valor anual dividido em 12 parcelas iguais. % RP sobre ' + rep.rpLabel + '.');
        note('* (-) Investimentos / Imobilizações = aquisições menos as baixas de bens do imobilizado, excluindo as depreciações.', RED);
    };
    if (rep.hasBudget && on('orcAcum')) budgetPage('DEMONSTRATIVO DE RESULTADOS COMPARADO COM O ORÇAMENTO', rep.orcAcum, 'Realizado', 'Orçado');
    if (rep.hasBudget && on('orcMes')) budgetPage('DEMONSTRATIVO DE RESULTADOS DO MÊS COMPARADO COM O ORÇAMENTO', rep.orcMes, 'Realizado Mês', 'Orçado Mês');

    const twoCols = [
        { t: monthName(rep.ym), r: 142, w: 34, f: r => money(r.cur) },
        { t: monthName(rep.prevDec), r: 190, w: 34, f: r => money(r.prev) },
    ];
    if (on('mutFin')) {
        header('DEMONSTRATIVO DAS MUTAÇÕES FINANCEIRAS');
        table(twoCols, rep.mutFin, { codeW: 0 });
    }

    // ---------- Capital operativo e liquidez ----------
    if (on('capital')) {
        const { cur: a, prev: b, composition } = rep.capital;
        const row = (k, label, x, z, fmt = money) => ({ k, label, ind: k === 'L' ? .2 : 0, x: fmt(x), z: fmt(z) });
        const suffix = (s, f = pct) => (v) => `${f(v)} ${s}`;
        const cols = (head) => [{ t: head ? monthName(rep.ym) : '', r: 142, w: 36, f: r => r.x }, { t: head ? monthName(rep.prevDec) : '', r: 190, w: 36, f: r => r.z }];
        header(`DEMONSTRATIVO DO ${kind} E LIQUIDEZ`);
        table(cols(true), [
            { k: 'S', label: 'DESPESAS ESSENCIAIS (12 meses)' },
            row('L', 'Despesas Operacionais', a.e.oper, b.e.oper), row('L', 'Depreciação/Amortização', a.e.depr, b.e.depr),
            ...(rep.religious ? [row('L', 'Subvenções Líquidas', a.e.sub, b.e.sub)] : []),
            { ...row('T', 'TOTAL DE DESPESAS ESSENCIAIS', a.e.total, b.e.total), tight: true },
            { k: 'S', label: `${kind} DISPONÍVEL` },
            row('L', 'Ativo Circulante', a.p.AC, b.p.AC), row('L', '(-) Passivo Circulante', a.p.PC, b.p.PC),
            ...(rep.religious ? [row('L', '(-) Fundos em Reserva / Verbas Disponíveis', a.p.reserve, b.p.reserve)] : []),
            { ...row('T', `${kind} DISPONÍVEL`, a.p.co, b.p.co), tight: true },
            { k: 'S', label: 'MÍNIMO RECOMENDADO' },
            row('L', `${a.pct}% / ${b.pct}% do Total das Despesas Essenciais`, a.min, b.min),
            row('L', 'Superávit / (Déficit) do mínimo recomendado', a.over, b.over),
            row('L', 'Capital disponível em meses de despesa', a.months, b.months, suffix('meses')),
            row('L', 'Percentual do mínimo recomendado', a.pctCo, b.pctCo, suffix('%')),
            { k: 'S', label: `COMPOSIÇÃO DO ${kind}` },
            ...composition.map(c => row('L', c.label, c.cur, c.prev, suffix('%'))),
            { k: 'S', label: 'ATIVO LÍQUIDO DISPONÍVEL' },
            row('L', 'Disponível e Aplicações Financeiras', a.p.cash, b.p.cash), row('L', '(-) Passivo Circulante', a.p.PC, b.p.PC),
            ...(rep.religious ? [row('L', '(-) Fundos em Reserva / Verbas Disponíveis', a.p.reserve, b.p.reserve)] : []),
            { ...row('T', 'ATIVO LÍQUIDO DISPONÍVEL', a.ald, b.ald), tight: true },
            { k: 'S', label: 'ATIVO LÍQUIDO DISPONÍVEL RECOMENDADO' },
            row('L', '90 dias das Despesas Essenciais, sem depreciação (25%)', a.min90, b.min90),
            row('L', 'Superávit / (Déficit) do mínimo recomendado', a.over90, b.over90),
            row('L', 'Ativo Líquido Disponível em dias (mínimo de 90)', a.days, b.days, suffix('dias', v => paren(integer.format(Math.abs(Math.trunc(v))), Math.trunc(v) < 0))),
            row('L', 'Percentual do mínimo recomendado', a.pct90, b.pct90, suffix('%')),
        ], { codeW: 0, limit: 276 });
        const short = [[a, rep.ym], [b, rep.prevDec]].filter(([l]) => l.e.months && l.e.months < 12);
        if (short.length) note(`Despesas de 12 meses projetadas pela média, por haver menos de 12 meses escriturados: ${short.map(([l, m]) => `${monthName(m)} (${l.e.months} ${l.e.months === 1 ? 'mês' : 'meses'})`).join(', ')}.`);
    }

    // ---------- Ativo permanente ----------
    if (on('permanente')) {
        header('ANÁLISE DA VARIAÇÃO DO ATIVO PERMANENTE');
        font(7, true);
        doc.text('SALDO INICIAL', 96, y - 4, { align: 'center' }); doc.text('MOVIMENTAÇÃO DO PERÍODO', 146, y - 4, { align: 'center' }); doc.text('SALDO ATUAL', R, y - 4, { align: 'right' });
        const col = (t, r, k) => ({ t, r, w: 21, f: x => money(x.v[k]) });
        const rows = rep.permanente.flatMap(g => [{ k: 'H', label: g.label, v: g.total, ind: -.8 }, ...g.rows.map(r => ({ k: 'L', label: r.label, v: r }))]);
        rows.push({ k: 'T', label: 'TOTAL', v: rep.permTotal });
        table([col('AQUISIÇÃO', 91, 'cost0'), col('DEPRECIAÇÃO', 113, 'dep0'), col('AQUISIÇÃO', 135, 'acq'), col('BAIXAS', 157, 'low'), col('DEPR.EXERC', 178, 'dep'), col('RESIDUAL', R, 'end')], rows, { size: 7.5, codeW: 0, max: 4.6, limit: 278 });
        note('Aquisições incluem transferências entre contas (ex.: bens em formação); a depreciação é somada na linha do bem.');
    }
    if (on('mutCirc')) {
        header(`DEMONSTRATIVO DAS MUTAÇÕES NO CIRCULANTE E ${kind}`);
        table(twoCols, rep.mutCirc, { codeW: 0 });
    }
    if (on('pl')) {
        header('ANÁLISE DO PATRIMÔNIO LÍQUIDO');
        const t = rep.plRows.reduce((s, r) => ({ start: s.start + r.start, end: s.end + r.end }), { start: 0, end: 0 });
        table([
            { t: 'Saldo Inicial', r: 134, w: 28, f: r => money(r.start) }, { t: 'Variação', r: 167, w: 28, f: r => money(r.end - r.start) }, { t: 'Saldo Final', r: R, w: 28, f: r => money(r.end) },
        ], [...rep.plRows.map(r => ({ k: 'L', ...r })), { k: 'T', label: 'TOTAL', ...t }], { codeW: 26 });
    }

    // ---------- Índices mês a mês ----------
    if (on('indices')) {
        header('ANÁLISE FINANCEIRA E ECONÔMICA');
        const cols = (f) => [{ t: 'IDEAL', r: 72, w: 11, f: r => r.ideal || '' },
            ...MONTHS.map((m, i) => ({ t: m.slice(0, 3), r: 83.4 + i * 10.6, w: 9.6, f: r => r.v[i] === null || r.v[i] === undefined ? '-' : (r.fmt || f)(r.v[i]) }))];
        const idx = (label, key, ideal, fmt) => ({ k: 'L', label, ideal, fmt, v: rep.months.map(m => m && m[key]) });
        const opts = { size: 6.6, codeW: 0, min: 3.2, max: 4, labelW: 50, redNeg: true, limit: 278 };
        const strip = (rows) => rows.map(r => ({ ...r, code: '', ind: r.k === 'L' ? 0 : -.8, k: r.k === 'L' ? 'L' : 'H', label: r.k === 'L' ? r.label : r.label.replace('RESULTADO', 'RES.') }));
        table(cols(pct), [
            { k: 'S', label: '1 - INDICADORES FINANCEIROS' },
            idx(`% ${rep.religious ? 'Capital Operativo' : 'Capital de Giro'} Disponível`, 'pctCo', '> 100%'), idx('Capital disponível em meses', 'months'),
            idx('Ativo Líquido Disponível em dias', 'days', '>= 90', v => paren(integer.format(Math.abs(Math.trunc(v))), Math.trunc(v) < 0)), idx('% Ativo Líquido Disponível', 'pct90', '> 100%'),
            idx('% Sustentação Própria', 'sustent', '> 100%'), idx('Liquidez Imediata', 'imediata', '> 1,00'), idx('Liquidez Corrente', 'corrente', '> 2,00'),
            idx('Liquidez Seca', 'seca', '> 1,50'), idx('Liquidez Geral', 'geral', '> 1,50'),
            { k: 'S', label: `2 - INDICADORES ECONÔMICOS (% ACUMULADO SOBRE ${rep.rpLabel.toUpperCase()} = 100%)` },
            ...strip(rep.econPct),
            { k: 'S', label: '3 - ESTRUTURA DE CAPITAIS' }, idx('Grau de Endividamento Total (%)', 'endiv'),
            { k: 'S', label: '4 - INDICADORES DE RENTABILIDADE' }, idx('Rentabilidade do Ativo Total (%)', 'rentab', '> 0,00'),
            { k: 'S', label: '5 - % VARIAÇÃO ACUMULADA COMPARADA COM O MESMO PERÍODO DO EXERCÍCIO ANTERIOR' },
            idx('Receitas Operacionais', 'vRec', '> 0,00'), idx('Receita Principal', 'vRp', '> 0,00'), idx('Despesas Operacionais', 'vDesp', '< 0,00'),
        ], opts);
        note('Sustentação própria = receitas / despesas operacionais, sem subvenções. Liquidez geral = (AC + RLP) / (PC + PNC). Endividamento = (PC + PNC) / Ativo.');
        header('ANÁLISE FINANCEIRA E ECONÔMICA - VALORES');
        table(cols(whole).slice(1), [
            { k: 'S', label: '6 - VALORES DO MÊS (EM REAIS)' }, ...strip(rep.econVal),
            { k: 'S', label: '7 - VALORES ACUMULADOS (EM REAIS)' },
            idx('Disponível', 'cash'), idx('Ativo Líquido Disponível', 'ald'), idx('Ativo Circulante + RLP - Passivo Exigível', 'geralV'),
            idx(rep.religious ? 'Capital Operativo Atual' : 'Capital de Giro Atual', 'co'),
        ], opts);
    }

    // ---------- Departamentos ----------
    if (on('deptos')) {
        header('ANÁLISE FINANCEIRA DOS DEPARTAMENTOS');
        const col = (t, r, k) => ({ t, r, w: 18.5, f: x => money(x[k]) });
        table([col('Saldo Anterior', 82, 'start'), col('Receitas', 101.5, 'rec'), col('Despesas', 121, 'desp'), col('Variação', 140.5, 'res'), col('Invest. Imob.', 160, 'inv'), col('Outras Var.', 180, 'other'), col('Saldo Atual', R, 'end')],
            rep.deptos.map(r => ({ ...r, k: 'L', label: r.label })), { size: 7, codeW: 14, max: 4.4, redNeg: true, limit: 280 });
        note(`Saldo = ${kind.toLowerCase()} (ativo circulante menos passivo circulante) do departamento. Outras Var. = longo prazo, patrimônio e lançamentos com contrapartida em outro departamento.`);
    }

    // ---------- Contas ----------
    if (on('contasBal')) {
        header('ANÁLISE DAS CONTAS DE ATIVO E PASSIVO NOS EXERCÍCIOS');
        table([{ t: monthName(rep.ym), r: 160, w: 32, f: r => money(r.cur) }, { t: monthName(rep.prevDec), r: R, w: 32, f: r => money(r.prev) }],
            rep.contasBal.map(r => ({ ...r, tight: true })), { codeW: 34, size: 8, min: 9, max: 4.4, redNeg: true });
    }
    if (on('contasRes')) {
        header('ANÁLISE DAS CONTAS DE RECEITAS E DESPESAS NOS EXERCÍCIOS');
        const share = (v, base) => pct(base ? v / base * 100 : 0);
        table([
            { t: monthName(rep.ym), r: 134, w: 24, f: r => money(r.cur) }, { t: '% RP', r: 148, w: 12, f: r => share(r.cur, rep.rpCur) },
            { t: monthName(rep.samePrev), r: 172, w: 24, f: r => money(r.prev) }, { t: '% RP', r: 185, w: 12, f: r => share(r.prev, rep.rpPrev) },
            { t: 'Var. %', r: R, w: 14, f: r => pct(r.prev ? (r.cur - r.prev) / Math.abs(r.prev) * 100 : 0) },
        ], rep.contasRes.map(r => ({ ...r, tight: true })), { codeW: 34, size: 8, min: 9, max: 4.4, redNeg: true });
    }

    // ---------- Rodapé ----------
    const n = started ? doc.getNumberOfPages() : 0;
    for (let i = 1; i <= n; i++) {
        doc.setPage(i);
        font(7.5, false, GRAY);
        doc.text(clean(info.printedAt), L, 291);
        doc.text(`Página ${i} / ${n}`, R, 291, { align: 'right' });
    }
    return { doc, pages: n };
};
