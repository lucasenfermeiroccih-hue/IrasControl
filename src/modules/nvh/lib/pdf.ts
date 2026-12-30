import { loadHospitalLogos } from "@/lib/pdfLogoUtils";
import { generatedAtText, PdfReportWriter, type TableColumn } from "@/lib/pdfReportKit";

/** Relação em PDF (A4 deitado), com logos do hospital e campo para recibo. */
export async function exportarPdf(o: { hospitalId: string; hospitalName: string; titulo: string; arquivo: string; colunas: TableColumn[]; linhas: string[][]; recibo?: boolean }) {
  const [{ default: JsPDF }, logos] = await Promise.all([import("jspdf"), loadHospitalLogos(o.hospitalId)]);
  const w = new PdfReportWriter(new JsPDF({ orientation: "landscape", unit: "mm", format: "a4" }), { runningTitle: o.titulo, hospitalName: o.hospitalName, logos });
  w.title(o.titulo, 14);
  w.paragraph(`${o.linhas.length} registro(s) · ${generatedAtText(new Date())} · Contém dados pessoais de saúde: uso restrito (LGPD).`, 8);
  w.space(2);
  w.table(o.colunas, o.linhas.map((cells) => ({ cells })), 7);
  if (o.recibo) { w.ensure(28); w.space(16); w.paragraph("Recebido por: ______________________________________    Data: ____/____/______    Hora: ____:____    Assinatura: ______________________________"); }
  w.doc.save(o.arquivo);
}
