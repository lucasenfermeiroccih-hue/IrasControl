/**
 * Regras puras da coleta em campo e da revisão técnica (sem React, sem rede).
 * O servidor continua sendo a autoridade: estas checagens só antecipam os
 * avisos para o avaliador não descobrir o erro depois de sair do setor.
 */
import type { Criticality, Priority, ResponseStatus } from "../constants";
import { npr, prioridade, ORDEM_PRIORIDADE } from "../calculations/risk";
import type { CycleRequirement, Response } from "../types";
import type { QueuedMutation } from "../offline/queue";

/** Campos editáveis de uma resposta (o que vai para diagnosis_save_response). */
export interface Rascunho {
  status: ResponseStatus | null;
  finding: string;
  na_justification: string;
  impact: number | null;
  probability: number | null;
  urgency: number | null;
  immediate_risk: boolean;
  immediate_risk_justification: string;
  immediate_action: string;
  shift: string | null;
}

export const RASCUNHO_VAZIO: Rascunho = {
  status: null, finding: "", na_justification: "", impact: null, probability: null, urgency: null,
  immediate_risk: false, immediate_risk_justification: "", immediate_action: "", shift: null,
};

export function rascunhoDe(r: Partial<Response> | null | undefined): Rascunho {
  if (!r) return { ...RASCUNHO_VAZIO };
  return {
    status: (r.status as ResponseStatus | null) ?? null,
    finding: r.finding ?? "",
    na_justification: r.na_justification ?? "",
    impact: r.impact ?? null,
    probability: r.probability ?? null,
    urgency: r.urgency ?? null,
    immediate_risk: !!r.immediate_risk,
    immediate_risk_justification: r.immediate_risk_justification ?? "",
    immediate_action: r.immediate_action ?? "",
    shift: r.shift ?? null,
  };
}

/** Payload para a fila/servidor. Campos vazios viram null. */
export function payloadDe(responseId: string, d: Rascunho, extra: { submit?: boolean; expected_version?: number } = {}) {
  const t = (s: string) => (s.trim() === "" ? null : s.trim());
  const p: Record<string, unknown> = {
    response_id: responseId,
    status: d.status,
    finding: t(d.finding),
    na_justification: t(d.na_justification),
    impact: d.impact,
    probability: d.probability,
    urgency: d.urgency,
    immediate_risk: d.immediate_risk,
    immediate_risk_justification: t(d.immediate_risk_justification),
    immediate_action: t(d.immediate_action),
    shift: d.shift,
  };
  if (extra.submit) p.submit = true;
  if (extra.expected_version !== undefined) p.expected_version = extra.expected_version;
  return p;
}

/** Rascunho a partir do payload guardado na fila (inverso de payloadDe). */
export function rascunhoDoPayload(p: Record<string, unknown>): Rascunho {
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  const n = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    status: (typeof p.status === "string" ? p.status : null) as ResponseStatus | null,
    finding: s(p.finding),
    na_justification: s(p.na_justification),
    impact: n(p.impact),
    probability: n(p.probability),
    urgency: n(p.urgency),
    immediate_risk: p.immediate_risk === true,
    immediate_risk_justification: s(p.immediate_risk_justification),
    immediate_action: s(p.immediate_action),
    shift: typeof p.shift === "string" ? p.shift : null,
  };
}

export function nprDe(d: Pick<Rascunho, "impact" | "probability" | "urgency">) {
  return npr(d.impact, d.probability, d.urgency);
}

/** Prioridade só existe para PC/NC/NO ou risco imediato (mesma regra do servidor). */
export function prioridadeDe(d: Rascunho): Priority | null {
  const p = prioridade(nprDe(d), d.immediate_risk);
  if (d.immediate_risk) return p;
  return d.status && ["NC", "PC", "NO"].includes(d.status) ? p : null;
}

const curto = (s: string, min: number) => s.trim().length < min;

/** Pendências que impedem o envio do item (espelho das regras do servidor). */
export function validarEnvio(d: Rascunho, req: Pick<CycleRequirement, "evidence_required">, temEvidencia: boolean): string[] {
  const e: string[] = [];
  if (!d.status) {
    e.push("Escolha C, PC, NC, NA ou NO");
    return e;
  }
  if (d.status === "NA" && curto(d.na_justification, 5)) e.push("NA exige justificativa");
  if ((d.status === "NC" || d.status === "PC") && curto(d.finding, 5)) e.push(`${d.status} exige achado objetivo`);
  if (d.status === "NC" && nprDe(d) === null && !d.immediate_risk) {
    e.push("NC exige risco: informe impacto, probabilidade e urgência");
  }
  if (d.immediate_risk && curto(d.immediate_risk_justification, 5)) e.push("Risco imediato (P0) exige justificativa");
  if (prioridade(nprDe(d), d.immediate_risk) === "P0" && (d.immediate_risk || ["NC", "PC", "NO"].includes(d.status))
      && curto(d.immediate_action, 5)) {
    e.push("P0 exige barreira/ação imediata");
  }
  if (req.evidence_required && ["C", "PC", "NC"].includes(d.status) && !temEvidencia) {
    e.push("Este requisito exige evidência anexada");
  }
  return e;
}

export type EstadoLocal = "salvo" | "pendente" | "erro" | "conflito";

/**
 * Junta as respostas do servidor com as edições ainda na fila (offline),
 * para que nada digitado se perca ao recarregar a tela.
 */
export function mesclarFila(respostas: Response[], fila: QueuedMutation[]): Map<string, { rascunho: Rascunho; estado: EstadoLocal; erro?: string }> {
  const out = new Map<string, { rascunho: Rascunho; estado: EstadoLocal; erro?: string }>();
  for (const r of respostas) out.set(r.id, { rascunho: rascunhoDe(r), estado: "salvo" });
  const ordenada = [...fila].filter((m) => m.kind === "save_response").sort((a, b) => a.createdAt - b.createdAt);
  for (const m of ordenada) {
    if (!out.has(m.key)) continue;
    const estado: EstadoLocal = m.state === "pending" ? "pendente" : m.state === "error" ? "erro" : "conflito";
    out.set(m.key, { rascunho: rascunhoDoPayload(m.payload), estado, erro: m.lastError });
  }
  return out;
}

export interface FiltrosColeta {
  dominio: string;            // "" = todos
  status: string;             // "" = todos, "pendente" = sem resposta, ou C/PC/NC/NA/NO
  criticidade: string;        // "" = todas
  ambiente: string;           // "" = todos, "setor" = nível do setor, ou id do ambiente
}

export const FILTROS_VAZIOS: FiltrosColeta = { dominio: "", status: "", criticidade: "", ambiente: "" };

export function filtrarItens<T extends { req: Pick<CycleRequirement, "domain_code" | "criticality">; resp: Pick<Response, "cycle_environment_id">; rascunho: Pick<Rascunho, "status"> }>(
  itens: T[], f: FiltrosColeta,
): T[] {
  return itens.filter((i) => {
    if (f.dominio && i.req.domain_code !== f.dominio) return false;
    if (f.criticidade && i.req.criticality !== f.criticidade) return false;
    if (f.status === "pendente" && i.rascunho.status) return false;
    if (f.status && f.status !== "pendente" && i.rascunho.status !== f.status) return false;
    if (f.ambiente === "setor" && i.resp.cycle_environment_id) return false;
    if (f.ambiente && f.ambiente !== "setor" && i.resp.cycle_environment_id !== f.ambiente) return false;
    return true;
  });
}

const ORDEM_STATUS_REVISAO: Record<string, number> = { NC: 0, PC: 1, NO: 2, NA: 3, C: 4 };

/** Fila da revisão: P0/P1 primeiro, depois NC, PC, NO; conformes por último. */
export function ordenarRevisao<T extends { priority: Priority | null; status: ResponseStatus | null; code: string }>(itens: T[]): T[] {
  return [...itens].sort((a, b) => {
    const pa = a.priority === "P0" || a.priority === "P1" ? ORDEM_PRIORIDADE[a.priority] : 9;
    const pb = b.priority === "P0" || b.priority === "P1" ? ORDEM_PRIORIDADE[b.priority] : 9;
    if (pa !== pb) return pa - pb;
    const sa = ORDEM_STATUS_REVISAO[a.status ?? ""] ?? 5;
    const sb = ORDEM_STATUS_REVISAO[b.status ?? ""] ?? 5;
    if (sa !== sb) return sa - sb;
    return a.code.localeCompare(b.code, "pt-BR", { numeric: true });
  });
}

/** Só C/NA sem prioridade podem ir em lote (o servidor pula o resto). */
export const aprovavelEmLote = (r: { status: ResponseStatus | null; priority: Priority | null; immediate_risk?: boolean }) =>
  (r.status === "C" || r.status === "NA") && !r.priority && !r.immediate_risk;

/** Aprovar NC crítica/alta sem ação imediata exige justificativa do revisor. */
export const exigeJustificativaAprovacao = (
  r: { status: ResponseStatus | null; immediate_action: string | null }, criticidade: Criticality,
) => r.status === "NC" && (criticidade === "critica" || criticidade === "alta") && curto(r.immediate_action ?? "", 5);

/** Chave do "retomar no último item" (por usuário e setor). */
export const chaveUltimoItem = (userId: string, sectorId: string) => `iras.diag.ultimo.${userId}.${sectorId}`;

/**
 * Setores em que o usuário coleta: administrador, coordenador, avaliador sem
 * setor ou permissão de catálogo → todos; avaliador atribuído → os seus.
 * (Só orienta a tela; o servidor confere em cada gravação.)
 */
export function setoresColetaveis<T extends { id: string }>(
  access: { admin: boolean; permissions: string[]; roles: { cycle_id: string; role: string; cycle_sector_id: string | null }[] } | null | undefined,
  cycleId: string, setores: T[],
): T[] {
  if (!access) return [];
  if (access.admin) return setores;
  const papeis = access.roles.filter((r) => r.cycle_id === cycleId && (r.role === "coordinator" || r.role === "evaluator"));
  if (papeis.some((r) => !r.cycle_sector_id)) return setores;
  if (papeis.length > 0) {
    const ids = new Set(papeis.map((r) => r.cycle_sector_id));
    return setores.filter((s) => ids.has(s.id));
  }
  return access.permissions.includes("diagnosis.collect") ? setores : [];
}

// ------------------------------------------------------------------ roteiro por sala
/** "setor" = checklist geral do setor; senão, id da sala. */
export const escopoDe = (i: { resp: Pick<Response, "cycle_environment_id"> }) => i.resp.cycle_environment_id ?? "setor";

/** Respondidos e total de cada parte do roteiro (geral do setor e cada sala). */
export function progressoPorEscopo<T extends { resp: Pick<Response, "cycle_environment_id">; rascunho: Pick<Rascunho, "status"> }>(itens: T[]) {
  const m = new Map<string, { feitos: number; total: number }>();
  for (const i of itens) {
    const k = escopoDe(i);
    const p = m.get(k) ?? { feitos: 0, total: 0 };
    p.total += 1;
    if (i.rascunho.status) p.feitos += 1;
    m.set(k, p);
  }
  return m;
}

/**
 * Próxima parte do roteiro depois de `atual`: a primeira, na ordem, que ainda
 * tem item sem resposta; se todas depois dela estiverem completas, a seguinte
 * na ordem; null quando `atual` é a última.
 */
export function proximoEscopo(ordem: string[], progresso: Map<string, { feitos: number; total: number }>, atual: string): string | null {
  const i = ordem.indexOf(atual);
  const depois = ordem.slice(i + 1).filter((k) => (progresso.get(k)?.total ?? 0) > 0);
  return depois.find((k) => { const p = progresso.get(k); return !!p && p.feitos < p.total; }) ?? depois[0] ?? null;
}
