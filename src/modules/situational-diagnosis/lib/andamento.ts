/**
 * Regras de andamento do ciclo (funções puras): "hoje" no fuso do hospital,
 * setor atrasado, pendências antes de abrir a coleta e o que ainda bloqueia o
 * fechamento do ciclo.
 */

/** Fuso do hospital: as datas de prazo são de calendário local, não UTC. */
export const FUSO_HOSPITAL = "America/Sao_Paulo";

/**
 * Data de hoje (AAAA-MM-DD) no fuso do hospital. Com toISOString() (UTC), das
 * 21h à meia-noite em Brasília o "hoje" já virava o dia seguinte e uma ação
 * com prazo de hoje aparecia como vencida.
 */
export function hojeLocal(agora: Date = new Date(), fuso: string = FUSO_HOSPITAL): string {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(agora);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${v("year")}-${v("month")}-${v("day")}`;
}

const VALIDADO = ["validated", "closed"];

/** Setor atrasado: a data agendada já passou e o setor ainda não foi validado. */
export const setorAtrasado = (s: { scheduled_on: string | null; status: string }, hoje: string) =>
  !!s.scheduled_on && s.scheduled_on < hoje && !VALIDADO.includes(s.status);

export interface SetorParaAbrir { code: string; name: string; salas: number; scheduled_on: string | null; itens: number }
export interface MembroParaAbrir { role: string; sector_code: string | null }
export interface PendenciasAbertura {
  semGestor: string[]; semRevisor: boolean; semSalas: string[]; semData: string[]; semItens: string[]; total: number;
}

/**
 * O que falta antes de abrir a coleta (A1/A3). Não bloqueia sozinho: a tela
 * mostra a lista e pede confirmação explícita para abrir assim mesmo, porque
 * salas e datas também podem ser cadastradas durante a coleta.
 */
export function pendenciasDeAbertura(setores: SetorParaAbrir[], membros: MembroParaAbrir[]): PendenciasAbertura {
  const comGestor = new Set(membros.filter((m) => m.role === "manager" && m.sector_code).map((m) => m.sector_code));
  const semGestor = setores.filter((s) => !comGestor.has(s.code)).map((s) => s.name);
  const semRevisor = !membros.some((m) => m.role === "reviewer" || m.role === "coordinator");
  const semSalas = setores.filter((s) => s.salas === 0).map((s) => s.name);
  const semData = setores.filter((s) => !s.scheduled_on).map((s) => s.name);
  const semItens = setores.filter((s) => s.itens === 0).map((s) => s.name);
  return { semGestor, semRevisor, semSalas, semData, semItens,
           total: semGestor.length + (semRevisor ? 1 : 0) + semSalas.length + semData.length + semItens.length };
}

export interface ResumoFechamento {
  total: number; validados: number; emColeta: number; emRevisao: number; devolvidos: number;
  aguardandoGestor: number; contestados: number; bloqueiam: number;
}

/**
 * Situação dos setores frente ao encerramento (A2). O encerramento exige todos
 * os setores validados; "contestado" = a última manifestação do gestor foi
 * contestação e o setor ainda não foi validado.
 */
export function resumoFechamento(
  setores: { id: string; status: string }[],
  validacoes: { cycle_sector_id: string; decision: string; created_at: string }[] = [],
): ResumoFechamento & { contestado: (id: string) => boolean; bloqueia: (s: { status: string }) => boolean } {
  const ultima = new Map<string, { decision: string; created_at: string }>();
  for (const v of validacoes) {
    const u = ultima.get(v.cycle_sector_id);
    if (!u || v.created_at > u.created_at) ultima.set(v.cycle_sector_id, v);
  }
  const contestado = (id: string) => ultima.get(id)?.decision === "contested";
  const bloqueia = (s: { status: string }) => !VALIDADO.includes(s.status);
  const conta = (f: (s: { id: string; status: string }) => boolean) => setores.filter(f).length;
  return {
    total: setores.length,
    validados: conta((s) => VALIDADO.includes(s.status)),
    emColeta: conta((s) => ["not_started", "collecting", "evidence_pending"].includes(s.status)),
    emRevisao: conta((s) => s.status === "review_pending"),
    devolvidos: conta((s) => s.status === "returned"),
    aguardandoGestor: conta((s) => s.status === "manager_validation"),
    contestados: conta((s) => bloqueia(s) && contestado(s.id)),
    bloqueiam: conta(bloqueia),
    contestado, bloqueia,
  };
}
