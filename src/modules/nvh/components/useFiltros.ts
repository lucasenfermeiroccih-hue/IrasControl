import { useSearchParams } from "react-router-dom";

/** Filtros guardados no endereço: dá para voltar à tela, ou mandar o link, com o mesmo recorte. */
export function useFiltros() {
  const [sp, setSp] = useSearchParams();
  const v = (k: string) => sp.get(k) ?? "";
  const set = (x: Record<string, string>) => setSp((a) => { const n = new URLSearchParams(a); for (const [k, y] of Object.entries(x)) if (y) n.set(k, y); else n.delete(k); return n; }, { replace: true });
  return { v, set, um: (k: string) => (y: string) => set({ [k]: y }) };
}
