-- Ajuste de setores e salas com o ciclo aberto, itens por sala, fotos
-- (setor, sala, antes/depois) e análise de IA consultiva.
SET ROLE authenticated;
SELECT teste.como(teste.id('adminA'));

CREATE TEMP TABLE c2 AS SELECT public.diagnosis_create_cycle(jsonb_build_object(
  'hospital_id', teste.id('hA'), 'template_id', teste.id('modelo'), 'code', 'DS-SALAS', 'name', 'Ciclo com salas',
  'sectors', jsonb_build_array(jsonb_build_object('code', 'UTI1', 'name', 'UTI 1', 'macrogroup', 'Assistencial')),
  'members', jsonb_build_array(
    jsonb_build_object('user_id', teste.id('avalUTI'), 'role', 'evaluator', 'sector_code', 'UTI1'),
    jsonb_build_object('user_id', teste.id('revisor'), 'role', 'reviewer')))) AS id;
RESET ROLE;
INSERT INTO teste.ids SELECT 'c2', id FROM c2;
INSERT INTO teste.ids SELECT 'c2_UTI1', id FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('c2') AND code = 'UTI1';
SET ROLE authenticated;

-- ===== Setores em rascunho =====
SELECT teste.igual((public.diagnosis_add_cycle_sectors(teste.id('c2'), jsonb_build_array(jsonb_build_object(
  'code', 'EMERG', 'name', 'Emergência', 'macrogroup', 'Assistencial',
  'environments', jsonb_build_array(jsonb_build_object('name', 'Box 1', 'environment_type', 'leito',
                                                       'domain_codes', '["D07","d11","xx"]'::jsonb))))) ->> 'added')::int,
  1, 'setor incluído no rascunho');
SELECT teste.igual((SELECT domain_codes FROM public.diagnosis_cycle_environments WHERE name = 'Box 1'), ARRAY['D07', 'D11'],
  'domínios da sala limpos e em maiúsculas');
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"EMERG","name":"De novo"}]')$$, teste.id('c2')),
  'já está neste ciclo');
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[]')$$, teste.id('c2')), 'ao menos um setor');
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"X","name":"Alheio","sector_id":"5e000000-0000-0000-0000-0000000000b1"}]')$$,
  teste.id('c2')), 'não pertence');
-- avaliador não ajusta setores; outro hospital também não
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"PED","name":"Pediatria"}]')$$, teste.id('c2')), 'sem permissão');
SELECT teste.como(teste.id('adminB'));
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"PED","name":"Pediatria"}]')$$, teste.id('c2')), 'sem permissão');
SELECT teste.como(teste.id('adminA'));
RESET ROLE;
INSERT INTO teste.ids SELECT 'c2_EMERG', id FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('c2') AND code = 'EMERG';
INSERT INTO teste.ids SELECT 'box1', id FROM public.diagnosis_cycle_environments WHERE name = 'Box 1';
SET ROLE authenticated;

-- ===== Abrir a coleta: itens do setor + itens da sala pelos domínios =====
SELECT public.diagnosis_set_cycle_status(teste.id('c2'), 'planned');
SELECT public.diagnosis_set_cycle_status(teste.id('c2'), 'in_progress');
SELECT teste.igual(
  (SELECT count(*) FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('box1')),
  (SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
    WHERE r.cycle_sector_id = teste.id('c2_EMERG') AND r.cycle_environment_id IS NULL AND q.domain_code IN ('D07', 'D11')),
  'a sala recebe os itens do setor dos domínios escolhidos');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('box1')) > 0, 'sala com itens');

-- ===== Coleta aberta: incluir setor gera os itens dele =====
CREATE TEMP TABLE add_limp AS SELECT public.diagnosis_add_cycle_sectors(teste.id('c2'),
  '[{"code":"LIMP","name":"Higiene e Limpeza","macrogroup":"Apoio"}]') AS r;
SELECT teste.ok((SELECT (r #>> '{items,inserted}')::int FROM add_limp) > 0, 'setor incluído com a coleta aberta ganha itens');
RESET ROLE;
INSERT INTO teste.ids SELECT 'c2_LIMP', id FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('c2') AND code = 'LIMP';
SET ROLE authenticated;

-- setor próprio sem referência não casa com as regras do modelo; com referência, herda os requisitos
SELECT public.diagnosis_add_cycle_sectors(teste.id('c2'), '[{"code":"SEM_REF","name":"Setor sem referência"}]');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_sectors s ON s.id = r.cycle_sector_id
  WHERE s.cycle_id = teste.id('c2') AND s.code = 'SEM_REF'), 0::bigint, 'setor próprio sem referência fica sem itens do HGNI');
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"HEMODIAL","name":"Hemodiálise","reference_code":"NAO_EXISTE"}]')$$,
  teste.id('c2')), 'não existe no modelo');
SELECT public.diagnosis_add_cycle_sectors(teste.id('c2'), '[{"code":"HEMODIAL","name":"Hemodiálise","reference_code":"UTI1"}]');
SELECT teste.igual(
  (SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_sectors s ON s.id = r.cycle_sector_id
    WHERE s.cycle_id = teste.id('c2') AND s.code = 'HEMODIAL'),
  (SELECT count(*) FROM public.diagnosis_responses WHERE cycle_sector_id = teste.id('c2_UTI1') AND cycle_environment_id IS NULL),
  'setor próprio com referência UTI 1 recebe os mesmos itens da UTI 1');
SELECT public.diagnosis_update_cycle_sector((SELECT id FROM public.diagnosis_cycle_sectors WHERE cycle_id = teste.id('c2') AND code = 'SEM_REF'),
  '{"reference_code":"LIMP"}');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_sectors s ON s.id = r.cycle_sector_id
  WHERE s.cycle_id = teste.id('c2') AND s.code = 'SEM_REF') > 0, 'definir a referência depois gera os itens');

-- ===== Salas com a coleta aberta =====
CREATE TEMP TABLE sala AS SELECT public.diagnosis_save_environment(jsonb_build_object('cycle_sector_id', teste.id('c2_UTI1'),
  'name', 'Leito 01', 'environment_type', 'leito', 'domain_codes', '["D03"]'::jsonb)) AS r;
RESET ROLE;
INSERT INTO teste.ids SELECT 'leito1', (r #>> '{environment,id}')::uuid FROM sala;
SET ROLE authenticated;
SELECT teste.igual(
  (SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
    WHERE r.cycle_environment_id = teste.id('leito1') AND q.domain_code <> 'D03'), 0::bigint, 'sala só com o domínio D03');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('leito1')) > 0, 'sala nova ganha itens');
SELECT teste.falha(format($$SELECT public.diagnosis_save_environment(jsonb_build_object('cycle_sector_id', '%s', 'name', 'leito 01'))$$,
  teste.id('c2_UTI1')), 'já existe a sala');
SELECT teste.falha(format($$SELECT public.diagnosis_save_environment(jsonb_build_object('cycle_sector_id', '%s', 'name', ''))$$,
  teste.id('c2_UTI1')), 'nome da sala');
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha(format($$SELECT public.diagnosis_save_environment(jsonb_build_object('cycle_sector_id', '%s', 'name', 'Leito 02'))$$,
  teste.id('c2_UTI1')), 'sem permissão');
SELECT teste.como(teste.id('adminA'));
-- troca de domínio: sai o que não foi respondido, entra o novo
SELECT public.diagnosis_save_environment(jsonb_build_object('id', teste.id('leito1'), 'name', 'Leito 01',
  'environment_type', 'leito', 'domain_codes', '["D11"]'::jsonb));
SELECT teste.igual(
  (SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
    WHERE r.cycle_environment_id = teste.id('leito1') AND q.domain_code = 'D03'), 0::bigint, 'itens do domínio retirado saem');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses r JOIN public.diagnosis_cycle_requirements q ON q.id = r.cycle_requirement_id
    WHERE r.cycle_environment_id = teste.id('leito1') AND q.domain_code = 'D11') > 0, 'itens do domínio novo entram');

-- item respondido segura a sala e o setor
RESET ROLE;
SELECT set_config('diagnosis.rpc', 'on', false);
UPDATE public.diagnosis_responses SET status = 'C', answered_at = now()
 WHERE id = (SELECT id FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('leito1') LIMIT 1);
SELECT set_config('diagnosis.rpc', '', false);
SET ROLE authenticated;
SELECT teste.falha(format($$SELECT public.diagnosis_remove_environment('%s')$$, teste.id('leito1')), 'já tem respostas');
SELECT teste.falha(format($$SELECT public.diagnosis_remove_cycle_sector('%s')$$, teste.id('c2_UTI1')), 'não pode ser removido');
-- domínio retirado não apaga item respondido
SELECT public.diagnosis_save_environment(jsonb_build_object('id', teste.id('leito1'), 'name', 'Leito 01', 'domain_codes', '[]'::jsonb));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('leito1')), 1::bigint,
  'item respondido fica, os não respondidos saem');
-- sala sem resposta sai
SELECT public.diagnosis_remove_environment(teste.id('box1'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_responses WHERE cycle_environment_id = teste.id('box1')), 0::bigint,
  'sala removida leva os itens');

-- ===== Editar setor =====
SELECT public.diagnosis_update_cycle_sector(teste.id('c2_EMERG'), '{"name":"Emergência/Trauma","is_pilot":true,"scheduled_on":"2026-12-10"}');
SELECT teste.igual((SELECT name FROM public.diagnosis_cycle_sectors WHERE id = teste.id('c2_EMERG')), 'Emergência/Trauma', 'nome alterado');
CREATE TEMP TABLE antes_limp AS SELECT count(*) AS n FROM public.diagnosis_responses WHERE cycle_sector_id = teste.id('c2_LIMP');
SELECT public.diagnosis_update_cycle_sector(teste.id('c2_LIMP'), '{"macrogroup":"Assistencial","code":"ASSIST_X"}');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_responses WHERE cycle_sector_id = teste.id('c2_LIMP')) <> (SELECT n FROM antes_limp),
  'reclassificar o setor refaz os itens não respondidos');
SELECT teste.falha(format($$SELECT public.diagnosis_update_cycle_sector('%s', '{"code":"UTI1"}')$$, teste.id('c2_LIMP')), 'já existe um setor');
-- remover setor sem nada registrado
SELECT public.diagnosis_remove_cycle_sector(teste.id('c2_LIMP'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_cycle_sectors WHERE id = teste.id('c2_LIMP')), 0::bigint, 'setor removido');

-- setor enviado para revisão não muda de estrutura (só nome/data/piloto)
RESET ROLE;
UPDATE public.diagnosis_cycle_sectors SET status = 'review_pending' WHERE id = teste.id('c2_EMERG');
SET ROLE authenticated;
SELECT teste.falha(format($$SELECT public.diagnosis_save_environment(jsonb_build_object('cycle_sector_id', '%s', 'name', 'Box 2'))$$,
  teste.id('c2_EMERG')), 'enviado para revisão');
SELECT teste.falha(format($$SELECT public.diagnosis_update_cycle_sector('%s', '{"macrogroup":"Apoio"}')$$, teste.id('c2_EMERG')), 'enviado para revisão');
SELECT public.diagnosis_update_cycle_sector(teste.id('c2_EMERG'), '{"name":"Emergência adulto"}');
RESET ROLE;
UPDATE public.diagnosis_cycle_sectors SET status = 'collecting' WHERE id = teste.id('c2_EMERG');
SET ROLE authenticated;

-- ===== Fotos do setor =====
SELECT teste.como(teste.id('avalUTI'));
INSERT INTO storage.objects (bucket_id, name)
VALUES ('diagnosis-evidence', format('%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')));
-- avaliador da UTI não envia para a Emergência nem para outro hospital
SELECT teste.falha(format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('diagnosis-evidence', '%s/%s/%s/fotos/x.jpg')$$,
  teste.id('hA'), teste.id('c2'), teste.id('c2_EMERG')), 'row-level security');
SELECT teste.falha(format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('diagnosis-evidence', '%s/%s/%s/fotos/x.jpg')$$,
  teste.id('hB'), teste.id('c2'), teste.id('c2_UTI1')), 'row-level security');
SELECT teste.falha(format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('diagnosis-evidence', '%s/%s/%s/outra/x.jpg')$$,
  teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'row-level security');
-- registro
SELECT teste.falha(format($$SELECT public.diagnosis_register_photo(jsonb_build_object('cycle_sector_id', '%s',
  'storage_path', '%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', 'file_name', 'setor.pdf', 'mime_type', 'application/pdf',
  'size_bytes', 1000, 'sha256', repeat('b', 64)))$$, teste.id('c2_UTI1'), teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'envie uma foto');
SELECT teste.falha(format($$SELECT public.diagnosis_register_photo(jsonb_build_object('cycle_sector_id', '%s',
  'storage_path', '%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', 'file_name', 'setor.jpg', 'mime_type', 'image/jpeg',
  'size_bytes', 1000, 'sha256', repeat('b', 64)))$$, teste.id('c2_EMERG'), teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'sem permissão');
SELECT teste.falha(format($$SELECT public.diagnosis_register_photo(jsonb_build_object('cycle_sector_id', '%s',
  'cycle_environment_id', '%s',
  'storage_path', '%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', 'file_name', 'setor.jpg', 'mime_type', 'image/jpeg',
  'size_bytes', 1000, 'sha256', repeat('b', 64)))$$, teste.id('c2_UTI1'), teste.id('box1'), teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')),
  'sala de outro setor');
CREATE TEMP TABLE foto AS SELECT public.diagnosis_register_photo(jsonb_build_object('cycle_sector_id', teste.id('c2_UTI1'),
  'cycle_environment_id', teste.id('leito1'), 'caption', 'Vista geral do leito',
  'storage_path', format('%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')),
  'file_name', 'setor.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 90000, 'sha256', repeat('b', 64))) AS r;
RESET ROLE;
INSERT INTO teste.ids SELECT 'foto1', (r #>> '{photo,id}')::uuid FROM foto;
SET ROLE authenticated;
SELECT teste.igual((public.diagnosis_register_photo(jsonb_build_object('cycle_sector_id', teste.id('c2_UTI1'),
  'storage_path', format('%s/%s/%s/fotos/0a0a0a0a-0000-0000-0000-000000000001-setor.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')),
  'file_name', 'setor.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 90000, 'sha256', repeat('b', 64))) ->> 'duplicate')::boolean,
  true, 'mesma foto no setor não duplica');
SELECT teste.falha(format($$INSERT INTO public.diagnosis_photos (hospital_id, cycle_id, cycle_sector_id, phase, storage_path, mime_type, size_bytes, sha256)
  VALUES ('%s', '%s', '%s', 'setor', 'x', 'image/jpeg', 1, repeat('c', 64))$$, teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'permission denied');
SELECT public.diagnosis_update_photo(teste.id('foto1'), 'caption', '{"caption":"Leito 01 após limpeza"}');
SELECT teste.igual((SELECT caption FROM public.diagnosis_photos WHERE id = teste.id('foto1')), 'Leito 01 após limpeza', 'autor muda a legenda');
-- leitura
SELECT teste.como(teste.id('membroA'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_photos), 1::bigint, 'membro do hospital vê a foto (leitura padrão)');
SELECT teste.igual((SELECT count(*) FROM storage.objects WHERE name LIKE '%/fotos/%'), 1::bigint, 'membro abre o arquivo da foto');
SELECT teste.falha(format($$SELECT public.diagnosis_update_photo('%s', 'remove')$$, teste.id('foto1')), 'sem permissão');
SELECT teste.como(teste.id('adminB'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_photos), 0::bigint, 'hospital B não vê fotos do A');
SELECT teste.igual((SELECT count(*) FROM storage.objects WHERE name LIKE '%/fotos/%'), 0::bigint, 'hospital B não abre arquivos de foto do A');
-- arquivo registrado não é apagado do bucket
SELECT teste.como(teste.id('avalUTI'));
DELETE FROM storage.objects WHERE name LIKE '%/fotos/%';
RESET ROLE;
SELECT teste.igual((SELECT count(*) FROM storage.objects WHERE name LIKE '%/fotos/%'), 1::bigint, 'foto registrada fica no bucket');
SET ROLE authenticated;

-- ===== Antes e depois de uma ação =====
SELECT teste.como(teste.id('adminA'));
INSERT INTO public.diagnosis_action_plans (hospital_id, cycle_id, cycle_sector_id, what, who_name, due_date, status, priority)
VALUES (teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1'), 'Trocar o revestimento do piso do leito 01', 'Manutenção', current_date + 15,
        'in_progress', 'P1');
RESET ROLE;
INSERT INTO teste.ids SELECT 'acao1', id FROM public.diagnosis_action_plans WHERE cycle_id = teste.id('c2');
SET ROLE authenticated;
INSERT INTO storage.objects (bucket_id, name)
VALUES ('diagnosis-evidence', format('%s/%s/%s/fotos/0b0b0b0b-0000-0000-0000-000000000001-antes.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1'))),
       ('diagnosis-evidence', format('%s/%s/%s/fotos/0b0b0b0b-0000-0000-0000-000000000002-depois.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')));
SELECT public.diagnosis_register_photo(jsonb_build_object('phase', 'antes', 'action_id', teste.id('acao1'),
  'storage_path', format('%s/%s/%s/fotos/0b0b0b0b-0000-0000-0000-000000000001-antes.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')),
  'file_name', 'antes.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 80000, 'sha256', repeat('d', 64), 'caption', 'Piso com fissuras'));
SELECT public.diagnosis_register_photo(jsonb_build_object('phase', 'depois', 'action_id', teste.id('acao1'),
  'storage_path', format('%s/%s/%s/fotos/0b0b0b0b-0000-0000-0000-000000000002-depois.jpg', teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')),
  'file_name', 'depois.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 80000, 'sha256', repeat('e', 64), 'caption', 'Piso novo'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_photos WHERE action_id = teste.id('acao1')), 2::bigint, 'fotos de antes e depois da ação');
SELECT teste.falha(format($$SELECT public.diagnosis_register_photo(jsonb_build_object('phase', 'antes',
  'storage_path', '%s/%s/%s/fotos/z.jpg', 'file_name', 'z.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 1, 'sha256', repeat('f', 64)))$$,
  teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'sem permissão');
SELECT teste.como(teste.id('avalUTI'));
SELECT teste.falha(format($$SELECT public.diagnosis_register_photo(jsonb_build_object('phase', 'depois', 'action_id', '%s',
  'storage_path', '%s/%s/%s/fotos/0b0b0b0b-0000-0000-0000-000000000002-depois.jpg', 'file_name', 'depois.jpg', 'mime_type', 'image/jpeg',
  'size_bytes', 1, 'sha256', repeat('9', 64)))$$, teste.id('acao1'), teste.id('hA'), teste.id('c2'), teste.id('c2_UTI1')), 'sem permissão');
SELECT teste.como(teste.id('adminA'));

-- ===== Análise de IA =====
CREATE TEMP TABLE ia AS SELECT public.diagnosis_save_ai_analysis(teste.id('c2_UTI1'), 'gpt-teste',
  '{"resumo":"Setor parcialmente adequado","acoes_5w2h":[]}'::jsonb) AS id;
SELECT teste.igual((SELECT answered_items FROM public.diagnosis_ai_analyses WHERE id = (SELECT id FROM ia)), 1, 'análise guarda a cobertura');
SELECT teste.falha(format($$UPDATE public.diagnosis_ai_analyses SET model = 'x' WHERE id = '%s'$$, (SELECT id FROM ia)), 'permission denied');
SELECT teste.falha(format($$SELECT public.diagnosis_save_ai_analysis('%s', 'x', '"texto"')$$, teste.id('c2_UTI1')), 'resultado inválido');
SELECT teste.como(teste.id('adminB'));
SELECT teste.falha(format($$SELECT public.diagnosis_save_ai_analysis('%s', 'x', '{}')$$, teste.id('c2_UTI1')), 'sem permissão');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_ai_analyses), 0::bigint, 'hospital B não vê análises do A');
SELECT teste.como(teste.id('adminA'));
RESET ROLE;
SELECT teste.falha($$UPDATE public.diagnosis_ai_analyses SET model = 'x'$$, 'imutável');

-- ===== Setor com foto não sai; ciclo em revisão não ajusta =====
SET ROLE authenticated;
SELECT teste.falha(format($$SELECT public.diagnosis_remove_cycle_sector('%s')$$, teste.id('c2_UTI1')), 'não pode ser removido');
SELECT public.diagnosis_set_cycle_status(teste.id('c2'), 'technical_review');
SELECT teste.falha(format($$SELECT public.diagnosis_add_cycle_sectors('%s', '[{"code":"PED","name":"Pediatria"}]')$$, teste.id('c2')),
  'rascunho, planejado ou em coleta');
-- fotos do setor seguem com a coleta em revisão
SELECT public.diagnosis_update_photo(teste.id('foto1'), 'caption', '{"caption":"Leito 01"}');
RESET ROLE;
