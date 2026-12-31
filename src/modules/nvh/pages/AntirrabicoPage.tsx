import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { gravar, useAcao, useLista, useNvh, usePacientes } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { ExcluirFicha, Icone } from "../components/FichaAcoes";
import { Filtros } from "../components/filtros";
import { useFiltros } from "../components/useFiltros";
import { mesesDe, opcoesDe } from "../lib/painel";
import { SeletorPaciente } from "../components/PacienteDialog";
import { CampoForm, Falha, Lista, Selo, Texto, useParcial, Vazio } from "../components/ui";
import { aplicarDose, criarDoses, proximaDose } from "../lib/antirrabico";
import { RABIES_STATUS as STATUS } from "../lib/areas";
import { br, hoje } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import { AGRAVO_RAIVA } from "../lib/livro";
import type { Antirrabico } from "../types";

const ESPECIES = ["Canina", "Felina", "Quiróptera (morcego)", "Primata (macaco)", "Gambá", "Raposa", "Herbívoro doméstico", "Outra"];

export default function AntirrabicoPage() {
  const { pode, hospitalId } = useNvh();
  const lista = useLista("nvh_rabies");
  const { mapa } = usePacientes();
  const [ed, setEd] = useState<Antirrabico | null | undefined>();
  const { v, set, um } = useFiltros();
  const q = v("q"), st = v("situacao"), es = v("especie"), dose = v("dose"), mes = v("mes"), idUrl = v("id"), pacUrl = v("paciente");
  const [excluir, setExcluir] = useState<Antirrabico | null>(null);
  const apagar = useAcao((m: string) => gravar("nvh_rabies", hospitalId!, { excluido: true, excluido_motivo: m }, excluir!.id), "Atendimento excluído");
  useEffect(() => { if (pacUrl && pode("edit")) setEd(null); const r = idUrl && lista.data?.find((x) => x.id === idUrl); if (r) setEd(r); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idUrl, pacUrl, lista.data]);
  const filtrada = useMemo(() => {
    const t = normalizar(q), h = hoje();
    const da = (r: Antirrabico) => { const p = r.status === "em_andamento" ? proximaDose(r.doses) : null; return !p ? "sem" : p.prevista < h ? "atrasada" : p.prevista === h ? "hoje" : "futura"; };
    return (lista.data ?? []).filter((r) => (st === "excluidos" ? r.excluido : !r.excluido && (!st || r.status === st)) && (!es || r.especie === es) && (!mes || r.exposicao.startsWith(mes)) && (!dose || da(r) === dose)
      && (!t || normalizar([mapa.get(r.patient_id)?.nome, mapa.get(r.patient_id)?.prontuario].join(" ")).includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista.data, q, st, es, dose, mes, mapa.size]);
  const { visiveis, mais } = useParcial(filtrada);
  return (
    <NvhShell titulo="Atendimento antirrábico" descricao="Exposição, esquema de doses e retorno" acoes={<><Button asChild variant="outline"><Link to={`/nvh/livro?agravo=${encodeURIComponent(AGRAVO_RAIVA)}`}>Planilha do soro</Link></Button>{pode("edit") && <Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Novo atendimento</Button>}</>}>
      <Input aria-label="Buscar atendimento" placeholder="Buscar por paciente ou prontuário" value={q} onChange={(e) => set({ q: e.target.value })} />
      <Filtros algum={!!(q || st || es || dose || mes)} limpar={() => set({ q: "", situacao: "", especie: "", dose: "", mes: "" })}>
        <Lista valor={st} vazio="Todas as situações" opcoes={[...Object.entries(STATUS), ["excluidos", "Excluídos"]] as [string, string][]} onChange={um("situacao")} />
        <Lista valor={dose} vazio="Todas as doses" opcoes={[["atrasada", "Dose atrasada"], ["hoje", "Dose hoje"], ["futura", "Próxima dose marcada"], ["sem", "Sem dose a fazer"]]} onChange={um("dose")} />
        <Lista valor={es} vazio="Todos os animais" opcoes={opcoesDe((lista.data ?? []).map((r) => r.especie))} onChange={um("especie")} />
        <Lista valor={mes} vazio="Todos os meses" opcoes={mesesDe((lista.data ?? []).map((r) => r.exposicao))} onChange={um("mes")} />
      </Filtros>
      {lista.isError ? <Falha erro={lista.error as Error} tentar={() => lista.refetch()} /> : lista.isLoading ? <Carregando /> : !visiveis.length ? <Vazio titulo={lista.data?.length ? "Nenhum atendimento com estes filtros" : "Nenhum atendimento"} /> : (
        <ul className="divide-y rounded-xl border bg-card">{visiveis.map((r) => {
          const p = r.status === "em_andamento" ? proximaDose(r.doses) : null;
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0"><p className="truncate font-medium">{mapa.get(r.patient_id)?.nome}</p><p className="text-xs text-muted-foreground">{r.especie} · exposição {br(r.exposicao)} · {r.doses.filter((d) => d.aplicada).length} de {r.doses.length} doses</p>{r.excluido && <p className="text-xs text-muted-foreground">Motivo: {r.excluido_motivo}</p>}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {p && <Selo tom={p.prevista < hoje() ? "vermelho" : p.prevista === hoje() ? "ambar" : "azul"}>Dia {p.dia}: {br(p.prevista)}</Selo>}
                {r.excluido ? <Selo tom="vermelho">Excluído</Selo> : <Selo tom={r.status === "concluido" ? "verde" : "cinza"}>{STATUS[r.status]}</Selo>}
                {r.notification_id ? <Button asChild size="sm" variant="outline"><Link to={`/nvh/sinan/${r.notification_id}`}>SINAN</Link></Button>
                  : pode("edit") && !r.excluido && <Button asChild size="sm" variant="outline"><Link to={`/nvh/sinan/nova?paciente=${r.patient_id}&agravo=atendimento-antirrabico`}>Fazer SINAN</Link></Button>}
                {!r.excluido && (pode("edit") ? <span className="flex"><Icone nome="Editar" de={mapa.get(r.patient_id)?.nome ?? "paciente"} icone={Pencil} onClick={() => setEd(r)} /><Icone nome="Excluir" de={mapa.get(r.patient_id)?.nome ?? "paciente"} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => setExcluir(r)} /></span>
                  : <Button size="sm" variant="outline" onClick={() => setEd(r)}>Abrir</Button>)}
              </div>
            </li>);
        })}</ul>)}
      {mais}
      {ed !== undefined && <Editor key={ed?.id ?? "novo"} r={ed} paciente={pacUrl} onFechar={() => { setEd(undefined); if (idUrl || pacUrl) set({ id: "", paciente: "" }); }} />}
      {excluir && <ExcluirFicha key={excluir.id} titulo="Excluir este atendimento?" botao="Excluir atendimento" ocupado={apagar.isPending} onFechar={() => setExcluir(null)} onExcluir={(m) => apagar.mutate(m, { onSuccess: () => setExcluir(null) })}
        texto={`${mapa.get(excluir.patient_id)?.nome ?? "Paciente"}, exposição em ${br(excluir.exposicao)}. Ele sai da lista e da Conferência. Fica uma cópia em “Excluídos”.`} />}
    </NvhShell>
  );
}

function Editor({ r, paciente, onFechar }: { r: Antirrabico | null; paciente?: string; onFechar: () => void }) {
  const { hospitalId, pode } = useNvh();
  const nots = useLista("nvh_notifications");
  const [f, setF] = useState<Partial<Antirrabico>>(r ?? { patient_id: paciente || undefined, exposicao: hoje(), status: "em_andamento", doses: [] });
  const set = (k: keyof Antirrabico) => (v: string) => setF((a) => ({ ...a, [k]: v || null }));
  const doses = f.doses ?? [];
  const trava = !pode("edit");
  const fichas = (nots.data ?? []).filter((n) => n.patient_id === f.patient_id && n.agravo_id === "atendimento-antirrabico" && n.status !== "cancelada");
  const salvar = useAcao(() => {
    const campos = ["patient_id", "notification_id", "exposicao", "especie", "tipo_exposicao", "gravidade", "animal_condicao", "animal_observavel", "conduta", "local_lesao", "peso", "soro_ml", "soro_em", "unidade_sequencia", "status", "observacoes"] as const;
    return gravar("nvh_rabies", hospitalId!, { ...Object.fromEntries(campos.map((k) => [k, f[k] ?? null])), doses } as Partial<Antirrabico>, r?.id);
  }, "Atendimento salvo");
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Atendimento antirrábico</DialogTitle><DialogDescription>A conduta é do profissional. O sistema só calcula as datas do esquema escolhido.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <CampoForm rotulo="Paciente *" className="sm:col-span-2"><SeletorPaciente disabled={trava} valor={f.patient_id ?? null} onChange={(v) => setF((a) => ({ ...a, patient_id: v, notification_id: null }))} /></CampoForm>
          <CampoForm rotulo="Data da exposição *" para="r-ex"><Texto id="r-ex" tipo="date" valor={f.exposicao} disabled={trava} onChange={set("exposicao")} /></CampoForm>
          <CampoForm rotulo="Espécie do animal *" para="r-es"><Lista id="r-es" valor={f.especie} opcoes={ESPECIES.map((e) => [e, e] as [string, string])} disabled={trava} onChange={set("especie")} /></CampoForm>
          <CampoForm rotulo="Tipo de exposição" para="r-ti"><Lista id="r-ti" valor={f.tipo_exposicao} opcoes={["Mordedura", "Arranhadura", "Lambedura", "Contato indireto"].map((e) => [e, e] as [string, string])} disabled={trava} onChange={set("tipo_exposicao")} /></CampoForm>
          <CampoForm rotulo="Gravidade" para="r-gr"><Lista id="r-gr" valor={f.gravidade} opcoes={[["leve", "Leve"], ["grave", "Grave"]]} disabled={trava} onChange={set("gravidade")} /></CampoForm>
          <CampoForm rotulo="Condição do animal" para="r-co"><Lista id="r-co" valor={f.animal_condicao} opcoes={["Sadio", "Suspeito", "Raivoso", "Morto/desaparecido"].map((e) => [e, e] as [string, string])} disabled={trava} onChange={set("animal_condicao")} /></CampoForm>
          <CampoForm rotulo="Animal passível de observação (10 dias)?" para="r-ob"><Lista id="r-ob" valor={f.animal_observavel == null ? "" : f.animal_observavel ? "s" : "n"} opcoes={[["s", "Sim"], ["n", "Não"]]} disabled={trava} onChange={(v) => setF((a) => ({ ...a, animal_observavel: v ? v === "s" : null }))} /></CampoForm>
          <CampoForm rotulo="Conduta" className="sm:col-span-2" para="r-cd"><Lista id="r-cd" valor={f.conduta} opcoes={["Observação do animal", "Vacina", "Soro + vacina", "Dispensa de tratamento", "Esquema de reexposição"].map((e) => [e, e] as [string, string])} disabled={trava} onChange={set("conduta")} /></CampoForm>
          <fieldset className="space-y-2 rounded-lg border p-3 sm:col-span-2"><legend className="px-1 text-xs font-semibold">Doses da vacina</legend>
            {!doses.length ? <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={trava} onClick={() => setF((a) => ({ ...a, doses: criarDoses(hoje()) }))}>Pós-exposição: dias 0, 3, 7 e 14</Button>
              <Button type="button" size="sm" variant="outline" disabled={trava} onClick={() => setF((a) => ({ ...a, doses: criarDoses(hoje(), [0, 3]) }))}>Reexposição: dias 0 e 3</Button>
              <p className="w-full text-[11px] text-muted-foreground">Confirme o esquema na norma vigente do Ministério da Saúde.</p>
            </div> : <>
              {doses.map((d, i) => (
                <div key={d.dia} className="grid grid-cols-[4.5rem_1fr_1fr] items-end gap-2 text-sm"><span className="pb-2 font-medium">Dia {d.dia}</span>
                  <CampoForm rotulo="Prevista" para={`r-p${i}`}><Texto id={`r-p${i}`} tipo="date" valor={d.prevista} disabled={trava || !!d.aplicada} onChange={(v) => v && setF((a) => ({ ...a, doses: doses.map((x, k) => (k === i ? { ...x, prevista: v } : x)) }))} /></CampoForm>
                  <CampoForm rotulo="Aplicada" para={`r-a${i}`}><Texto id={`r-a${i}`} tipo="date" valor={d.aplicada} disabled={trava} onChange={(v) => { const n = aplicarDose(doses, i, v || null); setF((a) => ({ ...a, doses: n, status: n.every((x) => x.aplicada) ? "concluido" : a.status === "concluido" ? "em_andamento" : a.status })); }} /></CampoForm></div>))}
              {!trava && !doses.some((d) => d.aplicada) && <Button type="button" size="sm" variant="ghost" onClick={() => setF((a) => ({ ...a, doses: [] }))}>Trocar o esquema</Button>}
            </>}
          </fieldset>
          <CampoForm rotulo="Local da lesão" para="r-lo"><Texto id="r-lo" lista="r-locais" valor={f.local_lesao} disabled={trava} onChange={set("local_lesao")} /><datalist id="r-locais">{["Pés/Mãos", "Inferior - Membros", "Superior - Membros", "Cabeça/Pescoço", "Mucosa", "Tronco"].map((x) => <option key={x} value={x} />)}</datalist></CampoForm>
          <CampoForm rotulo="Peso (kg)" para="r-pe"><Texto id="r-pe" tipo="number" valor={f.peso == null ? "" : String(f.peso)} disabled={trava} onChange={(v) => setF((a) => ({ ...a, peso: v ? Number(v) : null }))} /></CampoForm>
          <CampoForm rotulo="Soro aplicado (mL)" para="r-ml"><Texto id="r-ml" tipo="number" valor={f.soro_ml == null ? "" : String(f.soro_ml)} disabled={trava} onChange={(v) => setF((a) => ({ ...a, soro_ml: v ? Number(v) : null }))} /></CampoForm>
          <CampoForm rotulo="Soro aplicado em" para="r-so"><Texto id="r-so" tipo="date" valor={f.soro_em} disabled={trava} onChange={set("soro_em")} /></CampoForm>
          <CampoForm rotulo="Unidade que continua o esquema" para="r-un"><Texto id="r-un" valor={f.unidade_sequencia} disabled={trava} onChange={set("unidade_sequencia")} /></CampoForm>
          <CampoForm rotulo="Situação" para="r-st"><Lista id="r-st" valor={f.status} opcoes={Object.entries(STATUS)} disabled={trava} onChange={(v) => v && set("status")(v)} /></CampoForm>
          <CampoForm rotulo="Ficha do SINAN" para="r-fi"><Lista id="r-fi" valor={f.notification_id} vazio={fichas.length ? "Sem vínculo" : "Paciente sem ficha antirrábica"} opcoes={fichas.map((n) => [n.id, br(n.data_notificacao)] as [string, string])} disabled={trava} onChange={set("notification_id")} /></CampoForm>
          <CampoForm rotulo="Observações" className="sm:col-span-2" para="r-obs"><Texto id="r-obs" valor={f.observacoes} disabled={trava} onChange={set("observacoes")} /></CampoForm>
        </div>
        <DialogFooter><Button variant="outline" onClick={onFechar}>Fechar</Button>{!trava && <Button disabled={!f.patient_id || !f.exposicao || !f.especie || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: onFechar })}>Salvar</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
