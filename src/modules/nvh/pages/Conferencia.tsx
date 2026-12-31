import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, CheckCircle2, KanbanSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { gravar, useAcao, useLista, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha, Lista, Selo, useParcial } from "../components/ui";
import type { Nivel, Pendencia } from "../lib/conferencia";
import { cartaoDaPendencia, noQuadro } from "../lib/kanban";
import { hoje } from "../lib/semana";
import { usePendencias } from "../usePendencias";

const NIVEL: Record<Nivel, { r: string; tom: "vermelho" | "ambar" | "azul" }> = { critico: { r: "Crítico", tom: "vermelho" }, atencao: { r: "Atenção", tom: "ambar" }, revisar: { r: "Revisar", tom: "azul" } };
export function ListaPendencias({ itens }: { itens: Pendencia[] }) {
  const { pode, hospitalId } = useNvh(), tarefas = useLista("nvh_tasks", pode("edit"));
  const criar = useAcao((p: Pendencia) => gravar("nvh_tasks", hospitalId!, cartaoDaPendencia(p, hoje())), "Cartão criado em “A fazer” no Kanban");
  return <ul className="divide-y rounded-xl border bg-card">{itens.map((p) => {
    const ja = noQuadro(p, tarefas.data ?? []);
    return <li key={p.id} className="flex items-center hover:bg-accent/50"><Link to={p.para} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3"><span className="min-w-0"><span className="block font-medium">{p.titulo}</span><span className="block truncate text-xs text-muted-foreground">{p.area} · {p.detalhe}</span></span><Selo tom={NIVEL[p.nivel].tom}>{NIVEL[p.nivel].r}</Selo></Link>
      {/* tarefa atrasada já é um cartão */}
      {pode("edit") && tarefas.data && p.area !== "Rotina" && <Button size="icon" variant="ghost" className="mr-2 h-10 w-10 shrink-0" disabled={ja || criar.isPending} title={ja ? "Já está no Kanban" : "Levar ao Kanban"} aria-label={`${ja ? "Já está no Kanban" : "Levar ao Kanban"}: ${p.titulo}, ${p.detalhe}`} onClick={() => criar.mutate(p)}>{ja ? <Check className="h-4 w-4 text-emerald-600" /> : <KanbanSquare className="h-4 w-4" />}</Button>}
    </li>;
  })}</ul>;
}
export default function Conferencia() {
  const { itens, erro, tentar } = usePendencias();
  const [area, setArea] = useState(""), [nivel, setNivel] = useState("");
  const f = (itens ?? []).filter((p) => (!area || p.area === area) && (!nivel || p.nivel === nivel));
  const { visiveis, mais } = useParcial(f);
  return (
    <NvhShell titulo="Conferência" descricao="Prazos vencidos, dados que não batem e pendências, conferidos a cada abertura">
      <div className="grid gap-2 sm:grid-cols-2"><Lista valor={area} vazio="Todas as áreas" opcoes={[...new Set((itens ?? []).map((p) => p.area))].map((a) => [a, a] as [string, string])} onChange={setArea} /><Lista valor={nivel} vazio="Todos os níveis" opcoes={Object.entries(NIVEL).map(([k, v]) => [k, v.r] as [string, string])} onChange={setNivel} /></div>
      {erro ? <Falha erro={erro} tentar={tentar} /> : !itens ? <Carregando /> : f.length ? <ListaPendencias itens={visiveis} /> : <p className="flex items-center justify-center gap-2 rounded-xl border p-8"><CheckCircle2 className="h-5 w-5 text-emerald-600" />Nenhuma pendência</p>}
      {mais}
    </NvhShell>
  );
}
