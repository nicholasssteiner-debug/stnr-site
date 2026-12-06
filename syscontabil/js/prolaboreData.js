// Dados do módulo Pró-labore gravados com a atividade (state.prolabore). Sem dependências,
// para o state.js normalizar e o Emissor de RPS ler a folha do fator R sem importar a tela.
export const PL_DEFAULTS = {
    socio: { nome: '', cpf: '', nit: '' },
    dep: 0,
    cc: '',
    contas: { despesa: '4.2.01.002', aPagar: '2.1.03.002', inss: '2.1.04.001', irrf: '2.1.04.003', banco: '1.1.01.003' },
    lancados: [],   // { comp, date, bruto, clt, dep, inss, ir, liq, batchId, pagoBatchId, pagoEm }
};

export const normalizeProlabore = (r) => {
    const s = r && typeof r === 'object' ? r : {};
    return {
        socio: { ...PL_DEFAULTS.socio, ...(s.socio || {}) },
        dep: Math.max(0, parseInt(s.dep) || 0),
        cc: String(s.cc || ''),
        contas: { ...PL_DEFAULTS.contas, ...(s.contas || {}) },
        lancados: Array.isArray(s.lancados) ? s.lancados : [],
    };
};

// Folha do fator R por competência (centavos): pró-labore bruto lançado, só com o lote ainda existente
export const folhaByMonth = (state) => {
    const m = {}, ids = new Set(state.batches.map(b => b.id));
    for (const l of state.prolabore?.lancados || []) {
        if (!l.comp || !ids.has(l.batchId)) continue;
        m[l.comp] = (m[l.comp] || 0) + Math.round((Number(l.bruto) || 0) * 100);
    }
    return m;
};
