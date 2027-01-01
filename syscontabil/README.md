# SysContábil

Sistema de escrituração por partidas dobradas do portal STNR. A página de entrada é
`../SysContábil.html` (só marcação); toda a lógica fica nesta pasta, em módulos ES
que se importam entre si.

## Estrutura

```
SysContábil.html          tela (HTML puro) — carrega syscontabil/js/main.js
syscontabil/
  app.css                 tema escuro (mesmas cores do index.html) e componentes
  js/
    main.js               ponto de entrada: registra telas e expõe handlers no window
    firebase.js           inicialização do Firebase (Auth + Firestore)
    state.js              estado compartilhado, valores padrão e normalização
    chartOfAccounts.js    plano de contas padrão (340 contas, comércio + serviços) e mapeamento da DRE
    chartReligioso.js     Plano de Contas Religioso (gerado do AASI da ANP; não editar à mão)
    chartReligiosoRegras.js regras por conta do religioso (subconta exigida, alocação), geradas do AASI
    batchMeta.js          tipos de lote e numeração, situação aberto/atualizado, meses fechados, tipos de subconta
    allocation.js         alocação de pendências (casar débitos e créditos)
    periods.js            fechamento de mês
    utils.js              dinheiro em centavos, máscara 1.234,56, datas locais, escape HTML
    ui.js                 toasts, modal de confirmação, navegação, menu mobile, CSV/impressão
    auth.js               login / cadastro
    workspaces.js         persistência na nuvem e "Atividades"
    accounts.js           plano de contas
    costCenters.js        centros de custo
    lotes.js              novo lançamento, edição e consulta de lotes
    reconcile.js          conciliação de partidas (marcação vs. extrato)
    closing.js            encerramento do exercício (lote automático)
    reports.js            período, Razão, Balancete, Balanço Patrimonial
    dre.js                configuração e demonstração da DRE
    finalReport.js        tela Relatório Final: logo, assinaturas, seções, orçamento, pré-visualização
    finalReportCalc.js    números do Relatório Final (sem tela nem PDF)
    finalReportPdf.js     desenho do Relatório Final em PDF (jsPDF)
    finalReportData.js    configuração gravada na atividade (state.finalReport), sem dependências
    rps.js                Emissor de RPS (Simples Nacional): ISS, recibo em PDF, lançamentos e acerto do DAS
    rpsData.js            dados do emissor gravados na atividade (state.rps), sem dependências
    prolabore.js          Pró-labore: INSS, IRRF, recibo em PDF, lançamentos, pagamentos e prazos (eSocial, DCTFWeb, DARF)
    prolaboreData.js      dados do pró-labore (state.prolabore) e folha do fator R por competência, sem dependências
    fiscalCommon.js       utilidades dos módulos fiscais: meses, base de 12 meses, prazos, extenso, contas e lotes
```

Dependências entre módulos (setas = importa):

```
main ─► ui, auth, workspaces, accounts, costCenters, lotes, reports, dre, reconcile, allocation, periods
batchMeta ─► state, utils   (usado por accounts, lotes, reports, reconcile, closing, allocation, periods)
accounts ─► state, utils, ui, workspaces
lotes ─► state, utils, ui, workspaces, accounts, costCenters
reports ─► state, utils, ui, accounts
dre ─► state, utils, workspaces, accounts, reports
reconcile ─► state, utils, ui, workspaces, accounts, costCenters, reports
workspaces ─► firebase, state, utils, ui
```

`ui.js` não importa nenhum módulo de negócio: as telas se registram nele via
`registerView(tabId, render)`, o que evita importações circulares.

## Regras de negócio

- Valores são calculados em **centavos inteiros** (sem erro de ponto flutuante).
  No Firestore continuam salvos em reais com 2 casas, compatível com os dados antigos.
- Campos de valor usam máscara brasileira: digitar `123456` exibe `1.234,56`.
- Datas `AAAA-MM-DD` são interpretadas no fuso local (sem "voltar um dia").
- Código de conta é identificador fixo: não há renumeração em cascata.
- Conta ou centro de custo com lançamentos não pode ser excluído.
- Lançamento só em conta de **7 dígitos** (padrão 0.0.00.000, `isPostingAccount`): grupos
  (1, 1.1, 1.1.01) e a conta automática de resultado ficam fora da lista "Conta" do lançamento.
  Se a conta de 7 dígitos tiver subcontas, a subconta é obrigatória. Não se cria conta com mais
  de 7 dígitos (para detalhar, use subconta) e subconta só em conta de 7 dígitos.
- Número de lote vem de um contador persistido (`nextBatchSeq`); IDs nunca se repetem,
  mesmo após exclusões.
- Conta automática "Superávit ou Déficit do Exercício" (`role: 'result'`, 2.3.02, logo após o
  Capital Social): não aceita lançamentos manuais nem subcontas; no Balanço e no Razão seu
  saldo é receitas − despesas até a data. Sem ela no plano, o Balanço mostra a linha avulsa.
- Subcontas: conta do último nível que já tem lançamentos diretos não pode receber
  subcontas (botão "+" desabilitado e validação no cadastro/importação).
- Conciliação só em contas do último nível (analíticas) com lançamentos; contas sintéticas
  são recusadas. Razão e Balancete funcionam em qualquer nível (o sintético agrega as filhas).
- Conciliação (como no AASI): o extrato da conta (banco, aplicação, fatura do cartão 2.1.3.9.009...)
  é importado em OFX/CSV (`statementImport.js`) ou digitado item a item (inclusive saldo inicial) e
  fica na subcoleção `statements` da atividade (`{id, accountCode, ccId, fileName, items[]}`; valor em
  reais no sentido do razão: + débito/entrada, − crédito/saída ou compra no cartão). Conjuntos
  `CO-0001` (contador `nextRecSeq`) casam partidas do razão com itens do extrato somando zero, numa só
  conta e departamento; "Conciliar automático" casa mesmo valor com até 5 dias. Partida conciliada
  ganha `reconciled` + `recSet` e trava o lote. Conferência: (saldo contábil − pendente no razão) =
  (saldo do extrato − pendente no extrato). Importação repetida é ignorada (FITID ou data+valor+histórico).
  `reconciled` sem `recSet` é marcação da versão antiga e pode ser desmarcada.
  "Imprimir com razão" (`printConciliacaoRazao`) imprime o resumo (contábil − pendências do razão +
  pendências do extrato = saldo do extrato), o razão da conta no período com saldo e conjunto de cada
  partida, e as pendências dos dois lados; o bloco `#print-report` só aparece na impressão.
- Plano de contas padrão (`chartOfAccounts.js`): 4 níveis (1.1.01.001), 340 contas, cobre
  Ativo/Passivo/PL, receitas de vendas e de serviços, deduções, CMV, CSP, despesas por
  natureza, resultado financeiro e IRPJ/CSLL. `validateChart` garante pai existente, tipo
  igual ao do pai e códigos únicos; `buildDreConfig` mapeia cada analítica de resultado
  em exatamente um dos 7 grupos da DRE. O botão "Importar plano padrão" acrescenta a uma
  atividade existente só as contas que faltam, sem tocar nas atuais.
- Plano de Contas Religioso (`chartReligioso.js`, escolhido no modal "Nova atividade"): plano da ANP
  Educação (entidade 1622) no AASI (papel 40, só contas ativas + as movimentadas no último ano), sem
  subcontas e departamentos — 1.256 contas, 1.026 analíticas. O código segue a hierarquia do AASI em
  pontos: a analítica mantém os 7 dígitos (1135001 → 1.1.3.5.001) e a totalizadora fica com menos de 7
  (1135000 → 1.1.3.5), então não aceita lançamento, pela mesma regra do plano padrão. Cada conta traz a
  natureza D/C do AASI (`nature`), que prevalece sobre a convenção do "(-)". O grupo 5 (controle) entra
  no resultado, como no AASI. Resultado do exercício = 2.3.1.1.020; encerramento = 2.3.1.1.025. A atividade
  guarda `chartId` ('padrao' | 'religioso') e o "Importar plano" completa a partir do plano dela. Para
  regerar: `Projetos\Plano de Contas Religioso\` (`extrair_plano_aasi.py` e depois `gerar_chart_religioso.py`).
- Botão "+" (cabeçalho e Configurações) cria uma atividade nova do zero ou uma cópia
  da atual; a atividade anterior permanece na lista.
- Conta x subconta é estrutural, não de formato de código. Conta = registro do plano
  (código 0.0.00.000), criada no formulário do topo. Subconta = criada pelo "+" da conta:
  guarda `parent` (conta-mãe) e `sub` (código livre: 1234, F-77...). Internamente o código é
  `parent.sub` para manter a hierarquia nos totais; nas telas aparece só o `sub`. Subconta é
  sempre o último nível e herda o tipo e o grupo da DRE da conta-mãe. Razão e Conciliação
  selecionam em dois campos (Conta → Subconta); o Balancete marca as subcontas.
- Níveis de análise: conta → subconta → departamento (centro de custo). Razão, Balancete,
  DRE e Conciliação têm o seletor "Departamento"; o departamento 0 é o totalizador. No
  Balancete, com o depto 0 selecionado e mais de um centro de custo, cada conta analítica
  é aberta por departamento (linha da conta = total). O Balanço é sempre consolidado.
- Encerramento do exercício (`closing.js`, botão no Balanço e na DRE): gera um lote
  `kind: 'closing'` que zera cada saldo de receita/despesa por (conta, departamento) até a
  data e transfere o resultado para Lucros Acumulados (`role: 'retainedEarnings'`) ou
  Prejuízos Acumulados (`role: 'accumulatedLosses'`), escolhíveis no modal. Depois disso a
  conta automática volta a zero. A DRE ignora lotes de encerramento; Razão e Balancete os
  mostram. Para desfazer, exclua o lote na Consulta de Lotes.
- Relatórios aceitam período (De/Até). Razão e Balancete mostram saldo anterior;
  o Balanço usa a posição até a data final.

## Recursos trazidos do AASI (dez/2026)

- **Tipo de lote** (`docType`: MI, MB, MR, PG; EN = encerramento automático) com número próprio
  por tipo e mês (`docNum`): aparece como "MI 3 · 12/2026". O `id` interno (LOTE-0001) não muda.
  Lotes antigos ficam "sem tipo".
- **Situação do lote**: "Salvar aberto" grava `status: 'aberto'` (rascunho, fora de relatórios,
  conciliação, alocação e encerramento); "Salvar e atualizar" efetiva. Sem `status` = atualizado
  (compatível com os lotes antigos). Lote atualizado só se edita voltando a aberto (confirmação).
- **Estorno**: gera lote atualizado com D/C invertidos na data de hoje (`reversalOf` / `reversedBy`).
  Lote estornado não se edita nem se exclui; excluir o estorno libera o original.
- **Fechamento de mês** (`closedMonths`: 'AAAA-MM'): mês fechado não aceita lançamento, edição,
  exclusão, (des)atualização, estorno nem encerramento. Só fecha mês sem lote aberto.
- **Histórico e vencimento por partida** (`memo`, `due`): histórico vazio = o do lote; vencimento só em
  conta de alocação.
- **Regras da conta** (`subType`, `alloc`; botão de regras no Plano de Contas):
  `subType` (FUNC, FORN, CLIE, DIV, ENTI, CTB, DEPTO) exige subconta no lançamento — conta que já tem
  lançamento direto (atividade antiga) continua aceitando; `alloc` marca conta de pendência. No religioso
  as regras vêm do AASI (`CHAR_2` e `BIT_1` do V_CHART_UPD: 210 com subconta, 55 de alocação); no padrão
  só contas de pendência têm `alloc`. Regra gravada na conta (inclusive vazia/false) prevalece sobre a do plano.
- **Alocação** (tela própria): casa partidas da mesma conta/subconta e departamento com soma zero em
  um conjunto (AL-0001; contador `nextAllocSeq`), gravado na partida como `allocs: [{set, cents, at}]`.
  Alocação parcial como no AASI: escolhe-se quanto alocar de cada partida ("Fechar com alocação parcial"
  reduz a maior do lado que sobra) e o resto fica em aberto para outro conjunto. `allocSet` antigo é
  convertido. "Alocar pares de mesmo valor" casa D×C de mesmo saldo em aberto. Partida alocada trava edição, exclusão e desatualização do lote.
- **Contas fora de natureza**: filtro no Balancete (saldo contrário à natureza da conta).
- **Imobilizado** (`fixedAssets.js`, tela própria; bens na subcoleção `assets`): cadastro do bem (plaqueta, classe = conta do
  bem, departamento, aquisição, custo, taxa própria); aquisição gera lote `IN` (D bem × C contrapartida, 1231099 no
  religioso) ou entra como implantação (depreciação acumulada até um mês, sem lote). Depreciação igual à fórmula do AASI
  (`PLANT_ASSET_CALCULATION`): mensal = custo × taxa/12/100, limitada ao líquido, mês da aquisição inteiro; lote `IN` no
  último dia do mês, D despesa × C acumulada por classe e departamento; meses sem cálculo entram como atrasados; só se
  desfaz o último cálculo. Baixa (alienação/sinistro/obsolescência): C custo, D acumulada, D líquido na conta de baixa
  (o mês da baixa não deprecia). Lote `kind: 'asset'` não se edita/exclui/estorna na Consulta. Inventário × Razão por
  classe. Classes em `state.assetClasses`: no religioso vêm do AASI por
  `Projetos\Plano de Contas Religioso\extrair_imobilizado_aasi.py` → `chartReligiosoImob.js` (taxa = FLOAT_0 da conta;
  contas = configuração contábil PLANT_ASSET_ACCOUNTING); no padrão, `PADRAO_ASSET_CLASSES` em chartOfAccounts.js.

Regerar as regras do religioso: `Projetos\Plano de Contas Religioso\extrair_regras_aasi.py`.

## Relatório Final (`finalReport*.js`, menu Relatórios)

PDF único por mês, no leiaute do Relatório Administrativo do AASI: capa com a logo da empresa e 13 demonstrativos.

- **Por atividade** (`state.finalReport`): nome, título, logo, três assinaturas, seções desmarcadas, percentuais do capital
  mínimo e orçamento. A logo é reduzida no navegador e gravada como data URL (até 260 mil caracteres, por causa do
  limite de 1 MiB do documento). Valores removidos são gravados vazios/zero, porque o `setDoc` usa merge.
- **Comparações:** contas patrimoniais × dezembro do ano anterior; resultado acumulado × mesmo período do ano anterior.
- **Resultado do período ignora os lotes de encerramento; saldos os incluem.** Só entram lotes atualizados.
- **Linhas do resultado:** no religioso, a estrutura do AASI (3.1.x, 4.1.x, subvenções 3.1.9 à parte, não operacional);
  no padrão, os grupos da DRE (`dreConfig`). Conta fora da DRE aparece em linha própria, para o resultado bater com o Balanço.
- **Capital operativo** = AC − PC − verbas disponíveis (2.3.2). **Despesas essenciais** = despesas operacionais de 12 meses;
  com menos de 12 meses escriturados, projeta a média.
- **Orçamento:** valor anual por linha ÷ 12. Sem orçamento no ano, as duas páginas de comparação não saem.
- **Diferenças do AASI:** variação do orçamento é positiva quando favorável, inclusive no total das despesas; índices de liquidez
  geral, endividamento e sustentação própria usam a fórmula escrita no rodapé da página.

## Emissor de RPS (`rps.js`, menu Fiscal)

Recibo provisório de serviços da Hanseat Ltda (ME do Simples Nacional), espelho da NFS-e, com lançamento
por competência na atividade aberta.

- **Valor do serviço → o que a contratante paga.** Sem retenção (padrão), paga o valor cheio e o ISS fica no
  DAS. Com retenção, paga o valor menos o ISS, à alíquota da faixa do mês anterior entre 2% e 5%
  (LC 123/2006, art. 21, §4º); no mês de início (`state.rps.inicio`), 2%.
- **RBT12 automático:** receita bruta (contas do grupo `receitaBruta` da DRE, e as subcontas delas) dos lotes
  atualizados, sem encerramento. Regra de início de atividade: 1º mês = receita do mês × 12; do 2º ao 12º, média
  dos meses anteriores × 12. Folha do fator R = pró-labore bruto lançado no módulo Pró-labore, com a mesma regra de início de atividade (sem nenhum lançamento, usa o pró-labore mensal da configuração × 12). Tabelas dos Anexos III e V.
- **DAS desta nota** = valor × alíquota efetiva do próprio mês (já contando a nota); com ISS retido, sem a parte do ISS.
- **Emitir** grava o RPS em `state.rps.emitidos`, gera o PDF (jsPDF, duas vias) e cria um lote MI atualizado:
  D Clientes / C Receita de serviços; D (-) Simples Nacional / C Simples Nacional a recolher; com retenção,
  D (-) ISS retido no lugar de parte de Clientes. Contas e centro de custo ficam na Configuração do emissor
  (padrão: 1.1.02.002, 3.1.02.002, 3.2.03.001, 2.1.05.001, 3.2.03.007). Excluir o RPS exclui o lote.
- **Acerto do DAS:** informa o DAS apurado no PGDAS-D; a diferença para o provisionado do mês vira um lote MI
  no último dia do mês (D/C entre a dedução e o passivo). `state.rps.ajustes[AAAA-MM]` guarda o acerto.

## Pró-labore (`prolabore.js`, menu Fiscal)

Retirada mensal do sócio, com recibo em PDF (duas vias) e lançamentos na atividade aberta. Tabelas 2026 no topo do
módulo (salário mínimo, teto do INSS, IRRF).

- **INSS** 11% (contribuinte individual). O teto vale para a soma com o salário CLT do mês, se houver. A CPP
  patronal não é calculada: nos Anexos III e V ela está dentro do DAS.
- **IRRF**: base = bruto − o maior entre o desconto simplificado (R$ 607,20) e INSS + dependentes; tabela
  progressiva 2026 e redução da Lei 15.270/2025 (zera até R$ 5.000; parcial até R$ 7.350). Até R$ 10, dispensado.
- **Lançar** cria um lote MI na data informada (padrão: último dia da competência): D Pró-labore / C INSS a
  recolher / C IRRF a recolher / C Pró-labore a pagar (padrão 4.2.01.002, 2.1.04.001, 2.1.04.003, 2.1.03.002).
  Um lançamento por competência; `state.prolabore.lancados` guarda o histórico.
- **Registrar pagamento** (líquido ao sócio) e **Registrar DARF** (INSS + IRRF) criam lotes PG contra o banco
  (1.1.01.003) na data dos pagamentos. Excluir o pró-labore exclui os três lotes.
- **Fator R:** o bruto lançado é a folha usada pelo Emissor de RPS; a tela sugere o pró-labore mínimo para 28%.
- **Prazos** da competência: eSocial (S-1200/S-1210/S-1299) até o dia 15, DARF até o dia 20 e DCTFWeb até o
  último dia útil do mês seguinte (fins de semana antecipados; feriados não considerados).
- Nome, CPF e NIT do sócio ficam só na atividade (Firestore), nunca no código.

## Integração DRACMA (`dracma.js`)

Liga o `DRACMA Treinamento.html` ao SysContábil pelo **mesmo usuário** do Firebase. Entidade fixa: STNR.

1. No DRACMA → Integração, o usuário entra e clica em "Solicitar vínculo": grava
   `users/{uid}/integrations/dracma` (pedido de vínculo).
2. Aqui, Configurações → Integração DRACMA → "Vincular": cria (ou reaproveita) a atividade
   **STNR - DRACMA** com o plano de contas e os centros de custo padrão deste sistema, e grava
   `status: 'vinculado'` e `wsId`. O DRACMA usa exatamente esse plano (mesmos códigos; no CSV a conta
   sai só com os números, 4.2.02.003 → 4202003).
3. Daí em diante a atividade é a fonte: o botão Sincronizar do DRACMA lê `users/{uid}/workspaces/{wsId}`
   e puxa contas, subcontas e centros de custo. Pessoas do DRACMA vão como subcontas
   (fornecedores em 2.1.01.002, funcionários em 2.1.07.001) no campo `subcontas` do pedido.
4. Lotes exportados no DRACMA ficam em `users/{uid}/integrations/dracma/lotes/{id}` e são importados
   (ids `DRACMA-PG...`) ao abrir a atividade, no "Sincronizar agora" ou ao vincular. Lote com conta ou
   centro de custo inexistente não é importado e recebe `erroImportacao`.

## Firestore

```
users/{uid}/workspaces/{wsId}                  { workspaceName, createdAt, updatedAt, state }
users/{uid}/workspaces/{wsId}/batches/{loteId}  um documento por lote
```

Os lotes ficam em subcoleção para não atingir o limite de 1 MiB por documento.
Atividades no formato antigo (lotes dentro de `state.batches`) são migradas
automaticamente na primeira abertura.

Gravações são agrupadas (debounce de 0,7 s) e só acontecem quando há alteração de
dados — trocar de tela não gera write.

### Regras de segurança recomendadas

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

O cadastro por e-mail/senha fica aberto na tela de acesso. Para restringir a equipe,
desative "Criar conta" no console do Firebase (Authentication → Sign-in method) ou
remova o botão em `SysContábil.html`.

## Desenvolvimento local

Os módulos ES não carregam via `file://`; sirva a pasta do site por HTTP
(ex.: `python -m http.server` na raiz do repositório) e abra `SysContábil.html`.
No console do navegador, `__syscontabil.state` dá acesso ao estado carregado.
