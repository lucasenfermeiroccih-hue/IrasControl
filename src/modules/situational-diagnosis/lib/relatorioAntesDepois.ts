/**
 * Relatório comparativo de antes e depois das ações (A4 retrato, jsPDF
 * carregado sob demanda). Cada ação traz o 5W2H, a situação e as fotos de
 * antes e depois lado a lado.
 */
import type { jsPDF as JsPDF } from "jspdf";

export interface FotoPdf { dataUrl: string; legenda: string | null; data: string | null }
export interface AcaoPdf {
  oQue: string; porQue: string | null; onde: string | null; quem: string | null; quando: string | null; como: string | null;
  quanto: string | null; prioridade: string; situacao: string; progresso: number; eficacia: string | null;
  antes: FotoPdf[]; depois: FotoPdf[];
}
/** `cobertura`: frase dizendo quantas ações do ciclo o relatório cobre (e o filtro usado), para não parecer completo sendo parcial. */
export interface RelatorioAntesDepois { titulo: string; subtitulo: string; acoes: AcaoPdf[]; cobertura?: string }

/** Junta as fotos em pares (antes[i] ↔ depois[i]); o lado que tiver menos fotos fica vazio. */
export function parearFotos<T>(antes: T[], depois: T[]): [T | null, T | null][] {
  const n = Math.max(antes.length, depois.length);
  return Array.from({ length: n }, (_, i) => [antes[i] ?? null, depois[i] ?? null]);
}

type Cor = [number, number, number];
const TEAL: Cor = [15, 118, 110];
const CINZA: Cor = [100, 116, 139];
const TEXTO: Cor = [15, 23, 42];
const LINHA: Cor = [226, 232, 240];
const VERMELHO: Cor = [190, 18, 60];
const VERDE: Cor = [4, 120, 87];

const L = 210;
const A = 297;
const M = 14;
const LARG = L - 2 * M;
const FIM = A - 16;
const COL = (LARG - 6) / 2;
const ALT_FOTO = 62;

const formato = (dataUrl: string) => (dataUrl.startsWith("data:image/png") ? "PNG" : dataUrl.startsWith("data:image/webp") ? "WEBP" : "JPEG");

export async function gerarPdfAntesDepois(r: RelatorioAntesDepois): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const pdf: JsPDF = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const text = (c: Cor) => pdf.setTextColor(...c);
  let y = 0;

  const cabecalho = () => {
    pdf.setFillColor(...TEAL);
    pdf.rect(0, 0, L, 24, "F");
    text([255, 255, 255]);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(pdf.splitTextToSize(r.titulo, LARG)[0], M, 11);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(pdf.splitTextToSize(r.subtitulo, LARG)[0], M, 18);
    y = 32;
  };
  const novaPagina = () => { pdf.addPage(); y = 16; };
  const garantir = (h: number) => { if (y + h > FIM) novaPagina(); };

  const foto = (f: FotoPdf | null, x: number, rotulo: "ANTES" | "DEPOIS") => {
    text(rotulo === "ANTES" ? VERMELHO : VERDE);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text(rotulo, x, y);
    pdf.setDrawColor(...LINHA);
    pdf.rect(x, y + 1.5, COL, ALT_FOTO);
    if (f) {
      try {
        const p = pdf.getImageProperties(f.dataUrl);
        const escala = Math.min(COL / p.width, ALT_FOTO / p.height);
        const w = p.width * escala;
        const h = p.height * escala;
        pdf.addImage(f.dataUrl, formato(f.dataUrl), x + (COL - w) / 2, y + 1.5 + (ALT_FOTO - h) / 2, w, h, undefined, "FAST");
      } catch {
        text(CINZA); pdf.setFont("helvetica", "normal"); pdf.text("Foto indisponível", x + 3, y + 8);
      }
      text(TEXTO);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      const leg = [f.legenda, f.data].filter(Boolean).join(" · ");
      if (leg) pdf.text(pdf.splitTextToSize(leg, COL).slice(0, 2), x, y + ALT_FOTO + 6);
    } else {
      text(CINZA);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text(rotulo === "DEPOIS" ? "Ainda sem foto de depois" : "Sem foto de antes", x + 3, y + 8);
    }
  };

  cabecalho();
  if (r.cobertura) {
    text(CINZA);
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(9);
    const linhas = pdf.splitTextToSize(r.cobertura, LARG) as string[];
    pdf.text(linhas, M, y);
    y += linhas.length * 4.5 + 4;
  }
  if (r.acoes.length === 0) {
    text(CINZA);
    pdf.setFontSize(10);
    pdf.text("Nenhuma ação com fotos de antes ou depois.", M, y);
  }

  r.acoes.forEach((a, idx) => {
    if (idx > 0) novaPagina();
    text(TEXTO);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    const titulo = pdf.splitTextToSize(`${a.prioridade} · ${a.oQue}`, LARG) as string[];
    garantir(titulo.length * 5 + 40);
    pdf.text(titulo, M, y);
    y += titulo.length * 5 + 1;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    text(CINZA);
    pdf.text(`${a.situacao} · ${a.progresso}% concluído${a.eficacia ? ` · Eficácia: ${a.eficacia}` : ""}`, M, y);
    y += 5;

    const campos: [string, string | null][] = [
      ["Por quê", a.porQue], ["Onde", a.onde], ["Quem", a.quem], ["Quando", a.quando], ["Como", a.como], ["Quanto", a.quanto],
    ];
    for (const [rot, val] of campos) {
      const linhas = pdf.splitTextToSize(val || "—", LARG - 22) as string[];
      garantir(linhas.length * 4 + 1);
      text(TEXTO);
      pdf.setFont("helvetica", "bold");
      pdf.text(`${rot}:`, M, y);
      pdf.setFont("helvetica", "normal");
      pdf.text(linhas, M + 22, y);
      y += linhas.length * 4 + 0.5;
    }
    y += 4;

    for (const [antes, depois] of parearFotos(a.antes, a.depois)) {
      garantir(ALT_FOTO + 16);
      foto(antes, M, "ANTES");
      foto(depois, M + COL + 6, "DEPOIS");
      y += ALT_FOTO + 14;
    }
    if (a.antes.length === 0 && a.depois.length === 0) {
      text(CINZA);
      pdf.text("Sem fotos registradas para esta ação.", M, y);
      y += 6;
    }
  });

  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    text(CINZA);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.text(`IRASControl · Diagnóstico Situacional · Antes e depois · página ${i} de ${total}`, L / 2, A - 7, { align: "center" });
  }
  return pdf;
}
