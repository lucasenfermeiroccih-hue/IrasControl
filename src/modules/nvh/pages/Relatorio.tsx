import { useMemo, useState } from "react";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { baixar, criarXlsx, type Aba } from "@/modules/situational-diagnosis/lib/xlsx";
import { useAcao, useNvh, usePainelDados, usePainelLivro } from "../api";
import { Filtros } from "../components/filtros";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista } from "../components/ui";
import { useFiltros } from "../components/useFiltros";
import { linhasDe } from "../lib/areas";
import { porFonte, somaBusca } from "../lib/busca";
import { contar, type Filtros as Escolha } from "../lib/painel";
import { imprimirPronto } from "../lib/imprimir";
import { letalidade, porAgravo, recorteDe, RECORTES, ultimoMes } from "../lib/relatorio";
import { resumoPdf, type Bloco } from "../lib/resumoPdf";
import { br, hoje } from "../lib/semana";
import { indicadores } from "../lib/visao";

const SEM: Escolha = {}, OBITO: Escolha = { evolucao: "Óbito" }; // o mesmo resumo do painel, contado pela data
const nBr = (n: number) => n.toLocaleString("pt-BR");
export default function Relatorio() {
  const { hospitalId, hospitalName } = useNvh(), { v, set } = useFiltros(), h = hoje(), padrao = ultimoMes(h);
  const r = RECORTES.some(([k]) => k === v("r")) ? v("r") : padrao.r, ano = /^\d{4}$/.test(v("ano")) ? Number(v("ano")) : padrao.ano, rec = recorteDe(r, ano);
  const agravos = usePainelLivro("agravos", rec.de, rec.ate, SEM, true), mortes = usePainelLivro("agravos", rec.de, rec.ate, OBITO, true), trauma = usePainelLivro("trauma", rec.de, rec.ate, SEM, true), dados = usePainelDados();
  const [texto, setTexto] = useState("");
  const fontes = [agravos, mortes, trauma, dados], falha = fontes.find((q) => q.isError);
  const blocos = useMemo<Bloco[] | null>(() => {
    // com o período trocado, a resposta anterior ainda está na tela: não serve para o relatório novo
    if (!agravos.data || !mortes.data || !trauma.data || !dados.data || [agravos, mortes, trauma].some((q) => q.isPlaceholderData)) return null;
    const { de, ate } = rec, ls = linhasDe(dados.data, dados.dataUpdatedAt, h), a = porAgravo(agravos.data, mortes.data), t = porAgravo(trauma.data);
    const conta = (k: keyof typeof ls) => contar(ls[k], de, ate, {});
    const busca = dados.data.busca.filter((b) => b.data >= de && b.data <= ate), b = somaBusca(busca), gal = conta("gal"), sem = conta("semanas");
    const grupo = (c: ReturnType<typeof conta>, k: string) => (c.grupos[k] ?? []).map(([x, n]) => [x, nBr(n)]);
    return [
      { titulo: "Resumo", pares: [["Notificações no livro", nBr(agravos.data.total)], ["Óbitos entre os notificados", nBr(mortes.data.total)], ["Fichas do SINAN no sistema", nBr(conta("sinan").total)], ["Exames enviados ao LACEN", nBr(gal.total)],
        ["Atendimentos do trauma", nBr(trauma.data.total)], ["Fichas de acidente de trânsito", nBr(conta("transito").total)], ["Atendimentos antirrábicos", nBr(conta("antirrabico").total)], ["Dias com busca ativa", nBr(b.dias)]] },
      { titulo: "Morbidade e mortalidade por agravo", colunas: [["Agravo", 55], ["Notificações", 15], ["Óbitos", 15], ["Óbitos / casos", 15]], linhas: a.map((l) => [l.agravo, nBr(l.casos), nBr(l.obitos), letalidade(l)]), vazio: "Nenhuma notificação no período." },
      { titulo: "Prazos e indicadores", colunas: [["Indicador", 42], ["Resultado", 16], ["Detalhe", 42]], linhas: indicadores(ls, de, ate, dados.data.busca, h).map((i) => [i.titulo, i.valor, i.detalhe]) },
      { titulo: "Busca ativa por lugar", colunas: [["Lugar", 36], ["Buscas", 16], ["Vistos", 16], ["Suspeitos", 16], ["Notificados", 16]], linhas: porFonte(busca).map((x) => [x.fonte, nBr(x.rodadas), nBr(x.revisados), nBr(x.achados), nBr(x.notificados)]), vazio: "Nenhuma busca ativa registrada no período." },
      { titulo: "Exames do LACEN", colunas: [["Exame", 75], ["Total", 25]], linhas: grupo(gal, "exame"), vazio: "Nenhum exame no período." },
      { titulo: "Atendimentos do trauma por ocorrência", colunas: [["Ocorrência", 75], ["Total", 25]], linhas: t.map((l) => [l.agravo, nBr(l.casos)]), vazio: "Nenhum atendimento no período." },
      { titulo: "Semanas epidemiológicas", colunas: [["Situação", 75], ["Semanas", 25]], linhas: grupo(sem, "situacao"), vazio: "Nenhuma semana no período." },
    ];
  }, [agravos.data, mortes.data, trauma.data, agravos.isPlaceholderData, mortes.isPlaceholderData, trauma.isPlaceholderData, dados.data, dados.dataUpdatedAt, rec.de, rec.ate, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const nome = `relatorio-nvh-${ano}-${r}`, titulo = `Relatório do NVH: ${rec.nome}`;
  const pdf = useAcao(async (imprimir: boolean) => {
    const bytes = await resumoPdf({ hospitalId: hospitalId!, hospitalName, titulo, aviso: `${br(rec.de)} a ${br(rec.ate)} · só contagens, sem dados pessoais`, blocos: [...blocos!, ...(texto.trim() ? [{ titulo: "Análise e providências", texto: texto.trim() }] : [])] });
    if (imprimir) await imprimirPronto({ bytes, nome: `${nome}.pdf`, titulo }); else baixar(bytes, `${nome}.pdf`, "application/pdf");
  });
  const planilha = () => baixar(criarXlsx(blocos!.map((b): Aba => ({ nome: b.titulo, linhas: b.pares ? [["Item", "Total"], ...b.pares.map(([k, x]) => [k, Number(x.replace(/\./g, ""))])] : [b.colunas!.map(([t]) => t), ...(b.linhas ?? []).map((l) => l.map((x, i) => (i && /^\d{1,3}(\.\d{3})*$/.test(x) ? Number(x.replace(/\./g, "")) : x)))] }))), `${nome}.xlsx`);
  const incompleto = rec.ate >= h, semData = (agravos.data?.sem_data ?? 0) + (trauma.data?.sem_data ?? 0);
  return (
    <NvhShell titulo="Relatório do núcleo" descricao="Mensal, quadrimestral ou anual, pronto para a direção e para a Secretaria. Só números, sem nome de paciente"
      acoes={<><Button variant="outline" disabled={!blocos} onClick={planilha}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha</Button><Button variant="outline" disabled={!blocos || pdf.isPending} onClick={() => pdf.mutate(false)}><FileDown className="mr-1 h-4 w-4" />PDF</Button><Button disabled={!blocos || pdf.isPending} onClick={() => pdf.mutate(true)}><Printer className="mr-1 h-4 w-4" />Imprimir</Button></>}>
      <Filtros>
        <Lista valor={r} vazio="Período" opcoes={RECORTES} onChange={(x) => x && set({ r: x, ano: String(ano) })} />
        <Lista valor={String(ano)} vazio="Ano" opcoes={Array.from({ length: 6 }, (_, i) => String(Number(h.slice(0, 4)) - i)).map((a) => [a, a] as [string, string])} onChange={(x) => x && set({ ano: x, r })} />
      </Filtros>
      <p className="text-sm text-muted-foreground">{br(rec.de)} a {br(rec.ate)}{incompleto && ". Este período ainda não terminou: os números vão mudar"}{semData > 0 && `. ${nBr(semData)} ${semData === 1 ? "linha do livro está sem data e não entra" : "linhas dos livros estão sem data e não entram"} em nenhum relatório`}</p>
      {falha ? <Falha erro={falha.error as Error} tentar={() => fontes.forEach((q) => q.isError && void q.refetch())} /> : !blocos ? <Carregando /> : <>
        <div className="grid items-start gap-4 lg:grid-cols-2">{blocos.map((b, i) => (
          <section key={b.titulo} className={i < 3 ? "min-w-0 rounded-xl border bg-card p-4 lg:col-span-2" : "min-w-0 rounded-xl border bg-card p-4"}><h2 className="mb-2 font-semibold">{b.titulo}</h2>
            {b.pares ? <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">{b.pares.map(([k, x]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="num-display text-2xl">{x}</dd></div>)}</dl>
              : !b.linhas?.length ? <p className="text-sm text-muted-foreground">{b.vazio}</p>
                : <div className="max-h-96 overflow-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground">{b.colunas!.map(([t]) => <th key={t} scope="col" className="py-1.5 pr-3 font-medium">{t}</th>)}</tr></thead><tbody>{b.linhas.map((l) => <tr key={l[0]} className="border-b last:border-0">{l.map((x, j) => <td key={j} className={j ? "py-1.5 pr-3 tabular-nums" : "py-1.5 pr-3 font-medium"}>{x}</td>)}</tr>)}</tbody></table></div>}
          </section>))}</div>
        <section className="rounded-xl border bg-card p-4"><CampoForm rotulo="Análise e providências" para="rl-tx" dica="Sai no fim do PDF. Não fica guardado no sistema: escreva e gere o PDF em seguida. Não escreva nome de paciente"><Textarea id="rl-tx" rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} /></CampoForm></section>
      </>}
    </NvhShell>
  );
}
