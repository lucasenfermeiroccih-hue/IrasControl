/**
 * Junta a folha do denominador global ao fim de um PDF já pronto (o relatório
 * gerado por IA vem pronto do servidor). A folha é desenhada em vetor com o
 * jsPDF e as páginas são unidas com o pdf-lib, os dois carregados só aqui.
 */
import { desenharFolhaPdf, type DadosFolha } from "./denominadorGlobal";

export async function anexarFolhaAoPdf(pdfBytes: Uint8Array, folha: DadosFolha): Promise<Uint8Array> {
  const [{ default: JsPDF }, { PDFDocument }] = await Promise.all([import("jspdf"), import("pdf-lib")]);
  const pagina = new JsPDF({ unit: "mm", format: "a4" });
  desenharFolhaPdf(pagina, folha);
  const [principal, anexo] = await Promise.all([
    PDFDocument.load(pdfBytes),
    PDFDocument.load(pagina.output("arraybuffer")),
  ]);
  const copiadas = await principal.copyPages(anexo, anexo.getPageIndices());
  copiadas.forEach((p) => principal.addPage(p));
  return principal.save();
}
