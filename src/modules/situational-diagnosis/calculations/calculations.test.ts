import { describe, expect, it } from "vitest";
import { cobertura, conformidade, contar, qualidadeEvidencia, taxaNaoObservado, pct } from "./scoring";
import { npr, prioridade, reducaoRisco } from "./risk";
import { maturidade, LIMITES_PADRAO, normalizarLimites } from "./maturity";
import { dimensoes, faixaCalor, paretoAcumulado, somar } from "./metrics";

describe("pontuação", () => {
  it("C=2, PC=1, NC=0 ponderados; NA e NO fora do denominador", () => {
    const k = contar([
      { status: "C", criticality: "critica" },   // 6/6
      { status: "PC", criticality: "alta" },     // 2/4
      { status: "NC", criticality: "media" },    // 0/2
      { status: "NA", criticality: "critica" },  // fora
      { status: "NO", criticality: "critica" },  // fora (lacuna)
      { status: null, criticality: "baixa" },    // não respondido
    ]);
    expect(k.pts).toBe(8);
    expect(k.max_pts).toBe(12);
    expect(conformidade(k)).toBeCloseTo(8 / 12);
    expect(k.total).toBe(6);
    expect(k.answered).toBe(5);
    expect(cobertura(k)).toBeCloseTo(5 / 6);
  });

  it("pesos: crítico 3, alto 2, médio 1, baixo 1", () => {
    expect(contar([{ status: "C", criticality: "critica" }]).max_pts).toBe(6);
    expect(contar([{ status: "C", criticality: "alta" }]).max_pts).toBe(4);
    expect(contar([{ status: "C", criticality: "media" }]).max_pts).toBe(2);
    expect(contar([{ status: "C", criticality: "baixa" }]).max_pts).toBe(2);
    expect(contar([{ status: "C", weight: 3 }]).max_pts).toBe(6);
  });

  it("NO é lacuna: não melhora a nota e derruba a qualidade da evidência", () => {
    const sem = contar([{ status: "C", criticality: "alta", hasEvidence: true }, { status: "NC", criticality: "alta" }]);
    const com = contar([{ status: "C", criticality: "alta", hasEvidence: true }, { status: "NC", criticality: "alta" },
      { status: "NO", criticality: "critica" }]);
    expect(conformidade(com)).toBe(conformidade(sem));
    expect(qualidadeEvidencia(sem)).toBeCloseTo(1 / 2);
    expect(qualidadeEvidencia(com)).toBeCloseTo(1 / 3);
    expect(taxaNaoObservado(com)).toBeCloseTo(1 / 3);
  });

  it("sem itens avaliados a conformidade é indefinida (não zero)", () => {
    const k = contar([{ status: "NA", criticality: "alta" }, { status: "NO", criticality: "alta" }]);
    expect(conformidade(k)).toBeNull();
    expect(cobertura(contar([]))).toBeNull();
    expect(pct(null)).toBe("—");
    expect(pct(0.756, 1)).toBe("75,6%");
  });
});

describe("risco", () => {
  it("NPR = I × P × U, com validação de faixa", () => {
    expect(npr(5, 4, 4)).toBe(80);
    expect(npr(1, 1, 1)).toBe(1);
    expect(npr(5, 5, 5)).toBe(125);
    expect(npr(0, 3, 3)).toBeNull();
    expect(npr(6, 3, 3)).toBeNull();
    expect(npr(null, 3, 3)).toBeNull();
  });
  it("faixas de prioridade nos limites", () => {
    expect(prioridade(80)).toBe("P0");
    expect(prioridade(79)).toBe("P1");
    expect(prioridade(45)).toBe("P1");
    expect(prioridade(44)).toBe("P2");
    expect(prioridade(20)).toBe("P2");
    expect(prioridade(19)).toBe("P3");
    expect(prioridade(1)).toBe("P3");
    expect(prioridade(null)).toBeNull();
  });
  it("risco imediato é P0 mesmo com NPR baixo (override justificado)", () => {
    expect(prioridade(8, true)).toBe("P0");
    expect(prioridade(null, true)).toBe("P0");
  });
  it("redução do risco residual", () => {
    expect(reducaoRisco(80, 20)).toBeCloseTo(0.75);
    expect(reducaoRisco(80, null)).toBeNull();
  });
});

describe("maturidade", () => {
  const base = { p0Abertos: 0, p1Abertos: 0, eficaciaAcoes: 0.6 };
  it("cinco níveis em escada", () => {
    expect(maturidade({ ...base, conformidade: 0.3, evidencia: 0.9 }).nivel).toBe(1);
    expect(maturidade({ ...base, conformidade: 0.5, evidencia: 0.35 }).nivel).toBe(2);
    expect(maturidade({ ...base, conformidade: 0.75, evidencia: 0.65 }).nivel).toBe(3);
    expect(maturidade({ ...base, conformidade: 0.9, evidencia: 0.85 }).nivel).toBe(4);
    expect(maturidade({ ...base, conformidade: 0.92, evidencia: 0.85, conformidadeAnterior: 0.85 }).nivel).toBe(5);
  });
  it("P0 aberto limita ao nível 2 mesmo com nota alta (P0 sempre visível)", () => {
    const r = maturidade({ ...base, conformidade: 0.98, evidencia: 0.98, p0Abertos: 1 });
    expect(r.nivel).toBe(2);
    expect(r.criterios.find((c) => c.descricao === "Nenhum P0 aberto")?.atendido).toBe(false);
  });
  it("nível 4 exige ações verificadas como eficazes", () => {
    expect(maturidade({ ...base, conformidade: 0.9, evidencia: 0.9, eficaciaAcoes: null }).nivel).toBe(3);
  });
  it("sem nível pulado: falhar o 3 impede o 4", () => {
    expect(maturidade({ ...base, conformidade: 0.95, evidencia: 0.5 }).nivel).toBe(2);
  });
  it("limites configuráveis e saneados", () => {
    const lim = normalizarLimites({ basico: { conformidade: 0.2, evidencia: -1 } });
    expect(lim.basico.conformidade).toBe(0.2);
    expect(lim.basico.evidencia).toBe(LIMITES_PADRAO.basico.evidencia);
    expect(maturidade({ ...base, conformidade: 0.25, evidencia: 0.35 }, lim).nivel).toBe(2);
  });
});

describe("métricas agregadas", () => {
  const bloco = (o: Partial<ReturnType<typeof somar>>) => ({ ...somar([]), ...o });
  it("somar e dimensões separadas", () => {
    const t = somar([bloco({ total: 10, answered: 10, c: 8, nc: 2, pts: 16, max_pts: 20, with_ev: 5 }),
                     bloco({ total: 5, answered: 2, c: 1, no: 1, pts: 2, max_pts: 2, with_ev: 1, p0: 1 })]);
    expect(t.total).toBe(15);
    const d = dimensoes(t);
    expect(d.cobertura).toBeCloseTo(12 / 15);
    expect(d.conformidade).toBeCloseTo(18 / 22);
    expect(d.evidencia).toBeCloseTo(6 / 12);
    expect(d.riscoP0).toBe(1);
    expect(d.maturidade.nivel).toBe(2);
  });
  it("faixas do mapa de calor", () => {
    expect(faixaCalor(null)).toBe("sem");
    expect(faixaCalor(0.49)).toBe("critico");
    expect(faixaCalor(0.96)).toBe("otimo");
  });
  it("pareto acumulado", () => {
    const p = paretoAcumulado([{ code: "B", question: "", domain_name: "", nc: 1, pc: 0 },
                               { code: "A", question: "", domain_name: "", nc: 3, pc: 0 }]);
    expect(p[0].code).toBe("A");
    expect(p[1].acumulado).toBe(1);
    expect(p[0].acumulado).toBeCloseTo(0.75);
  });
});
