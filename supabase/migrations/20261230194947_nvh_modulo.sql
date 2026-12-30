-- =====================================================================
-- Módulo NVH: Núcleo de Vigilância Hospitalar
-- Pacientes, SINAN, GAL/LACEN, trânsito, antirrábico, semanas
-- epidemiológicas, rotina, compartilhamento com a CCIH e histórico.
-- Reversão: supabase/rollback/nvh_rollback.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Catálogo: permissões e Marketplace
-- ---------------------------------------------------------------------
INSERT INTO public.permission_catalog (key, label, description, permission_group) VALUES
  ('nvh.view',  'Ver o NVH',               'Abrir o módulo e consultar pacientes, SINAN, GAL e rotina', 'NVH'),
  ('nvh.edit',  'Registrar no NVH',        'Preencher SINAN, amostras, trânsito, antirrábico e rotina', 'NVH'),
  ('nvh.ccih',  'Casos do NVH para a CCIH', 'Ver e dar ciência nos casos que o NVH compartilhou',        'NVH'),
  ('nvh.admin', 'Configurar o NVH',        'Dados da unidade e reabertura de semana epidemiológica',    'NVH')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.marketplace_tools (id, name, description, category, icon_name, route, version, author, price,
  is_free, features, downloads, rating)
VALUES ('nvh', 'NVH: Vigilância Hospitalar',
  'Núcleo de Vigilância Hospitalar: fichas do SINAN preenchidas no PDF oficial com carimbo, controle de amostras do GAL/LACEN, acidentes de trânsito, atendimento antirrábico, semanas epidemiológicas, rotina do núcleo e casos compartilhados com a CCIH.',
  'Gestão', 'ClipboardList', '/nvh', '1.0.0', 'IRASControl', 'Gratuito', true,
  '["52 fichas oficiais do SINAN","Carimbo do profissional na ficha","Controle de amostras por número do GAL","Formulário estadual de trânsito pré-preenchido","Esquema antirrábico com datas das doses","Calendário e fechamento de semanas epidemiológicas","Conferência de pendências","Histórico de alterações"]'::jsonb,
  0, 5)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Acesso
-- ---------------------------------------------------------------------
CREATE FUNCTION public.nvh_is_admin(p_hospital uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND (
    public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)
    OR public.is_hospital_admin(p_hospital)
    OR (public.has_role((SELECT auth.uid()), 'hospital_admin'::public.app_role)
        AND EXISTS (SELECT 1 FROM public.hospital_users hu
                    WHERE hu.hospital_id = p_hospital AND hu.user_id = (SELECT auth.uid())
                      AND coalesce(hu.is_active, true))));
$$;

-- Permissão no hospital. nvh.edit e nvh.admin incluem nvh.view.
CREATE FUNCTION public.nvh_can(p_hospital uuid, p_perm text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR p_hospital IS NULL THEN RETURN false; END IF;
  IF public.nvh_is_admin(p_hospital) THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.hospital_users hu WHERE hu.hospital_id = p_hospital
                   AND hu.user_id = v_uid AND coalesce(hu.is_active, true)) THEN
    RETURN false;
  END IF;
  IF public.user_has_permission(v_uid, p_hospital, p_perm) THEN RETURN true; END IF;
  RETURN p_perm = 'nvh.view' AND (public.user_has_permission(v_uid, p_hospital, 'nvh.edit')
                               OR public.user_has_permission(v_uid, p_hospital, 'nvh.admin'));
END $$;

CREATE FUNCTION public.nvh_my_access(p_hospital uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'admin', public.nvh_is_admin(p_hospital),
    'installed', EXISTS (SELECT 1 FROM public.hospital_tool_installations i
                         WHERE i.hospital_id = p_hospital AND i.tool_id = 'nvh' AND i.is_active),
    'permissions', (SELECT coalesce(jsonb_agg(k), '[]'::jsonb)
                    FROM unnest(ARRAY['nvh.view','nvh.edit','nvh.ccih','nvh.admin']) k WHERE public.nvh_can(p_hospital, k)));
$$;

CREATE FUNCTION public.nvh_install(p_hospital uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_is_admin(p_hospital) THEN RAISE EXCEPTION 'Somente o administrador do hospital ativa o módulo'; END IF;
  UPDATE public.hospital_tool_installations SET is_active = true WHERE hospital_id = p_hospital AND tool_id = 'nvh';
  IF NOT FOUND THEN
    INSERT INTO public.hospital_tool_installations (hospital_id, tool_id, installed_by, is_active)
    VALUES (p_hospital, 'nvh', auth.uid(), true);
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. Semana epidemiológica (domingo a sábado; SE 01 tem 4+ dias em janeiro)
-- ---------------------------------------------------------------------
CREATE FUNCTION public.nvh_epi_week(p_date date, OUT epi_year int, OUT epi_week int)
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT extract(year FROM q)::int, ((extract(doy FROM q)::int - 1) / 7) + 1
  FROM (SELECT p_date - extract(dow FROM p_date)::int + 3 AS q) s;
$$;

-- ---------------------------------------------------------------------
-- 4. Tabelas
-- ---------------------------------------------------------------------
CREATE TABLE public.nvh_settings (
  hospital_id uuid PRIMARY KEY REFERENCES public.hospitals(id) ON DELETE CASCADE,
  unidade text, cnes text CHECK (cnes ~ '^\d{7}$'), uf text NOT NULL DEFAULT 'RJ', municipio text,
  municipio_ibge text CHECK (municipio_ibge ~ '^\d{6,7}$'), email text,
  gal_url text CHECK (gal_url ~ '^https?://'),
  updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid);

-- Carimbo: cada profissional só enxerga e usa o seu
CREATE TABLE public.nvh_stamps (
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL CHECK (length(btrim(nome)) >= 3), funcao text NOT NULL, registro text,
  imagem text CHECK (imagem IS NULL OR (imagem ~ '^data:image/(png|jpeg);base64,' AND length(imagem) <= 400000)),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (hospital_id, user_id));

CREATE TABLE public.nvh_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  hospital_patient_id uuid,
  nome text NOT NULL CHECK (length(btrim(nome)) >= 3), prontuario text, nascimento date,
  idade int CHECK (idade BETWEEN 0 AND 999), idade_unidade text CHECK (idade_unidade IN ('1','2','3','4')),
  sexo text CHECK (sexo IN ('M','F','I')), gestante text CHECK (gestante IN ('1','2','3','4','5','6','9')),
  raca text CHECK (raca IN ('1','2','3','4','5','9')), escolaridade text, cns text, mae text, telefone text, ocupacao text,
  uf text, municipio text, municipio_ibge text, distrito text, bairro text, logradouro text, numero text, complemento text,
  referencia text, cep text, zona text CHECK (zona IN ('1','2','3','9')), pais text, observacoes text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, hospital_id));
CREATE INDEX nvh_patients_nome ON public.nvh_patients (hospital_id, nome);

CREATE TABLE public.nvh_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_id uuid, agravo_id text NOT NULL, agravo text NOT NULL, cid text, arquivo text NOT NULL,
  prazo text NOT NULL DEFAULT 'semanal' CHECK (prazo IN ('imediato','semanal','depende')),
  data_notificacao date NOT NULL, data_sintomas date, epi_year int NOT NULL, epi_week int NOT NULL,
  detectado_em timestamptz NOT NULL DEFAULT now(), detectado_como text, setor text,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','pronta','enviada','encerrada','cancelada')),
  numero_sinan text, enviada_em timestamptz, recibo text, encerrada_em date, cancelada_motivo text,
  respostas jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(respostas) = 'object'), observacoes text,
  carimbo jsonb, carimbada_por uuid, carimbada_em timestamptz,
  ccih boolean NOT NULL DEFAULT false, ccih_nota text, ccih_ciente_por uuid, ccih_ciente_em timestamptz, ccih_retorno text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (patient_id, hospital_id) REFERENCES public.nvh_patients (id, hospital_id),
  UNIQUE (id, hospital_id),
  CHECK (status <> 'cancelada' OR length(btrim(coalesce(cancelada_motivo, ''))) >= 5));
CREATE INDEX nvh_notifications_semana ON public.nvh_notifications (hospital_id, epi_year, epi_week);
CREATE INDEX nvh_notifications_paciente ON public.nvh_notifications (patient_id);

-- Uma linha por exame: a mesma requisição do GAL pode ter vários exames
CREATE TABLE public.nvh_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL, notification_id uuid,
  data_notificacao date, gal text, exame text NOT NULL, material text, municipio text,
  internacao text CHECK (internacao IN ('internado','ambulatorio','nao')), internacao_data date,
  coleta date, envio date, envio_recibo text, liberacao date, resultado text,
  rejeitada_motivo text, alta date, desfecho text CHECK (desfecho IN ('alta','obito','transferencia')), observacoes text,
  cancelada boolean NOT NULL DEFAULT false, justificativa text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (patient_id, hospital_id) REFERENCES public.nvh_patients (id, hospital_id),
  FOREIGN KEY (notification_id, hospital_id) REFERENCES public.nvh_notifications (id, hospital_id),
  CHECK (envio IS NULL OR coleta IS NULL OR envio >= coleta),
  CHECK (liberacao IS NULL OR coleta IS NULL OR liberacao >= coleta));
CREATE INDEX nvh_samples_gal ON public.nvh_samples (hospital_id, gal);
CREATE INDEX nvh_samples_paciente ON public.nvh_samples (patient_id);
CREATE INDEX nvh_samples_notificacao ON public.nvh_samples (notification_id);
CREATE UNIQUE INDEX nvh_samples_unica ON public.nvh_samples (hospital_id, gal, lower(btrim(exame)))
  WHERE gal IS NOT NULL AND NOT cancelada;

CREATE TABLE public.nvh_traffic (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL, notification_id uuid, ocorrencia date NOT NULL, atendimento date NOT NULL,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(dados) = 'object'),
  enviado_em timestamptz, numero_estado text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (patient_id, hospital_id) REFERENCES public.nvh_patients (id, hospital_id),
  FOREIGN KEY (notification_id, hospital_id) REFERENCES public.nvh_notifications (id, hospital_id),
  CHECK (atendimento >= ocorrencia));
CREATE INDEX nvh_traffic_hospital ON public.nvh_traffic (hospital_id, ocorrencia);

CREATE TABLE public.nvh_rabies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL, notification_id uuid, exposicao date NOT NULL, especie text NOT NULL, tipo_exposicao text,
  gravidade text CHECK (gravidade IN ('leve','grave')), animal_condicao text, animal_observavel boolean, conduta text,
  doses jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(doses) = 'array'),
  soro_em date, unidade_sequencia text, status text NOT NULL DEFAULT 'em_andamento'
    CHECK (status IN ('em_andamento','concluido','suspenso','abandono','transferido')), observacoes text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (patient_id, hospital_id) REFERENCES public.nvh_patients (id, hospital_id),
  FOREIGN KEY (notification_id, hospital_id) REFERENCES public.nvh_notifications (id, hospital_id));
CREATE INDEX nvh_rabies_hospital ON public.nvh_rabies (hospital_id, exposicao);

CREATE TABLE public.nvh_weeks (
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  epi_year int NOT NULL, epi_week int NOT NULL CHECK (epi_week BETWEEN 1 AND 53),
  negativa boolean NOT NULL DEFAULT false, total int NOT NULL DEFAULT 0, recibo text, observacoes text,
  fechada_por uuid, fechada_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (hospital_id, epi_year, epi_week));

CREATE TABLE public.nvh_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  titulo text NOT NULL CHECK (length(btrim(titulo)) >= 3), detalhe text, responsavel text, vence date NOT NULL,
  repete text NOT NULL DEFAULT 'nao' CHECK (repete IN ('nao','semanal','mensal')),
  feita_em timestamptz, feita_por uuid,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX nvh_tasks_vence ON public.nvh_tasks (hospital_id, vence);

CREATE TABLE public.nvh_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  tabela text NOT NULL, registro_id text NOT NULL, acao text NOT NULL, campos jsonb NOT NULL DEFAULT '{}'::jsonb,
  justificativa text, user_id uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX nvh_audit_log_hospital ON public.nvh_audit_log (hospital_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 5. Gatilhos
-- ---------------------------------------------------------------------
-- Campos que o navegador não escolhe
CREATE FUNCTION public.nvh_tg_base() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid(); NEW.created_at := now();
  ELSE
    IF NEW.hospital_id <> OLD.hospital_id THEN RAISE EXCEPTION 'O registro não muda de hospital'; END IF;
    NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE FUNCTION public.nvh_tg_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_interno boolean := coalesce(current_setting('nvh.interno', true), '') = '1';
BEGIN
  -- SE pela data dos primeiros sintomas; sem ela, pela data da notificação
  SELECT e.epi_year, e.epi_week INTO NEW.epi_year, NEW.epi_week
    FROM public.nvh_epi_week(coalesce(NEW.data_sintomas, NEW.data_notificacao)) e;
  IF TG_OP = 'INSERT' THEN
    NEW.carimbo := NULL; NEW.carimbada_por := NULL; NEW.carimbada_em := NULL;
    NEW.ccih_ciente_por := NULL; NEW.ccih_ciente_em := NULL; NEW.ccih_retorno := NULL;
    RETURN NEW;
  END IF;
  IF NOT v_interno THEN
    -- carimbo e ciência só entram pelas funções próprias
    NEW.carimbo := OLD.carimbo; NEW.carimbada_por := OLD.carimbada_por; NEW.carimbada_em := OLD.carimbada_em;
    NEW.ccih_ciente_por := OLD.ccih_ciente_por; NEW.ccih_ciente_em := OLD.ccih_ciente_em; NEW.ccih_retorno := OLD.ccih_retorno;
    -- mudou o conteúdo depois de carimbar: o carimbo cai
    IF (NEW.respostas, NEW.observacoes, NEW.patient_id, NEW.agravo_id, NEW.arquivo, NEW.data_notificacao, NEW.data_sintomas)
       IS DISTINCT FROM
       (OLD.respostas, OLD.observacoes, OLD.patient_id, OLD.agravo_id, OLD.arquivo, OLD.data_notificacao, OLD.data_sintomas) THEN
      NEW.carimbo := NULL; NEW.carimbada_por := NULL; NEW.carimbada_em := NULL;
    END IF;
  END IF;
  IF NEW.status = 'enviada' AND OLD.status <> 'enviada' AND NEW.enviada_em IS NULL THEN NEW.enviada_em := now(); END IF;
  IF NEW.status = 'encerrada' AND NEW.encerrada_em IS NULL THEN NEW.encerrada_em := current_date; END IF;
  RETURN NEW;
END $$;

-- Correção de amostra já com resultado (ou de número do GAL) exige justificativa
CREATE FUNCTION public.nvh_tg_sample() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.gal := nullif(btrim(NEW.gal), ''); NEW.resultado := nullif(btrim(NEW.resultado), '');
  PERFORM set_config('nvh.justificativa', '', true);
  IF TG_OP = 'UPDATE' THEN
    IF (OLD.gal IS NOT NULL AND NEW.gal IS DISTINCT FROM OLD.gal)
       OR (NEW.cancelada AND NOT OLD.cancelada)
       OR (OLD.resultado IS NOT NULL AND (NEW.resultado, NEW.exame, NEW.patient_id, NEW.coleta, NEW.envio, NEW.liberacao)
           IS DISTINCT FROM (OLD.resultado, OLD.exame, OLD.patient_id, OLD.coleta, OLD.envio, OLD.liberacao)) THEN
      IF length(btrim(coalesce(NEW.justificativa, ''))) < 5 THEN
        RAISE EXCEPTION 'Informe a justificativa da correção';
      END IF;
    END IF;
    PERFORM set_config('nvh.justificativa', coalesce(btrim(NEW.justificativa), ''), true);
  END IF;
  NEW.justificativa := NULL; -- vai para o histórico; a próxima correção pede outra
  RETURN NEW;
END $$;

CREATE FUNCTION public.nvh_tg_week() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_total int; v_ano int; v_sem int;
BEGIN
  SELECT e.epi_year, e.epi_week INTO v_ano, v_sem FROM public.nvh_epi_week((now() AT TIME ZONE 'America/Sao_Paulo')::date) e;
  IF (NEW.epi_year, NEW.epi_week) > (v_ano, v_sem) THEN RAISE EXCEPTION 'Esta semana ainda não começou'; END IF;
  SELECT count(*) INTO v_total FROM public.nvh_notifications n
   WHERE n.hospital_id = NEW.hospital_id AND n.epi_year = NEW.epi_year AND n.epi_week = NEW.epi_week AND n.status <> 'cancelada';
  IF NEW.negativa AND v_total > 0 THEN
    RAISE EXCEPTION 'A semana tem % notificação(ões): não cabe notificação negativa', v_total;
  END IF;
  IF NOT NEW.negativa AND v_total = 0 THEN RAISE EXCEPTION 'Semana sem casos: registre a notificação negativa'; END IF;
  NEW.total := v_total; NEW.fechada_por := auth.uid(); NEW.fechada_em := now();
  RETURN NEW;
END $$;

CREATE FUNCTION public.nvh_tg_task() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.feita_em IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.feita_em IS NULL) THEN
    NEW.feita_em := now(); NEW.feita_por := auth.uid();
  ELSIF NEW.feita_em IS NULL THEN NEW.feita_por := NULL;
  ELSE NEW.feita_em := OLD.feita_em; NEW.feita_por := OLD.feita_por; END IF;
  RETURN NEW;
END $$;

-- Tarefa que se repete: ao concluir, nasce a próxima (uma só)
CREATE FUNCTION public.nvh_tg_task_next() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v date;
BEGIN
  IF NEW.repete = 'nao' OR NEW.feita_em IS NULL OR OLD.feita_em IS NOT NULL THEN RETURN NULL; END IF;
  v := CASE NEW.repete WHEN 'semanal' THEN NEW.vence + 7 ELSE (NEW.vence + interval '1 month')::date END;
  IF NOT EXISTS (SELECT 1 FROM public.nvh_tasks t WHERE t.hospital_id = NEW.hospital_id AND t.titulo = NEW.titulo AND t.vence = v) THEN
    INSERT INTO public.nvh_tasks (hospital_id, titulo, detalhe, responsavel, vence, repete)
    VALUES (NEW.hospital_id, NEW.titulo, NEW.detalhe, NEW.responsavel, v, NEW.repete);
  END IF;
  RETURN NULL;
END $$;

-- Histórico: o que mudou, de quanto para quanto (sem a imagem do carimbo)
CREATE FUNCTION public.nvh_tg_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a jsonb := CASE WHEN TG_OP = 'INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  b jsonb := CASE WHEN TG_OP = 'DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
  r jsonb := CASE WHEN TG_OP = 'DELETE' THEN a ELSE b END;
  v jsonb;
BEGIN
  IF pg_trigger_depth() > 1 AND TG_OP = 'DELETE' THEN RETURN NULL; END IF; -- exclusão do hospital em cascata
  IF TG_OP = 'UPDATE' THEN
    SELECT coalesce(jsonb_object_agg(k, CASE
             WHEN k = 'carimbo' THEN jsonb_build_object('de', a -> k ->> 'nome', 'para', b -> k ->> 'nome')
             WHEN k = 'respostas' THEN (
               SELECT coalesce(jsonb_object_agg(c, jsonb_build_object('de', a -> 'respostas' -> c, 'para', b -> 'respostas' -> c)), '{}'::jsonb)
               FROM (SELECT jsonb_object_keys(a -> 'respostas') UNION SELECT jsonb_object_keys(b -> 'respostas')) q(c)
               WHERE a -> 'respostas' -> c IS DISTINCT FROM b -> 'respostas' -> c)
             ELSE jsonb_build_object('de', a -> k, 'para', b -> k) END), '{}'::jsonb)
      INTO v FROM jsonb_object_keys(b) k
     WHERE a -> k IS DISTINCT FROM b -> k AND k NOT IN ('updated_at', 'updated_by', 'justificativa');
    IF v = '{}'::jsonb THEN RETURN NULL; END IF;
  ELSE
    v := '{}'::jsonb;
  END IF;
  INSERT INTO public.nvh_audit_log (hospital_id, tabela, registro_id, acao, campos, justificativa, user_id)
  VALUES ((r ->> 'hospital_id')::uuid, TG_TABLE_NAME,
          coalesce(r ->> 'id', (r ->> 'epi_year') || '/' || (r ->> 'epi_week'), r ->> 'hospital_id'),
          CASE TG_OP WHEN 'INSERT' THEN 'criou' WHEN 'UPDATE' THEN 'alterou' ELSE 'excluiu' END, v,
          CASE WHEN TG_TABLE_NAME = 'nvh_samples' THEN nullif(current_setting('nvh.justificativa', true), '') END, auth.uid());
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nvh_patients','nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies','nvh_tasks'] LOOP
    EXECUTE format('CREATE TRIGGER a_base BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_base()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['nvh_settings','nvh_patients','nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies','nvh_weeks','nvh_tasks'] LOOP
    EXECUTE format('CREATE TRIGGER z_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_audit()', t);
  END LOOP;
END $$;
CREATE TRIGGER b_regra BEFORE INSERT OR UPDATE ON public.nvh_notifications FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_notification();
CREATE TRIGGER b_regra BEFORE INSERT OR UPDATE ON public.nvh_samples FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_sample();
CREATE TRIGGER b_regra BEFORE INSERT ON public.nvh_weeks FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_week();
CREATE TRIGGER b_regra BEFORE INSERT OR UPDATE ON public.nvh_tasks FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_task();
CREATE TRIGGER c_proxima AFTER UPDATE ON public.nvh_tasks FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_task_next();

-- ---------------------------------------------------------------------
-- 6. Carimbo, CCIH e números sem identificação para a IA
-- ---------------------------------------------------------------------
-- Aplica o carimbo de QUEM CHAMOU e guarda uma cópia na ficha
CREATE FUNCTION public.nvh_stamp(p_id uuid, p_remover boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n public.nvh_notifications; s public.nvh_stamps;
BEGIN
  SELECT * INTO n FROM public.nvh_notifications WHERE id = p_id FOR UPDATE;
  IF n.id IS NULL OR NOT public.nvh_can(n.hospital_id, 'nvh.edit') THEN RAISE EXCEPTION 'Ficha não encontrada ou sem permissão'; END IF;
  IF p_remover THEN
    IF n.carimbada_por IS DISTINCT FROM auth.uid() AND NOT public.nvh_is_admin(n.hospital_id) THEN
      RAISE EXCEPTION 'Só quem carimbou (ou o administrador) retira o carimbo';
    END IF;
  ELSE
    IF n.status = 'cancelada' THEN RAISE EXCEPTION 'Ficha cancelada não recebe carimbo'; END IF;
    SELECT * INTO s FROM public.nvh_stamps WHERE hospital_id = n.hospital_id AND user_id = auth.uid();
    IF s.user_id IS NULL THEN RAISE EXCEPTION 'Cadastre o seu carimbo em Configurações'; END IF;
  END IF;
  PERFORM set_config('nvh.interno', '1', true);
  UPDATE public.nvh_notifications SET
    carimbo = CASE WHEN p_remover THEN NULL ELSE jsonb_build_object('nome', s.nome, 'funcao', s.funcao, 'registro', s.registro, 'imagem', s.imagem) END,
    carimbada_por = CASE WHEN p_remover THEN NULL ELSE auth.uid() END,
    carimbada_em = CASE WHEN p_remover THEN NULL ELSE now() END
  WHERE id = p_id;
  PERFORM set_config('nvh.interno', '', true);
END $$;

-- A CCIH vê só os casos compartilhados, com o mínimo necessário
CREATE FUNCTION public.nvh_ccih_cases(p_hospital uuid)
RETURNS TABLE (id uuid, paciente text, prontuario text, setor text, agravo text, cid text, data_notificacao date,
               status text, nota text, ciente_em timestamptz, retorno text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT (public.nvh_can(p_hospital, 'nvh.ccih') OR public.nvh_can(p_hospital, 'nvh.view')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  RETURN QUERY SELECT n.id, p.nome, p.prontuario, n.setor, n.agravo, n.cid, n.data_notificacao, n.status, n.ccih_nota,
                      n.ccih_ciente_em, n.ccih_retorno
    FROM public.nvh_notifications n LEFT JOIN public.nvh_patients p ON p.id = n.patient_id
   WHERE n.hospital_id = p_hospital AND n.ccih AND n.status <> 'cancelada'
   ORDER BY n.ccih_ciente_em IS NOT NULL, n.data_notificacao DESC LIMIT 1000;
END $$;

CREATE FUNCTION public.nvh_ccih_ack(p_id uuid, p_retorno text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_h uuid;
BEGIN
  SELECT hospital_id INTO v_h FROM public.nvh_notifications WHERE id = p_id AND ccih;
  IF v_h IS NULL OR NOT public.nvh_can(v_h, 'nvh.ccih') THEN RAISE EXCEPTION 'Caso não encontrado ou sem permissão'; END IF;
  PERFORM set_config('nvh.interno', '1', true);
  UPDATE public.nvh_notifications SET ccih_ciente_por = auth.uid(), ccih_ciente_em = now(),
         ccih_retorno = nullif(btrim(p_retorno), '') WHERE id = p_id;
  PERFORM set_config('nvh.interno', '', true);
END $$;

-- Só contagens: nenhum nome, número de prontuário, GAL ou texto livre
CREATE FUNCTION public.nvh_ai_numbers(p_hospital uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE d date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN jsonb_build_object(
    'hoje', d, 'semana_atual', (SELECT to_jsonb(e) FROM public.nvh_epi_week(d) e),
    'notificacoes_por_semana_e_agravo', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) FROM (
       SELECT epi_year ano, epi_week semana, agravo, count(*) total FROM public.nvh_notifications
        WHERE hospital_id = p_hospital AND status <> 'cancelada' AND coalesce(data_sintomas, data_notificacao) > d - 84
        GROUP BY 1, 2, 3 ORDER BY 1, 2, 4 DESC LIMIT 300) x),
    'notificacoes_por_situacao', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (
       SELECT status, count(*) n FROM public.nvh_notifications WHERE hospital_id = p_hospital GROUP BY 1) x),
    'imediatas_nao_enviadas', (SELECT count(*) FROM public.nvh_notifications WHERE hospital_id = p_hospital
        AND prazo = 'imediato' AND status IN ('rascunho','pronta')),
    'amostras', (SELECT jsonb_build_object('total', count(*), 'sem_envio', count(*) FILTER (WHERE envio IS NULL AND resultado IS NULL),
        'sem_resultado', count(*) FILTER (WHERE envio IS NOT NULL AND resultado IS NULL),
        'sem_resultado_ha_mais_de_15_dias', count(*) FILTER (WHERE envio < d - 15 AND resultado IS NULL),
        'rejeitadas', count(*) FILTER (WHERE rejeitada_motivo IS NOT NULL))
        FROM public.nvh_samples WHERE hospital_id = p_hospital AND NOT cancelada),
    'transito_sem_envio_ao_estado', (SELECT count(*) FROM public.nvh_traffic WHERE hospital_id = p_hospital AND enviado_em IS NULL),
    'tarefas_atrasadas', (SELECT count(*) FROM public.nvh_tasks WHERE hospital_id = p_hospital AND feita_em IS NULL AND vence < d),
    'semanas_fechadas', (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', epi_year, 'semana', epi_week, 'negativa', negativa)), '[]'::jsonb)
        FROM (SELECT * FROM public.nvh_weeks WHERE hospital_id = p_hospital ORDER BY epi_year DESC, epi_week DESC LIMIT 12) w));
END $$;

-- ---------------------------------------------------------------------
-- 7. RLS e privilégios
-- ---------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nvh_settings','nvh_stamps','nvh_patients','nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies',
                           'nvh_weeks','nvh_tasks','nvh_audit_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['nvh_settings','nvh_patients','nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies','nvh_weeks','nvh_tasks','nvh_audit_log'] LOOP
    EXECUTE format('CREATE POLICY ver ON public.%I FOR SELECT TO authenticated USING (public.nvh_can(hospital_id, ''nvh.view''))', t);
  END LOOP;
  -- sem DELETE: ficha e amostra se cancelam com motivo
  FOREACH t IN ARRAY ARRAY['nvh_patients','nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies','nvh_tasks'] LOOP
    EXECUTE format('GRANT INSERT, UPDATE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY criar ON public.%I FOR INSERT TO authenticated WITH CHECK (public.nvh_can(hospital_id, ''nvh.edit''))', t);
    EXECUTE format('CREATE POLICY alterar ON public.%I FOR UPDATE TO authenticated USING (public.nvh_can(hospital_id, ''nvh.edit'')) WITH CHECK (public.nvh_can(hospital_id, ''nvh.edit''))', t);
  END LOOP;
END $$;
GRANT DELETE ON public.nvh_tasks TO authenticated;
CREATE POLICY excluir ON public.nvh_tasks FOR DELETE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.edit'));

GRANT INSERT, UPDATE ON public.nvh_settings TO authenticated;
CREATE POLICY criar ON public.nvh_settings FOR INSERT TO authenticated WITH CHECK (public.nvh_can(hospital_id, 'nvh.admin'));
CREATE POLICY alterar ON public.nvh_settings FOR UPDATE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.admin')) WITH CHECK (public.nvh_can(hospital_id, 'nvh.admin'));

GRANT INSERT, UPDATE, DELETE ON public.nvh_stamps TO authenticated;
CREATE POLICY meu ON public.nvh_stamps FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()) AND public.nvh_can(hospital_id, 'nvh.edit'));

-- Fechar a semana: quem registra. Reabrir (apagar): só nvh.admin
GRANT INSERT, DELETE ON public.nvh_weeks TO authenticated;
CREATE POLICY fechar ON public.nvh_weeks FOR INSERT TO authenticated WITH CHECK (public.nvh_can(hospital_id, 'nvh.edit'));
CREATE POLICY reabrir ON public.nvh_weeks FOR DELETE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.admin'));

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname LIKE 'nvh\_%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname LIKE 'nvh\_%' AND p.proname NOT LIKE 'nvh\_tg\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
