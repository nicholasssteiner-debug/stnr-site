// Imobilizado (como o módulo de bens do AASI):
//  - cadastro do bem (plaqueta, classe = conta do bem, departamento, aquisição, custo, taxa);
//  - aquisição gera lote IN: D conta do bem × C contrapartida (1231099 a classificar, no religioso);
//  - depreciação mensal, igual à fórmula do AASI (PLANT_ASSET_CALCULATION):
//        mensal = custo × (taxa anual / 12) / 100, limitada ao valor líquido;
//    o mês da aquisição conta inteiro; meses não calculados entram no próximo cálculo (atrasados);
//    gera lote IN no último dia do mês: D despesa × C depreciação acumulada, por classe e departamento;
//  - baixa (alienação, sinistro, obsolescência): C custo, D depreciação acumulada, D líquido na conta de baixa;
//  - inventário × razão por classe (como o "Comparativo Inventário × Razão" do AASI).
// Lote do imobilizado (kind 'asset') não se edita na Consulta de Lotes: desfaz-se por aqui.
import { state } from './state.js';
import { toCents, fromCents, formatCents, formatCentsPlain, formatDateBR, escapeHtml, padSeq, todayISO, applyMoneyMask, parseCentsInput } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistAsset, removeAsset, persistBatch, removeBatch, persistState } from './workspaces.js';
import { getAccount, hasChildren, isPostingAccount, codeFromInput, isSelfOrDescendant, isDebitNature } from './accounts.js';
import { getCostCenterName } from './costCenters.js';
import { nextBatchId, nextDocNum, batchRef, postedBatches, isMonthClosed, closedMsg, monthLabel, hasAllocatedEntries, hasReconSets } from './batchMeta.js';

const DISPOSAL_TYPES = { alienacao: 'Alienação (venda)', sinistro: 'Sinistro', obsolescencia: 'Obsolescência e outros' };
const view = { tab: 'bens', q: '', fclass: '', fsit: 'ativos', expanded: null, editId: null, disposeId: null };

// ---------- Datas ----------
const ymOf = (date) => String(date || '').slice(0, 7);
const nextYm = (ym) => { let [y, m] = ym.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
const prevYm = (ym) => { let [y, m] = ym.split('-').map(Number); m--; if (m < 1) { m = 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };
const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };

// ---------- Classes ----------
export const assetClassOf = (code) => (state.assetClasses || []).find(c => c.code === code);
const accLabel = (code) => code ? `${code} - ${getAccount(code)?.name ?? '(não existe no plano)'}` : '';
const className = (code) => getAccount(code)?.name ?? code;
const validPosting = (code) => !!code && isPostingAccount(code) && !hasChildren(code);

// ---------- Cálculo ----------
const monthly = (a) => Math.round(toCents(a.cost) * a.rate / 1200);
const priorCents = (a, untilYm = null) => (a.priorDep && (!untilYm || a.priorUntil <= untilYm)) ? toCents(a.priorDep) : 0;
export const depCents = (a, untilYm = null) => priorCents(a, untilYm) + a.deps.filter(d => !untilYm || d.ym <= untilYm).reduce((s, d) => s + toCents(d.value), 0);
export const netCents = (a, untilYm = null) => toCents(a.cost) - depCents(a, untilYm);
const startYm = (a) => {
    const acq = ymOf(a.acqDate);
    return a.priorUntil && nextYm(a.priorUntil) > acq ? nextYm(a.priorUntil) : acq;
};

// Meses a depreciar do bem até `ym` (inclusive), com o valor de cada um
const pendingFor = (a, ym) => {
    const out = [];
    if (!a.rate || !a.acqDate) return out;
    const stopYm = a.disposal ? ymOf(a.disposal.date) : null;   // mês da baixa não deprecia
    const done = new Set(a.deps.map(d => d.ym));
    let net = netCents(a);
    const step = monthly(a);
    for (let m = startYm(a); m <= ym; m = nextYm(m)) {
        if (stopYm && m >= stopYm) break;
        if (done.has(m)) continue;
        const v = Math.min(step, net);
        if (v <= 0) break;
        out.push({ ym: m, cents: v });
        net -= v;
    }
    return out;
};

const deprRuns = () => state.batches.filter(b => b.kind === 'asset' && b.assetOp === 'depr').sort((a, b) => a.deprMonth.localeCompare(b.deprMonth));
const lastRunYm = () => deprRuns().at(-1)?.deprMonth || '';

// Motivo que impede mexer no lote ('' se pode)
const batchLock = (b) => {
    if (!b) return '';
    if (isMonthClosed(b.date)) return closedMsg(b.date);
    if (hasAllocatedEntries(b)) return `O lote ${batchRef(b)} tem partidas alocadas: desaloque-as primeiro.`;
    if (hasReconSets(b)) return `O lote ${batchRef(b)} tem partidas conciliadas: desfaça a conciliação primeiro.`;
    return '';
};

const newAssetBatch = (date, description, entries, extra) => {
    const { id, seq } = nextBatchId();
    state.nextBatchSeq = seq + 1;
    return { id, date, description, createdAt: Date.now(), postedAt: Date.now(), kind: 'asset', docType: 'IN', docNum: nextDocNum('IN', date), entries, ...extra };
};
const totals = (entries) => entries.reduce((t, e) => (t[e.type] += toCents(e.value), t), { D: 0, C: 0 });

// ---------- Tela ----------
export const initImobilizado = () => {
    fillSelects();
    imobTab(view.tab);
};

export const imobTab = (tab) => {
    view.tab = tab;
    ['bens', 'depr', 'inv', 'classes'].forEach(t => {
        document.getElementById(`imob-area-${t}`).classList.toggle('hidden', t !== tab);
        document.getElementById(`imob-tab-${t}`).classList.toggle('active', t === tab);
    });
    renderSummary();
    if (tab === 'bens') renderBens();
    if (tab === 'depr') renderDepr();
    if (tab === 'inv') renderInventario();
    if (tab === 'classes') renderClasses();
    refreshIcons();
};

const fillSelects = () => {
    const classes = [...(state.assetClasses || [])].sort((a, b) => a.code.localeCompare(b.code));
    const clsOpts = classes.map(c => `<option value="${escapeHtml(c.code)}">${escapeHtml(c.code)} - ${escapeHtml(className(c.code))}${c.rate ? ` (${c.rate}% a.a.)` : ''}</option>`).join('');
    document.getElementById('imob-f-class').innerHTML = '<option value="">Escolha a classe (conta do bem)</option>' + clsOpts;
    document.getElementById('imob-fclass').innerHTML = '<option value="">Todas as classes</option>' + clsOpts;
    const ccOpts = state.costCenters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} - ${escapeHtml(c.name)}</option>`).join('');
    document.getElementById('imob-f-cc').innerHTML = ccOpts;
    document.getElementById('imob-inv-cc').innerHTML = '<option value="">Todos os departamentos</option>' + ccOpts;
};

const renderSummary = () => {
    const active = state.assets.filter(a => !a.disposal);
    const cost = active.reduce((s, a) => s + toCents(a.cost), 0);
    const dep = active.reduce((s, a) => s + depCents(a), 0);
    document.getElementById('imob-s-count').innerText = `${active.length} (${state.assets.length - active.length} baixado(s))`;
    document.getElementById('imob-s-cost').innerText = formatCents(cost);
    document.getElementById('imob-s-dep').innerText = formatCents(dep);
    document.getElementById('imob-s-net').innerText = formatCents(cost - dep);
    document.getElementById('imob-s-last').innerText = lastRunYm() ? monthLabel(lastRunYm()) : 'nenhum';
};

// ---------- Bens ----------
export const setImobFilter = (field, value) => { view[field] = value; renderBens(); };

const renderBens = () => {
    const q = view.q.trim().toLowerCase();
    const list = state.assets.filter(a =>
        (!view.fclass || a.classCode === view.fclass) &&
        (view.fsit === 'todos' || (view.fsit === 'baixados' ? !!a.disposal : !a.disposal)) &&
        (!q || `${a.tag} ${a.name} ${a.supplier} ${a.doc}`.toLowerCase().includes(q)))
        .sort((a, b) => (Number(a.tag) || 0) - (Number(b.tag) || 0) || a.tag.localeCompare(b.tag));
    const tbody = document.getElementById('imob-tbody');
    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="11" class="text-center muted py-8">${state.assets.length ? 'Nenhum bem com esses filtros.' : 'Nenhum bem cadastrado. Use "Novo bem" para cadastrar.'}</td></tr>`;
        document.getElementById('imob-count').innerText = '';
        return;
    }
    let tc = 0, td = 0;
    tbody.innerHTML = list.map(a => {
        const dep = depCents(a), cost = toCents(a.cost);
        tc += cost; td += dep;
        const sit = a.disposal
            ? `<span class="badge badge-gray" title="${escapeHtml(DISPOSAL_TYPES[a.disposal.type])}">baixado ${formatDateBR(a.disposal.date)}</span>`
            : cost - dep <= 0 && a.rate ? '<span class="badge badge-orange">totalmente depreciado</span>'
            : '<span class="badge badge-green">ativo</span>';
        const id = escapeHtml(a.id);
        const actions = a.disposal
            ? `<button class="icon-btn" title="Desfazer a baixa" onclick="undoDisposal('${id}')"><i data-lucide="undo-2" class="w-[18px] h-[18px]"></i></button>`
            : `<button class="icon-btn" title="Editar" onclick="editAsset('${id}')"><i data-lucide="pencil" class="w-[18px] h-[18px]"></i></button>
               <button class="icon-btn" title="Baixar o bem" onclick="openDisposal('${id}')"><i data-lucide="archive-x" class="w-[18px] h-[18px]"></i></button>
               <button class="icon-btn danger" title="Excluir (só sem depreciação)" onclick="deleteAsset('${id}')"><i data-lucide="trash-2" class="w-[18px] h-[18px]"></i></button>`;
        const row = `
            <tr class="cursor-pointer hover:bg-white/5" onclick="toggleAssetCard('${id}')">
                <td class="font-mono whitespace-nowrap">${escapeHtml(a.tag)}</td>
                <td>${escapeHtml(a.name)}${a.doc ? `<div class="text-xs muted">NF ${escapeHtml(a.doc)}${a.supplier ? ` · ${escapeHtml(a.supplier)}` : ''}</div>` : a.supplier ? `<div class="text-xs muted">${escapeHtml(a.supplier)}</div>` : ''}</td>
                <td class="text-xs">${escapeHtml(a.classCode)}<div class="muted">${escapeHtml(className(a.classCode))}</div></td>
                <td class="text-xs whitespace-nowrap">${escapeHtml(getCostCenterName(a.ccId))}</td>
                <td class="whitespace-nowrap">${formatDateBR(a.acqDate)}</td>
                <td class="text-right whitespace-nowrap">${formatCents(cost)}</td>
                <td class="text-right">${a.rate ? `${a.rate}%` : '--'}</td>
                <td class="text-right whitespace-nowrap">${formatCents(dep)}</td>
                <td class="text-right whitespace-nowrap font-semibold">${formatCents(cost - dep)}</td>
                <td>${sit}</td>
                <td class="text-right whitespace-nowrap" onclick="event.stopPropagation()">${actions}</td>
            </tr>`;
        return row + (view.expanded === a.id ? assetCard(a) : '');
    }).join('');
    document.getElementById('imob-count').innerText = `${list.length} bem(ns) · custo ${formatCents(tc)} · depreciação ${formatCents(td)} · líquido ${formatCents(tc - td)}`;
    refreshIcons();
};

// Ficha do bem: lançamentos de aquisição, depreciação mês a mês e baixa
const assetCard = (a) => {
    const ref = (id) => { const b = state.batches.find(x => x.id === id); return b ? escapeHtml(batchRef(b)) : '--'; };
    const lines = [];
    if (a.acqBatchId) lines.push(`<li>Aquisição em ${formatDateBR(a.acqDate)}: ${formatCents(toCents(a.cost))} · lote ${ref(a.acqBatchId)}</li>`);
    else lines.push(`<li>Implantação (sem lote de aquisição no SysContábil)${a.priorDep ? `: depreciação acumulada de ${formatCents(toCents(a.priorDep))} até ${monthLabel(a.priorUntil)}` : ''}</li>`);
    const deps = [...a.deps].sort((x, y) => x.ym.localeCompare(y.ym));
    if (deps.length) lines.push(`<li>Depreciação: ${deps.map(d => `${monthLabel(d.ym)} ${formatCents(toCents(d.value))} <span class="muted">(${ref(d.batchId)})</span>`).join(' · ')}</li>`);
    else lines.push(`<li class="muted">Sem depreciação calculada${a.rate ? '' : ' (classe/bem com taxa zero)'}.</li>`);
    if (a.rate) lines.push(`<li class="muted">Cota mensal: ${formatCents(monthly(a))} (${a.rate}% a.a. ÷ 12 sobre ${formatCents(toCents(a.cost))}); vida útil de ${Math.ceil(100 / a.rate * 12)} meses.</li>`);
    if (a.disposal) lines.push(`<li>Baixa por ${escapeHtml(DISPOSAL_TYPES[a.disposal.type])} em ${formatDateBR(a.disposal.date)} · lote ${ref(a.disposal.batchId)}${a.disposal.history ? ` · ${escapeHtml(a.disposal.history)}` : ''}</li>`);
    return `<tr><td colspan="11" class="bg-black/20 px-6 py-3"><ul class="text-xs space-y-1 list-disc pl-4">${lines.join('')}</ul></td></tr>`;
};

export const toggleAssetCard = (id) => { view.expanded = view.expanded === id ? null : id; renderBens(); };

// ---------- Formulário ----------
const f = (id) => document.getElementById(`imob-f-${id}`);

export const openAssetForm = () => {
    view.editId = null;
    document.getElementById('imob-form-title').innerText = 'Novo bem';
    f('tag').value = String(state.nextAssetSeq || 1);
    ['name', 'supplier', 'doc', 'cost', 'prior', 'contra'].forEach(k => { f(k).value = ''; });
    f('class').value = '';
    f('cc').value = state.costCenters[0]?.id || '';
    f('date').value = todayISO();
    f('rate').value = '';
    f('mode').value = 'novo';
    f('prior-until').value = '';
    setFormLocked(false);
    onAssetModeChange();
    document.getElementById('imob-form').classList.remove('hidden');
    f('name').focus();
};

export const closeAssetForm = () => { document.getElementById('imob-form').classList.add('hidden'); view.editId = null; };

const setFormLocked = (locked) => {
    ['class', 'cc', 'date', 'cost', 'rate', 'mode', 'contra', 'prior', 'prior-until'].forEach(k => { f(k).disabled = locked; });
    document.getElementById('imob-form-locked').classList.toggle('hidden', !locked);
};

export const onAssetClassChange = () => {
    const cls = assetClassOf(f('class').value);
    if (!cls) return;
    f('rate').value = String(cls.rate);
    if (!f('contra').value && cls.acq) f('contra').value = accLabel(cls.acq);
};

export const onAssetModeChange = () => {
    const impl = f('mode').value === 'implantacao';
    document.getElementById('imob-f-contra-wrap').classList.toggle('hidden', impl);
    document.getElementById('imob-f-prior-wrap').classList.toggle('hidden', !impl);
};

export const onAssetMoneyInput = (input) => applyMoneyMask(input);

export const editAsset = (id) => {
    const a = state.assets.find(x => x.id === id);
    if (!a) return;
    view.editId = id;
    document.getElementById('imob-form-title').innerText = `Editar bem ${a.tag}`;
    f('tag').value = a.tag; f('name').value = a.name; f('supplier').value = a.supplier; f('doc').value = a.doc;
    f('class').value = a.classCode; f('cc').value = a.ccId; f('date').value = a.acqDate;
    f('cost').value = formatCentsPlain(toCents(a.cost));
    f('rate').value = String(a.rate);
    f('mode').value = a.acqBatchId ? 'novo' : 'implantacao';
    f('contra').value = accLabel(a.acqContra || assetClassOf(a.classCode)?.acq || '');
    f('prior').value = a.priorDep ? formatCentsPlain(toCents(a.priorDep)) : '';
    f('prior-until').value = a.priorUntil ? lastDay(a.priorUntil) : '';
    setFormLocked(a.deps.length > 0);
    onAssetModeChange();
    document.getElementById('imob-form').classList.remove('hidden');
    document.getElementById('imob-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const acqEntries = (a, cls, contra) => [
    { accountCode: cls.code, ccId: a.ccId, type: 'D', value: a.cost, memo: `Aquisição ${a.tag} - ${a.name}${a.doc ? ` / NF ${a.doc}` : ''}` },
    { accountCode: contra, ccId: a.ccId, type: 'C', value: a.cost, memo: `Aquisição ${a.tag} - ${a.name}${a.doc ? ` / NF ${a.doc}` : ''}` },
];

export const saveAsset = async (e) => {
    if (e) e.preventDefault();
    const editing = view.editId ? state.assets.find(x => x.id === view.editId) : null;
    const tag = f('tag').value.trim(), name = f('name').value.trim();
    if (!tag || !name) { showToast('Informe a plaqueta e a descrição do bem.', 'error'); return; }
    if (state.assets.some(a => a.tag === tag && a.id !== editing?.id)) { showToast(`Já existe um bem com a plaqueta ${tag}.`, 'error'); return; }
    const basic = { tag, name, supplier: f('supplier').value.trim(), doc: f('doc').value.trim() };

    // Bem já depreciado: só os dados descritivos mudam (o resto mudaria o que já foi contabilizado)
    if (editing && editing.deps.length) {
        Object.assign(editing, basic);
        await persistAsset(editing);
        closeAssetForm(); imobTab('bens');
        showToast(`Bem ${tag} atualizado.`);
        return;
    }

    const cls = assetClassOf(f('class').value);
    const ccId = f('cc').value;
    const acqDate = f('date').value;
    const cost = fromCents(parseCentsInput(f('cost').value));
    const rate = Number(String(f('rate').value).replace(',', '.'));
    const impl = f('mode').value === 'implantacao';
    if (!cls) { showToast('Escolha a classe do bem.', 'error'); return; }
    if (!validPosting(cls.code)) { showToast(`A conta da classe (${cls.code}) não é analítica de lançamento: ajuste na aba Classes.`, 'error'); return; }
    if (!ccId) { showToast('Escolha o departamento.', 'error'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(acqDate)) { showToast('Informe a data de aquisição.', 'error'); return; }
    if (!(cost > 0)) { showToast('Informe o valor de aquisição.', 'error'); return; }
    if (!(rate >= 0) || rate > 100) { showToast('Taxa anual inválida (0 a 100%).', 'error'); return; }
    if (rate > 0 && !(validPosting(cls.accum) && validPosting(cls.expense))) { showToast(`A classe ${cls.code} não tem as contas de depreciação: ajuste na aba Classes.`, 'error'); return; }

    let contra = '', priorDep = 0, priorUntil = '';
    if (impl) {
        priorDep = fromCents(parseCentsInput(f('prior').value));
        priorUntil = ymOf(f('prior-until').value);
        if (priorDep > 0 && !/^\d{4}-\d{2}$/.test(priorUntil)) { showToast('Informe até que mês vai a depreciação acumulada.', 'error'); return; }
        if (priorDep > cost) { showToast('A depreciação acumulada não pode passar do custo.', 'error'); return; }
        if (priorDep > 0 && priorUntil < ymOf(acqDate)) { showToast('O mês da depreciação acumulada é anterior à aquisição.', 'error'); return; }
    } else {
        contra = codeFromInput(f('contra').value);
        if (!validPosting(contra)) { showToast('Escolha a contrapartida da aquisição (conta analítica), ex.: fornecedor ou "Aquisição a Classificar".', 'error'); return; }
        if (contra === cls.code) { showToast('A contrapartida não pode ser a própria conta do bem.', 'error'); return; }
        if (isMonthClosed(acqDate)) { showToast(closedMsg(acqDate), 'error'); return; }
    }

    const oldBatch = editing?.acqBatchId ? state.batches.find(b => b.id === editing.acqBatchId) : null;
    const lock = batchLock(oldBatch);
    if (lock) { showToast(lock, 'error'); return; }

    const asset = editing || { id: `BEM-${padSeq(state.nextAssetSeq || 1, 6)}`, createdAt: Date.now(), deps: [] };
    Object.assign(asset, basic, { classCode: cls.code, ccId, acqDate, cost: Math.round(cost * 100) / 100, rate });
    delete asset.priorDep; delete asset.priorUntil; delete asset.acqContra;
    if (impl && priorDep > 0) Object.assign(asset, { priorDep, priorUntil });
    if (!impl) asset.acqContra = contra;

    // Lote de aquisição: cria, refaz ou remove conforme o modo
    if (impl) {
        if (oldBatch) { state.batches = state.batches.filter(b => b.id !== oldBatch.id); await removeBatch(oldBatch.id); }
        delete asset.acqBatchId;
    } else if (oldBatch) {
        const monthChanged = ymOf(oldBatch.date) !== ymOf(acqDate);
        oldBatch.date = acqDate;
        if (monthChanged) oldBatch.docNum = nextDocNum('IN', acqDate, oldBatch.id);
        oldBatch.description = `Aquisição do bem ${asset.tag} - ${asset.name}`;
        oldBatch.entries = acqEntries(asset, cls, contra);
        oldBatch.updatedAt = Date.now();
        await persistBatch(oldBatch);
    } else {
        const b = newAssetBatch(acqDate, `Aquisição do bem ${asset.tag} - ${asset.name}`, acqEntries(asset, cls, contra), { assetOp: 'acq', assetId: asset.id });
        state.batches.unshift(b);
        asset.acqBatchId = b.id;
        await persistBatch(b);
    }

    if (!editing) {
        state.assets.push(asset);
        state.nextAssetSeq = (state.nextAssetSeq || 1) + 1;
        const n = Number(tag);
        if (Number.isInteger(n) && n >= state.nextAssetSeq) state.nextAssetSeq = n + 1;
    }
    await persistAsset(asset);
    persistState();
    closeAssetForm();
    view.expanded = asset.id;
    imobTab('bens');
    const b = asset.acqBatchId ? state.batches.find(x => x.id === asset.acqBatchId) : null;
    showToast(`Bem ${asset.tag} ${editing ? 'atualizado' : 'cadastrado'}${b ? ` · lote de aquisição ${batchRef(b)}` : ' (implantação, sem lote)'}.`);
};

export const deleteAsset = (id) => {
    const a = state.assets.find(x => x.id === id);
    if (!a) return;
    if (a.deps.length) { showToast('O bem já tem depreciação calculada: não pode ser excluído. Use a baixa.', 'error'); return; }
    const b = a.acqBatchId ? state.batches.find(x => x.id === a.acqBatchId) : null;
    const lock = batchLock(b);
    if (lock) { showToast(lock, 'error'); return; }
    showConfirm(`Excluir o bem ${a.tag} - ${a.name}?${b ? ` O lote de aquisição ${batchRef(b)} também será excluído.` : ''}`, async () => {
        state.assets = state.assets.filter(x => x.id !== id);
        if (b) { state.batches = state.batches.filter(x => x.id !== b.id); await removeBatch(b.id); }
        await removeAsset(id);
        imobTab('bens');
        showToast(`Bem ${a.tag} excluído.`);
    });
};

// ---------- Baixa ----------
const disposalAccount = (cls, type) => type === 'alienacao' ? cls.sale : cls.loss;

export const openDisposal = (id) => {
    const a = state.assets.find(x => x.id === id);
    if (!a || a.disposal) return;
    view.disposeId = id;
    document.getElementById('imob-b-info').innerText = `${a.tag} - ${a.name} · custo ${formatCents(toCents(a.cost))} · depreciação ${formatCents(depCents(a))} · líquido ${formatCents(netCents(a))}`;
    document.getElementById('imob-b-date').value = todayISO();
    document.getElementById('imob-b-type').value = 'obsolescencia';
    document.getElementById('imob-b-hist').value = '';
    const modal = document.getElementById('imob-baixa-modal');
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.remove('opacity-0'));
    refreshIcons();
};

export const closeDisposal = () => {
    const modal = document.getElementById('imob-baixa-modal');
    modal.classList.add('opacity-0');
    setTimeout(() => modal.classList.add('hidden'), 250);
    view.disposeId = null;
};

export const confirmDisposal = async (e) => {
    if (e) e.preventDefault();
    const a = state.assets.find(x => x.id === view.disposeId);
    if (!a) return;
    const date = document.getElementById('imob-b-date').value;
    const type = document.getElementById('imob-b-type').value;
    const history = document.getElementById('imob-b-hist').value.trim();
    const cls = assetClassOf(a.classCode);
    const dm = ymOf(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Informe a data da baixa.', 'error'); return; }
    if (date < a.acqDate) { showToast('A baixa não pode ser anterior à aquisição.', 'error'); return; }
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }
    if (!cls) { showToast(`A classe ${a.classCode} não existe mais: recrie-a na aba Classes.`, 'error'); return; }
    const later = a.deps.filter(d => d.ym >= dm).map(d => d.ym).sort();
    if (later.length) { showToast(`O bem já tem depreciação de ${monthLabel(later[0])} em diante: desfaça esse cálculo ou use uma data de baixa posterior.`, 'error'); return; }
    const missing = pendingFor(a, prevYm(dm));
    if (missing.length) { showToast(`Falta calcular a depreciação de ${missing.map(m => monthLabel(m.ym)).join(', ')} antes de baixar.`, 'error'); return; }

    const cost = toCents(a.cost), dep = depCents(a), net = cost - dep;
    const target = disposalAccount(cls, type);
    if (!validPosting(cls.code) || (dep > 0 && !validPosting(cls.accum)) || (net > 0 && !validPosting(target))) {
        showToast(`Faltam contas na classe ${cls.code} (depreciação acumulada ou conta de baixa por ${DISPOSAL_TYPES[type]}): ajuste na aba Classes.`, 'error'); return;
    }
    const memo = `Baixa por ${DISPOSAL_TYPES[type].toLowerCase()} ${a.tag} - ${a.name}${history ? ` / ${history}` : ''}`;
    const entries = [{ accountCode: cls.code, ccId: a.ccId, type: 'C', value: fromCents(cost), memo }];
    if (dep > 0) entries.push({ accountCode: cls.accum, ccId: a.ccId, type: 'D', value: fromCents(dep), memo });
    if (net > 0) entries.push({ accountCode: target, ccId: a.ccId, type: 'D', value: fromCents(net), memo });

    const b = newAssetBatch(date, `Baixa do bem ${a.tag} - ${a.name}`, entries, { assetOp: 'disposal', assetId: a.id });
    state.batches.unshift(b);
    a.disposal = { date, type, batchId: b.id, history };
    closeDisposal();
    await persistBatch(b);
    await persistAsset(a);
    imobTab('bens');
    showToast(`Bem ${a.tag} baixado · lote ${batchRef(b)}.`);
};

export const undoDisposal = (id) => {
    const a = state.assets.find(x => x.id === id);
    if (!a?.disposal) return;
    const b = state.batches.find(x => x.id === a.disposal.batchId);
    const lock = batchLock(b);
    if (lock) { showToast(lock, 'error'); return; }
    showConfirm(`Desfazer a baixa do bem ${a.tag}?${b ? ` O lote ${batchRef(b)} será excluído.` : ''} Os meses não depreciados desde a baixa entram no próximo cálculo.`, async () => {
        delete a.disposal;
        if (b) { state.batches = state.batches.filter(x => x.id !== b.id); await removeBatch(b.id); }
        await persistAsset(a);
        imobTab('bens');
        showToast(`Baixa do bem ${a.tag} desfeita.`);
    });
};

// ---------- Depreciação ----------
const suggestedMonth = () => {
    const last = lastRunYm();
    return last ? nextYm(last) : prevYm(ymOf(todayISO()));
};

// Linhas do cálculo do mês: por bem, os meses pendentes até `ym`
const computeRun = (ym) => {
    const lines = [];
    for (const a of state.assets) {
        if (!a.acqDate || ymOf(a.acqDate) > ym) continue;
        const months = pendingFor(a, ym);
        if (months.length) lines.push({ asset: a, months, cents: months.reduce((s, m) => s + m.cents, 0) });
    }
    return lines;
};

export const onDeprMonthChange = () => renderDepr(true);

const renderDepr = (keepMonth = false) => {
    const input = document.getElementById('imob-d-month');
    if (!keepMonth || !input.value) input.value = lastDay(suggestedMonth());
    const ym = ymOf(input.value);
    if (/^\d{4}-\d{2}$/.test(ym) && input.value !== lastDay(ym)) input.value = lastDay(ym);   // mostra o último dia: data do lote
    const last = lastRunYm();
    const info = document.getElementById('imob-d-info');
    const btn = document.getElementById('imob-d-btn');
    let block = '';
    if (!/^\d{4}-\d{2}$/.test(ym)) block = 'Escolha o mês.';
    else if (last && ym <= last) block = `A depreciação já foi calculada até ${monthLabel(last)}. Para recalcular, desfaça os cálculos a partir do mês desejado.`;
    else if (ym > ymOf(todayISO())) block = 'Não se calcula depreciação de mês futuro.';
    else if (isMonthClosed(lastDay(ym))) block = closedMsg(lastDay(ym));

    const lines = block ? [] : computeRun(ym);
    // Resumo por classe e departamento (é assim que vai para o lote)
    const groups = new Map();
    let late = 0;
    for (const l of lines) {
        const k = `${l.asset.classCode}|${l.asset.ccId}`;
        const g = groups.get(k) || { classCode: l.asset.classCode, ccId: l.asset.ccId, n: 0, cents: 0 };
        g.n++; g.cents += l.cents; groups.set(k, g);
        late += l.months.filter(m => m.ym < ym).length;
    }
    const total = lines.reduce((s, l) => s + l.cents, 0);
    document.getElementById('imob-d-tbody').innerHTML = block
        ? `<tr><td colspan="6" class="text-center muted py-6">${escapeHtml(block)}</td></tr>`
        : !groups.size ? '<tr><td colspan="6" class="text-center muted py-6">Nada a depreciar nesse mês (sem bens ativos com saldo a depreciar).</td></tr>'
        : [...groups.values()].sort((a, b) => a.classCode.localeCompare(b.classCode) || a.ccId.localeCompare(b.ccId)).map(g => {
            const cls = assetClassOf(g.classCode);
            return `<tr>
                <td class="text-xs">${escapeHtml(g.classCode)}<div class="muted">${escapeHtml(className(g.classCode))}</div></td>
                <td class="text-xs">${escapeHtml(getCostCenterName(g.ccId))}</td>
                <td class="text-center">${g.n}</td>
                <td class="text-xs">D ${escapeHtml(cls?.expense || '?')}</td>
                <td class="text-xs">C ${escapeHtml(cls?.accum || '?')}</td>
                <td class="text-right font-semibold whitespace-nowrap">${formatCents(g.cents)}</td>
            </tr>`;
        }).join('');
    info.innerText = block ? '' : `${lines.length} bem(ns) · total ${formatCents(total)}${late ? ` · inclui ${late} cota(s) de meses anteriores não calculados (atrasadas)` : ''}`;
    btn.disabled = !!block || !lines.length;

    // Cálculos já feitos
    const runs = deprRuns().reverse();
    document.getElementById('imob-runs-tbody').innerHTML = runs.length ? runs.map((b, i) => {
        const cents = b.entries.filter(e => e.type === 'D').reduce((s, e) => s + toCents(e.value), 0);
        const n = state.assets.filter(a => a.deps.some(d => d.batchId === b.id)).length;
        return `<tr>
            <td class="font-semibold">${escapeHtml(monthLabel(b.deprMonth))}</td>
            <td class="whitespace-nowrap">${escapeHtml(batchRef(b))}</td>
            <td class="text-center">${n}</td>
            <td class="text-right whitespace-nowrap">${formatCents(cents)}</td>
            <td class="text-xs muted whitespace-nowrap">${b.postedAt ? new Date(b.postedAt).toLocaleString('pt-BR') : ''}</td>
            <td class="text-center">${i === 0 ? `<button class="btn btn-ghost btn-sm" onclick="undoDepreciation('${escapeHtml(b.id)}')"><i data-lucide="undo-2" class="w-4 h-4"></i> Desfazer</button>` : ''}</td>
        </tr>`;
    }).join('') : '<tr><td colspan="6" class="text-center muted py-6">Nenhum cálculo feito ainda.</td></tr>';
    refreshIcons();
};

export const calcDepreciation = () => {
    const ym = ymOf(document.getElementById('imob-d-month').value);
    const last = lastRunYm();
    if (!/^\d{4}-\d{2}$/.test(ym) || (last && ym <= last) || ym > ymOf(todayISO())) { renderDepr(true); return; }
    const date = lastDay(ym);
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }
    const lines = computeRun(ym);
    if (!lines.length) { showToast('Nada a depreciar nesse mês.', 'error'); return; }

    const groups = new Map();
    for (const l of lines) {
        const k = `${l.asset.classCode}|${l.asset.ccId}`;
        groups.set(k, (groups.get(k) || 0) + l.cents);
    }
    const memo = `Depreciação ${monthLabel(ym)}`;
    const entries = [];
    for (const [k, cents] of groups) {
        const [classCode, ccId] = k.split('|');
        const cls = assetClassOf(classCode);
        if (!cls || !validPosting(cls.expense) || !validPosting(cls.accum)) { showToast(`A classe ${classCode} não tem as contas de depreciação válidas: ajuste na aba Classes.`, 'error'); return; }
        entries.push({ accountCode: cls.expense, ccId, type: 'D', value: fromCents(cents), memo });
        entries.push({ accountCode: cls.accum, ccId, type: 'C', value: fromCents(cents), memo });
    }
    const t = totals(entries);
    const total = lines.reduce((s, l) => s + l.cents, 0);
    if (t.D !== t.C || t.D !== total) { showToast('Erro interno: o lote de depreciação não fecha.', 'error'); console.error({ entries, t, total }); return; }

    showConfirm(`Calcular a depreciação de ${monthLabel(ym)}? ${lines.length} bem(ns), total ${formatCents(total)}. Será gerado o lote IN em ${formatDateBR(date)} (D despesa × C depreciação acumulada, por classe e departamento).`, async () => {
        const b = newAssetBatch(date, `Depreciação do imobilizado ${monthLabel(ym)}`, entries, { assetOp: 'depr', deprMonth: ym });
        state.batches.unshift(b);
        for (const l of lines) for (const m of l.months) l.asset.deps.push({ ym: m.ym, value: fromCents(m.cents), batchId: b.id });
        await persistBatch(b);
        for (const l of lines) await persistAsset(l.asset);
        imobTab('depr');
        showToast(`Depreciação de ${monthLabel(ym)} calculada: ${formatCents(total)} · lote ${batchRef(b)}.`);
    });
};

export const undoDepreciation = (batchId) => {
    const b = state.batches.find(x => x.id === batchId);
    if (!b) return;
    if (b.deprMonth !== lastRunYm()) { showToast('Desfaça primeiro os cálculos dos meses seguintes.', 'error'); return; }
    const lock = batchLock(b);
    if (lock) { showToast(lock, 'error'); return; }
    const touched = state.assets.filter(a => a.deps.some(d => d.batchId === batchId));
    const blocked = touched.find(a => a.disposal && a.disposal.date > b.date);
    if (blocked) { showToast(`O bem ${blocked.tag} foi baixado depois desse cálculo: desfaça a baixa primeiro.`, 'error'); return; }
    showConfirm(`Desfazer a depreciação de ${monthLabel(b.deprMonth)}? O lote ${batchRef(b)} será excluído e ${touched.length} bem(ns) voltam ao valor anterior.`, async () => {
        for (const a of touched) a.deps = a.deps.filter(d => d.batchId !== batchId);
        state.batches = state.batches.filter(x => x.id !== batchId);
        await removeBatch(batchId);
        for (const a of touched) await persistAsset(a);
        imobTab('depr');
        showToast(`Depreciação de ${monthLabel(b.deprMonth)} desfeita.`);
    });
};

// ---------- Inventário × razão ----------
export const renderInventario = () => {
    const dateInput = document.getElementById('imob-inv-date');
    if (!dateInput.value) dateInput.value = todayISO();
    const date = dateInput.value;
    const cc = document.getElementById('imob-inv-cc').value;
    const ym = ymOf(date);

    const ledger = (code) => {
        if (!code) return 0;
        const acc = getAccount(code);
        let s = 0;
        for (const b of postedBatches()) {
            if (b.date > date) continue;
            for (const e of b.entries) {
                if (!isSelfOrDescendant(e.accountCode, code) || (cc && e.ccId !== cc)) continue;
                s += (e.type === 'D' ? 1 : -1) * toCents(e.value);
            }
        }
        return acc && !isDebitNature(acc) ? -s : s;   // saldo na natureza da conta
    };

    const rows = [];
    let T = { n: 0, cost: 0, dep: 0, lc: 0, ld: 0 };
    for (const cls of [...state.assetClasses].sort((a, b) => a.code.localeCompare(b.code))) {
        const list = state.assets.filter(a => a.classCode === cls.code && a.acqDate <= date && (!a.disposal || a.disposal.date > date) && (!cc || a.ccId === cc));
        const cost = list.reduce((s, a) => s + toCents(a.cost), 0);
        const dep = list.reduce((s, a) => s + depCents(a, ym), 0);
        const lc = ledger(cls.code);
        // Conta de depreciação compartilhada por várias classes: o razão aparece na primeira
        const sharedFirst = state.assetClasses.filter(c => c.accum === cls.accum).sort((a, b) => a.code.localeCompare(b.code))[0]?.code === cls.code;
        const ld = cls.accum && sharedFirst ? ledger(cls.accum) : 0;
        if (!list.length && !lc && !ld) continue;
        T.n += list.length; T.cost += cost; T.dep += dep; T.lc += lc; T.ld += ld;
        const diff = (x, y) => x === y ? '<span class="text-ok">0,00</span>' : `<span class="text-danger font-semibold">${formatCents(x - y)}</span>`;
        rows.push(`<tr>
            <td class="text-xs">${escapeHtml(cls.code)}<div class="muted">${escapeHtml(className(cls.code))}</div></td>
            <td class="text-center">${list.length}</td>
            <td class="text-right whitespace-nowrap">${formatCents(cost)}</td>
            <td class="text-right whitespace-nowrap">${formatCents(lc)}</td>
            <td class="text-right whitespace-nowrap">${diff(lc, cost)}</td>
            <td class="text-right whitespace-nowrap">${formatCents(dep)}</td>
            <td class="text-right whitespace-nowrap">${cls.accum ? (sharedFirst ? formatCents(ld) : '<span class="muted text-xs">na classe acima</span>') : '--'}</td>
            <td class="text-right whitespace-nowrap">${cls.accum && sharedFirst ? diff(ld, state.assetClasses.filter(c => c.accum === cls.accum).reduce((s, c) => s + state.assets.filter(a => a.classCode === c.code && a.acqDate <= date && (!a.disposal || a.disposal.date > date) && (!cc || a.ccId === cc)).reduce((t, a) => t + depCents(a, ym), 0), 0)) : ''}</td>
            <td class="text-right whitespace-nowrap font-semibold">${formatCents(cost - dep)}</td>
        </tr>`);
    }
    document.getElementById('imob-inv-tbody').innerHTML = rows.join('') || '<tr><td colspan="9" class="text-center muted py-6">Sem bens nem saldos de imobilizado até essa data.</td></tr>';
    document.getElementById('imob-inv-tfoot').innerHTML = rows.length ? `<tr class="font-bold">
        <td>Total</td><td class="text-center">${T.n}</td>
        <td class="text-right">${formatCents(T.cost)}</td><td class="text-right">${formatCents(T.lc)}</td><td class="text-right">${formatCents(T.lc - T.cost)}</td>
        <td class="text-right">${formatCents(T.dep)}</td><td class="text-right">${formatCents(T.ld)}</td><td class="text-right">${formatCents(T.ld - T.dep)}</td>
        <td class="text-right">${formatCents(T.cost - T.dep)}</td></tr>` : '';
};

// ---------- Classes ----------
const FIELDS = [
    ['accum', 'Depreciação acumulada'],
    ['expense', 'Despesa de depreciação'],
    ['acq', 'Contrapartida da aquisição'],
    ['sale', 'Baixa por alienação'],
    ['loss', 'Baixa por sinistro/obsolescência'],
];

const renderClasses = () => {
    const list = [...state.assetClasses].sort((a, b) => a.code.localeCompare(b.code));
    document.getElementById('imob-c-tbody').innerHTML = list.map(c => {
        const code = escapeHtml(c.code);
        const n = state.assets.filter(a => a.classCode === c.code).length;
        const bad = (v) => v && !validPosting(v) ? ' border-[var(--danger)]' : '';
        return `<tr>
            <td class="text-xs min-w-[12rem]">${code}<div class="muted">${escapeHtml(className(c.code))}</div>${validPosting(c.code) ? '' : '<div class="text-danger">conta não é analítica de lançamento</div>'}</td>
            <td><input type="number" min="0" max="100" step="0.01" class="input w-20 text-right" value="${c.rate}" onchange="updateAssetClass('${code}', 'rate', this.value)"></td>
            ${FIELDS.map(([k, label]) => `<td><input type="text" list="dl-contas-lancamento" class="input w-44 text-xs${bad(c[k])}" title="${escapeHtml(label)}${c[k] ? `: ${escapeHtml(accLabel(c[k]))}` : ''}" value="${escapeHtml(c[k])}" placeholder="--" onchange="updateAssetClass('${code}', '${k}', this.value)" autocomplete="off"></td>`).join('')}
            <td class="text-center">${n}</td>
            <td class="text-center"><button class="icon-btn danger" title="${n ? 'Classe com bens' : 'Excluir a classe'}" ${n ? 'disabled' : ''} onclick="removeAssetClass('${code}')"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td>
        </tr>`;
    }).join('') || '<tr><td colspan="10" class="text-center muted py-6">Nenhuma classe. Inclua a conta do bem abaixo.</td></tr>';
    refreshIcons();
};

export const updateAssetClass = (code, field, value) => {
    const cls = assetClassOf(code);
    if (!cls) return;
    if (field === 'rate') {
        const r = Number(String(value).replace(',', '.'));
        if (!(r >= 0) || r > 100) { showToast('Taxa inválida (0 a 100%).', 'error'); renderClasses(); return; }
        cls.rate = r;
    } else {
        const c = codeFromInput(value);
        if (c && !validPosting(c)) { showToast(`${c} não é conta analítica de lançamento.`, 'error'); renderClasses(); return; }
        cls[field] = c;
    }
    persistState();
    fillSelects();
    renderClasses();
    showToast(field === 'rate' ? `Taxa da classe ${code}: ${cls.rate}% a.a. (vale para bens cadastrados daqui em diante; cada bem guarda a sua).` : `Classe ${code} atualizada.`);
};

export const addAssetClass = () => {
    const input = document.getElementById('imob-c-new');
    const code = codeFromInput(input.value);
    if (!validPosting(code)) { showToast('Escolha a conta analítica do bem (ex.: Móveis e Utensílios).', 'error'); return; }
    if (assetClassOf(code)) { showToast('Essa conta já é uma classe.', 'error'); return; }
    state.assetClasses.push({ code, rate: 0, accum: '', expense: '', acq: '', sale: '', loss: '' });
    input.value = '';
    persistState();
    fillSelects();
    renderClasses();
    showToast(`Classe ${code} incluída: informe a taxa e as contas.`);
};

export const removeAssetClass = (code) => {
    if (state.assets.some(a => a.classCode === code)) return;
    showConfirm(`Excluir a classe ${code}?`, () => {
        state.assetClasses = state.assetClasses.filter(c => c.code !== code);
        persistState();
        fillSelects();
        renderClasses();
    });
};
