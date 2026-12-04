import { describe, expect, it } from "vitest";
import {
  RASCUNHO_VAZIO, aprovavelEmLote, exigeJustificativaAprovacao, filtrarItens, mesclarFila, ordenarRevisao,
  payloadDe, prioridadeDe, progressoPorEscopo, proximoEscopo, rascunhoDe, rascunhoDoPayload, validarEnvio, type Rascunho,
} from "./coleta";
import type { Response } from "../types";
import type { QueuedMutation } from "../offline/queue";

const d = (o: Partial<Rascunho>): Rascunho => ({ ...RASCUNHO_VAZIO, ...o });
const semEv = { evidence_required: false };

describe("validação do envio (espelho do servidor)", () => {
  it("exige um status", () => {
    expect(validarEnvio(d({}), semEv, false)).toEqual(["Escolha C, PC, NC, NA ou NO"]);
  });
  it("NA exige justificativa", () => {
    expect(validarEnvio(d({ status: "NA" }), semEv, false)).toContain("NA exige justificativa");
    expect(validarEnvio(d({ status: "NA", na_justification: "Setor não realiza" }), semEv, false)).toEqual([]);
  });
  it("NC/PC exigem achado; NC exige risco", () => {
    expect(validarEnvio(d({ status: "PC" }), semEv, false)).toEqual(["PC exige achado objetivo"]);
    const nc = validarEnvio(d({ status: "NC" }), semEv, false);
    expect(nc).toContain("NC exige achado objetivo");
    expect(nc).toContain("NC exige risco: informe impacto, probabilidade e urgência");
    expect(validarEnvio(d({ status: "NC", finding: "Sem sabão", impact: 2, probability: 2, urgency: 2 }), semEv, false)).toEqual([]);
  });
  it("P0 exige ação imediata; risco imediato exige justificativa", () => {
    const p0 = d({ status: "NC", finding: "Sem álcool", impact: 5, probability: 4, urgency: 4 });
    expect(validarEnvio(p0, semEv, false)).toEqual(["P0 exige barreira/ação imediata"]);
    expect(validarEnvio({ ...p0, immediate_action: "Dispensador portátil" }, semEv, false)).toEqual([]);
    const imediato = d({ status: "NC", finding: "Fiação exposta", immediate_risk: true, immediate_action: "Área isolada" });
    expect(validarEnvio(imediato, semEv, false)).toEqual(["Risco imediato (P0) exige justificativa"]);
  });
  it("evidência obrigatória vale para C/PC/NC, não para NA/NO", () => {
    expect(validarEnvio(d({ status: "C" }), { evidence_required: true }, false)).toEqual(["Este requisito exige evidência anexada"]);
    expect(validarEnvio(d({ status: "C" }), { evidence_required: true }, true)).toEqual([]);
    expect(validarEnvio(d({ status: "NO" }), { evidence_required: true }, false)).toEqual([]);
  });
});

describe("prioridade do rascunho", () => {
  it("só para PC/NC/NO ou risco imediato", () => {
    expect(prioridadeDe(d({ status: "C", impact: 5, probability: 5, urgency: 5 }))).toBeNull();
    expect(prioridadeDe(d({ status: "NC", impact: 3, probability: 3, urgency: 3 }))).toBe("P2");
    expect(prioridadeDe(d({ status: "C", immediate_risk: true }))).toBe("P0");
  });
});

describe("payload e fila offline", () => {
  it("payload troca vazios por null e leva versão esperada", () => {
    const p = payloadDe("r1", d({ status: "NC", finding: "  achado  " }), { submit: true, expected_version: 3 });
    expect(p).toMatchObject({ response_id: "r1", status: "NC", finding: "achado", na_justification: null, submit: true, expected_version: 3 });
    expect(rascunhoDoPayload(p).finding).toBe("achado");
  });

  const resp = (id: string, o: Partial<Response> = {}) => ({ id, status: null, version: 1, ...o }) as Response;
  const mut = (key: string, payload: Record<string, unknown>, state: QueuedMutation["state"], createdAt: number): QueuedMutation =>
    ({ id: `${key}-${createdAt}`, userId: "u", kind: "save_response", key, payload, createdAt, attempts: 0, nextAttemptAt: 0, state });

  it("edição na fila prevalece sobre o servidor, com estado", () => {
    const m = mesclarFila([resp("r1", { status: "C" }), resp("r2", { status: "PC", finding: "x" })],
      [mut("r1", { status: "NC" }, "pending", 1), mut("r2", { status: "NA" }, "error", 2), mut("r9", { status: "C" }, "pending", 3)]);
    expect(m.get("r1")).toMatchObject({ estado: "pendente", rascunho: { status: "NC" } });
    expect(m.get("r2")?.estado).toBe("erro");
    expect(m.has("r9")).toBe(false);
  });
  it("sem fila: tudo salvo, com os dados do servidor", () => {
    const m = mesclarFila([resp("r1", { status: "C", finding: "ok" })], []);
    expect(m.get("r1")).toEqual({ rascunho: rascunhoDe(resp("r1", { status: "C", finding: "ok" })), estado: "salvo" });
  });
});

describe("filtros da coleta", () => {
  const item = (dominio: string, crit: "critica" | "alta", status: Rascunho["status"], amb: string | null) =>
    ({ req: { domain_code: dominio, criticality: crit }, resp: { cycle_environment_id: amb }, rascunho: { status } });
  const itens = [item("D01", "critica", null, null), item("D02", "alta", "NC", "e1"), item("D01", "alta", "C", null)];
  it("domínio, status pendente, criticidade e ambiente", () => {
    expect(filtrarItens(itens, { dominio: "D01", status: "", criticidade: "", ambiente: "" })).toHaveLength(2);
    expect(filtrarItens(itens, { dominio: "", status: "pendente", criticidade: "", ambiente: "" })).toHaveLength(1);
    expect(filtrarItens(itens, { dominio: "", status: "NC", criticidade: "alta", ambiente: "" })).toHaveLength(1);
    expect(filtrarItens(itens, { dominio: "", status: "", criticidade: "", ambiente: "setor" })).toHaveLength(2);
    expect(filtrarItens(itens, { dominio: "", status: "", criticidade: "", ambiente: "e1" })).toHaveLength(1);
  });
});

describe("revisão técnica", () => {
  it("P0/P1 primeiro, depois NC, PC, NO e conformes", () => {
    const o = ordenarRevisao([
      { code: "HGNI-010", status: "C", priority: null },
      { code: "HGNI-002", status: "PC", priority: "P2" },
      { code: "HGNI-003", status: "NO", priority: null },
      { code: "HGNI-004", status: "NC", priority: "P1" },
      { code: "HGNI-005", status: "NC", priority: null },
      { code: "HGNI-006", status: "NC", priority: "P0" },
    ] as const);
    expect(o.map((x) => x.code)).toEqual(["HGNI-006", "HGNI-004", "HGNI-005", "HGNI-002", "HGNI-003", "HGNI-010"]);
  });
  it("lote só com C/NA sem risco", () => {
    expect(aprovavelEmLote({ status: "C", priority: null })).toBe(true);
    expect(aprovavelEmLote({ status: "NA", priority: null })).toBe(true);
    expect(aprovavelEmLote({ status: "C", priority: "P0", immediate_risk: true })).toBe(false);
    expect(aprovavelEmLote({ status: "NC", priority: null })).toBe(false);
  });
  it("NC crítica/alta sem ação imediata exige justificativa para aprovar", () => {
    expect(exigeJustificativaAprovacao({ status: "NC", immediate_action: null }, "critica")).toBe(true);
    expect(exigeJustificativaAprovacao({ status: "NC", immediate_action: "Barreira posta" }, "alta")).toBe(false);
    expect(exigeJustificativaAprovacao({ status: "NC", immediate_action: null }, "media")).toBe(false);
  });
});

describe("setores em que o usuário coleta", () => {
  const setores = [{ id: "s1" }, { id: "s2" }];
  const base = { admin: false, permissions: ["diagnosis.view"], roles: [] as { cycle_id: string; role: string; cycle_sector_id: string | null }[] };
  it("administrador e coordenador: todos", async () => {
    const { setoresColetaveis } = await import("./coleta");
    expect(setoresColetaveis({ ...base, admin: true }, "c", setores)).toHaveLength(2);
    expect(setoresColetaveis({ ...base, roles: [{ cycle_id: "c", role: "coordinator", cycle_sector_id: null }] }, "c", setores)).toHaveLength(2);
  });
  it("avaliador atribuído: só o seu; outro ciclo não conta", async () => {
    const { setoresColetaveis } = await import("./coleta");
    const a = { ...base, permissions: ["diagnosis.collect"], roles: [{ cycle_id: "c", role: "evaluator", cycle_sector_id: "s2" }] };
    expect(setoresColetaveis(a, "c", setores).map((s) => s.id)).toEqual(["s2"]);
    expect(setoresColetaveis({ ...base, roles: [{ cycle_id: "x", role: "evaluator", cycle_sector_id: "s2" }] }, "c", setores)).toEqual([]);
    expect(setoresColetaveis(null, "c", setores)).toEqual([]);
  });
});

describe("roteiro por sala", () => {
  const it2 = (env: string | null, status: string | null) => ({ resp: { cycle_environment_id: env }, rascunho: { status } });
  it("conta respondidos por parte (geral do setor e cada sala)", () => {
    const p = progressoPorEscopo([it2(null, "C"), it2(null, null), it2("s1", "NC"), it2("s1", "C"), it2("s2", null)] as never);
    expect(p.get("setor")).toEqual({ feitos: 1, total: 2 });
    expect(p.get("s1")).toEqual({ feitos: 2, total: 2 });
    expect(p.get("s2")).toEqual({ feitos: 0, total: 1 });
  });
  it("próxima parte pula as completas e as sem itens", () => {
    const p = new Map([["setor", { feitos: 2, total: 2 }], ["s1", { feitos: 2, total: 2 }], ["s2", { feitos: 0, total: 3 }]]);
    expect(proximoEscopo(["setor", "s1", "vazia", "s2"], p, "setor")).toBe("s2");
    expect(proximoEscopo(["setor", "s1", "s2"], p, "s2")).toBeNull();
  });
  it("com tudo respondido depois, vai para a seguinte na ordem", () => {
    const p = new Map([["setor", { feitos: 1, total: 2 }], ["s1", { feitos: 2, total: 2 }]]);
    expect(proximoEscopo(["setor", "s1"], p, "setor")).toBe("s1");
  });
});
