import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { saveAction } from "../../api";
import { ACTION_STATUS_LABEL, type Priority } from "../../constants";
import type { ActionPlan, CycleSector } from "../../types";
import type { Person } from "../../api";
import { Campo } from "./Campo";
import { errosAcao, type RascunhoAcao } from "../../lib/gestao";

const NENHUM = "__nenhum__";


export function AcaoDialog({ aberto, onClose, inicial, hospitalId, cycleId, userId, setores, pessoas, onSalvo, somenteLeitura = false }: {
  aberto: boolean; onClose: () => void; inicial: RascunhoAcao | null; hospitalId: string; cycleId: string; userId: string | null;
  setores: CycleSector[]; pessoas: Person[]; onSalvo: () => void; somenteLeitura?: boolean;
}) {
  const [a, setA] = useState<RascunhoAcao>({});
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  useEffect(() => { if (aberto) { setA({ status: "not_started", priority: "P3", progress: 0, ...(inicial ?? {}) }); setTentou(false); } }, [aberto, inicial]);
  const set = <K extends keyof ActionPlan>(k: K, v: ActionPlan[K] | null) => setA((x) => ({ ...x, [k]: v }));
  const erros = errosAcao(a);
  const mostrar = (k: string) => (tentou ? erros[k] : null);
  const verificando = a.status === "done" || a.status === "validated";

  const salvar = async () => {
    setTentou(true);
    if (Object.keys(erros).length) return;
    setSalvando(true);
    try {
      const novo = !a.id;
      const verificada = a.status === "validated" && !inicial?.verified_at;
      await saveAction({
        ...a, hospital_id: hospitalId, cycle_id: cycleId,
        what: (a.what ?? "").trim(),
        who_name: a.who_user_id ? null : (a.who_name ?? "").trim() || null,
        estimated_cost: a.estimated_cost === undefined || a.estimated_cost === null || String(a.estimated_cost) === "" ? null : Number(a.estimated_cost),
        ...(novo ? { created_by: userId } as Partial<ActionPlan> : {}),
        ...(verificada ? { verified_at: new Date().toISOString(), verified_by: userId } as Partial<ActionPlan> : {}),
      });
      toast.success(novo ? "Ação criada" : "Ação atualizada");
      onSalvo();
      onClose();
    } catch (e) {
      toast.error("Não foi possível salvar a ação", { description: (e as Error).message });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{a.id ? "Editar ação (5W2H)" : "Nova ação (5W2H)"}</DialogTitle>
          <DialogDescription>O quê, por quê, onde, quem, quando, como e quanto — com indicador, meta e verificação de eficácia.</DialogDescription>
        </DialogHeader>
        <fieldset disabled={somenteLeitura || salvando} className="grid gap-3 sm:grid-cols-2">
          <Campo id="ac-causa" rotulo="Problema / causa" className="space-y-1.5 sm:col-span-2">
            <Textarea id="ac-causa" rows={2} value={a.problem_cause ?? ""} onChange={(e) => set("problem_cause", e.target.value)} />
          </Campo>
          <Campo id="ac-what" rotulo="O quê (What) *" erro={mostrar("what")} className="space-y-1.5 sm:col-span-2">
            <Textarea id="ac-what" rows={2} value={a.what ?? ""} onChange={(e) => set("what", e.target.value)} />
          </Campo>
          <Campo id="ac-why" rotulo="Por quê (Why)">
            <Textarea id="ac-why" rows={2} value={a.why ?? ""} onChange={(e) => set("why", e.target.value)} />
          </Campo>
          <Campo id="ac-how" rotulo="Como (How)">
            <Textarea id="ac-how" rows={2} value={a.how ?? ""} onChange={(e) => set("how", e.target.value)} />
          </Campo>
          <Campo id="ac-setor" rotulo="Setor">
            <Select value={a.cycle_sector_id ?? NENHUM} onValueChange={(v) => set("cycle_sector_id", v === NENHUM ? null : v)}>
              <SelectTrigger id="ac-setor"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Ciclo (geral)</SelectItem>
                {setores.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="ac-where" rotulo="Onde (Where)">
            <Input id="ac-where" value={a.where_text ?? ""} onChange={(e) => set("where_text", e.target.value)} placeholder="Local exato" />
          </Campo>
          <Campo id="ac-who" rotulo="Quem (Who)" erro={mostrar("who")}>
            <Select value={a.who_user_id ?? NENHUM} onValueChange={(v) => set("who_user_id", v === NENHUM ? null : v)}>
              <SelectTrigger id="ac-who"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Outro (digitar nome)</SelectItem>
                {pessoas.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!a.who_user_id && (
              <Input aria-label="Nome do responsável" className="mt-1.5" value={a.who_name ?? ""} placeholder="Nome ou área responsável"
                onChange={(e) => set("who_name", e.target.value)} />
            )}
          </Campo>
          <Campo id="ac-due" rotulo="Quando (prazo)" erro={mostrar("due_date")}>
            <Input id="ac-due" type="date" value={a.due_date ?? ""} onChange={(e) => set("due_date", e.target.value || null)} />
          </Campo>
          <Campo id="ac-cost" rotulo="Quanto (R$)" erro={mostrar("estimated_cost")}>
            <Input id="ac-cost" type="number" min={0} step="0.01" inputMode="decimal" value={a.estimated_cost ?? ""}
              onChange={(e) => set("estimated_cost", e.target.value === "" ? null : Number(e.target.value))} />
          </Campo>
          <Campo id="ac-prio" rotulo="Prioridade">
            <Select value={a.priority ?? "P3"} onValueChange={(v) => set("priority", v as Priority)}>
              <SelectTrigger id="ac-prio"><SelectValue /></SelectTrigger>
              <SelectContent>{(["P0", "P1", "P2", "P3"] as const).map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </Campo>
          <Campo id="ac-ind" rotulo="Indicador">
            <Input id="ac-ind" value={a.indicator ?? ""} onChange={(e) => set("indicator", e.target.value)} />
          </Campo>
          <Campo id="ac-meta" rotulo="Meta">
            <Input id="ac-meta" value={a.target ?? ""} onChange={(e) => set("target", e.target.value)} />
          </Campo>
          <Campo id="ac-status" rotulo="Status">
            <Select value={a.status ?? "not_started"} onValueChange={(v) => setA((x) => ({ ...x, status: v, progress: v === "done" || v === "validated" ? 100 : x.progress }))}>
              <SelectTrigger id="ac-status"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(ACTION_STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </Campo>
          <Campo id="ac-prog" rotulo={`Progresso: ${a.progress ?? 0}%`}>
            <Slider id="ac-prog" min={0} max={100} step={5} value={[a.progress ?? 0]} onValueChange={([v]) => set("progress", v)} className="py-2" />
          </Campo>
          {verificando && (
            <div className="grid gap-3 rounded-xl border border-teal-600/30 bg-teal-50/50 p-3 dark:bg-teal-950/20 sm:col-span-2 sm:grid-cols-2">
              <p className="text-sm font-medium sm:col-span-2">Conclusão e verificação de eficácia</p>
              <Campo id="ac-evid" rotulo="Evidência de conclusão" className="space-y-1.5 sm:col-span-2">
                <Textarea id="ac-evid" rows={2} value={a.completion_evidence ?? ""} onChange={(e) => set("completion_evidence", e.target.value)} />
              </Campo>
              <Campo id="ac-check" rotulo="Como a eficácia foi verificada">
                <Textarea id="ac-check" rows={2} value={a.effectiveness_check ?? ""} onChange={(e) => set("effectiveness_check", e.target.value)} />
              </Campo>
              <Campo id="ac-res" rotulo="Resultado" erro={mostrar("effectiveness_result")}>
                <Select value={a.effectiveness_result ?? NENHUM}
                  onValueChange={(v) => set("effectiveness_result", v === NENHUM ? null : v as ActionPlan["effectiveness_result"])}>
                  <SelectTrigger id="ac-res"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NENHUM}>Ainda não verificada</SelectItem>
                    <SelectItem value="effective">Eficaz</SelectItem>
                    <SelectItem value="partially_effective">Parcialmente eficaz</SelectItem>
                    <SelectItem value="not_effective">Não eficaz</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo id="ac-resid" rotulo="Risco residual" className="space-y-1.5 sm:col-span-2">
                <Input id="ac-resid" value={a.residual_risk ?? ""} onChange={(e) => set("residual_risk", e.target.value)} />
              </Campo>
              {a.status === "done" && a.effectiveness_result && (
                <Button type="button" variant="secondary" className="sm:col-span-2" onClick={() => set("status", "validated")}>
                  Marcar eficácia verificada
                </Button>
              )}
            </div>
          )}
        </fieldset>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          {!somenteLeitura && (
            <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
