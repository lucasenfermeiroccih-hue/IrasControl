-- Livro de agravos/trauma: espelho da ficha, importação, acesso. Dados fictícios.
\set h '\'10000000-0000-0000-0000-000000000001\''
SELECT teste.ok((SELECT count(*) = 1 AND bool_and(epi_week = 52 AND agravo = 'MENINGITE' AND notification_id IS NOT NULL) FROM public.nvh_book), 'ficha entrou no livro');
SELECT teste.igual(public.nvh_book_agravo('zika', 'Zika'), 'DENGUE/ CHIKUNGUNYA/ ZIKA', 'nome da planilha');
SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
UPDATE public.nvh_patients SET bairro = 'Bairro Teste' WHERE id = '20000000-0000-0000-0000-000000000001';
UPDATE public.nvh_book SET evolucao = 'Alta', paciente = 'Trocado', epi_week = 3;
SELECT teste.ok((SELECT bairro = 'Bairro Teste' AND evolucao = 'Alta' AND paciente <> 'Trocado' AND epi_week = 52 FROM public.nvh_book), 'cadastro atualiza o livro; identificação vem da ficha');
SELECT teste.falha($$INSERT INTO public.nvh_book (hospital_id, paciente, agravo) VALUES ('10000000-0000-0000-0000-000000000001', 'Sem Data', 'DENGUE')$$, 'Informe a data');
INSERT INTO public.nvh_book (hospital_id, data, paciente, agravo, lote, epi_week) VALUES (:h, '2026-12-20', 'Digitado Teste', 'AIDS', gen_random_uuid(), 1);
SELECT teste.ok((SELECT lote IS NULL AND epi_week = 51 AND epi_year = 2026 FROM public.nvh_book WHERE paciente = 'Digitado Teste'), 'semana calculada; lote não se forja');
SELECT teste.falha($$DELETE FROM public.nvh_book$$, 'permission denied');
SELECT teste.falha($$UPDATE public.nvh_book SET excluido = true WHERE paciente = 'Digitado Teste'$$, 'check constraint');
-- importação
SELECT teste.igual(public.nvh_book_import(:h, 'agravos', 2026, 'a0000000-0000-0000-0000-000000000001',
  '[{"semana":37,"data":"2026-09-14","paciente":"Importado Um","prontuario":"1","agravo":"AIDS","evolucao":"Internado"},{"semana":37,"data":"2026-09-14","paciente":"Importado Dois","agravo":"AIDS","dados":{"trm":"x"}},{"semana":37,"data":"2026-09-14","paciente":"Importado Dois","agravo":"AIDS","n":2}]'::jsonb)::text,
  '{"novas": 3, "atualizadas": 0}', 'importou 3');
SELECT teste.igual(public.nvh_book_import(:h, 'agravos', 2026, 'a0000000-0000-0000-0000-000000000002',
  '[{"semana":37,"data":"2026-09-14","paciente":"IMPORTADO UM","prontuario":"1","agravo":"AIDS","evolucao":"Óbito"},{"semana":37,"data":"2026-09-14","paciente":"Importado Dois","agravo":"AIDS","dados":{"trm":"x"}}]'::jsonb)::text,
  '{"novas": 0, "atualizadas": 1}', 'reimportar atualiza sem duplicar');
UPDATE public.nvh_book SET evolucao = 'Alta' WHERE paciente = 'Importado Um';
SELECT public.nvh_book_import(:h, 'agravos', 2026, 'a0000000-0000-0000-0000-000000000003', '[{"semana":37,"data":"2026-09-14","paciente":"Importado Um","prontuario":"1","agravo":"AIDS","evolucao":"Óbito"}]'::jsonb);
SELECT teste.igual((SELECT evolucao FROM public.nvh_book WHERE paciente = 'Importado Um'), 'Alta', 'linha corrigida à mão não é sobrescrita');
SELECT teste.ok((SELECT count(*) = 2 FROM public.nvh_audit_log WHERE acao = 'importou'), 'importação deixa um resumo no histórico');
SELECT teste.ok((public.nvh_book_summary(:h, 'agravos', 2026) @> '[[37, 9, "AIDS", 3, 0]]'), 'resumo por semana, mês e agravo');
-- planilha e ficha do mesmo caso: uma linha só, nos dois sentidos
SELECT public.nvh_book_import(:h, 'agravos', 2026, 'a0000000-0000-0000-0000-000000000004', '[{"semana":51,"data":"2026-12-20","paciente":"DIGITADO TESTE","prontuario":"77","agravo":"AIDS","evolucao":"Alta"}]'::jsonb);
SELECT teste.ok((SELECT count(*) = 1 AND bool_and(evolucao = 'Alta') FROM public.nvh_book WHERE lower(paciente) = 'digitado teste'), 'planilha completa a linha já digitada');
INSERT INTO public.nvh_patients (id, hospital_id, nome) VALUES ('20000000-0000-0000-0000-000000000002', :h, 'Digitado Teste');
INSERT INTO public.nvh_notifications (id, hospital_id, patient_id, agravo_id, agravo, arquivo, data_notificacao, epi_year, epi_week) VALUES ('30000000-0000-0000-0000-000000000002', :h, '20000000-0000-0000-0000-000000000002', 'aids-adulto', 'AIDS Adulto', 'x', '2026-12-20', 1, 1);
SELECT teste.ok((SELECT count(*) = 1 AND bool_and(notification_id = '30000000-0000-0000-0000-000000000002' AND evolucao = 'Alta') FROM public.nvh_book WHERE lower(paciente) = 'digitado teste'), 'ficha assume a linha do livro');
INSERT INTO public.nvh_rabies (hospital_id, patient_id, notification_id, exposicao, especie, peso, soro_ml) VALUES (:h, '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', '2026-12-20', 'Gambá', 70, 14);
SELECT teste.igual((SELECT dados ->> 'soro' FROM public.nvh_book WHERE notification_id = '30000000-0000-0000-0000-000000000002'), '14', 'soro chega ao livro');
-- envio da semana
SELECT teste.falha($$SELECT public.nvh_week_sent('10000000-0000-0000-0000-000000000001', 2026, 51, 'estado', 'x')$$, 'Feche a semana');
INSERT INTO public.nvh_weeks (hospital_id, epi_year, epi_week) VALUES (:h, 2026, 51);
SELECT public.nvh_week_sent(:h, 2026, 51, 'estado', 'prot 1');
SELECT teste.ok((SELECT estado_em IS NOT NULL AND estado_recibo = 'prot 1' AND municipio_em IS NULL FROM public.nvh_weeks WHERE epi_week = 51), 'envio ao Estado registrado');
SELECT teste.falha($$SELECT public.nvh_book_undo('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001')$$, 'configura o NVH');
SELECT teste.falha($$SELECT public.nvh_book_sync('30000000-0000-0000-0000-000000000001')$$, 'permission denied');
SELECT teste.ok(public.nvh_ai_numbers(:h)::text NOT LIKE '%Digitado%', 'IA sem nomes');
SELECT teste.como('00000000-0000-0000-0000-000000000003');
SELECT teste.falha($$SELECT public.nvh_book_import('10000000-0000-0000-0000-000000000001', 'agravos', 2026, gen_random_uuid(), '[]')$$, 'permissão');
SELECT teste.falha($$INSERT INTO public.nvh_book (hospital_id, data, paciente, agravo) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-20', 'Leitor Teste', 'AIDS')$$, 'row-level security');
SELECT teste.como('00000000-0000-0000-0000-000000000005');
SELECT teste.igual((SELECT count(*) FROM public.nvh_book), 0::bigint, 'outro hospital não vê o livro');
SELECT teste.falha($$SELECT public.nvh_book_summary('10000000-0000-0000-0000-000000000001', 'agravos', 2026)$$, 'permissão');
SELECT teste.como('00000000-0000-0000-0000-000000000001');
SELECT teste.igual(public.nvh_book_undo(:h, 'a0000000-0000-0000-0000-000000000001'), 2, 'desfaz a importação, menos a linha corrigida');
RESET ROLE;
SET ROLE anon;
SELECT teste.falha($$SELECT count(*) FROM public.nvh_book$$, 'permission denied');
RESET ROLE;
