/** Regras de formulário de riscos e ações, espelhando as restrições do banco. */
import { npr, prioridade } from "../calculations/risk";
import type { ActionPlan, Risk } from "../types";

export type RascunhoAcao = Partial<ActionPlan>;
export type RascunhoRisco = Partial<Risk>;

/** Regra espelhada da restrição do banco: andamento exige responsável e prazo; validada exige eficácia. */
export function errosAcao(a: RascunhoAcao): Record<string, string> {
  const e: Record<string, string> = {};
  if ((a.what ?? "").trim().length < 3) e.what = "Descreva o que será feito (mínimo de 3 caracteres).";
  const exigeDono = !["not_started", "cancelled"].includes(a.status ?? "not_started");
  if (exigeDono && !a.who_user_id && !(a.who_name ?? "").trim()) e.who = "Defina o responsável para tirar a ação de \"não iniciada\".";
  if (exigeDono && !a.due_date) e.due_date = "Defina o prazo para tirar a ação de \"não iniciada\".";
  if (a.status === "validated" && !a.effectiveness_result) e.effectiveness_result = "Registre o resultado da verificação de eficácia.";
  if (a.estimated_cost !== null && a.estimated_cost !== undefined && Number(a.estimated_cost) < 0) e.estimated_cost = "Custo não pode ser negativo.";
  return e;
}

/** Risco: título, I/P/U, justificativa do override e barreira obrigatória no P0. */
export function errosRisco(r: RascunhoRisco): Record<string, string> {
  const e: Record<string, string> = {};
  if ((r.title ?? "").trim().length < 3) e.title = "Dê um título ao risco (mínimo de 3 caracteres).";
  const n = npr(r.impact, r.probability, r.urgency);
  if (n === null) e.npr = "Informe impacto, probabilidade e urgência (1 a 5).";
  if (r.immediate_risk && (r.immediate_risk_justification ?? "").trim().length < 5) e.justificativa = "Justifique o risco imediato (mínimo de 5 caracteres).";
  if (prioridade(n, !!r.immediate_risk) === "P0" && (r.immediate_barrier ?? "").trim().length < 3) e.barreira = "P0 exige a barreira imediata aplicada.";
  const residuais = [r.residual_impact, r.residual_probability, r.residual_urgency].filter((v) => v !== null && v !== undefined).length;
  if (residuais > 0 && residuais < 3) e.residual = "Preencha os três valores do risco residual ou nenhum.";
  return e;
}

/**
 * Efeito de um registro de andamento na ação (A11): o progresso informado vai
 * para a ação (a barra lê `progress`); progresso > 0 tira a ação de "não
 * iniciada"; concluir leva a "concluída". Mudar de "não iniciada" exige dono e
 * prazo (restrição do banco) — sem eles, só o progresso muda e vem um aviso.
 */
export function novoEstadoDaAcao(a: Pick<ActionPlan, "status" | "progress" | "who_user_id" | "who_name" | "due_date">,
                                 progresso: number | undefined, concluir: boolean) {
  const temDonoEPrazo = (!!a.who_user_id || !!(a.who_name ?? "").trim()) && !!a.due_date;
  let status = a.status;
  let aviso: string | undefined;
  if (concluir) {
    if (temDonoEPrazo) status = "done";
    else aviso = "Defina responsável e prazo em Editar para concluir a ação.";
  } else if (progresso !== undefined && progresso > 0 && a.status === "not_started") {
    if (temDonoEPrazo) status = "in_progress";
    else aviso = "Defina responsável e prazo em Editar para a ação passar a \"em andamento\".";
  }
  const progress = progresso ?? a.progress;
  return { status, progress, aviso, mudou: status !== a.status || progress !== a.progress };
}
