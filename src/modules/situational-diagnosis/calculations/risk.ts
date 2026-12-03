import type { Priority } from "../constants";

/** NPR = impacto × probabilidade × urgência (cada um de 1 a 5; máximo 125). */
export function npr(impacto?: number | null, probabilidade?: number | null, urgencia?: number | null): number | null {
  if (!impacto || !probabilidade || !urgencia) return null;
  for (const v of [impacto, probabilidade, urgencia]) {
    if (!Number.isInteger(v) || v < 1 || v > 5) return null;
  }
  return impacto * probabilidade * urgencia;
}

/**
 * Prioridade (mesma regra da função diagnosis_priority do servidor):
 * P0 risco imediato/ilegalidade grave ou NPR ≥ 80; P1 45–79; P2 20–44; P3 < 20.
 */
export function prioridade(valorNpr: number | null, riscoImediato = false): Priority | null {
  if (riscoImediato) return "P0";
  if (valorNpr === null) return null;
  if (valorNpr >= 80) return "P0";
  if (valorNpr >= 45) return "P1";
  if (valorNpr >= 20) return "P2";
  return "P3";
}

export const ORDEM_PRIORIDADE: Record<Priority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** Redução do risco residual em relação ao inerente (0–1). */
export function reducaoRisco(inerente: number | null, residual: number | null): number | null {
  if (!inerente || residual === null) return null;
  return Math.max(0, (inerente - residual) / inerente);
}
