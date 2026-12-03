# Diagnóstico Situacional — Mapa de integração com a arquitetura real

> Fase 0 do módulo `diagnostico-situacional` (`situational_diagnosis`).
> Levantamento feito em 03/12/2026 no repositório `IrasControl` (main `c47b2d8`)
> e no banco de produção (Supabase `csbreuztakjctwletdph`), **somente leitura**.

## 1. Material de referência recebido

| Arquivo pedido | Situação | Uso |
|---|---|---|
| `ESPECIFICACAO_…IRAS_CONTROL.md` | **ausente** (veio em `.docx` e `.pdf`, mesmo conteúdo) | lido no `.docx` |
| `ESPECIFICACAO_…IRAS_CONTROL.pdf` | recebido | conferido com o `.docx` |
| `MIGRATION_DRAFT_MODULO_DIAGNOSTICO_SITUACIONAL.sql` | **ausente** | schema desenhado a partir da especificação e do banco real |
| `SEED_MODELO_HGNI_DIAGNOSTICO.json` | **ausente** | gerado a partir da planilha (abaixo), sem inventar conteúdo |
| `CHECKLIST_MESTRE_DIAGNOSTICO_SITUACIONAL_HGNI.xlsx` | recebido (13 abas) | **fonte estruturada do modelo HGNI** |
| `PLANO_MESTRE_…HGNI.pdf` / `.docx` | recebidos (no `.zip`) | contexto de método e cronograma |
| `VALIDACAO_DO_PACOTE.txt` | recebido | 50 setores, 145 itens, 3.775 linhas de coleta |
| `VALIDACAO_MODULO.txt` | **ausente** | — |

Conferência da planilha (script em `scripts/diagnostico/gerar-modelo-hgni.py`):
50 setores, 20 domínios, 145 requisitos (88 Alta, 57 Crítica, todos ativos),
27 códigos de aplicabilidade. Cada código corresponde sempre ao mesmo conjunto
de setores na aba `03_COLETA` (3.775 combinações = soma dos setores aplicáveis
de cada item), então as regras de aplicabilidade são derivadas sem perda.

## 2. Stack encontrada

| Item | Encontrado | Observação |
|---|---|---|
| Framework | React 18 + Vite 5 + TypeScript | SPA, deploy na Vercel (`vercel.json`) |
| Rotas | `react-router-dom` 6, `src/App.tsx`; telas via `lazyPage()` | rotas internas dentro de `RequireHospitalAccess` → `AppLayout` |
| Design system | shadcn/ui + Tailwind (`src/components/ui`), ícones `lucide-react`, `Icone3D`, `KpiCard3D` | tema claro/escuro (`next-themes`) |
| Estado de servidor | `@tanstack/react-query` 5 | `QueryClient` com `staleTime` 60 s |
| Formulários/validação | `react-hook-form` + `zod` instalados; telas usam estado local | módulo usa `zod` para payloads |
| Gráficos | `recharts` + filtros 3D (`Graficos3D`) | reaproveitado |
| PDF | `jspdf` 4 (`src/lib/pdfReportKit.ts`, `relatorioAlertasPdf.ts`) | reaproveitado, carregado sob demanda |
| Excel | **nenhuma biblioteca** | `fflate` (já instalado como dependência do jsPDF) passa a ser dependência direta para gerar/ler `.xlsx` sem pacotes novos com vulnerabilidade conhecida |
| Testes | `vitest` + jsdom; Playwright disponível | linha de base: 16 arquivos, 131 testes |
| Lint | `eslint` (flat config) | linha de base: 784 erros e 72 avisos **pré-existentes**; o módulo novo entra sem nenhum |
| PWA/offline | **inexistente** (sem service worker nem IndexedDB) | o módulo cria fila offline própria em IndexedDB |
| Hospital ativo | `useHospitalContext()` (cache por usuário + `selectedHospital` em localStorage) | reutilizado |
| Supabase client | `src/integrations/supabase/client.ts` (anon key; sem service role no cliente) | reutilizado |
| Edge Functions | 19 funções (`supabase/functions`) | o módulo não precisa de função nova: regras críticas ficam em funções SQL `SECURITY DEFINER` |

## 3. Necessidades × componentes existentes × decisão

| Necessidade | Componente existente | Decisão |
|---|---|---|
| Hospital / tenant | `public.hospitals` (5 hospitais) + `hospital_users` (vínculo; `is_primary_admin`, `is_active`) | **reutilizar**: toda tabela do módulo tem `hospital_id → hospitals(id) ON DELETE CASCADE` |
| Setor | `public.sectors` (`hospital_id, name, type, bed_count, is_active`); HGNI tem 27, só assistenciais | **adaptar**: o setor do ciclo guarda código/nome/macrogrupo/classe vindos do modelo e **vínculo opcional** `sector_id → sectors`. Não cria os 50 setores do modelo em `sectors` para não poluir os seletores dos outros módulos |
| Ambiente | não existe | **criar** `diagnosis_cycle_environments` (tipo: leito, posto, expurgo, DML, isolamento, depósito, banheiro, sala de procedimento, sala técnica, outro) |
| Usuário / nome | `auth.users` + `public.profiles (user_id, full_name, email)` | **reutilizar** |
| Administrador do hospital | `has_role(uid,'super_admin')`, `is_hospital_admin(h)` (primary admin ou `user_hospital_roles.is_admin`), `user_roles.role='hospital_admin'` (global, sem hospital) | **integrar** em `diagnosis_is_admin(h)` = super_admin OU `is_hospital_admin(h)` OU (hospital_admin **e** vínculo ativo em `h`) |
| Permissões | catálogo real: `permission_catalog`, `hospital_roles`, `role_permissions`, `user_hospital_roles`, `user_direct_permissions`, RPC `user_has_permission()`; **em produção: 0 papéis, 0 usuários com papel, 3 permissões diretas** | **integrar**: as 15 chaves `diagnosis.*` entram no `permission_catalog` (grupo "Diagnóstico Situacional"); a checagem do módulo (`diagnosis_can`) respeita negação direta, permissão de papel/direta, papel no ciclo e administrador. Como o catálogo não está em uso, os **papéis do diagnóstico** (coordenador, avaliador, revisor, gestor do setor, leitor) ficam por ciclo em `diagnosis_cycle_members` |
| Anexos / evidências | Storage: buckets privados `audit-photos`, `notifications`, `protocol-documents`; padrão de policy `(storage.foldername(name))[1]::uuid IN get_user_hospital_ids()` | **integrar**: bucket privado novo `diagnosis-evidence` (limite de tamanho e MIME no bucket), caminho `{hospital}/{ciclo}/{setor}/{resposta}/{uuid}-{arquivo}`, policies por hospital **e** papel no ciclo; URL assinada de 120 s; SHA-256 calculado no cliente e gravado |
| Plano de ação | não há tabela corporativa (os planos 5W2H do Módulo SCIH ficam num JSON em `scih_module_data`) | **criar** `diagnosis_action_plans` + `diagnosis_action_updates`, já com `source_module`/`source_id` para espelhar num plano corporativo futuro |
| Auditoria focal a partir de NC | `audits`/`audit_items` + telas `Audit*New` | **integrar por link**: botão "Abrir auditoria focal" leva à auditoria do tipo correspondente com setor pré-preenchido; o diagnóstico **não** grava em `audits` |
| Reuniões / pauta | `public.meetings` (`agenda`, `previous_pending_items`) | **integrar**: P0/P1 e ações vencidas viram texto de pauta copiado/enviado para uma reunião existente |
| Protocolos | `protocols` + `protocolsService` | **integrar por link** a partir da referência do requisito |
| Notificações | `public.notifications` é das **notificações ANVISA** (paciente/microrganismo), não é caixa de entrada; e-mail via `send-alert-notification` | **não reutilizar** `notifications`; P0/P1 geram **alerta no módulo** (tabela `diagnosis_alerts`, painel e selo no menu). E-mail fica como evolução, com a função existente |
| Log | `patient_audit_log`, `correcoes_qualidade_dado` (específicos) | **criar** `diagnosis_audit_log` imutável (sem UPDATE/DELETE), alimentado por gatilhos |
| Relatório PDF | `jspdf` + `pdfReportKit` | **reutilizar** |
| Relatório Excel | inexistente | **criar** gerador `.xlsx` mínimo com `fflate` |
| Dashboard | `recharts`, `KpiCard3D`, `Graficos3D` | **reutilizar** |
| Marketplace / instalação | `marketplace_tools` + `hospital_tool_installations` (`tool_id`, `is_active`) | **integrar**: cartão `diagnostico-situacional` no Marketplace; a instalação grava em `hospital_tool_installations` e cria `diagnosis_module_installations` (configurações do módulo) |
| Gamificação | `gamificacao_eventos` | fora do escopo desta entrega (pode contar respostas/validações depois) |
| IA | `agent-service`, funções `generate-*` | **não usada nesta entrega**: as sugestões de IA são assistivas e opcionais; o módulo não depende delas e nenhuma regra é decidida por IA |
| Offline | inexistente | **criar** fila IndexedDB (`src/modules/situational-diagnosis/offline`) com id de mutação idempotente, retentativa com espera crescente, conflito explícito por versão e limpeza no logout/troca de usuário |

## 4. Padrões que o módulo segue

- **RLS**: as políticas usam `(SELECT auth.uid())` e funções `SECURITY DEFINER` com `SET search_path = ''`, como nas migrações de 29–30/10/2026. Nenhuma política `USING (true)`.
- **Gravações críticas por RPC**: resposta, revisão, validação, transição de status do ciclo, geração de itens e importação de modelo passam por funções `SECURITY DEFINER` que conferem permissão e regras no servidor. A tela nunca é a única barreira.
- **Hospital ativo**: `useHospitalContext().hospitalId`; nada é lido sem hospital.
- **Telas**: `lazyPage()` (chunk por tela), `AppLayout`, componentes shadcn, `KpiCard3D`.
- **Datas** em `date` (civil) e `timestamptz`; fuso de exibição: navegador (`pt-BR`).

## 5. Riscos identificados na linha de base

| Risco | Mitigação |
|---|---|
| Catálogo de permissões existe mas não está em uso | papéis por ciclo + administrador; chaves `diagnosis.*` no catálogo para uso futuro |
| `sectors` incompleto (27 setores no HGNI, só assistência) | setor do ciclo independente, com vínculo opcional |
| Sem ambiente Supabase de homologação (branching não usado) | migrações testadas em PostgreSQL 16 local com stubs do Supabase (`supabase/tests/diagnostico`) antes de pedir autorização para produção |
| Sem biblioteca de Excel | `.xlsx` gerado/lido com `fflate` (já presente) |
| `apply_migration` em produção exige confirmação do usuário | aplicar somente com autorização explícita |

## 6. Rollback

Tudo é **aditivo**: tabelas, funções e bucket novos com prefixo `diagnosis_`.
Reverter = esconder o menu (feature flag `diagnosis_module_installations.is_active`)
e, se necessário, rodar `supabase/rollback/diagnostico_situacional_rollback.sql`
(remove só objetos `diagnosis_*`, o bucket vazio e o cartão do Marketplace).
Nenhuma tabela existente é alterada além de **inserções** em `permission_catalog`
e `marketplace_tools`.
