-- Dados fictícios. h1/h2 = hospitais; adm, enf (edita), ver (só vê), ccih, fora (outro hospital)
INSERT INTO auth.users (id) SELECT ('00000000-0000-0000-0000-00000000000' || i)::uuid FROM generate_series(1, 6) i;
INSERT INTO public.hospitals VALUES ('10000000-0000-0000-0000-000000000001', 'H1'), ('10000000-0000-0000-0000-000000000002', 'H2');
INSERT INTO public.hospital_users (hospital_id, user_id, is_primary_admin) SELECT '10000000-0000-0000-0000-000000000001',
  ('00000000-0000-0000-0000-00000000000' || i)::uuid, i = 1 FROM generate_series(1, 4) i;
INSERT INTO public.hospital_users (hospital_id, user_id, is_primary_admin) VALUES
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005', true),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006', false);
INSERT INTO public.user_direct_permissions (user_id, hospital_id, permission_key) VALUES
  ('00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'nvh.edit'),
  ('00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'nvh.view'),
  ('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'nvh.ccih'),
  ('00000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', 'nvh.edit');

-- semanas epidemiológicas
SELECT teste.igual((SELECT e::text FROM public.nvh_epi_week('2026-12-30') e), '(2026,52)', 'SE de 30/12/2026');
SELECT teste.igual((SELECT e::text FROM public.nvh_epi_week('2027-01-02') e), '(2026,52)', 'SE de 02/01/2027');
SELECT teste.igual((SELECT e::text FROM public.nvh_epi_week('2027-01-03') e), '(2027,1)', 'SE de 03/01/2027');
SELECT teste.igual((SELECT e::text FROM public.nvh_epi_week('2025-12-31') e), '(2025,53)', 'SE de 31/12/2025');
SELECT teste.igual((SELECT e::text FROM public.nvh_epi_week('2028-01-01') e), '(2027,52)', 'SE de 01/01/2028');

SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
SELECT teste.falha($$SELECT public.nvh_install('10000000-0000-0000-0000-000000000001')$$, 'administrador');
SELECT teste.como('00000000-0000-0000-0000-000000000001');
SELECT public.nvh_install('10000000-0000-0000-0000-000000000001');
SELECT teste.ok((public.nvh_my_access('10000000-0000-0000-0000-000000000001') ->> 'installed')::boolean, 'módulo ativado');

SELECT teste.como('00000000-0000-0000-0000-000000000002');
SELECT teste.ok(public.nvh_can('10000000-0000-0000-0000-000000000001', 'nvh.view'), 'editar inclui ver');
SELECT teste.ok(NOT public.nvh_can('10000000-0000-0000-0000-000000000001', 'nvh.admin'), 'editar não configura');
SELECT teste.falha($$INSERT INTO public.nvh_settings (hospital_id) VALUES ('10000000-0000-0000-0000-000000000001')$$, 'row-level security');
INSERT INTO public.nvh_patients (id, hospital_id, nome, created_by) VALUES ('20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', 'Paciente Fictício Um', '00000000-0000-0000-0000-000000000005');
SELECT teste.igual((SELECT created_by FROM public.nvh_patients), '00000000-0000-0000-0000-000000000002'::uuid, 'autor é quem gravou');
SELECT teste.falha($$INSERT INTO public.nvh_patients (hospital_id, nome) VALUES ('10000000-0000-0000-0000-000000000002', 'Outro Hospital')$$, 'row-level security');

-- SINAN
INSERT INTO public.nvh_notifications (id, hospital_id, patient_id, agravo_id, agravo, arquivo, data_notificacao, data_sintomas, epi_year, epi_week, carimbo, carimbada_por, respostas)
VALUES ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'x', 'Meningite',
  'meningite-v5', '2026-12-30', '2026-12-20', 1, 1, '{"nome":"falso"}', '00000000-0000-0000-0000-000000000001', '{"c10":"3"}');
SELECT teste.ok((SELECT carimbo IS NULL AND epi_year = 2026 AND epi_week = 52 FROM public.nvh_notifications), 'carimbo não entra pelo INSERT; SE pela notificação');
SELECT teste.falha($$SELECT public.nvh_stamp('30000000-0000-0000-0000-000000000001')$$, 'Cadastre o seu carimbo');
SELECT teste.falha($$INSERT INTO public.nvh_stamps (hospital_id, user_id, nome, funcao) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Falso Nome', 'x')$$, 'row-level security');
INSERT INTO public.nvh_stamps (hospital_id, nome, funcao, registro, imagem) VALUES ('10000000-0000-0000-0000-000000000001', 'Enfermeiro Teste', 'Enfermeiro', 'COREN 0', 'data:image/png;base64,AAAA');
SELECT public.nvh_stamp('30000000-0000-0000-0000-000000000001');
SELECT teste.igual((SELECT carimbo ->> 'nome' FROM public.nvh_notifications), 'Enfermeiro Teste', 'carimbou');
UPDATE public.nvh_notifications SET carimbo = '{"nome":"forjado"}', carimbada_por = '00000000-0000-0000-0000-000000000001';
SELECT teste.igual((SELECT carimbo ->> 'nome' FROM public.nvh_notifications), 'Enfermeiro Teste', 'carimbo não se forja por UPDATE');
UPDATE public.nvh_notifications SET status = 'pronta', ccih = true, ccih_nota = 'precaução';
SELECT teste.ok((SELECT carimbo IS NOT NULL FROM public.nvh_notifications), 'mudar a situação mantém o carimbo');
SELECT teste.como('00000000-0000-0000-0000-000000000006');
SELECT teste.falha($$SELECT public.nvh_stamp('30000000-0000-0000-0000-000000000001', true)$$, 'Só quem carimbou');
SELECT teste.como('00000000-0000-0000-0000-000000000002');
UPDATE public.nvh_notifications SET respostas = '{"c10":"4"}';
SELECT teste.ok((SELECT carimbo IS NULL AND carimbada_por IS NULL FROM public.nvh_notifications), 'mudar a ficha derruba o carimbo');
SELECT teste.igual((SELECT campos -> 'respostas' -> 'c10' ->> 'para' FROM public.nvh_audit_log WHERE campos ? 'respostas' LIMIT 1), '4', 'histórico guarda a resposta');
SELECT teste.ok(NOT EXISTS (SELECT 1 FROM public.nvh_audit_log WHERE campos::text LIKE '%base64%'), 'histórico não guarda a imagem do carimbo');
SELECT teste.falha($$UPDATE public.nvh_notifications SET status = 'cancelada'$$, 'check constraint');
SELECT teste.falha($$DELETE FROM public.nvh_notifications$$, 'permission denied');
SELECT teste.falha($$UPDATE public.nvh_audit_log SET acao = 'x'$$, 'permission denied');
SELECT teste.falha($$DELETE FROM public.nvh_audit_log$$, 'permission denied');
SELECT teste.falha($$INSERT INTO public.nvh_audit_log (hospital_id, tabela, registro_id, acao) VALUES ('10000000-0000-0000-0000-000000000001','x','x','x')$$, 'permission denied');

-- GAL: vários exames no mesmo número
INSERT INTO public.nvh_samples (id, hospital_id, patient_id, gal, exame) VALUES
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '000001', 'DENGUE'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '000001', 'LEPTOSPIROSE');
SELECT teste.falha($$INSERT INTO public.nvh_samples (hospital_id, patient_id, gal, exame) VALUES ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '000001', 'dengue ')$$, 'nvh_samples_unica');
UPDATE public.nvh_samples SET resultado = 'Não reagente' WHERE id = '40000000-0000-0000-0000-000000000001';
SELECT teste.falha($$UPDATE public.nvh_samples SET resultado = 'Reagente' WHERE id = '40000000-0000-0000-0000-000000000001'$$, 'justificativa');
SELECT teste.falha($$UPDATE public.nvh_samples SET gal = '000002' WHERE id = '40000000-0000-0000-0000-000000000002'$$, 'justificativa');
UPDATE public.nvh_samples SET resultado = 'Reagente', justificativa = 'Erro de digitação' WHERE id = '40000000-0000-0000-0000-000000000001';
SELECT teste.falha($$UPDATE public.nvh_samples SET resultado = 'Outro' WHERE id = '40000000-0000-0000-0000-000000000001'$$, 'justificativa');
SELECT teste.igual((SELECT justificativa FROM public.nvh_audit_log WHERE justificativa IS NOT NULL), 'Erro de digitação', 'justificativa no histórico');
SELECT teste.falha($$UPDATE public.nvh_samples SET coleta = '2026-12-10', envio = '2026-12-01' WHERE id = '40000000-0000-0000-0000-000000000002'$$, 'check constraint');

-- Semanas
SELECT teste.falha($$INSERT INTO public.nvh_weeks (hospital_id, epi_year, epi_week, negativa) VALUES ('10000000-0000-0000-0000-000000000001', 2026, 52, true)$$, 'não cabe notificação negativa');
SELECT teste.falha($$INSERT INTO public.nvh_weeks (hospital_id, epi_year, epi_week) VALUES ('10000000-0000-0000-0000-000000000001', 2026, 40)$$, 'notificação negativa');
SELECT teste.falha($$INSERT INTO public.nvh_weeks (hospital_id, epi_year, epi_week, negativa) VALUES ('10000000-0000-0000-0000-000000000001', 2090, 1, true)$$, 'ainda não começou');
INSERT INTO public.nvh_weeks (hospital_id, epi_year, epi_week, total) VALUES ('10000000-0000-0000-0000-000000000001', 2026, 52, 99);
SELECT teste.igual((SELECT total FROM public.nvh_weeks), 1, 'total conferido no servidor');
DELETE FROM public.nvh_weeks;
SELECT teste.igual((SELECT count(*) FROM public.nvh_weeks), 1::bigint, 'só o administrador reabre');

-- Tarefa semanal gera a próxima, uma vez
INSERT INTO public.nvh_tasks (id, hospital_id, titulo, vence, repete) VALUES ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Enviar relação', '2026-12-28', 'semanal');
UPDATE public.nvh_tasks SET feita_em = now() WHERE id = '50000000-0000-0000-0000-000000000001';
UPDATE public.nvh_tasks SET feita_em = NULL WHERE id = '50000000-0000-0000-0000-000000000001';
UPDATE public.nvh_tasks SET feita_em = now() WHERE id = '50000000-0000-0000-0000-000000000001';
SELECT teste.igual((SELECT string_agg(vence::text, ',' ORDER BY vence) FROM public.nvh_tasks), '2026-12-28,2027-01-04', 'próxima tarefa');

-- IA: só números
SELECT teste.ok(public.nvh_ai_numbers('10000000-0000-0000-0000-000000000001')::text !~* 'fict|000001|precau', 'IA não recebe identificação');

-- só ver
SELECT teste.como('00000000-0000-0000-0000-000000000003');
SELECT teste.igual((SELECT count(*) FROM public.nvh_samples), 2::bigint, 'quem vê, vê');
SELECT teste.falha($$INSERT INTO public.nvh_patients (hospital_id, nome) VALUES ('10000000-0000-0000-0000-000000000001', 'Sem Permissão')$$, 'row-level security');
SELECT teste.igual((SELECT count(*) FROM public.nvh_stamps), 0::bigint, 'carimbo alheio é invisível');
SELECT teste.falha($$SELECT public.nvh_ccih_ack('30000000-0000-0000-0000-000000000001')$$, 'sem permissão');
-- CCIH
SELECT teste.como('00000000-0000-0000-0000-000000000004');
SELECT teste.igual((SELECT count(*) FROM public.nvh_patients), 0::bigint, 'CCIH não abre o cadastro do NVH');
SELECT teste.igual((SELECT count(*) FROM public.nvh_ccih_cases('10000000-0000-0000-0000-000000000001')), 1::bigint, 'CCIH vê o caso compartilhado');
SELECT public.nvh_ccih_ack('30000000-0000-0000-0000-000000000001', 'Visto');
SELECT teste.ok((SELECT ciente_em IS NOT NULL FROM public.nvh_ccih_cases('10000000-0000-0000-0000-000000000001')), 'ciência registrada');
-- outro hospital
SELECT teste.como('00000000-0000-0000-0000-000000000005');
SELECT teste.igual((SELECT count(*) FROM public.nvh_patients) + (SELECT count(*) FROM public.nvh_notifications) + (SELECT count(*) FROM public.nvh_audit_log), 0::bigint, 'isolado por hospital');
SELECT teste.falha($$SELECT public.nvh_ccih_cases('10000000-0000-0000-0000-000000000001')$$, 'permissão');
SELECT teste.falha($$SELECT public.nvh_ai_numbers('10000000-0000-0000-0000-000000000001')$$, 'permissão');
INSERT INTO public.nvh_patients (id, hospital_id, nome) VALUES ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000002', 'Paciente do H2');
SELECT teste.falha($$INSERT INTO public.nvh_samples (hospital_id, patient_id, exame) VALUES ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'x')$$, 'foreign key');
-- admin reabre semana
SELECT teste.como('00000000-0000-0000-0000-000000000001');
DELETE FROM public.nvh_weeks;
SELECT teste.igual((SELECT count(*) FROM public.nvh_weeks), 0::bigint, 'administrador reabre a semana');
RESET ROLE;
SET ROLE anon;
SELECT teste.falha($$SELECT count(*) FROM public.nvh_patients$$, 'permission denied');
SELECT teste.falha($$SELECT public.nvh_my_access('10000000-0000-0000-0000-000000000001')$$, 'permission denied');
RESET ROLE;
