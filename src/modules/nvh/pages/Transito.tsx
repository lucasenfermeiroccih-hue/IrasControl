import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ExternalLink, Eye, FileText, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { gravar, useAcao, useCarimbo, useConfig, useLista, useNvh, usePacientes } from "../api";
import { useDadosQueFaltam } from "../components/useDadosQueFaltam";
import { faltaAcidente, faltaNotificador, faltaPaciente, faltaUnidade } from "../lib/faltas";
import { ExcluirFicha, Icone, VerPdf } from "../components/FichaAcoes";
import { Carregando, NvhShell } from "../components/NvhShell";
import { SeletorPaciente } from "../components/PacienteDialog";
import { Filtros } from "../components/filtros";
import { useFiltros } from "../components/useFiltros";
import { mesesDe, opcoesDe } from "../lib/painel";
import { usePdfs } from "../components/usePdfs";
import { Input } from "@/components/ui/input";
import { CampoForm, Falha, Lista, Selo, Texto, useParcial, Vazio } from "../components/ui";
import { br, hoje } from "../lib/semana";
import { linkSivs, PERGUNTAS } from "../lib/sivs";
import { normalizar } from "../lib/sinan";
import { linkSinanTransito } from "../lib/transitoSinan";
import type { Transito as T } from "../types";

export default function Transito() {
  const { pode, hospitalId } = useNvh();
  const lista = useLista("nvh_traffic");
  const fichas = useLista("nvh_notifications");
  const canceladas = useMemo(() => new Set((fichas.data ?? []).filter((n) => n.status === "cancelada").map((n) => n.id)), [fichas.data]);
  const { mapa } = usePacientes();
  const { data: config } = useConfig();
  const { data: carimbo } = useCarimbo();
  const loc = useLocation();
  const { v, set, um } = useFiltros();
  const q = v("q"), mes = v("mes"), mun = v("municipio"), idUrl = v("id"), pacUrl = v("paciente");
  const [vindo, setVindo] = useState<Vindo | null>((loc.state as Vindo | null) ?? (pacUrl ? { paciente: pacUrl, data: hoje(), atendimento: hoje(), dados: {} } : null)); // aberto a partir do livro ou do paciente
  const [ed, setEd] = useState<T | null | undefined>(vindo ? null : undefined);
  const { transito: pdf, vendo, setVendo } = usePdfs();
  const [excluir, setExcluir] = useState<T | null>(null);
  const apagar = useAcao((motivo: string) => gravar("nvh_traffic", hospitalId!, { excluido: true, excluido_motivo: motivo }, excluir!.id), "Ficha excluída");
  const aba = (["falta", "enviadas", "excluidas"] as const).find((x) => x === v("ver")) ?? "todas", setAba = (x: string) => set({ ver: x === "todas" ? "" : x });
  const daAba = (t: T, a: typeof aba) => (a === "excluidas" ? !!t.excluido : !t.excluido && (a === "todas" || (a === "enviadas") === !!t.enviado_em));
  const de = (t: T) => `acidente de ${mapa.get(t.patient_id)?.nome ?? "paciente"}`;
  const todas = useMemo(() => { const t = normalizar(q); return (lista.data ?? []).filter((x) => (!mes || x.ocorrencia.startsWith(mes)) && (!mun || mapa.get(x.patient_id)?.municipio === mun) && (!t || normalizar([mapa.get(x.patient_id)?.nome, mapa.get(x.patient_id)?.prontuario, x.numero_estado].join(" ")).includes(t))); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lista.data, q, mes, mun, mapa.size]);
  useEffect(() => { const t = idUrl && lista.data?.find((x) => x.id === idUrl && !x.excluido); if (t && pode("edit")) setEd(t); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idUrl, lista.data]);
  const [abrir, setAbrir] = useState<T | null>(null);
  const [numero, setNumero] = useState("");
  const enviado = useAcao((t: T) => gravar("nvh_traffic", hospitalId!, { enviado_em: new Date().toISOString(), numero_estado: numero.trim() || null }, t.id), "Envio ao estado registrado");
  const { visiveis, mais } = useParcial(todas.filter((t) => daAba(t, aba)));
  const quantos = (t: T) => (config === undefined || carimbo === undefined ? 0 : faltaPaciente(mapa.get(t.patient_id)).length + faltaUnidade(config).length + (faltaNotificador(carimbo) ? 1 : 0) + faltaAcidente(t).length);
  const pa = abrir ? mapa.get(abrir.patient_id) : undefined;
  return (
    <NvhShell titulo="Ficha de trânsito" descricao="Cada acidente salvo já tem a ficha de acidente de transporte preenchida, pronta para imprimir" acoes={pode("edit") && <Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Novo acidente</Button>}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação">
        {([["todas", "Todas"], ["falta", "Falta enviar"], ["enviadas", "Enviadas"], ["excluidas", "Excluídas"]] as const).map(([v, r]) => <Button key={v} size="sm" variant={aba === v ? "default" : "outline"} aria-pressed={aba === v} onClick={() => setAba(v)}>{r} ({todas.filter((t) => daAba(t, v)).length})</Button>)}
      </div>
      <Input aria-label="Buscar acidente" placeholder="Buscar por paciente, prontuário ou nº do estado" value={q} onChange={(e) => set({ q: e.target.value })} />
      <Filtros algum={!!(q || mes || mun)} limpar={() => set({ q: "", mes: "", municipio: "" })}>
        <Lista valor={mes} vazio="Todos os meses" opcoes={mesesDe((lista.data ?? []).map((t) => t.ocorrencia))} onChange={um("mes")} />
        <Lista valor={mun} vazio="Todos os municípios" opcoes={opcoesDe((lista.data ?? []).map((t) => mapa.get(t.patient_id)?.municipio))} onChange={um("municipio")} />
      </Filtros>
      {lista.isError ? <Falha erro={lista.error as Error} tentar={() => lista.refetch()} /> : lista.isLoading ? <Carregando /> : !visiveis.length ? <Vazio titulo={lista.data?.length ? "Nenhuma ficha aqui" : "Nenhum acidente registrado"} texto={lista.data?.length ? "Mude a situação ou os filtros acima." : "Clique em Novo acidente. Ao salvar, a ficha aparece aqui."} /> : (
        <ul className="divide-y rounded-xl border bg-card">
          {visiveis.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0"><p className="truncate font-medium">{mapa.get(t.patient_id)?.nome}</p><p className="text-xs text-muted-foreground">Ocorrência {br(t.ocorrencia)} · atendimento {br(t.atendimento)}{t.numero_estado ? ` · nº ${t.numero_estado}` : ""}</p>{t.excluido && <p className="text-xs text-muted-foreground">Motivo: {t.excluido_motivo}</p>}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {t.excluido ? <Selo tom="vermelho">Excluída</Selo> : <Selo tom={t.enviado_em ? "verde" : "ambar"}>{t.enviado_em ? `Enviado ${br(t.enviado_em)}` : "Falta enviar ao estado"}</Selo>}
                {pode("edit") && !t.excluido && <>
                  {!t.enviado_em && quantos(t) > 0 && <Button size="sm" variant="outline" className="border-amber-600/40 text-amber-700 dark:text-amber-300" onClick={() => { setNumero(t.numero_estado ?? ""); setAbrir(t); }}>{quantos(t) === 1 ? "Falta 1 dado" : `Faltam ${quantos(t)} dados`}</Button>}
                  <Button size="sm" variant="outline" onClick={() => { setNumero(t.numero_estado ?? ""); setAbrir(t); }}><ExternalLink className="mr-1 h-3.5 w-3.5" />Formulário do estado</Button>
                  <Button asChild size="sm" variant="outline">{t.notification_id && !canceladas.has(t.notification_id) ? <Link to={`/nvh/sinan/${t.notification_id}`}><FileText className="mr-1 h-3.5 w-3.5" />Abrir SINAN</Link>
                    : <Link to={linkSinanTransito(t)}><FileText className="mr-1 h-3.5 w-3.5" />Fazer SINAN</Link>}</Button>
                </>}
                <span className="flex">
                  <Icone nome="Ver" de={de(t)} icone={Eye} className="[@media(pointer:coarse)]:hidden" disabled={pdf.isPending} onClick={() => pdf.mutate({ t, modo: "ver" })} />
                  <Icone nome="Imprimir" de={de(t)} icone={Printer} disabled={pdf.isPending} onClick={() => pdf.mutate({ t, modo: "imprimir" })} />
                  {pode("edit") && !t.excluido && <>
                    <Icone nome="Editar" de={de(t)} icone={Pencil} onClick={() => setEd(t)} />
                    <Icone nome="Excluir" de={de(t)} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => setExcluir(t)} />
                  </>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {mais}
      <VerPdf pdf={vendo} onFechar={() => setVendo(null)} />
      {excluir && <ExcluirFicha key={excluir.id} ocupado={apagar.isPending} onFechar={() => setExcluir(null)} onExcluir={(m) => apagar.mutate(m, { onSuccess: () => setExcluir(null) })}
        texto={`Acidente de ${mapa.get(excluir.patient_id)?.nome ?? "paciente"} em ${br(excluir.ocorrencia)}. A ficha sai da lista e da Conferência, e não pode voltar a ser editada. Fica uma cópia em “Excluídas”.${excluir.enviado_em ? " Ela já foi enviada ao Estado: avise a Secretaria." : ""}`} />}
      {ed !== undefined && <AcidenteDialog key={ed?.id ?? "novo"} acidente={ed} vindo={vindo} onFechar={() => { setEd(undefined); if (idUrl || pacUrl) set({ id: "", paciente: "" }); if (vindo) { setVindo(null); window.history.replaceState({ ...window.history.state, usr: null }, ""); } }} />}
      <Dialog open={!!abrir} onOpenChange={(a) => !a && setAbrir(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Enviar ao formulário estadual</DialogTitle>
            <DialogDescription>O site da Secretaria de Saúde do RJ abre em outra aba com os dados de {pa?.nome} já preenchidos. Confira e envie por lá: o IRASControl não envia por você.</DialogDescription></DialogHeader>
          {abrir && <Faltas acidente={abrir} onEditar={() => { setEd(abrir); setAbrir(null); }} />}
          {abrir && pa && <Button asChild><a href={linkSivs(abrir, pa, config ?? null, carimbo, hoje())} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Abrir o formulário preenchido</a></Button>}
          <CampoForm rotulo="Nº gerado pelo estado (se houver)" para="t-num"><Texto id="t-num" valor={numero} onChange={setNumero} /></CampoForm>
          <DialogFooter><Button variant="outline" onClick={() => setAbrir(null)}>Fechar</Button><Button variant="secondary" disabled={enviado.isPending} onClick={() => enviado.mutate(abrir!, { onSuccess: () => setAbrir(null) })}>Já enviei: registrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </NvhShell>
  );
}

/** O que ainda sairia em branco no Estado e na ficha impressa, com os campos para completar aqui mesmo. */
function Faltas({ acidente, onEditar }: { acidente: T; onEditar: () => void }) {
  const { mapa } = usePacientes();
  const d = useDadosQueFaltam(mapa.get(acidente.patient_id));
  const salvar = useAcao(d.salvar, "Dados salvos: o formulário e a ficha já saem com eles");
  const perguntas = faltaAcidente(acidente);
  if (!d.total && !perguntas.length) return null;
  return <div className="space-y-3">
    {d.campos}
    {d.total > 0 && <Button variant="secondary" disabled={!d.algum || d.invalido || salvar.isPending} onClick={() => salvar.mutate(undefined as never)}>Salvar estes dados</Button>}
    {perguntas.length > 0 && <div className="rounded-lg border border-amber-600/40 bg-amber-500/5 p-3 text-sm"><p>Falta responder no acidente: {perguntas.join(", ")}.</p><Button size="sm" variant="outline" className="mt-2" onClick={onEditar}><Pencil className="mr-1 h-3.5 w-3.5" />Completar o acidente</Button></div>}
  </div>;
}

interface Vindo { paciente: string; data: string; atendimento: string; dados: Record<string, string> }
function AcidenteDialog({ acidente, vindo, onFechar }: { acidente: T | null; vindo: Vindo | null; onFechar: () => void }) {
  const { hospitalId } = useNvh();
  const { mapa } = usePacientes();
  const [pid, setPid] = useState<string | null>(acidente?.patient_id ?? vindo?.paciente ?? null);
  const [oc, setOc] = useState(acidente?.ocorrencia ?? vindo?.data ?? hoje());
  const [at, setAt] = useState(acidente?.atendimento ?? vindo?.atendimento ?? hoje());
  const [d, setD] = useState<Record<string, string>>(acidente?.dados ?? vindo?.dados ?? {});
  const set = (k: string, v: string) => setD((a) => { const n = { ...a }; if (v) n[k] = v; else delete n[k]; return n; });
  const falta = useDadosQueFaltam(pid ? mapa.get(pid) : undefined);
  const salvar = useAcao(async () => { await falta.salvar(); return gravar("nvh_traffic", hospitalId!, { patient_id: pid!, ocorrencia: oc, atendimento: at, dados: d }, acidente?.id); }, "Acidente salvo");
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{acidente ? "Editar acidente" : "Novo acidente"}</DialogTitle><DialogDescription>As perguntas são as do formulário estadual. Quase todas são obrigatórias lá.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <CampoForm rotulo="Paciente *" className="sm:col-span-2"><SeletorPaciente valor={pid} onChange={setPid} /></CampoForm>
          <CampoForm rotulo="Data da ocorrência *" para="t-oc"><Texto id="t-oc" tipo="date" valor={oc} onChange={setOc} /></CampoForm>
          <CampoForm rotulo="Data do atendimento *" para="t-at"><Texto id="t-at" tipo="date" valor={at} onChange={setAt} /></CampoForm>
          {PERGUNTAS.map((q) => q.tipo === "marcas" ? (
            <fieldset key={q.cod} className="sm:col-span-2"><legend className="mb-1 text-xs font-medium">{q.rotulo}</legend>
              <div className="flex flex-wrap gap-1.5">{q.opcoes!.map(([c, r]) => { const m = (d[q.cod] ?? "").split(",").filter(Boolean); const on = m.includes(c);
                return <button key={c} type="button" aria-pressed={on} onClick={() => set(q.cod, (on ? m.filter((x) => x !== c) : [...m, c]).join(","))} className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>{r}</button>; })}</div></fieldset>
          ) : (
            <CampoForm key={q.cod} rotulo={q.rotulo} para={q.cod}>
              {q.opcoes ? <Lista id={q.cod} valor={d[q.cod]} opcoes={q.opcoes} onChange={(v) => set(q.cod, v)} /> : <Texto id={q.cod} tipo={q.tipo === "hora" ? "time" : "text"} valor={d[q.cod]} onChange={(v) => set(q.cod, v)} />}
              {d[q.cod] === "-oth-" && <Texto valor={d[`${q.cod}other`]} placeholder="Qual?" onChange={(v) => set(`${q.cod}other`, v)} />}
            </CampoForm>))}
          {pid && falta.campos}
        </div>
        {at < oc && <p className="text-sm text-destructive">O atendimento não pode ser antes da ocorrência.</p>}
        <DialogFooter><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={!pid || !oc || !at || at < oc || falta.invalido || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: onFechar })}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
