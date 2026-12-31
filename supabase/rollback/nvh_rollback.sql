-- Desfaz todas as migrações *_nvh_*.sql. APAGA TODOS OS DADOS DO NVH: exporte antes.
-- Quem só tinha perfil do NVH deixa de ter perfil (os dois valores continuam no enum app_role: o PostgreSQL não os retira).
-- ATENÇÃO: sem a trava, um vínculo ativo volta a ler a CCIH. Por isso o vínculo de quem era só técnica do NVH é apagado aqui.
DELETE FROM public.hospital_users hu USING public.user_roles r WHERE r.user_id = hu.user_id AND r.role::text = 'nurse_tech_nvh'
  AND NOT EXISTS (SELECT 1 FROM public.user_roles o WHERE o.user_id = hu.user_id AND o.role::text NOT IN ('nurse_tech_nvh', 'viewer'));
DELETE FROM public.user_roles WHERE role::text IN ('nurse_tech_nvh', 'coordinator_nvh');
DO $$
DECLARE p record; x record;
BEGIN
  FOR p IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE policyname LIKE 'nvh\_restrito%' LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
  FOR x IN SELECT * FROM (VALUES ('public.dashboard_audit_summary(uuid)', 'public.nvh_restrito() OR NOT (', 'NOT ('),
      ('public.gamificacao_eventos(uuid,date,date,uuid)', ' OR public.nvh_restrito()', ''), ('public.user_has_hospital(uuid)', ' and not public.nvh_restrito()', '')) v(fn, de, para) LOOP
    IF to_regprocedure(x.fn) IS NOT NULL THEN EXECUTE replace(pg_get_functiondef(to_regprocedure(x.fn)), x.de, x.para); END IF;
  END LOOP;
END $$;
DROP TABLE IF EXISTS public.nvh_rounds, public.nvh_book, public.nvh_audit_log, public.nvh_tasks, public.nvh_weeks, public.nvh_rabies, public.nvh_traffic,
  public.nvh_samples, public.nvh_notifications, public.nvh_patients, public.nvh_stamps, public.nvh_settings;
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname LIKE 'nvh\_%' LOOP
    EXECUTE format('DROP FUNCTION %s', f);
  END LOOP;
END $$;
DELETE FROM public.hospital_tool_installations WHERE tool_id = 'nvh';
DELETE FROM public.marketplace_tools WHERE id = 'nvh';
DELETE FROM public.user_direct_permissions WHERE permission_key LIKE 'nvh.%';
DELETE FROM public.role_permissions WHERE permission_key LIKE 'nvh.%';
DELETE FROM public.permission_catalog WHERE key LIKE 'nvh.%';
