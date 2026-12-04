// Aba lateral dentro do ASOS com as requisições dos alunos.
// Lista e grava pelo background.js; preenche e consulta o ASOS pelo asos-pagina.js.
//
// Fluxo da preceptoria:
//   Pendente ─┬─ Recusar
//             ├─ Análise interna ─┬─ Aprovar (custo: instituição ou aluno por mau uso) → chamado no ASOS
//             │                   └─ Recusar
//             └─ Aprovar direto → chamado no ASOS
(() => {
  if (window.__chamadosResidencial) return;
  window.__chamadosResidencial = true;

  const ORIGEM = 'chamados-residencial';
  const DEPARTAMENTO = 'Manutenção';
  const CENTRO_CUSTO = 'Residencial Masculino';
  const ALAS = ['Lamborghini', 'MC Laren', 'Kombi', 'Audi', 'Ferrari', 'Fusca', 'Porsche', 'BMW'];
  const ATUALIZAR_A_CADA = 45000;
  const SINCRONIZAR_A_CADA = 2 * 60 * 1000;
  const FINAIS_ASOS = ['Concluída', 'Arquivada'];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dataBR = (ms) => ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  // Arquivada no ASOS sem ter sido concluída: a manutenção apagou/arquivou sem fazer.
  const arquivado = (c) => c.status === 'autorizado' && c.asosStatus === 'Arquivada';
  const grupo = (c) => {
    if (c.status === 'autorizando') return c.statusAnterior === 'arquivado' ? 'autorizado' : (c.statusAnterior || 'pendente');
    if (c.status === 'encerrado') return 'recusado';
    return c.status || 'pendente';
  };
  const travada = (c) => c.status === 'autorizando' && Date.now() - (c.autorizandoMs || 0) < 3 * 60 * 1000;

  function bg(acao, dados = {}) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ acao, ...dados }, (r) => {
        if (chrome.runtime.lastError) return reject(new Error('A extensão foi atualizada. Recarregue a página do ASOS.'));
        r && r.ok ? resolve(r.dados) : reject(new Error((r && r.erro) || 'Erro desconhecido'));
      });
    });
  }

  function falarComPagina(tipo, resposta, dados) {
    const pedido = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      const ouvir = (ev) => {
        if (ev.source !== window || !ev.data || ev.data.origem !== ORIGEM || ev.data.tipo !== resposta || ev.data.pedido !== pedido) return;
        window.removeEventListener('message', ouvir);
        resolve(ev.data);
      };
      window.addEventListener('message', ouvir);
      window.postMessage({ origem: ORIGEM, tipo, pedido, ...dados }, location.origin);
    });
  }

  /* ---------- estado ---------- */
  let chamados = [], aba = 'pendente', aberto = false, carregando = false, ultimoErro = '';
  let vistos = null, ultimaSinc = 0;
  const fotos = {};        // id -> dataURL | 'carregando' | null
  const rascunhos = {};    // id -> { custo, parecer } da análise sendo preenchida
  let meuNome = '';
  chrome.storage.local.get('meuNome').then(r => { meuNome = r.meuNome || ''; desenhar(); });

  /* ---------- interface (shadow DOM, para o CSS do ASOS não interferir) ---------- */
  const host = document.createElement('div');
  host.id = 'chamados-residencial-host';
  document.documentElement.appendChild(host);
  const raiz = host.attachShadow({ mode: 'open' });
  raiz.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .aba-lateral { position: fixed; right: 0; top: 34%; z-index: 2147483000; display: flex; flex-direction: column; align-items: center; gap: 10px;
      background: #0e7490; color: #fff; border: 0; border-radius: 12px 0 0 12px; padding: 14px 9px; cursor: pointer;
      box-shadow: -4px 4px 18px rgba(0,0,0,.35); transition: padding .15s; }
    .aba-lateral:hover { padding-right: 14px; background: #0891b2; }
    .aba-lateral .txt { writing-mode: vertical-rl; transform: rotate(180deg); font-size: 13px; font-weight: 800; letter-spacing: .12em; }
    .selo { background: #dc2626; color: #fff; border-radius: 999px; min-width: 24px; height: 24px; padding: 0 6px; font-size: 12.5px; font-weight: 800;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px #fff; }
    .selo.zero { display: none; }
    .selo.pulsa { animation: pulsa 1.4s ease-in-out infinite; }
    @keyframes pulsa { 0%,100% { box-shadow: 0 0 0 2px #fff, 0 0 0 0 rgba(220,38,38,.7); } 50% { box-shadow: 0 0 0 2px #fff, 0 0 0 9px rgba(220,38,38,0); } }
    .painel { position: fixed; top: 0; right: 0; height: 100vh; width: min(460px, 100vw); z-index: 2147483001; background: #0b1220; color: #e2e8f0;
      box-shadow: -10px 0 40px rgba(0,0,0,.5); display: flex; flex-direction: column; transform: translateX(105%); transition: transform .2s ease; }
    .painel.on { transform: none; }
    header { padding: 14px 16px; border-bottom: 1px solid #1e293b; display: flex; align-items: center; gap: 10px; }
    header h2 { margin: 0; font-size: 16px; flex: 1; }
    header small { display: block; color: #64748b; font-weight: 500; font-size: 11px; margin-top: 2px; }
    .ib { background: transparent; border: 1px solid #334155; color: #cbd5e1; border-radius: 8px; padding: 6px 9px; cursor: pointer; font-size: 13px; }
    .ib:hover { border-color: #22d3ee; color: #22d3ee; }
    .ctl { padding: 12px 16px; border-bottom: 1px solid #1e293b; display: grid; gap: 8px; }
    .abas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
    .aba { position: relative; background: #111a2e; border: 1px solid #1e293b; color: #94a3b8; border-radius: 8px; padding: 7px 2px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
    .aba.on { background: #164e63; border-color: #06b6d4; color: #a5f3fc; }
    .aba .bolinha { position: absolute; top: -7px; right: -5px; background: #dc2626; color: #fff; border-radius: 999px; font-size: 10.5px; font-weight: 800; min-width: 18px; height: 18px; line-height: 18px; padding: 0 4px; }
    .linha { display: flex; gap: 8px; }
    input, select, textarea { width: 100%; background: #020617; border: 1px solid #334155; color: #e2e8f0; border-radius: 8px; padding: 8px 10px; font-size: 13px; font-family: inherit; }
    input:focus, select:focus, textarea:focus { outline: none; border-color: #22d3ee; }
    .nome { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #94a3b8; }
    .nome input { flex: 1; }
    .lista { flex: 1; overflow-y: auto; padding: 14px 16px 40px; display: grid; gap: 10px; align-content: start; }
    .card { background: #111a2e; border: 1px solid #1e293b; border-radius: 12px; padding: 12px; }
    .card.novo { border-color: rgba(220,38,38,.6); box-shadow: inset 3px 0 0 #dc2626; }
    .prot { display: inline-block; background: #1e293b; color: #f1f5f9; font-weight: 800; font-size: 11px; border-radius: 5px; padding: 2px 6px; margin-right: 6px; letter-spacing: .03em; }
    .meta { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #22d3ee; }
    .tit { font-weight: 700; font-size: 14.5px; margin: 5px 0 6px; color: #f1f5f9; }
    .desc { font-size: 13px; color: #cbd5e1; white-space: pre-line; margin: 0 0 8px; }
    .info { font-size: 11.5px; color: #64748b; display: grid; gap: 2px; }
    .foto { margin-top: 8px; max-width: 100%; max-height: 200px; border-radius: 8px; border: 1px solid #334155; cursor: zoom-in; display: block; }
    .acoes { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
    .btn { border-radius: 8px; padding: 9px 10px; font-weight: 700; font-size: 12.5px; cursor: pointer; border: 1px solid transparent; }
    .ok { flex: 1 1 130px; background: #059669; color: #fff; } .ok:hover { background: #10b981; }
    .an { flex: 1 1 120px; background: transparent; color: #c4b5fd; border-color: rgba(139,92,246,.55); } .an:hover { background: rgba(139,92,246,.12); }
    .no { background: transparent; color: #fda4af; border-color: rgba(244,63,94,.5); } .no:hover { background: rgba(244,63,94,.12); }
    button:disabled { opacity: .5; cursor: wait; }
    .caixa { margin-top: 10px; background: rgba(139,92,246,.08); border: 1px solid rgba(139,92,246,.35); border-radius: 10px; padding: 10px; display: grid; gap: 8px; font-size: 12.5px; }
    .caixa b { color: #ddd6fe; }
    .op { display: flex; gap: 6px; }
    .op label { flex: 1; display: flex; gap: 6px; align-items: center; border: 1px solid #334155; border-radius: 8px; padding: 7px 8px; cursor: pointer; color: #cbd5e1; }
    .op input { width: auto; margin: 0; }
    .op label.sel { border-color: #a78bfa; background: rgba(139,92,246,.15); color: #ede9fe; }
    .tag { display: inline-block; font-size: 11px; font-weight: 700; border-radius: 999px; padding: 3px 9px; margin-top: 8px; }
    .t-ok { background: rgba(16,185,129,.15); color: #6ee7b7; }
    .t-no { background: rgba(244,63,94,.15); color: #fda4af; }
    .t-wait { background: rgba(56,189,248,.15); color: #7dd3fc; }
    .t-an { background: rgba(139,92,246,.15); color: #c4b5fd; }
    .t-aluno { background: rgba(249,115,22,.15); color: #fdba74; }
    .vazio { text-align: center; color: #64748b; font-size: 13px; padding: 40px 10px; border: 1px dashed #1e293b; border-radius: 12px; }
    .erro { background: rgba(244,63,94,.12); border: 1px solid rgba(244,63,94,.4); color: #fda4af; font-size: 12.5px; padding: 8px 10px; border-radius: 8px; }
    .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483002; background: #059669; color: #fff;
      font-size: 14px; font-weight: 600; padding: 12px 16px; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.35); max-width: 90vw; }
    .toast.ruim { background: #dc2626; }
  </style>
  <button class="aba-lateral" id="abaLateral" title="Requisições dos alunos do Residencial">
    <span class="selo zero" id="selo"></span><span class="txt">REQUISIÇÕES</span>
  </button>
  <aside class="painel" id="painel">
    <header>
      <h2>Requisições dos alunos<small>Residencial Masculino · stnr.com.br/chamados</small></h2>
      <button class="ib" id="recarregar" title="Atualizar">⟳</button>
      <button class="ib" id="fechar" title="Fechar">✕</button>
    </header>
    <div class="ctl">
      <div class="nome">Você é <input id="meuNome" placeholder="Seu nome (fica registrado nas decisões)"></div>
      <div class="abas" id="abas"></div>
      <div class="linha">
        <input id="busca" placeholder="Protocolo, nome, RA, quarto, problema">
        <select id="ala" style="max-width:130px"><option value="">Todas as alas</option>${ALAS.map(a => `<option>${a}</option>`).join('')}</select>
      </div>
    </div>
    <div class="lista" id="lista"></div>
  </aside>`;

  const $ = (id) => raiz.getElementById(id);
  $('abaLateral').addEventListener('click', () => alternar(true));
  $('fechar').addEventListener('click', () => alternar(false));
  $('recarregar').addEventListener('click', () => carregar(true));
  $('busca').addEventListener('input', () => desenhar());
  $('ala').addEventListener('change', () => desenhar());
  $('meuNome').addEventListener('change', (e) => { meuNome = e.target.value.trim(); chrome.storage.local.set({ meuNome }); });
  $('abas').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) { aba = b.dataset.aba; desenhar(); } });

  function alternar(abrir) {
    aberto = abrir;
    $('painel').classList.toggle('on', abrir);
    $('abaLateral').style.display = abrir ? 'none' : '';
    if (abrir) carregar();
  }

  function toast(txt, ruim = false, ms = 6000) {
    const t = document.createElement('div');
    t.className = 'toast' + (ruim ? ' ruim' : '');
    t.textContent = txt;
    raiz.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  async function carregar(forcarSinc = false) {
    if (carregando) return;
    carregando = true;
    try { chamados = await bg('listar'); ultimoErro = ''; }
    catch (e) { ultimoErro = e.message; }
    carregando = false;
    avisarNovas();
    desenhar();
    if (forcarSinc || Date.now() - ultimaSinc > SINCRONIZAR_A_CADA) sincronizarAsos();
  }

  // Aviso vermelho na tela quando chega requisição nova com o ASOS aberto.
  function avisarNovas() {
    const pend = chamados.filter(c => grupo(c) === 'pendente');
    if (vistos === null) { vistos = new Set(chamados.map(c => c.id)); return; }
    const novas = pend.filter(c => !vistos.has(c.id));
    chamados.forEach(c => vistos.add(c.id));
    if (novas.length) toast(novas.length === 1 ? `🔔 Nova requisição ${novas[0].protocolo || ''} — Quarto ${novas[0].quarto}: ${novas[0].titulo}` : `🔔 ${novas.length} novas requisições`, true, 9000);
  }

  // Lê no ASOS a situação dos chamados já abertos e repassa ao site, para o aluno
  // acompanhar. Cada membro da preceptoria atualiza as tarefas que consegue ver.
  async function sincronizarAsos() {
    ultimaSinc = Date.now();
    const abertos = chamados.filter(c => c.status === 'autorizado' && c.asosId && !FINAIS_ASOS.includes(c.asosStatus));
    if (!abertos.length) return;
    const { res } = await falarComPagina('consultar', 'consulta', { ids: abertos.map(c => c.asosId) });
    const mudaram = abertos
      .filter(c => res[c.asosId] && (res[c.asosId].status !== c.asosStatus || (res[c.asosId].responsavel || null) !== (c.asosResponsavel || null)))
      .map(c => ({ id: c.id, asosStatus: res[c.asosId].status, asosResponsavel: res[c.asosId].responsavel }));
    if (!mudaram.length) return;
    try { await bg('sincronizar', { itens: mudaram }); await carregar(); } catch (e) { console.warn('[Chamados] sinc', e); }
  }

  function carregarFoto(id) {
    if (fotos[id] !== undefined) return;
    fotos[id] = 'carregando';
    bg('foto', { id }).then(f => { fotos[id] = f; desenhar(); }, () => { fotos[id] = null; });
  }

  function cabecalho(c) {
    const foto = fotos[c.id];
    return `<div class="meta">${c.protocolo ? `<span class="prot">${esc(c.protocolo)}</span>` : ''}${esc(c.categoria)} · Quarto ${esc(c.quarto)} · Ala ${esc(c.ala)}</div>
      <div class="tit">${esc(c.titulo)}</div>
      <p class="desc">${esc(c.descricao)}</p>
      <div class="info"><span>👤 ${esc(c.nome)} · RA ${esc(c.ra)}</span><span>📍 ${esc(c.local)}</span><span>🕒 ${dataBR(c.criadoMs)}</span></div>
      ${c.temFoto ? (foto && foto !== 'carregando' ? `<img class="foto" src="${foto}" data-ampliar="${c.id}">` : `<button class="ib" style="margin-top:8px" data-verfoto="${c.id}">${foto === 'carregando' ? 'Carregando foto…' : '📷 Ver foto'}</button>`) : ''}`;
  }

  function rodape(c) {
    if (travada(c)) return `<span class="tag t-wait">${esc(c.autorizandoPor || 'Alguém')} está abrindo este chamado no ASOS…</span>`;
    const presa = c.status === 'autorizando'
      ? `<span class="tag t-wait">Travou ao abrir (${esc(c.autorizandoPor || '')}). Confira no ASOS se o chamado não foi criado antes de aprovar de novo.</span>` : '';
    const g = grupo(c);
    if (g === 'pendente') {
      return `${presa}<div class="acoes">
        <button class="btn ok" data-aprovar="${c.id}">✓ Aprovar direto</button>
        <button class="btn an" data-analise="${c.id}">🔍 Análise interna</button>
        <button class="btn no" data-recusar="${c.id}">Recusar</button></div>`;
    }
    if (g === 'analise') {
      const r = rascunhos[c.id] || (rascunhos[c.id] = { custo: c.custo || 'instituicao', parecer: c.parecer || '' });
      return `${presa}<div class="caixa">
        <div>Em análise desde ${dataBR(c.analiseMs)}${c.analisePor ? ` · enviado por <b>${esc(c.analisePor)}</b>` : ''}${c.analiseObs ? `<br>Obs.: ${esc(c.analiseObs)}` : ''}</div>
        <div><b>Quem paga o conserto?</b></div>
        <div class="op">
          <label class="${r.custo === 'instituicao' ? 'sel' : ''}"><input type="radio" name="custo-${c.id}" value="instituicao" data-custo="${c.id}" ${r.custo === 'instituicao' ? 'checked' : ''}> Instituição</label>
          <label class="${r.custo === 'aluno' ? 'sel' : ''}"><input type="radio" name="custo-${c.id}" value="aluno" data-custo="${c.id}" ${r.custo === 'aluno' ? 'checked' : ''}> Aluno (mau uso)</label>
        </div>
        <textarea rows="2" data-parecer="${c.id}" placeholder="Parecer da análise (o aluno vai ver)">${esc(r.parecer)}</textarea>
        <div class="acoes" style="margin-top:0">
          <button class="btn ok" data-aprovar="${c.id}">✓ Aprovar e abrir chamado</button>
          <button class="btn no" data-recusar="${c.id}">Recusar</button>
        </div></div>`;
    }
    if (g === 'autorizado' && arquivado(c)) {
      return `${presa}<div class="caixa" style="background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.5)">
        <div><b style="color:#fecaca">⚠ O chamado nº ${esc(c.asosId)} foi arquivado/excluído no ASOS sem ser concluído.</b><br>
        O aluno está vendo "arquivado pela manutenção". Decida o que fazer:</div>
        <div class="acoes" style="margin-top:0">
          <button class="btn ok" data-aprovar="${c.id}">↻ Abrir chamado novo</button>
          <button class="btn no" data-encerrar="${c.id}">Encerrar requisição</button>
        </div></div>`;
    }
    if (g === 'autorizado') {
      return `${c.asosIdAnterior ? `<span class="tag t-wait">Reaberto · chamado anterior nº ${esc(c.asosIdAnterior)} foi arquivado</span><br>` : ''}<span class="tag t-ok">ASOS nº ${esc(c.asosId)} · ${esc(c.asosStatus || 'Não atribuída')}${c.asosResponsavel ? ` · ${esc(c.asosResponsavel)}` : ''}</span>
        ${c.custo === 'aluno' ? `<span class="tag t-aluno">Custo do aluno (mau uso)</span>` : ''}
        <div class="info" style="margin-top:6px">Aprovado por ${esc(c.autorizadoPor || '')} em ${dataBR(c.autorizadoMs)}${c.analiseMs ? ' · passou por análise interna' : ''}</div>`;
    }
    if (c.status === 'encerrado') {
      return `<span class="tag t-no">Encerrada por ${esc(c.encerradoPor || '')} · ${dataBR(c.encerradoMs)} (chamado nº ${esc(c.asosId)} arquivado no ASOS)</span><div class="desc" style="margin-top:6px">Motivo: ${esc(c.motivoEncerramento)}</div>`;
    }
    return `<span class="tag t-no">Recusado por ${esc(c.recusadoPor || '')} · ${dataBR(c.recusadoMs)}</span><div class="desc" style="margin-top:6px">Motivo: ${esc(c.motivoRecusa)}</div>`;
  }

  function desenhar() {
    const pend = chamados.filter(c => grupo(c) === 'pendente').length;
    const emAnalise = chamados.filter(c => grupo(c) === 'analise').length;
    const arquivados = chamados.filter(c => arquivado(c)).length;
    const total = pend + emAnalise + arquivados;
    $('selo').textContent = total;
    $('selo').classList.toggle('zero', total === 0);
    $('selo').classList.toggle('pulsa', pend + arquivados > 0);
    $('abaLateral').title = total ? `${pend} pendente(s), ${emAnalise} em análise, ${arquivados} arquivado(s) no ASOS sem conclusão` : 'Nenhuma requisição aguardando';
    if (raiz.activeElement !== $('meuNome')) $('meuNome').value = meuNome;
    if (!aberto) return;
    // Não redesenha enquanto alguém digita um parecer (perderia o cursor).
    if (raiz.activeElement && raiz.activeElement.dataset && raiz.activeElement.dataset.parecer) return;

    const busca = $('busca').value.trim().toLowerCase();
    const ala = $('ala').value;
    const base = chamados.filter(c => (!ala || c.ala === ala) &&
      (!busca || [c.protocolo, c.nome, c.ra, c.quarto, c.titulo, c.descricao, c.categoria, c.asosId].join(' ').toLowerCase().includes(busca)));
    const contar = (g) => base.filter(c => grupo(c) === g).length;
    const alertas = { pendente: contar('pendente'), analise: contar('analise'), autorizado: base.filter(arquivado).length, recusado: 0 };
    $('abas').innerHTML = [['pendente', 'Pendentes'], ['analise', 'Em análise'], ['autorizado', 'Abertos'], ['recusado', 'Encerrados']]
      .map(([v, r]) => `<button class="aba ${v === aba ? 'on' : ''}" data-aba="${v}">${r}${alertas[v] ? `<span class="bolinha">${alertas[v]}</span>` : ` (${contar(v)})`}</button>`).join('');

    // Arquivados sem conclusão primeiro, para não passarem despercebidos.
    const lista = base.filter(c => grupo(c) === aba).sort((a, b) => arquivado(b) - arquivado(a));
    let html = ultimoErro ? `<div class="erro">${esc(ultimoErro)}</div>` : '';
    if (!lista.length) html += `<div class="vazio">${carregando ? 'Carregando…' : 'Nada por aqui.'}</div>`;
    html += lista.map(c => {
      if (c.temFoto && (aba === 'pendente' || aba === 'analise')) carregarFoto(c.id);
      return `<div class="card ${aba === 'pendente' || arquivado(c) ? 'novo' : ''}">${cabecalho(c)}${rodape(c)}</div>`;
    }).join('');
    $('lista').innerHTML = html;
  }

  $('lista').addEventListener('input', (e) => {
    const id = e.target.dataset.parecer;
    if (id) (rascunhos[id] = rascunhos[id] || { custo: 'instituicao' }).parecer = e.target.value;
  });
  $('lista').addEventListener('focusout', (e) => { if (e.target.dataset && e.target.dataset.parecer) setTimeout(desenhar, 0); });
  $('lista').addEventListener('change', (e) => {
    const id = e.target.dataset.custo;
    if (id) { (rascunhos[id] = rascunhos[id] || { parecer: '' }).custo = e.target.value; desenhar(); }
  });
  $('lista').addEventListener('click', async (e) => {
    const t = e.target.closest('button, img') || e.target;
    const d = t.dataset || {};
    if (d.verfoto) { carregarFoto(d.verfoto); desenhar(); return; }
    if (d.ampliar) { const w = window.open(); if (w) w.document.write(`<img src="${fotos[d.ampliar]}" style="max-width:100%">`); return; }
    if (d.recusar) return recusar(d.recusar, t);
    if (d.encerrar) return encerrar(d.encerrar, t);
    if (d.analise) return analise(d.analise, t);
    if (d.aprovar) return aprovar(d.aprovar, t);
  });

  function exigirNome() {
    if (meuNome) return true;
    const n = prompt('Digite seu nome. Ele fica registrado em cada decisão:');
    if (!n || !n.trim()) return false;
    meuNome = n.trim(); chrome.storage.local.set({ meuNome }); desenhar();
    return true;
  }

  async function recusar(id, botao) {
    if (!exigirNome()) return;
    const motivo = prompt('Motivo da recusa (o aluno vai ver):');
    if (motivo === null) return;
    botao.disabled = true;
    try { await bg('recusar', { id, motivo: motivo.trim() || 'Não informado', por: meuNome }); toast('Requisição recusada.'); }
    catch (e) { toast(e.message, true); }
    await carregar();
  }

  async function encerrar(id, botao) {
    if (!exigirNome()) return;
    const motivo = prompt('O chamado foi arquivado/excluído no ASOS. Por que a requisição vai ser encerrada? (o aluno vai ver)\nEx.: "Já foi resolvido", "Manutenção avaliou que não precisa".');
    if (motivo === null) return;
    botao.disabled = true;
    try { await bg('encerrar', { id, motivo: motivo.trim() || 'Não informado', por: meuNome }); toast('Requisição encerrada.'); }
    catch (e) { toast(e.message, true); }
    await carregar();
  }

  async function analise(id, botao) {
    if (!exigirNome()) return;
    const obs = prompt('Enviar para análise interna (verificar se houve mau uso e quem paga).\nObservação interna, opcional (o aluno NÃO vê):', '');
    if (obs === null) return;
    botao.disabled = true;
    try { await bg('analise', { id, obs: obs.trim(), por: meuNome }); toast('Enviada para análise interna.'); aba = 'analise'; }
    catch (e) { toast(e.message, true); }
    await carregar();
  }

  function montarChamado(c, custo, parecer) {
    const prot = c.protocolo ? `${c.protocolo} · ` : '';
    const titulo = `${prot}${c.categoria}: ${c.titulo} - Quarto ${c.quarto}`.slice(0, 150);
    const linhas = [
      c.descricao,
      '',
      c.protocolo ? `Protocolo do aluno: ${c.protocolo}` : null,
      `Solicitado por: ${c.nome} (RA ${c.ra})`,
      `Quarto ${c.quarto} - Ala ${c.ala}`,
      c.status === 'autorizado' && c.asosStatus === 'Arquivada' && c.asosId ? `Reaberto: o chamado anterior nº ${c.asosId} foi arquivado sem conclusão.` : null,
      custo === 'aluno' ? `CUSTO POR CONTA DO ALUNO (mau uso).${parecer ? ' Parecer: ' + parecer : ''}` : (parecer ? `Parecer da preceptoria: ${parecer}` : null),
      `Requisição feita em ${dataBR(c.criadoMs)} e aprovada pela preceptoria (${meuNome}) em ${dataBR(Date.now())}.`,
    ].filter(l => l !== null);
    return { titulo, local: c.local, descricao: linhas.join('\n'), departamento: DEPARTAMENTO, centroCusto: CENTRO_CUSTO, foto: c.foto || null };
  }

  async function aprovar(id, botao) {
    if (!exigirNome()) return;
    const atual = chamados.find(x => x.id === id);
    const emAnalise = atual && grupo(atual) === 'analise';
    const reabrindo = atual && arquivado(atual);
    if (reabrindo && !confirm(`O chamado nº ${atual.asosId} foi arquivado no ASOS. Abrir um chamado NOVO para ${atual.protocolo || 'esta requisição'}?`)) return;
    const { custo, parecer } = emAnalise ? (rascunhos[id] || { custo: 'instituicao', parecer: '' })
      : reabrindo ? { custo: atual.custo || 'instituicao', parecer: atual.parecer || '' } // mantém a decisão de custo anterior
      : { custo: 'instituicao', parecer: '' };
    if (emAnalise && custo === 'aluno' && !parecer.trim()) { toast('Escreva o parecer explicando o mau uso antes de aprovar com custo para o aluno.', true); return; }

    botao.disabled = true; botao.textContent = 'Abrindo no ASOS…';
    let c;
    try { c = await bg('reservar', { id, por: meuNome, custo, parecer: parecer.trim() }); }
    catch (e) { toast(e.message, true); await carregar(); return; }

    alternar(false); // deixa o formulário do ASOS à vista enquanto preenche
    const r = await falarComPagina('preencher', 'resultado', { dados: montarChamado(c, custo, parecer.trim()) });

    if (r.ok || r.tarefaId) {
      try { await bg('concluir', { id, asosId: r.tarefaId, por: meuNome }); } catch (e) { toast('Chamado criado, mas não consegui marcar a requisição: ' + e.message, true, 10000); }
      delete rascunhos[id];
      if (r.ok) toast(`Chamado nº ${r.tarefaId} aberto (${c.protocolo || ''})${r.fotoOk === false ? ' — a foto não subiu, anexe manualmente' : ''}. Confira e clique fora do formulário para fechar.`, r.fotoOk === false, 9000);
      else toast(`Chamado nº ${r.tarefaId} criado, mas faltou algo: ${r.erro} Complete no formulário.`, true, 12000);
    } else {
      try { await bg('liberar', { id }); } catch { /* a trava vence sozinha em 3 min */ }
      toast('Não foi possível abrir o chamado: ' + r.erro, true, 10000);
    }
    carregar();
  }

  carregar();
  setInterval(() => { if (!document.hidden) carregar(); }, ATUALIZAR_A_CADA);
})();
