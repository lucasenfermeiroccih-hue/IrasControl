-- Ciclo piloto (UTI 1, Emergência, Higiene e Limpeza) no hospital A:
-- criação, geração de itens, regras de resposta, revisão, validação,
-- encerramento, imutabilidade e isolamento entre hospitais/setores.
SET ROLE authenticated;
SELECT teste.como(teste.id('adminA'));

-- hospital B não cria ciclo no hospital A
SELECT teste.como(teste.id('adminB'));
SELECT teste.falha(format($$SELECT public.diagnosis_create_cycle('{"hospital_id":"%s","template_id":"%s","code":"X1","name":"Invasor"}')$$,
                          teste.id('hA'), teste.id('modelo')), 'sem permissão');
-- avaliador comum não cria ciclo
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha(format($$SELECT public.diagnosis_create_cycle('{"hospital_id":"%s","template_id":"%s","code":"X1","name":"Sem papel"}')$$,
                          teste.id('hA'), teste.id('modelo')), 'sem permissão');
-- setor de outro hospital é recusado
SELECT teste.como(teste.id('adminA'));
SELECT teste.falha(format($$SELECT public.diagnosis_create_cycle('{"hospital_id":"%s","template_id":"%s","code":"X2","name":"Setor alheio",
  "sectors":[{"code":"UTI1","name":"UTI 1","sector_id":"5e000000-0000-0000-0000-0000000000b1"}]}')$$,
  teste.id('hA'), teste.id('modelo')), 'não pertence');

-- ciclo piloto
CREATE TEMP TABLE c AS SELECT public.diagnosis_create_cycle(jsonb_build_object(
  'hospital_id', teste.id('hA'), 'template_id', teste.id('modelo'), 'code', 'DS-2026-PILOTO', 'name', 'Diagnóstico piloto 2026',
  'objective', 'Piloto', 'starts_on', '2026-12-01', 'ends_on', '2026-12-31', 'shifts', '["manha","tarde"]'::jsonb,
  'sectors', jsonb_build_array(
    jsonb_build_object('code', 'UTI1', 'name', 'UTI 1', 'macrogroup', 'Assistencial', 'sector_id', '5e000000-0000-0000-0000-0000000000a1',
                       'is_pilot', true, 'environments', '[{"name":"Leito 01","environment_type":"leito"},{"name":"Expurgo","environment_type":"expurgo"}]'::jsonb),
    jsonb_build_object('code', 'EMERG', 'name', 'Emergência/Trauma', 'macrogroup', 'Assistencial', 'is_pilot', true),
    jsonb_build_object('code', 'LIMP', 'name', 'Higiene e Limpeza', 'macrogroup', 'Apoio', 'is_pilot', true)),
  'members', jsonb_build_array(
    jsonb_build_object('user_id', teste.id('coordA'), 'role', 'coordinator'),
    jsonb_build_object('user_id', teste.id('avalUTI'), 'role', 'evaluator', 'sector_code', 'UTI1'),
    jsonb_build_object('user_id', teste.id('avalEMERG'), 'role', 'evaluator', 'sector_code', 'EMERG'),
    jsonb_build_object('user_id', teste.id('revisor'), 'role', 'reviewer'),
    jsonb_build_object('user_id', teste.id('gestorUTI'), 'role', 'manager', 'sector_code', 'UTI1')))) AS id;
RESET ROLE;
INSERT INTO teste.ids SELECT 'ciclo', id FROM c;
INSERT INTO teste.ids SELECT 's_' || code, id FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('ciclo');
SET ROLE authenticated;
SELECT teste.igual((SELECT status FROM public.diagnosis_cycles WHERE id = teste.id('ciclo')), 'draft', 'ciclo nasce em rascunho');

-- status só pela função; transição inválida recusada
SELECT teste.falha($$UPDATE public.diagnosis_cycles SET status = 'closed' WHERE id = teste.id('ciclo')$$, '');
SELECT teste.falha($$SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'closed')$$, '');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'planned');
CREATE TEMP TABLE g AS SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'in_progress') AS r;

-- itens gerados = combinações do modelo para os três setores (mesma regra da planilha)
SELECT teste.igual((SELECT (r #>> '{items,requirements_frozen}')::int FROM g), 145, 'requisitos congelados no ciclo');
SELECT teste.igual((SELECT (r #>> '{items,total_items}')::bigint FROM g),
  (SELECT count(*) FROM public.diagnosis_template_sectors s JOIN public.diagnosis_requirements q ON q.template_id = s.template_id
     LEFT JOIN public.diagnosis_applicability_groups gr ON gr.template_id = q.template_id AND gr.code = q.applicability_code
    WHERE s.template_id = teste.id('modelo') AND s.code IN ('UTI1', 'EMERG', 'LIMP')
      AND public.diagnosis_rule_applies(coalesce(q.rule, gr.rule), s.code, s.macrogroup, s.environmental_class, s.tags, '{}', NULL, '{}', q.criticality)),
  'itens gerados = combinações aplicáveis da planilha');
SELECT teste.igual((SELECT (r #>> '{items,inserted_environment_items}')::int FROM g), 0, 'modelo HGNI não tem requisito por ambiente');
SELECT teste.igual((public.diagnosis_generate_items(teste.id('ciclo')) ->> 'inserted')::int, 0, 'geração idempotente');

-- requisito congelado: mudar o modelo não muda o ciclo (snapshot)
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_cycle_requirements WHERE cycle_id = teste.id('ciclo')) = 145, 'snapshot com 145');

-- isolamento entre hospitais
SELECT teste.como(teste.id('adminB'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_cycles), 0::bigint, 'hospital B não vê ciclos do A');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_responses), 0::bigint, 'hospital B não vê respostas do A');
SELECT teste.falha(format($$SELECT public.diagnosis_metrics('%s')$$, teste.id('ciclo')), 'sem permissão');
SELECT teste.como(teste.id('estranho'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_cycle_sectors), 0::bigint, 'sem vínculo não vê setores');
RESET ROLE; SET ROLE anon; SELECT teste.como(NULL);
SELECT teste.falha($$SELECT count(*) FROM public.diagnosis_cycles$$, 'permission denied');
RESET ROLE; SET ROLE authenticated;

-- leitura padrão de membro do hospital
SELECT teste.como(teste.id('membroA'));
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_cycles) = 1, 'membro do hospital lê o ciclo (leitura padrão)');

-- acesso para a tela
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.ok(public.diagnosis_my_access(teste.id('hA'), teste.id('ciclo')) -> 'permissions' ? 'diagnosis.collect', 'avaliador: coletar no ciclo');
SELECT teste.ok(NOT (public.diagnosis_my_access(teste.id('hA'), teste.id('ciclo')) -> 'permissions' ? 'diagnosis.review'), 'avaliador: sem revisão');
SELECT teste.ok(public.diagnosis_my_access(teste.id('hA')) -> 'permissions' ? 'diagnosis.view', 'avaliador: vê o módulo');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_hospital_people(teste.id('hA')) WHERE email IS NOT NULL), 0::bigint,
                   'avaliador não recebe e-mails da equipe');
SELECT teste.como(teste.id('adminA'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_hospital_people(teste.id('hA')) WHERE email IS NOT NULL), 7::bigint,
                   'administrador monta equipe com nomes e e-mails');
SELECT teste.como(teste.id('adminB'));
SELECT teste.falha(format($$SELECT * FROM public.diagnosis_hospital_people('%s')$$, teste.id('hA')), 'sem permissão');
SELECT teste.igual(public.diagnosis_my_access(teste.id('hA')) ->> 'member', 'false', 'hospital B sem acesso ao A');
SELECT teste.como(teste.id('membroA'));

-- ===== Coleta =====
CREATE TEMP TABLE itens AS
SELECT r.id, s.code AS setor, q.code AS req, q.criticality
  FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_sectors s ON s.id = r.cycle_sector_id
  JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
 WHERE r.cycle_id = teste.id('ciclo');
GRANT SELECT ON itens TO authenticated;
RESET ROLE;
INSERT INTO teste.ids SELECT 'item_uti', id FROM itens WHERE setor = 'UTI1' AND criticality = 'critica' ORDER BY req LIMIT 1;
INSERT INTO teste.ids SELECT 'item_uti_na', id FROM itens WHERE setor = 'UTI1' ORDER BY req DESC LIMIT 1;
INSERT INTO teste.ids SELECT 'item_emerg', id FROM itens WHERE setor = 'EMERG' ORDER BY req LIMIT 1;
SET ROLE authenticated;

SELECT teste.como(teste.id('avalUTI'));
-- avaliador não coleta em setor não atribuído
SELECT teste.falha($$SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_emerg'), 'status', 'C'))$$,
                   'sem permissão para coletar');
-- escrita direta na tabela de respostas é bloqueada
SELECT teste.falha($$UPDATE public.diagnosis_responses SET status = 'C' WHERE id = teste.id('item_uti')$$, 'permission denied');
SELECT teste.falha($$INSERT INTO public.diagnosis_audit_log (hospital_id, entity, action) VALUES (teste.id('hA'), 'x', 'x')$$, 'permission denied');

-- autosave de rascunho aceita incompleto
SELECT teste.igual((public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'NC')) ->> 'ok')::boolean,
                   true, 'rascunho NC sem achado salvo (autosave)');
SELECT teste.igual((SELECT status FROM public.diagnosis_cycle_sectors WHERE id = teste.id('s_UTI1')), 'collecting', 'setor passa a "em coleta"');
-- envio exige as regras
SELECT teste.ok(public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti_na'), 'status', 'NA', 'submit', true))
                -> 'errors' ? 'NA exige justificativa', 'NA sem justificativa recusado');
SELECT teste.ok(public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'NC', 'submit', true))
                -> 'errors' ? 'NC exige achado objetivo', 'NC sem achado recusado');
SELECT teste.ok(public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'NC', 'submit', true,
                'finding', 'Sem dispensador de álcool no leito 3')) -> 'errors' ? 'NC exige risco: informe impacto, probabilidade e urgência',
                'NC sem risco recusado');
SELECT teste.ok(public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'NC', 'submit', true,
                'finding', 'Sem dispensador de álcool no leito 3', 'impact', 5, 'probability', 4, 'urgency', 4))
                -> 'errors' ? 'P0 exige barreira/ação imediata', 'NPR 80 = P0 sem barreira recusado');
-- envio completo, com id de mutação
CREATE TEMP TABLE s1 AS SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'NC',
  'submit', true, 'finding', 'Sem dispensador de álcool no leito 3', 'impact', 5, 'probability', 4, 'urgency', 4,
  'immediate_action', 'Dispensador portátil instalado na hora', 'mutation_id', '11111111-1111-1111-1111-111111111111')) AS r;
SELECT teste.igual((SELECT r #>> '{response,priority}' FROM s1), 'P0', 'NPR 80 → P0');
SELECT teste.igual((SELECT (r #>> '{response,npr}')::int FROM s1), 80, 'NPR = I×P×U');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_alerts WHERE response_id = teste.id('item_uti') AND kind = 'p0') = 1, 'P0 gera alerta');
-- reenvio da mesma mutação (fila offline) não duplica
SELECT teste.igual((public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'C',
  'mutation_id', '11111111-1111-1111-1111-111111111111')) ->> 'replayed')::boolean, true, 'mutação repetida devolve o resultado anterior');
SELECT teste.igual((SELECT status FROM public.diagnosis_responses WHERE id = teste.id('item_uti')), 'NC', 'mutação repetida não altera');
-- conflito de versão explícito
SELECT teste.igual((public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'C',
  'expected_version', 1)) ->> 'conflict')::boolean, true, 'versão antiga → conflito, sem sobrescrever');

-- preenche o resto da UTI 1 como C (NA justificado no último)
SELECT public.diagnosis_save_response(jsonb_build_object('response_id', id, 'status', 'C', 'submit', true))
  FROM itens WHERE setor = 'UTI1' AND id NOT IN (teste.id('item_uti'), teste.id('item_uti_na'));
SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti_na'), 'status', 'NA', 'submit', true,
  'na_justification', 'Setor não realiza o procedimento'));

-- ===== Evidência e armazenamento =====
SELECT teste.ok((SELECT id FROM public.diagnosis_responses WHERE id = teste.id('item_uti')) IS NOT NULL, 'avaliador lê o item do seu setor');
INSERT INTO storage.objects (bucket_id, name)
VALUES ('diagnosis-evidence', format('%s/%s/%s/%s/0f0f0f0f-0000-0000-0000-000000000001-foto.jpg',
        teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')));
SELECT teste.falha(format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('diagnosis-evidence', '%s/%s/%s/%s/x-foto.jpg')$$,
        teste.id('hA'), teste.id('ciclo'), teste.id('s_EMERG'), teste.id('item_emerg')), 'row-level security');
SELECT teste.falha(format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('diagnosis-evidence', '%s/%s/%s/%s/x-foto.jpg')$$,
        teste.id('hB'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')), 'row-level security');
SELECT teste.falha(format($$SELECT public.diagnosis_register_evidence(jsonb_build_object('response_id', teste.id('item_uti'), 'kind', 'photo',
  'storage_path', '%s/%s/%s/%s/0f0f0f0f-0000-0000-0000-000000000001-foto.jpg', 'file_name', 'foto.exe', 'mime_type', 'application/x-msdownload',
  'size_bytes', 1000, 'sha256', repeat('a', 64)))$$, teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')), 'não permitido');
SELECT teste.falha(format($$SELECT public.diagnosis_register_evidence(jsonb_build_object('response_id', teste.id('item_uti'), 'kind', 'photo',
  'storage_path', '%s/%s/%s/%s/0f0f0f0f-0000-0000-0000-000000000001-foto.jpg', 'file_name', 'foto.jpg', 'mime_type', 'image/jpeg',
  'size_bytes', 50000000, 'sha256', repeat('a', 64)))$$, teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')), 'limite');
CREATE TEMP TABLE ev AS SELECT public.diagnosis_register_evidence(jsonb_build_object('response_id', teste.id('item_uti'), 'kind', 'photo',
  'storage_path', format('%s/%s/%s/%s/0f0f0f0f-0000-0000-0000-000000000001-foto.jpg', teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')),
  'file_name', 'foto.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 120000, 'sha256', repeat('a', 64), 'contains_personal_data', true)) AS r;
SELECT teste.igual((SELECT r #>> '{evidence,privacy_status}' FROM ev), 'pending_review', 'dado pessoal marcado → revisão de privacidade');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_alerts WHERE kind = 'privacy') = 1, 'alerta de privacidade');
SELECT teste.igual((public.diagnosis_register_evidence(jsonb_build_object('response_id', teste.id('item_uti'), 'kind', 'photo',
  'storage_path', format('%s/%s/%s/%s/0f0f0f0f-0000-0000-0000-000000000001-foto.jpg', teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti')),
  'file_name', 'foto.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 120000, 'sha256', repeat('a', 64))) ->> 'duplicate')::boolean,
  true, 'mesmo hash no mesmo item não duplica');
-- outro membro do hospital não abre a evidência pendente de privacidade
SELECT teste.como(teste.id('membroA'));
SELECT teste.igual((SELECT count(*) FROM storage.objects WHERE bucket_id = 'diagnosis-evidence'), 0::bigint,
                   'evidência em revisão de privacidade oculta para leitores');
SELECT teste.como(teste.id('adminB'));
SELECT teste.igual((SELECT count(*) FROM storage.objects WHERE bucket_id = 'diagnosis-evidence'), 0::bigint, 'hospital B não lê arquivos do A');

-- leitura restrita ao setor quando o hospital desliga a leitura geral
SELECT teste.como(teste.id('adminA'));
UPDATE public.diagnosis_module_installations SET settings = settings || '{"members_can_view": false}' WHERE hospital_id = teste.id('hA');
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_responses WHERE id = teste.id('item_emerg')), 0::bigint,
                   'leitura geral desligada: avaliador não vê setor não atribuído');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses WHERE id = teste.id('item_uti')) = 1, '... mas vê o próprio setor');
SELECT teste.como(teste.id('membroA'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_cycles), 0::bigint, 'leitura geral desligada: membro sem papel não vê');
SELECT teste.como(teste.id('gestorUTI'));
SELECT teste.igual((SELECT count(DISTINCT cycle_sector_id) FROM public.diagnosis_responses), 1::bigint, 'gestor vê só o seu setor');

-- ===== Envio e revisão =====
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.igual((public.diagnosis_submit_sector(teste.id('s_UTI1')) ->> 'ok')::boolean, true, 'setor enviado para revisão');
SELECT teste.igual((SELECT status FROM public.diagnosis_cycle_sectors WHERE id = teste.id('s_UTI1')), 'review_pending', 'aguardando revisão');
SELECT teste.falha($$SELECT public.diagnosis_review_response(jsonb_build_object('response_id', teste.id('item_uti'), 'decision', 'approved'))$$,
                   'sem permissão para revisar');
SELECT teste.como(teste.id('revisor'));
SELECT teste.falha($$SELECT public.diagnosis_review_response(jsonb_build_object('response_id', teste.id('item_uti'), 'decision', 'returned'))$$,
                   'comentário');
-- lote: só C/NA sem risco
CREATE TEMP TABLE lote AS SELECT public.diagnosis_review_batch_approve(ARRAY(SELECT id FROM itens WHERE setor = 'UTI1')) AS r;
SELECT teste.igual((SELECT (r ->> 'skipped')::int FROM lote), 1, 'lote pula o NC com risco');
SELECT public.diagnosis_review_response(jsonb_build_object('response_id', teste.id('item_uti'), 'decision', 'approved'));
SELECT teste.igual((SELECT status FROM public.diagnosis_cycle_sectors WHERE id = teste.id('s_UTI1')), 'manager_validation', 'tudo aprovado → validação do gestor');
SELECT public.diagnosis_update_evidence((SELECT (r #>> '{evidence,id}')::uuid FROM ev), 'release');
-- item aprovado não muda mais pela coleta
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha($$SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_uti'), 'status', 'C'))$$, 'já aprovado');

-- ===== Validação do gestor =====
SELECT teste.como(teste.id('avalEMERG'));
SELECT teste.falha($$SELECT public.diagnosis_validate_sector(jsonb_build_object('cycle_sector_id', teste.id('s_UTI1'), 'decision', 'accepted'))$$,
                   'gestor do setor');
SELECT teste.como(teste.id('gestorUTI'));
SELECT teste.falha($$SELECT public.diagnosis_validate_sector(jsonb_build_object('cycle_sector_id', teste.id('s_UTI1'), 'decision', 'accepted'))$$,
                   'ciência formal');
SELECT public.diagnosis_validate_sector(jsonb_build_object('cycle_sector_id', teste.id('s_UTI1'), 'decision', 'accepted',
  'p0_acknowledged', true, 'statement', 'Ciente do P0; dispensador definitivo solicitado'));
SELECT teste.igual((SELECT status FROM public.diagnosis_cycle_sectors WHERE id = teste.id('s_UTI1')), 'validated', 'setor validado com ciência do P0');

-- ===== Métricas =====
SELECT teste.como(teste.id('adminA'));
UPDATE public.diagnosis_module_installations SET settings = settings || '{"members_can_view": true}' WHERE hospital_id = teste.id('hA');
CREATE TEMP TABLE m AS SELECT public.diagnosis_metrics(teste.id('ciclo')) AS r;
CREATE TEMP TABLE mu AS SELECT x FROM m, jsonb_array_elements(r -> 'sectors') x WHERE x ->> 'code' = 'UTI1';
SELECT teste.igual((SELECT (x ->> 'nc')::int FROM mu), 1, 'UTI 1: 1 NC');
SELECT teste.igual((SELECT (x ->> 'na')::int FROM mu), 1, 'UTI 1: 1 NA');
SELECT teste.igual((SELECT (x ->> 'total')::int = (x ->> 'answered')::int FROM mu), true, 'UTI 1: cobertura 100%');
-- conformidade ponderada: NA fora; NC crítico (peso 3) vale 0 de 6
SELECT teste.igual((SELECT (x ->> 'max_pts')::int - (x ->> 'pts')::int FROM mu), 6, 'NC crítico perde 2×3 pontos');
SELECT teste.igual((SELECT (x ->> 'p0')::int FROM mu), 1, 'UTI 1: 1 P0');

-- ===== Encerramento =====
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'technical_review');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'sector_validation');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'action_planning');
SELECT teste.falha($$SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'closed')$$, 'sem validação');
-- coordenador do ciclo conclui os outros setores (todos C) para encerrar
SELECT teste.como(teste.id('coordA'));
SELECT teste.falha($$SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_emerg'), 'status', 'C'))$$,
                   'coleta fechada');
RESET ROLE; SELECT teste.como(NULL);
-- volta à coleta só para completar o piloto
SET ROLE authenticated; SELECT teste.como(teste.id('adminA'));
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'sector_validation');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'technical_review');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'in_progress');
SELECT public.diagnosis_save_response(jsonb_build_object('response_id', id, 'status', 'C', 'submit', true)) FROM itens WHERE setor IN ('EMERG', 'LIMP');
SELECT public.diagnosis_submit_sector(teste.id('s_EMERG')), public.diagnosis_submit_sector(teste.id('s_LIMP'));
SELECT public.diagnosis_review_batch_approve(ARRAY(SELECT id FROM itens WHERE setor IN ('EMERG', 'LIMP')));
SELECT public.diagnosis_validate_sector(jsonb_build_object('cycle_sector_id', teste.id('s_EMERG'), 'decision', 'accepted'));
SELECT public.diagnosis_validate_sector(jsonb_build_object('cycle_sector_id', teste.id('s_LIMP'), 'decision', 'accepted'));
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'technical_review');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'sector_validation');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'action_planning');
-- plano de ação 5W2H precisa de dono e prazo para andar
SELECT teste.falha(format($$INSERT INTO public.diagnosis_action_plans (hospital_id, cycle_id, what, status) VALUES ('%s', '%s', 'Instalar dispensador', 'in_progress')$$,
                   teste.id('hA'), teste.id('ciclo')), 'diagnosis_acao_com_dono_prazo');
INSERT INTO public.diagnosis_action_plans (hospital_id, cycle_id, cycle_sector_id, response_id, what, why, who_name, due_date, how, status, priority)
VALUES (teste.id('hA'), teste.id('ciclo'), teste.id('s_UTI1'), teste.id('item_uti'), 'Instalar dispensador fixo em todos os leitos',
        'Higiene das mãos no ponto de assistência', 'Manutenção', current_date + 30, 'Compra e instalação', 'in_progress', 'P0');
-- risco/ação não podem apontar para setor ou item de outro ciclo
SELECT teste.falha(format($$INSERT INTO public.diagnosis_risks (hospital_id, cycle_id, cycle_sector_id, response_id, title, impact, probability, urgency)
  VALUES ('%s', '%s', '%s', '%s', 'Risco cruzado', 1, 1, 1)$$, teste.id('hA'), teste.id('ciclo'), teste.id('s_EMERG'), teste.id('item_uti')),
  'outro ciclo ou setor');
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha(format($$INSERT INTO public.diagnosis_risks (hospital_id, cycle_id, cycle_sector_id, title, impact, probability, urgency)
  VALUES ('%s', '%s', '%s', 'Risco em setor alheio', 1, 1, 1)$$, teste.id('hA'), teste.id('ciclo'), teste.id('s_EMERG')), 'row-level security');
SELECT teste.como(teste.id('adminA'));
-- P0 manual sem barreira é recusado
SELECT teste.falha(format($$INSERT INTO public.diagnosis_risks (hospital_id, cycle_id, title, impact, probability, urgency) VALUES ('%s', '%s', 'Risco grave', 5, 4, 4)$$,
                   teste.id('hA'), teste.id('ciclo')), 'diagnosis_p0_com_barreira');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'closed');
SELECT teste.igual((SELECT status FROM public.diagnosis_cycles WHERE id = teste.id('ciclo')), 'closed', 'ciclo encerrado');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('ciclo') AND status = 'closed'), 3::bigint,
                   'setores encerrados');

-- ciclo encerrado é imutável
SELECT teste.falha($$SELECT public.diagnosis_save_response(jsonb_build_object('response_id', teste.id('item_emerg'), 'status', 'NC'))$$, 'coleta fechada');
SELECT teste.falha(format($$INSERT INTO public.diagnosis_risks (hospital_id, cycle_id, title, impact, probability, urgency) VALUES ('%s', '%s', 'Novo risco', 1, 1, 1)$$,
                   teste.id('hA'), teste.id('ciclo')), 'encerrado');
SELECT teste.falha($$DELETE FROM public.diagnosis_validations$$, '');
-- o acompanhamento do plano de ação continua depois do encerramento (resultado do diagnóstico fica congelado)
UPDATE public.diagnosis_action_plans SET progress = 50 WHERE cycle_id = teste.id('ciclo');
SELECT teste.igual((SELECT progress FROM public.diagnosis_action_plans WHERE cycle_id = teste.id('ciclo')), 50::smallint,
                   'plano de ação segue sendo acompanhado');
SELECT teste.falha($$UPDATE public.diagnosis_cycles SET name = 'Outro nome' WHERE id = teste.id('ciclo')$$, 'encerrado');
SELECT teste.falha($$DELETE FROM public.diagnosis_cycles WHERE id = teste.id('ciclo')$$, '');
-- reabertura exige motivo e fica no log
SELECT teste.falha($$SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'in_progress')$$, 'motivo da reabertura');
SELECT public.diagnosis_set_cycle_status(teste.id('ciclo'), 'in_progress', 'Correção de item lançado errado na UTI 1');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_audit_log WHERE cycle_id = teste.id('ciclo') AND action = 'status_note') = 1,
                'reabertura registrada no log');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_audit_log WHERE cycle_id = teste.id('ciclo')) > 100, 'log de auditoria alimentado');
-- log é imutável até para o dono do banco
RESET ROLE;
SELECT teste.falha($$UPDATE public.diagnosis_audit_log SET action = 'x'$$, 'imutável');
SELECT teste.falha($$DELETE FROM public.diagnosis_audit_log$$, 'imutável');
