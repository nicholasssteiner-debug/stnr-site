// Fala com o Firestore do LIMPO (projeto vaza-84361) pela API REST, com login anônimo,
// do mesmo jeito que o site stnr.com.br/chamados. Fica no service worker para não
// depender da política de segurança (CSP) da página do ASOS.
//
// Também cuida das notificações: a cada minuto confere as requisições e mostra a
// contagem em vermelho no ícone da extensão, além de um aviso do Windows a cada
// requisição nova.

const API_KEY = 'AIzaSyD_BQH9Re7ynHnGyynxbY2dOMS5MlgN7Jc';
const BASE = 'https://firestore.googleapis.com/v1/projects/vaza-84361/databases/(default)/documents';
const COLECAO = 'chamados-residencial';
const URL_ASOS = 'https://sistemas.usb.org.br/asos/tarefas/tarefas.php';
const CAMPOS_LISTA = ['protocolo', 'protocoloNum', 'nome', 'ra', 'quarto', 'ala', 'categoria', 'titulo', 'local', 'descricao',
  'status', 'statusAnterior', 'criadoMs',
  'analisePor', 'analiseMs', 'analiseObs', 'custo', 'parecer',
  'asosId', 'asosIdAnterior', 'asosStatus', 'asosResponsavel', 'asosAtualizadoMs', 'autorizadoPor', 'autorizadoMs',
  'motivoRecusa', 'recusadoPor', 'recusadoMs', 'autorizandoMs', 'autorizandoPor',
  'motivoEncerramento', 'encerradoPor', 'encerradoMs'];
// "Arquivada" sem antes ter sido "Concluída" = a manutenção apagou/arquivou o chamado sem fazer
// (a sincronização para de olhar quando chega em "Concluída"). Volta para a preceptoria decidir.
const arquivadoSemConcluir = (c) => c.status === 'autorizado' && c.asosStatus === 'Arquivada';
const PRECISA_ACAO = (c) => c.status === 'pendente' || c.status === 'analise' || arquivadoSemConcluir(c);

/* ---------- autenticação anônima ---------- */
async function token() {
  const { sessao } = await chrome.storage.local.get('sessao');
  if (sessao && sessao.expira > Date.now() + 60000) return sessao.idToken;
  let r;
  if (sessao && sessao.refreshToken) {
    r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(sessao.refreshToken)}`,
    });
    if (r.ok) {
      const j = await r.json();
      const nova = { idToken: j.id_token, refreshToken: j.refresh_token, expira: Date.now() + Number(j.expires_in) * 1000 };
      await chrome.storage.local.set({ sessao: nova });
      return nova.idToken;
    }
  }
  r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  });
  if (!r.ok) throw new Error('Não foi possível conectar ao servidor de requisições.');
  const j = await r.json();
  const nova = { idToken: j.idToken, refreshToken: j.refreshToken, expira: Date.now() + Number(j.expiresIn) * 1000 };
  await chrome.storage.local.set({ sessao: nova });
  return nova.idToken;
}

async function api(url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}`, ...(opcoes.headers || {}) } });
  const texto = await r.text();
  const corpo = texto ? JSON.parse(texto) : {};
  if (!r.ok) {
    const e = new Error(corpo.error?.message || `Erro ${r.status}`);
    e.status = r.status; e.codigo = corpo.error?.status;
    throw e;
  }
  return corpo;
}

/* ---------- conversão de valores do Firestore ---------- */
function deFirestore(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  return null;
}
function paraFirestore(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'boolean') return { booleanValue: x };
  return { stringValue: String(x) };
}
function docParaObjeto(d) {
  const o = { id: d.name.split('/').pop(), _updateTime: d.updateTime };
  for (const [k, v] of Object.entries(d.fields || {})) o[k] = deFirestore(v);
  return o;
}

/* ---------- leitura ---------- */
async function listar() {
  // Busca sem o campo da foto (pesado); a foto vem depois, sob demanda.
  const res = await api(`${BASE}:runQuery`, { method: 'POST', body: JSON.stringify({
    structuredQuery: { from: [{ collectionId: COLECAO }], select: { fields: CAMPOS_LISTA.map(f => ({ fieldPath: f })) } },
  }) });
  const lista = res.filter(x => x.document).map(x => docParaObjeto(x.document));
  const comFoto = await api(`${BASE}:runQuery`, { method: 'POST', body: JSON.stringify({
    structuredQuery: { from: [{ collectionId: COLECAO }], select: { fields: [{ fieldPath: '__name__' }] },
      where: { fieldFilter: { field: { fieldPath: 'foto' }, op: 'GREATER_THAN', value: { stringValue: '' } } } },
  }) });
  const ids = new Set(comFoto.filter(x => x.document).map(x => x.document.name.split('/').pop()));
  lista.forEach(c => { c.temFoto = ids.has(c.id); });
  lista.sort((a, b) => (b.criadoMs || 0) - (a.criadoMs || 0));
  atualizarSelo(lista); // aproveita para manter o número vermelho em dia
  return lista;
}

async function ler(id) { return docParaObjeto(await api(`${BASE}/${COLECAO}/${id}`)); }

async function atualizar(id, campos, updateTime) {
  const mascara = Object.keys(campos).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const pre = updateTime ? `&currentDocument.updateTime=${encodeURIComponent(updateTime)}` : '&currentDocument.exists=true';
  const fields = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, paraFirestore(v)]));
  try {
    return docParaObjeto(await api(`${BASE}/${COLECAO}/${id}?${mascara}${pre}`, { method: 'PATCH', body: JSON.stringify({ fields }) }));
  } catch (e) {
    if (e.codigo === 'FAILED_PRECONDITION') throw new Error('Outra pessoa mexeu nesta requisição agora. Atualize a lista.');
    throw e;
  }
}

// Lê, confere se a requisição está numa das situações permitidas e grava com trava
// (updateTime), para duas pessoas da preceptoria não decidirem a mesma coisa ao mesmo tempo.
async function mudarSePuder(id, permitidos, campos) {
  const c = await ler(id);
  const travada = c.status === 'autorizando' && Date.now() - (c.autorizandoMs || 0) < 3 * 60 * 1000;
  if (travada) throw new Error(`${c.autorizandoPor || 'Outra pessoa'} está abrindo este chamado agora.`);
  let status = c.status === 'autorizando' ? (c.statusAnterior || 'pendente') : c.status; // trava vencida
  if (arquivadoSemConcluir(c)) status = 'arquivado';
  if (!permitidos.includes(status)) {
    if (status === 'autorizado') throw new Error(`Esta requisição já virou o chamado nº ${c.asosId}.`);
    if (status === 'recusado') throw new Error('Esta requisição já foi recusada.');
    if (status === 'encerrado') throw new Error('Esta requisição já foi encerrada.');
    throw new Error('A situação desta requisição mudou. Atualize a lista.');
  }
  await atualizar(id, typeof campos === 'function' ? campos(c, status) : campos, c._updateTime);
  return c;
}

/* ---------- ações do painel ---------- */
const acoes = {
  listar: () => listar(),
  foto: async ({ id }) => (await ler(id)).foto || null,

  analise: ({ id, obs, por }) => mudarSePuder(id, ['pendente'],
    { status: 'analise', analisePor: por, analiseMs: Date.now(), analiseObs: obs || '' }).then(() => true),

  recusar: ({ id, motivo, por }) => mudarSePuder(id, ['pendente', 'analise'],
    { status: 'recusado', motivoRecusa: motivo, recusadoPor: por, recusadoMs: Date.now() }).then(() => true),

  // Trava antes de preencher o ASOS. Devolve a requisição completa (com a foto).
  reservar: ({ id, por, custo, parecer }) => mudarSePuder(id, ['pendente', 'analise', 'arquivado'], (c, status) => ({
    ...(status === 'arquivado' ? { asosIdAnterior: c.asosId } : {}),
    status: 'autorizando', statusAnterior: status, autorizandoPor: por, autorizandoMs: Date.now(),
    custo: custo || 'instituicao', parecer: parecer || '',
  })),

  concluir: ({ id, asosId, por }) => atualizar(id, {
    status: 'autorizado', asosId: String(asosId), autorizadoPor: por, autorizadoMs: Date.now(),
    asosStatus: 'Não atribuída', asosAtualizadoMs: Date.now(),
  }).then(() => true),

  liberar: async ({ id }) => {
    const c = await ler(id);
    if (c.status !== 'autorizando') return true;
    const volta = c.statusAnterior === 'arquivado' ? 'autorizado' : (c.statusAnterior || 'pendente');
    await atualizar(id, { status: volta, autorizandoPor: null, autorizandoMs: null }, c._updateTime);
    return true;
  },

  // Chamado arquivado no ASOS sem conclusão e que a preceptoria decidiu não reabrir.
  encerrar: ({ id, motivo, por }) => mudarSePuder(id, ['arquivado'],
    { status: 'encerrado', motivoEncerramento: motivo, encerradoPor: por, encerradoMs: Date.now() }).then(() => true),

  // Situação das tarefas lida no ASOS por quem tem a extensão: repassa para o aluno ver.
  sincronizar: async ({ itens }) => {
    let mudou = 0;
    for (const it of itens) {
      try {
        await atualizar(it.id, { asosStatus: it.asosStatus, asosResponsavel: it.asosResponsavel || null, asosAtualizadoMs: Date.now() });
        mudou++;
      } catch (e) { console.warn('[Chamados] sincronizar', it.id, e.message); }
    }
    return mudou;
  },
};

chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
  const fn = acoes[msg && msg.acao];
  if (!fn) return false;
  fn(msg).then(dados => responder({ ok: true, dados }), e => responder({ ok: false, erro: e.message || String(e) }));
  return true; // resposta assíncrona
});

/* ---------- notificações ---------- */
async function atualizarSelo(lista) {
  const acao = lista.filter(PRECISA_ACAO);
  const n = acao.length;
  await chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
  await chrome.action.setBadgeText({ text: n ? String(n > 99 ? '99+' : n) : '' });
  await chrome.action.setTitle({ title: n ? `${n} requisição(ões) aguardando a preceptoria` : 'Chamados do Residencial — nada pendente' });

  // Aviso do Windows só para pendentes que ainda não foram avisadas.
  const { avisadas = [] } = await chrome.storage.local.get('avisadas');
  const jaVistas = new Set(avisadas);
  const novas = lista.filter(c => c.status === 'pendente' && !jaVistas.has(c.id));
  if (avisadas.length && novas.length) { // na primeira execução só registra, sem avisar tudo de uma vez
    const c = novas[0];
    chrome.notifications.create('chamados-' + Date.now(), {
      type: 'basic', iconUrl: 'icone128.png', priority: 2,
      title: novas.length === 1 ? `Nova requisição ${c.protocolo || ''}` : `${novas.length} novas requisições`,
      message: novas.length === 1 ? `Quarto ${c.quarto} · ${c.categoria}: ${c.titulo}` : novas.map(x => `Quarto ${x.quarto}: ${x.titulo}`).slice(0, 3).join('\n'),
    });
  }
  // Também avisa quando um chamado aberto é arquivado/excluído no ASOS sem ser concluído.
  const arquivadas = lista.filter(c => arquivadoSemConcluir(c) && !jaVistas.has(c.id + ':arq'));
  if (arquivadas.length) {
    const c = arquivadas[0];
    chrome.notifications.create('chamados-arq-' + Date.now(), {
      type: 'basic', iconUrl: 'icone128.png', priority: 2,
      title: `Chamado nº ${c.asosId} arquivado sem conclusão`,
      message: `${c.protocolo || ''} · Quarto ${c.quarto}: ${c.titulo}. Abra um novo chamado ou encerre a requisição.`,
    });
  }
  const todas = [...new Set([...avisadas, ...lista.map(c => c.id), ...arquivadas.map(c => c.id + ':arq')])].slice(-500);
  await chrome.storage.local.set({ avisadas: todas.length ? todas : ['_'] });
}

async function verificar() {
  try { await listar(); } catch (e) { console.warn('[Chamados] verificar', e.message); }
}

chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('verificar', { periodInMinutes: 1 }); verificar(); });
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create('verificar', { periodInMinutes: 1 }); verificar(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'verificar') verificar(); });

async function abrirAsos() {
  const [aba] = await chrome.tabs.query({ url: 'https://sistemas.usb.org.br/asos/tarefas/*' });
  if (aba) { await chrome.tabs.update(aba.id, { active: true }); await chrome.windows.update(aba.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: URL_ASOS });
}
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); abrirAsos(); });
chrome.action.onClicked.addListener(() => abrirAsos());
