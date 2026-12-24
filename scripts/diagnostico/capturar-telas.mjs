/**
 * Capturas de tela do Diagnóstico Situacional com Supabase SIMULADO
 * (nenhum acesso ao banco real; dados fictícios gerados do modelo HGNI).
 *
 * Uso: node scripts/diagnostico/capturar-telas.mjs [pasta-de-saida]
 * Sobe o Vite em modo dev na porta 5179 e usa o Playwright já instalado.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = path.resolve(process.argv[2] ?? path.join(RAIZ, "capturas-diagnostico"));
const PORTA = 5179;
const SUPA = "https://csbreuztakjctwletdph.supabase.co";
const REF = "csbreuztakjctwletdph";

// ------------------------------------------------------------------ dados fictícios
const modelo = JSON.parse(readFileSync(path.join(RAIZ, "src/modules/situational-diagnosis/data/modelo-hgni.json"), "utf8"));
const H = "11111111-1111-4111-8111-111111111111";
const U = "22222222-2222-4222-8222-222222222222";
const T = "33333333-3333-4333-8333-333333333333";
const C = "44444444-4444-4444-8444-444444444444";
const C0 = "55555555-5555-4555-8555-555555555555";
let seq = 0;
const uid = () => `${(++seq).toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
const hoje = new Date();
const dia = (n) => new Date(hoje.getTime() + n * 86400000).toISOString().slice(0, 10);
let semente = 7;
const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };

const pessoas = [
  { user_id: U, full_name: "Coordenação CCIH", email: "ccih@exemplo.local" },
  { user_id: uid(), full_name: "Ana Avaliadora", email: "ana@exemplo.local" },
  { user_id: uid(), full_name: "Bruno Revisor", email: "bruno@exemplo.local" },
  { user_id: uid(), full_name: "Carla Gestora UTI", email: "carla@exemplo.local" },
];
const grupos = new Map(modelo.applicability_groups.map((g) => [g.code, g.rule]));
const dominios = new Map(modelo.domains.map((d) => [d.code, d]));
const template = { id: T, hospital_id: null, code: modelo.template.code, name: modelo.template.name, description: modelo.template.description ?? null,
  version: 1, status: "published", source: "planilha HGNI", published_at: dia(-40), created_at: dia(-40), based_on_template_id: null };

const setoresModelo = modelo.sectors;
const escolhidos = [
  { code: "UTI1", status: "manager_validation", fracRespondida: 1 },
  { code: "EMERG", status: "review_pending", fracRespondida: 1 },
  { code: "LIMP", status: "collecting", fracRespondida: 0.55 },
];
const cycleSectors = escolhidos.map((e) => {
  const s = setoresModelo.find((x) => x.code === e.code);
  return { id: uid(), hospital_id: H, cycle_id: C, code: s.code, name: s.name, macrogroup: s.macrogroup, environmental_class: s.environmental_class ?? null,
    status: e.status, is_pilot: true, sector_id: null, scheduled_on: dia(-5), p0_ack_at: null, tags: [], services: [] };
});
const cycleReqs = modelo.requirements.map((r) => {
  const d = dominios.get(r.domain_code);
  return { id: uid(), cycle_id: C, code: r.code, domain_code: d.code, domain_name: d.name, domain_order: d.order ?? 0, subdomain: r.subdomain ?? null,
    question: r.question, how_to_verify: r.how_to_verify ?? null, expected_evidence: r.expected_evidence ?? null, method: r.method ?? null,
    reference: r.reference ?? null, criticality: r.criticality, weight: r.weight, evidence_required: !!r.evidence_required, order_index: r.order ?? 0,
    rule: r.rule ?? grupos.get(r.applicability) ?? { all: true } };
});
const aplica = (rule, code) => !rule.sector_codes || rule.sector_codes.includes(code);
const prioridade = (n, im) => (im ? "P0" : n == null ? null : n >= 80 ? "P0" : n >= 45 ? "P1" : n >= 20 ? "P2" : "P3");

const responses = [];
const evidences = [];
for (const [i, s] of cycleSectors.entries()) {
  const frac = escolhidos[i].fracRespondida;
  for (const q of cycleReqs.filter((q) => aplica(q.rule, s.code))) {
    const x = rnd();
    let status = x < 0.6 ? "C" : x < 0.75 ? "PC" : x < 0.87 ? "NC" : x < 0.94 ? "NA" : "NO";
    if (rnd() > frac) status = null;
    let impact = null, probability = null, urgency = null;
    if (status === "NC" || status === "PC") {
      impact = 2 + Math.floor(rnd() * 4); probability = 1 + Math.floor(rnd() * 5); urgency = 1 + Math.floor(rnd() * 5);
      if (q.criticality === "critica" && status === "NC" && rnd() < 0.35) { impact = 5; probability = 4; urgency = 4; }
    }
    const npr = impact ? impact * probability * urgency : null;
    const st = s.status === "manager_validation" ? "approved" : s.status === "review_pending" ? "submitted" : status ? (rnd() < 0.5 ? "submitted" : "draft") : "draft";
    const r = { id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: s.id, cycle_environment_id: null, cycle_requirement_id: q.id, status,
      finding: status === "NC" || status === "PC" ? "Achado registrado na visita: item não atende integralmente ao requisito." : null,
      na_justification: status === "NA" ? "Setor não realiza este processo." : null, impact, probability, urgency, npr,
      priority: status && ["NC", "PC", "NO"].includes(status) ? prioridade(npr, false) : null, immediate_risk: false,
      immediate_risk_justification: null, immediate_action: npr >= 80 ? "Barreira imediata instalada e comunicada à chefia." : null,
      shift: "manha", state: status ? st : "draft", answered_by: status ? pessoas[1].user_id : null, answered_at: status ? dia(-3) : null,
      review_comment: null, version: status ? 2 : 1, updated_at: new Date(hoje.getTime() - rnd() * 86400000 * 3).toISOString() };
    responses.push(r);
    if (status && status !== "NA" && rnd() < 0.55) {
      evidences.push({ id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: s.id, response_id: r.id, kind: rnd() < 0.7 ? "photo" : "note",
        storage_path: `${H}/${C}/${s.id}/${r.id}/${uid()}-foto.jpg`, file_name: "foto-ambiente.jpg", mime_type: "image/jpeg", size_bytes: 180000, sha256: "a".repeat(64), url: null,
        description: "Registro do ambiente (sem pessoas)", contains_personal_data: false, privacy_status: rnd() < 0.04 ? "pending_review" : "ok",
        uploaded_by: pessoas[1].user_id, created_at: dia(-3), deleted_at: null });
    }
  }
}
const respPrior = responses.filter((r) => r.priority);
const risks = respPrior.filter((r) => ["P0", "P1"].includes(r.priority)).slice(0, 7).map((r, i) => {
  const q = cycleReqs.find((x) => x.id === r.cycle_requirement_id);
  return { id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: r.cycle_sector_id, response_id: r.id, title: q.question.slice(0, 90),
    description: r.finding, impact: r.impact, probability: r.probability, urgency: r.urgency, npr: r.npr, priority: r.priority,
    immediate_risk: false, immediate_risk_justification: null, immediate_barrier: r.priority === "P0" ? "Barreira imediata em vigor" : null,
    owner_user_id: pessoas[3].user_id, owner_name: null, due_date: dia(i % 3 === 0 ? -2 : 10 + i), status: i % 4 === 3 ? "mitigating" : "open",
    residual_impact: i % 2 ? 2 : null, residual_probability: i % 2 ? 2 : null, residual_urgency: i % 2 ? 2 : null, residual_npr: i % 2 ? 8 : null,
    created_at: dia(-2) };
});
const statusAcoes = ["in_progress", "not_started", "done", "validated", "in_progress", "blocked"];
const actions = risks.slice(0, 6).map((k, i) => ({ id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: k.cycle_sector_id, risk_id: k.id,
  response_id: k.response_id, problem_cause: "Falha de processo identificada no diagnóstico", what: `Corrigir: ${k.title.slice(0, 60)}`,
  why: "Reduzir risco de IRAS", where_text: cycleSectors.find((s) => s.id === k.cycle_sector_id).name, who_user_id: pessoas[3].user_id, who_name: null,
  due_date: dia(i === 0 ? -4 : 15 + i * 7), how: "Treinamento, ajuste de rotina e verificação semanal", estimated_cost: i * 350, indicator: "Conformidade do item",
  target: "≥ 90%", priority: k.priority, status: statusAcoes[i], progress: [40, 0, 100, 100, 60, 20][i], completion_evidence: null,
  effectiveness_check: i === 3 ? "Reauditoria sem desvios" : null, effectiveness_result: i === 3 ? "effective" : null, verified_at: i === 3 ? dia(-1) : null,
  residual_risk: null, created_at: dia(-2) }));
const alerts = responses.filter((r) => r.priority === "P0").slice(0, 4).map((r) => ({ id: uid(), cycle_id: C, cycle_sector_id: r.cycle_sector_id,
  response_id: r.id, risk_id: null, evidence_id: null, kind: "p0", message: `P0 em ${cycleReqs.find((q) => q.id === r.cycle_requirement_id).code}: ${r.finding}`,
  acknowledged_at: null, created_at: dia(-1) }));
const cycle = { id: C, hospital_id: H, template_id: T, code: "DS-2026-01", name: "Diagnóstico Situacional 2026 — piloto", objective: "Piloto em UTI, Emergência e Higiene",
  description: null, status: "in_progress", starts_on: dia(-10), ends_on: dia(20), shifts: ["manha", "tarde"], sampling: { min_ambientes: 3 },
  schedule: [], settings: {}, previous_cycle_id: C0, created_at: dia(-12), activated_at: dia(-10), closed_at: null };
const cycle0 = { ...cycle, id: C0, code: "DS-2025-02", name: "Diagnóstico Situacional 2025 — 2º semestre", status: "closed", previous_cycle_id: null,
  starts_on: "2025-09-01", ends_on: "2025-10-15", created_at: "2025-08-20", closed_at: "2025-10-20" };
const members = [
  { id: uid(), cycle_id: C, user_id: U, role: "coordinator", cycle_sector_id: null },
  { id: uid(), cycle_id: C, user_id: pessoas[1].user_id, role: "evaluator", cycle_sector_id: cycleSectors[0].id },
  { id: uid(), cycle_id: C, user_id: pessoas[2].user_id, role: "reviewer", cycle_sector_id: null },
  { id: uid(), cycle_id: C, user_id: pessoas[3].user_id, role: "manager", cycle_sector_id: cycleSectors[0].id },
];

function metricas(cid, filtros = {}) {
  const ehAtual = cid === C;
  const fator = ehAtual ? 1 : 0.85;
  const setoresF = cycleSectors.filter((s) => !filtros.sector_ids?.length || filtros.sector_ids.includes(s.id));
  const base = responses.filter((r) => setoresF.some((s) => s.id === r.cycle_sector_id)).map((r) => {
    const q = cycleReqs.find((x) => x.id === r.cycle_requirement_id);
    let status = r.status;
    if (!ehAtual && status === "C" && rnd() > fator) status = "PC";
    return { ...r, status, q, hasEv: evidences.some((e) => e.response_id === r.id) };
  });
  const bloco = (rs) => {
    const z = { total: rs.length, answered: 0, c: 0, pc: 0, nc: 0, na: 0, no: 0, pts: 0, max_pts: 0, with_ev: 0, p0: 0, p1: 0 };
    for (const r of rs) {
      if (r.status) { z.answered++; z[r.status.toLowerCase()]++; }
      if (["C", "PC", "NC"].includes(r.status)) { z.pts += r.q.weight * { C: 2, PC: 1, NC: 0 }[r.status]; z.max_pts += 2 * r.q.weight; if (r.hasEv) z.with_ev++; }
      if (r.priority === "P0") z.p0++;
      if (r.priority === "P1") z.p1++;
    }
    return z;
  };
  const doms = [...new Map(cycleReqs.map((q) => [q.domain_code, q])).values()];
  const pareto = {};
  for (const r of base.filter((r) => ["NC", "PC"].includes(r.status))) {
    const p = (pareto[r.q.code] ??= { code: r.q.code, question: r.q.question, domain_name: r.q.domain_name, nc: 0, pc: 0 });
    p[r.status.toLowerCase()]++;
  }
  const abertos = risks.filter((k) => ["open", "mitigating"].includes(k.status));
  return {
    cycle: { id: cid, code: ehAtual ? cycle.code : cycle0.code, name: ehAtual ? cycle.name : cycle0.name, status: ehAtual ? cycle.status : "closed",
      starts_on: null, ends_on: null, previous_cycle_id: ehAtual ? C0 : null },
    sectors: setoresF.map((s) => {
      const rs = base.filter((r) => r.cycle_sector_id === s.id);
      return { id: s.id, code: s.code, name: s.name, status: ehAtual ? s.status : "closed", is_pilot: true, macrogroup: s.macrogroup, ...bloco(rs),
        submitted: rs.filter((r) => r.state === "submitted").length, approved: rs.filter((r) => r.state === "approved").length, returned: 0 };
    }),
    domains: doms.map((d) => ({ code: d.domain_code, name: d.domain_name, order: d.domain_order, ...bloco(base.filter((r) => r.q.domain_code === d.domain_code)) })),
    matrix: setoresF.flatMap((s) => doms.map((d) => {
      const b = bloco(base.filter((r) => r.cycle_sector_id === s.id && r.q.domain_code === d.domain_code));
      return { sector_id: s.id, domain_code: d.domain_code, total: b.total, answered: b.answered, nc: b.nc, pc: b.pc, pts: b.pts, max_pts: b.max_pts, p0: b.p0, p1: b.p1 };
    }).filter((x) => x.total > 0)),
    pareto: Object.values(pareto).sort((a, b) => b.nc - a.nc || b.nc + b.pc - a.nc - a.pc).slice(0, 20),
    risks: { total: risks.length, open: abertos.length, open_p0: abertos.filter((k) => k.priority === "P0").length,
      open_p1: abertos.filter((k) => k.priority === "P1").length, open_p2: 0, open_p3: 0,
      overdue: abertos.filter((k) => k.due_date < dia(0)).length, without_owner: 0 },
    actions: { total: actions.length, not_started: 1, in_progress: 2, blocked: 1, done: 1, validated: 1, cancelled: 0,
      overdue: actions.filter((a) => a.due_date < dia(0) && !["done", "validated", "cancelled"].includes(a.status)).length, effective: 1, verified: 1 },
    evidence_pending_privacy: evidences.filter((e) => e.privacy_status === "pending_review").length,
    open_alerts: alerts.length, last_activity: new Date().toISOString(), filters: filtros, generated_at: new Date().toISOString(),
  };
}

// pacientes e casos de IRAS FICTÍCIOS, só para a tela do denominador global (dashboard de indicadores operacionais)
const mesAtual = (d) => { const x = new Date(hoje.getFullYear(), hoje.getMonth(), d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const pacientesFicticios = [];
const casosFicticios = [];
["UTI 1 Adulto", "UTI 2 Adulto", "UTI 3 Adulto", "UPO"].forEach((setor, s) => {
  for (let i = 0; i < 9 - s; i++) {
    const entra = i < 2 ? dia(-40 - i) : mesAtual(1 + ((i * 3 + s) % 18));
    const sai = i % 3 === 0 ? null : mesAtual(Math.min(hoje.getDate(), 4 + ((i * 3 + s) % 18) + 3));
    const obito = i % 4 === 1 && sai;
    const id = uid();
    pacientesFicticios.push({ id, hospital_id: H, source: "manual", full_name: `Paciente fictício ${s + 1}.${i + 1}`, medical_record: `F${s}${i}`,
      sector: setor, specialty: "Clínica médica", admission_date: entra, icu_admission_date: entra, discharge_date: sai,
      status: sai ? (obito ? "deceased" : "discharged") : "active", discharge_type: sai ? (obito ? "Óbito" : "Alta") : null, updated_at: dia(0),
      clinical_data: { dispInvasivos: { cvcInsercao: entra, cvcRetirada: sai, ...(i % 2 ? { vmInsercao: entra, vmRetirada: sai } : {}),
        ...(i % 3 ? { svuInsercao: entra, svuRetirada: sai } : {}) }, antibioticos: i % 2 ? [{ nome: "Meropenem", dataInicio: mesAtual(5) }] : [] } });
    if (i === 1 || i === 4) casosFicticios.push({ id: uid(), hospital_id: H, patient_id: id, infection_type: ["PAV", "IPCS-CVC", "ITU-SVD", "ISC"][(i + s) % 4],
      infection_site: null, classificacao: "IRAS confirmada", status: "confirmed", device_type: null, device_related: true, detection_date: mesAtual(8), classif: null });
  }
});
casosFicticios.push({ ...casosFicticios[0], id: uid(), status: "investigating", infection_type: "ITU-SVD" });
// um paciente com pendência de cadastro (sem data de entrada no CTI), para a janela "Dados a corrigir"
pacientesFicticios.push({ ...pacientesFicticios[3], id: uid(), full_name: "Paciente fictício sem entrada no CTI", medical_record: "F99",
  sector: "UPO", icu_admission_date: null, admission_date: mesAtual(3), discharge_date: null, status: "active", discharge_type: null });

const tabelas = {
  hospital_logos: [{ hospital_id: H, logo_type: "hospital", storage_path: "logo-hospital.png", display_order: 0 },
    { hospital_id: H, logo_type: "scih", storage_path: "logo-scih.png", display_order: 1 }],
  patients: pacientesFicticios,
  infection_cases: casosFicticios,
  hospital_users: [{ id: uid(), hospital_id: H, user_id: U, is_active: true, is_primary_admin: true }],
  hospitals: [{ id: H, name: "Hospital Demonstração", type: "geral" }],
  profiles: pessoas.map((p) => ({ user_id: p.user_id, full_name: p.full_name, email: p.email, phone: null })),
  user_roles: [{ user_id: U, role: "hospital_admin" }],
  hospital_tool_installations: [{ hospital_id: H, tool_id: "diagnostico-situacional", is_active: true,
    marketplace_tools: { name: "Diagnóstico Situacional Hospitalar", route: "/diagnostico-situacional", icon_name: "ClipboardCheck" } }],
  diagnosis_module_installations: [{ id: uid(), hospital_id: H, is_active: true, settings: { members_can_view: true, evidence_max_mb: 10 } }],
  diagnosis_templates: [template],
  diagnosis_domains: modelo.domains.map((d) => ({ id: uid(), template_id: T, code: d.code, name: d.name, order_index: d.order ?? 0 })),
  diagnosis_template_sectors: setoresModelo.map((s, i) => ({ id: uid(), template_id: T, code: s.code, name: s.name, macrogroup: s.macrogroup,
    environmental_class: s.environmental_class ?? null, tags: [], order_index: i })),
  diagnosis_applicability_groups: modelo.applicability_groups.map((g) => ({ template_id: T, code: g.code, description: g.description ?? null, rule: g.rule })),
  diagnosis_cycles: [cycle, cycle0],
  diagnosis_cycle_sectors: cycleSectors,
  diagnosis_cycle_environments: [
    ...["01", "02", "03", "04"].map((n) => ({ id: uid(), cycle_id: C, cycle_sector_id: cycleSectors[0].id, name: `Leito ${n}`,
      environment_type: "leito", domain_codes: ["D03", "D07", "D11", "D12"] })),
    { id: uid(), cycle_id: C, cycle_sector_id: cycleSectors[0].id, name: "Expurgo", environment_type: "expurgo", domain_codes: ["D11", "D12"] },
    { id: uid(), cycle_id: C, cycle_sector_id: cycleSectors[0].id, name: "Posto de enfermagem", environment_type: "posto", domain_codes: ["D03", "D07"] }],
  diagnosis_cycle_members: members,
  diagnosis_cycle_requirements: cycleReqs,
  diagnosis_responses: responses,
  diagnosis_evidences: evidences,
  diagnosis_risks: risks,
  diagnosis_action_plans: actions,
  diagnosis_alerts: alerts,
  diagnosis_reviews: [],
  diagnosis_validations: [],
  diagnosis_action_updates: [],
  diagnosis_audit_log: [],
  diagnosis_photos: [],
  diagnosis_ai_analyses: [],
};
// salas da Higiene e Limpeza (setor em coleta) com checklist próprio
const limp = cycleSectors[2];
const salasLimp = [
  { id: uid(), cycle_id: C, cycle_sector_id: limp.id, name: "DML central", environment_type: "dml", domain_codes: ["D11", "D12"] },
  { id: uid(), cycle_id: C, cycle_sector_id: limp.id, name: "Depósito de saneantes", environment_type: "deposito", domain_codes: ["D03", "D11"] },
];
tabelas.diagnosis_cycle_environments.push(...salasLimp);
const dominioDoReq = new Map(cycleReqs.map((q) => [q.id, q.domain_code]));
for (const [n, sala] of salasLimp.entries()) {
  const base = responses.filter((r) => r.cycle_sector_id === limp.id && !r.cycle_environment_id
    && sala.domain_codes.includes(dominioDoReq.get(r.cycle_requirement_id)));
  base.forEach((r, i) => tabelas.diagnosis_responses.push({ ...r, id: uid(), cycle_environment_id: sala.id,
    status: n === 0 && i < base.length - 2 ? (i % 4 === 0 ? "NC" : "C") : null, state: "draft", version: 1 }));
}

// fotos simuladas (o armazenamento devolve uma imagem do próprio projeto)
const foto = (extra) => ({ id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: cycleSectors[0].id, cycle_environment_id: null, action_id: null,
  phase: "setor", storage_path: `${H}/${C}/${cycleSectors[0].id}/fotos/${uid()}-foto.jpg`, file_name: "foto.jpg", mime_type: "image/jpeg",
  size_bytes: 120000, caption: null, taken_on: dia(-2), contains_personal_data: false, privacy_status: "ok", uploaded_by: U, created_at: dia(-2), deleted_at: null, ...extra });
const salasUti = tabelas.diagnosis_cycle_environments;
tabelas.diagnosis_photos = [
  foto({ caption: "Vista geral do leito", cycle_environment_id: salasUti[0].id }), foto({ caption: "Pia do leito sem papel-toalha", cycle_environment_id: salasUti[1].id }),
  foto({ caption: "Expurgo: bancada e descarte", cycle_environment_id: salasUti[4].id }), foto({ caption: "Posto de enfermagem" }),
  foto({ phase: "antes", action_id: actions[0].id, cycle_sector_id: actions[0].cycle_sector_id, caption: "Antes da intervenção" }),
  foto({ phase: "depois", action_id: actions[0].id, cycle_sector_id: actions[0].cycle_sector_id, caption: "Depois da intervenção" }),
];
tabelas.diagnosis_ai_analyses = [{ id: uid(), hospital_id: H, cycle_id: C, cycle_sector_id: cycleSectors[0].id, model: "gpt-4o-mini",
  answered_items: 64, total_items: 91, created_by: U, created_at: dia(-1), result: {
    resumo: "EXEMPLO SIMULADO. O setor atende parcialmente às normas: estrutura física e limpeza concorrente estão adequadas, mas há não conformidades em higiene das mãos e segregação de resíduos. 27 itens ainda sem resposta limitam a conclusão.",
    enquadramento: "parcialmente_adequado", fotos_analisadas: 4,
    normas: [
      { norma: "RDC 63/2011", tema: "Boas práticas de funcionamento", situacao: "atende_parcialmente", comentario: "Rotinas existem, mas faltam registros de supervisão.", requisitos: ["HGNI-001", "HGNI-084"] },
      { norma: "RDC 42/2010", tema: "Preparação alcoólica", situacao: "nao_atende", comentario: "Leito 02 sem dispensador no ponto de assistência.", requisitos: ["HGNI-024"] },
      { norma: "RDC 222/2018", tema: "Resíduos", situacao: "atende_parcialmente", comentario: "Segregação no expurgo com mistura de grupos.", requisitos: ["HGNI-099"] },
      { norma: "NR 32", tema: "Segurança do trabalhador", situacao: "atende", comentario: "Perfurocortantes descartados no ponto de uso.", requisitos: ["HGNI-062"] },
    ],
    lacunas_criticas: [{ requisito: "HGNI-024", descricao: "Ausência de preparação alcoólica no ponto de assistência do leito 02.", norma: "RDC 42/2010" }],
    pontos_fortes: ["Limpeza terminal registrada", "Carrinho de emergência lacrado e checado"],
    recomendacoes: ["Instalar dispensadores em todos os leitos", "Revisar a segregação de resíduos no expurgo", "Completar os 27 itens sem resposta"],
    acoes_5w2h: [
      { what: "Instalar dispensador de preparação alcoólica em todos os leitos", why: "Higiene das mãos no ponto de assistência", where: "UTI 1, leitos 01 a 04", who: "Manutenção e Hotelaria", when_days: 7, how: "Levantar pontos, comprar e fixar dispensadores", how_much: "R$ 1.500", priority: "P0", requisitos: ["HGNI-024"], norma: "RDC 42/2010" },
      { what: "Treinar a equipe do expurgo na segregação de resíduos", why: "Mistura de grupos de resíduos", where: "Expurgo da UTI 1", who: "CCIH e Higiene", when_days: 30, how: "Treinamento prático de 30 min por turno", how_much: "Sem custo", priority: "P1", requisitos: ["HGNI-099"], norma: "RDC 222/2018" },
    ],
    limitacoes: "Exemplo para captura de tela; não é uma análise real.",
  } }];
tabelas.diagnosis_requirements = modelo.requirements.map((r) => ({ id: uid(), template_id: T,
  domain_id: tabelas.diagnosis_domains.find((d) => d.code === r.domain_code).id, code: r.code, subdomain: r.subdomain ?? null, question: r.question,
  criticality: r.criticality, weight: r.weight, evidence_required: !!r.evidence_required, applicability_code: r.applicability ?? null, layer: "sector",
  is_active: true, how_to_verify: r.how_to_verify ?? null, expected_evidence: r.expected_evidence ?? null, method: r.method ?? null,
  reference: r.reference ?? null, order_index: r.order ?? 0, rule: r.rule ?? null }));

const PERMS = ["diagnosis.view", "diagnosis.install", "diagnosis.templates.view", "diagnosis.templates.manage", "diagnosis.cycles.create",
  "diagnosis.cycles.manage", "diagnosis.collect", "diagnosis.evidence.upload", "diagnosis.review", "diagnosis.sector.validate",
  "diagnosis.risks.manage", "diagnosis.actions.manage", "diagnosis.reports.view", "diagnosis.reports.export", "diagnosis.cycles.close"];
const rpcs = {
  diagnosis_my_access: () => ({ member: true, admin: true, installed: true, permissions: PERMS, roles: [{ cycle_id: C, role: "coordinator", cycle_sector_id: null }] }),
  diagnosis_metrics: (a) => metricas(a.p_cycle, a.p_filters),
  diagnosis_hospital_people: () => pessoas,
  diagnosis_refresh_overdue_alerts: () => 0,
  has_role: (a) => a._role === "hospital_admin",
  get_user_hospital_ids: () => [H],
  is_hospital_admin: () => true,
};

function filtrar(linhas, params) {
  let r = linhas;
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    const [op, ...resto] = v.split(".");
    const val = resto.join(".");
    if (op === "eq") r = r.filter((x) => String(x[k]) === val);
    else if (op === "neq") r = r.filter((x) => String(x[k]) !== val);
    else if (op === "is" && val === "null") r = r.filter((x) => x[k] == null);
    else if (op === "in") { const l = val.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/"/g, "")); r = r.filter((x) => l.includes(String(x[k]))); }
    else if (op === "gte") r = r.filter((x) => String(x[k]) >= val);
    else if (op === "lt") r = r.filter((x) => String(x[k]) < val);
  }
  return r;
}

async function responder(route) {
  const req = route.request();
  const url = new URL(req.url());
  const corpo = (dados, status = 200, extra = {}) => route.fulfill({ status, contentType: "application/json",
    headers: { "access-control-allow-origin": "*", "content-range": "0-*/*", ...extra }, body: JSON.stringify(dados) });
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  if (url.pathname.startsWith("/auth/v1/user")) return corpo(usuario);
  if (url.pathname.startsWith("/auth/v1/")) return corpo({});
  if (url.pathname.startsWith("/functions/v1/dashboard-pdf-report")) {
    // relatório da IA simulado: um PDF de uma página (o app anexa a folha do denominador)
    const { jsPDF } = require("jspdf");
    const d = new jsPDF({ unit: "mm", format: "a4" });
    d.text("Relatório de Indicadores Operacionais (IA simulada)", 15, 20);
    return corpo({ pdfBase64: Buffer.from(d.output("arraybuffer")).toString("base64"), aiContent: "" });
  }
  if (url.pathname.includes("/hospital-logos/")) {
    const arq = url.pathname.endsWith("logo-scih.png") ? "logo-ccih.png" : "logo-hgni.png";
    return route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: readFileSync(path.join(RAIZ, "public", arq)) });
  }
  if (url.pathname.startsWith("/storage/v1/object/") && req.method() === "GET") {
    // "foto" grande, como a de um celular, para medir a compressão do PDF
    // cada caminho recebe uma captura diferente (fotos distintas, como no campo)
    const opcoes = ["01-novo-ciclo.png", "02-visao-do-setor.png", "04-revisao-tecnica.png", "05-riscos.png", "06-painel-executivo.png",
      "07-ciclo-setores.png", "11-aba-salas.png", "05b-planos-de-acao.png", "07b-cadastrar-setores.png", "13-salas-dialogo-lista.png"];
    const h = [...url.pathname].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const grande = path.join(SAIDA, opcoes[h % opcoes.length]);
    let corpoImg;
    try { corpoImg = readFileSync(grande); } catch { corpoImg = readFileSync(path.join(RAIZ, "public", "logo-hgni.png")); }
    return route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: corpoImg });
  }
  if (url.pathname.startsWith("/storage/v1/")) return corpo({ signedURL: "/object/sign/diagnosis-evidence/foto.png?token=simulado", signedUrl: "/object/sign/diagnosis-evidence/foto.png?token=simulado" });
  const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([a-z0-9_]+)/);
  if (!m) return corpo({});
  if (m[1]) {
    let args = {};
    try { args = JSON.parse(req.postData() || "{}"); } catch { /* sem corpo */ }
    const fn = rpcs[m[2]];
    return corpo(fn ? fn(args) : null);
  }
  if (req.method() !== "GET" && req.method() !== "HEAD") return corpo([], 201);
  let linhas = filtrar(tabelas[m[2]] ?? [], url.searchParams);
  const range = req.headers()["range"];
  if (range) { const [a, b] = range.split("-").map(Number); linhas = linhas.slice(a, b + 1); }
  if ((req.headers()["accept"] || "").includes("vnd.pgrst.object")) return corpo(linhas[0] ?? null, linhas[0] ? 200 : 406);
  return corpo(linhas);
}

const usuario = { id: U, aud: "authenticated", role: "authenticated", email: "ccih@exemplo.local", app_metadata: {}, user_metadata: {}, created_at: dia(-100) };
const sessao = { access_token: "x.eyJzdWIiOiIyMjIyIn0.y", token_type: "bearer", expires_in: 3600 * 24 * 365,
  expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365, refresh_token: "r", user: usuario };

// ------------------------------------------------------------------ execução
const telas = [
  { nome: "01-novo-ciclo", url: "/diagnostico-situacional/ciclos/novo", tam: "desktop" },
  { nome: "02-visao-do-setor", url: `/diagnostico-situacional/ciclos/${C}/setores/${cycleSectors[0].id}`, tam: "desktop" },
  { nome: "03-coleta-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "mobile" },
  { nome: "04-revisao-tecnica", url: "/diagnostico-situacional/revisao", tam: "desktop" },
  { nome: "05-riscos", url: "/diagnostico-situacional/riscos", tam: "desktop" },
  { nome: "05b-planos-de-acao", url: "/diagnostico-situacional/planos", tam: "desktop" },
  { nome: "06-painel-executivo", url: "/diagnostico-situacional", tam: "desktop" },
  { nome: "06b-painel-celular", url: "/diagnostico-situacional", tam: "mobile" },
  { nome: "07-ciclo-setores", url: `/diagnostico-situacional/ciclos/${C}`, tam: "desktop" },
  { nome: "07b-cadastrar-setores", url: `/diagnostico-situacional/ciclos/${C}`, tam: "desktop", acao: (pg) => pg.getByRole("button", { name: "Cadastrar setores" }).click() },
  { nome: "07c-salas-do-setor", url: `/diagnostico-situacional/ciclos/${C}`, tam: "desktop", acao: (pg) => pg.getByRole("button", { name: /^Salas/ }).first().click() },
  { nome: "08-antes-e-depois", url: "/diagnostico-situacional/planos", tam: "desktop", acao: (pg) => pg.getByRole("button", { name: "Antes e depois", exact: true }).first().click() },
  { nome: "02b-analise-ia", url: `/diagnostico-situacional/ciclos/${C}/setores/${cycleSectors[0].id}`, tam: "desktop", janela: true,
    acao: (pg) => pg.getByText("Análise por IA: normas e legislação").scrollIntoViewIfNeeded() },
  { nome: "02c-fotos-e-salas", url: `/diagnostico-situacional/ciclos/${C}/setores/${cycleSectors[0].id}`, tam: "desktop", janela: true,
    acao: (pg) => pg.getByText("Salas (6)").scrollIntoViewIfNeeded() },
  { nome: "10-salas-na-coleta-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "mobile",
    acao: async (pg) => { await pg.getByRole("button", { name: /^Parte atual/ }).click(); await pg.getByRole("button", { name: "Cadastrar sala" }).click(); } },
  { nome: "17-roteiro-lista-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "mobile",
    acao: async (pg) => { await pg.getByRole("tab", { name: /DML central/ }).click(); await pg.waitForTimeout(400);
      await pg.getByRole("button", { name: /^Parte atual/ }).click(); } },
  { nome: "12-roteiro-por-sala-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "mobile",
    acao: (pg) => pg.getByRole("tab", { name: /DML central/ }).click() },
  { nome: "12b-fim-da-sala-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "mobile",
    acao: async (pg) => { await pg.getByRole("tab", { name: /Depósito de saneantes/ }).click(); await pg.waitForTimeout(500);
      for (let i = 0; i < 40; i++) { const b = pg.getByRole("button", { name: "Próximo", exact: true }); if (!(await b.isEnabled().catch(() => false))) break; await b.click(); }
      await pg.getByRole("button", { name: "Fotos do setor" }).click(); } },
  { nome: "13-salas-dialogo-lista", url: `/diagnostico-situacional/coleta/${cycleSectors[2].id}`, tam: "desktop",
    acao: (pg) => pg.getByRole("button", { name: "Cadastrar sala" }).click() },
  { nome: "11-aba-salas", url: `/diagnostico-situacional/ciclos/${C}`, tam: "desktop", acao: (pg) => pg.getByRole("tab", { name: "Salas" }).click() },
  { nome: "14-pdf-setorial", url: "/diagnostico-situacional/relatorios", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.getByRole("button", { name: /^Setorial/ }).click();
      await pg.getByRole("combobox").last().click();
      await pg.getByRole("option", { name: "UTI 1" }).click();
      const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 120000 }), pg.getByRole("button", { name: "PDF", exact: true }).click()]);
      await dl.saveAs(path.join(SAIDA, "relatorio-setorial-teste.pdf"));
      await pg.getByRole("button", { name: "Pré-visualizar" }).click();
      await pg.waitForTimeout(2500);
      await pg.getByText("Não conformidades por norma").first().scrollIntoViewIfNeeded();
    } },
  { nome: "15-tecnico-por-norma", url: "/diagnostico-situacional/relatorios", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.getByRole("button", { name: /^Técnico completo/ }).click();
      await pg.getByRole("button", { name: "Pré-visualizar" }).click();
      await pg.waitForTimeout(3000);
      await pg.getByText("Não conformidades por norma").first().scrollIntoViewIfNeeded();
    } },
  { nome: "16-entrega-direcao", url: "/diagnostico-situacional/relatorios", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.getByRole("button", { name: /^Entrega à direção/ }).click();
      await pg.getByLabel("Destinatário").fill("Diretoria Geral");
      await pg.getByLabel("Responsável pela entrega").fill("Coordenação de teste");
      await pg.getByRole("button", { name: "Preencher com o texto padrão" }).click();
      await pg.waitForTimeout(1500);
      const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 120000 }), pg.getByRole("button", { name: "PDF", exact: true }).click()]);
      await dl.saveAs(path.join(SAIDA, "relatorio-entrega-teste.pdf"));
      await pg.getByRole("button", { name: "Pré-visualizar" }).click();
      await pg.waitForTimeout(2500);
      await pg.getByText("Capa", { exact: true }).first().scrollIntoViewIfNeeded();
    } },
  { nome: "18-denominador-global", url: "/patients/dashboard-indicators", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.getByRole("button", { name: /Denominador global/ }).click();
      await pg.waitForTimeout(1500);
      const [folha] = await Promise.all([pg.waitForEvent("popup"), pg.getByRole("button", { name: /Imprimir folha/ }).click()]);
      await folha.waitForLoadState();
      await folha.evaluate(() => { window.print = () => {}; });
      await folha.pdf({ path: path.join(SAIDA, "denominador-global-teste.pdf"), format: "A4", printBackground: true, preferCSSPageSize: true });
      await folha.screenshot({ path: path.join(SAIDA, "18b-denominador-folha.png"), fullPage: true });
      await folha.close();
      await pg.locator("[role=dialog]").evaluate((e) => { e.scrollTop = 0; });
    } },
  { nome: "20-relatorio-com-denominador", url: "/patients/dashboard-indicators", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.waitForTimeout(1500);
      await pg.getByRole("button", { name: "Relatório PDF" }).nth(1).click();
      await pg.waitForTimeout(1500);
      const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 120000 }), pg.getByRole("button", { name: /Download PDF/ }).click()]);
      await dl.saveAs(path.join(SAIDA, "relatorio-operacional-com-denominador.pdf"));
      await pg.getByText(/Anexo 1 — Denominador global/).scrollIntoViewIfNeeded();
    } },
  { nome: "21-relatorio-ia-com-denominador", url: "/patients/dashboard-indicators", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.waitForTimeout(1500);
      const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 120000 }), pg.getByRole("button", { name: "Relatório PDF" }).first().click()]);
      await dl.saveAs(path.join(SAIDA, "relatorio-ia-com-denominador.pdf"));
    } },
  { nome: "19-dados-a-corrigir", url: "/patients/dashboard-indicators", tam: "desktop", janela: true,
    acao: async (pg) => {
      await pg.getByRole("button", { name: /com dados a corrigir/ }).click();
      await pg.waitForTimeout(800);
      const [ficha] = await Promise.all([pg.context().waitForEvent("page"), pg.getByRole("link", { name: /^Corrigir a ficha/ }).first().click()]);
      await ficha.waitForLoadState();
      console.log("ficha aberta em:", new URL(ficha.url()).pathname + new URL(ficha.url()).search);
      await ficha.close();
    } },
  { nome: "09-coleta-fotos-celular", url: `/diagnostico-situacional/coleta/${cycleSectors[0].id}`, tam: "mobile", acao: (pg) => pg.getByRole("button", { name: "Fotos do setor" }).click() },
];

async function esperarServidor(url, ms = 60000) {
  const ini = Date.now();
  while (Date.now() - ini < ms) {
    try { const r = await fetch(url); if (r.ok) return; } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Vite não respondeu");
}

const vite = spawn("npx", ["vite", "--host", "127.0.0.1", "--port", String(PORTA), "--strictPort"], { cwd: RAIZ, stdio: "ignore" });
try {
  await esperarServidor(`http://127.0.0.1:${PORTA}/`);
  mkdirSync(SAIDA, { recursive: true });
  // usa o Chromium do sistema quando a versão do Playwright do projeto não tem o seu navegador baixado
  const nav = await chromium.launch().catch(() => chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium", args: ["--headless", "--no-sandbox"] }));
  const erros = [];
  const so = (process.env.SO_TELAS ?? "").split(",").filter(Boolean);
  for (const t of telas.filter((x) => so.length === 0 || so.some((p) => x.nome.startsWith(p)))) {
    const ctx = await nav.newContext(t.tam === "mobile"
      ? { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(([chave, s, h, u]) => {
      localStorage.setItem(chave, s);
      localStorage.setItem(`selected_hospital_id:${u}`, h);
      localStorage.setItem("iras.sidebar.openGroups", JSON.stringify({ "Diagnóstico Situacional": true }));
    }, [`sb-${REF}-auth-token`, JSON.stringify(sessao), H, U]);
    await ctx.route(`${SUPA}/**`, responder);
    const pg = await ctx.newPage();
    pg.on("pageerror", (e) => erros.push(`${t.nome}: ${e.message}`));
    pg.on("console", (m) => { if (m.type() === "error") erros.push(`${t.nome} (console): ${m.text().slice(0, 200)}`); });
    await pg.goto(`http://127.0.0.1:${PORTA}${t.url}`, { waitUntil: "networkidle" });
    await pg.waitForTimeout(4500); // gráficos animados terminam de desenhar
    if (t.acao) { await t.acao(pg); await pg.waitForTimeout(1500); }
    // página inteira limitada a 3.500 px de altura (imagens muito altas não abrem em visualizadores)
    const altura = Math.min(3500, await pg.evaluate(() => document.documentElement.scrollHeight));
    await pg.screenshot({ path: path.join(SAIDA, `${t.nome}.png`), fullPage: t.tam !== "mobile" && !t.janela,
      ...(t.tam !== "mobile" && !t.janela ? { clip: { x: 0, y: 0, width: 1440, height: altura } } : {}) });
    await ctx.close();
    console.log("ok", t.nome);
  }
  await nav.close();
  if (erros.length) console.log("ERROS:\n" + [...new Set(erros)].join("\n"));
} finally {
  vite.kill("SIGTERM");
}
