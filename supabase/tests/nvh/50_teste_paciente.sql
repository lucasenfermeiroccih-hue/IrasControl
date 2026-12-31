-- Exclusão de paciente. Dados fictícios.
RESET ROLE;
SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
INSERT INTO public.nvh_patients (id, hospital_id, nome) VALUES ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-000000000001', 'Paciente Repetido');
INSERT INTO public.nvh_rabies (id, hospital_id, patient_id, exposicao, especie) VALUES ('50000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000e1', '2026-12-20', 'Canina');
SELECT teste.falha($$UPDATE public.nvh_patients SET excluido = true, excluido_motivo = 'cadastro repetido' WHERE id = '20000000-0000-0000-0000-0000000000e1'$$, 'registros ativos');
SELECT teste.falha($$UPDATE public.nvh_rabies SET excluido = true WHERE id = '50000000-0000-0000-0000-0000000000e1'$$, 'check constraint');
UPDATE public.nvh_rabies SET excluido = true, excluido_motivo = 'lançado por engano' WHERE id = '50000000-0000-0000-0000-0000000000e1';
SELECT teste.falha($$UPDATE public.nvh_patients SET excluido = true WHERE id = '20000000-0000-0000-0000-0000000000e1'$$, 'check constraint');
UPDATE public.nvh_patients SET excluido = true, excluido_motivo = 'cadastro repetido' WHERE id = '20000000-0000-0000-0000-0000000000e1';
SELECT teste.igual((SELECT excluido FROM public.nvh_patients WHERE id = '20000000-0000-0000-0000-0000000000e1'), true, 'paciente excluído com motivo');
SELECT teste.igual((SELECT count(*)::int FROM public.nvh_audit_log WHERE registro_id::text = '20000000-0000-0000-0000-0000000000e1' AND campos ? 'excluido' AND acao <> 'criou'), 1, 'exclusão no histórico');
SELECT teste.falha($$INSERT INTO public.nvh_samples (hospital_id, patient_id, exame) VALUES ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000e1', 'DENGUE')$$, 'foi excluído');
SELECT teste.falha($$DELETE FROM public.nvh_patients$$, 'permission denied');
UPDATE public.nvh_patients SET excluido = false WHERE id = '20000000-0000-0000-0000-0000000000e1';
SELECT teste.ok((SELECT excluido_motivo IS NULL FROM public.nvh_patients WHERE id = '20000000-0000-0000-0000-0000000000e1'), 'paciente restaurado');
RESET ROLE;
