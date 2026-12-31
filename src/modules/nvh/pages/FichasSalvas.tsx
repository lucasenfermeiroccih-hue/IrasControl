import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, FileSpreadsheet, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { gravar, useAcao, useLista, useNvh, usePacientes } from "../api";
import { ExcluirFicha, Icone, VerPdf } from "../components/FichaAcoes";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Filtros } from "../components/filtros";
import { useFiltros } from "../components/useFiltros";
import { opcoesDe } from "../lib/painel";
import { usePdfs } from "../components/usePdfs";
import { Falha, Lista, Selo, useParcial, Vazio } from "../components/ui";
import { STATUS_ROTULO, STATUS_TOM } from "../lib/listas";
import { br, hoje, nomeSemana } from "../lib/semana";
import { normalizar, PRAZO_ROTULO } from "../lib/sinan";
import type { FichaResumo } from "../types";

const ABAS = [["", "Todas"], ["falta", "Por enviar"], ["pronta", "Prontas"], ["rascunho", "Rascunhos"], ["enviada", "Enviadas"], ["encerrada", "Encerradas"], ["cancelada", "Excluídas"]] as const;

export default function FichasSalvas() {
  const { hospitalId, pode } = useNvh();
  const nots = useLista("nvh_notifications");
  const { mapa } = usePacientes();
  const nav = useNavigate();
  const { v: val, set, um } = useFiltros();
  const q = val("q"), st = val("status"), se = val("se"), ag = val("agravo"), pr = val("prazo"), ca = val("carimbo");
  const filtro = (k: string, v: string) => set({ [k]: v });
  const { sinan: sair, vendo, setVendo } = usePdfs();
  const [excluir, setExcluir] = useState<FichaResumo | null>(null);
  // busca e semana valem para todas as abas; os números das abas acompanham
  const base = useMemo(() => {
    const t = normalizar(q);
    return (nots.data ?? []).filter((n) => (!se || `${n.epi_year}-${n.epi_week}` === se) && (!ag || n.agravo === ag) && (!pr || n.prazo === pr) && (!ca || (ca === "sim") === !!n.carimbo_nome)
      && (!t || normalizar([mapa.get(n.patient_id ?? "")?.nome, n.agravo, n.numero_sinan, n.cid].join(" ")).includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nots.data, q, se, ag, pr, ca, mapa.size]);
  const daAba = (n: FichaResumo, s: string) => (s === "falta" ? n.status === "rascunho" || n.status === "pronta" : s ? n.status === s : n.status !== "cancelada");
  const lista = useMemo(() => base.filter((n) => daAba(n, st)), [base, st]);
  const { visiveis, mais } = useParcial(lista);
  const nomeDe = (n: FichaResumo) => mapa.get(n.patient_id ?? "")?.nome ?? "Sem paciente";
  const semanas = [...new Set((nots.data ?? []).map((n) => `${n.epi_year}-${n.epi_week}`))].sort((a, b) => { const [x, y] = a.split("-").map(Number), [z, w] = b.split("-").map(Number); return z - x || w - y; });
  const exportar = () => baixar(criarXlsx([{ nome: "SINAN", linhas: [["Data", "Semana", "Agravo", "CID", "Paciente", "Prontuário", "Setor", "Prazo", "Situação", "Nº SINAN", "Enviada em", "Recibo", "Carimbada por"],
    ...lista.map((n) => { const p = mapa.get(n.patient_id ?? ""); return [br(n.data_notificacao), nomeSemana({ ano: n.epi_year, semana: n.epi_week }), n.agravo, n.cid, p?.nome, p?.prontuario, n.setor, PRAZO_ROTULO[n.prazo], STATUS_ROTULO[n.status], n.numero_sinan, br(n.enviada_em), n.recibo, n.carimbo_nome]; })] }]), `sinan-${hoje()}.xlsx`);

  const apagar = useAcao((motivo: string) => gravar("nvh_notifications", hospitalId!, { status: "cancelada", cancelada_motivo: motivo }, excluir!.id), "Ficha excluída");

  return (
    <NvhShell titulo="Fichas salvas" descricao="Todos os SINANs que o núcleo salvou: veja, imprima, edite ou exclua"
      acoes={<><Button variant="outline" disabled={!lista.length} onClick={exportar}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha</Button>
        {pode("edit") && <Button onClick={() => nav("/nvh/sinan/nova")}><Plus className="mr-1 h-4 w-4" />Nova ficha</Button>}</>}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação">
        {ABAS.map(([v, r]) => <Button key={v} size="sm" variant={st === v ? "default" : "outline"} aria-pressed={st === v} onClick={() => filtro("status", v)}>{r} ({base.filter((n) => daAba(n, v)).length})</Button>)}
      </div>
      <Input aria-label="Buscar ficha" placeholder="Buscar por paciente, agravo ou nº do SINAN" value={q} onChange={(e) => filtro("q", e.target.value)} />
      <Filtros algum={!!(q || se || ag || pr || ca)} limpar={() => set({ q: "", se: "", agravo: "", prazo: "", carimbo: "" })}>
        <Lista valor={se} vazio="Todas as semanas" opcoes={semanas.map((s) => { const [ano, semana] = s.split("-").map(Number); return [s, nomeSemana({ ano, semana })] as [string, string]; })} onChange={um("se")} />
        <Lista valor={ag} vazio="Todos os agravos" opcoes={opcoesDe((nots.data ?? []).map((n) => n.agravo))} onChange={um("agravo")} />
        <Lista valor={pr} vazio="Todos os prazos" opcoes={Object.entries(PRAZO_ROTULO)} onChange={um("prazo")} />
        <Lista valor={ca} vazio="Com e sem carimbo" opcoes={[["sim", "Carimbadas"], ["nao", "Sem carimbo"]]} onChange={um("carimbo")} />
      </Filtros>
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
                    <Icone nome="Excluir" de={de} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => setExcluir(n)} />
                  </>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {mais}
      <VerPdf pdf={vendo} onFechar={() => setVendo(null)} />
      {excluir && <ExcluirFicha key={excluir.id} ocupado={apagar.isPending} onFechar={() => setExcluir(null)} onExcluir={(m) => apagar.mutate(m, { onSuccess: () => setExcluir(null) })}
        texto={`${excluir.agravo}, ${nomeDe(excluir)}. Ela sai da lista, do livro e das contagens, e não pode voltar a ser editada. Fica uma cópia em “Excluídas”.${["enviada", "encerrada"].includes(excluir.status) ? " Esta ficha já foi enviada: avise quem a recebeu." : ""}`} />}
    </NvhShell>
  );
}
