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

/** Monta e baixa o relatório antes/depois das ações informadas. */
export async function baixarRelatorioAntesDepois(args: {
  ciclo: Pick<Cycle, "id" | "code" | "name">; acoes: ActionPlan[]; nomeSetor: (id: string | null) => string; nomePessoa: (a: ActionPlan) => string;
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
  });
  pdf.save(`antes-depois-${args.ciclo.code}${comFoto.length === 1 ? "-acao" : ""}.pdf`);
  return acoes.length;
}

