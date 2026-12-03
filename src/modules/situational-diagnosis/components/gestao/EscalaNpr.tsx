import { cn } from "@/lib/utils";
import { PriorityBadge } from "../Badges";
import { npr, prioridade } from "../../calculations/risk";

const ESCALAS = [
  { chave: "impacto", rotulo: "Impacto" },
  { chave: "probabilidade", rotulo: "Probabilidade" },
  { chave: "urgencia", rotulo: "Urgência" },
] as const;
export type ValoresNpr = { impacto: number | null; probabilidade: number | null; urgencia: number | null };

/** Três escalas 1–5 com NPR e prioridade calculados na hora. */
export function EscalaNpr({ valor, onChange, imediato = false, titulo, desabilitado = false }: {
  valor: ValoresNpr; onChange: (v: ValoresNpr) => void; imediato?: boolean; titulo?: string; desabilitado?: boolean;
}) {
  const n = npr(valor.impacto, valor.probabilidade, valor.urgencia);
  const p = prioridade(n, imediato);
  return (
    <fieldset className="space-y-2 rounded-xl border p-3" disabled={desabilitado}>
      {titulo && <legend className="px-1 text-sm font-medium">{titulo}</legend>}
      {ESCALAS.map((e) => (
        <div key={e.chave} className="flex flex-wrap items-center gap-2">
          <span className="w-28 text-xs text-muted-foreground">{e.rotulo}</span>
          <div className="flex gap-1" role="radiogroup" aria-label={e.rotulo}>
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} type="button" role="radio" aria-checked={valor[e.chave] === v}
                onClick={() => onChange({ ...valor, [e.chave]: valor[e.chave] === v ? null : v })}
                className={cn("h-9 w-9 rounded-lg border text-sm font-medium transition-colors",
                  valor[e.chave] === v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{v}</button>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2 pt-1 text-sm">
        <span className="text-muted-foreground">NPR</span>
        <span className="num-display text-lg">{n ?? "—"}</span>
        <PriorityBadge priority={p} />
        {imediato && <span className="text-xs text-rose-600">risco imediato → P0</span>}
      </div>
    </fieldset>
  );
}
