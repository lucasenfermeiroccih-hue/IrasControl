-- Perfis do NVH. Ficam sozinhos neste arquivo: um valor novo de enum só pode ser usado depois de confirmado.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'nurse_tech_nvh';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'coordinator_nvh';
