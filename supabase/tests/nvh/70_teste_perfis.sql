-- Perfis do NVH, Kanban e busca ativa. Dados fictícios. t = técnica, c = coordenadora, m = técnica que também é da CCIH, x = técnica de outro hospital
\set h '\'10000000-0000-0000-0000-000000000001\''
\set t '\'00000000-0000-0000-0000-0000000000e1\''
\set c '\'00000000-0000-0000-0000-0000000000e2\''
\set m '\'00000000-0000-0000-0000-0000000000e3\''
\set x '\'00000000-0000-0000-0000-0000000000e4\''
RESET ROLE;
INSERT INTO auth.users (id) VALUES (:t), (:c), (:m), (:x);
INSERT INTO public.hospital_users (hospital_id, user_id) VALUES (:h, :t), (:h, :c), (:h, :m), ('10000000-0000-0000-0000-000000000002', :x);
INSERT INTO public.user_roles (user_id, role) VALUES (:t, 'nurse_tech_nvh'), (:t, 'viewer'), (:c, 'coordinator_nvh'), (:m, 'nurse_tech_nvh'), (:m, 'nurse_ccih'), (:x, 'nurse_tech_nvh');
INSERT INTO public.audits (hospital_id) VALUES (:h);
INSERT INTO storage.objects (bucket_id, name) VALUES ('audit-photos', 'h/foto.jpg'), ('avatars', 'h/eu.jpg');
SELECT teste.igual((SELECT string_agg(c.relname, ',') FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity AND c.relname NOT LIKE 'nvh\_%'
  AND c.relname <> 'hospital_tool_installations' AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = 'nvh_restrito')), NULL::text, 'toda tabela fora do NVH tem a trava');

SET ROLE authenticated;
SELECT teste.como(:t);
SELECT teste.igual(public.nvh_my_access(:h)->'permissions', '["nvh.view", "nvh.edit", "nvh.painel"]'::jsonb, 'técnica: vê e registra, não configura');
SELECT teste.ok(EXISTS (SELECT 1 FROM public.nvh_patients), 'técnica lê o NVH');
SELECT teste.igual((SELECT count(*) FROM public.audits), 0::bigint, 'técnica não lê a CCIH');
SELECT teste.falha($$INSERT INTO public.audits (hospital_id) VALUES ('10000000-0000-0000-0000-000000000001')$$, 'row-level security');
SELECT teste.igual((SELECT string_agg(bucket_id, ',') FROM storage.objects), 'avatars', 'técnica não abre fotos das auditorias');
SELECT teste.falha($$SELECT public.dashboard_audit_summary('10000000-0000-0000-0000-000000000001')$$, 'Acesso negado');
SELECT teste.falha($$SELECT public.gamificacao_eventos('10000000-0000-0000-0000-000000000001', '2026-01-01', '2026-01-02')$$, 'autenticado');
SELECT teste.ok(NOT public.user_has_hospital(:h), 'técnica fora dos protocolos e da IA de protocolos');
SELECT teste.ok(EXISTS (SELECT 1 FROM public.hospital_tool_installations), 'técnica vê o módulo instalado');
DELETE FROM public.hospital_tool_installations;
SELECT teste.ok(EXISTS (SELECT 1 FROM public.hospital_tool_installations), 'técnica não retira módulo');
SELECT teste.falha($$INSERT INTO public.nvh_settings (hospital_id) VALUES ('10000000-0000-0000-0000-000000000001')$$, 'row-level security');

SELECT teste.como(:c);
SELECT teste.igual(public.nvh_my_access(:h)->'permissions', '["nvh.view", "nvh.edit", "nvh.ccih", "nvh.admin", "nvh.painel"]'::jsonb, 'coordenadora: tudo no NVH');
SELECT teste.ok(NOT (public.nvh_my_access(:h)->>'admin')::boolean, 'coordenadora não é administradora do hospital');
SELECT teste.igual((SELECT count(*) FROM public.audits), 1::bigint, 'coordenadora lê a CCIH');
SELECT teste.igual(public.dashboard_audit_summary(:h), '{}'::jsonb, 'coordenadora abre o dashboard da CCIH');
SELECT teste.como(:m);
SELECT teste.igual((SELECT count(*) FROM public.audits), 1::bigint, 'quem também é da CCIH não fica restrito');
SELECT teste.como('00000000-0000-0000-0000-000000000006');
SELECT teste.igual((SELECT count(*) FROM public.audits), 1::bigint, 'outros perfis continuam iguais');
SELECT teste.como(:x);
SELECT teste.igual(public.nvh_my_access(:h)->'permissions', '[]'::jsonb, 'perfil não vale em outro hospital');
SELECT teste.igual((SELECT count(*) FROM public.nvh_patients WHERE hospital_id = :h), 0::bigint, 'técnica de outro hospital não vê pacientes');
RESET ROLE;
INSERT INTO public.user_direct_permissions (user_id, hospital_id, permission_key, granted) VALUES (:c, :h, 'nvh.admin', false);
SET ROLE authenticated; SELECT teste.como(:c);
SELECT teste.ok(NOT public.nvh_can(:h, 'nvh.admin') AND public.nvh_can(:h, 'nvh.edit'), 'negar à mão continua valendo');

-- Kanban
SELECT teste.como(:t);
INSERT INTO public.nvh_tasks (id, hospital_id, titulo, vence, repete, prioridade, link) VALUES ('70000000-0000-0000-0000-000000000001', :h, 'Cartão semanal', '2026-12-29', 'semanal', 'alta', '/nvh/gal');
UPDATE public.nvh_tasks SET etapa = 'andamento' WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT teste.ok((SELECT etapa = 'andamento' AND feita_em IS NULL FROM public.nvh_tasks WHERE id = '70000000-0000-0000-0000-000000000001'), 'mover não conclui');
UPDATE public.nvh_tasks SET etapa = 'feito' WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT teste.ok((SELECT feita_em IS NOT NULL AND feita_por = :t FROM public.nvh_tasks WHERE id = '70000000-0000-0000-0000-000000000001'), 'mover para Feito conclui, com autor');
SELECT teste.ok((SELECT etapa = 'a_fazer' AND prioridade = 'alta' AND link = '/nvh/gal' AND vence = '2027-01-05' FROM public.nvh_tasks WHERE titulo = 'Cartão semanal' AND feita_em IS NULL), 'a próxima nasce em A fazer');
INSERT INTO public.nvh_tasks (hospital_id, titulo, vence, repete) VALUES (:h, 'Rep diaria', '2026-01-02', 'diaria'), (:h, 'Rep trimestral', '2026-11-30', 'trimestral'), (:h, 'Rep semestral', '2026-03-10', 'semestral'), (:h, 'Rep anual', '2026-03-10', 'anual');
UPDATE public.nvh_tasks SET etapa = 'feito' WHERE titulo LIKE 'Rep %' AND feita_em IS NULL;
SELECT teste.ok((SELECT count(*) = 1 AND min(vence) > (now() AT TIME ZONE 'America/Sao_Paulo')::date AND max(vence) <= (now() AT TIME ZONE 'America/Sao_Paulo')::date + 3 AND bool_and(extract(isodow FROM vence) < 6) FROM public.nvh_tasks WHERE titulo = 'Rep diaria' AND feita_em IS NULL), 'diária atrasada vai para o próximo dia útil, sem fila');
SELECT teste.igual((SELECT jsonb_object_agg(titulo, vence) FROM public.nvh_tasks WHERE titulo LIKE 'Rep %' AND titulo <> 'Rep diaria' AND feita_em IS NULL), '{"Rep trimestral":"2027-02-28","Rep semestral":"2026-09-10","Rep anual":"2027-03-10"}'::jsonb, 'trimestral, semestral e anual');
SELECT teste.falha($$INSERT INTO public.nvh_tasks (hospital_id, titulo, vence, repete) VALUES ('10000000-0000-0000-0000-000000000001', 'Repete errado', '2026-01-02', 'sempre')$$, 'repete');
UPDATE public.nvh_tasks SET feita_em = NULL WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT teste.igual((SELECT etapa FROM public.nvh_tasks WHERE id = '70000000-0000-0000-0000-000000000001'), 'a_fazer', 'desmarcar na Rotina reabre o cartão');
UPDATE public.nvh_tasks SET feita_em = now() WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT teste.igual((SELECT etapa FROM public.nvh_tasks WHERE id = '70000000-0000-0000-0000-000000000001'), 'feito', 'concluir na Rotina move o cartão');
SELECT teste.igual((SELECT count(*) FROM public.nvh_tasks WHERE titulo = 'Cartão semanal'), 2::bigint, 'concluir de novo não duplica a próxima');
SELECT teste.falha($$UPDATE public.nvh_tasks SET link = 'https://fora.exemplo'$$, 'check');

-- Busca ativa
INSERT INTO public.nvh_rounds (hospital_id, data, fonte, revisados, achados, notificados, observacao) VALUES (:h, '2026-12-30', 'Emergência', 40, 3, 2, 'texto segredo');
SELECT teste.falha($$INSERT INTO public.nvh_rounds (hospital_id, data, fonte, revisados, achados) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-30', 'UTI', 2, 3)$$, 'check');
SELECT teste.falha($$INSERT INTO public.nvh_rounds (hospital_id, data, fonte) VALUES ('10000000-0000-0000-0000-000000000002', '2026-12-30', 'UTI')$$, 'row-level security');
SELECT teste.como('00000000-0000-0000-0000-000000000009');
SELECT teste.ok((SELECT j::text NOT LIKE '%segredo%' AND jsonb_array_length(j) = 1 FROM public.nvh_painel_busca(:h) j) AND NOT EXISTS (SELECT 1 FROM public.nvh_rounds), 'direção: só os números da busca');
SELECT teste.como(:x);
SELECT teste.falha($$SELECT public.nvh_painel_busca('10000000-0000-0000-0000-000000000001')$$, 'permiss');
