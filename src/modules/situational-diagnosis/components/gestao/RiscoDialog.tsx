import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveRisk, type Person } from "../../api";
import { npr, reducaoRisco } from "../../calculations/risk";
import { pct } from "../../calculations/scoring";
import { RISK_STATUS_LABEL } from "../../constants";
import type { CycleSector, Risk } from "../../types";
import { errosRisco, type RascunhoRisco } from "../../lib/gestao";
import { Campo } from "./Campo";
import { EscalaNpr } from "./EscalaNpr";

const NENHUM = "__nenhum__";
export interface OpcaoItem { id: string; cycle_sector_id: string; rotulo: string }

export function RiscoDialog({ aberto, onClose, inicial, hospitalId, cycleId, userId, setores, pessoas, itens, onSalvo, somenteLeitura = false }: {
  aberto: boolean; onClose: () => void; inicial: RascunhoRisco | null; hospitalId: string; cycleId: string; userId: string | null;
  setores: CycleSector[]; pessoas: Person[]; itens: OpcaoItem[]; onSalvo: () => void; somenteLeitura?: boolean;
}) {
  const [r, setR] = useState<RascunhoRisco>({});
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (aberto) { setR({ status: "open", immediate_risk: false, ...(inicial ?? {}) }); setTentou(false); } }, [aberto, inicial]);
  const set = <K extends keyof Risk>(k: K, v: Risk[K] | null) => setR((x) => ({ ...x, [k]: v }));
  const erros = errosRisco(r);
  const mostrar = (k: string) => (tentou ? erros[k] : null);
  const inerente = npr(r.impact, r.probability, r.urgency);
  const residual = npr(r.residual_impact, r.residual_probability, r.residual_urgency);
  const itensDoSetor = itens.filter((i) => !r.cycle_sector_id || i.cycle_sector_id === r.cycle_sector_id);

  const salvar = async () => {
    setTentou(true);
    if (Object.keys(erros).length) return;
    setSalvando(true);
    try {
      const novo = !r.id;
      await saveRisk({
        ...r, hospital_id: hospitalId, cycle_id: cycleId, title: (r.title ?? "").trim(),
        owner_name: r.owner_user_id ? null : (r.owner_name ?? "").trim() || null,
        immediate_risk_justification: r.immediate_risk ? r.immediate_risk_justification ?? null : null,
        closed_at: r.status === "closed" ? (r as { closed_at?: string | null }).closed_at ?? new Date().toISOString() : null,
        ...(novo ? { created_by: userId } as Partial<Risk> : {}),
      } as Partial<Risk> & { hospital_id: string; cycle_id: string });
      toast.success(novo ? "Risco registrado" : "Risco atualizado");
      onSalvo();
      onClose();
    } catch (e) {
      toast.error("Não foi possível salvar o risco", { description: (e as Error).message });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{r.id ? "Editar risco" : "Novo risco"}</DialogTitle>
          <DialogDescription>NPR = impacto × probabilidade × urgência. P0: risco imediato ou NPR ≥ 80 (exige barreira imediata).</DialogDescription>
        </DialogHeader>
        <fieldset disabled={somenteLeitura || salvando} className="grid gap-3 sm:grid-cols-2">
          <Campo id="rk-titulo" rotulo="Título *" erro={mostrar("title")} className="space-y-1.5 sm:col-span-2">
            <Input id="rk-titulo" value={r.title ?? ""} onChange={(e) => set("title", e.target.value)} />
          </Campo>
          <Campo id="rk-desc" rotulo="Descrição (sem dados de pacientes)" className="space-y-1.5 sm:col-span-2">
            <Textarea id="rk-desc" rows={2} value={r.description ?? ""} onChange={(e) => set("description", e.target.value)} />
          </Campo>
          <Campo id="rk-setor" rotulo="Setor">
            <Select value={r.cycle_sector_id ?? NENHUM}
              onValueChange={(v) => setR((x) => ({ ...x, cycle_sector_id: v === NENHUM ? null : v, response_id: null }))}>
              <SelectTrigger id="rk-setor"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Ciclo (geral)</SelectItem>
                {setores.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="rk-item" rotulo="Item ligado (opcional)" ajuda="Itens NC/PC/NO do setor">
            <Select value={r.response_id ?? NENHUM} disabled={!r.cycle_sector_id}
              onValueChange={(v) => set("response_id", v === NENHUM ? null : v)}>
              <SelectTrigger id="rk-item"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Nenhum</SelectItem>
                {itensDoSetor.map((i) => <SelectItem key={i.id} value={i.id}>{i.rotulo}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>
          <div className="space-y-1 sm:col-span-2">
            <EscalaNpr titulo="Risco inerente" imediato={!!r.immediate_risk}
              valor={{ impacto: r.impact ?? null, probabilidade: r.probability ?? null, urgencia: r.urgency ?? null }}
              onChange={(v) => setR((x) => ({ ...x, impact: v.impacto ?? undefined, probability: v.probabilidade ?? undefined, urgency: v.urgencia ?? undefined }))} />
            {mostrar("npr") && <p className="text-xs text-destructive">{erros.npr}</p>}
          </div>
          <div className="flex items-start gap-2 sm:col-span-2">
            <Checkbox id="rk-imediato" checked={!!r.immediate_risk} onCheckedChange={(c) => set("immediate_risk", c === true)} />
            <Label htmlFor="rk-imediato" className="leading-snug">Risco imediato ou ilegalidade grave (classifica como P0 mesmo com NPR menor)</Label>
          </div>
          {r.immediate_risk && (
            <Campo id="rk-just" rotulo="Justificativa do risco imediato *" erro={mostrar("justificativa")} className="space-y-1.5 sm:col-span-2">
              <Textarea id="rk-just" rows={2} value={r.immediate_risk_justification ?? ""} onChange={(e) => set("immediate_risk_justification", e.target.value)} />
            </Campo>
          )}
          <Campo id="rk-barreira" rotulo="Barreira imediata aplicada" erro={mostrar("barreira")} ajuda="Obrigatória para P0" className="space-y-1.5 sm:col-span-2">
            <Textarea id="rk-barreira" rows={2} value={r.immediate_barrier ?? ""} onChange={(e) => set("immediate_barrier", e.target.value)} />
          </Campo>
          <Campo id="rk-dono" rotulo="Responsável">
            <Select value={r.owner_user_id ?? NENHUM} onValueChange={(v) => set("owner_user_id", v === NENHUM ? null : v)}>
              <SelectTrigger id="rk-dono"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Outro (digitar nome)</SelectItem>
                {pessoas.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!r.owner_user_id && (
              <Input aria-label="Nome do responsável" className="mt-1.5" value={r.owner_name ?? ""} placeholder="Nome ou área"
                onChange={(e) => set("owner_name", e.target.value)} />
            )}
          </Campo>
          <Campo id="rk-prazo" rotulo="Prazo">
            <Input id="rk-prazo" type="date" value={r.due_date ?? ""} onChange={(e) => set("due_date", e.target.value || null)} />
          </Campo>
          <Campo id="rk-status" rotulo="Status">
            <Select value={r.status ?? "open"} onValueChange={(v) => set("status", v as Risk["status"])}>
              <SelectTrigger id="rk-status"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(RISK_STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </Campo>
          <div className="space-y-1 sm:col-span-2">
            <EscalaNpr titulo="Risco residual (depois das medidas)"
              valor={{ impacto: r.residual_impact ?? null, probabilidade: r.residual_probability ?? null, urgencia: r.residual_urgency ?? null }}
              onChange={(v) => setR((x) => ({ ...x, residual_impact: v.impacto, residual_probability: v.probabilidade, residual_urgency: v.urgencia }))} />
            {mostrar("residual") && <p className="text-xs text-destructive">{erros.residual}</p>}
            {inerente !== null && residual !== null && (
              <p className="text-xs text-muted-foreground">Redução do risco: <strong>{pct(reducaoRisco(inerente, residual))}</strong> (NPR {inerente} → {residual})</p>
            )}
          </div>
        </fieldset>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          {!somenteLeitura && <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
