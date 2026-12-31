import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthReady } from "./useAuthReady";

/** O que o perfil abre: tudo, só o NVH (técnica) ou NVH e CCIH (coordenação do NVH). */
export type Escopo = "total" | "nvh" | "nvh_ccih";

const so = (roles: string[], ...ok: string[]) => roles.every((r) => ok.includes(r));
/** Quem acumula outro perfil não fica restrito. A mesma regra da técnica vale no banco (nvh_restrito). */
export function escopoDe(roles: string[]): Escopo {
  if (roles.includes("coordinator_nvh") && so(roles, "coordinator_nvh", "nurse_tech_nvh", "viewer")) return "nvh_ccih";
  if (roles.includes("nurse_tech_nvh") && so(roles, "nurse_tech_nvh", "viewer")) return "nvh";
  return "total";
}
const FORA_DA_CCIH = ["/admin", "/super-admin", "/marketplace", "/planos", "/crm", "/tools", "/diagnostico-situacional", "/maternidade"];
const dentro = (caminho: string, base: string) => caminho === base || caminho.startsWith(`${base}/`);
export function podeAbrir(e: Escopo, caminho: string): boolean {
  if (e === "nvh") return dentro(caminho, "/nvh") || dentro(caminho, "/settings/profile");
  if (e === "nvh_ccih") return !FORA_DA_CCIH.some((b) => dentro(caminho, b));
  return true;
}
export const inicioDe = (e: Escopo) => (e === "nvh" ? "/nvh" : "/dashboard");

const chave = (id: string) => `irascontrol-escopo:${id}`;
/** null enquanto não se sabe. O último valor fica guardado para a tela não esperar a cada entrada. */
export function useEscopo(): Escopo | null {
  const { user } = useAuthReady();
  const id = user?.id;
  const q = useQuery({
    queryKey: ["escopo", id], enabled: !!id, staleTime: 5 * 60_000,
    placeholderData: () => { try { return (localStorage.getItem(chave(id!)) as Escopo | null) ?? undefined; } catch { return undefined; } },
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", id!);
      if (error) throw error;
      const e = escopoDe((data ?? []).map((r) => r.role));
      try { localStorage.setItem(chave(id!), e); } catch { /* sem armazenamento: só não acelera a próxima vez */ }
      return e;
    },
  });
  // sem resposta do servidor a tela abre: quem barra os dados é o banco
  return q.data ?? (q.isError ? "total" : null);
}
