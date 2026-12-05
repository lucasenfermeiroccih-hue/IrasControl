import { describe, expect, it } from "vitest";
import { SEM_REFERENCIA, legislacao, ncPorNorma, type ItemSetor } from "./relatorios";
import { LIMITE_FOTOS, escolherFotosNC, escolherFotosSetor } from "./fotosRelatorio";
import type { DiagnosisPhoto, Evidence } from "../types";

const item = (code: string, status: string | null, reference: string | null, setor: string | null = null): ItemSetor =>
  ({ code, question: "", domain_name: "", status, finding: null, priority: null, reference, setor });

describe("legislação por item", () => {
  it("vazia vira 'sem referência informada', nunca uma norma inventada", () => {
    expect(legislacao(null)).toBe(SEM_REFERENCIA);
    expect(legislacao("   ")).toBe(SEM_REFERENCIA);
    expect(legislacao(" RDC 50/2002 ")).toBe("RDC 50/2002");
  });

  it("NC por norma conta só NC e PC e o total bate com a lista", () => {
    const itens = [item("A", "NC", "RDC 63/2011"), item("B", "PC", "RDC 63/2011"), item("C", "NC", "NR 32"),
      item("D", "C", "NR 32"), item("E", "NO", "RDC 63/2011"), item("F", "NC", null)];
    const r = ncPorNorma(itens);
    expect(r.nc).toBe(3);
    expect(r.pc).toBe(1);
    expect(r.nc + r.pc).toBe(itens.filter((i) => i.status === "NC" || i.status === "PC").length);
    expect(r.tabela.colunas).toEqual(["Norma / referência", "NC", "PC", "Total"]);
    expect(r.tabela.linhas[0]).toEqual(["RDC 63/2011", 1, 1, 2]);
    expect(r.tabela.linhas).toContainEqual([SEM_REFERENCIA, 1, 0, 1]);
    expect(r.tabela.linhas.at(-1)).toEqual(["Total", 3, 1, 4]);
  });

  it("no relatório técnico separa por setor", () => {
    const r = ncPorNorma([item("A", "NC", "NR 32", "UTI 1"), item("B", "NC", "NR 32", "Emergência")]);
    expect(r.tabela.colunas).toEqual(["Norma / referência", "Setor", "NC", "PC", "Total"]);
    expect(r.tabela.linhas).toHaveLength(3);
  });
});

describe("fotos do PDF setorial", () => {
  const foto = (id: string, sala: string | null, privacy: DiagnosisPhoto["privacy_status"] = "ok"): DiagnosisPhoto => ({
    id, hospital_id: "h", cycle_id: "c", cycle_sector_id: "s", cycle_environment_id: sala, action_id: null, phase: "setor",
    storage_path: `p/${id}.jpg`, file_name: null, mime_type: "image/jpeg", size_bytes: 1, caption: `foto ${id}`, taken_on: "2026-12-07",
    contains_personal_data: false, privacy_status: privacy, uploaded_by: null, created_at: `2026-12-07T10:0${id.length}:00Z`,
  });

  it("até 3 do geral e 2 por sala, sem fotos em revisão ou bloqueadas", () => {
    const fotos = [foto("g1", null), foto("g2", null), foto("g3", null), foto("g4", null), foto("gx", null, "pending_review"),
      foto("a1", "sa"), foto("a2", "sa"), foto("a3", "sa"), foto("bx", "sb", "blocked")];
    const r = escolherFotosSetor(fotos, [{ id: "sa", name: "Leito 01" }, { id: "sb", name: "Expurgo" }]);
    expect(r.map((f) => f.path)).toEqual(["p/g1.jpg", "p/g2.jpg", "p/g3.jpg", "p/a1.jpg", "p/a2.jpg"]);
    expect(r[3].legenda).toBe("Leito 01 · foto a1 · 07/12/2026");
    expect(r[0].legenda.startsWith("Geral do setor")).toBe(true);
  });

  it("fotos das NC: até 2 por item, só NC/PC, sem privacidade pendente", () => {
    const ev = (id: string, resp: string, privacy: Evidence["privacy_status"] = "ok", kind: Evidence["kind"] = "photo"): Evidence => ({
      id, response_id: resp, cycle_sector_id: "s", kind, storage_path: `e/${id}.jpg`, file_name: null, mime_type: "image/jpeg",
      size_bytes: 1, sha256: null, url: null, description: null, contains_personal_data: false, privacy_status: privacy,
      uploaded_by: null, created_at: "2026-12-07T10:00:00Z", deleted_at: null,
    });
    const r = escolherFotosNC(
      [ev("1", "r1"), ev("2", "r1"), ev("3", "r1"), ev("4", "r2", "pending_review"), ev("5", "r3"), ev("6", "r1", "ok", "file")],
      [{ id: "r1", code: "HGNI-024", status: "NC", sala: "Leito 01" }, { id: "r2", code: "HGNI-030", status: "PC" },
       { id: "r3", code: "HGNI-001", status: "C" }]);
    expect(r.map((f) => f.path)).toEqual(["e/1.jpg", "e/2.jpg"]);
    expect(r[0].legenda).toBe("HGNI-024 · NC · Leito 01 · 07/12/2026");
    expect(LIMITE_FOTOS.porItem).toBe(2);
  });
});
