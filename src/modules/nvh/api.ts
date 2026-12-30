/** Acesso a dados do NVH. As regras valem no servidor (RLS e gatilhos nvh_*). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useHospitalContext } from "@/hooks/useHospitalContext";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Amostra, Antirrabico, Carimbo, Config, Historico, Notificacao, Paciente, SemanaFechada, Tarefa, Transito } from "./types";

interface Resultado { data: unknown; error: { message: string; code?: string } | null }
// As tabelas novas ainda não estão nos tipos gerados: um único ponto de conversão.
type Consulta = PromiseLike<Resultado> & Record<string, (...a: unknown[]) => Consulta>;
export const tabela = (nome: string) => (supabase.from as unknown as (t: string) => Consulta).call(supabase, nome);

function erro(e: { message: string; code?: string }): Error {
  if (e.code === "42501" || /row-level security/.test(e.message)) return new Error("Você não tem permissão para esta ação no NVH.");
  if (e.code === "23505") return new Error(/nvh_samples_unica/.test(e.message) ? "Este exame já está cadastrado neste número do GAL." : "Registro repetido.");
  if (e.code === "23514") return new Error("Confira os dados: há uma data ou um campo fora do permitido.");
  return new Error(e.message);
}
async function ler<T>(q: Consulta): Promise<T> {
  const { data, error } = await q;
  if (error) throw erro(error);
  return data as T;
}
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  return ler<T>((supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Consulta).call(supabase, fn, args));
}

export interface Tabelas {
  nvh_patients: Paciente; nvh_notifications: Notificacao; nvh_samples: Amostra; nvh_traffic: Transito; nvh_rabies: Antirrabico;
  nvh_weeks: SemanaFechada; nvh_tasks: Tarefa;
}
const ORDEM: Record<keyof Tabelas, [string, boolean]> = {
  nvh_patients: ["nome", true], nvh_notifications: ["data_notificacao", false], nvh_samples: ["created_at", false], nvh_traffic: ["ocorrencia", false],
  nvh_rabies: ["exposicao", false], nvh_weeks: ["fechada_em", false], nvh_tasks: ["vence", true],
};

export interface Acesso { admin: boolean; installed: boolean; permissions: string[] }
export function useNvh() {
  const { hospitalId, hospitalName } = useHospitalContext();
  const acesso = useQuery({ queryKey: ["nvh", hospitalId, "acesso"], enabled: !!hospitalId, queryFn: () => rpc<Acesso>("nvh_my_access", { p_hospital: hospitalId }) });
  const pode = (p: "view" | "edit" | "ccih" | "admin") => !!acesso.data?.permissions.includes(`nvh.${p}`);
  return { hospitalId, hospitalName, acesso, pode };
}

export function useLista<K extends keyof Tabelas>(nome: K) {
  const { hospitalId } = useHospitalContext();
  return useQuery({
    queryKey: ["nvh", hospitalId, nome], enabled: !!hospitalId, staleTime: 30_000,
    queryFn: async () => {
      const [campo, crescente] = ORDEM[nome];
      const q = () => {
        const b = tabela(nome).select("*").eq("hospital_id", hospitalId).order(campo, { ascending: crescente });
        return nome === "nvh_weeks" ? b.order("epi_week") : b.order("id");
      };
      try { return await fetchAllRows<Tabelas[K]>(q); } catch (e) { throw erro(e as { message: string }); }
    },
  });
}
export function usePacientes() {
  const q = useLista("nvh_patients");
  return { ...q, mapa: new Map((q.data ?? []).map((p) => [p.id, p])) };
}
export function useConfig() {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "config"], enabled: !!hospitalId, queryFn: () => ler<Config | null>(tabela("nvh_settings").select("*").eq("hospital_id", hospitalId).maybeSingle()) });
}
export function useCarimbo() {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "carimbo"], enabled: !!hospitalId, queryFn: () => ler<Carimbo | null>(tabela("nvh_stamps").select("nome, funcao, registro, imagem").eq("hospital_id", hospitalId).maybeSingle()) });
}
export function useHistorico(limite: number) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "historico", limite], enabled: !!hospitalId, queryFn: () => ler<Historico[]>(tabela("nvh_audit_log").select("*").eq("hospital_id", hospitalId).order("id", { ascending: false }).limit(limite)) });
}

/** Cria (sem id) ou altera (com id) e devolve o registro como ficou no banco. */
export async function gravar<K extends keyof Tabelas>(nome: K, hospitalId: string, dados: Partial<Tabelas[K]> & { justificativa?: string }, id?: string): Promise<Tabelas[K]> {
  const r = id
    ? await ler<Tabelas[K] | null>(tabela(nome).update(dados).eq("id", id).select("*").maybeSingle())
    : await ler<Tabelas[K] | null>(tabela(nome).insert({ ...dados, hospital_id: hospitalId }).select("*").maybeSingle());
  if (!r) throw new Error("Nada foi gravado: registro não encontrado ou sem permissão.");
  return r;
}
export const gravarConfig = (c: Partial<Config> & { hospital_id: string }) => ler<null>(tabela("nvh_settings").upsert(c, { onConflict: "hospital_id" }));
export const gravarCarimbo = (hospitalId: string, userId: string, c: Carimbo) => ler<null>(tabela("nvh_stamps").upsert({ ...c, hospital_id: hospitalId, user_id: userId }, { onConflict: "hospital_id,user_id" }));
export async function reabrirSemana(hospitalId: string, ano: number, semana: number) {
  const r = await ler<unknown[]>(tabela("nvh_weeks").delete().eq("hospital_id", hospitalId).eq("epi_year", ano).eq("epi_week", semana).select("epi_week"));
  if (!r.length) throw new Error("Só quem configura o NVH reabre uma semana.");
}
export const excluirTarefa = (id: string) => ler<null>(tabela("nvh_tasks").delete().eq("id", id));

export interface PacienteHospital { id: string; full_name: string; medical_record: string | null; birth_date: string | null; gender: string | null; sector: string | null }
export async function buscarNoHospital(hospitalId: string, termo: string): Promise<PacienteHospital[]> {
  const t = termo.replace(/[%_,()\\]/g, " ").trim();
  if (t.length < 3) return [];
  return ler(tabela("patients").select("id, full_name, medical_record, birth_date, gender, sector").eq("hospital_id", hospitalId).ilike("full_name", `%${t}%`).order("admission_date", { ascending: false }).limit(15));
}

/** Mutação com aviso de erro e atualização de tudo que é do NVH. */
export function useAcao<A, R>(fn: (a: A) => Promise<R>, ok?: string | ((r: R) => string)) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["nvh"] });
      if (ok) toast.success(typeof ok === "function" ? ok(r) : ok);
    },
    onError: (e: Error) => toast.error("Não foi possível concluir", { description: e.message }),
  });
}
