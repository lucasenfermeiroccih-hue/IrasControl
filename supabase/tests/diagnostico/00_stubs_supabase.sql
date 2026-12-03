-- Stubs mínimos do Supabase para testar as migrações do Diagnóstico
-- Situacional num PostgreSQL local (NÃO aplicar em produção).
-- auth.uid() lê a configuração "request.jwt.claim.sub", como no Supabase.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
  CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean DEFAULT false,
  file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
  name text, owner uuid, metadata jsonb, UNIQUE (bucket_id, name));
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
  $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT, INSERT, DELETE ON storage.objects TO authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

CREATE TYPE public.app_role AS ENUM ('super_admin', 'hospital_admin', 'nurse_ccih', 'doctor', 'lab_tech', 'viewer',
  'doctor_scih', 'nurse_tech_scih', 'biologist', 'administrative');
CREATE TABLE public.hospitals (id uuid PRIMARY KEY, name text);
CREATE TABLE public.hospital_users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id uuid REFERENCES public.hospitals(id),
  user_id uuid REFERENCES auth.users(id), is_active boolean NOT NULL DEFAULT true, is_primary_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now());
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY, full_name text, email text);
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role public.app_role);
CREATE TABLE public.sectors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id uuid REFERENCES public.hospitals(id),
  name text, type text, is_active boolean DEFAULT true);
CREATE TABLE public.permission_catalog (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text UNIQUE NOT NULL, label text NOT NULL,
  description text, permission_group text NOT NULL, is_active boolean NOT NULL DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE public.hospital_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id uuid, name text);
CREATE TABLE public.role_permissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), role_id uuid, permission_key text);
CREATE TABLE public.user_hospital_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, hospital_id uuid, role_id uuid,
  is_admin boolean NOT NULL DEFAULT false, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.user_direct_permissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, hospital_id uuid,
  permission_key text REFERENCES public.permission_catalog(key), granted boolean NOT NULL DEFAULT true);
CREATE TABLE public.marketplace_tools (id text PRIMARY KEY, name text NOT NULL, description text, category text, icon_name text,
  route text NOT NULL, version text, author text, price text, is_free boolean, features jsonb, downloads int, rating numeric,
  recommended_for text[], created_at timestamptz DEFAULT now());
CREATE TABLE public.hospital_tool_installations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id uuid NOT NULL,
  tool_id text NOT NULL, installed_by uuid, is_active boolean DEFAULT true, installed_at timestamptz DEFAULT now());

-- Cópias fiéis das funções reais (supabase/migrations/20260701000003_modulo_permissoes_usuarios.sql e anteriores)
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE FUNCTION public.get_user_hospital_ids(_user_id uuid) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public AS $$ SELECT hospital_id FROM public.hospital_users WHERE user_id = _user_id $$;
CREATE FUNCTION public.is_hospital_admin(p_hospital_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_hospital_roles uhr WHERE uhr.user_id = auth.uid() AND uhr.hospital_id = p_hospital_id
                   AND uhr.is_admin AND uhr.is_active)
      OR EXISTS (SELECT 1 FROM public.hospital_users hu WHERE hu.user_id = auth.uid() AND hu.hospital_id = p_hospital_id
                   AND hu.is_primary_admin AND hu.is_active) $$;
CREATE FUNCTION public.user_has_permission(target_user_id uuid, target_hospital_id uuid, target_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_is_admin boolean; v_direct boolean; v_role boolean;
BEGIN
  SELECT true INTO v_is_admin FROM public.user_hospital_roles uhr WHERE uhr.user_id = target_user_id
     AND uhr.hospital_id = target_hospital_id AND uhr.is_admin AND uhr.is_active LIMIT 1;
  IF v_is_admin THEN RETURN true; END IF;
  SELECT udp.granted INTO v_direct FROM public.user_direct_permissions udp WHERE udp.user_id = target_user_id
     AND udp.hospital_id = target_hospital_id AND udp.permission_key = target_permission LIMIT 1;
  IF v_direct IS NOT NULL THEN RETURN v_direct; END IF;
  SELECT true INTO v_role FROM public.user_hospital_roles uhr JOIN public.role_permissions rp ON rp.role_id = uhr.role_id
   WHERE uhr.user_id = target_user_id AND uhr.hospital_id = target_hospital_id AND uhr.is_active
     AND rp.permission_key = target_permission LIMIT 1;
  RETURN coalesce(v_role, false);
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- ---------------------------------------------------------------------
-- Utilitários de teste
-- ---------------------------------------------------------------------
CREATE SCHEMA teste;
GRANT USAGE ON SCHEMA teste TO authenticated, anon;
-- Executa o SQL e exige erro contendo o trecho
CREATE FUNCTION teste.falha(p_sql text, p_trecho text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF position(lower(p_trecho) IN lower(SQLERRM)) = 0 THEN
      RAISE EXCEPTION 'FALHOU: erro inesperado em [%]: % (esperava "%")', p_sql, SQLERRM, p_trecho;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FALHOU: esperava erro "%" em [%]', p_trecho, p_sql;
END $$;
CREATE FUNCTION teste.ok(p boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_msg; END IF;
  RAISE NOTICE 'ok: %', p_msg;
END $$;
CREATE FUNCTION teste.igual(p_obtido anyelement, p_esperado anyelement, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_obtido IS DISTINCT FROM p_esperado THEN
    RAISE EXCEPTION 'FALHOU: % (obtido %, esperado %)', p_msg, p_obtido, p_esperado;
  END IF;
  RAISE NOTICE 'ok: % = %', p_msg, p_obtido;
END $$;
-- Troca o usuário corrente (como o JWT do Supabase)
CREATE FUNCTION teste.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA teste TO authenticated, anon;
-- guarda ids entre os arquivos de teste
CREATE TABLE teste.ids (nome text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT ON teste.ids TO authenticated, anon;
CREATE FUNCTION teste.id(p text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM teste.ids WHERE nome = p $$;
GRANT EXECUTE ON FUNCTION teste.id(text) TO authenticated, anon;

-- Usuários e hospitais de teste
INSERT INTO public.hospitals VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'Hospital A'),
                                    ('bbbbbbbb-0000-0000-0000-000000000002', 'Hospital B');
INSERT INTO teste.ids VALUES
  ('hA', 'aaaaaaaa-0000-0000-0000-000000000001'), ('hB', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('super', '00000000-0000-0000-0000-0000000000f0'),
  ('adminA', '00000000-0000-0000-0000-0000000000a1'), ('avalUTI', '00000000-0000-0000-0000-0000000000a2'),
  ('avalEMERG', '00000000-0000-0000-0000-0000000000a3'), ('revisor', '00000000-0000-0000-0000-0000000000a4'),
  ('gestorUTI', '00000000-0000-0000-0000-0000000000a5'), ('membroA', '00000000-0000-0000-0000-0000000000a6'),
  ('coordA', '00000000-0000-0000-0000-0000000000a7'),
  ('adminB', '00000000-0000-0000-0000-0000000000b1'), ('estranho', '00000000-0000-0000-0000-0000000000c1');
INSERT INTO auth.users (id) SELECT id FROM teste.ids WHERE nome NOT IN ('hA', 'hB');
INSERT INTO public.user_roles (user_id, role) VALUES (teste.id('super'), 'super_admin');
INSERT INTO public.hospital_users (hospital_id, user_id, is_primary_admin)
SELECT teste.id('hA'), teste.id(n), n = 'adminA' FROM unnest(ARRAY['adminA', 'avalUTI', 'avalEMERG', 'revisor', 'gestorUTI', 'membroA', 'coordA']) n;
INSERT INTO public.hospital_users (hospital_id, user_id, is_primary_admin) VALUES (teste.id('hB'), teste.id('adminB'), true);
INSERT INTO public.sectors (id, hospital_id, name) VALUES ('5e000000-0000-0000-0000-0000000000a1', teste.id('hA'), 'UTI 1'),
  ('5e000000-0000-0000-0000-0000000000b1', teste.id('hB'), 'UTI B');
INSERT INTO public.profiles (user_id, full_name, email) SELECT id, 'Pessoa ' || nome, nome || '@teste.local' FROM teste.ids WHERE nome NOT IN ('hA', 'hB');
