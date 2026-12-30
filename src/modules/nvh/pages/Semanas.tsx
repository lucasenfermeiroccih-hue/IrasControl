import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { gravar, reabrirSemana, useAcao, useLista, useNvh, usePacientes } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Selo, Texto } from "../components/ui";
import { STATUS_ROTULO } from "../lib/listas";
import { exportarPdf } from "../lib/pdf";
import { br, hoje, nomeSemana, semanaDe, semanasDoAno, type Semana } from "../lib/semana";
import { PRAZO_ROTULO } from "../lib/sinan";

export default function Semanas() {
  const { pode, hospitalId, hospitalName } = useNvh();
  const atual = semanaDe(hoje());
  const [ano, setAno] = useState(atual.ano);
  const [sel, setSel] = useState<Semana | null>(null);
  const [recibo, setRecibo] = useState(""); const [obs, setObs] = useState("");
  const nots = useLista("nvh_notifications"), fechadas = useLista("nvh_weeks");
  const { mapa } = usePacientes();
  const semanas = useMemo(() => semanasDoAno(ano), [ano]);
  const da = (s: Semana) => (nots.data ?? []).filter((n) => n.epi_year === s.ano && n.epi_week === s.semana && n.status !== "cancelada");
  const fech = (s: Semana) => fechadas.data?.find((f) => f.epi_year === s.ano && f.epi_week === s.semana);
  const fechar = useAcao((s: Semana) => gravar("nvh_weeks", hospitalId!, { epi_year: s.ano, epi_week: s.semana, negativa: da(s).length === 0, recibo: recibo.trim() || null, observacoes: obs.trim() || null }), "Semana fechada");
  const reabrir = useAcao((s: Semana) => reabrirSemana(hospitalId!, s.ano, s.semana), "Semana reaberta");
  const remessa = useAcao((s: Semana) => exportarPdf({ hospitalId: hospitalId!, hospitalName, titulo: `Relação de remessa ${nomeSemana(s)} (${br(s.inicio)} a ${br(s.fim)})`, arquivo: `remessa-se${s.semana}-${s.ano}.pdf`, recibo: true,
    colunas: [["Data", 8], ["Agravo", 24], ["CID", 6], ["Paciente", 24], ["Prontuário", 9], ["Nº SINAN", 10], ["Prazo", 9], ["Situação", 9]].map(([title, weight]) => ({ title: title as string, weight: weight as number })),
    linhas: da(s).length ? da(s).map((n) => [br(n.data_notificacao), n.agravo, n.cid ?? "", mapa.get(n.patient_id ?? "")?.nome ?? "", mapa.get(n.patient_id ?? "")?.prontuario ?? "", n.numero_sinan ?? "", PRAZO_ROTULO[n.prazo], STATUS_ROTULO[n.status]]) : [["", "NOTIFICAÇÃO NEGATIVA: sem casos na semana", "", "", "", "", "", ""]] }));
  const casos = sel ? da(sel) : [], f = sel ? fech(sel) : undefined, futura = !!sel && sel.inicio > hoje();
  const pendentes = casos.filter((n) => n.status === "rascunho" || n.status === "pronta").length;
  return (
    <NvhShell titulo="Semanas epidemiológicas" descricao={`Hoje é ${nomeSemana(atual)}: ${br(atual.inicio)} a ${br(atual.fim)}`}
      acoes={<div className="flex items-center gap-1"><Button size="icon" variant="outline" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="w-14 text-center font-semibold">{ano}</span><Button size="icon" variant="outline" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}>
      {nots.isError || fechadas.isError ? <Falha erro={(nots.error ?? fechadas.error) as Error} tentar={() => { nots.refetch(); fechadas.refetch(); }} /> : nots.isLoading || fechadas.isLoading ? <Carregando /> : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {semanas.map((s) => {
            const n = da(s).length, fe = fech(s), agora = s.inicio === atual.inicio;
            return (
              <button key={s.semana} type="button" onClick={() => { setRecibo(""); setObs(""); setSel(s); }} className={cn("rounded-xl border bg-card p-3 text-left transition hover:border-primary", agora && "border-primary ring-1 ring-primary", s.inicio > hoje() && "opacity-60")}>
                <span className="flex items-center justify-between"><span className="font-semibold">SE {String(s.semana).padStart(2, "0")}</span>{fe && <Selo tom="verde">{fe.negativa ? "Negativa" : "Fechada"}</Selo>}</span>
                <span className="block text-xs text-muted-foreground">{br(s.inicio).slice(0, 5)} a {br(s.fim).slice(0, 5)}</span>
                <span className="mt-1 block text-sm">{n ? `${n} notificação${n > 1 ? "ões" : ""}` : "Sem casos"}</span>
              </button>);
          })}
        </div>)}
      <Dialog open={!!sel} onOpenChange={(a) => !a && setSel(null)}>
        {sel && <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{nomeSemana(sel)}</DialogTitle><DialogDescription>{br(sel.inicio)} (domingo) a {br(sel.fim)} (sábado)</DialogDescription></DialogHeader>
          {casos.length ? <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border text-sm">{casos.map((n) => <li key={n.id}><Link className="flex justify-between gap-2 px-3 py-2 hover:bg-accent/50" to={`/nvh/sinan/${n.id}`}><span className="truncate">{n.agravo} · {mapa.get(n.patient_id ?? "")?.nome}</span><span className="text-muted-foreground">{STATUS_ROTULO[n.status]}</span></Link></li>)}</ul>
            : <p className="text-sm text-muted-foreground">{futura ? "Esta semana ainda não começou." : "Sem casos: o fechamento registra a notificação negativa."}</p>}
          {f ? <p className="rounded-lg border p-3 text-sm">Fechada em {new Date(f.fechada_em).toLocaleString("pt-BR")} com {f.total} notificação(ões){f.recibo ? ` · recibo: ${f.recibo}` : ""}{f.observacoes ? ` · ${f.observacoes}` : ""}</p>
            : !futura && pode("edit") && <>
              {sel.fim >= hoje() && <p className="text-sm text-amber-700 dark:text-amber-300">A semana ainda não terminou.</p>}
              {pendentes > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">{pendentes} ficha(s) ainda não enviada(s).</p>}
              <CampoForm rotulo="Recebido por / protocolo" para="s-re"><Texto id="s-re" valor={recibo} onChange={setRecibo} /></CampoForm>
              <CampoForm rotulo="Observações" para="s-ob"><Texto id="s-ob" valor={obs} onChange={setObs} /></CampoForm></>}
          <DialogFooter>
            {!futura && <Button variant="outline" disabled={remessa.isPending} onClick={() => remessa.mutate(sel)}><FileDown className="mr-1 h-4 w-4" />Relação de remessa</Button>}
            {f ? pode("admin") && <Button variant="outline" disabled={reabrir.isPending} onClick={() => reabrir.mutate(sel, { onSuccess: () => setSel(null) })}>Reabrir</Button>
              : !futura && pode("edit") && <Button disabled={fechar.isPending} onClick={() => fechar.mutate(sel, { onSuccess: () => setSel(null) })}>{casos.length ? "Fechar semana" : "Registrar notificação negativa"}</Button>}
          </DialogFooter>
        </DialogContent>}
      </Dialog>
    </NvhShell>
  );
}
