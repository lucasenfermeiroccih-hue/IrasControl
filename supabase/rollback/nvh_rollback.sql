-- Desfaz 20261230194947_nvh_modulo.sql e 20261230210000_nvh_livro.sql. APAGA TODOS OS DADOS DO NVH: exporte antes.
DROP TABLE IF EXISTS public.nvh_book, public.nvh_audit_log, public.nvh_tasks, public.nvh_weeks, public.nvh_rabies, public.nvh_traffic,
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
