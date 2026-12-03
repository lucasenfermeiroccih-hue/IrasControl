-- =====================================================================
-- Remove o módulo "Higiene e Logística" do Marketplace — 03/12/2026.
--
-- As telas do módulo (/hygiene-logistics/*) saíram do sistema; um módulo novo
-- de limpeza vai substituí-lo. O cartão do Marketplace apontava para essas
-- telas. Nenhum hospital o tinha instalado (hospital_tool_installations vazia
-- para ele; a FK é ON DELETE CASCADE). O módulo nunca gravou dados no banco.
-- =====================================================================

DELETE FROM public.marketplace_tools WHERE id = 'higiene-logistica';
