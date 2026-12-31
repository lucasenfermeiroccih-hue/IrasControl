-- Painéis do livro e do trauma: conta no servidor (20 mil linhas por ano) e devolve só totais, sem nomes.
-- Cada grupo ignora o próprio filtro, para a pessoa poder trocar a opção escolhida.
CREATE FUNCTION public.nvh_book_dash(p_hospital uuid, p_livro text, p_de date, p_ate date, p_filtros jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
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
             'evolucao', coalesce(nullif(btrim(evolucao), ''), 'Não informada'), 'bairro', coalesce(nullif(upper(btrim(bairro)), ''), 'Não informado'))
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
REVOKE ALL ON FUNCTION public.nvh_book_dash(uuid, text, date, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nvh_book_dash(uuid, text, date, date, jsonb) TO authenticated;
