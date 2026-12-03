import { CheckCircle2, Circle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { pct } from "../../calculations/scoring";
import { NIVEIS } from "../../calculations/maturity";
import type { Dimensoes } from "../../calculations/metrics";

function Barra({ rotulo, valor, ajuda }: { rotulo: string; valor: number | null; ajuda: string }) {
  return (
    <div className="space-y-1.5 rounded-xl border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</span>
        <span className="num-display text-xl">{pct(valor, 1)}</span>
      </div>
      <Progress value={valor === null ? 0 : valor * 100} className="h-2" />
      <p className="text-[11px] text-muted-foreground">{ajuda}</p>
    </div>
  );
}

/** As cinco dimensões lado a lado — nunca somadas numa nota única. */
export function PainelDimensoes({ d }: { d: Dimensoes }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Cinco dimensões (separadas)</CardTitle></CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Barra rotulo="Cobertura" valor={d.cobertura} ajuda="Itens respondidos (inclui NA e NO) / itens aplicáveis" />
        <Barra rotulo="Conformidade" valor={d.conformidade} ajuda="Σ(nota × peso) / Σ(2 × peso); sem NA e NO" />
        <Barra rotulo="Evidência" valor={d.evidencia} ajuda={`Avaliados com evidência; NO conta como lacuna (${pct(d.naoObservado)} NO)`} />
        <div className={cn("space-y-1.5 rounded-xl border p-3", d.riscoP0 > 0 && "border-rose-500 bg-rose-50 dark:bg-rose-950/30")}>
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Exposição a risco</span>
          <div className="flex gap-4">
            <span><span className="num-display text-xl text-rose-600">{d.riscoP0}</span> <span className="text-xs">P0</span></span>
            <span><span className="num-display text-xl text-orange-500">{d.riscoP1}</span> <span className="text-xs">P1</span></span>
          </div>
          <p className="text-[11px] text-muted-foreground">Abertos (itens e riscos cadastrados, o maior dos dois)</p>
        </div>
        <div className="space-y-1.5 rounded-xl border p-3">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Maturidade</span>
          <div className="num-display text-xl">Nível {d.maturidade.nivel} <span className="text-sm font-normal">· {d.maturidade.nome}</span></div>
          <div className="flex gap-1" aria-hidden>
            {NIVEIS.map((n) => <span key={n.nivel} className={cn("h-1.5 flex-1 rounded", n.nivel <= d.maturidade.nivel ? "bg-primary" : "bg-muted")} />)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Critérios de maturidade, para mostrar o porquê do nível. */
export function CriteriosMaturidade({ d }: { d: Dimensoes }) {
  return (
    <ul className="grid gap-1 text-sm sm:grid-cols-2">
      {d.maturidade.criterios.map((c, i) => (
        <li key={i} className="flex items-start gap-2">
          {c.atendido ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
          <span><span className="font-mono text-xs text-muted-foreground">N{c.nivel}</span> {c.descricao}</span>
        </li>
      ))}
    </ul>
  );
}
