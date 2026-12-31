import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileDown, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { gravar, lerLivro, reabrirSemana, registrarEnvioSemana, useAcao, useLista, useNvh, useResumoLivro } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Selo, Texto, Vazio } from "../components/ui";
import { paraPlanilha } from "../lib/livro";
import { exportarPdf } from "../lib/pdf";
import { br, hoje, nomeSemana, semanaDe, semanasDoAno, type Semana } from "../lib/semana";

export default function Semanas() {
  const { pode, hospitalId, hospitalName } = useNvh();
  const atual = semanaDe(hoje());
  const [ano, setAno] = useState(atual.ano), [sit, setSit] = useState("");
  const [sel, setSel] = useState<Semana | null>(null);
  const [recibo, setRecibo] = useState(""); const [obs, setObs] = useState("");
  const nots = useLista("nvh_notifications"), fechadas = useLista("nvh_weeks");
  const resumo = useResumoLivro("agravos", ano);
  const todas = useMemo(() => semanasDoAno(ano), [ano]);
  const porSemana = useMemo(() => { const m = new Map<number, [string, number][]>(); for (const [se, , a, n] of resumo.data ?? []) { const l = m.get(se) ?? []; const x = l.find((y) => y[0] === a); if (x) x[1] += n; else l.push([a, n]); m.set(se, l); } for (const l of m.values()) l.sort((a, b) => b[1] - a[1]); return m; }, [resumo.data]);
  const total = (s: Semana) => (porSemana.get(s.semana) ?? []).reduce((n, [, x]) => n + x, 0);
  const fech = (s: Semana) => fechadas.data?.find((f) => f.epi_year === s.ano && f.epi_week === s.semana);
  const situa = (s: Semana) => { const f = fech(s); return !f ? (s.fim < hoje() ? "aberta" : "futura") : f.municipio_em && f.estado_em ? "enviada" : "fechada"; };
  const semanas = todas.filter((s) => !sit || (sit === "negativa" ? !!fech(s)?.negativa : situa(s) === sit));
  const fechar = useAcao((s: Semana) => gravar("nvh_weeks", hospitalId!, { epi_year: s.ano, epi_week: s.semana, negativa: total(s) === 0, recibo: recibo.trim() || null, observacoes: obs.trim() || null }), "Semana fechada");
  const reabrir = useAcao((s: Semana) => reabrirSemana(hospitalId!, s.ano, s.semana), "Semana reaberta");
  const linhasDa = async (s: Semana) => (await lerLivro(hospitalId!, "agravos", { ano: s.ano, semana: s.semana })).reverse();
  const remessa = useAcao(async (s: Semana) => exportarPdf({ hospitalId: hospitalId!, hospitalName, titulo: `Relação de remessa ${nomeSemana(s)} (${br(s.inicio)} a ${br(s.fim)})`, arquivo: `remessa-se${s.semana}-${s.ano}.pdf`, recibo: true,
    colunas: [["Data", 8], ["Agravo", 26], ["Paciente", 26], ["BAM/Pront.", 10], ["Idade", 6], ["Sexo", 5], ["Município", 14], ["Evolução", 10]].map(([title, weight]) => ({ title: title as string, weight: weight as number })),
    linhas: await linhasDa(s).then((l) => (l.length ? l.map((x) => [br(x.data), x.agravo, x.paciente, x.prontuario ?? "", x.idade ?? "", x.sexo ?? "", x.municipio ?? "", x.evolucao ?? ""]) : [["", "NOTIFICAÇÃO NEGATIVA: sem casos na semana", "", "", "", "", "", ""]])) }));
  const planilha = useAcao(async (s: Semana) => baixar(criarXlsx([{ nome: nomeSemana(s).replace("/", "-"), linhas: paraPlanilha("agravos", await linhasDa(s)) }]), `agravos-se${String(s.semana).padStart(2, "0")}-${s.ano}.xlsx`));
  const [prot, setProt] = useState({ municipio: "", estado: "" });
  const enviar = useAcao(({ s, d }: { s: Semana; d: "municipio" | "estado" }) => registrarEnvioSemana(hospitalId!, s.ano, s.semana, d, prot[d]), "Envio registrado");
  const casos = sel ? porSemana.get(sel.semana) ?? [] : [], fichas = sel ? (nots.data ?? []).filter((n) => n.epi_year === sel.ano && n.epi_week === sel.semana) : [], f = sel ? fech(sel) : undefined, futura = !!sel && sel.inicio > hoje();
  const pendentes = fichas.filter((n) => n.status === "rascunho" || n.status === "pronta").length;
  return (
    <NvhShell titulo="Semanas epidemiológicas" descricao={`Hoje é ${nomeSemana(atual)}: ${br(atual.inicio)} a ${br(atual.fim)}`}
      acoes={<div className="flex items-center gap-1"><Button size="icon" variant="outline" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="w-14 text-center font-semibold">{ano}</span><Button size="icon" variant="outline" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação">{([["", "Todas"], ["aberta", "Falta fechar"], ["fechada", "Falta enviar"], ["enviada", "Enviadas"], ["negativa", "Negativas"]] as const).map(([v, r]) => <Button key={v} size="sm" variant={sit === v ? "default" : "outline"} aria-pressed={sit === v} onClick={() => setSit(v)}>{r}</Button>)}</div>
      {resumo.isError || nots.isError || fechadas.isError ? <Falha erro={(resumo.error ?? nots.error ?? fechadas.error) as Error} tentar={() => { resumo.refetch(); nots.refetch(); fechadas.refetch(); }} /> : resumo.isLoading || nots.isLoading || fechadas.isLoading ? <Carregando /> : !semanas.length ? <Vazio titulo="Nenhuma semana nesta situação" /> : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {semanas.map((s) => {
            const n = total(s), fe = fech(s), agora = s.inicio === atual.inicio;
            return (
              <button key={s.semana} type="button" onClick={() => { setRecibo(""); setObs(""); setProt({ municipio: "", estado: "" }); setSel(s); }} className={cn("rounded-xl border bg-card p-3 text-left transition hover:border-primary", agora && "border-primary ring-1 ring-primary", s.inicio > hoje() && "opacity-60")}>
                <span className="flex items-center justify-between"><span className="font-semibold">SE {String(s.semana).padStart(2, "0")}</span>{fe && <Selo tom={fe.municipio_em && fe.estado_em ? "verde" : "ambar"}>{fe.municipio_em && fe.estado_em ? "Enviada" : fe.negativa ? "Negativa" : "Fechada"}</Selo>}</span>
                <span className="block text-xs text-muted-foreground">{br(s.inicio).slice(0, 5)} a {br(s.fim).slice(0, 5)}</span>
                <span className="mt-1 block text-sm">{n ? `${n.toLocaleString("pt-BR")} ${n > 1 ? "notificações" : "notificação"}` : "Sem casos"}</span>
              </button>);
          })}
        </div>)}
      <Dialog open={!!sel} onOpenChange={(a) => !a && setSel(null)}>
        {sel && <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{nomeSemana(sel)}</DialogTitle><DialogDescription>{br(sel.inicio)} (domingo) a {br(sel.fim)} (sábado)</DialogDescription></DialogHeader>
          {casos.length ? <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border text-sm">{casos.map(([a, n]) => <li key={a}><Link className="flex justify-between gap-2 px-3 py-2 hover:bg-accent/50" to={`/nvh/livro?ano=${sel.ano}&se=${sel.semana}&agravo=${encodeURIComponent(a)}`}><span className="truncate">{a}</span><span className="tabular-nums text-muted-foreground">{n}</span></Link></li>)}</ul>
            : <p className="text-sm text-muted-foreground">{futura ? "Esta semana ainda não começou." : "Sem casos: o fechamento registra a notificação negativa."}</p>}
          {f ? <p className="rounded-lg border p-3 text-sm">Fechada em {new Date(f.fechada_em).toLocaleString("pt-BR")} com {f.total} notificações{f.recibo ? ` · ${f.recibo}` : ""}{f.observacoes ? ` · ${f.observacoes}` : ""}</p>
            : !futura && pode("edit") && <>
              {sel.fim >= hoje() && <p className="text-sm text-amber-700 dark:text-amber-300">A semana ainda não terminou.</p>}
              {pendentes > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">{pendentes} ficha(s) ainda não enviada(s).</p>}
              <CampoForm rotulo="Conferida por" para="s-re"><Texto id="s-re" valor={recibo} onChange={setRecibo} /></CampoForm>
              <CampoForm rotulo="Observações" para="s-ob"><Texto id="s-ob" valor={obs} onChange={setObs} /></CampoForm></>}
          {f && (["municipio", "estado"] as const).map((d) => { const nome = d === "municipio" ? "Município" : "Estado", em = f[`${d}_em`], rec = f[`${d}_recibo`]; return em
            ? <p key={d} className="text-sm"><Selo tom="verde">{nome}</Selo> enviada em {new Date(em).toLocaleString("pt-BR")}{rec ? ` · ${rec}` : ""}</p>
            : pode("edit") && <div key={d} className="flex items-end gap-2"><CampoForm rotulo={`Envio ao ${nome}: protocolo ou quem recebeu`} para={`s-${d}`} className="flex-1"><Texto id={`s-${d}`} valor={prot[d]} onChange={(v) => setProt({ ...prot, [d]: v })} /></CampoForm><Button variant="outline" disabled={enviar.isPending} onClick={() => enviar.mutate({ s: sel, d })}>Já enviei</Button></div>; })}
          <DialogFooter className="flex-wrap gap-2 sm:space-x-0">
            {!futura && casos.length > 0 && <Button variant="outline" disabled={planilha.isPending} onClick={() => planilha.mutate(sel)}><FileSpreadsheet className="mr-1 h-4 w-4" />Planilha da semana</Button>}
            {!futura && <Button variant="outline" disabled={remessa.isPending} onClick={() => remessa.mutate(sel)}><FileDown className="mr-1 h-4 w-4" />Relação de remessa</Button>}
            {f ? pode("admin") && <Button variant="outline" disabled={reabrir.isPending} onClick={() => reabrir.mutate(sel, { onSuccess: () => setSel(null) })}>Reabrir</Button>
              : !futura && pode("edit") && <Button disabled={fechar.isPending} onClick={() => fechar.mutate(sel)}>{casos.length ? "Fechar semana" : "Registrar notificação negativa"}</Button>}
          </DialogFooter>
        </DialogContent>}
      </Dialog>
    </NvhShell>
  );
}
