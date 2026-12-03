-- Diagnóstico Situacional: o coordenador do ciclo também coleta (o papel já
-- tem diagnosis.collect), então basta um avaliador OU um coordenador na
-- equipe para abrir a coleta. Só substitui diagnosis_set_cycle_status.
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
     AND NOT EXISTS (SELECT 1 FROM public.diagnosis_cycle_members WHERE cycle_id = p_cycle AND role IN ('evaluator', 'coordinator')) THEN
    RAISE EXCEPTION 'inclua um avaliador ou um coordenador na equipe antes de abrir a coleta' USING ERRCODE = '55000';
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
