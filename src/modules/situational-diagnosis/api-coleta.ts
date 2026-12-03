/** Consultas extras usadas pelas telas de coleta, revisão e setor. */
import { tabela, um } from "./api";
import type { CycleSector } from "./types";

export const getCycleSector = (sectorId: string) =>
  um<CycleSector>(tabela("diagnosis_cycle_sectors").select("*").eq("id", sectorId).maybeSingle());
