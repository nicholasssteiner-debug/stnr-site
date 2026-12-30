// Tela "Relatório Final": identidade da empresa (nome, logo, assinaturas), seções, orçamento e geração do PDF.
import { state, session } from './state.js';
import { toCents, fromCents, formatCentsPlain, applyMoneyMask, parseCentsInput, formatCents, escapeHtml, todayISO } from './utils.js';
import { showToast, refreshIcons } from './ui.js';
import { persistState } from './workspaces.js';
import { getChart } from './chartOfAccounts.js';
import { monthLabel, isMonthClosed, isPosted } from './batchMeta.js';
import { REPORT_SECTIONS, MAX_LOGO_CHARS, normalizeFinalReport } from './finalReportData.js';
import { computeFinalReport, buildResultLines } from './finalReportCalc.js';
import { buildFinalReportPdf } from './finalReportPdf.js';

const $ = (id) => document.getElementById(id);
const MAX_FILE = 15 * 1024 * 1024;
const view = { ym: '', wsId: null, previewUrl: '' };

// Só grava na atividade quando o usuário altera algo; até lá usa os valores padrão
const cfg = () => state.finalReport || normalizeFinalReport(null, state.chartId);
const edit = (fn) => {
    if (!state.finalReport) state.finalReport = cfg();
    fn(state.finalReport);
    persistState();
    dropPreview();
    renderChecks();
};
const companyName = () => cfg().company.trim() || state.workspaceName;

const dropPreview = () => {
    if (view.previewUrl) URL.revokeObjectURL(view.previewUrl);
    view.previewUrl = '';
    $('fr-preview').removeAttribute('src');
    $('fr-preview-card').classList.add('hidden');
};

// ---------- Tela ----------
export const initFinalReport = () => {
    // Trocou de atividade: volta ao mês mais recente com lançamento atualizado
    if (view.wsId !== session.workspaceId || !view.ym) {
        view.wsId = session.workspaceId;
        const last = state.batches.filter(isPosted).reduce((m, b) => b.date > m ? b.date : m, '');
        view.ym = (last && last < todayISO() ? last : todayISO()).slice(0, 7);
    }
    dropPreview();
    const c = cfg();
    $('fr-month').value = view.ym;
    $('fr-company').value = c.company;
    $('fr-company').placeholder = state.workspaceName;
    $('fr-title').value = c.title;
    $('fr-zeros').checked = c.zeros;
    $('fr-subs').checked = c.subs;
    $('fr-pct-cur').value = c.pctCur;
    $('fr-pct-prev').value = c.pctPrev;
    $('fr-signers').innerHTML = c.signers.map((s, i) => `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input type="text" class="input" placeholder="Nome" aria-label="Nome da assinatura ${i + 1}" value="${escapeHtml(s.name)}" onchange="setReportSigner(${i}, 'name', this.value)" autocomplete="off">
            <input type="text" class="input" placeholder="Cargo / registro" aria-label="Cargo da assinatura ${i + 1}" value="${escapeHtml(s.role)}" onchange="setReportSigner(${i}, 'role', this.value)" autocomplete="off">
        </div>`).join('');
    $('fr-sections').innerHTML = REPORT_SECTIONS.map(s => `
        <label class="dre-item"><input type="checkbox" ${c.hidden.includes(s.id) ? '' : 'checked'} onchange="toggleReportSection('${s.id}', this.checked)">
            <span class="text-sm">${escapeHtml(s.name)}${s.budget ? ' <span class="muted text-xs">(exige orçamento)</span>' : ''}</span></label>`).join('');
    renderLogo();
    renderBudget();
    renderChecks();
    refreshIcons();
};

const renderLogo = () => {
    const { logo } = cfg();
    $('fr-logo-box').innerHTML = logo
        ? `<img src="${logo}" alt="Logo da empresa" class="max-h-40 max-w-full object-contain">`
        : '<span class="text-sm text-gray-500">Nenhuma logo. A capa sai só com o nome.</span>';
    $('fr-logo-remove').style.display = logo ? '' : 'none';   // .btn define display e venceria a classe hidden
};

const renderChecks = () => {
    const c = cfg(), ym = view.ym, items = [];
    if (!ym) { $('fr-checks').innerHTML = ''; return; }
    const open = state.batches.filter(b => !isPosted(b) && b.date.slice(0, 7) <= ym).length;
    const rep = computeFinalReport(ym, c);
    items.push(rep.empty ? [false, 'Não há lançamentos atualizados nesta atividade.']
        : rep.diff ? [false, `O balanço de ${monthLabel(ym)} não fecha: diferença de ${formatCents(Math.abs(rep.diff))}.`] : [true, `Balanço de ${monthLabel(ym)} fechado: Ativo = Passivo + PL.`]);
    if (open) items.push([false, `${open} lote(s) aberto(s) até ${monthLabel(ym)} ficam fora do relatório.`]);
    items.push(isMonthClosed(`${ym}-01`) ? [true, `Mês ${monthLabel(ym)} fechado.`] : [false, `Mês ${monthLabel(ym)} ainda em aberto; a capa informa que os valores podem mudar.`]);
    if (!c.logo) items.push([false, 'Sem logo na capa.']);
    if (!rep.hasBudget) items.push([false, `Sem orçamento de ${ym.slice(0, 4)}: as duas páginas de comparação com o orçamento não saem.`]);
    $('fr-checks').innerHTML = items.map(([ok, text]) =>
        `<li class="flex items-start gap-2 ${ok ? 'text-ok' : 'text-warn'}"><i data-lucide="${ok ? 'check-circle' : 'alert-triangle'}" class="w-4 h-4 mt-0.5 shrink-0"></i><span>${escapeHtml(text)}</span></li>`).join('');
    refreshIcons();
};

export const setReportMonth = (value) => {
    if (!/^\d{4}-\d{2}$/.test(value)) { $('fr-month').value = view.ym; return; }
    view.ym = value;
    dropPreview();
    renderBudget();
    renderChecks();
};
export const setReportField = (field, value) => {
    edit(c => { c[field] = typeof c[field] === 'boolean' ? !!value : String(value).trim(); });
    if (field === 'title' && !cfg().title) { state.finalReport = normalizeFinalReport(state.finalReport, state.chartId); $('fr-title').value = cfg().title; }
};
export const setReportPct = (field, input) => {
    const n = Number(input.value);
    if (input.value === '' || !(n >= 0 && n <= 100)) { showToast('Informe um percentual entre 0 e 100.', 'error'); input.value = cfg()[field]; return; }
    edit(c => { c[field] = n; });
};
export const setReportSigner = (i, field, value) => edit(c => { c.signers[i][field] = value.trim(); });
export const toggleReportSection = (id, on) => edit(c => { c.hidden = on ? c.hidden.filter(x => x !== id) : [...new Set([...c.hidden, id])]; });

// ---------- Logo ----------
// Reduz a imagem para caber no documento da atividade; mantém a transparência quando possível.
const loadImage = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
    img.src = url;
});
const shrinkLogo = (img) => {
    const iw = img.naturalWidth || 800, ih = img.naturalHeight || 800;
    const draw = (max, white) => {
        const k = max / Math.max(iw, ih), canvas = document.createElement('canvas');
        // SVG pode ser ampliado sem perda; foto pequena fica no tamanho original
        const f = white === 'svg' ? k : Math.min(1, k);
        canvas.width = Math.max(1, Math.round(iw * f)); canvas.height = Math.max(1, Math.round(ih * f));
        const g = canvas.getContext('2d');
        if (white === true) { g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); }
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas;
    };
    return { png: (max, svg) => draw(max, svg ? 'svg' : false).toDataURL('image/png'), jpeg: (max) => draw(max, true).toDataURL('image/jpeg', .88) };
};
export const importReportLogo = async (input) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml|gif|bmp)$/.test(file.type)) { showToast('Use uma imagem PNG, JPG, WEBP ou SVG.', 'error'); return; }
    if (file.size > MAX_FILE) { showToast('Imagem muito grande (máximo de 15 MB).', 'error'); return; }
    const wsId = session.workspaceId;
    try {
        const s = shrinkLogo(await loadImage(file)), svg = file.type === 'image/svg+xml';
        const tries = [() => s.png(1000, svg), () => s.png(700, svg), () => s.jpeg(1000), () => s.jpeg(700), () => s.jpeg(400)];
        let logo = '';
        for (const t of tries) { const d = t(); if (d.length <= MAX_LOGO_CHARS) { logo = d; break; } }
        if (!logo) { showToast('Não foi possível reduzir a imagem. Tente uma versão mais simples da logo.', 'error'); return; }
        if (wsId !== session.workspaceId) return;   // trocou de atividade durante a leitura
        edit(c => { c.logo = logo; });
        renderLogo();
        showToast('Logo salva nesta atividade.');
    } catch (e) {
        console.error(e);
        showToast('Não foi possível ler essa imagem.', 'error');
    }
};
export const removeReportLogo = () => { edit(c => { c.logo = ''; }); renderLogo(); };

// ---------- Orçamento ----------
const renderBudget = () => {
    const year = view.ym.slice(0, 4), values = cfg().budget[year] || {};
    $('fr-budget-year').innerText = year;
    $('fr-budget-body').innerHTML = buildResultLines().rows.map(r => {
        if (r.k === 'L') return `<tr><td class="font-mono text-xs">${escapeHtml(r.code)}</td><td>${escapeHtml(r.label)}</td>
            <td class="text-right"><input type="text" inputmode="numeric" class="input money text-right" aria-label="Orçamento anual de ${escapeHtml(r.label)}" value="${values[r.id] ? formatCentsPlain(toCents(values[r.id])) : ''}" placeholder="0,00" data-line="${escapeHtml(r.id)}" oninput="onReportBudgetInput(this)" onchange="saveReportBudget(this)"></td></tr>`;
        return r.k === 'H' || r.k === 'S' ? `<tr class="dre-header"><td colspan="3">${escapeHtml(r.label)}</td></tr>` : '';
    }).join('');
};
export const onReportBudgetInput = (input) => applyMoneyMask(input);
export const saveReportBudget = (input) => {
    const year = view.ym.slice(0, 4), value = fromCents(parseCentsInput(input.value));
    // Grava zero em vez de apagar: o Firestore mescla mapas e manteria o valor antigo
    edit(c => { c.budget[year] = { ...(c.budget[year] || {}), [input.dataset.line]: value }; });
};

// ---------- PDF ----------
const build = () => {
    if (!view.ym) { showToast('Escolha o mês do relatório.', 'error'); return null; }
    if (!window.jspdf) { showToast('O gerador de PDF não carregou. Recarregue a página.', 'error'); return null; }
    try {
        const c = cfg(), rep = computeFinalReport(view.ym, c);
        if (rep.empty) { showToast('Não há lançamentos atualizados para gerar o relatório.', 'error'); return null; }
        const out = buildFinalReportPdf(rep, c, {
            company: companyName(), workspace: state.workspaceName, chart: getChart(state.chartId).label,
            user: (session.user?.email || '').split('@')[0], closed: isMonthClosed(`${view.ym}-01`),
            printedAt: new Date().toLocaleString('pt-BR').replace(',', ''),
        });
        if (!out.pages) { showToast('Marque pelo menos uma página do relatório.', 'error'); return null; }
        return out;
    } catch (e) {
        console.error(e);
        showToast('Erro ao gerar o relatório.', 'error');
        return null;
    }
};
const fileName = () => `Relatorio Final - ${companyName().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()} - ${view.ym}.pdf`;

export const downloadFinalReport = () => {
    const out = build();
    if (!out) return;
    out.doc.save(fileName());
    showToast(`Relatório final gerado: ${out.pages} página(s).`);
};
export const previewFinalReport = () => {
    const out = build();
    if (!out) return;
    dropPreview();
    view.previewUrl = URL.createObjectURL(out.doc.output('blob'));
    $('fr-preview').src = view.previewUrl;
    $('fr-preview-card').classList.remove('hidden');
    $('fr-preview-card').scrollIntoView({ behavior: 'smooth' });
};
