/** PDF de uma ficha guardada, igual na edição e na lista de fichas salvas. */
import type { Notificacao } from "../types";
import { carregarDesenho, normalizar } from "./sinan";

type Dados = Pick<Notificacao, "agravo_id" | "arquivo" | "respostas" | "observacoes" | "carimbo" | "data_notificacao">;
export async function gerarFicha(n: Dados, paciente?: string | null, unidade?: string | null) {
  const { baixarFichaOficial, preencherPdf } = await import("./sinanPdf");
  const [pdf, desenho] = await Promise.all([baixarFichaOficial(n.arquivo), carregarDesenho(n.arquivo)]);
  const bytes = await preencherPdf({ pdf, desenho, respostas: n.respostas, observacoes: n.observacoes, carimbo: n.carimbo, unidade });
  return { bytes, nome: `SINAN-${n.agravo_id}-${normalizar(paciente ?? "sem-paciente").replace(/[^a-z0-9]+/g, "-")}-${n.data_notificacao}.pdf` };
}
