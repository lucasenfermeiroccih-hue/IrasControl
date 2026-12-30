import { describe, expect, it } from "vitest";
import { limparFundo } from "../lib/carimbo";

/** Papel com sombra (240 → 130) e um retângulo de tinta azul. */
function foto(tinta: boolean) {
  const W = 240, H = 160, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const luz = 240 - (110 * x) / W + ((x * 7 + y * 13) % 5), o = (y * W + x) * 4;
    const t = tinta && x >= 80 && x < 160 && y >= 60 && y < 100 && (x + y) % 6 < 3;
    data.set(t ? [luz * 0.2, luz * 0.25, luz * 0.6, 255] : [luz, luz, luz * 0.97, 255], o);
  }
  return { data, width: W, height: H };
}
const alfa = (p: ReturnType<typeof foto>, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

describe("foto do carimbo", () => {
  it("tira o papel mesmo com sombra, mantém a tinta e corta a sobra", () => {
    const p = foto(true), r = limparFundo(p)!;
    for (const [x, y] of [[3, 3], [236, 3], [120, 20], [236, 156], [200, 80]]) expect(alfa(p, x, y)).toBe(0);
    expect(alfa(p, 84, 60)).toBe(255); // (84+60)%6=0: tinta
    expect(r.x).toBeGreaterThan(70); expect(r.y).toBeGreaterThan(50);
    expect(r.x + r.w).toBeLessThan(170); expect(r.y + r.h).toBeLessThan(110);
    expect(r.w).toBeGreaterThanOrEqual(80); expect(r.h).toBeGreaterThanOrEqual(40);
  });
  it("papel em branco não vira carimbo", () => expect(limparFundo(foto(false))).toBeNull());
});
