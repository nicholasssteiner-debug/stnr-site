// Roda no "mundo" da própria página do ASOS para usar o jQuery dela e disparar os mesmos
// eventos que um clique/digitação disparariam. O ASOS salva cada campo sozinho:
//   - ao mudar o Título, ele CRIA a tarefa (criar_nova_tarefa) e guarda o id em
//     #modalNovaTarefa[data-tarefa-id];
//   - depois, cada mudança em Local, Descrição e Centro de custo é salva na hora;
//   - anexos sobem ao mudar #nova_tarefa_arquivo.
// Não existe botão "Salvar": fechar o modal (clique fora) só limpa o formulário.
(() => {
  const ORIGEM = 'chamados-residencial';
  const espera = (ms) => new Promise(r => setTimeout(r, ms));

  async function ate(condicao, limiteMs, mensagem) {
    const fim = Date.now() + limiteMs;
    while (Date.now() < fim) {
      const v = condicao();
      if (v) return v;
      await espera(150);
    }
    throw new Error(mensagem);
  }
  const ajaxParado = () => !window.jQuery || window.jQuery.active === 0;

  function escolherOpcao(selectId, texto) {
    const $s = jQuery('#' + selectId);
    const op = $s.find('option').filter((_, o) => o.textContent.trim().toLowerCase() === texto.toLowerCase()).first();
    if (!op.length) throw new Error(`Opção "${texto}" não encontrada em ${selectId}. Seu usuário do ASOS tem acesso a ela?`);
    $s.val(op.val());
    // Atualiza o rótulo do dropdown personalizado do ASOS.
    jQuery(`.filtro-custom[data-select-id="${selectId}"] .filtro-custom-valor`).text(op.text().trim());
    return $s;
  }

  let criado = null; // id da tarefa criada NESTA chamada (para relatar falhas parciais)

  async function preencher(d) {
    criado = null;
    if (!window.jQuery) throw new Error('O ASOS ainda não terminou de carregar. Tente de novo.');
    const $modal = jQuery('#modalNovaTarefa');
    if (!$modal.length) throw new Error('Não encontrei o formulário de chamado nesta página.');

    if ($modal.is(':visible') && Number($modal.attr('data-tarefa-id')) > 0) {
      throw new Error('Já existe um chamado aberto na tela. Feche-o (clique fora dele) e tente de novo.');
    }
    if (!$modal.is(':visible')) {
      jQuery('#btnNovaTarefa').trigger('click');
      await ate(() => $modal.is(':visible') && jQuery('#novaTarefa_centroCusto option').length > 1, 15000,
        'O formulário de chamado não abriu. Recarregue o ASOS e tente de novo.');
    }
    await ate(ajaxParado, 10000, 'O ASOS demorou para responder.');

    // Departamento e centro de custo (o centro só é salvo depois que a tarefa existe).
    const $dep = jQuery('#novaTarefa_departamento');
    if (!$dep.val() || $dep.val() === '0') { escolherOpcao('novaTarefa_departamento', d.departamento).trigger('change'); await espera(300); }
    const $cc = escolherOpcao('novaTarefa_centroCusto', d.centroCusto);

    // Título -> cria a tarefa.
    jQuery('#novaTarefa_titulo').val(d.titulo).trigger('change');
    const tarefaId = await ate(() => Number($modal.attr('data-tarefa-id')) > 0 && $modal.attr('data-tarefa-id'), 20000,
      'O ASOS não confirmou a criação do chamado. Confira a lista de tarefas antes de tentar de novo.');
    criado = tarefaId;

    await ate(ajaxParado, 15000, 'O ASOS demorou para responder.');
    jQuery('#novaTarefa_local').val(d.local).trigger('change');
    jQuery('#novaTarefa_descricao').val(d.descricao).trigger('input').trigger('change');
    $cc.trigger('change');
    await ate(ajaxParado, 15000, 'O ASOS demorou para salvar local/descrição.');

    let fotoOk = null;
    if (d.foto) {
      try {
        const blob = await (await fetch(d.foto)).blob();
        const arquivo = new File([blob], `foto_requisicao_${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' });
        const dt = new DataTransfer(); dt.items.add(arquivo);
        const input = document.getElementById('nova_tarefa_arquivo');
        input.files = dt.files;
        jQuery(input).trigger('change');
        await espera(300);
        await ate(ajaxParado, 30000, 'O envio da foto demorou demais.');
        fotoOk = true;
      } catch (e) { console.warn('[Chamados] foto', e); fotoOk = false; }
    }
    return { tarefaId, fotoOk };
  }

  // Lê a situação das tarefas pela mesma consulta que o ASOS usa ao abrir um card
  // (buscar_dados_tarefa, só leitura). Se o usuário não puder ver a tarefa, ela é pulada:
  // outro membro da preceptoria que possa vê-la atualiza quando abrir o ASOS.
  function lerAsos(operacao, id) {
    return new Promise((resolve) => {
      jQuery.ajax({
        url: 'tarefas_controller.php', type: 'POST', global: false, // global:false = sem o "carregando" do ASOS
        data: { operacao, tarefa_id: id },
        success: (txt) => { try { resolve(typeof txt === 'string' ? JSON.parse(txt) : txt); } catch { resolve(null); } },
        error: () => resolve(null),
      });
    });
  }
  // Dados (situação, responsável) e histórico com datas. Só leitura.
  async function consultarTarefa(id) {
    const dados = await lerAsos('buscar_dados_tarefa', id);
    if (!dados || !dados.tarefa_status_descricao) return null;
    return { dados, historico: await lerAsos('buscar_historico_tarefa', id) };
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || !ev.data || ev.data.origem !== ORIGEM) return;
    if (ev.data.tipo === 'consultar') {
      const res = {};
      if (window.jQuery) for (const id of ev.data.ids) res[id] = await consultarTarefa(id);
      window.postMessage({ origem: ORIGEM, tipo: 'consulta', pedido: ev.data.pedido, res }, location.origin);
      return;
    }
    if (ev.data.tipo !== 'preencher') return;
    const { pedido, dados } = ev.data;
    try {
      const r = await preencher(dados);
      window.postMessage({ origem: ORIGEM, tipo: 'resultado', pedido, ok: true, ...r }, location.origin);
    } catch (e) {
      const parcial = criado;
      window.postMessage({ origem: ORIGEM, tipo: 'resultado', pedido, ok: false, erro: e.message, tarefaId: parcial }, location.origin);
    }
  });
})();
