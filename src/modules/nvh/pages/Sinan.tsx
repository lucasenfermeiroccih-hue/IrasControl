import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { useLista, useNvh, usePacientes } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha, Lista, Selo, useParcial, Vazio } from "../components/ui";
import { STATUS_ROTULO, STATUS_TOM } from "../lib/listas";
import { br, hoje, nomeSemana } from "../lib/semana";
import { normalizar, PRAZO_ROTULO } from "../lib/sinan";

export default function Sinan() {
  const { pode } = useNvh();
  const nots = useLista("nvh_notifications");
  const { mapa } = usePacientes();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "", st = sp.get("status") ?? "", se = sp.get("se") ?? "";
  const filtro = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const lista = useMemo(() => {
    const t = normalizar(q);
    return (nots.data ?? []).filter((n) => (!st || n.status === st) && (!se || `${n.epi_year}-${n.epi_week}` === se)
      && (!t || normalizar([mapa.get(n.patient_id ?? "")?.nome, n.agravo, n.numero_sinan, n.cid].join(" ")).includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nots.data, q, st, se, mapa.size]);
  const { visiveis, mais } = useParcial(lista);
  const semanas = [...new Set((nots.data ?? []).map((n) => `${n.epi_year}-${n.epi_week}`))].sort((a, b) => { const [x, y] = a.split("-").map(Number), [z, w] = b.split("-").map(Number); return z - x || w - y; });
  const exportar = () => baixar(criarXlsx([{ nome: "SINAN", linhas: [["Data", "Semana", "Agravo", "CID", "Paciente", "Prontuário", "Setor", "Prazo", "Situação", "Nº SINAN", "Enviada em", "Recibo", "Carimbada por"],
    ...lista.map((n) => { const p = mapa.get(n.patient_id ?? ""); return [br(n.data_notificacao), nomeSemana({ ano: n.epi_year, semana: n.epi_week }), n.agravo, n.cid, p?.nome, p?.prontuario, n.setor, PRAZO_ROTULO[n.prazo], STATUS_ROTULO[n.status], n.numero_sinan, br(n.enviada_em), n.recibo, n.carimbo_nome]; })] }]), `sinan-${hoje()}.xlsx`);
  return (
    <NvhShell titulo="SINAN" descricao="Escolha a ficha, digite e baixe o PDF oficial preenchido e carimbado"
      acoes={<><Button variant="outline" disabled={!lista.length} onClick={exportar}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha</Button>
        {pode("edit") && <Button onClick={() => nav("/nvh/sinan/nova")}><Plus className="mr-1 h-4 w-4" />Nova ficha</Button>}</>}>
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem_12rem]">
        <Input aria-label="Buscar ficha" placeholder="Buscar por paciente, agravo ou nº do SINAN" value={q} onChange={(e) => filtro("q", e.target.value)} />
        <Lista valor={st} vazio="Todas as situações" opcoes={Object.entries(STATUS_ROTULO)} onChange={(v) => filtro("status", v)} />
        <Lista valor={se} vazio="Todas as semanas" opcoes={semanas.map((s) => { const [ano, semana] = s.split("-").map(Number); return [s, nomeSemana({ ano, semana })] as [string, string]; })} onChange={(v) => filtro("se", v)} />
      </div>
      {nots.isError ? <Falha erro={nots.error as Error} tentar={() => nots.refetch()} /> : nots.isLoading ? <Carregando /> : lista.length === 0 ? <Vazio titulo="Nenhuma ficha" texto="As fichas salvas ficam guardadas aqui e podem ser baixadas de novo a qualquer momento." /> : (
        <ul className="divide-y rounded-xl border bg-card">
          {visiveis.map((n) => (
            <li key={n.id}>
              <Link to={`/nvh/sinan/${n.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-accent/50">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{n.agravo}</span>
                  <span className="block truncate text-xs text-muted-foreground">{mapa.get(n.patient_id ?? "")?.nome ?? "Sem paciente"} · {br(n.data_notificacao)} · {nomeSemana({ ano: n.epi_year, semana: n.epi_week })}{n.numero_sinan ? ` · nº ${n.numero_sinan}` : ""}</span>
                </span>
                <span className="flex gap-1.5">
                  {n.prazo === "imediato" && ["rascunho", "pronta"].includes(n.status) && <Selo tom="vermelho">Imediata</Selo>}
                  {n.carimbo_nome && <Selo tom="verde">Carimbada</Selo>}
                  <Selo tom={STATUS_TOM[n.status]}>{STATUS_ROTULO[n.status]}</Selo>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {mais}
    </NvhShell>
  );
}
