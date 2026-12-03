-- =====================================================================
-- Remove o Módulo Higiene & Logística (limpeza) — 03/12/2026.
--
-- As telas (/hygiene-logistics/*) saíram do sistema; um módulo novo de
-- limpeza vai substituí-lo. Remove:
--   1) o cartão "Higiene e Logística" do Marketplace (nenhum hospital o tinha
--      instalado; hospital_tool_installations tem ON DELETE CASCADE);
--   2) as 27 tabelas do módulo, criadas em 18/08/2026 (migrações
--      modulo_higiene_estoque_tables e modulo_higiene_tabelas). Todas vazias,
--      sem uso no código e sem dependências de outras tabelas.
-- NÃO remove public.hygiene_consumption_records: é da auditoria de consumo de
-- produtos de higienização das mãos (indicadores e gamificação).
-- Por segurança, para tudo se alguma das tabelas tiver dados.
-- Para trazer o módulo de volta: supabase/restauracao/modulo_higiene_logistica.sql
-- e docs/restaurar-modulo-higiene-logistica.md.
-- =====================================================================

DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'hygiene_abc_classifications', 'hygiene_audit_event_items', 'hygiene_audit_events',
    'hygiene_audit_template_items', 'hygiene_audit_templates', 'hygiene_cleaning_executions',
    'hygiene_cleaning_schedules', 'hygiene_environmental_equipment', 'hygiene_logistic_params',
    'hygiene_monthly_consumption', 'hygiene_monthly_order_items', 'hygiene_monthly_orders',
    'hygiene_nonconformities', 'hygiene_notifications', 'hygiene_pdf_import_items',
    'hygiene_pdf_import_jobs', 'hygiene_product_categories', 'hygiene_products',
    'hygiene_resupply_snapshots', 'hygiene_sector_request_items', 'hygiene_sector_requests',
    'hygiene_stock_adjustments', 'hygiene_stock_entries', 'hygiene_stock_entry_items',
    'hygiene_stock_locations', 'hygiene_stock_movements', 'hygiene_suppliers'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
      IF n > 0 THEN
        RAISE EXCEPTION 'public.% tem % registro(s); nada foi removido', t, n;
      END IF;
    END IF;
  END LOOP;
END $$;

DELETE FROM public.marketplace_tools WHERE id = 'higiene-logistica';

DROP TABLE IF EXISTS
  public.hygiene_abc_classifications, public.hygiene_audit_event_items, public.hygiene_audit_events,
  public.hygiene_audit_template_items, public.hygiene_audit_templates, public.hygiene_cleaning_executions,
  public.hygiene_cleaning_schedules, public.hygiene_environmental_equipment, public.hygiene_logistic_params,
  public.hygiene_monthly_consumption, public.hygiene_monthly_order_items, public.hygiene_monthly_orders,
  public.hygiene_nonconformities, public.hygiene_notifications, public.hygiene_pdf_import_items,
  public.hygiene_pdf_import_jobs, public.hygiene_product_categories, public.hygiene_products,
  public.hygiene_resupply_snapshots, public.hygiene_sector_request_items, public.hygiene_sector_requests,
  public.hygiene_stock_adjustments, public.hygiene_stock_entries, public.hygiene_stock_entry_items,
  public.hygiene_stock_locations, public.hygiene_stock_movements, public.hygiene_suppliers;
