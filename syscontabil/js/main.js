// Ponto de entrada: liga os módulos entre si, registra as telas e expõe
// no `window` as funções chamadas pelos atributos onclick/onchange do HTML.
import { state } from './state.js';
import { registerView, navigate, switchConfigTab, toggleSidebar, closeSidebar, closeConfirm, initConfirmModal, refreshIcons, printPage, exportTableCSV } from './ui.js';
import { toggleAuthMode, handleAuthSubmit, doLogout, watchAuth } from './auth.js';
import { initUserWorkspaces, createNewWorkspace, openNewWorkspaceModal, closeNewWorkspaceModal, confirmNewWorkspace, loadWorkspace, deleteWorkspace, renderWorkspacesList, setOnWorkspaceLoaded, clearSession } from './workspaces.js';
import { renderPlanoContas, addAccount, deleteAccount, promptSubAccount, cancelSubAccountMode, updateDatalists, importDefaultChart, openAccountRules, closeAccountRules, saveAccountRules } from './accounts.js';
import { renderCCConfig, addCostCenter, deleteCostCenter } from './costCenters.js';
import { initNovoLote, cancelEditLote, handleLineContaSearch, handleLineCcSearch, updateLoteLine, setLoteLineText, onLoteValueInput, addNovoLoteLine, removeLoteLine, saveNovoLote, renderConsultaLotes, toggleBatch, editBatch, deleteBatch, postBatch, unpostBatch, reverseBatch, onLoteDocTypeChange, onLoteDateChange } from './lotes.js';
import { initAlocacao, setAlocacaoAccount, setAlocacaoSub, setAlocacaoCc, setAlocacaoShow, toggleAllocSelect, onAllocAmountInput, balanceAllocSelection, clearAllocSelection, allocateSelected, autoAllocatePairs, unallocateSet } from './allocation.js';
import { renderPeriodos, closeMonth, reopenMonth } from './periods.js';
import { initImobilizado, imobTab, setImobFilter, toggleAssetCard, openAssetForm, closeAssetForm, onAssetClassChange, onAssetModeChange, onAssetMoneyInput, editAsset, saveAsset, deleteAsset, openDisposal, closeDisposal, confirmDisposal, undoDisposal, onDeprMonthChange, calcDepreciation, undoDepreciation, renderInventario, updateAssetClass, addAssetClass, removeAssetClass } from './fixedAssets.js';
import { initRazao, renderRazaoContent, onRazaoContaChange, onRazaoSubChange, renderBalancete, renderBalanco, setPeriod, setCostCenter, clearPeriod } from './reports.js';
import { openClosingModal, closeClosingModal, onClosingDateChange, onClosingDestChange, confirmClosing } from './closing.js';
import { renderConfiguracaoDRE, toggleDreConfig, renderDRE } from './dre.js';
import { initConciliacao, setConciliacaoAccount, setConciliacaoSub, setConciliacaoFilter, toggleRecSelect, selectAllVisible, reconcileSelected, autoReconcile, undoRecSet, undoLegacyReconcile, importStatementFile, onManualStmtValue, addManualStatementItem, deleteStatementItem, deleteStatement, printConciliacaoRazao } from './reconcile.js';
import { initFinalReport, setReportMonth, setReportField, setReportPct, setReportSigner, toggleReportSection, importReportLogo, removeReportLogo, onReportBudgetInput, saveReportBudget, downloadFinalReport, previewFinalReport } from './finalReport.js';
import { initRps } from './rps.js';
import { initProlabore } from './prolabore.js';
import { renderDracmaPanel, linkDracma, syncDracmaNow, openDracmaWorkspace, autoSyncDracma } from './dracma.js';

// ---------- Telas ----------
registerView('planoContas', renderPlanoContas);
registerView('novoLote', initNovoLote);
registerView('consultaLotes', renderConsultaLotes);
registerView('conciliacao', initConciliacao);
registerView('alocacao', initAlocacao);
registerView('periodos', renderPeriodos);
registerView('imobilizado', initImobilizado);
registerView('razao', initRazao);
registerView('balancete', renderBalancete);
registerView('balanco', renderBalanco);
registerView('dre', renderDRE);
registerView('relatorioFinal', initFinalReport);
registerView('rps', initRps);
registerView('prolabore', initProlabore);
registerView('configuracao', () => { renderWorkspacesList(); renderConfiguracaoDRE(); renderCCConfig(); renderDracmaPanel(); });

// Ao abrir uma atividade: atualiza as listas de pesquisa e abre a última tela usada;
// na atividade STNR - DRACMA, aplica as subcontas e os lotes enviados pelo DRACMA
setOnWorkspaceLoaded(() => {
    updateDatalists();
    navigate(state.activeTab || 'planoContas');
    autoSyncDracma();
});

// ---------- Handlers usados no HTML ----------
Object.assign(window, {
    // navegação / ui
    navigate, switchConfigTab, toggleSidebar, closeSidebar, closeConfirm, printPage, exportTableCSV,
    // autenticação
    toggleAuthMode, handleAuthSubmit, doLogout,
    // atividades
    createNewWorkspace, openNewWorkspaceModal, closeNewWorkspaceModal, confirmNewWorkspace, loadWorkspace, deleteWorkspace,
    // plano de contas
    addAccount, deleteAccount, promptSubAccount, cancelSubAccountMode, renderPlanoContas, importDefaultChart,
    openAccountRules, closeAccountRules, saveAccountRules,
    // centros de custo
    addCostCenter, deleteCostCenter,
    // lotes
    cancelEditLote, handleLineContaSearch, handleLineCcSearch, updateLoteLine, setLoteLineText, onLoteValueInput, addNovoLoteLine, removeLoteLine, saveNovoLote,
    renderConsultaLotes, toggleBatch, editBatch, deleteBatch, postBatch, unpostBatch, reverseBatch, onLoteDocTypeChange, onLoteDateChange,
    // alocação de pendências
    setAlocacaoAccount, setAlocacaoSub, setAlocacaoCc, setAlocacaoShow, toggleAllocSelect, onAllocAmountInput, balanceAllocSelection, clearAllocSelection, allocateSelected, autoAllocatePairs, unallocateSet,
    // fechamento de mês
    closeMonth, reopenMonth,
    // imobilizado
    imobTab, setImobFilter, toggleAssetCard, openAssetForm, closeAssetForm, onAssetClassChange, onAssetModeChange, onAssetMoneyInput, editAsset, saveAsset, deleteAsset,
    openDisposal, closeDisposal, confirmDisposal, undoDisposal, onDeprMonthChange, calcDepreciation, undoDepreciation, renderInventario, updateAssetClass, addAssetClass, removeAssetClass,
    // relatórios
    renderRazaoContent, onRazaoContaChange, onRazaoSubChange, renderBalancete, setPeriod, setCostCenter, clearPeriod,
    // encerramento do exercício
    openClosingModal, closeClosingModal, onClosingDateChange, onClosingDestChange, confirmClosing,
    // DRE
    toggleDreConfig,
    // relatório final
    setReportMonth, setReportField, setReportPct, setReportSigner, toggleReportSection, importReportLogo, removeReportLogo, onReportBudgetInput, saveReportBudget, downloadFinalReport, previewFinalReport,
    // conciliação
    setConciliacaoAccount, setConciliacaoSub, setConciliacaoFilter, toggleRecSelect, selectAllVisible, reconcileSelected, autoReconcile, undoRecSet, undoLegacyReconcile,
    importStatementFile, onManualStmtValue, addManualStatementItem, deleteStatementItem, deleteStatement, printConciliacaoRazao,
    // integração DRACMA
    renderDracmaPanel, linkDracma, syncDracmaNow, openDracmaWorkspace,
});

// Acesso ao estado pelo console do navegador (diagnóstico)
window.__syscontabil = { state, updateDatalists };

// ---------- Inicialização ----------
initConfirmModal();
refreshIcons();

watchAuth({
    onLogin: () => {
        initUserWorkspaces().catch(e => {
            console.error(e);
            document.getElementById('current-workspace-name').innerText = 'Erro ao carregar';
        });
    },
    onLogout: () => {
        clearSession();
        document.getElementById('current-workspace-name').innerText = '--';
    },
});
