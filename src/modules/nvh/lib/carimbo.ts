/** Foto do carimbo: tira o papel, corta a sobra e devolve um PNG leve. */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
export interface Recorte { x: number; y: number; w: number; h: number }

const GRADE = 12;
/** Deixa transparente o papel (mesmo com sombra) e mantém a tinta. Altera `p` e devolve onde há tinta. */
export function limparFundo(p: Pixels): Recorte | null {
  const { data, width: W, height: H } = p;
  const gx = Math.min(GRADE, W), gy = Math.min(GRADE, H);
  // cor do papel em cada pedaço da foto: o tom claro que predomina ali
  const papel = [0, 1, 2].map((canal) => {
    const g = new Float32Array(gx * gy);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const hist = new Uint32Array(256); let n = 0;
      for (let y = Math.floor((j * H) / gy); y < Math.floor(((j + 1) * H) / gy); y++)
        for (let x = Math.floor((i * W) / gx); x < Math.floor(((i + 1) * W) / gx); x++) { hist[data[(y * W + x) * 4 + canal]]++; n++; }
      let v = 255, acima = hist[255];
      while (v > 1 && acima < n * 0.15) acima += hist[--v];
      g[j * gx + i] = v;
    }
    return g;
  });
  const noPapel = (g: Float32Array, x: number, y: number) => {
    const fx = Math.max(0, Math.min(gx - 1, ((x + 0.5) * gx) / W - 0.5)), fy = Math.max(0, Math.min(gy - 1, ((y + 0.5) * gy) / H - 0.5));
    const i = Math.floor(fx), j = Math.floor(fy), i2 = Math.min(gx - 1, i + 1), j2 = Math.min(gy - 1, j + 1), a = fx - i, b = fy - j;
    return (g[j * gx + i] * (1 - a) + g[j * gx + i2] * a) * (1 - b) + (g[j2 * gx + i] * (1 - a) + g[j2 * gx + i2] * a) * b;
  };
  const linhas = new Uint32Array(H), colunas = new Uint32Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    let menor = 1;
    for (let c = 0; c < 3; c++) menor = Math.min(menor, data[o + c] / Math.max(1, noPapel(papel[c], x, y)));
    const t = Math.max(0, Math.min(1, (1 - menor - 0.16) / 0.24));
    data[o + 3] = Math.round(255 * t * t * (3 - 2 * t));
    if (data[o + 3] > 128) { linhas[y]++; colunas[x]++; }
  }
  // poeira isolada não conta como borda do carimbo
  const faixa = (v: Uint32Array, minimo: number) => { let a = 0, b = v.length - 1; while (a <= b && v[a] < minimo) a++; while (b >= a && v[b] < minimo) b--; return [a, b]; };
  const [y1, y2] = faixa(linhas, Math.max(2, W * 0.004)), [x1, x2] = faixa(colunas, Math.max(2, H * 0.004));
  if (y2 < y1 || x2 < x1) return null;
  const m = Math.round(Math.max(W, H) * 0.01);
  const x = Math.max(0, x1 - m), y = Math.max(0, y1 - m);
  return { x, y, w: Math.min(W, x2 + m + 1) - x, h: Math.min(H, y2 + m + 1) - y };
}

const tela = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** `giro` em quartos de volta. PNG que já tem fundo transparente não passa pela limpeza. */
export async function prepararCarimbo(foto: Blob, { giro = 0, limpar = true } = {}): Promise<string> {
  if (!foto.type.startsWith("image/")) throw new Error("Escolha uma foto ou imagem");
  const bmp = await createImageBitmap(foto).catch(() => { throw new Error("Não consegui abrir esta imagem. Use JPG ou PNG"); });
  const s = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), w = bmp.width * s, h = bmp.height * s;
  let c = giro % 2 ? tela(h, w) : tela(w, h);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.translate(c.width / 2, c.height / 2); g.rotate((giro * Math.PI) / 2); g.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  if (limpar) {
    const p = g.getImageData(0, 0, c.width, c.height);
    let transparente = false;
    for (let i = 3; i < p.data.length; i += 4) if (p.data[i] < 250) { transparente = true; break; }
    if (!transparente) {
      const r = limparFundo(p);
      if (!r) throw new Error("Não achei o carimbo na foto. Chegue mais perto, com boa luz");
      g.putImageData(p, 0, 0);
      const corte = tela(r.w, r.h); corte.getContext("2d")!.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); c = corte;
    }
  }
  for (const max of [700, 520, 400, 300]) {
    const e = Math.min(1, max / Math.max(c.width, c.height)), f = tela(c.width * e, c.height * e), k = f.getContext("2d")!;
    k.imageSmoothingQuality = "high"; k.drawImage(c, 0, 0, f.width, f.height);
    const u = f.toDataURL("image/png"); if (u.length <= 390_000) return u;
  }
  throw new Error("Imagem muito pesada: fotografe só o carimbo");
}
