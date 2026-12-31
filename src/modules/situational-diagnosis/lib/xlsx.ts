/**
 * Gerador mínimo de planilhas .xlsx (OOXML) sobre o fflate, sem dependência
 * nova. Cada aba recebe linhas; a primeira é tratada como cabeçalho (negrito).
 * Textos vão como "inline strings", números como números; tudo escapado.
 */
import { strToU8, zipSync } from "fflate";

/** `dia` ("aaaa-mm-dd") e `hora` ("hh:mm") saem como data e hora do Excel, que ordena e filtra. */
export type Celula = string | number | null | undefined | { dia: string } | { hora: string };
export interface Aba { nome: string; linhas: Celula[][]; larguras?: number[] }

// caracteres de controle proibidos em XML 1.0 (mantém \t \n \r)
// eslint-disable-next-line no-control-regex
const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function escaparXml(s: string): string {
  return s.replace(CONTROLE, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function colunaLetra(i: number): string {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Nome de aba válido no Excel: até 31 caracteres, sem []:*?/\ e único. */
export function nomesDeAba(nomes: string[]): string[] {
  const usados = new Set<string>();
  return nomes.map((n, i) => {
    const base = (n.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim() || `Aba ${i + 1}`).slice(0, 31);
    let nome = base;
    let k = 2;
    while (usados.has(nome.toLowerCase())) {
      const suf = ` (${k++})`;
      nome = base.slice(0, 31 - suf.length) + suf;
    }
    usados.add(nome.toLowerCase());
    return nome;
  });
}

const serie = (v: { dia: string } | { hora: string }) => "dia" in v ? Date.parse(`${v.dia}T00:00:00Z`) / 86_400_000 + 25569
  : (([h, m]) => (h * 60 + m) / 1440)(v.hora.split(":").map(Number));

function celula(v: Celula, ref: string, cabecalho: boolean): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "object") return `<c r="${ref}" s="${"dia" in v ? 2 : 3}"><v>${serie(v)}</v></c>`;
  const s = cabecalho ? ' s="1"' : "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return `<c r="${ref}"${s}><v>${v}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${escaparXml(String(v))}</t></is></c>`;
}

function planilha(a: Aba): string {
  const maxCol = a.linhas.reduce((m, l) => Math.max(m, l.length), 0);
  const larguras = Array.from({ length: maxCol }, (_, i) => {
    if (a.larguras?.[i]) return a.larguras[i];
    const maior = a.linhas.reduce((m, l) => Math.max(m, (typeof l[i] === "object" && l[i] ? 10 : String(l[i] ?? "").length)), 0);
    return Math.min(60, Math.max(8, maior + 2));
  });
  const cols = maxCol ? `<cols>${larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
  const linhas = a.linhas.map((l, r) =>
    `<row r="${r + 1}">${l.map((v, c) => celula(v, `${colunaLetra(c)}${r + 1}`, r === 0)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${a.linhas.length ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ""}${cols}<sheetData>${linhas}</sheetData></worksheet>`;
}

export function criarXlsx(abas: Aba[]): Uint8Array {
  const lista = abas.length ? abas : [{ nome: "Planilha", linhas: [] }];
  const nomes = nomesDeAba(lista.map((a) => a.nome));
  const arquivos: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lista.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${escaparXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lista.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${lista.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="20" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
  };
  lista.forEach((a, i) => { arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(planilha(a)); });
  return zipSync(arquivos, { level: 6 });
}

export const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Dispara o download de bytes no navegador. */
export function baixar(bytes: Uint8Array | Blob, nome: string, mime = MIME_XLSX) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
