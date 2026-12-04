/**
 * Estrutura do ciclo depois de criado (setores e salas), fotos do setor e
 * das ações (antes/depois) e análise de IA.
 */
import { supabase } from "@/integrations/supabase/client";
import { DiagnosisError, lista, nomeSeguro, prepararImagem, rpc, sha256Hex, tabela } from "./api";
import { EVIDENCE_BUCKET } from "./constants";
import type { AiAnalysis, CycleEnvironment, CycleSector, DiagnosisPhoto } from "./types";

// ------------------------------------------------------------------ setores
export interface NovoSetor {
  code: string; name: string; macrogroup?: string | null; environmental_class?: string | null; tags?: string[];
  reference_code?: string | null; sector_id?: string | null; scheduled_on?: string | null; is_pilot?: boolean;
  environments?: NovaSala[];
}
export interface NovaSala { name: string; environment_type: string; domain_codes: string[]; notes?: string | null }
type ItensGerados = { inserted: number; total_items: number } | null;

export const addCycleSectors = (cycleId: string, setores: NovoSetor[]) =>
  rpc<{ added: number; items: ItensGerados }>("diagnosis_add_cycle_sectors", { p_cycle: cycleId, p_sectors: setores });

export const updateCycleSector = (sectorId: string, dados: Partial<Pick<CycleSector,
  "code" | "name" | "macrogroup" | "environmental_class" | "scheduled_on" | "is_pilot" | "tags" | "reference_code">>) =>
  rpc<{ sector: CycleSector; removed_items: number; items: ItensGerados }>("diagnosis_update_cycle_sector",
    { p_cycle_sector: sectorId, p: dados });

export const removeCycleSector = (sectorId: string) => rpc<void>("diagnosis_remove_cycle_sector", { p_cycle_sector: sectorId });

// ------------------------------------------------------------------ salas
export const saveEnvironment = (sala: NovaSala & { id?: string; cycle_sector_id?: string }) =>
  rpc<{ environment: CycleEnvironment; removed_items: number; items: ItensGerados }>("diagnosis_save_environment", { p: sala });

export const removeEnvironment = (id: string) => rpc<void>("diagnosis_remove_environment", { p_environment: id });

/** Domínios do modelo do ciclo (para escolher o que se avalia em cada sala). */
export const listTemplateDomains = (templateId: string) =>
  lista<{ id: string; code: string; name: string; order_index: number }>(
    tabela("diagnosis_domains").select("id, code, name, order_index").eq("template_id", templateId).order("order_index"));

/** "Leito" + 3 a partir de 1 → Leito 01, Leito 02, Leito 03 (para cadastrar salas em série). */
export function nomesEmSerie(prefixo: string, quantidade: number, inicio = 1): string[] {
  const base = prefixo.trim();
  const n = Math.max(0, Math.min(100, Math.floor(quantidade)));
  if (!base || n === 0) return [];
  const casas = String(inicio + n - 1).length < 2 ? 2 : String(inicio + n - 1).length;
  return Array.from({ length: n }, (_, i) => `${base} ${String(inicio + i).padStart(casas, "0")}`);
}

// ------------------------------------------------------------------ fotos
export const listPhotos = (cycleId: string, filtro: { sectorId?: string | null; actionId?: string | null } = {}) => {
  let q = tabela("diagnosis_photos").select("*").eq("cycle_id", cycleId).is("deleted_at", null);
  if (filtro.sectorId) q = q.eq("cycle_sector_id", filtro.sectorId);
  if (filtro.actionId) q = q.eq("action_id", filtro.actionId);
  return lista<DiagnosisPhoto>(q.order("created_at"));
};

export const FOTO_MIME = ["image/jpeg", "image/png", "image/webp"];

/**
 * Envia uma foto ao bucket (já regravada em JPEG, sem EXIF/GPS) e registra.
 * Foto do setor: `sectorId` (+ sala opcional). Antes/depois: `actionId`.
 */
export async function uploadPhoto(args: {
  hospitalId: string; cycleId: string; sectorId: string | null; phase: "setor" | "antes" | "depois";
  actionId?: string | null; environmentId?: string | null; file: File; caption?: string; takenOn?: string | null;
  containsPersonalData?: boolean; maxMb?: number;
}) {
  if (!args.file.type.startsWith("image/")) throw new DiagnosisError("Envie uma foto (JPG, PNG ou WEBP).");
  const file = await prepararImagem(args.file);
  if (!FOTO_MIME.includes(file.type)) throw new DiagnosisError("Formato de foto não aceito: use JPG, PNG ou WEBP.");
  const maxMb = Math.min(args.maxMb ?? 10, 10);
  if (file.size > maxMb * 1024 * 1024) throw new DiagnosisError(`Foto acima de ${maxMb} MB.`);
  const sha = await sha256Hex(await file.arrayBuffer());
  const nome = /\.(jpe?g|png|webp)$/i.test(file.name) ? file.name : `${file.name || "foto"}.jpg`;
  const path = `${args.hospitalId}/${args.cycleId}/${args.sectorId ?? "ciclo"}/fotos/${crypto.randomUUID()}-${nomeSeguro(nome)}`;
  const up = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new DiagnosisError(up.error.message);
  try {
    const res = await rpc<{ ok: boolean; duplicate?: boolean; photo?: DiagnosisPhoto }>("diagnosis_register_photo", {
      p: {
        phase: args.phase, cycle_sector_id: args.sectorId, action_id: args.actionId ?? null,
        cycle_environment_id: args.environmentId ?? null, storage_path: path, file_name: nome, mime_type: file.type,
        size_bytes: file.size, sha256: sha, caption: args.caption ?? null, taken_on: args.takenOn ?? null,
        contains_personal_data: !!args.containsPersonalData,
      },
    });
    if (res.duplicate) await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    return res;
  } catch (e) {
    await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    throw e;
  }
}

export const updatePhoto = (id: string, action: "caption" | "remove" | "release" | "block",
                            dados: { caption?: string | null; cycle_environment_id?: string | null } = {}) =>
  rpc<void>("diagnosis_update_photo", { p_photo: id, p_action: action, p: dados });

/** Baixa a foto como data URL (para o PDF). */
export async function fotoComoDataUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).download(path);
  if (error || !data) throw new DiagnosisError(error?.message ?? "Foto indisponível");
  return await new Promise<string>((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(r.error);
    r.readAsDataURL(data);
  });
}

// ------------------------------------------------------------------ IA
export const listAiAnalyses = (sectorId: string) =>
  lista<AiAnalysis>(tabela("diagnosis_ai_analyses").select("*").eq("cycle_sector_id", sectorId)
    .order("created_at", { ascending: false }).limit(10));

/** Pede à IA a análise do setor frente às normas (a função lê os dados no servidor). */
export async function runAiAnalysis(sectorId: string, incluirFotos = true): Promise<AiAnalysis> {
  const { data, error } = await supabase.functions.invoke("diagnosis-ai-analysis", {
    body: { cycle_sector_id: sectorId, include_photos: incluirFotos },
  });
  if (error) {
    let detalhe = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try { detalhe = ((await ctx.json()) as { error?: string }).error ?? detalhe; } catch { /* corpo não é JSON */ }
    }
    throw new DiagnosisError(detalhe);
  }
  if (!data?.analysis) throw new DiagnosisError((data as { error?: string })?.error ?? "A IA não devolveu a análise");
  return data.analysis as AiAnalysis;
}
