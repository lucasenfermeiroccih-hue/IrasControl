-- Acidente de trânsito excluído com motivo. Dados fictícios.
SET ROLE authenticated;
SELECT teste.como('00000000-0000-0000-0000-000000000002');
INSERT INTO public.nvh_traffic (id, hospital_id, patient_id, ocorrencia, atendimento) VALUES
  ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-12-20', '2026-12-20');
CREATE TEMP TABLE antes AS SELECT (public.nvh_ai_numbers('10000000-0000-0000-0000-000000000001')->>'transito_sem_envio_ao_estado')::int n;
SELECT teste.falha($$UPDATE public.nvh_traffic SET excluido = true WHERE id = '40000000-0000-0000-0000-000000000009'$$, 'check constraint');
UPDATE public.nvh_traffic SET excluido = true, excluido_motivo = 'lançado por engano' WHERE id = '40000000-0000-0000-0000-000000000009';
SELECT teste.igual((public.nvh_ai_numbers('10000000-0000-0000-0000-000000000001')->>'transito_sem_envio_ao_estado')::int, (SELECT n - 1 FROM antes), 'excluído não conta como falta enviar');
SELECT teste.falha($$DELETE FROM public.nvh_traffic$$, 'permission denied');
DROP TABLE antes;
RESET ROLE;
