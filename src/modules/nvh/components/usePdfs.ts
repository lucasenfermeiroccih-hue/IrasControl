import { useState } from "react";
import { buscarFicha, useAcao, useCarimbo, useConfig, useNvh, usePacientes } from "../api";
import { gerarFicha } from "../lib/fichaPdf";
import { imprimirPronto, type PdfPronto } from "../lib/imprimir";
import { hoje } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import { baixarFichaTransito, preencherTransito } from "../lib/transitoPdf";
import type { FichaResumo, Transito } from "../types";

export type Modo = "ver" | "imprimir";
/** Gera, mostra e imprime o SINAN e a ficha de trânsito: igual nas listas e no cartão do paciente. */
export function usePdfs() {
  const { hospitalId } = useNvh();
  const { mapa } = usePacientes();
  const { data: config } = useConfig();
  const { data: carimbo } = useCarimbo();
  const [vendo, setVendo] = useState<PdfPronto | null>(null);
  const entregar = async (p: PdfPronto, modo: Modo) => { if (modo === "ver") setVendo(p); else await imprimirPronto(p); };
  const sinan = useAcao(async ({ n, modo }: { n: FichaResumo; modo: Modo }) => {
    const ficha = await buscarFicha(hospitalId!, n.id), quem = mapa.get(n.patient_id ?? "")?.nome;
    if (!ficha) throw new Error("Ficha não encontrada");
    const { bytes, nome } = await gerarFicha(ficha, quem, config?.unidade);
    await entregar({ bytes, nome, titulo: `${n.agravo} · ${quem ?? "Sem paciente"}` }, modo);
  });
  const transito = useAcao(async ({ t, modo }: { t: Transito; modo: Modo }) => {
    const p = mapa.get(t.patient_id);
    if (!p) throw new Error("O paciente deste acidente não foi encontrado.");
    const bytes = await preencherTransito({ pdf: await baixarFichaTransito(), acidente: t, paciente: p, config: config ?? null, carimbo, hoje: hoje() });
    await entregar({ bytes, titulo: `Acidente de transporte · ${p.nome}`, nome: `transito-${normalizar(p.nome).replace(/[^a-z0-9]+/g, "-")}-${t.ocorrencia}.pdf` }, modo);
  });
  return { sinan, transito, vendo, setVendo };
}
