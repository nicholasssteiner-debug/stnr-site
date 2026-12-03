// Fechamento de mês (como o período do AASI): mês fechado não aceita lançamento,
// edição, exclusão, atualização nem estorno. Só se fecha mês sem lotes abertos.
import { state } from './state.js';
import { toCents, formatCents, todayISO, escapeHtml } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistState } from './workspaces.js';
import { isPosted, monthLabel } from './batchMeta.js';

const monthsInUse = () => {
    const set = new Set([todayISO().slice(0, 7), ...(state.closedMonths || [])]);
    for (const b of state.batches) if (b.date) set.add(b.date.slice(0, 7));
    return [...set].sort().reverse();
};

export const renderPeriodos = () => {
    const tbody = document.getElementById('periodos-tbody');
    const closed = new Set(state.closedMonths || []);
    tbody.innerHTML = monthsInUse().map(ym => {
        const batches = state.batches.filter(b => (b.date || '').startsWith(ym));
        const open = batches.filter(b => !isPosted(b)).length;
        const total = batches.filter(isPosted).reduce((s, b) => s + b.entries.filter(e => e.type === 'D').reduce((t, e) => t + toCents(e.value), 0), 0);
        const isClosed = closed.has(ym);
        const action = isClosed
            ? `<button class="btn btn-ghost btn-sm" onclick="reopenMonth('${ym}')"><i data-lucide="lock-open" class="w-4 h-4"></i> Reabrir</button>`
            : `<button class="btn btn-primary btn-sm" onclick="closeMonth('${ym}')" ${open ? `disabled title="Há ${open} lote(s) aberto(s): atualize ou exclua antes de fechar"` : ''}><i data-lucide="lock" class="w-4 h-4"></i> Fechar</button>`;
        return `
            <tr>
                <td class="font-semibold">${escapeHtml(monthLabel(ym))}</td>
                <td class="text-center">${batches.length}</td>
                <td class="text-center ${open ? 'text-warn font-semibold' : 'muted'}">${open}</td>
                <td class="text-right">${formatCents(total)}</td>
                <td class="text-center"><span class="badge ${isClosed ? 'badge-gray' : 'badge-green'}">${isClosed ? 'fechado' : 'aberto'}</span></td>
                <td class="text-center">${action}</td>
            </tr>`;
    }).join('');
    refreshIcons();
};

export const closeMonth = (ym) => {
    const open = state.batches.filter(b => (b.date || '').startsWith(ym) && !isPosted(b)).length;
    if (open) { showToast(`Há ${open} lote(s) aberto(s) em ${monthLabel(ym)}: atualize ou exclua antes de fechar.`, 'error'); return; }
    showConfirm(`Fechar ${monthLabel(ym)}? Os lotes do mês ficam travados (sem lançar, editar, excluir ou estornar) até o mês ser reaberto.`, () => {
        state.closedMonths = [...new Set([...(state.closedMonths || []), ym])].sort();
        persistState();
        renderPeriodos();
        showToast(`Mês ${monthLabel(ym)} fechado.`);
    });
};

export const reopenMonth = (ym) => {
    showConfirm(`Reabrir ${monthLabel(ym)}? Os lotes do mês voltam a aceitar alterações.`, () => {
        state.closedMonths = (state.closedMonths || []).filter(m => m !== ym);
        persistState();
        renderPeriodos();
        showToast(`Mês ${monthLabel(ym)} reaberto.`);
    });
};
