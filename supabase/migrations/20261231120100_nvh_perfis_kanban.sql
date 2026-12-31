-- Perfis do NVH (técnica de enfermagem e coordenação), quadro Kanban e registro da busca ativa.
SET lock_timeout = '10s';

-- ---------------------------------------------------------------------
-- 1. O que cada perfil faz no NVH
-- ---------------------------------------------------------------------
-- Quem é SÓ técnica do NVH. Quem tem também outro perfil (ex.: enfermeira da CCIH) não fica restrito.
CREATE FUNCTION public.nvh_restrito() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(bool_or(r.role::text = 'nurse_tech_nvh') AND bool_and(r.role::text IN ('nurse_tech_nvh', 'viewer')), false)
    FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid());
$$;
REVOKE ALL ON FUNCTION public.nvh_restrito() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nvh_restrito() TO authenticated;

-- O perfil já traz as permissões; uma negação feita à mão na tela de Permissões continua valendo.
CREATE OR REPLACE FUNCTION public.nvh_can(p_hospital uuid, p_perm text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR p_hospital IS NULL THEN RETURN false; END IF;
  IF public.nvh_is_admin(p_hospital) THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.hospital_users hu WHERE hu.hospital_id = p_hospital
                   AND hu.user_id = v_uid AND coalesce(hu.is_active, true)) THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = v_uid
               AND ((r.role::text = 'coordinator_nvh' AND p_perm IN ('nvh.view', 'nvh.edit', 'nvh.ccih', 'nvh.admin', 'nvh.painel'))
                 OR (r.role::text = 'nurse_tech_nvh' AND p_perm IN ('nvh.view', 'nvh.edit', 'nvh.painel'))))
     AND NOT EXISTS (SELECT 1 FROM public.user_direct_permissions d WHERE d.user_id = v_uid AND d.hospital_id = p_hospital
                       AND d.permission_key = p_perm AND d.granted = false) THEN
    RETURN true;
  END IF;
  IF public.user_has_permission(v_uid, p_hospital, p_perm) THEN RETURN true; END IF;
  RETURN p_perm IN ('nvh.view', 'nvh.painel') AND (public.user_has_permission(v_uid, p_hospital, 'nvh.edit')
                               OR public.user_has_permission(v_uid, p_hospital, 'nvh.admin')
                               OR (p_perm = 'nvh.painel' AND public.user_has_permission(v_uid, p_hospital, 'nvh.view')));
END $$;

-- ---------------------------------------------------------------------
-- 2. A técnica do NVH não lê nem grava nada fora do NVH
-- ---------------------------------------------------------------------
-- Política restritiva: soma-se às que já existem e não muda nada para os outros perfis.
-- ATENÇÃO: tabela nova fora do NVH precisa desta política também (supabase/tests/nvh/70_teste_perfis.sql mostra como conferir).
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity AND c.relname NOT LIKE 'nvh\_%'
              -- a moldura do sistema: quem é a pessoa, em que hospital está e o que está ativo
              AND c.relname NOT IN ('hospitals', 'hospital_users', 'hospital_logos', 'profiles', 'user_roles', 'app_settings', 'hospital_tool_installations',
                'marketplace_tools', 'permission_catalog', 'hospital_roles', 'role_permissions', 'user_hospital_roles', 'user_direct_permissions') LOOP
    EXECUTE format('CREATE POLICY nvh_restrito ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT (SELECT public.nvh_restrito())) WITH CHECK (NOT (SELECT public.nvh_restrito()))', t);
  END LOOP;
END $$;
-- vê o que está instalado, mas não instala nem retira módulo
CREATE POLICY nvh_restrito_inc ON public.hospital_tool_installations AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT (SELECT public.nvh_restrito()));
CREATE POLICY nvh_restrito_alt ON public.hospital_tool_installations AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT (SELECT public.nvh_restrito()));
CREATE POLICY nvh_restrito_exc ON public.hospital_tool_installations AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT (SELECT public.nvh_restrito()));
-- arquivos: só a própria foto e o logotipo do hospital
CREATE POLICY nvh_restrito ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING (bucket_id IN ('avatars', 'hospital-logos') OR NOT (SELECT public.nvh_restrito()))
  WITH CHECK (bucket_id IN ('avatars', 'hospital-logos') OR NOT (SELECT public.nvh_restrito()));

-- Funções que leem por cima das políticas também precisam recusar. O corpo de cada uma fica como está, com a trava a mais.
DO $$
DECLARE x record; f regprocedure; a text; b text;
BEGIN
  FOR x IN SELECT * FROM (VALUES
      ('public.dashboard_audit_summary(uuid)', E'  IF NOT (\n    p_hospital_id IN', E'  IF public.nvh_restrito() OR NOT (\n    p_hospital_id IN'),
      ('public.gamificacao_eventos(uuid,date,date,uuid)', 'IF v_uid IS NULL THEN', 'IF v_uid IS NULL OR public.nvh_restrito() THEN'),
      ('public.user_has_hospital(uuid)', 'and hu.is_active = true', 'and hu.is_active = true and not public.nvh_restrito()')) v(fn, de, para) LOOP
    f := to_regprocedure(x.fn);
    IF f IS NULL THEN RAISE EXCEPTION 'Função % não encontrada', x.fn; END IF;
    a := pg_get_functiondef(f); b := replace(a, x.de, x.para);
    IF a = b THEN RAISE EXCEPTION 'Não achei onde pôr a trava em %', x.fn; END IF;
    EXECUTE b;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 3. Kanban: a mesma tarefa da Rotina, com etapa, prioridade e atalho
-- ---------------------------------------------------------------------
ALTER TABLE public.nvh_tasks
  ADD COLUMN etapa text NOT NULL DEFAULT 'a_fazer' CHECK (etapa IN ('a_fazer', 'andamento', 'aguardando', 'feito')),
  ADD COLUMN prioridade text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa', 'normal', 'alta', 'urgente')),
  ADD COLUMN link text CHECK (link ~ '^/nvh(/|$)');
UPDATE public.nvh_tasks SET etapa = 'feito' WHERE feita_em IS NOT NULL;

-- Concluir na Rotina leva o cartão para "Feito"; mover o cartão conclui (ou reabre) a tarefa.
CREATE OR REPLACE FUNCTION public.nvh_tg_task() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.etapa = 'feito' OR NEW.feita_em IS NOT NULL THEN NEW.etapa := 'feito'; NEW.feita_em := now(); NEW.feita_por := auth.uid();
    ELSE NEW.feita_por := NULL; END IF;
    RETURN NEW;
  END IF;
  IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa THEN
    IF NEW.feita_em IS NOT NULL AND OLD.feita_em IS NULL THEN NEW.etapa := 'feito';
    ELSIF NEW.feita_em IS NULL AND OLD.feita_em IS NOT NULL THEN NEW.etapa := 'a_fazer'; END IF;
  END IF;
  IF NEW.etapa <> 'feito' THEN NEW.feita_em := NULL; NEW.feita_por := NULL;
  ELSIF OLD.etapa <> 'feito' THEN NEW.feita_em := now(); NEW.feita_por := auth.uid();
  ELSE NEW.feita_em := OLD.feita_em; NEW.feita_por := OLD.feita_por; END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.nvh_tg_task_next() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v date;
BEGIN
  IF NEW.repete = 'nao' OR NEW.feita_em IS NULL OR OLD.feita_em IS NOT NULL THEN RETURN NULL; END IF;
  v := CASE NEW.repete WHEN 'semanal' THEN NEW.vence + 7 ELSE (NEW.vence + interval '1 month')::date END;
  IF NOT EXISTS (SELECT 1 FROM public.nvh_tasks t WHERE t.hospital_id = NEW.hospital_id AND t.titulo = NEW.titulo AND t.vence = v) THEN
    INSERT INTO public.nvh_tasks (hospital_id, titulo, detalhe, responsavel, vence, repete, prioridade, link)
    VALUES (NEW.hospital_id, NEW.titulo, NEW.detalhe, NEW.responsavel, v, NEW.repete, NEW.prioridade, NEW.link);
  END IF;
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------
-- 4. Busca ativa: onde o núcleo procurou casos, quantos prontuários viu e o que achou
-- ---------------------------------------------------------------------
CREATE TABLE public.nvh_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  data date NOT NULL, fonte text NOT NULL CHECK (length(btrim(fonte)) >= 2),
  revisados int CHECK (revisados BETWEEN 0 AND 100000), achados int NOT NULL DEFAULT 0 CHECK (achados BETWEEN 0 AND 100000),
  notificados int NOT NULL DEFAULT 0 CHECK (notificados >= 0 AND notificados <= achados),
  responsavel text, observacao text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (revisados IS NULL OR achados <= revisados));
CREATE INDEX nvh_rounds_data ON public.nvh_rounds (hospital_id, data);
CREATE TRIGGER a_base BEFORE INSERT OR UPDATE ON public.nvh_rounds FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_base();
CREATE TRIGGER z_audit AFTER INSERT OR UPDATE OR DELETE ON public.nvh_rounds FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_audit();
ALTER TABLE public.nvh_rounds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nvh_rounds FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nvh_rounds TO authenticated;
CREATE POLICY ver ON public.nvh_rounds FOR SELECT TO authenticated USING (public.nvh_can(hospital_id, 'nvh.view'));
CREATE POLICY criar ON public.nvh_rounds FOR INSERT TO authenticated WITH CHECK (public.nvh_can(hospital_id, 'nvh.edit'));
CREATE POLICY alterar ON public.nvh_rounds FOR UPDATE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.edit')) WITH CHECK (public.nvh_can(hospital_id, 'nvh.edit'));
CREATE POLICY excluir ON public.nvh_rounds FOR DELETE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.edit'));

-- Só números, para os painéis da direção
CREATE FUNCTION public.nvh_painel_busca(p_hospital uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.painel') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('data', r.data, 'fonte', r.fonte, 'revisados', r.revisados, 'achados', r.achados, 'notificados', r.notificados) ORDER BY r.data), '[]'::jsonb)
            FROM public.nvh_rounds r WHERE r.hospital_id = p_hospital);
END $$;
REVOKE ALL ON FUNCTION public.nvh_painel_busca(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nvh_painel_busca(uuid) TO authenticated;
RESET lock_timeout;
