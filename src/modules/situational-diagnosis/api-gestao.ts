/** Consultas extras das telas de gestão (painel, riscos, planos e relatórios). */
import { getCycle, getMetrics, lista, tabela } from "./api";
import type { Priority } from "./constants";
import type { Metrics } from "./types";

export interface ItemComAchado {
  id: string; cycle_sector_id: string; cycle_requirement_id: string; status: string | null; priority: Priority | null;
  finding: string | null; npr: number | null;
}

/** Itens NC/PC/NO do ciclo (para ligar riscos e ações a um item). */
export const listItensComAchado = (cycleId: string) =>
  lista<ItemComAchado>(tabela("diagnosis_responses")
    .select("id, cycle_sector_id, cycle_requirement_id, status, priority, finding, npr")
    .eq("cycle_id", cycleId).in("status", ["NC", "PC", "NO"]).order("id"));

/** Requisito (e domínio) de cada item informado. */
export async function requisitosDosItens(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const linhas = await lista<{ id: string; cycle_requirement_id: string }>(
    tabela("diagnosis_responses").select("id, cycle_requirement_id").in("id", ids));
  return new Map(linhas.map((l) => [l.id, l.cycle_requirement_id]));
}

/**
 * Métricas do ciclo e dos anteriores (seguindo previous_cycle_id), do mais
 * antigo ao atual, até `max` ciclos.
 */
export async function historicoDeCiclos(cycleId: string, atual: Metrics, max = 5) {
  const saida: { id: string; code: string; name: string; status: string; metrics: Metrics }[] = [
    { id: cycleId, code: atual.cycle.code, name: atual.cycle.name, status: atual.cycle.status, metrics: atual },
  ];
  let anterior = atual.cycle.previous_cycle_id;
  const vistos = new Set([cycleId]);
  while (anterior && saida.length < max && !vistos.has(anterior)) {
    vistos.add(anterior);
    const c = await getCycle(anterior);
    if (!c) break;
    const m = await getMetrics(c.id);
    saida.unshift({ id: c.id, code: c.code, name: c.name, status: c.status, metrics: m });
    anterior = c.previous_cycle_id;
  }
  return saida;
}
