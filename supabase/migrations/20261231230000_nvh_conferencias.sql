-- NVH: conferências do núcleo com outras frequências (dia útil, trimestre, semestre, ano)
ALTER TABLE public.nvh_tasks DROP CONSTRAINT nvh_tasks_repete_check;
ALTER TABLE public.nvh_tasks ADD CONSTRAINT nvh_tasks_repete_check
  CHECK (repete IN ('nao', 'diaria', 'semanal', 'mensal', 'trimestral', 'semestral', 'anual'));

-- Ao concluir, nasce a próxima. A diária vai para o próximo dia útil depois de hoje: dia perdido não vira fila.
CREATE OR REPLACE FUNCTION public.nvh_tg_task_next() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v date;
BEGIN
  IF NEW.repete = 'nao' OR NEW.feita_em IS NULL OR OLD.feita_em IS NOT NULL THEN RETURN NULL; END IF;
  IF NEW.repete = 'diaria' THEN
    v := greatest(NEW.vence, (now() AT TIME ZONE 'America/Sao_Paulo')::date) + 1;
    WHILE extract(isodow FROM v) > 5 LOOP v := v + 1; END LOOP;
  ELSE
    v := (NEW.vence + CASE NEW.repete WHEN 'semanal' THEN interval '7 days' WHEN 'mensal' THEN interval '1 month'
      WHEN 'trimestral' THEN interval '3 months' WHEN 'semestral' THEN interval '6 months' ELSE interval '1 year' END)::date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nvh_tasks t WHERE t.hospital_id = NEW.hospital_id AND t.titulo = NEW.titulo AND t.vence = v) THEN
    INSERT INTO public.nvh_tasks (hospital_id, titulo, detalhe, responsavel, vence, repete, prioridade, link)
    VALUES (NEW.hospital_id, NEW.titulo, NEW.detalhe, NEW.responsavel, v, NEW.repete, NEW.prioridade, NEW.link);
  END IF;
  RETURN NULL;
END $$;
