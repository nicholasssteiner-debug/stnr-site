// Plano de contas padrão — empresa comercial e prestadora de serviços.
//
// Estrutura em 4 níveis (grupo . subgrupo . conta . subconta):
//   1 Ativo · 2 Passivo e PL · 3 Receitas · 4 Custos e Despesas
// Contas com filhas são sintéticas (não recebem lançamento); as folhas são analíticas.
// Contas redutoras começam com "(-)" e têm natureza invertida em relação ao grupo.
//
// `buildDreConfig` distribui automaticamente as contas de resultado nos grupos da DRE.
// `CHARTS` reúne os planos que uma atividade nova pode usar (padrão e religioso).
import { RELIGIOUS_CHART, religiousDreGroupFor } from './chartReligioso.js';
import { RELIGIOUS_RULES } from './chartReligiosoRegras.js';
import { RELIGIOUS_ASSET_CLASSES } from './chartReligiosoImob.js';

const TYPE_BY_GROUP = { 1: 'Ativo', 2: 'Passivo', 3: 'Receita', 4: 'Despesa' };

// Cada linha: [código, nome, função?]. O tipo é derivado do primeiro dígito.
// Funções: 'result' = conta de resultado do exercício (não recebe lançamentos manuais;
// saldo calculado automaticamente); 'retainedEarnings' / 'accumulatedLosses' = destinos
// padrão do lote de encerramento do exercício.
const ROWS = [
    // =========================== 1 ATIVO ===========================
    ['1', 'ATIVO'],
    ['1.1', 'ATIVO CIRCULANTE'],
    ['1.1.01', 'Caixa e Equivalentes de Caixa'],
    ['1.1.01.001', 'Caixa Geral'],
    ['1.1.01.002', 'Fundo Fixo (Caixa Pequeno)'],
    ['1.1.01.003', 'Bancos Conta Movimento'],
    ['1.1.01.004', 'Bancos Conta Poupança'],
    ['1.1.01.005', 'Aplicações Financeiras de Liquidez Imediata'],
    ['1.1.01.006', 'Carteiras Digitais e Adquirentes (a liberar)'],
    ['1.1.02', 'Contas a Receber de Clientes'],
    ['1.1.02.001', 'Clientes - Vendas de Mercadorias'],
    ['1.1.02.002', 'Clientes - Prestação de Serviços'],
    ['1.1.02.003', 'Cartões de Crédito a Receber'],
    ['1.1.02.004', 'Cartões de Débito a Receber'],
    ['1.1.02.005', 'Cheques a Receber'],
    ['1.1.02.006', 'Boletos e Duplicatas a Receber'],
    ['1.1.02.007', 'Contratos de Serviços a Faturar'],
    ['1.1.02.008', '(-) Duplicatas Descontadas'],
    ['1.1.02.009', '(-) Perdas Estimadas com Créditos de Liquidação Duvidosa'],
    ['1.1.03', 'Estoques'],
    ['1.1.03.001', 'Mercadorias para Revenda'],
    ['1.1.03.002', 'Mercadorias em Trânsito'],
    ['1.1.03.003', 'Mercadorias em Poder de Terceiros'],
    ['1.1.03.004', 'Materiais Aplicados em Serviços'],
    ['1.1.03.005', 'Materiais de Consumo e Almoxarifado'],
    ['1.1.03.006', 'Embalagens'],
    ['1.1.03.007', 'Adiantamentos a Fornecedores de Estoque'],
    ['1.1.03.008', '(-) Provisão para Perdas e Obsolescência de Estoques'],
    ['1.1.04', 'Tributos a Recuperar'],
    ['1.1.04.001', 'ICMS a Recuperar'],
    ['1.1.04.002', 'ICMS-ST a Recuperar'],
    ['1.1.04.003', 'IPI a Recuperar'],
    ['1.1.04.004', 'PIS a Recuperar'],
    ['1.1.04.005', 'COFINS a Recuperar'],
    ['1.1.04.006', 'IRRF Retido na Fonte a Compensar'],
    ['1.1.04.007', 'CSLL Retida na Fonte a Compensar'],
    ['1.1.04.008', 'PIS/COFINS Retidos na Fonte a Compensar'],
    ['1.1.04.009', 'INSS Retido a Compensar'],
    ['1.1.04.010', 'ISS Retido na Fonte a Compensar'],
    ['1.1.04.011', 'IRPJ e CSLL Antecipados (Estimativas)'],
    ['1.1.04.012', 'Saldo Negativo de IRPJ/CSLL'],
    ['1.1.05', 'Adiantamentos'],
    ['1.1.05.001', 'Adiantamentos a Fornecedores'],
    ['1.1.05.002', 'Adiantamentos a Prestadores de Serviços'],
    ['1.1.05.003', 'Adiantamentos a Funcionários'],
    ['1.1.05.004', 'Adiantamentos de Viagem'],
    ['1.1.05.005', 'Adiantamentos a Sócios'],
    ['1.1.06', 'Despesas Antecipadas'],
    ['1.1.06.001', 'Seguros a Apropriar'],
    ['1.1.06.002', 'Aluguéis Pagos Antecipadamente'],
    ['1.1.06.003', 'Assinaturas e Licenças a Apropriar'],
    ['1.1.06.004', 'Juros a Apropriar'],
    ['1.1.06.005', 'Outras Despesas Antecipadas'],
    ['1.1.07', 'Outros Créditos'],
    ['1.1.07.001', 'Empréstimos a Funcionários'],
    ['1.1.07.002', 'Créditos com Empresas Ligadas'],
    ['1.1.07.003', 'Valores a Receber por Venda de Imobilizado'],
    ['1.1.07.004', 'Depósitos e Cauções de Curto Prazo'],
    ['1.1.07.005', 'Outros Valores a Receber'],

    ['1.2', 'ATIVO NÃO CIRCULANTE'],
    ['1.2.01', 'Realizável a Longo Prazo'],
    ['1.2.01.001', 'Clientes - Longo Prazo'],
    ['1.2.01.002', 'Depósitos Judiciais'],
    ['1.2.01.003', 'Empréstimos a Sócios e Coligadas'],
    ['1.2.01.004', 'Tributos a Recuperar - Longo Prazo'],
    ['1.2.01.005', 'Cauções e Garantias Contratuais'],
    ['1.2.02', 'Investimentos'],
    ['1.2.02.001', 'Participações em Outras Empresas'],
    ['1.2.02.002', 'Imóveis para Renda'],
    ['1.2.02.003', 'Aplicações Financeiras de Longo Prazo'],
    ['1.2.02.004', 'Outros Investimentos'],
    ['1.2.03', 'Imobilizado'],
    ['1.2.03.001', 'Terrenos'],
    ['1.2.03.002', 'Edificações'],
    ['1.2.03.003', 'Instalações'],
    ['1.2.03.004', 'Máquinas e Equipamentos'],
    ['1.2.03.005', 'Ferramentas e Equipamentos de Serviço'],
    ['1.2.03.006', 'Móveis e Utensílios'],
    ['1.2.03.007', 'Computadores e Periféricos'],
    ['1.2.03.008', 'Veículos'],
    ['1.2.03.009', 'Benfeitorias em Imóveis de Terceiros'],
    ['1.2.03.010', 'Imobilizado em Andamento'],
    ['1.2.03.011', '(-) Depreciação Acumulada - Edificações'],
    ['1.2.03.012', '(-) Depreciação Acumulada - Instalações'],
    ['1.2.03.013', '(-) Depreciação Acumulada - Máquinas e Equipamentos'],
    ['1.2.03.014', '(-) Depreciação Acumulada - Ferramentas'],
    ['1.2.03.015', '(-) Depreciação Acumulada - Móveis e Utensílios'],
    ['1.2.03.016', '(-) Depreciação Acumulada - Computadores'],
    ['1.2.03.017', '(-) Depreciação Acumulada - Veículos'],
    ['1.2.03.018', '(-) Amortização Acumulada - Benfeitorias'],
    ['1.2.03.019', 'Aquisição de Bens Imobilizados a Classificar'],
    // Tipos de bem do AASI que faltavam (dez/2026); códigos novos para não mexer nos já usados
    ['1.2.03.020', 'Benfeitorias'],
    ['1.2.03.021', '(-) Depreciação Acumulada - Benfeitorias'],
    ['1.2.03.022', 'Lanchas'],
    ['1.2.03.023', '(-) Depreciação Acumulada - Lanchas'],
    ['1.2.03.024', 'Aeronaves'],
    ['1.2.03.025', '(-) Depreciação Acumulada - Aeronaves'],
    ['1.2.03.026', 'Semoventes'],
    ['1.2.03.027', '(-) Depreciação Acumulada - Semoventes'],
    ['1.2.03.028', 'Biblioteca e Videoteca'],
    ['1.2.03.029', '(-) Depreciação Acumulada - Biblioteca e Videoteca'],
    ['1.2.04', 'Intangível'],
    ['1.2.04.001', 'Softwares e Licenças de Uso'],
    ['1.2.04.002', 'Marcas e Patentes'],
    ['1.2.04.003', 'Desenvolvimento de Sistemas e Sites'],
    ['1.2.04.004', 'Fundo de Comércio (Ágio)'],
    ['1.2.04.005', '(-) Amortização Acumulada - Intangível'],
    ['1.2.04.006', 'Direito de Uso e Concessões'],
    ['1.2.04.007', 'Conteúdo Digital para EAD'],

    // ===================== 2 PASSIVO E PATRIMÔNIO LÍQUIDO =====================
    ['2', 'PASSIVO E PATRIMÔNIO LÍQUIDO'],
    ['2.1', 'PASSIVO CIRCULANTE'],
    ['2.1.01', 'Fornecedores'],
    ['2.1.01.001', 'Fornecedores Nacionais - Mercadorias'],
    ['2.1.01.002', 'Fornecedores Nacionais - Materiais e Serviços'],
    ['2.1.01.003', 'Fornecedores Estrangeiros'],
    ['2.1.01.004', 'Prestadores de Serviços a Pagar (Subcontratação)'],
    ['2.1.01.005', 'Fretes e Transportadoras a Pagar'],
    ['2.1.02', 'Empréstimos e Financiamentos'],
    ['2.1.02.001', 'Empréstimos Bancários'],
    ['2.1.02.002', 'Financiamentos de Veículos e Equipamentos'],
    ['2.1.02.003', 'Cartão de Crédito Empresarial'],
    ['2.1.02.004', 'Cheque Especial / Conta Garantida'],
    ['2.1.02.005', 'Antecipação de Recebíveis'],
    ['2.1.02.006', 'Juros a Pagar sobre Empréstimos'],
    ['2.1.03', 'Obrigações Trabalhistas'],
    ['2.1.03.001', 'Salários a Pagar'],
    ['2.1.03.002', 'Pró-labore a Pagar'],
    ['2.1.03.003', 'Comissões a Pagar'],
    ['2.1.03.004', 'Férias a Pagar'],
    ['2.1.03.005', '13º Salário a Pagar'],
    ['2.1.03.006', 'Rescisões a Pagar'],
    ['2.1.03.007', 'Provisão de Férias e Encargos'],
    ['2.1.03.008', 'Provisão de 13º Salário e Encargos'],
    ['2.1.03.009', 'Vale-transporte e Alimentação a Pagar'],
    ['2.1.04', 'Obrigações Sociais'],
    ['2.1.04.001', 'INSS a Recolher'],
    ['2.1.04.002', 'FGTS a Recolher'],
    ['2.1.04.003', 'IRRF sobre Folha a Recolher'],
    ['2.1.04.004', 'Contribuição Sindical a Recolher'],
    ['2.1.04.005', 'Plano de Saúde e Odontológico a Pagar'],
    ['2.1.05', 'Obrigações Tributárias'],
    ['2.1.05.001', 'Simples Nacional a Recolher'],
    ['2.1.05.002', 'ICMS a Recolher'],
    ['2.1.05.003', 'ICMS-ST a Recolher'],
    ['2.1.05.004', 'ICMS DIFAL a Recolher'],
    ['2.1.05.005', 'IPI a Recolher'],
    ['2.1.05.006', 'PIS a Recolher'],
    ['2.1.05.007', 'COFINS a Recolher'],
    ['2.1.05.008', 'ISS a Recolher'],
    ['2.1.05.009', 'IRPJ a Recolher'],
    ['2.1.05.010', 'CSLL a Recolher'],
    ['2.1.05.011', 'IRRF Retido de Terceiros a Recolher'],
    ['2.1.05.012', 'INSS Retido de Terceiros a Recolher'],
    ['2.1.05.013', 'ISS Retido de Terceiros a Recolher'],
    ['2.1.05.014', 'PIS/COFINS/CSLL Retidos de Terceiros a Recolher'],
    ['2.1.05.015', 'Parcelamentos Tributários - Curto Prazo'],
    ['2.1.05.016', 'Taxas e Contribuições a Recolher'],
    ['2.1.06', 'Adiantamentos de Clientes'],
    ['2.1.06.001', 'Adiantamentos de Clientes - Vendas'],
    ['2.1.06.002', 'Adiantamentos de Clientes - Serviços'],
    ['2.1.06.003', 'Receitas de Serviços a Apropriar (Contratos)'],
    ['2.1.06.004', 'Vale-presente e Créditos de Clientes'],
    ['2.1.07', 'Outras Obrigações'],
    ['2.1.07.001', 'Contas a Pagar Diversas'],
    ['2.1.07.002', 'Aluguéis e Condomínios a Pagar'],
    ['2.1.07.003', 'Energia, Água e Telecomunicações a Pagar'],
    ['2.1.07.004', 'Honorários e Serviços Profissionais a Pagar'],
    ['2.1.07.005', 'Seguros a Pagar'],
    ['2.1.07.006', 'Provisão para Garantias de Produtos e Serviços'],
    ['2.1.07.007', 'Lucros e Dividendos a Pagar'],
    ['2.1.07.008', 'Devoluções e Reembolsos a Clientes'],
    ['2.1.07.009', 'Empréstimos de Sócios - Curto Prazo'],

    ['2.2', 'PASSIVO NÃO CIRCULANTE'],
    ['2.2.01', 'Empréstimos e Financiamentos - Longo Prazo'],
    ['2.2.01.001', 'Empréstimos Bancários - Longo Prazo'],
    ['2.2.01.002', 'Financiamentos - Longo Prazo'],
    ['2.2.02', 'Parcelamentos Tributários - Longo Prazo'],
    ['2.2.02.001', 'Parcelamento Simples Nacional / Federais'],
    ['2.2.02.002', 'Parcelamentos Estaduais e Municipais'],
    ['2.2.03', 'Provisões para Contingências'],
    ['2.2.03.001', 'Contingências Trabalhistas'],
    ['2.2.03.002', 'Contingências Cíveis'],
    ['2.2.03.003', 'Contingências Tributárias'],
    ['2.2.04', 'Outras Obrigações de Longo Prazo'],
    ['2.2.04.001', 'Empréstimos de Sócios - Longo Prazo'],
    ['2.2.04.002', 'Receitas Diferidas de Longo Prazo'],

    ['2.3', 'PATRIMÔNIO LÍQUIDO'],
    ['2.3.01', 'Capital Social'],
    ['2.3.01.001', 'Capital Social Subscrito'],
    ['2.3.01.002', '(-) Capital Social a Integralizar'],
    ['2.3.02', 'Superávit ou Déficit do Exercício', 'result'],
    ['2.3.03', 'Reservas'],
    ['2.3.03.001', 'Reserva Legal'],
    ['2.3.03.002', 'Reserva de Lucros'],
    ['2.3.03.003', 'Reserva de Capital'],
    ['2.3.03.004', 'Reserva para Investimentos'],
    ['2.3.04', 'Lucros ou Prejuízos Acumulados'],
    ['2.3.04.001', 'Lucros Acumulados de Exercícios Anteriores', 'retainedEarnings'],
    ['2.3.04.002', '(-) Prejuízos Acumulados', 'accumulatedLosses'],
    ['2.3.04.003', '(-) Lucros Distribuídos aos Sócios'],
    ['2.3.05', 'Ajustes de Avaliação Patrimonial'],
    ['2.3.05.001', 'Ajustes de Avaliação Patrimonial'],

    // =========================== 3 RECEITAS ===========================
    ['3', 'RECEITAS'],
    ['3.1', 'RECEITA OPERACIONAL BRUTA'],
    ['3.1.01', 'Receita de Vendas de Mercadorias'],
    ['3.1.01.001', 'Vendas à Vista'],
    ['3.1.01.002', 'Vendas a Prazo'],
    ['3.1.01.003', 'Vendas com Cartão de Crédito/Débito'],
    ['3.1.01.004', 'Vendas por E-commerce e Marketplaces'],
    ['3.1.01.005', 'Vendas para Revenda (Atacado)'],
    ['3.1.01.006', 'Vendas Interestaduais'],
    ['3.1.02', 'Receita de Prestação de Serviços'],
    ['3.1.02.001', 'Serviços à Vista'],
    ['3.1.02.002', 'Serviços a Prazo'],
    ['3.1.02.003', 'Contratos de Manutenção e Serviços Recorrentes'],
    ['3.1.02.004', 'Consultoria, Projetos e Assessoria'],
    ['3.1.02.005', 'Instalação, Montagem e Assistência Técnica'],
    ['3.1.02.006', 'Serviços Prestados a Outros Municípios'],
    ['3.1.03', 'Outras Receitas Operacionais'],
    ['3.1.03.001', 'Receita de Fretes e Entregas Cobradas'],
    ['3.1.03.002', 'Receita de Garantia Estendida e Seguros'],
    ['3.1.03.003', 'Bonificações e Verbas de Fornecedores'],

    ['3.2', 'DEDUÇÕES DA RECEITA BRUTA'],
    ['3.2.01', 'Devoluções e Cancelamentos'],
    ['3.2.01.001', '(-) Devoluções de Vendas'],
    ['3.2.01.002', '(-) Cancelamentos de Serviços'],
    ['3.2.01.003', '(-) Abatimentos sobre Vendas e Serviços'],
    ['3.2.02', 'Descontos Incondicionais'],
    ['3.2.02.001', '(-) Descontos Incondicionais sobre Vendas'],
    ['3.2.02.002', '(-) Descontos Incondicionais sobre Serviços'],
    ['3.2.03', 'Impostos sobre Vendas e Serviços'],
    ['3.2.03.001', '(-) Simples Nacional sobre Faturamento'],
    ['3.2.03.002', '(-) ICMS sobre Vendas'],
    ['3.2.03.003', '(-) ICMS-ST e DIFAL sobre Vendas'],
    ['3.2.03.004', '(-) IPI sobre Vendas'],
    ['3.2.03.005', '(-) PIS sobre Faturamento'],
    ['3.2.03.006', '(-) COFINS sobre Faturamento'],
    ['3.2.03.007', '(-) ISS sobre Serviços'],

    ['3.3', 'RECEITAS FINANCEIRAS'],
    ['3.3.01', 'Receitas Financeiras'],
    ['3.3.01.001', 'Rendimentos de Aplicações Financeiras'],
    ['3.3.01.002', 'Juros Recebidos de Clientes'],
    ['3.3.01.003', 'Descontos Obtidos'],
    ['3.3.01.004', 'Variação Cambial Ativa'],
    ['3.3.01.005', 'Outras Receitas Financeiras'],

    ['3.4', 'OUTRAS RECEITAS'],
    ['3.4.01', 'Outras Receitas Não Operacionais'],
    ['3.4.01.001', 'Ganho na Venda de Imobilizado'],
    ['3.4.01.002', 'Aluguéis e Arrendamentos Recebidos'],
    ['3.4.01.003', 'Recuperação de Despesas e Créditos'],
    ['3.4.01.004', 'Reversão de Provisões'],
    ['3.4.01.005', 'Indenizações e Sinistros Recebidos'],
    ['3.4.01.006', 'Receitas Eventuais'],

    // ====================== 4 CUSTOS E DESPESAS ======================
    ['4', 'CUSTOS E DESPESAS'],
    ['4.1', 'CUSTOS DAS VENDAS E DOS SERVIÇOS'],
    ['4.1.01', 'Custo das Mercadorias Vendidas'],
    ['4.1.01.001', 'CMV - Custo das Mercadorias Vendidas'],
    ['4.1.01.002', 'Fretes e Seguros sobre Compras'],
    ['4.1.01.003', 'Perdas, Quebras e Obsolescência de Estoque'],
    ['4.1.01.004', 'Embalagens Aplicadas nas Vendas'],
    ['4.1.02', 'Custo dos Serviços Prestados'],
    ['4.1.02.001', 'Mão de Obra Direta - Salários'],
    ['4.1.02.002', 'Mão de Obra Direta - Encargos Sociais'],
    ['4.1.02.003', 'Mão de Obra Direta - Benefícios'],
    ['4.1.02.004', 'Materiais e Peças Aplicados nos Serviços'],
    ['4.1.02.005', 'Serviços de Terceiros e Subcontratação'],
    ['4.1.02.006', 'Deslocamento, Viagens e Diárias Operacionais'],
    ['4.1.02.007', 'Depreciação de Equipamentos Operacionais'],
    ['4.1.02.008', 'Manutenção de Equipamentos e Ferramentas de Serviço'],
    ['4.1.02.009', 'Softwares e Licenças Aplicados nos Serviços'],
    ['4.1.02.010', 'Outros Custos Diretos dos Serviços'],

    ['4.2', 'DESPESAS OPERACIONAIS'],
    ['4.2.01', 'Despesas com Pessoal'],
    ['4.2.01.001', 'Salários e Ordenados'],
    ['4.2.01.002', 'Pró-labore'],
    ['4.2.01.003', 'Horas Extras e Adicionais'],
    ['4.2.01.004', 'Férias e Abono de Férias'],
    ['4.2.01.005', '13º Salário'],
    ['4.2.01.006', 'INSS - Parte Empresa'],
    ['4.2.01.007', 'FGTS'],
    ['4.2.01.008', 'Rescisões e Indenizações Trabalhistas'],
    ['4.2.01.009', 'Vale-transporte'],
    ['4.2.01.010', 'Vale-alimentação e Refeição'],
    ['4.2.01.011', 'Assistência Médica e Odontológica'],
    ['4.2.01.012', 'Seguro de Vida em Grupo'],
    ['4.2.01.013', 'Treinamento e Capacitação'],
    ['4.2.01.014', 'Uniformes e EPI'],
    ['4.2.01.015', 'Exames Médicos Ocupacionais e Medicina do Trabalho'],
    ['4.2.01.016', 'Estagiários e Aprendizes'],
    ['4.2.02', 'Despesas Administrativas'],
    ['4.2.02.001', 'Aluguel de Imóveis'],
    ['4.2.02.002', 'Condomínio e IPTU'],
    ['4.2.02.003', 'Energia Elétrica'],
    ['4.2.02.004', 'Água e Esgoto'],
    ['4.2.02.005', 'Telefonia e Internet'],
    ['4.2.02.006', 'Material de Escritório e Expediente'],
    ['4.2.02.007', 'Material de Limpeza, Copa e Cozinha'],
    ['4.2.02.008', 'Honorários Contábeis'],
    ['4.2.02.009', 'Honorários Advocatícios e Jurídicos'],
    ['4.2.02.010', 'Consultorias e Serviços Profissionais'],
    ['4.2.02.011', 'Assinaturas, Softwares e Serviços em Nuvem'],
    ['4.2.02.012', 'Manutenção e Reparos de Instalações'],
    ['4.2.02.013', 'Manutenção de Máquinas, Equipamentos e Informática'],
    ['4.2.02.014', 'Manutenção e Combustível de Veículos'],
    ['4.2.02.015', 'Seguros Diversos'],
    ['4.2.02.016', 'Correios, Cartório e Autenticações'],
    ['4.2.02.017', 'Viagens, Hospedagens e Passagens'],
    ['4.2.02.018', 'Lanches, Refeições e Recepções'],
    ['4.2.02.019', 'Segurança, Vigilância e Monitoramento'],
    ['4.2.02.020', 'Associações, Sindicatos e Anuidades'],
    ['4.2.02.021', 'Depreciação'],
    ['4.2.02.022', 'Amortização'],
    ['4.2.02.023', 'Despesas com Copa, Água Mineral e Gás'],
    ['4.2.02.024', 'Despesas Administrativas Diversas'],
    ['4.2.03', 'Despesas Comerciais e com Vendas'],
    ['4.2.03.001', 'Comissões sobre Vendas e Serviços'],
    ['4.2.03.002', 'Propaganda e Publicidade'],
    ['4.2.03.003', 'Marketing Digital e Anúncios Online'],
    ['4.2.03.004', 'Brindes, Amostras e Promoções'],
    ['4.2.03.005', 'Fretes e Entregas sobre Vendas'],
    ['4.2.03.006', 'Embalagens e Materiais de Expedição'],
    ['4.2.03.007', 'Taxas de Cartão de Crédito e Débito'],
    ['4.2.03.008', 'Taxas de Marketplace e Plataformas de Venda'],
    ['4.2.03.009', 'Feiras, Eventos e Representações'],
    ['4.2.03.010', 'Perdas com Clientes (PECLD)'],
    ['4.2.03.011', 'Garantias e Assistência Pós-venda'],
    ['4.2.03.012', 'Despesas Comerciais Diversas'],
    ['4.2.04', 'Despesas Tributárias'],
    ['4.2.04.001', 'IPVA e Licenciamento de Veículos'],
    ['4.2.04.002', 'Taxas Municipais, Estaduais e Federais'],
    ['4.2.04.003', 'Alvarás e Licenças de Funcionamento'],
    ['4.2.04.004', 'Multas e Juros Fiscais'],
    ['4.2.04.005', 'IOF sobre Operações'],
    ['4.2.04.006', 'Outros Impostos e Contribuições'],
    ['4.2.05', 'Despesas Financeiras'],
    ['4.2.05.001', 'Juros sobre Empréstimos e Financiamentos'],
    ['4.2.05.002', 'Juros e Multas por Atraso de Pagamento'],
    ['4.2.05.003', 'Tarifas e Despesas Bancárias'],
    ['4.2.05.004', 'Descontos Concedidos (Financeiros)'],
    ['4.2.05.005', 'Deságio em Antecipação de Recebíveis'],
    ['4.2.05.006', 'Variação Cambial Passiva'],
    ['4.2.05.007', 'Outras Despesas Financeiras'],

    ['4.3', 'OUTRAS DESPESAS'],
    ['4.3.01', 'Outras Despesas Não Operacionais'],
    ['4.3.01.001', 'Perda na Venda ou Baixa de Imobilizado'],
    ['4.3.01.002', 'Doações e Contribuições'],
    ['4.3.01.003', 'Provisões para Contingências'],
    ['4.3.01.004', 'Sinistros e Perdas Extraordinárias'],
    ['4.3.01.005', 'Despesas Eventuais'],

    ['4.4', 'IMPOSTOS SOBRE O LUCRO'],
    ['4.4.01', 'Provisão para IRPJ e CSLL'],
    ['4.4.01.001', 'Provisão para Imposto de Renda (IRPJ)'],
    ['4.4.01.002', 'Provisão para Contribuição Social (CSLL)'],
];

export const FULL_CHART = ROWS.map(([code, name, role]) => ({ code, name, type: TYPE_BY_GROUP[code[0]], ...(role ? { role } : {}) }));

// Grupo da DRE ao qual cada conta de resultado pertence (por prefixo de código)
const DRE_RULES = [
    ['3.1', 'receitaBruta'],
    ['3.2', 'deducoes'],
    ['3.3', 'resultadoFinanceiro'],
    ['3.4', 'outrasReceitasDespesas'],
    ['4.1', 'custos'],
    ['4.2.05', 'resultadoFinanceiro'],
    ['4.2', 'despesasOperacionais'],
    ['4.3', 'outrasReceitasDespesas'],
    ['4.4', 'impostosResultado'],
];

const hasChildIn = (code, accounts) => accounts.some(a => a.code.startsWith(code + '.'));

export const dreGroupFor = (code) => {
    const rule = DRE_RULES.find(([prefix]) => code === prefix || code.startsWith(prefix + '.'));
    return rule ? rule[1] : null;
};

// Monta o dreConfig (lista de contas analíticas por grupo) para um plano de contas.
export const buildDreConfig = (accounts, groupIds, groupFor = dreGroupFor) => {
    const config = {};
    for (const id of groupIds) config[id] = [];
    for (const acc of accounts) {
        if (acc.type !== 'Receita' && acc.type !== 'Despesa') continue;
        if (hasChildIn(acc.code, accounts)) continue;
        const group = groupFor(acc.code);
        if (group && config[group]) config[group].push(acc.code);
    }
    return config;
};

// Regras por conta, como no AASI:
//   subType = tipo de subconta exigida no lançamento (FUNC, FORN, CLIE...)
//   alloc   = conta de alocação (pendência): débitos e créditos são casados na tela Alocação
// No plano padrão só as contas de pendência são marcadas (sem exigir subconta, para não travar
// atividades antigas); no religioso as regras vêm do AASI (chartReligiosoRegras.js).
const PADRAO_ALLOC = [
    '1.1.02.001', '1.1.02.002', '1.1.02.006', '1.1.05.001', '1.1.05.002', '1.1.05.003', '1.1.05.004', '1.1.05.005',
    '1.1.07.001', '2.1.01.001', '2.1.01.002', '2.1.01.003', '2.1.01.004', '2.1.01.005', '2.1.03.001',
    '2.1.06.001', '2.1.06.002', '2.1.07.001',
];
const PADRAO_RULES = Object.fromEntries(PADRAO_ALLOC.map(c => [c, { alloc: 1 }]));

const withRules = (accounts, rules) => accounts.map(a => {
    const r = rules[a.code];
    return r ? { ...a, ...(r.sub ? { subType: r.sub } : {}), ...(r.alloc ? { alloc: true } : {}) } : a;
});

// Planos disponíveis ao criar uma atividade; a atividade guarda o id em `state.chartId`
// Classes de imobilizado (cadastro de bens / depreciação, como o módulo de imobilizado do AASI):
//   code = conta do bem; rate = taxa anual (%); accum = depreciação acumulada; expense = despesa de depreciação;
//   acq = contrapartida da aquisição; sale = baixa por alienação; loss = baixa por sinistro/obsolescência
// Mesmos tipos de bem e taxas do AASI (FLOAT_0 da conta no plano 1942); "Ferramentas" só existe no padrão.
const PADRAO_ASSET_CLASSES = [
    { code: '1.2.03.001', rate: 0, accum: '', expense: '' },                        // Terrenos
    { code: '1.2.03.002', rate: 4, accum: '1.2.03.011', expense: '4.2.02.021' },    // Edifícios
    { code: '1.2.03.020', rate: 4, accum: '1.2.03.021', expense: '4.2.02.021' },    // Benfeitorias
    { code: '1.2.03.003', rate: 5, accum: '1.2.03.012', expense: '4.2.02.021' },    // Instalações
    { code: '1.2.03.006', rate: 10, accum: '1.2.03.015', expense: '4.2.02.021' },   // Móveis e Utensílios
    { code: '1.2.03.004', rate: 10, accum: '1.2.03.013', expense: '4.2.02.021' },   // Máquinas e Equipamentos
    { code: '1.2.03.005', rate: 10, accum: '1.2.03.014', expense: '4.2.02.021' },   // Ferramentas
    { code: '1.2.03.007', rate: 25, accum: '1.2.03.016', expense: '4.2.02.021' },   // Informática/Eletrônicos
    { code: '1.2.03.008', rate: 25, accum: '1.2.03.017', expense: '4.2.02.021' },   // Veículos
    { code: '1.2.03.022', rate: 20, accum: '1.2.03.023', expense: '4.2.02.021' },   // Lanchas
    { code: '1.2.03.024', rate: 0, accum: '1.2.03.025', expense: '4.2.02.021' },    // Aeronaves (0% no AASI)
    { code: '1.2.03.026', rate: 20, accum: '1.2.03.027', expense: '4.2.02.021' },   // Semoventes
    { code: '1.2.03.028', rate: 10, accum: '1.2.03.029', expense: '4.2.02.021' },   // Biblioteca e Videoteca
    { code: '1.2.03.009', rate: 4, accum: '1.2.03.018', expense: '4.2.02.022' },    // Benfeitorias em Imóveis de Terceiros
    { code: '1.2.04.006', rate: 0, accum: '1.2.04.005', expense: '4.2.02.022' },    // Direito de Uso e Concessões
    { code: '1.2.04.001', rate: 33.33, accum: '1.2.04.005', expense: '4.2.02.022' }, // Software
    { code: '1.2.04.002', rate: 0, accum: '1.2.04.005', expense: '4.2.02.022' },    // Marcas e Patentes
    { code: '1.2.04.004', rate: 0, accum: '1.2.04.005', expense: '4.2.02.022' },    // Fundo de Comércio
    { code: '1.2.04.003', rate: 0, accum: '1.2.04.005', expense: '4.2.02.022' },    // Desenvolvimento (Pesquisa e Desenv. no AASI, 0%)
    { code: '1.2.04.007', rate: 0, accum: '1.2.04.005', expense: '4.2.02.022' },    // Conteúdo Digital para EAD
].map(c => ({ ...c, acq: '1.2.03.019', sale: '4.3.01.001', loss: '4.3.01.001' }));

// Conta transitória da compra de imobilizado (D na compra, C ao imobilizar o bem), como a 1231099 do AASI.
// Contas incluídas no plano depois de haver atividades: entram nas antigas ao abrir (normalizeState)
export const ADDED_ACCOUNTS = {
    padrao: ['1.2.03.019', '1.2.03.020', '1.2.03.021', '1.2.03.022', '1.2.03.023', '1.2.03.024', '1.2.03.025',
        '1.2.03.026', '1.2.03.027', '1.2.03.028', '1.2.03.029', '1.2.04.006', '1.2.04.007'],
    religioso: ['1.2.3.1.099'],
};

export const CHARTS = {
    padrao: { id: 'padrao', label: 'Plano padrão (comércio + serviços)', accounts: withRules(FULL_CHART, PADRAO_RULES), dreGroupFor, assetClasses: PADRAO_ASSET_CLASSES },
    religioso: { id: 'religioso', label: 'Plano de Contas Religioso', accounts: withRules(RELIGIOUS_CHART, RELIGIOUS_RULES), dreGroupFor: religiousDreGroupFor, assetClasses: RELIGIOUS_ASSET_CLASSES },
};
export const getChart = (id) => CHARTS[id] || CHARTS.padrao;

// Verificação de integridade (usada nos testes e no import): retorna lista de problemas.
export const validateChart = (accounts) => {
    const problems = [];
    const byCode = new Map();
    for (const a of accounts) {
        if (!/^\d+(\.\d+)*$/.test(a.code)) problems.push(`Código inválido: ${a.code}`);
        if (byCode.has(a.code)) problems.push(`Código duplicado: ${a.code}`);
        byCode.set(a.code, a);
        if (!a.name?.trim()) problems.push(`Conta sem nome: ${a.code}`);
    }
    for (const a of accounts) {
        if (!a.code.includes('.')) continue;
        const parentCode = a.code.slice(0, a.code.lastIndexOf('.'));
        const parent = byCode.get(parentCode);
        if (!parent) problems.push(`Conta ${a.code} sem pai (${parentCode})`);
        else if (parent.type !== a.type) problems.push(`Tipo de ${a.code} (${a.type}) difere do pai ${parentCode} (${parent.type})`);
    }
    return problems;
};
