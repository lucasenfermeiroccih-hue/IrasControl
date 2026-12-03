-- =====================================================================
-- RESTAURAÇÃO do Módulo Higiene & Logística (limpeza) — cópia de 03/12/2026
--
-- NÃO é uma migração automática: fica fora de supabase/migrations de
-- propósito. Para trazer o módulo de volta, rode este arquivo inteiro no SQL
-- Editor do Supabase (ou peça ao Claude para aplicá-lo) e restaure o código
-- (veja docs/restaurar-modulo-higiene-logistica.md).
--
-- Recria, exatamente como estavam em produção antes da remoção:
--   27 tabelas hygiene_* (sem dados: estavam todas vazias), chaves, índices,
--   RLS, políticas de acesso, permissões e o cartão "Higiene e Logística" do
--   Marketplace. public.hygiene_consumption_records não foi removida e não
--   está aqui.
-- Tudo numa transação: se algo falhar, nada é aplicado.
-- =====================================================================

BEGIN;


-- ── Tabelas ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.hygiene_abc_classifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  product_id uuid,
  reference_month date,
  monthly_consumption_value numeric DEFAULT 0,
  individual_pct numeric DEFAULT 0,
  accumulated_pct numeric DEFAULT 0,
  abc_class text NOT NULL,
  criticality text DEFAULT 'media'::text,
  control_recommendation text,
  calculated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_abc_classifications_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_audit_event_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  event_id uuid,
  template_item_id uuid,
  description text NOT NULL,
  status text DEFAULT 'nao_se_aplica'::text,
  weight numeric DEFAULT 1,
  evidence text,
  notes text,
  responsible_correction text,
  deadline date,
  reaudit_required boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_audit_event_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_audit_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  template_id uuid,
  audit_type text NOT NULL,
  sector_name text NOT NULL,
  audit_date date DEFAULT CURRENT_DATE,
  auditor_name text,
  score numeric DEFAULT 0,
  classification text,
  action_plan_generated boolean DEFAULT false,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_audit_events_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_audit_template_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  template_id uuid,
  description text NOT NULL,
  weight numeric DEFAULT 1,
  order_index integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_audit_template_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_audit_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  name text NOT NULL,
  audit_type text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_audit_templates_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_cleaning_executions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  schedule_id uuid,
  hospital_id uuid,
  execution_date date DEFAULT CURRENT_DATE,
  shift text,
  sector_name text NOT NULL,
  cleaning_type text NOT NULL,
  scheduled_time text,
  actual_time text,
  responsible_name text,
  supervisor_name text,
  status text DEFAULT 'previsto'::text,
  non_completion_reason text,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_cleaning_executions_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_cleaning_schedules (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  sector_name text NOT NULL,
  cleaning_type text NOT NULL,
  frequency text NOT NULL,
  shift text,
  scheduled_time text,
  responsible_name text,
  supervisor_name text,
  active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_cleaning_schedules_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_environmental_equipment (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  sector_name text NOT NULL,
  bathrooms_count integer DEFAULT 0,
  soap_dispensers_total integer DEFAULT 0,
  soap_dispensers_working integer DEFAULT 0,
  alcohol_dispensers_total integer DEFAULT 0,
  alcohol_dispensers_working integer DEFAULT 0,
  paper_dispensers_total integer DEFAULT 0,
  paper_dispensers_working integer DEFAULT 0,
  common_bins_total integer DEFAULT 0,
  common_bins_working integer DEFAULT 0,
  infectious_bins_total integer DEFAULT 0,
  infectious_bins_working integer DEFAULT 0,
  inspection_date date DEFAULT CURRENT_DATE,
  inspector_name text,
  responsible_correction text,
  correction_deadline date,
  action_status text DEFAULT 'aberto'::text,
  notes text,
  photo_url text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_environmental_equipment_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_logistic_params (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  coverage_days integer DEFAULT 20,
  safety_days integer DEFAULT 5,
  target_days integer DEFAULT 25,
  default_lead_time integer DEFAULT 7,
  cmm_months integer DEFAULT 6,
  alert_window_days integer DEFAULT 10,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_logistic_params_hospital_id_key UNIQUE (hospital_id),
  CONSTRAINT hygiene_logistic_params_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_monthly_consumption (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  product_id uuid,
  reference_month date NOT NULL,
  total_consumed numeric DEFAULT 0,
  sector_breakdown jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_monthly_consumption_hospital_id_product_id_referenc_key UNIQUE (hospital_id, product_id, reference_month),
  CONSTRAINT hygiene_monthly_consumption_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_monthly_order_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id uuid,
  product_id uuid,
  ordered_qty numeric DEFAULT 0,
  technical_suggested_qty numeric DEFAULT 0,
  current_stock numeric DEFAULT 0,
  cmm numeric DEFAULT 0,
  status text DEFAULT 'adequado'::text,
  auto_justification text,
  manual_justification text,
  approver_id uuid,
  purchase_status text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_monthly_order_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_monthly_orders (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  reference_month date NOT NULL,
  status text DEFAULT 'rascunho'::text,
  submitted_by uuid,
  approved_by uuid,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_monthly_orders_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_nonconformities (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  source text NOT NULL,
  source_id uuid,
  sector_name text,
  description text NOT NULL,
  severity text DEFAULT 'media'::text,
  status text DEFAULT 'aberta'::text,
  responsible_name text,
  deadline date,
  root_cause text,
  corrective_action text,
  effectiveness_check text,
  closed_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_nonconformities_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_notifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  type text NOT NULL,
  title text NOT NULL,
  message text,
  product_id uuid,
  sector_name text,
  severity text DEFAULT 'info'::text,
  read boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_notifications_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_pdf_import_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  job_id uuid,
  product_id uuid,
  raw_product_name text,
  raw_code text,
  quantity numeric,
  unit text,
  unit_cost numeric,
  batch text,
  expiry_date date,
  match_status text DEFAULT 'pendente'::text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_pdf_import_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_pdf_import_jobs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  file_name text,
  document_type text DEFAULT 'nf'::text,
  status text DEFAULT 'recebido'::text,
  extracted_supplier text,
  extracted_document_number text,
  extracted_date date,
  created_by uuid,
  approved_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_pdf_import_jobs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_product_categories (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  name text NOT NULL,
  description text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_product_categories_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_products (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  input_unit text DEFAULT 'UN'::text NOT NULL,
  output_unit text DEFAULT 'UN'::text NOT NULL,
  conversion_factor numeric DEFAULT 1,
  current_stock numeric DEFAULT 0,
  cmm numeric DEFAULT 0,
  unit_cost numeric DEFAULT 0,
  criticality text DEFAULT 'media'::text,
  ccih_controlled boolean DEFAULT false,
  lead_time_days integer DEFAULT 7,
  safety_days integer DEFAULT 5,
  target_days integer DEFAULT 25,
  main_supplier_id uuid,
  status text DEFAULT 'ativo'::text,
  abc_class text,
  notes text,
  historical_consumption numeric[] DEFAULT '{}'::numeric[],
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_products_hospital_id_code_key UNIQUE (hospital_id, code),
  CONSTRAINT hygiene_products_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_resupply_snapshots (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  snapshot_date date DEFAULT CURRENT_DATE,
  product_id uuid,
  current_stock numeric DEFAULT 0,
  cmm numeric DEFAULT 0,
  cmd numeric DEFAULT 0,
  coverage_days numeric DEFAULT 0,
  reorder_point_qty numeric DEFAULT 0,
  reorder_point_days numeric DEFAULT 0,
  target_stock_25d numeric DEFAULT 0,
  suggested_purchase numeric DEFAULT 0,
  days_to_order numeric DEFAULT 0,
  stock_status text,
  abc_class text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_resupply_snapshots_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_sector_request_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  request_id uuid,
  product_id uuid,
  requested_qty numeric NOT NULL,
  suggested_qty numeric DEFAULT 0,
  released_qty numeric DEFAULT 0,
  status text DEFAULT 'pendente'::text,
  justification text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_sector_request_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_sector_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  sector_name text NOT NULL,
  request_date date DEFAULT CURRENT_DATE,
  shift text,
  status text DEFAULT 'solicitado'::text,
  requested_by text,
  separated_by text,
  received_by text,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_sector_requests_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_stock_adjustments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  product_id uuid,
  previous_qty numeric NOT NULL,
  new_qty numeric NOT NULL,
  reason text NOT NULL,
  responsible_id uuid,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_stock_adjustments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_stock_entries (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  document_number text,
  document_type text DEFAULT 'nf'::text,
  supplier_id uuid,
  entry_date date DEFAULT CURRENT_DATE NOT NULL,
  total_value numeric DEFAULT 0,
  status text DEFAULT 'lancado'::text,
  notes text,
  created_by uuid,
  approved_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_stock_entries_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_stock_entry_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  entry_id uuid,
  product_id uuid,
  quantity numeric NOT NULL,
  unit_cost numeric DEFAULT 0,
  batch text,
  expiry_date date,
  location_id uuid,
  status text DEFAULT 'aprovado'::text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_stock_entry_items_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_stock_locations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  name text NOT NULL,
  description text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_stock_locations_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_stock_movements (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  product_id uuid,
  movement_type text NOT NULL,
  quantity numeric NOT NULL,
  reference_id uuid,
  reference_type text,
  sector_name text,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_stock_movements_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.hygiene_suppliers (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  hospital_id uuid,
  name text NOT NULL,
  cnpj text,
  contact text,
  phone text,
  email text,
  lead_time_days integer DEFAULT 7,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT hygiene_suppliers_pkey PRIMARY KEY (id)
);


-- ── Chaves estrangeiras ─────────────────────────────────────────

ALTER TABLE public.hygiene_abc_classifications ADD CONSTRAINT hygiene_abc_classifications_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_abc_classifications ADD CONSTRAINT hygiene_abc_classifications_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_audit_event_items ADD CONSTRAINT hygiene_audit_event_items_event_id_fkey FOREIGN KEY (event_id) REFERENCES hygiene_audit_events(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_audit_event_items ADD CONSTRAINT hygiene_audit_event_items_template_item_id_fkey FOREIGN KEY (template_item_id) REFERENCES hygiene_audit_template_items(id);
ALTER TABLE public.hygiene_audit_events ADD CONSTRAINT hygiene_audit_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_audit_events ADD CONSTRAINT hygiene_audit_events_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_audit_events ADD CONSTRAINT hygiene_audit_events_template_id_fkey FOREIGN KEY (template_id) REFERENCES hygiene_audit_templates(id);
ALTER TABLE public.hygiene_audit_template_items ADD CONSTRAINT hygiene_audit_template_items_template_id_fkey FOREIGN KEY (template_id) REFERENCES hygiene_audit_templates(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_audit_templates ADD CONSTRAINT hygiene_audit_templates_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_cleaning_executions ADD CONSTRAINT hygiene_cleaning_executions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_cleaning_executions ADD CONSTRAINT hygiene_cleaning_executions_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_cleaning_executions ADD CONSTRAINT hygiene_cleaning_executions_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES hygiene_cleaning_schedules(id);
ALTER TABLE public.hygiene_cleaning_schedules ADD CONSTRAINT hygiene_cleaning_schedules_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_environmental_equipment ADD CONSTRAINT hygiene_environmental_equipment_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_logistic_params ADD CONSTRAINT hygiene_logistic_params_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_monthly_consumption ADD CONSTRAINT hygiene_monthly_consumption_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_monthly_consumption ADD CONSTRAINT hygiene_monthly_consumption_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_monthly_order_items ADD CONSTRAINT hygiene_monthly_order_items_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_monthly_order_items ADD CONSTRAINT hygiene_monthly_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES hygiene_monthly_orders(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_monthly_order_items ADD CONSTRAINT hygiene_monthly_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_monthly_orders ADD CONSTRAINT hygiene_monthly_orders_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_monthly_orders ADD CONSTRAINT hygiene_monthly_orders_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_monthly_orders ADD CONSTRAINT hygiene_monthly_orders_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_nonconformities ADD CONSTRAINT hygiene_nonconformities_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_nonconformities ADD CONSTRAINT hygiene_nonconformities_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_notifications ADD CONSTRAINT hygiene_notifications_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_notifications ADD CONSTRAINT hygiene_notifications_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_pdf_import_items ADD CONSTRAINT hygiene_pdf_import_items_job_id_fkey FOREIGN KEY (job_id) REFERENCES hygiene_pdf_import_jobs(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_pdf_import_items ADD CONSTRAINT hygiene_pdf_import_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_pdf_import_jobs ADD CONSTRAINT hygiene_pdf_import_jobs_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_pdf_import_jobs ADD CONSTRAINT hygiene_pdf_import_jobs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_pdf_import_jobs ADD CONSTRAINT hygiene_pdf_import_jobs_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_product_categories ADD CONSTRAINT hygiene_product_categories_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_products ADD CONSTRAINT hygiene_products_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_products ADD CONSTRAINT hygiene_products_main_supplier_id_fkey FOREIGN KEY (main_supplier_id) REFERENCES hygiene_suppliers(id);
ALTER TABLE public.hygiene_resupply_snapshots ADD CONSTRAINT hygiene_resupply_snapshots_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_resupply_snapshots ADD CONSTRAINT hygiene_resupply_snapshots_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_sector_request_items ADD CONSTRAINT hygiene_sector_request_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_sector_request_items ADD CONSTRAINT hygiene_sector_request_items_request_id_fkey FOREIGN KEY (request_id) REFERENCES hygiene_sector_requests(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_sector_requests ADD CONSTRAINT hygiene_sector_requests_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_sector_requests ADD CONSTRAINT hygiene_sector_requests_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_adjustments ADD CONSTRAINT hygiene_stock_adjustments_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_adjustments ADD CONSTRAINT hygiene_stock_adjustments_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_stock_adjustments ADD CONSTRAINT hygiene_stock_adjustments_responsible_id_fkey FOREIGN KEY (responsible_id) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_stock_entries ADD CONSTRAINT hygiene_stock_entries_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_stock_entries ADD CONSTRAINT hygiene_stock_entries_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_stock_entries ADD CONSTRAINT hygiene_stock_entries_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_entries ADD CONSTRAINT hygiene_stock_entries_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES hygiene_suppliers(id);
ALTER TABLE public.hygiene_stock_entry_items ADD CONSTRAINT hygiene_stock_entry_items_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES hygiene_stock_entries(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_entry_items ADD CONSTRAINT hygiene_stock_entry_items_location_id_fkey FOREIGN KEY (location_id) REFERENCES hygiene_stock_locations(id);
ALTER TABLE public.hygiene_stock_entry_items ADD CONSTRAINT hygiene_stock_entry_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_stock_locations ADD CONSTRAINT hygiene_stock_locations_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_movements ADD CONSTRAINT hygiene_stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE public.hygiene_stock_movements ADD CONSTRAINT hygiene_stock_movements_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;
ALTER TABLE public.hygiene_stock_movements ADD CONSTRAINT hygiene_stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES hygiene_products(id);
ALTER TABLE public.hygiene_suppliers ADD CONSTRAINT hygiene_suppliers_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE;

-- ── Índices ─────────────────────────────────────────────────────

CREATE INDEX idx_hygiene_abc_classifications_hospital_id ON public.hygiene_abc_classifications USING btree (hospital_id);
CREATE INDEX idx_hygiene_abc_classifications_product_id ON public.hygiene_abc_classifications USING btree (product_id);
CREATE INDEX idx_hygiene_audit_event_items_event_id ON public.hygiene_audit_event_items USING btree (event_id);
CREATE INDEX idx_hygiene_audit_event_items_template_item_id ON public.hygiene_audit_event_items USING btree (template_item_id);
CREATE INDEX idx_hygiene_audit_events_created_by ON public.hygiene_audit_events USING btree (created_by);
CREATE INDEX idx_hygiene_audit_events_hospital_id ON public.hygiene_audit_events USING btree (hospital_id);
CREATE INDEX idx_hygiene_audit_events_template_id ON public.hygiene_audit_events USING btree (template_id);
CREATE INDEX idx_hygiene_audit_template_items_template_id ON public.hygiene_audit_template_items USING btree (template_id);
CREATE INDEX idx_hygiene_audit_templates_hospital_id ON public.hygiene_audit_templates USING btree (hospital_id);
CREATE INDEX idx_hygiene_cleaning_executions_created_by ON public.hygiene_cleaning_executions USING btree (created_by);
CREATE INDEX idx_hygiene_cleaning_executions_hospital_id ON public.hygiene_cleaning_executions USING btree (hospital_id);
CREATE INDEX idx_hygiene_cleaning_executions_schedule_id ON public.hygiene_cleaning_executions USING btree (schedule_id);
CREATE INDEX idx_hygiene_cleaning_schedules_hospital_id ON public.hygiene_cleaning_schedules USING btree (hospital_id);
CREATE INDEX idx_hygiene_environmental_equipment_hospital_id ON public.hygiene_environmental_equipment USING btree (hospital_id);
CREATE INDEX idx_hygiene_monthly_consumption_product_id ON public.hygiene_monthly_consumption USING btree (product_id);
CREATE INDEX idx_hygiene_monthly_order_items_approver_id ON public.hygiene_monthly_order_items USING btree (approver_id);
CREATE INDEX idx_hygiene_monthly_order_items_order_id ON public.hygiene_monthly_order_items USING btree (order_id);
CREATE INDEX idx_hygiene_monthly_order_items_product_id ON public.hygiene_monthly_order_items USING btree (product_id);
CREATE INDEX idx_hygiene_monthly_orders_approved_by ON public.hygiene_monthly_orders USING btree (approved_by);
CREATE INDEX idx_hygiene_monthly_orders_hospital_id ON public.hygiene_monthly_orders USING btree (hospital_id);
CREATE INDEX idx_hygiene_monthly_orders_submitted_by ON public.hygiene_monthly_orders USING btree (submitted_by);
CREATE INDEX idx_hygiene_nonconformities_created_by ON public.hygiene_nonconformities USING btree (created_by);
CREATE INDEX idx_hygiene_nonconformities_hospital_id ON public.hygiene_nonconformities USING btree (hospital_id);
CREATE INDEX idx_hygiene_notifications_hospital_id ON public.hygiene_notifications USING btree (hospital_id);
CREATE INDEX idx_hygiene_notifications_product_id ON public.hygiene_notifications USING btree (product_id);
CREATE INDEX idx_hygiene_pdf_import_items_job_id ON public.hygiene_pdf_import_items USING btree (job_id);
CREATE INDEX idx_hygiene_pdf_import_items_product_id ON public.hygiene_pdf_import_items USING btree (product_id);
CREATE INDEX idx_hygiene_pdf_import_jobs_approved_by ON public.hygiene_pdf_import_jobs USING btree (approved_by);
CREATE INDEX idx_hygiene_pdf_import_jobs_created_by ON public.hygiene_pdf_import_jobs USING btree (created_by);
CREATE INDEX idx_hygiene_pdf_import_jobs_hospital_id ON public.hygiene_pdf_import_jobs USING btree (hospital_id);
CREATE INDEX idx_hygiene_product_categories_hospital_id ON public.hygiene_product_categories USING btree (hospital_id);
CREATE INDEX idx_hygiene_products_main_supplier_id ON public.hygiene_products USING btree (main_supplier_id);
CREATE INDEX idx_hygiene_resupply_snapshots_hospital_id ON public.hygiene_resupply_snapshots USING btree (hospital_id);
CREATE INDEX idx_hygiene_resupply_snapshots_product_id ON public.hygiene_resupply_snapshots USING btree (product_id);
CREATE INDEX idx_hygiene_sector_request_items_product_id ON public.hygiene_sector_request_items USING btree (product_id);
CREATE INDEX idx_hygiene_sector_request_items_request_id ON public.hygiene_sector_request_items USING btree (request_id);
CREATE INDEX idx_hygiene_sector_requests_created_by ON public.hygiene_sector_requests USING btree (created_by);
CREATE INDEX idx_hygiene_sector_requests_hospital_id ON public.hygiene_sector_requests USING btree (hospital_id);
CREATE INDEX idx_hygiene_stock_adjustments_hospital_id ON public.hygiene_stock_adjustments USING btree (hospital_id);
CREATE INDEX idx_hygiene_stock_adjustments_product_id ON public.hygiene_stock_adjustments USING btree (product_id);
CREATE INDEX idx_hygiene_stock_adjustments_responsible_id ON public.hygiene_stock_adjustments USING btree (responsible_id);
CREATE INDEX idx_hygiene_stock_entries_approved_by ON public.hygiene_stock_entries USING btree (approved_by);
CREATE INDEX idx_hygiene_stock_entries_created_by ON public.hygiene_stock_entries USING btree (created_by);
CREATE INDEX idx_hygiene_stock_entries_hospital_id ON public.hygiene_stock_entries USING btree (hospital_id);
CREATE INDEX idx_hygiene_stock_entries_supplier_id ON public.hygiene_stock_entries USING btree (supplier_id);
CREATE INDEX idx_hygiene_stock_entry_items_entry_id ON public.hygiene_stock_entry_items USING btree (entry_id);
CREATE INDEX idx_hygiene_stock_entry_items_location_id ON public.hygiene_stock_entry_items USING btree (location_id);
CREATE INDEX idx_hygiene_stock_entry_items_product_id ON public.hygiene_stock_entry_items USING btree (product_id);
CREATE INDEX idx_hygiene_stock_locations_hospital_id ON public.hygiene_stock_locations USING btree (hospital_id);
CREATE INDEX idx_hygiene_stock_movements_created_by ON public.hygiene_stock_movements USING btree (created_by);
CREATE INDEX idx_hygiene_stock_movements_hospital_id ON public.hygiene_stock_movements USING btree (hospital_id);
CREATE INDEX idx_hygiene_stock_movements_product_id ON public.hygiene_stock_movements USING btree (product_id);
CREATE INDEX idx_hygiene_suppliers_hospital_id ON public.hygiene_suppliers USING btree (hospital_id);

-- ── Segurança por linha (RLS) ───────────────────────────────────

ALTER TABLE public.hygiene_abc_classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_audit_event_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_audit_template_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_audit_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_cleaning_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_cleaning_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_environmental_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_logistic_params ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_monthly_consumption ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_monthly_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_monthly_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_nonconformities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_pdf_import_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_pdf_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_resupply_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_sector_request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_sector_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_stock_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_stock_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_stock_entry_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_stock_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_suppliers ENABLE ROW LEVEL SECURITY;

-- ── Regras de acesso (políticas) ────────────────────────────────

CREATE POLICY habc_ins ON public.hygiene_abc_classifications AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY habc_sel ON public.hygiene_abc_classifications AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY habc_upd ON public.hygiene_abc_classifications AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_audit_event_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_audit_events e
  WHERE ((e.id = hygiene_audit_event_items.event_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_audit_events e
  WHERE ((e.id = hygiene_audit_event_items.event_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_audit_event_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_audit_events e
  WHERE ((e.id = hygiene_audit_event_items.event_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "ler (consolidada)" ON public.hygiene_audit_event_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_audit_events e
  WHERE ((e.id = hygiene_audit_event_items.event_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_audit_events AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_audit_events AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_audit_events AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_audit_template_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_audit_templates t
  WHERE ((t.id = hygiene_audit_template_items.template_id) AND (t.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_audit_templates t
  WHERE ((t.id = hygiene_audit_template_items.template_id) AND (t.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_audit_template_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_audit_templates t
  WHERE ((t.id = hygiene_audit_template_items.template_id) AND (t.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "ler (consolidada)" ON public.hygiene_audit_template_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_audit_templates t
  WHERE ((t.id = hygiene_audit_template_items.template_id) AND (t.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_audit_templates AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_audit_templates AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_audit_templates AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_cleaning_executions AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_cleaning_executions AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_cleaning_executions AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_cleaning_schedules AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_cleaning_schedules AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_cleaning_schedules AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_environmental_equipment AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_environmental_equipment AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_environmental_equipment AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_logistic_params AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_logistic_params AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_logistic_params AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_monthly_consumption AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_monthly_consumption AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_monthly_consumption AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_monthly_order_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_monthly_orders o
  WHERE ((o.id = hygiene_monthly_order_items.order_id) AND (o.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_monthly_orders o
  WHERE ((o.id = hygiene_monthly_order_items.order_id) AND (o.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_monthly_order_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_monthly_orders o
  WHERE ((o.id = hygiene_monthly_order_items.order_id) AND (o.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "ler (consolidada)" ON public.hygiene_monthly_order_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_monthly_orders o
  WHERE ((o.id = hygiene_monthly_order_items.order_id) AND (o.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_monthly_orders AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_monthly_orders AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_monthly_orders AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_nonconformities AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_nonconformities AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_nonconformities AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_notifications AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_notifications AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_notifications AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpii_ins ON public.hygiene_pdf_import_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_pdf_import_jobs j
  WHERE ((j.id = hygiene_pdf_import_items.job_id) AND (j.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY hpii_sel ON public.hygiene_pdf_import_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_pdf_import_jobs j
  WHERE ((j.id = hygiene_pdf_import_items.job_id) AND (j.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY hpii_upd ON public.hygiene_pdf_import_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_pdf_import_jobs j
  WHERE ((j.id = hygiene_pdf_import_items.job_id) AND (j.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY hpij_ins ON public.hygiene_pdf_import_jobs AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpij_sel ON public.hygiene_pdf_import_jobs AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpij_upd ON public.hygiene_pdf_import_jobs AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpc_ins ON public.hygiene_product_categories AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpc_sel ON public.hygiene_product_categories AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hpc_upd ON public.hygiene_product_categories AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_products AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_products AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_products AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hrs_ins ON public.hygiene_resupply_snapshots AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hrs_sel ON public.hygiene_resupply_snapshots AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY hrs_upd ON public.hygiene_resupply_snapshots AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_sector_request_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_sector_requests r
  WHERE ((r.id = hygiene_sector_request_items.request_id) AND (r.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_sector_requests r
  WHERE ((r.id = hygiene_sector_request_items.request_id) AND (r.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_sector_request_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_sector_requests r
  WHERE ((r.id = hygiene_sector_request_items.request_id) AND (r.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "ler (consolidada)" ON public.hygiene_sector_request_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_sector_requests r
  WHERE ((r.id = hygiene_sector_request_items.request_id) AND (r.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_sector_requests AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_sector_requests AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_sector_requests AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_stock_adjustments AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_stock_adjustments AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_stock_adjustments AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_stock_entries AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_stock_entries AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_stock_entries AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_stock_entry_items AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_stock_entries e
  WHERE ((e.id = hygiene_stock_entry_items.entry_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_stock_entries e
  WHERE ((e.id = hygiene_stock_entry_items.entry_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_stock_entry_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM hygiene_stock_entries e
  WHERE ((e.id = hygiene_stock_entry_items.entry_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "ler (consolidada)" ON public.hygiene_stock_entry_items AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM hygiene_stock_entries e
  WHERE ((e.id = hygiene_stock_entry_items.entry_id) AND (e.hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))))));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_stock_locations AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_stock_locations AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_stock_locations AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_stock_movements AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_stock_movements AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_stock_movements AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "atualizar (consolidada)" ON public.hygiene_suppliers AS PERMISSIVE FOR UPDATE TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids))) WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "inserir (consolidada)" ON public.hygiene_suppliers AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));
CREATE POLICY "ler (consolidada)" ON public.hygiene_suppliers AS PERMISSIVE FOR SELECT TO authenticated USING ((hospital_id IN ( SELECT get_user_hospital_ids(( SELECT auth.uid() AS uid)) AS get_user_hospital_ids)));

-- ── Permissões ──────────────────────────────────────────────────

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_abc_classifications TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_abc_classifications TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_abc_classifications TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_event_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_event_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_event_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_events TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_events TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_events TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_template_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_template_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_template_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_templates TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_templates TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_audit_templates TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_executions TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_executions TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_executions TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_schedules TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_schedules TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_cleaning_schedules TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_environmental_equipment TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_environmental_equipment TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_environmental_equipment TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_logistic_params TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_logistic_params TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_logistic_params TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_consumption TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_consumption TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_consumption TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_order_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_order_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_order_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_orders TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_orders TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_monthly_orders TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_nonconformities TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_nonconformities TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_nonconformities TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_notifications TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_notifications TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_notifications TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_jobs TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_jobs TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_pdf_import_jobs TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_product_categories TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_product_categories TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_product_categories TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_products TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_products TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_products TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_resupply_snapshots TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_resupply_snapshots TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_resupply_snapshots TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_request_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_request_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_request_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_requests TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_requests TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_sector_requests TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_adjustments TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_adjustments TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_adjustments TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entries TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entries TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entries TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entry_items TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entry_items TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_entry_items TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_locations TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_locations TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_locations TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_movements TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_movements TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_stock_movements TO service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_suppliers TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_suppliers TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.hygiene_suppliers TO service_role;

-- ── Cartão do Marketplace ───────────────────────────────────────

INSERT INTO public.marketplace_tools SELECT * FROM jsonb_populate_record(NULL::public.marketplace_tools, '{"id": "higiene-logistica", "name": "Higiene e Logística", "price": "Gratuito", "route": "/hygiene-logistics/dashboard", "author": "IRASControl", "rating": 5.00, "is_free": true, "version": "1.0.0", "category": "Operacional", "features": ["Controle de estoque de materiais de limpeza", "Pedido mensal automatizado com base no CMM", "Matriz de ressuprimento por setor", "Curva ABC de produtos", "Gráfico dente-de-serra com ponto de pedido", "Entrada e saída de estoque por setor", "Inventário de equipamentos de limpeza", "Agenda de limpeza por setor", "Auditoria de limpeza com checklist", "Registro e acompanhamento de não conformidades", "Relatórios e exportações em Excel", "Grade de valores (cotação DBS)"], "downloads": 0, "icon_name": "Truck", "created_at": "2026-08-25T14:34:06.983475+00:00", "description": "Gestão completa de materiais de limpeza e logística hospitalar. Controle estoque, pedidos mensais, curva ABC, ponto de pedido (dente-de-serra), auditoria de limpeza e não conformidades — tudo integrado por hospital.", "recommended_for": null}') ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
