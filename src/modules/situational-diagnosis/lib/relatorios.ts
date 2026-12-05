/**
 * Montagem dos relatórios do Diagnóstico Situacional (funções puras).
 * Todos os números saem de diagnosis_metrics (a mesma fonte do painel) e das
 * listas de riscos/ações; nada é recalculado por outro caminho. Cada relatório
 * vira um Documento (seções com parágrafos e tabelas), que é exportado em PDF
 * e em Excel. Nenhum dado de paciente entra aqui.
 */
import type { ActionPlan, CycleSector, MetricBlock, Metrics, Risk } from "../types";
import { conformidade, cobertura, qualidadeEvidencia, taxaNaoObservado } from "../calculations/scoring";
import { dimensoes, dimensoesDoCiclo, paretoAcumulado, somar } from "../calculations/metrics";
import { LIMITES_PADRAO, type LimitesMaturidade } from "../calculations/maturity";
import { ORDEM_PRIORIDADE } from "../calculations/risk";
import { ACTION_STATUS_LABEL, CYCLE_STATUS_LABEL, PRIORITY_INFO, RISK_STATUS_LABEL, SECTOR_STATUS_LABEL, type Priority } from "../constants";
import type { Aba, Celula } from "./xlsx";

export type TipoRelatorio =
  | "executivo" | "tecnico" | "setorial" | "infraestrutura" | "assistencia" | "higiene"
  | "riscos_p0p1" | "acoes_vencidas" | "comparacao";

export const TIPOS_RELATORIO: { id: TipoRelatorio; titulo: string; descricao: string; precisaSetor?: boolean }[] = [
  { id: "executivo", titulo: "Entrega à direção (executivo)", descricao: "Capa, contexto e objetivo, resumo executivo, conformidade, NC por norma, riscos P0/P1, plano 5W2H prioritário, decisões, 30/60/90 dias e assinaturas." },
  { id: "tecnico", titulo: "Técnico completo", descricao: "Método e limitações, resultados por setor e domínio, evidências, referências, riscos e ações." },
  { id: "setorial", titulo: "Setorial", descricao: "Desempenho do setor, pontos fortes, NC e lacunas, riscos, plano e validação do gestor.", precisaSetor: true },
  { id: "infraestrutura", titulo: "Infraestrutura", descricao: "Recorte dos domínios de estrutura física, utilidades, incêndio/desastres, resíduos e suprimentos." },
  { id: "assistencia", titulo: "Assistência e segurança do paciente", descricao: "Recorte dos domínios assistenciais, de segurança do paciente e de prevenção de infecção." },
  { id: "higiene", titulo: "Higiene e limpeza", descricao: "Recorte de higiene, limpeza, resíduos e enxoval, mais os setores de higiene/limpeza." },
  { id: "riscos_p0p1", titulo: "Riscos P0/P1", descricao: "Riscos imediatos e altos, com barreira, responsável e prazo." },
  { id: "acoes_vencidas", titulo: "Ações vencidas", descricao: "Ações abertas com prazo vencido e dias de atraso." },
  { id: "comparacao", titulo: "Comparação entre ciclos", descricao: "Cobertura, conformidade, evidência, risco e maturidade dos ciclos encadeados." },
];

/**
 * Regra dos relatórios temáticos (documentada também na tela): um domínio
 * entra no recorte quando o nome (sem acento, minúsculo) casa com a expressão
 * abaixo. No de higiene, também entram todas as células dos setores cujo nome
 * contém "limp" ou "higien".
 */
export const RECORTES: Record<"infraestrutura" | "assistencia" | "higiene", { rotulo: string; dominio: RegExp; setor?: RegExp }> = {
  infraestrutura: { rotulo: "infraestrutura física, utilidades/engenharia, incêndio e desastres, resíduos e suprimentos",
    dominio: /infraestrutura|utilidades|engenharia|incendio|desastre|residuo|suprimento/ },
  assistencia: { rotulo: "segurança do paciente, processos assistenciais, prevenção de infecção, medicamentos, centro cirúrgico/CME e apoio diagnóstico",
    dominio: /seguranca do paciente|assistenc|infeccao|medicamento|farmacia|cirurgic|diagnostico e apoio/ },
  higiene: { rotulo: "higiene e limpeza, resíduos e roupas/enxoval (e setores de higiene/limpeza)",
    dominio: /higiene|limpeza|residuo|roupa|enxoval/, setor: /limp|higien/ },
};

export const normalizar = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface Tabela { colunas: string[]; linhas: Celula[][] }
/** Foto já comprimida para o PDF (data URL JPEG) com a legenda que vai embaixo dela. */
export interface FotoRelatorio { dataUrl: string; legenda: string }
/** Número em destaque (capa e resumo executivo). */
export interface Indicador { rotulo: string; valor: string; detalhe?: string; alerta?: boolean }
/** Linha de assinatura no fim do relatório (nome pode ficar em branco para assinar à mão). */
export interface Assinatura { nome: string; cargo: string }
/** Página de capa (só o relatório de entrega à direção tem). */
export interface Capa { titulo: string; subtitulo: string; linhas: [string, string][]; indicadores: Indicador[]; aviso: string }
/** Fotos só entram no PDF; na planilha a seção é pulada. */
export interface Secao {
  titulo: string; paragrafos?: string[]; tabela?: Tabela; fotos?: FotoRelatorio[];
  indicadores?: Indicador[]; assinaturas?: Assinatura[];
}
export interface Documento { tipo: TipoRelatorio; titulo: string; subtitulo: string; secoes: Secao[]; rodape: string; arquivo: string; capa?: Capa }

/**
 * Dados que a CCIH preenche na tela antes de gerar o relatório de entrega.
 * Ficam só no navegador (não vão para o banco).
 */
export interface DadosEntrega {
  destinatario: string; responsavel: string; cargo: string;
  /** texto livre de contexto; vazio = texto padrão (contextoPadrao) */
  contexto: string;
}

export interface ValidacaoSetor {
  cycle_sector_id: string; manager_id: string; decision: string; statement: string | null; strengths: string | null;
  counter_evidence: string | null; p0_acknowledged: boolean; created_at: string;
}
export interface ItemSetor {
  code: string; question: string; domain_name: string; status: string | null; finding: string | null; priority: Priority | null;
  /** referência legal do requisito (texto livre do modelo) */
  reference?: string | null;
  /** nome da sala, quando o item é de uma sala; vazio = geral do setor */
  sala?: string | null;
  /** nome do setor (relatório técnico, com itens de vários setores) */
  setor?: string | null;
}

export interface FonteRelatorio {
  cycle: { code: string; name: string; status: string; starts_on: string | null; ends_on: string | null };
  metrics: Metrics;
  risks: Risk[];
  actions: ActionPlan[];
  sectors?: Pick<CycleSector, "id" | "name">[];
  referencias?: { code: string; reference: string | null }[];
  validacoes?: ValidacaoSetor[];
  itensSetor?: ItemSetor[];
  /** itens NC/PC/NO de todos os setores (relatório técnico) */
  itensCiclo?: ItemSetor[];
  /** fotos do setor e das salas, já comprimidas (PDF setorial) */
  fotosSetor?: FotoRelatorio[];
  /** fotos das evidências dos itens NC/PC (PDF setorial) */
  fotosNC?: FotoRelatorio[];
  /** relatório de entrega: dados preenchidos na tela, equipe, nº de salas e fotos dos itens P0 */
  entrega?: DadosEntrega;
  equipe?: string[];
  salas?: number;
  fotosP0?: FotoRelatorio[];
  /** ciclos do mais antigo ao atual (inclui o atual) */
  historico?: { code: string; name: string; status: string; metrics: Metrics }[];
  /** domínio do risco (pelo item ligado), para os recortes temáticos */
  dominioDoRisco?: Record<string, string>;
  setorId?: string | null;
  hoje: string; // AAAA-MM-DD
  hospital: string;
  usuario: string;
  geradoEm: Date;
  nome?: (userId: string | null | undefined) => string;
  limites?: LimitesMaturidade;
}

// ------------------------------------------------------------------ utilitários
/** Percentual com 1 casa (número, para a planilha); null quando indefinido. */
export const p1 = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 1000) / 10);
const txtPct = (v: number | null | undefined) => (p1(v) === null ? "—" : `${String(p1(v)).replace(".", ",")}%`);
export const dataBR = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return d && m && a ? `${d}/${m}/${a}` : iso;
};
export const riscoAberto = (r: Pick<Risk, "status">) => r.status === "open" || r.status === "mitigating";
export const acaoAberta = (a: Pick<ActionPlan, "status">) => ["not_started", "in_progress", "blocked"].includes(a.status);
export const acaoVencida = (a: Pick<ActionPlan, "status" | "due_date">, hoje: string) => acaoAberta(a) && !!a.due_date && a.due_date < hoje;
export function diasEntre(de: string, ate: string) {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(ate) - t(de)) / 86_400_000);
}
export const ordenarRiscos = (lista: Risk[]) =>
  [...lista].sort((a, b) => ORDEM_PRIORIDADE[a.priority] - ORDEM_PRIORIDADE[b.priority] || b.npr - a.npr || a.title.localeCompare(b.title));

const nomeSetor = (f: FonteRelatorio, id: string | null | undefined) =>
  !id ? "Ciclo (geral)" : f.metrics.sectors.find((s) => s.id === id)?.name ?? f.sectors?.find((s) => s.id === id)?.name ?? "—";
const pessoa = (f: FonteRelatorio, id: string | null | undefined, nomeLivre?: string | null) =>
  nomeLivre || (id && f.nome ? f.nome(id) : "") || "—";

function linhaBloco(rotulo: string, b: MetricBlock, extra: Celula[] = []): Celula[] {
  return [rotulo, ...extra, b.total, b.answered, p1(cobertura(b)), p1(conformidade(b)), p1(qualidadeEvidencia(b)), b.c, b.pc, b.nc, b.na, b.no, b.p0, b.p1];
}
const COLS_BLOCO = ["Itens", "Respondidos", "Cobertura (%)", "Conformidade (%)", "Evidência (%)", "C", "PC", "NC", "NA", "NO", "P0", "P1"];

const tabelaRiscos = (f: FonteRelatorio, lista: Risk[]): Tabela => ({
  colunas: ["Prioridade", "NPR", "Risco", "Setor", "Barreira imediata", "Responsável", "Prazo", "Status", "NPR residual"],
  linhas: ordenarRiscos(lista).map((r) => [r.priority, r.npr, r.title, nomeSetor(f, r.cycle_sector_id), r.immediate_barrier ?? "",
    pessoa(f, r.owner_user_id, r.owner_name), dataBR(r.due_date), RISK_STATUS_LABEL[r.status] ?? r.status, r.residual_npr]),
});
const tabelaAcoes = (f: FonteRelatorio, lista: ActionPlan[]): Tabela => ({
  colunas: ["Prioridade", "O quê", "Por quê", "Onde", "Quem", "Quando", "Como", "Quanto (R$)", "Status", "Progresso (%)", "Eficácia"],
  linhas: lista.map((a) => [a.priority, a.what, a.why ?? "", a.where_text ?? nomeSetor(f, a.cycle_sector_id), pessoa(f, a.who_user_id, a.who_name),
    dataBR(a.due_date), a.how ?? "", a.estimated_cost, ACTION_STATUS_LABEL[a.status] ?? a.status, a.progress,
    a.effectiveness_result === "effective" ? "Eficaz" : a.effectiveness_result === "partially_effective" ? "Parcial"
      : a.effectiveness_result === "not_effective" ? "Não eficaz" : ""]),
});

// ------------------------------------------------------------------ legislação
export const SEM_REFERENCIA = "sem referência informada";
/** Referência legal do item como aparece no relatório: nunca inventada. */
export const legislacao = (r: string | null | undefined) => (r ?? "").trim() || SEM_REFERENCIA;
const ehNcOuPc = (i: Pick<ItemSetor, "status">) => i.status === "NC" || i.status === "PC";

/**
 * Não conformidades (NC e PC) agrupadas por norma e setor. Conta exatamente os
 * itens NC/PC da lista recebida, então o total bate com a lista do relatório.
 */
export function ncPorNorma(itens: ItemSetor[]): { tabela: Tabela; nc: number; pc: number } {
  const grupos = new Map<string, { norma: string; setor: string; nc: number; pc: number }>();
  let nc = 0;
  let pc = 0;
  for (const i of itens.filter(ehNcOuPc)) {
    const norma = legislacao(i.reference);
    const setor = i.setor ?? "";
    const k = `${normalizar(norma)}|${setor}`;
    const g = grupos.get(k) ?? { norma, setor, nc: 0, pc: 0 };
    if (i.status === "NC") { g.nc += 1; nc += 1; } else { g.pc += 1; pc += 1; }
    grupos.set(k, g);
  }
  const linhas = [...grupos.values()]
    .sort((a, b) => b.nc + b.pc - (a.nc + a.pc) || b.nc - a.nc || a.norma.localeCompare(b.norma, "pt-BR") || a.setor.localeCompare(b.setor, "pt-BR"));
  const comSetor = linhas.some((g) => g.setor);
  return {
    nc, pc,
    tabela: {
      colunas: comSetor ? ["Norma / referência", "Setor", "NC", "PC", "Total"] : ["Norma / referência", "NC", "PC", "Total"],
      linhas: [
        ...linhas.map((g) => (comSetor ? [g.norma, g.setor, g.nc, g.pc, g.nc + g.pc] : [g.norma, g.nc, g.pc, g.nc + g.pc])),
        ...(linhas.length ? [comSetor ? ["Total", "", nc, pc, nc + pc] : ["Total", nc, pc, nc + pc]] : []),
      ],
    },
  };
}

function secaoNcPorNorma(itens: ItemSetor[]): Secao {
  const r = ncPorNorma(itens);
  return {
    titulo: "Não conformidades por norma",
    paragrafos: [r.nc + r.pc
      ? `${r.nc} NC e ${r.pc} PC, agrupadas pela referência legal registrada em cada requisito (os mesmos itens da lista de não conformidades). Requisito sem referência aparece como "${SEM_REFERENCIA}".`
      : "Nenhuma NC ou PC registrada."],
    tabela: r.tabela,
  };
}

/** Potencialidades: domínios com maior conformidade (só os avaliados). */
export function potencialidades(m: Metrics, n = 5) {
  return m.domains.filter((d) => d.max_pts > 0)
    .map((d) => ({ ...d, conf: conformidade(d) ?? 0 }))
    .sort((a, b) => b.conf - a.conf || b.max_pts - a.max_pts || a.order - b.order)
    .slice(0, n);
}

/** Plano 30/60/90: ações abertas por janela de prazo (vencidas entram nos 30 dias). */
export function plano306090(actions: ActionPlan[], hoje: string) {
  const janelas: Record<"30" | "60" | "90" | "depois" | "sem_prazo", ActionPlan[]> = { "30": [], "60": [], "90": [], depois: [], sem_prazo: [] };
  for (const a of actions.filter(acaoAberta)) {
    if (!a.due_date) { janelas.sem_prazo.push(a); continue; }
    const d = diasEntre(hoje, a.due_date);
    janelas[d <= 30 ? "30" : d <= 60 ? "60" : d <= 90 ? "90" : "depois"].push(a);
  }
  for (const k of Object.keys(janelas) as (keyof typeof janelas)[]) janelas[k].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  return janelas;
}

/** Decisões que a direção precisa tomar, derivadas dos dados. */
export function decisoesNecessarias(f: FonteRelatorio): string[] {
  const abertos = f.risks.filter(riscoAberto);
  const d: string[] = [];
  const p0 = abertos.filter((r) => r.priority === "P0");
  if (p0.length) d.push(`${p0.length} risco(s) P0 aberto(s): confirmar barreira imediata, responsável e recursos.`);
  const semDono = abertos.filter((r) => !r.owner_user_id && !r.owner_name);
  if (semDono.length) d.push(`${semDono.length} risco(s) aberto(s) sem responsável definido.`);
  const venc = f.actions.filter((a) => acaoVencida(a, f.hoje));
  if (venc.length) d.push(`${venc.length} ação(ões) com prazo vencido: repactuar prazo ou remover impedimento.`);
  const bloq = f.actions.filter((a) => a.status === "blocked");
  if (bloq.length) d.push(`${bloq.length} ação(ões) bloqueada(s) aguardando decisão.`);
  const custo = f.actions.filter(acaoAberta).reduce((s, a) => s + (Number(a.estimated_cost) || 0), 0);
  if (custo > 0) d.push(`Aprovar orçamento estimado das ações abertas: R$ ${custo.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`);
  const pend = f.metrics.sectors.filter((s) => !["validated", "closed"].includes(s.status));
  if (pend.length) d.push(`${pend.length} setor(es) ainda sem validação do gestor.`);
  if (!d.length) d.push("Nenhuma decisão pendente identificada nos dados do ciclo.");
  return d;
}

// ------------------------------------------------------------------ relatórios
function resumo(f: FonteRelatorio): string[] {
  const dim = dimensoesDoCiclo(f.metrics, f.limites ?? LIMITES_PADRAO);
  const total = somar(f.metrics.sectors);
  const validados = f.metrics.sectors.filter((s) => ["validated", "closed"].includes(s.status)).length;
  return [
    `Cobertura da coleta: ${txtPct(dim.cobertura)} (${total.answered} de ${total.total} itens).`,
    `Conformidade ponderada: ${txtPct(dim.conformidade)} (${total.pts} de ${total.max_pts} pontos; NA e NO fora do denominador).`,
    `Qualidade da evidência: ${txtPct(dim.evidencia)}. Itens não observados (NO): ${total.no} (${txtPct(dim.naoObservado)} dos respondidos).`,
    `Prioridades: ${total.p0} P0 e ${total.p1} P1 nos itens da coleta; ${f.metrics.risks.open_p0} P0 e ${f.metrics.risks.open_p1} P1 em riscos abertos. Maturidade: nível ${dim.maturidade.nivel} — ${dim.maturidade.nome}.`,
    `Setores validados pelo gestor: ${validados} de ${f.metrics.sectors.length}.`,
  ];
}

// ------------------------------------------------------------------ entrega à direção
/** Normas citadas nos requisitos do ciclo, com quantos requisitos (códigos distintos) citam cada uma. */
export function normasDoCiclo(refs: { code: string; reference: string | null }[]) {
  const porNorma = new Map<string, { norma: string; codigos: Set<string> }>();
  for (const r of refs) {
    const norma = (r.reference ?? "").trim();
    if (!norma) continue;
    const k = normalizar(norma);
    const g = porNorma.get(k) ?? { norma, codigos: new Set<string>() };
    g.codigos.add(r.code);
    porNorma.set(k, g);
  }
  return [...porNorma.values()].map((g) => ({ norma: g.norma, requisitos: g.codigos.size }))
    .sort((a, b) => b.requisitos - a.requisitos || a.norma.localeCompare(b.norma, "pt-BR"));
}

/**
 * Texto padrão de contexto e objetivo do relatório de entrega. Só usa dados do
 * ciclo (período, setores, requisitos e as normas registradas nos requisitos);
 * a CCIH pode trocar o texto na tela antes de gerar.
 */
export function contextoPadrao(f: Pick<FonteRelatorio, "hospital" | "cycle" | "metrics" | "referencias" | "salas" | "entrega">): string {
  const total = somar(f.metrics.sectors);
  const periodo = f.cycle.starts_on ? `, no período de ${dataBR(f.cycle.starts_on)} a ${dataBR(f.cycle.ends_on)}` : "";
  const quem = [f.entrega?.responsavel, f.entrega?.cargo].map((x) => (x ?? "").trim()).filter(Boolean).join(", ");
  const normas = normasDoCiclo(f.referencias ?? []);
  const nReq = new Set((f.referencias ?? []).map((r) => r.code)).size;
  return [
    `Este relatório apresenta o resultado do Diagnóstico Situacional do ${f.hospital || "hospital"}, ciclo ${f.cycle.code} (${f.cycle.name})${periodo}${quem ? `, conduzido por ${quem}` : ""}.`,
    "Objetivo: verificar, em cada setor e em cada sala, se a estrutura física e os processos atendem às normas sanitárias aplicáveis; apontar os riscos que pedem barreira imediata; e propor um plano de ação priorizado (5W2H), com responsáveis e prazos, para decisão da direção.",
    `Escopo: ${f.metrics.sectors.length} setor(es)${f.salas ? ` e ${f.salas} sala(s) cadastrada(s)` : ""}, ${nReq || "os"} requisito(s) de verificação e ${total.total} item(ns) de coleta, com os requisitos congelados no início do ciclo.`,
    normas.length
      ? `Base normativa (referências registradas nos requisitos): ${normas.map((n) => `${n.norma} (${n.requisitos})`).join("; ")}.`
      : "Base normativa: os requisitos do ciclo ainda não têm referência legal registrada.",
    "Os números saem do próprio sistema, da mesma base do painel do diagnóstico, e o relatório não contém dados de pacientes.",
  ].join("\n\n");
}

/** Os seis números da capa e do resumo executivo. */
export function indicadoresDaEntrega(f: FonteRelatorio): Indicador[] {
  const m = f.metrics;
  const dim = dimensoesDoCiclo(m, f.limites ?? LIMITES_PADRAO);
  const total = somar(m.sectors);
  const comColeta = m.sectors.filter((s) => s.answered > 0).length;
  const validados = m.sectors.filter((s) => ["validated", "closed"].includes(s.status)).length;
  return [
    { rotulo: "Cobertura da coleta", valor: txtPct(dim.cobertura), detalhe: `${total.answered} de ${total.total} itens respondidos` },
    { rotulo: "Conformidade", valor: txtPct(dim.conformidade), detalhe: "ponderada; NA e NO fora da conta" },
    { rotulo: "Não conformidades", valor: `${total.nc} NC · ${total.pc} PC`, detalhe: `${total.no} item(ns) não observado(s)` },
    { rotulo: "Riscos abertos", valor: `${m.risks.open_p0} P0 · ${m.risks.open_p1} P1`, detalhe: `${total.p0} item(ns) P0 na coleta`, alerta: m.risks.open_p0 > 0 || total.p0 > 0 },
    { rotulo: "Setores", valor: `${comColeta} de ${m.sectors.length}`, detalhe: `com coleta · ${validados} validado(s) pelo gestor` },
    { rotulo: "Maturidade", valor: `Nível ${dim.maturidade.nivel}`, detalhe: dim.maturidade.nome },
  ];
}

/** Principais achados, derivados só dos números do ciclo. */
export function principaisAchados(f: FonteRelatorio): string[] {
  const m = f.metrics;
  const total = somar(m.sectors);
  const a: string[] = [];
  if (!total.answered) return ["A coleta ainda não tem itens respondidos."];
  const doms = m.domains.filter((d) => d.max_pts > 0).map((d) => ({ nome: d.name, conf: conformidade(d) ?? 0 }))
    .sort((x, y) => x.conf - y.conf);
  if (doms.length) a.push(`Domínio com menor conformidade: ${doms[0].nome} (${txtPct(doms[0].conf)}).`);
  if (doms.length > 1) a.push(`Domínio com maior conformidade: ${doms[doms.length - 1].nome} (${txtPct(doms[doms.length - 1].conf)}).`);
  const sets = m.sectors.filter((s) => s.max_pts > 0).map((s) => ({ nome: s.name, conf: conformidade(s) ?? 0 })).sort((x, y) => x.conf - y.conf);
  if (sets.length > 1) a.push(`Setor com menor conformidade: ${sets[0].nome} (${txtPct(sets[0].conf)}).`);
  if (f.itensCiclo?.length) {
    const r = ncPorNorma(f.itensCiclo.map((i) => ({ ...i, setor: null })));
    const top = r.tabela.linhas[0];
    if (r.nc + r.pc && top) a.push(`Norma com mais não conformidades: ${top[0]} (${top[1]} NC e ${top[2]} PC).`);
  }
  if (m.risks.open_p0 || total.p0) a.push(`P0: ${m.risks.open_p0} risco(s) aberto(s) e ${total.p0} item(ns) da coleta marcados como P0 — exigem barreira imediata.`);
  if ((cobertura(total) ?? 0) < 1) a.push(`A coleta ainda não está completa (${txtPct(cobertura(total))}); os números podem mudar até o fechamento do ciclo.`);
  return a;
}

/** Próximos passos, derivados do estado do ciclo. */
export function proximosPassos(f: FonteRelatorio): string[] {
  const m = f.metrics;
  const total = somar(m.sectors);
  const p: string[] = [];
  const faltam = total.total - total.answered;
  if (faltam > 0) p.push(`Concluir a coleta: ${faltam} item(ns) sem resposta em ${m.sectors.filter((s) => s.answered < s.total).length} setor(es).`);
  if (total.no > 0) p.push(`Voltar aos ${total.no} item(ns) não observados (NO) para fechar as lacunas.`);
  const pend = m.sectors.filter((s) => !["validated", "closed"].includes(s.status)).length;
  if (pend) p.push(`Obter a manifestação e a validação dos gestores de ${pend} setor(es).`);
  if (m.risks.open_p0) p.push(`Acompanhar os ${m.risks.open_p0} risco(s) P0 abertos até a barreira imediata estar implantada e registrada.`);
  const semPrazo = f.actions.filter((a) => acaoAberta(a) && !a.due_date).length;
  if (semPrazo) p.push(`Definir prazo para ${semPrazo} ação(ões) do plano que ainda não têm.`);
  p.push("Verificar a eficácia das ações concluídas e registrar o resultado no sistema.");
  p.push("Abrir o próximo ciclo ligado a este para medir a evolução (relatório de comparação entre ciclos).");
  return p;
}

const COLS_DIRECAO = ["Domínio", "Itens", "Respondidos", "Cobertura (%)", "Conformidade (%)", "NC", "PC", "P0", "P1"];
const linhaDirecao = (rotulo: string, b: MetricBlock): Celula[] =>
  [rotulo, b.total, b.answered, p1(cobertura(b)), p1(conformidade(b)), b.nc, b.pc, b.p0, b.p1];

/** Relatório de entrega à direção: capa (em montarRelatorio) + estas seções. */
function executivo(f: FonteRelatorio): Secao[] {
  const m = f.metrics;
  const abertos = f.risks.filter(riscoAberto);
  const pp = paretoAcumulado(m.pareto).slice(0, 10);
  const plano = plano306090(f.actions, f.hoje);
  const linhasPlano: Celula[][] = [];
  for (const [k, rot] of [["30", "Até 30 dias"], ["60", "31 a 60 dias"], ["90", "61 a 90 dias"]] as const) {
    for (const a of plano[k]) linhasPlano.push([rot, a.what, pessoa(f, a.who_user_id, a.who_name), dataBR(a.due_date), a.priority, ACTION_STATUS_LABEL[a.status] ?? a.status]);
  }
  const total = somar(m.sectors);
  const contexto = (f.entrega?.contexto.trim() || contextoPadrao(f)).split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  const limitacoes: string[] = [];
  if ((cobertura(total) ?? 0) < 1) limitacoes.push(`Cobertura incompleta (${txtPct(cobertura(total))}): itens sem resposta não entram na conformidade.`);
  if (total.no > 0) limitacoes.push(`${total.no} item(ns) não observado(s) (NO): são lacunas e não melhoram a nota.`);
  if (m.evidence_pending_privacy) limitacoes.push(`${m.evidence_pending_privacy} evidência(s) em revisão de privacidade ficam fora dos anexos.`);
  const setoresBaixos = m.sectors.filter((s) => s.max_pts > 0)
    .map((s) => ({ s, conf: conformidade(s) ?? 0 })).sort((a, b) => a.conf - b.conf || b.s.nc - a.s.nc).slice(0, 10);
  const acoesAbertas = f.actions.filter(acaoAberta);
  const prioritarias = [...acoesAbertas]
    .sort((a, b) => ORDEM_PRIORIDADE[a.priority] - ORDEM_PRIORIDADE[b.priority] || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    .slice(0, 10);
  const p0p1 = abertos.filter((r) => r.priority === "P0" || r.priority === "P1");
  const resp = (f.entrega?.responsavel ?? "").trim();
  const equipe = (f.equipe ?? []).filter(Boolean);

  return [
    { titulo: "Contexto e objetivo", paragrafos: contexto },
    { titulo: "Resumo executivo", indicadores: indicadoresDaEntrega(f), paragrafos: [...resumo(f), ...principaisAchados(f).map((x) => `• ${x}`)] },
    { titulo: "Método e equipe", paragrafos: [
      "Coleta presencial por setor e por sala, com checklist de requisitos congelado no início do ciclo e evidências fotográficas sem pessoas.",
      "Status: C (conforme, 2 pontos), PC (parcial, 1), NC (não conforme, 0); NA (não se aplica, com justificativa) e NO (não observado) ficam fora do denominador. Pesos por criticidade do requisito.",
      `Prioridade do achado: ${(["P0", "P1", "P2", "P3"] as const).map((k) => `${k} (${PRIORITY_INFO[k].descricao})`).join("; ")}. NPR = impacto × probabilidade × urgência. Um P0 continua visível mesmo com nota alta no setor.`,
      ...(equipe.length ? [`Equipe avaliadora: ${equipe.join(", ")}.`] : []),
      ...(limitacoes.length ? [`Limitações: ${limitacoes.join(" ")}`] : []),
    ] },
    { titulo: "Conformidade por domínio", tabela: { colunas: COLS_DIRECAO,
      linhas: [...m.domains.map((d) => linhaDirecao(d.name, d)), linhaDirecao("Total do ciclo", total)] } },
    { titulo: "Setores com menor conformidade", paragrafos: setoresBaixos.length ? undefined : ["Nenhum setor com itens avaliados ainda."],
      tabela: { colunas: ["Setor", "Itens", "Respondidos", "Cobertura (%)", "Conformidade (%)", "NC", "PC", "P0"],
        linhas: setoresBaixos.map(({ s }) => [s.name, s.total, s.answered, p1(cobertura(s)), p1(conformidade(s)), s.nc, s.pc, s.p0]) } },
    ...(f.itensCiclo ? [secaoNcPorNorma(f.itensCiclo.map((i) => ({ ...i, setor: null })))] : []),
    { titulo: "Pontos fortes", paragrafos: potencialidades(m).length ? undefined : ["Ainda não há domínios avaliados."],
      tabela: { colunas: ["Domínio", "Conformidade (%)", "Evidência (%)", "Itens avaliados"],
        linhas: potencialidades(m).map((d) => [d.name, p1(d.conf), p1(qualidadeEvidencia(d)), d.c + d.pc + d.nc]) } },
    { titulo: "Riscos prioritários (P0 e P1)", paragrafos: [
      `Riscos abertos: ${m.risks.open_p0} P0 e ${m.risks.open_p1} P1. Itens com P0 na coleta: ${total.p0}; com P1: ${total.p1}.`,
      ...(p0p1.length ? [] : abertos.length ? ["Sem P0/P1 abertos; abaixo, os cinco riscos abertos de maior prioridade."] : ["Nenhum risco aberto registrado."])],
      tabela: tabelaRiscos(f, p0p1.length ? p0p1 : ordenarRiscos(abertos).slice(0, 5)) },
    { titulo: "Pareto de não conformidades", paragrafos: pp.length ? ["Os requisitos com mais NC/PC no ciclo: corrigir os primeiros resolve a maior parte das falhas."] : ["Sem NC/PC registradas."],
      tabela: { colunas: ["Requisito", "Pergunta", "Domínio", "NC", "PC", "Acumulado (%)"],
        linhas: pp.map((p) => [p.code, p.question, p.domain_name, p.nc, p.pc, p1(p.acumulado)]) } },
    { titulo: "Plano de ação prioritário (5W2H)", paragrafos: [acoesAbertas.length
      ? `${acoesAbertas.length} ação(ões) aberta(s); abaixo, as ${prioritarias.length} de maior prioridade e prazo mais próximo. O plano completo está no relatório técnico.`
      : "Nenhuma ação aberta no plano."],
      tabela: { colunas: ["Prioridade", "O quê", "Por quê", "Onde", "Quem", "Quando", "Como", "Quanto (R$)", "Status"],
        linhas: prioritarias.map((a) => [a.priority, a.what, a.why ?? "", a.where_text ?? nomeSetor(f, a.cycle_sector_id), pessoa(f, a.who_user_id, a.who_name),
          dataBR(a.due_date), a.how ?? "", a.estimated_cost, ACTION_STATUS_LABEL[a.status] ?? a.status]) } },
    { titulo: "Decisões pedidas à direção", paragrafos: decisoesNecessarias(f).map((x) => `• ${x}`) },
    { titulo: "Cronograma 30/60/90 dias", paragrafos: linhasPlano.length ? [`Sem prazo definido: ${plano.sem_prazo.length}. Depois de 90 dias: ${plano.depois.length}.`]
      : ["Nenhuma ação aberta com prazo nos próximos 90 dias."],
      tabela: { colunas: ["Janela", "Ação", "Responsável", "Prazo", "Prioridade", "Status"], linhas: linhasPlano } },
    { titulo: "Próximos passos", paragrafos: proximosPassos(f).map((x) => `• ${x}`) },
    ...(f.fotosP0?.length ? [{ titulo: "Registros fotográficos dos itens P0", fotos: f.fotosP0,
      paragrafos: [`${f.fotosP0.length} foto(s) de evidência de itens P0 (só fotos liberadas na revisão de privacidade).`] }] : []),
    { titulo: "Ciência e encaminhamento", paragrafos: ["Declaramos ciência do diagnóstico e dos riscos P0/P1 apresentados, e o encaminhamento das decisões acima."],
      assinaturas: [
        { nome: resp, cargo: (f.entrega?.cargo ?? "").trim() || "Coordenação da CCIH" },
        { nome: "", cargo: (f.entrega?.destinatario ?? "").trim() || "Direção" },
      ] },
  ];
}

function tecnico(f: FonteRelatorio): Secao[] {
  const m = f.metrics;
  const total = somar(m.sectors);
  const lim: string[] = [];
  if ((cobertura(total) ?? 0) < 1) lim.push(`Cobertura incompleta (${txtPct(cobertura(total))}): itens sem resposta não entram na conformidade.`);
  if (total.no > 0) lim.push(`${total.no} item(ns) não observado(s) (NO): são lacunas e não melhoram a nota.`);
  if ((qualidadeEvidencia(total) ?? 0) < 0.6) lim.push(`Qualidade da evidência baixa (${txtPct(qualidadeEvidencia(total))}).`);
  const pend = m.sectors.filter((s) => !["validated", "closed"].includes(s.status)).length;
  if (pend) lim.push(`${pend} setor(es) sem validação factual do gestor.`);
  if (m.evidence_pending_privacy) lim.push(`${m.evidence_pending_privacy} evidência(s) em revisão de privacidade.`);
  const refs = [...new Map((f.referencias ?? []).filter((r) => r.reference).map((r) => [normalizar(r.reference), r])).values()];
  return [
    { titulo: "Método e limitações", paragrafos: [
      "Coleta por setor (e ambiente, quando aplicável) com requisitos congelados no início do ciclo.",
      "Status: C (2 pontos), PC (1), NC (0); NA (com justificativa) e NO (não observado) ficam fora do denominador.",
      "Pesos por criticidade: crítica 3, alta 2, média 1, baixa 1. Conformidade ponderada = Σ(nota × peso) / Σ(2 × peso).",
      "Risco: NPR = impacto × probabilidade × urgência. P0: risco imediato, ilegalidade grave ou NPR ≥ 80; P1: 45–79; P2: 20–44; P3: < 20.",
      "Cobertura, conformidade, evidência, risco e maturidade são dimensões separadas; não são somadas numa nota única.",
      ...(lim.length ? ["Limitações deste ciclo:", ...lim.map((l) => `• ${l}`)] : ["Sem limitações relevantes identificadas nos dados."]),
    ] },
    { titulo: "Resultados por setor", tabela: { colunas: ["Setor", "Status", ...COLS_BLOCO],
      linhas: m.sectors.map((s) => linhaBloco(s.name, s, [SECTOR_STATUS_LABEL[s.status] ?? s.status])) } },
    { titulo: "Resultados por domínio", tabela: { colunas: ["Domínio", ...COLS_BLOCO], linhas: m.domains.map((d) => linhaBloco(d.name, d)) } },
    { titulo: "Evidências", paragrafos: [`Evidências em revisão de privacidade: ${m.evidence_pending_privacy}.`],
      tabela: { colunas: ["Setor", "Itens avaliados (C/PC/NC)", "Com evidência", "NO", "Qualidade (%)"],
        linhas: m.sectors.map((s) => [s.name, s.c + s.pc + s.nc, s.with_ev, s.no, p1(qualidadeEvidencia(s))]) } },
    ...(f.itensCiclo ? [
      { titulo: "Não conformidades (NC e PC)", paragrafos: f.itensCiclo.some(ehNcOuPc) ? undefined : ["Nenhuma NC ou PC registrada."],
        tabela: { colunas: ["Setor", "Sala", "Requisito", "Domínio", "Status", "Prioridade", "Legislação", "Achado"],
          linhas: f.itensCiclo.filter(ehNcOuPc).map((i) => [i.setor ?? "", i.sala || "Geral do setor", i.code, i.domain_name, i.status,
            i.priority ?? "", legislacao(i.reference), i.finding ?? ""]) } },
      secaoNcPorNorma(f.itensCiclo),
    ] : []),
    { titulo: "Referências", paragrafos: refs.length ? undefined : ["Sem referências registradas nos requisitos."],
      tabela: { colunas: ["Requisito", "Referência"], linhas: refs.map((r) => [r.code, r.reference ?? ""]) } },
    { titulo: "Riscos", tabela: tabelaRiscos(f, f.risks) },
    { titulo: "Ações", tabela: tabelaAcoes(f, f.actions) },
    { titulo: "Anexos", paragrafos: ["As evidências ficam no armazenamento privado do módulo e são abertas por link temporário no sistema; este relatório não reproduz imagens nem dados de pacientes. As fotos de cada setor saem no relatório setorial."] },
  ];
}

function setorial(f: FonteRelatorio): Secao[] {
  const s = f.metrics.sectors.find((x) => x.id === f.setorId);
  if (!s) return [{ titulo: "Setor", paragrafos: ["Escolha um setor do ciclo."] }];
  const riscos = f.risks.filter((r) => r.cycle_sector_id === s.id);
  const dim = dimensoes(s, { p0Abertos: Math.max(s.p0, riscos.filter((r) => riscoAberto(r) && r.priority === "P0").length),
    p1Abertos: Math.max(s.p1, riscos.filter((r) => riscoAberto(r) && r.priority === "P1").length) }, f.limites ?? LIMITES_PADRAO);
  const dominios = new Map(f.metrics.domains.map((d) => [d.code, d.name]));
  const celulas = f.metrics.matrix.filter((c) => c.sector_id === s.id).map((c) => ({ ...c, nome: dominios.get(c.domain_code) ?? c.domain_code, conf: conformidade(c) }));
  const fortes = celulas.filter((c) => c.conf !== null && c.conf >= 0.85).sort((a, b) => (b.conf ?? 0) - (a.conf ?? 0)).slice(0, 5);
  const lacunas = celulas.filter((c) => c.nc + c.pc > 0).sort((a, b) => b.nc - a.nc || b.pc - a.pc);
  const itens = (f.itensSetor ?? []).filter((i) => i.status === "NC" || i.status === "PC" || i.status === "NO");
  const vals = (f.validacoes ?? []).filter((v) => v.cycle_sector_id === s.id);
  const DEC: Record<string, string> = { accepted: "Aceite factual", contested: "Contestação", pending: "Pendência" };
  return [
    { titulo: `Desempenho — ${s.name}`, paragrafos: [
      `Status: ${SECTOR_STATUS_LABEL[s.status] ?? s.status}.`,
      `Cobertura ${txtPct(dim.cobertura)} · Conformidade ${txtPct(dim.conformidade)} · Evidência ${txtPct(dim.evidencia)} · NO ${s.no}.`,
      `Risco: ${dim.riscoP0} P0 e ${dim.riscoP1} P1. Maturidade: nível ${dim.maturidade.nivel} — ${dim.maturidade.nome}.`],
      tabela: { colunas: ["Setor", ...COLS_BLOCO], linhas: [linhaBloco(s.name, s)] } },
    { titulo: "Pontos fortes", paragrafos: fortes.length ? undefined : ["Nenhum domínio com conformidade ≥ 85% ainda."],
      tabela: { colunas: ["Domínio", "Conformidade (%)", "Itens respondidos"], linhas: fortes.map((c) => [c.nome, p1(c.conf), c.answered]) } },
    { titulo: "Não conformidades e lacunas", paragrafos: [`Não observados (NO) no setor: ${s.no}.`],
      tabela: itens.length
        ? { colunas: ["Requisito", "Sala", "Domínio", "Status", "Prioridade", "Legislação", "Achado"],
            linhas: itens.map((i) => [i.code, i.sala || "Geral do setor", i.domain_name, i.status, i.priority ?? "", legislacao(i.reference), i.finding ?? ""]) }
        : { colunas: ["Domínio", "NC", "PC", "Conformidade (%)"], linhas: lacunas.map((c) => [c.nome, c.nc, c.pc, p1(c.conf)]) } },
    ...(f.itensSetor ? [secaoNcPorNorma(f.itensSetor)] : []),
    { titulo: "Riscos do setor", tabela: tabelaRiscos(f, riscos) },
    { titulo: "Plano do gestor", tabela: tabelaAcoes(f, f.actions.filter((a) => a.cycle_sector_id === s.id)) },
    { titulo: "Manifestação e validação", paragrafos: vals.length ? undefined : ["Sem manifestação do gestor registrada."],
      tabela: { colunas: ["Data e hora", "Gestor", "Decisão", "Manifestação", "Pontos fortes", "Contraprova", "Ciência de P0"],
        linhas: vals.map((v) => [new Date(v.created_at).toLocaleString("pt-BR"), pessoa(f, v.manager_id), DEC[v.decision] ?? v.decision,
          v.statement ?? "", v.strengths ?? "", v.counter_evidence ?? "", v.p0_acknowledged ? "Sim" : "Não"]) } },
    ...(f.fotosSetor?.length ? [{ titulo: "Fotos do setor e das salas", fotos: f.fotosSetor,
      paragrafos: [`${f.fotosSetor.length} foto(s): até 3 do geral do setor e até 2 por sala. Fotos em revisão de privacidade ou bloqueadas não entram.`] }] : []),
    ...(f.fotosNC?.length ? [{ titulo: "Fotos das não conformidades", fotos: f.fotosNC,
      paragrafos: [`${f.fotosNC.length} foto(s) anexadas como evidência de itens NC ou PC, até 2 por item.`] }] : []),
  ];
}

export function dominiosDoRecorte(m: Metrics, tipo: keyof typeof RECORTES) {
  return new Set(m.domains.filter((d) => RECORTES[tipo].dominio.test(normalizar(d.name))).map((d) => d.code));
}

function tematico(f: FonteRelatorio, tipo: keyof typeof RECORTES): Secao[] {
  const m = f.metrics;
  const rec = RECORTES[tipo];
  const doms = dominiosDoRecorte(m, tipo);
  const setoresExtra = new Set(rec.setor ? m.sectors.filter((s) => rec.setor!.test(normalizar(s.name))).map((s) => s.id) : []);
  const cel = m.matrix.filter((c) => doms.has(c.domain_code) || setoresExtra.has(c.sector_id));
  const nomeDom = new Map(m.domains.map((d) => [d.code, d.name]));
  const nomesRecorte = new Set([...doms].map((c) => nomeDom.get(c)));
  const total = cel.reduce((a, c) => ({ total: a.total + c.total, answered: a.answered + c.answered, pts: a.pts + c.pts, max_pts: a.max_pts + c.max_pts,
    nc: a.nc + c.nc, pc: a.pc + c.pc, p0: a.p0 + c.p0, p1: a.p1 + c.p1 }), { total: 0, answered: 0, pts: 0, max_pts: 0, nc: 0, pc: 0, p0: 0, p1: 0 });
  const riscos = f.dominioDoRisco ? f.risks.filter((r) => doms.has(f.dominioDoRisco![r.id]) || (r.cycle_sector_id && setoresExtra.has(r.cycle_sector_id))) : null;
  return [
    { titulo: "Critério do recorte", paragrafos: [
      `Entram os domínios de ${rec.rotulo}: ${[...nomesRecorte].filter(Boolean).join(", ") || "nenhum domínio do modelo casou com a regra"}.`,
      `Resumo do recorte: cobertura ${txtPct(cobertura(total))}, conformidade ${txtPct(conformidade(total))}, ${total.nc} NC, ${total.pc} PC, ${total.p0} P0 e ${total.p1} P1 na coleta.`] },
    { titulo: "Conformidade por domínio", tabela: { colunas: ["Domínio", ...COLS_BLOCO],
      linhas: m.domains.filter((d) => doms.has(d.code)).map((d) => linhaBloco(d.name, d)) } },
    { titulo: "Setor × domínio", tabela: { colunas: ["Setor", "Domínio", "Itens", "Respondidos", "Conformidade (%)", "NC", "PC", "P0", "P1"],
      linhas: cel.map((c) => [nomeSetor(f, c.sector_id), nomeDom.get(c.domain_code) ?? c.domain_code, c.total, c.answered, p1(conformidade(c)), c.nc, c.pc, c.p0, c.p1])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]))) } },
    { titulo: "Não conformidades mais frequentes", tabela: { colunas: ["Requisito", "Pergunta", "Domínio", "NC", "PC"],
      linhas: m.pareto.filter((p) => nomesRecorte.has(p.domain_name)).map((p) => [p.code, p.question, p.domain_name, p.nc, p.pc]) } },
    riscos ? { titulo: "Riscos do recorte", tabela: tabelaRiscos(f, riscos) }
      : { titulo: "Riscos do recorte", paragrafos: ["Riscos sem vínculo com item não são classificados por domínio."] },
  ];
}

function riscosP0P1(f: FonteRelatorio): Secao[] {
  const lista = f.risks.filter((r) => r.priority === "P0" || r.priority === "P1");
  const abertos = lista.filter(riscoAberto);
  return [
    { titulo: "Resumo", paragrafos: [
      `${abertos.filter((r) => r.priority === "P0").length} P0 e ${abertos.filter((r) => r.priority === "P1").length} P1 abertos; ${lista.length - abertos.length} controlado(s)/fechado(s).`,
      `Vencidos: ${abertos.filter((r) => r.due_date && r.due_date < f.hoje).length}. Sem responsável: ${abertos.filter((r) => !r.owner_user_id && !r.owner_name).length}.`] },
    { titulo: "Riscos P0/P1", tabela: tabelaRiscos(f, lista) },
    { titulo: "Itens P0/P1 na coleta por setor", tabela: { colunas: ["Setor", "Itens P0", "Itens P1"],
      linhas: f.metrics.sectors.filter((s) => s.p0 + s.p1 > 0).map((s) => [s.name, s.p0, s.p1]) } },
  ];
}

function acoesVencidas(f: FonteRelatorio): Secao[] {
  const v = f.actions.filter((a) => acaoVencida(a, f.hoje))
    .map((a) => ({ a, atraso: diasEntre(a.due_date!, f.hoje) })).sort((x, y) => y.atraso - x.atraso);
  return [
    { titulo: "Resumo", paragrafos: [`${v.length} ação(ões) aberta(s) com prazo vencido em ${dataBR(f.hoje)}.`] },
    { titulo: "Ações vencidas", tabela: { colunas: ["Dias de atraso", "Prioridade", "O quê", "Setor", "Quem", "Prazo", "Status", "Progresso (%)"],
      linhas: v.map(({ a, atraso }) => [atraso, a.priority, a.what, nomeSetor(f, a.cycle_sector_id), pessoa(f, a.who_user_id, a.who_name),
        dataBR(a.due_date), ACTION_STATUS_LABEL[a.status] ?? a.status, a.progress]) } },
  ];
}

function comparacao(f: FonteRelatorio): Secao[] {
  const h = f.historico?.length ? f.historico : [{ code: f.cycle.code, name: f.cycle.name, status: f.cycle.status, metrics: f.metrics }];
  const linhas: Celula[][] = [];
  let anterior: number | null = null;
  const confs: (number | null)[] = [];
  for (const c of h) {
    const d = dimensoesDoCiclo(c.metrics, f.limites ?? LIMITES_PADRAO, anterior);
    confs.push(d.conformidade);
    linhas.push([c.code, CYCLE_STATUS_LABEL[c.status] ?? c.status, p1(d.cobertura), p1(d.conformidade), p1(d.evidencia), p1(d.naoObservado),
      d.riscoP0, d.riscoP1, c.metrics.risks.open, c.metrics.actions.effective, d.maturidade.nivel]);
    anterior = d.conformidade;
  }
  const doms = new Map<string, { nome: string; ordem: number }>();
  for (const c of h) for (const d of c.metrics.domains) if (!doms.has(d.code)) doms.set(d.code, { nome: d.name, ordem: d.order });
  const porDominio = [...doms.entries()].sort((a, b) => a[1].ordem - b[1].ordem).map(([code, d]) =>
    [d.nome, ...h.map((c) => { const x = c.metrics.domains.find((y) => y.code === code); return x ? p1(conformidade(x)) : null; })] as Celula[]);
  const n = confs.length;
  const delta = n >= 2 && confs[n - 1] !== null && confs[n - 2] !== null ? (confs[n - 1]! - confs[n - 2]!) * 100 : null;
  return [
    { titulo: "Evolução", paragrafos: [h.length < 2 ? "Só há um ciclo na cadeia (defina o ciclo anterior ao criar o próximo)."
      : `Variação da conformidade em relação ao ciclo anterior: ${delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1).replace(".", ",")} p.p.`}`] },
    { titulo: "Dimensões por ciclo", tabela: { colunas: ["Ciclo", "Status", "Cobertura (%)", "Conformidade (%)", "Evidência (%)", "NO (%)", "P0", "P1",
      "Riscos abertos", "Ações eficazes", "Maturidade (nível)"], linhas } },
    { titulo: "Conformidade por domínio (%)", tabela: { colunas: ["Domínio", ...h.map((c) => c.code)], linhas: porDominio } },
  ];
}

export function montarRelatorio(tipo: TipoRelatorio, f: FonteRelatorio): Documento {
  const info = TIPOS_RELATORIO.find((t) => t.id === tipo)!;
  const secoes = tipo === "executivo" ? executivo(f) : tipo === "tecnico" ? tecnico(f) : tipo === "setorial" ? setorial(f)
    : tipo === "riscos_p0p1" ? riscosP0P1(f) : tipo === "acoes_vencidas" ? acoesVencidas(f) : tipo === "comparacao" ? comparacao(f)
    : tematico(f, tipo);
  const setor = tipo === "setorial" ? nomeSetor(f, f.setorId) : null;
  const periodo = f.cycle.starts_on ? ` · ${dataBR(f.cycle.starts_on)} a ${dataBR(f.cycle.ends_on)}` : "";
  const quando = f.geradoEm.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const slug = (s: string) => normalizar(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const entrega = tipo === "executivo";
  const capa: Capa | undefined = entrega ? {
    titulo: "Relatório de entrega à direção",
    subtitulo: `${f.hospital || "Hospital"} · ciclo ${f.cycle.code} (${f.cycle.name})`,
    linhas: [
      ["Período do ciclo", f.cycle.starts_on ? `${dataBR(f.cycle.starts_on)} a ${dataBR(f.cycle.ends_on)}` : "—"],
      ["Situação do ciclo", CYCLE_STATUS_LABEL[f.cycle.status] ?? f.cycle.status],
      ["Setores", `${f.metrics.sectors.length}${f.salas ? ` · ${f.salas} sala(s)` : ""}`],
      ["Destinatário", (f.entrega?.destinatario ?? "").trim() || "Direção"],
      ["Responsável", [f.entrega?.responsavel, f.entrega?.cargo].map((x) => (x ?? "").trim()).filter(Boolean).join(" · ") || f.usuario || "—"],
      ["Data da entrega", dataBR(f.hoje)],
    ],
    indicadores: indicadoresDaEntrega(f),
    aviso: "Documento institucional gerado pelo IRASControl a partir dos dados do ciclo. Não contém dados de pacientes.",
  } : undefined;
  return {
    tipo,
    titulo: entrega ? "Diagnóstico Situacional — Relatório de entrega à direção" : `Diagnóstico Situacional — ${info.titulo}${setor ? ` — ${setor}` : ""}`,
    subtitulo: `${f.hospital || "Hospital"} · ciclo ${f.cycle.code} (${f.cycle.name})${periodo}`,
    capa,
    secoes,
    rodape: `Fonte: ciclo ${f.cycle.code} · gerado em ${quando} por ${f.usuario || "usuário"} · IRASControl · sem dados de pacientes`,
    arquivo: `diagnostico-${slug(info.titulo)}${setor ? `-${slug(setor)}` : ""}-${slug(f.cycle.code)}-${f.hoje}`,
  };
}

/** Converte o documento em abas de planilha: "Resumo" com os textos e uma aba por tabela. */
export function documentoParaAbas(doc: Documento): Aba[] {
  const resumo: Celula[][] = [[doc.titulo], [doc.subtitulo], []];
  if (doc.capa) {
    for (const [k, v] of doc.capa.linhas) resumo.push([`${k}: ${v}`]);
    resumo.push([doc.capa.aviso], []);
  }
  for (const s of doc.secoes) {
    if (s.fotos?.length) continue;
    if (!s.paragrafos?.length && !s.indicadores?.length && !s.assinaturas?.length) continue;
    resumo.push([s.titulo]);
    for (const i of s.indicadores ?? []) resumo.push([`${i.rotulo}: ${i.valor}${i.detalhe ? ` (${i.detalhe})` : ""}`]);
    for (const p of s.paragrafos ?? []) resumo.push([p]);
    for (const a of s.assinaturas ?? []) resumo.push([`${a.cargo}: ${a.nome || "____________________"}  ·  assinatura: ____________________  ·  data: ___/___/______`]);
    resumo.push([]);
  }
  resumo.push([doc.rodape]);
  const abas: Aba[] = [{ nome: "Resumo", linhas: resumo, larguras: [120] }];
  for (const s of doc.secoes) if (s.tabela) abas.push({ nome: s.titulo, linhas: [s.tabela.colunas, ...s.tabela.linhas] });
  return abas;
}
