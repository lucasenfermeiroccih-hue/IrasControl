-- =====================================================================
-- Diagnóstico Situacional — ajuste de setores e salas com o ciclo aberto,
-- itens por sala, fotos (setor, sala, antes/depois das ações) e análise
-- de IA consultiva.
--
-- Aditiva: tabelas e funções novas; coluna nova em
-- diagnosis_cycle_environments; tipos de sala ampliados; as funções
-- diagnosis_generate_items e diagnosis_storage_can são estendidas sem
-- mudar o comportamento anterior.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Setor de referência e salas
--    reference_code: setor do modelo cujos requisitos valem para um setor
--    próprio (ex.: "Hemodiálise" avaliada com os requisitos da UTI 1).
--    Sem ele, vale o próprio código do setor, como antes.
-- ---------------------------------------------------------------------
ALTER TABLE public.diagnosis_cycle_sectors
  ADD COLUMN IF NOT EXISTS reference_code text CHECK (reference_code IS NULL OR char_length(reference_code) BETWEEN 1 AND 40);

-- Código usado nas regras de aplicabilidade
CREATE OR REPLACE FUNCTION public.diagnosis_rule_code(p public.diagnosis_cycle_sectors)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(nullif(p.reference_code, ''), p.code);
$$;

ALTER TABLE public.diagnosis_cycle_environments
  ADD COLUMN IF NOT EXISTS domain_codes text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.diagnosis_cycle_environments
  DROP CONSTRAINT IF EXISTS diagnosis_cycle_environments_environment_type_check;
ALTER TABLE public.diagnosis_cycle_environments
  ADD CONSTRAINT diagnosis_cycle_environments_environment_type_check CHECK (environment_type IN (
    'leito', 'enfermaria', 'posto', 'expurgo', 'dml', 'isolamento', 'deposito', 'banheiro', 'sala_procedimento',
    'sala_tecnica', 'consultorio', 'sala_espera', 'copa', 'rouparia', 'vestiario', 'corredor', 'area_externa',
    'administrativo', 'outro'));

-- ---------------------------------------------------------------------
-- 2. Geração de itens: além do que já gerava, cada sala recebe os
--    requisitos do setor dos domínios escolhidos para ela.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_generate_items(p_cycle uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_snap int;
  v_ins_sector int;
  v_ins_env int;
  v_ins_room int;
  v_total int;
BEGIN
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = p_cycle;
  IF v_c.id IS NULL OR NOT public.diagnosis_can(v_c.hospital_id, 'diagnosis.cycles.manage', p_cycle) THEN
    RAISE EXCEPTION 'sem permissão para gerenciar este ciclo' USING ERRCODE = '42501';
  END IF;
  IF v_c.status NOT IN ('planned', 'in_progress') THEN
    RAISE EXCEPTION 'os itens são gerados com o ciclo planejado ou em coleta' USING ERRCODE = '55000';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);

  INSERT INTO public.diagnosis_cycle_requirements (hospital_id, cycle_id, requirement_id, code, domain_code, domain_name,
    domain_order, subdomain, question, how_to_verify, expected_evidence, method, reference, criticality, weight,
    evidence_required, applicability_code, rule, layer, order_index)
  SELECT v_c.hospital_id, p_cycle, r.id, r.code, d.code, d.name, d.order_index, r.subdomain, r.question, r.how_to_verify,
         r.expected_evidence, r.method, r.reference, r.criticality, r.weight, r.evidence_required, r.applicability_code,
         coalesce(r.rule, g.rule, '{"all": true}'), r.layer, r.order_index
    FROM public.diagnosis_requirements r
    JOIN public.diagnosis_domains d ON d.id = r.domain_id
    LEFT JOIN public.diagnosis_applicability_groups g ON g.template_id = r.template_id AND g.code = r.applicability_code
   WHERE r.template_id = v_c.template_id AND r.is_active
  ON CONFLICT (cycle_id, code) DO NOTHING;
  GET DIAGNOSTICS v_snap = ROW_COUNT;

  INSERT INTO public.diagnosis_responses (hospital_id, cycle_id, cycle_sector_id, cycle_requirement_id)
  SELECT v_c.hospital_id, p_cycle, s.id, q.id
    FROM public.diagnosis_cycle_sectors s
    JOIN public.diagnosis_cycle_requirements q ON q.cycle_id = p_cycle
   WHERE s.cycle_id = p_cycle
     AND public.diagnosis_rule_applies(q.rule, public.diagnosis_rule_code(s), s.macrogroup, s.environmental_class, s.tags, s.services,
                                       NULL, v_c.shifts, q.criticality)
  ON CONFLICT ON CONSTRAINT diagnosis_responses_item_unico DO NOTHING;
  GET DIAGNOSTICS v_ins_sector = ROW_COUNT;

  -- requisitos do modelo que já trazem tipo de ambiente
  INSERT INTO public.diagnosis_responses (hospital_id, cycle_id, cycle_sector_id, cycle_environment_id, cycle_requirement_id)
  SELECT v_c.hospital_id, p_cycle, s.id, e.id, q.id
    FROM public.diagnosis_cycle_environments e
    JOIN public.diagnosis_cycle_sectors s ON s.id = e.cycle_sector_id
    JOIN public.diagnosis_cycle_requirements q ON q.cycle_id = p_cycle
   WHERE e.cycle_id = p_cycle
     AND public.diagnosis_rule_applies(q.rule, public.diagnosis_rule_code(s), s.macrogroup, s.environmental_class, s.tags, s.services,
                                       e.environment_type, v_c.shifts, q.criticality)
  ON CONFLICT ON CONSTRAINT diagnosis_responses_item_unico DO NOTHING;
  GET DIAGNOSTICS v_ins_env = ROW_COUNT;

  -- salas: requisitos do setor dos domínios escolhidos para a sala
  INSERT INTO public.diagnosis_responses (hospital_id, cycle_id, cycle_sector_id, cycle_environment_id, cycle_requirement_id)
  SELECT v_c.hospital_id, p_cycle, s.id, e.id, q.id
    FROM public.diagnosis_cycle_environments e
    JOIN public.diagnosis_cycle_sectors s ON s.id = e.cycle_sector_id
    JOIN public.diagnosis_cycle_requirements q ON q.cycle_id = p_cycle AND q.domain_code = ANY (e.domain_codes)
   WHERE e.cycle_id = p_cycle
     AND cardinality(e.domain_codes) > 0
     AND public.diagnosis_rule_applies(q.rule, public.diagnosis_rule_code(s), s.macrogroup, s.environmental_class, s.tags, s.services,
                                       NULL, v_c.shifts, q.criticality)
  ON CONFLICT ON CONSTRAINT diagnosis_responses_item_unico DO NOTHING;
  GET DIAGNOSTICS v_ins_room = ROW_COUNT;

  SELECT count(*) INTO v_total FROM public.diagnosis_responses WHERE cycle_id = p_cycle;
  RETURN jsonb_build_object('requirements_frozen', v_snap, 'inserted', v_ins_sector + v_ins_env + v_ins_room,
                            'inserted_environment_items', v_ins_env + v_ins_room, 'total_items', v_total);
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Ajuste de setores e salas com o ciclo em rascunho, planejado ou
--    em coleta
-- ---------------------------------------------------------------------

-- Ciclo que aceita ajuste de setores/salas (trava e devolve o ciclo)
CREATE OR REPLACE FUNCTION public.diagnosis_cycle_for_adjust(p_cycle uuid)
RETURNS public.diagnosis_cycles LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
BEGIN
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = p_cycle FOR UPDATE;
  IF v_c.id IS NULL OR NOT public.diagnosis_can(v_c.hospital_id, 'diagnosis.cycles.manage', p_cycle) THEN
    RAISE EXCEPTION 'sem permissão para ajustar este ciclo' USING ERRCODE = '42501';
  END IF;
  IF v_c.status NOT IN ('draft', 'planned', 'in_progress') THEN
    RAISE EXCEPTION 'setores e salas só mudam com o ciclo em rascunho, planejado ou em coleta' USING ERRCODE = '55000';
  END IF;
  RETURN v_c;
END;
$$;

-- Setor com coleta já enviada para revisão não muda de estrutura
CREATE OR REPLACE FUNCTION public.diagnosis_sector_for_adjust(p_cycle_sector uuid)
RETURNS public.diagnosis_cycle_sectors LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
BEGIN
  SELECT * INTO v_s FROM public.diagnosis_cycle_sectors WHERE id = p_cycle_sector FOR UPDATE;
  IF v_s.id IS NULL THEN RAISE EXCEPTION 'setor não encontrado' USING ERRCODE = '42501'; END IF;
  PERFORM public.diagnosis_cycle_for_adjust(v_s.cycle_id);
  IF v_s.status NOT IN ('not_started', 'collecting', 'evidence_pending', 'returned') THEN
    RAISE EXCEPTION 'o setor % já foi enviado para revisão: devolva-o antes de mudar setor ou salas', v_s.name
      USING ERRCODE = '55000';
  END IF;
  RETURN v_s;
END;
$$;

CREATE OR REPLACE FUNCTION public.diagnosis_clean_domains(p jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT upper(trim(x))) FILTER (WHERE trim(x) ~* '^D[0-9]{2}$'), '{}')
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p) = 'array' THEN p ELSE '[]'::jsonb END) x;
$$;

-- Inclui setores (do modelo ou próprios), com salas opcionais
CREATE OR REPLACE FUNCTION public.diagnosis_add_cycle_sectors(p_cycle uuid, p_sectors jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_s jsonb;
  v_x jsonb;
  v_sector uuid;
  v_added int := 0;
  v_gen jsonb;
BEGIN
  v_c := public.diagnosis_cycle_for_adjust(p_cycle);
  IF jsonb_typeof(p_sectors) <> 'array' OR jsonb_array_length(p_sectors) = 0 THEN
    RAISE EXCEPTION 'informe ao menos um setor' USING ERRCODE = '22023';
  END IF;
  FOR v_s IN SELECT * FROM jsonb_array_elements(p_sectors) LOOP
    IF coalesce(trim(v_s ->> 'code'), '') = '' OR coalesce(trim(v_s ->> 'name'), '') = '' THEN
      RAISE EXCEPTION 'setor sem código ou nome' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.diagnosis_cycle_sectors WHERE cycle_id = p_cycle AND code = trim(v_s ->> 'code')) THEN
      RAISE EXCEPTION 'o setor % já está neste ciclo', v_s ->> 'code' USING ERRCODE = '23505';
    END IF;
    IF (v_s ->> 'sector_id') IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM public.sectors se WHERE se.id = (v_s ->> 'sector_id')::uuid AND se.hospital_id = v_c.hospital_id) THEN
      RAISE EXCEPTION 'setor % não pertence a este hospital', v_s ->> 'name' USING ERRCODE = '42501';
    END IF;
    IF nullif(trim(v_s ->> 'reference_code'), '') IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM public.diagnosis_template_sectors ts WHERE ts.template_id = v_c.template_id AND ts.code = trim(v_s ->> 'reference_code')) THEN
      RAISE EXCEPTION 'setor de referência % não existe no modelo', v_s ->> 'reference_code' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.diagnosis_cycle_sectors (hospital_id, cycle_id, code, name, macrogroup, environmental_class, tags,
      services, sector_id, scheduled_on, is_pilot, reference_code)
    VALUES (v_c.hospital_id, p_cycle, trim(v_s ->> 'code'), trim(v_s ->> 'name'), nullif(trim(v_s ->> 'macrogroup'), ''),
      nullif(trim(v_s ->> 'environmental_class'), ''),
      coalesce(public.diagnosis_json_text_array(v_s -> 'tags'), '{}'), coalesce(public.diagnosis_json_text_array(v_s -> 'services'), '{}'),
      (v_s ->> 'sector_id')::uuid, (v_s ->> 'scheduled_on')::date, coalesce((v_s ->> 'is_pilot')::boolean, false),
      nullif(trim(v_s ->> 'reference_code'), ''))
    RETURNING id INTO v_sector;
    FOR v_x IN SELECT * FROM jsonb_array_elements(coalesce(v_s -> 'environments', '[]')) LOOP
      INSERT INTO public.diagnosis_cycle_environments (hospital_id, cycle_id, cycle_sector_id, name, environment_type, notes, domain_codes)
      VALUES (v_c.hospital_id, p_cycle, v_sector, trim(v_x ->> 'name'), coalesce(v_x ->> 'environment_type', 'outro'),
              nullif(trim(v_x ->> 'notes'), ''), public.diagnosis_clean_domains(v_x -> 'domain_codes'));
    END LOOP;
    v_added := v_added + 1;
  END LOOP;
  IF v_c.status = 'in_progress' THEN
    v_gen := public.diagnosis_generate_items(p_cycle);
  END IF;
  RETURN jsonb_build_object('added', v_added, 'items', v_gen);
END;
$$;

-- Altera dados do setor. Mudar a classificação (código, macrogrupo,
-- classe, marcadores) refaz os itens ainda não respondidos.
CREATE OR REPLACE FUNCTION public.diagnosis_update_cycle_sector(p_cycle_sector uuid, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
  v_n public.diagnosis_cycle_sectors;
  v_c public.diagnosis_cycles;
  v_removed int := 0;
  v_gen jsonb;
BEGIN
  SELECT * INTO v_s FROM public.diagnosis_cycle_sectors WHERE id = p_cycle_sector;
  IF v_s.id IS NULL THEN RAISE EXCEPTION 'setor não encontrado' USING ERRCODE = '42501'; END IF;
  v_c := public.diagnosis_cycle_for_adjust(v_s.cycle_id);
  -- nome, data e piloto mudam a qualquer momento da coleta; classificação, só com o setor ainda em coleta
  IF (p ? 'code' AND trim(p ->> 'code') IS DISTINCT FROM v_s.code)
     OR (p ? 'macrogroup' AND nullif(trim(p ->> 'macrogroup'), '') IS DISTINCT FROM v_s.macrogroup)
     OR (p ? 'environmental_class' AND nullif(trim(p ->> 'environmental_class'), '') IS DISTINCT FROM v_s.environmental_class)
     OR (p ? 'tags' AND coalesce(public.diagnosis_json_text_array(p -> 'tags'), '{}') IS DISTINCT FROM v_s.tags)
     OR (p ? 'reference_code' AND nullif(trim(p ->> 'reference_code'), '') IS DISTINCT FROM v_s.reference_code) THEN
    v_s := public.diagnosis_sector_for_adjust(p_cycle_sector);
  END IF;
  IF nullif(trim(p ->> 'reference_code'), '') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_template_sectors ts WHERE ts.template_id = v_c.template_id AND ts.code = trim(p ->> 'reference_code')) THEN
    RAISE EXCEPTION 'setor de referência % não existe no modelo', p ->> 'reference_code' USING ERRCODE = '22023';
  END IF;
  IF p ? 'code' AND trim(p ->> 'code') <> v_s.code AND EXISTS (
       SELECT 1 FROM public.diagnosis_cycle_sectors WHERE cycle_id = v_s.cycle_id AND code = trim(p ->> 'code')) THEN
    RAISE EXCEPTION 'já existe um setor com o código % neste ciclo', p ->> 'code' USING ERRCODE = '23505';
  END IF;
  UPDATE public.diagnosis_cycle_sectors SET
    code = CASE WHEN p ? 'code' THEN trim(p ->> 'code') ELSE code END,
    name = CASE WHEN p ? 'name' AND coalesce(trim(p ->> 'name'), '') <> '' THEN trim(p ->> 'name') ELSE name END,
    macrogroup = CASE WHEN p ? 'macrogroup' THEN nullif(trim(p ->> 'macrogroup'), '') ELSE macrogroup END,
    environmental_class = CASE WHEN p ? 'environmental_class' THEN nullif(trim(p ->> 'environmental_class'), '') ELSE environmental_class END,
    tags = CASE WHEN p ? 'tags' THEN coalesce(public.diagnosis_json_text_array(p -> 'tags'), '{}') ELSE tags END,
    reference_code = CASE WHEN p ? 'reference_code' THEN nullif(trim(p ->> 'reference_code'), '') ELSE reference_code END,
    scheduled_on = CASE WHEN p ? 'scheduled_on' THEN (nullif(p ->> 'scheduled_on', ''))::date ELSE scheduled_on END,
    is_pilot = CASE WHEN p ? 'is_pilot' THEN coalesce((p ->> 'is_pilot')::boolean, false) ELSE is_pilot END
  WHERE id = p_cycle_sector
  RETURNING * INTO v_n;

  IF v_c.status = 'in_progress' AND (v_n.code, v_n.macrogroup, v_n.environmental_class, v_n.tags, v_n.reference_code)
       IS DISTINCT FROM (v_s.code, v_s.macrogroup, v_s.environmental_class, v_s.tags, v_s.reference_code) THEN
    PERFORM set_config('diagnosis.rpc', 'on', true);
    DELETE FROM public.diagnosis_responses r
     USING public.diagnosis_cycle_requirements q
     WHERE q.id = r.cycle_requirement_id AND r.cycle_sector_id = p_cycle_sector
       AND r.status IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.response_id = r.id)
       AND NOT public.diagnosis_rule_applies(q.rule, public.diagnosis_rule_code(v_n), v_n.macrogroup, v_n.environmental_class, v_n.tags,
                                             v_n.services, NULL, v_c.shifts, q.criticality);
    GET DIAGNOSTICS v_removed = ROW_COUNT;
    v_gen := public.diagnosis_generate_items(v_s.cycle_id);
  END IF;
  RETURN jsonb_build_object('sector', to_jsonb(v_n), 'removed_items', v_removed, 'items', v_gen);
END;
$$;

-- Remove um setor que ainda não tem nada registrado
CREATE OR REPLACE FUNCTION public.diagnosis_remove_cycle_sector(p_cycle_sector uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
BEGIN
  v_s := public.diagnosis_sector_for_adjust(p_cycle_sector);
  IF EXISTS (SELECT 1 FROM public.diagnosis_responses WHERE cycle_sector_id = p_cycle_sector AND status IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.diagnosis_evidences WHERE cycle_sector_id = p_cycle_sector)
     OR EXISTS (SELECT 1 FROM public.diagnosis_photos WHERE cycle_sector_id = p_cycle_sector)
     OR EXISTS (SELECT 1 FROM public.diagnosis_risks WHERE cycle_sector_id = p_cycle_sector)
     OR EXISTS (SELECT 1 FROM public.diagnosis_action_plans WHERE cycle_sector_id = p_cycle_sector) THEN
    RAISE EXCEPTION 'o setor % já tem respostas, fotos, riscos ou ações: não pode ser removido', v_s.name USING ERRCODE = '55000';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  DELETE FROM public.diagnosis_cycle_sectors WHERE id = p_cycle_sector;
END;
$$;

-- Inclui ou altera uma sala (p.id presente = alterar)
CREATE OR REPLACE FUNCTION public.diagnosis_save_environment(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
  v_c public.diagnosis_cycles;
  v_e public.diagnosis_cycle_environments;
  v_old text[];
  v_new text[] := public.diagnosis_clean_domains(p -> 'domain_codes');
  v_removed int := 0;
  v_gen jsonb;
BEGIN
  IF (p ->> 'id') IS NOT NULL THEN
    SELECT * INTO v_e FROM public.diagnosis_cycle_environments WHERE id = (p ->> 'id')::uuid;
    IF v_e.id IS NULL THEN RAISE EXCEPTION 'sala não encontrada' USING ERRCODE = '42501'; END IF;
    v_s := public.diagnosis_sector_for_adjust(v_e.cycle_sector_id);
  ELSE
    v_s := public.diagnosis_sector_for_adjust((p ->> 'cycle_sector_id')::uuid);
  END IF;
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_s.cycle_id;
  IF coalesce(trim(p ->> 'name'), '') = '' THEN RAISE EXCEPTION 'informe o nome da sala' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.diagnosis_cycle_environments WHERE cycle_sector_id = v_s.id AND lower(name) = lower(trim(p ->> 'name'))
               AND id IS DISTINCT FROM v_e.id) THEN
    RAISE EXCEPTION 'já existe a sala % neste setor', trim(p ->> 'name') USING ERRCODE = '23505';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  IF v_e.id IS NULL THEN
    INSERT INTO public.diagnosis_cycle_environments (hospital_id, cycle_id, cycle_sector_id, name, environment_type, notes, domain_codes)
    VALUES (v_s.hospital_id, v_s.cycle_id, v_s.id, trim(p ->> 'name'), coalesce(p ->> 'environment_type', 'outro'),
            nullif(trim(p ->> 'notes'), ''), v_new)
    RETURNING * INTO v_e;
  ELSE
    v_old := v_e.domain_codes;
    UPDATE public.diagnosis_cycle_environments SET name = trim(p ->> 'name'),
      environment_type = coalesce(p ->> 'environment_type', environment_type),
      notes = CASE WHEN p ? 'notes' THEN nullif(trim(p ->> 'notes'), '') ELSE notes END,
      domain_codes = CASE WHEN p ? 'domain_codes' THEN v_new ELSE domain_codes END
    WHERE id = v_e.id RETURNING * INTO v_e;
    -- domínio retirado da sala: some só o que ainda não foi respondido
    DELETE FROM public.diagnosis_responses r
     USING public.diagnosis_cycle_requirements q
     WHERE q.id = r.cycle_requirement_id AND r.cycle_environment_id = v_e.id
       AND r.status IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences ev WHERE ev.response_id = r.id)
       AND NOT (q.domain_code = ANY (v_e.domain_codes))
       AND NOT public.diagnosis_rule_applies(q.rule, public.diagnosis_rule_code(v_s), v_s.macrogroup, v_s.environmental_class, v_s.tags,
                                             v_s.services, v_e.environment_type, v_c.shifts, q.criticality);
    GET DIAGNOSTICS v_removed = ROW_COUNT;
  END IF;
  IF v_c.status = 'in_progress' THEN
    v_gen := public.diagnosis_generate_items(v_s.cycle_id);
  END IF;
  RETURN jsonb_build_object('environment', to_jsonb(v_e), 'removed_items', v_removed, 'items', v_gen);
END;
$$;

CREATE OR REPLACE FUNCTION public.diagnosis_remove_environment(p_environment uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_e public.diagnosis_cycle_environments;
BEGIN
  SELECT * INTO v_e FROM public.diagnosis_cycle_environments WHERE id = p_environment;
  IF v_e.id IS NULL THEN RAISE EXCEPTION 'sala não encontrada' USING ERRCODE = '42501'; END IF;
  PERFORM public.diagnosis_sector_for_adjust(v_e.cycle_sector_id);
  IF EXISTS (SELECT 1 FROM public.diagnosis_responses WHERE cycle_environment_id = p_environment AND status IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.diagnosis_evidences ev JOIN public.diagnosis_responses r ON r.id = ev.response_id
                 WHERE r.cycle_environment_id = p_environment)
     OR EXISTS (SELECT 1 FROM public.diagnosis_photos WHERE cycle_environment_id = p_environment) THEN
    RAISE EXCEPTION 'a sala % já tem respostas ou fotos: não pode ser removida', v_e.name USING ERRCODE = '55000';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  DELETE FROM public.diagnosis_cycle_environments WHERE id = p_environment;
END;
$$;

-- ---------------------------------------------------------------------
-- 4. Fotos: do setor, de uma sala e de antes/depois de uma ação
--    Caminho no bucket: <hospital>/<ciclo>/<setor|ciclo>/fotos/<arquivo>
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.diagnosis_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  cycle_environment_id uuid REFERENCES public.diagnosis_cycle_environments(id) ON DELETE SET NULL,
  action_id uuid REFERENCES public.diagnosis_action_plans(id) ON DELETE CASCADE,
  phase text NOT NULL CHECK (phase IN ('setor', 'antes', 'depois')),
  storage_path text NOT NULL UNIQUE,
  file_name text,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  caption text CHECK (char_length(caption) <= 500),
  taken_on date,
  contains_personal_data boolean NOT NULL DEFAULT false,
  privacy_status text NOT NULL DEFAULT 'ok' CHECK (privacy_status IN ('ok', 'pending_review', 'blocked')),
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT diagnosis_foto_setor CHECK (phase <> 'setor' OR (cycle_sector_id IS NOT NULL AND action_id IS NULL)),
  CONSTRAINT diagnosis_foto_acao CHECK (phase = 'setor' OR action_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_diag_photos_sector ON public.diagnosis_photos (cycle_sector_id, phase) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_diag_photos_action ON public.diagnosis_photos (action_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_diag_photos_cycle ON public.diagnosis_photos (cycle_id);
CREATE INDEX IF NOT EXISTS idx_diag_photos_env ON public.diagnosis_photos (cycle_environment_id);
CREATE INDEX IF NOT EXISTS idx_diag_photos_hospital ON public.diagnosis_photos (hospital_id);
CREATE INDEX IF NOT EXISTS idx_diag_photos_uploaded ON public.diagnosis_photos (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_diag_photos_deleted ON public.diagnosis_photos (deleted_by);

CREATE TRIGGER diagnosis_photos_tenant BEFORE INSERT OR UPDATE ON public.diagnosis_photos
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_check_tenant();
CREATE TRIGGER diagnosis_photos_log AFTER INSERT OR UPDATE ON public.diagnosis_photos
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_change('phase', 'action_id', 'cycle_environment_id', 'sha256',
    'file_name', 'caption', 'contains_personal_data', 'privacy_status', 'deleted_at');

-- Inclusão e alteração só pelas funções (que ligam a marca diagnosis.rpc).
-- Não há DELETE para usuários; a exclusão só ocorre em cascata (ação ou
-- setor excluídos).
CREATE OR REPLACE FUNCTION public.diagnosis_photos_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT public.diagnosis_via_rpc() THEN
    RAISE EXCEPTION 'fotos mudam pelas funções do módulo' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER diagnosis_photos_somente_rpc BEFORE INSERT OR UPDATE ON public.diagnosis_photos
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_photos_guard();

-- Quem vê uma foto
CREATE OR REPLACE FUNCTION public.diagnosis_photo_can_view(p public.diagnosis_photos)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.deleted_at IS NULL
     AND public.diagnosis_can_view_sector(p.hospital_id, p.cycle_id, p.cycle_sector_id)
     AND (p.privacy_status = 'ok' OR p.uploaded_by = auth.uid()
          OR public.diagnosis_can(p.hospital_id, 'diagnosis.review', p.cycle_id, p.cycle_sector_id));
$$;

ALTER TABLE public.diagnosis_photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "diag fotos ler" ON public.diagnosis_photos FOR SELECT TO authenticated
  USING (public.diagnosis_photo_can_view(diagnosis_photos));
REVOKE ALL ON public.diagnosis_photos FROM anon, PUBLIC;
REVOKE ALL ON public.diagnosis_photos FROM authenticated;
GRANT SELECT ON public.diagnosis_photos TO authenticated;

-- Registra uma foto já enviada ao bucket
CREATE OR REPLACE FUNCTION public.diagnosis_register_photo(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_phase text := coalesce(p ->> 'phase', 'setor');
  v_path text := p ->> 'storage_path';
  v_sector public.diagnosis_cycle_sectors;
  v_action public.diagnosis_action_plans;
  v_env public.diagnosis_cycle_environments;
  v_c public.diagnosis_cycles;
  v_hospital uuid;
  v_cycle uuid;
  v_sector_id uuid;
  v_max bigint;
  v_dup uuid;
  v_personal boolean := coalesce((p ->> 'contains_personal_data')::boolean, false);
  v_f public.diagnosis_photos;
BEGIN
  IF v_phase NOT IN ('setor', 'antes', 'depois') THEN RAISE EXCEPTION 'fase inválida' USING ERRCODE = '22023'; END IF;
  IF v_phase = 'setor' THEN
    SELECT * INTO v_sector FROM public.diagnosis_cycle_sectors WHERE id = (p ->> 'cycle_sector_id')::uuid;
    IF v_sector.id IS NULL OR NOT public.diagnosis_can(v_sector.hospital_id, 'diagnosis.evidence.upload', v_sector.cycle_id, v_sector.id) THEN
      RAISE EXCEPTION 'sem permissão para enviar fotos deste setor' USING ERRCODE = '42501';
    END IF;
    v_hospital := v_sector.hospital_id; v_cycle := v_sector.cycle_id; v_sector_id := v_sector.id;
    SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_cycle;
    IF v_c.status NOT IN ('in_progress', 'technical_review', 'sector_validation') THEN
      RAISE EXCEPTION 'fotos do setor entram com a coleta aberta' USING ERRCODE = '55000';
    END IF;
    IF (p ->> 'cycle_environment_id') IS NOT NULL THEN
      SELECT * INTO v_env FROM public.diagnosis_cycle_environments WHERE id = (p ->> 'cycle_environment_id')::uuid;
      IF v_env.id IS NULL OR v_env.cycle_sector_id <> v_sector_id THEN
        RAISE EXCEPTION 'sala de outro setor' USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSE
    SELECT * INTO v_action FROM public.diagnosis_action_plans WHERE id = (p ->> 'action_id')::uuid;
    IF v_action.id IS NULL OR NOT public.diagnosis_can(v_action.hospital_id, 'diagnosis.actions.manage', v_action.cycle_id, v_action.cycle_sector_id) THEN
      RAISE EXCEPTION 'sem permissão para enviar fotos desta ação' USING ERRCODE = '42501';
    END IF;
    v_hospital := v_action.hospital_id; v_cycle := v_action.cycle_id; v_sector_id := v_action.cycle_sector_id;
    SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_cycle;
    IF v_c.status = 'archived' THEN RAISE EXCEPTION 'ciclo arquivado' USING ERRCODE = '55000'; END IF;
  END IF;

  IF v_path IS NULL OR v_path LIKE '%..%'
     OR v_path NOT LIKE (v_hospital || '/' || v_cycle || '/' || coalesce(v_sector_id::text, 'ciclo') || '/fotos/%') THEN
    RAISE EXCEPTION 'caminho da foto fora da pasta do setor' USING ERRCODE = '42501';
  END IF;
  IF (p ->> 'mime_type') NOT IN ('image/jpeg', 'image/png', 'image/webp')
     OR lower(coalesce(p ->> 'file_name', '')) !~ '\.(jpe?g|png|webp)$' THEN
    RAISE EXCEPTION 'envie uma foto (JPG, PNG ou WEBP)' USING ERRCODE = '23514';
  END IF;
  SELECT coalesce((i.settings ->> 'evidence_max_mb')::bigint, 10) * 1024 * 1024 INTO v_max
    FROM public.diagnosis_module_installations i WHERE i.hospital_id = v_hospital;
  IF (p ->> 'size_bytes')::bigint > least(coalesce(v_max, 10485760), 10485760) THEN
    RAISE EXCEPTION 'foto acima do limite de % MB', least(coalesce(v_max, 10485760), 10485760) / 1048576 USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'diagnosis-evidence' AND o.name = v_path) THEN
    RAISE EXCEPTION 'arquivo não encontrado no armazenamento' USING ERRCODE = '23514';
  END IF;
  SELECT f.id INTO v_dup FROM public.diagnosis_photos f
   WHERE f.cycle_id = v_cycle AND f.sha256 = lower(p ->> 'sha256') AND f.deleted_at IS NULL
     AND f.phase = v_phase AND f.action_id IS NOT DISTINCT FROM v_action.id
     AND f.cycle_sector_id IS NOT DISTINCT FROM v_sector_id;
  IF v_dup IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'photo_id', v_dup);
  END IF;

  PERFORM set_config('diagnosis.rpc', 'on', true);
  INSERT INTO public.diagnosis_photos (hospital_id, cycle_id, cycle_sector_id, cycle_environment_id, action_id, phase,
    storage_path, file_name, mime_type, size_bytes, sha256, caption, taken_on, contains_personal_data, privacy_status, uploaded_by)
  VALUES (v_hospital, v_cycle, v_sector_id, v_env.id, v_action.id, v_phase, v_path, p ->> 'file_name', p ->> 'mime_type',
    (p ->> 'size_bytes')::bigint, lower(p ->> 'sha256'), nullif(trim(p ->> 'caption'), ''),
    coalesce((nullif(p ->> 'taken_on', ''))::date, current_date), v_personal,
    CASE WHEN v_personal THEN 'pending_review' ELSE 'ok' END, auth.uid())
  RETURNING * INTO v_f;
  IF v_personal THEN
    INSERT INTO public.diagnosis_alerts (hospital_id, cycle_id, cycle_sector_id, kind, message)
    VALUES (v_hospital, v_cycle, v_sector_id, 'privacy', 'Foto marcada com possível dado pessoal: revisar antes de liberar');
  END IF;
  RETURN jsonb_build_object('ok', true, 'photo', to_jsonb(v_f));
END;
$$;

-- Legenda, sala, remover, liberar/bloquear (privacidade)
CREATE OR REPLACE FUNCTION public.diagnosis_update_photo(p_photo uuid, p_action text, p jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_f public.diagnosis_photos;
  v_autor boolean;
  v_gestor boolean;
BEGIN
  SELECT * INTO v_f FROM public.diagnosis_photos WHERE id = p_photo AND deleted_at IS NULL FOR UPDATE;
  IF v_f.id IS NULL THEN RAISE EXCEPTION 'foto não encontrada' USING ERRCODE = '42501'; END IF;
  v_autor := v_f.uploaded_by = auth.uid();
  v_gestor := CASE WHEN v_f.phase = 'setor'
                   THEN public.diagnosis_can(v_f.hospital_id, 'diagnosis.review', v_f.cycle_id, v_f.cycle_sector_id)
                   ELSE public.diagnosis_can(v_f.hospital_id, 'diagnosis.actions.manage', v_f.cycle_id, v_f.cycle_sector_id) END;
  IF EXISTS (SELECT 1 FROM public.diagnosis_cycles c WHERE c.id = v_f.cycle_id AND c.status IN ('closed', 'archived'))
     AND v_f.phase = 'setor' THEN
    RAISE EXCEPTION 'ciclo encerrado: fotos do setor não mudam' USING ERRCODE = '55000';
  END IF;
  IF p_action IN ('caption', 'remove') THEN
    IF NOT (v_autor OR v_gestor) THEN RAISE EXCEPTION 'sem permissão para alterar esta foto' USING ERRCODE = '42501'; END IF;
  ELSIF p_action IN ('release', 'block') THEN
    IF NOT public.diagnosis_can(v_f.hospital_id, 'diagnosis.review', v_f.cycle_id, v_f.cycle_sector_id) THEN
      RAISE EXCEPTION 'só o revisor decide a privacidade da foto' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'ação inválida' USING ERRCODE = '22023';
  END IF;
  IF p_action = 'caption' AND (p ->> 'cycle_environment_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_cycle_environments e
        WHERE e.id = (p ->> 'cycle_environment_id')::uuid AND e.cycle_sector_id = v_f.cycle_sector_id) THEN
    RAISE EXCEPTION 'sala de outro setor' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  UPDATE public.diagnosis_photos SET
    caption = CASE WHEN p_action = 'caption' AND p ? 'caption' THEN nullif(trim(p ->> 'caption'), '') ELSE caption END,
    cycle_environment_id = CASE WHEN p_action = 'caption' AND p ? 'cycle_environment_id'
                                THEN (nullif(p ->> 'cycle_environment_id', ''))::uuid ELSE cycle_environment_id END,
    deleted_at = CASE WHEN p_action = 'remove' THEN now() ELSE deleted_at END,
    deleted_by = CASE WHEN p_action = 'remove' THEN auth.uid() ELSE deleted_by END,
    privacy_status = CASE p_action WHEN 'release' THEN 'ok' WHEN 'block' THEN 'blocked' ELSE privacy_status END
  WHERE id = p_photo;
END;
$$;

-- Armazenamento: as pastas "fotos" seguem a mesma regra das fotos;
-- as pastas de evidência dos itens continuam como antes.
CREATE OR REPLACE FUNCTION public.diagnosis_storage_can(p_name text, p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_parts text[] := string_to_array(p_name, '/');
  v_r public.diagnosis_responses;
  v_c public.diagnosis_cycles;
  v_f public.diagnosis_photos;
BEGIN
  IF cardinality(v_parts) <> 5 OR p_name LIKE '%..%' THEN RETURN false; END IF;

  IF v_parts[4] = 'fotos' THEN
    IF v_parts[1] !~ '^[0-9a-f-]{36}$' OR v_parts[2] !~ '^[0-9a-f-]{36}$'
       OR (v_parts[3] <> 'ciclo' AND v_parts[3] !~ '^[0-9a-f-]{36}$') THEN
      RETURN false;
    END IF;
    SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_parts[2]::uuid;
    IF v_c.id IS NULL OR v_c.hospital_id::text <> v_parts[1] THEN RETURN false; END IF;
    IF v_parts[3] <> 'ciclo' AND NOT EXISTS (
         SELECT 1 FROM public.diagnosis_cycle_sectors s WHERE s.id = v_parts[3]::uuid AND s.cycle_id = v_c.id) THEN
      RETURN false;
    END IF;
    IF p_write THEN
      RETURN v_c.status <> 'archived' AND (
        public.diagnosis_can(v_c.hospital_id, 'diagnosis.evidence.upload', v_c.id,
                             CASE WHEN v_parts[3] = 'ciclo' THEN NULL ELSE v_parts[3]::uuid END)
        OR public.diagnosis_can(v_c.hospital_id, 'diagnosis.actions.manage', v_c.id,
                                CASE WHEN v_parts[3] = 'ciclo' THEN NULL ELSE v_parts[3]::uuid END));
    END IF;
    SELECT * INTO v_f FROM public.diagnosis_photos WHERE storage_path = p_name;
    RETURN v_f.id IS NOT NULL AND public.diagnosis_photo_can_view(v_f);
  END IF;

  IF v_parts[4] !~ '^[0-9a-f-]{36}$' THEN RETURN false; END IF;
  SELECT * INTO v_r FROM public.diagnosis_responses WHERE id = v_parts[4]::uuid;
  IF v_r.id IS NULL OR v_r.hospital_id::text <> v_parts[1] OR v_r.cycle_id::text <> v_parts[2]
     OR v_r.cycle_sector_id::text <> v_parts[3] THEN
    RETURN false;
  END IF;
  IF p_write THEN
    RETURN public.diagnosis_can(v_r.hospital_id, 'diagnosis.evidence.upload', v_r.cycle_id, v_r.cycle_sector_id)
       AND EXISTS (SELECT 1 FROM public.diagnosis_cycles c WHERE c.id = v_r.cycle_id
                     AND c.status IN ('in_progress', 'technical_review', 'sector_validation'));
  END IF;
  RETURN public.diagnosis_can_view_sector(v_r.hospital_id, v_r.cycle_id, v_r.cycle_sector_id)
     AND (NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = p_name
                        AND e.privacy_status <> 'ok')
          OR public.diagnosis_can(v_r.hospital_id, 'diagnosis.review', v_r.cycle_id, v_r.cycle_sector_id)
          OR EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = p_name
                       AND e.uploaded_by = auth.uid()));
END;
$$;

-- O arquivo apagado do bucket (upload abortado) não pode estar registrado como foto
DROP POLICY IF EXISTS "diagnosis_evidence_delete" ON storage.objects;
CREATE POLICY "diagnosis_evidence_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'diagnosis-evidence' AND public.diagnosis_storage_can(name, true)
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = name)
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_photos f WHERE f.storage_path = name));

-- ---------------------------------------------------------------------
-- 5. Análise de IA do setor (consultiva: não muda respostas, riscos nem
--    status; fica registrada com data, modelo e autor)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.diagnosis_ai_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.diagnosis_cycles(id) ON DELETE CASCADE,
  cycle_sector_id uuid NOT NULL REFERENCES public.diagnosis_cycle_sectors(id) ON DELETE CASCADE,
  model text NOT NULL,
  answered_items integer NOT NULL DEFAULT 0,
  total_items integer NOT NULL DEFAULT 0,
  result jsonb NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_diag_ai_sector ON public.diagnosis_ai_analyses (cycle_sector_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diag_ai_cycle ON public.diagnosis_ai_analyses (cycle_id);
CREATE INDEX IF NOT EXISTS idx_diag_ai_hospital ON public.diagnosis_ai_analyses (hospital_id);
CREATE INDEX IF NOT EXISTS idx_diag_ai_created_by ON public.diagnosis_ai_analyses (created_by);
CREATE TRIGGER diagnosis_ai_tenant BEFORE INSERT ON public.diagnosis_ai_analyses
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_check_tenant();
CREATE TRIGGER diagnosis_ai_imutavel BEFORE UPDATE ON public.diagnosis_ai_analyses
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_log_imutavel();

ALTER TABLE public.diagnosis_ai_analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "diag ia ler" ON public.diagnosis_ai_analyses FOR SELECT TO authenticated
  USING (public.diagnosis_can(hospital_id, 'diagnosis.reports.view', cycle_id, cycle_sector_id));
REVOKE ALL ON public.diagnosis_ai_analyses FROM anon, PUBLIC;
REVOKE ALL ON public.diagnosis_ai_analyses FROM authenticated;
GRANT SELECT ON public.diagnosis_ai_analyses TO authenticated;

-- Gravada pela função de IA com o token de quem pediu
CREATE OR REPLACE FUNCTION public.diagnosis_save_ai_analysis(p_cycle_sector uuid, p_model text, p_result jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
  v_id uuid;
  v_answered int;
  v_total int;
BEGIN
  SELECT * INTO v_s FROM public.diagnosis_cycle_sectors WHERE id = p_cycle_sector;
  IF v_s.id IS NULL OR NOT public.diagnosis_can(v_s.hospital_id, 'diagnosis.reports.view', v_s.cycle_id, v_s.id) THEN
    RAISE EXCEPTION 'sem permissão para analisar este setor' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_result) <> 'object' OR pg_column_size(p_result) > 200000 THEN
    RAISE EXCEPTION 'resultado inválido' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) FILTER (WHERE status IS NOT NULL), count(*) INTO v_answered, v_total
    FROM public.diagnosis_responses WHERE cycle_sector_id = p_cycle_sector;
  INSERT INTO public.diagnosis_ai_analyses (hospital_id, cycle_id, cycle_sector_id, model, answered_items, total_items, result, created_by)
  VALUES (v_s.hospital_id, v_s.cycle_id, v_s.id, left(coalesce(p_model, 'desconhecido'), 80), v_answered, v_total, p_result, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- 6. Permissões das funções
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.diagnosis_cycle_for_adjust(uuid), public.diagnosis_sector_for_adjust(uuid),
  public.diagnosis_clean_domains(jsonb), public.diagnosis_rule_code(public.diagnosis_cycle_sectors), public.diagnosis_add_cycle_sectors(uuid, jsonb),
  public.diagnosis_update_cycle_sector(uuid, jsonb), public.diagnosis_remove_cycle_sector(uuid),
  public.diagnosis_save_environment(jsonb), public.diagnosis_remove_environment(uuid),
  public.diagnosis_photo_can_view(public.diagnosis_photos), public.diagnosis_register_photo(jsonb),
  public.diagnosis_update_photo(uuid, text, jsonb), public.diagnosis_save_ai_analysis(uuid, text, jsonb),
  public.diagnosis_photos_guard()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diagnosis_add_cycle_sectors(uuid, jsonb), public.diagnosis_update_cycle_sector(uuid, jsonb),
  public.diagnosis_remove_cycle_sector(uuid), public.diagnosis_save_environment(jsonb), public.diagnosis_remove_environment(uuid),
  public.diagnosis_register_photo(jsonb), public.diagnosis_update_photo(uuid, text, jsonb),
  public.diagnosis_save_ai_analysis(uuid, text, jsonb), public.diagnosis_photo_can_view(public.diagnosis_photos),
  public.diagnosis_clean_domains(jsonb), public.diagnosis_rule_code(public.diagnosis_cycle_sectors)
  TO authenticated;
-- auxiliares internas: só pelas outras funções
REVOKE ALL ON FUNCTION public.diagnosis_cycle_for_adjust(uuid), public.diagnosis_sector_for_adjust(uuid) FROM authenticated;
