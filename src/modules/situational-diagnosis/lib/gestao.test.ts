import { describe, expect, it } from "vitest";
import { errosAcao, errosRisco } from "./gestao";

describe("regras do formulário de ação (espelho do banco)", () => {
  it("não iniciada pode ficar sem dono e prazo", () => {
    expect(errosAcao({ what: "Instalar dispensador", status: "not_started" })).toEqual({});
    expect(errosAcao({ what: "Cancelada", status: "cancelled" })).toEqual({});
  });
  it("em andamento exige responsável e prazo", () => {
    const e = errosAcao({ what: "Instalar", status: "in_progress" });
    expect(Object.keys(e).sort()).toEqual(["due_date", "who"]);
    expect(errosAcao({ what: "Instalar", status: "in_progress", who_name: "Manutenção", due_date: "2027-01-10" })).toEqual({});
  });
  it("validada exige resultado de eficácia; texto mínimo", () => {
    expect(errosAcao({ what: "Ok", status: "validated", who_user_id: "u", due_date: "2027-01-01" })).toHaveProperty("effectiveness_result");
    expect(errosAcao({ what: "ab" })).toHaveProperty("what");
  });
});

describe("regras do formulário de risco", () => {
  const base = { title: "Piso danificado", impact: 3, probability: 3, urgency: 3 };
  it("válido sem P0", () => expect(errosRisco(base)).toEqual({}));
  it("NPR ≥ 80 (P0) exige barreira", () => {
    expect(errosRisco({ ...base, impact: 5, probability: 4, urgency: 4 })).toHaveProperty("barreira");
    expect(errosRisco({ ...base, impact: 5, probability: 4, urgency: 4, immediate_barrier: "Interditado" })).toEqual({});
  });
  it("override imediato exige justificativa e barreira", () => {
    const e = errosRisco({ ...base, immediate_risk: true });
    expect(Object.keys(e).sort()).toEqual(["barreira", "justificativa"]);
  });
  it("I/P/U obrigatórios e residual completo ou vazio", () => {
    expect(errosRisco({ title: "Sem escala" })).toHaveProperty("npr");
    expect(errosRisco({ ...base, residual_impact: 2 })).toHaveProperty("residual");
    expect(errosRisco({ ...base, residual_impact: 2, residual_probability: 2, residual_urgency: 2 })).toEqual({});
  });
});
