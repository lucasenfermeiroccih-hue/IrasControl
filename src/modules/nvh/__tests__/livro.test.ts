import { describe, expect, it } from "vitest";
import { criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { colarDoXlsx, lerColado } from "../lib/gal";
import { abrirXlsx, dataSerie, horaSerie, type Valor } from "../lib/planilha";
import { agravoPadrao, anoDaPlanilha, COLUNAS_LIVRO, dadosTransito, juntar, lerAba, lerAbas, linkFicha, ocorrenciaPadrao, paraPlanilha, type LinhaLivro } from "../lib/livro";
import { semanaDe } from "../lib/semana";

const CAB = ["Dt de Notificação", "Paciente", "Semana", "Agravo", "Bam ou Pront.", "Dt da internação", "Setores", "Evolução(Alta/ Obito/ transf;)", "Cidade", "Sexo", "DT de Nasc.", "Observação"];
const linha = (x: Partial<Record<number, Valor>>): Valor[] => CAB.map((_, i) => x[i] ?? null);

describe("planilha de agravos", () => {
  it("lê o .xlsx e devolve os mesmos valores", () => {
    const [a] = abrirXlsx(criarXlsx([{ nome: "Anual & cia", linhas: [["Paciente", "Nº"], ["José <teste>", 12.5], [null, "x"]] }]));
    expect(a.nome).toBe("Anual & cia");
    expect(a.ler()).toEqual([["Paciente", "Nº"], ["José <teste>", 12.5], [null, "x"]]);
    expect(() => abrirXlsx(new Uint8Array([1, 2, 3]))).toThrow(/não é uma planilha/);
    expect([dataSerie(46386), horaSerie(46386.5)]).toEqual(["2026-12-30", "12:00"]);
  });
  it("não adivinha data errada e respeita a semana escrita", () => {
    const r = lerAba("Anual", [CAB, linha({ 0: 46386, 1: "Fulano  Teste", 2: 52, 3: "ACIDENTE DE TRANPORTES TERRESTRE", 7: "OBITO", 8: "NOVA IGUACU", 9: "m", 10: "05/07/226" }),
      linha({ 0: "10/010/26", 1: "Beltrana Teste", 2: 40, 3: "Aids", 10: "S/INFORMAÇÃO" }), linha({ 0: 46386, 1: "Sicrano Teste", 2: 3, 3: "MENINGITE" }), linha({ 2: 1 }), linha({ 0: 46386, 1: "Sem Agravo" })], 2026, semanaDe)!;
    expect(r).toMatchObject({ livro: "agravos", semNome: 1, datas: 1, semanas: 1 });
    expect(r.linhas).toHaveLength(3);
    expect(r.linhas[0]).toMatchObject({ data: "2026-12-30", paciente: "Fulano Teste", agravo: "ACIDENTE DE TRANSPORTES TERRESTRES", evolucao: "Óbito", municipio: "Nova Iguaçu", sexo: "M", dados: { nascimento_texto: "05/07/226" } });
    expect(r.linhas[1]).toMatchObject({ data: null, semana: 40, dados: { data_texto: "10/010/26" } });
    expect(r.linhas[1].dados).not.toHaveProperty("nascimento_texto");
    expect(r.linhas[2].semana).toBe(3);
  });
  it("junta abas repetidas sem perder campos nem apagar repetição da mesma aba", () => {
    const l = (x: object) => ({ n: 1, semana: 1, data: "2026-01-05", paciente: "Fulano", agravo: "AIDS", dados: {}, ...x });
    const base = { livro: "agravos" as const, semNome: 0, datas: 0, semanas: 0 };
    const j = juntar([{ ...base, aba: "A", linhas: [l({}), l({})] }, { ...base, aba: "B", linhas: [l({ setor: "CVE", dados: { peso: "70" } })] }]);
    expect(j.map((x) => [x.n, x.setor, x.dados.peso])).toEqual([[1, "CVE", "70"], [2, undefined, undefined]]);
  });
  it("exporta e importa de volta igual", () => {
    const l = { data: "2026-09-14", epi_week: 37, paciente: "Fulano Teste", agravo: "TUBERCULOSE", sexo: "F", municipio: "Nova Iguaçu", evolucao: "Alta", dados: { trm: "Detectado", soro: "12.5", coleta: "2026-09-15", nascimento_texto: "31/02/1990" } } as unknown as LinhaLivro;
    const abas = abrirXlsx(criarXlsx([{ nome: "Anual", linhas: paraPlanilha("agravos", [l]) }]));
    expect(anoDaPlanilha(abas.map((a) => a.ler()))).toBe(2026);
    expect(lerAbas(abas, 2026, semanaDe)[0].linhas[0]).toMatchObject({ semana: 37, data: l.data, paciente: l.paciente, agravo: l.agravo, municipio: l.municipio, evolucao: "Alta", dados: l.dados });
    for (const livro of ["agravos", "trauma"] as const) expect(new Set(COLUNAS_LIVRO[livro].map((c) => c.k)).size).toBe(COLUNAS_LIVRO[livro].length);
  });
  it("unifica grafias", () => {
    expect(["meningite viral", "SINDROME DE GUILLAN BARRÉ", "Dengue", "AIDS - GESTANTE", "Neurossífilis"].map(agravoPadrao)).toEqual(["MENINGITE", "SÍNDROME DE GUILLAIN-BARRÉ", "DENGUE/ CHIKUNGUNYA/ ZIKA", "AIDS GESTANTE", "NEUROSSÍFILIS"]);
    expect(["ATRPELAMENTO", "bike", "Carro", "MOTO / AUTO", "Ac. de moto"].map(ocorrenciaPadrao)).toEqual(["ATROPELAMENTO", "BICICLETA", "AUTOMÓVEL", "MOTO/AUTO", "MOTO"]);
  });
  it("leva a linha para a ficha certa", () => {
    expect(linkFicha({ agravo: "VIOLÊNCIA SEXUAL", data: "2026-09-14" }, "p1")).toBe("/nvh/sinan/nova?paciente=p1&agravo=violencia-interpessoal-autoprovocada&data=2026-09-14");
    expect(linkFicha({ agravo: "IMPETIGO", data: null }, "p1")).toContain("agravo=notificacoes&nome=IMPETIGO");
    expect(dadosTransito({ livro: "trauma", agravo: "MOTO/AUTO", evolucao: null, observacao: null, dados: { hora: "14:30", equipamento: "SIM", trabalho: "NÃO", internado: "SIM" } } as unknown as LinhaLivro))
      .toEqual({ "184X2571": "AO03", "185X2581": "14:30", "185X2587": "AO02", "185X2573": "AO01", "185X2603": "AO02" });
  });
});
it("lê as abas mensais do LACEN e pula o resumo", () => {
  const cab = [" NOTIFICAÇÃO", "N° DO GAL", "NOME DO PACIENTE", "IDADE", "MUNICÍPIO", "ENDEMIAS", "INTERNAÇÃO", "RESULTADO", "ALTA", "OBS"];
  const t = colarDoXlsx(abrirXlsx(criarXlsx([{ nome: "jan", linhas: [cab, [46386, 260000001, "Fulano Teste", "3 M", "X", "MENINGITE", 46386, "Negativo", null, "2 Amostra - Obito"], [46386, "2", "Beltrana Teste", "40", "X", "ZIKA", "Sim"]] }, { nome: "Planilha1", linhas: [["Rótulos de Linha", "Contagem"]] }])));
  const [a, b] = lerColado(t);
  expect(a).toMatchObject({ nome: "Fulano Teste", idade: 3, idade_unidade: "3", amostra: { gal: "260000001", data_notificacao: "2026-12-30", internacao: "internado", internacao_data: "2026-12-30", desfecho: "obito", observacoes: "2 Amostra - Obito" } });
  expect(b.amostra).toMatchObject({ internacao: "internado", internacao_data: null }); expect(b.avisos).toEqual([]);
});
