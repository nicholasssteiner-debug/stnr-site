// Painel lateral dentro do ASOS com as requisições dos alunos.
// Lista e grava pelo background.js; preenche o chamado pelo asos-pagina.js.
(() => {
  if (window.__chamadosResidencial) return;
  window.__chamadosResidencial = true;

  const ORIGEM = 'chamados-residencial';
  const DEPARTAMENTO = 'Manutenção';
  const CENTRO_CUSTO = 'Residencial Masculino';
  const ALAS = ['Lamborghini', 'MC Laren', 'Kombi', 'Audi', 'Ferrari', 'Fusca', 'Porsche', 'BMW'];
  const ATUALIZAR_A_CADA = 45000;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dataBR = (ms) => ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const grupo = (s) => (s === 'autorizando' ? 'pendente' : s || 'pendente');

  function bg(acao, dados = {}) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ acao, ...dados }, (r) => {
        if (chrome.runtime.lastError) return reject(new Error('A extensão foi atualizada. Recarregue a página do ASOS.'));
        r && r.ok ? resolve(r.dados) : reject(new Error((r && r.erro) || 'Erro desconhecido'));
      });
    });
  }

  function preencherNoAsos(dados) {
    const pedido = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      const ouvir = (ev) => {
        if (ev.source !== window || !ev.data || ev.data.origem !== ORIGEM || ev.data.tipo !== 'resultado' || ev.data.pedido !== pedido) return;
        window.removeEventListener('message', ouvir);
        resolve(ev.data);
      };
      window.addEventListener('message', ouvir);
      window.postMessage({ origem: ORIGEM, tipo: 'preencher', pedido, dados }, location.origin);
    });
  }

  /* ---------- estado ---------- */
  let chamados = [], aba = 'pendente', aberto = false, carregando = false, ultimoErro = '';
  const fotos = {}; // id -> dataURL | 'carregando' | null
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
    .fab { position: fixed; left: 18px; bottom: 18px; z-index: 2147483000; display: flex; align-items: center; gap: 8px;
      background: #0e7490; color: #fff; border: 0; border-radius: 999px; padding: 12px 18px; font-size: 14px; font-weight: 700;
      box-shadow: 0 6px 20px rgba(0,0,0,.35); cursor: pointer; }
    .fab:hover { background: #0891b2; }
    .fab .n { background: #f59e0b; color: #111; border-radius: 999px; min-width: 22px; padding: 1px 7px; font-size: 12px; text-align: center; }
    .fab .n.zero { background: rgba(255,255,255,.25); color: #fff; }
    .painel { position: fixed; top: 0; right: 0; height: 100vh; width: min(440px, 100vw); z-index: 2147483001; background: #0b1220; color: #e2e8f0;
      box-shadow: -10px 0 40px rgba(0,0,0,.5); display: flex; flex-direction: column; transform: translateX(105%); transition: transform .2s ease; }
    .painel.on { transform: none; }
    header { padding: 16px; border-bottom: 1px solid #1e293b; display: flex; align-items: center; gap: 10px; }
    header h2 { margin: 0; font-size: 16px; flex: 1; }
    header small { display: block; color: #64748b; font-weight: 500; font-size: 11px; margin-top: 2px; }
    .ib { background: transparent; border: 1px solid #334155; color: #cbd5e1; border-radius: 8px; padding: 6px 9px; cursor: pointer; font-size: 13px; }
    .ib:hover { border-color: #22d3ee; color: #22d3ee; }
    .ctl { padding: 12px 16px; border-bottom: 1px solid #1e293b; display: grid; gap: 8px; }
    .abas { display: flex; gap: 6px; }
    .aba { flex: 1; background: #111a2e; border: 1px solid #1e293b; color: #94a3b8; border-radius: 8px; padding: 7px 4px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .aba.on { background: #164e63; border-color: #06b6d4; color: #a5f3fc; }
    .linha { display: flex; gap: 8px; }
    input, select, textarea { width: 100%; background: #020617; border: 1px solid #334155; color: #e2e8f0; border-radius: 8px; padding: 8px 10px; font-size: 13px; }
    input:focus, select:focus, textarea:focus { outline: none; border-color: #22d3ee; }
    .nome { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #94a3b8; }
    .nome input { flex: 1; }
    .lista { flex: 1; overflow-y: auto; padding: 12px 16px 40px; display: grid; gap: 10px; align-content: start; }
    .card { background: #111a2e; border: 1px solid #1e293b; border-radius: 12px; padding: 12px; }
    .meta { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #22d3ee; opacity: .85; }
    .tit { font-weight: 700; font-size: 14.5px; margin: 3px 0 6px; color: #f1f5f9; }
    .desc { font-size: 13px; color: #cbd5e1; white-space: pre-line; margin: 0 0 8px; }
    .info { font-size: 11.5px; color: #64748b; display: grid; gap: 2px; }
    .foto { margin-top: 8px; max-width: 100%; max-height: 220px; border-radius: 8px; border: 1px solid #334155; cursor: zoom-in; display: block; }
    .acoes { display: flex; gap: 8px; margin-top: 10px; }
    .ok { flex: 1; background: #059669; color: #fff; border: 0; border-radius: 8px; padding: 9px; font-weight: 700; font-size: 13px; cursor: pointer; }
    .ok:hover { background: #10b981; }
    .no { background: transparent; color: #fda4af; border: 1px solid rgba(244,63,94,.5); border-radius: 8px; padding: 9px 12px; font-size: 13px; cursor: pointer; }
    .no:hover { background: rgba(244,63,94,.12); }
    button:disabled { opacity: .5; cursor: wait; }
    .tag { display: inline-block; font-size: 11px; font-weight: 700; border-radius: 999px; padding: 2px 8px; margin-top: 6px; }
    .t-ok { background: rgba(16,185,129,.15); color: #6ee7b7; }
    .t-no { background: rgba(244,63,94,.15); color: #fda4af; }
    .t-wait { background: rgba(56,189,248,.15); color: #7dd3fc; }
    .vazio { text-align: center; color: #64748b; font-size: 13px; padding: 40px 10px; border: 1px dashed #1e293b; border-radius: 12px; }
    .erro { background: rgba(244,63,94,.12); border: 1px solid rgba(244,63,94,.4); color: #fda4af; font-size: 12.5px; padding: 8px 10px; border-radius: 8px; }
    .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483002; background: #059669; color: #fff;
      font-size: 14px; font-weight: 600; padding: 12px 16px; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.35); max-width: 90vw; }
    .toast.ruim { background: #be123c; }
  </style>
  <button class="fab" id="fab" title="Requisições dos alunos do Residencial">🛠️ Requisições <span class="n zero" id="n">…</span></button>
  <aside class="painel" id="painel">
    <header>
      <h2>Requisições dos alunos<small>Residencial Masculino · stnr.com.br/chamados</small></h2>
      <button class="ib" id="recarregar" title="Atualizar">⟳</button>
      <button class="ib" id="fechar" title="Fechar">✕</button>
    </header>
    <div class="ctl">
      <div class="nome">Autorizando como <input id="meuNome" placeholder="Seu nome (fica registrado)"></div>
      <div class="abas" id="abas"></div>
      <div class="linha">
        <input id="busca" placeholder="Buscar nome, RA, quarto, problema">
        <select id="ala" style="max-width:140px"><option value="">Todas as alas</option>${ALAS.map(a => `<option>${a}</option>`).join('')}</select>
      </div>
    </div>
    <div class="lista" id="lista"></div>
  </aside>`;

  const $ = (id) => raiz.getElementById(id);
  $('fab').addEventListener('click', () => alternar(true));
  $('fechar').addEventListener('click', () => alternar(false));
  $('recarregar').addEventListener('click', () => carregar());
  $('busca').addEventListener('input', () => desenhar());
  $('ala').addEventListener('change', () => desenhar());
  $('meuNome').addEventListener('change', (e) => { meuNome = e.target.value.trim(); chrome.storage.local.set({ meuNome }); });
  $('abas').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) { aba = b.dataset.aba; desenhar(); } });

  function alternar(abrir) {
    aberto = abrir;
    $('painel').classList.toggle('on', abrir);
    $('fab').style.display = abrir ? 'none' : '';
    if (abrir) carregar();
  }

  function toast(txt, ruim = false, ms = 6000) {
    const t = document.createElement('div');
    t.className = 'toast' + (ruim ? ' ruim' : '');
    t.textContent = txt;
    raiz.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  async function carregar() {
    if (carregando) return;
    carregando = true;
    try { chamados = await bg('listar'); ultimoErro = ''; }
    catch (e) { ultimoErro = e.message; }
    carregando = false;
    desenhar();
  }

  function carregarFoto(id) {
    if (fotos[id] !== undefined) return;
    fotos[id] = 'carregando';
    bg('foto', { id }).then(f => { fotos[id] = f; desenhar(); }, () => { fotos[id] = null; });
  }

  function desenhar() {
    const pend = chamados.filter(c => grupo(c.status) === 'pendente').length;
    $('n').textContent = pend; $('n').classList.toggle('zero', pend === 0);
    if (raiz.activeElement !== $('meuNome')) $('meuNome').value = meuNome;
    if (!aberto) return;

    const busca = $('busca').value.trim().toLowerCase();
    const ala = $('ala').value;
    const base = chamados.filter(c => (!ala || c.ala === ala) &&
      (!busca || [c.nome, c.ra, c.quarto, c.titulo, c.descricao, c.categoria, c.asosId].join(' ').toLowerCase().includes(busca)));
    const contar = (g) => base.filter(c => grupo(c.status) === g).length;
    $('abas').innerHTML = [['pendente', 'Pendentes'], ['autorizado', 'Abertos'], ['recusado', 'Recusados']]
      .map(([v, r]) => `<button class="aba ${v === aba ? 'on' : ''}" data-aba="${v}">${r} (${contar(v)})</button>`).join('');

    const lista = base.filter(c => grupo(c.status) === aba);
    let html = ultimoErro ? `<div class="erro">${esc(ultimoErro)}</div>` : '';
    if (!lista.length) html += `<div class="vazio">${carregando ? 'Carregando…' : 'Nada por aqui.'}</div>`;
    html += lista.map(c => {
      if (c.temFoto && aba === 'pendente') carregarFoto(c.id);
      const foto = fotos[c.id];
      const travada = c.status === 'autorizando' && Date.now() - (c.autorizandoMs || 0) < 3 * 60 * 1000;
      const presa = c.status === 'autorizando' && !travada;
      let rodape = '';
      if (aba === 'pendente') {
        rodape = travada
          ? `<span class="tag t-wait">${esc(c.autorizandoPor || 'Alguém')} está abrindo este chamado…</span>`
          : `${presa ? `<span class="tag t-wait">Ficou travada ao abrir (${esc(c.autorizandoPor || '')}). Confira no ASOS se o chamado não foi criado antes de autorizar de novo.</span>` : ''}
             <div class="acoes"><button class="ok" data-autorizar="${c.id}">✓ Autorizar e abrir chamado</button><button class="no" data-recusar="${c.id}">Recusar</button></div>`;
      } else if (aba === 'autorizado') {
        rodape = `<span class="tag t-ok">Chamado nº ${esc(c.asosId)} · ${esc(c.autorizadoPor || '')} · ${dataBR(c.autorizadoMs)}</span>`;
      } else {
        rodape = `<span class="tag t-no">Recusado por ${esc(c.recusadoPor || '')} · ${dataBR(c.recusadoMs)}</span><div class="desc" style="margin-top:6px">Motivo: ${esc(c.motivoRecusa)}</div>`;
      }
      return `<div class="card">
        <div class="meta">${esc(c.categoria)} · Quarto ${esc(c.quarto)} · Ala ${esc(c.ala)}</div>
        <div class="tit">${esc(c.titulo)}</div>
        <p class="desc">${esc(c.descricao)}</p>
        <div class="info"><span>👤 ${esc(c.nome)} · RA ${esc(c.ra)}</span><span>📍 ${esc(c.local)}</span><span>🕒 ${dataBR(c.criadoMs)}</span></div>
        ${c.temFoto ? (foto && foto !== 'carregando' ? `<img class="foto" src="${foto}" data-ampliar="${c.id}">` : `<button class="ib" style="margin-top:8px" data-verfoto="${c.id}">${foto === 'carregando' ? 'Carregando foto…' : '📷 Ver foto'}</button>`) : ''}
        ${rodape}
      </div>`;
    }).join('');
    $('lista').innerHTML = html;
  }

  $('lista').addEventListener('click', async (e) => {
    const t = e.target;
    if (t.dataset.verfoto) { carregarFoto(t.dataset.verfoto); desenhar(); return; }
    if (t.dataset.ampliar) { const w = window.open(); if (w) w.document.write(`<img src="${fotos[t.dataset.ampliar]}" style="max-width:100%">`); return; }
    if (t.dataset.recusar) return recusar(t.dataset.recusar, t);
    if (t.dataset.autorizar) return autorizar(t.dataset.autorizar, t);
  });

  function exigirNome() {
    if (meuNome) return true;
    const n = prompt('Digite seu nome. Ele fica registrado em quem autorizou/recusou:');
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

  function montarChamado(c) {
    const titulo = `${c.categoria}: ${c.titulo} - Quarto ${c.quarto}`.slice(0, 150);
    const descricao = [
      c.descricao,
      '',
      `Solicitado por: ${c.nome} (RA ${c.ra})`,
      `Quarto ${c.quarto} - Ala ${c.ala}`,
      `Requisição feita em ${dataBR(c.criadoMs)} e autorizada pela preceptoria (${meuNome}) em ${dataBR(Date.now())}.`,
    ].join('\n');
    return { titulo, local: c.local, descricao, departamento: DEPARTAMENTO, centroCusto: CENTRO_CUSTO, foto: c.foto || null };
  }

  async function autorizar(id, botao) {
    if (!exigirNome()) return;
    botao.disabled = true; botao.textContent = 'Abrindo no ASOS…';
    let c;
    try { c = await bg('reservar', { id, por: meuNome }); }
    catch (e) { toast(e.message, true); await carregar(); return; }

    alternar(false); // deixa o formulário do ASOS à vista enquanto preenche
    const r = await preencherNoAsos(montarChamado(c));

    if (r.ok || r.tarefaId) {
      try { await bg('concluir', { id, asosId: r.tarefaId, por: meuNome }); } catch (e) { toast('Chamado criado, mas não consegui marcar a requisição: ' + e.message, true, 10000); }
      if (r.ok) toast(`Chamado nº ${r.tarefaId} aberto${r.fotoOk === false ? ' (a foto não subiu — anexe manualmente)' : ''}. Confira o formulário e clique fora dele para fechar.`, r.fotoOk === false, 9000);
      else toast(`Chamado nº ${r.tarefaId} criado, mas faltou algo: ${r.erro} Complete no formulário.`, true, 12000);
    } else {
      try { await bg('liberar', { id }); } catch { /* fica "travada" e libera sozinha em 3 min */ }
      toast('Não foi possível abrir o chamado: ' + r.erro, true, 10000);
    }
    carregar();
  }

  carregar();
  setInterval(() => { if (!document.hidden) carregar(); }, ATUALIZAR_A_CADA);
})();
