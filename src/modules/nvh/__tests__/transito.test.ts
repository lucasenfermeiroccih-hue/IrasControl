import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { expect, it } from "vitest";
import caixas from "../data/transito-caixas.json";
import opcoes from "../data/sivs-opcoes.json";
import { faltaAcidente, faltaPaciente, faltaUnidade } from "../lib/faltas";
import { linkSivs, numeroDaOpcao, PERGUNTAS } from "../lib/sivs";
import { preencherTransito } from "../lib/transitoPdf";
import type { Config, Paciente } from "../types";

const O = opcoes as unknown as Record<string, [string, string][]>;
it("toda resposta do formulário tem a sua caixa no papel", () => {
  for (const q of PERGUNTAS.filter((x) => x.cod in caixas && x.tipo === "lista"))
    for (const [c] of q.opcoes!.filter(([c]) => c !== "-oth-")) expect((caixas as unknown as Record<string, { o: object }>)[q.cod].o, `${q.cod} ${c}`).toHaveProperty(numeroDaOpcao(q.cod, c));
  expect(numeroDaOpcao("185X2591", "AO11")).toBe("4");
});
it("preenche a ficha do estado", async () => {
  const paciente = { nome: "Paciente Fictício de Teste", mae: "Mãe Fictícia", nascimento: "1990-05-10", sexo: "M", raca: "4", uf: "RJ", municipio: "Nova Iguaçu", bairro: "Centro", zona: "1", telefone: "21999990000", ocupacao: "Motorista", gestante: null, pais: "Brasil" } as unknown as Paciente;
  const dados: Record<string, string> = Object.fromEntries(PERGUNTAS.map((q) => [q.cod, q.tipo === "marcas" ? "1,3,9" : q.cod === "185X2584" ? O.municipios[5][0] : q.opcoes ? q.opcoes.find(([c]) => c !== "-oth-")![0] : q.tipo === "hora" ? "14:30" : "Texto de teste"]));
  Object.assign(dados, { "184X2571": "AO10", "185X2577": "-oth-", "185X2577other": "Carroça", "185X2578": "3", "185X2591": "AO07", "185X3056": "AO12" });
  const out = await preencherTransito({ pdf: new Uint8Array(readFileSync("public/transito/ficha-ses-rj.pdf")), acidente: { dados, ocorrencia: "2026-12-27", atendimento: "2026-12-28" }, paciente, hoje: "2026-12-30",
    config: { unidade: "Hospital Exemplo", cnes: "0000000", uf: "RJ", municipio: "Nova Iguaçu", email: "nvh@exemplo.test" } as unknown as Config, carimbo: { nome: "Enfermeiro Teste", funcao: "Enfermeiro", registro: "COREN 0", imagem: null } });
  expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  if (process.env.PDF_SAIDA) writeFileSync(process.env.PDF_SAIDA, out);
});
it("aponta o que o Estado exige e o link leva tudo", () => {
  const p = { id: "p", nome: "Paciente Fictício", sexo: "F", uf: "SP", municipio: "Campinas", telefone: "(21) 99999-0000" } as unknown as Paciente;
  expect(faltaPaciente(p)).toEqual(["mae", "nascimento", "raca", "gestante", "ocupacao", "bairro", "zona"]);
  expect(faltaPaciente({ ...p, sexo: "M" })).not.toContain("gestante");
  expect(faltaUnidade({ unidade: "Hospital Exemplo", cnes: "0000000", municipio: "Nova Iguaçu", email: null } as unknown as Config)).toEqual(["email"]);
  expect(faltaAcidente({ dados: { "185X2577": "-oth-" } })).toContain("Outra parte envolvida");
  expect(faltaAcidente({ dados: {} })).not.toContain("Observações");
  const u = new URL(linkSivs({ dados: { "185X2576": "AO01" }, ocorrencia: "2026-12-27", atendimento: "2026-12-28" }, p, { unidade: "Hospital Exemplo", cnes: "0000000", uf: "RJ", municipio: "Nova Iguaçu", email: "nvh@exemplo.test" } as unknown as Config, { nome: "Pessoa Teste", funcao: "Enfermeira" }));
  const g = (k: string) => u.searchParams.get(`293278X${k}`);
  expect([g("183X2568"), g("183X2565"), g("183X2565other"), g("185X2576"), g("186X2620"), g("186X2621"), g("186X2622"), g("186X2623"), g("186X2624")]).toEqual(["21999990000", "-oth-", "Campinas", "AO01", "Nova Iguaçu / Hospital Exemplo", "0000000", "Pessoa Teste", "Enfermeira", "nvh@exemplo.test"]);
});
