import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Download, Eye, FileSpreadsheet, Pencil, Plus, Printer, Trash2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { buscarFicha, gravar, useAcao, useConfig, useLista, useNvh, usePacientes } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, Selo, Texto, useParcial, Vazio } from "../components/ui";
import { gerarFicha } from "../lib/fichaPdf";
import { imprimirPdf } from "../lib/imprimir";
import { STATUS_ROTULO, STATUS_TOM } from "../lib/listas";
import { br, hoje, nomeSemana } from "../lib/semana";
import { normalizar, PRAZO_ROTULO } from "../lib/sinan";
import type { FichaResumo } from "../types";

const ABAS = [["", "Todas"], ["pronta", "Prontas"], ["rascunho", "Rascunhos"], ["enviada", "Enviadas"], ["encerrada", "Encerradas"], ["cancelada", "Excluídas"]] as const;

function Icone({ nome, de, icone: I, className, ...p }: { nome: string; de: string; icone: LucideIcon; className?: string; disabled?: boolean; onClick: () => void }) {
  return <Button type="button" size="icon" variant="ghost" title={nome} aria-label={`${nome}: ${de}`} className={cn("h-10 w-10", className)} {...p}><I className="h-4 w-4" /></Button>;
}

export default function FichasSalvas() {
  const { hospitalId, pode } = useNvh();
  const nots = useLista("nvh_notifications");
  const { mapa } = usePacientes();
  const { data: config } = useConfig();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "", st = sp.get("status") ?? "", se = sp.get("se") ?? "";
  const filtro = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const [vendo, setVendo] = useState<{ url: string; bytes: Uint8Array; nome: string; titulo: string } | null>(null);
  const [excluir, setExcluir] = useState<FichaResumo | null>(null);
  const [motivo, setMotivo] = useState("");
  // busca e semana valem para todas as abas; os números das abas acompanham
  const base = useMemo(() => {
    const t = normalizar(q);
    return (nots.data ?? []).filter((n) => (!se || `${n.epi_year}-${n.epi_week}` === se)
      && (!t || normalizar([mapa.get(n.patient_id ?? "")?.nome, n.agravo, n.numero_sinan, n.cid].join(" ")).includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nots.data, q, se, mapa.size]);
  const daAba = (n: FichaResumo, s: string) => (s ? n.status === s : n.status !== "cancelada");
  const lista = useMemo(() => base.filter((n) => daAba(n, st)), [base, st]);
  const { visiveis, mais } = useParcial(lista);
  const nomeDe = (n: FichaResumo) => mapa.get(n.patient_id ?? "")?.nome ?? "Sem paciente";
  const semanas = [...new Set((nots.data ?? []).map((n) => `${n.epi_year}-${n.epi_week}`))].sort((a, b) => { const [x, y] = a.split("-").map(Number), [z, w] = b.split("-").map(Number); return z - x || w - y; });
  const exportar = () => baixar(criarXlsx([{ nome: "SINAN", linhas: [["Data", "Semana", "Agravo", "CID", "Paciente", "Prontuário", "Setor", "Prazo", "Situação", "Nº SINAN", "Enviada em", "Recibo", "Carimbada por"],
    ...lista.map((n) => { const p = mapa.get(n.patient_id ?? ""); return [br(n.data_notificacao), nomeSemana({ ano: n.epi_year, semana: n.epi_week }), n.agravo, n.cid, p?.nome, p?.prontuario, n.setor, PRAZO_ROTULO[n.prazo], STATUS_ROTULO[n.status], n.numero_sinan, br(n.enviada_em), n.recibo, n.carimbo_nome]; })] }]), `sinan-${hoje()}.xlsx`);

  const sair = useAcao(async ({ n, modo }: { n: FichaResumo; modo: "ver" | "imprimir" }) => {
    const ficha = await buscarFicha(hospitalId!, n.id);
    if (!ficha) throw new Error("Ficha não encontrada");
    const { bytes, nome } = await gerarFicha(ficha, mapa.get(n.patient_id ?? "")?.nome, config?.unidade);
    if (modo === "ver") setVendo({ url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" })), bytes, nome, titulo: `${n.agravo} · ${nomeDe(n)}` });
    else await imprimir(bytes, nome);
  });
  const imprimir = async (bytes: Uint8Array, nome: string) => { if (await imprimirPdf(bytes, nome) === "baixado") toast.info("O PDF foi baixado: abra-o para imprimir"); };
  const fecharVer = () => { if (vendo) URL.revokeObjectURL(vendo.url); setVendo(null); };
  const apagar = useAcao(() => gravar("nvh_notifications", hospitalId!, { status: "cancelada", cancelada_motivo: motivo.trim() }, excluir!.id), "Ficha excluída");

  return (
    <NvhShell titulo="Fichas salvas" descricao="Todos os SINANs que o núcleo salvou: veja, imprima, edite ou exclua"
      acoes={<><Button variant="outline" disabled={!lista.length} onClick={exportar}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha</Button>
        {pode("edit") && <Button onClick={() => nav("/nvh/sinan/nova")}><Plus className="mr-1 h-4 w-4" />Nova ficha</Button>}</>}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação">
        {ABAS.map(([v, r]) => <Button key={v} size="sm" variant={st === v ? "default" : "outline"} aria-pressed={st === v} onClick={() => filtro("status", v)}>{r} ({base.filter((n) => daAba(n, v)).length})</Button>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
        <Input aria-label="Buscar ficha" placeholder="Buscar por paciente, agravo ou nº do SINAN" value={q} onChange={(e) => filtro("q", e.target.value)} />
        <Lista valor={se} vazio="Todas as semanas" opcoes={semanas.map((s) => { const [ano, semana] = s.split("-").map(Number); return [s, nomeSemana({ ano, semana })] as [string, string]; })} onChange={(v) => filtro("se", v)} />
      </div>
      {nots.isError ? <Falha erro={nots.error as Error} tentar={() => nots.refetch()} /> : nots.isLoading ? <Carregando /> : lista.length === 0 ? (
        nots.data?.length ? <Vazio titulo="Nenhuma ficha aqui" texto="Mude a situação, a semana ou a busca." />
          : <Vazio titulo="Nenhuma ficha salva ainda" texto="Preencha um SINAN e clique em Salvar: ele aparece aqui na hora." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {visiveis.map((n) => {
            const de = `${n.agravo}, ${nomeDe(n)}`;
            return (
              <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-accent/50">
                <Link to={`/nvh/sinan/${n.id}`} className="min-w-0 flex-1 basis-60 rounded py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="block truncate font-medium">{nomeDe(n)}</span>
                  <span className="block text-xs text-muted-foreground">{n.agravo} · {br(n.data_notificacao)} · {nomeSemana({ ano: n.epi_year, semana: n.epi_week })}{n.numero_sinan ? ` · nº ${n.numero_sinan}` : ""}</span>
                  {n.status === "cancelada" && <span className="block text-xs text-muted-foreground">Motivo: {n.cancelada_motivo}</span>}
                </Link>
                <span className="flex flex-wrap gap-1.5">
                  {n.prazo === "imediato" && ["rascunho", "pronta"].includes(n.status) && <Selo tom="vermelho">Imediata</Selo>}
                  {n.carimbo_nome && <Selo tom="verde">Carimbada</Selo>}
                  <Selo tom={STATUS_TOM[n.status]}>{n.status === "cancelada" ? "Excluída" : STATUS_ROTULO[n.status]}</Selo>
                </span>
                <span className="ml-auto flex">
                  {/* o navegador do celular não mostra PDF dentro da página: lá se vê abrindo a ficha */}
                  <Icone nome="Ver" de={de} icone={Eye} className="[@media(pointer:coarse)]:hidden" disabled={sair.isPending} onClick={() => sair.mutate({ n, modo: "ver" })} />
                  <Icone nome="Imprimir" de={de} icone={Printer} disabled={sair.isPending} onClick={() => sair.mutate({ n, modo: "imprimir" })} />
                  {pode("edit") && n.status !== "cancelada" && <>
                    <Icone nome="Editar" de={de} icone={Pencil} onClick={() => nav(`/nvh/sinan/${n.id}`)} />
                    <Icone nome="Excluir" de={de} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => { setMotivo(""); setExcluir(n); }} />
                  </>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {mais}
      <Dialog open={!!vendo} onOpenChange={(a) => !a && fecharVer()}>
        <DialogContent className="flex h-[92dvh] max-w-5xl flex-col">
          <DialogHeader><DialogTitle className="pr-6">{vendo?.titulo}</DialogTitle><DialogDescription>Como a ficha sai no papel</DialogDescription></DialogHeader>
          {vendo && <iframe title="Ficha do SINAN em PDF" src={vendo.url} className="min-h-0 w-full flex-1 rounded border" />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => vendo && baixar(vendo.bytes, vendo.nome, "application/pdf")}><Download className="mr-1 h-4 w-4" />PDF</Button>
            <Button onClick={() => vendo && void imprimir(vendo.bytes, vendo.nome)}><Printer className="mr-1 h-4 w-4" />Imprimir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!excluir} onOpenChange={(a) => !a && setExcluir(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Excluir esta ficha?</DialogTitle>
            <DialogDescription>{excluir && `${excluir.agravo}, ${nomeDe(excluir)}. `}Ela sai da lista, do livro e das contagens, e não pode voltar a ser editada. Fica uma cópia em “Excluídas”.{excluir && ["enviada", "encerrada"].includes(excluir.status) ? " Esta ficha já foi enviada: avise quem a recebeu." : ""}</DialogDescription></DialogHeader>
          <CampoForm rotulo="Motivo *" para="x-mot"><Texto id="x-mot" valor={motivo} placeholder="Ex.: ficha repetida" onChange={setMotivo} /></CampoForm>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setExcluir(null)}>Voltar</Button>
            <Button variant="destructive" disabled={motivo.trim().length < 5 || apagar.isPending} onClick={() => apagar.mutate(undefined as never, { onSuccess: () => setExcluir(null) })}>Excluir ficha</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </NvhShell>
  );
}
