import type { Dose } from "../types";
import { somaDias } from "./semana";
/** Pós-exposição, via intramuscular (4 doses). O dia 0 é o da 1ª dose. */
export const DIAS_PADRAO = [0, 3, 7, 14];
export const criarDoses = (dia0: string, dias = DIAS_PADRAO): Dose[] => dias.map((dia) => ({ dia, prevista: somaDias(dia0, dia), aplicada: null }));
/** Atraso empurra as doses seguintes, mantendo os intervalos do esquema. */
export function aplicarDose(doses: Dose[], i: number, data: string | null): Dose[] {
  const out = doses.map((d) => ({ ...d }));
  out[i].aplicada = data;
  for (let k = 1; k < out.length; k++) {
    if (out[k].aplicada) continue;
    out[k].prevista = somaDias(out[k - 1].aplicada ?? out[k - 1].prevista, out[k].dia - out[k - 1].dia);
  }
  return out;
}
export const proximaDose = (doses: Dose[]) => doses.find((d) => !d.aplicada) ?? null;
