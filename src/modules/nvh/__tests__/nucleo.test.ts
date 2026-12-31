import { describe, expect, it } from "vitest";
import { escopoDe, inicioDe, podeAbrir } from "@/hooks/useEscopo";
import { criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { linhasSinan } from "../lib/areas";
import { porFonte, somaBusca } from "../lib/busca";
import type { Pendencia } from "../lib/conferencia";
import { ENCERRA, encerramento, limiteEncerrar } from "../lib/encerramento";
import { abasLacen, colarDoXlsx, lerColado } from "../lib/gal";
import { cartaoDaPendencia, noQuadro, ordenar } from "../lib/kanban";
import { abasDoLivro, AGRAVO_RAIVA, COLUNAS_LIVRO, lerAba, SO_RAIVA, type LinhaLivro } from "../lib/livro";
import { abrirXlsx } from "../lib/planilha";
import { porAgravo, recorteDe, ultimoMes } from "../lib/relatorio";
import { semanaDe } from "../lib/semana";
import { indicadores } from "../lib/visao";
import type { Amostra, Paciente, PainelDados, Tarefa } from "../types";

describe("perfis", () => {
  it("técnica só no NVH, coordenação no NVH e na CCIH, os outros como antes", () => {
    expect([["nurse_tech_nvh"], ["nurse_tech_nvh", "viewer"], ["coordinator_nvh"], ["coordinator_nvh", "nurse_tech_nvh"], ["nurse_tech_nvh", "nurse_ccih"], ["coordinator_nvh", "hospital_admin"], ["viewer"], []].map(escopoDe))
      .toEqual(["nvh", "nvh", "nvh_ccih", "nvh_ccih", "total", "total", "total", "total"]);
    const abre = (e: Parameters<typeof podeAbrir>[0]) => ["/nvh", "/nvh/kanban", "/nvhx", "/settings/profile", "/dashboard", "/kanban-ccih", "/audits/hand-hygiene/new", "/admin/users", "/diagnostico-situacional/ciclos", "/maternidade"].filter((c) => podeAbrir(e, c));
    expect(abre("nvh")).toEqual(["/nvh", "/nvh/kanban", "/settings/profile"]);
    expect(abre("nvh_ccih")).toEqual(["/nvh", "/nvh/kanban", "/nvhx", "/settings/profile", "/dashboard", "/kanban-ccih", "/audits/hand-hygiene/new"]);
    expect(abre("total")).toHaveLength(10);
    for (const e of ["nvh", "nvh_ccih", "total"] as const) expect(podeAbrir(e, inicioDe(e))).toBe(true);
  });
});

describe("planilhas iguais às do núcleo", () => {
  const linha = (x: Partial<LinhaLivro>) => ({ livro: "agravos", paciente: "PESSOA TESTE", agravo: "DENGUE", data: "2026-03-10", epi_week: 10, dados: {}, ...x }) as LinhaLivro;
  const abrir = (abas: Parameters<typeof criarXlsx>[0]) => abrirXlsx(criarXlsx(abas)).map((a) => ({ nome: a.nome, l: a.ler() }));
  it("agravos: aba geral sem as colunas do soro e aba do antirrábico completa, com data de verdade", () => {
    const abas = abrir(abasDoLivro("agravos", [linha({}), linha({ agravo: AGRAVO_RAIVA, dados: { animal: "CÃO", peso: "Não" } })]));
    expect(abas.map((a) => [a.nome, a.l.length, a.l[0].length])).toEqual([["Anual", 3, COLUNAS_LIVRO.agravos.length + 1 - SO_RAIVA.length], ["Anti rabico", 2, COLUNAS_LIVRO.agravos.length + 1]]);
    expect(abas[0].l[1].filter((v) => typeof v === "number").length).toBeGreaterThanOrEqual(2); // semana e data
    const volta = lerAba("Anti rabico", abas[1].l, 2026, semanaDe)!;
    expect(volta.linhas[0]).toMatchObject({ data: "2026-03-10", semana: 10, agravo: AGRAVO_RAIVA });
    expect(volta.linhas[0].dados).toMatchObject({ animal: "CÃO", peso: "Não" });
  });
  it("trauma e LACEN: uma aba por mês", () => {
    expect(abrir(abasDoLivro("trauma", [linha({ livro: "trauma", agravo: "MOTO" }), linha({ livro: "trauma", agravo: "QUEDA", data: "2026-04-02" })])).map((a) => a.l.length)).toEqual([2, 2]);
    const a = { data_notificacao: "2026-05-04", exame: "DENGUE" } as Amostra, p = { nome: "PESSOA TESTE", municipio: "CIDADE" } as Paciente;
    const [aba] = abrir(abasLacen([{ a, p, idade: "36" }]));
    expect([aba.l[0].length, aba.l.length]).toEqual([10, 2]);
  });
  it("data impossível do LACEN não se perde", () => {
    const [l] = lerColado("20/20/2026\t123\tPESSOA TESTE\t30\tCIDADE\tDENGUE\t\t\t\t");
    expect(JSON.stringify(l)).toContain("20/20/2026");
    const t = ["NOTIFICAÇÃO", "N° DO GAL", "NOME DO PACIENTE", "IDADE", "MUNICÍPIO", "ENDEMIAS", "INTERNAÇÃO", "RESULTADO", "ALTA", "OBS"];
    const [semData] = lerColado(colarDoXlsx([{ nome: "fev", ler: () => [t, [null, 123, "PESSOA TESTE", 30, "CIDADE", "DENGUE", null, null, null, 46065]] }] as Parameters<typeof colarDoXlsx>[0]));
    expect(semData.amostra).toMatchObject({ data_notificacao: null, observacoes: "12/02/2026 · Sem data (aba fev)" });
  });
});

describe("kanban", () => {
  const t = (x: Partial<Tarefa>) => ({ id: x.titulo, detalhe: null, vence: "2026-12-31", etapa: "a_fazer", prioridade: "normal", feita_em: null, repete: "nao", ...x }) as Tarefa;
  it("ordena por urgência e prazo; Feito mostra só o recente", () => {
    const ts = [t({ titulo: "a", vence: "2027-01-05" }), t({ titulo: "b" }), t({ titulo: "c", prioridade: "alta" }), t({ titulo: "d", vence: "2027-02-01", prioridade: "urgente" }), t({ titulo: "e", etapa: "feito", feita_em: "2026-12-30T10:00:00Z" }), t({ titulo: "f", etapa: "feito", feita_em: "2026-11-01T10:00:00Z" })];
    expect(ordenar(ts, "a_fazer", "2026-12-31").cartoes.map((x) => x.titulo)).toEqual(["d", "c", "b", "a"]);
    expect(ordenar(ts, "feito", "2026-12-31")).toMatchObject({ cartoes: [{ titulo: "e" }], antigos: 1 });
  });
  it("a pendência vira um cartão só, mesmo com as horas mudando", () => {
    const p = { id: "1", nivel: "critico", area: "SINAN", titulo: "Imediata sem envio há 30 h", detalhe: "Dengue", para: "/nvh/sinan/1" } as Pendencia, c = cartaoDaPendencia(p, "2026-12-31");
    expect(c).toMatchObject({ titulo: "Imediata sem envio", prioridade: "urgente", link: "/nvh/sinan/1", etapa: "a_fazer" });
    expect(noQuadro({ ...p, titulo: "Imediata sem envio há 31 h" }, [t(c)])).toBe(true);
    expect(noQuadro(p, [t({ ...c, etapa: "feito" })])).toBe(false);
  });
});

describe("encerramento, busca e relatório", () => {
  it("prazo de encerramento conforme o agravo", () => {
    const f = (x: object) => encerramento({ agravo_id: "dengue", status: "enviada", encerrada_em: null, data: "2026-10-01", ...x } as Parameters<typeof encerramento>[0], "2026-12-31");
    expect(limiteEncerrar({ agravo_id: "dengue", data: "2026-10-01" })).toBe("2026-11-30");
    expect([f({}), f({ status: "encerrada", encerrada_em: "2026-11-30" }), f({ status: "encerrada", encerrada_em: "2026-12-01" }), f({ agravo_id: "hepatites-virais" }), f({ agravo_id: "tuberculose" }), f({ status: "cancelada" })])
      .toEqual([ENCERRA[2], ENCERRA[0], ENCERRA[1], ENCERRA[3], ENCERRA[4], ENCERRA[4]]);
  });
  const b = (data: string, fonte: string, achados = 0): PainelDados["busca"][number] => ({ data, fonte, revisados: 10, achados, notificados: achados });
  it("dias com busca contam desde o primeiro registro", () => {
    const bs = [b("2026-12-28", "UTI", 2), b("2026-12-28", "Laboratório"), b("2026-12-30", "UTI")];
    expect(somaBusca(bs)).toEqual({ dias: 2, rodadas: 3, revisados: 30, achados: 2, notificados: 2 });
    expect(porFonte(bs).map((x) => [x.fonte, x.rodadas])).toEqual([["UTI", 2], ["Laboratório", 1]]);
    const ls = { sinan: linhasSinan([], 0, "2026-12-31"), gal: [], transito: [], antirrabico: [], semanas: [] }, i = (de: string) => indicadores(ls, de, "2026-12-31", bs, "2026-12-31").find((x) => x.para === "busca")!;
    expect(i("2026-12-01")).toMatchObject({ valor: "50%", detalhe: "2 de 4 dias · 2 suspeitos, 2 notificados" });
  });
  it("recortes do relatório", () => {
    expect(recorteDe("q1", 2028)).toMatchObject({ de: "2028-01-01", ate: "2028-04-30" });
    expect([recorteDe("m2", 2028).ate, recorteDe("ano", 2026).ate, recorteDe("m12", 2026).de]).toEqual(["2028-02-29", "2026-12-31", "2026-12-01"]);
    expect([ultimoMes("2027-01-05"), ultimoMes("2026-12-31")]).toEqual([{ r: "m12", ano: 2026 }, { r: "m11", ano: 2026 }]);
    const c = (agravo: [string, number][]) => ({ total: 0, dias: [], grupos: { agravo } });
    expect(porAgravo(c([["DENGUE", 5], ["ZIKA", 1]]), c([["DENGUE", 1]]))).toEqual([{ agravo: "DENGUE", casos: 5, obitos: 1 }, { agravo: "ZIKA", casos: 1, obitos: 0 }]);
  });
});
