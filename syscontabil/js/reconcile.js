// Conciliação (como a do AASI): o extrato da conta (banco, aplicação, fatura do cartão...)
// é importado (OFX/CSV) ou digitado, e cada conjunto de conciliação (CO-0001...) casa
// partidas do razão com itens do extrato cuja soma é zero:
//     Σ partidas (débito +, crédito −) − Σ itens do extrato (+ entrada/débito, − saída/crédito) = 0
// Um conjunto fica em uma só conta/subconta e um só departamento. O que sobra dos dois lados
// é a pendência: lançado e não está no extrato, ou está no extrato e não foi lançado.
//
// Partida conciliada: reconciled + recSet (o lote fica travado). Partida com `reconciled`
// sem `recSet` é marcação da versão anterior (sem extrato) e pode ser desmarcada.
import { state } from './state.js';
import { toCents, fromCents, formatCents, formatCentsPlain, formatDateBR, escapeHtml, padSeq, todayISO, applyMoneyMask } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistBatch, persistStatement, removeStatement, persistState } from './workspaces.js';
import { getAccount, hasChildren, isDebitNature, codeFromInput, getStandardAccounts, getSubAccounts, displayCode, isPostingAccount, isSelfOrDescendant } from './accounts.js';
import { getCostCenterName } from './costCenters.js';
import { postedBatches, batchRef } from './batchMeta.js';
import { period, periodLabel, refreshCcSelectors, fillSubAccountSelect } from './reports.js';
import { parseStatementFile, decodeFile } from './statementImport.js';

const sel = { conta: '', sub: '' };
const view = { filter: 'pendentes' };
const selL = new Set();   // `${batchId}|${index}`
const selS = new Set();   // id do item do extrato
let ledger = [], stmt = [];

const DAY = 86400000;
const signed = (e) => (e.type === 'D' ? 1 : -1) * toCents(e.value);
const withSuffix = (cents) => cents === 0 ? formatCents(0) : `${formatCents(Math.abs(cents))} ${cents > 0 ? 'D' : 'C'}`;
const inPeriod = (date) => (!period.from || date >= period.from) && (!period.to || date <= period.to);
const untilEnd = (date) => !period.to || date <= period.to;
const sortChrono = (a, b) => (a.date || '').localeCompare(b.date || '') || String(a.key).localeCompare(String(b.key));

// Conta do último nível escolhida (a própria conta ou a subconta)
const targetCode = () => {
    const code = sel.sub || sel.conta;
    return code && getAccount(code) && !hasChildren(code) ? code : '';
};

// Departamento do extrato: o selecionado; com um só centro de custo, ele
const stmtCc = () => period.cc || (state.costCenters.length === 1 ? state.costCenters[0].id : '');

const collect = () => {
    const code = targetCode();
    ledger = []; stmt = [];
    if (!code) return;
    for (const batch of postedBatches()) batch.entries.forEach((entry, index) => {
        if (entry.accountCode !== code || (period.cc && entry.ccId !== period.cc)) return;
        ledger.push({ batch, entry, index, key: `${batch.id}|${index}`, date: batch.date, cents: signed(entry), rec: !!entry.reconciled });
    });
    for (const s of state.statements || []) {
        if (s.accountCode !== code || (period.cc && s.ccId !== period.cc)) continue;
        for (const item of s.items) stmt.push({ stmt: s, item, key: item.id, date: item.date, cents: toCents(item.value), rec: !!item.recSet });
    }
    ledger.sort(sortChrono); stmt.sort(sortChrono);
};

const visible = (x) => view.filter === 'pendentes' ? (!x.rec && untilEnd(x.date))
    : view.filter === 'conciliadas' ? (x.rec && inPeriod(x.date))
    : (inPeriod(x.date) || (!x.rec && untilEnd(x.date)));

// ---------- Seleção de conta ----------
const conciliableContas = () => getStandardAccounts().filter(a => isPostingAccount(a.code));

export const initConciliacao = () => {
    refreshCcSelectors();
    document.getElementById('conc-period-label').innerText = periodLabel();
    document.getElementById('dl-contas-conc').innerHTML = conciliableContas()
        .map(a => `<option value="${escapeHtml(`${a.code} - ${a.name}`)}${getSubAccounts(a.code).length ? ' (com subcontas)' : ''}"></option>`).join('');
    renderConciliacao();
};

export const setConciliacaoAccount = (text) => {
    const acc = getAccount(codeFromInput(text));
    sel.conta = acc ? acc.code : '';
    sel.sub = '';
    selL.clear(); selS.clear();
    if (acc) document.getElementById('conc-acc-select').value = `${acc.code} - ${acc.name}`;
    else if (text.trim()) showToast('Conta não encontrada.', 'error');
    fillSubAccountSelect(document.getElementById('conc-sub-select'), sel.conta, { allLabel: 'Selecione a subconta...' });
    if (acc && hasChildren(acc.code)) showToast(`${acc.code} tem subcontas: escolha a subconta para conciliar.`, 'error');
    renderConciliacao();
};

export const setConciliacaoSub = (value) => { sel.sub = value || ''; selL.clear(); selS.clear(); renderConciliacao(); };
export const setConciliacaoFilter = (value) => { view.filter = value; renderConciliacao(); };

// ---------- Tela ----------
const recBadge = (setId) => `<span class="badge badge-green">${escapeHtml(setId)}</span><button class="icon-btn" title="Desfazer o conjunto ${escapeHtml(setId)}" onclick="undoRecSet('${escapeHtml(setId)}')"><i data-lucide="unlink" class="w-3.5 h-3.5"></i></button>`;

export const renderConciliacao = () => {
    const code = targetCode();
    const acc = getAccount(code);
    const area = document.getElementById('conc-content-area');
    if (!acc) { area.classList.add('hidden'); return; }
    area.classList.remove('hidden');
    collect();

    document.getElementById('conc-acc-info').innerText =
        `${acc.sub ? `Subconta ${acc.sub} de ${acc.parent}` : `Conta ${acc.code}`} - ${acc.name} · Natureza ${isDebitNature(acc) ? 'devedora' : 'credora'} · ${periodLabel()}`;

    // Resumo até a data final
    const L = ledger.filter(x => untilEnd(x.date)), S = stmt.filter(x => untilEnd(x.date));
    const sum = (arr) => arr.reduce((s, x) => s + x.cents, 0);
    const book = sum(L), ext = sum(S);
    const pendL = L.filter(x => !x.rec), pendS = S.filter(x => !x.rec);
    const check = (book - sum(pendL)) - (ext - sum(pendS));
    document.getElementById('conc-saldo-contabil').innerText = withSuffix(book);
    document.getElementById('conc-saldo-extrato').innerText = S.length ? withSuffix(ext) : '--';
    document.getElementById('conc-pend-razao').innerText = `${withSuffix(sum(pendL))} (${pendL.length})`;
    document.getElementById('conc-pend-extrato').innerText = `${withSuffix(sum(pendS))} (${pendS.length})`;
    const chk = document.getElementById('conc-conferencia');
    chk.innerText = !S.length ? 'sem extrato' : check === 0 ? 'Fecha ✓' : withSuffix(check);
    chk.classList.toggle('text-ok', !!S.length && check === 0);
    chk.classList.toggle('text-danger', !!S.length && check !== 0);
    chk.title = 'Contábil − pendências do razão deve ser igual a Extrato − pendências do extrato. Se não fecha, falta o saldo inicial do extrato ou há marcação antiga sem extrato.';

    // Razão
    const vL = ledger.filter(visible);
    document.getElementById('conc-ledger-tbody').innerHTML = vL.length === 0
        ? `<tr><td colspan="7" class="empty">${view.filter === 'pendentes' ? 'Nenhuma partida pendente ✓' : 'Nenhuma partida.'}</td></tr>`
        : vL.map(x => {
            const e = x.entry, c = Math.abs(x.cents);
            const status = e.recSet ? recBadge(e.recSet)
                : e.reconciled ? `<span class="badge badge-gray" title="Marcada na versão anterior, sem extrato">marcada</span><button class="icon-btn" title="Desmarcar" onclick="undoLegacyReconcile('${escapeHtml(x.batch.id)}', ${x.index})"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>`
                : '<span class="badge badge-orange">pendente</span>';
            return `<tr class="${x.rec ? 'row-reconciled' : ''}">
                <td class="text-center">${x.rec ? '' : `<input type="checkbox" class="chk" ${selL.has(x.key) ? 'checked' : ''} onchange="toggleRecSelect('L', '${escapeHtml(x.key)}', this.checked)">`}</td>
                <td class="whitespace-nowrap">${formatDateBR(x.date)}</td>
                <td class="font-mono whitespace-nowrap text-xs" title="${escapeHtml(x.batch.id)}">${escapeHtml(batchRef(x.batch))}</td>
                <td class="text-sm">${escapeHtml(e.memo || x.batch.description)}${period.cc ? '' : ` <span class="muted text-xs">(${escapeHtml(e.ccId)})</span>`}</td>
                <td class="text-right whitespace-nowrap">${x.cents > 0 ? formatCents(c) : ''}</td>
                <td class="text-right whitespace-nowrap">${x.cents < 0 ? formatCents(c) : ''}</td>
                <td class="whitespace-nowrap">${status}</td></tr>`;
        }).join('');

    // Extrato
    const vS = stmt.filter(visible);
    document.getElementById('conc-stmt-tbody').innerHTML = vS.length === 0
        ? `<tr><td colspan="7" class="empty">${stmt.length ? (view.filter === 'pendentes' ? 'Nenhum item pendente ✓' : 'Nenhum item.') : 'Nenhum extrato: importe o arquivo (OFX/CSV) ou digite os itens.'}</td></tr>`
        : vS.map(x => {
            const it = x.item, c = Math.abs(x.cents);
            return `<tr class="${x.rec ? 'row-reconciled' : ''}">
                <td class="text-center">${x.rec ? '' : `<input type="checkbox" class="chk" ${selS.has(x.key) ? 'checked' : ''} onchange="toggleRecSelect('S', '${escapeHtml(x.key)}', this.checked)">`}</td>
                <td class="whitespace-nowrap">${formatDateBR(x.date)}</td>
                <td class="text-sm">${escapeHtml(it.history)}${it.begin ? ' <span class="badge badge-accent">saldo inicial</span>' : ''}</td>
                <td class="text-xs muted">${escapeHtml(it.doc)}</td>
                <td class="text-right whitespace-nowrap">${x.cents > 0 ? formatCents(c) : ''}</td>
                <td class="text-right whitespace-nowrap">${x.cents < 0 ? formatCents(c) : ''}</td>
                <td class="whitespace-nowrap">${x.rec ? recBadge(it.recSet) : `<span class="badge badge-orange">pendente</span><button class="icon-btn danger" title="Excluir item do extrato" onclick="deleteStatementItem('${escapeHtml(x.key)}')"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>`}</td></tr>`;
        }).join('');

    // Importações desta conta
    const imports = (state.statements || []).filter(s => s.accountCode === code && (!period.cc || s.ccId === period.cc));
    document.getElementById('conc-imports').innerHTML = imports.length
        ? 'Extratos: ' + imports.map(s => `<span class="whitespace-nowrap">${escapeHtml(s.fileName || s.id)} (${s.items.length} itens, depto ${escapeHtml(getCostCenterName(s.ccId))})<button class="icon-btn danger" title="Excluir este extrato" onclick="deleteStatement('${escapeHtml(s.id)}')"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button></span>`).join(' · ')
        : '';

    for (const k of [...selL]) if (!vL.some(x => x.key === k && !x.rec)) selL.delete(k);
    for (const k of [...selS]) if (!vS.some(x => x.key === k && !x.rec)) selS.delete(k);
    updateSelectionBar();
    refreshIcons();
};

const selectedLists = () => ({
    l: ledger.filter(x => selL.has(x.key) && !x.rec),
    s: stmt.filter(x => selS.has(x.key) && !x.rec),
});

const updateSelectionBar = () => {
    const { l, s } = selectedLists();
    const sl = l.reduce((t, x) => t + x.cents, 0), ss = s.reduce((t, x) => t + x.cents, 0);
    const diff = sl - ss;
    document.getElementById('conc-sel-info').innerHTML = (l.length || s.length)
        ? `Razão: <b>${l.length}</b> · ${withSuffix(sl)} &nbsp;|&nbsp; Extrato: <b>${s.length}</b> · ${withSuffix(ss)} &nbsp;|&nbsp; Diferença <b class="${diff === 0 ? 'text-ok' : 'text-danger'}">${diff === 0 ? 'zero ✓' : withSuffix(diff)}</b>`
        : 'Marque partidas do razão e itens do extrato que se correspondem (a soma tem que bater) e clique em Conciliar.';
    document.getElementById('conc-btn').disabled = !((l.length + s.length) >= 2 && diff === 0);
};

export const toggleRecSelect = (side, key, checked) => {
    const set = side === 'L' ? selL : selS;
    if (checked) set.add(key); else set.delete(key);
    updateSelectionBar();
};

export const selectAllVisible = (side) => {
    const list = (side === 'L' ? ledger : stmt).filter(x => visible(x) && !x.rec);
    const set = side === 'L' ? selL : selS;
    const all = list.every(x => set.has(x.key));
    for (const x of list) all ? set.delete(x.key) : set.add(x.key);
    renderConciliacao();
};

// ---------- Conjuntos ----------
const nextRecId = () => {
    const used = new Set();
    for (const b of state.batches) for (const e of b.entries) if (e.recSet) used.add(e.recSet);
    for (const s of state.statements || []) for (const i of s.items) if (i.recSet) used.add(i.recSet);
    let seq = Math.max(1, Number(state.nextRecSeq) || 1);
    while (used.has(`CO-${padSeq(seq)}`)) seq++;
    state.nextRecSeq = seq + 1;
    return `CO-${padSeq(seq)}`;
};

const persistTouched = async (l, s) => {
    for (const b of new Map(l.map(x => [x.batch.id, x.batch])).values()) await persistBatch(b);
    for (const st of new Map(s.map(x => [x.stmt.id, x.stmt])).values()) await persistStatement(st);
    persistState();
};

const makeSet = (l, s, { silent = false } = {}) => {
    const fail = (m) => { if (!silent) showToast(m, 'error'); return ''; };
    if (l.length + s.length < 2) return fail('Selecione ao menos dois itens.');
    const ccs = new Set([...l.map(x => x.entry.ccId), ...s.map(x => x.stmt.ccId)]);
    if (ccs.size > 1) return fail('A conciliação não cruza departamentos (como no AASI): selecione itens do mesmo departamento.');
    const diff = l.reduce((t, x) => t + x.cents, 0) - s.reduce((t, x) => t + x.cents, 0);
    if (diff !== 0) return fail(`A soma não bate: diferença de ${withSuffix(diff)}.`);
    const id = nextRecId(), at = Date.now();
    for (const x of l) { x.entry.reconciled = true; x.entry.reconciledAt = at; x.entry.recSet = id; }
    for (const x of s) { x.item.recSet = id; x.item.recAt = at; }
    return id;
};

export const reconcileSelected = async () => {
    const { l, s } = selectedLists();
    const id = makeSet(l, s);
    if (!id) return;
    selL.clear(); selS.clear();
    renderConciliacao();
    await persistTouched(l, s);
    showToast(`Conjunto ${id} conciliado: ${l.length} partida(s) do razão e ${s.length} item(ns) do extrato.`);
};

// Conciliação automática: cada item pendente do extrato com UMA partida pendente de mesmo
// valor, mesmo departamento e data até 5 dias de diferença (a mais próxima).
export const autoReconcile = () => {
    collect();
    const pendL = ledger.filter(x => !x.rec && untilEnd(x.date));
    const pendS = stmt.filter(x => !x.rec && untilEnd(x.date));
    const used = new Set(), pairs = [];
    for (const s of pendS) {
        let best = null, bestGap = Infinity;
        for (const l of pendL) {
            if (used.has(l.key) || l.cents !== s.cents || l.entry.ccId !== s.stmt.ccId) continue;
            const gap = Math.abs(new Date(l.date) - new Date(s.date)) / DAY;
            if (gap <= 5 && gap < bestGap) { best = l; bestGap = gap; }
        }
        if (best) { used.add(best.key); pairs.push([best, s]); }
    }
    if (!pairs.length) { showToast('Nenhum par automático: não há item do extrato com partida de mesmo valor até 5 dias de diferença.', 'error'); return; }
    showConfirm(`Encontrados ${pairs.length} par(es) extrato × razão de mesmo valor (até 5 dias de diferença). Conciliar cada par como um conjunto?`, async () => {
        const l = [], s = [];
        for (const [a, b] of pairs) if (makeSet([a], [b], { silent: true })) { l.push(a); s.push(b); }
        selL.clear(); selS.clear();
        renderConciliacao();
        await persistTouched(l, s);
        showToast(`${l.length} par(es) conciliado(s).`);
    });
};

export const undoRecSet = (setId) => {
    const l = [], s = [];
    for (const batch of state.batches) batch.entries.forEach((entry, index) => { if (entry.recSet === setId) l.push({ batch, entry, index }); });
    for (const st of state.statements || []) for (const item of st.items) if (item.recSet === setId) s.push({ stmt: st, item });
    if (!l.length && !s.length) return;
    showConfirm(`Desfazer o conjunto ${setId} (${l.length} partida(s) e ${s.length} item(ns) do extrato)? Eles voltam a ficar pendentes.`, async () => {
        for (const { entry } of l) { delete entry.reconciled; delete entry.reconciledAt; delete entry.recSet; }
        for (const { item } of s) { delete item.recSet; delete item.recAt; }
        renderConciliacao();
        await persistTouched(l, s);
        showToast(`Conjunto ${setId} desfeito.`);
    });
};

export const undoLegacyReconcile = async (batchId, index) => {
    const batch = state.batches.find(b => b.id === batchId);
    const entry = batch?.entries[index];
    if (!entry || entry.recSet) return;
    delete entry.reconciled; delete entry.reconciledAt;
    renderConciliacao();
    await persistBatch(batch);
};

// ---------- Extrato: importar, digitar, excluir ----------
const requireTarget = () => {
    const code = targetCode();
    if (!code) { showToast('Escolha a conta (e a subconta, se houver) antes.', 'error'); return null; }
    const cc = stmtCc();
    if (!cc) { showToast('Escolha o departamento do extrato no filtro "Departamento".', 'error'); return null; }
    return { code, cc };
};

const itemKey = (i) => i.fitid ? `F:${i.fitid}` : `${i.date}|${Math.round(i.value * 100)}|${i.history}|${i.doc}`;

export const importStatementFile = async (input) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const t = requireTarget();
    if (!t) return;
    const text = decodeFile(await file.arrayBuffer());
    const { format, items } = parseStatementFile(text, file.name);
    if (!items.length) { showToast(`Nenhum lançamento reconhecido no arquivo ${format}. CSV: data; histórico; documento; valor (ou coluna D/C).`, 'error'); return; }

    const existing = new Set((state.statements || []).filter(s => s.accountCode === t.code && s.ccId === t.cc).flatMap(s => s.items.map(itemKey)));
    const id = `EXT-${Date.now()}`;
    const fresh = items.map((i, n) => ({ id: `${id}-${n + 1}`, date: i.date, history: i.history, doc: i.doc || '', value: fromCents(i.value), ...(i.fitid ? { fitid: i.fitid } : {}) }))
        .filter(i => !existing.has(itemKey(i)));
    const dup = items.length - fresh.length;
    if (!fresh.length) { showToast(`Todos os ${items.length} itens já foram importados antes nesta conta.`, 'error'); return; }
    const total = fresh.reduce((s, i) => s + toCents(i.value), 0);
    showConfirm(`Importar ${fresh.length} item(ns) do ${format} "${file.name}" para ${t.code}, depto ${getCostCenterName(t.cc)}? Saldo do movimento: ${withSuffix(total)} (positivo = débito na conta).${dup ? ` ${dup} item(ns) repetido(s) serão ignorados.` : ''}`, async () => {
        const st = { id, accountCode: t.code, ccId: t.cc, fileName: file.name, importedAt: Date.now(), items: fresh };
        state.statements = [...(state.statements || []), st];
        view.filter = 'pendentes';
        document.getElementById('conc-filter').value = 'pendentes';
        renderConciliacao();
        await persistStatement(st);
        showToast(`${fresh.length} item(ns) importado(s). Use "Conciliar automático" ou marque os pares.`);
    });
};

export const onManualStmtValue = (input) => applyMoneyMask(input);

export const addManualStatementItem = async () => {
    const t = requireTarget();
    if (!t) return;
    const date = document.getElementById('conc-new-date').value;
    const history = document.getElementById('conc-new-hist').value.trim();
    const doc = document.getElementById('conc-new-doc').value.trim();
    const cents = applyMoneyMask(document.getElementById('conc-new-value'));
    const dc = document.getElementById('conc-new-dc').value;
    const begin = document.getElementById('conc-new-begin').checked;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Informe a data do item do extrato.', 'error'); return; }
    if (!cents) { showToast('Informe o valor.', 'error'); return; }
    const sid = `MANUAL-${t.code.replace(/[^\w-]/g, '_')}-${t.cc.replace(/[^\w-]/g, '_')}`;
    let st = (state.statements || []).find(s => s.id === sid);
    if (!st) { st = { id: sid, accountCode: t.code, ccId: t.cc, fileName: 'Digitado', importedAt: Date.now(), items: [] }; state.statements = [...(state.statements || []), st]; }
    st.items.push({ id: `${sid}-${Date.now()}`, date, history: history || (begin ? 'Saldo inicial do extrato' : 'Item digitado'), doc, value: fromCents(dc === 'C' ? -cents : cents), ...(begin ? { begin: true } : {}) });
    ['conc-new-hist', 'conc-new-doc', 'conc-new-value'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('conc-new-begin').checked = false;
    renderConciliacao();
    await persistStatement(st);
    showToast('Item incluído no extrato.');
};

export const deleteStatementItem = async (itemId) => {
    const st = (state.statements || []).find(s => s.items.some(i => i.id === itemId));
    const item = st?.items.find(i => i.id === itemId);
    if (!item || item.recSet) return;
    st.items = st.items.filter(i => i.id !== itemId);
    selS.delete(itemId);
    if (!st.items.length) { state.statements = state.statements.filter(s => s.id !== st.id); renderConciliacao(); await removeStatement(st.id); }
    else { renderConciliacao(); await persistStatement(st); }
};

export const deleteStatement = (id) => {
    const st = (state.statements || []).find(s => s.id === id);
    if (!st) return;
    if (st.items.some(i => i.recSet)) { showToast('Este extrato tem itens conciliados: desfaça os conjuntos antes de excluir.', 'error'); return; }
    showConfirm(`Excluir o extrato "${st.fileName || st.id}" (${st.items.length} itens)?`, async () => {
        state.statements = state.statements.filter(s => s.id !== id);
        renderConciliacao();
        await removeStatement(id);
        showToast('Extrato excluído.');
    });
};

// ---------- Impressão: conciliação com razão ----------
// Relatório no padrão do AASI: resumo (saldo contábil − pendências do razão + pendências do
// extrato = saldo do extrato), o razão da conta no período com o conjunto de cada partida,
// e as pendências dos dois lados. Monta um bloco só para impressão (#print-report) e
// esconde o resto da tela enquanto imprime.
export const printConciliacaoRazao = () => {
    const code = targetCode();
    const acc = getAccount(code);
    if (!acc) { showToast('Escolha a conta (e a subconta, se houver) para imprimir a conciliação.', 'error'); return; }
    collect();

    const sum = (arr) => arr.reduce((s, x) => s + x.cents, 0);
    const L = ledger.filter(x => untilEnd(x.date)), S = stmt.filter(x => untilEnd(x.date));
    const book = sum(L), ext = sum(S);
    const pendL = L.filter(x => !x.rec), pendS = S.filter(x => !x.rec);
    const calc = book - sum(pendL) + sum(pendS);   // saldo do extrato calculado pelo razão
    const diff = ext - calc;
    const debitNature = isDebitNature(acc);
    const bal = (cents) => withSuffix(cents);
    const money = (cents) => formatCents(Math.abs(cents));
    const dc = (x) => `<td class="num">${x.cents > 0 ? money(x.cents) : ''}</td><td class="num">${x.cents < 0 ? money(x.cents) : ''}</td>`;
    const endLabel = period.to ? formatDateBR(period.to) : 'a data';
    const situ = (rec, setId) => setId ? escapeHtml(setId) : rec ? 'marcada' : 'pendente';

    // Razão do período com saldo acumulado
    const opening = period.from ? sum(ledger.filter(x => x.date < period.from)) : 0;
    let running = opening, tD = 0, tC = 0;
    const razao = ledger.filter(x => inPeriod(x.date)).map(x => {
        running += x.cents;
        if (x.cents > 0) tD += x.cents; else tC -= x.cents;
        const e = x.entry;
        return `<tr><td>${formatDateBR(x.date)}</td><td class="mono">${escapeHtml(batchRef(x.batch))}</td>
            <td>${escapeHtml(e.memo || x.batch.description)}${period.cc ? '' : ` (${escapeHtml(e.ccId)})`}</td>
            ${dc(x)}<td class="num">${bal(running)}</td><td class="${x.rec ? '' : 'warn'}">${situ(x.rec, e.recSet)}</td></tr>`;
    });

    const pendRows = (arr, isLedger) => arr.length ? arr.map(x => `<tr><td>${formatDateBR(x.date)}</td>
            <td class="mono">${isLedger ? escapeHtml(batchRef(x.batch)) : escapeHtml(x.item.doc || '')}</td>
            <td>${escapeHtml(isLedger ? (x.entry.memo || x.batch.description) : x.item.history)}</td>${dc(x)}</tr>`).join('')
        : '<tr><td colspan="5" class="empty">Nenhuma pendência.</td></tr>';
    const pendFoot = (arr) => arr.length ? `<tfoot><tr><td colspan="3">Total (${arr.length})</td>
            <td class="num">${money(arr.filter(x => x.cents > 0).reduce((s, x) => s + x.cents, 0))}</td>
            <td class="num">${money(arr.filter(x => x.cents < 0).reduce((s, x) => s + x.cents, 0))}</td></tr></tfoot>` : '';
    const head5 = (c2) => `<thead><tr><th>Data</th><th>${c2}</th><th>Histórico</th><th class="num">Débito (+)</th><th class="num">Crédito (−)</th></tr></thead>`;

    const now = new Date();
    const html = `
        <div class="pr-head">
            <div><b>${escapeHtml(state.workspaceName || '')}</b></div>
            <h1>Conciliação de Conta com Razão</h1>
            <div>${acc.sub ? `Subconta ${escapeHtml(acc.sub)} de ${escapeHtml(acc.parent)}` : `Conta ${escapeHtml(acc.code)}`} - ${escapeHtml(acc.name)} · Natureza ${debitNature ? 'devedora' : 'credora'}</div>
            <div>${escapeHtml(periodLabel())}</div>
            <div class="muted">Emitido em ${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>

        <h2>Resumo da conciliação em ${endLabel}</h2>
        <table class="pr-sum">
            <tr><td>Saldo contábil (razão)</td><td class="num">${bal(book)}</td></tr>
            <tr><td>(−) Partidas do razão que não estão no extrato (${pendL.length})</td><td class="num">${bal(sum(pendL))}</td></tr>
            <tr><td>(+) Itens do extrato que não foram lançados (${pendS.length})</td><td class="num">${bal(sum(pendS))}</td></tr>
            <tr class="strong"><td>= Saldo do extrato calculado</td><td class="num">${bal(calc)}</td></tr>
            <tr><td>Saldo do extrato ${S.length ? '' : '(sem extrato importado)'}</td><td class="num">${S.length ? bal(ext) : '--'}</td></tr>
            <tr class="strong"><td>Diferença</td><td class="num ${S.length && diff === 0 ? 'ok' : 'bad'}">${!S.length ? '--' : diff === 0 ? 'Fecha ✓' : bal(diff)}</td></tr>
        </table>

        <h2>Razão da conta</h2>
        <table class="pr-tbl">
            <thead><tr><th>Data</th><th>Lote</th><th>Histórico</th><th class="num">Débito</th><th class="num">Crédito</th><th class="num">Saldo</th><th>Conjunto</th></tr></thead>
            <tbody>
                ${period.from ? `<tr class="strong"><td>${formatDateBR(period.from)}</td><td></td><td>Saldo anterior</td><td></td><td></td><td class="num">${bal(opening)}</td><td></td></tr>` : ''}
                ${razao.join('') || '<tr><td colspan="7" class="empty">Nenhum movimento no período.</td></tr>'}
            </tbody>
            <tfoot><tr><td colspan="3">Totais do período</td><td class="num">${money(tD)}</td><td class="num">${money(tC)}</td><td class="num">${bal(running)}</td><td></td></tr></tfoot>
        </table>

        <h2>Pendências do razão (lançadas e não estão no extrato)</h2>
        <table class="pr-tbl">${head5('Lote')}<tbody>${pendRows(pendL, true)}</tbody>${pendFoot(pendL)}</table>

        <h2>Pendências do extrato (no extrato e não lançadas)</h2>
        <table class="pr-tbl">${head5('Doc.')}<tbody>${pendRows(pendS, false)}</tbody>${pendFoot(pendS)}</table>

        <div class="pr-sign"><div>Responsável pela conciliação</div><div>Conferido por</div></div>`;

    let box = document.getElementById('print-report');
    if (!box) { box = document.createElement('div'); box.id = 'print-report'; document.body.appendChild(box); }
    box.innerHTML = html;
    document.body.classList.add('print-report-mode');
    const done = () => { document.body.classList.remove('print-report-mode'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
};
