import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BellRing, ListPlus, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ackAlert, listAlerts, listCycleRequirements, listRisks } from "../api";
import { listItensComAchado } from "../api-gestao";
import { ORDEM_PRIORIDADE, reducaoRisco } from "../calculations/risk";
import { pct } from "../calculations/scoring";
import { PriorityBadge } from "../components/Badges";
import { EstadoVazio, ModuleShell } from "../components/ModuleShell";
import { AcaoDialog } from "../components/gestao/AcaoDialog";
import { RiscoDialog, type OpcaoItem } from "../components/gestao/RiscoDialog";
import { RISK_STATUS_LABEL, type Priority } from "../constants";
import { useAccess, useCurrentCycle, useCycleSectors, useDiagContext, usePeople } from "../hooks/useDiagnosis";
import { dataBR, riscoAberto } from "../lib/relatorios";
import type { RascunhoAcao, RascunhoRisco } from "../lib/gestao";
import type { Risk } from "../types";
import { hojeLocal } from "../lib/andamento";

const TODOS = "__todos__";
const hojeISO = () => hojeLocal();

export default function Riscos() {
  const { hospitalId, userId } = useDiagContext();
  const { cycleId, cycle } = useCurrentCycle();
  const { pode } = useAccess(cycleId);
  const setores = useCycleSectors(cycleId);
  const pessoas = usePeople();
  const qc = useQueryClient();

  const riscos = useQuery({ queryKey: ["diag", "risks", cycleId], queryFn: () => listRisks(cycleId!), enabled: !!cycleId });
  const alertas = useQuery({ queryKey: ["diag", "alerts", cycleId], queryFn: () => listAlerts(cycleId!), enabled: !!cycleId });
  const itens = useQuery({
    queryKey: ["diag", "itens-achado", cycleId],
    queryFn: async () => {
      const [rs, reqs] = await Promise.all([listItensComAchado(cycleId!), listCycleRequirements(cycleId!)]);
      const porId = new Map(reqs.map((q) => [q.id, q]));
      return rs.map<OpcaoItem>((r) => {
        const q = porId.get(r.cycle_requirement_id);
        return { id: r.id, cycle_sector_id: r.cycle_sector_id, rotulo: `${q?.code ?? "?"} · ${r.status} · ${(q?.question ?? "").slice(0, 70)}` };
      });
    },
    enabled: !!cycleId,
  });

  const [fPrior, setFPrior] = useState(TODOS);
  const [fStatus, setFStatus] = useState("abertos");
  const [fSetor, setFSetor] = useState(TODOS);
  const [soVencidos, setSoVencidos] = useState(false);
  const [editando, setEditando] = useState<RascunhoRisco | null>(null);
  const [acao, setAcao] = useState<RascunhoAcao | null>(null);

  const hoje = hojeISO();
  const nomeSetor = useMemo(() => new Map((setores.data ?? []).map((s) => [s.id, s.name])), [setores.data]);
  const lista = useMemo(() => (riscos.data ?? [])
    .filter((r) => fPrior === TODOS || r.priority === fPrior)
    .filter((r) => fStatus === TODOS || (fStatus === "abertos" ? riscoAberto(r) : r.status === fStatus))
    .filter((r) => fSetor === TODOS || r.cycle_sector_id === fSetor)
    .filter((r) => !soVencidos || (riscoAberto(r) && !!r.due_date && r.due_date < hoje))
    .sort((a, b) => ORDEM_PRIORIDADE[a.priority] - ORDEM_PRIORIDADE[b.priority] || b.npr - a.npr), [riscos.data, fPrior, fStatus, fSetor, soVencidos, hoje]);

  const abertos = (riscos.data ?? []).filter(riscoAberto);
  const conta = (p: Priority) => abertos.filter((r) => r.priority === p).length;
  const recarregar = () => qc.invalidateQueries({ queryKey: ["diag"] });
  const podeGerir = pode("diagnosis.risks.manage") && !!cycle && !["closed", "archived"].includes(cycle.status);
  const podeEditar = pode("diagnosis.risks.manage");

  const criarAcao = (r: Risk) => setAcao({
    risk_id: r.id, response_id: r.response_id, cycle_sector_id: r.cycle_sector_id, priority: r.priority,
    what: `Tratar: ${r.title}`.slice(0, 300), problem_cause: r.description ?? undefined, status: "not_started",
    // o responsável e o prazo do risco já vêm preenchidos (editáveis no formulário)
    who_user_id: r.owner_user_id, who_name: r.owner_user_id ? null : r.owner_name, due_date: r.due_date,
  });

  return (
    <ModuleShell titulo="Riscos" descricao="Matriz NPR = impacto × probabilidade × urgência. P0: risco imediato, ilegalidade grave ou NPR ≥ 80."
      acoes={podeGerir ? <Button size="sm" onClick={() => setEditando({})}><Plus className="mr-1 h-4 w-4" />Novo risco</Button> : undefined}>
      {!cycleId ? <EstadoVazio titulo="Nenhum ciclo" texto="Crie um ciclo para registrar riscos." /> : (
        <div className="space-y-4">
          {conta("P0") > 0 && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-600/40 bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span><strong>{conta("P0")} risco(s) P0 aberto(s).</strong> Barreira imediata obrigatória e ciência do gestor antes de validar o setor.</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["P0", "P1", "P2", "P3"] as Priority[]).map((p) => (
              <button key={p} type="button" onClick={() => setFPrior(fPrior === p ? TODOS : p)}
                className={cn("flex items-center justify-between rounded-xl border bg-card p-3 text-left", fPrior === p && "ring-2 ring-primary/40")}>
                <PriorityBadge priority={p} />
                <span className="num-display text-2xl">{conta(p)}</span>
              </button>
            ))}
          </div>

          <Card>
            <CardContent className="grid gap-3 p-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Situação</Label>
                <Select value={fStatus} onValueChange={setFStatus}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="abertos">Abertos e em mitigação</SelectItem>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {Object.entries(RISK_STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prioridade</Label>
                <Select value={fPrior} onValueChange={setFPrior}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todas</SelectItem>
                    {["P0", "P1", "P2", "P3"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Setor</Label>
                <Select value={fSetor} onValueChange={setFSetor}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {(setores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <Switch checked={soVencidos} onCheckedChange={setSoVencidos} /> Só com prazo vencido
              </label>
            </CardContent>
          </Card>

          {riscos.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            : lista.length === 0 ? <EstadoVazio icone={AlertTriangle} titulo="Nenhum risco com esses filtros" texto="Riscos nascem de NC/PC na coleta ou são registrados aqui." />
            : (
              <div className="space-y-2">
                {lista.map((r) => {
                  const vencido = riscoAberto(r) && !!r.due_date && r.due_date < hoje;
                  const reducao = reducaoRisco(r.npr, r.residual_npr);
                  return (
                    <Card key={r.id} className={cn(r.priority === "P0" && riscoAberto(r) && "border-rose-600/50")}>
                      <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                        <div className="flex items-center gap-2 sm:w-28">
                          <PriorityBadge priority={r.priority} />
                          <span className="font-mono text-sm" title="NPR inerente">NPR {r.npr}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium leading-snug">{r.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {nomeSetor.get(r.cycle_sector_id ?? "") ?? "Ciclo inteiro"} · {RISK_STATUS_LABEL[r.status]}
                            {r.immediate_barrier && <> · Barreira: {r.immediate_barrier}</>}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Responsável: {r.owner_user_id ? pessoas.nome(r.owner_user_id) : r.owner_name ?? "—"} ·{" "}
                            <span className={cn(vencido && "font-semibold text-rose-600")}>Prazo: {dataBR(r.due_date) || "—"}{vencido && " (vencido)"}</span>
                            {r.residual_npr !== null && <> · Residual {r.residual_npr} ({pct(reducao)} de redução)</>}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {podeEditar && <Button variant="outline" size="sm" onClick={() => setEditando(r)}><Pencil className="mr-1 h-3.5 w-3.5" />Editar</Button>}
                          {pode("diagnosis.actions.manage") && podeGerir && (
                            <Button variant="outline" size="sm" onClick={() => criarAcao(r)}><ListPlus className="mr-1 h-3.5 w-3.5" />Ação</Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><BellRing className="h-4 w-4" />Alertas abertos</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(alertas.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum alerta aberto.</p>}
              {(alertas.data ?? []).map((a) => (
                <div key={a.id} className="flex flex-col gap-2 rounded-lg border p-2 text-sm sm:flex-row sm:items-center">
                  <span className="font-mono text-xs uppercase text-muted-foreground sm:w-28">{a.kind.replace("_", " ")}</span>
                  <span className="flex-1">{a.message}</span>
                  <span className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("pt-BR")}</span>
                  <Button size="sm" variant="ghost" onClick={async () => {
                    try { await ackAlert(a.id); toast.success("Ciência registrada"); void recarregar(); }
                    catch (e) { toast.error("Não foi possível registrar", { description: (e as Error).message }); }
                  }}>Ciente</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
      {hospitalId && cycleId && (
        <>
          <RiscoDialog aberto={!!editando} onClose={() => setEditando(null)} inicial={editando} hospitalId={hospitalId} cycleId={cycleId}
            userId={userId} setores={setores.data ?? []} pessoas={pessoas.data ?? []} itens={itens.data ?? []}
            onSalvo={() => { setEditando(null); void recarregar(); }} somenteLeitura={!podeEditar} />
          <AcaoDialog aberto={!!acao} onClose={() => setAcao(null)} inicial={acao} hospitalId={hospitalId} cycleId={cycleId} userId={userId}
            setores={setores.data ?? []} pessoas={pessoas.data ?? []} onSalvo={() => { setAcao(null); void recarregar(); }} />
        </>
      )}
    </ModuleShell>
  );
}
