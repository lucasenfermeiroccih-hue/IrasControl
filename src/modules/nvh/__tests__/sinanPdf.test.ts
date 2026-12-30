// @vitest-environment node
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { FICHAS } from "../lib/sinan";
import { preencherPdf } from "../lib/sinanPdf";
import type { Desenho, Respostas } from "../types";

const RAIZ = `${process.cwd()}/public/sinan`;
const desenho = (a: string) => JSON.parse(readFileSync(`${RAIZ}/campos/${a}.json`, "utf8")) as Desenho;

describe("PDF preenchido", () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  for (const lote of [0, 1, 2, 3]) it(`toda ficha sai com tudo preenchido (lote ${lote + 1})`, async () => {
    const arquivos = [...new Set(FICHAS.map((f) => f.arquivo))].filter((_, i) => i % 4 === lote);
    for (const a of arquivos) {
      const d = desenho(a), r: Respostas = {};
      for (const c of d.campos) {
        r[c.id] = c.tipo === "data" ? "2026-12-30" : c.tipo === "opcao" ? c.opcoes?.at(-1)?.[0] ?? "1" : c.tipo === "idade" ? "36" : "Texto";
        for (const i of c.itens ?? []) r[i.id] = "1";
        for (const e of c.extras ?? []) r[e.id] = "Texto";
      }
      const original = new Uint8Array(readFileSync(`${RAIZ}/${a}.pdf`));
      const n = (await PDFDocument.load(original)).getPageCount();
      const saida = await preencherPdf({ pdf: original, desenho: d, respostas: r, observacoes: "Observação. ".repeat(400), carimbo: { nome: "Enfermeiro Teste", funcao: "Enfermeiro", registro: "COREN 0", imagem: lote % 2 ? png : null }, unidade: "Hospital Exemplo" });
      if (process.env.SALVAR_PDF) writeFileSync(`${process.env.SALVAR_PDF}/${a}.pdf`, saida);
      expect((await PDFDocument.load(saida)).getPageCount(), a).toBeGreaterThan(n); // folha anexa
    }
  }, 60_000);
});
