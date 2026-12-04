// Fala com o Firestore do LIMPO (projeto vaza-84361) pela API REST, com login anônimo,
// do mesmo jeito que o site stnr.com.br/chamados. Fica no service worker para não
// depender da política de segurança (CSP) da página do ASOS.

const API_KEY = 'AIzaSyD_BQH9Re7ynHnGyynxbY2dOMS5MlgN7Jc';
const BASE = 'https://firestore.googleapis.com/v1/projects/vaza-84361/databases/(default)/documents';
const COLECAO = 'chamados-residencial';
const CAMPOS_LISTA = ['nome', 'ra', 'quarto', 'ala', 'categoria', 'titulo', 'local', 'descricao', 'status',
  'criadoMs', 'asosId', 'autorizadoPor', 'autorizadoMs', 'motivoRecusa', 'recusadoPor', 'recusadoMs', 'autorizandoMs', 'autorizandoPor'];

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
  if ('nullValue' in v) return null;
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

/* ---------- operações ---------- */
async function listar() {
  // Busca sem o campo da foto (pesado); a foto vem depois, sob demanda.
  const corpo = {
    structuredQuery: {
      from: [{ collectionId: COLECAO }],
      select: { fields: CAMPOS_LISTA.map(f => ({ fieldPath: f })) },
    },
  };
  const res = await api(`${BASE}:runQuery`, { method: 'POST', body: JSON.stringify(corpo) });
  const lista = res.filter(x => x.document).map(x => docParaObjeto(x.document));
  // Descobre quem tem foto (o select não diz se o campo é nulo ou não existe).
  const comFoto = await api(`${BASE}:runQuery`, { method: 'POST', body: JSON.stringify({
    structuredQuery: { from: [{ collectionId: COLECAO }], select: { fields: [{ fieldPath: '__name__' }] },
      where: { fieldFilter: { field: { fieldPath: 'foto' }, op: 'GREATER_THAN', value: { stringValue: '' } } } },
  }) });
  const ids = new Set(comFoto.filter(x => x.document).map(x => x.document.name.split('/').pop()));
  lista.forEach(c => { c.temFoto = ids.has(c.id); });
  return lista.sort((a, b) => (b.criadoMs || 0) - (a.criadoMs || 0));
}

async function ler(id) {
  return docParaObjeto(await api(`${BASE}/${COLECAO}/${id}`));
}

async function atualizar(id, campos, updateTime) {
  const mascara = Object.keys(campos).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const pre = updateTime ? `&currentDocument.updateTime=${encodeURIComponent(updateTime)}` : '&currentDocument.exists=true';
  const fields = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, paraFirestore(v)]));
  return docParaObjeto(await api(`${BASE}/${COLECAO}/${id}?${mascara}${pre}`, { method: 'PATCH', body: JSON.stringify({ fields }) }));
}

// Trava a requisição para que duas pessoas não abram o mesmo chamado ao mesmo tempo.
async function reservar(id, por) {
  const c = await ler(id);
  const travadaHaPouco = c.status === 'autorizando' && Date.now() - (c.autorizandoMs || 0) < 3 * 60 * 1000;
  if (c.status === 'autorizado') throw new Error(`Esta requisição já virou o chamado nº ${c.asosId}.`);
  if (c.status === 'recusado') throw new Error('Esta requisição já foi recusada.');
  if (travadaHaPouco) throw new Error(`${c.autorizandoPor || 'Outra pessoa'} está abrindo este chamado agora.`);
  try {
    await atualizar(id, { status: 'autorizando', autorizandoPor: por, autorizandoMs: Date.now() }, c._updateTime);
  } catch (e) {
    if (e.codigo === 'FAILED_PRECONDITION') throw new Error('A requisição mudou enquanto você clicava. Atualize a lista.');
    throw e;
  }
  return c; // inclui a foto
}

const acoes = {
  listar: () => listar(),
  foto: async ({ id }) => (await ler(id)).foto || null,
  reservar: ({ id, por }) => reservar(id, por),
  concluir: ({ id, asosId, por }) => atualizar(id, { status: 'autorizado', asosId: String(asosId), autorizadoPor: por, autorizadoMs: Date.now() }),
  liberar: ({ id }) => atualizar(id, { status: 'pendente', autorizandoPor: null, autorizandoMs: null }),
  recusar: ({ id, motivo, por }) => atualizar(id, { status: 'recusado', motivoRecusa: motivo, recusadoPor: por, recusadoMs: Date.now() }),
};

chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
  const fn = acoes[msg && msg.acao];
  if (!fn) return false;
  fn(msg).then(dados => responder({ ok: true, dados }), e => responder({ ok: false, erro: e.message || String(e) }));
  return true; // resposta assíncrona
});
