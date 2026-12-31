-- Paciente e atendimento antirrábico lançados por engano saem das listas com motivo, sem apagar a linha.
ALTER TABLE public.nvh_patients ADD COLUMN excluido boolean NOT NULL DEFAULT false, ADD COLUMN excluido_motivo text,
  ADD CONSTRAINT nvh_patients_excluido_motivo CHECK (NOT excluido OR length(btrim(coalesce(excluido_motivo, ''))) >= 5);
ALTER TABLE public.nvh_rabies ADD COLUMN excluido boolean NOT NULL DEFAULT false, ADD COLUMN excluido_motivo text,
  ADD CONSTRAINT nvh_rabies_excluido_motivo CHECK (NOT excluido OR length(btrim(coalesce(excluido_motivo, ''))) >= 5);

-- Paciente com registro ativo não sai: a notificação não pode ficar sem dono
CREATE FUNCTION public.nvh_tg_patient_out() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.excluido AND NOT OLD.excluido AND (
       EXISTS (SELECT 1 FROM public.nvh_notifications WHERE patient_id = NEW.id AND status <> 'cancelada')
    OR EXISTS (SELECT 1 FROM public.nvh_samples WHERE patient_id = NEW.id AND NOT cancelada)
    OR EXISTS (SELECT 1 FROM public.nvh_traffic WHERE patient_id = NEW.id AND NOT excluido)
    OR EXISTS (SELECT 1 FROM public.nvh_rabies WHERE patient_id = NEW.id AND NOT excluido)) THEN
    RAISE EXCEPTION 'Este paciente tem registros ativos: exclua-os antes';
  END IF;
  IF NOT NEW.excluido THEN NEW.excluido_motivo := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER c_excluir BEFORE UPDATE OF excluido, excluido_motivo ON public.nvh_patients FOR EACH ROW EXECUTE FUNCTION public.nvh_tg_patient_out();

-- e paciente excluído não recebe registro novo (o FOR SHARE espera uma exclusão em andamento)
CREATE FUNCTION public.nvh_tg_patient_in() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v boolean;
BEGIN
  SELECT excluido INTO v FROM public.nvh_patients WHERE id = NEW.patient_id FOR SHARE;
  IF v THEN RAISE EXCEPTION 'Este paciente foi excluído: restaure o cadastro antes'; END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['nvh_notifications','nvh_samples','nvh_traffic','nvh_rabies'] LOOP
    EXECUTE format('CREATE TRIGGER d_paciente BEFORE INSERT OR UPDATE OF patient_id ON public.%I FOR EACH ROW WHEN (NEW.patient_id IS NOT NULL) EXECUTE FUNCTION public.nvh_tg_patient_in()', t);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.nvh_tg_patient_out(), public.nvh_tg_patient_in() FROM PUBLIC, anon, authenticated;
