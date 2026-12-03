# Relatório de importação — modelo HGNI (Diagnóstico Situacional)

Gerado em 03/12/2026 num PostgreSQL 16 local com as três migrações do módulo
e os stubs do Supabase (`supabase/tests/diagnostico`). **Nada foi gravado em
produção.** O mesmo resultado é conferido automaticamente pelo teste
`supabase/tests/diagnostico/10_teste_importacao.sql`.

## Origem

| Item | Valor |
|---|---|
| Planilha | `CHECKLIST_MESTRE_DIAGNOSTICO_SITUACIONAL_HGNI.xlsx` (abas `01_SETORES`, `02_CHECKLIST_MESTRE`, `03_COLETA`) |
| Conversão | `scripts/diagnostico/gerar-modelo-hgni.py` → `src/modules/situational-diagnosis/data/modelo-hgni.json` |
| Formato | `iras-control/diagnosis-template@1` |
| Modelo | `HGNI-DS`, versão 1 |
| Função | `diagnosis_import_template(payload, hospital, publicar)` — tudo ou nada |

O `SEED_MODELO_HGNI_DIAGNOSTICO.json` citado na especificação não veio no
pacote; o JSON foi gerado da planilha sem acrescentar conteúdo. Criticidade
e peso vêm da planilha (Crítica → peso 3, Alta → peso 2). Nenhum requisito do
HGNI marca evidência obrigatória (a coluna não existe na planilha); o
coordenador pode marcar numa nova versão.

## Resultado

| Entidade | 1ª importação | 2ª importação (mesmo arquivo) |
|---|---|---|
| Domínios | 20 inseridos | 20 ignorados |
| Setores sugeridos | 50 inseridos | 50 ignorados |
| Grupos de aplicabilidade | 27 inseridos | 27 ignorados |
| Requisitos | 145 inseridos (57 críticos, 88 altos) | 145 ignorados |
| Combinações setor × requisito | **3.775** | 3.775 (igual à aba `03_COLETA`) |
| Modelo | inserido e publicado | "já publicado", mesmo id |

A segunda importação não grava nada (idempotente). Importar o mesmo código e
versão com **conteúdo diferente** é recusado com a mensagem "importe como
nova versão" — o modelo publicado não muda.

Validações que recusam o arquivo inteiro antes de gravar: formato, código e
nome do modelo, domínio/setor/requisito/grupo duplicado, requisito sem
pergunta, criticidade inválida, peso incompatível com a criticidade, domínio
inexistente e grupo de aplicabilidade inexistente.

## Requisitos por domínio

| Código | Domínio | Requisitos | Críticos | Altos |
|---|---|---:|---:|---:|
| D01 | Governança e conformidade | 8 | 2 | 6 |
| D02 | Pessoas e capacidade | 8 | 0 | 8 |
| D03 | Infraestrutura física | 10 | 3 | 7 |
| D04 | Utilidades e engenharia | 8 | 5 | 3 |
| D05 | Segurança do paciente | 10 | 6 | 4 |
| D06 | Processos assistenciais | 10 | 0 | 10 |
| D07 | Prevenção e controle de infecção | 8 | 7 | 1 |
| D08 | Medicamentos e farmácia | 7 | 2 | 5 |
| D09 | Diagnóstico e apoio terapêutico | 6 | 5 | 1 |
| D10 | Centro cirúrgico e CME | 8 | 6 | 2 |
| D11 | Higiene e limpeza | 14 | 5 | 9 |
| D12 | Resíduos e meio ambiente | 7 | 3 | 4 |
| D13 | Nutrição e dietética | 6 | 3 | 3 |
| D14 | Roupas e enxoval | 4 | 1 | 3 |
| D15 | Saúde e segurança ocupacional | 6 | 2 | 4 |
| D16 | Emergência, incêndio e desastres | 5 | 4 | 1 |
| D17 | Informação, dados e privacidade | 5 | 2 | 3 |
| D18 | Experiência, acesso e direitos | 5 | 0 | 5 |
| D19 | Suprimentos e logística | 5 | 1 | 4 |
| D20 | Desempenho e melhoria | 5 | 0 | 5 |
| | **Total** | **145** | **57** | **88** |

## Setores e combinações por macrogrupo

| Macrogrupo | Setores | Combinações |
|---|---:|---:|
| Acesso e fluxo | 2 | 112 |
| Administrativo | 3 | 168 |
| Apoio | 14 | 977 |
| Apoio diagnóstico-terapêutico | 7 | 563 |
| Assistencial | 14 | 1.286 |
| Ensino | 1 | 56 |
| Governança | 7 | 483 |
| Infraestrutura | 2 | 130 |
| **Total** | **50** | **3.775** |

## Grupos de aplicabilidade

Cada código da planilha corresponde sempre ao mesmo conjunto de setores na
aba `03_COLETA`; a regra guardada é `{"sector_codes": [...]}`.

| Grupo | Requisitos | Setores |
|---|---:|---:|
| TODOS | 56 | 50 |
| ASSISTENCIAL | 18 | 14 |
| ASSISTENCIAL_APOIO | 12 | 29 |
| GOV_ASSIST | 8 | 7 |
| ENG_APOIO | 5 | 20 |
| FARM | 5 | 1 |
| CIRURGICO | 4 | 4 |
| DIAG | 4 | 4 |
| NUT | 4 | 1 |
| ASSISTENCIAL_FARM | 3 | 15 |
| CME | 3 | 1 |
| LAV_HOT_ASSIST | 3 | 2 |
| SUPR_ASSIST | 3 | 4 |
| ASSISTENCIAL_ENG | 2 | 19 |
| SUPR | 2 | 4 |
| TI_GOV | 2 | 8 |
| CIRURGICO_CME, CME_CIRURGICO, FARM_GOV, HEMO_ASSIST, IMG, LAV_HOT, LIMPEZA_GOV, NUT_ASSIST, NUT_ENG, RES_ENG, RES_GOV | 1 cada | 1 a 9 |

## Piloto (UTI, Emergência, Higiene e Limpeza)

O teste `20_teste_ciclo_fluxo.sql` cria um ciclo piloto com UTI 1,
Emergência/Trauma e Higiene e Limpeza, gera os itens (igual às combinações
da planilha para esses três setores), percorre coleta → revisão → validação
→ planos → encerramento e confere isolamento entre hospitais e setores.
