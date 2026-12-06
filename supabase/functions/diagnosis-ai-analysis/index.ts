import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * diagnosis-ai-analysis
 * Análise consultiva de um setor do Diagnóstico Situacional frente às normas
 * sanitárias e trabalhistas (RDC, portarias, leis, NR). Lê os dados com o
 * token de quem pediu (RLS vale), opcionalmente olha as fotos liberadas do
 * setor e das salas, e grava o resultado em diagnosis_ai_analyses.
 * Nunca altera respostas, riscos, ações nem status.
 * Body: { cycle_sector_id: string, include_photos?: boolean }
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const NORMAS = `Normas de referência (cite pelo nome exato; se não tiver certeza da vigência, escreva "confirmar vigência"):
- RDC 63/2011 (Anvisa): boas práticas de funcionamento dos serviços de saúde
- RDC 50/2002 (Anvisa): projetos físicos de estabelecimentos assistenciais de saúde
- RDC 36/2013 (Anvisa) e Portaria MS 529/2013: segurança do paciente e NSP
- Portaria MS 2.616/1998 e Lei 9.431/1997: programa e comissão de controle de infecção hospitalar
- RDC 42/2010 (Anvisa): preparação alcoólica para higiene das mãos
- RDC 15/2012 (Anvisa): processamento de produtos para saúde (CME)
- RDC 7/2010 (Anvisa): requisitos mínimos para UTI
- RDC 222/2018 (Anvisa): gerenciamento de resíduos de serviços de saúde (PGRSS)
- RDC 6/2012 (Anvisa): unidades de processamento de roupas
- RDC 216/2004 (Anvisa): boas práticas para serviços de alimentação
- RDC 509/2021 (Anvisa): gerenciamento de tecnologias em saúde
- RDC 611/2022 (Anvisa): radiologia diagnóstica e intervencionista
- RDC 786/2023 (Anvisa): laboratórios clínicos e postos de coleta
- RDC 34/2014 (Anvisa): boas práticas no ciclo do sangue
- Portaria GM/MS 3.523/1998 e RE Anvisa 9/2003: climatização e qualidade do ar interior
- NR 32 (MTE): segurança e saúde no trabalho em serviços de saúde
- Manual Anvisa de limpeza e desinfecção de superfícies em serviços de saúde
- Código de Segurança Contra Incêndio e Pânico do estado e normas do Corpo de Bombeiros
- Lei 13.709/2018 (LGPD): dados pessoais e sigilo de informações de pacientes`;

const SISTEMA = `Você é especialista brasileiro em vigilância sanitária hospitalar, controle de infecção (CCIH/SCIH), segurança do paciente e segurança do trabalho.
Analise o diagnóstico situacional de UM setor hospitalar e diga se ele se enquadra nas normas aplicáveis.

Regras:
- Use somente os dados fornecidos (respostas C/PC/NC/NA/NO, achados, referências dos requisitos e fotos). Não invente fatos, números ou artigos.
- C = conforme, PC = parcialmente conforme, NC = não conforme, NA = não se aplica, NO = não observado (lacuna de informação, não é conformidade).
- Itens sem resposta e NO limitam a conclusão: diga isso em "limitacoes" e use "sem_dados" quando faltar base.
- Cite normas apenas da lista de referência ou da coluna "ref" dos requisitos. Não cite número de artigo se não tiver certeza.
- Nas fotos, descreva só o que é visível (estrutura, limpeza, organização, sinalização, EPI, resíduos). Ignore pessoas e nunca descreva pacientes.
- As ações 5W2H são SUGESTÕES para a equipe avaliar: concretas, curtas, com prazo em dias (P0: até 7, P1: até 30, P2: até 90, P3: até 180).
- Português do Brasil, frases curtas. Responda APENAS com JSON válido, sem markdown.`;

const FORMATO = `{
  "resumo": string (3 a 5 frases),
  "enquadramento": "adequado" | "parcialmente_adequado" | "inadequado" | "dados_insuficientes",
  "normas": [{ "norma": string, "tema": string, "situacao": "atende" | "atende_parcialmente" | "nao_atende" | "sem_dados", "comentario": string, "requisitos": string[] (códigos HGNI) }] (3 a 10),
  "lacunas_criticas": [{ "requisito": string, "descricao": string, "norma": string }] (0 a 10, as mais graves primeiro),
  "pontos_fortes": string[] (0 a 5),
  "recomendacoes": string[] (3 a 8),
  "acoes_5w2h": [{ "what": string, "why": string, "where": string, "who": string (função/área, nunca nome de pessoa), "when_days": number, "how": string, "how_much": string, "priority": "P0"|"P1"|"P2"|"P3", "requisitos": string[], "norma": string }] (0 a 10, uma por problema relevante),
  "limitacoes": string
}`;

const curto = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
const lista = (v: unknown, n: number, m = 300) =>
  Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, n).map((x: string) => curto(x, m)) : [];
const um = <T extends string>(v: unknown, ok: readonly T[], padrao: T): T => (ok.includes(v as T) ? (v as T) : padrao);

type Rec = Record<string, unknown>;
const obj = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const objs = (v: unknown, n: number): Rec[] => (Array.isArray(v) ? v.slice(0, n).map(obj) : []);

/** Prazo máximo por prioridade (o mesmo que o prompt pede): P0 até 7 dias, P1 30, P2 90, P3 180. */
const PRAZO_MAX: Record<string, number> = { P0: 7, P1: 30, P2: 90, P3: 180 };
const prazo = (dias: unknown, prioridade: string) => {
  const max = PRAZO_MAX[prioridade] ?? 90;
  const n = Math.round(Number(dias));
  return Math.max(1, Math.min(max, Number.isFinite(n) && n > 0 ? n : Math.min(30, max)));
};

/** Resposta sem nada aproveitável (JSON quebrado ou vazio): não é salva, para não esconder a última análise boa. */
const vazia = (r: ReturnType<typeof sanear>) =>
  !r.resumo && r.normas.length === 0 && r.lacunas_criticas.length === 0 && r.acoes_5w2h.length === 0 && r.recomendacoes.length === 0;

function sanear(entrada: unknown) {
  const r = obj(entrada);
  const SIT = ["atende", "atende_parcialmente", "nao_atende", "sem_dados"] as const;
  const PRI = ["P0", "P1", "P2", "P3"] as const;
  return {
    resumo: curto(r.resumo, 1500),
    enquadramento: um(r.enquadramento, ["adequado", "parcialmente_adequado", "inadequado", "dados_insuficientes"] as const, "dados_insuficientes"),
    normas: objs(r.normas, 12).map((x) => ({
      norma: curto(x.norma, 120), tema: curto(x.tema, 200), situacao: um(x.situacao, SIT, "sem_dados"),
      comentario: curto(x.comentario, 600), requisitos: lista(x.requisitos, 20, 20),
    })).filter((x: { norma: string }) => x.norma),
    lacunas_criticas: objs(r.lacunas_criticas, 12).map((x) => ({
      requisito: curto(x.requisito, 20), descricao: curto(x.descricao, 500), norma: curto(x.norma, 120),
    })).filter((x: { descricao: string }) => x.descricao),
    pontos_fortes: lista(r.pontos_fortes, 6),
    recomendacoes: lista(r.recomendacoes, 10, 400),
    acoes_5w2h: objs(r.acoes_5w2h, 12).map((x) => {
      const priority = um(x.priority, PRI, "P2");
      return {
        what: curto(x.what, 400), why: curto(x.why, 400), where: curto(x.where, 200), who: curto(x.who, 120),
        when_days: prazo(x.when_days, priority), how: curto(x.how, 600),
        how_much: curto(x.how_much, 120), priority, requisitos: lista(x.requisitos, 10, 20),
        norma: curto(x.norma, 120),
      };
    }).filter((x: { what: string }) => x.what.length >= 3),
    limitacoes: curto(r.limitacoes, 800),
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Não autenticado" }, 401);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json().catch(() => ({}));
    const setorId = typeof body?.cycle_sector_id === "string" ? body.cycle_sector_id : "";
    const comFotos = body?.include_photos !== false;
    if (!/^[0-9a-f-]{36}$/.test(setorId)) return json({ error: "Setor inválido" }, 400);

    const { data: setor } = await sb.from("diagnosis_cycle_sectors").select("*").eq("id", setorId).maybeSingle();
    if (!setor) return json({ error: "Setor não encontrado ou sem acesso" }, 404);
    const { data: acesso } = await sb.rpc("diagnosis_my_access", { p_hospital: setor.hospital_id, p_cycle: setor.cycle_id });
    const perms: string[] = Array.isArray(acesso?.permissions) ? acesso.permissions : [];
    if (!perms.includes("diagnosis.reports.view")) return json({ error: "Sem permissão para analisar este setor" }, 403);

    const [{ data: ciclo }, { data: salas }, { data: resps }, { data: reqs }] = await Promise.all([
      sb.from("diagnosis_cycles").select("code, name").eq("id", setor.cycle_id).maybeSingle(),
      sb.from("diagnosis_cycle_environments").select("id, name, environment_type").eq("cycle_sector_id", setorId),
      sb.from("diagnosis_responses")
        .select("id, cycle_requirement_id, cycle_environment_id, status, finding, na_justification, priority, immediate_risk")
        .eq("cycle_sector_id", setorId).limit(5000),
      sb.from("diagnosis_cycle_requirements").select("id, code, domain_name, question, reference, criticality")
        .eq("cycle_id", setor.cycle_id).limit(2000),
    ]);
    const respostas = resps ?? [];
    const respondidos = respostas.filter((r) => r.status);
    if (respondidos.length === 0) return json({ error: "Responda os itens do setor antes de pedir a análise" }, 400);

    const req2 = new Map((reqs ?? []).map((q) => [q.id, q]));
    const sala = new Map((salas ?? []).map((s) => [s.id, s.name]));
    const linha = (r: (typeof respostas)[number]) => {
      const q = req2.get(r.cycle_requirement_id);
      if (!q) return "";
      const onde = r.cycle_environment_id ? ` [sala: ${sala.get(r.cycle_environment_id) ?? "?"}]` : "";
      const extra = r.status === "NA" ? curto(r.na_justification, 200) : curto(r.finding, 300);
      return `${q.code} | ${r.status}${r.priority ? `/${r.priority}` : ""}${r.immediate_risk ? " RISCO IMEDIATO" : ""} | ${q.criticality} | ${q.domain_name} | ${curto(q.question, 180)} | ref: ${q.reference ?? "-"}${onde}${extra ? ` | achado: ${extra}` : ""}`;
    };
    const grupo = (st: string[]) => respondidos.filter((r) => st.includes(r.status)).map(linha).filter(Boolean);
    const conta = (st: string) => respostas.filter((r) => r.status === st).length;

    const contexto = `Setor: ${setor.name} (${setor.code}${setor.reference_code ? `, avaliado com os requisitos de ${setor.reference_code}` : ""})
Macrogrupo: ${setor.macrogroup ?? "-"} · Classe ambiental: ${setor.environmental_class ?? "-"}
Ciclo: ${ciclo?.code ?? ""} ${ciclo?.name ?? ""}
Salas: ${(salas ?? []).map((s) => `${s.name} (${s.environment_type})`).join(", ") || "nenhuma cadastrada"}
Itens: ${respostas.length} · respondidos ${respondidos.length} · C ${conta("C")} · PC ${conta("PC")} · NC ${conta("NC")} · NA ${conta("NA")} · NO ${conta("NO")} · sem resposta ${respostas.length - respondidos.length}

NÃO CONFORMES E PARCIAIS (código | status/prioridade | criticidade | domínio | requisito | referência | achado):
${grupo(["NC", "PC"]).join("\n") || "nenhum"}

NÃO OBSERVADOS:
${grupo(["NO"]).join("\n") || "nenhum"}

CONFORMES:
${grupo(["C"]).slice(0, 250).join("\n") || "nenhum"}

NÃO SE APLICA:
${grupo(["NA"]).slice(0, 80).join("\n") || "nenhum"}`.slice(0, 60000);

    // Fotos liberadas do setor e das salas (link assinado de 10 min; só para a leitura da IA)
    const imagens: { type: "image_url"; image_url: { url: string; detail: "low" } }[] = [];
    let legendas = "";
    if (comFotos) {
      const { data: fotos } = await sb.from("diagnosis_photos")
        .select("storage_path, caption, cycle_environment_id")
        .eq("cycle_sector_id", setorId).eq("phase", "setor").eq("privacy_status", "ok").is("deleted_at", null)
        .order("created_at", { ascending: false }).limit(8);
      for (const [i, f] of (fotos ?? []).entries()) {
        const { data: u } = await sb.storage.from("diagnosis-evidence").createSignedUrl(f.storage_path, 600);
        if (!u?.signedUrl) continue;
        imagens.push({ type: "image_url", image_url: { url: u.signedUrl, detail: "low" } });
        legendas += `Foto ${i + 1}: ${curto(f.caption, 160) || "sem legenda"}${f.cycle_environment_id ? ` (sala ${sala.get(f.cycle_environment_id) ?? "?"})` : ""}\n`;
      }
    }

    const chave = Deno.env.get("OPENAI_API_KEY");
    if (!chave) return json({ error: "A chave da IA (OPENAI_API_KEY) não está configurada no Supabase" }, 500);
    const modelo = Deno.env.get("DIAGNOSIS_AI_MODEL") || "gpt-4o-mini";

    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelo,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${SISTEMA}\n\n${NORMAS}` },
          {
            role: "user",
            content: [
              { type: "text", text: `${contexto}\n\n${imagens.length ? `FOTOS DO SETOR (${imagens.length}):\n${legendas}` : "Sem fotos."}\n\nRetorne um JSON exatamente neste formato:\n${FORMATO}` },
              ...imagens,
            ],
          },
        ],
      }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      console.error("IA:", resp.status, t.slice(0, 500));
      if (resp.status === 429) return json({ error: "Limite de uso da IA atingido. Tente de novo em alguns minutos." }, 429);
      return json({ error: "A IA não respondeu. Tente de novo." }, 502);
    }
    const dados = await resp.json();
    const bruto = dados?.choices?.[0]?.message?.content ?? "{}";
    let parsed: unknown = {};
    try { parsed = JSON.parse(bruto); } catch {
      const m = String(bruto).match(/\{[\s\S]*\}/);
      try { parsed = m ? JSON.parse(m[0]) : {}; } catch { parsed = {}; }
    }
    const limpo = sanear(parsed);
    if (vazia(limpo)) {
      console.error("IA: resposta vazia ou inválida", String(bruto).slice(0, 300));
      return json({ error: "A IA devolveu uma resposta vazia ou inválida. Nada foi salvo e a última análise continua valendo. Tente de novo." }, 502);
    }
    const resultado = { ...limpo, fotos_analisadas: imagens.length };

    const { data: id, error } = await sb.rpc("diagnosis_save_ai_analysis", {
      p_cycle_sector: setorId, p_model: modelo, p_result: resultado,
    });
    if (error) return json({ error: error.message }, 400);
    const { data: analise } = await sb.from("diagnosis_ai_analyses").select("*").eq("id", id).maybeSingle();
    return json({ analysis: analise });
  } catch (e) {
    console.error("diagnosis-ai-analysis:", e);
    return json({ error: "Erro inesperado na análise" }, 500);
  }
});
