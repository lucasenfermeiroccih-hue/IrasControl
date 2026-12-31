/** Acesso a dados do NVH. As regras valem no servidor (RLS e gatilhos nvh_*). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useHospitalContext } from "@/hooks/useHospitalContext";
import { fetchAllRows } from "@/lib/fetchAllRows";
import municipiosRj from "./data/municipios-rj.json";
import { normalizar } from "./lib/sinan";
import { juntar, mesmaPessoa, type Leitura, type LinhaLivro, type Livro } from "./lib/livro";
import type { Contas, Filtros } from "./lib/painel";
import type { Amostra, Antirrabico, BuscaAtiva, Carimbo, Config, FichaResumo, Historico, Notificacao, Paciente, PainelDados, SemanaFechada, Tarefa, Transito } from "./types";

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
  nvh_weeks: SemanaFechada; nvh_tasks: Tarefa; nvh_rounds: BuscaAtiva;
}
// a lista não traz as respostas nem a imagem do carimbo: com milhares de fichas pesaria megabytes
const LEVE = "id, hospital_id, patient_id, agravo_id, agravo, cid, arquivo, prazo, data_notificacao, data_sintomas, epi_year, epi_week, detectado_em, detectado_como, setor, status, numero_sinan, enviada_em, recibo, encerrada_em, cancelada_motivo, observacoes, carimbada_em, carimbo_nome:carimbo->>nome, ccih, ccih_nota, ccih_ciente_em, ccih_retorno, created_at";
const ORDEM: Record<keyof Tabelas, [string, boolean]> = {
  nvh_patients: ["nome", true], nvh_notifications: ["data_notificacao", false], nvh_samples: ["created_at", false], nvh_traffic: ["ocorrencia", false],
  nvh_rabies: ["exposicao", false], nvh_weeks: ["fechada_em", false], nvh_tasks: ["vence", true], nvh_rounds: ["data", false],
};

type Linha<K extends keyof Tabelas> = K extends "nvh_notifications" ? FichaResumo : Tabelas[K];
export interface Acesso { admin: boolean; installed: boolean; permissions: string[] }
export function useNvh(ativo = true) {
  const { hospitalId, hospitalName } = useHospitalContext();
  const acesso = useQuery({ queryKey: ["nvh", hospitalId, "acesso"], enabled: ativo && !!hospitalId, queryFn: () => rpc<Acesso>("nvh_my_access", { p_hospital: hospitalId }) });
  const pode = (p: "view" | "edit" | "ccih" | "admin" | "painel") => !!acesso.data?.permissions.includes(`nvh.${p}`);
  return { hospitalId, hospitalName, acesso, pode };
}

export function useLista<K extends keyof Tabelas>(nome: K, ativo = true) {
  const { hospitalId } = useHospitalContext();
  return useQuery({
    queryKey: ["nvh", hospitalId, nome], enabled: ativo && !!hospitalId, staleTime: 30_000,
    queryFn: async () => {
      const [campo, crescente] = ORDEM[nome];
      const q = () => {
        const b = tabela(nome).select(nome === "nvh_notifications" ? LEVE : "*").eq("hospital_id", hospitalId).order(campo, { ascending: crescente });
        return nome === "nvh_weeks" ? b.order("epi_week") : b.order("id");
      };
      try { return await fetchAllRows<Linha<K>>(q); } catch (e) { throw erro(e as { message: string }); }
    },
  });
}
export const buscarFicha = (hospitalId: string, id: string) => ler<Notificacao | null>(tabela("nvh_notifications").select("*").eq("id", id).eq("hospital_id", hospitalId).maybeSingle());
export function useFicha(id?: string) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "ficha", id], enabled: !!id && !!hospitalId, queryFn: () => buscarFicha(hospitalId!, id!) });
}
export function usePacientes() {
  const q = useLista("nvh_patients");
  // o mapa guarda também os excluídos: registro antigo continua mostrando de quem é
  return { ...q, mapa: new Map((q.data ?? []).map((p) => [p.id, p])), ativos: (q.data ?? []).filter((p) => !p.excluido) };
}
/** Dados da unidade: o que o núcleo não configurou vem do cadastro do hospital. */
async function lerConfig(hospitalId: string): Promise<Config> {
  const [c, h] = await Promise.all([
    ler<Config | null>(tabela("nvh_settings").select("*").eq("hospital_id", hospitalId).maybeSingle()),
    ler<{ name: string; cnes: string | null; city: string | null; state: string | null } | null>(tabela("hospitals").select("name, cnes, city, state").eq("id", hospitalId).maybeSingle()).catch(() => null),
  ]);
  const municipio = c?.municipio || h?.city || null, cnes = h?.cnes?.replace(/\D/g, "");
  return { hospital_id: hospitalId, email: null, gal_url: null, ...c, unidade: c?.unidade || h?.name || null, cnes: c?.cnes || (cnes?.length === 7 ? cnes : null), uf: (c?.municipio ? c.uf : h?.state || c?.uf) || "RJ", municipio,
    municipio_ibge: c?.municipio_ibge || (municipiosRj as [string, string][]).find(([m]) => normalizar(m) === normalizar(municipio ?? ""))?.[1] || null };
}
export const lerMeuNome = async (userId: string) => (await ler<{ full_name: string | null } | null>(tabela("profiles").select("full_name").eq("user_id", userId).maybeSingle()))?.full_name ?? "";
export function useConfig() {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "config"], enabled: !!hospitalId, queryFn: () => lerConfig(hospitalId!) });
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
export async function gravarVarios<K extends keyof Tabelas>(nome: K, hospitalId: string, linhas: Partial<Tabelas[K]>[]): Promise<Tabelas[K][]> {
  return linhas.length ? ler<Tabelas[K][]>(tabela(nome).insert(linhas.map((l) => ({ ...l, hospital_id: hospitalId }))).select("*")) : [];
}
export const gravarConfig = (c: Partial<Config> & { hospital_id: string }) => ler<null>(tabela("nvh_settings").upsert(c, { onConflict: "hospital_id" }));
export const gravarCarimbo = (hospitalId: string, userId: string, c: Carimbo) => ler<null>(tabela("nvh_stamps").upsert({ ...c, hospital_id: hospitalId, user_id: userId }, { onConflict: "hospital_id,user_id" }));
export async function reabrirSemana(hospitalId: string, ano: number, semana: number) {
  const r = await ler<unknown[]>(tabela("nvh_weeks").delete().eq("hospital_id", hospitalId).eq("epi_year", ano).eq("epi_week", semana).select("epi_week"));
  if (!r.length) throw new Error("Só quem configura o NVH reabre uma semana.");
}
export const registrarEnvioSemana = (hospitalId: string, ano: number, semana: number, destino: "municipio" | "estado", recibo: string) =>
  rpc<null>("nvh_week_sent", { p_hospital: hospitalId, p_ano: ano, p_semana: semana, p_destino: destino, p_recibo: recibo.trim() || null });
export const excluirBusca = (id: string) => ler<null>(tabela("nvh_rounds").delete().eq("id", id));
export const excluirTarefa = (id: string) => ler<null>(tabela("nvh_tasks").delete().eq("id", id));

// ---- Livro de agravos e de trauma: 20 mil linhas por ano, então busca e conta no servidor
export interface FiltroLivro { ano: number; semana?: number; mes?: number; agravo?: string; evolucao?: string; setor?: string; sexo?: string; internado?: string; chegada?: string; busca?: string; revisar?: boolean; excluidos?: boolean }
export const POR_PAGINA = 100;
function consultaLivro(hospitalId: string, livro: Livro, f: FiltroLivro, opcoes?: object) {
  let q = (tabela("nvh_book").select as unknown as (c: string, o?: object) => Consulta)("*", opcoes).eq("hospital_id", hospitalId).eq("livro", livro).eq("epi_year", f.ano).eq("excluido", !!f.excluidos);
  if (f.semana) q = q.eq("epi_week", f.semana);
  if (f.mes) q = q.gte("data", `${f.ano}-${String(f.mes).padStart(2, "0")}-01`).lt("data", f.mes === 12 ? `${f.ano + 1}-01-01` : `${f.ano}-${String(f.mes + 1).padStart(2, "0")}-01`);
  if (f.agravo) q = q.eq("agravo", f.agravo);
  if (f.evolucao) q = f.evolucao === "-" ? q.is("evolucao", null) : q.eq("evolucao", f.evolucao);
  if (f.setor) q = q.eq("setor", f.setor);
  if (f.sexo) q = q.eq("sexo", f.sexo);
  if (f.internado) q = q.eq("dados->>internado", f.internado);
  if (f.chegada) q = q.eq("dados->>chegada", f.chegada);
  if (f.revisar) q = q.is("data", null);
  const t = (f.busca ?? "").replace(/[%_,()"\\*]/g, " ").trim();
  if (t) q = q.or(/^\d+$/.test(t) ? `prontuario.ilike.${t}%` : `paciente.ilike.%${t}%`);
  return q.order("data", { ascending: false, nullsFirst: true }).order("id");
}
export function useLivro(livro: Livro, f: FiltroLivro, pagina: number) {
  const { hospitalId } = useHospitalContext();
  return useQuery({
    queryKey: ["nvh", hospitalId, "livro", livro, f, pagina], enabled: !!hospitalId, placeholderData: (a) => a,
    queryFn: async () => {
      const r = (await consultaLivro(hospitalId!, livro, f, { count: "exact" }).range(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA - 1)) as Resultado & { count: number | null };
      if (r.error) throw erro(r.error);
      return { linhas: r.data as LinhaLivro[], total: r.count ?? 0 };
    },
  });
}
export async function lerLivro(hospitalId: string, livro: Livro, f: FiltroLivro): Promise<LinhaLivro[]> {
  try { return await fetchAllRows<LinhaLivro>(() => consultaLivro(hospitalId, livro, f)); } catch (e) { throw erro(e as { message: string }); }
}
/** [semana, mês, agravo, total, óbitos] */
export type Contagem = [number, number | null, string, number, number];
export function useResumoLivro(livro: Livro, ano: number) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "resumo", livro, ano], enabled: !!hospitalId, staleTime: 30_000, queryFn: () => rpc<Contagem[]>("nvh_book_summary", { p_hospital: hospitalId, p_livro: livro, p_ano: ano }) });
}
export function usePainelLivro(livro: Livro, de: string, ate: string, filtros: Filtros, ativo: boolean) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "painel", livro, de, ate, filtros], enabled: ativo && !!hospitalId, staleTime: 30_000, placeholderData: (a) => a, queryFn: () => rpc<Contas>("nvh_book_dash", { p_hospital: hospitalId, p_livro: livro, p_de: de, p_ate: ate, p_filtros: filtros }) });
}
/** O que os painéis contam das outras áreas: o servidor já manda sem nada que identifique a pessoa. */
export function usePainelDados(ativo = true) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "painel-dados"], enabled: ativo && !!hospitalId, staleTime: 30_000, queryFn: async (): Promise<PainelDados> => {
    const [d, busca] = await Promise.all([rpc<Omit<PainelDados, "busca">>("nvh_painel_dados", { p_hospital: hospitalId }), rpc<PainelDados["busca"]>("nvh_painel_busca", { p_hospital: hospitalId })]);
    return { ...d, busca };
  } });
}
/** Linhas do livro e do trauma com o mesmo nome (sem ligar para acento) ou o mesmo prontuário. */
export function useLivroDoPaciente(p?: Paciente) {
  const { hospitalId } = useHospitalContext();
  return useQuery({
    queryKey: ["nvh", hospitalId, "livro-paciente", p?.id, p?.nome, p?.prontuario, p?.nascimento], enabled: !!p && !!hospitalId,
    queryFn: async () => {
      // "_" vale por qualquer letra: cobre acento e tira o que tem sentido próprio na consulta
      const nome = p!.nome.normalize("NFC").trim().replace(/[^A-Za-z0-9 ]/g, "_").replace(/[aeiouc]/gi, "_"), pront = (p!.prontuario ?? "").replace(/[^A-Za-z0-9]/g, "");
      const q = tabela("nvh_book").select("*").eq("hospital_id", hospitalId).eq("excluido", false).or(`paciente.ilike.${nome}${pront ? `,prontuario.eq.${pront}` : ""}`).order("data", { ascending: false }).limit(200);
      return (await ler<LinhaLivro[]>(q)).filter((l) => mesmaPessoa(p!, l));
    },
  });
}
export async function gravarLivro(hospitalId: string, dados: Partial<LinhaLivro>, id?: string): Promise<LinhaLivro> {
  const r = id ? await ler<LinhaLivro | null>(tabela("nvh_book").update(dados).eq("id", id).select("*").maybeSingle())
    : await ler<LinhaLivro | null>(tabela("nvh_book").insert({ ...dados, hospital_id: hospitalId, epi_year: 0, epi_week: 1 }).select("*").maybeSingle());
  if (!r) throw new Error("Nada foi gravado: registro não encontrado ou sem permissão.");
  return r;
}
export async function importarLivro(hospitalId: string, livro: Livro, ano: number, leituras: Leitura[], andamento: (feitas: number, total: number) => void) {
  const linhas = juntar(leituras), lote = crypto.randomUUID(), soma = { novas: 0, atualizadas: 0, total: linhas.length };
  for (let i = 0; i < linhas.length; i += 500) {
    const r = await rpc<{ novas: number; atualizadas: number }>("nvh_book_import", { p_hospital: hospitalId, p_livro: livro, p_ano: ano, p_lote: lote, p_linhas: linhas.slice(i, i + 500) });
    soma.novas += r.novas; soma.atualizadas += r.atualizadas;
    andamento(Math.min(i + 500, linhas.length), linhas.length);
  }
  return soma;
}
export interface Lote { lote: string; livro: Livro; linhas: number; quando: string }
export function useLotes(ativo: boolean) {
  const { hospitalId } = useHospitalContext();
  return useQuery({ queryKey: ["nvh", hospitalId, "lotes"], enabled: ativo && !!hospitalId, queryFn: () => rpc<Lote[]>("nvh_book_batches", { p_hospital: hospitalId }) });
}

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
