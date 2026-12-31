// @vitest-environment node
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { preencherPdf } from "../lib/sinanPdf";
import { acharAcidente, linkSinanTransito, preencherDoAcidente, resumoAcidente } from "../lib/transitoSinan";
import type { Config, Desenho, Transito } from "../types";

const desenho = (a: string) => JSON.parse(readFileSync(`public/sinan/campos/${a}.json`, "utf8")) as Desenho;
const config = { unidade: "Hospital Exemplo", cnes: "1234567", uf: "RJ", municipio: "Nova Iguaçu", municipio_ibge: "3303500" } as unknown as Config;
const t = { id: "t1", patient_id: "p1", notification_id: null, ocorrencia: "2026-12-27", atendimento: "2026-12-28", excluido: false, dados: {
  "181X2607": "AO02", "184X2570": "AO02", "184X2571": "AO03", "185X2577": "-oth-", "185X2577other": "Carroça", "185X2573": "AO02", "185X2581": "14:30", "185X2582": "Rua Fictícia, km 3", "185X3839": "1,3",
  "185X2584": "AO50", "185X2587": "AO02", "185X3056": "AO08", "185X2591": "AO04", "185X2603": "AO02", "185X2604": "Relato de teste." } } as unknown as Transito;
const comTrabalho = { ...t, dados: { ...t.dados, "185X2587": "AO01" } };

describe("ficha de trânsito -> SINAN", () => {
  it("leva tudo o que foi respondido para as observações", () => {
    const s = resumoAcidente(t);
    for (const x of ["27/12/2026, às 14:30", "28/12/2026", "V20-29 Motociclista", "Condutor", "Motocicleta", "Carroça", "Usava capacete? Não", "Rua Fictícia, km 3", "Escolas, Comércio", "Nova Iguaçu", "Fratura", "Membros inferiores", "Internação Hospitalar", "Relato de teste"]) expect(s).toContain(x);
    expect(s).not.toMatch(/AO\d|-oth-|\.\./);
  });
  it("preenche os quadros da ficha geral e da de acidente de trabalho", async () => {
    const geral = desenho("notificacao-individual-v5"), drt = desenho("drt-acidente-trabalho-grave");
    const a = preencherDoAcidente(geral, t, config), b = preencherDoAcidente(drt, comTrabalho, config);
    expect(a).toMatchObject({ c13_2: "1", c14_2: "2026-12-28", c17_2: "Hospital Exemplo", c17_e1_2: "1234567" });
    expect(b).toMatchObject({ c34: "2", c50_e1: "14", c50_e2: "30", c52: "RJ", c53: "Nova Iguaçu", c53_e1: "3303500", c59: "2026-12-28", c63_1: "08", c65: "1" });
    expect(preencherDoAcidente(desenho("ficha-dengchik-final"), t, config)).toEqual({});
    for (const [d, r] of [[geral, a], [drt, b]] as const) {
      const ids = new Map(d.campos.flatMap((c) => [[c.id, c.opcoes], ...(c.itens ?? []).map((i) => [i.id, i.opcoes ?? c.opcoes]), ...(c.extras ?? []).map((e) => [e.id, null])] as [string, [string, string][] | null | undefined][]));
      for (const [k, v] of Object.entries(r)) { expect(ids.has(k), k).toBe(true); const o = ids.get(k); if (o) expect(o.map(([c]) => c), k).toContain(v); }
      const out = await preencherPdf({ pdf: new Uint8Array(readFileSync(`public/sinan/${d.id}.pdf`)), desenho: d, respostas: r, observacoes: resumoAcidente(t) });
      if (process.env.SALVAR_PDF) writeFileSync(`${process.env.SALVAR_PDF}/${d.id}.pdf`, out);
    }
  });
  it("sem resposta, não inventa", () => {
    expect(preencherDoAcidente(desenho("notificacao-individual-v5"), { ...t, dados: {} }, config)).toEqual({});
    expect(resumoAcidente({ ...t, dados: {} })).toBe("Acidente de trânsito em 27/12/2026, atendido em 28/12/2026.");
  });
  it("acha o acidente certo e nunca o de outro paciente", () => {
    const x = { paciente: "p1", agravo_id: "notificacoes", nome: "ACIDENTES DE TRANSPORTES TERRESTRES", data: "2026-12-28" };
    expect(linkSinanTransito(t)).toContain("transito=t1");
    expect(acharAcidente([t], { ...x, link: "t1", data: "2026-01-01" })).toBe(t);
    expect(acharAcidente([t], x)).toBe(t);
    expect(acharAcidente([t], { ...x, link: "t1", paciente: "p2" })).toBeUndefined();
    expect(acharAcidente([t], { ...x, nome: "Dengue" })).toBeUndefined();
    expect(acharAcidente([{ ...t, excluido: true }], x)).toBeUndefined();
    expect(acharAcidente([{ ...t, notification_id: "n1" }], { ...x, ficha: { id: "n2" } })).toBeUndefined();
    expect(acharAcidente([{ ...t, notification_id: "n1" }], { ...x, ficha: { id: "n1" }, nome: null })?.id).toBe("t1");
  });
});
