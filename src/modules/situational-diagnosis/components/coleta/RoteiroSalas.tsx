import { useState, type ReactNode } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, ChevronsUpDown, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { IconeSala } from "../ciclos/TipoSala";
import type { CycleEnvironment } from "../../types";

type Progresso = { feitos: number; total: number };

/**
 * Roteiro do levantamento do setor (geral + cada sala), sem barra de rolagem:
 * um seletor com a parte atual e setas para a anterior/próxima; ao tocar,
 * abre a lista de partes em cartões (como a lista de setores), com progresso
 * de cada uma; embaixo, uma trilha mostra o andamento de todas de uma vez.
 */
export function RoteiroSalas({ ordem, escopo, progresso, salas, nome, onTrocar, setorInteiro, cadastrarSala }: {
  ordem: string[]; escopo: string; progresso: Map<string, Progresso>; salas: CycleEnvironment[];
  nome: (k: string) => string; onTrocar: (k: string) => void; setorInteiro: Progresso;
  /** botão de cadastrar sala (abre o diálogo de salas); some quando não pode cadastrar */
  cadastrarSala?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const i = Math.max(0, ordem.indexOf(escopo));
  const p = (k: string) => progresso.get(k) ?? { feitos: 0, total: 0 };
  const completo = (k: string) => p(k).total > 0 && p(k).feitos === p(k).total;
  const pct = (k: string) => (p(k).total ? (p(k).feitos / p(k).total) * 100 : 0);
  const concluidas = ordem.filter(completo).length;
  const icone = (k: string, cls = "h-5 w-5") => (k === "setor"
    ? <ClipboardList className={cn(cls, "shrink-0")} />
    : <IconeSala tipo={salas.find((s) => s.id === k)?.environment_type ?? "outro"} className={cls} />);
  const ir = (k: string) => { setAberto(false); if (k !== escopo) onTrocar(k); };

  return (
    <div className="space-y-2 rounded-2xl border bg-muted/30 p-2">
      <button type="button" onClick={() => setAberto(true)} aria-haspopup="dialog"
        aria-label={`Parte atual: ${nome(escopo)}, ${p(escopo).feitos} de ${p(escopo).total} itens. Toque para escolher outra sala`}
        className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-left shadow-sm transition-colors hover:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
          completo(escopo) ? "bg-emerald-600 text-white" : "bg-primary/10 text-primary")}>
          {completo(escopo) ? <CheckCircle2 className="h-5 w-5" /> : icone(escopo)}
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {i === 0 ? "Geral do setor" : `Sala ${i} de ${ordem.length - 1}`}
          </span>
          <span className="block truncate text-base font-semibold leading-tight">{nome(escopo)}</span>
          <span className="flex items-center gap-2">
            <Progress value={pct(escopo)} className="h-1.5 flex-1" />
            <span className="num-display whitespace-nowrap text-xs">{p(escopo).feitos}/{p(escopo).total}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-center text-[10px] font-medium text-primary">
          <ChevronsUpDown className="h-5 w-5" />trocar
        </span>
      </button>

      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-full bg-card"
          disabled={i === 0} onClick={() => ir(ordem[i - 1])} aria-label={i > 0 ? `Parte anterior: ${nome(ordem[i - 1])}` : "Parte anterior"}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-1" role="tablist" aria-label="Andamento das partes do levantamento">
          {ordem.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={k === escopo} onClick={() => ir(k)}
              title={`${nome(k)}: ${p(k).feitos}/${p(k).total}`} aria-label={`${nome(k)}: ${p(k).feitos} de ${p(k).total}`}
              className={cn("relative h-2.5 min-w-[6px] flex-1 overflow-hidden rounded-full bg-muted-foreground/15 transition-all",
                k === escopo && "h-3.5 ring-2 ring-primary ring-offset-1 ring-offset-background")}>
              <span className={cn("absolute inset-y-0 left-0 rounded-full", completo(k) ? "bg-emerald-600" : "bg-primary/70")}
                style={{ width: `${pct(k)}%` }} />
            </button>
          ))}
        </div>
        <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-full bg-card"
          disabled={i >= ordem.length - 1} onClick={() => ir(ordem[i + 1])}
          aria-label={i < ordem.length - 1 ? `Próxima parte: ${nome(ordem[i + 1])}` : "Próxima parte"}>
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 px-1 text-[11px] text-muted-foreground">
        <span>{concluidas} de {ordem.length} {ordem.length === 1 ? "parte concluída" : "partes concluídas"}</span>
        <span>Setor inteiro: {setorInteiro.feitos}/{setorInteiro.total} itens</span>
      </p>

      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side="bottom" className="mx-auto max-h-[85vh] max-w-2xl overflow-y-auto rounded-t-2xl">
          <SheetHeader className="text-left">
            <SheetTitle>Roteiro do levantamento</SheetTitle>
            <SheetDescription>
              Escolha o geral do setor ou uma sala. {concluidas} de {ordem.length} concluídas · setor inteiro {setorInteiro.feitos}/{setorInteiro.total} itens.
            </SheetDescription>
          </SheetHeader>
          <ul className="mt-4 space-y-2">
            {ordem.map((k, n) => {
              const ativo = k === escopo;
              return (
                <li key={k}>
                  <button type="button" onClick={() => ir(k)} aria-current={ativo ? "step" : undefined}
                    className={cn("flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40",
                      ativo && "border-primary ring-2 ring-primary/25")}>
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                      completo(k) ? "bg-emerald-600 text-white" : ativo ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
                      {completo(k) ? <CheckCircle2 className="h-5 w-5" /> : icone(k)}
                    </span>
                    <span className="min-w-0 flex-1 space-y-1.5">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{nome(k)}</span>
                        {ativo && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">atual</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <Progress value={pct(k)} className="h-2 flex-1" />
                        <span className="num-display whitespace-nowrap text-xs">{p(k).feitos}/{p(k).total}</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">{n === 0 ? "Itens do setor como um todo" : `Sala ${n} de ${ordem.length - 1}`}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
          {cadastrarSala && <div className="mt-3">{cadastrarSala}</div>}
        </SheetContent>
      </Sheet>
    </div>
  );
}
