/** Preenche a ficha estadual em papel (Notificação de Acidente de Trânsito, SES-RJ). */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import caixas from "../data/transito-caixas.json";
import type { Carimbo, Config, Paciente, Transito } from "../types";
import { embutir, legivel, quebrar } from "./sinanPdf";
import { nomeDaOpcao, numeroDaOpcao, respostasSivs, ufDoCodigo } from "./sivs";

const TINTA = rgb(0.05, 0.1, 0.45);
const CAIXAS = caixas as unknown as Record<string, { p: number; o: Record<string, [number, number]> }>;
type Lugar = [p: number, x: number, y: number, w: number];

export async function preencherTransito(e: { pdf: ArrayBuffer | Uint8Array; acidente: Pick<Transito, "dados" | "ocorrencia" | "atendimento">; paciente: Paciente; config: Config | null; carimbo?: Carimbo | null; hoje: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.load(e.pdf);
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const pgs = doc.getPages();
  const v = respostasSivs(e.acidente, e.paciente, e.config, e.carimbo ? { nome: e.carimbo.nome, funcao: [e.carimbo.funcao, e.carimbo.registro].filter(Boolean).join(" · ") } : null, e.hoje);
  const escrever = ([p, x, y, w]: Lugar, texto?: string | null, tam = 9) => {
    let t = legivel(texto ?? "");
    if (!t) return;
    let s = tam;
    while (s > 5 && f.widthOfTextAtSize(t, s) > w) s -= 0.5;
    while (t.length > 1 && f.widthOfTextAtSize(t, s) > w) t = t.slice(0, -1);
    pgs[p].drawText(t, { x, y: pgs[p].getHeight() - y, size: s, font: f, color: TINTA });
  };
  /** dd.mm.aaaa nos três espaços entre as barras (x = centro de cada um). */
  const data = (p: number, y: number, xs: [number, number, number], s?: string) => s?.split(".").forEach((t, i) => escrever([p, xs[i] - f.widthOfTextAtSize(t, 9) / 2, y, 40], t));
  const g = (k: string) => (v[k] === "-oth-" ? undefined : v[k]);

  for (const [cod, c] of Object.entries(CAIXAS)) {
    const marcadas = cod === "185X3839" ? Object.keys(c.o).filter((m) => v[`${cod}${m}`]) : v[cod] ? [numeroDaOpcao(cod, v[cod]!)] : [];
    for (const m of marcadas) {
      const o = c.o[m];
      if (o) pgs[c.p].drawText("X", { x: o[0] - fb.widthOfTextAtSize("X", 9) / 2, y: pgs[c.p].getHeight() - o[1] - 3.2, size: 9, font: fb, color: TINTA });
    }
  }
  data(0, 171, [93, 117, 152], v["181X2473"]); data(0, 200.5, [423, 452, 492], v["181X2488"]); data(0, 308, [76, 101, 131], v["182X2556"]);
  data(0, 783, [203, 234, 274], v["185X2579"]); data(1, 587, [178, 210, 242], v["185X2605"]);
  const textos: [Lugar, string | undefined][] = [
    [[0, 178, 171, 42], ufDoCodigo(v["181X2484"])], [[0, 228, 171, 115], e.config?.municipio ?? undefined], [[0, 350, 171, 192], v["181X2486"]],
    [[0, 67, 200, 78], v["181X2487"]], [[0, 153, 200, 250], nomeDaOpcao("181X2607", v["181X2607"])],
    [[0, 67, 264, 232], v["182X2554"]], [[0, 308, 264, 234], v["182X2555"]], [[0, 236, 283, 60], v["182X2557"]], [[0, 262, 424, 278], v["182X2563"]],
    [[0, 67, 495, 36], ufDoCodigo(v["183X2564"]) ?? e.paciente.uf ?? undefined], [[0, 110, 495, 162], e.paciente.municipio ?? undefined], [[0, 281, 495, 134], v["183X2566"]],
    [[0, 67, 529, 225], v["183X2568"]], [[0, 301, 529, 240], v["183X2569"]], [[0, 94, 621, 88], v["184X2570other"]], [[0, 392, 627, 105], v["184X2571other"]], [[0, 364, 741, 140], v["185X2577other"]],
    [[0, 103, 711, 288], v["185X2576"] === "-oth-" ? v["185X2576other"] : nomeDaOpcao("185X2576", v["185X2576"])?.replace(/^\d+- /, "")],
    [[0, 67, 779, 110], v["185X2578"]], [[0, 67, 818, 84], v["185X2581"]], [[0, 157, 818, 200], v["185X2582"]], [[0, 366, 818, 176], v["185X2583"]],
    [[1, 67, 171, 140], nomeDaOpcao("185X2584", g("185X2584"))], [[1, 214, 171, 166], v["185X2585"]], [[1, 96, 401, 160], v["185X2591other"]],
    [[1, 67, 667, 232], v["186X2620"]], [[1, 310, 667, 230], v["186X2621"]], [[1, 67, 695, 300], v["186X2622"]], [[1, 67, 727, 236], v["186X2623"]], [[1, 310, 727, 230], v["186X2624"]],
  ];
  for (const [l, t] of textos) escrever(l, t);
  quebrar(v["185X2604"] ?? "", f, 9, 470).slice(0, 8).forEach((l, i) => escrever([1, 67, 473 + i * 13, 474], l));
  if (e.carimbo?.imagem) {
    const img = await embutir(doc, e.carimbo.imagem), s = Math.min(150 / img.width, 28 / img.height), H = pgs[1].getHeight();
    pgs[1].drawImage(img, { x: 385, y: H - 701, width: img.width * s, height: img.height * s });
  }
  doc.setTitle("Notificação de acidente de trânsito");
  return doc.save();
}
export async function baixarFichaTransito(): Promise<ArrayBuffer> {
  const r = await fetch(`${import.meta.env.BASE_URL}transito/ficha-ses-rj.pdf`);
  if (!r.ok) throw new Error("Não foi possível abrir a ficha do estado");
  return r.arrayBuffer();
}
