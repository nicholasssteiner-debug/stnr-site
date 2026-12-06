// Pró-labore do sócio (empresa do Simples Nacional, Anexos III/V: a CPP patronal já está no DAS).
// Calcula INSS (11%, contribuinte individual, com teto somado ao salário CLT) e IRRF (tabela 2026 com a
// redução da Lei 15.270/2025), gera o recibo em PDF (duas vias) e lança na atividade aberta:
//   D Pró-labore (despesa) / C INSS a recolher / C IRRF a recolher / C Pró-labore a pagar   (competência)
//   D Pró-labore a pagar / C Bancos                                                     (pagamento ao sócio)
//   D INSS a recolher / D IRRF a recolher / C Bancos                                    (DARF da DCTFWeb)
// O bruto lançado vira a folha do fator R no Emissor de RPS.
import { state } from './state.js';
import { toCents, fromCents, formatCents, formatCentsPlain, parseCentsInput, applyMoneyMask, todayISO, formatDateBR, escapeHtml } from './utils.js';
import { showToast, showConfirm, refreshIcons } from './ui.js';
import { persistState, removeBatch } from './workspaces.js';
import { getAccount, codeFromInput } from './accounts.js';
import { isMonthClosed, closedMsg, hasAllocatedEntries, batchRef } from './batchMeta.js';
import { normalizeProlabore } from './prolaboreData.js';
import { normalizeRps } from './rpsData.js';
import { fatorRInfo } from './rps.js';
import { P, addM, mLab, lastDay, dueDay, lastBusinessDay, extenso, checkAccount, ccOrFirst, addBatch } from './fiscalCommon.js';

// ---------- Tabelas 2026 ----------
const SAL_MIN = 1621.00;            // salário mínimo 2026: piso do salário de contribuição
const TETO = 8475.55;               // teto do INSS 2026
const INSS_CI = .11;                // contribuinte individual que presta serviço à empresa
const IR = [[2428.80, 0, 0], [2826.65, .075, 182.16], [3751.05, .15, 394.16], [4664.68, .225, 675.49], [Infinity, .275, 908.73]];
const DESC_SIMPL = 607.20, DEP = 189.59;

const CONTA_LABELS = {
    despesa: 'Pró-labore (despesa)', aPagar: 'Pró-labore a pagar', inss: 'INSS a recolher',
    irrf: 'IRRF a recolher', banco: 'Banco (pagamentos)',
};

const L = () => { if (!state.prolabore) state.prolabore = normalizeProlabore(); return state.prolabore; };
const empresa = () => (state.rps ? state.rps.prest : normalizeRps().prest);
const $ = (id) => document.getElementById(id);
const F = (c) => formatCents(c);
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- Cálculo ----------
// bruto e clt em reais; devolve centavos e o passo a passo
export const calcPl = (bruto, clt = 0, dep = 0) => {
    const espaco = Math.max(0, TETO - clt);
    const baseInss = Math.min(bruto, espaco);
    const inss = r2(baseInss * INSS_CI);
    const legal = r2(inss + dep * DEP);
    const usaSimpl = DESC_SIMPL > legal, deducao = usaSimpl ? DESC_SIMPL : legal;
    const base = Math.max(0, r2(bruto - deducao));
    const faixa = IR.findIndex(f => base <= f[0]);
    const [, al, pd] = IR[faixa];
    const irTab = Math.max(0, r2(base * al - pd));
    let red = 0;
    if (bruto <= 5000) red = Math.min(irTab, 312.89);
    else if (bruto <= 7350) red = Math.min(irTab, Math.max(0, r2(978.62 - .133145 * bruto)));
    let ir = Math.max(0, r2(irTab - red)), dispensado = false;
    if (ir > 0 && ir <= 10) { dispensado = true; ir = 0; }
    const bC = toCents(bruto), inssC = toCents(inss), irC = toCents(ir);
    return { bC, inssC, irC, liqC: bC - inssC - irC, baseInss, espaco, clt, dep, deducao, usaSimpl, base, faixa, al, pd, irTab, red, dispensado };
};

// ---------- Recibo (PDF, duas vias em A4) ----------
const via = (doc, d, Y) => {
    const e = empresa(), s = L().socio, c = d.c;
    doc.setDrawColor('#000000'); doc.setLineWidth(.3); doc.rect(11, Y, 188, 124);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor('#000000');
    doc.text('RECIBO DE PRÓ-LABORE', 105, Y + 9, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    doc.text(`Competência: ${mLab(d.comp)}`, 105, Y + 14, { align: 'center' });
    doc.setLineWidth(.2); doc.line(11, Y + 17, 199, Y + 17);
    const row = (y, k, v) => { doc.setFont('helvetica', 'bold'); doc.text(k, 15, y); doc.setFont('helvetica', 'normal'); doc.text(String(v || '-'), 45, y, { maxWidth: 150 }); };
    doc.setFontSize(8.5);
    row(Y + 23, 'Empresa', e.nome); row(Y + 28, 'CNPJ', e.cnpj);
    row(Y + 33, 'Sócio', s.nome); row(Y + 38, 'CPF', s.cpf); doc.setFont('helvetica', 'bold'); doc.text('NIT/PIS', 110, Y + 38); doc.setFont('helvetica', 'normal'); doc.text(s.nit || '-', 128, Y + 38);
    doc.line(11, Y + 41, 199, Y + 41);
    const lin = [
        ['Pró-labore bruto', F(c.bC), ''],
        [`(-) INSS ${P(INSS_CI, 0)} (contribuinte individual)${c.clt ? ` - teto com salário CLT de ${F(toCents(c.clt))}` : ''}`, F(c.inssC), ''],
        [`(-) IRRF${c.dispensado ? ' (até R$ 10,00: dispensado)' : ''}`, F(c.irC), ''],
    ];
    let y = Y + 48;
    for (const [k, v] of lin) { doc.text(k, 15, y); doc.text(v, 195, y, { align: 'right' }); y += 6; }
    doc.setFillColor('#e9e9e9'); doc.rect(13, y - 4.2, 184, 6.5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('LÍQUIDO RECEBIDO', 15, y); doc.text(F(c.liqC), 195, y, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    const txt = `Recebi de ${e.nome || 'a empresa'}${e.cnpj ? `, CNPJ ${e.cnpj},` : ''} a importância líquida de ${F(c.liqC)} (${extenso(fromCents(c.liqC)).replace(/\.$/, '').toLowerCase()}), referente ao pró-labore da competência ${mLab(d.comp)}, já descontados o INSS e o IRRF acima, que a empresa recolhe em meu nome.`;
    doc.text(doc.splitTextToSize(txt, 180), 15, y + 10);
    const mun = (e.mun || '').split('/')[0].trim() || '____________';
    doc.text(`${mun}, ${formatDateBR(d.date)}.`, 15, Y + 104);
    doc.line(105, Y + 112, 195, Y + 112);
    doc.text(s.nome || 'Sócio', 150, Y + 116, { align: 'center' });
    doc.setFontSize(6.5); doc.setTextColor('#666666');
    doc.text(`Base do IRRF ${F(toCents(c.base))} (${c.usaSimpl ? 'desconto simplificado' : 'deduções legais'}). Encargo patronal (CPP) incluído no DAS do Simples Nacional.`, 15, Y + 121);
};
const savePdf = (d) => {
    if (!window.jspdf) { showToast('O gerador de PDF não carregou. Recarregue a página.', 'error'); return false; }
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    via(doc, d, 8);
    doc.setLineDashPattern([1.2, 1], 0); doc.setLineWidth(.2); doc.line(11, 142, 199, 142); doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor('#666666'); doc.text('corte aqui', 199, 141, { align: 'right' });
    via(doc, d, 148);
    doc.save(`Recibo pro-labore ${d.comp}.pdf`);
    return true;
};

// ---------- Lançamentos ----------
const ccId = () => ccOrFirst(L().cc);
const entriesFor = (c, comp) => {
    const k = L().contas, cc = ccId(), memo = `Pró-labore ${mLab(comp)}`, e = [];
    e.push({ accountCode: k.despesa, ccId: cc, type: 'D', value: fromCents(c.bC), memo });
    if (c.inssC) e.push({ accountCode: k.inss, ccId: cc, type: 'C', value: fromCents(c.inssC), memo: `INSS 11% s/ pró-labore ${mLab(comp)}` });
    if (c.irC) e.push({ accountCode: k.irrf, ccId: cc, type: 'C', value: fromCents(c.irC), memo: `IRRF s/ pró-labore ${mLab(comp)}` });
    e.push({ accountCode: k.aPagar, ccId: cc, type: 'C', value: fromCents(c.liqC), memo });
    return e;
};

// ---------- Tela ----------
const form = () => ({
    comp: $('pl-comp').value, date: $('pl-date').value, bruto: fromCents(parseCentsInput($('pl-bruto').value)),
    clt: fromCents(parseCentsInput($('pl-clt').value)), dep: Math.max(0, parseInt($('pl-dep').value) || 0),
});
let cur = null, bound = false;

const render = () => {
    const f = form(), c = calcPl(f.bruto, f.clt, f.dep);
    cur = { ...f, c };
    $('pl-liq').textContent = F(c.liqC);
    $('pl-flow').innerHTML = [
        ['Pró-labore bruto', F(c.bC), ''],
        ['INSS 11%', '− ' + F(c.inssC), 'text-danger'],
        ['IRRF', '− ' + F(c.irC), 'text-danger'],
    ].map(([k, v, cls]) => `<div class="card p-3"><div class="text-xs muted">${k}</div><div class="text-lg font-bold ${cls}">${v}</div></div>`).join('');
    const steps = c.bC ? [
        c.clt ? `INSS: o teto de ${F(toCents(TETO))} vale para a soma com o salário CLT (${F(toCents(c.clt))}); sobram ${F(toCents(c.espaco))} de base, então incide sobre ${F(toCents(c.baseInss))}.`
            : `INSS: 11% sobre ${F(toCents(c.baseInss))}${c.baseInss < f.bruto ? ' (limitado ao teto)' : ''}.`,
        `IRRF: base de ${F(c.bC)} − ${c.usaSimpl ? `desconto simplificado de ${F(toCents(DESC_SIMPL))}` : `INSS${c.dep ? ` e ${c.dep} dependente(s)` : ''} (${F(toCents(c.deducao))})`} = ${F(toCents(c.base))}; ${c.al ? `alíquota ${P(c.al, 1)} − parcela de ${F(toCents(c.pd))} = ${F(toCents(c.irTab))}` : 'faixa isenta'}.`,
        c.red ? `Redução da Lei 15.270/2025 (rendimento até R$ 7.350,00): − ${F(toCents(c.red))}.` : '',
        c.dispensado ? 'IRRF de até R$ 10,00: retenção dispensada.' : '',
        'A parte patronal (CPP 20%) não é paga à parte: já está no DAS (Anexos III e V).',
    ].filter(Boolean) : [];
    $('pl-why').innerHTML = steps.map(s => `<li>${escapeHtml(s)}</li>`).join('');
    renderSug(f);
    // Partidas
    const ents = c.bC ? entriesFor(c, f.comp) : [];
    const name = (code) => escapeHtml(getAccount(code)?.name || 'conta inexistente');
    $('pl-lanc').innerHTML = ents.length ? ents.map(e => `<tr><td class="font-mono">${escapeHtml(e.accountCode)}</td><td>${name(e.accountCode)}</td><td class="text-right">${e.type === 'D' ? F(toCents(e.value)) : ''}</td><td class="text-right">${e.type === 'C' ? F(toCents(e.value)) : ''}</td></tr>`).join('')
        : '<tr><td colspan="4" class="empty">Informe o pró-labore bruto.</td></tr>';
    const errs = ['despesa', 'aPagar', 'inss', 'irrf'].map(k => checkAccount(L().contas[k], CONTA_LABELS[k])).filter(Boolean);
    if (!ccId()) errs.push('Cadastre um centro de custo em Configurações.');
    if (f.date && isMonthClosed(f.date)) errs.push(closedMsg(f.date));
    if (f.comp && ativo(f.comp)) errs.push(`Já há pró-labore lançado em ${mLab(f.comp)}. Exclua o lançamento abaixo para refazer.`);
    const warn = [...errs];
    if (c.bC && !f.clt && f.bruto < SAL_MIN) warn.push(`Abaixo do salário mínimo (${F(toCents(SAL_MIN))}): sem outro vínculo, o INSS exige pelo menos o mínimo como base.`);
    if (!L().socio.nome || !L().socio.cpf) warn.push('Nome e CPF do sócio em branco (Configuração, abaixo): o recibo e o eSocial precisam deles.');
    $('pl-warn').innerHTML = warn.map(w => `<p class="text-sm text-danger mt-1">${escapeHtml(w)}</p>`).join('');
    $('pl-lancar').disabled = !c.bC || !f.comp || !f.date || errs.length > 0;
    $('pl-pdf').disabled = !c.bC || !f.comp;
    renderPrazos(f.comp, c);
};

// Pró-labore mínimo para o fator R ficar em 28% (Anexo III), pela receita média dos meses do RBT12
const renderSug = (f) => {
    const box = $('pl-sug');
    if (!f.comp) { box.innerHTML = ''; return; }
    const M = addM(f.comp, 1), q = fatorRInfo(M), mes = q.rbt / 12;
    if (!q.rbt) { box.innerHTML = `<span class="muted">Sem receita lançada ainda para estimar o fator R do DAS de ${mLab(M)}.</span>`; return; }
    const min = Math.ceil(Math.round(mes * .28 * 1e6) / 1e4) / 100, r = q.fol / q.rbt;
    box.innerHTML = `Para o DAS ficar no <b>Anexo III</b> (fator R ≥ 28%), o pró-labore precisa ser de pelo menos <b>${F(toCents(min))}</b> por mês (28% da receita média de ${F(toCents(mes))}).
        <span class="muted">Hoje: fator R ${P(r)} no DAS de ${mLab(M)} (folha ${F(toCents(q.fol))} ÷ RBT12 ${F(toCents(q.rbt))}).</span>
        <button class="btn btn-ghost btn-sm ml-1" id="pl-sug-usar" data-v="${min}">Usar ${F(toCents(min))}</button>`;
};

const renderPrazos = (comp, c) => {
    if (!comp) { $('pl-prazos').innerHTML = ''; return; }
    const darf = c.inssC + c.irC, prox = mLab(addM(comp, 1));
    const rows = [
        [dueDay(comp, 15), 'eSocial', `Enviar a remuneração do sócio (S-1200), o pagamento (S-1210) e fechar o mês (S-1299) da competência ${mLab(comp)}.`],
        [lastBusinessDay(addM(comp, 1)), 'DCTFWeb', `Transmitir a DCTFWeb de ${mLab(comp)} (vem pronta do eSocial) e emitir o DARF.`],
        [dueDay(comp, 20), 'DARF', `Pagar ${F(darf)} (INSS ${F(c.inssC)} + IRRF ${F(c.irC)}), código gerado na DCTFWeb.`],
    ].sort((a, b) => a[0].localeCompare(b[0]));
    $('pl-prazos').innerHTML = rows.map(([d, k, t]) => `<tr><td class="whitespace-nowrap font-semibold">${formatDateBR(d)}</td><td><span class="badge badge-orange">${k}</span></td><td class="text-sm">${escapeHtml(t)}</td></tr>`).join('')
        + `<tr><td colspan="3" class="text-xs muted">Prazos de ${prox}, antecipados quando caem no fim de semana (feriados não considerados). O DARF vence no dia 20 mesmo quando a DCTFWeb é entregue depois: transmita antes.</td></tr>`;
};

const ativo = (comp) => L().lancados.find(l => l.comp === comp && state.batches.some(b => b.id === l.batchId));
const loteOk = (id) => state.batches.find(b => b.id === id);

const renderLista = () => {
    const list = L().lancados;
    $('pl-lista').innerHTML = list.length ? list.map((l, i) => {
        const b = loteOk(l.batchId), pg = loteOk(l.pagoBatchId), df = loteOk(l.darfBatchId), darf = toCents(l.inss) + toCents(l.ir);
        const pago = pg ? `<span class="badge badge-green">pago ${formatDateBR(l.pagoEm)}</span>` : `<button class="btn btn-ghost btn-sm" data-pl-pagar="${i}" ${b ? '' : 'disabled'}>Registrar pagamento</button>`;
        const dLab = !darf ? '<span class="muted">sem DARF</span>' : df ? `<span class="badge badge-green">pago ${formatDateBR(l.darfEm)}</span>` : `<button class="btn btn-ghost btn-sm" data-pl-darf="${i}" ${b ? '' : 'disabled'}>Registrar DARF</button>`;
        return `<tr><td class="font-semibold">${mLab(l.comp)}</td><td class="text-right">${F(toCents(l.bruto))}</td><td class="text-right">${F(toCents(l.inss))}</td><td class="text-right">${F(toCents(l.ir))}</td>
            <td class="text-right font-semibold">${F(toCents(l.liq))}</td><td>${b ? escapeHtml(batchRef(b)) : '<span class="muted">lote excluído</span>'}</td><td>${pago}</td><td>${dLab}</td>
            <td class="text-right whitespace-nowrap"><button class="icon-btn" title="Baixar o recibo de novo" data-pl-recibo="${i}"><i data-lucide="download" class="w-4 h-4"></i></button>
            <button class="icon-btn danger" title="Excluir o pró-labore e os lotes" data-pl-del="${i}"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td></tr>`;
    }).join('') : '<tr><td colspan="9" class="empty">Nenhum pró-labore lançado nesta atividade.</td></tr>';
};

const renderConfig = () => {
    const p = L();
    $('pl-cfg-contas').innerHTML = Object.keys(CONTA_LABELS).map(k => `<div><label class="lbl">${CONTA_LABELS[k]}</label><input class="input" list="dl-contas" data-pl-conta="${k}" value="${escapeHtml(p.contas[k])}"></div>`).join('');
    $('pl-cfg-cc').innerHTML = state.costCenters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} - ${escapeHtml(c.name)}</option>`).join('');
    $('pl-cfg-cc').value = ccId();
    for (const k of ['nome', 'cpf', 'nit']) $(`pl-s-${k}`).value = p.socio[k];
    $('pl-cfg-dep').value = String(p.dep);
    if (!$('pl-pg-date').value) $('pl-pg-date').value = todayISO();
};

const resetForm = () => {
    const t = todayISO(), comp = t.slice(0, 7);
    $('pl-comp').value = comp; $('pl-date').value = lastDay(comp);
    $('pl-bruto').value = ''; $('pl-clt').value = ''; $('pl-dep').value = String(L().dep);
};

const lancar = async () => {
    const d = cur; if (!d || !d.c.bC) return;
    if (ativo(d.comp)) { showToast(`Já há pró-labore lançado em ${mLab(d.comp)}.`, 'error'); return; }
    if (isMonthClosed(d.date)) { showToast(closedMsg(d.date), 'error'); return; }
    const batch = await addBatch(d.date, `Pró-labore ${mLab(d.comp)}${L().socio.nome ? ' - ' + L().socio.nome : ''}`, entriesFor(d.c, d.comp));
    const p = L();
    p.lancados = p.lancados.filter(l => l.comp !== d.comp);   // remove registro antigo de lote excluído
    p.lancados.unshift({ comp: d.comp, date: d.date, bruto: fromCents(d.c.bC), clt: d.clt, dep: d.dep, inss: fromCents(d.c.inssC), ir: fromCents(d.c.irC), liq: fromCents(d.c.liqC), batchId: batch.id, pagoBatchId: '', pagoEm: '', darfBatchId: '', darfEm: '' });
    p.lancados.sort((a, b) => b.comp.localeCompare(a.comp));
    persistState();
    savePdf(d);
    showToast(`Pró-labore de ${mLab(d.comp)} lançado no lote ${batchRef(batch)}.`);
    $('pl-comp').value = addM(d.comp, 1); $('pl-date').value = lastDay(addM(d.comp, 1));
    renderLista(); render();
};

// Pagamento ao sócio ou do DARF: lote PG na data informada
const pagar = (i, tipo) => {
    const l = L().lancados[i]; if (!l) return;
    const date = $('pl-pg-date').value;
    if (!date) { showToast('Informe a data do pagamento no topo da lista.', 'error'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Data inválida: use AAAA-MM-DD.', 'error'); return; }
    if (isMonthClosed(date)) { showToast(closedMsg(date), 'error'); return; }
    const k = L().contas, cc = ccId();
    const err = checkAccount(k.banco, CONTA_LABELS.banco); if (err) { showToast(err, 'error'); return; }
    (async () => {
        let batch;
        if (tipo === 'darf') {
            const e = [];
            if (toCents(l.inss)) e.push({ accountCode: k.inss, ccId: cc, type: 'D', value: l.inss, memo: `INSS pró-labore ${mLab(l.comp)}` });
            if (toCents(l.ir)) e.push({ accountCode: k.irrf, ccId: cc, type: 'D', value: l.ir, memo: `IRRF pró-labore ${mLab(l.comp)}` });
            e.push({ accountCode: k.banco, ccId: cc, type: 'C', value: fromCents(toCents(l.inss) + toCents(l.ir)), memo: `DARF DCTFWeb ${mLab(l.comp)}` });
            batch = await addBatch(date, `DARF DCTFWeb ${mLab(l.comp)} (INSS + IRRF do pró-labore)`, e, 'PG');
            Object.assign(l, { darfBatchId: batch.id, darfEm: date });
        } else {
            batch = await addBatch(date, `Pagamento do pró-labore ${mLab(l.comp)}`, [
                { accountCode: k.aPagar, ccId: cc, type: 'D', value: l.liq, memo: `Pró-labore ${mLab(l.comp)}` },
                { accountCode: k.banco, ccId: cc, type: 'C', value: l.liq, memo: `Pró-labore ${mLab(l.comp)}` },
            ], 'PG');
            Object.assign(l, { pagoBatchId: batch.id, pagoEm: date });
        }
        persistState();
        showToast(`Pagamento lançado no lote ${batchRef(batch)}.`);
        renderLista();
    })();
};

const excluir = (i) => {
    const l = L().lancados[i]; if (!l) return;
    const bs = [l.batchId, l.pagoBatchId, l.darfBatchId].map(loteOk).filter(Boolean);
    const fech = bs.find(b => isMonthClosed(b.date)); if (fech) { showToast(closedMsg(fech.date), 'error'); return; }
    if (bs.some(hasAllocatedEntries)) { showToast('Um dos lotes tem partidas alocadas: desaloque na tela Alocação antes.', 'error'); return; }
    showConfirm(`Excluir o pró-labore de ${mLab(l.comp)}${bs.length ? ` e ${bs.length === 1 ? 'o lote' : 'os lotes'} ${bs.map(batchRef).join(', ')}` : ''}? A despesa, as retenções e os pagamentos saem da contabilidade.`, async () => {
        for (const b of bs) { state.batches.splice(state.batches.indexOf(b), 1); await removeBatch(b.id); }
        L().lancados.splice(i, 1); persistState();
        showToast(`Pró-labore de ${mLab(l.comp)} excluído.`);
        renderLista(); render();
    });
};

const reemitir = (i) => {
    const l = L().lancados[i]; if (!l) return;
    const c = calcPl(l.bruto, l.clt || 0, l.dep || 0);
    Object.assign(c, { inssC: toCents(l.inss), irC: toCents(l.ir), liqC: toCents(l.liq) });   // valores gravados no lançamento
    savePdf({ comp: l.comp, date: l.date, c });
};

const bind = () => {
    if (bound) return; bound = true;
    const view = $('view-prolabore');
    view.addEventListener('input', (ev) => {
        const t = ev.target;
        if (t.classList.contains('money')) applyMoneyMask(t);
        if (t.dataset.plConta) { L().contas[t.dataset.plConta] = codeFromInput(t.value); persistState(); }
        else if (t.id?.startsWith('pl-s-')) { L().socio[t.id.slice(5)] = t.value.trim(); persistState(); }
        else if (t.id === 'pl-cfg-dep') { L().dep = Math.max(0, parseInt(t.value) || 0); persistState(); }
        render();
    });
    view.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t.id === 'pl-cfg-cc') { L().cc = t.value; persistState(); }
        if (t.id === 'pl-comp' && /^\d{4}-\d{2}$/.test(t.value)) $('pl-date').value = lastDay(t.value);
        render();
    });
    view.addEventListener('click', (ev) => {
        const t = ev.target.closest('button'); if (!t) return;
        if (t.id === 'pl-lancar') lancar();
        else if (t.id === 'pl-pdf' && cur) savePdf(cur);
        else if (t.id === 'pl-sug-usar') { $('pl-bruto').value = formatCentsPlain(toCents(+t.dataset.v)); render(); }
        else if (t.dataset.plPagar) pagar(+t.dataset.plPagar, 'liq');
        else if (t.dataset.plDarf) pagar(+t.dataset.plDarf, 'darf');
        else if (t.dataset.plDel) excluir(+t.dataset.plDel);
        else if (t.dataset.plRecibo) reemitir(+t.dataset.plRecibo);
    });
};

export const initProlabore = () => {
    bind();
    if (!$('pl-comp').value) resetForm();
    renderConfig(); renderLista(); render();
    refreshIcons();
};
