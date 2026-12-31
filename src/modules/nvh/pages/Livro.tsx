import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileDown, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { lerLivro, POR_PAGINA, useAcao, useLivro, useNvh, useResumoLivro, type FiltroLivro } from "../api";
import { ImportarDialog, LinhaDialog } from "../components/LivroDialogs";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha, Lista, Selo, Vazio } from "../components/ui";
import { EVOLUCOES, paraPlanilha, type LinhaLivro, type Livro as TipoLivro, COLUNAS_LIVRO, SETORES } from "../lib/livro";
import { SEXO } from "../lib/listas";
import { Filtros } from "../components/filtros";
import { exportarPdf } from "../lib/pdf";
import { br, hoje, nomeSemana, semanaDe, semanasDoAno } from "../lib/semana";

const opcoesDoCampo = (k: string) => (COLUNAS_LIVRO.trauma.find((c) => c.k === k)?.opcoes ?? []).map((o) => [o, o] as [string, string]);
const MESES = "Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro".split(" ");
const TOM = { "Óbito": "vermelho", Internado: "azul", "Transferência": "ambar", Alta: "verde" } as Record<string, "vermelho" | "azul" | "ambar" | "verde">;

export default function Livro({ livro }: { livro: TipoLivro }) {
  const { pode, hospitalId, hospitalName } = useNvh();
  const [sp, setSp] = useSearchParams();
  const ano = Number(sp.get("ano")) || semanaDe(hoje()).ano, pagina = Number(sp.get("pg")) || 0;
  const filtro = (x: Record<string, string>) => setSp((a) => { const n = new URLSearchParams(a); if (!("pg" in x)) n.delete("pg"); for (const [k, v] of Object.entries(x)) if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const [busca, setBusca] = useState(sp.get("q") ?? "");
  useEffect(() => { if (busca === (sp.get("q") ?? "")) return; const t = setTimeout(() => filtro({ q: busca }), 350); return () => clearTimeout(t); }); // procura depois que a pessoa para de digitar
  const ver = sp.get("ver") ?? "";
  const f: FiltroLivro = { ano, semana: Number(sp.get("se")) || undefined, mes: Number(sp.get("mes")) || undefined, agravo: sp.get("agravo") || undefined, evolucao: sp.get("evolucao") || undefined, setor: sp.get("setor") || undefined, sexo: sp.get("sexo") || undefined, internado: sp.get("internado") || undefined, chegada: sp.get("chegada") || undefined, busca: sp.get("q") || undefined, revisar: ver === "semdata", excluidos: ver === "retiradas" };
  const q = useLivro(livro, f, pagina), resumo = useResumoLivro(livro, ano);
  const [ed, setEd] = useState<LinhaLivro | null | undefined>();
  const [imp, setImp] = useState(false);
  const agravos = useMemo(() => { const m = new Map<string, number>(); for (const [, , a, n] of resumo.data ?? []) m.set(a, (m.get(a) ?? 0) + n); return [...m].sort((a, b) => b[1] - a[1]); }, [resumo.data]);
  const titulo = livro === "agravos" ? "Livro de agravos" : "Trauma";
  const recorte = [f.semana ? nomeSemana({ ano, semana: f.semana }) : f.mes ? `${MESES[f.mes - 1]}/${ano}` : String(ano), f.agravo, f.evolucao === "-" ? "Sem evolução" : f.evolucao, f.setor, f.sexo && SEXO.find(([c]) => c === f.sexo)?.[1], f.chegada && `chegada: ${f.chegada}`, f.internado && `internação: ${f.internado}`].filter(Boolean).join(" · ");
  const arquivo = `${livro}-${[ano, f.semana && `se${f.semana}`, f.mes && `mes${f.mes}`].filter(Boolean).join("-")}`;
  const exportar = useAcao(async (tipo: "xlsx" | "pdf") => {
    const linhas = (await lerLivro(hospitalId!, livro, f)).reverse(); // na planilha, a mais antiga vem primeiro
    if (!linhas.length) throw new Error("Nada para exportar com estes filtros.");
    if (tipo === "xlsx") return baixar(criarXlsx([{ nome: livro === "agravos" ? "Anual" : "Trauma", linhas: paraPlanilha(livro, linhas) }]), `${arquivo}.xlsx`);
    if (linhas.length > 3000) throw new Error("São mais de 3.000 linhas: escolha uma semana ou um mês para o PDF, ou use a planilha.");
    await exportarPdf({ hospitalId: hospitalId!, hospitalName, titulo: `${titulo}: ${recorte}`, arquivo: `${arquivo}.pdf`, recibo: livro === "agravos",
      colunas: ([["Data", 7], ["Paciente", 22], ["BAM/Pront.", 9], ["Idade", 5], ["Sexo", 4], [livro === "agravos" ? "Agravo" : "Ocorrência", 22], ["Município", 11], [livro === "agravos" ? "Evolução" : "Internação", 9], ["Observação", 16]] as [string, number][]).map(([title, weight]) => ({ title, weight })),
      linhas: linhas.map((l) => [br(l.data), l.paciente, l.prontuario ?? "", l.idade ?? "", l.sexo ?? "", l.agravo, l.municipio ?? "", (livro === "agravos" ? l.evolucao : l.dados.internado) ?? "", l.observacao ?? ""]) });
  });
  const total = q.data?.total ?? 0, paginas = Math.ceil(total / POR_PAGINA);
  const temFiltro = [...sp.keys()].some((k) => k !== "ano" && k !== "pg");
  return (
    <NvhShell titulo={titulo} descricao={livro === "agravos" ? "Uma linha por notificação. As fichas do SINAN entram sozinhas" : "Atendimentos do trauma: trânsito, quedas e agressões"}
      acoes={<>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" disabled={!total || exportar.isPending}><FileDown className="mr-1 h-4 w-4" />{exportar.isPending ? "Gerando…" : "Exportar"}</Button></DropdownMenuTrigger>
          <DropdownMenuContent><DropdownMenuItem onClick={() => exportar.mutate("xlsx")}>Planilha (mesmas colunas)</DropdownMenuItem><DropdownMenuItem onClick={() => exportar.mutate("pdf")}>PDF</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        {pode("edit") && <><Button variant="outline" onClick={() => setImp(true)}><Upload className="mr-1 h-4 w-4" />Importar planilha</Button><Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Incluir</Button></>}
      </>}>
      <Filtros algum={temFiltro} limpar={() => { setBusca(""); setSp({ ano: String(ano) }, { replace: true }); }}>
        <Lista valor={String(ano)} vazio="Ano" opcoes={Array.from({ length: 6 }, (_, i) => String(semanaDe(hoje()).ano + 1 - i)).concat(String(ano)).filter((a, i, l) => l.indexOf(a) === i).map((a) => [a, a] as [string, string])} onChange={(v) => filtro({ ano: v, se: "" })} />
        {livro === "agravos" ? <Lista valor={sp.get("se")} vazio="Todas as semanas" opcoes={semanasDoAno(ano).map((s) => [String(s.semana), `SE ${String(s.semana).padStart(2, "0")} (${br(s.inicio).slice(0, 5)})`] as [string, string])} onChange={(v) => filtro({ se: v, mes: "" })} />
          : <Lista valor={sp.get("mes")} vazio="Ano inteiro" opcoes={MESES.map((m, i) => [String(i + 1), m] as [string, string])} onChange={(v) => filtro({ mes: v })} />}
        <Lista valor={sp.get("agravo")} vazio={livro === "agravos" ? "Todos os agravos" : "Todas as ocorrências"} opcoes={agravos.map(([a, n]) => [a, `${a} (${n.toLocaleString("pt-BR")})`] as [string, string])} onChange={(v) => filtro({ agravo: v })} />
        {livro === "agravos" ? <Lista valor={sp.get("evolucao")} vazio="Evolução" opcoes={[...EVOLUCOES.map((e) => [e, e] as [string, string]), ["-", "Sem evolução"]]} onChange={(v) => filtro({ evolucao: v })} /> : <>
          <Lista valor={sp.get("chegada")} vazio="Como chegou" opcoes={opcoesDoCampo("chegada")} onChange={(v) => filtro({ chegada: v })} />
          <Lista valor={sp.get("internado")} vazio="Internação" opcoes={opcoesDoCampo("internado")} onChange={(v) => filtro({ internado: v })} /></>}
        {livro === "agravos" && <Lista valor={sp.get("setor")} vazio="Todos os setores" opcoes={SETORES.map((s) => [s, s] as [string, string])} onChange={(v) => filtro({ setor: v })} />}
        <Lista valor={sp.get("sexo")} vazio="Todos os sexos" opcoes={SEXO} onChange={(v) => filtro({ sexo: v })} />
        <Lista valor={ver} vazio="No livro" opcoes={[["semdata", "Sem data"], ["retiradas", "Retiradas"]]} onChange={(v) => filtro({ ver: v })} />
        <Input className="col-span-2 sm:col-span-1" aria-label="Buscar no livro" placeholder="Nome ou prontuário" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </Filtros>
      {q.isError ? <Falha erro={q.error as Error} tentar={() => q.refetch()} /> : !q.data ? <Carregando /> : !total ? <Vazio titulo={temFiltro ? "Nada com estes filtros" : `O livro de ${ano} está vazio`} texto={temFiltro ? undefined : "Importe a planilha que o núcleo já usa ou inclua a primeira linha."} /> : (
        <div className={`overflow-x-auto rounded-xl border bg-card ${q.isPlaceholderData ? "opacity-60" : ""}`}>
          <table className="w-full min-w-[52rem] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground"><tr>{["SE", "Data", "Paciente", livro === "agravos" ? "Agravo" : "Ocorrência", livro === "agravos" ? "Setor" : "Chegada", livro === "agravos" ? "Evolução" : "Internação", "Observação", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">{q.data.linhas.map((l) => { const fim = livro === "agravos" ? l.evolucao : l.dados.internado; return (
              <tr key={l.id}>
                <td className="px-3 py-2 tabular-nums">{l.epi_week}</td>
                <td className="whitespace-nowrap px-3 py-2">{l.data ? br(l.data) : <Selo tom="ambar">Sem data</Selo>}</td>
                <td className="px-3 py-2"><span className="font-medium">{l.paciente}</span><span className="block text-xs text-muted-foreground">{[l.prontuario, l.idade && `${l.idade}${/^\d+$/.test(l.idade) ? " anos" : ""}`, l.sexo, l.municipio].filter(Boolean).join(" · ")}</span></td>
                <td className="px-3 py-2">{l.agravo}{l.notification_id && <span className="ml-1.5"><Selo tom="azul">SINAN</Selo></span>}</td>
                <td className="px-3 py-2">{livro === "agravos" ? l.setor : l.dados.chegada}</td>
                <td className="px-3 py-2">{fim && (livro === "agravos" ? <Selo tom={TOM[fim] ?? "cinza"}>{fim}</Selo> : fim)}</td>
                <td className="max-w-56 truncate px-3 py-2" title={l.observacao ?? undefined}>{l.observacao}</td>
                <td className="px-3 py-2 text-right"><Button size="sm" variant="ghost" onClick={() => setEd(l)}>Abrir</Button></td>
              </tr>); })}</tbody>
          </table>
        </div>)}
      {total > 0 && <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{total.toLocaleString("pt-BR")} linha(s) · {recorte}</span>
        {paginas > 1 && <span className="flex items-center gap-1"><Button size="icon" variant="outline" aria-label="Página anterior" disabled={!pagina} onClick={() => filtro({ pg: pagina > 1 ? String(pagina - 1) : "" })}><ChevronLeft className="h-4 w-4" /></Button>{pagina + 1} de {paginas}<Button size="icon" variant="outline" aria-label="Próxima página" disabled={pagina + 1 >= paginas} onClick={() => filtro({ pg: String(pagina + 1) })}><ChevronRight className="h-4 w-4" /></Button></span>}</div>}
      {ed !== undefined && <LinhaDialog key={ed?.id ?? "nova"} livro={livro} linha={ed} onFechar={() => setEd(undefined)} />}
      {imp && <ImportarDialog livro={livro} onFechar={(a) => { setImp(false); if (a) filtro({ ano: String(a), se: "", mes: "" }); }} />}
    </NvhShell>
  );
}
