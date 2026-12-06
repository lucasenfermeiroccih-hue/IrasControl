import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, BellRing, Check, DoorOpen, History, Loader2, Plus, Smartphone, Trash2, Undo2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { CycleStatusBadge, SectorStatusBadge } from "../components/Badges";
import { useAccess, useCycleSectors, useDiagContext, useMetrics, usePeople } from "../hooks/useDiagnosis";
import {
  ackAlert, addMember, getCycle, listAlerts, listAuditLog, listEnvironments, listMembers, listTemplates, listValidations, removeMember, setCycleStatus,
} from "../api";
import { Switch } from "@/components/ui/switch";
import { useAlertasVencidas } from "../hooks/useAlertasVencidas";
import { hojeLocal, pendenciasDeAbertura, resumoFechamento, setorAtrasado } from "../lib/andamento";
import { BASE_ROUTE, CYCLE_ADJUSTABLE, CYCLE_ROLES, ENVIRONMENT_TYPES, ROLE_LABEL, SHIFTS, type CycleRole } from "../constants";
import { cobertura, conformidade, pct } from "../calculations";
import { TRANSICOES, exigeMotivo, permissaoDaTransicao } from "../components/ciclos/transicoes";
import { descreverLog } from "../components/ciclos/historico";
import { CadastrarSetores } from "../components/ciclos/CadastrarSetores";
import { EditarSetor, SalasDoSetor } from "../components/ciclos/AjustesSetor";
import { IconeSala } from "../components/ciclos/TipoSala";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const data = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "—");
const TIPO_ALERTA: Record<string, string> = { p0: "P0", p1: "P1", action_overdue: "Ação vencida", privacy: "Privacidade" };
const dataHora = (d: string) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function CicloDetalhe() {
  const { cycleId = "" } = useParams();
  const qc = useQueryClient();
  const { hospitalId } = useDiagContext();
  const { pode } = useAccess(cycleId);
  const pessoas = usePeople();
  const ciclo = useQuery({ queryKey: ["diag", "cycle", cycleId], queryFn: () => getCycle(cycleId), enabled: !!cycleId });
  const setores = useCycleSectors(cycleId);
  const metricas = useMetrics(cycleId);
  const membros = useQuery({ queryKey: ["diag", "members", cycleId], queryFn: () => listMembers(cycleId), enabled: !!cycleId });
  const ambientes = useQuery({ queryKey: ["diag", "envs", cycleId], queryFn: () => listEnvironments(cycleId), enabled: !!cycleId });
  const alertas = useQuery({ queryKey: ["diag", "alerts", cycleId], queryFn: () => listAlerts(cycleId), enabled: !!cycleId });
  const templates = useQuery({ queryKey: ["diag", "templates"], queryFn: listTemplates });
  const podeLog = pode("diagnosis.cycles.manage") || pode("diagnosis.review");
  const log = useQuery({ queryKey: ["diag", "log", cycleId], queryFn: () => listAuditLog(cycleId), enabled: !!cycleId && podeLog });

  const [transicao, setTransicao] = useState<{ para: string; rotulo: string } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [soBloqueia, setSoBloqueia] = useState(false);
  const [ciente, setCiente] = useState(false);
  const validacoes = useQuery({ queryKey: ["diag", "validations", cycleId], queryFn: () => listValidations(cycleId), enabled: !!cycleId });
  useAlertasVencidas(cycleId, pode("diagnosis.view"));
  const [novo, setNovo] = useState<{ user_id: string; role: CycleRole; sector: string | null }>({ user_id: "", role: "evaluator", sector: null });

  const mudar = useMutation({
    mutationFn: ({ para, nota }: { para: string; nota?: string }) => setCycleStatus(cycleId, para, nota),
    onSuccess: async (r) => {
      toast.success(r.items ? `Status atualizado · ${r.items.total_items} itens na coleta` : "Status atualizado");
      setTransicao(null); setMotivo(""); setCiente(false);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    },
    onError: (e) => toast.error("Não foi possível mudar o status", { description: msg(e) }),
  });

  const c = ciclo.data;
  if (ciclo.isLoading) return <ModuleShell titulo="Ciclo" semCiclo><div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div></ModuleShell>;
  if (!c) return <ModuleShell titulo="Ciclo" semCiclo><EstadoVazio titulo="Ciclo não encontrado" texto="Ele não existe ou você não tem acesso a ele." /></ModuleShell>;

  const modelo = (templates.data ?? []).find((t) => t.id === c.template_id);
  const porSetor = new Map((metricas.data?.sectors ?? []).map((s) => [s.id, s]));
  const nomeSetor = new Map((setores.data ?? []).map((s) => [s.id, s.name]));
  const opcoes = (TRANSICOES[c.status] ?? []).filter((t) => pode(permissaoDaTransicao(c.status, t.para)));
  const podeEquipe = pode("diagnosis.cycles.manage") && !["closed", "archived"].includes(c.status);
  const papelComSetor = novo.role === "evaluator" || novo.role === "manager";
  const podeAjustar = pode("diagnosis.cycles.manage") && CYCLE_ADJUSTABLE.includes(c.status);
  const salasDe = (id: string) => (ambientes.data ?? []).filter((a) => a.cycle_sector_id === id);
  const hoje = hojeLocal();
  // A2: o que ainda bloqueia o encerramento (todos os setores precisam estar validados)
  const fechamento = resumoFechamento(setores.data ?? [], validacoes.data ?? []);
  const linhas = (setores.data ?? []).filter((s) => !soBloqueia || fechamento.bloqueia(s));
  // A1: pendências ao abrir a coleta de um ciclo em rascunho/planejado
  const codigoDoSetor = new Map((setores.data ?? []).map((s) => [s.id, s.code]));
  const abrindoColeta = transicao?.para === "in_progress" && ["draft", "planned"].includes(c.status);
  const pendencias = pendenciasDeAbertura(
    (setores.data ?? []).map((s) => ({ code: s.code, name: s.name, salas: salasDe(s.id).length, scheduled_on: s.scheduled_on, itens: 1 })),
    (membros.data ?? []).map((m) => ({ role: m.role, sector_code: m.cycle_sector_id ? codigoDoSetor.get(m.cycle_sector_id) ?? null : null })),
  );

  const incluir = async () => {
    if (!novo.user_id || !hospitalId) { toast.error("Escolha a pessoa"); return; }
    if (papelComSetor && !novo.sector) { toast.error("Escolha o setor deste papel"); return; }
    try {
      await addMember({ hospital_id: hospitalId, cycle_id: cycleId, user_id: novo.user_id, role: novo.role, cycle_sector_id: papelComSetor ? novo.sector : null });
      toast.success("Incluído na equipe");
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) { toast.error("Não foi possível incluir", { description: msg(e) }); }
  };

  return (
    <ModuleShell titulo={`${c.code} · ${c.name}`} semCiclo
      descricao={`${modelo ? `${modelo.name} v${modelo.version} · ` : ""}${data(c.starts_on)} a ${data(c.ends_on)}${c.shifts.length ? ` · ${c.shifts.map((s) => SHIFTS[s] ?? s).join(", ")}` : ""}`}
      acoes={<CycleStatusBadge status={c.status} />}>
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-sm">
            {c.objective && <p>{c.objective}</p>}
            <p className="text-xs text-muted-foreground">Requisitos congelados na ativação{c.activated_at ? ` (${dataHora(c.activated_at)})` : ""}. Ciclo encerrado não aceita alterações; reabrir exige motivo e fica no histórico.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {opcoes.map((o) => (
              <Button key={o.para} size="sm" variant={o.volta ? "outline" : "default"} className="gap-1.5" onClick={() => setTransicao(o)}>
                {o.volta ? <Undo2 className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}{o.rotulo}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="setores">
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="setores">Setores</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
          <TabsTrigger value="ambientes">Salas</TabsTrigger>
          <TabsTrigger value="alertas" className="gap-1">Alertas{(alertas.data?.length ?? 0) > 0 && <Badge variant="destructive" className="h-5 px-1.5">{alertas.data?.length}</Badge>}</TabsTrigger>
          {podeLog && <TabsTrigger value="historico">Histórico</TabsTrigger>}
        </TabsList>

        <TabsContent value="setores" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {(setores.data ?? []).length} setores · {(ambientes.data ?? []).length} salas
              {podeAjustar ? "" : " · setores e salas só mudam com o ciclo em rascunho, planejado ou em coleta"}
            </p>
            {podeAjustar && <CadastrarSetores cycleId={cycleId} templateId={c.template_id} status={c.status} existentes={setores.data ?? []} />}
          </div>
          {(setores.data ?? []).length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card p-3 text-sm">
              <span><strong className={fechamento.bloqueiam === 0 ? "text-emerald-700" : ""}>Validados {fechamento.validados}/{fechamento.total}</strong></span>
              <span className="text-muted-foreground">em coleta {fechamento.emColeta}</span>
              <span className="text-muted-foreground">em revisão técnica {fechamento.emRevisao}</span>
              {fechamento.devolvidos > 0 && <span className="text-muted-foreground">devolvidos {fechamento.devolvidos}</span>}
              <span className="text-muted-foreground">aguardando gestor {fechamento.aguardandoGestor}</span>
              <span className={fechamento.contestados ? "font-medium text-rose-700" : "text-muted-foreground"}>contestados {fechamento.contestados}</span>
              <label className="ml-auto flex items-center gap-2 text-xs">
                <Switch checked={soBloqueia} onCheckedChange={setSoBloqueia} aria-label="Mostrar só os setores que bloqueiam o encerramento" />
                Só os que bloqueiam o encerramento ({fechamento.bloqueiam})
              </label>
            </div>
          )}
          {(setores.data ?? []).length === 0 ? <EstadoVazio titulo="Sem setores" texto="Use “Cadastrar setores” para incluir os setores do diagnóstico." /> : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr><th className="p-2">Setor</th><th className="p-2">Status</th><th className="p-2 text-right">Cobertura</th>
                    <th className="p-2 text-right">Conformidade</th><th className="p-2 text-right">P0/P1</th><th className="p-2" /></tr>
                </thead>
                <tbody>
                  {linhas.map((s) => {
                    const m = porSetor.get(s.id);
                    const atrasado = setorAtrasado(s, hoje);
                    return (
                      <tr key={s.id} className="border-t">
                        <td className="p-2"><span className="font-medium">{s.name}</span>{s.is_pilot && <Badge variant="secondary" className="ml-2">piloto</Badge>}
                          {atrasado && <Badge className="ml-2 border-0 bg-rose-600 text-white" title={`Agendado para ${data(s.scheduled_on)} e ainda não validado`}>atrasado</Badge>}
                          {fechamento.contestado(s.id) && fechamento.bloqueia(s) && <Badge variant="outline" className="ml-2 border-rose-500 text-rose-700">contestado</Badge>}
                          <span className="block text-xs text-muted-foreground">{s.code}{s.reference_code ? ` (requisitos de ${s.reference_code})` : ""}{s.scheduled_on ? ` · ${data(s.scheduled_on)}` : ""}</span></td>
                        <td className="p-2"><SectorStatusBadge status={s.status} /></td>
                        <td className="p-2 text-right font-mono">{m ? pct(cobertura(m)) : "—"}</td>
                        <td className="p-2 text-right font-mono">{m ? pct(conformidade(m)) : "—"}</td>
                        <td className="p-2 text-right">
                          {m && m.p0 > 0 && <Badge className="mr-1 border-0 bg-rose-600 text-white">P0 {m.p0}</Badge>}
                          {m && m.p1 > 0 && <Badge className="border-0 bg-orange-500 text-white">P1 {m.p1}</Badge>}
                          {m && m.p0 + m.p1 === 0 && <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="p-2 text-right whitespace-nowrap">
                          <SalasDoSetor setor={s} salas={salasDe(s.id)} templateId={c.template_id} podeAjustar={podeAjustar} />
                          {podeAjustar && <EditarSetor setor={s} templateId={c.template_id} />}
                          <Button asChild size="sm" variant="ghost" className="h-8 gap-1"><Link to={`${BASE_ROUTE}/coleta/${s.id}`}><Smartphone className="h-4 w-4" />Coleta</Link></Button>
                          <Button asChild size="sm" variant="outline" className="h-8"><Link to={`${BASE_ROUTE}/ciclos/${cycleId}/setores/${s.id}`}>Abrir</Link></Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="equipe" className="space-y-3">
          {podeEquipe && (
            <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <Select value={novo.user_id || undefined} onValueChange={(v) => setNovo({ ...novo, user_id: v })}>
                <SelectTrigger aria-label="Pessoa"><SelectValue placeholder="Pessoa" /></SelectTrigger>
                <SelectContent>{(pessoas.data ?? []).map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={novo.role} onValueChange={(v) => setNovo({ ...novo, role: v as CycleRole })}>
                <SelectTrigger aria-label="Papel"><SelectValue /></SelectTrigger>
                <SelectContent>{CYCLE_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={novo.sector ?? "todos"} disabled={!papelComSetor} onValueChange={(v) => setNovo({ ...novo, sector: v === "todos" ? null : v })}>
                <SelectTrigger aria-label="Setor"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">{papelComSetor ? "Escolha o setor" : "Ciclo inteiro"}</SelectItem>
                  {(setores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button onClick={incluir} className="gap-1"><Plus className="h-4 w-4" />Incluir</Button>
            </div>
          )}
          {(membros.data ?? []).length === 0 ? <EstadoVazio icone={Users} titulo="Equipe vazia" texto="Inclua avaliadores, revisor e gestores dos setores." /> : (
            <ul className="divide-y rounded-xl border">
              {(membros.data ?? []).map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{pessoas.nome(m.user_id)}</span>
                  <Badge variant="secondary">{ROLE_LABEL[m.role as CycleRole] ?? m.role}</Badge>
                  <Badge variant="outline">{m.cycle_sector_id ? nomeSetor.get(m.cycle_sector_id) ?? "setor" : "ciclo inteiro"}</Badge>
                  {podeEquipe && (
                    <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Remover da equipe" onClick={async () => {
                      try { await removeMember(m.id); toast.success("Removido da equipe"); await qc.invalidateQueries({ queryKey: ["diag"] }); }
                      catch (e) { toast.error("Não foi possível remover", { description: msg(e) }); }
                    }}><Trash2 className="h-4 w-4" /></Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="ambientes" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {(() => { const n = (ambientes.data ?? []).length; const k = (setores.data ?? []).filter((s) => salasDe(s.id).length > 0).length;
              return `${n} ${n === 1 ? "sala" : "salas"} em ${k} ${k === 1 ? "setor" : "setores"}.`; })()}
            {podeAjustar ? " Toque em “Cadastrar salas” no setor. Na vistoria, o mesmo botão aparece na tela de coleta do setor." : ""}
          </p>
          {(setores.data ?? []).length === 0 ? <EstadoVazio titulo="Sem setores" /> : (
            <div className="grid gap-3 md:grid-cols-2">
              {(setores.data ?? []).map((s) => (
                <div key={s.id} className="rounded-xl border">
                  <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                    <span className="min-w-0 truncate text-sm font-medium">{s.name}<span className="ml-1 font-normal text-muted-foreground">· {salasDe(s.id).length}</span></span>
                    <SalasDoSetor setor={s} salas={salasDe(s.id)} templateId={c.template_id} podeAjustar={podeAjustar}
                      gatilho={<Button size="sm" variant={podeAjustar ? "outline" : "ghost"} className="h-8 shrink-0 gap-1">
                        {podeAjustar ? <Plus className="h-4 w-4" /> : <DoorOpen className="h-4 w-4" />}{podeAjustar ? "Cadastrar salas" : "Ver salas"}</Button>} />
                  </div>
                  {salasDe(s.id).length === 0 ? <p className="px-3 py-2 text-xs text-muted-foreground">Nenhuma sala cadastrada.</p> : (
                    <ul className="flex flex-wrap gap-1.5 p-2">
                      {salasDe(s.id).map((a) => (
                        <li key={a.id} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs" title={`${ENVIRONMENT_TYPES[a.environment_type] ?? a.environment_type} · ${(a.domain_codes ?? []).join(" · ") || "sem domínios"}`}>
                          <IconeSala tipo={a.environment_type} className="h-3.5 w-3.5 text-muted-foreground" />{a.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="alertas">
          {(alertas.data ?? []).length === 0 ? <EstadoVazio icone={BellRing} titulo="Nenhum alerta aberto" /> : (
            <ul className="space-y-2">
              {(alertas.data ?? []).map((a) => (
                <li key={a.id} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center">
                  <AlertTriangle className={a.kind === "p0" ? "h-5 w-5 text-rose-600" : "h-5 w-5 text-amber-500"} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{a.message}</p>
                    <p className="text-xs text-muted-foreground">{TIPO_ALERTA[a.kind] ?? a.kind} · {a.cycle_sector_id ? nomeSetor.get(a.cycle_sector_id) : "ciclo"} · {dataHora(a.created_at)}</p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1" onClick={async () => {
                    try { await ackAlert(a.id); toast.success("Ciência registrada"); await qc.invalidateQueries({ queryKey: ["diag"] }); }
                    catch (e) { toast.error("Sem permissão para dar ciência", { description: msg(e) }); }
                  }}><Check className="h-4 w-4" />Dar ciência</Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {podeLog && (
          <TabsContent value="historico">
            {(log.data ?? []).length === 0 ? <EstadoVazio icone={History} titulo="Sem registros" /> : (
              <ol className="space-y-1 text-sm">
                {(log.data ?? []).map((l) => (
                  <li key={l.id} className="flex flex-col gap-0.5 rounded-lg border px-3 py-2 sm:flex-row sm:gap-3">
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{dataHora(l.created_at)}</span>
                    <span className="shrink-0 text-xs font-medium">{pessoas.nome(l.actor)}</span>
                    <span className="min-w-0 break-words">{descreverLog(l as typeof l & { previous?: Record<string, unknown> | null })}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Últimos 300 registros. O log é imutável.</p>
          </TabsContent>
        )}
      </Tabs>

      <AlertDialog open={!!transicao} onOpenChange={(o) => { if (!o) { setTransicao(null); setMotivo(""); setCiente(false); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{transicao?.rotulo}</AlertDialogTitle>
            <AlertDialogDescription>
              {transicao?.para === "in_progress" && c.status === "planned" && "Os requisitos do modelo serão congelados e os itens de cada setor/ambiente serão gerados. "}
              {transicao?.para === "closed" && "O encerramento exige todos os setores validados. Depois disso, respostas, evidências e validações ficam imutáveis; os planos de ação seguem em acompanhamento. "}
              Confirma a mudança?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {abrindoColeta && pendencias.total > 0 && (
            <div role="alert" className="space-y-2 rounded-lg border border-amber-500/60 bg-amber-50 p-2 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="font-semibold">Pendências antes de abrir a coleta</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {pendencias.semGestor.length > 0 && <li>Sem gestor ({pendencias.semGestor.length}): {pendencias.semGestor.join(", ")}</li>}
                {pendencias.semRevisor && <li>Sem revisor técnico nem coordenador na equipe</li>}
                {pendencias.semSalas.length > 0 && <li>Sem salas ({pendencias.semSalas.length}): {pendencias.semSalas.join(", ")}</li>}
                {pendencias.semData.length > 0 && <li>Sem data agendada ({pendencias.semData.length}): {pendencias.semData.join(", ")}</li>}
              </ul>
              <label className="flex items-center gap-2 font-medium">
                <Checkbox checked={ciente} onCheckedChange={(v) => setCiente(v === true)} />
                Estou ciente e quero abrir a coleta assim mesmo
              </label>
            </div>
          )}
          {transicao?.para === "closed" && fechamento.bloqueiam > 0 && (
            <p className="rounded-lg border border-rose-500/50 bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
              Ainda faltam {fechamento.bloqueiam} setor(es) sem validação. Use o filtro “Só os que bloqueiam o encerramento” na aba Setores.
            </p>
          )}
          {transicao && exigeMotivo(c.status, transicao.para) && (
            <div className="space-y-1.5">
              <Label htmlFor="motivo">Motivo da reabertura (mínimo de 10 caracteres)</Label>
              <Textarea id="motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={mudar.isPending || (!!transicao && exigeMotivo(c.status, transicao.para) && motivo.trim().length < 10)
              || (abrindoColeta && pendencias.total > 0 && !ciente)}
              onClick={(e) => { e.preventDefault(); if (transicao) mudar.mutate({ para: transicao.para, nota: motivo.trim() || undefined }); }}>
              {mudar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModuleShell>
  );
}
