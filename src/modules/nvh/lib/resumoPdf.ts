import { loadHospitalLogos } from "@/lib/pdfLogoUtils";
import { generatedAtText, PdfReportWriter, type TableColumn } from "@/lib/pdfReportKit";

export interface Bloco { titulo: string; texto?: string; pares?: [string, string][]; colunas?: [titulo: string, largura: number][]; linhas?: string[][]; vazio?: string }
/** Folha A4 em pé com blocos de dados e tabelas (cartão do paciente e painéis). */
export async function resumoPdf(o: { hospitalId: string; hospitalName: string; titulo: string; aviso: string; blocos: Bloco[] }): Promise<Uint8Array> {
  const [{ default: JsPDF }, logos] = await Promise.all([import("jspdf"), loadHospitalLogos(o.hospitalId)]);
  const w = new PdfReportWriter(new JsPDF({ unit: "mm", format: "a4" }), { runningTitle: o.titulo, hospitalName: o.hospitalName, logos });
  w.title(o.titulo, 15);
  w.paragraph(`${o.aviso} · ${generatedAtText(new Date())}`, 8);
  for (const b of o.blocos) {
    w.space(4); w.ensure(26); w.title(b.titulo, 11);
    if (b.texto) for (const p of b.texto.split(/\n+/)) w.paragraph(p, 9);
    if (b.pares) w.keyValues(b.pares, 2);
    if (b.colunas) {
      if (b.linhas?.length) w.table(b.colunas.map(([title, weight]): TableColumn => ({ title, weight })), b.linhas.map((cells) => ({ cells })), 8);
      else w.paragraph(b.vazio ?? "Nada registrado.", 9);
    }
  }
  return new Uint8Array(w.finish().output("arraybuffer"));
}
