// Configuração do Relatório Final gravada com a atividade (state.finalReport): nome e logo da
// empresa, assinaturas, seções e orçamento. Sem dependências, para o state.js poder normalizar.

// Páginas do relatório, na ordem do Relatório Administrativo do AASI
export const REPORT_SECTIONS = [
    { id: 'capa', name: 'Capa' },
    { id: 'balanco', name: 'Balanço Patrimonial' },
    { id: 'dre', name: 'Demonstrativo de Resultados' },
    { id: 'orcAcum', name: 'Resultado comparado com o orçamento (acumulado)', budget: true },
    { id: 'orcMes', name: 'Resultado do mês comparado com o orçamento', budget: true },
    { id: 'mutFin', name: 'Mutações Financeiras' },
    { id: 'capital', name: 'Capital Operativo e Liquidez' },
    { id: 'permanente', name: 'Variação do Ativo Permanente' },
    { id: 'mutCirc', name: 'Mutações no Circulante e Capital Operativo' },
    { id: 'pl', name: 'Análise do Patrimônio Líquido' },
    { id: 'indices', name: 'Análise Financeira e Econômica (mês a mês)' },
    { id: 'deptos', name: 'Análise Financeira dos Departamentos' },
    { id: 'contasBal', name: 'Análise das Contas de Ativo e Passivo' },
    { id: 'contasRes', name: 'Análise das Contas de Receitas e Despesas' },
];

export const MAX_LOGO_CHARS = 260000;   // a logo vai no documento da atividade (limite de 1 MiB do Firestore)
const isLogo = (v) => typeof v === 'string' && v.length <= MAX_LOGO_CHARS && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);

const DEFAULT_TITLE = { religioso: 'Relatório Administrativo Denominacional', padrao: 'Relatório Contábil e Financeiro' };
const DEFAULT_ROLES = { religioso: ['Presidente', 'Tesoureiro', 'Responsável Contabilidade'], padrao: ['Administrador', 'Diretor Financeiro', 'Contador'] };

const pct = (v, def) => { const n = Number(v); return v !== undefined && v !== '' && n >= 0 && n <= 100 ? n : def; };

export const normalizeFinalReport = (raw, chartId = 'padrao') => {
    const s = raw && typeof raw === 'object' ? raw : {};
    const kind = chartId === 'religioso' ? 'religioso' : 'padrao';
    const budget = {};   // { '2026': { idDaLinha: valor anual em reais } }
    for (const [year, lines] of Object.entries(s.budget || {})) {
        if (!/^\d{4}$/.test(year) || !lines || typeof lines !== 'object') continue;
        budget[year] = {};
        for (const [id, v] of Object.entries(lines)) budget[year][id] = Math.round((Number(v) || 0) * 100) / 100;
    }
    const known = new Set(REPORT_SECTIONS.map(x => x.id));
    return {
        company: String(s.company || ''),   // vazio = nome da atividade
        title: String(s.title || DEFAULT_TITLE[kind]),
        logo: isLogo(s.logo) ? s.logo : '',
        signers: DEFAULT_ROLES[kind].map((role, i) => ({
            name: String(s.signers?.[i]?.name || ''),
            role: String(s.signers?.[i]?.role ?? role),
        })),
        hidden: Array.isArray(s.hidden) ? s.hidden.filter(id => known.has(id)) : [],   // seções desmarcadas
        zeros: s.zeros !== false,      // mostra linhas zeradas nos demonstrativos, como o AASI
        subs: s.subs !== false,        // abre as subcontas nas análises de contas
        pctCur: pct(s.pctCur, kind === 'religioso' ? 50 : 25),   // % das despesas essenciais exigido como capital operativo
        pctPrev: pct(s.pctPrev, kind === 'religioso' ? 35 : 25),
        budget,
    };
};
