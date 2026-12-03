import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, History, Loader2, SearchCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { LinhaEvidencia } from "../components/coleta/PainelEvidencias";
import { CRITICALITY_LABEL, RESPONSE_STATUSES, SHIFTS, STATUS_INFO, type ResponseStatus } from "../constants";
import {
  batchApprove, listAuditLog, listCycleRequirements, listEvidences, listResponses, listReviews, reviewResponse,
} from "../api";
import { useAccess, useCurrentCycle, useCycleSectors, usePeople } from "../hooks/useDiagnosis";
import { aprovavelEmLote, exigeJustificativaAprovacao, ordenarRevisao } from "../lib/coleta";
import type { CycleRequirement, Evidence, Response } from "../types";

type Item = Response & { req: CycleRequirement; code: string; setor: string };

const ACAO_LOG: Record<string, string> = { INSERT: "Criado", UPDATE: "Alterado", DELETE: "Excluído", status_note: "Nota de status" };

function Trilha({ cycleId, item }: { cycleId: string; item: Item }) {
  const { nome } = usePeople();
  const revs = useQuery({ queryKey: ["diag", "revisao", "reviews", cycleId], queryFn: () => listReviews(cycleId) });
  const log = useQuery({ queryKey: ["diag", "revisao", "log", item.id], queryFn: () => listAuditLog(cycleId, item.id) });
  const minhas = (revs.data ?? []).filter((r) => r.response_id === item.id);
  if (revs.isLoading || log.isLoading) return <Loader2 className="h-4 w-4 animate-spin" />;
  return (
    <ol className="space-y-1.5 text-xs">
      {minhas.map((r) => (
        <li key={r.id} className="rounded-lg border p-2">
          <strong>{r.decision === "approved" ? "Aprovado" : r.decision === "returned" ? "Devolvido" : "Reclassificado"}</strong>
          {r.previous_status !== r.new_status && <> {r.previous_status} → {r.new_status}</>}
          {" · "}{nome(r.reviewer_id)} · {new Date(r.created_at).toLocaleString("pt-BR")}
          {(r.comment || r.justification) && <p className="text-muted-foreground">{r.justification ?? r.comment}</p>}
        </li>
      ))}
      {(log.data ?? []).map((l) => (
        <li key={l.id} className="rounded-lg bg-muted/40 p-2">
          {ACAO_LOG[l.action] ?? l.action} · {nome(l.actor)} · {new Date(l.created_at).toLocaleString("pt-BR")}
          {Object.keys(l.changed ?? {}).length > 0 && (
            <span className="block break-words text-muted-foreground">
              {Object.entries(l.changed).slice(0, 6).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}
            </span>
          )}
        </li>
      ))}
      {minhas.length === 0 && (log.data ?? []).length === 0 && <li className="text-muted-foreground">Sem registros.</li>}
    </ol>
  );
}

function DialogoRevisao({ item, evidencias, cycleId, onClose }: { item: Item; evidencias: Evidence[]; cycleId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [modo, setModo] = useState<"approved" | "returned" | "reclassified">("approved");
  const [comentario, setComentario] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [novo, setNovo] = useState<ResponseStatus | "">("");
  const [salvando, setSalvando] = useState(false);
  const [verTrilha, setVerTrilha] = useState(false);
  const precisaJust = modo === "approved" && exigeJustificativaAprovacao(item, item.req.criticality);

  const erro = (() => {
    if (modo === "returned" && comentario.trim().length < 5) return "Escreva o comentário para o avaliador (mínimo 5 caracteres).";
    if (modo === "reclassified" && !novo) return "Escolha o novo status.";
    if (modo === "reclassified" && justificativa.trim().length < 10) return "Justifique a reclassificação (mínimo 10 caracteres).";
    if (precisaJust && justificativa.trim().length < 10) return "NC crítica/alta sem ação imediata: justifique a aprovação (mínimo 10 caracteres).";
    return null;
  })();

  const salvar = async () => {
    if (erro) { toast.error(erro); return; }
    setSalvando(true);
    try {
      await reviewResponse({
        response_id: item.id, decision: modo, comment: comentario.trim() || undefined,
        justification: justificativa.trim() || undefined, new_status: modo === "reclassified" ? novo : undefined,
      });
      toast.success(modo === "approved" ? "Item aprovado" : modo === "returned" ? "Item devolvido ao avaliador" : "Item reclassificado");
      await qc.invalidateQueries({ queryKey: ["diag"] });
      onClose();
    } catch (e) {
      toast.error("Não foi possível registrar a revisão", { description: (e as Error).message });
    } finally { setSalvando(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
            <StatusBadge status={item.status} /><PriorityBadge priority={item.priority} />
            <span className="font-mono text-sm">{item.req.code}</span> · {item.setor}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase text-muted-foreground">Requisito</h3>
              <p className="font-medium">{item.req.question}</p>
              <p className="text-xs text-muted-foreground">{item.req.domain_name} · {CRITICALITY_LABEL[item.req.criticality]} (peso {item.req.weight})</p>
              {item.req.expected_evidence && <p><span className="text-xs font-semibold">Evidência esperada: </span>{item.req.expected_evidence}</p>}
              {item.req.how_to_verify && <p><span className="text-xs font-semibold">Como verificar: </span>{item.req.how_to_verify}</p>}
            </section>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase text-muted-foreground">Resposta do avaliador</h3>
              <p><strong>{item.status ? STATUS_INFO[item.status].label : "—"}</strong>{item.shift ? ` · ${SHIFTS[item.shift] ?? item.shift}` : ""}</p>
              {item.finding && <p><span className="text-xs font-semibold">Achado: </span>{item.finding}</p>}
              {item.na_justification && <p><span className="text-xs font-semibold">Justificativa NA: </span>{item.na_justification}</p>}
              {item.npr !== null && <p><span className="text-xs font-semibold">NPR: </span>{item.impact}×{item.probability}×{item.urgency} = {item.npr}</p>}
              {item.immediate_risk && <p className="text-rose-700 dark:text-rose-300"><strong>Risco imediato:</strong> {item.immediate_risk_justification}</p>}
              {item.immediate_action && <p><span className="text-xs font-semibold">Ação imediata: </span>{item.immediate_action}</p>}
            </section>
          </div>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Evidências ({evidencias.length})</h3>
            {evidencias.length === 0 ? <p className="text-muted-foreground">Sem evidência anexada{item.req.evidence_required ? " — requisito exige evidência" : ""}.</p>
              : <ul className="space-y-1.5">{evidencias.map((e) => <LinhaEvidencia key={e.id} e={e} revisor />)}</ul>}
          </section>

          <section className="space-y-3 rounded-xl border p-3">
            <div className="grid grid-cols-3 gap-1.5">
              {([["approved", "Aprovar"], ["returned", "Devolver"], ["reclassified", "Reclassificar"]] as const).map(([v, r]) => (
                <Button key={v} type="button" variant={modo === v ? "default" : "outline"} className="h-11" onClick={() => setModo(v)}>{r}</Button>
              ))}
            </div>
            {modo === "reclassified" && (
              <div className="space-y-1">
                <Label>Novo status *</Label>
                <div className="grid grid-cols-5 gap-1">
                  {RESPONSE_STATUSES.filter((s) => s !== item.status).map((s) => (
                    <Button key={s} type="button" variant={novo === s ? "default" : "outline"} className="h-11 font-mono" onClick={() => setNovo(s)}>{s}</Button>
                  ))}
                </div>
              </div>
            )}
            {(modo === "returned" || modo === "approved") && (
              <div className="space-y-1">
                <Label htmlFor="rev-com">{modo === "returned" ? "Comentário para o avaliador *" : "Comentário (opcional)"}</Label>
                <Textarea id="rev-com" value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={2000} />
              </div>
            )}
            {(modo === "reclassified" || precisaJust) && (
              <div className="space-y-1">
                <Label htmlFor="rev-just">Justificativa *</Label>
                <Textarea id="rev-just" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={2000}
                  placeholder={precisaJust ? "Por que aprovar esta NC sem ação imediata registrada?" : "Motivo técnico da mudança de classificação"} />
              </div>
            )}
            {erro && <p className="text-xs text-amber-700 dark:text-amber-300">{erro}</p>}
            <Button className="h-11 w-full" onClick={salvar} disabled={salvando}>
              {salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Registrar revisão
            </Button>
          </section>

          <section>
            <Button variant="ghost" className="h-11" onClick={() => setVerTrilha((v) => !v)}><History className="mr-1 h-4 w-4" />Trilha de mudanças</Button>
            {verTrilha && <Trilha cycleId={cycleId} item={item} />}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Revisao() {
  const { cycleId, cycle } = useCurrentCycle();
  const { pode, isLoading: carregandoAcesso } = useAccess(cycleId);
  const setores = useCycleSectors(cycleId);
  const qc = useQueryClient();
  const reqs = useQuery({ queryKey: ["diag", "coleta", "reqs", cycleId], queryFn: () => listCycleRequirements(cycleId!), enabled: !!cycleId, staleTime: 10 * 60_000 });
  const resps = useQuery({ queryKey: ["diag", "revisao", "resps", cycleId], queryFn: () => listResponses(cycleId!), enabled: !!cycleId });
  const evid = useQuery({ queryKey: ["diag", "revisao", "evid", cycleId], queryFn: () => listEvidences(cycleId!), enabled: !!cycleId });

  const [fSetor, setFSetor] = useState("");
  const [fDominio, setFDominio] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [aberto, setAberto] = useState<Item | null>(null);
  const [lote, setLote] = useState(false);

  const nomeSetor = useMemo(() => new Map((setores.data ?? []).map((s) => [s.id, s.name])), [setores.data]);
  const evidPorItem = useMemo(() => {
    const m = new Map<string, Evidence[]>();
    for (const e of evid.data ?? []) m.set(e.response_id, [...(m.get(e.response_id) ?? []), e]);
    return m;
  }, [evid.data]);

  const fila = useMemo(() => {
    const porReq = new Map((reqs.data ?? []).map((r) => [r.id, r]));
    const itens: Item[] = [];
    for (const r of resps.data ?? []) {
      const req = porReq.get(r.cycle_requirement_id);
      if (!req || r.state !== "submitted") continue;
      itens.push({ ...r, req, code: req.code, setor: nomeSetor.get(r.cycle_sector_id) ?? "—" });
    }
    return ordenarRevisao(itens).filter((i) =>
      (!fSetor || i.cycle_sector_id === fSetor) && (!fDominio || i.req.domain_code === fDominio) && (!fStatus || i.status === fStatus));
  }, [reqs.data, resps.data, nomeSetor, fSetor, fDominio, fStatus]);

  const privacidadePendente = (evid.data ?? []).filter((e) => e.privacy_status === "pending_review");
  const dominios = useMemo(() => [...new Map((reqs.data ?? []).map((r) => [r.domain_code, r.domain_name]))], [reqs.data]);
  const selecionaveis = fila.filter(aprovavelEmLote);

  const aprovarLote = async () => {
    const ids = [...sel].filter((id) => selecionaveis.some((i) => i.id === id));
    if (ids.length === 0) { toast.error("Selecione itens C ou NA sem risco"); return; }
    setLote(true);
    try {
      const r = await batchApprove(ids);
      toast.success(`${r.approved} aprovado(s)${r.skipped ? ` · ${r.skipped} pulado(s) (não elegíveis)` : ""}`);
      setSel(new Set());
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível aprovar em lote", { description: (e as Error).message });
    } finally { setLote(false); }
  };

  const podeRevisar = pode("diagnosis.review");

  return (
    <ModuleShell titulo="Revisão técnica" descricao="Respostas enviadas pelos avaliadores: PC, NC, NO e riscos altos primeiro.">
      {!cycle ? <EstadoVazio titulo="Nenhum ciclo" /> : carregandoAcesso || resps.isLoading || reqs.isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !podeRevisar ? (
        <EstadoVazio icone={SearchCheck} titulo="Revisão restrita" texto="Somente revisores técnicos, coordenadores e administradores revisam respostas." />
      ) : (
        <div className="space-y-3">
          {privacidadePendente.length > 0 && (
            <Card className="border-amber-500/50">
              <CardContent className="space-y-2 p-3">
                <p className="flex items-center gap-2 text-sm font-medium"><ShieldAlert className="h-4 w-4 text-amber-500" />
                  {privacidadePendente.length} evidência(s) aguardando decisão de privacidade</p>
                <ul className="space-y-1.5">{privacidadePendente.map((e) => <LinhaEvidencia key={e.id} e={e} revisor />)}</ul>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Select value={fSetor || "todos"} onValueChange={(v) => setFSetor(v === "todos" ? "" : v)}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os setores</SelectItem>
                {(setores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fDominio || "todos"} onValueChange={(v) => setFDominio(v === "todos" ? "" : v)}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os domínios</SelectItem>
                {dominios.map(([c, n]) => <SelectItem key={c} value={c}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fStatus || "todos"} onValueChange={(v) => setFStatus(v === "todos" ? "" : v)}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {RESPONSE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s} · {STATUS_INFO[s].label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-2 text-sm">
            <span>{fila.length} item(ns) na fila · {selecionaveis.length} elegível(is) para lote (C/NA sem risco)</span>
            <div className="flex gap-2">
              <Button variant="outline" className="h-11" disabled={selecionaveis.length === 0}
                onClick={() => setSel(sel.size === selecionaveis.length ? new Set() : new Set(selecionaveis.map((i) => i.id)))}>
                {sel.size === selecionaveis.length && sel.size > 0 ? "Limpar seleção" : "Selecionar elegíveis"}
              </Button>
              <Button className="h-11" disabled={sel.size === 0 || lote} onClick={aprovarLote}>
                {lote ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCheck className="mr-1 h-4 w-4" />}Aprovar em lote ({sel.size})
              </Button>
            </div>
          </div>

          {fila.length === 0 ? (
            <EstadoVazio icone={SearchCheck} titulo="Nada aguardando revisão" texto="Itens aparecem aqui quando o avaliador envia o setor ou o item." />
          ) : (
            <ul className="space-y-2">
              {fila.map((i) => {
                const ev = evidPorItem.get(i.id) ?? [];
                const elegivel = aprovavelEmLote(i);
                return (
                  <li key={i.id} className={cn("flex items-start gap-2 rounded-2xl border bg-card p-3", (i.priority === "P0" || i.priority === "P1") && "border-rose-500/50")}>
                    <div className="flex h-11 w-8 items-center justify-center">
                      {elegivel && (
                        <Checkbox aria-label="Selecionar para lote" checked={sel.has(i.id)}
                          onCheckedChange={(v) => setSel((s) => { const n = new Set(s); if (v === true) n.add(i.id); else n.delete(i.id); return n; })} />
                      )}
                    </div>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setAberto(i)}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={i.status} /><PriorityBadge priority={i.priority} />
                        <span className="font-mono text-xs">{i.code}</span>
                        <span className="text-xs text-muted-foreground">{i.setor} · {i.req.domain_name}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm">{i.req.question}</p>
                      {i.finding && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">Achado: {i.finding}</p>}
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {ev.length} evidência(s){ev.some((e) => e.privacy_status === "pending_review") && " · privacidade pendente"}
                        {i.req.evidence_required && ev.length === 0 && " · evidência obrigatória ausente"}
                      </p>
                    </button>
                    <Button variant="outline" className="h-11 shrink-0" onClick={() => setAberto(i)}>Revisar</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {aberto && cycleId && (
        <DialogoRevisao item={aberto} cycleId={cycleId} evidencias={evidPorItem.get(aberto.id) ?? []} onClose={() => setAberto(null)} />
      )}
    </ModuleShell>
  );
}
