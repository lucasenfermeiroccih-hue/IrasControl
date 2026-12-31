/**
 * Prazo de encerramento oportuno da investigação, em dias depois da notificação.
 * Fonte: Manual do SINAN, Normas e Rotinas, 2ª ed. (MS/SVS), item 4.5.3. Chikungunya: Programa de
 * Qualificação das Ações de Vigilância em Saúde (60 dias). Tuberculose, hanseníase e rubéola congênita contam
 * de outra data (tratamento, diagnóstico, nascimento) e por isso não têm prazo aqui.
 */
import type { FichaResumo } from "../types";
import { somaDias } from "./semana";

const D60 = ["botulismo", "colera", "coqueluche", "sarampo", "rubeola", "dengue", "chikungunya", "difteria", "doenca-de-chagas-aguda", "esquistossomose", "febre-amarela", "febre-do-nilo", "febre-maculosa",
  "febre-tifoide", "hantavirose", "influenza", "leptospirose", "malaria", "meningite", "peste", "paralisia-flacida-aguda-poliomielite", "raiva-humana", "sifilis-congenita", "sifilis-em-gestante", "tetano-neonatal", "tetano-acidental"];
const D180 = ["hepatites-virais", "leishmaniose-tegumentar-americana", "leishmaniose-visceral"];
const DIAS = new Map([...D60.map((x) => [x, 60] as const), ...D180.map((x) => [x, 180] as const)]);

export const ENCERRA = ["Encerrada no prazo", "Encerrada depois do prazo", "Aberta e fora do prazo", "Aberta, ainda no prazo", "Sem prazo no manual"];
export const diasParaEncerrar = (agravoId: string) => DIAS.get(agravoId) ?? null;
type Ficha = Pick<FichaResumo, "agravo_id" | "status" | "encerrada_em"> & { data: string };
export const limiteEncerrar = (f: Pick<Ficha, "agravo_id" | "data">) => { const d = diasParaEncerrar(f.agravo_id); return d ? somaDias(f.data, d) : null; };
export function encerramento(f: Ficha, hoje: string): string {
  const limite = limiteEncerrar(f);
  if (!limite || f.status === "cancelada") return ENCERRA[4];
  if (f.status === "encerrada") return (f.encerrada_em ?? hoje) <= limite ? ENCERRA[0] : ENCERRA[1];
  return hoje > limite ? ENCERRA[2] : ENCERRA[3];
}
