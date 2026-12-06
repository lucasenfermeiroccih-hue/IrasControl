import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, ArrowLeft, Award, ClipboardList, FileWarning, Gauge, Loader2, PenLine, SearchCheck, Smartphone, Target, Layers } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KpiCard3D } from "@/components/KpiCard3D";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { PriorityBadge, SectorStatusBadge, StateBadge, StatusBadge } from "../components/Badges";
import { BASE_ROUTE, CRITICALITY_LABEL, ENVIRONMENT_TYPES, RISK_STATUS_LABEL, SECTOR_STATUS_LABEL } from "../constants";
import {
  getCycle, getMetrics, listActions, listCycleRequirements, listEnvironments, listEvidences, listResponses, listRisks, listValidations,
  validateSector,
} from "../api";
import { GaleriaFotos } from "../components/fotos/GaleriaFotos";
import { AnaliseIA } from "../components/ia/AnaliseIA";
import { getCycleSector } from "../api-coleta";
import { useAccess, useInstallation, usePeople } from "../hooks/useDiagnosis";
import { dimensoes, somar } from "../calculations/metrics";
import { conformidade, pct } from "../calculations/scoring";

const DECISAO: Record<string, string> = { accepted: "Aceite factual", contested: "Contestação", pending: "Pendência" };

export default function SetorDetalhe() {
  const { cycleId = "", sectorId = "" } = useParams();
  const qc = useQueryClient();
  const { pode } = useAccess(cycleId);
  const { limites } = useInstallation();
  const { nome } = usePeople();

  const setor = useQuery({ queryKey: ["diag", "coleta", "setor", sectorId], queryFn: () => getCycleSector(sectorId), enabled: !!sectorId });
  const ciclo = useQuery({ queryKey: ["diag", "cycle", cycleId], queryFn: () => getCycle(cycleId), enabled: !!cycleId });
  const metricas = useQuery({ queryKey: ["diag", "metrics", cycleId, { sector_ids: [sectorId] }], queryFn: () => getMetrics(cycleId, { sector_ids: [sectorId] }), enabled: !!cycleId });
  const riscos = useQuery({ queryKey: ["diag", "riscos", cycleId], queryFn: () => listRisks(cycleId), enabled: !!cycleId });
  const acoes = useQuery({ queryKey: ["diag", "acoes", cycleId], queryFn: () => listActions(cycleId), enabled: !!cycleId });
  const validacoes = useQuery({ queryKey: ["diag", "validacoes", cycleId], queryFn: () => listValidations(cycleId), enabled: !!cycleId });
  const reqs = useQuery({ queryKey: ["diag", "coleta", "reqs", cycleId], queryFn: () => listCycleRequirements(cycleId), enabled: !!cycleId, staleTime: 10 * 60_000 });
  const resps = useQuery({ queryKey: ["diag", "coleta", "resps", sectorId], queryFn: () => listResponses(cycleId, sectorId), enabled: !!cycleId });
  const evid = useQuery({ queryKey: ["diag", "coleta", "evid", sectorId], queryFn: () => listEvidences(cycleId, sectorId), enabled: !!cycleId });
  const ambientes = useQuery({ queryKey: ["diag", "envs", cycleId], queryFn: () => listEnvironments(cycleId), enabled: !!cycleId });
  const salas = (ambientes.data ?? []).filter((a) => a.cycle_sector_id === sectorId);

  const meusRiscos = (riscos.data ?? []).filter((r) => r.cycle_sector_id === sectorId);
  const riscosAbertos = meusRiscos.filter((r) => r.status === "open" || r.status === "mitigating");
  const minhasAcoes = (acoes.data ?? []).filter((a) => a.cycle_sector_id === sectorId);
  const minhasValidacoes = (validacoes.data ?? []).filter((v) => v.cycle_sector_id === sectorId);

  const bloco = useMemo(() => somar(metricas.data?.sectors ?? []), [metricas.data]);
  const verificadas = minhasAcoes.filter((a) => a.effectiveness_result);
  const dim = dimensoes(bloco, {
    p0Abertos: Math.max(bloco.p0, riscosAbertos.filter((r) => r.priority === "P0").length),
    p1Abertos: Math.max(bloco.p1, riscosAbertos.filter((r) => r.priority === "P1").length),
    eficaciaAcoes: verificadas.length ? verificadas.filter((a) => a.effectiveness_result === "effective").length / verificadas.length : null,
  }, limites);

  const fortes = useMemo(() => (metricas.data?.domains ?? [])
    .filter((d) => d.max_pts > 0)
    .map((d) => ({ ...d, conf: conformidade(d) ?? 0 }))
    .sort((a, b) => b.conf - a.conf || b.max_pts - a.max_pts)
    .slice(0, 5), [metricas.data]);

  const itens = useMemo(() => {
    const porReq = new Map((reqs.data ?? []).map((r) => [r.id, r]));
    return (resps.data ?? []).map((r) => ({ r, q: porReq.get(r.cycle_requirement_id) }))
      .filter((x): x is { r: typeof x.r; q: NonNullable<typeof x.q> } => !!x.q)
      .sort((a, b) => a.q.code.localeCompare(b.q.code, "pt-BR", { numeric: true }));
  }, [reqs.data, resps.data]);
  const porSala = useMemo(() => salas.map((s) => {
    const daSala = itens.filter((i) => i.r.cycle_environment_id === s.id);
    return {
      sala: s, total: daSala.length, respondidos: daSala.filter((i) => i.r.status).length,
      nc: daSala.filter((i) => i.r.status === "NC").length, pc: daSala.filter((i) => i.r.status === "PC").length,
      conf: conformidade({
        pts: daSala.reduce((t, i) => t + (i.r.status === "C" ? 2 : i.r.status === "PC" ? 1 : 0) * i.q.weight, 0),
        max_pts: daSala.reduce((t, i) => t + (["C", "PC", "NC"].includes(i.r.status ?? "") ? 2 * i.q.weight : 0), 0),
      }),
    };
  }), [salas, itens]);
  const ncs = itens.filter((i) => i.r.status === "NC" || i.r.status === "PC");
  const lacunas = itens.filter((i) => i.r.status === "NO");
  const p0p1 = itens.filter((i) => i.r.priority === "P0" || i.r.priority === "P1");
  const evidPendentes = useMemo(() => {
    const comEv = new Set((evid.data ?? []).filter((e) => e.privacy_status !== "blocked").map((e) => e.response_id));
    return itens.filter((i) => i.q.evidence_required && ["C", "PC", "NC"].includes(i.r.status ?? "") && !comEv.has(i.r.id));
  }, [itens, evid.data]);
  const privacidade = (evid.data ?? []).filter((e) => e.privacy_status === "pending_review").length;
  const temP0 = p0p1.some((i) => i.r.priority === "P0") || riscosAbertos.some((r) => r.priority === "P0");

  // validação do gestor
  const [decisao, setDecisao] = useState<"accepted" | "contested" | "pending">("accepted");
  const [manifestacao, setManifestacao] = useState("");
  const [pontosFortes, setPontosFortes] = useState("");
  const [contraprova, setContraprova] = useState("");
  const [cienciaP0, setCienciaP0] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [verItens, setVerItens] = useState(false);

  const podeValidar = pode("diagnosis.sector.validate");
  const prontoParaValidar = setor.data?.status === "manager_validation";
  const erroValidacao = (() => {
    if (decisao === "contested" && contraprova.trim().length < 10) return "Descreva a contraprova (mínimo 10 caracteres).";
    if (decisao === "accepted" && temP0 && !cienciaP0) return "Há P0 no setor: marque a ciência formal.";
    if (decisao !== "pending" && !prontoParaValidar) return "O setor ainda não está aguardando o gestor (revisão técnica pendente).";
    return null;
  })();

  const validar = async () => {
    if (erroValidacao) { toast.error(erroValidacao); return; }
    setSalvando(true);
    try {
      await validateSector({
        cycle_sector_id: sectorId, decision: decisao, statement: manifestacao.trim() || undefined,
        strengths: pontosFortes.trim() || undefined, counter_evidence: contraprova.trim() || undefined,
        p0_acknowledged: temP0 ? cienciaP0 : undefined,
      });
      toast.success(decisao === "accepted" ? "Setor validado" : decisao === "contested" ? "Contestação registrada: vai para a revisão técnica" : "Pendência registrada");
      setManifestacao(""); setPontosFortes(""); setContraprova(""); setCienciaP0(false);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível registrar a validação", { description: (e as Error).message });
    } finally { setSalvando(false); }
  };

  const carregando = setor.isLoading || metricas.isLoading;

  return (
    <ModuleShell titulo={setor.data?.name ?? "Setor"} semCiclo
      descricao={ciclo.data ? `${ciclo.data.code} · ${ciclo.data.name}` : undefined}
      acoes={setor.data && <SectorStatusBadge status={setor.data.status} />}>
      {carregando ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !setor.data || setor.data.cycle_id !== cycleId ? (
        <EstadoVazio titulo="Setor não encontrado" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="ghost" className="h-11"><Link to={`${BASE_ROUTE}/ciclos/${cycleId}`}><ArrowLeft className="mr-1 h-4 w-4" />Ciclo</Link></Button>
            <Button asChild variant="outline" className="h-11"><Link to={`${BASE_ROUTE}/coleta/${sectorId}`}><Smartphone className="mr-1 h-4 w-4" />Coleta</Link></Button>
            <Button asChild variant="outline" className="h-11"><Link to={`${BASE_ROUTE}/revisao`}><SearchCheck className="mr-1 h-4 w-4" />Revisão</Link></Button>
            <Button variant="outline" className="h-11" onClick={() => setVerItens((v) => !v)}><ClipboardList className="mr-1 h-4 w-4" />{verItens ? "Ocultar itens" : "Ver itens"}</Button>
          </div>

          {temP0 && (
            <div className="flex items-start gap-2 rounded-2xl bg-rose-600 p-3 text-white">
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="text-sm">
                <p className="font-semibold">Risco P0 neste setor — visível mesmo com nota alta.</p>
                <ul className="mt-1 space-y-0.5">
                  {p0p1.filter((i) => i.r.priority === "P0").map((i) => <li key={i.r.id}>• {i.q.code}: {i.r.finding ?? i.q.question}</li>)}
                  {riscosAbertos.filter((r) => r.priority === "P0").map((r) => <li key={r.id}>• {r.title}</li>)}
                </ul>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <KpiCard3D icon={Layers} matiz={199} rotulo="Cobertura" valor={pct(dim.cobertura)} extra={`${bloco.answered}/${bloco.total} itens`} />
            <KpiCard3D icon={Target} matiz={158} rotulo="Conformidade" valor={pct(dim.conformidade)} extra={`${bloco.pts}/${bloco.max_pts} pontos`} />
            <KpiCard3D icon={FileWarning} matiz={42} rotulo="Evidência" valor={pct(dim.evidencia)} extra={`NO: ${pct(dim.naoObservado)}`} />
            <KpiCard3D icon={AlertOctagon} matiz={0} rotulo="Risco P0 / P1" valor={`${dim.riscoP0} / ${dim.riscoP1}`} alerta={dim.riscoP0 > 0} />
            <KpiCard3D icon={Gauge} matiz={262} rotulo="Maturidade" valor={`${dim.maturidade.nivel} · ${dim.maturidade.nome}`} />
          </div>

          {porSala.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Salas ({porSala.length})</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="py-1">Sala</th><th>Tipo</th><th className="text-right">Respondidos</th><th className="text-right">NC</th><th className="text-right">PC</th><th className="text-right">Conformidade</th></tr>
                  </thead>
                  <tbody>
                    {porSala.map((x) => (
                      <tr key={x.sala.id} className="border-t">
                        <td className="py-1.5 font-medium">{x.sala.name}</td>
                        <td className="text-xs text-muted-foreground">{ENVIRONMENT_TYPES[x.sala.environment_type] ?? x.sala.environment_type}</td>
                        <td className="text-right font-mono">{x.respondidos}/{x.total}</td>
                        <td className={x.nc > 0 ? "text-right font-mono text-rose-600" : "text-right font-mono"}>{x.nc}</td>
                        <td className="text-right font-mono">{x.pc}</td>
                        <td className="text-right font-mono">{pct(x.conf)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Fotos do setor</CardTitle></CardHeader>
            <CardContent>
              <GaleriaFotos hospitalId={setor.data.hospital_id} cycleId={cycleId} sectorId={sectorId} phase="setor" salas={salas}
                podeEnviar={pode("diagnosis.evidence.upload") && ["in_progress", "technical_review", "sector_validation"].includes(ciclo.data?.status ?? "")}
                podeRevisar={pode("diagnosis.review") && !["closed", "archived"].includes(ciclo.data?.status ?? "")} />
            </CardContent>
          </Card>

          <AnaliseIA setor={setor.data} podeAnalisar={pode("diagnosis.reports.view")} podeCriarAcao={pode("diagnosis.actions.manage")} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Critérios de maturidade</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {dim.maturidade.criterios.map((c) => (
                    <li key={`${c.nivel}-${c.descricao}`} className="flex items-center gap-2">
                      <span className={c.atendido ? "text-emerald-600" : "text-muted-foreground"}>{c.atendido ? "✓" : "○"}</span>
                      <span className="w-14 text-xs text-muted-foreground">Nível {c.nivel}</span>{c.descricao}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Award className="h-4 w-4 text-emerald-600" />Pontos fortes</CardTitle></CardHeader>
              <CardContent>
                {fortes.length === 0 ? <p className="text-sm text-muted-foreground">Sem itens avaliados ainda.</p> : (
                  <ul className="space-y-1 text-sm">
                    {fortes.map((d) => <li key={d.code} className="flex justify-between gap-2"><span>{d.name}</span><span className="num-display">{pct(d.conf)}</span></li>)}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Não conformidades ({ncs.length})</CardTitle></CardHeader>
              <CardContent className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
                {ncs.length === 0 ? <p className="text-muted-foreground">Nenhuma.</p> : ncs.map((i) => (
                  <div key={i.r.id} className="flex items-start gap-1.5">
                    <StatusBadge status={i.r.status} /><PriorityBadge priority={i.r.priority} />
                    <span className="min-w-0"><span className="font-mono text-xs">{i.q.code}</span> {i.r.finding ?? i.q.question}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Lacunas — não observado ({lacunas.length})</CardTitle></CardHeader>
              <CardContent className="max-h-72 space-y-1 overflow-y-auto text-sm">
                {lacunas.length === 0 ? <p className="text-muted-foreground">Nenhuma.</p> : lacunas.map((i) => (
                  <p key={i.r.id}><span className="font-mono text-xs">{i.q.code}</span> {i.q.question}</p>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Evidências pendentes ({evidPendentes.length + privacidade})</CardTitle></CardHeader>
              <CardContent className="max-h-72 space-y-1 overflow-y-auto text-sm">
                {privacidade > 0 && <p className="text-amber-700 dark:text-amber-300">{privacidade} em revisão de privacidade</p>}
                {evidPendentes.length === 0 && privacidade === 0 ? <p className="text-muted-foreground">Nenhuma.</p> : evidPendentes.map((i) => (
                  <p key={i.r.id}><span className="font-mono text-xs">{i.q.code}</span> exige evidência</p>
                ))}
              </CardContent>
            </Card>
          </div>

          {meusRiscos.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Riscos do setor</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                {meusRiscos.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={r.priority} /><span className="font-medium">{r.title}</span>
                    <span className="text-xs text-muted-foreground">NPR {r.npr}{r.residual_npr ? ` → residual ${r.residual_npr}` : ""} · {RISK_STATUS_LABEL[r.status]}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {verItens && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Itens do setor ({itens.length})</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                    <tr><th className="p-2">Item</th><th className="p-2">Requisito</th><th className="p-2">Status</th><th className="p-2">Prioridade</th><th className="p-2">Etapa</th></tr>
                  </thead>
                  <tbody>
                    {itens.map((i) => (
                      <tr key={i.r.id} className="border-t align-top">
                        <td className="p-2 font-mono text-xs">{i.q.code}</td>
                        <td className="p-2"><span className="line-clamp-2">{i.q.question}</span><span className="text-xs text-muted-foreground">{CRITICALITY_LABEL[i.q.criticality]}</span></td>
                        <td className="p-2"><StatusBadge status={i.r.status} /></td>
                        <td className="p-2"><PriorityBadge priority={i.r.priority} /></td>
                        <td className="p-2"><StateBadge state={i.r.state} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><PenLine className="h-4 w-4" />Validação com o gestor do setor</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                A validação é factual: não apaga achados. Contraprova aceita pela revisão técnica altera a classificação com histórico.
              </p>
              {!podeValidar ? (
                <p className="text-sm text-muted-foreground">Somente o gestor do setor (ou o administrador) registra a validação.</p>
              ) : (
                <div className="space-y-3">
                  {!prontoParaValidar && (
                    <p className="rounded-lg border bg-muted/40 p-2 text-sm">O setor está em <strong>{SECTOR_STATUS_LABEL[setor.data.status] ?? setor.data.status}</strong>: o aceite fica disponível quando a revisão técnica terminar. Pendências podem ser registradas a qualquer momento.</p>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["accepted", "contested", "pending"] as const).map((d) => (
                      <Button key={d} type="button" className="h-11" variant={decisao === d ? "default" : "outline"} onClick={() => setDecisao(d)}>{DECISAO[d]}</Button>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="manif">Manifestação do gestor</Label>
                    <Textarea id="manif" value={manifestacao} onChange={(e) => setManifestacao(e.target.value)} maxLength={4000} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="fortes">Pontos fortes reconhecidos</Label>
                    <Textarea id="fortes" value={pontosFortes} onChange={(e) => setPontosFortes(e.target.value)} maxLength={4000} />
                  </div>
                  {decisao === "contested" && (
                    <div className="space-y-1">
                      <Label htmlFor="contra">Contraprova *</Label>
                      <Textarea id="contra" value={contraprova} onChange={(e) => setContraprova(e.target.value)} maxLength={4000}
                        placeholder="Qual item, o que mostra o contrário e onde está a evidência" />
                    </div>
                  )}
                  {temP0 && decisao === "accepted" && (
                    <label className="flex min-h-11 items-start gap-2 rounded-lg border border-rose-500/50 p-2 text-sm">
                      <Checkbox className="mt-0.5" checked={cienciaP0} onCheckedChange={(v) => setCienciaP0(v === true)} />
                      Declaro ciência formal dos riscos P0 deste setor e das barreiras imediatas registradas.
                    </label>
                  )}
                  {erroValidacao && <p className="text-xs text-amber-700 dark:text-amber-300">{erroValidacao}</p>}
                  <Button className="h-11 w-full sm:w-auto" disabled={salvando} onClick={validar}>
                    {salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Assinar e registrar
                  </Button>
                </div>
              )}

              <div className="space-y-1.5 border-t pt-3">
                <p className="text-sm font-semibold">Histórico de validações</p>
                {minhasValidacoes.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma validação registrada.</p> : (
                  <ul className="space-y-2 text-sm">
                    {minhasValidacoes.map((v) => (
                      <li key={v.id} className="rounded-xl border p-2">
                        <p><strong>{DECISAO[v.decision] ?? v.decision}</strong>{v.p0_acknowledged && " · ciência de P0"}</p>
                        <p className="text-xs text-muted-foreground">Assinado eletronicamente por {nome(v.manager_id)} em {new Date(v.created_at).toLocaleString("pt-BR")}</p>
                        {v.statement && <p className="mt-1">{v.statement}</p>}
                        {v.strengths && <p className="text-xs"><span className="font-semibold">Pontos fortes:</span> {v.strengths}</p>}
                        {v.counter_evidence && <p className="text-xs"><span className="font-semibold">Contraprova:</span> {v.counter_evidence}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </ModuleShell>
  );
}
