/** Busca as fotos das ações e baixa o relatório comparativo de antes e depois. */
import { fotoComoDataUrl, listPhotos } from "../api-estrutura";
import { ACTION_STATUS_LABEL } from "../constants";
import { dataBR } from "./relatorios";
import type { AcaoPdf, FotoPdf } from "./relatorioAntesDepois";
import type { ActionPlan, Cycle, DiagnosisPhoto } from "../types";

const EFICACIA: Record<string, string> = { effective: "Eficaz", partially_effective: "Parcialmente eficaz", not_effective: "Não eficaz" };

async function fotosPdf(lista: DiagnosisPhoto[]): Promise<FotoPdf[]> {
  const ok = lista.filter((f) => f.privacy_status === "ok");
  return Promise.all(ok.map(async (f) => ({
    dataUrl: await fotoComoDataUrl(f.storage_path), legenda: f.caption, data: dataBR(f.taken_on ?? f.created_at),
  })));
}

/**
 * Frase de cobertura do relatório antes/depois: quantas ações entraram, de
 * quantas listadas e de quantas existem no ciclo, com o filtro em uso.
 */
export function textoCobertura(c: { comFoto: number; listadas: number; totalCiclo: number; filtro?: string }) {
  const parcial = c.listadas < c.totalCiclo;
  return `Este relatório mostra ${c.comFoto} ${c.comFoto === 1 ? "ação com fotos" : "ações com fotos"}, de ${c.listadas} ${parcial ? "listada(s) com filtro" : "ação(ões)"}`
    + `${parcial ? ` de um total de ${c.totalCiclo} no ciclo` : " do ciclo"}${parcial && c.filtro ? ` (filtro: ${c.filtro})` : ""}.`
    + `${parcial ? " Ações fora do filtro não aparecem." : ""}`;
}

/** Monta e baixa o relatório antes/depois das ações informadas. */
export async function baixarRelatorioAntesDepois(args: {
  ciclo: Pick<Cycle, "id" | "code" | "name">; acoes: ActionPlan[]; nomeSetor: (id: string | null) => string; nomePessoa: (a: ActionPlan) => string;
  /** total de ações do ciclo e descrição do filtro da tela (quando o relatório sai de uma lista filtrada) */
  totalCiclo?: number; filtro?: string;
}) {
  const fotos = await listPhotos(args.ciclo.id);
  const porAcao = new Map<string, DiagnosisPhoto[]>();
  for (const f of fotos) if (f.action_id) porAcao.set(f.action_id, [...(porAcao.get(f.action_id) ?? []), f]);
  const comFoto = args.acoes.filter((a) => porAcao.has(a.id));
  const acoes: AcaoPdf[] = [];
  for (const a of comFoto) {
    const f = porAcao.get(a.id) ?? [];
    acoes.push({
      oQue: a.what, porQue: a.why, onde: a.where_text || args.nomeSetor(a.cycle_sector_id), quem: args.nomePessoa(a),
      quando: dataBR(a.due_date) || null, como: a.how,
      quanto: a.estimated_cost !== null ? Number(a.estimated_cost).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null,
      prioridade: a.priority, situacao: ACTION_STATUS_LABEL[a.status] ?? a.status, progresso: a.progress,
      eficacia: a.effectiveness_result ? EFICACIA[a.effectiveness_result] : null,
      antes: await fotosPdf(f.filter((x) => x.phase === "antes")), depois: await fotosPdf(f.filter((x) => x.phase === "depois")),
    });
  }
  const { gerarPdfAntesDepois } = await import("./relatorioAntesDepois");
  const pdf = await gerarPdfAntesDepois({
    titulo: comFoto.length === 1 ? "Antes e depois da ação" : "Relatório comparativo: antes e depois das ações",
    subtitulo: `${args.ciclo.code} · ${args.ciclo.name} · ${acoes.length} ${acoes.length === 1 ? "ação" : "ações"} · gerado em ${new Date().toLocaleDateString("pt-BR")}`,
    acoes,
    cobertura: args.totalCiclo !== undefined && comFoto.length !== 1
      ? textoCobertura({ comFoto: acoes.length, listadas: args.acoes.length, totalCiclo: args.totalCiclo, filtro: args.filtro })
      : undefined,
  });
  pdf.save(`antes-depois-${args.ciclo.code}${comFoto.length === 1 ? "-acao" : ""}.pdf`);
  return acoes.length;
}

