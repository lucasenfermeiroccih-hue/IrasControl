/**
 * PDF do relatório mensal da Central de alertas (A4 retrato, jsPDF).
 * Recebe os dados já agregados (montarRelatorio); o jsPDF é carregado só na
 * hora de gerar, para não pesar no carregamento das telas.
 */
import type { jsPDF as JsPDF } from "jspdf";
import { nomeDoMes, ROTULO_GRAVIDADE, type DadosRelatorio } from "@/lib/relatorioAlertas";

type Cor = [number, number, number];
const VERDE: Cor = [6, 95, 70];
const VERDE_CLARO: Cor = [236, 253, 245];
const AMBAR: Cor = [217, 119, 6];
const VERMELHO: Cor = [220, 38, 38];
const CINZA: Cor = [100, 116, 139];
const TEXTO: Cor = [15, 23, 42];
const LINHA: Cor = [226, 232, 240];

const L = 210;
const A = 297;
const M = 14;
const LARG = L - 2 * M;
const RODAPE = A - 16;

interface Coluna { titulo: string; largura: number; direita?: boolean }

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("pt-BR"));
const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export async function gerarPdfRelatorioAlertas(d: DadosRelatorio, meta: { hospital: string; emitidoEm?: Date; pendentesDe?: string }) {
  const { jsPDF } = await import("jspdf");
  const doc: JsPDF = new jsPDF({ unit: "mm", format: "a4" });
  const emitido = (meta.emitidoEm ?? new Date()).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const cor = (c: Cor, tipo: "fill" | "text" | "draw") =>
    tipo === "fill" ? doc.setFillColor(...c) : tipo === "text" ? doc.setTextColor(...c) : doc.setDrawColor(...c);

  // ── Cabeçalho ───────────────────────────────────────────────────────
  cor(VERDE, "fill");
  doc.rect(0, 0, L, 30, "F");
  cor([255, 255, 255], "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("Relatório mensal de alertas clínicos", M, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${meta.hospital || "Hospital"} · ${nomeDoMes(d.mes)}`, M, 20);
  doc.setFontSize(8);
  doc.text(`Emitido em ${emitido} · IRASControl`, M, 25.5);
  let y = 38;

  const novaPagina = () => { doc.addPage(); y = 18; };
  const garantir = (altura: number) => { if (y + altura > RODAPE) novaPagina(); };

  const secao = (titulo: string, sub?: string) => {
    garantir(30);
    y += 4;
    cor(VERDE, "text");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.text(titulo, M, y);
    y += 1.6;
    cor(VERDE, "draw");
    doc.setLineWidth(0.4);
    doc.line(M, y, M + 24, y);
    y += 4;
    if (sub) {
      cor(CINZA, "text");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const linhas = doc.splitTextToSize(sub, LARG);
      doc.text(linhas, M, y);
      y += linhas.length * 3.4 + 1.5;
    }
  };

  const tabela = (cols: Coluna[], linhas: string[][], destaque?: (i: number) => Cor | null) => {
    const total = cols.reduce((s, c) => s + c.largura, 0);
    const escala = LARG / total;
    const larguras = cols.map((c) => c.largura * escala);
    // Cabeçalho nunca fica sozinho no fim da página: exige espaço para uma linha
    const cabecalho = () => {
      garantir(16);
      cor(VERDE_CLARO, "fill");
      doc.rect(M, y, LARG, 6.5, "F");
      cor(VERDE, "text");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.6);
      let x = M;
      cols.forEach((c, i) => {
        doc.text(c.titulo, c.direita ? x + larguras[i] - 1.8 : x + 1.8, y + 4.4, { align: c.direita ? "right" : "left" });
        x += larguras[i];
      });
      y += 6.5;
    };
    cabecalho();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    linhas.forEach((linha, li) => {
      const partes = linha.map((v, i) => doc.splitTextToSize(v ?? "", larguras[i] - 3.6) as string[]);
      const altura = Math.max(...partes.map((p) => p.length)) * 3.3 + 2.6;
      if (y + altura > RODAPE) { novaPagina(); cabecalho(); doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); }
      if (li % 2 === 1) { doc.setFillColor(248, 250, 252); doc.rect(M, y, LARG, altura, "F"); }
      const realce = destaque?.(li);
      if (realce) { cor(realce, "fill"); doc.rect(M, y, 1.1, altura, "F"); }
      cor(TEXTO, "text");
      let x = M;
      partes.forEach((p, i) => {
        doc.text(p, cols[i].direita ? x + larguras[i] - 1.8 : x + 1.8, y + 3.9, { align: cols[i].direita ? "right" : "left" });
        x += larguras[i];
      });
      cor(LINHA, "draw");
      doc.setLineWidth(0.15);
      doc.line(M, y + altura, M + LARG, y + altura);
      y += altura;
    });
    if (!linhas.length) {
      cor(CINZA, "text");
      doc.text("Nenhum registro no mês.", M + 1.8, y + 4.2);
      y += 6.5;
    }
    y += 5;
  };

  // ── Indicadores ─────────────────────────────────────────────────────
  const t = d.totais;
  const cartoes: { rotulo: string; valor: string; extra?: string; cor: Cor }[] = [
    { rotulo: "Alertas resolvidos", valor: fmt(t.resolvidos), extra: `${fmt(t.porGravidade.alta)} críticos`, cor: VERDE },
    { rotulo: "Vistos", valor: fmt(t.vistos), extra: "sem conduta ainda", cor: CINZA },
    { rotulo: "Profissionais", valor: fmt(t.pessoas), extra: `${fmt(t.setores)} setores`, cor: VERDE },
    t.pendentes
      ? { rotulo: "Pendentes agora", valor: fmt(t.pendentes.total), extra: `${fmt(t.pendentes.alta)} críticos`, cor: t.pendentes.alta ? VERMELHO : AMBAR }
      : { rotulo: "Pendentes agora", valor: "—", extra: "só no mês atual", cor: CINZA },
    { rotulo: "Taxa de resolução", valor: pct(t.taxa), extra: t.taxa === null ? "só no mês atual" : "dos alertas do mês", cor: VERDE },
  ];
  const lc = (LARG - 4 * 3) / 5;
  cartoes.forEach((c, i) => {
    const x = M + i * (lc + 3);
    doc.setFillColor(248, 250, 252);
    cor(LINHA, "draw");
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, lc, 22, 2, 2, "FD");
    cor(c.cor, "fill");
    doc.rect(x, y + 3, 1.2, 16, "F");
    cor(CINZA, "text");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.text(c.rotulo.toUpperCase(), x + 3.5, y + 5.5);
    cor(TEXTO, "text");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(c.valor, x + 3.5, y + 13.5);
    if (c.extra) {
      cor(CINZA, "text");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.3);
      doc.text(doc.splitTextToSize(c.extra, lc - 5)[0], x + 3.5, y + 18.5);
    }
  });
  y += 29;

  // ── Por setor: gráfico + tabela ─────────────────────────────────────
  secao("Alertas por setor",
    d.comPendentes
      ? "Barras: resolvidos no mês (verde) e pendentes no momento da emissão (âmbar)."
      : "Barras: alertas resolvidos no mês.");
  const setoresGrafico = d.porSetor.slice(0, 12);
  if (setoresGrafico.length) {
    const maxValor = Math.max(1, ...setoresGrafico.map((s) => s.resolvidos + (s.pendentes ?? 0)));
    const rotuloL = 42;
    const barraL = LARG - rotuloL - 14;
    setoresGrafico.forEach((s) => {
      garantir(6);
      cor(TEXTO, "text");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.text(doc.splitTextToSize(s.setor, rotuloL - 2)[0], M, y + 3.2);
      const wR = (s.resolvidos / maxValor) * barraL;
      const wP = ((s.pendentes ?? 0) / maxValor) * barraL;
      cor(VERDE, "fill");
      if (wR > 0) doc.rect(M + rotuloL, y, wR, 4, "F");
      cor(AMBAR, "fill");
      if (wP > 0) doc.rect(M + rotuloL + wR, y, wP, 4, "F");
      cor(CINZA, "text");
      doc.setFontSize(7);
      doc.text(d.comPendentes ? `${s.resolvidos} / ${s.pendentes ?? 0}` : `${s.resolvidos}`, M + rotuloL + wR + wP + 1.5, y + 3.2);
      y += 5.6;
    });
    y += 3;
  }
  tabela(
    [
      { titulo: "Setor", largura: 34 },
      { titulo: "Resolvidos", largura: 13, direita: true },
      { titulo: "Críticos", largura: 11, direita: true },
      { titulo: "Atenção", largura: 11, direita: true },
      { titulo: "Inform.", largura: 11, direita: true },
      { titulo: "Vistos", largura: 10, direita: true },
      ...(d.comPendentes ? [
        { titulo: "Pendentes", largura: 12, direita: true },
        { titulo: "Pend. crít.", largura: 12, direita: true },
        { titulo: "Resolução", largura: 12, direita: true },
      ] : []),
    ],
    d.porSetor.map((s) => [
      s.setor, fmt(s.resolvidos), fmt(s.alta), fmt(s.media), fmt(s.info), fmt(s.vistos),
      ...(d.comPendentes ? [fmt(s.pendentes), fmt(s.pendentesCriticos), pct(s.taxa)] : []),
    ]),
    (i) => (d.comPendentes && (d.porSetor[i].pendentesCriticos ?? 0) > 0 ? VERMELHO : null),
  );

  // ── Por tipo ────────────────────────────────────────────────────────
  secao("Alertas por tipo");
  tabela(
    [
      { titulo: "Tipo de alerta", largura: 40 },
      { titulo: "Resolvidos", largura: 14, direita: true },
      { titulo: "Vistos", largura: 12, direita: true },
      ...(d.comPendentes ? [{ titulo: "Pendentes agora", largura: 16, direita: true }] : []),
    ],
    d.porTipo.map((x) => [x.rotulo, fmt(x.resolvidos), fmt(x.vistos), ...(d.comPendentes ? [fmt(x.pendentes)] : [])]),
  );

  // ── Resolvidos por dia ──────────────────────────────────────────────
  secao("Resolvidos por dia");
  garantir(34);
  const maxDia = Math.max(1, ...d.porDia.map((x) => x.resolvidos));
  const alturaG = 24;
  const lb = LARG / d.porDia.length;
  cor(LINHA, "draw");
  doc.setLineWidth(0.15);
  doc.line(M, y + alturaG, M + LARG, y + alturaG);
  d.porDia.forEach((x, i) => {
    const h = (x.resolvidos / maxDia) * (alturaG - 4);
    if (h > 0) { cor(VERDE, "fill"); doc.rect(M + i * lb + lb * 0.18, y + alturaG - h, lb * 0.64, h, "F"); }
    if (x.dia === 1 || x.dia % 5 === 0) {
      cor(CINZA, "text");
      doc.setFontSize(6.3);
      doc.text(String(x.dia), M + i * lb + lb / 2, y + alturaG + 3.4, { align: "center" });
    }
  });
  cor(CINZA, "text");
  doc.setFontSize(6.5);
  doc.text(`máx. ${maxDia}/dia`, M + LARG, y + 2, { align: "right" });
  y += alturaG + 9;

  // ── Equipe e condutas ───────────────────────────────────────────────
  secao("Equipe", "Quem viu e resolveu alertas no mês.");
  tabela(
    [
      { titulo: "Profissional", largura: 44 },
      { titulo: "Resolvidos", largura: 14, direita: true },
      { titulo: "Críticos", largura: 12, direita: true },
      { titulo: "Vistos", largura: 12, direita: true },
    ],
    d.equipe.map((p) => [p.nome, fmt(p.resolvidos), fmt(p.criticos), fmt(p.vistos)]),
  );

  secao("Condutas mais registradas", "Condutas informadas ao resolver os alertas (as 10 mais frequentes).");
  tabela(
    [{ titulo: "Conduta", largura: 70 }, { titulo: "Vezes", largura: 12, direita: true }],
    d.condutas.map((c) => [c.texto, fmt(c.qtd)]),
  );

  // ── Detalhe dos críticos ────────────────────────────────────────────
  secao(`Alertas críticos resolvidos (${d.criticos.length})`);
  tabela(
    [
      { titulo: "Data", largura: 12 },
      { titulo: "Setor", largura: 18 },
      { titulo: "Alerta", largura: 30 },
      { titulo: "Responsável", largura: 20 },
      { titulo: "Conduta", largura: 34 },
    ],
    d.criticos.map((c) => [c.data, c.setor, c.titulo, c.responsavel, c.conduta]),
  );

  // ── Nota metodológica ───────────────────────────────────────────────
  garantir(18);
  cor(CINZA, "text");
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  const nota = [
    "Fonte: histórico da Central de alertas do IRASControl (registros de \"visto\" e \"resolvido\" feitos no mês).",
    d.comPendentes
      ? `Pendentes: alertas em aberto${meta.pendentesDe ? ` no ${meta.pendentesDe}` : ""} no momento da emissão (${emitido}), pelas regras de prazo do hospital.`
      : "Mês encerrado: os pendentes da época não ficam guardados, por isso não aparecem.",
    `Gravidade: ${Object.values(ROTULO_GRAVIDADE).join(", ")}. O relatório não contém nomes de pacientes.`,
  ];
  nota.forEach((n) => {
    const linhas = doc.splitTextToSize(n, LARG);
    doc.text(linhas, M, y);
    y += linhas.length * 3.2;
  });

  // ── Rodapé ──────────────────────────────────────────────────────────
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    cor(LINHA, "draw");
    doc.setLineWidth(0.2);
    doc.line(M, A - 11, L - M, A - 11);
    cor(CINZA, "text");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`IRASControl · Alertas clínicos · ${nomeDoMes(d.mes)}`, M, A - 7);
    doc.text(`Página ${p} de ${paginas}`, L - M, A - 7, { align: "right" });
  }

  return doc;
}
