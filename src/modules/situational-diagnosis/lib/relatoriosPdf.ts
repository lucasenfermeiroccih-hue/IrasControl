/**
 * PDF dos relatórios do Diagnóstico Situacional (A4 paisagem, jsPDF carregado
 * sob demanda). Desenha qualquer Documento montado em relatorios.ts: seções
 * com parágrafos e tabelas com quebra de linha e de página.
 */
import type { jsPDF as JsPDF } from "jspdf";
import type { Documento } from "./relatorios";

type Cor = [number, number, number];
const TEAL: Cor = [15, 118, 110];
const TEAL_CLARO: Cor = [240, 253, 250];
const CINZA: Cor = [100, 116, 139];
const TEXTO: Cor = [15, 23, 42];
const LINHA: Cor = [226, 232, 240];
const P0: Cor = [225, 29, 72];

const L = 297;
const A = 210;
const M = 12;
const LARG = L - 2 * M;
const FIM = A - 14;

const celulaTexto = (v: unknown) =>
  v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString("pt-BR") : String(v);

export async function gerarPdfDocumento(doc: Documento): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const pdf: JsPDF = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const fill = (c: Cor) => pdf.setFillColor(...c);
  const text = (c: Cor) => pdf.setTextColor(...c);
  const draw = (c: Cor) => pdf.setDrawColor(...c);

  fill(TEAL);
  pdf.rect(0, 0, L, 24, "F");
  text([255, 255, 255]);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text(pdf.splitTextToSize(doc.titulo, LARG)[0], M, 11);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(pdf.splitTextToSize(doc.subtitulo, LARG)[0], M, 18);
  let y = 32;

  const novaPagina = () => { pdf.addPage(); y = 16; };
  const garantir = (h: number) => { if (y + h > FIM) novaPagina(); };

  for (const s of doc.secoes) {
    // seção de fotos: o título não fica sozinho no fim da página
    garantir(s.fotos?.length ? 22 + (LARG - 10) / 3 * 0.68 + 12 : 22);
    y += 2;
    text(TEAL);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(s.titulo, M, y);
    y += 1.5;
    draw(TEAL);
    pdf.setLineWidth(0.4);
    pdf.line(M, y, M + 26, y);
    y += 4.5;

    for (const p of s.paragrafos ?? []) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      text(p.startsWith("P0") || p.includes(" P0 aberto") ? P0 : TEXTO);
      const linhas = pdf.splitTextToSize(p, LARG) as string[];
      garantir(linhas.length * 4 + 1);
      pdf.text(linhas, M, y);
      y += linhas.length * 4 + 1;
    }

    if (s.fotos?.length) {
      // grade de 3 fotos por linha, com legenda (setor/sala, item, data)
      const col = 3;
      const gap = 5;
      const w = (LARG - gap * (col - 1)) / col;
      const hImg = w * 0.68;
      const hLeg = 8;
      for (let i = 0; i < s.fotos.length; i += col) {
        garantir(hImg + hLeg + 2);
        s.fotos.slice(i, i + col).forEach((f, j) => {
          const x = M + j * (w + gap);
          draw(LINHA);
          pdf.setLineWidth(0.2);
          pdf.rect(x, y, w, hImg);
          try {
            const p = pdf.getImageProperties(f.dataUrl);
            const e = Math.min(w / p.width, hImg / p.height);
            pdf.addImage(f.dataUrl, "JPEG", x + (w - p.width * e) / 2, y + (hImg - p.height * e) / 2, p.width * e, p.height * e, undefined, "FAST");
          } catch {
            text(CINZA);
            pdf.setFontSize(7);
            pdf.text("Foto indisponível", x + 2, y + 5);
          }
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(7);
          text(TEXTO);
          pdf.text((pdf.splitTextToSize(f.legenda, w) as string[]).slice(0, 2), x, y + hImg + 3.2);
        });
        y += hImg + hLeg + 2;
      }
    }

    const t = s.tabela;
    if (!t) { y += 2; continue; }
    if (t.linhas.length === 0) {
      text(CINZA);
      pdf.setFontSize(8.5);
      garantir(6);
      pdf.text("Sem registros.", M, y);
      y += 6;
      continue;
    }
    const n = t.colunas.length;
    const fonte = n > 10 ? 6.8 : n > 7 ? 7.4 : 8;
    // largura proporcional ao conteúdo (com mínimo e máximo)
    const pesos = t.colunas.map((c, i) => {
      const maior = Math.max(c.length, ...t.linhas.slice(0, 200).map((l) => celulaTexto(l[i]).length));
      return Math.min(60, Math.max(6, maior));
    });
    const soma = pesos.reduce((a, b) => a + b, 0);
    const larg = pesos.map((p) => (p / soma) * LARG);
    const alinhaDireita = t.colunas.map((_, i) => t.linhas.every((l) => l[i] === null || l[i] === undefined || typeof l[i] === "number"));

    const cabecalho = () => {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(fonte);
      const cab = t.colunas.map((c, i) => pdf.splitTextToSize(c, larg[i] - 2) as string[]);
      const h = Math.max(...cab.map((c) => c.length)) * 3.2 + 2.4;
      garantir(h + 6);
      fill(TEAL_CLARO);
      pdf.rect(M, y - 3.4, LARG, h, "F");
      text(TEAL);
      let x = M;
      cab.forEach((c, i) => {
        pdf.text(c, alinhaDireita[i] ? x + larg[i] - 1 : x + 1, y, { align: alinhaDireita[i] ? "right" : "left" });
        x += larg[i];
      });
      y += h - 0.6;
    };
    cabecalho();
    pdf.setFont("helvetica", "normal");
    for (const l of t.linhas) {
      pdf.setFontSize(fonte);
      const cels = t.colunas.map((_, i) => (pdf.splitTextToSize(celulaTexto(l[i]), larg[i] - 2) as string[]).slice(0, 8));
      const h = Math.max(...cels.map((c) => c.length)) * 3.1 + 1.6;
      if (y + h > FIM) { novaPagina(); cabecalho(); pdf.setFont("helvetica", "normal"); pdf.setFontSize(fonte); }
      text(l[0] === "P0" ? P0 : TEXTO);
      let x = M;
      cels.forEach((c, i) => {
        pdf.text(c, alinhaDireita[i] ? x + larg[i] - 1 : x + 1, y, { align: alinhaDireita[i] ? "right" : "left" });
        x += larg[i];
      });
      y += h;
      draw(LINHA);
      pdf.setLineWidth(0.15);
      pdf.line(M, y - 2.6, M + LARG, y - 2.6);
    }
    y += 3;
  }

  const paginas = pdf.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    text(CINZA);
    pdf.text(doc.rodape, M, A - 6);
    pdf.text(`Página ${i} de ${paginas}`, L - M, A - 6, { align: "right" });
  }
  return pdf;
}
