import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { conformidade, pct } from "../../calculations/scoring";
import { faixaCalor } from "../../calculations/metrics";
import { BASE_ROUTE } from "../../constants";
import type { Metrics } from "../../types";

const COR_FAIXA: Record<ReturnType<typeof faixaCalor>, string> = {
  sem: "bg-muted text-muted-foreground",
  critico: "bg-rose-600 text-white",
  baixo: "bg-orange-400 text-orange-950",
  medio: "bg-amber-300 text-amber-950",
  bom: "bg-lime-300 text-lime-950",
  otimo: "bg-emerald-600 text-white",
};

const LEGENDA_FAIXA: { faixa: ReturnType<typeof faixaCalor>; rotulo: string }[] = [
  { faixa: "critico", rotulo: "< 50%" }, { faixa: "baixo", rotulo: "50–69%" }, { faixa: "medio", rotulo: "70–84%" },
  { faixa: "bom", rotulo: "85–94%" }, { faixa: "otimo", rotulo: "≥ 95%" }, { faixa: "sem", rotulo: "sem dado" },
];

/** Mapa de calor setor × domínio (conformidade ponderada); rola na horizontal dentro do cartão. */
export function Heatmap({ metrics, cycleId }: { metrics: Metrics; cycleId: string }) {
  const celulas = new Map(metrics.matrix.map((c) => [`${c.sector_id}|${c.domain_code}`, c]));
  const doms = metrics.domains;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-max min-w-full border-separate border-spacing-0.5 text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card px-2 py-1 text-left font-medium">Setor</th>
              {doms.map((d) => (
                <th key={d.code} title={d.name} className="px-1 py-1 text-center font-mono font-medium text-muted-foreground">{d.code}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.sectors.map((s) => (
              <tr key={s.id}>
                <th scope="row" className="sticky left-0 z-10 max-w-[9rem] truncate bg-card px-2 py-1 text-left font-normal">
                  <Link to={`${BASE_ROUTE}/ciclos/${cycleId}/setores/${s.id}`} className="hover:underline" title={s.name}>{s.name}</Link>
                </th>
                {doms.map((d) => {
                  const c = celulas.get(`${s.id}|${d.code}`);
                  const v = c ? conformidade(c) : null;
                  const titulo = c ? `${s.name} · ${d.name}: ${pct(v)} (${c.answered}/${c.total} respondidos; NC ${c.nc}, PC ${c.pc}${c.p0 ? `, P0 ${c.p0}` : ""})`
                    : `${s.name} · ${d.name}: não se aplica`;
                  return (
                    <td key={d.code} title={titulo}
                      className={cn("h-7 min-w-[2.6rem] rounded text-center font-mono", c ? COR_FAIXA[faixaCalor(v)] : "bg-transparent",
                        c?.p0 ? "ring-2 ring-rose-700 ring-offset-1 ring-offset-card" : "")}>
                      {c ? (v === null ? "·" : Math.round(v * 100)) : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        {LEGENDA_FAIXA.map((l) => (
          <span key={l.faixa} className="inline-flex items-center gap-1"><span className={cn("h-3 w-3 rounded", COR_FAIXA[l.faixa])} />{l.rotulo}</span>
        ))}
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded ring-2 ring-rose-700" />célula com P0</span>
      </div>
    </div>
  );
}
