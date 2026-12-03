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
supabase/tests/diagnostico/      testes de banco (rodar.sh)
supabase/rollback/diagnostico_situacional_rollback.sql
scripts/diagnostico/             gerar-modelo-hgni.py, capturar-telas.mjs
```

## Verificação

| Verificação | Resultado |
|---|---|
| Testes de banco (`supabase/tests/diagnostico/rodar.sh`) | importação, fluxo completo do piloto, isolamento entre hospitais/setores, armazenamento, rollback — todos passam |
| `npx vitest run` | 23 arquivos, 197 testes (66 do módulo) |
| `npx tsc --noEmit -p tsconfig.app.json` | sem erros |
| `npx eslint .` | 784 erros / 72 avisos, iguais à linha de base (o módulo não acrescenta nenhum) |
| `npm run build` | ok |
| Capturas (`node scripts/diagnostico/capturar-telas.mjs`) | novo ciclo, visão do setor, coleta no celular, revisão técnica, riscos e planos, painel executivo — com Supabase simulado, sem acessar o banco real |

## Pendências e limites conhecidos

- Migrações **não aplicadas em produção** (aguardam autorização).
- Áudio transcrito como evidência não foi implementado (foto, arquivo, link e nota sim).
- Antivírus de arquivos: o Supabase não oferece; a proteção é MIME/extensão/tamanho no bucket e na função, hash SHA-256 e revisão de privacidade.
- Assistência por IA: não incluída nesta entrega (o módulo não depende dela).
- Depois de "usar a versão do servidor" num conflito offline, a próxima edição do mesmo item pode acusar conflito até a tela recarregar (resolve com "manter a minha").
- O limite de evidência configurável vai até 50 MB, mas o bucket aceita 10 MB; para subir, alterar `file_size_limit` na migração 3.
