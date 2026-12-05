import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronRight, CloudOff, DoorOpen, GitMerge, Loader2, Smartphone, Star, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { AbrirColeta } from "../components/coleta/AbrirColeta";
import { SectorStatusBadge } from "../components/Badges";
import { BASE_ROUTE, CYCLE_STATUS_LABEL } from "../constants";
import { filaColeta } from "../offline/sync";
import { AvisoSemInternet } from "../components/coleta/AvisoSemInternet";
import type { QueuedMutation } from "../offline/queue";
import { useAccess, useCurrentCycle, useCycleSectors, useDiagContext, useMetrics, useSyncStatus } from "../hooks/useDiagnosis";
import { setoresColetaveis } from "../lib/coleta";

const ABERTO = ["in_progress", "technical_review", "sector_validation"];

/** Pendências da fila offline: erros e conflitos com a escolha do usuário. */
function FilaPendente() {
  const { userId } = useDiagContext();
  const sync = useSyncStatus();
  const [lista, setLista] = useState<QueuedMutation[]>([]);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    const carregar = () => filaColeta.list(userId).then((l) => vivo && setLista(l));
    void carregar();
    const off = filaColeta.subscribe(() => { void carregar(); });
    return () => { vivo = false; off(); };
  }, [userId]);
  if (lista.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          {!sync.online && <CloudOff className="h-4 w-4 text-amber-600" />}Respostas guardadas no aparelho ({lista.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {!sync.online && <p className="text-sm text-muted-foreground">Sem internet: serão enviadas automaticamente quando a conexão voltar.</p>}
        <ul className="space-y-2">
          {lista.map((m) => (
            <li key={m.id} className="rounded-xl border p-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {m.state === "conflict" ? <GitMerge className="h-4 w-4 text-orange-600" />
                  : m.state === "error" ? <XCircle className="h-4 w-4 text-rose-600" />
                  : <Loader2 className="h-4 w-4 animate-spin text-sky-600" />}
                <span className="font-medium">Resposta {String(m.payload.status ?? "—")}</span>
                <span className="text-xs text-muted-foreground">{new Date(m.createdAt).toLocaleString("pt-BR")}</span>
                {m.attempts > 0 && m.state === "pending" && <span className="text-xs text-muted-foreground">{m.attempts} tentativa(s)</span>}
              </div>
              {typeof m.payload.finding === "string" && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.payload.finding}</p>}
              {m.lastError && m.state !== "pending" && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{m.lastError}</p>}
              {m.state === "conflict" && (
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button variant="outline" className="h-11" onClick={async () => { await filaColeta.forceRetry(m.id); if (userId) await filaColeta.flush(userId); toast.success("Sua versão foi reenviada"); }}>
                    Manter a minha
                  </Button>
                  <Button variant="outline" className="h-11" onClick={async () => { await filaColeta.discard(m.id); toast.success("Mantida a versão do servidor"); }}>
                    Usar a do servidor
                  </Button>
                </div>
              )}
              {m.state === "error" && (
                <div className="mt-2">
                  <Button variant="ghost" className="h-11" onClick={() => filaColeta.discard(m.id)}>Descartar (corrigir no item)</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function Coleta() {
  const { cycle, cycleId, isLoading } = useCurrentCycle();
  const setores = useCycleSectors(cycleId);
  const { access, pode } = useAccess(cycleId);
  const metricas = useMetrics(cycleId);

  const meus = useMemo(() => setoresColetaveis(access, cycleId ?? "", setores.data ?? []), [access, cycleId, setores.data]);
  const progresso = useMemo(() => new Map((metricas.data?.sectors ?? []).map((s) => [s.id, s])), [metricas.data]);
  const aberto = !!cycle && ABERTO.includes(cycle.status);
  const sync = useSyncStatus();

  return (
    <ModuleShell titulo="Coleta em campo" descricao="Escolha o setor. As respostas ficam salvas no aparelho mesmo sem internet." largura="max-w-3xl"
      acoes={cycleId && pode("diagnosis.cycles.manage") && ["draft", "planned", "in_progress"].includes(cycle?.status ?? "") ? (
        <Button asChild size="sm" variant="outline" className="gap-1.5">
          <Link to={`${BASE_ROUTE}/ciclos/${cycleId}`}><DoorOpen className="h-4 w-4" />Cadastrar setores e salas</Link>
        </Button>
      ) : undefined}>
      <div className="space-y-3">
        <AvisoSemInternet online={sync.online} />
        <FilaPendente />
        {isLoading || setores.isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : !cycle ? (
          <EstadoVazio icone={Smartphone} titulo="Nenhum ciclo" texto="Crie um ciclo em Ciclos para começar a coleta." />
        ) : (
          <>
            {!aberto && <AbrirColeta cycle={cycle} podeGerenciar={pode("diagnosis.cycles.manage")} />}
            {meus.length === 0 ? (
              <EstadoVazio icone={Smartphone} titulo="Nenhum setor atribuído a você neste ciclo"
                texto="O coordenador inclui avaliadores e setores na equipe do ciclo." />
            ) : (
              <ul className="space-y-2">
                {meus.map((s) => {
                  const p = progresso.get(s.id);
                  const pct = p && p.total > 0 ? (p.answered / p.total) * 100 : 0;
                  return (
                    <li key={s.id}>
                      <Link to={`${BASE_ROUTE}/coleta/${s.id}`}
                        className="flex min-h-16 items-center gap-3 rounded-2xl border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-muted/40">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{s.name}</span>
                            {s.is_pilot && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-label="Piloto" />}
                            <SectorStatusBadge status={s.status} />
                          </div>
                          <div className="flex items-center gap-2">
                            <Progress value={pct} className="h-2 flex-1" />
                            <span className="num-display whitespace-nowrap text-xs">{p ? `${p.answered}/${p.total}` : "—"}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                            {s.scheduled_on && (
                              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />
                                {new Date(`${s.scheduled_on}T12:00:00`).toLocaleDateString("pt-BR")}</span>
                            )}
                            {p && p.p0 > 0 && <span className="font-semibold text-rose-600">{p.p0} P0</span>}
                            {p && p.returned > 0 && <span className="text-rose-600">{p.returned} devolvido(s)</span>}
                          </div>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </ModuleShell>
  );
}
