-- =====================================================================
-- Diagnóstico Situacional (module_slug diagnostico-situacional,
-- module_key situational_diagnosis) — 1/3: schema, permissões, gatilhos e RLS.
--
-- Módulo próprio, multi-hospital e versionado:
--   hospital → setor do ciclo → ambiente → requisito congelado → resposta →
--   evidência → risco → ação → verificação de eficácia → reavaliação.
-- Tudo é aditivo e prefixado com diagnosis_. Nenhuma tabela existente é
-- alterada. Gravações críticas (resposta, revisão, validação, status do ciclo,
-- geração de itens, importação de modelo) passam pelas funções da migração 2/3.
-- Mapa de integração: docs/diagnostico-situacional/MAPA-INTEGRACAO-ARQUITETURA.md
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------

-- Instalação do módulo por hospital (feature flag e configurações)
CREATE TABLE public.diagnosis_module_installations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL UNIQUE REFERENCES public.hospitals(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  -- members_can_view: membros do hospital veem painéis e relatórios
  -- evidence_max_mb: limite de tamanho por evidência
  -- maturity: limiares do nível de maturidade (ver calculations/maturity.ts)
  settings jsonb NOT NULL DEFAULT '{"members_can_view": true, "evidence_max_mb": 10}'::jsonb,
  installed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  installed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Modelos (hospital_id nulo = modelo global do IRAS Control)
CREATE TABLE public.diagnosis_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{2,40}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 200),
  description text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  source text,
  based_on_template_id uuid REFERENCES public.diagnosis_templates(id) ON DELETE SET NULL,
  published_at timestamptz,
  published_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diagnosis_templates_versao_unica UNIQUE NULLS NOT DISTINCT (hospital_id, code, version)
);

CREATE TABLE public.diagnosis_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.diagnosis_templates(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  UNIQUE (template_id, code)
);

-- Setores sugeridos pelo modelo (ex.: os 50 setores iniciais do HGNI)
CREATE TABLE public.diagnosis_template_sectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.diagnosis_templates(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  macrogroup text,
  environmental_class text,
  tags text[] NOT NULL DEFAULT '{}',
  source_note text,
  order_index integer NOT NULL DEFAULT 0,
  UNIQUE (template_id, code)
);

-- Grupos de aplicabilidade (regra reutilizável por vários requisitos)
--   rule: {"all": bool, "sector_codes": [], "macrogroups": [], "environmental_classes": [],
--          "tags": [], "services": [], "environment_types": [], "shifts": [], "criticalities": []}
--   Cada chave presente é uma condição (E); dentro da chave basta um valor (OU).
CREATE TABLE public.diagnosis_applicability_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.diagnosis_templates(id) ON DELETE CASCADE,
  code text NOT NULL,
  description text,
  rule jsonb NOT NULL DEFAULT '{"all": true}'::jsonb CHECK (jsonb_typeof(rule) = 'object'),
  UNIQUE (template_id, code)
);

CREATE TABLE public.diagnosis_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.diagnosis_templates(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES public.diagnosis_domains(id) ON DELETE CASCADE,
  code text NOT NULL,
  subdomain text,
  question text NOT NULL,
  how_to_verify text,
  expected_evidence text,
  method text,
  reference text,
  criticality text NOT NULL CHECK (criticality IN ('critica', 'alta', 'media', 'baixa')),
  weight smallint NOT NULL CHECK (weight BETWEEN 1 AND 3),
  evidence_required boolean NOT NULL DEFAULT false,
  applicability_code text,
  -- regra própria (substitui a do grupo quando presente)
  rule jsonb CHECK (rule IS NULL OR jsonb_typeof(rule) = 'object'),
  -- camada: núcleo institucional, setor, ambiente, turno/processo, condicional por serviço
  layer text NOT NULL DEFAULT 'sector' CHECK (layer IN ('core', 'sector', 'environment', 'process', 'conditional')),
  is_active boolean NOT NULL DEFAULT true,
  order_index integer NOT NULL DEFAULT 0,
  UNIQUE (template_id, code)
);

-- Ciclo de diagnóstico (aponta para uma versão congelada do modelo)
CREATE TABLE public.diagnosis_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES public.diagnosis_templates(id) ON DELETE RESTRICT,
  code text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 40),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 200),
  objective text,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'planned', 'in_progress', 'technical_review', 'sector_validation', 'action_planning', 'closed', 'archived')),
  starts_on date,
  ends_on date CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on),
  shifts text[] NOT NULL DEFAULT '{}',
  sampling jsonb NOT NULL DEFAULT '{}'::jsonb,
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  previous_cycle_id uuid REFERENCES public.diagnosis_cycles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  activated_at timestamptz,
  closed_at timestamptz,
  closed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, code)
);

CREATE TABLE public.diagnosis_cycle_sectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (char_length(code) BETWEEN 1 AND 40),
  name text NOT NULL,
  macrogroup text,
  environmental_class text,
  tags text[] NOT NULL DEFAULT '{}',
  services text[] NOT NULL DEFAULT '{}',
  -- vínculo opcional com o cadastro de setores do hospital
  sector_id uuid REFERENCES public.sectors(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN (
    'not_started', 'collecting', 'evidence_pending', 'review_pending', 'returned', 'manager_validation', 'validated', 'closed')),
  scheduled_on date,
  is_pilot boolean NOT NULL DEFAULT false,
  p0_ack_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  p0_ack_at timestamptz,
  p0_ack_note text,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, code)
);

CREATE TABLE public.diagnosis_cycle_environments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid NOT NULL REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  environment_type text NOT NULL CHECK (environment_type IN (
    'leito', 'posto', 'expurgo', 'dml', 'isolamento', 'deposito', 'banheiro', 'sala_procedimento', 'sala_tecnica', 'outro')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_sector_id, name)
);

-- Equipe do ciclo: papel e, opcionalmente, o setor atribuído
CREATE TABLE public.diagnosis_cycle_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('coordinator', 'evaluator', 'reviewer', 'manager', 'reader')),
  cycle_sector_id uuid REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diagnosis_cycle_members_unico UNIQUE NULLS NOT DISTINCT (cycle_id, user_id, role, cycle_sector_id),
  -- o gestor do setor sempre tem setor
  CONSTRAINT diagnosis_gestor_com_setor CHECK (role <> 'manager' OR cycle_sector_id IS NOT NULL)
);

-- Requisitos congelados do ciclo (snapshot do modelo no início do ciclo)
CREATE TABLE public.diagnosis_cycle_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  requirement_id uuid REFERENCES public.diagnosis_requirements(id) ON DELETE SET NULL,
  code text NOT NULL,
  domain_code text NOT NULL,
  domain_name text NOT NULL,
  domain_order integer NOT NULL DEFAULT 0,
  subdomain text,
  question text NOT NULL,
  how_to_verify text,
  expected_evidence text,
  method text,
  reference text,
  criticality text NOT NULL CHECK (criticality IN ('critica', 'alta', 'media', 'baixa')),
  weight smallint NOT NULL CHECK (weight BETWEEN 1 AND 3),
  evidence_required boolean NOT NULL DEFAULT false,
  applicability_code text,
  rule jsonb NOT NULL DEFAULT '{"all": true}'::jsonb,
  layer text NOT NULL DEFAULT 'sector',
  order_index integer NOT NULL DEFAULT 0,
  UNIQUE (cycle_id, code)
);

-- Respostas: uma por setor/ambiente × requisito congelado (chave única = idempotência)
CREATE TABLE public.diagnosis_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid NOT NULL REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  cycle_environment_id uuid REFERENCES public.diagnosis_cycle_environments(id) ON DELETE CASCADE,
  cycle_requirement_id uuid NOT NULL REFERENCES public.diagnosis_cycle_requirements(id) ON DELETE CASCADE,
  status text CHECK (status IN ('C', 'PC', 'NC', 'NA', 'NO')),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'submitted', 'approved', 'returned')),
  finding text CHECK (char_length(finding) <= 4000),
  na_justification text CHECK (char_length(na_justification) <= 2000),
  impact smallint CHECK (impact BETWEEN 1 AND 5),
  probability smallint CHECK (probability BETWEEN 1 AND 5),
  urgency smallint CHECK (urgency BETWEEN 1 AND 5),
  npr smallint GENERATED ALWAYS AS (impact * probability * urgency) STORED,
  priority text CHECK (priority IN ('P0', 'P1', 'P2', 'P3')),
  immediate_risk boolean NOT NULL DEFAULT false,
  immediate_risk_justification text,
  immediate_action text CHECK (char_length(immediate_action) <= 2000),
  shift text,
  answered_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at timestamptz,
  submitted_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_comment text,
  version integer NOT NULL DEFAULT 1,
  last_mutation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diagnosis_responses_item_unico UNIQUE NULLS NOT DISTINCT (cycle_requirement_id, cycle_sector_id, cycle_environment_id)
);

CREATE TABLE public.diagnosis_evidences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid NOT NULL REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  response_id uuid NOT NULL REFERENCES public.diagnosis_responses(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('photo', 'file', 'link', 'note')),
  storage_path text UNIQUE,
  file_name text,
  mime_type text,
  size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes > 0),
  sha256 text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  url text CHECK (url IS NULL OR url ~* '^https://'),
  description text CHECK (char_length(description) <= 1000),
  contains_personal_data boolean NOT NULL DEFAULT false,
  -- ok: pode ser exibida; pending_review: marcada com dado pessoal, só autor/revisor veem
  privacy_status text NOT NULL DEFAULT 'ok' CHECK (privacy_status IN ('ok', 'pending_review', 'blocked')),
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT diagnosis_evidencia_arquivo CHECK (
    (kind IN ('photo', 'file') AND storage_path IS NOT NULL AND sha256 IS NOT NULL AND mime_type IS NOT NULL)
    OR (kind = 'link' AND url IS NOT NULL)
    OR (kind = 'note' AND description IS NOT NULL))
);

-- Revisões técnicas (somente inclusão)
CREATE TABLE public.diagnosis_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  response_id uuid NOT NULL REFERENCES public.diagnosis_responses(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'returned', 'reclassified')),
  comment text,
  previous_status text,
  new_status text,
  justification text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Validação factual do gestor (somente inclusão)
CREATE TABLE public.diagnosis_validations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid NOT NULL REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('accepted', 'contested', 'pending')),
  statement text,
  strengths text,
  counter_evidence text,
  p0_acknowledged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.diagnosis_risks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  response_id uuid REFERENCES public.diagnosis_responses(id) ON DELETE SET NULL,
  cycle_requirement_id uuid REFERENCES public.diagnosis_cycle_requirements(id) ON DELETE SET NULL,
  evidence_id uuid REFERENCES public.diagnosis_evidences(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 300),
  description text,
  impact smallint NOT NULL CHECK (impact BETWEEN 1 AND 5),
  probability smallint NOT NULL CHECK (probability BETWEEN 1 AND 5),
  urgency smallint NOT NULL CHECK (urgency BETWEEN 1 AND 5),
  npr smallint GENERATED ALWAYS AS (impact * probability * urgency) STORED,
  priority text NOT NULL DEFAULT 'P3' CHECK (priority IN ('P0', 'P1', 'P2', 'P3')),
  immediate_risk boolean NOT NULL DEFAULT false,
  immediate_risk_justification text,
  immediate_barrier text,
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_name text,
  due_date date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'mitigating', 'controlled', 'closed')),
  residual_impact smallint CHECK (residual_impact BETWEEN 1 AND 5),
  residual_probability smallint CHECK (residual_probability BETWEEN 1 AND 5),
  residual_urgency smallint CHECK (residual_urgency BETWEEN 1 AND 5),
  residual_npr smallint GENERATED ALWAYS AS (residual_impact * residual_probability * residual_urgency) STORED,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CONSTRAINT diagnosis_p0_com_barreira CHECK (priority <> 'P0' OR char_length(coalesce(immediate_barrier, '')) >= 3),
  CONSTRAINT diagnosis_override_justificado CHECK (NOT immediate_risk OR char_length(coalesce(immediate_risk_justification, '')) >= 5)
);

CREATE TABLE public.diagnosis_action_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  risk_id uuid REFERENCES public.diagnosis_risks(id) ON DELETE SET NULL,
  response_id uuid REFERENCES public.diagnosis_responses(id) ON DELETE SET NULL,
  problem_cause text,
  what text NOT NULL CHECK (char_length(what) BETWEEN 3 AND 1000),
  why text,
  where_text text,
  who_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  who_name text,
  due_date date,
  how text,
  estimated_cost numeric(14, 2) CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  indicator text,
  target text,
  priority text NOT NULL DEFAULT 'P3' CHECK (priority IN ('P0', 'P1', 'P2', 'P3')),
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN (
    'not_started', 'in_progress', 'blocked', 'done', 'cancelled', 'validated')),
  progress smallint NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  completion_evidence text,
  effectiveness_check text,
  effectiveness_result text CHECK (effectiveness_result IN ('effective', 'partially_effective', 'not_effective')),
  verified_at timestamptz,
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  residual_risk text,
  -- para espelhar num plano de ação corporativo sem duplicar
  source_module text NOT NULL DEFAULT 'diagnostico-situacional',
  source_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diagnosis_acao_com_dono_prazo CHECK (
    status IN ('not_started', 'cancelled') OR ((who_user_id IS NOT NULL OR who_name IS NOT NULL) AND due_date IS NOT NULL)),
  CONSTRAINT diagnosis_acao_validada_com_eficacia CHECK (status <> 'validated' OR effectiveness_result IS NOT NULL)
);

-- Atualizações das ações (somente inclusão)
CREATE TABLE public.diagnosis_action_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.diagnosis_action_plans(id) ON DELETE CASCADE,
  status text,
  progress smallint CHECK (progress BETWEEN 0 AND 100),
  note text CHECK (char_length(note) <= 2000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.diagnosis_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('response', 'sector', 'risk', 'action', 'cycle')),
  entity_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- Alertas internos do módulo (P0/P1, ações vencidas, evidência com dado pessoal)
CREATE TABLE public.diagnosis_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  response_id uuid REFERENCES public.diagnosis_responses(id) ON DELETE CASCADE,
  risk_id uuid REFERENCES public.diagnosis_risks(id) ON DELETE CASCADE,
  evidence_id uuid REFERENCES public.diagnosis_evidences(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('p0', 'p1', 'action_overdue', 'privacy')),
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  acknowledged_at timestamptz
);

-- Log imutável (sem UPDATE/DELETE)
CREATE TABLE public.diagnosis_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid,
  entity text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  actor uuid,
  changed jsonb,
  previous jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Mutações já aplicadas (idempotência da sincronização offline)
CREATE TABLE public.diagnosis_sync_mutations (
  mutation_id uuid PRIMARY KEY,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  entity_id uuid,
  result jsonb NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 2. Índices (hospital, ciclo, setor, status, prioridade, prazo e FKs)
-- ---------------------------------------------------------------------
CREATE INDEX idx_diag_templates_hospital ON public.diagnosis_templates (hospital_id, status);
CREATE INDEX idx_diag_templates_base ON public.diagnosis_templates (based_on_template_id);
CREATE INDEX idx_diag_requirements_domain ON public.diagnosis_requirements (domain_id);
CREATE INDEX idx_diag_cycles_hospital ON public.diagnosis_cycles (hospital_id, status);
CREATE INDEX idx_diag_cycles_template ON public.diagnosis_cycles (template_id);
CREATE INDEX idx_diag_cycles_previous ON public.diagnosis_cycles (previous_cycle_id);
CREATE INDEX idx_diag_csectors_cycle ON public.diagnosis_cycle_sectors (cycle_id, status);
CREATE INDEX idx_diag_csectors_hospital ON public.diagnosis_cycle_sectors (hospital_id);
CREATE INDEX idx_diag_csectors_sector ON public.diagnosis_cycle_sectors (sector_id);
CREATE INDEX idx_diag_cenv_sector ON public.diagnosis_cycle_environments (cycle_sector_id);
CREATE INDEX idx_diag_cenv_cycle ON public.diagnosis_cycle_environments (cycle_id);
CREATE INDEX idx_diag_members_user ON public.diagnosis_cycle_members (user_id, cycle_id);
CREATE INDEX idx_diag_members_sector ON public.diagnosis_cycle_members (cycle_sector_id);
CREATE INDEX idx_diag_creq_cycle ON public.diagnosis_cycle_requirements (cycle_id, domain_code);
CREATE INDEX idx_diag_creq_source ON public.diagnosis_cycle_requirements (requirement_id);
CREATE INDEX idx_diag_resp_cycle ON public.diagnosis_responses (cycle_id, cycle_sector_id, status);
CREATE INDEX idx_diag_resp_state ON public.diagnosis_responses (cycle_id, state);
CREATE INDEX idx_diag_resp_priority ON public.diagnosis_responses (cycle_id, priority) WHERE priority IS NOT NULL;
CREATE INDEX idx_diag_resp_sector ON public.diagnosis_responses (cycle_sector_id);
CREATE INDEX idx_diag_resp_env ON public.diagnosis_responses (cycle_environment_id);
CREATE INDEX idx_diag_resp_hospital ON public.diagnosis_responses (hospital_id);
CREATE INDEX idx_diag_evid_response ON public.diagnosis_evidences (response_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_diag_evid_cycle ON public.diagnosis_evidences (cycle_id, cycle_sector_id);
CREATE INDEX idx_diag_evid_sha ON public.diagnosis_evidences (response_id, sha256);
CREATE INDEX idx_diag_reviews_response ON public.diagnosis_reviews (response_id, created_at);
CREATE INDEX idx_diag_reviews_cycle ON public.diagnosis_reviews (cycle_id);
CREATE INDEX idx_diag_valid_sector ON public.diagnosis_validations (cycle_sector_id, created_at);
CREATE INDEX idx_diag_valid_cycle ON public.diagnosis_validations (cycle_id);
CREATE INDEX idx_diag_risks_cycle ON public.diagnosis_risks (cycle_id, priority, status);
CREATE INDEX idx_diag_risks_sector ON public.diagnosis_risks (cycle_sector_id);
CREATE INDEX idx_diag_risks_response ON public.diagnosis_risks (response_id);
CREATE INDEX idx_diag_risks_due ON public.diagnosis_risks (hospital_id, due_date) WHERE status IN ('open', 'mitigating');
CREATE INDEX idx_diag_actions_cycle ON public.diagnosis_action_plans (cycle_id, status);
CREATE INDEX idx_diag_actions_due ON public.diagnosis_action_plans (hospital_id, due_date) WHERE status IN ('not_started', 'in_progress', 'blocked');
CREATE INDEX idx_diag_actions_sector ON public.diagnosis_action_plans (cycle_sector_id);
CREATE INDEX idx_diag_actions_risk ON public.diagnosis_action_plans (risk_id);
CREATE INDEX idx_diag_actions_response ON public.diagnosis_action_plans (response_id);
CREATE INDEX idx_diag_aupd_action ON public.diagnosis_action_updates (action_id, created_at);
CREATE INDEX idx_diag_comments_entity ON public.diagnosis_comments (entity_type, entity_id);
CREATE INDEX idx_diag_comments_cycle ON public.diagnosis_comments (cycle_id);
CREATE INDEX idx_diag_alerts_cycle ON public.diagnosis_alerts (cycle_id, acknowledged_at);
CREATE INDEX idx_diag_alerts_response ON public.diagnosis_alerts (response_id);
CREATE INDEX idx_diag_alerts_risk ON public.diagnosis_alerts (risk_id);
CREATE INDEX idx_diag_alerts_sector ON public.diagnosis_alerts (cycle_sector_id);
CREATE INDEX idx_diag_alerts_evidence ON public.diagnosis_alerts (evidence_id);
CREATE INDEX idx_diag_log_cycle ON public.diagnosis_audit_log (cycle_id, created_at);
CREATE INDEX idx_diag_log_entity ON public.diagnosis_audit_log (entity, entity_id);
CREATE INDEX idx_diag_log_hospital ON public.diagnosis_audit_log (hospital_id);
CREATE INDEX idx_diag_sync_user ON public.diagnosis_sync_mutations (user_id, applied_at);
CREATE INDEX idx_diag_sync_hospital ON public.diagnosis_sync_mutations (hospital_id);
-- FKs de auditoria de usuário (exigidas pelo linter de performance)
CREATE INDEX idx_diag_inst_by ON public.diagnosis_module_installations (installed_by);
CREATE INDEX idx_diag_templates_created_by ON public.diagnosis_templates (created_by);
CREATE INDEX idx_diag_templates_published_by ON public.diagnosis_templates (published_by);
CREATE INDEX idx_diag_cycles_created_by ON public.diagnosis_cycles (created_by);
CREATE INDEX idx_diag_cycles_closed_by ON public.diagnosis_cycles (closed_by);
CREATE INDEX idx_diag_csectors_ack ON public.diagnosis_cycle_sectors (p0_ack_by);
CREATE INDEX idx_diag_members_created_by ON public.diagnosis_cycle_members (created_by);
CREATE INDEX idx_diag_resp_answered ON public.diagnosis_responses (answered_by);
CREATE INDEX idx_diag_resp_reviewed ON public.diagnosis_responses (reviewed_by);
CREATE INDEX idx_diag_evid_uploader ON public.diagnosis_evidences (uploaded_by);
CREATE INDEX idx_diag_evid_deleted_by ON public.diagnosis_evidences (deleted_by);
CREATE INDEX idx_diag_reviews_reviewer ON public.diagnosis_reviews (reviewer_id);
CREATE INDEX idx_diag_valid_manager ON public.diagnosis_validations (manager_id);
CREATE INDEX idx_diag_risks_req ON public.diagnosis_risks (cycle_requirement_id);
CREATE INDEX idx_diag_risks_evidence ON public.diagnosis_risks (evidence_id);
CREATE INDEX idx_diag_risks_owner ON public.diagnosis_risks (owner_user_id);
CREATE INDEX idx_diag_risks_created_by ON public.diagnosis_risks (created_by);
CREATE INDEX idx_diag_actions_who ON public.diagnosis_action_plans (who_user_id);
CREATE INDEX idx_diag_actions_verified_by ON public.diagnosis_action_plans (verified_by);
CREATE INDEX idx_diag_actions_created_by ON public.diagnosis_action_plans (created_by);
CREATE INDEX idx_diag_aupd_cycle ON public.diagnosis_action_updates (cycle_id);
CREATE INDEX idx_diag_aupd_created_by ON public.diagnosis_action_updates (created_by);
CREATE INDEX idx_diag_comments_created_by ON public.diagnosis_comments (created_by);
CREATE INDEX idx_diag_alerts_ack ON public.diagnosis_alerts (acknowledged_by);
CREATE INDEX idx_diag_alerts_hospital ON public.diagnosis_alerts (hospital_id);
CREATE INDEX idx_diag_evid_hospital ON public.diagnosis_evidences (hospital_id);
CREATE INDEX idx_diag_reviews_hospital ON public.diagnosis_reviews (hospital_id);
CREATE INDEX idx_diag_valid_hospital ON public.diagnosis_validations (hospital_id);
CREATE INDEX idx_diag_risks_hospital ON public.diagnosis_risks (hospital_id);
CREATE INDEX idx_diag_actions_hospital ON public.diagnosis_action_plans (hospital_id);
CREATE INDEX idx_diag_aupd_hospital ON public.diagnosis_action_updates (hospital_id);
CREATE INDEX idx_diag_comments_hospital ON public.diagnosis_comments (hospital_id);
CREATE INDEX idx_diag_cenv_hospital ON public.diagnosis_cycle_environments (hospital_id);
CREATE INDEX idx_diag_members_hospital ON public.diagnosis_cycle_members (hospital_id);
CREATE INDEX idx_diag_creq_hospital ON public.diagnosis_cycle_requirements (hospital_id);

-- ---------------------------------------------------------------------
-- 3. Funções de permissão
-- ---------------------------------------------------------------------

-- Vínculo ativo com o hospital (ou super_admin)
CREATE OR REPLACE FUNCTION public.diagnosis_is_member(p_hospital uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.hospital_users hu
            WHERE hu.hospital_id = p_hospital AND hu.user_id = (SELECT auth.uid())
              AND coalesce(hu.is_active, true))
    OR public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role));
$$;

-- Administrador do hospital: super_admin, administrador do hospital
-- (is_hospital_admin) ou papel hospital_admin com vínculo ativo
CREATE OR REPLACE FUNCTION public.diagnosis_is_admin(p_hospital uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND (
    public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)
    OR public.is_hospital_admin(p_hospital)
    OR (public.has_role((SELECT auth.uid()), 'hospital_admin'::public.app_role)
        AND EXISTS (SELECT 1 FROM public.hospital_users hu
                    WHERE hu.hospital_id = p_hospital AND hu.user_id = (SELECT auth.uid())
                      AND coalesce(hu.is_active, true))));
$$;

-- Permissões concedidas por papel no ciclo
CREATE OR REPLACE FUNCTION public.diagnosis_role_grants(p_role text)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_role
    WHEN 'coordinator' THEN ARRAY['diagnosis.view', 'diagnosis.templates.view', 'diagnosis.cycles.manage',
      'diagnosis.collect', 'diagnosis.evidence.upload', 'diagnosis.review', 'diagnosis.risks.manage',
      'diagnosis.actions.manage', 'diagnosis.reports.view', 'diagnosis.reports.export', 'diagnosis.cycles.close']
    WHEN 'evaluator' THEN ARRAY['diagnosis.view', 'diagnosis.templates.view', 'diagnosis.collect',
      'diagnosis.evidence.upload', 'diagnosis.risks.manage', 'diagnosis.reports.view']
    WHEN 'reviewer' THEN ARRAY['diagnosis.view', 'diagnosis.templates.view', 'diagnosis.review',
      'diagnosis.risks.manage', 'diagnosis.actions.manage', 'diagnosis.reports.view', 'diagnosis.reports.export']
    WHEN 'manager' THEN ARRAY['diagnosis.view', 'diagnosis.sector.validate', 'diagnosis.actions.manage',
      'diagnosis.reports.view']
    WHEN 'reader' THEN ARRAY['diagnosis.view', 'diagnosis.reports.view', 'diagnosis.reports.export']
    ELSE ARRAY[]::text[] END;
$$;

-- Pode `p_perm` no hospital (e, se informado, no ciclo/setor)?
--  1) sem vínculo: não; 2) administrador: sim; 3) negação direta no catálogo: não;
--  4) permissão de papel/direta do catálogo (user_has_permission): sim;
--  5) papel no ciclo — avaliador e gestor só no setor atribuído;
--  6) leitura padrão para membros quando o módulo está instalado e
--     settings.members_can_view não é false.
CREATE OR REPLACE FUNCTION public.diagnosis_can(
  p_hospital uuid, p_perm text, p_cycle uuid DEFAULT NULL, p_cycle_sector uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_hospital IS NULL OR NOT public.diagnosis_is_member(p_hospital) THEN
    RETURN false;
  END IF;
  IF public.diagnosis_is_admin(p_hospital) THEN
    RETURN true;
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_direct_permissions d
             WHERE d.user_id = v_uid AND d.hospital_id = p_hospital
               AND d.permission_key = p_perm AND d.granted = false) THEN
    RETURN false;
  END IF;
  IF public.user_has_permission(v_uid, p_hospital, p_perm) THEN
    RETURN true;
  END IF;
  IF p_cycle IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.diagnosis_cycle_members m
      WHERE m.cycle_id = p_cycle AND m.user_id = v_uid AND m.hospital_id = p_hospital
        AND p_perm = ANY (public.diagnosis_role_grants(m.role))
        -- membro atribuído a um setor: escreve e vê linhas só desse setor;
        -- no nível do ciclo (sem setor) só lê
        AND (m.cycle_sector_id IS NULL
             OR m.cycle_sector_id = p_cycle_sector
             OR (p_cycle_sector IS NULL AND p_perm IN ('diagnosis.view', 'diagnosis.reports.view',
                                                       'diagnosis.templates.view', 'diagnosis.reports.export')))) THEN
    RETURN true;
  END IF;
  IF p_perm IN ('diagnosis.view', 'diagnosis.reports.view', 'diagnosis.templates.view')
     AND EXISTS (SELECT 1 FROM public.diagnosis_module_installations i
                 WHERE i.hospital_id = p_hospital AND i.is_active
                   AND coalesce((i.settings ->> 'members_can_view')::boolean, true)) THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

-- Leitura de uma linha ligada a setor: quem vê o ciclo; avaliador/gestor
-- restritos ao próprio setor quando o hospital desliga a leitura geral
CREATE OR REPLACE FUNCTION public.diagnosis_can_view_sector(p_hospital uuid, p_cycle uuid, p_cycle_sector uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.diagnosis_can(p_hospital, 'diagnosis.view', p_cycle, p_cycle_sector);
$$;

-- Escrita só pelas funções do módulo (que ligam esta marca na transação)
CREATE OR REPLACE FUNCTION public.diagnosis_via_rpc()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(current_setting('diagnosis.rpc', true), '') = 'on';
$$;

-- ---------------------------------------------------------------------
-- 4. Gatilhos
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.diagnosis_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['diagnosis_module_installations', 'diagnosis_templates', 'diagnosis_cycles',
    'diagnosis_cycle_sectors', 'diagnosis_responses', 'diagnosis_risks', 'diagnosis_action_plans'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.diagnosis_touch_updated_at()',
                   t || '_updated_at', t);
  END LOOP;
END $$;

-- Coerência de tenant: o hospital da linha é o mesmo do ciclo
CREATE OR REPLACE FUNCTION public.diagnosis_check_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_hospital uuid;
  v_row jsonb := to_jsonb(NEW);
  v_sector uuid := (v_row ->> 'cycle_sector_id')::uuid;
BEGIN
  SELECT c.hospital_id INTO v_hospital FROM public.diagnosis_cycles c WHERE c.id = NEW.cycle_id;
  IF v_hospital IS NULL OR v_hospital <> NEW.hospital_id THEN
    RAISE EXCEPTION 'hospital da linha diferente do hospital do ciclo' USING ERRCODE = '42501';
  END IF;
  -- referências internas sempre do mesmo ciclo (e do mesmo setor)
  IF v_sector IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_cycle_sectors s WHERE s.id = v_sector AND s.cycle_id = NEW.cycle_id) THEN
    RAISE EXCEPTION 'setor de outro ciclo' USING ERRCODE = '42501';
  END IF;
  IF (v_row ->> 'response_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_responses r WHERE r.id = (v_row ->> 'response_id')::uuid AND r.cycle_id = NEW.cycle_id
          AND (v_sector IS NULL OR r.cycle_sector_id = v_sector)) THEN
    RAISE EXCEPTION 'item de outro ciclo ou setor' USING ERRCODE = '42501';
  END IF;
  IF (v_row ->> 'risk_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_risks k WHERE k.id = (v_row ->> 'risk_id')::uuid AND k.cycle_id = NEW.cycle_id) THEN
    RAISE EXCEPTION 'risco de outro ciclo' USING ERRCODE = '42501';
  END IF;
  IF (v_row ->> 'action_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_action_plans a WHERE a.id = (v_row ->> 'action_id')::uuid AND a.cycle_id = NEW.cycle_id) THEN
    RAISE EXCEPTION 'ação de outro ciclo' USING ERRCODE = '42501';
  END IF;
  IF (v_row ->> 'cycle_requirement_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_cycle_requirements q WHERE q.id = (v_row ->> 'cycle_requirement_id')::uuid AND q.cycle_id = NEW.cycle_id) THEN
    RAISE EXCEPTION 'requisito de outro ciclo' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Ciclo encerrado/arquivado é imutável (respostas, evidências, revisões,
-- validações, setores, ambientes, equipe e requisitos congelados).
-- Riscos e ações continuam (acompanhamento e eficácia após o encerramento),
-- mas não se criam riscos novos num ciclo encerrado.
CREATE OR REPLACE FUNCTION public.diagnosis_guard_closed_cycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_cycle uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.cycle_id ELSE NEW.cycle_id END;
  v_status text;
BEGIN
  SELECT c.status INTO v_status FROM public.diagnosis_cycles c WHERE c.id = v_cycle;
  IF v_status IN ('closed', 'archived') AND coalesce(current_setting('diagnosis.reopen', true), '') <> 'on' THEN
    IF TG_TABLE_NAME = 'diagnosis_risks' AND TG_OP = 'UPDATE' THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'ciclo encerrado: alterações bloqueadas (reabra o ciclo ou crie um novo)' USING ERRCODE = '55000';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['diagnosis_cycle_sectors', 'diagnosis_cycle_environments', 'diagnosis_cycle_members',
    'diagnosis_cycle_requirements', 'diagnosis_responses', 'diagnosis_evidences', 'diagnosis_reviews',
    'diagnosis_validations', 'diagnosis_risks'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.diagnosis_guard_closed_cycle()',
                   t || '_ciclo_encerrado', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['diagnosis_cycle_sectors', 'diagnosis_cycle_environments', 'diagnosis_cycle_members',
    'diagnosis_cycle_requirements', 'diagnosis_responses', 'diagnosis_evidences', 'diagnosis_reviews',
    'diagnosis_validations', 'diagnosis_risks', 'diagnosis_action_plans', 'diagnosis_action_updates',
    'diagnosis_comments', 'diagnosis_alerts'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.diagnosis_check_tenant()',
                   t || '_tenant', t);
  END LOOP;
END $$;

-- O próprio ciclo: status só muda pelas funções; encerrado só vira arquivado
-- (ou é reaberto pela função de reabertura)
CREATE OR REPLACE FUNCTION public.diagnosis_guard_cycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status NOT IN ('draft', 'planned') THEN
      RAISE EXCEPTION 'só ciclos em rascunho ou planejados podem ser excluídos' USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT public.diagnosis_via_rpc() THEN
    RAISE EXCEPTION 'o status do ciclo muda pela função diagnosis_set_cycle_status' USING ERRCODE = '42501';
  END IF;
  IF OLD.status IN ('closed', 'archived') AND NOT public.diagnosis_via_rpc() THEN
    RAISE EXCEPTION 'ciclo encerrado: alterações bloqueadas' USING ERRCODE = '55000';
  END IF;
  IF NEW.template_id IS DISTINCT FROM OLD.template_id AND OLD.status NOT IN ('draft', 'planned') THEN
    RAISE EXCEPTION 'o modelo não muda depois que o ciclo começa' USING ERRCODE = '55000';
  END IF;
  IF NEW.hospital_id IS DISTINCT FROM OLD.hospital_id THEN
    RAISE EXCEPTION 'o hospital do ciclo não muda' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER diagnosis_cycles_guard BEFORE UPDATE OR DELETE ON public.diagnosis_cycles
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_guard_cycle();

-- Ciclo novo nasce em rascunho e só com modelo publicado do próprio hospital ou global
CREATE OR REPLACE FUNCTION public.diagnosis_check_new_cycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.diagnosis_via_rpc() THEN
    NEW.status := 'draft';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.diagnosis_templates t WHERE t.id = NEW.template_id
                 AND t.status = 'published' AND (t.hospital_id IS NULL OR t.hospital_id = NEW.hospital_id)) THEN
    RAISE EXCEPTION 'escolha um modelo publicado deste hospital ou global' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER diagnosis_cycles_novo BEFORE INSERT ON public.diagnosis_cycles
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_check_new_cycle();

-- Modelo publicado/retirado não muda (nova versão = cópia)
CREATE OR REPLACE FUNCTION public.diagnosis_guard_template_content()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_template uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.template_id ELSE NEW.template_id END;
BEGIN
  IF EXISTS (SELECT 1 FROM public.diagnosis_templates t WHERE t.id = v_template AND t.status <> 'draft')
     AND NOT public.diagnosis_via_rpc() THEN
    RAISE EXCEPTION 'modelo publicado não pode ser alterado: crie uma nova versão' USING ERRCODE = '55000';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['diagnosis_domains', 'diagnosis_template_sectors', 'diagnosis_applicability_groups',
    'diagnosis_requirements'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.diagnosis_guard_template_content()',
                   t || '_modelo_publicado', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.diagnosis_guard_template()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' OR EXISTS (SELECT 1 FROM public.diagnosis_cycles c WHERE c.template_id = OLD.id) THEN
      RAISE EXCEPTION 'só modelos em rascunho e sem ciclos podem ser excluídos' USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status <> 'draft' AND NOT public.diagnosis_via_rpc()
     AND (NEW.code, NEW.version, NEW.hospital_id) IS DISTINCT FROM (OLD.code, OLD.version, OLD.hospital_id) THEN
    RAISE EXCEPTION 'modelo publicado não pode ser alterado: crie uma nova versão' USING ERRCODE = '55000';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT public.diagnosis_via_rpc() THEN
    RAISE EXCEPTION 'publique ou retire o modelo pela função diagnosis_set_template_status' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER diagnosis_templates_guard BEFORE UPDATE OR DELETE ON public.diagnosis_templates
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_guard_template();

-- Prioridade do risco calculada no servidor (mesma regra de calculations/risk.ts)
CREATE OR REPLACE FUNCTION public.diagnosis_priority(p_npr integer, p_immediate boolean)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN coalesce(p_immediate, false) OR coalesce(p_npr, 0) >= 80 THEN 'P0'
    WHEN p_npr >= 45 THEN 'P1'
    WHEN p_npr >= 20 THEN 'P2'
    WHEN p_npr IS NULL THEN NULL
    ELSE 'P3' END;
$$;

CREATE OR REPLACE FUNCTION public.diagnosis_risk_priority()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.priority := public.diagnosis_priority(NEW.impact * NEW.probability * NEW.urgency, NEW.immediate_risk);
  IF NEW.status = 'closed' AND NEW.closed_at IS NULL THEN NEW.closed_at := now(); END IF;
  IF NEW.status <> 'closed' THEN NEW.closed_at := NULL; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER diagnosis_risks_prioridade BEFORE INSERT OR UPDATE ON public.diagnosis_risks
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_risk_priority();

-- Log imutável
CREATE OR REPLACE FUNCTION public.diagnosis_log_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_new jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  v_old jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  v_changed jsonb;
  v_prev jsonb;
  v_campos text[] := TG_ARGV;
  v_row jsonb := coalesce(v_new, v_old);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_object_agg(k, v_new -> k), jsonb_object_agg(k, v_old -> k)
      INTO v_changed, v_prev
      FROM unnest(v_campos) k
     WHERE (v_new -> k) IS DISTINCT FROM (v_old -> k);
    IF v_changed IS NULL THEN RETURN NEW; END IF;
  ELSE
    SELECT jsonb_object_agg(k, v_row -> k) INTO v_changed FROM unnest(v_campos) k;
  END IF;
  INSERT INTO public.diagnosis_audit_log (hospital_id, cycle_id, entity, entity_id, action, actor, changed, previous)
  VALUES ((v_row ->> 'hospital_id')::uuid,
          CASE WHEN TG_TABLE_NAME = 'diagnosis_cycles' THEN (v_row ->> 'id')::uuid ELSE (v_row ->> 'cycle_id')::uuid END,
          TG_TABLE_NAME, (v_row ->> 'id')::uuid, lower(TG_OP), auth.uid(),
          CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_changed END,
          CASE WHEN TG_OP = 'DELETE' THEN (SELECT jsonb_object_agg(k, v_old -> k) FROM unnest(v_campos) k) ELSE v_prev END);
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER diagnosis_cycles_log AFTER INSERT OR UPDATE OR DELETE ON public.diagnosis_cycles
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('status', 'name', 'template_id', 'starts_on', 'ends_on', 'closed_at');
CREATE TRIGGER diagnosis_csectors_log AFTER INSERT OR UPDATE OR DELETE ON public.diagnosis_cycle_sectors
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('code', 'name', 'status', 'p0_ack_by', 'p0_ack_note');
CREATE TRIGGER diagnosis_members_log AFTER INSERT OR DELETE ON public.diagnosis_cycle_members
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('user_id', 'role', 'cycle_sector_id');
CREATE TRIGGER diagnosis_responses_log AFTER UPDATE ON public.diagnosis_responses
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('status', 'state', 'priority', 'impact', 'probability',
    'urgency', 'immediate_risk', 'finding', 'na_justification', 'immediate_action');
CREATE TRIGGER diagnosis_evidences_log AFTER INSERT OR UPDATE ON public.diagnosis_evidences
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('response_id', 'kind', 'sha256', 'file_name',
    'contains_personal_data', 'privacy_status', 'deleted_at');
CREATE TRIGGER diagnosis_reviews_log AFTER INSERT ON public.diagnosis_reviews
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('response_id', 'decision', 'previous_status', 'new_status', 'comment', 'justification');
CREATE TRIGGER diagnosis_validations_log AFTER INSERT ON public.diagnosis_validations
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('cycle_sector_id', 'decision', 'statement', 'counter_evidence', 'p0_acknowledged');
CREATE TRIGGER diagnosis_risks_log AFTER INSERT OR UPDATE OR DELETE ON public.diagnosis_risks
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('title', 'priority', 'status', 'impact', 'probability',
    'urgency', 'immediate_risk', 'owner_user_id', 'owner_name', 'due_date', 'residual_npr');
CREATE TRIGGER diagnosis_actions_log AFTER INSERT OR UPDATE OR DELETE ON public.diagnosis_action_plans
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('what', 'status', 'progress', 'who_user_id', 'who_name',
    'due_date', 'effectiveness_result');

CREATE OR REPLACE FUNCTION public.diagnosis_log_imutavel()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'registro imutável' USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER diagnosis_audit_log_imutavel BEFORE UPDATE OR DELETE ON public.diagnosis_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_imutavel();
CREATE TRIGGER diagnosis_reviews_imutavel BEFORE UPDATE ON public.diagnosis_reviews
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_imutavel();
CREATE TRIGGER diagnosis_validations_imutavel BEFORE UPDATE ON public.diagnosis_validations
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_imutavel();
CREATE TRIGGER diagnosis_action_updates_imutavel BEFORE UPDATE ON public.diagnosis_action_updates
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_imutavel();

-- ---------------------------------------------------------------------
-- 5. RLS (nenhuma política USING (true))
-- ---------------------------------------------------------------------
ALTER TABLE public.diagnosis_module_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_template_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_applicability_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_cycle_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_cycle_environments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_cycle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_cycle_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_evidences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_validations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_action_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_action_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnosis_sync_mutations ENABLE ROW LEVEL SECURITY;

-- Instalação
CREATE POLICY "diag inst ler" ON public.diagnosis_module_installations FOR SELECT TO authenticated
  USING (public.diagnosis_is_member(hospital_id));
CREATE POLICY "diag inst criar" ON public.diagnosis_module_installations FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.install'));
CREATE POLICY "diag inst alterar" ON public.diagnosis_module_installations FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.install'))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.install'));

-- Modelos: globais visíveis a membros de hospitais com o módulo; do hospital, a quem vê modelos
CREATE POLICY "diag modelos ler" ON public.diagnosis_templates FOR SELECT TO authenticated
  USING (
    -- rascunho só para quem gerencia modelos
    (hospital_id IS NULL AND status <> 'draft' AND EXISTS (SELECT 1 FROM public.diagnosis_module_installations i
                                     WHERE i.is_active AND public.diagnosis_is_member(i.hospital_id)))
    OR (hospital_id IS NOT NULL AND status <> 'draft' AND public.diagnosis_can(hospital_id, 'diagnosis.templates.view'))
    OR (hospital_id IS NOT NULL AND public.diagnosis_can(hospital_id, 'diagnosis.templates.manage'))
    OR public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role));
CREATE POLICY "diag modelos criar" ON public.diagnosis_templates FOR INSERT TO authenticated
  WITH CHECK (
    status = 'draft' AND (
      (hospital_id IS NOT NULL AND public.diagnosis_can(hospital_id, 'diagnosis.templates.manage'))
      OR (hospital_id IS NULL AND public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role))));
CREATE POLICY "diag modelos alterar" ON public.diagnosis_templates FOR UPDATE TO authenticated
  USING (
    (hospital_id IS NOT NULL AND public.diagnosis_can(hospital_id, 'diagnosis.templates.manage'))
    OR (hospital_id IS NULL AND public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)))
  WITH CHECK (
    (hospital_id IS NOT NULL AND public.diagnosis_can(hospital_id, 'diagnosis.templates.manage'))
    OR (hospital_id IS NULL AND public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "diag modelos excluir" ON public.diagnosis_templates FOR DELETE TO authenticated
  USING (
    (hospital_id IS NOT NULL AND public.diagnosis_can(hospital_id, 'diagnosis.templates.manage'))
    OR (hospital_id IS NULL AND public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));

-- Conteúdo do modelo segue as permissões do modelo
CREATE OR REPLACE FUNCTION public.diagnosis_can_template(p_template uuid, p_manage boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.diagnosis_templates t
    WHERE t.id = p_template AND (
      CASE WHEN p_manage THEN
        (t.hospital_id IS NOT NULL AND public.diagnosis_can(t.hospital_id, 'diagnosis.templates.manage'))
        OR (t.hospital_id IS NULL AND public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role))
      ELSE
        (t.hospital_id IS NULL AND t.status <> 'draft' AND EXISTS (SELECT 1 FROM public.diagnosis_module_installations i
                                           WHERE i.is_active AND public.diagnosis_is_member(i.hospital_id)))
        OR (t.hospital_id IS NOT NULL AND t.status <> 'draft' AND public.diagnosis_can(t.hospital_id, 'diagnosis.templates.view'))
        OR (t.hospital_id IS NOT NULL AND public.diagnosis_can(t.hospital_id, 'diagnosis.templates.manage'))
        OR public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)
      END));
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['diagnosis_domains', 'diagnosis_template_sectors', 'diagnosis_applicability_groups',
    'diagnosis_requirements'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.diagnosis_can_template(template_id, false))',
                   'diag ' || t || ' ler', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.diagnosis_can_template(template_id, true))',
                   'diag ' || t || ' criar', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.diagnosis_can_template(template_id, true)) WITH CHECK (public.diagnosis_can_template(template_id, true))',
                   'diag ' || t || ' alterar', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.diagnosis_can_template(template_id, true))',
                   'diag ' || t || ' excluir', t);
  END LOOP;
END $$;

-- Ciclos
CREATE POLICY "diag ciclos ler" ON public.diagnosis_cycles FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.view', id));
CREATE POLICY "diag ciclos criar" ON public.diagnosis_cycles FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.create'));
CREATE POLICY "diag ciclos alterar" ON public.diagnosis_cycles FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', id))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', id));
CREATE POLICY "diag ciclos excluir" ON public.diagnosis_cycles FOR DELETE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', id));

-- Setores, ambientes e equipe do ciclo: leitura por quem vê o ciclo; escrita por quem gerencia
CREATE POLICY "diag setores ler" ON public.diagnosis_cycle_sectors FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, id));
CREATE POLICY "diag setores criar" ON public.diagnosis_cycle_sectors FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));
CREATE POLICY "diag setores alterar" ON public.diagnosis_cycle_sectors FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));
CREATE POLICY "diag setores excluir" ON public.diagnosis_cycle_sectors FOR DELETE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));

CREATE POLICY "diag ambientes ler" ON public.diagnosis_cycle_environments FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));
CREATE POLICY "diag ambientes criar" ON public.diagnosis_cycle_environments FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));
CREATE POLICY "diag ambientes alterar" ON public.diagnosis_cycle_environments FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));
CREATE POLICY "diag ambientes excluir" ON public.diagnosis_cycle_environments FOR DELETE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));

CREATE POLICY "diag equipe ler" ON public.diagnosis_cycle_members FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag equipe criar" ON public.diagnosis_cycle_members FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id)
              AND EXISTS (SELECT 1 FROM public.hospital_users hu WHERE hu.hospital_id = diagnosis_cycle_members.hospital_id
                          AND hu.user_id = diagnosis_cycle_members.user_id));
CREATE POLICY "diag equipe excluir" ON public.diagnosis_cycle_members FOR DELETE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id));

-- Requisitos congelados e respostas: leitura; escrita só pelas funções (sem política de escrita)
CREATE POLICY "diag requisitos ciclo ler" ON public.diagnosis_cycle_requirements FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag respostas ler" ON public.diagnosis_responses FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));

-- Evidências: marcada com dado pessoal só para o autor e quem revisa até liberar
CREATE POLICY "diag evidencias ler" ON public.diagnosis_evidences FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id)
         AND (privacy_status = 'ok' OR uploaded_by = (SELECT auth.uid())
              OR public.diagnosis_can(hospital_id, 'diagnosis.review', cycle_id)));

CREATE POLICY "diag revisoes ler" ON public.diagnosis_reviews FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag validacoes ler" ON public.diagnosis_validations FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));

-- Riscos: quem gerencia riscos no ciclo/setor (avaliador no próprio setor)
CREATE POLICY "diag riscos ler" ON public.diagnosis_risks FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));
CREATE POLICY "diag riscos criar" ON public.diagnosis_risks FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.risks.manage', cycle_id, cycle_sector_id));
CREATE POLICY "diag riscos alterar" ON public.diagnosis_risks FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.risks.manage', cycle_id, cycle_sector_id))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.risks.manage', cycle_id, cycle_sector_id));

-- Ações: quem gerencia ações (gestor só no próprio setor)
CREATE POLICY "diag acoes ler" ON public.diagnosis_action_plans FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));
CREATE POLICY "diag acoes criar" ON public.diagnosis_action_plans FOR INSERT TO authenticated
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.actions.manage', cycle_id, cycle_sector_id));
CREATE POLICY "diag acoes alterar" ON public.diagnosis_action_plans FOR UPDATE TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.actions.manage', cycle_id, cycle_sector_id))
  WITH CHECK (public.diagnosis_can(hospital_id, 'diagnosis.actions.manage', cycle_id, cycle_sector_id));
CREATE POLICY "diag acoes excluir" ON public.diagnosis_action_plans FOR DELETE TO authenticated
  USING (status = 'not_started' AND public.diagnosis_can(hospital_id, 'diagnosis.actions.manage', cycle_id, cycle_sector_id));

CREATE POLICY "diag acoes historico ler" ON public.diagnosis_action_updates FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag acoes historico criar" ON public.diagnosis_action_updates FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid())
              AND EXISTS (SELECT 1 FROM public.diagnosis_action_plans a
                          WHERE a.id = action_id AND a.hospital_id = diagnosis_action_updates.hospital_id
                            AND public.diagnosis_can(a.hospital_id, 'diagnosis.actions.manage', a.cycle_id, a.cycle_sector_id)));

CREATE POLICY "diag comentarios ler" ON public.diagnosis_comments FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag comentarios criar" ON public.diagnosis_comments FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND public.diagnosis_can(hospital_id, 'diagnosis.view', cycle_id));
CREATE POLICY "diag comentarios apagar" ON public.diagnosis_comments FOR UPDATE TO authenticated
  USING (created_by = (SELECT auth.uid())) WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY "diag alertas ler" ON public.diagnosis_alerts FOR SELECT TO authenticated
  USING (public.diagnosis_can_view_sector(hospital_id, cycle_id, cycle_sector_id));

CREATE POLICY "diag log ler" ON public.diagnosis_audit_log FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.cycles.manage', cycle_id)
         OR public.diagnosis_can(hospital_id, 'diagnosis.review', cycle_id));
-- diagnosis_sync_mutations: sem políticas (somente as funções acessam)

-- Permissões de tabela: nada para anon; authenticated conforme RLS
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['diagnosis_module_installations', 'diagnosis_templates', 'diagnosis_domains',
    'diagnosis_template_sectors', 'diagnosis_applicability_groups', 'diagnosis_requirements', 'diagnosis_cycles',
    'diagnosis_cycle_sectors', 'diagnosis_cycle_environments', 'diagnosis_cycle_members',
    'diagnosis_cycle_requirements', 'diagnosis_responses', 'diagnosis_evidences', 'diagnosis_reviews',
    'diagnosis_validations', 'diagnosis_risks', 'diagnosis_action_plans', 'diagnosis_action_updates',
    'diagnosis_comments', 'diagnosis_alerts', 'diagnosis_audit_log', 'diagnosis_sync_mutations'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, PUBLIC', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE ON public.diagnosis_module_installations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diagnosis_templates, public.diagnosis_domains,
  public.diagnosis_template_sectors, public.diagnosis_applicability_groups, public.diagnosis_requirements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diagnosis_cycles, public.diagnosis_cycle_sectors,
  public.diagnosis_cycle_environments TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.diagnosis_cycle_members TO authenticated;
GRANT SELECT ON public.diagnosis_cycle_requirements, public.diagnosis_responses, public.diagnosis_evidences,
  public.diagnosis_reviews, public.diagnosis_validations, public.diagnosis_alerts, public.diagnosis_audit_log TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.diagnosis_risks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diagnosis_action_plans TO authenticated;
GRANT SELECT, INSERT ON public.diagnosis_action_updates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.diagnosis_comments TO authenticated;

-- Funções auxiliares: só usuários autenticados
REVOKE ALL ON FUNCTION public.diagnosis_is_member(uuid), public.diagnosis_is_admin(uuid),
  public.diagnosis_can(uuid, text, uuid, uuid), public.diagnosis_can_view_sector(uuid, uuid, uuid),
  public.diagnosis_can_template(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diagnosis_is_member(uuid), public.diagnosis_is_admin(uuid),
  public.diagnosis_can(uuid, text, uuid, uuid), public.diagnosis_can_view_sector(uuid, uuid, uuid),
  public.diagnosis_can_template(uuid, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.diagnosis_check_tenant(), public.diagnosis_guard_closed_cycle(),
  public.diagnosis_guard_cycle(), public.diagnosis_check_new_cycle(), public.diagnosis_guard_template_content(),
  public.diagnosis_guard_template(), public.diagnosis_log_change() FROM PUBLIC, anon, authenticated;
