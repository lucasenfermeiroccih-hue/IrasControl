-- Importação do modelo HGNI: contagens, combinações, idempotência e permissões
\set modelo `cat modelo-hgni.json`
SET ROLE authenticated;

-- sem login / sem ser super admin não importa modelo global
SELECT teste.como(NULL);
SELECT teste.falha($$SELECT public.diagnosis_import_template('{}'::jsonb)$$, 'não autenticado');
SELECT teste.como(teste.id('adminA'));
SELECT teste.falha(format('SELECT public.diagnosis_import_template(%L::jsonb)', :'modelo'), 'modelos globais');

-- payload inválido: nada é gravado, erros listados
SELECT teste.como(teste.id('super'));
SELECT teste.igual((public.diagnosis_import_template('{"format":"x","template":{"code":"Z"}}'::jsonb) ->> 'ok')::boolean,
                   false, 'payload inválido é recusado');
SELECT teste.igual(jsonb_array_length(public.diagnosis_import_template(
  jsonb_set(:'modelo'::jsonb, '{requirements,0,weight}', '1')) -> 'errors'), 1, 'peso incompatível com criticidade é apontado');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_templates), 0::bigint, 'nada gravado com payload inválido');

-- primeira importação
CREATE TEMP TABLE r1 AS SELECT public.diagnosis_import_template(:'modelo'::jsonb) AS r;
SELECT teste.igual((r ->> 'ok')::boolean, true, 'importação HGNI ok') FROM r1;
SELECT teste.igual((r #>> '{totals,domains}')::int, 20, 'domínios') FROM r1;
SELECT teste.igual((r #>> '{totals,sectors}')::int, 50, 'setores') FROM r1;
SELECT teste.igual((r #>> '{totals,requirements}')::int, 145, 'requisitos') FROM r1;
SELECT teste.igual((r #>> '{totals,sector_requirement_pairs}')::int, 3775, 'combinações setor × requisito (= 03_COLETA)') FROM r1;
SELECT teste.igual((r #>> '{requirements,inserted}')::int, 145, '145 requisitos inseridos') FROM r1;
SELECT teste.igual((r ->> 'published')::boolean, true, 'publicado') FROM r1;
RESET ROLE;
INSERT INTO teste.ids SELECT 'modelo', (r ->> 'template_id')::uuid FROM r1;
SET ROLE authenticated;

-- segunda importação idêntica: tudo ignorado
CREATE TEMP TABLE r2 AS SELECT public.diagnosis_import_template(:'modelo'::jsonb) AS r;
SELECT teste.igual((r #>> '{requirements,inserted}')::int + (r #>> '{requirements,updated}')::int, 0, 'reimportação não grava requisitos') FROM r2;
SELECT teste.igual((r #>> '{requirements,ignored}')::int, 145, 'reimportação ignora os 145') FROM r2;
SELECT teste.igual((r #>> '{sectors,ignored}')::int, 50, 'reimportação ignora os 50 setores') FROM r2;
SELECT teste.igual((r ->> 'template_id')::uuid, teste.id('modelo'), 'mesmo modelo') FROM r2;
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_requirements), 145::bigint, 'sem duplicatas');

-- conteúdo diferente na mesma versão publicada: recusado
SELECT teste.falha(format('SELECT public.diagnosis_import_template(%L::jsonb)',
  jsonb_set(:'modelo'::jsonb, '{requirements,0,question}', '"Pergunta alterada"')), 'nova versão');
SELECT teste.igual((SELECT question <> 'Pergunta alterada' FROM public.diagnosis_requirements WHERE code = 'HGNI-001'),
                   true, 'requisito publicado intacto');

-- modelo publicado é imutável por escrita direta (nem super admin, fora da função)
SELECT teste.falha($$UPDATE public.diagnosis_requirements SET question = 'x' WHERE code = 'HGNI-001'$$, '');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_requirements WHERE question = 'x'), 0::bigint, 'sem edição direta');

-- nova versão: cópia em rascunho, editável só pela função
CREATE TEMP TABLE v2 AS SELECT public.diagnosis_copy_template(teste.id('modelo'), NULL) AS id;
SELECT teste.igual((SELECT t.version || '/' || t.status FROM public.diagnosis_templates t, v2 c WHERE t.id = c.id),
                   '2/draft', 'nova versão 2 em rascunho');
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_requirements r JOIN public.diagnosis_templates t ON t.id = r.template_id
                     WHERE t.version = 2), 145::bigint, 'versão 2 com os 145 requisitos');

-- hospital sem o módulo instalado não enxerga o modelo global
SELECT teste.como(teste.id('adminA'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_templates), 0::bigint, 'sem módulo instalado: nenhum modelo visível');
SELECT teste.falha($$SELECT public.diagnosis_install_module(teste.id('hB'))$$, 'administrador do hospital');
SELECT public.diagnosis_install_module(teste.id('hA'));
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_templates WHERE hospital_id IS NULL AND status = 'published') = 1,
                'módulo instalado: modelo global publicado visível');
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_templates WHERE status = 'draft') = 0, 'rascunho global oculto dos hospitais');
RESET ROLE;
SELECT teste.igual((SELECT count(*) FROM public.hospital_tool_installations WHERE tool_id = 'diagnostico-situacional' AND is_active),
                   1::bigint, 'instalação registrada no Marketplace');
SET ROLE authenticated;
-- hospital A copia o modelo global para si (administrador do hospital)
CREATE TEMP TABLE copiaA AS SELECT public.diagnosis_copy_template(teste.id('modelo'), teste.id('hA')) AS id;
SELECT teste.igual((SELECT t.hospital_id FROM public.diagnosis_templates t JOIN copiaA c ON c.id = t.id), teste.id('hA'), 'cópia local do hospital A');
-- hospital B não enxerga o modelo do hospital A
SELECT teste.como(teste.id('adminB'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_templates WHERE hospital_id = teste.id('hA')), 0::bigint,
                   'hospital B não vê modelo do hospital A');
SELECT public.diagnosis_install_module(teste.id('hB'));
SELECT teste.ok((SELECT count(*) FROM public.diagnosis_templates WHERE hospital_id IS NULL AND status = 'published') = 1,
                'modelo global publicado visível ao hospital B depois de instalar');
-- usuário sem vínculo não vê nada
SELECT teste.como(teste.id('estranho'));
SELECT teste.igual((SELECT count(*) FROM public.diagnosis_requirements), 0::bigint, 'sem vínculo: nenhum requisito visível');
RESET ROLE;
