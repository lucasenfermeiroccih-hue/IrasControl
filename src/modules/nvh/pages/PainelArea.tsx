/** Painel de uma área do NVH (menu Dashboards): números, evolução no tempo e quadros que também filtram. */
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileSpreadsheet, List, Printer, Sigma, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiCard3D } from "@/components/KpiCard3D";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { useAcao, useLista, useNvh, usePacientes, usePainelLivro } from "../api";
import { Filtros } from "../components/filtros";
import { useFiltros } from "../components/useFiltros";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, Texto, Vazio } from "../components/ui";
import { AREAS, linhasGal, linhasRaiva, linhasSemanas, linhasSinan, linhasTransito, type Area, type Quadro } from "../lib/areas";
import { imprimirPronto } from "../lib/imprimir";
import { contar, passoDe, periodo, PERIODOS, quantos, serie, umAnoAntes, type Contas, type Filtros as F, type Passo } from "../lib/painel";
import { resumoPdf } from "../lib/resumoPdf";
import { br, diasEntre, hoje } from "../lib/semana";

const nBr = (n: number) => n.toLocaleString("pt-BR");
const pct = (n: number, t: number) => (t ? `${((n / t) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "0%");
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function PainelArea() {
  const { area: id } = useParams(), area = AREAS.find((a) => a.id === id);
  if (!area) return <NvhShell titulo="Painel não encontrado"><Vazio titulo="Este painel não existe" texto="Escolha um painel em Dashboards, no menu ao lado." /></NvhShell>;
  return <NvhShell titulo={`Painel: ${area.titulo}`} descricao={area.descricao} acoes={<Button asChild variant="outline"><Link to={area.lista}><List className="mr-1 h-4 w-4" />Abrir a lista</Link></Button>}><Corpo key={area.id} area={area} /></NvhShell>;
}

/** Junta a área à sua fonte: o livro é contado no servidor, o resto na tela. */
function useContas(area: Area, de: string, ate: string, f: F) {
  const h = hoje(), livro = area.id === "livro" || area.id === "trauma", a1 = umAnoAntes(de), b1 = umAnoAntes(ate);
  const agora = usePainelLivro(area.id === "trauma" ? "trauma" : "agravos", de, ate, f, livro), antes = usePainelLivro(area.id === "trauma" ? "trauma" : "agravos", a1, b1, f, livro);
  const pac = usePacientes(), nots = useLista("nvh_notifications", area.id === "sinan"), ams = useLista("nvh_samples", area.id === "gal"), tra = useLista("nvh_traffic", area.id === "transito"),
    rai = useLista("nvh_rabies", area.id === "antirrabico"), sem = useLista("nvh_weeks", area.id === "semanas");
  const fonte = { livro: agora, trauma: agora, sinan: nots, gal: ams, transito: tra, antirrabico: rai, semanas: sem }[area.id];
  const local = useMemo<[Contas, Contas] | null>(() => {
    if (livro || !pac.data) return null;
    const m = new Map(pac.data.map((p) => [p.id, p]));
    const linhas = area.id === "sinan" ? nots.data && linhasSinan(nots.data, m) : area.id === "gal" ? ams.data && linhasGal(ams.data, m, h) : area.id === "transito" ? tra.data && linhasTransito(tra.data, m)
      : area.id === "antirrabico" ? rai.data && linhasRaiva(rai.data, m, h) : sem.data && linhasSemanas(sem.data, a1, ate, h);
    return linhas ? [contar(linhas, de, ate, f), contar(linhas, a1, b1, f)] : null;
  }, [livro, area.id, pac.data, nots.data, ams.data, tra.data, rai.data, sem.data, de, ate, a1, b1, f, h]);
  const falha = [fonte, ...(livro ? [antes] : [pac])].find((q) => q.isError);
  return { contas: livro ? agora.data : local?.[0], antes: livro ? antes.data : local?.[1], atualizando: livro && (agora.isPlaceholderData || antes.isPlaceholderData), erro: falha?.error as Error | undefined, tentar: () => { void fonte.refetch(); if (livro) void antes.refetch(); else void pac.refetch(); } };
}

function Corpo({ area }: { area: Area }) {
  const { hospitalId, hospitalName } = useNvh();
  const { v, set, um } = useFiltros();
  const p = v("p") || "12m", [de, ate] = periodo(p, hoje(), v("de"), v("ate"));
  const chave = area.quadros.map(([k]) => v(`f_${k}`)).join("\u0000");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useMemo<F>(() => Object.fromEntries(area.quadros.map(([k]) => [k, v(`f_${k}`)]).filter(([, x]) => x)), [area, chave]);
  const alternar = (k: string, x: string) => set({ [`f_${k}`]: f[k] === x ? "" : x });
  const limpar = () => set(Object.fromEntries(area.quadros.map(([k]) => [`f_${k}`, ""])));
  const { contas: c, antes, atualizando, erro, tentar } = useContas(area, de, ate, f);
  const dias = diasEntre(de, ate) + 1, [passo, setPasso] = useState<Passo | null>(null), usa = passo ?? (area.id === "semanas" ? "mes" : passoDe(dias));
  const dados = useMemo(() => (c ? serie(c.dias, de, ate, usa) : []), [c, de, ate, usa]);
  const recorte = [`${br(de)} a ${br(ate)}`, ...area.quadros.filter(([k]) => f[k]).map(([k, t]) => `${t}: ${f[k]}`)].join(" · ");
  const opcoes = ([k, , ordem]: Quadro) => { const g = c?.grupos[k] ?? []; return ordem ? [...g].sort((a, b) => ordem.indexOf(a[0]) - ordem.indexOf(b[0])) : g; };
  const nome = `painel-${area.id}-${de}-a-${ate}`;
  const imprimir = useAcao(async () => imprimirPronto({ nome: `${nome}.pdf`, titulo: area.titulo, bytes: await resumoPdf({ hospitalId: hospitalId!, hospitalName, titulo: `Painel: ${area.titulo}`, aviso: `${recorte} · só contagens, sem dados pessoais`,
    blocos: [{ titulo: "Resumo", pares: [[maiuscula(area.unidade), nBr(c!.total)], ["Mesmo período do ano anterior", antes ? nBr(antes.total) : ""], ...area.kpis.map((x): [string, string] => [x.rotulo, nBr(quantos(c!, f, x.k, x.v))])] },
      { titulo: "No tempo", colunas: [["Período", 60], ["Total", 40]], linhas: dados.filter((x) => x.total).map((x) => [x.nome, nBr(x.total)]) },
      ...area.quadros.map((q) => ({ titulo: q[1], colunas: [["Opção", 60], ["Total", 20], ["Parte", 20]] as [string, number][], linhas: opcoes(q).filter(([x]) => !f[q[0]] || f[q[0]] === x).slice(0, 15).map(([x, n]) => [x, nBr(n), pct(n, c!.total)]) }))] }) }));
  const planilha = () => baixar(criarXlsx([{ nome: "Painel", linhas: [[area.titulo], [recorte], [], ["Total", c!.total], ["Mesmo período do ano anterior", antes?.total ?? null], ...area.kpis.map((x) => [x.rotulo, quantos(c!, f, x.k, x.v)]), [], ["Período", "Total"], ...dados.map((x) => [x.nome, x.total]),
    ...area.quadros.flatMap((q) => [[], [q[1], "Total"], ...opcoes(q).filter(([x]) => !f[q[0]] || f[q[0]] === x)])] }]), `${nome}.xlsx`);

  const dif = c && antes?.total ? ((c.total - antes.total) / antes.total) * 100 : null;
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border bg-card p-3">
        <Filtros algum={Object.keys(f).length > 0} limpar={limpar}>
          <Lista valor={p} vazio="Período" opcoes={PERIODOS} onChange={(x) => set({ p: x === "12m" ? "" : x, de: x === "livre" ? de : "", ate: x === "livre" ? ate : "" })} />
          {area.quadros.map((q) => <Lista key={q[0]} valor={f[q[0]]} vazio={q[1]} opcoes={[...(f[q[0]] && !opcoes(q).some(([x]) => x === f[q[0]]) ? [[f[q[0]], `${f[q[0]]} (0)`] as [string, string]] : []), ...opcoes(q).map(([x, n]) => [x, `${x} (${nBr(n)})`] as [string, string])]} onChange={um(`f_${q[0]}`)} />)}
        </Filtros>
        {p === "livre" && <div className="grid max-w-md grid-cols-2 gap-2"><CampoForm rotulo="De" para="pa-de"><Texto id="pa-de" tipo="date" valor={v("de")} onChange={um("de")} /></CampoForm><CampoForm rotulo="Até" para="pa-ate"><Texto id="pa-ate" tipo="date" valor={v("ate")} onChange={um("ate")} /></CampoForm></div>}
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">{br(de)} a {br(ate)}</span>
          {area.quadros.filter(([k]) => f[k]).map(([k, t]) => <button key={k} type="button" aria-label={`Tirar o filtro ${t}: ${f[k]}`} onClick={() => alternar(k, f[k])} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs">{t}: {f[k]}<X className="h-3 w-3" /></button>)}
          <span className="ml-auto flex gap-1.5"><Button size="sm" variant="outline" disabled={!c || atualizando} onClick={planilha}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha</Button><Button size="sm" variant="outline" disabled={!c || atualizando || imprimir.isPending} onClick={() => imprimir.mutate(undefined as never)}><Printer className="mr-1 h-4 w-4" />{imprimir.isPending ? "Gerando…" : "Imprimir"}</Button></span>
        </div>
      </div>
      {erro ? <Falha erro={erro} tentar={tentar} /> : !c ? <Carregando /> : (
        <div className={cn("space-y-4 transition-opacity", atualizando && "opacity-60")} aria-busy={atualizando}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard3D icon={Sigma} matiz={158} rotulo={maiuscula(area.unidade)} valor={nBr(c.total)} extra={dif == null ? "Sem dados do ano anterior" : `${dif > 0 ? "+" : ""}${dif.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% sobre ${nBr(antes!.total)} no ano anterior`} />
            {area.kpis.map((x) => { const n = quantos(c, f, x.k, x.v); return <KpiCard3D key={x.rotulo} icon={x.icon} matiz={x.matiz} rotulo={x.rotulo} valor={nBr(n)} extra={`${pct(n, c.total)} do total`} ativo={f[x.k] === x.v} alerta={!!x.alerta && n > 0} onClick={() => alternar(x.k, x.v)} />; })}
          </div>
          {!!c.sem_data && <p className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-2 text-sm">{nBr(c.sem_data)} {c.sem_data === 1 ? "linha está sem data e ficou" : "linhas estão sem data e ficaram"} de fora. <Link className="font-medium underline" to={`${area.lista}?ver=semdata`}>Corrigir no livro</Link></p>}
          {!c.total ? <Vazio titulo="Nada neste recorte" texto="Mude o período ou limpe os filtros."><Button variant="outline" onClick={() => set({ p: "", de: "", ate: "", ...Object.fromEntries(area.quadros.map(([k]) => [`f_${k}`, ""])) })}>Voltar ao início</Button></Vazio> : <>
            <section className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{maiuscula(area.unidade)} no tempo</h2>
                <div className="flex gap-1" role="group" aria-label="Agrupar por">{([["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]] as const).filter(([x]) => (x !== "dia" || dias <= 92) && (area.id !== "semanas" || x === "mes")).map(([x, r]) => <Button key={x} size="sm" variant={usa === x ? "secondary" : "ghost"} aria-pressed={usa === x} onClick={() => setPasso(x)}>{r}</Button>)}</div></div>
              <div className="h-60"><ResponsiveContainer><BarChart data={dados} margin={{ left: -16, right: 4, top: 8 }} barCategoryGap={2}><CartesianGrid vertical={false} stroke="hsl(var(--border))" /><XAxis dataKey="chave" tickFormatter={(x) => dados.find((y) => y.chave === x)?.rotulo ?? ""} tickLine={false} axisLine={false} fontSize={11} minTickGap={12} stroke="hsl(var(--muted-foreground))" /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" tickFormatter={nBr} />
                <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, color: "hsl(var(--popover-foreground))" }} itemStyle={{ color: "hsl(var(--popover-foreground))" }} labelFormatter={(_, x) => x?.[0]?.payload?.nome ?? ""} formatter={(x) => [nBr(Number(x)), maiuscula(area.unidade)]} />
                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
            </section>
            <p className="text-sm text-muted-foreground">Clique em uma linha dos quadros para filtrar o painel inteiro por ela.</p>
            <div className="gap-4 md:columns-2 xl:columns-3">{area.quadros.map((q) => <QuadroBarras key={q[0]} titulo={q[1]} linhas={opcoes(q)} escolhida={f[q[0]]} onEscolher={(x) => alternar(q[0], x)} />)}</div>
          </>}
        </div>)}
    </div>
  );
}

const CURTO = 7;
function QuadroBarras({ titulo, linhas, escolhida, onEscolher }: { titulo: string; linhas: [string, number][]; escolhida?: string; onEscolher: (v: string) => void }) {
  const [tudo, setTudo] = useState(false);
  const maior = Math.max(1, ...linhas.map(([, n]) => n)), total = linhas.reduce((s, [, n]) => s + n, 0), vis = tudo ? linhas : linhas.slice(0, CURTO);
  return (
    <section className="mb-4 break-inside-avoid rounded-xl border bg-card p-4">
      <h2 className="mb-2 font-semibold">{titulo}</h2>
      <ul className="space-y-0.5 text-sm">{vis.map(([x, n]) => (
        <li key={x}><button type="button" aria-pressed={escolhida === x} title={`${x}: ${nBr(n)} (${pct(n, total)})`} onClick={() => onEscolher(x)} className={cn("w-full rounded-md px-2 py-1 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", escolhida && escolhida !== x && "opacity-50", escolhida === x && "bg-accent")}>
          <span className="flex justify-between gap-2"><span className="truncate">{x}</span><span className="shrink-0 tabular-nums"><span className="font-medium">{nBr(n)}</span> <span className="text-xs text-muted-foreground">{pct(n, total)}</span></span></span>
          <span className="mt-0.5 block h-1.5 rounded bg-muted"><span className="block h-full rounded bg-primary" style={{ width: `${(n / maior) * 100}%` }} /></span></button></li>))}</ul>
      {linhas.length > CURTO && <Button size="sm" variant="ghost" className="mt-1 w-full" onClick={() => setTudo(!tudo)}>{tudo ? "Mostrar menos" : `Ver todos (${linhas.length})`}</Button>}
    </section>
  );
}
