import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import opcoesSivs from "../data/sivs-opcoes.json";
import { aplicarDose, criarDoses } from "../lib/antirrabico";
import { conferir, type Dados } from "../lib/conferencia";
import { criarCsv, lerColado } from "../lib/gal";
import { deBr, idadeEm, nomeSemana, semanaDe, semanasDoAno } from "../lib/semana";
import { completar, faltando, FICHAS, jaImpresso, preencherComuns } from "../lib/sinan";
import { legivel } from "../lib/sinanPdf";
import { linkSivs } from "../lib/sivs";
import type { Amostra, Config, Desenho, FichaResumo, Paciente } from "../types";

const RAIZ = `${process.cwd()}/public/sinan`;
const desenho = (a: string) => JSON.parse(readFileSync(`${RAIZ}/campos/${a}.json`, "utf8")) as Desenho;
const paciente = {
  id: "p1", nome: "Paciente Fictício da Silva", nascimento: "1990-05-20", sexo: "F", gestante: "5", raca: "4", escolaridade: "6", cns: "000000000000000", mae: "Mãe Fictícia",
  telefone: "21900000000", uf: "RJ", municipio: "Nova Iguaçu", municipio_ibge: "3303500", bairro: "Centro", logradouro: "Rua Exemplo", numero: "10", cep: "26000000", zona: "1", idade: null, idade_unidade: null,
} as Paciente;
const config = { hospital_id: "h", unidade: "Hospital Exemplo", cnes: "0000000", uf: "RJ", municipio: "Nova Iguaçu", municipio_ibge: "3303500", email: null, gal_url: null } as Config;

describe("semana epidemiológica", () => {
  it("vira o ano na semana certa", () => {
    expect(nomeSemana(semanaDe("2026-12-30"))).toBe("SE 52/2026");
    expect(semanaDe("2027-01-02")).toMatchObject({ ano: 2026, semana: 52, inicio: "2026-12-27", fim: "2027-01-02" });
    expect(nomeSemana(semanaDe("2027-01-03"))).toBe("SE 01/2027");
    expect(nomeSemana(semanaDe("2025-12-31"))).toBe("SE 53/2025");
  });
  it("lista o ano inteiro sem buraco", () => {
    expect([2025, 2026, 2027].map((a) => semanasDoAno(a).length)).toEqual([53, 52, 52]);
    expect(semanasDoAno(2027).at(-1)).toMatchObject({ inicio: "2027-12-26", fim: "2028-01-01" });
  });
  it("calcula idade e lê datas", () => {
    expect(idadeEm("2026-09-30", "2026-12-30")).toEqual({ valor: 3, unidade: "3" });
    expect(idadeEm("2026-12-20", "2026-12-30")).toEqual({ valor: 10, unidade: "2" });
    expect(idadeEm("1990-12-31", "2026-12-30")).toEqual({ valor: 35, unidade: "4" });
    expect(idadeEm("2027-01-01", "2026-12-30")).toBeNull();
    expect([deBr("05/03/26"), deBr("31/02/2026"), deBr("abc")]).toEqual(["2026-03-05", null, null]);
  });
});

describe("fichas do SINAN", () => {
  it("todo agravo tem PDF e desenho, sem id repetido nem posição fora da página", () => {
    const pdfs = new Set(readdirSync(RAIZ));
    expect(new Set(FICHAS.map((f) => f.id)).size).toBe(FICHAS.length);
    for (const a of new Set(FICHAS.map((f) => f.arquivo))) {
      expect(pdfs.has(`${a}.pdf`), a).toBe(true);
      const d = desenho(a);
      const ids = d.campos.flatMap((c) => [c.id, ...(c.itens ?? []).map((i) => i.id), ...(c.extras ?? []).map((e) => e.id)]);
      expect(new Set(ids).size, a).toBe(ids.length);
      for (const c of d.campos) {
        const [w, h] = d.paginas[c.p];
        const pts = [c.caixa, ...(c.itens ?? []).map((i) => i.caixa), c.x != null && c.y != null ? [c.x, c.y] : null, ...(c.extras ?? []).map((e) => [e.casas?.[0] ?? e.x ?? 0, e.y])].filter(Boolean) as number[][];
        for (const [x, y] of pts) expect(x >= 0 && x <= w && y >= 0 && y <= h, `${a} ${c.id}`).toBe(true);
      }
    }
  });
  it("preenche do cadastro, sem passar por cima do que foi digitado", () => {
    const d = desenho("meningite-v5"), ficha = FICHAS.find((f) => f.id === "meningite")!;
    const r = preencherComuns(d, { ficha, paciente, config, data_notificacao: "2026-12-30", data_sintomas: "2026-12-27" });
    const por = (k: string) => r[d.campos.find((c) => c.comum === k)!.id];
    expect([por("paciente_nome"), por("idade"), por("sexo"), por("escolaridade"), por("municipio"), por("data_sintomas")]).toEqual([paciente.nome, "36", "F", "6", "Nova Iguaçu", "2026-12-27"]);
    expect(Object.values(r)).toContain("330350");
    expect(faltando(d, r)).toEqual([]);
    expect(faltando(d, {}).length).toBeGreaterThan(5);
    expect(completar({ a: "x" }, { a: "y", b: "z" })).toEqual({ a: "x", b: "z" });
    expect(jaImpresso("meningite-v5", d.campos.find((c) => c.comum === "tipo_notificacao")!)).toBe(true);
  });
  it("aceita acento e troca caractere que a fonte não tem", () => expect(legivel("Ação – ≥38ºC “x” 😀")).toBe('Ação - >=38ºC "x"'));
});

describe("formulário estadual de trânsito", () => {
  it("monta o link com códigos e datas que o formulário entende", () => {
    const u = new URL(linkSivs({ ocorrencia: "2026-12-27", atendimento: "2026-12-30", dados: { "184X2571": "-oth-", "184X2571other": "Patinete", "185X3839": "1,9" } }, paciente, config, { nome: "Enfermeiro Teste", funcao: "Enfermeiro" }));
    const v = (k: string) => u.searchParams.get(`293278X${k}`);
    const cod = (opcoesSivs as unknown as Record<string, [string, string][]>).municipios.find(([, n]) => n === "Nova Iguaçu")![0];
    expect(u.host).toBe("sivs-forms-lime.saude.rj.gov.br");
    expect([v("182X2554"), v("182X2556"), v("182X2558"), v("182X2559"), v("182X2562"), v("183X2565"), v("185X2579"), v("185X2580")]).toEqual([paciente.nome, "20.05.1990", "AO04", "AO02", "AO02", cod, "27.12.2026", "AO01"]);
    expect([v("184X2571"), v("184X2571other"), v("185X38391"), v("185X38399"), v("185X38392")]).toEqual(["-oth-", "Patinete", "Y", "Y", null]);
  });
});

describe("GAL", () => {
  it("lê a planilha colada", () => {
    const [a, b, c] = lerColado(["Data da notificação\tNº do GAL\tNome do paciente\tIdade\tMunicípio\tEndemias\tInternação\tResultado\tAlta\tObs",
      "01/12/2026\t0001\tFulano Fictício\t3 M\tNova Iguaçu\tpainel viral\tAmbulatorio\tNão detectado\t05/12/2026\tAlta", "02/12/2026\t0001\tFulano Fictício\t40\tNova Iguaçu\tDengue\t30/11/2026\t\t\tÓbito em 03/12", "xx\t\t\t\t\tDengue"].join("\n"));
    expect(a).toMatchObject({ idade: 3, idade_unidade: "3", amostra: { data_notificacao: "2026-12-01", gal: "0001", exame: "PAINEL VIRAL", internacao: "ambulatorio", resultado: "Não detectado", alta: "2026-12-05", desfecho: "alta", observacoes: null } });
    expect(b).toMatchObject({ idade_unidade: "4", amostra: { internacao: "internado", internacao_data: "2026-11-30", resultado: null, desfecho: "obito", observacoes: "Óbito em 03/12" } });
    expect(c.erro).toBeTruthy();
  });
  it("CSV não executa fórmula", () => expect(criarCsv([["=1+1", 'a"b;c']])).toBe('\ufeff\'=1+1;"a""b;c"'));
});

describe("antirrábico", () => {
  it("dose atrasada empurra as próximas", () => {
    const d = criarDoses("2026-12-01");
    expect(d.map((x) => x.prevista)).toEqual(["2026-12-01", "2026-12-04", "2026-12-08", "2026-12-15"]);
    const n = aplicarDose(aplicarDose(d, 0, "2026-12-01"), 1, "2026-12-06");
    expect(n.map((x) => x.prevista)).toEqual(["2026-12-01", "2026-12-04", "2026-12-10", "2026-12-17"]);
  });
});

describe("conferência", () => {
  const vazio: Dados = { pacientes: [], notificacoes: [], amostras: [], transito: [], antirrabico: [], semanas: [], tarefas: [] };
  const agora = new Date("2026-12-30T12:00:00Z");
  const n = (x: Partial<FichaResumo>) => ({ id: "n1", patient_id: "p1", agravo_id: "meningite", agravo: "Meningite", arquivo: "meningite-v5", prazo: "imediato", data_notificacao: "2026-12-30", data_sintomas: null, epi_year: 2026, epi_week: 52, detectado_em: "2026-12-30T11:00:00Z", status: "rascunho", carimbo_nome: null, recibo: null, created_at: "2026-12-30T11:00:00Z", ...x }) as FichaResumo;
  const am = (x: Partial<Amostra>) => ({ id: "a1", patient_id: "p1", exame: "DENGUE", gal: "1", coleta: "2026-12-01", envio: "2026-12-02", envio_recibo: "ok", resultado: null, rejeitada_motivo: null, cancelada: false, ...x }) as Amostra;
  const titulos = (d: Partial<Dados>) => conferir({ ...vazio, pacientes: [paciente], ...d }, agora, "2026-12-30").map((p) => p.titulo);
  it("começa limpa", () => expect(titulos({ notificacoes: [n({})] })).toEqual([]));
  it("aponta prazo, repetição e semana aberta", () => {
    expect(titulos({ notificacoes: [n({ detectado_em: "2026-12-30T07:00:00Z" })] })).toContain("Imediata sem envio há 5 h");
    expect(titulos({ notificacoes: [n({}), n({ id: "n2", data_notificacao: "2026-12-20" })] })).toContain("Possível notificação duplicada");
    expect(titulos({ notificacoes: [n({ created_at: "2026-12-21T00:00:00Z" })] })).toContain("Semana não fechada");
  });
  it("aponta GAL atrasado, sem número e repetido em outra pessoa", () => {
    expect(titulos({ amostras: [am({})] })).toEqual(["Sem resultado há mais de 15 dias"]);
    expect(titulos({ amostras: [am({ gal: null, resultado: "x" })] })).toEqual(["Amostra enviada sem número do GAL"]);
    expect(titulos({ amostras: [am({ resultado: "x" }), am({ id: "a2", patient_id: "p2", resultado: "x" })] })).toEqual(["Mesmo número do GAL em pacientes diferentes"]);
  });
});
