\i nvh_rollback.sql
SELECT teste.igual((SELECT count(*) FROM pg_class WHERE relname LIKE 'nvh\_%') + (SELECT count(*) FROM pg_proc WHERE proname LIKE 'nvh\_%')
  + (SELECT count(*) FROM public.permission_catalog WHERE key LIKE 'nvh.%'), 0::bigint, 'reversão não deixa rastro');
