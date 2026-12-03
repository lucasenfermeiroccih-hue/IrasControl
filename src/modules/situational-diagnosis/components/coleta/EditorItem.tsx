import { useState } from "react";
import { AlertTriangle, BookOpen, ChevronDown, CloudOff, Loader2, Check, XCircle, GitMerge } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CRITICALITY_LABEL, RESPONSE_STATUSES, SHIFTS, STATUS_INFO, type ResponseStatus } from "../../constants";
import type { CycleRequirement, Evidence, Response } from "../../types";
import { PriorityBadge, StateBadge } from "../Badges";
import { nprDe, prioridadeDe, validarEnvio, type EstadoLocal, type Rascunho } from "../../lib/coleta";
import { PainelEvidencias } from "./PainelEvidencias";

const COR_BOTAO: Record<ResponseStatus, string> = {
  C: "data-[on=true]:bg-emerald-600 data-[on=true]:border-emerald-600",
  PC: "data-[on=true]:bg-amber-500 data-[on=true]:border-amber-500 data-[on=true]:!text-amber-950",
  NC: "data-[on=true]:bg-rose-600 data-[on=true]:border-rose-600",
  NA: "data-[on=true]:bg-slate-500 data-[on=true]:border-slate-500",
  NO: "data-[on=true]:bg-violet-600 data-[on=true]:border-violet-600",
};

export function EstadoItem({ estado, erro }: { estado: EstadoLocal; erro?: string }) {
  const mapa = {
    salvo: { Icone: Check, texto: "Salvo", cor: "text-emerald-700 dark:text-emerald-300" },
    pendente: { Icone: Loader2, texto: "Pendente de sincronização", cor: "text-sky-700 dark:text-sky-300" },
    erro: { Icone: XCircle, texto: "Erro", cor: "text-rose-700 dark:text-rose-300" },
    conflito: { Icone: GitMerge, texto: "Conflito", cor: "text-orange-700 dark:text-orange-300" },
  }[estado];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", mapa.cor)} title={erro}>
      <mapa.Icone className={cn("h-3.5 w-3.5", estado === "pendente" && "animate-spin")} />
      {mapa.texto}{erro && estado !== "salvo" ? `: ${erro}` : ""}
    </span>
  );
}

function Escala({ rotulo, valor, onChange, disabled }: { rotulo: string; valor: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{rotulo}</Label>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" disabled={disabled} aria-pressed={valor === n}
            onClick={() => onChange(valor === n ? null : n)}
            className={cn("h-11 rounded-lg border text-sm font-semibold transition-colors disabled:opacity-50",
              valor === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Formulário de um item da coleta (uma pergunta). */
export function EditorItem({
  req, resp, rascunho, estado, erro, onChange, onEnviar, turnos, evidencias, maxMb, editavel, online, ambiente,
}: {
  req: CycleRequirement;
  resp: Response;
  rascunho: Rascunho;
  estado: EstadoLocal;
  erro?: string;
  onChange: (d: Rascunho) => void;
  onEnviar: () => void;
  turnos: string[];
  evidencias: Evidence[];
  maxMb: number;
  editavel: boolean;
  online: boolean;
  ambiente?: string | null;
}) {
  const [detalhes, setDetalhes] = useState(false);
  const set = (p: Partial<Rascunho>) => onChange({ ...rascunho, ...p });
  const valorNpr = nprDe(rascunho);
  const prio = prioridadeDe(rascunho);
  const temEvidencia = evidencias.some((e) => e.privacy_status !== "blocked");
  const pendencias = validarEnvio(rascunho, req, temEvidencia);
  const comRisco = rascunho.status === "NC" || rascunho.status === "PC" || rascunho.status === "NO" || rascunho.immediate_risk;
  const bloqueado = !editavel || resp.state === "approved";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Badge variant="outline" className="font-mono">{req.code}</Badge>
          <Badge variant="outline">{req.domain_name}</Badge>
          <Badge className={cn("border-0", req.criticality === "critica" ? "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100" : "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100")}>
            {CRITICALITY_LABEL[req.criticality]} · peso {req.weight}
          </Badge>
          {req.evidence_required && <Badge variant="outline" className="border-sky-500 text-sky-700 dark:text-sky-300">Evidência obrigatória</Badge>}
          {ambiente && <Badge variant="secondary">{ambiente}</Badge>}
          <StateBadge state={resp.state} />
        </div>
        <p className="text-base font-medium leading-snug sm:text-lg">{req.question}</p>
        {req.subdomain && <p className="text-xs text-muted-foreground">{req.subdomain}</p>}
        <button type="button" onClick={() => setDetalhes((v) => !v)} className="flex min-h-11 items-center gap-1 text-sm text-primary">
          <BookOpen className="h-4 w-4" />Como verificar, evidência esperada e referência
          <ChevronDown className={cn("h-4 w-4 transition-transform", detalhes && "rotate-180")} />
        </button>
        {detalhes && (
          <dl className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
            {req.how_to_verify && <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Como verificar</dt><dd>{req.how_to_verify}</dd></div>}
            {req.expected_evidence && <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Evidência esperada</dt><dd>{req.expected_evidence}</dd></div>}
            {req.method && <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Método</dt><dd>{req.method}</dd></div>}
            {req.reference && <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Referência</dt><dd>{req.reference}</dd></div>}
          </dl>
        )}
        {resp.state === "returned" && resp.review_comment && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-50 p-2 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
            <strong>Devolvido pela revisão:</strong> {resp.review_comment}
          </p>
        )}
        {resp.state === "approved" && (
          <p className="rounded-lg border bg-muted/40 p-2 text-sm">Item aprovado na revisão técnica: alterações só pela revisão.</p>
        )}
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Resposta">
        {RESPONSE_STATUSES.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={rascunho.status === s} data-on={rascunho.status === s}
            disabled={bloqueado} title={STATUS_INFO[s].descricao}
            onClick={() => set({ status: rascunho.status === s ? null : s })}
            className={cn("flex h-14 flex-col items-center justify-center rounded-xl border-2 bg-background font-mono text-lg font-bold transition-colors disabled:opacity-50 data-[on=true]:text-white",
              COR_BOTAO[s])}>
            {s}
            <span className="font-sans text-[9px] font-normal leading-none opacity-80">{STATUS_INFO[s].label.split(" ")[0]}</span>
          </button>
        ))}
      </div>

      {rascunho.status === "NA" && (
        <div className="space-y-1">
          <Label htmlFor={`na-${resp.id}`}>Justificativa do NA *</Label>
          <Textarea id={`na-${resp.id}`} value={rascunho.na_justification} disabled={bloqueado} maxLength={1000}
            onChange={(e) => set({ na_justification: e.target.value })} placeholder="Por que este requisito não se aplica aqui?" />
        </div>
      )}

      {(rascunho.status === "NC" || rascunho.status === "PC" || rascunho.status === "NO") && (
        <div className="space-y-1">
          <Label htmlFor={`ach-${resp.id}`}>Achado objetivo {rascunho.status !== "NO" && "*"}</Label>
          <Textarea id={`ach-${resp.id}`} value={rascunho.finding} disabled={bloqueado} maxLength={2000}
            onChange={(e) => set({ finding: e.target.value })}
            placeholder="O que foi observado (fato, local, quantidade) — sem nomes ou dados de pacientes" />
        </div>
      )}

      {comRisco && (
        <div className="space-y-3 rounded-xl border p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Risco</p>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">NPR</span>
              <span className="num-display text-xl">{valorNpr ?? "—"}</span>
              <PriorityBadge priority={prio} />
            </div>
          </div>
          <Escala rotulo="Impacto" valor={rascunho.impact} disabled={bloqueado} onChange={(v) => set({ impact: v })} />
          <Escala rotulo="Probabilidade" valor={rascunho.probability} disabled={bloqueado} onChange={(v) => set({ probability: v })} />
          <Escala rotulo="Urgência" valor={rascunho.urgency} disabled={bloqueado} onChange={(v) => set({ urgency: v })} />
          <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-1"><AlertTriangle className="h-4 w-4 text-rose-600" />Risco imediato / ilegalidade grave (P0)</span>
            <Switch checked={rascunho.immediate_risk} disabled={bloqueado} onCheckedChange={(v) => set({ immediate_risk: v })} />
          </label>
          {rascunho.immediate_risk && (
            <div className="space-y-1">
              <Label htmlFor={`jri-${resp.id}`}>Justificativa do P0 *</Label>
              <Textarea id={`jri-${resp.id}`} value={rascunho.immediate_risk_justification} disabled={bloqueado} maxLength={1000}
                onChange={(e) => set({ immediate_risk_justification: e.target.value })} />
            </div>
          )}
          {(prio === "P0" || prio === "P1" || rascunho.immediate_action) && (
            <div className="space-y-1">
              <Label htmlFor={`acao-${resp.id}`}>Barreira / ação imediata {prio === "P0" && "*"}</Label>
              <Textarea id={`acao-${resp.id}`} value={rascunho.immediate_action} disabled={bloqueado} maxLength={1000}
                onChange={(e) => set({ immediate_action: e.target.value })} placeholder="O que foi feito agora para conter o risco" />
            </div>
          )}
          {prio === "P0" && (
            <p className="rounded-lg bg-rose-600 p-2 text-xs font-medium text-white">
              P0: ao enviar, o coordenador e o gestor do setor recebem alerta imediato.
            </p>
          )}
        </div>
      )}

      {turnos.length > 0 && (
        <div className="space-y-1">
          <Label className="text-xs">Turno da observação</Label>
          <div className="flex flex-wrap gap-1.5">
            {turnos.map((t) => (
              <button key={t} type="button" disabled={bloqueado} aria-pressed={rascunho.shift === t}
                onClick={() => set({ shift: rascunho.shift === t ? null : t })}
                className={cn("h-11 rounded-lg border px-3 text-sm", rascunho.shift === t ? "border-primary bg-primary/10 font-medium" : "bg-background")}>
                {SHIFTS[t] ?? t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-semibold">Evidências</p>
        <PainelEvidencias response={resp} evidencias={evidencias} maxMb={maxMb} podeEnviar={!bloqueado} online={online} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <span className="flex items-center gap-1">
          {!online && <CloudOff className="h-3.5 w-3.5 text-amber-600" />}
          <EstadoItem estado={estado} erro={erro} />
        </span>
        {!bloqueado && (
          <Button type="button" className="h-11" variant={pendencias.length ? "outline" : "default"} onClick={onEnviar}
            disabled={!rascunho.status}>
            {resp.state === "submitted" ? "Reenviar item" : "Enviar item"}
          </Button>
        )}
      </div>
      {!bloqueado && rascunho.status && pendencias.length > 0 && (
        <ul className="space-y-0.5 text-xs text-amber-800 dark:text-amber-200">
          {pendencias.map((p) => <li key={p}>• {p}</li>)}
        </ul>
      )}
    </div>
  );
}
