/**
 * Acesso a dados do Diagnóstico Situacional. As tabelas do módulo ainda não
 * estão nos tipos gerados do Supabase; por isso o acesso passa por estes
 * auxiliares tipados à mão. Toda regra crítica é conferida no servidor
 * (funções diagnosis_*); aqui só se chama e se trata o retorno.
 */
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { EVIDENCE_BUCKET, EVIDENCE_EXT, EVIDENCE_MIME } from "./constants";
import type {
  ActionPlan, Alert, Cycle, CycleEnvironment, CycleMember, CycleRequirement, CycleSector, Evidence, Metrics,
  Response, Risk, Template, TemplateSector,
} from "./types";

interface Resultado<T> { data: T | null; error: { message: string; code?: string } | null }
// O cliente tipado não conhece as tabelas novas: um único ponto de conversão.
type Consulta = PromiseLike<Resultado<unknown>> & Record<string, (...a: unknown[]) => Consulta>;
export const tabela = (nome: string) => (supabase.from as unknown as (t: string) => Consulta)(nome);
const rpcBruto = (fn: string, args?: Record<string, unknown>) =>
  (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => PromiseLike<Resultado<unknown>>)(fn, args);

export class DiagnosisError extends Error {
  constructor(message: string, public code?: string, public details?: string[]) { super(message); }
}

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpcBruto(fn, args);
  if (error) throw new DiagnosisError(error.message, error.code);
  return data as T;
}

export async function lista<T>(q: Consulta): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new DiagnosisError(error.message, error.code);
  return (data ?? []) as T[];
}

export async function um<T>(q: Consulta): Promise<T | null> {
  const { data, error } = await q;
  if (error) throw new DiagnosisError(error.message, error.code);
  return (data ?? null) as T | null;
}

// ------------------------------------------------------------------ acesso
export interface Access {
  member: boolean; admin: boolean; installed?: boolean; permissions: string[];
  roles: { cycle_id: string; role: string; cycle_sector_id: string | null }[];
}
export const getAccess = (hospitalId: string, cycleId?: string | null) =>
  rpc<Access>("diagnosis_my_access", { p_hospital: hospitalId, p_cycle: cycleId ?? null });
export const installModule = (hospitalId: string) => rpc<string>("diagnosis_install_module", { p_hospital: hospitalId });
export const getInstallation = (hospitalId: string) =>
  um<{ id: string; is_active: boolean; settings: Record<string, unknown> }>(
    tabela("diagnosis_module_installations").select("id, is_active, settings").eq("hospital_id", hospitalId).maybeSingle());
export async function updateSettings(hospitalId: string, settings: Record<string, unknown>) {
  const { error } = await tabela("diagnosis_module_installations").update({ settings }).eq("hospital_id", hospitalId);
  if (error) throw new DiagnosisError(error.message, error.code);
}
export interface Person { user_id: string; full_name: string; email: string | null }
export const listPeople = (hospitalId: string) => rpc<Person[]>("diagnosis_hospital_people", { p_hospital: hospitalId });

// ------------------------------------------------------------------ modelos
export const listTemplates = () =>
  lista<Template>(tabela("diagnosis_templates").select("*").order("code").order("version", { ascending: false }));
export const listTemplateSectors = (templateId: string) =>
  lista<TemplateSector>(tabela("diagnosis_template_sectors").select("*").eq("template_id", templateId).order("order_index"));
export async function getTemplateContent(templateId: string) {
  const [domains, requirements, groups] = await Promise.all([
    lista<{ id: string; code: string; name: string; order_index: number }>(
      tabela("diagnosis_domains").select("id, code, name, order_index").eq("template_id", templateId).order("order_index")),
    fetchAllRows<{ id: string; code: string; domain_id: string; subdomain: string | null; question: string; criticality: string;
                   weight: number; evidence_required: boolean; applicability_code: string | null; layer: string; is_active: boolean;
                   how_to_verify: string | null; expected_evidence: string | null; method: string | null; reference: string | null }>(
      () => tabela("diagnosis_requirements").select("*").eq("template_id", templateId).order("order_index").order("code")),
    lista<{ code: string; description: string | null; rule: Record<string, unknown> }>(
      tabela("diagnosis_applicability_groups").select("code, description, rule").eq("template_id", templateId).order("code")),
  ]);
  return { domains, requirements, groups };
}
export interface ImportReport {
  ok: boolean; errors: string[]; template_id?: string; code?: string; version?: number; published?: boolean;
  template?: string;
  domains?: { inserted: number; updated: number; ignored: number };
  sectors?: { inserted: number; updated: number; ignored: number };
  applicability_groups?: { inserted: number; updated: number; ignored: number };
  requirements?: { inserted: number; updated: number; ignored: number };
  totals?: { domains: number; sectors: number; requirements: number; applicability_groups: number; sector_requirement_pairs: number };
}
export const importTemplate = (payload: unknown, hospitalId: string | null, publish = true) =>
  rpc<ImportReport>("diagnosis_import_template", { p_payload: payload, p_hospital: hospitalId, p_publish: publish });
export const copyTemplate = (templateId: string, hospitalId: string | null) =>
  rpc<string>("diagnosis_copy_template", { p_template: templateId, p_hospital: hospitalId });
export const setTemplateStatus = (templateId: string, status: "published" | "retired") =>
  rpc<void>("diagnosis_set_template_status", { p_template: templateId, p_status: status });

// ------------------------------------------------------------------ ciclos
export const listCycles = (hospitalId: string) =>
  lista<Cycle>(tabela("diagnosis_cycles").select("*").eq("hospital_id", hospitalId).order("created_at", { ascending: false }));
export const getCycle = (cycleId: string) => um<Cycle>(tabela("diagnosis_cycles").select("*").eq("id", cycleId).maybeSingle());
export const listCycleSectors = (cycleId: string) =>
  lista<CycleSector>(tabela("diagnosis_cycle_sectors").select("*").eq("cycle_id", cycleId).order("name"));
export const listEnvironments = (cycleId: string) =>
  lista<CycleEnvironment>(tabela("diagnosis_cycle_environments").select("*").eq("cycle_id", cycleId).order("name"));
export const listMembers = (cycleId: string) =>
  lista<CycleMember>(tabela("diagnosis_cycle_members").select("*").eq("cycle_id", cycleId));
export async function addMember(m: { hospital_id: string; cycle_id: string; user_id: string; role: string; cycle_sector_id: string | null }) {
  const { error } = await tabela("diagnosis_cycle_members").insert(m);
  if (error) throw new DiagnosisError(error.message, error.code);
}
export async function removeMember(id: string) {
  const { error } = await tabela("diagnosis_cycle_members").delete().eq("id", id);
  if (error) throw new DiagnosisError(error.message, error.code);
}
export interface NewCyclePayload {
  hospital_id: string; template_id: string; code: string; name: string; objective?: string; description?: string;
  starts_on?: string | null; ends_on?: string | null; shifts: string[]; sampling: Record<string, unknown>;
  schedule: { sector_code: string; date: string; note?: string }[]; previous_cycle_id?: string | null;
  sectors: { code: string; name: string; macrogroup?: string | null; environmental_class?: string | null; tags?: string[];
             services?: string[]; sector_id?: string | null; scheduled_on?: string | null; is_pilot?: boolean;
             environments?: { name: string; environment_type: string }[] }[];
  members: { user_id: string; role: string; sector_code?: string | null }[];
}
export const createCycle = (p: NewCyclePayload) => rpc<string>("diagnosis_create_cycle", { p });
export const setCycleStatus = (cycleId: string, status: string, note?: string) =>
  rpc<{ status: string; items: { total_items: number; inserted: number } | null }>(
    "diagnosis_set_cycle_status", { p_cycle: cycleId, p_status: status, p_note: note ?? null });
export const generateItems = (cycleId: string) => rpc<{ inserted: number; total_items: number }>("diagnosis_generate_items", { p_cycle: cycleId });

// ------------------------------------------------------------------ itens
export const listCycleRequirements = (cycleId: string) =>
  fetchAllRows<CycleRequirement>(() => tabela("diagnosis_cycle_requirements").select("*").eq("cycle_id", cycleId)
    .order("domain_order").order("order_index").order("code"));
export const listResponses = (cycleId: string, sectorId?: string | null) =>
  fetchAllRows<Response>(() => {
    let q = tabela("diagnosis_responses").select("*").eq("cycle_id", cycleId);
    if (sectorId) q = q.eq("cycle_sector_id", sectorId);
    return q.order("id");
  });

export interface SaveResponsePayload {
  response_id: string; status: string | null; finding?: string | null; na_justification?: string | null;
  impact?: number | null; probability?: number | null; urgency?: number | null; immediate_risk?: boolean;
  immediate_risk_justification?: string | null; immediate_action?: string | null; shift?: string | null;
  submit?: boolean; expected_version?: number; mutation_id?: string;
}
export interface SaveResponseResult {
  ok: boolean; response?: Response; replayed?: boolean; errors?: string[]; conflict?: boolean; current?: Response;
}
export const saveResponse = (p: SaveResponsePayload) => rpc<SaveResponseResult>("diagnosis_save_response", { p });
export const submitSector = (sectorId: string) =>
  rpc<{ ok: boolean; errors?: string[]; submitted?: number }>("diagnosis_submit_sector", { p_cycle_sector: sectorId });
export const reviewResponse = (p: { response_id: string; decision: "approved" | "returned" | "reclassified"; comment?: string;
  new_status?: string; justification?: string }) => rpc<{ ok: boolean }>("diagnosis_review_response", { p });
export const batchApprove = (ids: string[]) => rpc<{ approved: number; skipped: number }>("diagnosis_review_batch_approve", { p_ids: ids });
export const validateSector = (p: { cycle_sector_id: string; decision: "accepted" | "contested" | "pending"; statement?: string;
  strengths?: string; counter_evidence?: string; p0_acknowledged?: boolean }) => rpc<{ ok: boolean }>("diagnosis_validate_sector", { p });
export const listReviews = (cycleId: string) =>
  lista<{ id: string; response_id: string; reviewer_id: string; decision: string; comment: string | null; previous_status: string | null;
          new_status: string | null; justification: string | null; created_at: string }>(
    tabela("diagnosis_reviews").select("*").eq("cycle_id", cycleId).order("created_at", { ascending: false }));
export const listValidations = (cycleId: string) =>
  lista<{ id: string; cycle_sector_id: string; manager_id: string; decision: string; statement: string | null; strengths: string | null;
          counter_evidence: string | null; p0_acknowledged: boolean; created_at: string }>(
    tabela("diagnosis_validations").select("*").eq("cycle_id", cycleId).order("created_at", { ascending: false }));

// ------------------------------------------------------------------ evidências
export const listEvidences = (cycleId: string, sectorId?: string | null) => {
  let q = tabela("diagnosis_evidences").select("*").eq("cycle_id", cycleId).is("deleted_at", null);
  if (sectorId) q = q.eq("cycle_sector_id", sectorId);
  return lista<Evidence>(q.order("created_at"));
};

export async function sha256Hex(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const nomeSeguro = (nome: string) =>
  nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").slice(-80);

export function validarArquivo(f: { name: string; type: string; size: number }, maxMb: number): string | null {
  if (!(EVIDENCE_MIME as readonly string[]).includes(f.type)) return "Tipo de arquivo não permitido (use foto, PDF, Word, Excel ou texto).";
  if (!EVIDENCE_EXT.test(f.name)) return "Extensão de arquivo não permitida.";
  if (f.size <= 0) return "Arquivo vazio.";
  if (f.size > maxMb * 1024 * 1024) return `Arquivo acima do limite de ${maxMb} MB.`;
  return null;
}

/**
 * Fotos são regravadas em JPEG (máx. 1600 px): reduz o tamanho e remove os
 * metadados (EXIF, GPS) antes de sair do aparelho.
 */
export async function prepararImagem(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || typeof createImageBitmap === "undefined") return f;
  try {
    const bmp = await createImageBitmap(f);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) return f;
    return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  }
}

export async function uploadEvidence(args: {
  response: Pick<Response, "id" | "hospital_id" | "cycle_id" | "cycle_sector_id">; file: File; kind: "photo" | "file";
  description?: string; containsPersonalData: boolean; maxMb: number;
}) {
  const file = args.kind === "photo" ? await prepararImagem(args.file) : args.file;
  const erro = validarArquivo(file, args.maxMb);
  if (erro) throw new DiagnosisError(erro);
  const sha = await sha256Hex(await file.arrayBuffer());
  const r = args.response;
  const path = `${r.hospital_id}/${r.cycle_id}/${r.cycle_sector_id}/${r.id}/${crypto.randomUUID()}-${nomeSeguro(file.name)}`;
  const up = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new DiagnosisError(up.error.message);
  try {
    return await rpc<{ ok: boolean; duplicate?: boolean; evidence_id?: string; evidence?: Evidence }>("diagnosis_register_evidence", {
      p: { response_id: r.id, kind: args.kind, storage_path: path, file_name: file.name, mime_type: file.type,
           size_bytes: file.size, sha256: sha, description: args.description ?? null,
           contains_personal_data: args.containsPersonalData },
    }).then(async (res) => {
      if (res.duplicate) await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
      return res;
    });
  } catch (e) {
    await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    throw e;
  }
}
export const addLinkOrNote = (responseId: string, kind: "link" | "note", value: string) =>
  rpc<{ ok: boolean }>("diagnosis_register_evidence", {
    p: kind === "link" ? { response_id: responseId, kind, url: value } : { response_id: responseId, kind, description: value },
  });
export const updateEvidence = (id: string, action: "remove" | "release" | "block") =>
  rpc<void>("diagnosis_update_evidence", { p_evidence: id, p_action: action });
/** URL assinada curta (2 minutos); nenhuma evidência tem URL pública. */
export async function signedUrl(path: string, segundos = 120) {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, segundos);
  if (error) throw new DiagnosisError(error.message);
  return data.signedUrl;
}

// ------------------------------------------------------------------ riscos e ações
export const listRisks = (cycleId: string) =>
  lista<Risk>(tabela("diagnosis_risks").select("*").eq("cycle_id", cycleId).order("npr", { ascending: false }));
export async function saveRisk(r: Partial<Risk> & { hospital_id: string; cycle_id: string }) {
  const campos = { ...r } as Record<string, unknown>;
  for (const k of ["npr", "residual_npr", "priority", "created_at"]) delete campos[k];
  const q = r.id ? tabela("diagnosis_risks").update(campos).eq("id", r.id) : tabela("diagnosis_risks").insert(campos);
  const { error } = await q;
  if (error) throw new DiagnosisError(error.message, error.code);
}
export const listActions = (cycleId: string) =>
  lista<ActionPlan>(tabela("diagnosis_action_plans").select("*").eq("cycle_id", cycleId).order("due_date", { ascending: true, nullsFirst: false }));
export async function saveAction(a: Partial<ActionPlan> & { hospital_id: string; cycle_id: string }) {
  const campos = { ...a } as Record<string, unknown>;
  delete campos.created_at;
  const q = a.id ? tabela("diagnosis_action_plans").update(campos).eq("id", a.id) : tabela("diagnosis_action_plans").insert(campos);
  const { error } = await q;
  if (error) throw new DiagnosisError(error.message, error.code);
}
export async function addActionUpdate(u: { hospital_id: string; cycle_id: string; action_id: string; note: string; status?: string;
  progress?: number; created_by: string }) {
  const { error } = await tabela("diagnosis_action_updates").insert(u);
  if (error) throw new DiagnosisError(error.message, error.code);
}
export const listActionUpdates = (actionId: string) =>
  lista<{ id: string; note: string; status: string | null; progress: number | null; created_by: string; created_at: string }>(
    tabela("diagnosis_action_updates").select("*").eq("action_id", actionId).order("created_at", { ascending: false }));

// ------------------------------------------------------------------ alertas, log e métricas
export const listAlerts = (cycleId: string, abertos = true) => {
  let q = tabela("diagnosis_alerts").select("*").eq("cycle_id", cycleId);
  if (abertos) q = q.is("acknowledged_at", null);
  return lista<Alert>(q.order("created_at", { ascending: false }));
};
export const ackAlert = (id: string) => rpc<void>("diagnosis_ack_alert", { p_alert: id });
export const refreshOverdue = (cycleId: string) => rpc<number>("diagnosis_refresh_overdue_alerts", { p_cycle: cycleId });
export const listAuditLog = (cycleId: string, entityId?: string) => {
  let q = tabela("diagnosis_audit_log").select("*").eq("cycle_id", cycleId);
  if (entityId) q = q.eq("entity_id", entityId);
  return lista<{ id: number; entity: string; entity_id: string | null; action: string; actor: string | null; changed: Record<string, unknown>;
                 created_at: string }>(q.order("id", { ascending: false }).limit(300));
};
export const getMetrics = (cycleId: string, filters: { sector_ids?: string[]; domain_codes?: string[] } = {}) =>
  rpc<Metrics>("diagnosis_metrics", { p_cycle: cycleId, p_filters: filters });
