/** Leitor de .xlsx (OOXML) sobre o fflate: devolve só os valores das células. */
import { strFromU8, unzipSync } from "fflate";

export type Valor = string | number | null;
export interface AbaLida { nome: string; ler: () => Valor[][] }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (t, e: string) => e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? t).replace(/_x000D_/g, "");
const texto = (xml: string) => desescapar([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
const coluna = (ref: string) => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0) - 64; if (k < 1 || k > 26) break; n = n * 26 + k; } return n - 1; };
const atributo = (a: string, nome: string) => new RegExp(`(?:^|\\s)${nome}="([^"]*)"`).exec(a)?.[1];
const MAX = 400 * 1024 * 1024;

export function abrirXlsx(bytes: Uint8Array): AbaLida[] {
  let z: Record<string, Uint8Array>;
  let total = 0;
  try {
    z = unzipSync(bytes, { filter: (f) => { const ok = /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name); if (ok) total += f.originalSize; if (total > MAX) throw new Error("grande"); return ok; } });
  } catch (e) { throw new Error((e as Error).message === "grande" ? "A planilha é grande demais para abrir aqui." : "Este arquivo não é uma planilha .xlsx. No Excel, use Salvar como > Pasta de Trabalho do Excel (.xlsx)."); }
  const ler = (n: string) => (z[n] ? strFromU8(z[n]) : "");
  const rels = new Map([...ler("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s([^>]*)>/g)].map((m) => [atributo(m[1], "Id"), atributo(m[1], "Target") ?? ""]));
  let comuns: string[] | null = null;
  const abas = [...ler("xl/workbook.xml").matchAll(/<sheet\s([^>]*)>/g)].map((m) => {
    const alvo = (rels.get(atributo(m[1], "r:id")) ?? "").replace(/^\/?(xl\/)?/, "xl/");
    return {
      nome: desescapar(atributo(m[1], "name") ?? ""),
      ler: () => {
        comuns ??= [...ler("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((s) => texto(s[1] ?? ""));
        const linhas: Valor[][] = [];
        for (const r of ler(alvo).matchAll(/<row\s[^>]*[^/]>([\s\S]*?)<\/row>/g)) {
          const l: Valor[] = [];
          for (const c of r[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            if (!c[2]) continue;
            const t = atributo(c[1], "t"), v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2])?.[1];
            const x: Valor = t === "s" ? comuns[Number(v)] ?? null : t === "inlineStr" ? texto(c[2]) : v === undefined ? null
              : t === "str" ? desescapar(v) : t === "e" ? null : t === "b" ? (v === "1" ? "Sim" : "Não") : Number(v);
            if (x === null || x === "") continue;
            const i = coluna(atributo(c[1], "r") ?? "");
            if (i >= 0 && i < 200) { while (l.length < i) l.push(null); l[i] = x; }
          }
          linhas.push(l);
        }
        return linhas;
      },
    };
  });
  if (!abas.length) throw new Error("A planilha não tem abas para ler.");
  return abas;
}

/** Número de série do Excel para "aaaa-mm-dd". */
export const dataSerie = (n: number) => (n > 0 && n < 2_958_466 ? new Date(Math.round((Math.floor(n) - 25569) * 86_400_000)).toISOString().slice(0, 10) : null);
export const horaSerie = (n: number) => { const m = Math.round((n % 1) * 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
