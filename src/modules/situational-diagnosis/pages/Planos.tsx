import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, History, ListChecks, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { addActionUpdate, listActions, listActionUpdates, saveAction } from "../api";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAlertasVencidas } from "../hooks/useAlertasVencidas";
import { novoEstadoDaAcao } from "../lib/gestao";
import { ORDEM_PRIORIDADE } from "../calculations/risk";
import { PriorityBadge } from "../components/Badges";
import { EstadoVazio, ModuleShell } from "../components/ModuleShell";
import { AcaoDialog } from "../components/gestao/AcaoDialog";
import { AntesDepois } from "../components/fotos/AntesDepois";
import { baixarRelatorioAntesDepois } from "../lib/antesDepoisDados";
import { ACTION_STATUS_LABEL } from "../constants";
import { useAccess, useCurrentCycle, useCycleSectors, useDiagContext, usePeople } from "../hooks/useDiagnosis";
import { acaoAberta, acaoVencida, dataBR, diasEntre } from "../lib/relatorios";
import type { RascunhoAcao } from "../lib/gestao";
import type { ActionPlan } from "../types";
import { hojeLocal } from "../lib/andamento";

const TODOS = "__todos__";
const EFICACIA: Record<string, string> = { effective: "Eficaz", partially_effective: "Parcialmente eficaz", not_effective: "Não eficaz" };

function Andamento({ acao, aberto, onClose, podeEditar }: { acao: ActionPlan | null; aberto: boolean; onClose: () => void; podeEditar: boolean }) {
  const { userId } = useDiagContext();
  const pessoas = usePeople();
  const qc = useQueryClient();
  const [nota, setNota] = useState("");
  const [progresso, setProgresso] = useState<string>("");
  const [salvando, setSalvando] = useState(false);
  const [perguntarConcluir, setPerguntarConcluir] = useState(false);
  const historico = useQuery({ queryKey: ["diag", "action-updates", acao?.id], queryFn: () => listActionUpdates(acao!.id), enabled: !!acao && aberto });
  /** `concluir`: resposta à pergunta feita quando o progresso informado é 100%. */
  const registrar = async (concluir?: boolean) => {
    if (!acao || !userId || nota.trim().length < 3) { toast.error("Escreva o andamento (mínimo de 3 caracteres)"); return; }
    const p = progresso === "" ? undefined : Math.max(0, Math.min(100, Math.round(Number(progresso))));
    if (p === 100 && concluir === undefined && !["done", "validated", "cancelled"].includes(acao.status)) { setPerguntarConcluir(true); return; }
    setPerguntarConcluir(false);
    const novo = novoEstadoDaAcao(acao, p, concluir === true);
    setSalvando(true);
    try {
      await addActionUpdate({ hospital_id: acao.hospital_id, cycle_id: acao.cycle_id, action_id: acao.id, note: nota.trim(),
        progress: p, status: novo.status, created_by: userId });
      // a barra lê o progresso da ação: grava o informado (e o status, se mudou)
      if (novo.mudou) await saveAction({ id: acao.id, hospital_id: acao.hospital_id, cycle_id: acao.cycle_id, progress: novo.progress, status: novo.status });
      setNota(""); setProgresso("");
      await qc.invalidateQueries({ queryKey: ["diag"] });
      toast.success(novo.status === "done" && acao.status !== "done" ? "Andamento registrado e ação concluída" : "Andamento registrado",
        novo.aviso ? { description: novo.aviso } : undefined);
    } catch (e) {
      toast.error("Não foi possível registrar", { description: (e as Error).message });
    } finally { setSalvando(false); }
  };
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Andamento da ação</DialogTitle>
          <DialogDescription>{acao?.what}</DialogDescription>
        </DialogHeader>
        {podeEditar && (
          <div className="space-y-2">
            <Label htmlFor="nota-andamento">Registro</Label>
            <Textarea id="nota-andamento" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={2000} rows={3}
              placeholder="O que foi feito, dificuldades, próximos passos" />
            <div className="flex items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="prog-andamento" className="text-xs">Progresso informado (%)</Label>
                <Input id="prog-andamento" type="number" min={0} max={100} value={progresso} onChange={(e) => setProgresso(e.target.value)} className="h-9 w-28" />
              </div>
              <Button onClick={() => void registrar()} disabled={salvando}>{salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Registrar</Button>
            </div>
          </div>
        )}
        <div className="space-y-2">
          {(historico.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Sem registros de andamento.</p>}
          {(historico.data ?? []).map((u) => (
            <div key={u.id} className="rounded-lg border p-2 text-sm">
              <p>{u.note}</p>
              <p className="text-xs text-muted-foreground">
                {pessoas.nome(u.created_by)} · {new Date(u.created_at).toLocaleString("pt-BR")}{u.progress !== null && ` · ${u.progress}%`}
              </p>
            </div>
          ))}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Fechar</Button></DialogFooter>
      </DialogContent>
      <AlertDialog open={perguntarConcluir} onOpenChange={setPerguntarConcluir}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Progresso de 100%: concluir a ação?</AlertDialogTitle>
            <AlertDialogDescription>
              Concluída, ela sai das ações abertas e não conta mais como vencida. A eficácia ainda precisa ser verificada depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => void registrar(false)}>Só registrar 100%</AlertDialogCancel>
            <AlertDialogAction onClick={() => void registrar(true)}>Concluir a ação</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

export default function Planos() {
  const { hospitalId, userId } = useDiagContext();
  const { cycleId, cycle } = useCurrentCycle();
  const { pode } = useAccess(cycleId);
  const setores = useCycleSectors(cycleId);
  const pessoas = usePeople();
  const qc = useQueryClient();
  const acoes = useQuery({ queryKey: ["diag", "actions", cycleId], queryFn: () => listActions(cycleId!), enabled: !!cycleId });

  const [fStatus, setFStatus] = useState("abertas");
  const [fPrior, setFPrior] = useState(TODOS);
  const [fSetor, setFSetor] = useState(TODOS);
  const [soVencidas, setSoVencidas] = useState(false);
  const [editando, setEditando] = useState<RascunhoAcao | null>(null);
  const [andamento, setAndamento] = useState<ActionPlan | null>(null);

  const hoje = hojeLocal();
  useAlertasVencidas(cycleId, pode("diagnosis.view"));
  const nomeSetor = useMemo(() => new Map((setores.data ?? []).map((s) => [s.id, s.name])), [setores.data]);
  const todas = useMemo(() => acoes.data ?? [], [acoes.data]);
  const lista = useMemo(() => todas
    .filter((a) => fStatus === TODOS || (fStatus === "abertas" ? acaoAberta(a) : a.status === fStatus))
    .filter((a) => fPrior === TODOS || a.priority === fPrior)
    .filter((a) => fSetor === TODOS || a.cycle_sector_id === fSetor)
    .filter((a) => !soVencidas || acaoVencida(a, hoje))
    .sort((a, b) => Number(acaoVencida(b, hoje)) - Number(acaoVencida(a, hoje))
      || ORDEM_PRIORIDADE[a.priority] - ORDEM_PRIORIDADE[b.priority] || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")),
  [todas, fStatus, fPrior, fSetor, soVencidas, hoje]);

  const resumo = [
    { rotulo: "Abertas", valor: todas.filter(acaoAberta).length },
    { rotulo: "Vencidas", valor: todas.filter((a) => acaoVencida(a, hoje)).length, alerta: true },
    { rotulo: "Concluídas", valor: todas.filter((a) => a.status === "done").length },
    { rotulo: "Eficácia verificada", valor: todas.filter((a) => a.status === "validated").length },
  ];
  const podeGerir = pode("diagnosis.actions.manage");
  const [gerandoAD, setGerandoAD] = useState(false);
  const setorDe = (id: string | null) => (id ? nomeSetor.get(id) ?? "" : "");
  const pessoaDe = (a: ActionPlan) => (a.who_user_id ? pessoas.nome(a.who_user_id) : a.who_name || "");
  const relatorioAD = async () => {
    if (!cycle) return;
    setGerandoAD(true);
    try {
      const filtro = [
        fStatus !== TODOS ? (fStatus === "abertas" ? "abertas" : ACTION_STATUS_LABEL[fStatus] ?? fStatus) : "",
        fPrior !== TODOS ? fPrior : "", fSetor !== TODOS ? setorDe(fSetor) : "", soVencidas ? "só vencidas" : "",
      ].filter(Boolean).join(", ");
      const n = await baixarRelatorioAntesDepois({ ciclo: cycle, acoes: lista, nomeSetor: setorDe, nomePessoa: pessoaDe,
                                                   totalCiclo: todas.length, filtro });
      if (n === 0) toast.info("Nenhuma das ações filtradas tem fotos de antes ou depois");
      else if (lista.length < todas.length) toast.info(`PDF parcial: ${n} ação(ões) com fotos entre ${lista.length} filtrada(s) de ${todas.length}`, { description: "A cobertura está escrita no topo do PDF. Tire os filtros para o relatório completo." });
    } catch (e) {
      toast.error("Não foi possível gerar o relatório", { description: (e as Error).message });
    } finally {
      setGerandoAD(false);
    }
  };

  return (
    <ModuleShell titulo="Planos de ação" descricao="5W2H: o quê, por quê, onde, quem, quando, como e quanto — com verificação de eficácia."
      acoes={
        <div className="flex flex-wrap gap-2">
          {cycleId && (
            <Button size="sm" variant="outline" onClick={relatorioAD} disabled={gerandoAD}>
              {gerandoAD ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileDown className="mr-1 h-4 w-4" />}Antes e depois (PDF)
            </Button>
          )}
          {podeGerir && <Button size="sm" onClick={() => setEditando({})}><Plus className="mr-1 h-4 w-4" />Nova ação</Button>}
        </div>
      }>
      {!cycleId ? <EstadoVazio titulo="Nenhum ciclo" texto="Crie um ciclo para registrar planos de ação." /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {resumo.map((r) => (
              <div key={r.rotulo} className={cn("rounded-xl border bg-card p-3", r.alerta && r.valor > 0 && "border-rose-600/50")}>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{r.rotulo}</p>
                <p className={cn("num-display text-2xl", r.alerta && r.valor > 0 && "text-rose-600")}>{r.valor}</p>
              </div>
            ))}
          </div>
          <Card>
            <CardContent className="grid gap-3 p-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Situação</Label>
                <Select value={fStatus} onValueChange={setFStatus}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="abertas">Abertas</SelectItem>
                    <SelectItem value={TODOS}>Todas</SelectItem>
                    {Object.entries(ACTION_STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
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
                <Switch checked={soVencidas} onCheckedChange={setSoVencidas} /> Só vencidas
              </label>
            </CardContent>
          </Card>

          {acoes.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            : lista.length === 0 ? <EstadoVazio icone={ListChecks} titulo="Nenhuma ação com esses filtros" texto="Crie ações a partir dos riscos ou aqui." />
            : (
              <div className="space-y-2">
                {lista.map((a) => {
                  const vencida = acaoVencida(a, hoje);
                  return (
                    <Card key={a.id} className={cn(vencida && "border-rose-600/50")}>
                      <CardContent className="space-y-2 p-3">
                        <div className="flex flex-wrap items-start gap-2">
                          <PriorityBadge priority={a.priority} />
                          <p className="min-w-0 flex-1 font-medium leading-snug">{a.what}</p>
                          <span className="rounded-full border px-2 py-0.5 text-xs">{ACTION_STATUS_LABEL[a.status] ?? a.status}</span>
                        </div>
                        <dl className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
                          <div><dt className="inline font-medium text-foreground">Por quê: </dt><dd className="inline">{a.why || "—"}</dd></div>
                          <div><dt className="inline font-medium text-foreground">Onde: </dt><dd className="inline">{a.where_text || nomeSetor.get(a.cycle_sector_id ?? "") || "—"}</dd></div>
                          <div><dt className="inline font-medium text-foreground">Quem: </dt><dd className="inline">{a.who_user_id ? pessoas.nome(a.who_user_id) : a.who_name || "—"}</dd></div>
                          <div>
                            <dt className="inline font-medium text-foreground">Quando: </dt>
                            <dd className={cn("inline", vencida && "font-semibold text-rose-600")}>
                              {dataBR(a.due_date) || "—"}{vencida && a.due_date && ` (${diasEntre(a.due_date, hoje)} dias de atraso)`}
                            </dd>
                          </div>
                          <div><dt className="inline font-medium text-foreground">Como: </dt><dd className="inline">{a.how || "—"}</dd></div>
                          <div><dt className="inline font-medium text-foreground">Quanto: </dt>
                            <dd className="inline">{a.estimated_cost !== null ? Number(a.estimated_cost).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}</dd></div>
                        </dl>
                        <div className="flex items-center gap-2">
                          <Progress value={a.progress} className="h-2 flex-1" aria-label="Progresso" />
                          <span className="w-10 text-right font-mono text-xs">{a.progress}%</span>
                        </div>
                        {a.effectiveness_result && (
                          <p className="text-xs"><strong>Eficácia:</strong> {EFICACIA[a.effectiveness_result]}{a.effectiveness_check && ` — ${a.effectiveness_check}`}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => setEditando(a)}><Pencil className="mr-1 h-3.5 w-3.5" />{podeGerir ? "Editar" : "Ver"}</Button>
                          <Button size="sm" variant="outline" onClick={() => setAndamento(a)}><History className="mr-1 h-3.5 w-3.5" />Andamento</Button>
                          {cycle && <AntesDepois acao={a} ciclo={cycle} podeEnviar={podeGerir} nomeSetor={setorDe} nomePessoa={pessoaDe} />}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
        </div>
      )}
      {hospitalId && cycleId && (
        <AcaoDialog aberto={!!editando} onClose={() => setEditando(null)} inicial={editando} hospitalId={hospitalId} cycleId={cycleId}
          userId={userId} setores={setores.data ?? []} pessoas={pessoas.data ?? []} somenteLeitura={!podeGerir}
          onSalvo={() => { setEditando(null); void qc.invalidateQueries({ queryKey: ["diag"] }); }} />
      )}
      <Andamento acao={andamento} aberto={!!andamento} onClose={() => setAndamento(null)} podeEditar={podeGerir} />
    </ModuleShell>
  );
}
