// Regras de lote trazidas do AASI, sem dependência de tela:
//  - tipo de lote (MI, MB, MR, PG...) com numeração própria por tipo e mês (ex.: MI 3 de 12/2026);
//  - situação: "aberto" (rascunho, fora dos relatórios) ou "atualizado" (efetivado);
//  - meses fechados: não aceitam lançamento, edição, exclusão nem (des)atualização;
//  - tipos de subconta exigida pela conta (FUNC, FORN, CLIE...).
import { state } from './state.js';
import { padSeq } from './utils.js';

// ---------- Tipos de lote ----------
export const DOC_TYPES = [
    { id: 'MI', name: 'Movimento Interno', hint: 'provisões, reclassificações, apropriações' },
    { id: 'MB', name: 'Movimento Bancário', hint: 'tarifas, rendimentos, transferências entre contas' },
    { id: 'MR', name: 'Recebimentos', hint: 'entradas de caixa e banco' },
    { id: 'PG', name: 'Pagamentos', hint: 'baixas de fornecedores, salários e tributos' },
];
// Gerados pelo sistema (não aparecem no seletor do lançamento)
export const AUTO_DOC_TYPES = [
    { id: 'EN', name: 'Encerramento do exercício' },
    { id: 'IN', name: 'Integração do Imobilizado' },   // aquisição, depreciação e baixa de bens (como o IN do AASI)
];
export const docTypeName = (id) => [...DOC_TYPES, ...AUTO_DOC_TYPES].find(t => t.id === id)?.name ?? '';

const monthOf = (date) => String(date || '').slice(0, 7);   // 'AAAA-MM'
export const monthLabel = (ym) => ym ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : '--';

// Próximo número do tipo no mês (como o AASI: MI 1, MI 2... reinicia a cada mês)
export const nextDocNum = (docType, date, ignoreId = null) => {
    const ym = monthOf(date);
    let max = 0;
    for (const b of state.batches) {
        if (b.id === ignoreId || b.docType !== docType || monthOf(b.date) !== ym) continue;
        max = Math.max(max, Number(b.docNum) || 0);
    }
    return max + 1;
};

// Referência do lote para exibição: "MI 3 · 12/2026"; lotes antigos (sem tipo) mostram o id
export const batchRef = (b) => b?.docType ? `${b.docType} ${b.docNum || '?'} · ${monthLabel(monthOf(b.date))}` : (b?.id ?? '');
export const batchRefShort = (b) => b?.docType ? `${b.docType}${b.docNum || ''}` : (b?.id ?? '');

// Próximo id interno livre (LOTE-0001...). O id não muda nunca e não se repete após exclusões.
export const nextBatchId = () => {
    let seq = Math.max(1, Number(state.nextBatchSeq) || 1);
    const ids = new Set(state.batches.map(b => b.id));
    while (ids.has(`LOTE-${padSeq(seq)}`)) seq++;
    return { id: `LOTE-${padSeq(seq)}`, seq };
};

// ---------- Situação ----------
// Só lote atualizado entra nos relatórios, na conciliação e na alocação. Lote antigo (sem status) = atualizado.
export const isPosted = (b) => b.status !== 'aberto';
export const postedBatches = () => state.batches.filter(isPosted);

// ---------- Meses fechados ----------
export const isMonthClosed = (date) => !!date && (state.closedMonths || []).includes(monthOf(date));
export const closedMsg = (date) => `O mês ${monthLabel(monthOf(date))} está fechado. Reabra o mês em Fechamento de Mês para alterar.`;

// ---------- Alocação ----------
export const hasAllocatedEntries = (b) => b.entries.some(e => e.allocs?.length);
// Conciliação feita contra o extrato (conjunto): trava o lote como a alocação
export const hasReconSets = (b) => b.entries.some(e => e.recSet);

// ---------- Tipos de subconta (CHAR_2 do AASI) ----------
export const SUB_TYPES = {
    FUNC: 'Funcionário',
    FORN: 'Fornecedor',
    CLIE: 'Cliente',
    DIV: 'Diversos',
    ENTI: 'Entidade',
    CTB: 'Conta bancária',
    DEPTO: 'Departamento',
};
export const subTypeName = (t) => SUB_TYPES[t] || t || '';
