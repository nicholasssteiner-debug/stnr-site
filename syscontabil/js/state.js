// Estado global da aplicação e valores padrão.
// `state` é um único objeto mutável compartilhado; nunca é reatribuído (use resetState).
import { FULL_CHART, buildDreConfig, getChart, ADDED_ACCOUNTS } from './chartOfAccounts.js';
import { normalizeRps } from './rpsData.js';
import { normalizeProlabore } from './prolaboreData.js';
import { normalizeFinalReport } from './finalReportData.js';

// Plano de contas padrão das novas atividades (comércio + serviços, 4 níveis)
export const INITIAL_ACCOUNTS = FULL_CHART;

// Grupos da DRE, na ordem de apresentação
export const DRE_GROUPS = [
    { id: 'receitaBruta', name: 'Receita Operacional Bruta', nature: 'C' },
    { id: 'deducoes', name: '(-) Deduções da Receita Bruta', nature: 'D' },
    { id: 'custos', name: '(-) Custos das Vendas e dos Serviços', nature: 'D' },
    { id: 'despesasOperacionais', name: '(-) Despesas Operacionais', nature: 'D' },
    { id: 'resultadoFinanceiro', name: '(+/-) Resultado Financeiro', nature: 'C' },
    { id: 'outrasReceitasDespesas', name: '(+/-) Outras Receitas e Despesas', nature: 'C' },
    { id: 'impostosResultado', name: '(-) IRPJ e CSLL', nature: 'D' },
];

export const DRE_GROUP_IDS = DRE_GROUPS.map(g => g.id);

export const INITIAL_DRE_CONFIG = buildDreConfig(INITIAL_ACCOUNTS, DRE_GROUP_IDS);

export const ACCOUNT_TYPES = ['Ativo', 'Passivo', 'Receita', 'Despesa'];

// chartId: 'padrao' (comércio + serviços) ou 'religioso' (plano da ANP) — ver CHARTS
export const createDefaultState = (chartId = 'padrao') => {
    const chart = getChart(chartId);
    return {
        workspaceName: 'Atividade Inicial',
        activeTab: 'planoContas',
        chartId: chart.id,
        accounts: chart.accounts.map(a => ({ ...a })),
        batches: [],
        dreConfig: buildDreConfig(chart.accounts, DRE_GROUP_IDS, chart.dreGroupFor),
        costCenters: [{ id: 'CC-01', name: 'Sede Administrativa' }],
        nextBatchSeq: 1,
        closedMonths: [],   // meses fechados 'AAAA-MM' (não aceitam lançamento nem alteração)
        nextAllocSeq: 1,    // numeração dos conjuntos de alocação (AL-0001...)
        nextRecSeq: 1,      // numeração dos conjuntos de conciliação (CO-0001...)
        statements: [],     // extratos importados (subcoleção statements; não vai no documento da atividade)
        assetClasses: (chart.assetClasses || []).map(normalizeAssetClass),   // classes de imobilizado (taxa e contas)
        nextAssetSeq: 1,    // numeração dos bens (BEM-000001) e plaqueta sugerida
        assets: [],         // bens do imobilizado (subcoleção assets)
    };
};

// Estado compartilhado (dados da atividade aberta)
export const state = createDefaultState();

// Sessão (não persistida na atividade)
export const session = {
    user: null,
    workspaceId: null,
    workspaces: [],   // cache da lista de atividades {id, workspaceName, updatedAt}
};

// Substitui o conteúdo de `state` mantendo a mesma referência do objeto.
export const resetState = (next) => {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, next);
};

// Garante que atividades antigas (ou incompletas) tenham todos os campos esperados.
export const normalizeState = (raw, fallbackName = 'Sem Nome') => {
    const def = createDefaultState();
    const s = raw && typeof raw === 'object' ? raw : {};

    const dreConfig = {};
    for (const g of DRE_GROUPS) {
        dreConfig[g.id] = Array.isArray(s.dreConfig?.[g.id]) ? [...s.dreConfig[g.id]] : [];
    }

    const batches = Array.isArray(s.batches) ? s.batches.map(normalizeBatch) : [];

    // Sequência de lotes: continua a partir do maior número já usado.
    let maxSeq = 0;
    for (const b of batches) {
        const m = /(\d+)$/.exec(b.id || '');
        if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }

    // Regras do plano (subconta exigida, alocação): contas antigas sem a regra gravada herdam a do plano.
    // Regra gravada (inclusive vazia/false, quando o usuário desligou) prevalece.
    const chartByCode = new Map(getChart(s.chartId || def.chartId).accounts.map(a => [a.code, a]));
    const ruleOf = (a) => {
        const base = chartByCode.get(String(a.code)) || {};
        const out = {};
        if (a.subType !== undefined) out.subType = String(a.subType || '');
        else if (base.subType) out.subType = base.subType;
        if (a.alloc !== undefined) out.alloc = !!a.alloc;
        else if (base.alloc) out.alloc = true;
        return out;
    };

    // Contas que o plano ganhou depois (ex.: Aquisição de Bens Imobilizados a Classificar): entram nas
    // atividades antigas se o código estiver livre e a conta-mãe existir
    const addMissing = (accounts) => {
        const chart = getChart(s.chartId || def.chartId);
        const codes = new Set(accounts.map(a => a.code));
        for (const code of ADDED_ACCOUNTS[chart.id] || []) {
            const acc = chart.accounts.find(a => a.code === code);
            const parent = code.slice(0, code.lastIndexOf('.'));
            if (acc && !codes.has(code) && codes.has(parent)) accounts.push({ ...acc });
        }
        return accounts;
    };

    return {
        workspaceName: s.workspaceName || fallbackName,
        activeTab: s.activeTab || def.activeTab,
        chartId: s.chartId || def.chartId,
        accounts: Array.isArray(s.accounts) && s.accounts.length
            ? addMissing(s.accounts.map(a => ({
                code: String(a.code), name: String(a.name || ''), type: a.type || 'Ativo',
                ...(a.role ? { role: a.role } : {}),
                ...(a.nature === 'D' || a.nature === 'C' ? { nature: a.nature } : {}),   // natureza explícita (plano religioso)
                // subconta: código livre + conta-mãe (o código interno é parent.sub)
                ...(a.sub ? { sub: String(a.sub), parent: String(a.parent || a.code.slice(0, a.code.lastIndexOf('.'))) } : ruleOf(a)),
            })))
            : def.accounts,
        batches,
        dreConfig,
        costCenters: Array.isArray(s.costCenters) && s.costCenters.length ? s.costCenters.map(c => ({ id: String(c.id), name: String(c.name || '') })) : def.costCenters,
        nextBatchSeq: Math.max(Number(s.nextBatchSeq) || 1, maxSeq + 1),
        closedMonths: Array.isArray(s.closedMonths) ? s.closedMonths.filter(m => /^\d{4}-\d{2}$/.test(m)).sort() : [],
        nextAllocSeq: Math.max(Number(s.nextAllocSeq) || 1, maxSetSeq(batches, 'alloc') + 1),
        nextRecSeq: Math.max(Number(s.nextRecSeq) || 1, 1),
        statements: [],   // carregados da subcoleção pelo workspaces.js
        assetClasses: Array.isArray(s.assetClasses) ? s.assetClasses.map(normalizeAssetClass).filter(c => c.code)
            : (getChart(s.chartId || def.chartId).assetClasses || []).map(normalizeAssetClass),
        nextAssetSeq: Math.max(Number(s.nextAssetSeq) || 1, 1),
        assets: [],       // carregados da subcoleção pelo workspaces.js
        // Emissor de RPS (configuração, RPS emitidos, acertos do DAS): só existe depois do primeiro uso
        ...(s.rps ? { rps: normalizeRps(s.rps) } : {}),
        ...(s.prolabore ? { prolabore: normalizeProlabore(s.prolabore) } : {}),
        // Relatório Final (logo, assinaturas, seções, orçamento)
        ...(s.finalReport ? { finalReport: normalizeFinalReport(s.finalReport, s.chartId || def.chartId) } : {}),
    };
};

const maxSetSeq = (batches) => {
    let max = 0;
    for (const b of batches) for (const e of b.entries) for (const a of e.allocs || []) {
        const m = /(\d+)$/.exec(a.set || '');
        if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    return max;
};

// Extrato importado (OFX/CSV) ou digitado: itens com valor no sentido do razão
// (positivo = débito na conta; ex.: depósito no banco, pagamento da fatura do cartão).
export const normalizeStatement = (s) => ({
    id: String(s.id),
    accountCode: String(s.accountCode || ''),
    ccId: String(s.ccId || ''),
    fileName: String(s.fileName || ''),
    importedAt: Number(s.importedAt) || 0,
    items: Array.isArray(s.items) ? s.items.map(i => ({
        id: String(i.id),
        date: String(i.date || ''),
        history: String(i.history || ''),
        doc: String(i.doc || ''),
        value: Math.round((Number(i.value) || 0) * 100) / 100,
        ...(i.begin ? { begin: true } : {}),          // saldo inicial do extrato
        ...(i.fitid ? { fitid: String(i.fitid) } : {}),
        ...(i.recSet ? { recSet: String(i.recSet), recAt: Number(i.recAt) || 0 } : {}),
    })) : [],
});

// Classe de imobilizado: conta do bem + taxa anual + contas da depreciação e da baixa
// (function declarada: é usada por createDefaultState na carga do módulo)
export function normalizeAssetClass(c) {
    return {
        code: String(c?.code || ''),
        rate: Math.max(0, Number(c?.rate) || 0),
        accum: String(c?.accum || ''),
        expense: String(c?.expense || ''),
        acq: String(c?.acq || ''),
        sale: String(c?.sale || ''),
        loss: String(c?.loss || ''),
    };
}

// Bem do imobilizado (como a Tag/Fixed_Asset do AASI). Valores em reais com 2 casas.
//   deps = depreciação calculada por mês [{ ym, value, batchId }]
//   priorDep/priorUntil = implantação: depreciação acumulada até o mês (bem já contabilizado antes)
//   disposal = baixa { date, type: 'alienacao' | 'sinistro' | 'obsolescencia', batchId, history }
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
export const normalizeAsset = (a) => ({
    id: String(a.id),
    tag: String(a.tag || ''),
    name: String(a.name || ''),
    classCode: String(a.classCode || ''),
    ccId: String(a.ccId || ''),
    acqDate: String(a.acqDate || ''),
    cost: r2(a.cost),
    rate: Math.max(0, Number(a.rate) || 0),
    supplier: String(a.supplier || ''),
    doc: String(a.doc || ''),
    createdAt: Number(a.createdAt) || 0,
    ...(a.acqBatchId ? { acqBatchId: String(a.acqBatchId) } : {}),
    ...(a.acqContra ? { acqContra: String(a.acqContra) } : {}),
    ...(r2(a.priorDep) && /^\d{4}-\d{2}$/.test(a.priorUntil || '') ? { priorDep: r2(a.priorDep), priorUntil: a.priorUntil } : {}),
    deps: Array.isArray(a.deps) ? a.deps.filter(d => /^\d{4}-\d{2}$/.test(d?.ym || '')).map(d => ({ ym: d.ym, value: r2(d.value), batchId: String(d.batchId || '') })) : [],
    ...(a.disposal?.date ? { disposal: {
        date: String(a.disposal.date),
        type: ['alienacao', 'sinistro', 'obsolescencia'].includes(a.disposal.type) ? a.disposal.type : 'obsolescencia',
        batchId: String(a.disposal.batchId || ''),
        history: String(a.disposal.history || ''),
    } } : {}),
});

const normAllocs = (e) => {
    if (Array.isArray(e.allocs)) return e.allocs.filter(a => a && a.set && Number(a.cents)).map(a => ({ set: String(a.set), cents: Math.round(Number(a.cents)), at: Number(a.at) || 0 }));
    if (e.allocSet) {
        const cents = Math.round((Number(e.value) || 0) * 100) * (e.type === 'C' ? -1 : 1);
        return [{ set: String(e.allocSet), cents, at: Number(e.allocAt) || 0 }];
    }
    return [];
};

export const normalizeBatch = (b) => ({
    id: String(b.id),
    date: b.date || '',
    description: b.description || '',
    createdAt: Number(b.createdAt) || 0,
    ...(b.kind ? { kind: String(b.kind) } : {}),   // 'closing' = lote de encerramento do exercício
    ...(b.updatedAt ? { updatedAt: Number(b.updatedAt) || 0 } : {}),
    // Tipo de lote e número dentro do tipo/mês (como o AASI: MI 3 de 12/2026)
    ...(b.docType ? { docType: String(b.docType), docNum: Number(b.docNum) || 0 } : {}),
    // Situação: só grava 'aberto'; sem o campo, o lote é atualizado (compatível com os lotes antigos)
    ...(b.status === 'aberto' ? { status: 'aberto' } : {}),
    ...(b.postedAt ? { postedAt: Number(b.postedAt) || 0 } : {}),
    // Estorno: ligação entre o lote original e o lote de estorno
    ...(b.reversalOf ? { reversalOf: String(b.reversalOf) } : {}),
    ...(b.reversedBy ? { reversedBy: String(b.reversedBy) } : {}),
    // Lote gerado pelo Imobilizado: kind 'asset', assetOp 'acq' | 'depr' | 'disposal'; deprMonth = mês calculado
    ...(b.assetOp ? { assetOp: String(b.assetOp) } : {}),
    ...(b.deprMonth ? { deprMonth: String(b.deprMonth) } : {}),
    ...(b.assetId ? { assetId: String(b.assetId) } : {}),
    entries: Array.isArray(b.entries) ? b.entries.map(e => ({
        accountCode: String(e.accountCode),
        ccId: e.ccId || '',
        type: e.type === 'C' ? 'C' : 'D',
        value: Math.round((Number(e.value) || 0) * 100) / 100,  // reais com 2 casas
        // Histórico e vencimento próprios da partida (como no item de lote do AASI)
        ...(e.memo ? { memo: String(e.memo) } : {}),
        ...(e.due && /^\d{4}-\d{2}-\d{2}$/.test(e.due) ? { due: e.due } : {}),
        // Conciliação: só grava os campos quando a partida está conciliada; recSet = conjunto
        // (partidas do razão + itens do extrato com soma zero). Sem recSet = marcação antiga.
        ...(e.reconciled ? { reconciled: true, reconciledAt: Number(e.reconciledAt) || 0 } : {}),
        ...(e.reconciled && e.recSet ? { recSet: String(e.recSet) } : {}),
        // Alocação (pode ser parcial, como no AASI): [{ set, cents, at }], cents com o sinal da partida
        // (débito +, crédito −). Formato anterior (allocSet = partida inteira) é convertido.
        ...(normAllocs(e).length ? { allocs: normAllocs(e) } : {}),
    })) : [],
});
