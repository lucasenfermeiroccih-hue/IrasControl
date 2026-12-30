import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useHistorico, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha, Lista, Vazio } from "../components/ui";

const TABELA: Record<string, string> = { nvh_book: "Livro", nvh_patients: "Paciente", nvh_notifications: "SINAN", nvh_samples: "GAL", nvh_traffic: "Trânsito", nvh_rabies: "Antirrábico", nvh_weeks: "Semana", nvh_tasks: "Rotina", nvh_settings: "Configurações" };
const curto = (v: unknown) => { const s = v == null || v === "" ? "vazio" : typeof v === "object" ? JSON.stringify(v) : String(v); return s.length > 80 ? `${s.slice(0, 80)}…` : s; };

export default function Historico() {
  const { hospitalId } = useNvh();
  const [n, setN] = useState(200), [t, setT] = useState("");
  const h = useHistorico(n);
  const ids = [...new Set((h.data ?? []).map((x) => x.user_id).filter((x): x is string => !!x))].sort();
  const nomes = useQuery({ queryKey: ["nvh", hospitalId, "nomes", ids.join()], enabled: ids.length > 0, queryFn: async () => new Map(((await supabase.from("profiles").select("user_id, full_name").in("user_id", ids)).data ?? []).map((p) => [p.user_id, p.full_name])) });
  const lista = (h.data ?? []).filter((x) => !t || x.tabela === t);
  return (
    <NvhShell titulo="Histórico" descricao="Quem mudou, quando e o que mudou. Ninguém altera ou apaga estes registros">
      <div className="max-w-xs"><Lista valor={t} vazio="Tudo" opcoes={Object.entries(TABELA)} onChange={setT} /></div>
      {h.isError ? <Falha erro={h.error as Error} tentar={() => h.refetch()} /> : !h.data ? <Carregando /> : !lista.length ? <Vazio titulo="Nada registrado" /> : (
        <ul className="divide-y rounded-xl border bg-card">{lista.map((x) => (
          <li key={x.id} className="px-4 py-3 text-sm">
            <p><span className="font-medium">{nomes.data?.get(x.user_id ?? "") ?? "Usuário"}</span> {x.acao} {TABELA[x.tabela] ?? x.tabela} <span className="text-muted-foreground">· {new Date(x.created_at).toLocaleString("pt-BR")}</span></p>
            {x.justificativa && <p>Justificativa: {x.justificativa}</p>}
            <ul className="text-xs text-muted-foreground">{Object.entries(x.campos).map(([k, v]) => k === "respostas" ? <li key={k}>respostas da ficha: {Object.keys(v as object).length} campo(s)</li> : <li key={k} className="break-words">{k}: {curto((v as { de: unknown }).de)} → {curto((v as { para: unknown }).para)}</li>)}</ul>
          </li>))}</ul>)}
      {(h.data?.length ?? 0) >= n && <Button variant="ghost" className="w-full" onClick={() => setN(n + 200)}>Mostrar mais antigos</Button>}
    </NvhShell>
  );
}
