-- =====================================================================
-- Diagnóstico Situacional — 2/3: funções do servidor (regras de negócio).
--
-- Toda gravação crítica passa por aqui: as funções conferem permissão,
-- tenant, status do ciclo e regras (NA com justificativa, NC com achado e
-- risco, P0 com barreira, evidência obrigatória, ciclo encerrado imutável),
-- e ligam a marca diagnosis.rpc só dentro da transação.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Aplicabilidade
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_json_text_array(p jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(p)) ELSE NULL END;
$$;

-- Cada chave presente é uma condição (E); dentro da chave basta um valor (OU).
-- {"all": true} sem outras chaves = todos os setores.
CREATE OR REPLACE FUNCTION public.diagnosis_rule_applies(
  p_rule jsonb, p_sector_code text, p_macrogroup text, p_env_class text, p_tags text[], p_services text[],
  p_environment_type text, p_cycle_shifts text[], p_criticality text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_conds int := 0;
  v_arr text[];
BEGIN
  IF p_rule IS NULL OR jsonb_typeof(p_rule) <> 'object' THEN RETURN false; END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'sector_codes');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF NOT (p_sector_code = ANY (v_arr)) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'macrogroups');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF p_macrogroup IS NULL OR NOT (p_macrogroup = ANY (v_arr)) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'environmental_classes');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF p_env_class IS NULL OR NOT (p_env_class = ANY (v_arr)) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'tags');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF NOT (coalesce(p_tags, '{}') && v_arr) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'services');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF NOT (coalesce(p_services, '{}') && v_arr) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'environment_types');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF p_environment_type IS NULL OR NOT (p_environment_type = ANY (v_arr)) THEN RETURN false; END IF;
  ELSIF p_environment_type IS NOT NULL THEN
    -- requisito sem tipo de ambiente vale no nível do setor, não por ambiente
    RETURN false;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'shifts');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF cardinality(coalesce(p_cycle_shifts, '{}')) > 0 AND NOT (p_cycle_shifts && v_arr) THEN RETURN false; END IF;
  END IF;
  v_arr := public.diagnosis_json_text_array(p_rule -> 'criticalities');
  IF v_arr IS NOT NULL AND cardinality(v_arr) > 0 THEN
    v_conds := v_conds + 1;
    IF NOT (p_criticality = ANY (v_arr)) THEN RETURN false; END IF;
  END IF;
  RETURN v_conds > 0 OR coalesce((p_rule ->> 'all')::boolean, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.diagnosis_rule_layer(p_rule jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_array_length(coalesce(p_rule -> 'services', '[]')) > 0 THEN 'conditional'
    WHEN jsonb_array_length(coalesce(p_rule -> 'shifts', '[]')) > 0 THEN 'process'
    WHEN jsonb_array_length(coalesce(p_rule -> 'environment_types', '[]')) > 0 THEN 'environment'
    WHEN coalesce((p_rule ->> 'all')::boolean, false)
         AND NOT (p_rule ?| ARRAY['sector_codes', 'macrogroups', 'environmental_classes', 'tags', 'criticalities']) THEN 'core'
    ELSE 'sector' END;
$$;

-- ---------------------------------------------------------------------
-- Importação idempotente de modelo (JSON no formato iras-control/diagnosis-template@1)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_import_template(
  p_payload jsonb, p_hospital uuid DEFAULT NULL, p_publish boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_t jsonb := p_payload -> 'template';
  v_code text := v_t ->> 'code';
  v_version int := coalesce((v_t ->> 'version')::int, 1);
  v_template public.diagnosis_templates;
  v_errors text[] := '{}';
  v_rep jsonb := '{}'::jsonb;
  v_e jsonb;
  v_ins int; v_upd int; v_ign int;
  v_dom_id uuid;
  v_rule jsonb;
  v_crit text;
  v_weight int;
  v_changed boolean;
  v_published boolean;
  v_pairs int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  IF p_hospital IS NULL THEN
    IF NOT public.has_role(v_uid, 'super_admin'::public.app_role) THEN
      RAISE EXCEPTION 'só o administrador do sistema importa modelos globais' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT public.diagnosis_can(p_hospital, 'diagnosis.templates.manage') THEN
    RAISE EXCEPTION 'sem permissão para gerenciar modelos deste hospital' USING ERRCODE = '42501';
  END IF;

  -- Validação completa antes de gravar (tudo ou nada)
  IF p_payload ->> 'format' IS DISTINCT FROM 'iras-control/diagnosis-template@1' THEN
    v_errors := array_append(v_errors, 'formato desconhecido (esperado iras-control/diagnosis-template@1)');
  END IF;
  IF v_code IS NULL OR v_code !~ '^[A-Za-z0-9_.-]{2,40}$' THEN v_errors := array_append(v_errors, 'código do modelo inválido'); END IF;
  IF coalesce(v_t ->> 'name', '') = '' THEN v_errors := array_append(v_errors, 'nome do modelo ausente'); END IF;
  IF jsonb_array_length(coalesce(p_payload -> 'domains', '[]')) = 0 THEN v_errors := array_append(v_errors, 'sem domínios'); END IF;
  IF jsonb_array_length(coalesce(p_payload -> 'requirements', '[]')) = 0 THEN v_errors := array_append(v_errors, 'sem requisitos'); END IF;
  SELECT v_errors || coalesce(array_agg('domínio duplicado: ' || c), '{}') INTO v_errors
    FROM (SELECT x ->> 'code' c FROM jsonb_array_elements(coalesce(p_payload -> 'domains', '[]')) x
          GROUP BY 1 HAVING count(*) > 1) d;
  SELECT v_errors || coalesce(array_agg('setor duplicado: ' || c), '{}') INTO v_errors
    FROM (SELECT x ->> 'code' c FROM jsonb_array_elements(coalesce(p_payload -> 'sectors', '[]')) x
          GROUP BY 1 HAVING count(*) > 1) d;
  SELECT v_errors || coalesce(array_agg('requisito duplicado: ' || c), '{}') INTO v_errors
    FROM (SELECT x ->> 'code' c FROM jsonb_array_elements(coalesce(p_payload -> 'requirements', '[]')) x
          GROUP BY 1 HAVING count(*) > 1) d;
  SELECT v_errors || coalesce(array_agg('grupo de aplicabilidade duplicado: ' || c), '{}') INTO v_errors
    FROM (SELECT x ->> 'code' c FROM jsonb_array_elements(coalesce(p_payload -> 'applicability_groups', '[]')) x
          GROUP BY 1 HAVING count(*) > 1) d;
  FOR v_e IN SELECT * FROM jsonb_array_elements(coalesce(p_payload -> 'requirements', '[]')) LOOP
    v_crit := v_e ->> 'criticality';
    IF coalesce(v_e ->> 'code', '') = '' OR coalesce(v_e ->> 'question', '') = '' THEN
      v_errors := array_append(v_errors, ('requisito sem código ou pergunta: ' || coalesce(v_e ->> 'code', '?')));
    END IF;
    IF v_crit IS NULL OR v_crit NOT IN ('critica', 'alta', 'media', 'baixa') THEN
      v_errors := array_append(v_errors, ('criticidade inválida em ' || coalesce(v_e ->> 'code', '?')));
    ELSIF coalesce((v_e ->> 'weight')::int, -1) <> (CASE v_crit WHEN 'critica' THEN 3 WHEN 'alta' THEN 2 ELSE 1 END) THEN
      v_errors := array_append(v_errors, ('peso incompatível com a criticidade em ' || (v_e ->> 'code')));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_payload -> 'domains') d WHERE d ->> 'code' = v_e ->> 'domain_code') THEN
      v_errors := array_append(v_errors, ('domínio inexistente em ' || coalesce(v_e ->> 'code', '?')));
    END IF;
    IF v_e ? 'applicability' AND v_e ->> 'applicability' IS NOT NULL AND v_e -> 'rule' IS NULL
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_payload -> 'applicability_groups', '[]')) g
                       WHERE g ->> 'code' = v_e ->> 'applicability') THEN
      v_errors := array_append(v_errors, ('grupo de aplicabilidade inexistente em ' || (v_e ->> 'code')));
    END IF;
  END LOOP;
  IF cardinality(v_errors) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'errors', to_jsonb(v_errors));
  END IF;

  PERFORM set_config('diagnosis.rpc', 'on', true);

  SELECT * INTO v_template FROM public.diagnosis_templates t
   WHERE t.hospital_id IS NOT DISTINCT FROM p_hospital AND t.code = v_code AND t.version = v_version;
  v_published := v_template.id IS NOT NULL AND v_template.status <> 'draft';

  IF v_template.id IS NULL THEN
    INSERT INTO public.diagnosis_templates (hospital_id, code, name, description, version, source, created_by)
    VALUES (p_hospital, v_code, v_t ->> 'name', v_t ->> 'description', v_version, v_t ->> 'source', v_uid)
    RETURNING * INTO v_template;
    v_rep := v_rep || jsonb_build_object('template', 'inserido');
  ELSE
    v_rep := v_rep || jsonb_build_object('template', CASE WHEN v_published THEN 'já publicado' ELSE 'existente' END);
  END IF;

  -- Domínios
  v_ins := 0; v_upd := 0; v_ign := 0;
  FOR v_e IN SELECT * FROM jsonb_array_elements(p_payload -> 'domains') LOOP
    SELECT (d.name, d.order_index) IS DISTINCT FROM (v_e ->> 'name', coalesce((v_e ->> 'order')::int, 0)) INTO v_changed
      FROM public.diagnosis_domains d WHERE d.template_id = v_template.id AND d.code = v_e ->> 'code';
    IF v_changed IS NULL THEN
      IF v_published THEN RAISE EXCEPTION 'modelo % v% já publicado: domínio novo %; importe como nova versão', v_code, v_version, v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      INSERT INTO public.diagnosis_domains (template_id, code, name, order_index)
      VALUES (v_template.id, v_e ->> 'code', v_e ->> 'name', coalesce((v_e ->> 'order')::int, 0));
      v_ins := v_ins + 1;
    ELSIF v_changed THEN
      IF v_published THEN RAISE EXCEPTION 'modelo % v% já publicado: domínio % mudou; importe como nova versão', v_code, v_version, v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      UPDATE public.diagnosis_domains SET name = v_e ->> 'name', order_index = coalesce((v_e ->> 'order')::int, 0)
       WHERE template_id = v_template.id AND code = v_e ->> 'code';
      v_upd := v_upd + 1;
    ELSE
      v_ign := v_ign + 1;
    END IF;
  END LOOP;
  v_rep := v_rep || jsonb_build_object('domains', jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'ignored', v_ign));

  -- Setores sugeridos
  v_ins := 0; v_upd := 0; v_ign := 0;
  FOR v_e IN SELECT * FROM jsonb_array_elements(coalesce(p_payload -> 'sectors', '[]')) LOOP
    SELECT (s.name, s.macrogroup, s.environmental_class, s.tags, s.source_note, s.order_index)
           IS DISTINCT FROM (v_e ->> 'name', v_e ->> 'macrogroup', v_e ->> 'environmental_class',
                             coalesce(public.diagnosis_json_text_array(v_e -> 'tags'), '{}'), v_e ->> 'source_note',
                             coalesce((v_e ->> 'order')::int, 0))
      INTO v_changed
      FROM public.diagnosis_template_sectors s WHERE s.template_id = v_template.id AND s.code = v_e ->> 'code';
    IF v_changed IS NULL THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: setor novo %; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      INSERT INTO public.diagnosis_template_sectors (template_id, code, name, macrogroup, environmental_class, tags, source_note, order_index)
      VALUES (v_template.id, v_e ->> 'code', v_e ->> 'name', v_e ->> 'macrogroup', v_e ->> 'environmental_class',
              coalesce(public.diagnosis_json_text_array(v_e -> 'tags'), '{}'), v_e ->> 'source_note', coalesce((v_e ->> 'order')::int, 0));
      v_ins := v_ins + 1;
    ELSIF v_changed THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: setor % mudou; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      UPDATE public.diagnosis_template_sectors SET name = v_e ->> 'name', macrogroup = v_e ->> 'macrogroup',
             environmental_class = v_e ->> 'environmental_class', tags = coalesce(public.diagnosis_json_text_array(v_e -> 'tags'), '{}'),
             source_note = v_e ->> 'source_note', order_index = coalesce((v_e ->> 'order')::int, 0)
       WHERE template_id = v_template.id AND code = v_e ->> 'code';
      v_upd := v_upd + 1;
    ELSE
      v_ign := v_ign + 1;
    END IF;
  END LOOP;
  v_rep := v_rep || jsonb_build_object('sectors', jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'ignored', v_ign));

  -- Grupos de aplicabilidade
  v_ins := 0; v_upd := 0; v_ign := 0;
  FOR v_e IN SELECT * FROM jsonb_array_elements(coalesce(p_payload -> 'applicability_groups', '[]')) LOOP
    SELECT (g.rule, g.description) IS DISTINCT FROM (coalesce(v_e -> 'rule', '{"all": true}'), v_e ->> 'description')
      INTO v_changed
      FROM public.diagnosis_applicability_groups g WHERE g.template_id = v_template.id AND g.code = v_e ->> 'code';
    IF v_changed IS NULL THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: grupo novo %; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      INSERT INTO public.diagnosis_applicability_groups (template_id, code, description, rule)
      VALUES (v_template.id, v_e ->> 'code', v_e ->> 'description', coalesce(v_e -> 'rule', '{"all": true}'));
      v_ins := v_ins + 1;
    ELSIF v_changed THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: grupo % mudou; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      UPDATE public.diagnosis_applicability_groups SET rule = coalesce(v_e -> 'rule', '{"all": true}'), description = v_e ->> 'description'
       WHERE template_id = v_template.id AND code = v_e ->> 'code';
      v_upd := v_upd + 1;
    ELSE
      v_ign := v_ign + 1;
    END IF;
  END LOOP;
  v_rep := v_rep || jsonb_build_object('applicability_groups', jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'ignored', v_ign));

  -- Requisitos
  v_ins := 0; v_upd := 0; v_ign := 0;
  FOR v_e IN SELECT * FROM jsonb_array_elements(p_payload -> 'requirements') LOOP
    SELECT d.id INTO v_dom_id FROM public.diagnosis_domains d WHERE d.template_id = v_template.id AND d.code = v_e ->> 'domain_code';
    v_rule := coalesce(v_e -> 'rule',
                       (SELECT g.rule FROM public.diagnosis_applicability_groups g
                         WHERE g.template_id = v_template.id AND g.code = v_e ->> 'applicability'),
                       '{"all": true}');
    v_crit := v_e ->> 'criticality';
    v_weight := (v_e ->> 'weight')::int;
    SELECT (r.domain_id, r.subdomain, r.question, r.how_to_verify, r.expected_evidence, r.method, r.reference,
            r.criticality, r.weight, r.evidence_required, r.applicability_code, r.rule, r.is_active, r.order_index)
           IS DISTINCT FROM
           (v_dom_id, v_e ->> 'subdomain', v_e ->> 'question', v_e ->> 'how_to_verify', v_e ->> 'expected_evidence',
            v_e ->> 'method', v_e ->> 'reference', v_crit, v_weight::smallint, coalesce((v_e ->> 'evidence_required')::boolean, false),
            v_e ->> 'applicability', v_e -> 'rule', coalesce((v_e ->> 'is_active')::boolean, true), coalesce((v_e ->> 'order')::int, 0))
      INTO v_changed
      FROM public.diagnosis_requirements r WHERE r.template_id = v_template.id AND r.code = v_e ->> 'code';
    IF v_changed IS NULL THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: requisito novo %; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      INSERT INTO public.diagnosis_requirements (template_id, domain_id, code, subdomain, question, how_to_verify,
        expected_evidence, method, reference, criticality, weight, evidence_required, applicability_code, rule, layer,
        is_active, order_index)
      VALUES (v_template.id, v_dom_id, v_e ->> 'code', v_e ->> 'subdomain', v_e ->> 'question', v_e ->> 'how_to_verify',
        v_e ->> 'expected_evidence', v_e ->> 'method', v_e ->> 'reference', v_crit, v_weight,
        coalesce((v_e ->> 'evidence_required')::boolean, false), v_e ->> 'applicability', v_e -> 'rule',
        public.diagnosis_rule_layer(v_rule), coalesce((v_e ->> 'is_active')::boolean, true), coalesce((v_e ->> 'order')::int, 0));
      v_ins := v_ins + 1;
    ELSIF v_changed THEN
      IF v_published THEN RAISE EXCEPTION 'modelo já publicado: requisito % mudou; importe como nova versão', v_e ->> 'code' USING ERRCODE = '55000'; END IF;
      UPDATE public.diagnosis_requirements SET domain_id = v_dom_id, subdomain = v_e ->> 'subdomain', question = v_e ->> 'question',
             how_to_verify = v_e ->> 'how_to_verify', expected_evidence = v_e ->> 'expected_evidence', method = v_e ->> 'method',
             reference = v_e ->> 'reference', criticality = v_crit, weight = v_weight,
             evidence_required = coalesce((v_e ->> 'evidence_required')::boolean, false),
             applicability_code = v_e ->> 'applicability', rule = v_e -> 'rule', layer = public.diagnosis_rule_layer(v_rule),
             is_active = coalesce((v_e ->> 'is_active')::boolean, true), order_index = coalesce((v_e ->> 'order')::int, 0)
       WHERE template_id = v_template.id AND code = v_e ->> 'code';
      v_upd := v_upd + 1;
    ELSE
      v_ign := v_ign + 1;
    END IF;
  END LOOP;
  v_rep := v_rep || jsonb_build_object('requirements', jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'ignored', v_ign));

  IF p_publish AND v_template.status = 'draft' THEN
    UPDATE public.diagnosis_templates SET status = 'published', published_at = now(), published_by = v_uid
     WHERE id = v_template.id;
    v_rep := v_rep || jsonb_build_object('published', true);
  END IF;

  -- Conferência: combinações setor × requisito aplicável com os setores do próprio modelo
  SELECT count(*) INTO v_pairs
    FROM public.diagnosis_template_sectors s
    JOIN public.diagnosis_requirements r ON r.template_id = s.template_id AND r.is_active
    LEFT JOIN public.diagnosis_applicability_groups g ON g.template_id = r.template_id AND g.code = r.applicability_code
   WHERE s.template_id = v_template.id
     AND public.diagnosis_rule_applies(coalesce(r.rule, g.rule, '{"all": true}'), s.code, s.macrogroup,
           s.environmental_class, s.tags, '{}', NULL, '{}', r.criticality);

  RETURN v_rep || jsonb_build_object(
    'ok', true, 'template_id', v_template.id, 'code', v_code, 'version', v_version, 'errors', '[]'::jsonb,
    'totals', jsonb_build_object(
      'domains', (SELECT count(*) FROM public.diagnosis_domains WHERE template_id = v_template.id),
      'sectors', (SELECT count(*) FROM public.diagnosis_template_sectors WHERE template_id = v_template.id),
      'requirements', (SELECT count(*) FROM public.diagnosis_requirements WHERE template_id = v_template.id),
      'applicability_groups', (SELECT count(*) FROM public.diagnosis_applicability_groups WHERE template_id = v_template.id),
      'sector_requirement_pairs', v_pairs));
END;
$$;

-- Publicar / retirar
CREATE OR REPLACE FUNCTION public.diagnosis_set_template_status(p_template uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_t public.diagnosis_templates;
BEGIN
  SELECT * INTO v_t FROM public.diagnosis_templates WHERE id = p_template;
  IF v_t.id IS NULL OR NOT public.diagnosis_can_template(p_template, true) THEN
    RAISE EXCEPTION 'sem permissão para este modelo' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('published', 'retired') THEN RAISE EXCEPTION 'status inválido'; END IF;
  IF p_status = 'published' AND v_t.status <> 'draft' THEN RAISE EXCEPTION 'só rascunhos são publicados'; END IF;
  IF p_status = 'published' AND NOT EXISTS (SELECT 1 FROM public.diagnosis_requirements r WHERE r.template_id = p_template AND r.is_active) THEN
    RAISE EXCEPTION 'modelo sem requisitos ativos';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  UPDATE public.diagnosis_templates
     SET status = p_status,
         published_at = CASE WHEN p_status = 'published' THEN now() ELSE published_at END,
         published_by = CASE WHEN p_status = 'published' THEN auth.uid() ELSE published_by END
   WHERE id = p_template;
END;
$$;

-- Nova versão (ou cópia de modelo global para o hospital) em rascunho
CREATE OR REPLACE FUNCTION public.diagnosis_copy_template(p_template uuid, p_hospital uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_src public.diagnosis_templates;
  v_new uuid;
  v_version int;
BEGIN
  SELECT * INTO v_src FROM public.diagnosis_templates WHERE id = p_template;
  IF v_src.id IS NULL OR NOT public.diagnosis_can_template(p_template, false) THEN
    RAISE EXCEPTION 'modelo não encontrado' USING ERRCODE = '42501';
  END IF;
  IF p_hospital IS NULL THEN
    IF NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = '42501'; END IF;
  ELSIF NOT public.diagnosis_can(p_hospital, 'diagnosis.templates.manage') THEN
    RAISE EXCEPTION 'sem permissão para gerenciar modelos deste hospital' USING ERRCODE = '42501';
  END IF;
  IF v_src.hospital_id IS NOT NULL AND v_src.hospital_id IS DISTINCT FROM p_hospital THEN
    RAISE EXCEPTION 'modelo de outro hospital' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(max(t.version), 0) + 1 INTO v_version FROM public.diagnosis_templates t
   WHERE t.hospital_id IS NOT DISTINCT FROM p_hospital AND t.code = v_src.code;
  INSERT INTO public.diagnosis_templates (hospital_id, code, name, description, version, source, based_on_template_id, created_by)
  VALUES (p_hospital, v_src.code, v_src.name, v_src.description, v_version, v_src.source, v_src.id, auth.uid())
  RETURNING id INTO v_new;
  INSERT INTO public.diagnosis_domains (template_id, code, name, order_index)
    SELECT v_new, code, name, order_index FROM public.diagnosis_domains WHERE template_id = p_template;
  INSERT INTO public.diagnosis_template_sectors (template_id, code, name, macrogroup, environmental_class, tags, source_note, order_index)
    SELECT v_new, code, name, macrogroup, environmental_class, tags, source_note, order_index
      FROM public.diagnosis_template_sectors WHERE template_id = p_template;
  INSERT INTO public.diagnosis_applicability_groups (template_id, code, description, rule)
    SELECT v_new, code, description, rule FROM public.diagnosis_applicability_groups WHERE template_id = p_template;
  INSERT INTO public.diagnosis_requirements (template_id, domain_id, code, subdomain, question, how_to_verify,
      expected_evidence, method, reference, criticality, weight, evidence_required, applicability_code, rule, layer, is_active, order_index)
    SELECT v_new, nd.id, r.code, r.subdomain, r.question, r.how_to_verify, r.expected_evidence, r.method, r.reference,
           r.criticality, r.weight, r.evidence_required, r.applicability_code, r.rule, r.layer, r.is_active, r.order_index
      FROM public.diagnosis_requirements r
      JOIN public.diagnosis_domains od ON od.id = r.domain_id
      JOIN public.diagnosis_domains nd ON nd.template_id = v_new AND nd.code = od.code
     WHERE r.template_id = p_template;
  RETURN v_new;
END;
$$;

-- ---------------------------------------------------------------------
-- Instalação do módulo
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_install_module(p_hospital uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.diagnosis_can(p_hospital, 'diagnosis.install') THEN
    RAISE EXCEPTION 'somente o administrador do hospital instala o módulo' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.diagnosis_module_installations (hospital_id, installed_by)
  VALUES (p_hospital, auth.uid())
  ON CONFLICT (hospital_id) DO UPDATE SET is_active = true
  RETURNING id INTO v_id;
  IF to_regclass('public.hospital_tool_installations') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.marketplace_tools WHERE id = 'diagnostico-situacional') THEN
    UPDATE public.hospital_tool_installations SET is_active = true
     WHERE hospital_id = p_hospital AND tool_id = 'diagnostico-situacional';
    IF NOT FOUND THEN
      INSERT INTO public.hospital_tool_installations (hospital_id, tool_id, installed_by, is_active)
      VALUES (p_hospital, 'diagnostico-situacional', auth.uid(), true);
    END IF;
  END IF;
  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- Ciclo: criação, geração de itens e status
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_create_cycle(p jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_hospital uuid := (p ->> 'hospital_id')::uuid;
  v_cycle uuid;
  v_sector uuid;
  v_s jsonb;
  v_x jsonb;
BEGIN
  IF NOT public.diagnosis_can(v_hospital, 'diagnosis.cycles.create') THEN
    RAISE EXCEPTION 'sem permissão para criar ciclos neste hospital' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.diagnosis_module_installations i WHERE i.hospital_id = v_hospital AND i.is_active) THEN
    RAISE EXCEPTION 'instale o módulo Diagnóstico Situacional neste hospital primeiro' USING ERRCODE = '55000';
  END IF;
  IF (p ->> 'previous_cycle_id') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_cycles c WHERE c.id = (p ->> 'previous_cycle_id')::uuid AND c.hospital_id = v_hospital) THEN
    RAISE EXCEPTION 'ciclo anterior de outro hospital' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.diagnosis_cycles (hospital_id, template_id, code, name, objective, description, starts_on, ends_on,
    shifts, sampling, schedule, settings, previous_cycle_id, created_by)
  VALUES (v_hospital, (p ->> 'template_id')::uuid, p ->> 'code', p ->> 'name', p ->> 'objective', p ->> 'description',
    (p ->> 'starts_on')::date, (p ->> 'ends_on')::date, coalesce(public.diagnosis_json_text_array(p -> 'shifts'), '{}'),
    coalesce(p -> 'sampling', '{}'), coalesce(p -> 'schedule', '[]'), coalesce(p -> 'settings', '{}'),
    (p ->> 'previous_cycle_id')::uuid, auth.uid())
  RETURNING id INTO v_cycle;

  FOR v_s IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'sectors', '[]')) LOOP
    IF (v_s ->> 'sector_id') IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM public.sectors se WHERE se.id = (v_s ->> 'sector_id')::uuid AND se.hospital_id = v_hospital) THEN
      RAISE EXCEPTION 'setor % não pertence a este hospital', v_s ->> 'name' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.diagnosis_cycle_sectors (hospital_id, cycle_id, code, name, macrogroup, environmental_class, tags,
      services, sector_id, scheduled_on, is_pilot)
    VALUES (v_hospital, v_cycle, v_s ->> 'code', v_s ->> 'name', v_s ->> 'macrogroup', v_s ->> 'environmental_class',
      coalesce(public.diagnosis_json_text_array(v_s -> 'tags'), '{}'), coalesce(public.diagnosis_json_text_array(v_s -> 'services'), '{}'),
      (v_s ->> 'sector_id')::uuid, (v_s ->> 'scheduled_on')::date, coalesce((v_s ->> 'is_pilot')::boolean, false))
    RETURNING id INTO v_sector;
    FOR v_x IN SELECT * FROM jsonb_array_elements(coalesce(v_s -> 'environments', '[]')) LOOP
      INSERT INTO public.diagnosis_cycle_environments (hospital_id, cycle_id, cycle_sector_id, name, environment_type, notes)
      VALUES (v_hospital, v_cycle, v_sector, v_x ->> 'name', v_x ->> 'environment_type', v_x ->> 'notes');
    END LOOP;
  END LOOP;

  FOR v_x IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'members', '[]')) LOOP
    IF NOT EXISTS (SELECT 1 FROM public.hospital_users hu WHERE hu.hospital_id = v_hospital AND hu.user_id = (v_x ->> 'user_id')::uuid) THEN
      RAISE EXCEPTION 'membro da equipe sem vínculo com o hospital' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.diagnosis_cycle_members (hospital_id, cycle_id, user_id, role, cycle_sector_id, created_by)
    VALUES (v_hospital, v_cycle, (v_x ->> 'user_id')::uuid, v_x ->> 'role',
      (SELECT cs.id FROM public.diagnosis_cycle_sectors cs WHERE cs.cycle_id = v_cycle AND cs.code = v_x ->> 'sector_code'),
      auth.uid())
    ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN v_cycle;
END;
$$;

-- Congela os requisitos do modelo no ciclo e gera as combinações
-- setor/ambiente × requisito aplicável. Idempotente (chaves únicas).
CREATE OR REPLACE FUNCTION public.diagnosis_generate_items(p_cycle uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_snap int;
  v_ins_sector int;
  v_ins_env int;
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
     AND public.diagnosis_rule_applies(q.rule, s.code, s.macrogroup, s.environmental_class, s.tags, s.services,
                                       NULL, v_c.shifts, q.criticality)
  ON CONFLICT ON CONSTRAINT diagnosis_responses_item_unico DO NOTHING;
  GET DIAGNOSTICS v_ins_sector = ROW_COUNT;

  INSERT INTO public.diagnosis_responses (hospital_id, cycle_id, cycle_sector_id, cycle_environment_id, cycle_requirement_id)
  SELECT v_c.hospital_id, p_cycle, s.id, e.id, q.id
    FROM public.diagnosis_cycle_environments e
    JOIN public.diagnosis_cycle_sectors s ON s.id = e.cycle_sector_id
    JOIN public.diagnosis_cycle_requirements q ON q.cycle_id = p_cycle
   WHERE e.cycle_id = p_cycle
     AND public.diagnosis_rule_applies(q.rule, s.code, s.macrogroup, s.environmental_class, s.tags, s.services,
                                       e.environment_type, v_c.shifts, q.criticality)
  ON CONFLICT ON CONSTRAINT diagnosis_responses_item_unico DO NOTHING;
  GET DIAGNOSTICS v_ins_env = ROW_COUNT;

  SELECT count(*) INTO v_total FROM public.diagnosis_responses WHERE cycle_id = p_cycle;
  RETURN jsonb_build_object('requirements_frozen', v_snap, 'inserted', v_ins_sector + v_ins_env,
                            'inserted_environment_items', v_ins_env, 'total_items', v_total);
END;
$$;

-- Transições do ciclo
CREATE OR REPLACE FUNCTION public.diagnosis_set_cycle_status(p_cycle uuid, p_status text, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_perm text := 'diagnosis.cycles.manage';
  v_ok boolean;
  v_gen jsonb;
  v_pend int;
BEGIN
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = p_cycle FOR UPDATE;
  IF v_c.id IS NULL THEN RAISE EXCEPTION 'ciclo não encontrado' USING ERRCODE = '42501'; END IF;
  IF p_status IN ('closed', 'archived') OR v_c.status IN ('closed', 'archived') THEN v_perm := 'diagnosis.cycles.close'; END IF;
  IF NOT public.diagnosis_can(v_c.hospital_id, v_perm, p_cycle) THEN
    RAISE EXCEPTION 'sem permissão para mudar o status deste ciclo' USING ERRCODE = '42501';
  END IF;
  v_ok := (v_c.status, p_status) IN (
    ('draft', 'planned'), ('planned', 'draft'), ('planned', 'in_progress'),
    ('in_progress', 'technical_review'), ('technical_review', 'in_progress'),
    ('technical_review', 'sector_validation'), ('sector_validation', 'technical_review'),
    ('sector_validation', 'action_planning'), ('action_planning', 'sector_validation'),
    ('action_planning', 'closed'), ('closed', 'archived'), ('closed', 'in_progress'));
  IF NOT v_ok THEN
    RAISE EXCEPTION 'transição inválida: % → %', v_c.status, p_status USING ERRCODE = '55000';
  END IF;
  IF p_status = 'planned' AND NOT EXISTS (SELECT 1 FROM public.diagnosis_cycle_sectors WHERE cycle_id = p_cycle) THEN
    RAISE EXCEPTION 'inclua ao menos um setor antes de planejar' USING ERRCODE = '55000';
  END IF;
  IF p_status = 'in_progress' AND v_c.status = 'planned'
     AND NOT EXISTS (SELECT 1 FROM public.diagnosis_cycle_members WHERE cycle_id = p_cycle AND role = 'evaluator') THEN
    RAISE EXCEPTION 'atribua ao menos um avaliador antes de abrir a coleta' USING ERRCODE = '55000';
  END IF;
  IF p_status = 'closed' THEN
    SELECT count(*) INTO v_pend FROM public.diagnosis_cycle_sectors
     WHERE cycle_id = p_cycle AND status NOT IN ('validated', 'closed');
    IF v_pend > 0 THEN
      RAISE EXCEPTION '% setor(es) ainda sem validação do gestor', v_pend USING ERRCODE = '55000';
    END IF;
  END IF;
  IF v_c.status = 'closed' AND p_status = 'in_progress' AND char_length(coalesce(p_note, '')) < 10 THEN
    RAISE EXCEPTION 'informe o motivo da reabertura (mínimo de 10 caracteres)' USING ERRCODE = '23514';
  END IF;

  PERFORM set_config('diagnosis.rpc', 'on', true);
  IF p_status = 'closed' THEN
    -- antes do ciclo: depois do status 'closed' os gatilhos bloqueiam alterações
    UPDATE public.diagnosis_cycle_sectors SET status = 'closed', closed_at = now()
     WHERE cycle_id = p_cycle AND status = 'validated';
  END IF;
  UPDATE public.diagnosis_cycles
     SET status = p_status,
         activated_at = CASE WHEN p_status = 'in_progress' AND activated_at IS NULL THEN now() ELSE activated_at END,
         closed_at = CASE WHEN p_status = 'closed' THEN now() WHEN p_status = 'in_progress' THEN NULL ELSE closed_at END,
         closed_by = CASE WHEN p_status = 'closed' THEN auth.uid() WHEN p_status = 'in_progress' THEN NULL ELSE closed_by END
   WHERE id = p_cycle;

  IF v_c.status = 'closed' AND p_status = 'in_progress' THEN
    -- reabertura: setores voltam a "validado" para permitir a correção
    UPDATE public.diagnosis_cycle_sectors SET status = 'validated', closed_at = NULL
     WHERE cycle_id = p_cycle AND status = 'closed';
  END IF;
  IF p_note IS NOT NULL THEN
    INSERT INTO public.diagnosis_audit_log (hospital_id, cycle_id, entity, entity_id, action, actor, changed)
    VALUES (v_c.hospital_id, p_cycle, 'diagnosis_cycles', p_cycle, 'status_note', auth.uid(),
            jsonb_build_object('from', v_c.status, 'to', p_status, 'note', p_note));
  END IF;
  IF p_status = 'in_progress' AND v_c.status = 'planned' THEN
    v_gen := public.diagnosis_generate_items(p_cycle);
  END IF;
  RETURN jsonb_build_object('status', p_status, 'items', v_gen);
END;
$$;

-- ---------------------------------------------------------------------
-- Respostas (regras no servidor; idempotente; conflito explícito)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_save_response(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mut uuid := (p ->> 'mutation_id')::uuid;
  v_prev jsonb;
  v_r public.diagnosis_responses;
  v_c public.diagnosis_cycles;
  v_q public.diagnosis_cycle_requirements;
  v_status text := nullif(p ->> 'status', '');
  v_submit boolean := coalesce((p ->> 'submit')::boolean, false);
  v_imp smallint := nullif(p ->> 'impact', '')::smallint;
  v_pro smallint := nullif(p ->> 'probability', '')::smallint;
  v_urg smallint := nullif(p ->> 'urgency', '')::smallint;
  v_immediate boolean := coalesce((p ->> 'immediate_risk')::boolean, false);
  v_priority text;
  v_errors text[] := '{}';
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  IF v_mut IS NOT NULL THEN
    SELECT result INTO v_prev FROM public.diagnosis_sync_mutations WHERE mutation_id = v_mut AND user_id = v_uid;
    IF v_prev IS NOT NULL THEN RETURN v_prev || jsonb_build_object('replayed', true); END IF;
  END IF;

  SELECT * INTO v_r FROM public.diagnosis_responses WHERE id = (p ->> 'response_id')::uuid FOR UPDATE;
  IF v_r.id IS NULL THEN RAISE EXCEPTION 'item não encontrado' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_r.cycle_id;
  SELECT * INTO v_q FROM public.diagnosis_cycle_requirements WHERE id = v_r.cycle_requirement_id;
  IF NOT public.diagnosis_can(v_r.hospital_id, 'diagnosis.collect', v_r.cycle_id, v_r.cycle_sector_id) THEN
    RAISE EXCEPTION 'sem permissão para coletar neste setor' USING ERRCODE = '42501';
  END IF;
  IF v_c.status NOT IN ('in_progress', 'technical_review', 'sector_validation') THEN
    RAISE EXCEPTION 'coleta fechada neste ciclo (status %)', v_c.status USING ERRCODE = '55000';
  END IF;
  IF v_r.state = 'approved' THEN
    RAISE EXCEPTION 'item já aprovado na revisão: mudanças só pela revisão técnica' USING ERRCODE = '55000';
  END IF;
  -- nunca sobrescrever silenciosamente uma edição mais nova
  IF (p ->> 'expected_version') IS NOT NULL AND (p ->> 'expected_version')::int <> v_r.version THEN
    RETURN jsonb_build_object('ok', false, 'conflict', true, 'current', to_jsonb(v_r));
  END IF;

  IF v_status IS NOT NULL AND v_status NOT IN ('C', 'PC', 'NC', 'NA', 'NO') THEN
    v_errors := array_append(v_errors, 'status inválido');
  END IF;
  v_priority := public.diagnosis_priority(v_imp * v_pro * v_urg, v_immediate);
  IF v_immediate AND char_length(coalesce(p ->> 'immediate_risk_justification', '')) < 5 THEN
    v_errors := array_append(v_errors, 'risco imediato (P0) exige justificativa');
  END IF;

  IF v_submit THEN
    IF v_status IS NULL THEN v_errors := array_append(v_errors, 'escolha C, PC, NC, NA ou NO'); END IF;
    IF v_status = 'NA' AND char_length(coalesce(p ->> 'na_justification', '')) < 5 THEN
      v_errors := array_append(v_errors, 'NA exige justificativa');
    END IF;
    IF v_status IN ('NC', 'PC') AND char_length(coalesce(p ->> 'finding', '')) < 5 THEN
      v_errors := array_append(v_errors, CASE v_status WHEN 'NC' THEN 'NC exige achado objetivo' ELSE 'PC exige achado objetivo' END);
    END IF;
    IF v_status = 'NC' AND (v_imp IS NULL OR v_pro IS NULL OR v_urg IS NULL) AND NOT v_immediate THEN
      v_errors := array_append(v_errors, 'NC exige risco: informe impacto, probabilidade e urgência');
    END IF;
    IF v_priority = 'P0' AND char_length(coalesce(p ->> 'immediate_action', '')) < 5 THEN
      v_errors := array_append(v_errors, 'P0 exige barreira/ação imediata');
    END IF;
    IF v_q.evidence_required AND v_status IN ('C', 'PC', 'NC')
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.response_id = v_r.id AND e.deleted_at IS NULL
                         AND e.privacy_status <> 'blocked') THEN
      v_errors := array_append(v_errors, 'este requisito exige evidência anexada');
    END IF;
  END IF;
  IF cardinality(v_errors) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'errors', to_jsonb(v_errors));
  END IF;

  PERFORM set_config('diagnosis.rpc', 'on', true);
  UPDATE public.diagnosis_responses SET
    status = v_status,
    finding = nullif(p ->> 'finding', ''),
    na_justification = nullif(p ->> 'na_justification', ''),
    impact = v_imp, probability = v_pro, urgency = v_urg,
    priority = CASE WHEN v_status IN ('NC', 'PC', 'NO') OR v_immediate THEN v_priority END,
    immediate_risk = v_immediate,
    immediate_risk_justification = nullif(p ->> 'immediate_risk_justification', ''),
    immediate_action = nullif(p ->> 'immediate_action', ''),
    shift = nullif(p ->> 'shift', ''),
    answered_by = v_uid,
    answered_at = CASE WHEN v_status IS NOT NULL THEN now() ELSE answered_at END,
    state = CASE WHEN v_submit THEN 'submitted' ELSE state END,
    submitted_at = CASE WHEN v_submit THEN now() ELSE submitted_at END,
    version = version + 1,
    last_mutation_id = v_mut
  WHERE id = v_r.id
  RETURNING * INTO v_r;

  UPDATE public.diagnosis_cycle_sectors SET status = 'collecting'
   WHERE id = v_r.cycle_sector_id AND status = 'not_started' AND v_status IS NOT NULL;

  IF v_r.priority IN ('P0', 'P1') AND NOT EXISTS (
       SELECT 1 FROM public.diagnosis_alerts a WHERE a.response_id = v_r.id AND a.kind = lower(v_r.priority) AND a.acknowledged_at IS NULL) THEN
    INSERT INTO public.diagnosis_alerts (hospital_id, cycle_id, cycle_sector_id, response_id, kind, message)
    VALUES (v_r.hospital_id, v_r.cycle_id, v_r.cycle_sector_id, v_r.id, lower(v_r.priority),
            v_r.priority || ' em ' || v_q.code || ': ' || left(coalesce(v_r.finding, v_q.question), 180));
  END IF;

  v_result := jsonb_build_object('ok', true, 'response', to_jsonb(v_r));
  IF v_mut IS NOT NULL THEN
    INSERT INTO public.diagnosis_sync_mutations (mutation_id, hospital_id, user_id, kind, entity_id, result)
    VALUES (v_mut, v_r.hospital_id, v_uid, 'save_response', v_r.id, v_result)
    ON CONFLICT (mutation_id) DO NOTHING;
  END IF;
  RETURN v_result;
END;
$$;

-- Enviar o setor para revisão técnica
CREATE OR REPLACE FUNCTION public.diagnosis_submit_sector(p_cycle_sector uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
  v_unanswered int;
  v_missing int;
  v_count int;
BEGIN
  SELECT * INTO v_s FROM public.diagnosis_cycle_sectors WHERE id = p_cycle_sector FOR UPDATE;
  IF v_s.id IS NULL OR NOT public.diagnosis_can(v_s.hospital_id, 'diagnosis.collect', v_s.cycle_id, v_s.id) THEN
    RAISE EXCEPTION 'sem permissão para este setor' USING ERRCODE = '42501';
  END IF;
  SELECT count(*) FILTER (WHERE r.status IS NULL),
         count(*) FILTER (WHERE q.evidence_required AND r.status IN ('C', 'PC', 'NC')
                            AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.response_id = r.id
                                              AND e.deleted_at IS NULL AND e.privacy_status <> 'blocked'))
    INTO v_unanswered, v_missing
    FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
   WHERE r.cycle_sector_id = p_cycle_sector;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  IF v_unanswered > 0 THEN
    RETURN jsonb_build_object('ok', false, 'unanswered', v_unanswered,
                              'errors', jsonb_build_array(v_unanswered || ' item(ns) sem resposta (use NO quando não observado)'));
  END IF;
  IF v_missing > 0 THEN
    UPDATE public.diagnosis_cycle_sectors SET status = 'evidence_pending' WHERE id = p_cycle_sector;
    RETURN jsonb_build_object('ok', false, 'evidence_missing', v_missing,
                              'errors', jsonb_build_array(v_missing || ' item(ns) exigem evidência'));
  END IF;
  -- resposta de rascunho/devolvida só vai para revisão se passar nas regras de envio
  SELECT count(*) INTO v_count FROM public.diagnosis_responses r
   WHERE r.cycle_sector_id = p_cycle_sector AND r.state IN ('draft', 'returned') AND (
         (r.status = 'NA' AND char_length(coalesce(r.na_justification, '')) < 5)
      OR (r.status IN ('NC', 'PC') AND char_length(coalesce(r.finding, '')) < 5)
      OR (r.status = 'NC' AND r.npr IS NULL AND NOT r.immediate_risk)
      OR (r.priority = 'P0' AND char_length(coalesce(r.immediate_action, '')) < 5));
  IF v_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'incomplete', v_count,
                              'errors', jsonb_build_array(v_count || ' item(ns) incompletos (justificativa, achado, risco ou barreira)'));
  END IF;
  UPDATE public.diagnosis_responses SET state = 'submitted', submitted_at = now(), version = version + 1
   WHERE cycle_sector_id = p_cycle_sector AND state IN ('draft', 'returned');
  GET DIAGNOSTICS v_count = ROW_COUNT;
  UPDATE public.diagnosis_cycle_sectors SET status = 'review_pending' WHERE id = p_cycle_sector;
  RETURN jsonb_build_object('ok', true, 'submitted', v_count);
END;
$$;

-- Status do setor depois da revisão
CREATE OR REPLACE FUNCTION public.diagnosis_refresh_sector_status(p_cycle_sector uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_returned int; v_pending int; v_total int;
BEGIN
  SELECT count(*) FILTER (WHERE state = 'returned'), count(*) FILTER (WHERE state IN ('draft', 'submitted')), count(*)
    INTO v_returned, v_pending, v_total
    FROM public.diagnosis_responses WHERE cycle_sector_id = p_cycle_sector;
  UPDATE public.diagnosis_cycle_sectors SET status = CASE
      WHEN v_returned > 0 THEN 'returned'
      WHEN v_pending = 0 AND v_total > 0 THEN 'manager_validation'
      ELSE 'review_pending' END
   WHERE id = p_cycle_sector AND status IN ('review_pending', 'returned', 'manager_validation', 'collecting', 'evidence_pending');
END;
$$;

-- Revisão técnica de uma resposta
CREATE OR REPLACE FUNCTION public.diagnosis_review_response(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_r public.diagnosis_responses;
  v_q public.diagnosis_cycle_requirements;
  v_decision text := p ->> 'decision';
  v_new text := nullif(p ->> 'new_status', '');
  v_comment text := nullif(p ->> 'comment', '');
  v_just text := nullif(p ->> 'justification', '');
BEGIN
  SELECT * INTO v_r FROM public.diagnosis_responses WHERE id = (p ->> 'response_id')::uuid FOR UPDATE;
  IF v_r.id IS NULL OR NOT public.diagnosis_can(v_r.hospital_id, 'diagnosis.review', v_r.cycle_id, v_r.cycle_sector_id) THEN
    RAISE EXCEPTION 'sem permissão para revisar' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_q FROM public.diagnosis_cycle_requirements WHERE id = v_r.cycle_requirement_id;
  IF v_r.state <> 'submitted' AND v_decision <> 'reclassified' THEN
    RAISE EXCEPTION 'só respostas enviadas são revisadas' USING ERRCODE = '55000';
  END IF;
  IF v_decision NOT IN ('approved', 'returned', 'reclassified') THEN RAISE EXCEPTION 'decisão inválida'; END IF;
  IF v_decision = 'returned' AND char_length(coalesce(v_comment, '')) < 5 THEN
    RAISE EXCEPTION 'devolver exige comentário' USING ERRCODE = '23514';
  END IF;
  IF v_decision = 'reclassified' AND (v_new IS NULL OR v_new NOT IN ('C', 'PC', 'NC', 'NA', 'NO')
                                       OR char_length(coalesce(v_just, '')) < 10) THEN
    RAISE EXCEPTION 'reclassificar exige o novo status e justificativa (mínimo de 10 caracteres)' USING ERRCODE = '23514';
  END IF;
  -- NC alta/crítica sem ação imediata só é aprovada com justificativa do revisor
  IF v_decision = 'approved' AND v_r.status = 'NC' AND v_q.criticality IN ('critica', 'alta')
     AND char_length(coalesce(v_r.immediate_action, '')) < 5 AND char_length(coalesce(v_just, '')) < 10 THEN
    RAISE EXCEPTION 'NC de criticidade alta/crítica sem ação imediata: aprove com justificativa' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  INSERT INTO public.diagnosis_reviews (hospital_id, cycle_id, response_id, reviewer_id, decision, comment,
    previous_status, new_status, justification)
  VALUES (v_r.hospital_id, v_r.cycle_id, v_r.id, auth.uid(), v_decision, v_comment, v_r.status,
          CASE WHEN v_decision = 'reclassified' THEN v_new ELSE v_r.status END, v_just);
  UPDATE public.diagnosis_responses SET
    status = CASE WHEN v_decision = 'reclassified' THEN v_new ELSE status END,
    na_justification = CASE WHEN v_decision = 'reclassified' AND v_new = 'NA' THEN coalesce(na_justification, v_just) ELSE na_justification END,
    state = CASE v_decision WHEN 'returned' THEN 'returned' ELSE 'approved' END,
    reviewed_by = auth.uid(), reviewed_at = now(), review_comment = coalesce(v_comment, v_just),
    version = version + 1
  WHERE id = v_r.id RETURNING * INTO v_r;
  PERFORM public.diagnosis_refresh_sector_status(v_r.cycle_sector_id);
  RETURN jsonb_build_object('ok', true, 'response', to_jsonb(v_r));
END;
$$;

-- Aprovação em lote: só itens conformes e sem risco
CREATE OR REPLACE FUNCTION public.diagnosis_review_batch_approve(p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_r public.diagnosis_responses;
  v_ok int := 0; v_skip int := 0;
  v_sectors uuid[] := '{}';
BEGIN
  FOR v_r IN SELECT * FROM public.diagnosis_responses WHERE id = ANY (p_ids) FOR UPDATE LOOP
    IF v_r.state = 'submitted' AND v_r.status IN ('C', 'NA') AND v_r.priority IS NULL AND NOT v_r.immediate_risk
       AND public.diagnosis_can(v_r.hospital_id, 'diagnosis.review', v_r.cycle_id, v_r.cycle_sector_id) THEN
      PERFORM set_config('diagnosis.rpc', 'on', true);
      INSERT INTO public.diagnosis_reviews (hospital_id, cycle_id, response_id, reviewer_id, decision, previous_status, new_status, comment)
      VALUES (v_r.hospital_id, v_r.cycle_id, v_r.id, auth.uid(), 'approved', v_r.status, v_r.status, 'aprovação em lote');
      UPDATE public.diagnosis_responses SET state = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), version = version + 1
       WHERE id = v_r.id;
      v_ok := v_ok + 1;
      v_sectors := array_append(v_sectors, v_r.cycle_sector_id);
    ELSE
      v_skip := v_skip + 1;
    END IF;
  END LOOP;
  PERFORM public.diagnosis_refresh_sector_status(s) FROM unnest(ARRAY(SELECT DISTINCT unnest(v_sectors))) s;
  RETURN jsonb_build_object('approved', v_ok, 'skipped', v_skip);
END;
$$;

-- Validação factual do gestor (não apaga achado; contraprova vai para revisão)
CREATE OR REPLACE FUNCTION public.diagnosis_validate_sector(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s public.diagnosis_cycle_sectors;
  v_decision text := p ->> 'decision';
  v_ack boolean := coalesce((p ->> 'p0_acknowledged')::boolean, false);
  v_has_p0 boolean;
BEGIN
  SELECT * INTO v_s FROM public.diagnosis_cycle_sectors WHERE id = (p ->> 'cycle_sector_id')::uuid FOR UPDATE;
  IF v_s.id IS NULL OR NOT public.diagnosis_can(v_s.hospital_id, 'diagnosis.sector.validate', v_s.cycle_id, v_s.id) THEN
    RAISE EXCEPTION 'só o gestor do setor (ou administrador) valida este setor' USING ERRCODE = '42501';
  END IF;
  IF v_decision NOT IN ('accepted', 'contested', 'pending') THEN RAISE EXCEPTION 'decisão inválida'; END IF;
  IF v_s.status <> 'manager_validation' AND v_decision <> 'pending' THEN
    RAISE EXCEPTION 'o setor ainda não está pronto para validação (status %)', v_s.status USING ERRCODE = '55000';
  END IF;
  IF v_decision = 'contested' AND char_length(coalesce(p ->> 'counter_evidence', '')) < 10 THEN
    RAISE EXCEPTION 'contestar exige contraprova descrita (mínimo de 10 caracteres)' USING ERRCODE = '23514';
  END IF;
  v_has_p0 := EXISTS (SELECT 1 FROM public.diagnosis_responses r WHERE r.cycle_sector_id = v_s.id AND r.priority = 'P0')
           OR EXISTS (SELECT 1 FROM public.diagnosis_risks k WHERE k.cycle_sector_id = v_s.id AND k.priority = 'P0' AND k.status <> 'closed');
  IF v_decision = 'accepted' AND v_has_p0 AND NOT v_ack THEN
    RAISE EXCEPTION 'há P0 no setor: registre a ciência formal antes de validar' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  INSERT INTO public.diagnosis_validations (hospital_id, cycle_id, cycle_sector_id, manager_id, decision, statement,
    strengths, counter_evidence, p0_acknowledged)
  VALUES (v_s.hospital_id, v_s.cycle_id, v_s.id, auth.uid(), v_decision, p ->> 'statement', p ->> 'strengths',
          p ->> 'counter_evidence', v_ack AND v_has_p0);
  UPDATE public.diagnosis_cycle_sectors SET
    status = CASE v_decision WHEN 'accepted' THEN 'validated' ELSE status END,
    p0_ack_by = CASE WHEN v_decision = 'accepted' AND v_has_p0 THEN auth.uid() ELSE p0_ack_by END,
    p0_ack_at = CASE WHEN v_decision = 'accepted' AND v_has_p0 THEN now() ELSE p0_ack_at END,
    p0_ack_note = CASE WHEN v_decision = 'accepted' AND v_has_p0 THEN p ->> 'statement' ELSE p0_ack_note END
  WHERE id = v_s.id;
  RETURN jsonb_build_object('ok', true, 'decision', v_decision);
END;
$$;

-- ---------------------------------------------------------------------
-- Evidências
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_allowed_mime(p_mime text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain');
$$;

CREATE OR REPLACE FUNCTION public.diagnosis_register_evidence(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_r public.diagnosis_responses;
  v_c public.diagnosis_cycles;
  v_kind text := p ->> 'kind';
  v_path text := p ->> 'storage_path';
  v_max bigint;
  v_dup uuid;
  v_e public.diagnosis_evidences;
  v_personal boolean := coalesce((p ->> 'contains_personal_data')::boolean, false);
BEGIN
  SELECT * INTO v_r FROM public.diagnosis_responses WHERE id = (p ->> 'response_id')::uuid;
  IF v_r.id IS NULL OR NOT public.diagnosis_can(v_r.hospital_id, 'diagnosis.evidence.upload', v_r.cycle_id, v_r.cycle_sector_id) THEN
    RAISE EXCEPTION 'sem permissão para anexar evidência neste setor' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = v_r.cycle_id;
  IF v_c.status NOT IN ('in_progress', 'technical_review', 'sector_validation') THEN
    RAISE EXCEPTION 'coleta fechada neste ciclo' USING ERRCODE = '55000';
  END IF;
  IF v_kind IN ('photo', 'file') THEN
    IF v_path IS NULL OR v_path NOT LIKE (v_r.hospital_id || '/' || v_r.cycle_id || '/' || v_r.cycle_sector_id || '/' || v_r.id || '/%')
       OR v_path LIKE '%..%' THEN
      RAISE EXCEPTION 'caminho da evidência fora da pasta do item' USING ERRCODE = '42501';
    END IF;
    IF NOT public.diagnosis_allowed_mime(p ->> 'mime_type') THEN
      RAISE EXCEPTION 'tipo de arquivo não permitido (%)', p ->> 'mime_type' USING ERRCODE = '23514';
    END IF;
    IF lower(coalesce(p ->> 'file_name', '')) !~ '\.(jpe?g|png|webp|pdf|docx|xlsx|txt)$' THEN
      RAISE EXCEPTION 'extensão de arquivo não permitida' USING ERRCODE = '23514';
    END IF;
    SELECT coalesce((i.settings ->> 'evidence_max_mb')::bigint, 10) * 1024 * 1024 INTO v_max
      FROM public.diagnosis_module_installations i WHERE i.hospital_id = v_r.hospital_id;
    IF (p ->> 'size_bytes')::bigint > coalesce(v_max, 10485760) THEN
      RAISE EXCEPTION 'arquivo acima do limite de % MB', coalesce(v_max, 10485760) / 1048576 USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'diagnosis-evidence' AND o.name = v_path) THEN
      RAISE EXCEPTION 'arquivo não encontrado no armazenamento' USING ERRCODE = '23514';
    END IF;
    SELECT e.id INTO v_dup FROM public.diagnosis_evidences e
     WHERE e.response_id = v_r.id AND e.sha256 = p ->> 'sha256' AND e.deleted_at IS NULL;
    IF v_dup IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'duplicate', true, 'evidence_id', v_dup);
    END IF;
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  INSERT INTO public.diagnosis_evidences (hospital_id, cycle_id, cycle_sector_id, response_id, kind, storage_path,
    file_name, mime_type, size_bytes, sha256, url, description, contains_personal_data, privacy_status, uploaded_by)
  VALUES (v_r.hospital_id, v_r.cycle_id, v_r.cycle_sector_id, v_r.id, v_kind,
    CASE WHEN v_kind IN ('photo', 'file') THEN v_path END, p ->> 'file_name', p ->> 'mime_type',
    (p ->> 'size_bytes')::bigint, lower(p ->> 'sha256'), p ->> 'url', p ->> 'description', v_personal,
    CASE WHEN v_personal THEN 'pending_review' ELSE 'ok' END, auth.uid())
  RETURNING * INTO v_e;
  IF v_personal THEN
    INSERT INTO public.diagnosis_alerts (hospital_id, cycle_id, cycle_sector_id, response_id, evidence_id, kind, message)
    VALUES (v_r.hospital_id, v_r.cycle_id, v_r.cycle_sector_id, v_r.id, v_e.id, 'privacy',
            'Evidência marcada com possível dado pessoal: revisar antes de liberar');
  END IF;
  RETURN jsonb_build_object('ok', true, 'evidence', to_jsonb(v_e));
END;
$$;

-- Remoção lógica (autor, enquanto a coleta está aberta) ou decisão de privacidade (revisor)
CREATE OR REPLACE FUNCTION public.diagnosis_update_evidence(p_evidence uuid, p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_e public.diagnosis_evidences;
BEGIN
  SELECT * INTO v_e FROM public.diagnosis_evidences WHERE id = p_evidence FOR UPDATE;
  IF v_e.id IS NULL THEN RAISE EXCEPTION 'evidência não encontrada' USING ERRCODE = '42501'; END IF;
  IF p_action = 'remove' THEN
    -- o autor remove enquanto o item não foi aprovado; depois, só o revisor
    IF NOT (v_e.uploaded_by = auth.uid()
            AND public.diagnosis_can(v_e.hospital_id, 'diagnosis.evidence.upload', v_e.cycle_id, v_e.cycle_sector_id)
            AND EXISTS (SELECT 1 FROM public.diagnosis_responses r WHERE r.id = v_e.response_id AND r.state <> 'approved'))
       AND NOT public.diagnosis_can(v_e.hospital_id, 'diagnosis.review', v_e.cycle_id, v_e.cycle_sector_id) THEN
      RAISE EXCEPTION 'sem permissão para remover esta evidência' USING ERRCODE = '42501';
    END IF;
  ELSIF p_action IN ('release', 'block') THEN
    IF NOT public.diagnosis_can(v_e.hospital_id, 'diagnosis.review', v_e.cycle_id, v_e.cycle_sector_id) THEN
      RAISE EXCEPTION 'só o revisor decide a privacidade da evidência' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'ação inválida';
  END IF;
  PERFORM set_config('diagnosis.rpc', 'on', true);
  UPDATE public.diagnosis_evidences SET
    deleted_at = CASE WHEN p_action = 'remove' THEN now() ELSE deleted_at END,
    deleted_by = CASE WHEN p_action = 'remove' THEN auth.uid() ELSE deleted_by END,
    privacy_status = CASE p_action WHEN 'release' THEN 'ok' WHEN 'block' THEN 'blocked' ELSE privacy_status END
  WHERE id = p_evidence;
  IF p_action IN ('release', 'block') THEN
    UPDATE public.diagnosis_alerts SET acknowledged_by = auth.uid(), acknowledged_at = now()
     WHERE evidence_id = p_evidence AND acknowledged_at IS NULL;
  END IF;
END;
$$;

-- Ciência de alerta
CREATE OR REPLACE FUNCTION public.diagnosis_ack_alert(p_alert uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_a public.diagnosis_alerts;
BEGIN
  SELECT * INTO v_a FROM public.diagnosis_alerts WHERE id = p_alert;
  IF v_a.id IS NULL OR NOT (public.diagnosis_can(v_a.hospital_id, 'diagnosis.risks.manage', v_a.cycle_id, v_a.cycle_sector_id)
                            OR public.diagnosis_can(v_a.hospital_id, 'diagnosis.sector.validate', v_a.cycle_id, v_a.cycle_sector_id)) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = '42501';
  END IF;
  UPDATE public.diagnosis_alerts SET acknowledged_by = auth.uid(), acknowledged_at = now() WHERE id = p_alert AND acknowledged_at IS NULL;
END;
$$;

-- Alertas de risco P0/P1 cadastrados diretamente
CREATE OR REPLACE FUNCTION public.diagnosis_risk_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.priority IN ('P0', 'P1') AND NEW.status IN ('open', 'mitigating')
     AND (TG_OP = 'INSERT' OR OLD.priority IS DISTINCT FROM NEW.priority)
     AND NOT EXISTS (SELECT 1 FROM public.diagnosis_alerts a WHERE a.risk_id = NEW.id AND a.kind = lower(NEW.priority) AND a.acknowledged_at IS NULL) THEN
    INSERT INTO public.diagnosis_alerts (hospital_id, cycle_id, cycle_sector_id, response_id, risk_id, kind, message)
    VALUES (NEW.hospital_id, NEW.cycle_id, NEW.cycle_sector_id, NEW.response_id, NEW.id, lower(NEW.priority),
            NEW.priority || ': ' || left(NEW.title, 200));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER diagnosis_risks_alerta AFTER INSERT OR UPDATE ON public.diagnosis_risks
  FOR EACH ROW EXECUTE FUNCTION public.diagnosis_risk_alert();

-- Ações vencidas viram alerta (chamada ao abrir o painel)
CREATE OR REPLACE FUNCTION public.diagnosis_refresh_overdue_alerts(p_cycle uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_n int;
BEGIN
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = p_cycle;
  IF v_c.id IS NULL OR NOT public.diagnosis_can(v_c.hospital_id, 'diagnosis.view', p_cycle) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.diagnosis_alerts (hospital_id, cycle_id, cycle_sector_id, kind, message)
  SELECT a.hospital_id, a.cycle_id, a.cycle_sector_id, 'action_overdue',
         'Ação vencida em ' || to_char(a.due_date, 'DD/MM/YYYY') || ': ' || left(a.what, 180)
    FROM public.diagnosis_action_plans a
   WHERE a.cycle_id = p_cycle AND a.status IN ('not_started', 'in_progress', 'blocked') AND a.due_date < current_date
     AND NOT EXISTS (SELECT 1 FROM public.diagnosis_alerts x WHERE x.cycle_id = p_cycle AND x.kind = 'action_overdue'
                       AND x.acknowledged_at IS NULL AND x.message LIKE '%' || left(a.what, 180));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- ---------------------------------------------------------------------
-- Métricas: fonte única do painel e dos relatórios
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_metrics(p_cycle uuid, p_filters jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c public.diagnosis_cycles;
  v_sectors uuid[] := ARRAY(SELECT jsonb_array_elements_text(coalesce(p_filters -> 'sector_ids', '[]'))::uuid);
  v_domains text[] := ARRAY(SELECT jsonb_array_elements_text(coalesce(p_filters -> 'domain_codes', '[]')));
  v_out jsonb;
BEGIN
  SELECT * INTO v_c FROM public.diagnosis_cycles WHERE id = p_cycle;
  IF v_c.id IS NULL OR NOT public.diagnosis_can(v_c.hospital_id, 'diagnosis.reports.view', p_cycle) THEN
    RAISE EXCEPTION 'sem permissão para ver este ciclo' USING ERRCODE = '42501';
  END IF;

  WITH base AS (
    SELECT r.id, r.cycle_sector_id, r.status, r.state, r.priority, q.weight, q.code AS req_code, q.question,
           q.domain_code, q.domain_name, q.domain_order,
           EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.response_id = r.id AND e.deleted_at IS NULL
                     AND e.privacy_status <> 'blocked') AS has_ev
      FROM public.diagnosis_responses r
      JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
     WHERE r.cycle_id = p_cycle
       AND (cardinality(v_sectors) = 0 OR r.cycle_sector_id = ANY (v_sectors))
       AND (cardinality(v_domains) = 0 OR q.domain_code = ANY (v_domains))
  ), agg AS (
    SELECT cycle_sector_id, domain_code,
           count(*) AS total,
           count(status) AS answered,
           count(*) FILTER (WHERE status = 'C') AS c,
           count(*) FILTER (WHERE status = 'PC') AS pc,
           count(*) FILTER (WHERE status = 'NC') AS nc,
           count(*) FILTER (WHERE status = 'NA') AS na,
           count(*) FILTER (WHERE status = 'NO') AS no,
           coalesce(sum(weight * CASE status WHEN 'C' THEN 2 WHEN 'PC' THEN 1 WHEN 'NC' THEN 0 END), 0) AS pts,
           coalesce(sum(2 * weight) FILTER (WHERE status IN ('C', 'PC', 'NC')), 0) AS max_pts,
           count(*) FILTER (WHERE status IN ('C', 'PC', 'NC') AND has_ev) AS with_ev,
           count(*) FILTER (WHERE priority = 'P0') AS p0,
           count(*) FILTER (WHERE priority = 'P1') AS p1,
           count(*) FILTER (WHERE state = 'submitted') AS st_submitted,
           count(*) FILTER (WHERE state = 'approved') AS st_approved,
           count(*) FILTER (WHERE state = 'returned') AS st_returned
      FROM base GROUP BY 1, 2
  )
  SELECT jsonb_build_object(
    'cycle', jsonb_build_object('id', v_c.id, 'code', v_c.code, 'name', v_c.name, 'status', v_c.status,
                                'starts_on', v_c.starts_on, 'ends_on', v_c.ends_on, 'previous_cycle_id', v_c.previous_cycle_id),
    'sectors', coalesce((SELECT jsonb_agg(x ORDER BY x ->> 'name') FROM (
        SELECT jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'status', s.status, 'is_pilot', s.is_pilot,
          'macrogroup', s.macrogroup,
          'total', coalesce(sum(a.total), 0), 'answered', coalesce(sum(a.answered), 0),
          'c', coalesce(sum(a.c), 0), 'pc', coalesce(sum(a.pc), 0), 'nc', coalesce(sum(a.nc), 0),
          'na', coalesce(sum(a.na), 0), 'no', coalesce(sum(a.no), 0),
          'pts', coalesce(sum(a.pts), 0), 'max_pts', coalesce(sum(a.max_pts), 0), 'with_ev', coalesce(sum(a.with_ev), 0),
          'p0', coalesce(sum(a.p0), 0), 'p1', coalesce(sum(a.p1), 0),
          'submitted', coalesce(sum(a.st_submitted), 0), 'approved', coalesce(sum(a.st_approved), 0),
          'returned', coalesce(sum(a.st_returned), 0)) AS x
          FROM public.diagnosis_cycle_sectors s
          LEFT JOIN agg a ON a.cycle_sector_id = s.id
         WHERE s.cycle_id = p_cycle AND (cardinality(v_sectors) = 0 OR s.id = ANY (v_sectors))
         GROUP BY s.id) t), '[]'),
    'domains', coalesce((SELECT jsonb_agg(x ORDER BY (x ->> 'order')::int) FROM (
        SELECT jsonb_build_object('code', q.domain_code, 'name', min(q.domain_name), 'order', min(q.domain_order),
          'total', coalesce(sum(a.total), 0), 'answered', coalesce(sum(a.answered), 0),
          'c', coalesce(sum(a.c), 0), 'pc', coalesce(sum(a.pc), 0), 'nc', coalesce(sum(a.nc), 0),
          'na', coalesce(sum(a.na), 0), 'no', coalesce(sum(a.no), 0),
          'pts', coalesce(sum(a.pts), 0), 'max_pts', coalesce(sum(a.max_pts), 0), 'with_ev', coalesce(sum(a.with_ev), 0),
          'p0', coalesce(sum(a.p0), 0), 'p1', coalesce(sum(a.p1), 0)) AS x
          FROM (SELECT DISTINCT domain_code, domain_name, domain_order FROM public.diagnosis_cycle_requirements
                 WHERE cycle_id = p_cycle AND (cardinality(v_domains) = 0 OR domain_code = ANY (v_domains))) q
          LEFT JOIN (SELECT domain_code, sum(total) total, sum(answered) answered, sum(c) c, sum(pc) pc, sum(nc) nc,
                            sum(na) na, sum(no) no, sum(pts) pts, sum(max_pts) max_pts, sum(with_ev) with_ev,
                            sum(p0) p0, sum(p1) p1
                       FROM agg GROUP BY 1) a ON a.domain_code = q.domain_code
         GROUP BY q.domain_code) t), '[]'),
    'matrix', coalesce((SELECT jsonb_agg(jsonb_build_object('sector_id', cycle_sector_id, 'domain_code', domain_code,
          'total', total, 'answered', answered, 'nc', nc, 'pc', pc, 'pts', pts, 'max_pts', max_pts, 'p0', p0, 'p1', p1)) FROM agg), '[]'),
    'pareto', coalesce((SELECT jsonb_agg(x) FROM (
        SELECT jsonb_build_object('code', req_code, 'question', min(question), 'domain_name', min(domain_name),
                                  'nc', count(*) FILTER (WHERE status = 'NC'), 'pc', count(*) FILTER (WHERE status = 'PC')) AS x
          FROM base WHERE status IN ('NC', 'PC')
         GROUP BY req_code
         ORDER BY count(*) FILTER (WHERE status = 'NC') DESC, count(*) DESC, req_code
         LIMIT 20) t), '[]'),
    'risks', (SELECT jsonb_build_object(
        'total', count(*),
        'open', count(*) FILTER (WHERE status IN ('open', 'mitigating')),
        'open_p0', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND priority = 'P0'),
        'open_p1', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND priority = 'P1'),
        'open_p2', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND priority = 'P2'),
        'open_p3', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND priority = 'P3'),
        'overdue', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND due_date < current_date),
        'without_owner', count(*) FILTER (WHERE status IN ('open', 'mitigating') AND owner_user_id IS NULL AND owner_name IS NULL))
        FROM public.diagnosis_risks k WHERE k.cycle_id = p_cycle
          AND (cardinality(v_sectors) = 0 OR k.cycle_sector_id = ANY (v_sectors))),
    'actions', (SELECT jsonb_build_object(
        'total', count(*),
        'not_started', count(*) FILTER (WHERE status = 'not_started'),
        'in_progress', count(*) FILTER (WHERE status = 'in_progress'),
        'blocked', count(*) FILTER (WHERE status = 'blocked'),
        'done', count(*) FILTER (WHERE status = 'done'),
        'validated', count(*) FILTER (WHERE status = 'validated'),
        'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'overdue', count(*) FILTER (WHERE status IN ('not_started', 'in_progress', 'blocked') AND due_date < current_date),
        'effective', count(*) FILTER (WHERE effectiveness_result = 'effective'),
        'verified', count(*) FILTER (WHERE effectiveness_result IS NOT NULL))
        FROM public.diagnosis_action_plans a WHERE a.cycle_id = p_cycle
          AND (cardinality(v_sectors) = 0 OR a.cycle_sector_id = ANY (v_sectors))),
    'evidence_pending_privacy', (SELECT count(*) FROM public.diagnosis_evidences e
        WHERE e.cycle_id = p_cycle AND e.deleted_at IS NULL AND e.privacy_status = 'pending_review'),
    'open_alerts', (SELECT count(*) FROM public.diagnosis_alerts al WHERE al.cycle_id = p_cycle AND al.acknowledged_at IS NULL),
    'last_activity', (SELECT max(updated_at) FROM public.diagnosis_responses WHERE cycle_id = p_cycle),
    'filters', p_filters,
    'generated_at', now())
  INTO v_out;
  RETURN v_out;
END;
$$;

-- ---------------------------------------------------------------------
-- Acesso do usuário (só para a tela mostrar/esconder botões; o servidor
-- confere de novo em cada gravação)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.diagnosis_my_access(p_hospital uuid, p_cycle uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_perms text[] := '{}';
  v_p text;
BEGIN
  IF NOT public.diagnosis_is_member(p_hospital) THEN
    RETURN jsonb_build_object('member', false, 'admin', false, 'permissions', '[]'::jsonb, 'roles', '[]'::jsonb);
  END IF;
  FOREACH v_p IN ARRAY ARRAY['diagnosis.view', 'diagnosis.install', 'diagnosis.templates.view', 'diagnosis.templates.manage',
    'diagnosis.cycles.create', 'diagnosis.cycles.manage', 'diagnosis.collect', 'diagnosis.evidence.upload', 'diagnosis.review',
    'diagnosis.sector.validate', 'diagnosis.risks.manage', 'diagnosis.actions.manage', 'diagnosis.reports.view',
    'diagnosis.reports.export', 'diagnosis.cycles.close'] LOOP
    -- no ciclo: vale a permissão em qualquer setor atribuído
    IF public.diagnosis_can(p_hospital, v_p, p_cycle)
       OR (p_cycle IS NOT NULL AND EXISTS (
             SELECT 1 FROM public.diagnosis_cycle_members m
              WHERE m.cycle_id = p_cycle AND m.user_id = auth.uid() AND m.cycle_sector_id IS NOT NULL
                AND public.diagnosis_can(p_hospital, v_p, p_cycle, m.cycle_sector_id))) THEN
      v_perms := array_append(v_perms, v_p);
    END IF;
  END LOOP;
  RETURN jsonb_build_object(
    'member', true,
    'admin', public.diagnosis_is_admin(p_hospital),
    'installed', EXISTS (SELECT 1 FROM public.diagnosis_module_installations i WHERE i.hospital_id = p_hospital AND i.is_active),
    'permissions', to_jsonb(v_perms),
    'roles', coalesce((SELECT jsonb_agg(jsonb_build_object('cycle_id', m.cycle_id, 'role', m.role, 'cycle_sector_id', m.cycle_sector_id))
                         FROM public.diagnosis_cycle_members m
                        WHERE m.hospital_id = p_hospital AND m.user_id = auth.uid()
                          AND (p_cycle IS NULL OR m.cycle_id = p_cycle)), '[]'::jsonb));
END;
$$;

-- Pessoas do hospital (nome; e-mail só para quem monta a equipe)
CREATE OR REPLACE FUNCTION public.diagnosis_hospital_people(p_hospital uuid)
RETURNS TABLE (user_id uuid, full_name text, email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_gestor boolean;
BEGIN
  IF NOT public.diagnosis_can(p_hospital, 'diagnosis.view') THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = '42501';
  END IF;
  v_gestor := public.diagnosis_can(p_hospital, 'diagnosis.cycles.create') OR public.diagnosis_can(p_hospital, 'diagnosis.cycles.manage');
  RETURN QUERY
    SELECT hu.user_id, coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1), 'Usuário')::text,
           CASE WHEN v_gestor THEN p.email ELSE NULL END::text
      FROM public.hospital_users hu
      LEFT JOIN public.profiles p ON p.user_id = hu.user_id
     WHERE hu.hospital_id = p_hospital AND coalesce(hu.is_active, true)
     ORDER BY 2;
END;
$$;

-- ---------------------------------------------------------------------
-- Permissões das funções
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.diagnosis_import_template(jsonb, uuid, boolean), public.diagnosis_set_template_status(uuid, text),
  public.diagnosis_copy_template(uuid, uuid), public.diagnosis_install_module(uuid), public.diagnosis_create_cycle(jsonb),
  public.diagnosis_generate_items(uuid), public.diagnosis_set_cycle_status(uuid, text, text), public.diagnosis_save_response(jsonb),
  public.diagnosis_submit_sector(uuid), public.diagnosis_refresh_sector_status(uuid), public.diagnosis_review_response(jsonb),
  public.diagnosis_review_batch_approve(uuid[]), public.diagnosis_validate_sector(jsonb), public.diagnosis_register_evidence(jsonb),
  public.diagnosis_update_evidence(uuid, text), public.diagnosis_ack_alert(uuid), public.diagnosis_refresh_overdue_alerts(uuid),
  public.diagnosis_metrics(uuid, jsonb), public.diagnosis_risk_alert(), public.diagnosis_my_access(uuid, uuid),
  public.diagnosis_hospital_people(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diagnosis_import_template(jsonb, uuid, boolean), public.diagnosis_set_template_status(uuid, text),
  public.diagnosis_copy_template(uuid, uuid), public.diagnosis_install_module(uuid), public.diagnosis_create_cycle(jsonb),
  public.diagnosis_generate_items(uuid), public.diagnosis_set_cycle_status(uuid, text, text), public.diagnosis_save_response(jsonb),
  public.diagnosis_submit_sector(uuid), public.diagnosis_review_response(jsonb), public.diagnosis_review_batch_approve(uuid[]),
  public.diagnosis_validate_sector(jsonb), public.diagnosis_register_evidence(jsonb), public.diagnosis_update_evidence(uuid, text),
  public.diagnosis_ack_alert(uuid), public.diagnosis_refresh_overdue_alerts(uuid), public.diagnosis_metrics(uuid, jsonb),
  public.diagnosis_my_access(uuid, uuid), public.diagnosis_hospital_people(uuid)
  TO authenticated;
-- função interna: só pelas outras funções
REVOKE ALL ON FUNCTION public.diagnosis_refresh_sector_status(uuid) FROM authenticated;
