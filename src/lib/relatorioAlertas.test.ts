import { describe, expect, it } from "vitest";
import { montarRelatorio, nomeDoMes, setorDoLocal } from "./relatorioAlertas";
import type { AlertaClinico, Tratativa } from "./alertasClinicos";

const t = (p: Partial<Tratativa>): Tratativa => ({
  id: Math.random().toString(36), hospital_id: "h", paciente_id: "p", alerta_chave: "p:dispositivo:cvc", origem: "monitoramento",
  tipo: "dispositivo", gravidade: "media", titulo: "CVC há 10 dias", local: "UTI 2 · Leito 4", status: "resolvido",
  observacao: null, user_id: "u", user_nome: "Ana", created_at: new Date(2026, 10, 10, 14).toISOString(), ...p,
});
const alerta = (p: Partial<AlertaClinico>): AlertaClinico => ({
  id: "x", tipo: "aerossois", gravidade: "alta", pacienteId: "q", paciente: "Q", local: "Clínica Médica · Leito 1", titulo: "", detalhe: "", ...p,
});

describe("setorDoLocal", () => {
  it("pega o setor antes do leito", () => {
    expect(setorDoLocal("UTI 2 · Leito 4")).toBe("UTI 2");
    expect(setorDoLocal("Clínica Médica")).toBe("Clínica Médica");
    expect(setorDoLocal("Leito 3")).toBe("Sem setor");
    expect(setorDoLocal(null)).toBe("Sem setor");
  });
});

describe("montarRelatorio", () => {
  const trat = [
    t({ gravidade: "alta", tipo: "mdr_sem_precaucao", titulo: "MDR sem precaução registrada", observacao: "Precaução de contato instituída; Equipe orientada" }),
    t({ observacao: "Dispositivo retirado" }),
    t({ status: "visto", user_nome: "Bruno", local: "Clínica Médica · Leito 2" }),
    t({ created_at: new Date(2026, 9, 31, 23).toISOString() }), // outubro: fora
    t({ user_nome: "Bruno", gravidade: "info", tipo: "internacao", local: "Clínica Médica", observacao: "Equipe orientada",
      created_at: new Date(2026, 10, 30, 22).toISOString() }),
  ];

  it("agrega o mês por setor, tipo, equipe e condutas", () => {
    const r = montarRelatorio("2026-11", trat, null);
    expect(r.totais.resolvidos).toBe(3);
    expect(r.totais.vistos).toBe(1);
    expect(r.totais.porGravidade).toEqual({ alta: 1, media: 1, info: 1 });
    expect(r.totais.pendentes).toBeNull();
    expect(r.porSetor.map((s) => [s.setor, s.resolvidos, s.vistos])).toEqual([["UTI 2", 2, 0], ["Clínica Médica", 1, 1]]);
    expect(r.porSetor[0].taxa).toBeNull();
    expect(r.equipe[0]).toEqual({ nome: "Ana", resolvidos: 2, criticos: 1, vistos: 0 });
    expect(r.condutas[0]).toEqual({ texto: "Equipe orientada", qtd: 2 });
    expect(r.porDia).toHaveLength(30);
    expect(r.porDia[9].resolvidos).toBe(2);
    expect(r.porDia[29].resolvidos).toBe(1);
    expect(r.criticos).toHaveLength(1);
    expect(r.criticos[0]).toMatchObject({ data: "10/11/2026", setor: "UTI 2", responsavel: "Ana" });
  });

  it("com pendentes calcula a taxa de resolução", () => {
    const r = montarRelatorio("2026-11", trat, [alerta({}), alerta({ gravidade: "media", local: "UTI 2 · Leito 9", tipo: "dispositivo" })]);
    expect(r.totais.pendentes).toEqual({ alta: 1, media: 1, info: 0, total: 2 });
    expect(r.totais.taxa).toBe(60);
    const cm = r.porSetor.find((s) => s.setor === "Clínica Médica")!;
    expect([cm.pendentes, cm.pendentesCriticos, cm.taxa]).toEqual([1, 1, 50]);
    expect(r.porTipo.find((x) => x.tipo === "aerossois")).toMatchObject({ resolvidos: 0, pendentes: 1 });
  });

  it("nome do mês", () => expect(nomeDoMes("2026-03")).toBe("março de 2026"));
});
