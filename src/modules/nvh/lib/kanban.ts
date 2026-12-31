import type { Tarefa } from "../types";
import type { Pendencia } from "./conferencia";
import { diasEntre, somaDias } from "./semana";

export type Etapa = Tarefa["etapa"];
export const ETAPAS: [Etapa, string][] = [["a_fazer", "A fazer"], ["andamento", "Em andamento"], ["aguardando", "Aguardando retorno"], ["feito", "Feito"]];
export const PRIORIDADES: [Tarefa["prioridade"], string][] = [["urgente", "Urgente"], ["alta", "Alta"], ["normal", "Normal"], ["baixa", "Baixa"]];
/** A coluna Feito mostra só o recente; o resto fica na Rotina. */
export const DIAS_FEITO = 14;
export const prazoDe = (vence: string, hoje: string) => diasEntre(hoje, vence);

/** Abertos: vencidos e mais próximos primeiro, a prioridade desempata no mesmo dia. Feitos: o mais recente primeiro. */
export function ordenar(ts: Tarefa[], etapa: Etapa, hoje: string): { cartoes: Tarefa[]; antigos: number } {
  const c = ts.filter((t) => t.etapa === etapa), peso = (t: Tarefa) => PRIORIDADES.findIndex(([k]) => k === t.prioridade);
  if (etapa !== "feito") return { cartoes: c.sort((a, b) => (a.prioridade === "urgente" ? 0 : 1) - (b.prioridade === "urgente" ? 0 : 1) || a.vence.localeCompare(b.vence) || peso(a) - peso(b)), antigos: 0 };
  const corte = somaDias(hoje, -DIAS_FEITO), novos = c.filter((t) => !t.feita_em || t.feita_em.slice(0, 10) >= corte);
  return { cartoes: novos.sort((a, b) => (b.feita_em ?? "~").localeCompare(a.feita_em ?? "~")), antigos: c.length - novos.length };
}

/** O número de horas ou dias muda a cada conferência; o título do cartão não leva esse trecho. */
export const cartaoDaPendencia = (p: Pendencia, hoje: string): Partial<Tarefa> => ({
  titulo: p.titulo.replace(/ há \d+ h$/, ""), detalhe: `${p.area} · ${p.detalhe}`, link: p.para, vence: hoje, repete: "nao", etapa: "a_fazer", prioridade: p.nivel === "critico" ? "urgente" : p.nivel === "atencao" ? "alta" : "normal" });
/** Já há cartão aberto para esta pendência? */
export const noQuadro = (p: Pendencia, ts: Tarefa[]) => { const c = cartaoDaPendencia(p, ""); return ts.some((t) => t.etapa !== "feito" && t.titulo === c.titulo && t.detalhe === c.detalhe); };
