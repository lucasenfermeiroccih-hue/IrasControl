import { describe, expect, it } from "vitest";
import { hojeLocal, pendenciasDeAbertura, resumoFechamento, setorAtrasado } from "./andamento";
import { novoEstadoDaAcao } from "./gestao";
import { textoCobertura } from "./antesDepoisDados";
import { acaoDaSugestao, prazoDaSugestao } from "./ia";

describe("A10: hoje no fuso do hospital", () => {
  it("às 22h de 09/12 em Brasília ainda é 09/12 (em UTC já seria 10/12)", () => {
    const agora = new Date("2026-12-10T01:00:00Z"); // 22h de 09/12 em Brasília
    expect(agora.toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(hojeLocal(agora)).toBe("2026-12-09");
    expect(hojeLocal(new Date("2026-12-09T12:00:00Z"))).toBe("2026-12-09");
  });
});

describe("A3: setor atrasado", () => {
  it("data vencida e não validado", () => {
    expect(setorAtrasado({ scheduled_on: "2026-12-08", status: "collecting" }, "2026-12-09")).toBe(true);
    expect(setorAtrasado({ scheduled_on: "2026-12-09", status: "collecting" }, "2026-12-09")).toBe(false);
    expect(setorAtrasado({ scheduled_on: "2026-12-08", status: "validated" }, "2026-12-09")).toBe(false);
    expect(setorAtrasado({ scheduled_on: null, status: "collecting" }, "2026-12-09")).toBe(false);
  });
});

describe("A1: pendências de abertura", () => {
  it("lista setor sem gestor, sem salas, sem data, sem itens e falta de revisor", () => {
    const p = pendenciasDeAbertura(
      [{ code: "UTI1", name: "UTI 1", salas: 2, scheduled_on: "2026-12-07", itens: 91 },
       { code: "X", name: "Setor X", salas: 0, scheduled_on: null, itens: 0 }],
      [{ role: "manager", sector_code: "UTI1" }, { role: "evaluator", sector_code: "UTI1" }],
    );
    expect(p).toMatchObject({ semGestor: ["Setor X"], semRevisor: true, semSalas: ["Setor X"], semData: ["Setor X"], semItens: ["Setor X"] });
    expect(p.total).toBe(5);
    const ok = pendenciasDeAbertura([{ code: "UTI1", name: "UTI 1", salas: 1, scheduled_on: "2026-12-07", itens: 91 }],
      [{ role: "manager", sector_code: "UTI1" }, { role: "reviewer", sector_code: null }]);
    expect(ok.total).toBe(0);
  });
});

describe("A2: o que bloqueia o encerramento", () => {
  it("conta por situação e marca contestação pela última manifestação", () => {
    const r = resumoFechamento(
      [{ id: "a", status: "validated" }, { id: "b", status: "review_pending" }, { id: "c", status: "manager_validation" },
       { id: "d", status: "collecting" }, { id: "e", status: "closed" }],
      [{ cycle_sector_id: "b", decision: "accepted", created_at: "2026-12-08T10:00:00Z" },
       { cycle_sector_id: "b", decision: "contested", created_at: "2026-12-08T11:00:00Z" },
       { cycle_sector_id: "a", decision: "contested", created_at: "2026-12-07T10:00:00Z" }],
    );
    expect(r).toMatchObject({ total: 5, validados: 2, emRevisao: 1, aguardandoGestor: 1, emColeta: 1, contestados: 1, bloqueiam: 3 });
    expect(r.contestado("b")).toBe(true);
  });
});

describe("A11: andamento move a ação", () => {
  const base = { status: "not_started", progress: 0, who_user_id: null, who_name: "Manutenção", due_date: "2026-12-20" };
  it("70% atualiza o progresso e tira de não iniciada", () => {
    expect(novoEstadoDaAcao(base, 70, false)).toMatchObject({ progress: 70, status: "in_progress", mudou: true });
  });
  it("100% com conclusão vira concluída", () => {
    expect(novoEstadoDaAcao({ ...base, status: "in_progress" }, 100, true)).toMatchObject({ progress: 100, status: "done" });
  });
  it("sem dono e prazo: só o progresso muda, com aviso", () => {
    const r = novoEstadoDaAcao({ ...base, who_name: null, due_date: null }, 40, false);
    expect(r).toMatchObject({ progress: 40, status: "not_started", mudou: true });
    expect(r.aviso).toContain("responsável e prazo");
  });
  it("sem progresso informado não muda nada", () => {
    expect(novoEstadoDaAcao(base, undefined, false).mudou).toBe(false);
  });
});

describe("A9: cobertura do PDF antes e depois", () => {
  it("diz que é parcial e qual filtro", () => {
    expect(textoCobertura({ comFoto: 2, listadas: 3, totalCiclo: 10, filtro: "só vencidas" }))
      .toBe("Este relatório mostra 2 ações com fotos, de 3 listada(s) com filtro de um total de 10 no ciclo (filtro: só vencidas). Ações fora do filtro não aparecem.");
    expect(textoCobertura({ comFoto: 4, listadas: 10, totalCiclo: 10 })).toBe("Este relatório mostra 4 ações com fotos, de 10 ação(ões) do ciclo.");
  });
});

describe("A15: prazo das sugestões da IA", () => {
  it("P0 nunca passa de 7 dias", () => {
    expect(prazoDaSugestao(365, "P0")).toBe(7);
    expect(prazoDaSugestao(3, "P0")).toBe(3);
    expect(prazoDaSugestao(null, "P1")).toBe(30);
    expect(prazoDaSugestao(400, "P3")).toBe(180);
    const a = acaoDaSugestao({ what: "Instalar dispensadores", why: "", where: "", who: "Manutenção", when_days: 365, how: "", how_much: "",
      priority: "P0", requisitos: [], norma: "" }, { hospital_id: "h", cycle_id: "c", cycle_sector_id: "s", setor: "UTI 1", hoje: "2026-12-07" });
    expect(a.due_date).toBe("2026-12-14");
  });
});
