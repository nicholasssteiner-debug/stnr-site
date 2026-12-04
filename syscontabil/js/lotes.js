// Lançamentos em lote (partidas dobradas): formulário de novo lote / edição
// e a tela de consulta de lotes.
//
// Regras trazidas do AASI (ver batchMeta.js):
//  - tipo de lote (MI, MB, MR, PG) com número próprio por tipo e mês;
//  - lote "aberto" (rascunho, fora dos relatórios) x "atualizado" (efetivado);
//  - lote atualizado não se edita direto: volta a ficar aberto antes (ou se estorna);
//  - mês fechado não aceita lançamento, edição, exclusão nem (des)atualização;
//  - histórico e vencimento por partida; vencimento só nas contas de alocação;
//  - conta que exige subconta (FUNC, FORN...) não aceita lançamento sem ela;
//  - partida alocada trava edição, exclusão e desatualização do lote.
import { state } from './state.js';
import { toCents, fromCents, formatCents, formatCentsPlain, applyMoneyMask, todayISO, formatDateBR, escapeHtml } from './utils.js';
import { showToast, showConfirm, navigate, refreshIcons } from './ui.js';
import { persistBatch, removeBatch } from './workspaces.js';
import { getAccount, getAccountName, codeFromInput, displayCode, isPostingAccount, getSubAccounts, POSTING_DIGITS, isAllocAccount, requiredSubType, hasDirectEntries } from './accounts.js';
import { getCostCenter, getCostCenterName } from './costCenters.js';
import { DOC_TYPES, docTypeName, nextDocNum, batchRef, nextBatchId, isPosted, isMonthClosed, closedMsg, hasAllocatedEntries, hasReconSets, subTypeName, monthLabel } from './batchMeta.js';

const form = { editingId: null, docType: 'MI', lines: [] };
let lineSeq = 0;
let expandedBatchId = null;

const newLine = (type) => ({ id: ++lineSeq, accountCode: '', subAccountCode: '', ccId: '', type, cents: 0, textInput: '', ccInput: '', memo: '', due: '' });

const ccText = (id) => id ? `${id} - ${getCostCenterName(id)}` : '';
const accText = (code) => code ? `${code} - ${getAccountName(code)}` : '';

// Na edição: uma subconta volta para o formulário como Conta (a mãe) + Subconta
const findMainParent = (code) => getAccount(code)?.parent || null;

// Código final da linha (a subconta, quando houver)
const lineFinalCode = (l) => getSubAccounts(l.accountCode).length ? l.subAccountCode : l.accountCode;

// ---------- Cabeçalho: tipo e número ----------
const updateRefField = () => {
    const date = document.getElementById('nl-date').value;
    const editing = form.editingId ? state.batches.find(b => b.id === form.editingId) : null;
    // Mantém o número na edição se tipo e mês não mudaram
    const keep = editing && editing.docType === form.docType && String(editing.date).slice(0, 7) === String(date).slice(0, 7);
    const num = keep ? editing.docNum : nextDocNum(form.docType, date, form.editingId);
    document.getElementById('nl-lote-id').value = `${form.docType} ${num} · ${monthLabel(String(date).slice(0, 7))}${editing ? `  (${editing.id})` : ''}`;
    document.getElementById('nl-closed-warning')?.classList.toggle('hidden', !isMonthClosed(date));
};

export const onLoteDocTypeChange = (value) => {
    form.docType = DOC_TYPES.some(t => t.id === value) ? value : 'MI';
    updateRefField();
};
export const onLoteDateChange = () => updateRefField();

// ---------- Formulário ----------
export const initNovoLote = (params) => {
    const editId = params?.editId || null;
    const batch = editId ? state.batches.find(b => b.id === editId) : null;

    form.editingId = batch ? batch.id : null;
    form.docType = batch?.docType && DOC_TYPES.some(t => t.id === batch.docType) ? batch.docType : (form.docType || 'MI');
    document.getElementById('nl-doctype').innerHTML = DOC_TYPES.map(t =>
        `<option value="${t.id}" ${t.id === form.docType ? 'selected' : ''} title="${escapeHtml(t.hint)}">${t.id} - ${escapeHtml(t.name)}</option>`).join('');
    document.getElementById('nl-date').value = batch ? batch.date : todayISO();
    document.getElementById('nl-desc').value = batch ? batch.description : '';
    updateRefField();

    const banner = document.getElementById('nl-edit-banner');
    banner.classList.toggle('hidden', !batch);
    if (batch) document.getElementById('nl-edit-id').innerText = batchRef(batch);

    if (batch) {
        form.lines = batch.entries.map(e => {
            const main = findMainParent(e.accountCode);
            return {
                id: ++lineSeq,
                accountCode: main || e.accountCode,
                subAccountCode: main ? e.accountCode : '',
                ccId: e.ccId,
                type: e.type,
                cents: toCents(e.value),
                textInput: accText(main || e.accountCode),
                ccInput: ccText(e.ccId),
                memo: e.memo || '',
                due: e.due || '',
            };
        });
    } else {
        form.lines = [newLine('D'), newLine('C')];
    }
    renderNovoLoteLines();
};

export const cancelEditLote = () => {
    form.editingId = null;
    navigate('consultaLotes');
};

const totals = () => {
    let d = 0, c = 0;
    for (const l of form.lines) (l.type === 'D' ? (d += l.cents) : (c += l.cents));
    return { d, c, balanced: d > 0 && d === c };
};

const updateLoteTotalsUI = () => {
    const { d, c, balanced } = totals();
    const tdEl = document.getElementById('nl-total-d');
    const tcEl = document.getElementById('nl-total-c');
    tdEl.innerText = formatCents(d);
    tcEl.innerText = formatCents(c);
    tdEl.classList.toggle('text-danger', !balanced && d > 0);
    tcEl.classList.toggle('text-danger', !balanced && c > 0);

    const warnEl = document.getElementById('nl-warning');
    const unbalanced = !balanced && (d > 0 || c > 0);
    warnEl.classList.toggle('hidden', !unbalanced);
    if (unbalanced) document.getElementById('nl-warning-text').innerText = `Lançamento não bate! Diferença: ${formatCents(Math.abs(d - c))}`;
    document.getElementById('btn-save-lote').disabled = !balanced;
    document.getElementById('btn-save-lote-open').disabled = !balanced;
};

const renderNovoLoteLines = () => {
    const tbody = document.getElementById('novo-lote-tbody');
    const ccLocked = state.costCenters.length === 1;
    const defaultCc = state.costCenters[0];
    const desc = document.getElementById('nl-desc').value.trim();

    tbody.innerHTML = form.lines.map(line => {
        if (ccLocked && defaultCc && !line.ccId) { line.ccId = defaultCc.id; line.ccInput = ccText(defaultCc.id); }

        const subs = line.accountCode ? getSubAccounts(line.accountCode) : [];
        const synthetic = subs.length > 0;   // conta com subcontas: o lançamento vai na subconta
        const reqType = line.accountCode ? requiredSubType(line.accountCode) : '';
        const subOptions = synthetic
            ? `<option value="">Selecione ${reqType ? escapeHtml(subTypeName(reqType).toLowerCase()) : 'a subconta'}...</option>` + subs.map(s => `<option value="${escapeHtml(s.code)}" ${line.subAccountCode === s.code ? 'selected' : ''}>${escapeHtml(displayCode(s.code))} - ${escapeHtml(s.name)}</option>`).join('')
            : (reqType ? `<option value="">Exige ${escapeHtml(subTypeName(reqType))}: crie no Plano (+)</option>` : '<option value="">Não exigida</option>');
        const alloc = !!line.accountCode && isAllocAccount(line.accountCode);

        return `
            <tr>
                <td><input type="text" list="dl-contas-lancamento" value="${escapeHtml(line.textInput)}" onchange="handleLineContaSearch(${line.id}, this.value)" placeholder="Pesquise a conta..." class="input" autocomplete="off"></td>
                <td><select onchange="updateLoteLine(${line.id}, 'subAccountCode', this.value)" class="input ${reqType && !synthetic ? 'text-danger' : ''}" ${synthetic ? '' : 'disabled'}>${subOptions}</select></td>
                <td><input type="text" list="dl-cc" value="${escapeHtml(line.ccInput)}" onchange="handleLineCcSearch(${line.id}, this.value)" placeholder="Pesquise o CC..." class="input" ${ccLocked ? 'readonly' : ''} autocomplete="off"></td>
                <td><input type="text" value="${escapeHtml(line.memo)}" oninput="setLoteLineText(${line.id}, 'memo', this.value)" placeholder="${escapeHtml(desc || 'Igual ao do lote')}" class="input" autocomplete="off" title="Histórico desta partida (vazio = histórico do lote)"></td>
                <td><input type="date" value="${escapeHtml(line.due)}" onchange="setLoteLineText(${line.id}, 'due', this.value)" class="input" ${alloc ? '' : 'disabled'} title="${alloc ? 'Vencimento do item (conta de alocação)' : 'Vencimento só em conta de alocação'}"></td>
                <td>
                    <select onchange="updateLoteLine(${line.id}, 'type', this.value)" class="input font-bold">
                        <option value="D" ${line.type === 'D' ? 'selected' : ''}>D</option>
                        <option value="C" ${line.type === 'C' ? 'selected' : ''}>C</option>
                    </select>
                </td>
                <td><input type="text" inputmode="numeric" placeholder="0,00" value="${line.cents ? formatCentsPlain(line.cents) : ''}" oninput="onLoteValueInput(${line.id}, this)" class="input text-right font-medium money" autocomplete="off"></td>
                <td class="text-center">
                    <button onclick="removeLoteLine(${line.id})" ${form.lines.length <= 2 ? 'disabled' : ''} class="icon-btn danger" title="Remover linha"><i data-lucide="trash-2" class="w-[18px] h-[18px]"></i></button>
                </td>
            </tr>`;
    }).join('');

    updateLoteTotalsUI();
    refreshIcons();
};

export const handleLineContaSearch = (id, textValue) => {
    const line = form.lines.find(l => l.id === id);
    if (!line) return;
    const found = getAccount(codeFromInput(textValue));
    if (found && !isPostingAccount(found.code)) {
        line.accountCode = '';
        line.textInput = '';
        line.subAccountCode = '';
        showToast(`${found.code} - ${found.name} não recebe lançamento. Escolha uma conta de ${POSTING_DIGITS} dígitos (0.0.00.000).`, 'error');
        renderNovoLoteLines();
        return;
    }
    if (found) {
        line.accountCode = found.code;
        line.textInput = accText(found.code);
        if (found.subType && !getSubAccounts(found.code).length && !hasDirectEntries(found.code)) {
            showToast(`${found.code} exige subconta (${subTypeName(found.subType)}). Crie a subconta pelo "+" no Plano de Contas.`, 'error');
        }
    } else {
        line.accountCode = '';
        line.textInput = textValue;
        if (textValue.trim()) showToast('Conta não encontrada. Selecione uma opção da lista.', 'error');
    }
    line.subAccountCode = '';
    if (!isAllocAccount(line.accountCode)) line.due = '';
    renderNovoLoteLines();
};

export const handleLineCcSearch = (id, textValue) => {
    const line = form.lines.find(l => l.id === id);
    if (!line) return;
    const found = getCostCenter(codeFromInput(textValue));
    line.ccId = found ? found.id : '';
    line.ccInput = found ? ccText(found.id) : textValue;
    if (!found && textValue.trim()) showToast('Centro de custo não encontrado. Selecione uma opção da lista.', 'error');
};

export const updateLoteLine = (id, field, value) => {
    const line = form.lines.find(l => l.id === id);
    if (!line) return;
    line[field] = value;
    if (field === 'type') updateLoteTotalsUI(); else renderNovoLoteLines();
};

// Campos de texto da linha (histórico, vencimento): sem redesenhar, para não perder o foco
export const setLoteLineText = (id, field, value) => {
    const line = form.lines.find(l => l.id === id);
    if (line) line[field] = value;
};

// Máscara brasileira: o usuário digita só números e vê 1.234,56
export const onLoteValueInput = (id, input) => {
    const line = form.lines.find(l => l.id === id);
    if (!line) return;
    line.cents = applyMoneyMask(input);
    updateLoteTotalsUI();
};

export const addNovoLoteLine = () => {
    const { d, c } = totals();
    // A nova linha já vem com o tipo e o valor que faltam para fechar o lote
    const line = newLine(d > c ? 'C' : 'D');
    line.cents = Math.abs(d - c);
    form.lines.push(line);
    renderNovoLoteLines();
};

export const removeLoteLine = (id) => {
    if (form.lines.length <= 2) return;
    form.lines = form.lines.filter(l => l.id !== id);
    renderNovoLoteLines();
};

// post = true: "Salvar e atualizar" (entra nos relatórios); false: fica aberto
export const saveNovoLote = async (post = true) => {
    const date = document.getElementById('nl-date').value;
    const description = document.getElementById('nl-desc').value.trim();

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Informe a data do lançamento.', 'error'); return; }
    if (!description) { showToast('Preencha o histórico do lote.', 'error'); return; }
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }

    const editing = form.editingId ? state.batches.find(b => b.id === form.editingId) : null;
    if (form.editingId && !editing) { showToast('Lote não encontrado.', 'error'); return; }
    if (editing && isMonthClosed(editing.date)) { showToast(closedMsg(editing.date), 'error'); return; }
    if (editing && hasAllocatedEntries(editing)) { showToast('O lote tem partidas alocadas: desaloque-as na tela Alocação antes de editar.', 'error'); return; }
    if (editing && hasReconSets(editing)) { showToast('O lote tem partidas conciliadas com o extrato: desfaça a conciliação antes de editar.', 'error'); return; }

    const entries = [];
    for (const l of form.lines) {
        if (!l.accountCode) { showToast('Há linha sem conta selecionada.', 'error'); return; }
        if (!l.ccId) { showToast('Há linha sem centro de custo.', 'error'); return; }
        if (l.cents <= 0) { showToast('Há linha sem valor.', 'error'); return; }
        if (!isPostingAccount(l.accountCode)) { showToast(`A conta ${l.accountCode} não recebe lançamento: use uma conta de ${POSTING_DIGITS} dígitos (0.0.00.000).`, 'error'); return; }
        const subs = getSubAccounts(l.accountCode);
        if (subs.length && !subs.some(s => s.code === l.subAccountCode)) { showToast(`A conta ${l.accountCode} tem subcontas: selecione a subconta.`, 'error'); return; }
        // Conta que exige subconta (AASI): sem subconta cadastrada, não aceita lançamento.
        // Exceção: conta que já tem lançamentos diretos (atividade antiga) continua aceitando.
        const req = requiredSubType(l.accountCode);
        if (req && !subs.length && !hasDirectEntries(l.accountCode)) {
            showToast(`A conta ${l.accountCode} exige subconta do tipo ${subTypeName(req)}. Crie a subconta pelo "+" no Plano de Contas.`, 'error');
            return;
        }
        const finalCode = subs.length ? l.subAccountCode : l.accountCode;
        const memo = (l.memo || '').trim();
        const due = isAllocAccount(finalCode) && /^\d{4}-\d{2}-\d{2}$/.test(l.due || '') ? l.due : '';
        entries.push({
            accountCode: finalCode, ccId: l.ccId, type: l.type, value: fromCents(l.cents),
            ...(memo && memo !== description ? { memo } : {}),
            ...(due ? { due } : {}),
        });
    }
    if (!totals().balanced) { showToast('Débitos e créditos precisam ser iguais.', 'error'); return; }

    const statusFields = post ? { postedAt: Date.now() } : { status: 'aberto' };

    if (editing) {
        const idx = state.batches.indexOf(editing);
        // Mantém a marcação de conciliação das partidas que não mudaram (conta, D/C e valor)
        const remaining = editing.entries.filter(e => e.reconciled);
        for (const entry of entries) {
            const i = remaining.findIndex(e => e.accountCode === entry.accountCode && e.type === entry.type && e.value === entry.value);
            if (i >= 0) { entry.reconciled = true; entry.reconciledAt = remaining[i].reconciledAt || 0; remaining.splice(i, 1); }
        }
        const sameNum = editing.docType === form.docType && String(editing.date).slice(0, 7) === date.slice(0, 7);
        const { status, postedAt, ...rest } = editing;
        const updated = {
            ...rest, date, description, entries, updatedAt: Date.now(),
            docType: form.docType, docNum: sameNum ? editing.docNum : nextDocNum(form.docType, date, editing.id),
            ...statusFields,
        };
        state.batches[idx] = updated;
        await persistBatch(updated);
        showToast(`Lote ${batchRef(updated)} salvo ${post ? 'e atualizado' : 'como aberto'}.`);
    } else {
        const { id, seq } = nextBatchId();
        const batch = { id, date, description, entries, createdAt: Date.now(), docType: form.docType, docNum: nextDocNum(form.docType, date), ...statusFields };
        state.batches.unshift(batch);
        state.nextBatchSeq = seq + 1;
        await persistBatch(batch);
        showToast(`Lote ${batchRef(batch)} salvo ${post ? 'e atualizado' : 'como aberto (não entra nos relatórios até ser atualizado)'}.`);
    }
    form.editingId = null;
    expandedBatchId = null;
    navigate('consultaLotes');
};

// ---------- Consulta ----------
const sortForList = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt - a.createdAt) || b.id.localeCompare(a.id);

const statusBadge = (b) => {
    const out = [];
    out.push(isPosted(b)
        ? '<span class="badge badge-green" title="Atualizado: entra nos relatórios">atualizado</span>'
        : '<span class="badge badge-orange" title="Aberto: não entra nos relatórios até ser atualizado">aberto</span>');
    if (b.kind === 'closing') out.push('<span class="badge badge-gray" title="Lote de encerramento do exercício">enc.</span>');
    if (b.kind === 'asset') out.push('<span class="badge badge-blue" title="Gerado pelo Imobilizado">imob.</span>');
    if (b.reversedBy) out.push(`<span class="badge badge-red" title="Estornado pelo lote ${escapeHtml(batchRef(state.batches.find(x => x.id === b.reversedBy)))}">estornado</span>`);
    if (b.reversalOf) out.push(`<span class="badge badge-gray" title="Estorno do lote ${escapeHtml(batchRef(state.batches.find(x => x.id === b.reversalOf)))}">estorno</span>`);
    if (isMonthClosed(b.date)) out.push('<span class="badge badge-gray" title="Mês fechado">mês fechado</span>');
    return out.join(' ');
};

export const renderConsultaLotes = () => {
    const listEl = document.getElementById('consulta-list');
    const search = document.getElementById('consulta-search').value.toLowerCase().trim();
    const tipoSel = document.getElementById('consulta-tipo');
    const statusSel = document.getElementById('consulta-status');
    if (tipoSel && tipoSel.options.length <= 1) {
        tipoSel.innerHTML = '<option value="">Todos os tipos</option>'
            + [...DOC_TYPES, { id: 'EN', name: docTypeName('EN') }].map(t => `<option value="${t.id}">${t.id} - ${escapeHtml(t.name)}</option>`).join('')
            + '<option value="-">Sem tipo (antigos)</option>';
    }
    const tipo = tipoSel?.value || '';
    const status = statusSel?.value || '';

    const filtered = state.batches
        .filter(b => !search || b.id.toLowerCase().includes(search) || batchRef(b).toLowerCase().includes(search) || b.description.toLowerCase().includes(search) || formatDateBR(b.date).includes(search))
        .filter(b => !tipo || (tipo === '-' ? !b.docType : b.docType === tipo))
        .filter(b => !status || (status === 'aberto' ? !isPosted(b) : isPosted(b)))
        .sort(sortForList);

    const open = state.batches.filter(b => !isPosted(b)).length;
    document.getElementById('consulta-count').innerText = `${filtered.length} de ${state.batches.length} lote(s)${open ? ` · ${open} aberto(s)` : ''}`;

    if (filtered.length === 0) {
        listEl.innerHTML = '<div class="empty">Nenhum lote encontrado.</div>';
        return;
    }

    listEl.innerHTML = filtered.map(batch => {
        const expanded = expandedBatchId === batch.id;
        const totalCents = batch.entries.filter(e => e.type === 'D').reduce((s, e) => s + toCents(e.value), 0);
        const posted = isPosted(batch);
        const bid = escapeHtml(batch.id);
        const details = !expanded ? '' : `
            <div class="batch-details">
                <table class="tbl compact min-w-[800px]">
                    <thead><tr><th class="w-28">Conta</th><th>Nome</th><th class="w-40">C. Custo</th><th>Histórico da partida</th><th class="w-24">Venc.</th><th class="w-16 text-center">D/C</th><th class="w-32 text-right">Valor</th><th class="w-24 text-center">Situação</th></tr></thead>
                    <tbody>
                        ${batch.entries.map(e => `
                            <tr>
                                <td class="font-mono" title="${escapeHtml(e.accountCode)}">${escapeHtml(displayCode(e.accountCode))}</td>
                                <td>${escapeHtml(getAccountName(e.accountCode))}</td>
                                <td class="muted text-xs">${escapeHtml(e.ccId)} - ${escapeHtml(getCostCenterName(e.ccId))}</td>
                                <td class="text-xs ${e.memo ? '' : 'muted'}">${escapeHtml(e.memo || batch.description)}</td>
                                <td class="text-xs">${e.due ? formatDateBR(e.due) : ''}</td>
                                <td class="text-center"><span class="badge ${e.type === 'D' ? 'badge-blue' : 'badge-orange'}">${e.type}</span></td>
                                <td class="text-right font-medium">${formatCents(toCents(e.value))}</td>
                                <td class="text-center">${(e.allocs || []).map(a => `<span class="badge badge-green" title="${formatCents(Math.abs(a.cents))} alocado no conjunto ${escapeHtml(a.set)}">${escapeHtml(a.set)}</span>`).join(' ')}${e.reconciled ? ` <span class="badge badge-green" title="Conciliada${e.recSet ? ' no conjunto ' + escapeHtml(e.recSet) : ''}">${e.recSet ? escapeHtml(e.recSet) : '✓'}</span>` : ''}</td>
                            </tr>`).join('')}
                    </tbody>
                </table>
            </div>`;

        return `
            <div class="batch-row">
                <div class="batch-head" onclick="toggleBatch('${bid}')">
                    <i data-lucide="${expanded ? 'chevron-down' : 'chevron-right'}" class="w-5 h-5 muted shrink-0"></i>
                    <div class="w-32 shrink-0"><div class="font-semibold">${escapeHtml(batch.docType ? `${batch.docType} ${batch.docNum}` : batch.id)}</div><div class="text-xs muted">${batch.docType ? escapeHtml(batch.id) : 'sem tipo'}</div></div>
                    <div class="w-24 muted text-sm shrink-0">${formatDateBR(batch.date)}</div>
                    <div class="flex-1 min-w-[8rem]"><div class="truncate text-sm">${escapeHtml(batch.description)}</div><div class="mt-0.5">${statusBadge(batch)}</div></div>
                    <div class="w-36 text-right font-medium shrink-0">${formatCents(totalCents)}</div>
                    <div class="flex gap-1 shrink-0">
                        ${posted
                            ? `<button onclick="unpostBatch(event, '${bid}')" class="icon-btn" title="Desatualizar (volta a ficar aberto)"><i data-lucide="undo-2" class="w-[18px] h-[18px]"></i></button>`
                            : `<button onclick="postBatch(event, '${bid}')" class="icon-btn" title="Atualizar (entra nos relatórios)"><i data-lucide="check-circle-2" class="w-[18px] h-[18px] text-ok"></i></button>`}
                        <button onclick="reverseBatch(event, '${bid}')" class="icon-btn" title="Estornar (gera lote inverso)" ${posted && !batch.reversedBy && !batch.reversalOf && batch.kind !== 'closing' ? '' : 'disabled'}><i data-lucide="repeat" class="w-[18px] h-[18px]"></i></button>
                        <button onclick="editBatch(event, '${bid}')" class="icon-btn" title="Editar Lote"><i data-lucide="pencil" class="w-[18px] h-[18px]"></i></button>
                        <button onclick="deleteBatch(event, '${bid}')" class="icon-btn danger" title="Excluir Lote"><i data-lucide="trash-2" class="w-[18px] h-[18px]"></i></button>
                    </div>
                </div>
                ${details}
            </div>`;
    }).join('');
    refreshIcons();
};

export const toggleBatch = (id) => {
    expandedBatchId = expandedBatchId === id ? null : id;
    renderConsultaLotes();
};

// Motivo que impede alterar o lote (ou '' se pode)
const lockReason = (batch) => {
    if (isMonthClosed(batch.date)) return closedMsg(batch.date);
    if (batch.kind === 'asset') return 'Lote gerado pelo Imobilizado: desfaça a aquisição, a depreciação ou a baixa na tela Imobilizado.';
    if (hasAllocatedEntries(batch)) return 'O lote tem partidas alocadas: desaloque-as na tela Alocação primeiro.';
    if (hasReconSets(batch)) return 'O lote tem partidas conciliadas com o extrato: desfaça a conciliação primeiro.';
    return '';
};

export const editBatch = (event, id) => {
    event.stopPropagation();
    const batch = state.batches.find(b => b.id === id);
    if (!batch) return;
    const reason = lockReason(batch);
    if (reason) { showToast(reason, 'error'); return; }
    if (batch.reversedBy || batch.reversalOf) { showToast('Lote ligado a um estorno não pode ser editado. Exclua o estorno primeiro, se precisar.', 'error'); return; }
    if (!isPosted(batch)) { navigate('novoLote', { editId: id }); return; }
    showConfirm(`O lote ${batchRef(batch)} está atualizado. Para editar, ele volta a ficar aberto e sai dos relatórios até ser atualizado de novo. Continuar?`, async () => {
        batch.status = 'aberto';
        delete batch.postedAt;
        await persistBatch(batch);
        navigate('novoLote', { editId: id });
    });
};

export const postBatch = async (event, id) => {
    event.stopPropagation();
    const batch = state.batches.find(b => b.id === id);
    if (!batch || isPosted(batch)) return;
    if (isMonthClosed(batch.date)) { showToast(closedMsg(batch.date), 'error'); return; }
    let d = 0, c = 0;
    for (const e of batch.entries) (e.type === 'D' ? (d += toCents(e.value)) : (c += toCents(e.value)));
    if (d === 0 || d !== c) { showToast('O lote não fecha (débitos ≠ créditos): edite antes de atualizar.', 'error'); return; }
    delete batch.status;
    batch.postedAt = Date.now();
    renderConsultaLotes();
    await persistBatch(batch);
    showToast(`Lote ${batchRef(batch)} atualizado.`);
};

export const unpostBatch = (event, id) => {
    event.stopPropagation();
    const batch = state.batches.find(b => b.id === id);
    if (!batch || !isPosted(batch)) return;
    const reason = lockReason(batch);
    if (reason) { showToast(reason, 'error'); return; }
    if (batch.entries.some(e => e.reconciled)) { showToast('O lote tem partidas conciliadas: desmarque-as na Conciliação primeiro.', 'error'); return; }
    if (batch.reversedBy || batch.reversalOf) { showToast('Lote ligado a um estorno não pode ser desatualizado.', 'error'); return; }
    showConfirm(`Desatualizar o lote ${batchRef(batch)}? Ele volta a ficar aberto e sai dos relatórios.`, async () => {
        batch.status = 'aberto';
        delete batch.postedAt;
        renderConsultaLotes();
        await persistBatch(batch);
        showToast(`Lote ${batchRef(batch)} voltou a ficar aberto.`);
    });
};

// Estorno: gera um lote atualizado com as partidas invertidas, na data de hoje
// (ou na data do lote, se ela for posterior). O original fica marcado como estornado.
export const reverseBatch = (event, id) => {
    event.stopPropagation();
    const batch = state.batches.find(b => b.id === id);
    if (!batch || !isPosted(batch) || batch.reversedBy || batch.reversalOf || batch.kind === 'closing') return;
    if (batch.kind === 'asset') { showToast(lockReason(batch), 'error'); return; }
    const today = todayISO();
    const date = batch.date > today ? batch.date : today;
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }
    const docType = batch.docType || 'MI';
    showConfirm(`Estornar o lote ${batchRef(batch)}? Será criado um lote ${docType} em ${formatDateBR(date)} com débitos e créditos invertidos.`, async () => {
        const { id: newId, seq } = nextBatchId();
        const rev = {
            id: newId, date, createdAt: Date.now(), postedAt: Date.now(),
            description: `Estorno de ${batchRef(batch)} - ${batch.description}`.slice(0, 250),
            docType, docNum: nextDocNum(docType, date), reversalOf: batch.id,
            entries: batch.entries.map(e => ({
                accountCode: e.accountCode, ccId: e.ccId, type: e.type === 'D' ? 'C' : 'D', value: e.value,
                ...(e.memo ? { memo: `Estorno - ${e.memo}` } : {}),
                ...(e.due ? { due: e.due } : {}),
            })),
        };
        state.batches.unshift(rev);
        state.nextBatchSeq = seq + 1;
        batch.reversedBy = newId;
        renderConsultaLotes();
        await persistBatch(rev);
        await persistBatch(batch);
        showToast(`Lote ${batchRef(batch)} estornado pelo ${batchRef(rev)}.`);
    });
};

export const deleteBatch = (event, id) => {
    event.stopPropagation();
    const batch = state.batches.find(b => b.id === id);
    if (!batch) return;
    const reason = lockReason(batch);
    if (reason) { showToast(reason, 'error'); return; }
    if (batch.reversedBy) { showToast('Este lote foi estornado: exclua primeiro o lote de estorno.', 'error'); return; }
    showConfirm(`Excluir o lote ${batchRef(batch)}? ${isPosted(batch) ? 'Os saldos das contas envolvidas serão alterados.' : ''}`, async () => {
        state.batches = state.batches.filter(b => b.id !== id);
        if (expandedBatchId === id) expandedBatchId = null;
        // Excluir o estorno libera o original
        const original = batch.reversalOf ? state.batches.find(b => b.id === batch.reversalOf) : null;
        if (original) delete original.reversedBy;
        renderConsultaLotes();
        await removeBatch(id);
        if (original) await persistBatch(original);
        showToast('Lote excluído.');
    });
};
