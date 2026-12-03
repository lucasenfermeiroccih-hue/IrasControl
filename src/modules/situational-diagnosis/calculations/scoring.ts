import { WEIGHTS, type Criticality, type ResponseStatus } from "../constants";

/** Nota de cada status: C=2, PC=1, NC=0; NA e NO não entram no denominador. */
export const NOTA: Partial<Record<ResponseStatus, number>> = { C: 2, PC: 1, NC: 0 };

export interface ItemPontuavel {
  status: ResponseStatus | null;
  criticality?: Criticality;
  weight?: number;
  hasEvidence?: boolean;
}

export interface Contagem {
  total: number;
  answered: number;
  c: number; pc: number; nc: number; na: number; no: number;
  pts: number;
  max_pts: number;
  with_ev: number;
}

export const pesoDe = (i: ItemPontuavel) => i.weight ?? WEIGHTS[i.criticality ?? "media"];

export function contar(itens: ItemPontuavel[]): Contagem {
  const k: Contagem = { total: 0, answered: 0, c: 0, pc: 0, nc: 0, na: 0, no: 0, pts: 0, max_pts: 0, with_ev: 0 };
  for (const i of itens) {
    k.total++;
    if (!i.status) continue;
    k.answered++;
    k[i.status.toLowerCase() as "c" | "pc" | "nc" | "na" | "no"]++;
    const nota = NOTA[i.status];
    if (nota !== undefined) {
      const peso = pesoDe(i);
      k.pts += nota * peso;
      k.max_pts += 2 * peso;
      if (i.hasEvidence) k.with_ev++;
    }
  }
  return k;
}

const razao = (a: number, b: number) => (b > 0 ? a / b : null);

/** Cobertura = itens respondidos (inclui NA e NO) / itens aplicáveis. */
export const cobertura = (k: Pick<Contagem, "answered" | "total">) => razao(k.answered, k.total);

/** Conformidade ponderada = Σ(nota × peso) / Σ(2 × peso), sem NA e NO. */
export const conformidade = (k: Pick<Contagem, "pts" | "max_pts">) => razao(k.pts, k.max_pts);

/**
 * Qualidade da evidência = itens avaliados (C/PC/NC) com evidência / itens
 * avaliados + NO. O NO entra no denominador: é lacuna de coleta e nunca
 * melhora a nota.
 */
export const qualidadeEvidencia = (k: Pick<Contagem, "with_ev" | "c" | "pc" | "nc" | "no">) =>
  razao(k.with_ev, k.c + k.pc + k.nc + k.no);

/** Parcela de lacunas (NO) entre os respondidos — mostrada à parte na qualidade da coleta. */
export const taxaNaoObservado = (k: Pick<Contagem, "no" | "answered">) => razao(k.no, k.answered);

export const pct = (v: number | null | undefined, casas = 0) =>
  v === null || v === undefined || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(casas).replace(".", ",")}%`;
