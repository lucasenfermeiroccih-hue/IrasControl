-- O que existe em produção fora do NVH e a migração dos perfis toca (só para teste).
CREATE TABLE public.audits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id uuid, total_items int DEFAULT 0);
ALTER TABLE public.audits ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audits TO authenticated;
CREATE POLICY membros ON public.audits FOR ALL TO authenticated USING (hospital_id IN (SELECT public.get_user_hospital_ids(auth.uid())));
ALTER TABLE public.hospital_tool_installations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hospital_tool_installations TO authenticated;
CREATE POLICY membros ON public.hospital_tool_installations FOR ALL TO authenticated USING (hospital_id IN (SELECT public.get_user_hospital_ids(auth.uid())));
INSERT INTO storage.buckets (id, name) VALUES ('audit-photos', 'audit-photos'), ('avatars', 'avatars');
CREATE POLICY membros ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE FUNCTION public.dashboard_audit_summary(p_hospital_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT (
    p_hospital_id IN (SELECT public.get_user_hospital_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin'::app_role)
  ) THEN
    RAISE EXCEPTION 'Acesso negado ao hospital %', p_hospital_id USING ERRCODE = '42501';
  END IF;
  RETURN '{}'::jsonb;
END;
$function$;
CREATE FUNCTION public.gamificacao_eventos(p_hospital uuid, p_inicio date, p_fim date, p_usuario uuid DEFAULT NULL::uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501';
  END IF;
  RETURN '{}'::jsonb;
END;
$function$;
CREATE FUNCTION public.user_has_hospital(p_hospital_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  select exists (
    select 1
    from public.hospital_users hu
    where hu.hospital_id = p_hospital_id
      and hu.user_id = auth.uid()
      and hu.is_active = true
  );
$function$;
CREATE TABLE teste.originais AS SELECT p.proname, pg_get_functiondef(p.oid) d FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('dashboard_audit_summary', 'gamificacao_eventos', 'user_has_hospital');
