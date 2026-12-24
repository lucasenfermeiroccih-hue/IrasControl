/**
 * Denominador global das intensivas (folha mensal da CCIH): uma coluna por
 * unidade (UTI 1, UTI 2, UTI 3, UPO) e o total, já preenchidos com os dados do
 * sistema para o mês escolhido.
 *
 * - Saídas, paciente-dia, óbitos, paciente exposto, dispositivo-dia e tempo
 *   médio de permanência: núcleo do CTI (ctiIndicators.ts), o mesmo do
 *   Dashboard de Indicadores Operacionais.
 * - Antibióticos: prescrições iniciadas no mês (patient-indicators.ts).
 * - Infecções (IH), topografia e IH por dispositivo: casos da Investigação de
 *   Casos (infection_cases) detectados no mês, de pacientes da unidade.
 *
 * Nenhum nome de paciente entra na folha: só contagens.
 */
import { computeCtiIndicators, isInSelectedMonths, parseFlexibleDate, type CtiPatientRow } from "./ctiIndicators";
import {
  computeTreatmentIndicators, type IndicatorDevice, type IndicatorLabResult, type IndicatorPrescription,
} from "./patient-indicators";

export const COLUNAS_PADRAO = ["UTI 1", "UTI 2", "UTI 3", "UPO"] as const;

/** Caso da Investigação de Casos, só com os campos usados aqui. */
export interface CasoInfeccao {
  id: string;
  patient_id: string | null;
  infection_type: string | null;
  infection_site: string | null;
  classificacao: string | null;
  status: string;
  device_type: string | null;
  device_related: boolean | null;
  detection_date: string | null;
  /** investigation_data.classif (tipoEvento, topografia, categoria) */
  classif?: { topografia?: string | null; categoria?: string | null; tipoEvento?: string | null } | null;
}

export type ChaveLinha =
  | "saidas" | "pacienteDia" | "ih" | "pacienteExposto" | "pacientesComIh" | "obitosComIh" | "obitosTotal"
  | "ihVm" | "ihCvc" | "ihSvd"
  | "vmDia" | "cvcDia" | "svdDia"
  | "infTu" | "infSc" | "infTr" | "infPele" | "infCs" | "infTgi" | "infOutros"
  | "antibioticos" | "infImportadas" | "tempoMedio";

/** Linhas da folha, na ordem e com os rótulos do formulário em papel. */
export type Linha =
  | { tipo: "valor"; chave: ChaveLinha; rotulo: string; destaque?: boolean }
  | { tipo: "titulo"; rotulo: string }
  | { tipo: "vazia" };

export const LINHAS: Linha[] = [
  { tipo: "valor", chave: "saidas", rotulo: "SAÍDAS =" },
  { tipo: "valor", chave: "pacienteDia", rotulo: "N.º PCT. DIA =" },
  { tipo: "valor", chave: "ih", rotulo: "N.º IH =" },
  { tipo: "valor", chave: "pacienteExposto", rotulo: "PACT. EXPOSTO =" },
  { tipo: "valor", chave: "pacientesComIh", rotulo: "N.º PCT C/IH =" },
  { tipo: "valor", chave: "obitosComIh", rotulo: "N.º OB. C/IH =" },
  { tipo: "valor", chave: "obitosTotal", rotulo: "N.º TOTAL DE ÓBITO =", destaque: true },
  { tipo: "vazia" },
  { tipo: "valor", chave: "ihVm", rotulo: "Nº IH P/ VM =" },
  { tipo: "valor", chave: "ihCvc", rotulo: "Nº IH P/ CVC =" },
  { tipo: "valor", chave: "ihSvd", rotulo: "Nº IH P/ SVD =" },
  { tipo: "vazia" },
  { tipo: "titulo", rotulo: "PROCEDIMENTO DIA" },
  { tipo: "valor", chave: "vmDia", rotulo: "VM =" },
  { tipo: "valor", chave: "cvcDia", rotulo: "CVC =" },
  { tipo: "valor", chave: "svdDia", rotulo: "SVD =" },
  { tipo: "vazia" },
  { tipo: "titulo", rotulo: "TOPOGRAFIA" },
  { tipo: "valor", chave: "infTu", rotulo: "N.º INF TU =" },
  { tipo: "valor", chave: "infSc", rotulo: "N.º INF SC =" },
  { tipo: "valor", chave: "infTr", rotulo: "N.º INF TR =" },
  { tipo: "valor", chave: "infPele", rotulo: "N.º INF PELE =" },
  { tipo: "valor", chave: "infCs", rotulo: "N.º INF CS =" },
  { tipo: "valor", chave: "infTgi", rotulo: "N.º INF TGI =" },
  { tipo: "valor", chave: "infOutros", rotulo: "OUTROS =" },
  { tipo: "vazia" },
  { tipo: "valor", chave: "antibioticos", rotulo: "ANTIBIÓTICOS =" },
  { tipo: "valor", chave: "infImportadas", rotulo: "N.º INF. IMPORT. =" },
  { tipo: "valor", chave: "tempoMedio", rotulo: "TEMPO MÉDIO PERM. =", destaque: true },
];

/** De onde vem cada linha (legenda da tela e da folha). */
export const ORIGEM: Record<ChaveLinha, string> = {
  saidas: "Altas + óbitos + transferências do mês",
  pacienteDia: "Censo diário no CTI (conta a entrada, não conta a saída)",
  ih: "Casos de IRAS confirmados detectados no mês",
  pacienteExposto: "Pacientes no 1º dia do mês + admissões do mês",
  pacientesComIh: "Pacientes distintos com IRAS no mês",
  obitosComIh: "Óbitos do mês de pacientes com IRAS na internação",
  obitosTotal: "Óbitos do mês",
  ihVm: "IRAS associada a VM (PAV)", ihCvc: "IRAS associada a CVC (IPCS)", ihSvd: "IRAS associada a SVD (ITU)",
  vmDia: "VM-dia", cvcDia: "CVC-dia", svdDia: "SVD-dia",
  infTu: "Trato urinário", infSc: "Sítio cirúrgico", infTr: "Trato respiratório", infPele: "Pele e partes moles",
  infCs: "Corrente sanguínea", infTgi: "Trato gastrointestinal", infOutros: "Outras topografias",
  antibioticos: "Antimicrobianos iniciados no mês",
  infImportadas: "Casos classificados como comunitários ou importados",
  tempoMedio: "Paciente-dia ÷ saídas",
};

export type ValoresColuna = Record<ChaveLinha, number | null>;

const sem = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Setor que mais se parece com a coluna (UTI 1 ↔ "UTI 1 Adulto", "UTI-01"; UPO ↔ "Unidade Pós-Operatória"). */
export function sugerirSetor(coluna: string, setores: string[]): string | null {
  const c = sem(coluna);
  const num = /uti\s*0?(\d)/.exec(c)?.[1];
  const casa = (s: string) => {
    const x = sem(s);
    if (num) return new RegExp(`\\buti\\s*[-_]?\\s*0?${num}(\\D|$)`).test(x);
    if (c === "upo") return /\bupo\b|pos.?operat/.test(x);
    return x.includes(c);
  };
  return setores.find((s) => sem(s) === c) ?? setores.find(casa) ?? null;
}

// ------------------------------------------------------------- casos de IRAS
const NAO_INFECCAO = /coloniza|contamina|surto|obito relacionado/;

/** Caso conta como IH: confirmado/encerrado, não descartado, e não é colonização, contaminação, surto ou marcador de óbito. */
export function contaComoIh(c: CasoInfeccao) {
  if (!["confirmed", "closed"].includes(c.status)) return false;
  if (NAO_INFECCAO.test(sem(c.infection_type)) || NAO_INFECCAO.test(sem(c.classificacao))) return false;
  return !ehImportada(c);
}
/** Comunitária/importada: entra em "INF. IMPORT.", não em IH. */
export const ehImportada = (c: CasoInfeccao) => /comunit|import/.test(sem(c.classif?.categoria));
/** Ainda em triagem ou investigação: fica fora da folha e aparece como pendência. */
export const emInvestigacao = (c: CasoInfeccao) => ["open", "investigating"].includes(c.status);

export function dispositivoDoCaso(c: CasoInfeccao): "vm" | "cvc" | "svd" | null {
  const t = sem(c.infection_type);
  if (t.startsWith("pav") || c.device_type === "vm") return "vm";
  if (t.startsWith("ipcs") || c.device_type === "cvc") return "cvc";
  if (t.startsWith("itu") || c.device_type === "svu") return "svd";
  return null;
}

export function topografiaDoCaso(c: CasoInfeccao): "infTu" | "infSc" | "infTr" | "infPele" | "infCs" | "infTgi" | "infOutros" {
  const t = sem(c.infection_type);
  if (t.startsWith("itu")) return "infTu";
  if (t.startsWith("isc")) return "infSc";
  if (t.startsWith("pav")) return "infTr";
  if (t.startsWith("ipcs")) return "infCs";
  const x = sem([c.classif?.topografia, c.infection_site, c.classificacao].filter(Boolean).join(" "));
  if (/urin|\bitu\b/.test(x)) return "infTu";
  if (/sitio cir|\bisc\b|ferida operat/.test(x)) return "infSc";
  if (/pneum|respir|\bpav\b|traqueo/.test(x)) return "infTr";
  if (/corrente|ipcs|bacteremia|sangu/.test(x)) return "infCs";
  if (/pele|partes moles|cutane/.test(x)) return "infPele";
  if (/gastro|intestin|\btgi\b|clostr|enterocol/.test(x)) return "infTgi";
  return "infOutros";
}

// ------------------------------------------------------------------ cálculo
export interface FonteDenominador {
  patients: CtiPatientRow[];
  devices: IndicatorDevice[];
  prescriptions: IndicatorPrescription[];
  labResults: IndicatorLabResult[];
  casos: CasoInfeccao[];
  mes: number; // 0–11
  ano: number;
  today?: Date;
}

const vazio = (): ValoresColuna => Object.fromEntries(
  LINHAS.flatMap((l) => (l.tipo === "valor" ? [[l.chave, 0]] : [])),
) as ValoresColuna;

/** Valores de uma unidade (um ou mais setores do cadastro de pacientes). */
export function valoresDaUnidade(f: FonteDenominador, setores: string[]): ValoresColuna & { pendentes: number; semEntrada: number } {
  const v = vazio();
  if (setores.length === 0) return { ...v, tempoMedio: null, pendentes: 0, semEntrada: 0 };
  const doSetor = f.patients.filter((p) => p.sector && setores.includes(p.sector));
  const cti = computeCtiIndicators(doSetor, { months: [f.mes], years: [f.ano], sectors: setores, today: f.today ?? new Date() });
  const t = cti.totals;
  v.saidas = t.discharges + t.deaths + t.transfers;
  v.pacienteDia = t.ctiPatientDays;
  v.pacienteExposto = t.presentInMonth;
  v.obitosTotal = t.deaths;
  v.vmDia = t.deviceDays.vm;
  v.cvcDia = t.deviceDays.cvc;
  v.svdDia = t.deviceDays.svu;
  v.tempoMedio = v.saidas ? Math.round((v.pacienteDia! / v.saidas) * 10) / 10 : null;
  v.antibioticos = computeTreatmentIndicators({
    patients: doSetor, devices: f.devices, prescriptions: f.prescriptions, labResults: f.labResults, months: [f.mes], years: [f.ano],
  }).abCount;

  // casos de pacientes da unidade, detectados no mês
  const ids = new Set(doSetor.map((p) => p.id));
  const daUnidade = f.casos.filter((c) => c.patient_id && ids.has(c.patient_id));
  const noMes = daUnidade.filter((c) => isInSelectedMonths(parseFlexibleDate(c.detection_date), [f.mes], [f.ano]));
  const ih = noMes.filter(contaComoIh);
  v.ih = ih.length;
  v.pacientesComIh = new Set(ih.map((c) => c.patient_id)).size;
  v.infImportadas = noMes.filter((c) => ["confirmed", "closed"].includes(c.status) && ehImportada(c)).length;
  for (const c of ih) {
    v[topografiaDoCaso(c)]! += 1;
    const d = dispositivoDoCaso(c);
    if (d === "vm") v.ihVm! += 1;
    if (d === "cvc") v.ihCvc! += 1;
    if (d === "svd") v.ihSvd! += 1;
  }
  // óbitos do mês de pacientes com IRAS (ou marcador de óbito por IRAS) na internação
  const comIrasNaInternacao = new Set(daUnidade
    .filter((c) => ["confirmed", "closed"].includes(c.status) && (contaComoIh(c) || /obito relacionado/.test(sem(c.infection_type))))
    .map((c) => c.patient_id));
  v.obitosComIh = cti.perPatient.filter((b) => b.isDeath && comIrasNaInternacao.has(b.id)).length;
  // sem "Data Int. CTI" o paciente conta a partir da Data de Admissão (regra do núcleo do CTI) e é sinalizado para conferência
  const semEntrada = new Set(cti.dataQuality.filter((q) => q.code === "MISSING_ICU_ADMISSION" && q.inPeriod).map((q) => q.patientId)).size;
  return { ...v, pendentes: noMes.filter(emInvestigacao).length, semEntrada };
}

/** Total da folha: soma das unidades; o tempo médio é recalculado (paciente-dia ÷ saídas), nunca somado. */
export function totalDasUnidades(colunas: ValoresColuna[]): ValoresColuna {
  const t = vazio();
  for (const l of LINHAS) {
    if (l.tipo !== "valor" || l.chave === "tempoMedio") continue;
    t[l.chave] = colunas.reduce((s, c) => s + (c[l.chave] ?? 0), 0);
  }
  t.tempoMedio = t.saidas ? Math.round(((t.pacienteDia ?? 0) / t.saidas) * 10) / 10 : null;
  return t;
}

export const fmtValor = (k: ChaveLinha, v: number | null | undefined) =>
  v === null || v === undefined ? "—" : k === "tempoMedio" ? v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : String(v);

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));

export interface DadosFolha {
  unidade: string; mesAno: string; colunas: string[]; valores: ValoresColuna[]; total: ValoresColuna;
  geradoEm: string; responsavel?: string;
  /** logos em data URL (Configurações → logos): hospital à esquerda, SCIH à direita */
  logos?: { hospital?: string | null; scih?: string[] };
}

const CSS_FOLHA = `
.dg-folha { font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; width: 182mm; }
.dg-folha * { box-sizing: border-box; }
.dg-folha .topo { display: flex; align-items: center; justify-content: space-between; gap: 6mm; min-height: 16mm; margin-bottom: 4mm; }
.dg-folha .topo .lado { flex: 0 0 46mm; display: flex; align-items: center; gap: 2mm; }
.dg-folha .topo .lado.dir { justify-content: flex-end; }
.dg-folha .topo img { max-height: 16mm; max-width: 44mm; object-fit: contain; }
.dg-folha .topo .lado.dir img { max-width: 22mm; }
.dg-folha h1 { flex: 1; font-size: 13pt; text-align: center; text-decoration: underline; margin: 0; letter-spacing: .3px; }
.dg-folha .cab { display: flex; justify-content: space-between; gap: 10mm; font-size: 10.5pt; margin: 0 4mm 4mm; }
.dg-folha .cab .linha { display: flex; align-items: flex-end; flex: 1; }
.dg-folha .cab b { font-weight: normal; margin-right: 2mm; }
.dg-folha .cab span { flex: 1; border-bottom: 1px solid #000; padding: 0 2mm 1px; font-weight: bold; }
.dg-folha table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
.dg-folha th, .dg-folha td { border: 1px solid #000; padding: 2.2px 5px; height: 6.1mm; }
.dg-folha th { font-family: "Times New Roman", serif; font-size: 9.5pt; text-align: center; }
.dg-folha th:first-child { width: 33%; }
.dg-folha td.n { text-align: center; font-variant-numeric: tabular-nums; }
.dg-folha td.tot { font-weight: bold; background: #f2f2f2; }
.dg-folha tr.titulo td:first-child, .dg-folha tr.destaque td:first-child { font-weight: bold; }
.dg-folha tr.vazia td { height: 5.2mm; }
.dg-folha .ass { margin-top: 14mm; display: flex; gap: 14mm; font-size: 9pt; }
.dg-folha .ass div { flex: 1; border-top: 1px solid #000; padding-top: 1mm; text-align: center; }
.dg-folha .rodape { margin-top: 5mm; font-size: 8pt; color: #333; display: flex; justify-content: space-between; gap: 6mm; }
`;

/** Só imagens em data URL entram na folha (as logos são baixadas e convertidas antes). */
const imagem = (src: string | null | undefined, alt: string) =>
  src && /^data:image\/[a-z+.-]+;base64,/i.test(src) ? `<img src="${src}" alt="${esc(alt)}">` : "";

/** Corpo da folha (CSS com escopo .dg-folha + HTML): usado na impressão e no relatório PDF. */
export function corpoDaFolha(p: DadosFolha): { css: string; html: string } {
  const cab = p.colunas.map((c) => `<th>${esc(c)}</th>`).join("");
  const corpo = LINHAS.map((l) => {
    if (l.tipo === "vazia") return `<tr class="vazia"><td></td>${p.colunas.map(() => "<td></td>").join("")}<td></td></tr>`;
    if (l.tipo === "titulo") return `<tr class="titulo"><td>${esc(l.rotulo)}</td>${p.colunas.map(() => "<td></td>").join("")}<td></td></tr>`;
    const cel = p.valores.map((v) => `<td class="n">${fmtValor(l.chave, v[l.chave])}</td>`).join("");
    return `<tr${l.destaque ? ' class="destaque"' : ""}><td>${esc(l.rotulo)}</td>${cel}<td class="n tot">${fmtValor(l.chave, p.total[l.chave])}</td></tr>`;
  }).join("");
  const scih = (p.logos?.scih ?? []).slice(0, 3).map((s, i) => imagem(s, `Logo SCIH ${i + 1}`)).join("");
  const html = `<div class="dg-folha">
<div class="topo"><div class="lado">${imagem(p.logos?.hospital, "Logo do hospital")}</div><h1>DENOMINADOR GLOBAL</h1><div class="lado dir">${scih}</div></div>
<div class="cab"><div class="linha"><b>UNIDADE:</b><span>${esc(p.unidade)}</span></div><div class="linha"><b>MÊS/ANO:</b><span>${esc(p.mesAno)}</span></div></div>
<table><thead><tr><th></th>${cab}<th>TOTAL</th></tr></thead><tbody>${corpo}</tbody></table>
<div class="ass"><div>${esc(p.responsavel || "Responsável pelo preenchimento")}</div><div>Coordenação da CCIH</div></div>
<div class="rodape"><span>Preenchido pelo IRASControl a partir do monitoramento de pacientes e da investigação de casos. Sem dados de pacientes.</span><span>${esc(p.geradoEm)}</span></div>
</div>`;
  return { css: CSS_FOLHA, html };
}

/** Folha A4 retrato pronta para imprimir, no formato do formulário em papel. */
export function htmlDaFolha(p: DadosFolha) {
  const { css, html } = corpoDaFolha(p);
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Denominador global ${esc(p.mesAno)}</title>
<style>
@page { size: A4 portrait; margin: 14mm 14mm 12mm; }
body { margin: 0; background: #fff; }
@media screen { body { padding: 10mm 0; } .dg-folha { margin: 0 auto; } }
${css}
</style></head><body>
${html}
<script>window.onload=()=>{setTimeout(()=>window.print(),300)}</script>
</body></html>`;
}

/** Desenha a folha numa página A4 do jsPDF (vetorial, para o relatório PDF), no mesmo layout da impressão. */
export function desenharFolhaPdf(pdf: import("jspdf").jsPDF, p: DadosFolha, x0 = 14, y0 = 14, largura = 182) {
  const preto = () => { pdf.setTextColor(0, 0, 0); pdf.setDrawColor(0, 0, 0); };
  preto();
  // logos: hospital à esquerda, SCIH à direita
  const logo = (src: string | null | undefined, x: number, y: number, hMax: number, wMax: number, alinhar: "esq" | "dir") => {
    if (!src || !/^data:image\//.test(src)) return 0;
    try {
      const pr = pdf.getImageProperties(src);
      const esc = Math.min(hMax / pr.height, wMax / pr.width);
      const w = pr.width * esc;
      const h = pr.height * esc;
      pdf.addImage(src, pr.fileType || "PNG", alinhar === "esq" ? x : x - w, y + (hMax - h) / 2, w, h, undefined, "FAST");
      return w;
    } catch { return 0; }
  };
  logo(p.logos?.hospital, x0, y0, 16, 44, "esq");
  let xd = x0 + largura;
  for (const s of [...(p.logos?.scih ?? [])].slice(0, 3).reverse()) xd -= logo(s, xd, y0, 15, 22, "dir") + 2;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  const titulo = "DENOMINADOR GLOBAL";
  const tw = pdf.getTextWidth(titulo);
  const cx = x0 + largura / 2;
  pdf.text(titulo, cx, y0 + 9.5, { align: "center" });
  pdf.setLineWidth(0.3);
  pdf.line(cx - tw / 2, y0 + 10.5, cx + tw / 2, y0 + 10.5);

  // unidade e mês/ano
  let y = y0 + 25;
  const campo = (rotulo: string, valor: string, x: number, w: number) => {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(10);
    pdf.text(rotulo, x, y);
    const xr = x + pdf.getTextWidth(rotulo) + 2;
    pdf.setFont("helvetica", "bold");
    pdf.text((pdf.splitTextToSize(valor, w - (xr - x) - 1) as string[])[0] ?? "", xr + 1, y - 0.4);
    pdf.setLineWidth(0.2);
    pdf.line(xr, y + 0.8, x + w, y + 0.8);
  };
  campo("UNIDADE:", p.unidade, x0 + 4, largura / 2 - 10);
  campo("MÊS/ANO:", p.mesAno, x0 + largura / 2 + 4, largura / 2 - 8);

  // tabela
  y += 6;
  const c0 = largura * 0.33;
  const cw = (largura - c0) / (p.colunas.length + 1);
  const xs = [x0, ...Array.from({ length: p.colunas.length + 1 }, (_, i) => x0 + c0 + i * cw)];
  const celula = (txt: string, i: number, yy: number, h: number, opts: { bold?: boolean; centro?: boolean; fundo?: boolean } = {}) => {
    const x = xs[i];
    const w = i === 0 ? c0 : cw;
    if (opts.fundo) { pdf.setFillColor(242, 242, 242); pdf.rect(x, yy, w, h, "F"); }
    pdf.setLineWidth(0.2); pdf.rect(x, yy, w, h);
    if (!txt) return;
    pdf.setFont("helvetica", opts.bold ? "bold" : "normal");
    pdf.text(txt, opts.centro ? x + w / 2 : x + 1.5, yy + h / 2 + 1.2, { align: opts.centro ? "center" : "left" });
  };
  pdf.setFontSize(9);
  const hCab = 6.4;
  celula("", 0, y, hCab);
  p.colunas.forEach((c, i) => celula(c, i + 1, y, hCab, { bold: true, centro: true }));
  celula("TOTAL", p.colunas.length + 1, y, hCab, { bold: true, centro: true });
  y += hCab;
  for (const l of LINHAS) {
    const h = l.tipo === "vazia" ? 4.6 : 5.9;
    pdf.setFontSize(8.8);
    if (l.tipo === "valor") {
      celula(l.rotulo, 0, y, h, { bold: l.destaque });
      p.valores.forEach((v, i) => celula(fmtValor(l.chave, v[l.chave]), i + 1, y, h, { centro: true }));
      celula(fmtValor(l.chave, p.total[l.chave]), p.colunas.length + 1, y, h, { centro: true, bold: true, fundo: true });
    } else {
      celula(l.tipo === "titulo" ? l.rotulo : "", 0, y, h, { bold: true });
      for (let i = 1; i <= p.colunas.length + 1; i++) celula("", i, y, h);
    }
    y += h;
  }

  // assinaturas e rodapé
  y += 16;
  const wa = (largura - 14) / 2;
  pdf.setLineWidth(0.3);
  pdf.line(x0, y, x0 + wa, y);
  pdf.line(x0 + wa + 14, y, x0 + largura, y);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9);
  pdf.text(p.responsavel || "Responsável pelo preenchimento", x0 + wa / 2, y + 4.5, { align: "center" });
  pdf.text("Coordenação da CCIH", x0 + wa + 14 + wa / 2, y + 4.5, { align: "center" });
  y += 11;
  pdf.setFontSize(7.5); pdf.setTextColor(60, 60, 60);
  pdf.text(pdf.splitTextToSize("Preenchido pelo IRASControl a partir do monitoramento de pacientes e da investigação de casos. Sem dados de pacientes.", largura * 0.66) as string[], x0, y);
  pdf.text(p.geradoEm, x0 + largura, y, { align: "right" });
  preto();
}
