import { describe, expect, it } from "vitest";
import { estimarItens, regraAplica } from "./regras";

describe("aplicabilidade (espelho do servidor)", () => {
  const uti = { code: "UTI1", macrogroup: "Assistencial" };
  it("códigos de setor", () => {
    expect(regraAplica({ sector_codes: ["UTI1"] }, uti, null, [], "alta")).toBe(true);
    expect(regraAplica({ sector_codes: ["EMERG"] }, uti, null, [], "alta")).toBe(false);
  });
  it("all sem condições vale para todos; regra vazia não vale", () => {
    expect(regraAplica({ all: true }, uti, null, [], "alta")).toBe(true);
    expect(regraAplica({}, uti, null, [], "alta")).toBe(false);
  });
  it("requisito sem tipo de ambiente não vale por ambiente", () => {
    expect(regraAplica({ all: true }, uti, "leito", [], "alta")).toBe(false);
    expect(regraAplica({ environment_types: ["leito"] }, uti, "leito", [], "alta")).toBe(true);
    expect(regraAplica({ environment_types: ["leito"] }, uti, null, [], "alta")).toBe(false);
  });
  it("estimativa soma setor e ambientes", () => {
    const grupos = new Map([["G", { sector_codes: ["UTI1"] }]]);
    const reqs = [
      { applicability_code: "G", criticality: "alta", is_active: true },
      { applicability_code: null, rule: { environment_types: ["leito"] }, criticality: "alta", is_active: true },
      { applicability_code: "G", criticality: "alta", is_active: false },
    ];
    expect(estimarItens(reqs, grupos, uti, ["leito", "leito", "expurgo"], [])).toBe(3);
  });
});
