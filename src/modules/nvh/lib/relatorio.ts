/** Relatório do núcleo: as contas de um mês, quadrimestre ou ano. */
import type { Contas } from "./painel";
import { iso } from "./semana";

export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** "m1".."m12", "q1".."q3" ou "ano". */
export const RECORTES: [string, string][] = [...MESES.map((m, i) => [`m${i + 1}`, m] as [string, string]), ["q1", "1º quadrimestre (jan a abr)"], ["q2", "2º quadrimestre (mai a ago)"], ["q3", "3º quadrimestre (set a dez)"], ["ano", "Ano inteiro"]];
export function recorteDe(r: string, ano: number): { nome: string; de: string; ate: string } {
  const n = Number(r.slice(1)), [m1, m2] = r[0] === "q" ? [n * 4 - 3, n * 4] : r === "ano" ? [1, 12] : [n, n];
  const nome = r === "ano" ? String(ano) : r[0] === "q" ? `${n}º quadrimestre de ${ano}` : `${MESES[n - 1]} de ${ano}`;
  return { nome, de: `${ano}-${String(m1).padStart(2, "0")}-01`, ate: iso(new Date(Date.UTC(ano, m2, 0))) };
}
/** O último mês terminado: é o relatório que se fecha agora. */
export const ultimoMes = (hoje: string) => { const m = Number(hoje.slice(5, 7)), a = Number(hoje.slice(0, 4)); return m === 1 ? { r: "m12", ano: a - 1 } : { r: `m${m - 1}`, ano: a }; };

export interface LinhaAgravo { agravo: string; casos: number; obitos: number }
/** Casos por agravo e, da mesma contagem filtrada pela evolução, os óbitos. */
export function porAgravo(casos: Contas, obitos?: Contas): LinhaAgravo[] {
  const m = new Map(obitos?.grupos.agravo ?? []);
  return (casos.grupos.agravo ?? []).map(([agravo, n]) => ({ agravo, casos: n, obitos: m.get(agravo) ?? 0 }));
}
export const letalidade = (l: { casos: number; obitos: number }) => (l.casos ? `${((l.obitos / l.casos) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "0%");
