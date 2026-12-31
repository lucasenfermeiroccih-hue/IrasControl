-- Painéis do livro. Dados fictícios.
\set h '\'10000000-0000-0000-0000-000000000001\''
RESET ROLE;
INSERT INTO public.nvh_book (hospital_id, livro, data, epi_year, epi_week, paciente, agravo, sexo, idade, evolucao, municipio, dados) VALUES
  (:h, 'agravos', '2020-05-10', 2020, 20, 'Painel Um', 'AIDS', 'M', '30', 'Óbito', 'nova iguaçu ', '{}'), (:h, 'agravos', '2020-05-10', 2020, 20, 'Painel Dois', 'AIDS', 'F', '8 meses', 'Alta', 'Nova Iguaçu', '{}'),
  (:h, 'agravos', '2020-05-12', 2020, 20, 'Painel Três', 'DENGUE', 'M', 'xx', NULL, NULL, '{}'), (:h, 'trauma', '2020-05-12', 2020, 20, 'Painel Trauma', 'MOTO', 'M', '20', NULL, NULL, '{"hora":"14:30","internado":"SIM"}');
SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000003');
CREATE TEMP TABLE p AS SELECT public.nvh_book_dash(:h, 'agravos', '2020-01-01', '2020-12-31') t, public.nvh_book_dash(:h, 'agravos', '2020-01-01', '2020-12-31', '{"agravo":"AIDS","sexo":"Masculino"}') f, public.nvh_book_dash(:h, 'trauma', '2020-01-01', '2020-12-31') r;
SELECT teste.igual((SELECT t->'total' FROM p), '3'::jsonb, 'painel: total');
SELECT teste.igual((SELECT t->'dias' FROM p), '[["2020-05-10", 2], ["2020-05-12", 1]]'::jsonb, 'painel: por dia');
SELECT teste.igual((SELECT t->'grupos'->'municipio'->0 FROM p), '["NOVA IGUAÇU", 2]'::jsonb, 'painel: município sem variação de escrita');
SELECT teste.igual((SELECT t->'grupos'->'faixa' FROM p), '[["20 a 39 anos", 1], ["Menor de 1 ano", 1], ["Não informada", 1]]'::jsonb, 'painel: faixa etária');
SELECT teste.igual((SELECT f->'total' FROM p), '1'::jsonb, 'painel: dois filtros');
SELECT teste.igual((SELECT f->'grupos'->'agravo' FROM p), '[["AIDS", 1], ["DENGUE", 1]]'::jsonb, 'painel: o grupo ignora o próprio filtro');
SELECT teste.igual((SELECT f->'grupos'->'evolucao' FROM p), '[["Óbito", 1]]'::jsonb, 'painel: os outros grupos respeitam');
SELECT teste.igual((SELECT r->'grupos'->'periodo' FROM p), '[["Tarde (12h às 18h)", 1]]'::jsonb, 'painel: período do trauma');
SELECT teste.ok((SELECT t::text NOT LIKE '%Painel%' FROM p), 'painel sem nomes');
SELECT teste.falha($$SELECT public.nvh_book_dash('10000000-0000-0000-0000-000000000001', 'agravos', '2020-12-31', '2020-01-01')$$, 'Período');
SELECT teste.como('00000000-0000-0000-0000-000000000005');
SELECT teste.falha($$SELECT public.nvh_book_dash('10000000-0000-0000-0000-000000000001', 'agravos', '2020-01-01', '2020-12-31')$$, 'permissão');
DROP TABLE p;
RESET ROLE;
SET ROLE anon;
SELECT teste.falha($$SELECT public.nvh_book_dash('10000000-0000-0000-0000-000000000001', 'agravos', '2020-01-01', '2020-12-31')$$, 'permission denied');
RESET ROLE;
-- 20 mil linhas em menos de 3 segundos
INSERT INTO public.nvh_book (hospital_id, data, epi_year, epi_week, paciente, agravo, sexo, idade, setor, municipio, bairro)
  SELECT :h, date '2019-01-01' + (i % 365), 2019, 1, 'Carga ' || i, 'AGRAVO ' || i % 40, 'M', (i % 90)::text, 'CVE', 'M' || i % 30, 'B' || i % 300 FROM generate_series(1, 20000) i;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
DO $$ DECLARE t0 timestamptz := clock_timestamp(); ms int; BEGIN
  PERFORM public.nvh_book_dash('10000000-0000-0000-0000-000000000001', 'agravos', '2019-01-01', '2019-12-31', '{"sexo":"Masculino"}');
  ms := extract(epoch FROM clock_timestamp() - t0) * 1000; RAISE NOTICE 'painel com 20 mil linhas: % ms', ms;
  IF ms > 3000 THEN RAISE EXCEPTION 'painel lento: % ms', ms; END IF; END $$;
