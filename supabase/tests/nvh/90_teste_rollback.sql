RESET ROLE;
\i nvh_rollback.sql
SELECT teste.igual((SELECT count(*) FROM pg_policies WHERE policyname LIKE 'nvh%'), 0::bigint, 'nenhuma trava sobra');
SELECT teste.ok((SELECT bool_and(pg_get_functiondef(p.oid) = o.d) FROM teste.originais o JOIN pg_proc p ON p.proname = o.proname AND p.pronamespace = 'public'::regnamespace), 'funções de fora voltam iguais');
SELECT teste.igual((SELECT count(*) FROM pg_class WHERE relname LIKE 'nvh\_%') + (SELECT count(*) FROM pg_proc WHERE proname LIKE 'nvh\_%')
  + (SELECT count(*) FROM public.permission_catalog WHERE key LIKE 'nvh.%'), 0::bigint, 'reversão não deixa rastro');
