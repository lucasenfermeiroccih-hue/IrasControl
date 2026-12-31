import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Ambulance, BookOpen, CalendarDays, Car, FileText, FlaskConical, Sparkles, Syringe, type LucideIcon } from "lucide-react";
import { Icone3D } from "@/components/Icone3D";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useAcao, useNvh, usePainelDados, usePainelLivro } from "../api";
import { GraficoTempo } from "../components/GraficoTempo";
import { Carregando, NvhShell } from "../components/NvhShell";
import { useFiltros } from "../components/useFiltros";
import { Filtros as LinhaFiltros } from "../components/filtros";
import { CampoForm, Falha, Lista, Texto } from "../components/ui";
import { AREAS, linhasDe, PESSOA, type AreaId, type AreaLocal } from "../lib/areas";
import { contar, periodo, PERIODOS, serie, umAnoAntes, type Contas, type Filtros } from "../lib/painel";
import { br, diasEntre, hoje, nomeSemana, semanaDe, somaDias } from "../lib/semana";
import { faixas, indicadores, janelaAnterior, pendentes, recortar, variacao } from "../lib/visao";
import { usePendencias } from "../usePendencias";
import { ListaPendencias } from "./Conferencia";

interface Analise { resumo: string; alertas: string[]; sugestoes: string[]; limitacoes: string }
const SEM: Filtros = {}; // as semanas não têm paciente
const nBr = (n: number) => n.toLocaleString("pt-BR");
const CARA: Record<AreaId, [LucideIcon, number]> = { livro: [BookOpen, 158], sinan: [FileText, 199], gal: [FlaskConical, 262], trauma: [Ambulance, 24], transito: [Car, 42], antirrabico: [Syringe, 340], semanas: [CalendarDays, 222] };

export default function Painel() {
  const { pode } = useNvh();
  return <NvhShell painel titulo="Painel do NVH" descricao={`Todas as áreas do núcleo · ${nomeSemana(semanaDe(hoje()))} em andamento`}><Numeros />{pode("view") && <Nucleo />}</NvhShell>;
}

/** Só números: é o que a direção vê. */
function Numeros() {
  const { pode } = useNvh(), nucleo = pode("view"), h = hoje();
  const { v, set, um } = useFiltros(), p = v("p") || "30d", [de, fim] = periodo(p, h, v("de"), v("ate")), ate = fim > h ? h : fim, [da, aa] = janelaAnterior(de, ate), n = diasEntre(de, ate) + 1;
  const chave = PESSOA.map(([k]) => v(`f_${k}`)).join("\u0000");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useMemo<Filtros>(() => Object.fromEntries(PESSOA.map(([k]) => [k, v(`f_${k}`)]).filter(([, x]) => x)), [chave]);
  const s = semanaDe(h), ini = somaDias(s.inicio, -77);
  const livro = usePainelLivro("agravos", de, ate, f, true), livroA = usePainelLivro("agravos", da, aa, f, true), trauma = usePainelLivro("trauma", de, ate, f, true), traumaA = usePainelLivro("trauma", da, aa, f, true);
  // uma semana de folga de cada lado: a mesma semana epidemiológica muda de data de um ano para o outro
  const doze = usePainelLivro("agravos", ini, s.fim, f, true), dozeA = usePainelLivro("agravos", somaDias(umAnoAntes(ini), -7), somaDias(umAnoAntes(s.fim), 7), f, true), dados = usePainelDados();
  const linhas = useMemo(() => (dados.data ? linhasDe(dados.data, dados.dataUpdatedAt, hoje()) : null), [dados.data, dados.dataUpdatedAt]);
  const semanas = useMemo(() => (doze.data && dozeA.data ? serie(doze.data.dias, ini, s.fim, "semana", dozeA.data.total ? dozeA.data.dias : undefined) : []), [doze.data, dozeA.data, ini, s.fim]);
  const fontes = [livro, livroA, trauma, traumaA, doze, dozeA, dados], falha = fontes.find((q) => q.isError);
  if (falha) return <Falha erro={falha.error as Error} tentar={() => fontes.forEach((q) => q.isError && void q.refetch())} />;
  if (!livro.data || !livroA.data || !trauma.data || !traumaA.data || !doze.data || !dozeA.data || !linhas) return <Carregando />;
  const local = (a: AreaLocal, x: string, y: string) => contar(linhas[a], x, y, a === "semanas" ? SEM : f), contas = Object.fromEntries(AREAS.map((a) => [a.id, a.id === "livro" ? [livro.data!, livroA.data!] : a.id === "trauma" ? [trauma.data!, traumaA.data!] : [local(a.id, de, ate), local(a.id, da, aa)]])) as Record<AreaId, [Contas, Contas]>;
  // opções somadas de todas as áreas; o que está escolhido continua na lista mesmo sem caso no período
  const opcoes = (k: string, ordem?: string[]) => {
    const m = new Map<string, number>(f[k] ? [[f[k], 0]] : []);
    for (const [c] of Object.values(contas)) for (const [x, y] of c.grupos[k] ?? []) m.set(x, (m.get(x) ?? 0) + y);
    return [...m.keys()].sort((a, b) => (ordem ? ordem.indexOf(a) - ordem.indexOf(b) : a.localeCompare(b, "pt-BR"))).map((x) => [x, x] as [string, string]);
  };
  const filtradas = recortar(linhas, f), pend = pendentes(filtradas, { livro: livro.data.sem_data ?? 0, trauma: trauma.data.sem_data ?? 0 }), top = (doze.data.grupos.agravo ?? []).slice(0, 7);
  const recorte = `?${new URLSearchParams({ p, ...(p === "livre" && { de, ate }), ...Object.fromEntries(Object.entries(f).map(([k, x]) => [`f_${k}`, x])) })}`;
  return (
    <div className={cn("space-y-4 transition-opacity", (livro.isPlaceholderData || trauma.isPlaceholderData) && "opacity-60")}>
      <div className="space-y-2 rounded-xl border bg-card p-3">
        <LinhaFiltros algum={Object.keys(f).length > 0} limpar={() => set(Object.fromEntries(PESSOA.map(([k]) => [`f_${k}`, ""])))}>
          <Lista valor={p} vazio="Período" opcoes={PERIODOS} onChange={(x) => set({ p: x === "30d" ? "" : x, de: x === "livre" ? de : "", ate: x === "livre" ? ate : "" })} />
          {PESSOA.map(([k, t, ordem]) => <Lista key={k} valor={f[k]} vazio={t} opcoes={opcoes(k, ordem)} onChange={um(`f_${k}`)} />)}
        </LinhaFiltros>
        {p === "livre" && <div className="grid max-w-md grid-cols-2 gap-2"><CampoForm rotulo="De" para="vg-de"><Texto id="vg-de" tipo="date" valor={v("de")} onChange={um("de")} /></CampoForm><CampoForm rotulo="Até" para="vg-ate"><Texto id="vg-ate" tipo="date" valor={v("ate")} onChange={um("ate")} /></CampoForm></div>}
        <p className="text-sm text-muted-foreground">{br(de)} a {br(ate)} · os filtros valem para todas as áreas{Object.keys(f).length > 0 && ", menos as semanas epidemiológicas"}</p>
      </div>
      <section aria-label="Áreas" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {AREAS.map((a) => {
          const [c, antes] = contas[a.id];
          const [icone, matiz] = CARA[a.id], x = pend[a.id], semana = a.id === "semanas", feitas = c.grupos.situacao?.find(([k]) => k === "Enviada")?.[1] ?? 0, partes = faixas(c.dias, de, ate), maior = Math.max(1, ...partes);
          return (
            <article key={a.id} className={cn("relative flex flex-col gap-2 rounded-2xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/50 focus-within:ring-2 focus-within:ring-ring sm:p-4", a.id === "livro" && "col-span-2")}>
              <h2 className="flex items-center gap-2 text-sm font-medium"><Icone3D icon={icone} matiz={matiz} className="!h-8 !w-8 shrink-0 !rounded-xl [&>svg]:!h-4 [&>svg]:!w-4" />
                <Link to={`/nvh/dashboards/${a.id}${recorte}`} className="min-w-0 after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">{a.titulo}</Link></h2>
              <div className="flex items-end justify-between gap-3"><p className="num-display text-3xl leading-none">{semana ? (c.total ? `${feitas} de ${c.total}` : "0") : nBr(c.total)}</p>
                {!semana && c.total > 0 && <span aria-hidden className={cn("hidden h-9 items-end gap-[2px] sm:flex", a.id === "livro" ? "w-1/2" : "w-20")}>{partes.map((y, i) => <span key={i} className={cn("flex-1 rounded-t-[2px]", y ? "bg-primary" : "bg-muted")} style={{ height: y ? `${Math.max(10, (y / maior) * 100)}%` : 2 }} />)}</span>}</div>
              <p className="text-xs text-muted-foreground">{semana ? (c.total ? "semanas fechadas e enviadas" : "Nenhuma semana terminada no período") : variacao(c.total, antes.total, n)}</p>
              {x.n > 0 && (nucleo ? <Link to={x.lista} className="relative z-10 mt-auto w-fit rounded-full border border-amber-600/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium hover:underline">{x.texto}</Link> : <p className="mt-auto w-fit rounded-full border border-amber-600/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium">{x.texto}</p>)}
            </article>);
        })}
      </section>
      <section className="space-y-2"><h2 className="font-semibold">Prazos do período</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{indicadores(filtradas, de, ate, dados.data!.busca, h).map((i) => (
          <article key={i.titulo} className="relative flex flex-col gap-1.5 rounded-2xl border bg-card p-4 transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-primary/50">
            <h3 className="text-sm font-medium">{i.para === "busca" && !nucleo ? i.titulo : <Link to={i.para === "busca" ? "/nvh/busca" : `/nvh/dashboards/${i.para}${recorte}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">{i.titulo}</Link>}</h3>
            <p className={cn("num-display leading-tight", i.valor === "Sem dados" ? "text-xl text-muted-foreground" : "text-3xl")}>{i.valor}</p>
            {i.parte != null && <span aria-hidden className="block h-2 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${i.parte * 100}%` }} /></span>}
            <p className="text-sm">{i.detalhe}</p><p className="mt-auto text-xs text-muted-foreground">{i.regra}</p>
          </article>))}</div></section>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-4 lg:col-span-2"><h2 className="mb-2 font-semibold">Notificações nas últimas 12 semanas epidemiológicas</h2><GraficoTempo dados={semanas} unidade="Notificações" /></section>
        <section className="rounded-xl border bg-card p-4"><h2 className="mb-2 font-semibold">Agravos nas 12 semanas</h2>
          {top.length ? <ul className="space-y-2 text-sm">{top.map(([a, x]) => <li key={a}><span className="flex justify-between gap-2"><span className="truncate" title={a}>{a}</span><span className="font-medium tabular-nums">{nBr(x)}</span></span><span className="mt-0.5 block h-1.5 rounded bg-muted"><span className="block h-full rounded bg-primary" style={{ width: `${(x / top[0][1]) * 100}%` }} /></span></li>)}</ul> : <p className="text-sm text-muted-foreground">Sem notificações no período.</p>}
        </section>
      </div>
    </div>
  );
}

/** Pendências com nome de paciente e leitura por IA: só para o núcleo. */
function Nucleo() {
  const { hospitalId } = useNvh();
  const { itens, erro, tentar } = usePendencias();
  const criticas = (itens ?? []).filter((p) => p.nivel === "critico").length;
  const [ia, setIa] = useState<Analise | null>(null);
  const analisar = useAcao(async () => {
    const { data, error } = await supabase.functions.invoke("nvh-ai", { body: { hospital_id: hospitalId } });
    if (error) {
      const c = (error as { context?: Response }).context;
      const m = c && typeof c.json === "function" ? await c.json().catch(() => null) : null;
      throw new Error(m?.error ?? "A análise por IA não respondeu. Tente de novo em instantes.");
    }
    setIa(data as Analise);
  });
  return (
    <div className="mt-4 space-y-4">
      <section className="space-y-2"><div className="flex items-center justify-between"><h2 className="font-semibold">O que resolver primeiro{itens && itens.length > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{itens.length} {itens.length === 1 ? "pendência" : "pendências"}{criticas > 0 && `, ${criticas} ${criticas === 1 ? "crítica" : "críticas"}`}</span>}</h2><Button asChild size="sm" variant="ghost"><Link to="/nvh/conferencia">Ver tudo</Link></Button></div>
        {erro ? <Falha erro={erro} tentar={tentar} /> : !itens ? <Carregando /> : itens.length ? <ListaPendencias itens={itens.slice(0, 6)} /> : <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Nenhuma pendência.</p>}</section>
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Leitura por IA</h2><p className="text-xs text-muted-foreground">A IA recebe só contagens, sem nome, prontuário ou número do GAL.</p></div><Button variant="outline" disabled={analisar.isPending} onClick={() => analisar.mutate(undefined as never)}><Sparkles className="mr-1 h-4 w-4" />{analisar.isPending ? "Analisando…" : "Analisar"}</Button></div>
        {ia && <div className="space-y-2 text-sm"><p>{ia.resumo}</p>{ia.alertas.length > 0 && <div><p className="font-medium">Alertas</p><ul className="list-disc pl-5">{ia.alertas.map((x) => <li key={x}>{x}</li>)}</ul></div>}{ia.sugestoes.length > 0 && <div><p className="font-medium">Sugestões</p><ul className="list-disc pl-5">{ia.sugestoes.map((x) => <li key={x}>{x}</li>)}</ul></div>}<p className="text-xs text-muted-foreground">{ia.limitacoes} Conteúdo de apoio: a decisão é da equipe.</p></div>}
      </section>
    </div>
  );
}
