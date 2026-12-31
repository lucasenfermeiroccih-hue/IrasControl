-- Acidente de trânsito lançado por engano sai da lista com motivo, sem apagar a linha
ALTER TABLE public.nvh_traffic
  ADD COLUMN excluido boolean NOT NULL DEFAULT false,
  ADD COLUMN excluido_motivo text,
  ADD CONSTRAINT nvh_traffic_excluido_motivo CHECK (NOT excluido OR length(btrim(coalesce(excluido_motivo, ''))) >= 5);

-- Igual à versão anterior, sem contar o acidente excluído
CREATE OR REPLACE FUNCTION public.nvh_ai_numbers(p_hospital uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE d date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN jsonb_build_object(
    'hoje', d, 'semana_atual', (SELECT to_jsonb(e) FROM public.nvh_epi_week(d) e),
    'notificacoes_por_semana_e_agravo', (WITH b AS (SELECT epi_year, epi_week, agravo, count(*) OVER (PARTITION BY agravo) freq FROM public.nvh_book
        WHERE hospital_id = p_hospital AND livro = 'agravos' AND NOT excluido AND data > d - 84 AND data <= d)
      SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) FROM (
       SELECT epi_year ano, epi_week semana, CASE WHEN freq < 3 THEN 'outros' ELSE agravo END agravo, count(*) total FROM b
        GROUP BY 1, 2, 3 ORDER BY 1, 2, 4 DESC LIMIT 400) x),
    'fichas_no_sistema_por_situacao', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (
       SELECT status, count(*) n FROM public.nvh_notifications WHERE hospital_id = p_hospital GROUP BY 1) x),
    'imediatas_nao_enviadas', (SELECT count(*) FROM public.nvh_notifications WHERE hospital_id = p_hospital
        AND prazo = 'imediato' AND status IN ('rascunho','pronta')),
    'amostras', (SELECT jsonb_build_object('total', count(*), 'sem_envio', count(*) FILTER (WHERE envio IS NULL AND resultado IS NULL),
        'sem_resultado', count(*) FILTER (WHERE envio IS NOT NULL AND resultado IS NULL),
        'sem_resultado_ha_mais_de_15_dias', count(*) FILTER (WHERE envio < d - 15 AND resultado IS NULL),
        'rejeitadas', count(*) FILTER (WHERE rejeitada_motivo IS NOT NULL))
        FROM public.nvh_samples WHERE hospital_id = p_hospital AND NOT cancelada),
    'transito_sem_envio_ao_estado', (SELECT count(*) FROM public.nvh_traffic WHERE hospital_id = p_hospital AND enviado_em IS NULL AND NOT excluido),
    'tarefas_atrasadas', (SELECT count(*) FROM public.nvh_tasks WHERE hospital_id = p_hospital AND feita_em IS NULL AND vence < d),
    'semanas_fechadas', (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', epi_year, 'semana', epi_week, 'negativa', negativa)), '[]'::jsonb)
        FROM (SELECT * FROM public.nvh_weeks WHERE hospital_id = p_hospital ORDER BY epi_year DESC, epi_week DESC LIMIT 12) w));
END $$;
