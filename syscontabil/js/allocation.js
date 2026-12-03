// Alocação de pendências (como a tela de Alocação do AASI).
//
// Nas contas de alocação (adiantamentos, fornecedores, depósitos não identificados...)
// cada débito precisa ser "casado" com o(s) crédito(s) que o baixam. Um conjunto de
// alocação (AL-0001...) reúne partidas da MESMA conta/subconta e do MESMO departamento
// cuja soma é zero. O que não está alocado é a pendência em aberto, com vencimento.
// Só lotes atualizados entram. Partida alocada trava a edição/exclusão do lote.
import { state } from './state.js';
import { toCents, formatCents, formatDateBR, escapeHtml, todayISO, padSeq } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistBatch, persistState } from './workspaces.js';
import { getAccount, displayCode, codeFromInput, isSelfOrDescendant, isDebitNature, getAccountName } from './accounts.js';
import { getCostCenterName } from './costCenters.js';
import { postedBatches, batchRef } from './batchMeta.js';
import { fillSubAccountSelect } from './reports.js';

const sel = { conta: '', sub: '', cc: '', show: 'abertos' };
const selected = new Set();   // `${batchId}|${index}`
let lastItems = [];

const keyOf = (batch, index) => `${batch.id}|${index}`;
const signed = (e) => (e.type === 'D' ? 1 : -1) * toCents(e.value);
const sortChrono = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt - b.createdAt) || a.id.localeCompare(b.id);

// Partidas da conta selecionada (filtros de subconta e departamento)
const collect = () => {
    const list = [];
    if (!sel.conta) return list;
    for (const batch of postedBatches().sort(sortChrono)) {
        batch.entries.forEach((entry, index) => {
            if (!isSelfOrDescendant(entry.accountCode, sel.conta)) return;
            if (sel.sub && entry.accountCode !== sel.sub) return;
            if (sel.cc && entry.ccId !== sel.cc) return;
            list.push({ batch, entry, index, key: keyOf(batch, index) });
        });
    }
    return list;
};

// Valor na natureza da conta: "1.234,56 D"
const withSuffix = (cents) => cents === 0 ? formatCents(0) : `${formatCents(Math.abs(cents))} ${cents > 0 ? 'D' : 'C'}`;

export const initAlocacao = () => {
    const ccSel = document.getElementById('aloc-cc');
    ccSel.innerHTML = '<option value="">Todos os departamentos</option>' + state.costCenters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} - ${escapeHtml(c.name)}</option>`).join('');
    if (sel.cc && !state.costCenters.some(c => c.id === sel.cc)) sel.cc = '';
    ccSel.value = sel.cc;
    const hasAlloc = state.accounts.some(a => a.alloc && !a.sub);
    document.getElementById('aloc-empty-plan').classList.toggle('hidden', hasAlloc);
    renderAlocacao();
};

export const setAlocacaoAccount = (text) => {
    const acc = getAccount(codeFromInput(text));
    if (acc && !acc.alloc) {
        showToast(`${acc.code} não é conta de alocação. Marque a regra "Conta de alocação" no Plano de Contas, se precisar.`, 'error');
    }
    sel.conta = acc && acc.alloc ? acc.code : '';
    sel.sub = '';
    selected.clear();
    if (sel.conta) document.getElementById('aloc-acc').value = `${acc.code} - ${acc.name}`;
    fillSubAccountSelect(document.getElementById('aloc-sub'), sel.conta, { allLabel: 'Todas as subcontas' });
    renderAlocacao();
};
export const setAlocacaoSub = (value) => { sel.sub = value || ''; selected.clear(); renderAlocacao(); };
export const setAlocacaoCc = (value) => { sel.cc = value || ''; selected.clear(); renderAlocacao(); };
export const setAlocacaoShow = (value) => { sel.show = value; renderAlocacao(); };

export const toggleAllocSelect = (key, checked) => {
    if (checked) selected.add(key); else selected.delete(key);
    updateSelectionBar();
};

export const clearAllocSelection = () => { selected.clear(); renderAlocacao(); };

const selectedItems = () => lastItems.filter(x => selected.has(x.key) && !x.entry.allocSet);

const updateSelectionBar = () => {
    const items = selectedItems();
    let d = 0, c = 0;
    for (const { entry } of items) (entry.type === 'D' ? (d += toCents(entry.value)) : (c += toCents(entry.value)));
    const diff = d - c;
    document.getElementById('aloc-sel-info').innerHTML = items.length
        ? `${items.length} selecionada(s) · Débitos <b>${formatCents(d)}</b> · Créditos <b>${formatCents(c)}</b> · Diferença <b class="${diff === 0 ? 'text-ok' : 'text-danger'}">${diff === 0 ? 'zero ✓' : withSuffix(diff)}</b>`
        : 'Marque as partidas que se baixam (débitos e créditos com soma zero) e clique em Alocar.';
    document.getElementById('aloc-btn').disabled = !(items.length >= 2 && diff === 0);
};

export const renderAlocacao = () => {
    const acc = getAccount(sel.conta);
    const area = document.getElementById('aloc-content-area');
    if (!acc) { area.classList.add('hidden'); return; }
    area.classList.remove('hidden');

    const all = collect();
    const today = todayISO();
    const open = all.filter(x => !x.entry.allocSet);
    const openBal = open.reduce((s, x) => s + signed(x.entry), 0);
    const overdue = open.filter(x => x.entry.due && x.entry.due < today);
    const overdueBal = overdue.reduce((s, x) => s + signed(x.entry), 0);
    const sets = new Set(all.filter(x => x.entry.allocSet).map(x => x.entry.allocSet));

    document.getElementById('aloc-acc-info').innerText = `Conta ${acc.code} - ${acc.name}${sel.sub ? ` · Subconta ${displayCode(sel.sub)} - ${getAccountName(sel.sub)}` : ''} · ${sel.cc ? `Departamento ${sel.cc}` : 'Todos os departamentos'} · Natureza ${isDebitNature(acc) ? 'devedora' : 'credora'}`;
    document.getElementById('aloc-saldo').innerText = withSuffix(openBal);
    document.getElementById('aloc-abertos').innerText = String(open.length);
    const ovEl = document.getElementById('aloc-vencido');
    ovEl.innerText = overdue.length ? `${withSuffix(overdueBal)} (${overdue.length})` : '--';
    ovEl.classList.toggle('text-danger', overdue.length > 0);
    document.getElementById('aloc-conjuntos').innerText = String(sets.size);

    lastItems = all.filter(x => sel.show === 'todos' || (sel.show === 'abertos' ? !x.entry.allocSet : !!x.entry.allocSet));
    for (const k of [...selected]) if (!lastItems.some(x => x.key === k && !x.entry.allocSet)) selected.delete(k);

    const tbody = document.getElementById('aloc-tbody');
    tbody.innerHTML = lastItems.length === 0
        ? `<tr><td colspan="10" class="empty">${all.length ? (sel.show === 'abertos' ? 'Nenhuma pendência em aberto ✓' : 'Nenhuma partida com esse filtro.') : 'Nenhum lançamento atualizado nesta conta.'}</td></tr>`
        : lastItems.map(({ batch, entry, key }) => {
            const cents = toCents(entry.value);
            const allocated = !!entry.allocSet;
            const late = !allocated && entry.due && entry.due < today;
            const status = allocated
                ? `<span class="badge badge-green" title="Alocada em ${new Date(entry.allocAt || 0).toLocaleDateString('pt-BR')}">${escapeHtml(entry.allocSet)}</span> <button class="icon-btn" title="Desalocar o conjunto ${escapeHtml(entry.allocSet)}" onclick="unallocateSet('${escapeHtml(entry.allocSet)}')"><i data-lucide="unlink" class="w-4 h-4"></i></button>`
                : `<span class="badge ${late ? 'badge-red' : 'badge-orange'}">${late ? 'vencida' : 'em aberto'}</span>`;
            return `
                <tr class="${allocated ? 'row-reconciled' : ''}">
                    <td class="text-center">${allocated ? '' : `<input type="checkbox" class="chk" ${selected.has(key) ? 'checked' : ''} onchange="toggleAllocSelect('${escapeHtml(key)}', this.checked)">`}</td>
                    <td>${formatDateBR(batch.date)}</td>
                    <td class="font-mono whitespace-nowrap" title="${escapeHtml(batch.id)}">${escapeHtml(batchRef(batch))}</td>
                    <td class="font-mono text-xs" title="${escapeHtml(getAccountName(entry.accountCode))}">${entry.accountCode !== sel.conta ? escapeHtml(displayCode(entry.accountCode)) : '--'}</td>
                    <td class="muted text-xs" title="${escapeHtml(getCostCenterName(entry.ccId))}">${escapeHtml(entry.ccId)}</td>
                    <td class="text-sm">${escapeHtml(entry.memo || batch.description)}</td>
                    <td class="text-xs ${late ? 'text-danger' : ''}">${entry.due ? formatDateBR(entry.due) : ''}</td>
                    <td class="text-right">${entry.type === 'D' ? formatCents(cents) : ''}</td>
                    <td class="text-right">${entry.type === 'C' ? formatCents(cents) : ''}</td>
                    <td class="text-center whitespace-nowrap">${status}</td>
                </tr>`;
        }).join('');

    document.getElementById('aloc-count').innerText = `${lastItems.length} partida(s) · ${open.length} em aberto · ${sets.size} conjunto(s) alocado(s)`;
    updateSelectionBar();
    refreshIcons();
};

// Próximo número de conjunto livre
const nextSetId = () => {
    const used = new Set();
    for (const b of state.batches) for (const e of b.entries) if (e.allocSet) used.add(e.allocSet);
    let seq = Math.max(1, Number(state.nextAllocSeq) || 1);
    while (used.has(`AL-${padSeq(seq)}`)) seq++;
    state.nextAllocSeq = seq + 1;
    return `AL-${padSeq(seq)}`;
};

// Valida e grava um conjunto. Retorna o id ou '' (com o motivo em toast).
const allocate = (items, { silent = false } = {}) => {
    const fail = (msg) => { if (!silent) showToast(msg, 'error'); return ''; };
    if (items.length < 2) return fail('Selecione ao menos duas partidas (um débito e um crédito).');
    if (items.some(x => x.entry.allocSet)) return fail('Há partida já alocada na seleção.');
    const codes = new Set(items.map(x => x.entry.accountCode));
    const ccs = new Set(items.map(x => x.entry.ccId));
    if (codes.size > 1) return fail('Só se alocam partidas da mesma subconta. Filtre por subconta e selecione de novo.');
    if (ccs.size > 1) return fail('A alocação não cruza departamentos (como no AASI): selecione partidas do mesmo departamento.');
    const sum = items.reduce((s, x) => s + signed(x.entry), 0);
    if (sum !== 0) return fail(`A soma não fecha: diferença de ${withSuffix(sum)}.`);
    const id = nextSetId();
    const at = Date.now();
    for (const { entry } of items) { entry.allocSet = id; entry.allocAt = at; }
    return id;
};

const persistTouched = async (items) => {
    const touched = new Map(items.map(x => [x.batch.id, x.batch]));
    for (const b of touched.values()) await persistBatch(b);
    persistState();
};

export const allocateSelected = async () => {
    const items = selectedItems();
    const id = allocate(items);
    if (!id) return;
    selected.clear();
    renderAlocacao();
    await persistTouched(items);
    showToast(`Conjunto ${id} alocado com ${items.length} partida(s).`);
};

// Casa automaticamente débito x crédito de mesmo valor, mesma subconta e departamento (1 para 1, por data)
export const autoAllocatePairs = () => {
    const open = lastItems.filter(x => !x.entry.allocSet);
    const groups = new Map();
    for (const x of open) {
        const k = `${x.entry.accountCode}|${x.entry.ccId}|${toCents(x.entry.value)}`;
        if (!groups.has(k)) groups.set(k, { D: [], C: [] });
        groups.get(k)[x.entry.type].push(x);
    }
    const pairs = [];
    for (const g of groups.values()) for (let i = 0; i < Math.min(g.D.length, g.C.length); i++) pairs.push([g.D[i], g.C[i]]);
    if (pairs.length === 0) { showToast('Nenhum par de mesmo valor (débito × crédito) em aberto nesta seleção.', 'error'); return; }
    showConfirm(`Encontrados ${pairs.length} par(es) de débito × crédito de mesmo valor, na mesma subconta e departamento. Alocar cada par como um conjunto?`, async () => {
        const done = [];
        for (const p of pairs) if (allocate(p, { silent: true })) done.push(...p);
        selected.clear();
        renderAlocacao();
        await persistTouched(done);
        showToast(`${done.length / 2} par(es) alocado(s).`);
    });
};

export const unallocateSet = (setId) => {
    const items = [];
    for (const batch of state.batches) batch.entries.forEach((entry, index) => { if (entry.allocSet === setId) items.push({ batch, entry, index }); });
    if (!items.length) return;
    showConfirm(`Desalocar o conjunto ${setId} (${items.length} partidas)? Elas voltam a ficar em aberto.`, async () => {
        for (const { entry } of items) { delete entry.allocSet; delete entry.allocAt; }
        renderAlocacao();
        await persistTouched(items);
        showToast(`Conjunto ${setId} desalocado.`);
    });
};
