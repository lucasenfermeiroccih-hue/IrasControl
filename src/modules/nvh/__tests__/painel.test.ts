import { describe, expect, it } from "vitest";
import { NVH_PAINEIS } from "../navigation";
import { AREAS, linhasGal, linhasRaiva, linhasSemanas, linhasSinan, linhasTransito } from "../lib/areas";
import { mesmaPessoa } from "../lib/livro";
import { contar, faixa, periodo, quantos, serie, umAnoAntes, type LinhaPainel } from "../lib/painel";
import type { Amostra, Antirrabico, FichaResumo, Paciente, SemanaFechada, Transito } from "../types";

const L = (data: string, agravo: string, sexo: string): LinhaPainel => ({ data, d: { agravo, sexo } });
const linhas = [L("2026-01-05", "AIDS", "M"), L("2026-01-05", "AIDS", "F"), L("2026-02-10", "DENGUE", "M"), L("2025-02-10", "DENGUE", "M")];

describe("painéis do NVH", () => {
  it("conta no período e deixa cada quadro ignorar o próprio filtro", () => {
    const f = { agravo: "AIDS" }, c = contar(linhas, "2026-01-01", "2026-12-31", f);
    expect(c.total).toBe(2);
    expect(c.dias).toEqual([["2026-01-05", 2]]);
    expect(c.grupos.agravo).toEqual([["AIDS", 2], ["DENGUE", 1]]);
    expect(c.grupos.sexo).toEqual([["F", 1], ["M", 1]]);
    expect(quantos(c, f, "agravo", "DENGUE")).toBe(0);
    expect(quantos(c, f, "sexo", "M")).toBe(1);
  });
  it("série sem buracos e na semana epidemiológica certa", () => {
    expect(serie([["2026-01-05", 2]], "2025-12-20", "2026-02-01", "mes").map((x) => [x.rotulo, x.total])).toEqual([["dez/25", 0], ["jan/26", 2], ["fev/26", 0]]);
    const s = serie([["2026-01-05", 2]], "2025-12-28", "2026-01-10", "semana");
    expect(s.map((x) => [x.nome, x.total])).toEqual([["SE 53/2025", 0], ["SE 01/2026", 2]]);
  });
  it("períodos", () => {
    expect(periodo("12m", "2026-12-31")).toEqual(["2026-01-01", "2026-12-31"]);
    expect(periodo("ano", "2027-01-02")).toEqual(["2027-01-01", "2027-01-02"]);
    expect(periodo("livre", "2026-12-31", "2026-05-10", "2026-01-10")).toEqual(["2026-01-10", "2026-05-10"]);
    expect(periodo("livre", "2026-12-31", "lixo", null)[1]).toBe("2026-12-31");
    expect(umAnoAntes("2028-02-29")).toBe("2027-02-28");
  });
  it("faixa etária", () => {
    expect(faixa({ nascimento: "2026-03-01", idade: null, idade_unidade: null }, "2026-12-01")).toBe("Menor de 1 ano");
    expect(faixa({ nascimento: null, idade: 60, idade_unidade: "4" }, "2026-12-01")).toBe("60 anos ou mais");
    expect(faixa(undefined, "2026-12-01")).toBe("Não informada");
  });
  it("as linhas de cada área trazem todos os quadros e números, sem os excluídos", () => {
    const p = { id: "p", nome: "Paciente Fictício", sexo: "F", nascimento: "1990-01-01", municipio: "Cidade" } as Paciente, m = new Map([["p", p]]);
    const n = { id: "n", patient_id: "p", agravo: "Dengue", status: "pronta", prazo: "imediato", data_notificacao: "2026-12-01", epi_year: 2026, epi_week: 48 } as FichaResumo;
    const a = { id: "a", patient_id: "p", exame: "Dengue", envio: "2026-12-01", data_notificacao: "2026-12-01", created_at: "2026-12-01" } as Amostra;
    const t = { id: "t", patient_id: "p", ocorrencia: "2026-12-06", atendimento: "2026-12-06", dados: { "184X2571": "AO03", "185X2603": "AO05" } } as unknown as Transito;
    const r = { id: "r", patient_id: "p", exposicao: "2026-12-01", especie: "Canina", status: "em_andamento", doses: [{ dia: 0, prevista: "2026-12-01", aplicada: null }] } as unknown as Antirrabico;
    const w = { epi_year: 2026, epi_week: 48, fechada_em: "2026-12-08T10:00:00Z", municipio_em: "x", estado_em: null } as SemanaFechada;
    const mostra = {
      sinan: linhasSinan([n, { ...n, status: "cancelada" }], m), gal: linhasGal([a, { ...a, cancelada: true }], m, "2026-12-31"),
      transito: linhasTransito([t, { ...t, excluido: true }], m), antirrabico: linhasRaiva([r, { ...r, excluido: true }], m, "2026-12-31"),
      semanas: linhasSemanas([w], "2026-11-29", "2026-12-12", "2026-12-31"),
    };
    expect([mostra.sinan, mostra.gal, mostra.transito, mostra.antirrabico].map((x) => x.length)).toEqual([1, 1, 1, 1]);
    for (const area of AREAS) {
      for (const kpi of area.kpis) expect(area.quadros.map(([k]) => k)).toContain(kpi.k);
      const ls = mostra[area.id as keyof typeof mostra];
      if (ls) for (const l of ls) expect(Object.keys(l.d).sort()).toEqual(area.quadros.map(([k]) => k).sort());
    }
    expect(mostra.sinan[0].d.pendencia).toBe("Imediata por enviar");
    expect(mostra.gal[0].d.atraso).toBe("Há mais de 15 dias");
    expect(mostra.transito[0].d).toMatchObject({ locomocao: "Motocicleta", evolucao: "Óbito", dia: "Domingo" });
    expect(mostra.antirrabico[0].d.dose).toBe("Dose atrasada");
    expect(mostra.semanas.map((x) => x.d.situacao)).toEqual(["Fechada, falta enviar", "Não fechada"]);
    expect(mostra.semanas[0].d.fechou).toBe("Até 3 dias");
  });
  it("o menu Dashboards tem um painel por área", () => {
    expect(NVH_PAINEIS.map((x) => x.url)).toEqual(["/nvh", ...AREAS.map((a) => `/nvh/dashboards/${a.id}`)]);
  });
});

describe("linhas do livro no cartão do paciente", () => {
  const p = { nome: "João Fictício da Silva", prontuario: "123", nascimento: "1990-01-01" };
  it("aceita nome sem acento ou mesmo prontuário, e recusa homônimo com outro nascimento", () => {
    expect(mesmaPessoa(p, { paciente: "JOAO FICTICIO DA SILVA", prontuario: null, nascimento: null })).toBe(true);
    expect(mesmaPessoa(p, { paciente: "Joao F. Silva", prontuario: "123", nascimento: null })).toBe(true);
    expect(mesmaPessoa(p, { paciente: "Maria Fictícia", prontuario: "123", nascimento: null })).toBe(false);
    expect(mesmaPessoa(p, { paciente: "João Fictício da Silva", prontuario: null, nascimento: "1980-01-01" })).toBe(false);
  });
});
