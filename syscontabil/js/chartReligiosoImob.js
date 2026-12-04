// Classes de imobilizado do Plano de Contas Religioso, extraídas do AASI.
// Não editar à mão: regerar por Projetos\Plano de Contas Religioso\extrair_imobilizado_aasi.py.
//   code = conta do bem; rate = taxa anual (%); accum = depreciação acumulada; expense = despesa
//   acq = contrapartida da aquisição; sale = baixa por alienação; loss = baixa por sinistro/obsolescência
export const RELIGIOUS_ASSET_CLASSES = [
    {"code": "1.2.3.2.001", "rate": 0.0, "accum": "", "expense": "", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.3.005", "rate": 4.0, "accum": "1.2.3.31.05", "expense": "4.1.2.3.005", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.3.010", "rate": 4.0, "accum": "1.2.3.31.10", "expense": "4.1.2.3.005", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.4.005", "rate": 5.0, "accum": "1.2.3.41.05", "expense": "4.1.2.3.010", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.5.005", "rate": 10.0, "accum": "1.2.3.51.05", "expense": "4.1.2.3.015", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.55.05", "rate": 10.0, "accum": "1.2.3.56.05", "expense": "4.1.2.3.020", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.55.10", "rate": 25.0, "accum": "1.2.3.56.10", "expense": "4.1.2.3.020", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.6.005", "rate": 25.0, "accum": "1.2.3.61.05", "expense": "4.1.2.3.025", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.9.005", "rate": 20.0, "accum": "1.2.3.91.05", "expense": "4.1.2.3.035", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.9.010", "rate": 10.0, "accum": "1.2.3.91.10", "expense": "4.1.2.3.035", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.3.9.015", "rate": 4.0, "accum": "1.2.3.91.15", "expense": "4.1.2.3.005", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.4.1.005", "rate": 0.0, "accum": "1.2.4.11.05", "expense": "4.1.2.3.030", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.4.1.010", "rate": 33.33, "accum": "1.2.4.11.10", "expense": "4.1.2.3.030", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
    {"code": "1.2.4.1.015", "rate": 0.0, "accum": "1.2.4.11.15", "expense": "4.1.2.3.030", "acq": "1.2.3.1.099", "sale": "3.1.8.9.002", "loss": "3.1.8.9.016"},
];
