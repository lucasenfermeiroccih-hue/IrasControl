# Restaurar o Módulo Higiene & Logística (limpeza)

O módulo foi retirado do IRASControl em 03/12/2026 para dar lugar a um módulo
novo de limpeza. Tudo ficou guardado para poder voltar exatamente como estava.

## O que foi guardado

| Parte | Onde está |
|---|---|
| Código (17 telas, menu, rotas, dados de exemplo, fórmulas) | tag `backup/modulo-higiene-logistica` no GitHub (último estado com o módulo) e o commit da remoção `5a711e52c043` |
| Banco: 27 tabelas `hygiene_*`, chaves, índices, RLS, 81 políticas, permissões | `supabase/restauracao/modulo_higiene_logistica.sql` |
| Cartão "Higiene e Logística" do Marketplace | mesmo arquivo (no fim) |

As tabelas estavam **vazias** quando o módulo foi retirado, então não havia
registros para guardar. A tabela `hygiene_consumption_records` (auditoria de
consumo de produtos de higienização das mãos) **não** fez parte da remoção.

## Como trazer de volta

1. **Banco** — rodar `supabase/restauracao/modulo_higiene_logistica.sql`
   inteiro no SQL Editor do Supabase (ou pedir ao Claude para aplicar). Roda
   numa transação: se algo falhar, nada muda.
2. **Código** — desfazer o commit da remoção:
   ```bash
   git revert 5a711e52c04329d2132de67101224d12bbf3522a
   ```
   Isso devolve a pasta `src/modules/hygiene-logistics`, as rotas
   `/hygiene-logistics/*` em `src/App.tsx` e a seção "Módulo Higiene &
   Logística" do menu em `src/components/AppSidebar.tsx`. Se o novo módulo
   tiver mexido nesses arquivos, dá para copiar só a pasta da tag:
   `git checkout backup/modulo-higiene-logistica -- src/modules/hygiene-logistics`
   e recolocar as rotas e o menu a partir da tag.
3. Rodar os testes e o build, abrir o PR e publicar.
