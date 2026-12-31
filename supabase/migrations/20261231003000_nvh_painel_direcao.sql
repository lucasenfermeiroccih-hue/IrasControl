-- Acesso da direção: painéis do NVH só com números, sem abrir as fichas.
INSERT INTO public.permission_catalog (key, label, description, permission_group) VALUES
  ('nvh.painel', 'Ver os painéis do NVH', 'Só os números dos dashboards, sem nome de paciente e sem as fichas. Indicado para a direção', 'NVH')
ON CONFLICT (key) DO NOTHING;

-- Quem vê, registra ou configura o NVH também vê os painéis; o contrário não vale.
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
  IF public.user_has_permission(v_uid, p_hospital, p_perm) THEN RETURN true; END IF;
  RETURN p_perm IN ('nvh.view', 'nvh.painel') AND (public.user_has_permission(v_uid, p_hospital, 'nvh.edit')
                               OR public.user_has_permission(v_uid, p_hospital, 'nvh.admin')
                               OR (p_perm = 'nvh.painel' AND public.user_has_permission(v_uid, p_hospital, 'nvh.view')));
END $$;

CREATE OR REPLACE FUNCTION public.nvh_my_access(p_hospital uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'admin', public.nvh_is_admin(p_hospital),
    'installed', EXISTS (SELECT 1 FROM public.hospital_tool_installations i
                         WHERE i.hospital_id = p_hospital AND i.tool_id = 'nvh' AND i.is_active),
    'permissions', (SELECT coalesce(jsonb_agg(k), '[]'::jsonb)
                    FROM unnest(ARRAY['nvh.view','nvh.edit','nvh.ccih','nvh.admin','nvh.painel']) k WHERE public.nvh_can(p_hospital, k)));
$$;

-- Igual à versão anterior, aberta também para a direção. O bairro, que somado a agravo e idade pode apontar uma pessoa, fica só para o núcleo.
CREATE OR REPLACE FUNCTION public.nvh_book_dash(p_hospital uuid, p_livro text, p_de date, p_ate date, p_filtros jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_nucleo boolean := public.nvh_can(p_hospital, 'nvh.view');
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.painel') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF p_de IS NULL OR p_ate IS NULL OR p_ate < p_de OR p_ate - p_de > 1900 THEN RAISE EXCEPTION 'Período inválido: escolha até 5 anos'; END IF;
  RETURN (WITH b AS MATERIALIZED (
      SELECT data, agravo, setor, evolucao, sexo, municipio, bairro, dados, nascimento, lower(btrim(coalesce(idade, ''))) i,
             CASE WHEN dados->>'hora' ~ '^\d{1,2}:' THEN split_part(dados->>'hora', ':', 1)::int END h
        FROM public.nvh_book WHERE hospital_id = p_hospital AND livro = p_livro AND NOT excluido AND data BETWEEN p_de AND p_ate
    ), a AS (
      SELECT b.*, CASE WHEN nascimento IS NOT NULL AND nascimento <= data THEN extract(year FROM age(data, nascimento))::int
                       WHEN i ~ '^\d{1,3}\s*(m|d|h)' THEN 0 WHEN i ~ '^\d{1,3}\s*(a|$)' THEN substring(i FROM '^\d{1,3}')::int END anos FROM b
    ), l AS (
      SELECT data, jsonb_build_object('agravo', agravo, 'sexo', CASE sexo WHEN 'M' THEN 'Masculino' WHEN 'F' THEN 'Feminino' ELSE 'Não informado' END,
          'faixa', CASE WHEN anos IS NULL OR anos > 125 THEN 'Não informada' WHEN anos < 1 THEN 'Menor de 1 ano' WHEN anos < 10 THEN '1 a 9 anos' WHEN anos < 20 THEN '10 a 19 anos'
                        WHEN anos < 40 THEN '20 a 39 anos' WHEN anos < 60 THEN '40 a 59 anos' ELSE '60 anos ou mais' END,
          'municipio', coalesce(nullif(upper(btrim(municipio)), ''), 'Não informado'))
        || CASE WHEN p_livro = 'agravos' THEN jsonb_build_object('setor', coalesce(nullif(btrim(setor), ''), 'Não informado'),
             'evolucao', coalesce(nullif(btrim(evolucao), ''), 'Não informada'))
             || CASE WHEN v_nucleo THEN jsonb_build_object('bairro', coalesce(nullif(upper(btrim(bairro)), ''), 'Não informado')) ELSE '{}'::jsonb END
           ELSE jsonb_build_object('chegada', coalesce(nullif(upper(btrim(dados->>'chegada')), ''), 'Não informada'), 'internado', coalesce(nullif(upper(btrim(dados->>'internado')), ''), 'Não informada'),
             'equipamento', coalesce(nullif(upper(btrim(dados->>'equipamento')), ''), 'Não informado'), 'alcool', coalesce(nullif(upper(btrim(dados->>'alcool')), ''), 'Não informado'),
             'trabalho', coalesce(nullif(upper(btrim(dados->>'trabalho')), ''), 'Não informado'),
             'periodo', CASE WHEN h IS NULL OR h > 23 THEN 'Não informado' WHEN h < 6 THEN 'Madrugada (0h às 6h)' WHEN h < 12 THEN 'Manhã (6h às 12h)' WHEN h < 18 THEN 'Tarde (12h às 18h)' ELSE 'Noite (18h às 24h)' END) END d
        FROM a
    ), m AS (
      SELECT data, d, coalesce((SELECT array_agg(f.key) FROM jsonb_each_text(coalesce(p_filtros, '{}'::jsonb)) f WHERE l.d->>f.key IS DISTINCT FROM f.value), '{}'::text[]) fora FROM l
    ), ok AS MATERIALIZED (SELECT * FROM m WHERE cardinality(fora) <= 1),
    g AS (SELECT x.key k, x.value v, count(*) n FROM ok, jsonb_each_text(ok.d) x WHERE cardinality(fora) = 0 OR fora[1] = x.key GROUP BY 1, 2),
    r AS (SELECT g.*, row_number() OVER (PARTITION BY k ORDER BY n DESC, v) ordem FROM g)
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM ok WHERE cardinality(fora) = 0),
      'dias', (SELECT coalesce(jsonb_agg(jsonb_build_array(x.data, x.n) ORDER BY x.data), '[]'::jsonb) FROM (SELECT data, count(*) n FROM ok WHERE cardinality(fora) = 0 GROUP BY 1) x),
      'grupos', (SELECT coalesce(jsonb_object_agg(x.k, x.a), '{}'::jsonb) FROM (SELECT k, jsonb_agg(jsonb_build_array(v, n) ORDER BY n DESC, v) a FROM r WHERE ordem <= 100 GROUP BY k) x),
      'sem_data', (SELECT count(*) FROM public.nvh_book WHERE hospital_id = p_hospital AND livro = p_livro AND NOT excluido AND data IS NULL)));
END $$;

-- Sexo, idade em anos na data do registro e município: tudo o que um painel sabe da pessoa.
CREATE FUNCTION public.nvh_painel_pessoa(p_sexo text, p_municipio text, p_nascimento date, p_idade int, p_unidade text, p_data date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object('sexo', p_sexo, 'municipio', nullif(upper(btrim(p_municipio)), ''),
    'idade', CASE WHEN p_nascimento <= p_data THEN extract(year FROM age(p_data, p_nascimento))::int
                  WHEN p_nascimento IS NULL AND p_idade IS NOT NULL THEN CASE WHEN coalesce(p_unidade, '4') = '4' THEN p_idade ELSE 0 END END);
$$;
REVOKE ALL ON FUNCTION public.nvh_painel_pessoa(text, text, date, int, text, date) FROM PUBLIC, anon, authenticated;

-- O que os painéis das outras áreas contam. Sem nome, prontuário, cartão SUS, nascimento, endereço, número do GAL, observação ou
-- qualquer identificador: cada registro leva só sexo, idade em anos e município, e não dá para ligar um registro ao outro.
CREATE FUNCTION public.nvh_painel_dados(p_hospital uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.painel') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN jsonb_build_object(
    'inicio_uso', (SELECT min(x)::date FROM (SELECT min(created_at) AT TIME ZONE 'America/Sao_Paulo' x FROM public.nvh_notifications WHERE hospital_id = p_hospital
        UNION ALL SELECT min(fechada_em) AT TIME ZONE 'America/Sao_Paulo' FROM public.nvh_weeks WHERE hospital_id = p_hospital) y),
    'sinan', (SELECT coalesce(jsonb_agg(public.nvh_painel_pessoa(p.sexo, p.municipio, p.nascimento, p.idade::int, p.idade_unidade, n.data_notificacao) || jsonb_build_object('data', n.data_notificacao, 'agravo_id', n.agravo_id, 'agravo', n.agravo, 'encerrada_em', n.encerrada_em, 'status', n.status, 'prazo', n.prazo,
        'setor', n.setor, 'detectado_como', n.detectado_como, 'detectado_em', n.detectado_em, 'enviada_em', n.enviada_em, 'carimbada', n.carimbo IS NOT NULL, 'ccih', n.ccih) ORDER BY n.data_notificacao), '[]'::jsonb)
        FROM public.nvh_notifications n LEFT JOIN public.nvh_patients p ON p.id = n.patient_id WHERE n.hospital_id = p_hospital AND n.status <> 'cancelada'),
    'gal', (SELECT coalesce(jsonb_agg(public.nvh_painel_pessoa(p.sexo, p.municipio, p.nascimento, p.idade::int, p.idade_unidade, s.dia) || jsonb_build_object('data', s.dia, 'exame', s.exame, 'local', s.municipio, 'internacao', s.internacao, 'desfecho', s.desfecho,
        'coleta', s.coleta, 'envio', s.envio, 'liberacao', s.liberacao, 'resultado', s.resultado, 'rejeitada_motivo', s.rejeitada_motivo) ORDER BY s.dia), '[]'::jsonb)
        FROM (SELECT a.*, coalesce(a.data_notificacao, a.coleta, (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date) dia FROM public.nvh_samples a WHERE a.hospital_id = p_hospital AND NOT a.cancelada) s
        LEFT JOIN public.nvh_patients p ON p.id = s.patient_id),
    'transito', (SELECT coalesce(jsonb_agg(public.nvh_painel_pessoa(p.sexo, p.municipio, p.nascimento, p.idade::int, p.idade_unidade, t.ocorrencia) || jsonb_build_object('data', t.ocorrencia, 'enviado', t.enviado_em IS NOT NULL,
        'dados', (SELECT coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) FROM jsonb_each_text(t.dados) e WHERE e.key IN
          ('184X2570','184X2571','185X2572','185X2573','185X2577','185X2584','185X2587','185X2588','185X2591','185X2603'))) ORDER BY t.ocorrencia), '[]'::jsonb)
        FROM public.nvh_traffic t LEFT JOIN public.nvh_patients p ON p.id = t.patient_id WHERE t.hospital_id = p_hospital AND NOT t.excluido),
    'antirrabico', (SELECT coalesce(jsonb_agg(public.nvh_painel_pessoa(p.sexo, p.municipio, p.nascimento, p.idade::int, p.idade_unidade, r.exposicao) || jsonb_build_object('data', r.exposicao, 'especie', r.especie, 'tipo_exposicao', r.tipo_exposicao, 'gravidade', r.gravidade,
        'animal_condicao', r.animal_condicao, 'conduta', r.conduta, 'soro', r.soro_ml IS NOT NULL AND r.soro_ml > 0, 'status', r.status, 'doses', r.doses) ORDER BY r.exposicao), '[]'::jsonb)
        FROM public.nvh_rabies r LEFT JOIN public.nvh_patients p ON p.id = r.patient_id WHERE r.hospital_id = p_hospital AND NOT r.excluido),
    'semanas', (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', w.epi_year, 'semana', w.epi_week, 'negativa', w.negativa, 'fechada', (w.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date,
        'municipio', (w.municipio_em AT TIME ZONE 'America/Sao_Paulo')::date, 'estado', (w.estado_em AT TIME ZONE 'America/Sao_Paulo')::date) ORDER BY w.epi_year, w.epi_week), '[]'::jsonb)
        FROM public.nvh_weeks w WHERE w.hospital_id = p_hospital));
END $$;
REVOKE ALL ON FUNCTION public.nvh_painel_dados(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nvh_painel_dados(uuid) TO authenticated;
