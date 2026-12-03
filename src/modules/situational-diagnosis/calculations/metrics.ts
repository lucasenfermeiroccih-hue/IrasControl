import type { MetricBlock, Metrics } from "../types";
import { cobertura, conformidade, qualidadeEvidencia, taxaNaoObservado } from "./scoring";
import { maturidade, type LimitesMaturidade, LIMITES_PADRAO, type ResultadoMaturidade } from "./maturity";

/** As cinco dimensões, sempre separadas (nunca somadas numa nota única). */
export interface Dimensoes {
  cobertura: number | null;
  conformidade: number | null;
  evidencia: number | null;
  naoObservado: number | null;
  riscoP0: number;
  riscoP1: number;
  maturidade: ResultadoMaturidade;
}

export function somar(blocos: MetricBlock[]): MetricBlock {
  const z: MetricBlock = { total: 0, answered: 0, c: 0, pc: 0, nc: 0, na: 0, no: 0, pts: 0, max_pts: 0, with_ev: 0, p0: 0, p1: 0 };
  for (const b of blocos) for (const k of Object.keys(z) as (keyof MetricBlock)[]) z[k] += Number(b[k] ?? 0);
  return z;
}

export function dimensoes(
  b: MetricBlock,
  extra: { p0Abertos?: number; p1Abertos?: number; eficaciaAcoes?: number | null; conformidadeAnterior?: number | null } = {},
  limites: LimitesMaturidade = LIMITES_PADRAO,
): Dimensoes {
  const conf = conformidade(b);
  const ev = qualidadeEvidencia(b);
  const p0 = extra.p0Abertos ?? b.p0;
  const p1 = extra.p1Abertos ?? b.p1;
  return {
    cobertura: cobertura(b),
    conformidade: conf,
    evidencia: ev,
    naoObservado: taxaNaoObservado(b),
    riscoP0: p0,
    riscoP1: p1,
    maturidade: maturidade({ conformidade: conf, evidencia: ev, p0Abertos: p0, p1Abertos: p1,
      eficaciaAcoes: extra.eficaciaAcoes ?? null, conformidadeAnterior: extra.conformidadeAnterior }, limites),
  };
}

/** Dimensões do ciclo inteiro (P0/P1 contam respostas e riscos abertos — o maior dos dois). */
export function dimensoesDoCiclo(m: Metrics, limites?: LimitesMaturidade, conformidadeAnterior?: number | null): Dimensoes {
  const total = somar(m.sectors);
  const ef = m.actions.verified > 0 ? m.actions.effective / m.actions.verified : null;
  return dimensoes(total, {
    p0Abertos: Math.max(total.p0, m.risks.open_p0), p1Abertos: Math.max(total.p1, m.risks.open_p1),
    eficaciaAcoes: ef, conformidadeAnterior,
  }, limites);
}

/** Cor do mapa de calor por conformidade (null = sem dado). */
export function faixaCalor(v: number | null): "sem" | "critico" | "baixo" | "medio" | "bom" | "otimo" {
  if (v === null) return "sem";
  if (v < 0.5) return "critico";
  if (v < 0.7) return "baixo";
  if (v < 0.85) return "medio";
  if (v < 0.95) return "bom";
  return "otimo";
}

/** Pareto com percentual acumulado (NC conta 1; PC conta 0,5). */
export function paretoAcumulado(itens: Metrics["pareto"]) {
  const peso = (i: { nc: number; pc: number }) => i.nc + i.pc * 0.5;
  const ordenado = [...itens].sort((a, b) => peso(b) - peso(a) || a.code.localeCompare(b.code));
  const soma = ordenado.reduce((s, i) => s + peso(i), 0);
  let acc = 0;
  return ordenado.map((i) => {
    acc += peso(i);
    return { ...i, peso: peso(i), acumulado: soma > 0 ? acc / soma : 0 };
  });
}
