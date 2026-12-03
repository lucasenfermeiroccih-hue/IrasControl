/**
 * Maturidade do setor/hospital em 5 níveis. Regra transparente e
 * configurável (o hospital pode ajustar os limites em Configurações):
 * cada nível exige TODOS os critérios dele; o nível final é o mais alto
 * cujos critérios estão atendidos.
 */
export interface LimitesMaturidade {
  basico: { conformidade: number; evidencia: number };
  padronizado: { conformidade: number; evidencia: number };
  gerenciado: { conformidade: number; evidencia: number; eficaciaAcoes: number };
  otimizado: { ganhoMinimoPp: number };
}

export const LIMITES_PADRAO: LimitesMaturidade = {
  basico: { conformidade: 0.4, evidencia: 0.3 },
  padronizado: { conformidade: 0.7, evidencia: 0.6 },
  gerenciado: { conformidade: 0.85, evidencia: 0.8, eficaciaAcoes: 0.5 },
  otimizado: { ganhoMinimoPp: 5 },
};

export const NIVEIS = [
  { nivel: 1, nome: "Inicial" },
  { nivel: 2, nome: "Básico" },
  { nivel: 3, nome: "Padronizado" },
  { nivel: 4, nome: "Gerenciado" },
  { nivel: 5, nome: "Otimizado" },
] as const;

export interface EntradaMaturidade {
  conformidade: number | null;
  evidencia: number | null;
  p0Abertos: number;
  p1Abertos: number;
  /** ações com eficácia verificada como eficaz / ações verificadas (null se nenhuma) */
  eficaciaAcoes: number | null;
  /** conformidade do ciclo anterior, para medir melhoria contínua */
  conformidadeAnterior?: number | null;
}

export interface ResultadoMaturidade {
  nivel: 1 | 2 | 3 | 4 | 5;
  nome: string;
  /** critérios avaliados, para mostrar o porquê na tela */
  criterios: { nivel: number; descricao: string; atendido: boolean }[];
}

export function normalizarLimites(v: unknown): LimitesMaturidade {
  const p = (v ?? {}) as Partial<LimitesMaturidade>;
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d);
  return {
    basico: { conformidade: num(p.basico?.conformidade, 0.4), evidencia: num(p.basico?.evidencia, 0.3) },
    padronizado: { conformidade: num(p.padronizado?.conformidade, 0.7), evidencia: num(p.padronizado?.evidencia, 0.6) },
    gerenciado: {
      conformidade: num(p.gerenciado?.conformidade, 0.85), evidencia: num(p.gerenciado?.evidencia, 0.8),
      eficaciaAcoes: num(p.gerenciado?.eficaciaAcoes, 0.5),
    },
    otimizado: { ganhoMinimoPp: num(p.otimizado?.ganhoMinimoPp, 5) },
  };
}

const p100 = (x: number) => `${Math.round(x * 100)}%`;

export function maturidade(e: EntradaMaturidade, lim: LimitesMaturidade = LIMITES_PADRAO): ResultadoMaturidade {
  const conf = e.conformidade ?? 0;
  const ev = e.evidencia ?? 0;
  const ganhoPp = e.conformidadeAnterior !== null && e.conformidadeAnterior !== undefined && e.conformidade !== null
    ? (e.conformidade - e.conformidadeAnterior) * 100 : null;
  const criterios = [
    { nivel: 2, descricao: `Conformidade ≥ ${p100(lim.basico.conformidade)}`, atendido: conf >= lim.basico.conformidade },
    { nivel: 2, descricao: `Evidência ≥ ${p100(lim.basico.evidencia)}`, atendido: ev >= lim.basico.evidencia },
    { nivel: 3, descricao: `Conformidade ≥ ${p100(lim.padronizado.conformidade)}`, atendido: conf >= lim.padronizado.conformidade },
    { nivel: 3, descricao: `Evidência ≥ ${p100(lim.padronizado.evidencia)}`, atendido: ev >= lim.padronizado.evidencia },
    { nivel: 3, descricao: "Nenhum P0 aberto", atendido: e.p0Abertos === 0 },
    { nivel: 4, descricao: `Conformidade ≥ ${p100(lim.gerenciado.conformidade)}`, atendido: conf >= lim.gerenciado.conformidade },
    { nivel: 4, descricao: `Evidência ≥ ${p100(lim.gerenciado.evidencia)}`, atendido: ev >= lim.gerenciado.evidencia },
    { nivel: 4, descricao: "Nenhum P0 ou P1 aberto", atendido: e.p0Abertos === 0 && e.p1Abertos === 0 },
    { nivel: 4, descricao: `Ações eficazes ≥ ${p100(lim.gerenciado.eficaciaAcoes)} das verificadas`,
      atendido: e.eficaciaAcoes !== null && e.eficaciaAcoes >= lim.gerenciado.eficaciaAcoes },
    { nivel: 5, descricao: `Melhora ≥ ${lim.otimizado.ganhoMinimoPp} p.p. sobre o ciclo anterior`,
      atendido: ganhoPp !== null && ganhoPp >= lim.otimizado.ganhoMinimoPp },
  ];
  let nivel: 1 | 2 | 3 | 4 | 5 = 1;
  for (const n of [2, 3, 4, 5] as const) {
    if (criterios.filter((c) => c.nivel === n).every((c) => c.atendido)) nivel = n;
    else break;
  }
  return { nivel, nome: NIVEIS[nivel - 1].nome, criterios };
}
