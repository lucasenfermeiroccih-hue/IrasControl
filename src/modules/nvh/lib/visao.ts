/** Contas da visão geral: variação de cada área, pendências e indicadores de prazo. */
import { ENVIO, PRAZO_SE, type AreaId, type AreaLocal } from "./areas";
import type { PainelDados } from "../types";
import { somaBusca } from "./busca";
import { ENCERRA } from "./encerramento";
import type { Filtros, LinhaPainel } from "./painel";
import { diasEntre, somaDias } from "./semana";

/** O mesmo número de dias logo antes do período. */
export function janelaAnterior(de: string, ate: string): [string, string] { const fim = somaDias(de, -1); return [somaDias(fim, -diasEntre(de, ate)), fim]; }

/** Com número pequeno a porcentagem engana (de 1 para 3 é "+200%"): só aparece a partir de 10. */
export function variacao(agora: number, antes: number, dias: number): string {
  const base = `${dias} dias anteriores`, n = (x: number) => x.toLocaleString("pt-BR");
  if (!antes) return agora ? `Nenhum registro nos ${base}` : "Sem registros";
  if (agora === antes) return `Igual aos ${base}`;
  const d = agora - antes, pct = antes >= 10 ? ` (${d > 0 ? "+" : "−"}${n(Math.round((Math.abs(d) / antes) * 100))}%)` : "";
  return `${d > 0 ? "▲" : "▼"} ${n(Math.abs(d))} a ${d > 0 ? "mais" : "menos"}${pct} que nos ${base}`;
}

/** Até `n` partes iguais do período, para as barrinhas do cartão. */
export function faixas(dias: [string, number][], de: string, ate: string, n = 12): number[] {
  const total = diasEntre(de, ate) + 1, k = Math.min(n, total), out = Array<number>(k).fill(0);
  for (const [d, x] of dias) { const i = Math.floor((diasEntre(de, d) * k) / total); if (i >= 0 && i < k) out[i] += x; }
  return out;
}

export function mediana(xs: number[]): number | null {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b), m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/** Aplica os filtros de pessoa; a semana epidemiológica não tem paciente e fica como está. */
export const recortar = (ls: Record<AreaLocal, LinhaPainel[]>, f: Filtros): Record<AreaLocal, LinhaPainel[]> =>
  Object.fromEntries(Object.entries(ls).map(([a, xs]) => [a, a === "semanas" ? xs : xs.filter((l) => Object.keys(f).every((k) => l.d[k] === f[k]))])) as Record<AreaLocal, LinhaPainel[]>;

const tem = (ls: LinhaPainel[], k: string, v: string) => ls.filter((l) => l.d[k] === v).length;
/** O que está pendente em cada área, de qualquer data: pendência antiga não some por causa do período. */
export function pendentes(ls: Record<AreaLocal, LinhaPainel[]>, semData: { livro: number; trauma: number }): Record<AreaId, { n: number; texto: string; lista: string }> {
  const p = (n: number, um: string, varios: string, lista: string) => ({ n, texto: `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`, lista });
  return {
    livro: p(semData.livro, "linha sem data", "linhas sem data", "/nvh/livro?ver=semdata"), trauma: p(semData.trauma, "linha sem data", "linhas sem data", "/nvh/trauma?ver=semdata"),
    sinan: p(tem(ls.sinan, "pendencia", "Imediata por enviar"), "imediata por enviar", "imediatas por enviar", "/nvh/fichas?status=falta&prazo=imediato"),
    gal: p(tem(ls.gal, "atraso", "Há mais de 15 dias"), "espera há mais de 15 dias", "esperam há mais de 15 dias", "/nvh/gal?situacao=atrasada"),
    transito: p(tem(ls.transito, "envio", "Falta enviar"), "falta enviar ao Estado", "faltam enviar ao Estado", "/nvh/transito?ver=falta"),
    antirrabico: p(tem(ls.antirrabico, "dose", "Dose atrasada"), "dose atrasada", "doses atrasadas", "/nvh/antirrabico?dose=atrasada"),
    semanas: p(tem(ls.semanas, "prazo", PRAZO_SE[1]) - ls.semanas.filter((l) => l.d.prazo === PRAZO_SE[1] && l.d.situacao === "Enviada").length, "semana por fechar ou enviar", "semanas por fechar ou enviar", "/nvh/semanas"),
  };
}

export interface Indicador { titulo: string; valor: string; parte: number | null; detalhe: string; regra: string; para: string }
/** Indicadores de prazo do período. `parte` (0 a 1) desenha a barra; o que ainda está no prazo não conta contra o núcleo. */
export function indicadores(ls: Record<AreaLocal, LinhaPainel[]>, de: string, ate: string, busca: PainelDados["busca"] = [], hoje = ate): Indicador[] {
  const no = (a: AreaLocal) => ls[a].filter((l) => l.data >= de && l.data <= ate), sinan = no("sinan"), gal = no("gal"), sem = no("semanas");
  const parte = (ok: number, fora: number) => { const t = ok + fora; return { t, parte: t ? ok / t : null, valor: t ? `${fora ? Math.min(99, Math.round((ok / t) * 100)) : 100}%` : "Sem dados" }; };
  const no24 = tem(sinan, "envio24", ENVIO[0]), tarde = tem(sinan, "envio24", ENVIO[1]), parada = tem(sinan, "envio24", ENVIO[2]), espera = tem(sinan, "envio24", ENVIO[3]), i = parte(no24, tarde + parada);
  const dias = gal.flatMap((l) => (l.valor == null ? [] : [l.valor])), med = mediana(dias), ate15 = dias.filter((x) => x <= 15).length;
  const emDia = tem(sem, "prazo", PRAZO_SE[0]), s = parte(emDia, tem(sem, "prazo", PRAZO_SE[1]));
  const com = tem(sinan, "carimbo", "Carimbada"), c = parte(com, tem(sinan, "carimbo", "Sem carimbo"));
  const noPrazo = tem(sinan, "encerra", ENCERRA[0]), depois = tem(sinan, "encerra", ENCERRA[1]), aberta = tem(sinan, "encerra", ENCERRA[2]), e = parte(noPrazo, depois + aberta);
  // os dias contam desde a primeira busca registrada: antes disso o núcleo não usava esta tela
  const inicio = busca.reduce<string | null>((m, b) => (!m || b.data < m ? b.data : m), null), d0 = inicio && inicio > de ? inicio : de, d1 = ate > hoje ? hoje : ate;
  const total = inicio && d0 <= d1 ? diasEntre(d0, d1) + 1 : 0, comBusca = somaBusca(busca.filter((b) => b.data >= de && b.data <= d1)), b = parte(comBusca.dias, Math.max(0, total - comBusca.dias));
  const de2 = (n: number, t: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} de ${t.toLocaleString("pt-BR")} ${t === 1 ? um : varios}`;
  return [
    { titulo: "Imediatas enviadas em até 24 horas", valor: i.valor, parte: i.parte, para: "sinan", regra: "Da suspeita até o envio registrado no sistema",
      detalhe: [i.t ? de2(no24, i.t, "ficha", "fichas") : "Nenhuma imediata no período", parada && `${parada} sem envio e fora do prazo`, espera && `${espera} ainda no prazo`].filter(Boolean).join(" · ") },
    { titulo: "Tempo até o resultado do GAL", valor: med == null ? "Sem dados" : `${med.toLocaleString("pt-BR")} ${med === 1 ? "dia" : "dias"}`, parte: null, para: "gal", regra: "Mediana entre o envio da amostra e a liberação: metade saiu em até esse tempo",
      detalhe: dias.length ? `${de2(ate15, dias.length, "exame", "exames")} em até 15 dias` : "Nenhum exame com envio e liberação no período" },
    { titulo: "Semanas fechadas e enviadas em dia", valor: s.valor, parte: s.parte, para: "semanas", regra: "Fechada e enviada ao Município e ao Estado até a terça-feira",
      detalhe: s.t ? de2(emDia, s.t, "semana", "semanas") : "Nenhuma semana com prazo vencido no período" },
    { titulo: "Fichas com carimbo", valor: c.valor, parte: c.parte, para: "sinan", regra: "Fichas prontas, enviadas ou encerradas; rascunho não conta",
      detalhe: c.t ? de2(com, c.t, "ficha", "fichas") : "Nenhuma ficha pronta no período" },
    { titulo: "Investigações encerradas no prazo", valor: e.valor, parte: e.parte, para: "sinan", regra: "Até 60 ou 180 dias depois da notificação, conforme o agravo no Manual do SINAN",
      detalhe: [e.t ? de2(noPrazo, e.t, "ficha", "fichas") : "Nenhuma ficha com prazo vencido ou encerrada no período", aberta && `${aberta} ${aberta === 1 ? "aberta" : "abertas"} fora do prazo`].filter(Boolean).join(" · ") },
    { titulo: "Dias com busca ativa", valor: b.valor, parte: b.parte, para: "busca", regra: "A busca ativa de casos é diária na vigilância hospitalar; conta desde o primeiro registro",
      detalhe: b.t ? `${de2(comBusca.dias, b.t, "dia", "dias")} · ${comBusca.achados.toLocaleString("pt-BR")} ${comBusca.achados === 1 ? "suspeito" : "suspeitos"}, ${comBusca.notificados.toLocaleString("pt-BR")} ${comBusca.notificados === 1 ? "notificado" : "notificados"}` : "Nenhuma busca registrada no período" },
  ];
}
