// Dados do Emissor de RPS gravados com a atividade (state.rps). Sem dependências,
// para o state.js poder normalizar sem importar a tela (evita import circular).
export const RPS_DEFAULTS = {
    inicio: '2026-12',   // mês de início das atividades (RBT12 proporcional e ISS de 2% na retenção)
    pl: 0,               // pró-labore mensal (folha do fator R)
    seq: 1,              // próximo número de RPS
    cc: '',              // centro de custo dos lançamentos
    contas: { clientes: '1.1.02.002', receita: '3.1.02.002', simplesDed: '3.2.03.001', simplesPass: '2.1.05.001', issRet: '3.2.03.007' },
    prest: {
        nome: 'HANSEAT LTDA', cnpj: '70.422.202/0001-07', im: '',
        end: 'Av. Advogado Horácio Raccanello Filho, 6326, Pavmto 02, Sala 07, Setor 208',
        bairro: 'Zona 01', cep: '87.020-035', mun: 'Maringá / PR',
    },
    emitidos: [],        // { num, date, tom, cnpj, serv, obs, b, al, iss, ret, liq, das, batchId }
    ajustes: {},         // 'AAAA-MM' -> { apurado, provisionado, batchId }
};

export const normalizeRps = (r) => {
    const s = r && typeof r === 'object' ? r : {};
    return {
        inicio: /^\d{4}-\d{2}$/.test(s.inicio || '') ? s.inicio : RPS_DEFAULTS.inicio,
        pl: Number(s.pl) || 0,
        seq: Math.max(1, Number(s.seq) || 1),
        cc: String(s.cc || ''),
        contas: { ...RPS_DEFAULTS.contas, ...(s.contas || {}) },
        prest: { ...RPS_DEFAULTS.prest, ...(s.prest || {}) },
        emitidos: Array.isArray(s.emitidos) ? s.emitidos : [],
        ajustes: s.ajustes && typeof s.ajustes === 'object' ? s.ajustes : {},
    };
};
