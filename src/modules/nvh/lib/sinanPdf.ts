/** Escreve as respostas (e o carimbo) no PDF oficial do SINAN. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Campo, Carimbo, Desenho, Respostas } from "../types";
import { br } from "./semana";
import { jaImpresso } from "./sinan";

const TINTA = rgb(0.05, 0.1, 0.45);
/** Helvetica padrão só tem WinAnsi: troca o que ela não desenha. */
export const legivel = (s: string) => s.replace(/[\u2010-\u2015]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/\s+/g, " ").replace(/[^\x20-\x7e\u00a0-\u00ff]/g, "").trim();

export interface EntradaPdf { pdf: ArrayBuffer | Uint8Array; desenho: Desenho; respostas: Respostas; observacoes?: string | null; carimbo?: Carimbo | null; unidade?: string | null; carimbadaEm?: string | null }

export async function preencherPdf(e: EntradaPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.load(e.pdf);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const paginas = doc.getPages();
  const escrever = (p: number, texto: string, x: number, y: number, w = 400, tam = 9, fonte: PDFFont = f) => {
    let t = legivel(texto);
    if (!t || !paginas[p]) return;
    let s = tam;
    while (s > 5 && fonte.widthOfTextAtSize(t, s) > w) s -= 0.5;
    while (t.length > 1 && fonte.widthOfTextAtSize(t, s) > w) t = t.slice(0, -1);
    paginas[p].drawText(t, { x, y: paginas[p].getHeight() - y, size: s, font: fonte, color: TINTA });
  };
  const centro = (p: number, t: string, cx: number, y: number, tam = 9) => {
    const s = legivel(t);
    if (s) escrever(p, s, cx - f.widthOfTextAtSize(s, tam) / 2, y, 60, tam);
  };
  /** Um caractere por casa. Se não couber, distribui por igual no mesmo espaço (nunca corta). */
  const casas = (p: number, t: string, xs: number[], y: number) => {
    const a = xs[0], passo = (xs[xs.length - 1] - a) / Math.max(1, t.length - 1);
    [...t].forEach((ch, i) => centro(p, ch, t.length <= xs.length ? xs[i] : a + passo * i, y));
  };
  const caixa = (p: number, t: string, [cx, cy]: [number, number], par?: number) => {
    if (par !== undefined) { casas(p, t.padStart(2, "0"), [cx, par], cy + 3.2); return; }
    centro(p, t.slice(0, 3), cx, cy + 3.2, t.length > 1 ? 7.5 : 9);
  };
  const digitos = (s: string) => s.replace(/\D/g, "");

  for (const c of e.desenho.campos) {
    const v = e.respostas[c.id]?.trim() ?? "";
    if (v && !jaImpresso(e.desenho.id, c)) escreverCampo(c, v);
    for (const i of c.itens ?? []) { const r = e.respostas[i.id]?.trim(); if (r) caixa(c.p, r, i.caixa, i.par); }
    for (const x of c.extras ?? []) {
      const r = e.respostas[x.id]?.trim();
      if (!r) continue;
      if (x.casas) {
        const d = /^\d{4}-\d{2}-\d{2}$/.test(r) ? digitos(br(r)) : r.replace(/[\s./-]/g, "");
        casas(c.p, d, x.casas, x.y - 2);
      } else escrever(c.p, /^\d{4}-\d{2}-\d{2}$/.test(r) ? br(r) : r, x.x ?? 0, x.y, x.w, 8);
    }
  }
  function escreverCampo(c: Campo, v: string) {
    if (c.tipo === "data") {
      const d = digitos(br(v));
      if (c.casas && d.length === 8) casas(c.p, c.casas.length >= 8 ? d : d.slice(0, 4) + d.slice(6), c.casas, (c.yc ?? c.y ?? 0) - 2);
      else escrever(c.p, br(v) || v, c.x ?? 0, c.y ?? 0, c.w);
    } else if (c.tipo === "idade") {
      if (c.casas) casas(c.p, v.padStart(c.casas.length, "0"), c.casas, (c.yc ?? 0) - 2);
      else escrever(c.p, v, c.x ?? 0, c.y ?? 0, 30);
      const u = e.respostas[`${c.id}_u`];
      if (u && c.caixa) caixa(c.p, u, c.caixa);
    } else if (c.tipo === "opcao" && c.caixa) caixa(c.p, v, c.caixa, c.par);
    else if (c.casas) {
      const so = c.comum === "cns" || c.comum === "cep" || c.comum === "telefone" ? digitos(v) : v.replace(/\s/g, "");
      // celular (11 números) em ficha com 10 casas: DDD na primeira
      if (c.comum === "telefone" && so.length === 11 && c.casas.length === 10) {
        centro(c.p, so.slice(0, 2), c.casas[0], (c.yc ?? 0) - 2, 8);
        casas(c.p, so.slice(2), c.casas.slice(1), (c.yc ?? 0) - 2);
      } else if (so.length <= c.casas.length) casas(c.p, so, c.casas, (c.yc ?? 0) - 2);
      else escrever(c.p, v, c.casas[0] - 4, (c.yc ?? 0) - 2, c.casas[c.casas.length - 1] - c.casas[0] + 10);
    } else escrever(c.p, v, c.x ?? 0, c.y ?? 0, c.w);
  }

  // observações: quebra nas linhas pautadas; sem pauta (ou sem espaço), folha anexa
  const obs = (e.observacoes ?? "").trim();
  if (obs) {
    const o = e.desenho.observacoes;
    const partes = quebrar(obs, f, 9, o?.w ?? 480);
    if (o && partes.length <= o.linhas.length) partes.forEach((l, i) => escrever(o.p, l, o.x, o.linhas[i] - 3, o.w));
    else {
      const linhas = quebrar(obs, f, 10, 495);
      const nome = e.respostas[e.desenho.campos.find((c) => c.comum === "paciente_nome")?.id ?? ""] ?? "";
      let pg: PDFPage | null = null, y = 0;
      for (const l of linhas) {
        if (!pg || y > 780) {
          pg = doc.addPage([595, 842]); y = 90;
          pg.drawText("Informações complementares e observações (folha anexa)", { x: 50, y: 790, size: 11, font: fb });
          pg.drawText(legivel(`Paciente: ${nome}`), { x: 50, y: 774, size: 9, font: f });
        }
        pg.drawText(legivel(l), { x: 50, y: 842 - y, size: 10, font: f, color: TINTA }); y += 14;
      }
    }
  }

  if (e.carimbo) {
    const k = e.desenho.carimbo;
    const p = k?.p ?? e.desenho.paginas.length - 1;
    const pagina = paginas[p];
    const H = pagina.getHeight(), W = pagina.getWidth();
    const linha2 = [e.carimbo.funcao, e.carimbo.registro].filter(Boolean).join(" · ");
    const img = e.carimbo.imagem ? await embutir(doc, e.carimbo.imagem) : null;
    const bloco = (x: number, base: number, largura: number, altura: number) => {
      // base = linha de baixo do espaço (origem no alto)
      if (img) {
        const s = Math.min(largura / img.width, altura / img.height);
        pagina.drawImage(img, { x: x + (largura - img.width * s) / 2, y: H - base, width: img.width * s, height: img.height * s });
      } else {
        escrever(p, e.carimbo!.nome, x, base - 11, largura, 7.5, fb);
        escrever(p, linha2, x, base - 5, largura, 6);
      }
    };
    if (k) {
      if (k.unidade && e.unidade) escrever(p, e.unidade, k.unidade[0], k.unidade[1] + 11, 330, 8);
      if (k.nome) escrever(p, e.carimbo.nome, k.nome[0], k.nome[1] + 11, (k.funcao?.[0] ?? W) - k.nome[0] - 8, 8);
      if (k.funcao) escrever(p, linha2, k.funcao[0], k.funcao[1] + 11, (k.assinatura[0] > k.funcao[0] ? k.assinatura[0] : W - 30) - k.funcao[0] - 8, 7.5);
      // a foto passa um pouco do quadro, como um carimbo de verdade: em 22 pontos não se lê
      const y = k.assinatura[1], larg = Math.min(150, W - k.assinatura[0] - (img ? 22 : 34));
      if (img) bloco(k.assinatura[0], Math.min(y + 22, H - 6), larg, 34); else bloco(k.assinatura[0], y + 18, larg, 22);
    } else bloco(W - 200, H - 4, 170, 20); // ficha sem quadro de assinatura: rodapé
  }
  doc.setTitle("Ficha SINAN");
  doc.setProducer("IRASControl");
  return doc.save();
}

export async function embutir(doc: PDFDocument, dataUrl: string) {
  const bytes = Uint8Array.from(atob(dataUrl.split(",")[1] ?? ""), (c) => c.charCodeAt(0));
  return dataUrl.startsWith("data:image/png") ? doc.embedPng(bytes) : doc.embedJpg(bytes);
}

export function quebrar(texto: string, f: PDFFont, tam: number, w: number): string[] {
  const out: string[] = [];
  for (const par of texto.split(/\n+/)) {
    let l = "";
    for (const pal of legivel(par).split(" ")) {
      const t = l ? `${l} ${pal}` : pal;
      if (l && f.widthOfTextAtSize(t, tam) > w) { out.push(l); l = pal; } else l = t;
    }
    if (l) out.push(l);
  }
  return out;
}

export async function baixarFichaOficial(arquivo: string): Promise<ArrayBuffer> {
  const r = await fetch(`${import.meta.env.BASE_URL}sinan/${arquivo}.pdf`);
  if (!r.ok) throw new Error("Não foi possível abrir o PDF oficial da ficha");
  return r.arrayBuffer();
}
