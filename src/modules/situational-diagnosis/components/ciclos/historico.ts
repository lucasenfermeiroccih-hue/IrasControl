import { CYCLE_STATUS_LABEL, RESPONSE_STATE_LABEL, SECTOR_STATUS_LABEL } from "../../constants";

const ENTIDADE: Record<string, string> = {
  diagnosis_cycles: "Ciclo", diagnosis_cycle_sectors: "Setor", diagnosis_cycle_members: "Equipe",
  diagnosis_responses: "Resposta", diagnosis_evidences: "Evidência", diagnosis_reviews: "Revisão",
  diagnosis_validations: "Validação", diagnosis_risks: "Risco", diagnosis_action_plans: "Plano de ação",
};
const ACAO: Record<string, string> = { insert: "registro criado", update: "alteração", delete: "remoção", status_note: "mudança de status" };

const rotuloValor = (campo: string, v: unknown) => {
  const s = v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (campo === "status") return CYCLE_STATUS_LABEL[s] ?? SECTOR_STATUS_LABEL[s] ?? s;
  if (campo === "state") return RESPONSE_STATE_LABEL[s] ?? s;
  return s.length > 60 ? `${s.slice(0, 60)}…` : s;
};

/**
 * Texto legível de uma linha do log de auditoria. O gatilho grava em
 * `changed` os valores novos e em `previous` os anteriores (só campos alterados).
 */
export function descreverLog(l: { entity: string; action: string; changed: Record<string, unknown> | null; previous?: Record<string, unknown> | null }): string {
  const ent = ENTIDADE[l.entity] ?? l.entity;
  const c = l.changed ?? {};
  if (l.action === "status_note") {
    return `Ciclo: ${rotuloValor("status", c.from)} → ${rotuloValor("status", c.to)}${c.note ? ` · motivo: ${String(c.note)}` : ""}`;
  }
  const antes = l.previous ?? {};
  const partes = Object.keys(l.action === "delete" ? antes : c)
    .filter((k) => !["id", "hospital_id", "cycle_id", "updated_at", "version", "last_mutation_id"].includes(k))
    .map((k) => (l.action === "update" ? `${k}: ${rotuloValor(k, antes[k])} → ${rotuloValor(k, c[k])}` : `${k}: ${rotuloValor(k, l.action === "delete" ? antes[k] : c[k])}`));
  return `${ent} · ${ACAO[l.action] ?? l.action}${partes.length ? ` — ${partes.slice(0, 4).join("; ")}` : ""}`;
}
