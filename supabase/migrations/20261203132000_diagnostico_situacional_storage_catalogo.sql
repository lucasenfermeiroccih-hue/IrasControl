-- =====================================================================
-- Diagnóstico Situacional — 3/3: bucket de evidências, catálogo de
-- permissões e cartão do Marketplace.
-- =====================================================================

-- Bucket privado: {hospital}/{ciclo}/{setor}/{resposta}/{uuid}-{arquivo}
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('diagnosis-evidence', 'diagnosis-evidence', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Quem pode ler/gravar um objeto do bucket: confere hospital, ciclo, setor e
-- resposta do caminho contra o banco (não basta ser do hospital).
CREATE OR REPLACE FUNCTION public.diagnosis_storage_can(p_name text, p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_parts text[] := string_to_array(p_name, '/');
  v_r public.diagnosis_responses;
BEGIN
  IF cardinality(v_parts) <> 5 OR p_name LIKE '%..%' THEN RETURN false; END IF;
  IF v_parts[4] !~ '^[0-9a-f-]{36}$' THEN RETURN false; END IF;
  SELECT * INTO v_r FROM public.diagnosis_responses WHERE id = v_parts[4]::uuid;
  IF v_r.id IS NULL OR v_r.hospital_id::text <> v_parts[1] OR v_r.cycle_id::text <> v_parts[2]
     OR v_r.cycle_sector_id::text <> v_parts[3] THEN
    RETURN false;
  END IF;
  IF p_write THEN
    RETURN public.diagnosis_can(v_r.hospital_id, 'diagnosis.evidence.upload', v_r.cycle_id, v_r.cycle_sector_id)
       AND EXISTS (SELECT 1 FROM public.diagnosis_cycles c WHERE c.id = v_r.cycle_id
                     AND c.status IN ('in_progress', 'technical_review', 'sector_validation'));
  END IF;
  RETURN public.diagnosis_can_view_sector(v_r.hospital_id, v_r.cycle_id, v_r.cycle_sector_id)
     -- evidência bloqueada por privacidade só o revisor abre
     AND (NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = p_name
                        AND e.privacy_status <> 'ok')
          OR public.diagnosis_can(v_r.hospital_id, 'diagnosis.review', v_r.cycle_id, v_r.cycle_sector_id)
          OR EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = p_name
                       AND e.uploaded_by = auth.uid()));
END;
$$;
REVOKE ALL ON FUNCTION public.diagnosis_storage_can(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.diagnosis_storage_can(text, boolean) TO authenticated;

DROP POLICY IF EXISTS "diagnosis_evidence_select" ON storage.objects;
CREATE POLICY "diagnosis_evidence_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'diagnosis-evidence' AND public.diagnosis_storage_can(name, false));

DROP POLICY IF EXISTS "diagnosis_evidence_insert" ON storage.objects;
CREATE POLICY "diagnosis_evidence_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'diagnosis-evidence' AND public.diagnosis_storage_can(name, true));

-- Sem UPDATE: arquivo de evidência não é substituído (envia-se outro).
-- DELETE só de arquivo que ainda não virou evidência registrada (upload abortado).
DROP POLICY IF EXISTS "diagnosis_evidence_delete" ON storage.objects;
CREATE POLICY "diagnosis_evidence_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'diagnosis-evidence' AND public.diagnosis_storage_can(name, true)
       AND NOT EXISTS (SELECT 1 FROM public.diagnosis_evidences e WHERE e.storage_path = name));

-- Catálogo de permissões (integra com o módulo de permissões existente)
INSERT INTO public.permission_catalog (key, label, description, permission_group) VALUES
  ('diagnosis.view',              'Ver o Diagnóstico Situacional',        'Abrir o módulo e ver ciclos do hospital',            'Diagnóstico Situacional'),
  ('diagnosis.install',           'Instalar o módulo',                    'Ativar o módulo no hospital',                        'Diagnóstico Situacional'),
  ('diagnosis.templates.view',    'Ver modelos e checklists',             NULL,                                                 'Diagnóstico Situacional'),
  ('diagnosis.templates.manage',  'Gerenciar modelos e checklists',       'Importar, versionar, publicar e retirar modelos',    'Diagnóstico Situacional'),
  ('diagnosis.cycles.create',     'Criar ciclos',                         NULL,                                                 'Diagnóstico Situacional'),
  ('diagnosis.cycles.manage',     'Gerenciar ciclos',                     'Setores, ambientes, equipe, cronograma e status',    'Diagnóstico Situacional'),
  ('diagnosis.cycles.close',      'Encerrar e reabrir ciclos',            'Encerramento exige validação de todos os setores',   'Diagnóstico Situacional'),
  ('diagnosis.collect',           'Coletar em campo',                     'Responder itens nos setores atribuídos',             'Diagnóstico Situacional'),
  ('diagnosis.evidence.upload',   'Anexar evidências',                    NULL,                                                 'Diagnóstico Situacional'),
  ('diagnosis.review',            'Revisão técnica',                      'Aprovar, devolver e reclassificar respostas',        'Diagnóstico Situacional'),
  ('diagnosis.sector.validate',   'Validar setor (gestor)',               'Validação factual do gestor do setor',               'Diagnóstico Situacional'),
  ('diagnosis.risks.manage',      'Gerenciar riscos',                     NULL,                                                 'Diagnóstico Situacional'),
  ('diagnosis.actions.manage',    'Gerenciar planos de ação',             'Planos 5W2H, andamento e eficácia',                  'Diagnóstico Situacional'),
  ('diagnosis.reports.view',      'Ver painel e relatórios',              NULL,                                                 'Diagnóstico Situacional'),
  ('diagnosis.reports.export',    'Exportar relatórios',                  'PDF e Excel',                                        'Diagnóstico Situacional')
ON CONFLICT (key) DO UPDATE SET label = excluded.label, description = excluded.description,
  permission_group = excluded.permission_group;

-- Cartão do Marketplace
INSERT INTO public.marketplace_tools (id, name, description, category, icon_name, route, version, author, price,
  is_free, features, downloads, rating)
VALUES (
  'diagnostico-situacional',
  'Diagnóstico Situacional Hospitalar',
  'Ciclos versionados de diagnóstico situacional por setor e ambiente: coleta em campo no celular (também offline), evidências, revisão técnica, validação do gestor, matriz de risco P0–P3, planos 5W2H e painel com cobertura, conformidade, evidência, risco e maturidade.',
  'Gestão',
  'ClipboardCheck',
  '/diagnostico-situacional',
  '1.0.0',
  'IRASControl',
  'Gratuito',
  true,
  '["Modelos versionados e congelados por ciclo","Aplicabilidade por setor, ambiente, turno e serviço","Coleta offline no celular com sincronização segura","Evidências com hash e alerta de privacidade","Revisão técnica e validação do gestor","Matriz de risco P0–P3 com alerta imediato","Planos de ação 5W2H com verificação de eficácia","Relatórios PDF e Excel"]'::jsonb,
  0,
  5.0)
ON CONFLICT (id) DO UPDATE SET name = excluded.name, description = excluded.description, category = excluded.category,
  icon_name = excluded.icon_name, route = excluded.route, version = excluded.version, features = excluded.features;
