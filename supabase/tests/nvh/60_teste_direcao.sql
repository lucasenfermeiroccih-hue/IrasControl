-- Acesso da direção: números sim, fichas não. Dados fictícios.
\set h '\'10000000-0000-0000-0000-000000000001\''
RESET ROLE;
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-000000000009');
INSERT INTO public.hospital_users (hospital_id, user_id, is_primary_admin) VALUES (:h, '00000000-0000-0000-0000-000000000009', false);
INSERT INTO public.user_direct_permissions (user_id, hospital_id, permission_key) VALUES ('00000000-0000-0000-0000-000000000009', :h, 'nvh.painel');
SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
INSERT INTO public.nvh_patients (id, hospital_id, nome, prontuario, nascimento, sexo, municipio, mae, telefone, cns) VALUES
  ('20000000-0000-0000-0000-0000000000d1', :h, 'Segredo Fictício', 'PRONT-SEGREDO', '1990-06-15', 'F', 'nova iguaçu ', 'Mãe Segredo', '21-SEGREDO', '777777777777777');
INSERT INTO public.nvh_samples (hospital_id, patient_id, exame, gal, data_notificacao, envio, liberacao, resultado, observacoes)
  VALUES (:h, '20000000-0000-0000-0000-0000000000d1', 'DENGUE', 'GAL-SEGREDO', '2026-06-14', '2026-06-14', '2026-06-20', 'REAGENTE', 'obs segredo');
INSERT INTO public.nvh_traffic (hospital_id, patient_id, ocorrencia, atendimento, dados)
  VALUES (:h, '20000000-0000-0000-0000-0000000000d1', '2026-06-15', '2026-06-15', '{"184X2571":"AO03","999X1":"endereço segredo"}');
SELECT teste.como('00000000-0000-0000-0000-000000000009');
SELECT teste.igual(public.nvh_my_access(:h)->'permissions', '["nvh.painel"]'::jsonb, 'direção: só a permissão dos painéis');
SELECT teste.ok(NOT EXISTS (SELECT 1 FROM public.nvh_patients) AND NOT EXISTS (SELECT 1 FROM public.nvh_notifications) AND NOT EXISTS (SELECT 1 FROM public.nvh_samples)
  AND NOT EXISTS (SELECT 1 FROM public.nvh_traffic) AND NOT EXISTS (SELECT 1 FROM public.nvh_rabies) AND NOT EXISTS (SELECT 1 FROM public.nvh_book) AND NOT EXISTS (SELECT 1 FROM public.nvh_weeks)
  AND NOT EXISTS (SELECT 1 FROM public.nvh_audit_log), 'direção não lê nenhuma ficha');
SELECT teste.falha($$SELECT public.nvh_ccih_cases('10000000-0000-0000-0000-000000000001')$$, 'permiss');
SELECT teste.falha($$SELECT public.nvh_ai_numbers('10000000-0000-0000-0000-000000000001')$$, 'permiss');
SELECT teste.falha($$INSERT INTO public.nvh_patients (hospital_id, nome) VALUES ('10000000-0000-0000-0000-000000000001', 'Não Pode')$$, 'row-level security');
CREATE TEMP TABLE d AS SELECT public.nvh_painel_dados(:h) j, public.nvh_book_dash(:h, 'agravos', '2020-01-01', '2020-12-31') l;
SELECT teste.ok((SELECT j::text !~* 'segredo|fict|777777|1990-06|patient|"id"|nome|prontuario' FROM d), 'painéis sem nada que identifique');
SELECT teste.igual((SELECT x->'idade' FROM d, jsonb_array_elements(j->'gal') x WHERE x->>'resultado' = 'REAGENTE' AND x->>'data' = '2026-06-14'), '35'::jsonb, 'idade na data do registro');
SELECT teste.igual((SELECT x->'dados' FROM d, jsonb_array_elements(j->'transito') x WHERE x->>'data' = '2026-06-15' AND x->>'municipio' = 'NOVA IGUAÇU'), '{"184X2571":"AO03"}'::jsonb, 'trânsito só com as respostas do painel');
SELECT teste.ok((SELECT NOT (l->'grupos') ? 'bairro' AND (l->'total')::int = 3 FROM d), 'direção vê o livro sem o bairro');
SELECT teste.igual(public.nvh_book_dash(:h, 'agravos', '2020-01-01', '2020-12-31', '{"bairro":"CENTRO"}')->'total', '0'::jsonb, 'direção não filtra por bairro');
SELECT teste.falha($$SELECT public.nvh_painel_pessoa('F', NULL, NULL, 1, '4', '2026-01-01')$$, 'permission denied');
SELECT teste.como('00000000-0000-0000-0000-000000000003');
SELECT teste.ok(public.nvh_can(:h, 'nvh.painel') AND (public.nvh_book_dash(:h, 'agravos', '2020-01-01', '2020-12-31')->'grupos') ? 'bairro', 'quem vê o NVH vê os painéis, com o bairro');
SELECT teste.como('00000000-0000-0000-0000-000000000004');
SELECT teste.ok(NOT public.nvh_can(:h, 'nvh.painel'), 'CCIH não ganha os painéis');
SELECT teste.falha($$SELECT public.nvh_painel_dados('10000000-0000-0000-0000-000000000001')$$, 'permiss');
SELECT teste.como('00000000-0000-0000-0000-000000000005');
SELECT teste.falha($$SELECT public.nvh_painel_dados('10000000-0000-0000-0000-000000000001')$$, 'permiss');
DROP TABLE d;
RESET ROLE;
SET ROLE anon;
SELECT teste.falha($$SELECT public.nvh_painel_dados('10000000-0000-0000-0000-000000000001')$$, 'permission denied');
RESET ROLE;
