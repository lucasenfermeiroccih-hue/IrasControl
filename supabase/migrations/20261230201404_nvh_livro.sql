-- =====================================================================
-- NVH: livro de agravos e de trauma (as planilhas do núcleo no sistema),
-- importação sem duplicar, semana pela data da notificação e soro antirrábico.
-- Reversão: supabase/rollback/nvh_rollback.sql
-- =====================================================================

-- Uma linha por notificação (agravos) ou por atendimento (trauma)
CREATE TABLE public.nvh_book (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  livro text NOT NULL DEFAULT 'agravos' CHECK (livro IN ('agravos','trauma')),
  data date, epi_year int NOT NULL, epi_week int NOT NULL CHECK (epi_week BETWEEN 1 AND 53),
  paciente text NOT NULL CHECK (length(btrim(paciente)) >= 2), prontuario text, nascimento date, idade text, sexo text CHECK (sexo IN ('M','F','I')),
  bairro text, municipio text, telefone text, agravo text NOT NULL CHECK (length(btrim(agravo)) >= 2), setor text,
  sintomas date, internacao date, evolucao text, destino text, saida date, observacao text,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(dados) = 'object'),
  notification_id uuid UNIQUE, excluido boolean NOT NULL DEFAULT false, excluido_motivo text,
  lote uuid, chave text, conteudo text,
  created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), editado_em timestamptz,
  FOREIGN KEY (notification_id, hospital_id) REFERENCES public.nvh_notifications (id, hospital_id) ON DELETE CASCADE,
  CHECK (NOT excluido OR notification_id IS NOT NULL OR length(btrim(coalesce(excluido_motivo, ''))) >= 5));
CREATE UNIQUE INDEX nvh_book_chave ON public.nvh_book (hospital_id, livro, chave);
CREATE INDEX nvh_book_semana ON public.nvh_book (hospital_id, livro, epi_year, epi_week);
CREATE INDEX nvh_book_data ON public.nvh_book (hospital_id, livro, data DESC, id);
CREATE INDEX nvh_book_sem_chave ON public.nvh_book (hospital_id, livro, data) WHERE chave IS NULL;
CREATE INDEX nvh_book_lote ON public.nvh_book (lote);

ALTER TABLE public.nvh_rabies ADD COLUMN local_lesao text, ADD COLUMN peso numeric CHECK (peso > 0 AND peso < 500),
  ADD COLUMN soro_ml numeric CHECK (soro_ml > 0 AND soro_ml < 200);

-- A linha digitada: semana pela data; o que o navegador não escolhe
CREATE FUNCTION public.nvh_tg_book() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  IF coalesce(current_setting('nvh.interno', true), '') = '1' THEN RETURN NEW; END IF;
  IF NEW.data IS NULL AND (TG_OP = 'INSERT' OR OLD.data IS NOT NULL) THEN RAISE EXCEPTION 'Informe a data'; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid(); NEW.created_at := now(); NEW.editado_em := NULL;
    NEW.notification_id := NULL; NEW.lote := NULL; NEW.chave := NULL; NEW.conteudo := NULL; NEW.excluido := false; NEW.excluido_motivo := NULL;
  ELSE
    IF OLD.notification_id IS NOT NULL THEN
      -- linha que veio da ficha: identificação e agravo se corrigem na ficha
      NEW.data := OLD.data; NEW.paciente := OLD.paciente; NEW.agravo := OLD.agravo; NEW.excluido := OLD.excluido;
    END IF;
    NEW.hospital_id := OLD.hospital_id; NEW.livro := OLD.livro; NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at;
    NEW.notification_id := OLD.notification_id; NEW.lote := OLD.lote; NEW.chave := OLD.chave; NEW.conteudo := OLD.conteudo;
    NEW.epi_year := OLD.epi_year; NEW.epi_week := OLD.epi_week; NEW.editado_em := now();
  END IF;
  IF TG_OP = 'INSERT' OR NEW.data IS DISTINCT FROM OLD.data THEN
    SELECT e.epi_year, e.epi_week INTO NEW.epi_year, NEW.epi_week FROM public.nvh_epi_week(NEW.data) e;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER b_regra BEFORE INSERT OR UPDATE ON public.nvh_book FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_book();
-- linha importada não gera um registro cada: a importação deixa um resumo
CREATE TRIGGER z_audit_i AFTER INSERT ON public.nvh_book FOR EACH ROW WHEN (NEW.lote IS NULL AND NEW.notification_id IS NULL) EXECUTE FUNCTION public.nvh_tg_audit();
CREATE TRIGGER z_audit_u AFTER UPDATE ON public.nvh_book FOR EACH ROW WHEN (NEW.editado_em IS DISTINCT FROM OLD.editado_em) EXECUTE FUNCTION public.nvh_tg_audit();

-- Nome do agravo como o núcleo escreve na planilha
CREATE FUNCTION public.nvh_book_agravo(p_id text, p_nome text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_id
    WHEN 'acidente-por-animais-peconhentos' THEN 'ACIDENTES POR ANIMAIS PEÇONHENTOS' WHEN 'aids-adulto' THEN 'AIDS'
    WHEN 'aids-crianca' THEN 'AIDS (PACIENTES MENORES DE 13 ANOS)' WHEN 'gestante-hiv' THEN 'AIDS GESTANTE'
    WHEN 'atendimento-antirrabico' THEN 'ATENDIMENTO ANTI-RÁBICO HUMANO'
    WHEN 'dengue' THEN 'DENGUE/ CHIKUNGUNYA/ ZIKA' WHEN 'chikungunya' THEN 'DENGUE/ CHIKUNGUNYA/ ZIKA' WHEN 'zika' THEN 'DENGUE/ CHIKUNGUNYA/ ZIKA'
    WHEN 'drt-acidente-de-trabalho-grave' THEN 'ACIDENTE DE TRABALHO'
    WHEN 'drt-exposicao-a-material-biologico' THEN 'ACIDENTE DE TRABALHO C/ EXPOSIÇÃO À MATERIAL BIOLÓGICO'
    WHEN 'violencia-interpessoal-autoprovocada' THEN 'VIOLÊNCIA INTERPESSOAL / AUTOPROVOCADA'
    ELSE CASE WHEN p_nome ~* 'acidente de transportes? terrestres?' THEN 'ACIDENTE DE TRANSPORTES TERRESTRES' ELSE upper(btrim(p_nome)) END END;
$$;

-- Ficha do SINAN feita no sistema entra sozinha no livro
CREATE FUNCTION public.nvh_book_sync(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v text := coalesce(current_setting('nvh.interno', true), '');
BEGIN
  PERFORM set_config('nvh.interno', '1', true);
  -- a linha já estava no livro (digitada ou importada): a ficha assume essa linha, sem repetir o caso
  UPDATE public.nvh_book SET notification_id = p_id WHERE id = (
    SELECT b.id FROM public.nvh_book b JOIN public.nvh_notifications n ON n.id = p_id JOIN public.nvh_patients p ON p.id = n.patient_id
     WHERE b.hospital_id = n.hospital_id AND b.livro = 'agravos' AND b.notification_id IS NULL AND NOT b.excluido AND b.data = n.data_notificacao
       AND (upper(b.agravo) = public.nvh_book_agravo(n.agravo_id, n.agravo) OR n.agravo_id = 'violencia-interpessoal-autoprovocada' AND b.agravo IN ('VIOLÊNCIA SEXUAL', 'TENTATIVA DE SUICÍDIO')) AND lower(btrim(b.paciente)) = lower(btrim(p.nome))
       AND NOT EXISTS (SELECT 1 FROM public.nvh_book x WHERE x.notification_id = p_id) ORDER BY b.created_at LIMIT 1);
  INSERT INTO public.nvh_book AS b (hospital_id, livro, data, epi_year, epi_week, paciente, prontuario, nascimento, idade, sexo, bairro, municipio, telefone,
      agravo, setor, sintomas, notification_id, excluido, created_by)
  SELECT n.hospital_id, 'agravos', n.data_notificacao, e.epi_year, e.epi_week, coalesce(p.nome, 'SEM PACIENTE'), p.prontuario, p.nascimento, p.idade::text, p.sexo,
      p.bairro, p.municipio, p.telefone, public.nvh_book_agravo(n.agravo_id, n.agravo), n.setor, n.data_sintomas, n.id, n.status = 'cancelada', n.created_by
    FROM public.nvh_notifications n CROSS JOIN LATERAL public.nvh_epi_week(n.data_notificacao) e LEFT JOIN public.nvh_patients p ON p.id = n.patient_id
   WHERE n.id = p_id
  ON CONFLICT (notification_id) DO UPDATE SET data = EXCLUDED.data, epi_year = EXCLUDED.epi_year, epi_week = EXCLUDED.epi_week, paciente = EXCLUDED.paciente,
      prontuario = coalesce(EXCLUDED.prontuario, b.prontuario), nascimento = coalesce(EXCLUDED.nascimento, b.nascimento), idade = coalesce(EXCLUDED.idade, b.idade),
      sexo = coalesce(EXCLUDED.sexo, b.sexo), bairro = coalesce(EXCLUDED.bairro, b.bairro), municipio = coalesce(EXCLUDED.municipio, b.municipio),
      telefone = coalesce(EXCLUDED.telefone, b.telefone), 
      -- a ficha de violência é uma só; o livro separa violência sexual e tentativa de suicídio
      agravo = CASE WHEN b.agravo IN ('VIOLÊNCIA SEXUAL', 'TENTATIVA DE SUICÍDIO') AND EXCLUDED.agravo LIKE 'VIOLÊNCIA INTERPESSOAL%' THEN b.agravo ELSE EXCLUDED.agravo END, setor = coalesce(EXCLUDED.setor, b.setor),
      sintomas = coalesce(EXCLUDED.sintomas, b.sintomas), excluido = EXCLUDED.excluido;
  PERFORM set_config('nvh.interno', v, true);
END $$;
CREATE FUNCTION public.nvh_tg_book_sync() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE i uuid;
BEGIN
  IF TG_TABLE_NAME = 'nvh_notifications' THEN PERFORM public.nvh_book_sync(NEW.id);
  ELSE FOR i IN SELECT id FROM public.nvh_notifications WHERE patient_id = NEW.id LOOP PERFORM public.nvh_book_sync(i); END LOOP; END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER y_livro AFTER INSERT OR UPDATE OF patient_id, agravo_id, agravo, data_notificacao, data_sintomas, setor, status ON public.nvh_notifications
  FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_book_sync();
-- peso, soro e local da lesão digitados no atendimento antirrábico vão para a linha da ficha
CREATE FUNCTION public.nvh_tg_book_rabies() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v text := coalesce(current_setting('nvh.interno', true), '');
BEGIN
  IF NEW.notification_id IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('nvh.interno', '1', true);
  UPDATE public.nvh_book SET dados = dados || jsonb_strip_nulls(jsonb_build_object('local_lesao', NEW.local_lesao, 'animal', NEW.especie,
      'animal_observavel', CASE WHEN NEW.animal_observavel THEN 'Sim' WHEN NOT NEW.animal_observavel THEN 'Não' END, 'peso', NEW.peso::text, 'soro', NEW.soro_ml::text))
   WHERE notification_id = NEW.notification_id;
  PERFORM set_config('nvh.interno', v, true);
  RETURN NULL;
END $$;
CREATE TRIGGER y_livro AFTER INSERT OR UPDATE ON public.nvh_rabies FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_book_rabies();
CREATE TRIGGER y_livro AFTER UPDATE OF nome, prontuario, nascimento, idade, sexo, bairro, municipio, telefone ON public.nvh_patients
  FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_book_sync();

-- Importa até 1.000 linhas por chamada. Reimportar a planilha atualiza a linha
-- (não duplica) e respeita a que já foi corrigida no sistema.
CREATE FUNCTION public.nvh_book_import(p_hospital uuid, p_livro text, p_ano int, p_lote uuid, p_linhas jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_novas int; v_mudou int;
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.edit') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF p_lote IS NULL OR p_livro NOT IN ('agravos','trauma') OR p_ano NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'Importação inválida'; END IF;
  IF jsonb_typeof(p_linhas) IS DISTINCT FROM 'array' OR jsonb_array_length(p_linhas) > 1000 THEN RAISE EXCEPTION 'Envie até 1.000 linhas por vez'; END IF;
  IF EXISTS (SELECT 1 FROM public.nvh_book WHERE lote = p_lote AND hospital_id <> p_hospital) THEN RAISE EXCEPTION 'Importação inválida'; END IF;
  PERFORM set_config('nvh.interno', '1', true);
  -- linha já digitada no sistema (ou vinda da ficha): a planilha completa essa linha em vez de repetir
  WITH l AS (
    SELECT DISTINCT ON (1) md5(concat_ws('|', p_ano, x.data::text, lower(btrim(x.paciente)), coalesce(x.prontuario, ''), upper(x.agravo), 1)) chave, x.data, lower(btrim(x.paciente)) nome, upper(x.agravo) agravo
      FROM jsonb_to_recordset(p_linhas) AS x(n int, data date, paciente text, prontuario text, agravo text) WHERE x.data IS NOT NULL AND coalesce(x.n, 1) = 1
  ), par AS (
    SELECT DISTINCT ON (b.id) b.id, l.chave FROM l JOIN public.nvh_book b ON b.hospital_id = p_hospital AND b.livro = p_livro AND b.data = l.data AND b.chave IS NULL
       AND NOT b.excluido AND lower(btrim(b.paciente)) = l.nome AND upper(b.agravo) = l.agravo
     WHERE NOT EXISTS (SELECT 1 FROM public.nvh_book y WHERE y.hospital_id = p_hospital AND y.livro = p_livro AND y.chave = l.chave) ORDER BY b.id, l.chave
  ), um AS (SELECT DISTINCT ON (chave) id, chave FROM par ORDER BY chave, id)
  UPDATE public.nvh_book b SET chave = um.chave FROM um WHERE b.id = um.id;
  WITH l AS (
    SELECT x.*, md5(concat_ws('|', p_ano, coalesce(x.data::text, x.dados ->> 'data_texto', ''), lower(btrim(x.paciente)), coalesce(x.prontuario, ''), upper(x.agravo), coalesce(x.n, 1))) chave,
           md5(to_jsonb(x)::text) conteudo
      FROM jsonb_to_recordset(p_linhas) AS x(n int, semana int, data date, paciente text, prontuario text, nascimento date, idade text, sexo text, bairro text,
        municipio text, telefone text, agravo text, setor text, sintomas date, internacao date, evolucao text, destino text, saida date, observacao text, dados jsonb)
  ), g AS (
    INSERT INTO public.nvh_book AS b (hospital_id, livro, data, epi_year, epi_week, paciente, prontuario, nascimento, idade, sexo, bairro, municipio, telefone, agravo,
        setor, sintomas, internacao, evolucao, destino, saida, observacao, dados, lote, chave, conteudo, created_by)
    SELECT DISTINCT ON (l.chave) p_hospital, p_livro, l.data, p_ano, l.semana, l.paciente, l.prontuario, l.nascimento, l.idade, l.sexo, l.bairro, l.municipio, l.telefone, l.agravo,
        l.setor, l.sintomas, l.internacao, l.evolucao, l.destino, l.saida, l.observacao, coalesce(l.dados, '{}'::jsonb), p_lote, l.chave, l.conteudo, auth.uid() FROM l
    ON CONFLICT (hospital_id, livro, chave) DO UPDATE SET epi_week = CASE WHEN b.notification_id IS NULL THEN EXCLUDED.epi_week ELSE b.epi_week END,
        nascimento = coalesce(EXCLUDED.nascimento, b.nascimento), idade = coalesce(EXCLUDED.idade, b.idade), sexo = coalesce(EXCLUDED.sexo, b.sexo),
        bairro = coalesce(EXCLUDED.bairro, b.bairro), municipio = coalesce(EXCLUDED.municipio, b.municipio), telefone = coalesce(EXCLUDED.telefone, b.telefone),
        setor = coalesce(EXCLUDED.setor, b.setor), sintomas = coalesce(EXCLUDED.sintomas, b.sintomas), internacao = coalesce(EXCLUDED.internacao, b.internacao),
        evolucao = coalesce(EXCLUDED.evolucao, b.evolucao), destino = coalesce(EXCLUDED.destino, b.destino), saida = coalesce(EXCLUDED.saida, b.saida),
        observacao = coalesce(EXCLUDED.observacao, b.observacao),
        dados = b.dados || EXCLUDED.dados, conteudo = EXCLUDED.conteudo
      WHERE b.editado_em IS NULL AND b.conteudo IS DISTINCT FROM EXCLUDED.conteudo
    RETURNING (xmax = 0) AS nova)
  SELECT count(*) FILTER (WHERE nova), count(*) FILTER (WHERE NOT nova) INTO v_novas, v_mudou FROM g;
  PERFORM set_config('nvh.interno', '', true);
  IF v_novas + v_mudou > 0 THEN
    INSERT INTO public.nvh_audit_log (hospital_id, tabela, registro_id, acao, campos, user_id)
    VALUES (p_hospital, 'nvh_book', p_lote::text, 'importou', jsonb_build_object(p_livro, jsonb_build_object('de', 0, 'para', v_novas), 'atualizadas', jsonb_build_object('de', 0, 'para', v_mudou)), auth.uid());
  END IF;
  RETURN jsonb_build_object('novas', v_novas, 'atualizadas', v_mudou);
END $$;

-- Desfaz as linhas novas de uma importação (menos as já corrigidas à mão)
CREATE FUNCTION public.nvh_book_undo(p_hospital uuid, p_lote uuid) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v int;
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.admin') THEN RAISE EXCEPTION 'Só quem configura o NVH desfaz uma importação'; END IF;
  DELETE FROM public.nvh_book WHERE hospital_id = p_hospital AND lote = p_lote AND editado_em IS NULL AND notification_id IS NULL;
  GET DIAGNOSTICS v = ROW_COUNT;
  INSERT INTO public.nvh_audit_log (hospital_id, tabela, registro_id, acao, campos, user_id)
  VALUES (p_hospital, 'nvh_book', p_lote::text, 'desfez importação', jsonb_build_object('linhas', jsonb_build_object('de', v, 'para', 0)), auth.uid());
  RETURN v;
END $$;
CREATE FUNCTION public.nvh_book_batches(p_hospital uuid) RETURNS TABLE (lote uuid, livro text, linhas bigint, quando timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN QUERY SELECT b.lote, b.livro, count(*), min(b.created_at) FROM public.nvh_book b WHERE b.hospital_id = p_hospital AND b.lote IS NOT NULL
    GROUP BY 1, 2 ORDER BY 4 DESC LIMIT 20;
END $$;

-- Contagens por semana, mês e agravo (o painel não baixa as linhas)
CREATE FUNCTION public.nvh_book_summary(p_hospital uuid, p_livro text, p_ano int) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_array(x.epi_week, x.mes, x.agravo, x.total, x.obitos)), '[]'::jsonb) FROM (
    SELECT epi_week, extract(month FROM data)::int mes, agravo, count(*) total, count(*) FILTER (WHERE evolucao = 'Óbito') obitos
      FROM public.nvh_book WHERE hospital_id = p_hospital AND livro = p_livro AND epi_year = p_ano AND NOT excluido GROUP BY 1, 2, 3 ORDER BY 1, 2, 3) x);
END $$;

-- ---------------------------------------------------------------------
-- A semana do núcleo é a da NOTIFICAÇÃO, e o fechamento conta o livro
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nvh_tg_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_interno boolean := coalesce(current_setting('nvh.interno', true), '') = '1';
BEGIN
  SELECT e.epi_year, e.epi_week INTO NEW.epi_year, NEW.epi_week FROM public.nvh_epi_week(NEW.data_notificacao) e;
  IF TG_OP = 'INSERT' THEN
    NEW.carimbo := NULL; NEW.carimbada_por := NULL; NEW.carimbada_em := NULL;
    NEW.ccih_ciente_por := NULL; NEW.ccih_ciente_em := NULL; NEW.ccih_retorno := NULL;
    RETURN NEW;
  END IF;
  IF NOT v_interno THEN
    -- carimbo e ciência só entram pelas funções próprias
    NEW.carimbo := OLD.carimbo; NEW.carimbada_por := OLD.carimbada_por; NEW.carimbada_em := OLD.carimbada_em;
    NEW.ccih_ciente_por := OLD.ccih_ciente_por; NEW.ccih_ciente_em := OLD.ccih_ciente_em; NEW.ccih_retorno := OLD.ccih_retorno;
    -- mudou o conteúdo depois de carimbar: o carimbo cai
    IF (NEW.respostas, NEW.observacoes, NEW.patient_id, NEW.agravo_id, NEW.arquivo, NEW.data_notificacao, NEW.data_sintomas)
       IS DISTINCT FROM
       (OLD.respostas, OLD.observacoes, OLD.patient_id, OLD.agravo_id, OLD.arquivo, OLD.data_notificacao, OLD.data_sintomas) THEN
      NEW.carimbo := NULL; NEW.carimbada_por := NULL; NEW.carimbada_em := NULL;
    END IF;
  END IF;
  IF NEW.status = 'enviada' AND OLD.status <> 'enviada' AND NEW.enviada_em IS NULL THEN NEW.enviada_em := now(); END IF;
  IF NEW.status = 'encerrada' AND NEW.encerrada_em IS NULL THEN NEW.encerrada_em := current_date; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.nvh_tg_week() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_total int; v_ano int; v_sem int;
BEGIN
  SELECT e.epi_year, e.epi_week INTO v_ano, v_sem FROM public.nvh_epi_week((now() AT TIME ZONE 'America/Sao_Paulo')::date) e;
  IF (NEW.epi_year, NEW.epi_week) > (v_ano, v_sem) THEN RAISE EXCEPTION 'Esta semana ainda não começou'; END IF;
  SELECT count(*) INTO v_total FROM public.nvh_book n
   WHERE n.hospital_id = NEW.hospital_id AND n.livro = 'agravos' AND n.epi_year = NEW.epi_year AND n.epi_week = NEW.epi_week AND NOT n.excluido;
  IF NEW.negativa AND v_total > 0 THEN
    RAISE EXCEPTION 'A semana tem % notificação(ões): não cabe notificação negativa', v_total;
  END IF;
  IF NOT NEW.negativa AND v_total = 0 THEN RAISE EXCEPTION 'Semana sem casos: registre a notificação negativa'; END IF;
  NEW.total := v_total; NEW.fechada_por := auth.uid(); NEW.fechada_em := now();
  RETURN NEW;
END $$;

-- A planilha da semana vai ao Município e ao Estado: cada envio com sua data e recibo
ALTER TABLE public.nvh_weeks ADD COLUMN municipio_em timestamptz, ADD COLUMN municipio_recibo text, ADD COLUMN estado_em timestamptz, ADD COLUMN estado_recibo text;
CREATE FUNCTION public.nvh_week_sent(p_hospital uuid, p_ano int, p_semana int, p_destino text, p_recibo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.edit') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF p_destino NOT IN ('municipio','estado') OR p_destino IS NULL THEN RAISE EXCEPTION 'Destino inválido'; END IF;
  UPDATE public.nvh_weeks SET
      municipio_em = CASE WHEN p_destino = 'municipio' THEN now() ELSE municipio_em END, municipio_recibo = CASE WHEN p_destino = 'municipio' THEN left(p_recibo, 200) ELSE municipio_recibo END,
      estado_em = CASE WHEN p_destino = 'estado' THEN now() ELSE estado_em END, estado_recibo = CASE WHEN p_destino = 'estado' THEN left(p_recibo, 200) ELSE estado_recibo END
   WHERE hospital_id = p_hospital AND epi_year = p_ano AND epi_week = p_semana;
  IF NOT FOUND THEN RAISE EXCEPTION 'Feche a semana antes de registrar o envio'; END IF;
  INSERT INTO public.nvh_audit_log (hospital_id, tabela, registro_id, acao, campos, user_id)
  VALUES (p_hospital, 'nvh_weeks', p_ano || '-' || p_semana, 'enviou', jsonb_build_object(p_destino, jsonb_build_object('de', NULL, 'para', coalesce(p_recibo, 'enviado'))), auth.uid());
END $$;

-- Só contagens; agravo com menos de 3 casos sai como "outros" (texto livre não vai à IA)
CREATE OR REPLACE FUNCTION public.nvh_ai_numbers(p_hospital uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE d date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.nvh_can(p_hospital, 'nvh.view') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  RETURN jsonb_build_object(
    'hoje', d, 'semana_atual', (SELECT to_jsonb(e) FROM public.nvh_epi_week(d) e),
    'notificacoes_por_semana_e_agravo', (WITH b AS (SELECT epi_year, epi_week, agravo, count(*) OVER (PARTITION BY agravo) freq FROM public.nvh_book
        WHERE hospital_id = p_hospital AND livro = 'agravos' AND NOT excluido AND data > d - 84 AND data <= d)
      SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) FROM (
       SELECT epi_year ano, epi_week semana, CASE WHEN freq < 3 THEN 'outros' ELSE agravo END agravo, count(*) total FROM b
        GROUP BY 1, 2, 3 ORDER BY 1, 2, 4 DESC LIMIT 400) x),
    'fichas_no_sistema_por_situacao', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (
       SELECT status, count(*) n FROM public.nvh_notifications WHERE hospital_id = p_hospital GROUP BY 1) x),
    'imediatas_nao_enviadas', (SELECT count(*) FROM public.nvh_notifications WHERE hospital_id = p_hospital
        AND prazo = 'imediato' AND status IN ('rascunho','pronta')),
    'amostras', (SELECT jsonb_build_object('total', count(*), 'sem_envio', count(*) FILTER (WHERE envio IS NULL AND resultado IS NULL),
        'sem_resultado', count(*) FILTER (WHERE envio IS NOT NULL AND resultado IS NULL),
        'sem_resultado_ha_mais_de_15_dias', count(*) FILTER (WHERE envio < d - 15 AND resultado IS NULL),
        'rejeitadas', count(*) FILTER (WHERE rejeitada_motivo IS NOT NULL))
        FROM public.nvh_samples WHERE hospital_id = p_hospital AND NOT cancelada),
    'transito_sem_envio_ao_estado', (SELECT count(*) FROM public.nvh_traffic WHERE hospital_id = p_hospital AND enviado_em IS NULL),
    'tarefas_atrasadas', (SELECT count(*) FROM public.nvh_tasks WHERE hospital_id = p_hospital AND feita_em IS NULL AND vence < d),
    'semanas_fechadas', (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', epi_year, 'semana', epi_week, 'negativa', negativa)), '[]'::jsonb)
        FROM (SELECT * FROM public.nvh_weeks WHERE hospital_id = p_hospital ORDER BY epi_year DESC, epi_week DESC LIMIT 12) w));
END $$;

-- ---------------------------------------------------------------------
-- Acesso
-- ---------------------------------------------------------------------
ALTER TABLE public.nvh_book ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nvh_book FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.nvh_book TO authenticated;
-- hospitais em que a pessoa vê o NVH, resolvidos uma vez por consulta (e não a cada uma das 20 mil linhas)
CREATE FUNCTION public.nvh_view_hospitals() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT i.hospital_id FROM public.hospital_tool_installations i WHERE i.tool_id = 'nvh' AND public.nvh_can(i.hospital_id, 'nvh.view');
$$;
CREATE POLICY ver ON public.nvh_book FOR SELECT TO authenticated USING (hospital_id = ANY (ARRAY(SELECT public.nvh_view_hospitals())));
CREATE POLICY criar ON public.nvh_book FOR INSERT TO authenticated WITH CHECK (public.nvh_can(hospital_id, 'nvh.edit'));
CREATE POLICY alterar ON public.nvh_book FOR UPDATE TO authenticated USING (public.nvh_can(hospital_id, 'nvh.edit')) WITH CHECK (public.nvh_can(hospital_id, 'nvh.edit'));

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND (p.proname LIKE 'nvh\_book%' OR p.proname LIKE 'nvh\_tg\_book%' OR p.proname IN ('nvh_week_sent', 'nvh_view_hospitals')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.nvh_book_import(uuid, text, int, uuid, jsonb), public.nvh_book_undo(uuid, uuid),
  public.nvh_view_hospitals(), public.nvh_week_sent(uuid, int, int, text, text), public.nvh_book_batches(uuid), public.nvh_book_summary(uuid, text, int) TO authenticated;

-- fichas já feitas entram no livro
DO $$ DECLARE i uuid; BEGIN FOR i IN SELECT id FROM public.nvh_notifications LOOP PERFORM public.nvh_book_sync(i); END LOOP; END $$;
