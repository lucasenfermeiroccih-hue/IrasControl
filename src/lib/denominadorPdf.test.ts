import { describe, expect, it } from "vitest";
import JsPDF from "jspdf";
import { PDFDocument } from "pdf-lib";
import { LINHAS } from "./denominadorGlobal";
import { anexarFolhaAoPdf } from "./denominadorPdf";

describe("anexar folha do denominador ao PDF", () => {
  it("acrescenta uma página A4 ao fim do relatório", async () => {
    const rel = new JsPDF({ unit: "mm", format: "a4" });
    rel.text("Relatório", 20, 20);
    rel.addPage();
    const base = Object.fromEntries(LINHAS.flatMap((l) => (l.tipo === "valor" ? [[l.chave, 3]] : []))) as never;
    const saida = await anexarFolhaAoPdf(new Uint8Array(rel.output("arraybuffer")), {
      unidade: "CTI", mesAno: "Dezembro/2026", colunas: ["UTI 1", "UTI 2", "UTI 3", "UPO"], valores: [base, base, base, base], total: base,
      geradoEm: "Gerado em 24/12/2026",
    });
    const doc = await PDFDocument.load(saida);
    expect(doc.getPageCount()).toBe(3);
    const { width, height } = doc.getPage(2).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
  });
});
