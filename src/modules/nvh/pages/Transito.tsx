import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { baixar } from "@/modules/situational-diagnosis/lib/xlsx";
import { ExternalLink, FileDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { gravar, useAcao, useCarimbo, useConfig, useLista, useNvh, usePacientes } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { SeletorPaciente } from "../components/PacienteDialog";
import { CampoForm, Falha, Lista, Selo, Texto, useParcial, Vazio } from "../components/ui";
import { br, hoje } from "../lib/semana";
import { linkSivs, PERGUNTAS } from "../lib/sivs";
import { baixarFichaTransito, preencherTransito } from "../lib/transitoPdf";
import { normalizar } from "../lib/sinan";
import type { Transito as T } from "../types";

export default function Transito() {
  const { pode, hospitalId } = useNvh();
  const lista = useLista("nvh_traffic");
  const { mapa } = usePacientes();
  const { data: config } = useConfig();
  const { data: carimbo } = useCarimbo();
  const loc = useLocation();
  const [vindo, setVindo] = useState(loc.state as Vindo | null); // acidente aberto a partir do livro
  const [ed, setEd] = useState<T | null | undefined>(vindo ? null : undefined);
  const pdf = useAcao(async (t: T) => {
    const p = mapa.get(t.patient_id);
    if (!p) throw new Error("O paciente deste acidente não foi encontrado.");
    baixar(await preencherTransito({ pdf: await baixarFichaTransito(), acidente: t, paciente: p, config: config ?? null, carimbo, hoje: hoje() }), `transito-${normalizar(p.nome).replace(/[^a-z0-9]+/g, "-")}-${t.ocorrencia}.pdf`, "application/pdf");
  });
  const [abrir, setAbrir] = useState<T | null>(null);
  const [numero, setNumero] = useState("");
  const enviado = useAcao((t: T) => gravar("nvh_traffic", hospitalId!, { enviado_em: new Date().toISOString(), numero_estado: numero.trim() || null }, t.id), "Envio ao estado registrado");
  const { visiveis, mais } = useParcial(lista.data ?? []);
  const pa = abrir ? mapa.get(abrir.patient_id) : undefined;
  return (
    <NvhShell titulo="Ficha de trânsito" descricao="Digite uma vez: saem o formulário estadual preenchido, a ficha em PDF e o SINAN" acoes={pode("edit") && <Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Novo acidente</Button>}>
      {lista.isError ? <Falha erro={lista.error as Error} tentar={() => lista.refetch()} /> : lista.isLoading ? <Carregando /> : !visiveis.length ? <Vazio titulo="Nenhum acidente registrado" /> : (
        <ul className="divide-y rounded-xl border bg-card">
          {visiveis.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0"><p className="truncate font-medium">{mapa.get(t.patient_id)?.nome}</p><p className="text-xs text-muted-foreground">Ocorrência {br(t.ocorrencia)} · atendimento {br(t.atendimento)}{t.numero_estado ? ` · nº ${t.numero_estado}` : ""}</p></div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Selo tom={t.enviado_em ? "verde" : "ambar"}>{t.enviado_em ? `Enviado ${br(t.enviado_em)}` : "Falta enviar ao estado"}</Selo>
                {pode("edit") && <>
                  <Button size="sm" variant="outline" onClick={() => setEd(t)}>Editar</Button>
                  <Button size="sm" variant="outline" onClick={() => { setNumero(t.numero_estado ?? ""); setAbrir(t); }}><ExternalLink className="mr-1 h-3.5 w-3.5" />Formulário do estado</Button>
                </>}
                <Button size="sm" variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate(t)}><FileDown className="mr-1 h-3.5 w-3.5" />Ficha em PDF</Button>
                {pode("edit") && <>
                  <Button asChild size="sm" variant="outline"><Link to={`/nvh/sinan/nova?paciente=${t.patient_id}&agravo=${t.dados["185X2587"] === "AO01" ? "drt-acidente-de-trabalho-grave" : "notificacoes&nome=Acidente%20de%20transporte%20terrestre"}`}>SINAN</Link></Button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {mais}
      {ed !== undefined && <AcidenteDialog acidente={ed} vindo={vindo} onFechar={() => { setEd(undefined); if (vindo) { setVindo(null); window.history.replaceState({}, ""); } }} />}
      <Dialog open={!!abrir} onOpenChange={(a) => !a && setAbrir(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enviar ao formulário estadual</DialogTitle>
            <DialogDescription>O site da Secretaria de Saúde do RJ abre em outra aba com os dados de {pa?.nome} já preenchidos. Confira e envie por lá: o IRASControl não envia por você.</DialogDescription></DialogHeader>
          {!config?.unidade && <p className="rounded-md border border-amber-600/40 bg-amber-500/10 p-2 text-sm">Cadastre a unidade e o CNES em Configurações para esses campos também saírem preenchidos.</p>}
          {abrir && pa && <Button asChild><a href={linkSivs(abrir, pa, config ?? null, carimbo, hoje())} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Abrir o formulário preenchido</a></Button>}
          <CampoForm rotulo="Nº gerado pelo estado (se houver)" para="t-num"><Texto id="t-num" valor={numero} onChange={setNumero} /></CampoForm>
          <DialogFooter><Button variant="outline" onClick={() => setAbrir(null)}>Fechar</Button><Button variant="secondary" disabled={enviado.isPending} onClick={() => enviado.mutate(abrir!, { onSuccess: () => setAbrir(null) })}>Já enviei: registrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </NvhShell>
  );
}

interface Vindo { paciente: string; data: string; atendimento: string; dados: Record<string, string> }
function AcidenteDialog({ acidente, vindo, onFechar }: { acidente: T | null; vindo: Vindo | null; onFechar: () => void }) {
  const { hospitalId } = useNvh();
  const [pid, setPid] = useState<string | null>(acidente?.patient_id ?? vindo?.paciente ?? null);
  const [oc, setOc] = useState(acidente?.ocorrencia ?? vindo?.data ?? hoje());
  const [at, setAt] = useState(acidente?.atendimento ?? vindo?.atendimento ?? hoje());
  const [d, setD] = useState<Record<string, string>>(acidente?.dados ?? vindo?.dados ?? {});
  const set = (k: string, v: string) => setD((a) => { const n = { ...a }; if (v) n[k] = v; else delete n[k]; return n; });
  const salvar = useAcao(() => gravar("nvh_traffic", hospitalId!, { patient_id: pid!, ocorrencia: oc, atendimento: at, dados: d }, acidente?.id), "Acidente salvo");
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
        </div>
        {at < oc && <p className="text-sm text-destructive">O atendimento não pode ser antes da ocorrência.</p>}
        <DialogFooter><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={!pid || !oc || !at || at < oc || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: onFechar })}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
