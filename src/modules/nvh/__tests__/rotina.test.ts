import { expect, it } from "vitest";
import { conferir } from "../lib/conferencia";
import { CONFERENCIAS, FREQUENCIAS, primeiroPrazo } from "../lib/rotina";
import type { Tarefa } from "../types";

it("conferências sem título repetido e com prazo em dia útil, de hoje em diante", () => {
  expect(new Set(CONFERENCIAS.map((c) => c.titulo)).size).toBe(CONFERENCIAS.length);
  for (const [k] of FREQUENCIAS) expect(CONFERENCIAS.some((c) => c.repete === k)).toBe(true);
  for (const h of ["2026-12-31", "2027-01-02", "2027-01-03", "2027-02-28", "2027-05-31"]) for (const c of CONFERENCIAS) {
    const p = primeiroPrazo(c, h), s = new Date(`${p}T12:00:00Z`).getUTCDay();
    expect(p >= h && s > 0 && s < 6, `${c.titulo} ${h} ${p}`).toBe(true);
  }
});
it("primeiro prazo", () => {
  expect(primeiroPrazo({ repete: "diaria" }, "2027-01-02")).toBe("2027-01-04");
  expect(primeiroPrazo({ repete: "semanal", dia: 2 }, "2026-12-31")).toBe("2027-01-05");
  expect(primeiroPrazo({ repete: "mensal", dia: 3 }, "2026-12-31")).toBe("2027-01-04");
  expect(primeiroPrazo({ repete: "mensal", dia: 10 }, "2027-01-05")).toBe("2027-01-11");
});
it("diárias atrasadas viram um aviso só", () => {
  const t = (id: string, repete: string) => ({ id, titulo: id, repete, vence: "2026-12-29", feita_em: null }) as Tarefa;
  const r = conferir({ pacientes: [], notificacoes: [], amostras: [], transito: [], antirrabico: [], semanas: [], tarefas: [t("a", "diaria"), t("b", "diaria"), t("c", "semanal")] }, new Date("2026-12-30T12:00:00Z"), "2026-12-30");
  expect(r.map((p) => p.titulo).sort()).toEqual(["Conferências do dia atrasadas", "Tarefa atrasada"]);
});
