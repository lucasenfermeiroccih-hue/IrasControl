import { useMemo, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarClock, Pencil, Plus, Repeat, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { excluirTarefa, gravar, useAcao, useLista, useNvh } from "../api";
import { Filtros } from "../components/filtros";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, SELECT, Selo, Texto } from "../components/ui";
import { useFiltros } from "../components/useFiltros";
import { DIAS_FEITO, ETAPAS, ordenar, PRIORIDADES, prazoDe, type Etapa } from "../lib/kanban";
import { br, hoje } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import type { Tarefa } from "../types";

const PRAZO = [["atrasada", "Atrasadas"], ["hoje", "Vencem hoje"], ["semana", "Próximos 7 dias"]] as const;
const TOM = { urgente: "vermelho", alta: "ambar", normal: "azul", baixa: "cinza" } as const;

export default function Kanban() {
  const { pode, hospitalId } = useNvh(), edita = pode("edit");
  const q = useLista("nvh_tasks"), h = hoje();
  const { v, set, um } = useFiltros();
  const [ed, setEd] = useState<Partial<Tarefa> | null>(null);
  const [sobre, setSobre] = useState<Etapa | null>(null);
  // o cartão muda de coluna na hora; se o servidor recusar, volta
  const [indo, setIndo] = useState<Record<string, Etapa>>({});
  const mover = useAcao(({ t, etapa }: { t: Tarefa; etapa: Etapa }) => gravar("nvh_tasks", hospitalId!, { etapa }, t.id));
  const levar = (t: Tarefa, etapa: Etapa) => {
    if (t.etapa === etapa || mover.isPending) return;
    setIndo((a) => ({ ...a, [t.id]: etapa }));
    mover.mutate({ t, etapa }, { onSettled: () => setIndo((a) => { const n = { ...a }; delete n[t.id]; return n; }) });
  };
  const todas = useMemo(() => (q.data ?? []).map((t) => (indo[t.id] ? { ...t, etapa: indo[t.id] } : t)), [q.data, indo]);
  const pessoas = useMemo(() => [...new Set((q.data ?? []).map((t) => t.responsavel?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "pt-BR")), [q.data]);
  const busca = normalizar(v("q")), filtra = !!(v("q") || v("resp") || v("prio") || v("prazo"));
  const lista = todas.filter((t) => (!v("resp") || (v("resp") === "-" ? !t.responsavel : t.responsavel?.trim() === v("resp"))) && (!v("prio") || t.prioridade === v("prio"))
    && (!v("prazo") || (t.etapa !== "feito" && (v("prazo") === "atrasada" ? t.vence < h : v("prazo") === "hoje" ? t.vence === h : t.vence >= h && prazoDe(t.vence, h) <= 7)))
    && (!busca || normalizar(`${t.titulo} ${t.detalhe ?? ""} ${t.responsavel ?? ""}`).includes(busca)));
  const soltar = (e: DragEvent, etapa: Etapa) => { e.preventDefault(); setSobre(null); const t = todas.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (t && edita) levar(t, etapa); };

  return (
    <NvhShell titulo="Kanban do NVH" descricao="As tarefas do núcleo por etapa. É a mesma lista da Rotina: concluir em um lugar conclui no outro"
      acoes={<><Button asChild variant="outline"><Link to="/nvh/conferencia">Trazer pendências</Link></Button>{edita && <Button onClick={() => setEd({ etapa: "a_fazer", prioridade: "normal", repete: "nao", vence: h })}><Plus className="mr-1 h-4 w-4" />Novo cartão</Button>}</>}>
      <Filtros algum={filtra} limpar={() => set({ q: "", resp: "", prio: "", prazo: "" })}>
        <Input aria-label="Buscar cartão" placeholder="Buscar" value={v("q")} onChange={(e) => um("q")(e.target.value)} />
        <Lista valor={v("resp")} vazio="Todos os responsáveis" opcoes={[...pessoas.map((p) => [p, p] as [string, string]), ["-", "Sem responsável"]]} onChange={um("resp")} />
        <Lista valor={v("prio")} vazio="Todas as prioridades" opcoes={PRIORIDADES} onChange={um("prio")} />
        <Lista valor={v("prazo")} vazio="Qualquer prazo" opcoes={PRAZO} onChange={um("prazo")} />
      </Filtros>
      {q.isError ? <Falha erro={q.error as Error} tentar={() => q.refetch()} /> : q.isLoading ? <Carregando /> : (
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ETAPAS.map(([etapa, nome]) => {
            const { cartoes, antigos } = ordenar(lista, etapa, h);
            return (
              <section key={etapa} aria-label={nome} onDragOver={(e) => { if (edita) { e.preventDefault(); setSobre(etapa); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(null); }} onDrop={(e) => soltar(e, etapa)}
                className={cn("rounded-2xl border bg-muted/40 p-2 transition-colors", sobre === etapa && "border-primary bg-primary/10")}>
                <h2 className="flex items-center justify-between px-2 py-1.5 text-sm font-semibold">{nome}<span className="rounded-full bg-background px-2 py-0.5 text-xs font-medium tabular-nums">{cartoes.length}</span></h2>
                <ul className="space-y-2">
                  {cartoes.map((t) => <Cartao key={t.id} t={t} hoje={h} edita={edita} levar={levar} abrir={() => setEd(t)} />)}
                </ul>
                {!cartoes.length && <p className="px-2 py-6 text-center text-xs text-muted-foreground">{filtra ? "Nada com estes filtros" : "Nenhum cartão"}</p>}
                {antigos > 0 && <p className="px-2 py-2 text-xs text-muted-foreground">Mais {antigos} {antigos === 1 ? "concluído" : "concluídos"} há mais de {DIAS_FEITO} dias, na <Link className="underline" to="/nvh/rotina">Rotina</Link></p>}
              </section>);
          })}
        </div>
      )}
      {ed && <CartaoDialog key={ed.id ?? "novo"} t={ed} pessoas={pessoas} edita={edita} onFechar={() => setEd(null)} />}
    </NvhShell>
  );
}

function Cartao({ t, hoje: h, edita, levar, abrir }: { t: Tarefa; hoje: string; edita: boolean; levar: (t: Tarefa, e: Etapa) => void; abrir: () => void }) {
  const feito = t.etapa === "feito";
  return (
    <li draggable={edita} onDragStart={(e) => { e.dataTransfer.setData("text/plain", t.id); e.dataTransfer.effectAllowed = "move"; }}
      className={cn("space-y-2 rounded-xl border bg-card p-3 shadow-sm", edita && "md:cursor-grab md:active:cursor-grabbing", !feito && t.vence < h && "border-rose-600/50")}>
      <div className="flex items-start gap-2"><p className={cn("min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]", feito && "text-muted-foreground line-through")}>{t.titulo}</p>
        <Button type="button" size="icon" variant="ghost" className="-mr-1 -mt-1 h-9 w-9 shrink-0" aria-label={`Abrir ${t.titulo}`} title="Abrir" onClick={abrir}><Pencil className="h-4 w-4" /></Button></div>
      {t.detalhe && <p className="line-clamp-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">{t.detalhe}</p>}
      <p className="flex flex-wrap items-center gap-1.5 text-xs">
        {t.prioridade !== "normal" && <Selo tom={TOM[t.prioridade]}>{PRIORIDADES.find(([k]) => k === t.prioridade)![1]}</Selo>}
        <Selo tom={feito ? "verde" : t.vence < h ? "vermelho" : t.vence === h ? "ambar" : "cinza"}><CalendarClock className="mr-1 h-3 w-3" />{feito ? `Feito ${br(t.feita_em)}` : t.vence < h ? `Atrasado ${br(t.vence)}` : t.vence === h ? "Hoje" : br(t.vence)}</Selo>
        {t.repete !== "nao" && <Selo tom="cinza"><Repeat className="mr-1 h-3 w-3" />{t.repete === "semanal" ? "Semanal" : "Mensal"}</Selo>}
      </p>
      {(t.responsavel || t.link) && <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="flex min-w-0 items-center gap-1">{t.responsavel && <><UserRound className="h-3 w-3 shrink-0" /><span className="truncate">{t.responsavel}</span></>}</span>
        {t.link && <Link to={t.link} className="flex shrink-0 items-center gap-0.5 font-medium text-foreground hover:underline">Abrir registro<ArrowUpRight className="h-3 w-3" /></Link>}</p>}
      {edita && <select aria-label={`Mover ${t.titulo}`} value={t.etapa} onChange={(e) => levar(t, e.target.value as Etapa)} className={cn(SELECT, "h-9 text-xs")}>{ETAPAS.map(([k, r]) => <option key={k} value={k}>{k === t.etapa ? `Em: ${r}` : `Mover para ${r}`}</option>)}</select>}
    </li>
  );
}

function CartaoDialog({ t, pessoas, edita, onFechar }: { t: Partial<Tarefa>; pessoas: string[]; edita: boolean; onFechar: () => void }) {
  const { hospitalId } = useNvh();
  const [f, setF] = useState(t);
  const m = <K extends keyof Tarefa>(k: K, x: Tarefa[K] | null) => setF((a) => ({ ...a, [k]: x }));
  const salvar = useAcao(() => gravar("nvh_tasks", hospitalId!, { titulo: f.titulo!.trim(), detalhe: f.detalhe?.trim() || null, responsavel: f.responsavel?.trim() || null, vence: f.vence, repete: f.repete, prioridade: f.prioridade, etapa: f.etapa, link: f.link ?? null }, t.id), t.id ? "Cartão salvo" : "Cartão criado");
  const apagar = useAcao(() => excluirTarefa(t.id!), "Cartão excluído");
  const ok = (f.titulo ?? "").trim().length >= 3 && !!f.vence, ocupado = salvar.isPending || apagar.isPending;
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t.id ? "Cartão" : "Novo cartão"}</DialogTitle><DialogDescription>Todo o núcleo vê este quadro</DialogDescription></DialogHeader>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (ok) salvar.mutate(undefined as never, { onSuccess: onFechar }); }}>
          <CampoForm rotulo="O que fazer *" className="sm:col-span-2" para="kb-ti"><Texto id="kb-ti" valor={f.titulo} disabled={!edita} onChange={(x) => m("titulo", x)} /></CampoForm>
          <CampoForm rotulo="Detalhe" className="sm:col-span-2" para="kb-de"><Textarea id="kb-de" rows={3} disabled={!edita} value={f.detalhe ?? ""} onChange={(e) => m("detalhe", e.target.value)} /></CampoForm>
          <CampoForm rotulo="Responsável" para="kb-re"><Texto id="kb-re" lista="kb-pessoas" valor={f.responsavel} disabled={!edita} onChange={(x) => m("responsavel", x)} /><datalist id="kb-pessoas">{pessoas.map((p) => <option key={p} value={p} />)}</datalist></CampoForm>
          <CampoForm rotulo="Prazo *" para="kb-ve"><Texto id="kb-ve" tipo="date" valor={f.vence} disabled={!edita} onChange={(x) => m("vence", x)} /></CampoForm>
          <CampoForm rotulo="Prioridade" para="kb-pr"><Lista id="kb-pr" valor={f.prioridade} vazio="Normal" opcoes={PRIORIDADES.filter(([k]) => k !== "normal")} disabled={!edita} onChange={(x) => m("prioridade", (x || "normal") as Tarefa["prioridade"])} /></CampoForm>
          <CampoForm rotulo="Repete" para="kb-rp" dica="Ao concluir, o próximo cartão nasce sozinho"><Lista id="kb-rp" valor={f.repete === "nao" ? "" : f.repete} vazio="Não" opcoes={[["semanal", "Toda semana"], ["mensal", "Todo mês"]]} disabled={!edita} onChange={(x) => m("repete", (x || "nao") as Tarefa["repete"])} /></CampoForm>
          <DialogFooter className="gap-2 sm:col-span-2">
            {edita && t.id && <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={ocupado} onClick={() => window.confirm(`Excluir “${t.titulo}”?`) && apagar.mutate(undefined as never, { onSuccess: onFechar })}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button>}
            <Button type="button" variant="outline" onClick={onFechar}>{edita ? "Cancelar" : "Fechar"}</Button>
            {edita && <Button type="submit" disabled={!ok || ocupado}>Salvar</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
