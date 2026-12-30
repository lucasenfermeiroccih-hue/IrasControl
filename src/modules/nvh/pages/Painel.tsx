import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarDays, FileText, FlaskConical, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiCard3D } from "@/components/KpiCard3D";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAcao, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha } from "../components/ui";
import { atrasada, situacao } from "../lib/gal";
import { hoje, nomeSemana, semanaDe, somaDias } from "../lib/semana";
import { usePendencias } from "../usePendencias";
import { ListaPendencias } from "./Conferencia";

interface Analise { resumo: string; alertas: string[]; sugestoes: string[]; limitacoes: string }

export default function Painel() {
  return <NvhShell titulo="Painel do NVH" descricao={`${nomeSemana(semanaDe(hoje()))} em andamento`}><Corpo /></NvhShell>;
}
function Corpo() {
  const { hospitalId } = useNvh();
  const nav = useNavigate();
  const { itens, erro, tentar, notificacoes, amostras } = usePendencias();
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
  const ativas = useMemo(() => (notificacoes ?? []).filter((n) => n.status !== "cancelada"), [notificacoes]);
  const s = semanaDe(hoje());
  const serie = useMemo(() => Array.from({ length: 12 }, (_, i) => { const x = semanaDe(somaDias(s.inicio, -7 * (11 - i))); return { se: `SE ${String(x.semana).padStart(2, "0")}`, nome: nomeSemana(x), total: ativas.filter((n) => n.epi_year === x.ano && n.epi_week === x.semana).length }; }), [ativas, s.inicio]);
  const top = useMemo(() => { const m = new Map<string, number>(); const lim = somaDias(hoje(), -84); for (const n of ativas) if (n.data_notificacao >= lim) m.set(n.agravo, (m.get(n.agravo) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8); }, [ativas]);
  if (erro) return <Falha erro={erro} tentar={tentar} />;
  if (!itens) return <Carregando />;
  const criticas = itens.filter((p) => p.nivel === "critico").length;
  const abertas = (amostras ?? []).filter((a) => situacao(a) === "enviada");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard3D icon={CalendarDays} matiz={199} rotulo="Notificações na semana" valor={ativas.filter((n) => n.epi_year === s.ano && n.epi_week === s.semana).length} onClick={() => nav(`/nvh/sinan?se=${s.ano}-${s.semana}`)} />
        <KpiCard3D icon={FileText} matiz={42} rotulo="Fichas por enviar" valor={ativas.filter((n) => n.status === "rascunho" || n.status === "pronta").length} onClick={() => nav("/nvh/sinan")} />
        <KpiCard3D icon={FlaskConical} matiz={262} rotulo="Aguardando resultado" valor={abertas.length} extra={`${abertas.filter((a) => atrasada(a, hoje())).length} há mais de 15 dias`} onClick={() => nav("/nvh/gal?situacao=enviada")} />
        <KpiCard3D icon={AlertTriangle} matiz={0} rotulo="Pendências" valor={itens.length} extra={`${criticas} crítica(s)`} alerta={criticas > 0} onClick={() => nav("/nvh/conferencia")} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-4 lg:col-span-2"><h2 className="mb-2 font-semibold">Notificações por semana epidemiológica</h2>
          <div className="h-56"><ResponsiveContainer><BarChart data={serie} margin={{ left: -24, right: 4 }}><CartesianGrid vertical={false} stroke="hsl(var(--border))" /><XAxis dataKey="se" tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" /><Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, color: "hsl(var(--popover-foreground))" }} labelFormatter={(_, p) => p?.[0]?.payload?.nome ?? ""} formatter={(v) => [v, "Notificações"]} /><Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={36} /></BarChart></ResponsiveContainer></div>
        </section>
        <section className="rounded-xl border bg-card p-4"><h2 className="mb-2 font-semibold">Agravos (12 semanas)</h2>
          {top.length ? <ul className="space-y-2 text-sm">{top.map(([a, n]) => <li key={a}><span className="flex justify-between gap-2"><span className="truncate">{a}</span><span className="font-medium">{n}</span></span><span className="mt-0.5 block h-1.5 rounded bg-muted"><span className="block h-full rounded bg-primary" style={{ width: `${(n / top[0][1]) * 100}%` }} /></span></li>)}</ul> : <p className="text-sm text-muted-foreground">Sem notificações no período.</p>}
        </section>
      </div>
      <section className="space-y-2"><div className="flex items-center justify-between"><h2 className="font-semibold">O que resolver primeiro</h2><Button asChild size="sm" variant="ghost"><Link to="/nvh/conferencia">Ver tudo</Link></Button></div>
        {itens.length ? <ListaPendencias itens={itens.slice(0, 6)} /> : <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Nenhuma pendência.</p>}</section>
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Leitura por IA</h2><p className="text-xs text-muted-foreground">A IA recebe só contagens, sem nome, prontuário ou número do GAL.</p></div><Button variant="outline" disabled={analisar.isPending} onClick={() => analisar.mutate(undefined as never)}><Sparkles className="mr-1 h-4 w-4" />{analisar.isPending ? "Analisando…" : "Analisar"}</Button></div>
        {ia && <div className="space-y-2 text-sm"><p>{ia.resumo}</p>{ia.alertas.length > 0 && <div><p className="font-medium">Alertas</p><ul className="list-disc pl-5">{ia.alertas.map((x) => <li key={x}>{x}</li>)}</ul></div>}{ia.sugestoes.length > 0 && <div><p className="font-medium">Sugestões</p><ul className="list-disc pl-5">{ia.sugestoes.map((x) => <li key={x}>{x}</li>)}</ul></div>}<p className="text-xs text-muted-foreground">{ia.limitacoes} Conteúdo de apoio: a decisão é da equipe.</p></div>}
      </section>
    </div>
  );
}
