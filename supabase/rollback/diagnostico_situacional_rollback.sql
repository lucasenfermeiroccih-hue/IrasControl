-- =====================================================================
-- ROLLBACK do módulo Diagnóstico Situacional (migrações 20261203130000,
-- 20261203131000, 20261203132000, 20261203140000 e 20261204100000).
--
-- APAGA TODOS OS DADOS DO MÓDULO. Antes de rodar:
--   1) prefira desligar o módulo (diagnosis_module_installations.is_active = false
--      e hospital_tool_installations.is_active = false) — isso esconde o menu
--      sem perder nada;
--   2) se for mesmo remover, exporte os relatórios/ciclos que quiser guardar;
--   3) esvazie a pasta do bucket diagnosis-evidence pelo painel de Storage
--      (o Supabase não deixa apagar arquivos por SQL). Este script recusa
--      continuar se ainda houver arquivos no bucket.
-- Não mexe em nenhuma tabela de outro módulo além de remover as linhas
-- diagnosis.* do permission_catalog e o cartão do Marketplace.
-- =====================================================================
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'diagnosis-evidence') THEN
    RAISE EXCEPTION 'esvazie o bucket diagnosis-evidence pelo painel antes do rollback';
  END IF;
END $$;

DROP POLICY IF EXISTS "diagnosis_evidence_select" ON storage.objects;
DROP POLICY IF EXISTS "diagnosis_evidence_insert" ON storage.objects;
DROP POLICY IF EXISTS "diagnosis_evidence_delete" ON storage.objects;
DELETE FROM storage.buckets WHERE id = 'diagnosis-evidence';

DELETE FROM public.hospital_tool_installations WHERE tool_id = 'diagnostico-situacional';
DELETE FROM public.marketplace_tools WHERE id = 'diagnostico-situacional';
-- permissões diretas/de papel com chaves diagnosis.* caem junto (ON DELETE CASCADE)
DELETE FROM public.permission_catalog WHERE key LIKE 'diagnosis.%';

-- Gatilhos de imutabilidade impediriam apagar linhas; DROP TABLE não passa por eles.
DROP TABLE IF EXISTS
  public.diagnosis_ai_analyses,
  public.diagnosis_photos,
  public.diagnosis_sync_mutations,
  public.diagnosis_audit_log,
  public.diagnosis_alerts,
  public.diagnosis_comments,
  public.diagnosis_action_updates,
  public.diagnosis_action_plans,
  public.diagnosis_risks,
  public.diagnosis_validations,
  public.diagnosis_reviews,
  public.diagnosis_evidences,
  public.diagnosis_responses,
  public.diagnosis_cycle_requirements,
  public.diagnosis_cycle_members,
  public.diagnosis_cycle_environments,
  public.diagnosis_cycle_sectors,
  public.diagnosis_cycles,
  public.diagnosis_requirements,
  public.diagnosis_applicability_groups,
  public.diagnosis_template_sectors,
  public.diagnosis_domains,
  public.diagnosis_templates,
  public.diagnosis_module_installations
CASCADE;

-- Todas as funções do módulo (prefixo diagnosis_)
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname LIKE 'diagnosis\_%' LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', f.sig);
  END LOOP;
END $$;

COMMIT;
