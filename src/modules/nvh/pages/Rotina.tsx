import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ListChecks, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { excluirTarefa, gravar, useAcao, useLista, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, Selo, Texto, Vazio } from "../components/ui";
import { CONFERENCIAS, FREQUENCIAS, OPCOES_REPETE, primeiroPrazo } from "../lib/rotina";
import { br, hoje } from "../lib/semana";
import type { Tarefa } from "../types";

const VAZIA: Partial<Tarefa> = { titulo: "", vence: "", repete: "nao" };
export default function Rotina() {
  const { pode, hospitalId } = useNvh();
  const q = useLista("nvh_tasks");
  const [f, setF] = useState<Partial<Tarefa>>({ ...VAZIA, vence: hoje() });
  const [feitas, setFeitas] = useState(false);
  const [fora, setFora] = useState<Set<string> | null>(null); // null = janela fechada; o conjunto é o que foi desmarcado
  const [freq, setFreq] = useState("");
  const criar = useAcao(async (ts: Partial<Tarefa>[]) => { for (const t of ts) await gravar("nvh_tasks", hospitalId!, t); }, "Rotina atualizada");
  const marcar = useAcao((t: Tarefa) => gravar("nvh_tasks", hospitalId!, { feita_em: t.feita_em ? null : new Date().toISOString() }, t.id));
  const apagar = useAcao((id: string) => excluirTarefa(id), "Tarefa excluída");
  const abertas = (q.data ?? []).filter((t) => !t.feita_em), prontas = (q.data ?? []).filter((t) => t.feita_em).reverse().slice(0, 100);
  // só o que ainda não está aberto: carregar de novo não repete tarefa
  const faltam = CONFERENCIAS.filter((s) => !abertas.some((t) => t.titulo === s.titulo));
  const escolhidas = fora ? faltam.filter((c) => !fora.has(c.titulo)) : [];
  const cadastrar = () => criar.mutate(escolhidas.map((c) => ({ titulo: c.titulo, detalhe: c.detalhe ?? null, link: c.link ?? null, repete: c.repete, vence: primeiroPrazo(c, hoje()) })), { onSuccess: () => setFora(null) });
  const botao = pode("edit") && !!q.data && faltam.length > 0 && <Button variant="outline" onClick={() => setFora(new Set())}><ListChecks className="mr-1 h-4 w-4" />Cadastrar conferências ({faltam.length})</Button>;
  const grupos = [...FREQUENCIAS, ["nao", "Sem repetição", ""] as const].map(([k, r]) => ({ k, r, itens: abertas.filter((t) => t.repete === k) })).filter((g) => g.itens.length);
  const vistos = grupos.some((g) => g.k === freq) ? grupos.filter((g) => g.k === freq) : grupos;
  const linha = (t: Tarefa) => (
    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
      <Checkbox checked={!!t.feita_em} disabled={!pode("edit") || marcar.isPending} aria-label={`Concluir ${t.titulo}`} onCheckedChange={() => marcar.mutate(t)} />
      <div className="min-w-0 flex-1"><p className={cn("font-medium", t.feita_em && "text-muted-foreground line-through")}>{t.titulo}</p><p className="text-xs text-muted-foreground">{[t.responsavel, t.detalhe, t.repete !== "nao" && `repete ${FREQUENCIAS.find(([k]) => k === t.repete)?.[2]}`].filter(Boolean).join(" · ")}</p></div>
      <Selo tom={t.feita_em ? "verde" : t.vence < hoje() ? "vermelho" : t.vence === hoje() ? "ambar" : "cinza"}>{t.feita_em ? `Feita ${br(t.feita_em)}` : br(t.vence)}</Selo>
      {t.link && !t.feita_em && <Button asChild size="icon" variant="ghost"><Link to={t.link} aria-label={`Abrir a tela de ${t.titulo}`}><ArrowRight className="h-4 w-4" /></Link></Button>}
      {pode("edit") && !t.feita_em && <Button size="icon" variant="ghost" aria-label={`Excluir ${t.titulo}`} disabled={apagar.isPending} onClick={() => window.confirm(`Excluir “${t.titulo}”?`) && apagar.mutate(t.id)}><Trash2 className="h-4 w-4" /></Button>}
    </li>);
  return (
    <NvhShell titulo="Rotina do núcleo" descricao="Conferências, entregas e tarefas do setor. Ao concluir, a próxima nasce sozinha" acoes={botao}>
      {pode("edit") && <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); criar.mutate([f], { onSuccess: () => setF({ ...VAZIA, vence: hoje() }) }); }}>
        <CampoForm rotulo="Tarefa" className="sm:col-span-4" para="k-ti"><Texto id="k-ti" valor={f.titulo} onChange={(v) => setF({ ...f, titulo: v })} /></CampoForm>
        <CampoForm rotulo="Prazo" className="sm:col-span-2" para="k-ve"><Texto id="k-ve" tipo="date" valor={f.vence} onChange={(v) => setF({ ...f, vence: v })} /></CampoForm>
        <CampoForm rotulo="Responsável" className="sm:col-span-2" para="k-re"><Texto id="k-re" valor={f.responsavel} onChange={(v) => setF({ ...f, responsavel: v || null })} /></CampoForm>
        <CampoForm rotulo="Detalhe" className="sm:col-span-2" para="k-de"><Texto id="k-de" valor={f.detalhe} onChange={(v) => setF({ ...f, detalhe: v || null })} /></CampoForm>
        <CampoForm rotulo="Repete" para="k-rp"><Lista id="k-rp" valor={f.repete} vazio="—" opcoes={[["nao", "Não"], ...OPCOES_REPETE]} onChange={(v) => setF({ ...f, repete: (v || "nao") as Tarefa["repete"] })} /></CampoForm>
        <Button type="submit" className="self-end" disabled={(f.titulo ?? "").trim().length < 3 || !f.vence || criar.isPending}><Plus className="mr-1 h-4 w-4" />Incluir</Button>
      </form>}
      {q.isError ? <Falha erro={q.error as Error} tentar={() => q.refetch()} /> : q.isLoading ? <Carregando /> : abertas.length ? <>
        {grupos.length > 1 && <div className="flex flex-wrap gap-2">{[{ k: "", r: "Todas", itens: abertas }, ...grupos].map((g) => <Button key={g.k} size="sm" variant={(vistos.length === 1 ? vistos[0].k : "") === g.k ? "default" : "outline"} onClick={() => setFreq(g.k)}>{g.r} ({g.itens.length})</Button>)}</div>}
        {vistos.map((g) => <section key={g.k} className="space-y-2"><h2 className="font-semibold">{g.r}</h2><ul className="divide-y rounded-xl border bg-card">{g.itens.map(linha)}</ul></section>)}
      </> : (
        <Vazio titulo="Nada pendente" />)}
      {prontas.length > 0 && <div><Button variant="ghost" size="sm" onClick={() => setFeitas(!feitas)}>{feitas ? "Ocultar" : "Ver"} concluídas ({prontas.length})</Button>{feitas && <ul className="mt-2 divide-y rounded-xl border bg-card">{prontas.map(linha)}</ul>}</div>}
      <Dialog open={!!fora} onOpenChange={(a) => !a && setFora(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Conferências do setor</DialogTitle><DialogDescription>Do manual e da passagem de serviço do núcleo. Desmarque o que o setor não faz; o prazo e o responsável podem ser mudados no Kanban.</DialogDescription></DialogHeader>
          {FREQUENCIAS.map(([k, r, quando]) => { const cs = faltam.filter((c) => c.repete === k); return cs.length > 0 && <fieldset key={k} className="space-y-2"><legend className="text-sm font-semibold">{r} <span className="font-normal text-muted-foreground">· {quando}</span></legend>
            {cs.map((c) => <label key={c.titulo} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm"><Checkbox className="mt-0.5" checked={!fora?.has(c.titulo)} onCheckedChange={(v) => setFora((a) => { const n = new Set(a); if (v === true) n.delete(c.titulo); else n.add(c.titulo); return n; })} />
              <span><span className="font-medium">{c.titulo}</span>{c.detalhe && <span className="block text-xs text-muted-foreground">{c.detalhe}</span>}<span className="block text-xs text-muted-foreground">Primeira: {br(primeiroPrazo(c, hoje()))}</span></span></label>)}</fieldset>; })}
          <DialogFooter><Button variant="outline" onClick={() => setFora(null)}>Cancelar</Button><Button disabled={!escolhidas.length || criar.isPending} onClick={cadastrar}>{criar.isPending ? "Cadastrando…" : `Cadastrar ${escolhidas.length}`}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </NvhShell>
  );
}
