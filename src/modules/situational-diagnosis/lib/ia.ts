/** Apoio às telas da análise de IA (rótulos e conversão das sugestões 5W2H em ações). */
import type { ActionPlan, AiAcao5w2h, AiResultado } from "../types";

export const ENQUADRAMENTO: Record<AiResultado["enquadramento"], { rotulo: string; cor: string }> = {
  adequado: { rotulo: "Adequado às normas", cor: "bg-emerald-600 text-white" },
  parcialmente_adequado: { rotulo: "Parcialmente adequado", cor: "bg-amber-500 text-white" },
  inadequado: { rotulo: "Inadequado", cor: "bg-rose-600 text-white" },
  dados_insuficientes: { rotulo: "Dados insuficientes", cor: "bg-slate-500 text-white" },
};

export const SITUACAO_NORMA: Record<string, { rotulo: string; cor: string }> = {
  atende: { rotulo: "Atende", cor: "border-emerald-600 text-emerald-700" },
  atende_parcialmente: { rotulo: "Atende em parte", cor: "border-amber-500 text-amber-700" },
  nao_atende: { rotulo: "Não atende", cor: "border-rose-600 text-rose-700" },
  sem_dados: { rotulo: "Sem dados", cor: "border-slate-400 text-slate-600" },
};

/** Prazo máximo de uma ação sugerida pela IA, por prioridade (o mesmo da função de análise). */
export const PRAZO_MAX_DIAS: Record<string, number> = { P0: 7, P1: 30, P2: 90, P3: 180 };
/** Prazo em dias da sugestão, limitado pela prioridade (análises antigas podiam trazer P0 com até 365 dias). */
export const prazoDaSugestao = (dias: number | null | undefined, prioridade: string) => {
  const max = PRAZO_MAX_DIAS[prioridade] ?? 90;
  return Math.max(1, Math.min(max, Math.round(Number(dias)) || Math.min(30, max)));
};

/** Soma dias a uma data ISO (AAAA-MM-DD), no calendário. */
export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(dias)));
  return d.toISOString().slice(0, 10);
}

/**
 * Sugestão 5W2H da IA → ação do plano (fica "não iniciada" para a equipe
 * revisar dono, prazo e custo antes de começar).
 */
export function acaoDaSugestao(s: AiAcao5w2h, ctx: {
  hospital_id: string; cycle_id: string; cycle_sector_id: string; setor: string; hoje: string; userId?: string | null;
}): Partial<ActionPlan> & { hospital_id: string; cycle_id: string; created_by?: string | null } {
  const requisitos = (s.requisitos ?? []).filter(Boolean);
  const porQue = [s.why, s.norma ? `Norma: ${s.norma}` : ""].filter(Boolean).join(" · ");
  const como = [s.how, s.how_much ? `Custo estimado: ${s.how_much}` : ""].filter(Boolean).join(" · ");
  return {
    hospital_id: ctx.hospital_id, cycle_id: ctx.cycle_id, cycle_sector_id: ctx.cycle_sector_id,
    what: s.what.slice(0, 1000), why: porQue || null, where_text: s.where || ctx.setor, who_name: s.who || null,
    due_date: somarDias(ctx.hoje, prazoDaSugestao(s.when_days, s.priority)), how: como || null, priority: s.priority,
    problem_cause: requisitos.length ? `Sugerida pela análise de IA · requisitos ${requisitos.join(", ")}` : "Sugerida pela análise de IA",
    status: "not_started", progress: 0, ...(ctx.userId ? { created_by: ctx.userId } : {}),
  };
}
