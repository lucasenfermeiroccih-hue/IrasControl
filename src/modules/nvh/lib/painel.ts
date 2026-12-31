/** Contas dos painéis por área. Mesma regra da função nvh_book_dash, que conta o livro no servidor. */
import { idadeEm, nomeSemana, semanaDe, somaDias } from "./semana";
import type { Paciente } from "../types";

/** `valor` é um número à parte do registro (no GAL, os dias até o resultado). */
export interface LinhaPainel { data: string; d: Record<string, string>; valor?: number }
export interface Contas { total: number; dias: [string, number][]; grupos: Record<string, [string, number][]>; sem_data?: number }
export type Filtros = Record<string, string>;

/** Cada grupo ignora o próprio filtro, para dar para trocar a opção escolhida. */
export function contar(linhas: LinhaPainel[], de: string, ate: string, f: Filtros): Contas {
  const dias = new Map<string, number>(), grupos = new Map<string, Map<string, number>>();
  let total = 0;
  for (const l of linhas) {
    if (l.data < de || l.data > ate) continue;
    const fora = Object.keys(f).filter((k) => l.d[k] !== f[k]);
    if (fora.length > 1) continue;
    if (!fora.length) { total++; dias.set(l.data, (dias.get(l.data) ?? 0) + 1); }
    for (const [k, v] of Object.entries(l.d)) {
      if (fora.length && fora[0] !== k) continue;
      const g = grupos.get(k) ?? new Map<string, number>(); grupos.set(k, g); g.set(v, (g.get(v) ?? 0) + 1);
    }
  }
  return { total, dias: [...dias].sort((a, b) => a[0].localeCompare(b[0])), grupos: Object.fromEntries([...grupos].map(([k, g]) => [k, [...g].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))])) };
}
/** Quantos têm aquele valor dentro do recorte atual (o grupo sozinho ignora o próprio filtro). */
export const quantos = (c: Contas, f: Filtros, k: string, v: string) => (f[k] && f[k] !== v ? 0 : c.grupos[k]?.find(([x]) => x === v)?.[1] ?? 0);

export type Passo = "dia" | "semana" | "mes";
export const passoDe = (dias: number): Passo => (dias <= 31 ? "dia" : dias <= 190 ? "semana" : "mes");
const MES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
export const nomeMes = (ym: string) => `${MES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(0, 4)}`;
export interface PontoSerie { chave: string; rotulo: string; nome: string; total: number; antes?: number }
/** Série sem buracos: dia, semana ou mês sem caso aparece com zero. `antes` são os dias do ano anterior, casados com o mesmo dia, mês ou número da semana. */
export function serie(dias: [string, number][], de: string, ate: string, passo: Passo, antes?: [string, number][]): PontoSerie[] {
  const out = new Map<string, PontoSerie>();
  const caixa = (d: string) => {
    if (passo === "mes") return { chave: d.slice(0, 7), rotulo: nomeMes(d).replace(/\/20/, "/"), nome: nomeMes(d) };
    if (passo === "dia") return { chave: d, rotulo: `${d.slice(8)}/${d.slice(5, 7)}`, nome: d.split("-").reverse().join("/") };
    const s = semanaDe(d); return { chave: `${s.ano}-${String(s.semana).padStart(2, "0")}`, rotulo: `SE ${String(s.semana).padStart(2, "0")}`, nome: nomeSemana(s) };
  };
  for (let d = de; d <= ate; d = somaDias(d, 1)) { const c = caixa(d); if (!out.has(c.chave)) out.set(c.chave, { ...c, total: 0, ...(antes && { antes: 0 }) }); }
  for (const [d, n] of dias) { const c = out.get(caixa(d).chave); if (c) c.total += n; }
  for (const [d, n] of antes ?? []) {
    const k = passo === "dia" ? umAnoAntes(d, 1) : caixa(d).chave, c = out.get(passo === "dia" ? k : `${Number(k.slice(0, 4)) + 1}${k.slice(4)}`);
    if (c) c.antes! += n;
  }
  return [...out.values()];
}

export const PERIODOS = [["12m", "Últimos 12 meses"], ["ano", "Este ano"], ["anterior", "Ano passado"], ["90d", "Últimos 90 dias"], ["30d", "Últimos 30 dias"], ["mes", "Este mês"], ["semana", "Esta semana epidemiológica"], ["livre", "Escolher as datas"]] as const;
export function periodo(p: string, hoje: string, de?: string | null, ate?: string | null): [string, string] {
  const ano = Number(hoje.slice(0, 4)), data = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  if (p === "ano") return [`${ano}-01-01`, hoje];
  if (p === "anterior") return [`${ano - 1}-01-01`, `${ano - 1}-12-31`];
  if (p === "90d") return [somaDias(hoje, -89), hoje];
  if (p === "30d") return [somaDias(hoje, -29), hoje];
  if (p === "mes") return [`${hoje.slice(0, 7)}-01`, hoje];
  if (p === "semana") { const s = semanaDe(hoje); return [s.inicio, s.fim]; }
  if (p === "livre") {
    const b = data(ate) ?? hoje, a = data(de) ?? umAnoAntes(b), [x, y] = a <= b ? [a, b] : [b, a], limite = somaDias(y, -1825);
    return [x < limite ? limite : x, y];
  }
  return [somaDias(umAnoAntes(hoje), 1), hoje];
}
/** Mesma data no ano anterior (29/02 vira 28/02). */
export const umAnoAntes = (d: string, passo: 1 | -1 = -1) => `${Number(d.slice(0, 4)) + passo}${d.slice(4) === "-02-29" ? "-02-28" : d.slice(4)}`;

export const FAIXAS = ["Menor de 1 ano", "1 a 9 anos", "10 a 19 anos", "20 a 39 anos", "40 a 59 anos", "60 anos ou mais", "Não informada"];
export function faixa(p: Pick<Paciente, "nascimento" | "idade" | "idade_unidade"> | undefined, ref: string): string {
  const i = p?.nascimento ? idadeEm(p.nascimento, ref) : p?.idade != null ? { valor: p.idade, unidade: p.idade_unidade ?? "4" } : null;
  if (!i) return FAIXAS[6];
  const a = i.unidade === "4" ? i.valor : 0;
  return a > 125 ? FAIXAS[6] : a < 1 ? FAIXAS[0] : a < 10 ? FAIXAS[1] : a < 20 ? FAIXAS[2] : a < 40 ? FAIXAS[3] : a < 60 ? FAIXAS[4] : FAIXAS[5];
}

/** Opções de um filtro a partir do que existe na lista. */
export const opcoesDe = (xs: (string | null | undefined)[]): [string, string][] => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "pt-BR")).map((x) => [x, x]);
export const mesesDe = (datas: (string | null | undefined)[]): [string, string][] => [...new Set(datas.filter((d): d is string => !!d).map((d) => d.slice(0, 7)))].sort().reverse().map((m) => [m, nomeMes(m)]);
