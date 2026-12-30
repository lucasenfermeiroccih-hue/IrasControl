import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * nvh-ai: leitura consultiva dos números do NVH.
 * Envia à IA SOMENTE as contagens de public.nvh_ai_numbers (sem nome,
 * prontuário, número do GAL ou texto livre). Não grava nada.
 * Body: { hospital_id: string }
 */
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SISTEMA = `Você é especialista brasileiro em vigilância epidemiológica hospitalar (NVEH/NHE).
Leia as contagens de um núcleo hospitalar e ajude a equipe a priorizar.
Regras:
- Use só os números fornecidos. Não invente casos, taxas, limiares nem surtos.
- Aumento em relação às semanas anteriores é "sinal a verificar", nunca surto confirmado. Com números pequenos, diga que são pequenos.
- A semana atual está incompleta: não a compare como se estivesse fechada.
- Priorize notificações imediatas não enviadas, amostras sem resultado, semanas não fechadas e tarefas atrasadas.
- Português do Brasil, frases curtas. Responda APENAS com JSON válido:
{ "resumo": string (2 a 4 frases), "alertas": string[] (0 a 5), "sugestoes": string[] (2 a 5), "limitacoes": string }`;

const curto = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
const lista = (v: unknown) => (Array.isArray(v) ? v.map((x) => curto(x, 400)).filter(Boolean).slice(0, 6) : []);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Não autenticado" }, 401);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json().catch(() => ({}));
    const hospital = typeof body?.hospital_id === "string" ? body.hospital_id : "";
    if (!/^[0-9a-f-]{36}$/.test(hospital)) return json({ error: "Hospital inválido" }, 400);
    const { data: numeros, error } = await sb.rpc("nvh_ai_numbers", { p_hospital: hospital });
    if (error) return json({ error: "Sem permissão para analisar este hospital" }, 403);

    const chave = Deno.env.get("OPENAI_API_KEY");
    if (!chave) return json({ error: "A chave da IA (OPENAI_API_KEY) não está configurada no Supabase" }, 500);
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("NVH_AI_MODEL") || "gpt-4o-mini", temperature: 0.2, response_format: { type: "json_object" },
        messages: [{ role: "system", content: SISTEMA }, { role: "user", content: JSON.stringify(numeros).slice(0, 40000) }],
      }),
    });
    if (!resp.ok) {
      console.error("IA:", resp.status, (await resp.text()).slice(0, 500));
      return resp.status === 429 ? json({ error: "Limite de uso da IA atingido. Tente de novo em alguns minutos." }, 429) : json({ error: "A IA não respondeu. Tente de novo." }, 502);
    }
    let r: Record<string, unknown> = {};
    try { r = JSON.parse((await resp.json())?.choices?.[0]?.message?.content ?? "{}") ?? {}; } catch { r = {}; }
    const saida = { resumo: curto(r.resumo, 1200), alertas: lista(r.alertas), sugestoes: lista(r.sugestoes), limitacoes: curto(r.limitacoes, 500) };
    if (!saida.resumo) return json({ error: "A IA devolveu uma resposta vazia. Tente de novo." }, 502);
    return json(saida);
  } catch (e) {
    console.error("nvh-ai:", e);
    return json({ error: "Erro inesperado na análise" }, 500);
  }
});
