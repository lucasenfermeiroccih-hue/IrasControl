# Diagnóstico Situacional — pacote de entrega

Módulo `diagnostico-situacional` (`situational_diagnosis`), rota
`/diagnostico-situacional`, ícone `ClipboardCheck`.

## Documentos

| Documento | Conteúdo |
|---|---|
| `MAPA-INTEGRACAO-ARQUITETURA.md` | análise do repositório e do banco, decisões de integração, riscos |
| `RELATORIO-IMPORTACAO-HGNI.md` | importação do modelo HGNI (20/50/145, 3.775 combinações, idempotente) |
| `IMPLANTACAO-E-ROLLBACK.md` | ordem das migrações, homologação, piloto, configurações, rollback |

## Rotas

| Rota | Tela |
|---|---|
| `/diagnostico-situacional` | Visão geral (5 dimensões, P0 sempre visível, mapa de calor, Pareto, tendência) |
| `/diagnostico-situacional/ciclos` · `/ciclos/novo` · `/ciclos/:cycleId` | ciclos, assistente em 8 etapas, detalhe |
| `/diagnostico-situacional/ciclos/:cycleId/setores/:sectorId` | visão do setor e validação do gestor |
| `/diagnostico-situacional/coleta` · `/coleta/:sectorId` | coleta em campo (celular, offline) |
| `/diagnostico-situacional/revisao` | revisão técnica |
| `/diagnostico-situacional/riscos` · `/planos` · `/relatorios` | riscos P0–P3, planos 5W2H, 9 relatórios PDF/Excel |
| `/diagnostico-situacional/modelos` · `/configuracoes` | modelos versionados, configurações |

O menu lateral ganha a seção "Diagnóstico Situacional" quando o módulo está
instalado no hospital.

## Permissões e papéis

15 chaves `diagnosis.*` no `permission_catalog`. Papéis por ciclo
(`diagnosis_cycle_members`): coordenador, avaliador (só o setor atribuído),
revisor, gestor do setor (só o próprio setor), leitor. Administrador do
hospital tem tudo no próprio hospital. Toda gravação crítica é conferida no
servidor (`diagnosis_can`), não só escondida na tela.

## Código

```
src/modules/situational-diagnosis/
  constants.ts, types.ts, navigation.ts
  api.ts (+ api-ciclos.ts, api-coleta.ts, api-gestao.ts)
  calculations/   pontuação, NPR/prioridade, maturidade, métricas (testes)
  offline/        fila com mutation_id, IndexedDB criptografado (AES-GCM), sincronização (testes)
  hooks/          useDiagnosis (acesso, ciclo em foco, métricas, pessoas, sincronização)
  lib/            regras da coleta, riscos/ações, relatórios, PDF, .xlsx com fflate (testes)
  components/     moldura do módulo, selos, ciclos/, coleta/, gestao/
  pages/          13 telas
  data/modelo-hgni.json
supabase/migrations/2026120313{0000,1000,2000}_diagnostico_situacional_*.sql
supabase/migrations/20261203140000_diagnostico_coleta_coordenador.sql
supabase/migrations/20261204100000_diagnostico_setores_salas_fotos_ia.sql
supabase/functions/diagnosis-ai-analysis/     análise de IA do setor (normas e 5W2H sugerido)
supabase/tests/diagnostico/      testes de banco (rodar.sh)
supabase/rollback/diagnostico_situacional_rollback.sql
scripts/diagnostico/             gerar-modelo-hgni.py, capturar-telas.mjs
```

## Ampliação de 04/12/2026: setores, salas, fotos e IA

| Recurso | Onde | Regra |
|---|---|---|
| Cadastrar setores depois de criar o ciclo | Ciclo → Setores → **Cadastrar setores** (do modelo ou próprio); atalho em Coleta em campo | ciclo em rascunho, planejado ou em coleta; com a coleta aberta os itens são gerados na hora |
| Setor próprio | mesmo botão, aba "Setor próprio" | escolhe o setor do modelo cujos requisitos valem (ex.: Hemodiálise → UTI 1); sem isso o setor fica sem itens do HGNI |
| Editar e remover setor | lápis na linha do setor | código/referência só mudam com o setor ainda em coleta; remover só sem respostas, fotos, riscos ou ações |
| Salas por setor | botão **Salas** na linha do setor | cadastro de uma sala ou em série (Leito 01…10); cada sala avalia os requisitos do setor dos domínios marcados (padrão D03, D07, D11, D12) |
| Fotos do setor e das salas | Coleta (botão Fotos) e visão do setor | regravadas em JPEG sem EXIF/GPS; marcadas com a sala; dado pessoal vai para revisão |
| Antes e depois | Planos de ação → **Antes e depois** em cada ação; **Antes e depois (PDF)** no topo | relatório comparativo em PDF com o 5W2H e as fotos lado a lado |
| Análise por IA | visão do setor → **Analisar com IA** | lê respostas, achados, referências e fotos liberadas; compara com RDCs, portarias, NR 32 e leis; consultiva e registrada; não altera respostas |
| Plano 5W2H pela IA | mesma análise | cada sugestão só entra no plano quando alguém marca e cria; entra como "não iniciada" |

## Verificação

| Verificação | Resultado |
|---|---|
| Testes de banco (`supabase/tests/diagnostico/rodar.sh`) | importação, fluxo completo do piloto, isolamento entre hospitais/setores, armazenamento, rollback — todos passam |
| `npx vitest run` | 24 arquivos, 205 testes (74 do módulo) |
| `npx tsc --noEmit -p tsconfig.app.json` | sem erros |
| `npx eslint .` | 784 erros / 72 avisos, iguais à linha de base (o módulo não acrescenta nenhum) |
| `npm run build` | ok |
| Capturas (`node scripts/diagnostico/capturar-telas.mjs`) | novo ciclo, visão do setor, coleta no celular, revisão técnica, riscos e planos, painel executivo — com Supabase simulado, sem acessar o banco real |

## Pendências e limites conhecidos

- Migrações 1 a 4 aplicadas em produção; a 5 (`20261204100000`) e a função de IA aguardam autorização.
- Áudio transcrito como evidência não foi implementado (foto, arquivo, link e nota sim).
- Antivírus de arquivos: o Supabase não oferece; a proteção é MIME/extensão/tamanho no bucket e na função, hash SHA-256 e revisão de privacidade.
- Assistência por IA: análise consultiva por setor (função `diagnosis-ai-analysis`); depende da chave `OPENAI_API_KEY` no Supabase. A IA nunca muda C/PC/NC/NA/NO nem cria ações sozinha.
- Depois de "usar a versão do servidor" num conflito offline, a próxima edição do mesmo item pode acusar conflito até a tela recarregar (resolve com "manter a minha").
- O limite de evidência configurável vai até 50 MB, mas o bucket aceita 10 MB; para subir, alterar `file_size_limit` na migração 3.
