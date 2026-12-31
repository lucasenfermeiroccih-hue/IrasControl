import { describe, expect, it } from "vitest";
import { NVH_PAINEIS } from "../navigation";
import { AREAS, ENVIO, linhasDe, linhasGal, linhasSemanas, linhasSinan } from "../lib/areas";
import { faixas, indicadores, janelaAnterior, mediana, pendentes, recortar, variacao } from "../lib/visao";
import { mesmaPessoa } from "../lib/livro";
import { contar, faixa, periodo, quantos, serie, umAnoAntes, type LinhaPainel } from "../lib/painel";
import type { PainelDados } from "../types";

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
    const eu = { sexo: "F", municipio: "CIDADE", idade: 36 };
    const mostra = linhasDe({ inicio_uso: "2026-11-30", busca: [],
      sinan: [{ ...eu, data: "2026-12-01", agravo_id: "dengue", encerrada_em: null, agravo: "Dengue", status: "pronta", prazo: "imediato", setor: null, detectado_como: null, detectado_em: "2026-12-01T10:00:00Z", enviada_em: null, ccih: false, carimbada: false }],
      gal: [{ ...eu, data: "2026-12-01", exame: "Dengue", local: null, internacao: null, desfecho: null, coleta: null, envio: "2026-12-01", liberacao: null, resultado: null, rejeitada_motivo: null }],
      transito: [{ ...eu, data: "2026-12-06", enviado: false, dados: { "184X2571": "AO03", "185X2603": "AO05" } }],
      antirrabico: [{ ...eu, data: "2026-12-01", especie: "Canina", tipo_exposicao: null, gravidade: null, animal_condicao: null, conduta: null, soro: false, status: "em_andamento", doses: [{ dia: 0, prevista: "2026-12-01", aplicada: null }] }],
      semanas: [{ ano: 2026, semana: 48, negativa: false, fechada: "2026-12-08", municipio: "2026-12-08", estado: null }] }, Date.parse("2026-12-31T12:00:00Z"), "2026-12-14");
    for (const area of AREAS) {
      for (const kpi of area.kpis) expect(area.quadros.map(([k]) => k)).toContain(kpi.k);
      const ls = mostra[area.id as keyof typeof mostra] ?? [];
      for (const l of ls) expect(Object.keys(l.d).sort()).toEqual(area.quadros.map(([k]) => k).sort());
    }
    expect(mostra.sinan[0].d.pendencia).toBe("Imediata por enviar");
    expect(mostra.gal[0].d.atraso).toBe("Até 15 dias");
    expect(mostra.transito[0].d).toMatchObject({ locomocao: "Motocicleta", evolucao: "Óbito", dia: "Domingo" });
    expect(mostra.antirrabico[0].d.dose).toBe("Dose atrasada");
    expect(mostra.sinan[0].d).toMatchObject({ envio24: ENVIO[2], carimbo: "Sem carimbo", faixa: "20 a 39 anos" });
    expect(mostra.semanas.map((x) => [x.d.situacao, x.d.prazo])).toEqual([["Fechada, falta enviar", "Fora do prazo"], ["Não fechada", "Ainda no prazo"]]);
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

describe("visão geral", () => {
  it("série casa o ano anterior por mês, dia e número da semana", () => {
    expect(serie([], "2026-01-01", "2026-02-10", "mes", [["2025-02-28", 3]]).map((x) => x.antes)).toEqual([0, 3]);
    expect(serie([], "2028-02-28", "2028-03-01", "dia", [["2027-02-28", 2], ["2027-03-01", 1]]).map((x) => x.antes)).toEqual([2, 0, 1]);
    // SE 01/2026 começa em 04/01; a SE 01/2025, em 29/12/2024
    expect(serie([["2026-01-05", 1]], "2026-01-04", "2026-01-17", "semana", [["2024-12-30", 4], ["2025-01-05", 5]]).map((x) => [x.nome, x.total, x.antes])).toEqual([["SE 01/2026", 1, 4], ["SE 02/2026", 0, 5]]);
    expect(serie([], "2026-01-01", "2026-01-31", "mes")[0].antes).toBeUndefined();
  });
  it("compara com o mesmo número de dias logo antes", () => {
    expect(janelaAnterior("2026-12-02", "2026-12-31")).toEqual(["2026-11-02", "2026-12-01"]);
    expect(variacao(24, 20, 30)).toBe("▲ 4 a mais (+20%) que nos 30 dias anteriores");
    expect(variacao(1, 3, 30)).toBe("▼ 2 a menos que nos 30 dias anteriores");
    expect(variacao(5, 0, 7)).toBe("Nenhum registro nos 7 dias anteriores");
    expect(faixas([["2026-01-01", 1], ["2026-01-24", 2]], "2026-01-01", "2026-01-24")).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect([mediana([]), mediana([9, 1, 3]), mediana([1, 2])]).toEqual([null, 3, 1.5]);
  });
  const base = { data: "2026-12-10", sexo: "F", municipio: "CIDADE", idade: 30 };
  const s = (x: Partial<PainelDados["sinan"][number]>) => ({ ...base, agravo_id: "x", encerrada_em: null, agravo: "X", status: "enviada" as const, prazo: "imediato" as const, setor: null, detectado_como: null, detectado_em: "2026-12-10T10:00:00Z", enviada_em: "2026-12-11T10:00:00Z", ccih: false, carimbada: true, ...x });
  const g = (envio: string, liberacao: string | null) => ({ ...base, exame: "X", local: null, internacao: null, desfecho: null, coleta: null, envio, liberacao, resultado: liberacao && "N", rejeitada_motivo: null });
  const ls = { sinan: linhasSinan([s({}), s({ enviada_em: "2026-12-11T10:01:00Z" }), s({ status: "pronta", enviada_em: null, carimbada: false }), s({ status: "rascunho", enviada_em: null, detectado_em: "2026-12-30T20:00:00Z", carimbada: false, sexo: "M" }), s({ prazo: "semanal" }), s({ data: "2025-01-01" })], Date.parse("2026-12-31T10:00:00Z"), "2026-12-31"),
    gal: linhasGal([g("2026-12-01", "2026-12-05"), g("2026-12-01", "2026-12-21"), g("2026-12-01", null)], "2026-12-31"), transito: [], antirrabico: [],
    semanas: linhasSemanas([{ ano: 2026, semana: 49, negativa: false, fechada: "2026-12-14", municipio: "2026-12-15", estado: "2026-12-15" }, { ano: 2026, semana: 40, negativa: true, fechada: "2026-12-01", municipio: null, estado: null }], "2026-12-07", "2026-12-28") };
  it("indicadores: o que ainda está no prazo não conta contra o núcleo", () => {
    const por = Object.fromEntries(indicadores(ls, "2026-12-01", "2026-12-31").map((x) => [x.titulo, x])), [im, gal, sem] = Object.values(por), car = Object.values(por).find((x) => x.detalhe === "3 de 4 fichas")!;
    expect([im.valor, im.detalhe]).toEqual(["33%", "1 de 3 fichas · 1 sem envio e fora do prazo · 1 ainda no prazo"]);
    expect([gal.valor, gal.detalhe]).toEqual(["12 dias", "1 de 2 exames em até 15 dias"]);
    // SE 49 em dia, SE 50 vencida e SE 51 ainda no prazo
    expect([sem.valor, sem.detalhe]).toEqual(["50%", "1 de 2 semanas"]);
    expect([car.valor, car.detalhe]).toEqual(["75%", "3 de 4 fichas"]);
    expect(indicadores(ls, "2024-01-01", "2024-01-31").map((x) => x.valor)).toEqual(Array(6).fill("Sem dados"));
  });
  it("pendência vale para qualquer data; filtro de pessoa não mexe nas semanas", () => {
    const p = pendentes(ls, { livro: 1, trauma: 0 });
    expect([p.livro.texto, p.sinan.n, p.gal.n, p.semanas.n]).toEqual(["1 linha sem data", 2, 1, 1]);
    const h = recortar(ls, { sexo: "Masculino" });
    expect([h.sinan.length, h.gal.length, h.semanas.length]).toEqual([1, 0, ls.semanas.length]);
    expect(ls.semanas.find((x) => x.data === "2026-10-04")?.d.prazo).toBe("Antes do uso do sistema");
  });
});
