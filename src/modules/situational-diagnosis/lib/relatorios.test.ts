import { describe, expect, it } from "vitest";
import type { ActionPlan, Metrics, Risk } from "../types";
import {
  acaoVencida, contextoPadrao, decisoesNecessarias, documentoParaAbas, dominiosDoRecorte, montarRelatorio, normasDoCiclo, p1,
  plano306090, potencialidades, principaisAchados, TIPOS_RELATORIO, type FonteRelatorio,
} from "./relatorios";
import { textoPdf } from "./relatoriosPdf";

const bloco = { total: 0, answered: 0, c: 0, pc: 0, nc: 0, na: 0, no: 0, pts: 0, max_pts: 0, with_ev: 0, p0: 0, p1: 0 };
const metrics: Metrics = {
  cycle: { id: "c1", code: "DS-1", name: "Piloto", status: "in_progress", starts_on: "2026-12-01", ends_on: "2026-12-31", previous_cycle_id: null },
  sectors: [
    { ...bloco, id: "s1", code: "UTI1", name: "UTI 1", status: "validated", is_pilot: true, macrogroup: "Assistencial",
      total: 10, answered: 10, c: 7, pc: 1, nc: 1, na: 1, no: 0, pts: 15, max_pts: 20, with_ev: 6, p0: 1, p1: 0, submitted: 0, approved: 10, returned: 0 },
    { ...bloco, id: "s2", code: "LIMP", name: "Higiene e Limpeza", status: "collecting", is_pilot: true, macrogroup: "Apoio",
      total: 6, answered: 4, c: 2, pc: 0, nc: 1, na: 0, no: 1, pts: 4, max_pts: 6, with_ev: 1, p0: 0, p1: 1, submitted: 0, approved: 0, returned: 0 },
  ],
  domains: [
    { ...bloco, code: "D03", name: "Infraestrutura física", order: 3, total: 8, answered: 7, c: 5, nc: 1, na: 1, pts: 10, max_pts: 12, with_ev: 4, p0: 1 },
    { ...bloco, code: "D11", name: "Higiene e limpeza", order: 11, total: 8, answered: 7, c: 4, pc: 1, nc: 1, no: 1, pts: 9, max_pts: 14, with_ev: 3, p1: 1 },
  ],
  matrix: [
    { sector_id: "s1", domain_code: "D03", total: 5, answered: 5, nc: 1, pc: 0, pts: 6, max_pts: 8, p0: 1, p1: 0 },
    { sector_id: "s1", domain_code: "D11", total: 5, answered: 5, nc: 0, pc: 1, pts: 9, max_pts: 12, p0: 0, p1: 0 },
    { sector_id: "s2", domain_code: "D03", total: 3, answered: 2, nc: 0, pc: 0, pts: 4, max_pts: 4, p0: 0, p1: 0 },
    { sector_id: "s2", domain_code: "D11", total: 3, answered: 2, nc: 1, pc: 0, pts: 0, max_pts: 2, p0: 0, p1: 1 },
  ],
  pareto: [{ code: "HGNI-001", question: "Dispensador no leito", domain_name: "Higiene e limpeza", nc: 2, pc: 1 }],
  risks: { total: 3, open: 2, open_p0: 1, open_p1: 1, open_p2: 0, open_p3: 0, overdue: 1, without_owner: 1 },
  actions: { total: 3, not_started: 1, in_progress: 1, blocked: 0, done: 0, validated: 1, cancelled: 0, overdue: 1, effective: 1, verified: 1 },
  evidence_pending_privacy: 1, open_alerts: 2, last_activity: null, generated_at: "2026-12-03T12:00:00Z",
};
const risco = (o: Partial<Risk>): Risk => ({
  id: "r", hospital_id: "h", cycle_id: "c1", cycle_sector_id: "s1", response_id: null, title: "Risco", description: null,
  impact: 1, probability: 1, urgency: 1, npr: 1, priority: "P3", immediate_risk: false, immediate_risk_justification: null,
  immediate_barrier: null, owner_user_id: null, owner_name: null, due_date: null, status: "open", residual_impact: null,
  residual_probability: null, residual_urgency: null, residual_npr: null, created_at: "", ...o,
});
const acao = (o: Partial<ActionPlan>): ActionPlan => ({
  id: "a", hospital_id: "h", cycle_id: "c1", cycle_sector_id: "s1", risk_id: null, response_id: null, problem_cause: null, what: "Ação",
  why: null, where_text: null, who_user_id: null, who_name: "Manutenção", due_date: null, how: null, estimated_cost: null, indicator: null,
  target: null, priority: "P2", status: "in_progress", progress: 0, completion_evidence: null, effectiveness_check: null,
  effectiveness_result: null, verified_at: null, residual_risk: null, created_at: "", ...o,
});
const risks = [
  risco({ id: "r1", title: "Sem dispensador", npr: 80, priority: "P0", immediate_barrier: "Portátil", owner_name: "Enf." }),
  risco({ id: "r2", title: "Piso danificado", npr: 48, priority: "P1", cycle_sector_id: "s2" }),
  risco({ id: "r3", title: "Antigo", npr: 10, priority: "P3", status: "closed" }),
];
const actions = [
  acao({ id: "a1", what: "Vencida", due_date: "2026-11-20", estimated_cost: 1500 }),
  acao({ id: "a2", what: "Em 45 dias", due_date: "2027-01-17", status: "not_started", who_name: null }),
  acao({ id: "a3", what: "Feita", due_date: "2026-11-01", status: "validated", effectiveness_result: "effective" }),
];
const fonte: FonteRelatorio = {
  cycle: { code: "DS-1", name: "Piloto", status: "in_progress", starts_on: "2026-12-01", ends_on: "2026-12-31" },
  metrics, risks, actions, hoje: "2026-12-03", hospital: "Hospital A", usuario: "Coordenação", geradoEm: new Date(2026, 11, 3, 10, 0),
  dominioDoRisco: { r1: "D11", r2: "D03" },
};

const secao = (doc: ReturnType<typeof montarRelatorio>, titulo: string) => doc.secoes.find((s) => s.titulo.startsWith(titulo))!;

describe("relatórios: números conferem com a base", () => {
  it("todos os 9 tipos geram documento com rodapé de fonte", () => {
    expect(TIPOS_RELATORIO).toHaveLength(9);
    for (const t of TIPOS_RELATORIO) {
      const d = montarRelatorio(t.id, { ...fonte, setorId: "s1" });
      expect(d.secoes.length).toBeGreaterThan(0);
      expect(d.rodape).toContain("ciclo DS-1");
      expect(d.rodape).toContain("Coordenação");
      expect(d.rodape).toContain("sem dados de pacientes");
    }
  });

  it("executivo: conformidade = Σpts/Σmax_pts e cobertura = respondidos/itens", () => {
    const d = montarRelatorio("executivo", fonte);
    const tab = secao(d, "Conformidade por domínio").tabela!;
    const total = tab.linhas[tab.linhas.length - 1];
    expect(total[0]).toBe("Total do ciclo");
    expect(total[3]).toBe(p1(14 / 16));   // cobertura
    expect(total[4]).toBe(p1(19 / 26));   // conformidade
    expect(secao(d, "Resumo").paragrafos![1]).toContain("19 de 26 pontos");
  });

  it("executivo: P0/P1 vêm dos riscos abertos e dos itens", () => {
    const d = montarRelatorio("executivo", fonte);
    const p = secao(d, "Riscos prioritários");
    expect(p.paragrafos![0]).toBe("Riscos abertos: 1 P0 e 1 P1. Itens com P0 na coleta: 1; com P1: 1.");
    expect(p.tabela!.linhas.map((l) => l[0])).toEqual(["P0", "P1"]); // o P3 fechado fica fora
  });

  it("potencialidades ordenadas por conformidade", () => {
    expect(potencialidades(metrics).map((d) => d.code)).toEqual(["D03", "D11"]);
  });

  it("plano 30/60/90 e ações vencidas", () => {
    const pl = plano306090(actions, "2026-12-03");
    expect(pl["30"].map((a) => a.id)).toEqual(["a1"]);
    expect(pl["60"].map((a) => a.id)).toEqual(["a2"]);
    expect(acaoVencida(actions[0], "2026-12-03")).toBe(true);
    expect(acaoVencida(actions[2], "2026-12-03")).toBe(false); // validada
    const v = montarRelatorio("acoes_vencidas", fonte);
    expect(secao(v, "Ações vencidas").tabela!.linhas).toEqual([[13, "P2", "Vencida", "UTI 1", "Manutenção", "20/11/2026", "Em andamento", 0]]);
  });

  it("decisões necessárias derivadas dos dados", () => {
    const d = decisoesNecessarias(fonte);
    expect(d.some((x) => x.startsWith("1 risco(s) P0"))).toBe(true);
    expect(d.some((x) => x.startsWith("1 risco(s) aberto(s) sem responsável"))).toBe(true);
    expect(d.some((x) => x.includes("R$ 1.500,00"))).toBe(true);
    expect(d.some((x) => x.startsWith("1 setor(es) ainda sem validação"))).toBe(true);
  });

  it("recortes temáticos seguem a regra por nome de domínio", () => {
    expect([...dominiosDoRecorte(metrics, "infraestrutura")]).toEqual(["D03"]);
    expect([...dominiosDoRecorte(metrics, "higiene")]).toEqual(["D11"]);
    const h = montarRelatorio("higiene", fonte);
    // D11 em todos os setores + o setor de limpeza inteiro (D03 da LIMP)
    expect(secao(h, "Setor × domínio").tabela!.linhas).toHaveLength(3);
    expect(secao(h, "Riscos do recorte").tabela!.linhas.map((l) => l[2])).toEqual(["Sem dispensador", "Piso danificado"]);
    const i = montarRelatorio("infraestrutura", fonte);
    expect(secao(i, "Riscos do recorte").tabela!.linhas.map((l) => l[2])).toEqual(["Piso danificado"]);
  });

  it("setorial: só o setor escolhido", () => {
    const d = montarRelatorio("setorial", { ...fonte, setorId: "s2" });
    expect(d.titulo).toContain("Higiene e Limpeza");
    expect(secao(d, "Riscos do setor").tabela!.linhas.map((l) => l[2])).toEqual(["Piso danificado"]);
    expect(secao(d, "Desempenho").tabela!.linhas[0][4]).toBe(p1(4 / 6));
  });

  it("riscos P0/P1 e comparação entre ciclos", () => {
    const r = montarRelatorio("riscos_p0p1", fonte);
    expect(secao(r, "Resumo").paragrafos![0]).toBe("1 P0 e 1 P1 abertos; 0 controlado(s)/fechado(s).");
    const anterior = { ...metrics, sectors: metrics.sectors.map((s) => ({ ...s, pts: s.pts - 2 })) };
    const c = montarRelatorio("comparacao", { ...fonte, historico: [
      { code: "DS-0", name: "Anterior", status: "closed", metrics: anterior }, { code: "DS-1", name: "Piloto", status: "in_progress", metrics }] });
    const linhas = secao(c, "Dimensões por ciclo").tabela!.linhas;
    expect(linhas.map((l) => l[3])).toEqual([p1(15 / 26), p1(19 / 26)]);
    expect(secao(c, "Evolução").paragrafos![0]).toContain("+15,4 p.p.");
  });

  it("planilha: aba Resumo + uma aba por tabela", () => {
    const d = montarRelatorio("executivo", fonte);
    const abas = documentoParaAbas(d);
    expect(abas[0].nome).toBe("Resumo");
    expect(abas.length).toBe(1 + d.secoes.filter((s) => s.tabela).length);
    expect(abas[1].linhas[0][0]).toBe("Domínio");
  });
});

describe("relatório de entrega à direção", () => {
  const refs = [
    { code: "HGNI-001", reference: "RDC 63/2011" }, { code: "HGNI-001", reference: "RDC 63/2011" },
    { code: "HGNI-002", reference: "rdc 63/2011" }, { code: "HGNI-003", reference: "NR 32" }, { code: "HGNI-004", reference: null },
  ];
  const itensCiclo = [
    { code: "HGNI-001", question: "q", domain_name: "D", status: "NC", finding: null, priority: "P0" as const, reference: "RDC 63/2011", setor: "UTI 1" },
    { code: "HGNI-003", question: "q", domain_name: "D", status: "PC", finding: null, priority: "P2" as const, reference: "NR 32", setor: "UTI 1" },
    { code: "HGNI-002", question: "q", domain_name: "D", status: "NC", finding: null, priority: "P1" as const, reference: "RDC 63/2011", setor: "Higiene e Limpeza" },
  ];
  const f: FonteRelatorio = { ...fonte, referencias: refs, itensCiclo, salas: 4, equipe: ["Ana", "Bruno"],
    entrega: { destinatario: "Diretoria Geral", responsavel: "Lucas", cargo: "Coordenação da CCIH", contexto: "" } };

  it("normas do ciclo contam códigos distintos e ignoram vazio", () => {
    expect(normasDoCiclo(refs)).toEqual([{ norma: "RDC 63/2011", requisitos: 2 }, { norma: "NR 32", requisitos: 1 }]);
  });

  it("capa com dados da entrega e seis indicadores", () => {
    const d = montarRelatorio("executivo", f);
    expect(d.titulo).toBe("Diagnóstico Situacional — Relatório de entrega à direção");
    expect(d.capa!.linhas).toContainEqual(["Destinatário", "Diretoria Geral"]);
    expect(d.capa!.linhas).toContainEqual(["Responsável", "Lucas · Coordenação da CCIH"]);
    expect(d.capa!.linhas).toContainEqual(["Setores", "2 · 4 sala(s)"]);
    expect(d.capa!.indicadores.map((i) => i.rotulo)).toEqual(["Cobertura da coleta", "Conformidade", "Não conformidades", "Riscos abertos", "Setores", "Maturidade"]);
    expect(d.capa!.indicadores.find((i) => i.rotulo === "Riscos abertos")).toMatchObject({ valor: "1 P0 · 1 P1", alerta: true });
    expect(d.capa!.aviso).toContain("Não contém dados de pacientes");
    expect(montarRelatorio("tecnico", f).capa).toBeUndefined();
  });

  it("contexto padrão usa só dados do ciclo; texto editado substitui", () => {
    const t = contextoPadrao(f);
    expect(t).toContain("ciclo DS-1 (Piloto), no período de 01/12/2026 a 31/12/2026, conduzido por Lucas, Coordenação da CCIH");
    expect(t).toContain("2 setor(es) e 4 sala(s) cadastrada(s), 4 requisito(s)");
    expect(t).toContain("RDC 63/2011 (2); NR 32 (1)");
    const padrao = secao(montarRelatorio("executivo", f), "Contexto");
    expect(padrao.paragrafos).toHaveLength(5);
    const editado = secao(montarRelatorio("executivo", { ...f, entrega: { ...f.entrega!, contexto: "Primeiro.\n\nSegundo\ncontinua." } }), "Contexto");
    expect(editado.paragrafos).toEqual(["Primeiro.", "Segundo continua."]);
  });

  it("achados, NC por norma sem coluna de setor, equipe e assinaturas", () => {
    const a = principaisAchados(f);
    expect(a).toContain("Norma com mais não conformidades: RDC 63/2011 (2 NC e 0 PC).");
    expect(a.some((x) => x.startsWith("Setor com menor conformidade: Higiene e Limpeza"))).toBe(true);
    const d = montarRelatorio("executivo", f);
    expect(secao(d, "Não conformidades por norma").tabela!.colunas).toEqual(["Norma / referência", "NC", "PC", "Total"]);
    expect(secao(d, "Método").paragrafos!.some((p) => p === "Equipe avaliadora: Ana, Bruno.")).toBe(true);
    expect(secao(d, "Ciência").assinaturas).toEqual([{ nome: "Lucas", cargo: "Coordenação da CCIH" }, { nome: "", cargo: "Diretoria Geral" }]);
    expect(secao(d, "Plano de ação prioritário").tabela!.linhas.map((l) => l[1])).toEqual(["Vencida", "Em 45 dias"]);
  });

  it("planilha leva a capa, os indicadores e as assinaturas na aba Resumo", () => {
    const linhas = documentoParaAbas(montarRelatorio("executivo", f))[0].linhas.map((l) => String(l[0] ?? ""));
    expect(linhas).toContain("Destinatário: Diretoria Geral");
    expect(linhas.some((l) => l.startsWith("Riscos abertos: 1 P0 · 1 P1"))).toBe(true);
    expect(linhas.some((l) => l.startsWith("Coordenação da CCIH: Lucas"))).toBe(true);
  });

  it("PDF troca símbolos que a fonte padrão não tem", () => {
    expect(textoPdf("NPR ≥ 80; Σ pesos")).toBe("NPR >= 80; soma  pesos");
  });
});
