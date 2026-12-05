/**
 * PDF dos relatórios do Diagnóstico Situacional (A4 paisagem, jsPDF carregado
 * sob demanda). Desenha qualquer Documento montado em relatorios.ts: seções
 * com parágrafos e tabelas com quebra de linha e de página.
 */
import type { jsPDF as JsPDF } from "jspdf";
import type { Documento, Indicador } from "./relatorios";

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

/** A fonte padrão do PDF (WinAnsi) não tem ≥, ≤ nem Σ: troca por equivalentes legíveis. */
export const textoPdf = (t: string) => t.replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/Σ/g, "soma ");
const celulaTexto = (v: unknown) =>
  v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString("pt-BR") : textoPdf(String(v));

export async function gerarPdfDocumento(doc: Documento): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const pdf: JsPDF = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const fill = (c: Cor) => pdf.setFillColor(...c);
  const text = (c: Cor) => pdf.setTextColor(...c);
  const draw = (c: Cor) => pdf.setDrawColor(...c);

  let y = 32;
  const novaPagina = () => { pdf.addPage(); y = 16; };
  const garantir = (h: number) => { if (y + h > FIM) novaPagina(); };

  /** Cartões de indicadores (até 6 por linha); devolve a altura usada. */
  const cartoes = (inds: Indicador[], y0: number) => {
    const porLinha = Math.min(6, inds.length);
    const gap = 4;
    const w = (LARG - gap * (porLinha - 1)) / porLinha;
    const h = 25;
    inds.forEach((ind, i) => {
      const x = M + (i % porLinha) * (w + gap);
      const yy = y0 + Math.floor(i / porLinha) * (h + gap);
      fill(TEAL_CLARO);
      draw(ind.alerta ? P0 : LINHA);
      pdf.setLineWidth(ind.alerta ? 0.5 : 0.2);
      pdf.rect(x, yy, w, h, "FD");
      text(ind.alerta ? P0 : TEAL);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text((pdf.splitTextToSize(ind.valor, w - 4) as string[])[0], x + 2.5, yy + 9);
      text(TEXTO);
      pdf.setFontSize(8);
      pdf.text((pdf.splitTextToSize(ind.rotulo, w - 4) as string[])[0], x + 2.5, yy + 15);
      if (ind.detalhe) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.8);
        text(CINZA);
        pdf.text((pdf.splitTextToSize(ind.detalhe, w - 4) as string[]).slice(0, 2), x + 2.5, yy + 19.5);
      }
    });
    return Math.ceil(inds.length / porLinha) * (h + gap);
  };

  if (doc.capa) {
    // capa: faixa, título, dados da entrega, seis indicadores e aviso
    const c = doc.capa;
    fill(TEAL);
    pdf.rect(0, 0, L, 62, "F");
    text([204, 251, 241]);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text("DIAGNÓSTICO SITUACIONAL", M + 4, 22);
    text([255, 255, 255]);
    pdf.setFontSize(26);
    pdf.text(c.titulo, M + 4, 36);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(12);
    pdf.text((pdf.splitTextToSize(c.subtitulo, LARG - 8) as string[])[0], M + 4, 47);
    let yy = 76;
    const colW = (LARG - 8) / 2;
    c.linhas.forEach(([k, v], i) => {
      const x = M + 4 + (i % 2) * colW;
      const yl = yy + Math.floor(i / 2) * 11;
      text(CINZA);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text(k.toUpperCase(), x, yl);
      text(TEXTO);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10.5);
      pdf.text((pdf.splitTextToSize(v, colW - 6) as string[])[0], x, yl + 4.6);
    });
    yy += Math.ceil(c.linhas.length / 2) * 11 + 6;
    if (c.indicadores.length) yy += cartoes(c.indicadores, yy);
    text(CINZA);
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(8);
    pdf.text(c.aviso, M + 4, Math.min(FIM - 4, yy + 8));
    novaPagina();
    // cabeçalho discreto nas páginas seguintes
    text(TEAL);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(doc.titulo, M, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    text(CINZA);
    pdf.text(doc.subtitulo, M, y + 5);
    y += 13;
  } else {
    fill(TEAL);
    pdf.rect(0, 0, L, 24, "F");
    text([255, 255, 255]);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(pdf.splitTextToSize(doc.titulo, LARG)[0], M, 11);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(pdf.splitTextToSize(doc.subtitulo, LARG)[0], M, 18);
  }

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

    if (s.indicadores?.length) {
      const h = Math.ceil(s.indicadores.length / Math.min(6, s.indicadores.length)) * 29;
      garantir(h);
      y += cartoes(s.indicadores, y - 2) + 2;
    }

    for (const p of s.paragrafos ?? []) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      text(p.startsWith("P0") || p.includes(" P0 aberto") ? P0 : TEXTO);
      const linhas = pdf.splitTextToSize(textoPdf(p), LARG) as string[];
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

    if (s.assinaturas?.length) {
      // linhas para assinatura à mão (duas por linha)
      garantir(34);
      const w = (LARG - 30) / 2;
      s.assinaturas.forEach((a, i) => {
        const x = M + (i % 2) * (w + 30);
        const ya = y + 18 + Math.floor(i / 2) * 30;
        draw(TEXTO);
        pdf.setLineWidth(0.3);
        pdf.line(x, ya, x + w, ya);
        text(TEXTO);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9.5);
        pdf.text(a.nome || " ", x, ya + 5);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.5);
        text(CINZA);
        pdf.text(`${a.cargo}    Data: ____/____/______`, x, ya + 10);
      });
      y += 18 + Math.ceil(s.assinaturas.length / 2) * 30;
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
    // e nunca menor que a maior palavra da coluna (datas e cabeçalhos não quebram no meio)
    const pesos = t.colunas.map((c, i) => {
      const textos = [c, ...t.linhas.slice(0, 200).map((l) => celulaTexto(l[i]))];
      const maior = Math.max(...textos.map((x) => x.length));
      const palavra = Math.max(...textos.flatMap((x) => x.split(/\s+/)).map((w) => w.length));
      return Math.min(60, Math.max(8, maior + 1, Math.min(16, palavra + 3)));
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
