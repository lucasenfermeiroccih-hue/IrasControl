/**
 * Espelho simplificado de public.diagnosis_rule_applies (servidor) para
 * estimar, no assistente, quantos itens cada setor terá. O número real é
 * gerado pelo servidor ao abrir a coleta.
 */
export interface SetorRegra {
  code: string; macrogroup?: string | null; environmental_class?: string | null; tags?: string[]; services?: string[];
}

const arr = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 ? v.map(String) : null);

export function regraAplica(
  regra: Record<string, unknown> | null | undefined, s: SetorRegra, ambiente: string | null, turnos: string[], criticidade: string,
): boolean {
  if (!regra || typeof regra !== "object") return false;
  let condicoes = 0;
  const codigos = arr(regra.sector_codes);
  if (codigos) { condicoes++; if (!codigos.includes(s.code)) return false; }
  const macro = arr(regra.macrogroups);
  if (macro) { condicoes++; if (!s.macrogroup || !macro.includes(s.macrogroup)) return false; }
  const classes = arr(regra.environmental_classes);
  if (classes) { condicoes++; if (!s.environmental_class || !classes.includes(s.environmental_class)) return false; }
  const tags = arr(regra.tags);
  if (tags) { condicoes++; if (!(s.tags ?? []).some((t) => tags.includes(t))) return false; }
  const servicos = arr(regra.services);
  if (servicos) { condicoes++; if (!(s.services ?? []).some((t) => servicos.includes(t))) return false; }
  const tipos = arr(regra.environment_types);
  if (tipos) { condicoes++; if (!ambiente || !tipos.includes(ambiente)) return false; }
  else if (ambiente) return false;
  const sh = arr(regra.shifts);
  if (sh) { condicoes++; if (turnos.length > 0 && !turnos.some((t) => sh.includes(t))) return false; }
  const crits = arr(regra.criticalities);
  if (crits) { condicoes++; if (!crits.includes(criticidade)) return false; }
  return condicoes > 0 || regra.all === true;
}

export interface RequisitoRegra { applicability_code: string | null; rule?: Record<string, unknown> | null; criticality: string; is_active: boolean }

/** Itens estimados de um setor (nível do setor + cada ambiente). */
export function estimarItens(
  reqs: RequisitoRegra[], grupos: Map<string, Record<string, unknown>>, s: SetorRegra, ambientes: string[], turnos: string[],
): number {
  let n = 0;
  for (const r of reqs) {
    if (!r.is_active) continue;
    const regra = r.rule ?? (r.applicability_code ? grupos.get(r.applicability_code) : null) ?? { all: true };
    if (regraAplica(regra, s, null, turnos, r.criticality)) n++;
    for (const a of ambientes) if (regraAplica(regra, s, a, turnos, r.criticality)) n++;
  }
  return n;
}
