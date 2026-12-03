import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, FileWarning, Gauge, Loader2, Percent, RefreshCw, ShieldAlert,
} from "lucide-react";
import { KpiCard3D } from "@/components/KpiCard3D";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { CycleStatusBadge } from "../components/Badges";
import { Heatmap } from "../components/gestao/Heatmap";
import { CriteriosMaturidade, PainelDimensoes } from "../components/gestao/Dimensoes";
import { useAccess, useCurrentCycle, useInstallation, useMetrics, useSyncStatus } from "../hooks/useDiagnosis";
import { refreshOverdue } from "../api";
import { historicoDeCiclos } from "../api-gestao";
import { conformidade, cobertura, pct } from "../calculations/scoring";
import { dimensoesDoCiclo, paretoAcumulado } from "../calculations/metrics";
import { ACTION_STATUS_LABEL, BASE_ROUTE } from "../constants";

const COR_PRIORIDADE = ["#e11d48", "#f97316", "#fbbf24", "#94a3b8"];
const pc = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 10);
const dataHora = (s: string | number | null | undefined) =>
  s ? new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

function Grafico({ titulo, children, altura = 260, vazio }: { titulo: string; children: React.ReactElement; altura?: number; vazio?: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-1"><CardTitle className="text-base">{titulo}</CardTitle></CardHeader>
      <CardContent>
        {vazio ? <p className="py-10 text-center text-sm text-muted-foreground">Sem dados ainda.</p> : (
          <div style={{ height: altura }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
        )}
      </CardContent>
    </Card>
  );
}

export default function VisaoGeral() {
  const { cycle, cycleId, cycles, isLoading: carregandoCiclos } = useCurrentCycle();
  const { pode } = useAccess(cycleId);
  const { limites } = useInstallation();
  const metrics = useMetrics(cycleId);
  const sync = useSyncStatus();
  const qc = useQueryClient();
  const m = metrics.data;

  const historico = useQuery({
    queryKey: ["diag", "historico", cycleId, m?.generated_at ?? null],
    queryFn: () => historicoDeCiclos(cycleId!, m!),
    enabled: !!cycleId && !!m,
    staleTime: 5 * 60_000,
  });

  // ações vencidas viram alerta: uma vez por ciclo aberto na sessão
  const avisado = useRef<string | null>(null);
  useEffect(() => {
    if (!cycleId || !pode("diagnosis.view") || avisado.current === cycleId) return;
    avisado.current = cycleId;
    refreshOverdue(cycleId).then((n) => { if (n > 0) void qc.invalidateQueries({ queryKey: ["diag", "metrics", cycleId] }); }).catch(() => undefined);
  }, [cycleId, pode, qc]);

  const anterior = useMemo(() => {
    const h = historico.data;
    if (!h || h.length < 2) return null;
    const p = h[h.length - 2].metrics;
    const tot = p.sectors.reduce((a, s) => ({ pts: a.pts + s.pts, max: a.max + s.max_pts }), { pts: 0, max: 0 });
    return tot.max > 0 ? tot.pts / tot.max : null;
  }, [historico.data]);
  const d = m ? dimensoesDoCiclo(m, limites, anterior) : null;

  const dadosDominio = (m?.domains ?? []).map((x) => ({ nome: x.name, conf: pc(conformidade(x)), cob: pc(cobertura(x)) }));
  const dadosSetor = (m?.sectors ?? []).map((x) => ({ nome: x.name, cob: pc(cobertura(x)), conf: pc(conformidade(x)) }));
  const pareto = paretoAcumulado(m?.pareto ?? []).slice(0, 12).map((p) => ({ ...p, acum: Math.round(p.acumulado * 1000) / 10 }));
  const riscos = m ? [
    { nome: "P0", n: m.risks.open_p0 }, { nome: "P1", n: m.risks.open_p1 }, { nome: "P2", n: m.risks.open_p2 }, { nome: "P3", n: m.risks.open_p3 },
  ] : [];
  const acoes = m ? (["not_started", "in_progress", "blocked", "done", "validated", "cancelled"] as const)
    .map((s) => ({ nome: ACTION_STATUS_LABEL[s], n: m.actions[s] })).concat([{ nome: "Vencidas", n: m.actions.overdue }]) : [];
  const tendencia = (historico.data ?? []).map((h) => {
    const t = h.metrics.sectors.reduce((a, s) => ({ pts: a.pts + s.pts, max: a.max + s.max_pts, ans: a.ans + s.answered, tot: a.tot + s.total }),
      { pts: 0, max: 0, ans: 0, tot: 0 });
    return { ciclo: h.code, conf: t.max ? Math.round((t.pts / t.max) * 1000) / 10 : null, cob: t.tot ? Math.round((t.ans / t.tot) * 1000) / 10 : null };
  });
  const concluidos = m ? m.sectors.filter((s) => ["validated", "closed"].includes(s.status)).length : 0;

  return (
    <ModuleShell titulo="Visão geral" descricao="Painel executivo do ciclo em foco"
      acoes={cycleId && <Button variant="outline" size="sm" onClick={() => void metrics.refetch()} title="Atualizar"><RefreshCw className="h-4 w-4" /></Button>}>
      {carregandoCiclos ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : cycles.length === 0 || !cycle ? (
        <EstadoVazio titulo="Nenhum ciclo de diagnóstico ainda"
          texto="Crie o primeiro ciclo a partir do modelo publicado (ex.: HGNI) para começar a coleta."
          acao={pode("diagnosis.cycles.create") ? <Button asChild><Link to={`${BASE_ROUTE}/ciclos/novo`}>Criar ciclo</Link></Button> : undefined} />
      ) : metrics.isLoading || !m || !d ? (
        metrics.error ? <p className="text-sm text-destructive">Não foi possível carregar o painel: {(metrics.error as Error).message}</p>
          : <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="space-y-4">
          {d.riscoP0 > 0 && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500 bg-rose-50 p-3 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <p className="flex-1 text-sm"><strong>{d.riscoP0} risco(s) P0 em aberto.</strong> O P0 continua visível mesmo com nota global alta: confirme a barreira imediata e o responsável.</p>
              <Button asChild size="sm" variant="destructive"><Link to={`${BASE_ROUTE}/riscos`}>Ver riscos</Link></Button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
            <KpiCard3D icon={ClipboardCheck} matiz={174} rotulo="Ciclo ativo" valor={<span className="text-lg">{cycle.code}</span>}
              extra={<CycleStatusBadge status={cycle.status} />} />
            <KpiCard3D icon={Gauge} matiz={199} rotulo="Cobertura da coleta" valor={pct(d.cobertura, 1)}
              extra={`${m.sectors.reduce((a, s) => a + s.answered, 0)} de ${m.sectors.reduce((a, s) => a + s.total, 0)} itens`} />
            <KpiCard3D icon={Percent} matiz={158} rotulo="Conformidade ponderada" valor={pct(d.conformidade, 1)} extra="NA e NO fora do denominador" />
            <KpiCard3D icon={CheckCircle2} matiz={142} rotulo="Setores concluídos" valor={`${concluidos}/${m.sectors.length}`} extra="validados ou fechados" />
            <KpiCard3D icon={AlertTriangle} matiz={350} rotulo="Riscos P0 / P1 abertos" valor={`${m.risks.open_p0} / ${m.risks.open_p1}`}
              alerta={m.risks.open_p0 > 0} extra={`itens P0 na coleta: ${d.riscoP0}`} />
            <KpiCard3D icon={CalendarClock} matiz={24} rotulo="Ações vencidas" valor={m.actions.overdue} alerta={m.actions.overdue > 0}
              extra={`${m.actions.total} ação(ões) no ciclo`} />
            <KpiCard3D icon={FileWarning} matiz={42} rotulo="Evidências pendentes" valor={m.evidence_pending_privacy} extra="em revisão de privacidade" />
            <KpiCard3D icon={RefreshCw} matiz={215} rotulo="Última sincronização"
              valor={<span className="text-lg">{dataHora(sync.lastSyncAt ?? m.last_activity)}</span>}
              extra={sync.pending ? `${sync.pending} na fila deste aparelho` : "fila deste aparelho vazia"} />
          </div>

          <PainelDimensoes d={d} />
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Por que nível {d.maturidade.nivel}?</CardTitle></CardHeader>
            <CardContent><CriteriosMaturidade d={d} /></CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Mapa de calor setor × domínio (conformidade)</CardTitle></CardHeader>
            <CardContent>{m.sectors.length ? <Heatmap metrics={m} cycleId={cycle.id} /> : <p className="text-sm text-muted-foreground">Sem setores.</p>}</CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Grafico titulo="Conformidade por domínio (%)" altura={Math.max(260, dadosDominio.length * 24)} vazio={!dadosDominio.length}>
              <BarChart data={dadosDominio} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="nome" width={130} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                <Bar dataKey="conf" name="Conformidade" fill="#0f766e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </Grafico>
            <Grafico titulo="Cobertura por setor (%)" altura={Math.max(260, dadosSetor.length * 26)} vazio={!dadosSetor.length}>
              <BarChart data={dadosSetor} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="nome" width={120} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                <Bar dataKey="cob" name="Cobertura" fill="#0284c7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </Grafico>
            <Grafico titulo="Pareto de não conformidades" vazio={!pareto.length}>
              <ComposedChart data={pareto} margin={{ right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={50} />
                <YAxis yAxisId="n" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip labelFormatter={(c) => pareto.find((p) => p.code === c)?.question ?? String(c)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="n" dataKey="nc" name="NC" stackId="a" fill="#e11d48" />
                <Bar yAxisId="n" dataKey="pc" name="PC" stackId="a" fill="#f59e0b" />
                <Line yAxisId="p" dataKey="acum" name="Acumulado (%)" stroke="#334155" dot={false} strokeWidth={2} />
              </ComposedChart>
            </Grafico>
            <Grafico titulo="Riscos abertos por prioridade" vazio={!m.risks.total}>
              <BarChart data={riscos}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="nome" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="n" name="Riscos" radius={[4, 4, 0, 0]}>
                  {riscos.map((_, i) => <Cell key={i} fill={COR_PRIORIDADE[i]} />)}
                </Bar>
              </BarChart>
            </Grafico>
            <Grafico titulo="Ações por status e atraso" vazio={!m.actions.total}>
              <BarChart data={acoes}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="nome" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={55} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="n" name="Ações" radius={[4, 4, 0, 0]}>
                  {acoes.map((a, i) => <Cell key={i} fill={a.nome === "Vencidas" ? "#e11d48" : "#0f766e"} />)}
                </Bar>
              </BarChart>
            </Grafico>
            <Grafico titulo="Tendência entre ciclos (%)" vazio={tendencia.length < 1}>
              <LineChart data={tendencia}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="ciclo" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line dataKey="conf" name="Conformidade" stroke="#0f766e" strokeWidth={2} />
                <Line dataKey="cob" name="Cobertura" stroke="#0284c7" strokeWidth={2} />
              </LineChart>
            </Grafico>
          </div>
          {tendencia.length < 2 && (
            <p className="text-xs text-muted-foreground">A tendência aparece quando o ciclo tem um ciclo anterior definido.</p>
          )}
        </div>
      )}
    </ModuleShell>
  );
}
