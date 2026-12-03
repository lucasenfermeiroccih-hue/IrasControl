import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { colunaLetra, criarXlsx, escaparXml, nomesDeAba } from "./xlsx";

describe("xlsx", () => {
  it("gera pacote OOXML com as partes obrigatórias", () => {
    const z = unzipSync(criarXlsx([{ nome: "Resumo", linhas: [["Setor", "Conformidade"], ["UTI 1", 0.85]] }]));
    expect(Object.keys(z).sort()).toEqual([
      "[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml",
    ]);
    expect(strFromU8(z["[Content_Types].xml"])).toContain('PartName="/xl/worksheets/sheet1.xml"');
    expect(strFromU8(z["xl/workbook.xml"])).toContain('<sheet name="Resumo" sheetId="1" r:id="rId1"/>');
    const sheet = strFromU8(z["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Setor</t></is></c>');
    expect(sheet).toContain('<c r="B2"><v>0.85</v></c>');
  });

  it("escapa XML e remove caracteres de controle", () => {
    expect(escaparXml(`a<b>&"c'\u0001`)).toBe("a&lt;b&gt;&amp;&quot;c&apos;");
    const z = unzipSync(criarXlsx([{ nome: "A", linhas: [["x"], ["<script>&"]] }]));
    expect(strFromU8(z["xl/worksheets/sheet1.xml"])).toContain("&lt;script&gt;&amp;");
  });

  it("vazios e não numéricos ficam sem célula", () => {
    const z = unzipSync(criarXlsx([{ nome: "A", linhas: [["a", null, undefined, Number.NaN, 2]] }]));
    const s = strFromU8(z["xl/worksheets/sheet1.xml"]);
    expect(s).not.toContain('r="B1"');
    expect(s).not.toContain('r="D1"');
    expect(s).toContain('<c r="E1" s="1"><v>2</v></c>');
  });

  it("várias abas, nomes válidos e únicos", () => {
    expect(nomesDeAba(["Riscos P0/P1", "Riscos P0/P1", "x".repeat(40), ""])).toEqual(
      ["Riscos P0 P1", "Riscos P0 P1 (2)", "x".repeat(31), "Aba 4"]);
    const z = unzipSync(criarXlsx([{ nome: "A", linhas: [] }, { nome: "B", linhas: [["1"]] }]));
    expect(z["xl/worksheets/sheet2.xml"]).toBeDefined();
    expect(strFromU8(z["xl/_rels/workbook.xml.rels"])).toContain('Target="styles.xml"');
  });

  it("letras de coluna", () => {
    expect(colunaLetra(0)).toBe("A");
    expect(colunaLetra(25)).toBe("Z");
    expect(colunaLetra(26)).toBe("AA");
    expect(colunaLetra(701)).toBe("ZZ");
    expect(colunaLetra(702)).toBe("AAA");
  });
});
