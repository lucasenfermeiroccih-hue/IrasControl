import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PontoSerie } from "../lib/painel";

const nBr = (n: number) => n.toLocaleString("pt-BR"), CINZA = "hsl(var(--muted-foreground))";
/** Barras do período e, quando há dado, a linha do ano anterior (com contorno, para se ler por cima das barras). */
export function GraficoTempo({ dados, unidade }: { dados: PontoSerie[]; unidade: string }) {
  const compara = dados.some((x) => x.antes != null), linha = { type: "linear", dataKey: "antes", isAnimationActive: false } as const;
  return (
    <div className="[--antes:#7c3aed] dark:[--antes:#8b5cf6]">
      {compara && <ul className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-primary" />Este período</li>
        <li className="flex items-center gap-1.5"><span className="relative h-0.5 w-5 rounded bg-[var(--antes)]"><span className="absolute left-1.5 top-[-3px] h-2 w-2 rounded-full bg-[var(--antes)]" /></span>Um ano antes</li></ul>}
      <div className="h-60"><ResponsiveContainer><ComposedChart data={dados} margin={{ left: -16, right: 4, top: 8 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="chave" tickFormatter={(x) => dados.find((y) => y.chave === x)?.rotulo ?? ""} tickLine={false} axisLine={false} fontSize={11} minTickGap={12} stroke={CINZA} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke={CINZA} tickFormatter={nBr} />
        <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={({ active, payload }) => { const p = active ? (payload?.[0]?.payload as PontoSerie | undefined) : undefined; return p ? (
          <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"><p className="mb-1 font-medium">{p.nome}</p><p>{unidade}: <b className="tabular-nums">{nBr(p.total)}</b></p>{p.antes != null && <p>Um ano antes: <b className="tabular-nums">{nBr(p.antes)}</b></p>}</div>) : null; }} />
        <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        {compara && <Line {...linha} stroke="hsl(var(--card))" strokeWidth={6} dot={false} activeDot={false} />}
        {compara && <Line {...linha} stroke="var(--antes)" strokeWidth={2} dot={dados.length > 60 ? false : { r: 4, fill: "var(--antes)", stroke: "hsl(var(--card))", strokeWidth: 2 }} activeDot={{ r: 5 }} />}
      </ComposedChart></ResponsiveContainer></div>
    </div>
  );
}
