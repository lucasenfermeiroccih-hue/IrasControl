import { describe, expect, it } from "vitest";
import { nomesEmSerie } from "../api-estrutura";
import { parearFotos } from "./relatorioAntesDepois";
import { acaoDaSugestao, somarDias } from "./ia";

describe("parearFotos", () => {
  it("junta antes e depois pela ordem", () => {
    expect(parearFotos(["a1", "a2"], ["d1", "d2"])).toEqual([["a1", "d1"], ["a2", "d2"]]);
  });
  it("deixa vazio o lado com menos fotos", () => {
    expect(parearFotos(["a1", "a2", "a3"], ["d1"])).toEqual([["a1", "d1"], ["a2", null], ["a3", null]]);
    expect(parearFotos([], ["d1"])).toEqual([[null, "d1"]]);
  });
  it("sem fotos, sem pares", () => {
    expect(parearFotos([], [])).toEqual([]);
  });
});

describe("nomesEmSerie", () => {
  it("numera com dois dígitos", () => {
    expect(nomesEmSerie("Leito", 3)).toEqual(["Leito 01", "Leito 02", "Leito 03"]);
  });
  it("começa do número pedido e cresce as casas quando precisa", () => {
    expect(nomesEmSerie("Box", 2, 9)).toEqual(["Box 09", "Box 10"]);
    expect(nomesEmSerie("Leito", 2, 99)).toEqual(["Leito 099", "Leito 100"]);
  });
  it("ignora nome vazio e limita a 100", () => {
    expect(nomesEmSerie("  ", 5)).toEqual([]);
    expect(nomesEmSerie("Sala", 500)).toHaveLength(100);
  });
});


describe("sugestão 5W2H da IA → ação do plano", () => {
  const ctx = { hospital_id: "h", cycle_id: "c", cycle_sector_id: "s", setor: "UTI 1", hoje: "2026-12-04", userId: "u" };
  it("soma os dias do prazo no calendário", () => {
    expect(somarDias("2026-12-04", 30)).toBe("2027-01-03");
    expect(somarDias("2026-02-27", 2)).toBe("2026-03-01");
  });
  it("entra não iniciada, com norma no porquê, custo no como e requisitos na causa", () => {
    const a = acaoDaSugestao({ what: "Instalar dispensadores de álcool", why: "Higiene das mãos no ponto de assistência",
      where: "", who: "Manutenção", when_days: 7, how: "Comprar e instalar", how_much: "R$ 2.000", priority: "P0",
      requisitos: ["HGNI-024"], norma: "RDC 42/2010" }, ctx);
    expect(a).toMatchObject({
      status: "not_started", progress: 0, priority: "P0", due_date: "2026-12-11", where_text: "UTI 1", who_name: "Manutenção",
      why: "Higiene das mãos no ponto de assistência · Norma: RDC 42/2010", how: "Comprar e instalar · Custo estimado: R$ 2.000",
      problem_cause: "Sugerida pela análise de IA · requisitos HGNI-024", cycle_sector_id: "s", created_by: "u",
    });
  });
});
