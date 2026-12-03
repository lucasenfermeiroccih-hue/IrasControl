-- O rollback recusa rodar com arquivos no bucket, remove só objetos do
-- módulo e permite reaplicar as migrações do zero.
RESET ROLE;
SELECT teste.ok((SELECT count(*) FROM storage.objects WHERE bucket_id = 'diagnosis-evidence') > 0, 'há arquivo no bucket');
\set ON_ERROR_STOP 0
\i diagnostico_situacional_rollback.sql
\set ON_ERROR_STOP 1
SELECT teste.ok(to_regclass('public.diagnosis_cycles') IS NOT NULL, 'rollback recusado com arquivos no bucket (nada removido)');
DELETE FROM storage.objects WHERE bucket_id = 'diagnosis-evidence';
\i diagnostico_situacional_rollback.sql
SELECT teste.igual((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                     WHERE n.nspname = 'public' AND c.relname LIKE 'diagnosis\_%'), 0::bigint, 'nenhuma tabela/índice do módulo');
SELECT teste.igual((SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'public' AND p.proname LIKE 'diagnosis\_%'), 0::bigint, 'nenhuma função do módulo');
SELECT teste.igual((SELECT count(*) FROM public.permission_catalog WHERE key LIKE 'diagnosis.%'), 0::bigint, 'catálogo limpo');
SELECT teste.igual((SELECT count(*) FROM public.hospitals), 2::bigint, 'hospitais intactos');
SELECT teste.igual((SELECT count(*) FROM public.sectors), 2::bigint, 'setores intactos');
SELECT teste.igual((SELECT count(*) FROM pg_policies WHERE tablename = 'objects' AND policyname LIKE 'diagnosis%'), 0::bigint,
                   'políticas do bucket removidas');
\i 20261203130000_diagnostico_situacional_schema.sql
\i 20261203131000_diagnostico_situacional_funcoes.sql
\i 20261203132000_diagnostico_situacional_storage_catalogo.sql
SELECT teste.igual((SELECT count(*) FROM public.permission_catalog WHERE key LIKE 'diagnosis.%'), 15::bigint,
                   'migrações reaplicadas depois do rollback (15 permissões)');
