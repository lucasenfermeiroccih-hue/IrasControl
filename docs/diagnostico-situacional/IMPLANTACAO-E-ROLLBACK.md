# Diagnóstico Situacional — implantação, piloto e rollback

## 1. Ordem das migrações

Todas são **aditivas** (objetos novos com prefixo `diagnosis_`). Nenhuma tabela
existente é alterada; só há inserções em `permission_catalog`,
`marketplace_tools` e `storage.buckets`.

| Ordem | Arquivo | O que faz |
|---|---|---|
| 1 | `supabase/migrations/20261203130000_diagnostico_situacional_schema.sql` | 22 tabelas, índices, funções de permissão, gatilhos (tenant, ciclo encerrado, modelo publicado, log imutável), RLS e grants |
| 2 | `supabase/migrations/20261203131000_diagnostico_situacional_funcoes.sql` | regras de negócio no servidor: importação de modelo, ciclo, geração de itens, resposta, envio, revisão, validação, evidências, alertas, métricas, acesso |
| 3 | `supabase/migrations/20261203132000_diagnostico_situacional_storage_catalogo.sql` | bucket privado `diagnosis-evidence` (10 MB, MIME restrito) e políticas, 15 permissões `diagnosis.*`, cartão do Marketplace |
| 4 | `supabase/migrations/20261203140000_diagnostico_coleta_coordenador.sql` | coordenador também pode abrir a coleta |
| 5 | `supabase/migrations/20261204100000_diagnostico_setores_salas_fotos_ia.sql` | ajustar setores e salas com a coleta aberta, setor de referência, itens por sala, fotos (setor, sala, antes/depois) e análises de IA |

Depois da migração 5, publicar a função `supabase/functions/diagnosis-ai-analysis`
(usa a chave `OPENAI_API_KEY` já configurada para as outras funções de IA;
modelo padrão `gpt-4o-mini`, trocável pela variável `DIAGNOSIS_AI_MODEL`).
O código das telas novas depende da migração 5: aplique-a antes de publicar o front.

> A migração `20261203120000_remove_modulo_higiene_logistica.sql` (remoção do
> módulo antigo de limpeza) é independente e **continua pendente**; não é
> pré-requisito deste módulo.

## 2. Homologação antes da produção

1. Rodar os testes de banco: `supabase/tests/diagnostico/rodar.sh`
   (PostgreSQL 16 local descartável; aplica stubs do Supabase + as 3 migrações,
   roda importação, fluxo completo, isolamento entre hospitais e rollback).
2. Rodar `npx vitest run`, `npx tsc --noEmit -p tsconfig.app.json` e `npm run build`.
3. **Aplicar em produção somente com autorização explícita** (SQL Editor do
   Supabase, na ordem acima, uma por vez). Depois conferir:
   ```sql
   SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'diagnosis\_%';  -- 22
   SELECT count(*) FROM permission_catalog WHERE key LIKE 'diagnosis.%';                           -- 15
   SELECT id, public FROM storage.buckets WHERE id = 'diagnosis-evidence';                         -- public = false
   ```
4. Rodar os advisors de segurança do Supabase e confirmar que nenhuma tabela
   `diagnosis_*` aparece sem RLS.

## 3. Ativação e piloto

1. Administrador do hospital instala **Diagnóstico Situacional** no Marketplace
   (ou pelo botão "Ativar o módulo" na própria tela).
2. Em **Modelos e checklists**, o administrador do sistema importa o modelo
   HGNI como modelo global (ou o administrador do hospital importa como modelo
   local). Resultado esperado: 20 domínios, 50 setores, 145 requisitos,
   3.775 combinações; reimportar não muda nada.
3. Criar o ciclo piloto com **UTI, Emergência e Higiene e Limpeza** (marcados
   como piloto), equipe (coordenador, avaliadores por setor, revisor, gestores
   dos setores) e cronograma.
4. Planejar → abrir a coleta (gera os itens congelados) → coletar no celular →
   enviar setor → revisão técnica → validação do gestor → planos de ação →
   encerrar.
5. Ajustar o modelo numa **nova versão** (o ciclo em andamento não muda) antes
   de estender aos 50 setores.

## 4. Configurações

| Configuração | Onde | Padrão |
|---|---|---|
| Leitura geral para membros do hospital | Configurações → `members_can_view` | ligada (desligada: cada um vê só o próprio setor/papel) |
| Tamanho máximo da evidência | Configurações → `evidence_max_mb` | 10 MB (o bucket aceita até 10 MB) |
| Limites de maturidade | Configurações → `maturity` | Básico 40/30 %, Padronizado 70/60 % sem P0, Gerenciado 85/80 % sem P0/P1 e ≥ 50 % das ações eficazes, Otimizado +5 p.p. sobre o ciclo anterior |
| Permissões finas | Admin → Permissões (`diagnosis.*`) | papéis por ciclo já cobrem o uso normal |

## 5. Rollback

**Primeiro nível (sem perda de dados):** desinstalar no Marketplace e/ou
`UPDATE diagnosis_module_installations SET is_active = false WHERE hospital_id = …`.
O menu some e os dados ficam guardados.

**Segundo nível (remove o módulo):**
1. Exportar os relatórios que quiser manter.
2. Esvaziar o bucket `diagnosis-evidence` pelo painel de Storage.
3. Rodar `supabase/rollback/diagnostico_situacional_rollback.sql` (recusa rodar
   se ainda houver arquivo no bucket; remove só objetos `diagnosis_*`, as
   permissões `diagnosis.*` e o cartão do Marketplace).
4. Reverter o código (o menu e as rotas só aparecem com o módulo instalado,
   então o código novo pode ficar no ar sem o banco).

O teste `90_teste_rollback.sql` confere que o rollback não toca em hospitais
nem setores e que as migrações podem ser reaplicadas depois.
