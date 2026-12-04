import type { Criticality, Priority, ResponseStatus } from "./constants";

export interface Template {
  id: string; hospital_id: string | null; code: string; name: string; description: string | null; version: number;
  status: "draft" | "published" | "retired"; source: string | null; published_at: string | null; created_at: string;
  based_on_template_id: string | null;
}
export interface TemplateSector {
  id: string; template_id: string; code: string; name: string; macrogroup: string | null;
  environmental_class: string | null; tags: string[]; order_index: number;
}
export interface Cycle {
  id: string; hospital_id: string; template_id: string; code: string; name: string; objective: string | null;
  description: string | null; status: string; starts_on: string | null; ends_on: string | null; shifts: string[];
  sampling: Record<string, unknown>; schedule: { sector_code?: string; date?: string; note?: string }[];
  settings: Record<string, unknown>; previous_cycle_id: string | null; created_at: string; activated_at: string | null;
  closed_at: string | null;
}
export interface CycleSector {
  id: string; hospital_id: string; cycle_id: string; code: string; name: string; macrogroup: string | null;
  environmental_class: string | null; status: string; is_pilot: boolean; sector_id: string | null;
  scheduled_on: string | null; p0_ack_at: string | null; tags?: string[]; reference_code?: string | null;
}
export interface CycleEnvironment {
  id: string; cycle_sector_id: string; name: string; environment_type: string; notes?: string | null; domain_codes?: string[];
}
/** Foto do setor (com ou sem sala) ou de antes/depois de uma ação. */
export interface DiagnosisPhoto {
  id: string; hospital_id: string; cycle_id: string; cycle_sector_id: string | null; cycle_environment_id: string | null;
  action_id: string | null; phase: "setor" | "antes" | "depois"; storage_path: string; file_name: string | null;
  mime_type: string; size_bytes: number; caption: string | null; taken_on: string | null; contains_personal_data: boolean;
  privacy_status: "ok" | "pending_review" | "blocked"; uploaded_by: string | null; created_at: string;
}
export interface AiNorma {
  norma: string; tema?: string; situacao: "atende" | "atende_parcialmente" | "nao_atende" | "sem_dados";
  comentario?: string; requisitos?: string[];
}
export interface AiAcao5w2h {
  what: string; why: string; where: string; who: string; when_days: number; how: string; how_much?: string;
  priority: "P0" | "P1" | "P2" | "P3"; requisitos?: string[]; norma?: string;
}
export interface AiResultado {
  resumo: string; enquadramento: "adequado" | "parcialmente_adequado" | "inadequado" | "dados_insuficientes";
  normas: AiNorma[]; lacunas_criticas: { requisito?: string; descricao: string; norma?: string }[];
  pontos_fortes: string[]; recomendacoes: string[]; acoes_5w2h: AiAcao5w2h[]; limitacoes: string; fotos_analisadas?: number;
}
export interface AiAnalysis {
  id: string; cycle_id: string; cycle_sector_id: string; model: string; answered_items: number; total_items: number;
  result: AiResultado; created_by: string | null; created_at: string;
}
export interface CycleMember {
  id: string; cycle_id: string; user_id: string; role: string; cycle_sector_id: string | null;
}
export interface CycleRequirement {
  id: string; cycle_id: string; code: string; domain_code: string; domain_name: string; domain_order: number;
  subdomain: string | null; question: string; how_to_verify: string | null; expected_evidence: string | null;
  method: string | null; reference: string | null; criticality: Criticality; weight: number;
  evidence_required: boolean; order_index: number;
}
export interface Response {
  id: string; hospital_id: string; cycle_id: string; cycle_sector_id: string; cycle_environment_id: string | null;
  cycle_requirement_id: string; status: ResponseStatus | null; finding: string | null; na_justification: string | null;
  impact: number | null; probability: number | null; urgency: number | null; npr: number | null;
  priority: Priority | null; immediate_risk: boolean; immediate_risk_justification: string | null;
  immediate_action: string | null; shift: string | null; state: "draft" | "submitted" | "approved" | "returned";
  answered_by: string | null; answered_at: string | null; review_comment: string | null; version: number;
  updated_at: string;
}
export interface Evidence {
  id: string; response_id: string; cycle_sector_id: string; kind: "photo" | "file" | "link" | "note";
  storage_path: string | null; file_name: string | null; mime_type: string | null; size_bytes: number | null;
  sha256: string | null; url: string | null; description: string | null; contains_personal_data: boolean;
  privacy_status: "ok" | "pending_review" | "blocked"; uploaded_by: string | null; created_at: string;
  deleted_at: string | null;
}
export interface Risk {
  id: string; hospital_id: string; cycle_id: string; cycle_sector_id: string | null; response_id: string | null;
  title: string; description: string | null; impact: number; probability: number; urgency: number; npr: number;
  priority: Priority; immediate_risk: boolean; immediate_risk_justification: string | null;
  immediate_barrier: string | null; owner_user_id: string | null; owner_name: string | null; due_date: string | null;
  status: "open" | "mitigating" | "controlled" | "closed"; residual_impact: number | null;
  residual_probability: number | null; residual_urgency: number | null; residual_npr: number | null;
  created_at: string;
}
export interface ActionPlan {
  id: string; hospital_id: string; cycle_id: string; cycle_sector_id: string | null; risk_id: string | null;
  response_id: string | null; problem_cause: string | null; what: string; why: string | null; where_text: string | null;
  who_user_id: string | null; who_name: string | null; due_date: string | null; how: string | null;
  estimated_cost: number | null; indicator: string | null; target: string | null; priority: Priority;
  status: string; progress: number; completion_evidence: string | null; effectiveness_check: string | null;
  effectiveness_result: "effective" | "partially_effective" | "not_effective" | null; verified_at: string | null;
  residual_risk: string | null; created_at: string;
}
export interface Alert {
  id: string; cycle_id: string; cycle_sector_id: string | null; response_id: string | null; risk_id: string | null;
  evidence_id: string | null; kind: "p0" | "p1" | "action_overdue" | "privacy"; message: string;
  acknowledged_at: string | null; created_at: string;
}

/** Bloco de contagem devolvido por diagnosis_metrics (por setor, domínio ou célula). */
export interface MetricBlock {
  total: number; answered: number; c: number; pc: number; nc: number; na: number; no: number;
  pts: number; max_pts: number; with_ev: number; p0: number; p1: number;
}
export interface MetricSector extends MetricBlock {
  id: string; code: string; name: string; status: string; is_pilot: boolean; macrogroup: string | null;
  submitted: number; approved: number; returned: number;
}
export interface MetricDomain extends MetricBlock { code: string; name: string; order: number }
export interface MetricCell {
  sector_id: string; domain_code: string; total: number; answered: number; nc: number; pc: number;
  pts: number; max_pts: number; p0: number; p1: number;
}
export interface Metrics {
  cycle: { id: string; code: string; name: string; status: string; starts_on: string | null; ends_on: string | null; previous_cycle_id: string | null };
  sectors: MetricSector[];
  domains: MetricDomain[];
  matrix: MetricCell[];
  pareto: { code: string; question: string; domain_name: string; nc: number; pc: number }[];
  risks: { total: number; open: number; open_p0: number; open_p1: number; open_p2: number; open_p3: number; overdue: number; without_owner: number };
  actions: { total: number; not_started: number; in_progress: number; blocked: number; done: number; validated: number;
             cancelled: number; overdue: number; effective: number; verified: number };
  evidence_pending_privacy: number;
  open_alerts: number;
  last_activity: string | null;
  generated_at: string;
}
