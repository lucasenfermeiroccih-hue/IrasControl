/** Identidade e vocabulário do módulo Diagnóstico Situacional. */
export const MODULE_SLUG = "diagnostico-situacional";
export const MODULE_KEY = "situational_diagnosis";
export const BASE_ROUTE = "/diagnostico-situacional";
export const EVIDENCE_BUCKET = "diagnosis-evidence";

export const DIAGNOSIS_PERMISSIONS = [
  "diagnosis.view",
  "diagnosis.install",
  "diagnosis.templates.view",
  "diagnosis.templates.manage",
  "diagnosis.cycles.create",
  "diagnosis.cycles.manage",
  "diagnosis.collect",
  "diagnosis.evidence.upload",
  "diagnosis.review",
  "diagnosis.sector.validate",
  "diagnosis.risks.manage",
  "diagnosis.actions.manage",
  "diagnosis.reports.view",
  "diagnosis.reports.export",
  "diagnosis.cycles.close",
] as const;
export type DiagnosisPermission = (typeof DIAGNOSIS_PERMISSIONS)[number];

export const RESPONSE_STATUSES = ["C", "PC", "NC", "NA", "NO"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

export const STATUS_INFO: Record<ResponseStatus, { label: string; curto: string; descricao: string; cor: string }> = {
  C: { label: "Conforme", curto: "C", descricao: "Conforme com evidência válida", cor: "emerald" },
  PC: { label: "Parcialmente conforme", curto: "PC", descricao: "Atende em parte", cor: "amber" },
  NC: { label: "Não conforme", curto: "NC", descricao: "Não atende", cor: "rose" },
  NA: { label: "Não aplicável", curto: "NA", descricao: "Não se aplica, com justificativa", cor: "slate" },
  NO: { label: "Não observado", curto: "NO", descricao: "Não observado ou sem evidência (lacuna)", cor: "violet" },
};

export type Criticality = "critica" | "alta" | "media" | "baixa";
export const CRITICALITY_LABEL: Record<Criticality, string> = {
  critica: "Crítica", alta: "Alta", media: "Média", baixa: "Baixa",
};
export const WEIGHTS: Record<Criticality, number> = { critica: 3, alta: 2, media: 1, baixa: 1 };

export type Priority = "P0" | "P1" | "P2" | "P3";
export const PRIORITY_INFO: Record<Priority, { label: string; descricao: string; classe: string }> = {
  P0: { label: "P0", descricao: "Risco imediato, ilegalidade grave ou NPR ≥ 80", classe: "bg-rose-600 text-white" },
  P1: { label: "P1", descricao: "NPR 45–79", classe: "bg-orange-500 text-white" },
  P2: { label: "P2", descricao: "NPR 20–44", classe: "bg-amber-400 text-amber-950" },
  P3: { label: "P3", descricao: "NPR < 20", classe: "bg-slate-300 text-slate-900" },
};

export const CYCLE_STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho", planned: "Planejado", in_progress: "Em coleta", technical_review: "Revisão técnica",
  sector_validation: "Validação com setores", action_planning: "Planos de ação", closed: "Encerrado", archived: "Arquivado",
};
export const CYCLE_FLOW = ["draft", "planned", "in_progress", "technical_review", "sector_validation", "action_planning", "closed"] as const;

export const SECTOR_STATUS_LABEL: Record<string, string> = {
  not_started: "Não iniciado", collecting: "Em coleta", evidence_pending: "Evidência pendente",
  review_pending: "Aguardando revisão", returned: "Devolvido", manager_validation: "Aguardando gestor",
  validated: "Validado", closed: "Fechado",
};
export const RESPONSE_STATE_LABEL: Record<string, string> = {
  draft: "Rascunho", submitted: "Enviado", approved: "Aprovado", returned: "Devolvido",
};
export const ACTION_STATUS_LABEL: Record<string, string> = {
  not_started: "Não iniciada", in_progress: "Em andamento", blocked: "Bloqueada", done: "Concluída",
  cancelled: "Cancelada", validated: "Eficácia verificada",
};
export const RISK_STATUS_LABEL: Record<string, string> = {
  open: "Aberto", mitigating: "Em mitigação", controlled: "Controlado", closed: "Fechado",
};

export const CYCLE_ROLES = ["coordinator", "evaluator", "reviewer", "manager", "reader"] as const;
export type CycleRole = (typeof CYCLE_ROLES)[number];
export const ROLE_LABEL: Record<CycleRole | "admin", string> = {
  admin: "Administrador do hospital", coordinator: "Coordenador do diagnóstico", evaluator: "Avaliador",
  reviewer: "Revisor técnico", manager: "Gestor do setor", reader: "Leitor/Direção",
};

export const ENVIRONMENT_TYPES: Record<string, string> = {
  leito: "Leito", enfermaria: "Enfermaria", posto: "Posto de enfermagem", expurgo: "Expurgo", dml: "DML",
  isolamento: "Isolamento", deposito: "Depósito", banheiro: "Banheiro", sala_procedimento: "Sala de procedimento",
  sala_tecnica: "Sala técnica", consultorio: "Consultório", sala_espera: "Sala de espera", copa: "Copa",
  rouparia: "Rouparia", vestiario: "Vestiário", corredor: "Corredor", area_externa: "Área externa",
  administrativo: "Sala administrativa", outro: "Outro",
};
/** Domínios avaliados por padrão em cada sala (estrutura física, controle de infecção, limpeza, resíduos). */
export const ROOM_DEFAULT_DOMAINS = ["D03", "D07", "D11", "D12"];
/** Situações do ciclo em que setores e salas ainda podem ser ajustados. */
export const CYCLE_ADJUSTABLE = ["draft", "planned", "in_progress"];
/** Situações do setor em que a estrutura (classificação e salas) ainda muda. */
export const SECTOR_ADJUSTABLE = ["not_started", "collecting", "evidence_pending", "returned"];
export const SHIFTS: Record<string, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite", fim_de_semana: "Fim de semana" };

/** Tipos aceitos como evidência (mesma lista do bucket e da função do servidor). */
export const EVIDENCE_MIME = [
  "image/jpeg", "image/png", "image/webp", "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/plain",
] as const;
export const EVIDENCE_EXT = /\.(jpe?g|png|webp|pdf|docx|xlsx|txt)$/i;
