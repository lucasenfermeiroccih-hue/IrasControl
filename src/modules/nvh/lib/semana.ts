/** Datas sem fuso ("aaaa-mm-dd") e semana epidemiológica (domingo a sábado). */
const DIA = 86_400_000;
export const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const somaDias = (data: string, n: number) => iso(new Date(utc(data).getTime() + n * DIA));
export const diasEntre = (de: string, ate: string) => Math.round((utc(ate).getTime() - utc(de).getTime()) / DIA);
export const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const br = (data?: string | null) => (data ? data.slice(0, 10).split("-").reverse().join("/") : "");
/** "dd/mm/aaaa" (ou aa) para "aaaa-mm-dd"; null se a data não existe. */
export function deBr(s: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s.trim());
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null;
  const r = `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = utc(r);
  return !Number.isNaN(d.getTime()) && iso(d) === r ? r : null;
}

export interface Semana { ano: number; semana: number; inicio: string; fim: string }
/** A SE pertence ao ano da sua quarta-feira (4 ou mais dias em janeiro = SE 01). */
export function semanaDe(data: string): Semana {
  const d = utc(data);
  const inicio = somaDias(data, -d.getUTCDay());
  const quarta = somaDias(inicio, 3);
  const ano = Number(quarta.slice(0, 4));
  return { ano, semana: Math.floor(diasEntre(`${ano}-01-01`, quarta) / 7) + 1, inicio, fim: somaDias(inicio, 6) };
}
export function semanasDoAno(ano: number): Semana[] {
  const out: Semana[] = [];
  for (let s = semanaDe(`${ano}-01-04`); s.ano === ano; s = semanaDe(somaDias(s.inicio, 7))) out.push(s);
  return out;
}
export const nomeSemana = (s: { ano: number; semana: number }) => `SE ${String(s.semana).padStart(2, "0")}/${s.ano}`;

/** Idade no dia de referência, na unidade que o SINAN usa (2 dia, 3 mês, 4 ano). */
export function idadeEm(nascimento: string, ref: string): { valor: number; unidade: "2" | "3" | "4" } | null {
  if (nascimento > ref) return null;
  const a = utc(nascimento), b = utc(ref);
  let meses = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  if (b.getUTCDate() < a.getUTCDate()) meses--;
  if (meses >= 12) return { valor: Math.floor(meses / 12), unidade: "4" };
  if (meses >= 1) return { valor: meses, unidade: "3" };
  return { valor: diasEntre(nascimento, ref), unidade: "2" };
}
