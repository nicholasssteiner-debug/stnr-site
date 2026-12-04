// Alocação de pendências (como a tela de Alocação do AASI).
//
// Nas contas de alocação (adiantamentos, fornecedores, depósitos não identificados...)
// cada débito precisa ser "casado" com o(s) crédito(s) que o baixam. Um conjunto de
// alocação (AL-0001...) reúne partidas da MESMA conta/subconta e do MESMO departamento
// cuja soma alocada é zero. Como no AASI, a alocação pode ser PARCIAL: uma partida pode
// entrar em vários conjuntos com partes do seu valor; o que sobra continua em aberto.
//
// Na partida: allocs = [{ set, cents, at }], cents com o sinal da partida (débito +, crédito −).
// Só lotes atualizados entram. Partida alocada trava a edição/exclusão do lote.
import { state } from './state.js';
import { toCents, formatCents, formatCentsPlain, formatDateBR, escapeHtml, todayISO, padSeq, applyMoneyMask } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistBatch, persistState } from './workspaces.js';
import { getAccount, displayCode, codeFromInput, isSelfOrDescendant, isDebitNature, getAccountName } from './accounts.js';
import { getCostCenterName } from './costCenters.js';
import { postedBatches, batchRef } from './batchMeta.js';
import { fillSubAccountSelect } from './reports.js';

const sel = { conta: '', sub: '', cc: '', show: 'abertos' };
const selected = new Map();   // `${batchId}|${index}` -> valor a alocar (centavos, positivo)
let lastItems = [];

const keyOf = (batch, index) => `${batch.id}|${index}`;
const signedCents = (e) => (e.type === 'D' ? 1 : -1) * toCents(e.value);
const allocatedCents = (e) => (e.allocs || []).reduce((s, a) => s + a.cents, 0);
export const openCents = (e) => signedCents(e) - allocatedCents(e);   // mesmo sinal da partida (ou 0)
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

// Valor com sinal → "1.234,56 D" / "1.234,56 C"
const withSuffix = (cents) => cents === 0 ? formatCents(0) : `${formatCents(Math.abs(cents))} ${cents > 0 ? 'D' : 'C'}`;

export const initAlocacao = () => {
    const ccSel = document.getElementById('aloc-cc');
    ccSel.innerHTML = '<option value="">Todos os departamentos</option>' + state.costCenters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} - ${escapeHtml(c.name)}</option>`).join('');
    if (sel.cc && !state.costCenters.some(c => c.id === sel.cc)) sel.cc = '';
    ccSel.value = sel.cc;
    document.getElementById('aloc-empty-plan').classList.toggle('hidden', state.accounts.some(a => a.alloc && !a.sub));
    renderAlocacao();
};

export const setAlocacaoAccount = (text) => {
    const acc = getAccount(codeFromInput(text));
    if (acc && !acc.alloc) showToast(`${acc.code} não é conta de alocação. Marque a regra "Conta de alocação" no Plano de Contas, se precisar.`, 'error');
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

const itemByKey = (key) => lastItems.find(x => x.key === key);

export const toggleAllocSelect = (key, checked) => {
    const it = itemByKey(key);
    if (!it) return;
    if (checked) selected.set(key, Math.abs(openCents(it.entry))); else selected.delete(key);
    renderAlocacao();
};

// Valor a alocar digitado na linha (alocação parcial)
export const onAllocAmountInput = (key, input) => {
    const it = itemByKey(key);
    if (!it) return;
    let cents = applyMoneyMask(input);
    const max = Math.abs(openCents(it.entry));
    if (cents > max) { cents = max; input.value = formatCentsPlain(max); showToast(`O valor a alocar não pode passar do saldo em aberto da partida (${formatCents(max)}).`, 'error'); }
    selected.set(key, cents);
    updateSelectionBar();
};

export const clearAllocSelection = () => { selected.clear(); renderAlocacao(); };

// Itens selecionados com o valor a alocar já com sinal
const selectedItems = () => lastItems
    .filter(x => selected.has(x.key) && openCents(x.entry) !== 0)
    .map(x => ({ ...x, cents: Math.sign(openCents(x.entry)) * (selected.get(x.key) || 0) }));

const updateSelectionBar = () => {
    const items = selectedItems();
    let d = 0, c = 0;
    for (const x of items) (x.cents > 0 ? (d += x.cents) : (c -= x.cents));
    const diff = d - c;
    document.getElementById('aloc-sel-info').innerHTML = items.length
        ? `${items.length} selecionada(s) · Débitos <b>${formatCents(d)}</b> · Créditos <b>${formatCents(c)}</b> · Diferença <b class="${diff === 0 ? 'text-ok' : 'text-danger'}">${diff === 0 ? 'zero ✓' : withSuffix(diff)}</b>`
        : 'Marque as partidas que se baixam e clique em Alocar. Para alocar só parte de uma partida, mude o valor "A alocar" dela.';
    document.getElementById('aloc-btn').disabled = !(items.length >= 2 && diff === 0 && items.every(x => x.cents !== 0));
    document.getElementById('aloc-partial-btn').classList.toggle('hidden', !(items.length >= 2 && diff !== 0));
};

export const renderAlocacao = () => {
    const acc = getAccount(sel.conta);
    const area = document.getElementById('aloc-content-area');
    if (!acc) { area.classList.add('hidden'); return; }
    area.classList.remove('hidden');

    const all = collect();
    const today = todayISO();
    const open = all.filter(x => openCents(x.entry) !== 0);
    const openBal = open.reduce((s, x) => s + openCents(x.entry), 0);
    const overdue = open.filter(x => x.entry.due && x.entry.due < today);
    const overdueBal = overdue.reduce((s, x) => s + openCents(x.entry), 0);
    const sets = new Set(all.flatMap(x => (x.entry.allocs || []).map(a => a.set)));

    document.getElementById('aloc-acc-info').innerText = `Conta ${acc.code} - ${acc.name}${sel.sub ? ` · Subconta ${displayCode(sel.sub)} - ${getAccountName(sel.sub)}` : ''} · ${sel.cc ? `Departamento ${sel.cc}` : 'Todos os departamentos'} · Natureza ${isDebitNature(acc) ? 'devedora' : 'credora'}`;
    document.getElementById('aloc-saldo').innerText = withSuffix(openBal);
    document.getElementById('aloc-abertos').innerText = String(open.length);
    const ovEl = document.getElementById('aloc-vencido');
    ovEl.innerText = overdue.length ? `${withSuffix(overdueBal)} (${overdue.length})` : '--';
    ovEl.classList.toggle('text-danger', overdue.length > 0);
    document.getElementById('aloc-conjuntos').innerText = String(sets.size);

    lastItems = all.filter(x => sel.show === 'todos'
        || (sel.show === 'abertos' ? openCents(x.entry) !== 0 : (x.entry.allocs || []).length > 0));
    for (const k of [...selected.keys()]) {
        const it = itemByKey(k);
        if (!it || openCents(it.entry) === 0) selected.delete(k);
    }

    const tbody = document.getElementById('aloc-tbody');
    tbody.innerHTML = lastItems.length === 0
        ? `<tr><td colspan="11" class="empty">${all.length ? (sel.show === 'abertos' ? 'Nenhuma pendência em aberto ✓' : 'Nenhuma partida com esse filtro.') : 'Nenhum lançamento atualizado nesta conta.'}</td></tr>`
        : lastItems.map(({ batch, entry, key }) => {
            const cents = toCents(entry.value);
            const openAbs = Math.abs(openCents(entry));
            const allocs = entry.allocs || [];
            const late = openAbs > 0 && entry.due && entry.due < today;
            const isSel = selected.has(key);
            const setBadges = allocs.map(a => `<span class="badge badge-green" title="${formatCents(Math.abs(a.cents))} alocado em ${new Date(a.at || 0).toLocaleDateString('pt-BR')}">${escapeHtml(a.set)}</span><button class="icon-btn" title="Desalocar o conjunto ${escapeHtml(a.set)}" onclick="unallocateSet('${escapeHtml(a.set)}')"><i data-lucide="unlink" class="w-3.5 h-3.5"></i></button>`).join(' ');
            const status = openAbs === 0 ? '' : allocs.length
                ? '<span class="badge badge-blue" title="Parte do valor já foi alocada">parcial</span>'
                : `<span class="badge ${late ? 'badge-red' : 'badge-orange'}">${late ? 'vencida' : 'em aberto'}</span>`;
            return `
                <tr class="${openAbs === 0 ? 'row-reconciled' : ''}">
                    <td class="text-center">${openAbs === 0 ? '' : `<input type="checkbox" class="chk" ${isSel ? 'checked' : ''} onchange="toggleAllocSelect('${escapeHtml(key)}', this.checked)">`}</td>
                    <td>${formatDateBR(batch.date)}</td>
                    <td class="font-mono whitespace-nowrap" title="${escapeHtml(batch.id)}">${escapeHtml(batchRef(batch))}</td>
                    <td class="font-mono text-xs" title="${escapeHtml(getAccountName(entry.accountCode))}">${entry.accountCode !== sel.conta ? escapeHtml(displayCode(entry.accountCode)) : '--'}</td>
                    <td class="muted text-xs" title="${escapeHtml(getCostCenterName(entry.ccId))}">${escapeHtml(entry.ccId)}</td>
                    <td class="text-sm">${escapeHtml(entry.memo || batch.description)}</td>
                    <td class="text-xs ${late ? 'text-danger' : ''}">${entry.due ? formatDateBR(entry.due) : ''}</td>
                    <td class="text-right whitespace-nowrap">${formatCents(cents)} <span class="badge ${entry.type === 'D' ? 'badge-blue' : 'badge-orange'}">${entry.type}</span></td>
                    <td class="text-right whitespace-nowrap ${openAbs && openAbs !== cents ? 'text-warn' : ''}">${openAbs ? formatCents(openAbs) : '--'}</td>
                    <td>${isSel ? `<input type="text" inputmode="numeric" class="input text-right money py-1" value="${formatCentsPlain(selected.get(key) || 0)}" oninput="onAllocAmountInput('${escapeHtml(key)}', this)" title="Valor a alocar (menor que o aberto = alocação parcial)">` : ''}</td>
                    <td class="whitespace-nowrap">${setBadges} ${status}</td>
                </tr>`;
        }).join('');

    document.getElementById('aloc-count').innerText = `${lastItems.length} partida(s) · ${open.length} com saldo em aberto · ${sets.size} conjunto(s) alocado(s)`;
    updateSelectionBar();
    refreshIcons();
};

// Ajusta a seleção para fechar: reduz a maior partida do lado que sobra (alocação parcial)
export const balanceAllocSelection = () => {
    const items = selectedItems();
    const diff = items.reduce((s, x) => s + x.cents, 0);
    if (diff === 0) return;
    const side = items.filter(x => Math.sign(x.cents) === Math.sign(diff)).sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents));
    const target = side.find(x => Math.abs(x.cents) > Math.abs(diff));
    if (!target) { showToast('Nenhuma partida do lado que sobra é maior que a diferença: ajuste os valores à mão.', 'error'); return; }
    selected.set(target.key, Math.abs(target.cents) - Math.abs(diff));
    renderAlocacao();
    showToast(`A partida de ${formatDateBR(target.batch.date)} ficará alocada em ${formatCents(selected.get(target.key))}; o restante continua em aberto.`);
};

// Próximo número de conjunto livre
const nextSetId = () => {
    const used = new Set();
    for (const b of state.batches) for (const e of b.entries) for (const a of e.allocs || []) used.add(a.set);
    let seq = Math.max(1, Number(state.nextAllocSeq) || 1);
    while (used.has(`AL-${padSeq(seq)}`)) seq++;
    state.nextAllocSeq = seq + 1;
    return `AL-${padSeq(seq)}`;
};

// Valida e grava um conjunto. items: [{ entry, cents (com sinal) }]. Retorna o id ou ''.
const allocate = (items, { silent = false } = {}) => {
    const fail = (msg) => { if (!silent) showToast(msg, 'error'); return ''; };
    if (items.length < 2) return fail('Selecione ao menos duas partidas (um débito e um crédito).');
    if (new Set(items.map(x => x.entry.accountCode)).size > 1) return fail('Só se alocam partidas da mesma subconta. Filtre por subconta e selecione de novo.');
    if (new Set(items.map(x => x.entry.ccId)).size > 1) return fail('A alocação não cruza departamentos (como no AASI): selecione partidas do mesmo departamento.');
    for (const x of items) {
        if (!x.cents) return fail('Há partida selecionada com valor a alocar zerado.');
        if (Math.abs(x.cents) > Math.abs(openCents(x.entry))) return fail('Há partida com valor a alocar maior que o saldo em aberto.');
    }
    const sum = items.reduce((s, x) => s + x.cents, 0);
    if (sum !== 0) return fail(`A soma não fecha: diferença de ${withSuffix(sum)}.`);
    const id = nextSetId();
    const at = Date.now();
    for (const x of items) x.entry.allocs = [...(x.entry.allocs || []), { set: id, cents: x.cents, at }];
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
    const partial = items.filter(x => openCents(x.entry) !== 0).length;
    selected.clear();
    renderAlocacao();
    await persistTouched(items);
    showToast(`Conjunto ${id} alocado com ${items.length} partida(s)${partial ? ` · ${partial} ficou(aram) com saldo em aberto (alocação parcial)` : ''}.`);
};

// Casa automaticamente débito x crédito de mesmo saldo em aberto, mesma subconta e departamento (1 para 1, por data)
export const autoAllocatePairs = () => {
    const open = lastItems.filter(x => openCents(x.entry) !== 0);
    const groups = new Map();
    for (const x of open) {
        const k = `${x.entry.accountCode}|${x.entry.ccId}|${Math.abs(openCents(x.entry))}`;
        if (!groups.has(k)) groups.set(k, { D: [], C: [] });
        groups.get(k)[openCents(x.entry) > 0 ? 'D' : 'C'].push(x);
    }
    const pairs = [];
    for (const g of groups.values()) for (let i = 0; i < Math.min(g.D.length, g.C.length); i++) pairs.push([g.D[i], g.C[i]]);
    if (pairs.length === 0) { showToast('Nenhum par de mesmo valor em aberto (débito × crédito) nesta seleção.', 'error'); return; }
    showConfirm(`Encontrados ${pairs.length} par(es) de débito × crédito com o mesmo saldo em aberto, na mesma subconta e departamento. Alocar cada par como um conjunto?`, async () => {
        const done = [];
        for (const p of pairs) {
            const items = p.map(x => ({ ...x, cents: openCents(x.entry) }));
            if (allocate(items, { silent: true })) done.push(...items);
        }
        selected.clear();
        renderAlocacao();
        await persistTouched(done);
        showToast(`${done.length / 2} par(es) alocado(s).`);
    });
};

export const unallocateSet = (setId) => {
    const items = [];
    for (const batch of state.batches) batch.entries.forEach((entry, index) => { if ((entry.allocs || []).some(a => a.set === setId)) items.push({ batch, entry, index }); });
    if (!items.length) return;
    showConfirm(`Desalocar o conjunto ${setId} (${items.length} partidas)? Os valores voltam a ficar em aberto.`, async () => {
        for (const { entry } of items) {
            entry.allocs = entry.allocs.filter(a => a.set !== setId);
            if (!entry.allocs.length) delete entry.allocs;
        }
        renderAlocacao();
        await persistTouched(items);
        showToast(`Conjunto ${setId} desalocado.`);
    });
};
