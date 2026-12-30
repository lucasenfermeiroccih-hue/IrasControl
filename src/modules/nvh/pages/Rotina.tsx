import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { excluirTarefa, gravar, useAcao, useLista, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, Selo, Texto, Vazio } from "../components/ui";
import { br, hoje, semanaDe, somaDias } from "../lib/semana";
import type { Tarefa } from "../types";

const VAZIA: Partial<Tarefa> = { titulo: "", vence: "", repete: "nao" };
/** Rotina da passagem de serviço da coordenação; dia = dias depois do domingo. */
const SUGERIDAS: { titulo: string; dia: number; detalhe?: string; repete: "semanal" | "mensal" }[] = [
  { titulo: "Consultar resultados pendentes no GAL", dia: 1, repete: "semanal" },
  { titulo: "Fechar a semana e enviar a planilha epidemiológica ao Município e ao Estado", dia: 2, detalhe: "Durante o dia. Sem casos, vai a notificação negativa. Guardar o comprovante", repete: "semanal" },
  { titulo: "Conferir e organizar as fichas para a entrega de quarta", dia: 2, detalhe: "Véspera da entrega", repete: "semanal" },
  { titulo: "Entregar as fichas ao supervisor da Vigilância Municipal", dia: 3, detalhe: "Pela manhã. Levar a relação de remessa e colher o recibo", repete: "semanal" },
  { titulo: "Atualizar e enviar a planilha da RENAVEH", dia: 3, detalhe: "Durante o dia. Guardar o comprovante", repete: "semanal" },
  { titulo: "Digitar os acidentes de trânsito no formulário do Estado", dia: 4, repete: "semanal" },
  { titulo: "Conferir materiais e insumos do LACEN e pedir reposição", dia: 5, repete: "semanal" },
  { titulo: "Reunião do núcleo, com ata", dia: 5, repete: "mensal" },
];

export default function Rotina() {
  const { pode, hospitalId } = useNvh();
  const q = useLista("nvh_tasks");
  const [f, setF] = useState<Partial<Tarefa>>({ ...VAZIA, vence: hoje() });
  const [feitas, setFeitas] = useState(false);
  const criar = useAcao(async (ts: Partial<Tarefa>[]) => { for (const t of ts) await gravar("nvh_tasks", hospitalId!, t); }, "Rotina atualizada");
  const marcar = useAcao((t: Tarefa) => gravar("nvh_tasks", hospitalId!, { feita_em: t.feita_em ? null : new Date().toISOString() }, t.id));
  const apagar = useAcao((id: string) => excluirTarefa(id), "Tarefa excluída");
  const abertas = (q.data ?? []).filter((t) => !t.feita_em), prontas = (q.data ?? []).filter((t) => t.feita_em).reverse().slice(0, 100);
  const dom = semanaDe(hoje()).inicio;
  // só o que ainda não está aberto: carregar de novo não repete tarefa
  const faltam = SUGERIDAS.filter((s) => !abertas.some((t) => t.titulo === s.titulo));
  const carregar = () => criar.mutate(faltam.map(({ dia, ...t }) => ({ ...t, vence: somaDias(dom, dia) < hoje() ? somaDias(dom, dia + 7) : somaDias(dom, dia) })));
  const linha = (t: Tarefa) => (
    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
      <Checkbox checked={!!t.feita_em} disabled={!pode("edit") || marcar.isPending} aria-label={`Concluir ${t.titulo}`} onCheckedChange={() => marcar.mutate(t)} />
      <div className="min-w-0 flex-1"><p className={cn("font-medium", t.feita_em && "text-muted-foreground line-through")}>{t.titulo}</p><p className="text-xs text-muted-foreground">{[t.responsavel, t.detalhe, t.repete !== "nao" && `repete ${t.repete === "semanal" ? "toda semana" : "todo mês"}`].filter(Boolean).join(" · ")}</p></div>
      <Selo tom={t.feita_em ? "verde" : t.vence < hoje() ? "vermelho" : t.vence === hoje() ? "ambar" : "cinza"}>{t.feita_em ? `Feita ${br(t.feita_em)}` : br(t.vence)}</Selo>
      {pode("edit") && !t.feita_em && <Button size="icon" variant="ghost" aria-label={`Excluir ${t.titulo}`} disabled={apagar.isPending} onClick={() => window.confirm(`Excluir “${t.titulo}”?`) && apagar.mutate(t.id)}><Trash2 className="h-4 w-4" /></Button>}
    </li>);
  return (
    <NvhShell titulo="Rotina do núcleo" descricao="Entregas da semana e tarefas administrativas" acoes={pode("edit") && !!q.data && abertas.length > 0 && faltam.length > 0 && <Button variant="outline" disabled={criar.isPending} onClick={carregar}>Carregar a rotina da coordenação</Button>}>
      {pode("edit") && <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); criar.mutate([f], { onSuccess: () => setF({ ...VAZIA, vence: hoje() }) }); }}>
        <CampoForm rotulo="Tarefa" className="sm:col-span-4" para="k-ti"><Texto id="k-ti" valor={f.titulo} onChange={(v) => setF({ ...f, titulo: v })} /></CampoForm>
        <CampoForm rotulo="Prazo" className="sm:col-span-2" para="k-ve"><Texto id="k-ve" tipo="date" valor={f.vence} onChange={(v) => setF({ ...f, vence: v })} /></CampoForm>
        <CampoForm rotulo="Responsável" className="sm:col-span-2" para="k-re"><Texto id="k-re" valor={f.responsavel} onChange={(v) => setF({ ...f, responsavel: v || null })} /></CampoForm>
        <CampoForm rotulo="Detalhe" className="sm:col-span-2" para="k-de"><Texto id="k-de" valor={f.detalhe} onChange={(v) => setF({ ...f, detalhe: v || null })} /></CampoForm>
        <CampoForm rotulo="Repete" para="k-rp"><Lista id="k-rp" valor={f.repete} vazio="—" opcoes={[["nao", "Não"], ["semanal", "Semanal"], ["mensal", "Mensal"]]} onChange={(v) => setF({ ...f, repete: (v || "nao") as Tarefa["repete"] })} /></CampoForm>
        <Button type="submit" className="self-end" disabled={(f.titulo ?? "").trim().length < 3 || !f.vence || criar.isPending}><Plus className="mr-1 h-4 w-4" />Incluir</Button>
      </form>}
      {q.isError ? <Falha erro={q.error as Error} tentar={() => q.refetch()} /> : q.isLoading ? <Carregando /> : abertas.length ? <ul className="divide-y rounded-xl border bg-card">{abertas.map(linha)}</ul> : (
        <Vazio titulo="Nada pendente">{pode("edit") && faltam.length > 0 && <Button variant="outline" disabled={criar.isPending} onClick={() => carregar()}>Carregar a rotina da coordenação</Button>}</Vazio>)}
      {prontas.length > 0 && <div><Button variant="ghost" size="sm" onClick={() => setFeitas(!feitas)}>{feitas ? "Ocultar" : "Ver"} concluídas ({prontas.length})</Button>{feitas && <ul className="mt-2 divide-y rounded-xl border bg-card">{prontas.map(linha)}</ul>}</div>}
    </NvhShell>
  );
}
