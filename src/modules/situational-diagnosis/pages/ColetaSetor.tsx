import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, CheckCircle2, ChevronLeft, ClipboardList, Plus, ChevronRight, Filter, List, Loader2, Send, SquareStack } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { AbrirColeta } from "../components/coleta/AbrirColeta";
import { PriorityBadge, SectorStatusBadge, StatusBadge } from "../components/Badges";
import { EditorItem, EstadoItem } from "../components/coleta/EditorItem";
import { GaleriaFotos } from "../components/fotos/GaleriaFotos";
import { AvisoSemInternet } from "../components/coleta/AvisoSemInternet";
import { SalasDoSetor } from "../components/ciclos/AjustesSetor";
import { IconeSala } from "../components/ciclos/TipoSala";
import { BASE_ROUTE, CRITICALITY_LABEL, ENVIRONMENT_TYPES, RESPONSE_STATUSES } from "../constants";
import {
  getCycle, listCycleRequirements, listEnvironments, listEvidences, listResponses, submitSector,
} from "../api";
import { getCycleSector } from "../api-coleta";
import { filaColeta } from "../offline/sync";
import type { QueuedMutation } from "../offline/queue";
import type { Evidence } from "../types";
import { useAccess, useDiagContext, useInstallation, useSyncStatus } from "../hooks/useDiagnosis";
import {
  FILTROS_VAZIOS, chaveUltimoItem, escopoDe, filtrarItens, progressoPorEscopo, proximoEscopo, mesclarFila, payloadDe, prioridadeDe, rascunhoDe, setoresColetaveis, validarEnvio,
  type EstadoLocal, type FiltrosColeta, type Rascunho,
} from "../lib/coleta";

const ABERTO = ["in_progress", "technical_review", "sector_validation"];
const ESPERA_MS = 800;

export default function ColetaSetor() {
  const { sectorId = "" } = useParams();
  const { userId } = useDiagContext();
  const qc = useQueryClient();
  const sync = useSyncStatus();
  const { maxMb } = useInstallation();

  const setor = useQuery({ queryKey: ["diag", "coleta", "setor", sectorId], queryFn: () => getCycleSector(sectorId), enabled: !!sectorId });
  const cycleId = setor.data?.cycle_id ?? null;
  const { access, pode } = useAccess(cycleId);
  const ciclo = useQuery({ queryKey: ["diag", "cycle", cycleId], queryFn: () => getCycle(cycleId!), enabled: !!cycleId });
  const reqs = useQuery({ queryKey: ["diag", "coleta", "reqs", cycleId], queryFn: () => listCycleRequirements(cycleId!), enabled: !!cycleId, staleTime: 10 * 60_000 });
  const resps = useQuery({ queryKey: ["diag", "coleta", "resps", sectorId], queryFn: () => listResponses(cycleId!, sectorId), enabled: !!cycleId });
  const ambientes = useQuery({ queryKey: ["diag", "coleta", "amb", cycleId], queryFn: () => listEnvironments(cycleId!), enabled: !!cycleId });
  const evid = useQuery({ queryKey: ["diag", "coleta", "evid", sectorId], queryFn: () => listEvidences(cycleId!, sectorId), enabled: !!cycleId });

  // edições locais desta sessão (camada por cima do servidor e da fila)
  const [edits, setEdits] = useState<Map<string, Rascunho>>(new Map());
  const [fila, setFila] = useState<QueuedMutation[]>([]);
  const [filaCarregada, setFilaCarregada] = useState(false);
  const timers = useRef(new Map<string, number>());
  const versaoBase = useRef(new Map<string, number>());
  const [aguardando, setAguardando] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    const carregar = () => filaColeta.list(userId).then((l) => { if (vivo) { setFila(l); setFilaCarregada(true); } });
    void carregar();
    const off = filaColeta.subscribe(() => { void carregar(); });
    return () => { vivo = false; off(); };
  }, [userId]);

  // item que saiu da fila como "pendente" foi gravado: a versão do servidor subiu 1
  const anterior = useRef<Record<string, { state: string }>>({});
  useEffect(() => {
    for (const [k, v] of Object.entries(anterior.current)) {
      if (v.state === "pending" && !sync.byKey[k] && versaoBase.current.has(k)) {
        versaoBase.current.set(k, (versaoBase.current.get(k) ?? 0) + 1);
      }
    }
    anterior.current = sync.byKey;
  }, [sync.byKey]);

  const mescladas = useMemo(() => mesclarFila(resps.data ?? [], filaCarregada ? fila : []), [resps.data, fila, filaCarregada]);
  const nomeAmbiente = useMemo(() => new Map((ambientes.data ?? []).map((a) => [a.id, `${a.name} (${ENVIRONMENT_TYPES[a.environment_type] ?? a.environment_type})`])), [ambientes.data]);
  const salas = useMemo(() => (ambientes.data ?? []).filter((a) => a.cycle_sector_id === sectorId), [ambientes.data, sectorId]);
  const evidPorItem = useMemo(() => {
    const m = new Map<string, Evidence[]>();
    for (const e of evid.data ?? []) m.set(e.response_id, [...(m.get(e.response_id) ?? []), e]);
    return m;
  }, [evid.data]);

  const itens = useMemo(() => {
    const porReq = new Map((reqs.data ?? []).map((r) => [r.id, r]));
    return (resps.data ?? [])
      .map((resp) => {
        const req = porReq.get(resp.cycle_requirement_id);
        if (!req) return null;
        const m = mescladas.get(resp.id);
        return { resp, req, rascunho: edits.get(resp.id) ?? m?.rascunho ?? rascunhoDe(resp) };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => a.req.domain_order - b.req.domain_order || a.req.order_index - b.req.order_index
        || a.req.code.localeCompare(b.req.code, "pt-BR", { numeric: true })
        || (nomeAmbiente.get(a.resp.cycle_environment_id ?? "") ?? "").localeCompare(nomeAmbiente.get(b.resp.cycle_environment_id ?? "") ?? ""));
  }, [resps.data, reqs.data, mescladas, edits, nomeAmbiente]);

  // ambiente do filtro = parte do roteiro aberta: "setor" (geral do setor) ou o id da sala
  const [filtros, setFiltros] = useState<FiltrosColeta>({ ...FILTROS_VAZIOS, ambiente: "setor" });
  const [verFiltros, setVerFiltros] = useState(false);
  const [verFotos, setVerFotos] = useState(false);
  const [modo, setModo] = useState<"um" | "lista">("um");
  const visiveis = useMemo(() => filtrarItens(itens, filtros), [itens, filtros]);
  const [atualId, setAtualId] = useState<string | null>(null);

  // retomar no último item
  useEffect(() => {
    if (atualId || !userId || itens.length === 0) return;
    let salvo: string | null = null;
    try { salvo = localStorage.getItem(chaveUltimoItem(userId, sectorId)); } catch { /* sem armazenamento */ }
    const alvo = itens.find((i) => i.resp.id === salvo) ?? itens.find((i) => !i.rascunho.status) ?? itens[0];
    setAtualId(alvo.resp.id);
    setFiltros((f) => ({ ...f, ambiente: escopoDe(alvo) }));
  }, [itens, atualId, userId, sectorId]);
  useEffect(() => {
    if (!atualId || !userId) return;
    try { localStorage.setItem(chaveUltimoItem(userId, sectorId), atualId); } catch { /* sem armazenamento */ }
  }, [atualId, userId, sectorId]);

  const idx = Math.max(0, visiveis.findIndex((i) => i.resp.id === atualId));
  const atual = visiveis[idx] ?? null;

  const editavel = !!access && !!ciclo.data && ABERTO.includes(ciclo.data.status)
    && setoresColetaveis(access, cycleId ?? "", setor.data ? [setor.data] : []).length > 0;

  const enfileirar = useCallback(async (respId: string, rascunho: Rascunho, submit = false) => {
    if (!userId) return;
    const resp = resps.data?.find((r) => r.id === respId);
    if (!resp) return;
    const base = Math.max(versaoBase.current.get(respId) ?? 0, resp.version);
    versaoBase.current.set(respId, base);
    await filaColeta.enqueue(userId, "save_response", respId, payloadDe(respId, rascunho, { submit, expected_version: base }));
    setAguardando((s) => { const n = new Set(s); n.delete(respId); return n; });
    void filaColeta.flush(userId);
  }, [userId, resps.data]);

  const alterar = (respId: string, d: Rascunho) => {
    setEdits((m) => new Map(m).set(respId, d));
    setAguardando((s) => new Set(s).add(respId));
    const t = timers.current.get(respId);
    if (t) window.clearTimeout(t);
    timers.current.set(respId, window.setTimeout(() => {
      timers.current.delete(respId);
      void enfileirar(respId, d);
    }, ESPERA_MS));
  };

  // grava na hora o que estiver esperando (troca de item, saída da tela)
  const descarregar = useCallback(() => {
    for (const [id, t] of timers.current) {
      window.clearTimeout(t);
      const d = edits.get(id);
      if (d) void enfileirar(id, d);
    }
    timers.current.clear();
  }, [edits, enfileirar]);
  const descarregarRef = useRef(descarregar);
  descarregarRef.current = descarregar;
  useEffect(() => () => descarregarRef.current(), []);
  useEffect(() => {
    const sair = () => descarregarRef.current();
    window.addEventListener("pagehide", sair);
    return () => window.removeEventListener("pagehide", sair);
  }, []);

  const estadoDe = (id: string): { estado: EstadoLocal; erro?: string } => {
    if (aguardando.has(id)) return { estado: "pendente" };
    const k = sync.byKey[id];
    if (!k) return { estado: "salvo" };
    return { estado: k.state === "pending" ? "pendente" : k.state === "error" ? "erro" : "conflito", erro: k.message };
  };

  const enviarItem = (i: (typeof itens)[number]) => {
    const pend = validarEnvio(i.rascunho, i.req, (evidPorItem.get(i.resp.id) ?? []).some((e) => e.privacy_status !== "blocked"));
    if (pend.length) {
      toast.error("Item incompleto", { description: pend.join(" · ") });
      return;
    }
    const t = timers.current.get(i.resp.id);
    if (t) { window.clearTimeout(t); timers.current.delete(i.resp.id); }
    void enfileirar(i.resp.id, i.rascunho, true);
    toast.success(sync.online ? "Item enviado" : "Item guardado no aparelho; será enviado quando houver internet");
    const prox = visiveis[idx + 1];
    if (prox) setAtualId(prox.resp.id);
  };

  const [confirmar, setConfirmar] = useState(false);
  const [enviandoSetor, setEnviandoSetor] = useState(false);
  const enviarSetor = async () => {
    setConfirmar(false);
    if (!userId) return;
    descarregar();
    setEnviandoSetor(true);
    try {
      await filaColeta.flush(userId);
      const s = await filaColeta.snapshot(userId);
      if (s.pending + s.errors + s.conflicts > 0) {
        toast.error("Ainda há respostas não sincronizadas", { description: "Resolva os itens com erro/conflito ou aguarde a conexão." });
        return;
      }
      const r = await submitSector(sectorId);
      if (r.ok) toast.success(`Setor enviado para revisão técnica (${r.submitted ?? 0} itens)`);
      else toast.error("O setor ainda não pode ir para revisão", { description: (r.errors ?? []).join(" · ") });
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível enviar o setor", { description: (e as Error).message });
    } finally { setEnviandoSetor(false); }
  };

  const respondidos = itens.filter((i) => i.rascunho.status).length;
  const escopo = filtros.ambiente || "setor";
  const progresso = useMemo(() => progressoPorEscopo(itens), [itens]);
  const ordem = useMemo(() => ["setor", ...salas.map((s) => s.id)], [salas]);
  const nomeEscopo = (k: string) => (k === "setor" ? "Geral do setor" : salas.find((s) => s.id === k)?.name ?? "Sala");
  const pEscopo = progresso.get(escopo) ?? { feitos: 0, total: 0 };
  const proxEscopo = proximoEscopo(ordem, progresso, escopo);
  const filtrando = !!(filtros.dominio || filtros.status || filtros.criticidade);
  const podeSalas = !!ciclo.data && pode("diagnosis.cycles.manage") && ["draft", "planned", "in_progress"].includes(ciclo.data.status);
  const faixaSalas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = faixaSalas.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView?.({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [escopo]);
  const trocarEscopo = (k: string) => {
    descarregar();
    setFiltros((f) => ({ ...f, ambiente: k }));
    const daParte = itens.filter((i) => escopoDe(i) === k);
    const alvo = daParte.find((i) => !i.rascunho.status) ?? daParte[0];
    if (alvo) setAtualId(alvo.resp.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const carregando = setor.isLoading || reqs.isLoading || resps.isLoading;
  const dominios = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of reqs.data ?? []) m.set(r.domain_code, r.domain_name);
    return [...m];
  }, [reqs.data]);

  const irPara = (delta: number) => {
    descarregar();
    const n = visiveis[idx + delta];
    if (n) { setAtualId(n.resp.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
  };

  return (
    <ModuleShell titulo={setor.data ? setor.data.name : "Coleta em campo"} semCiclo largura="max-w-3xl"
      descricao={ciclo.data ? `${ciclo.data.code} · ${ciclo.data.name}` : undefined}>
      {carregando ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !setor.data ? (
        <EstadoVazio titulo="Setor não encontrado" texto="O setor não existe ou você não tem acesso a ele."
          acao={<Button asChild variant="outline"><Link to={`${BASE_ROUTE}/coleta`}>Voltar</Link></Button>} />
      ) : itens.length === 0 ? (
        <div className="space-y-3">
          {ciclo.data && !ABERTO.includes(ciclo.data.status) && <AbrirColeta cycle={ciclo.data} podeGerenciar={pode("diagnosis.cycles.manage")} />}
          <EstadoVazio titulo="Sem itens para coletar" texto="Os itens são gerados quando o ciclo abre a coleta."
            acao={<Button asChild variant="outline"><Link to={`${BASE_ROUTE}/coleta`}>Voltar aos setores</Link></Button>} />
        </div>
      ) : (
        <div className="space-y-3 pb-24">
          <Card>
            <CardContent className="space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button asChild variant="ghost" size="sm" className="h-11 px-2">
                  <Link to={`${BASE_ROUTE}/coleta`}><ArrowLeft className="mr-1 h-4 w-4" />Setores</Link>
                </Button>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button variant={verFotos ? "secondary" : "outline"} size="sm" className="h-9 gap-1" onClick={() => setVerFotos((v) => !v)} aria-label="Fotos do setor">
                    <Camera className="h-4 w-4" />Fotos
                  </Button>
                  <SectorStatusBadge status={setor.data.status} />
                </div>
              </div>
              {(salas.length > 0 || podeSalas) && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Roteiro do levantamento: geral do setor e cada sala</p>
                  <div ref={faixaSalas} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Partes do levantamento">
                    {ordem.map((k) => {
                      const p = progresso.get(k) ?? { feitos: 0, total: 0 };
                      const ativo = k === escopo;
                      const completo = p.total > 0 && p.feitos === p.total;
                      const sala = salas.find((x) => x.id === k);
                      return (
                        <button key={k} type="button" role="tab" aria-selected={ativo} onClick={() => trocarEscopo(k)}
                          className={cn("flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                            ativo ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted/60",
                            !ativo && completo && "border-emerald-600/50")}>
                          {k === "setor" ? <ClipboardList className="h-4 w-4 shrink-0" /> : <IconeSala tipo={sala?.environment_type ?? "outro"} />}
                          <span className="max-w-[10rem] truncate">{nomeEscopo(k)}</span>
                          <span className={cn("font-mono text-[11px]", ativo ? "opacity-90" : "text-muted-foreground")}>{p.feitos}/{p.total}</span>
                          {completo && <CheckCircle2 className={cn("h-4 w-4 shrink-0", ativo ? "" : "text-emerald-600")} />}
                        </button>
                      );
                    })}
                    {podeSalas && ciclo.data && (
                      <SalasDoSetor setor={setor.data} templateId={ciclo.data.template_id} podeAjustar salas={salas}
                        gatilho={<button type="button" className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-dashed px-3 text-sm text-primary hover:bg-primary/5" aria-label="Cadastrar sala">
                          <Plus className="h-4 w-4" />Sala</button>} />
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2 text-sm">
                <span className="max-w-[45%] truncate font-medium">{nomeEscopo(escopo)}</span>
                <Progress value={pEscopo.total ? (pEscopo.feitos / pEscopo.total) * 100 : 0} className="h-2 flex-1" />
                <span className="num-display whitespace-nowrap">{pEscopo.feitos}/{pEscopo.total}</span>
              </div>
              {salas.length > 0 && <p className="text-[11px] text-muted-foreground">Setor inteiro, com as salas: {respondidos}/{itens.length} itens respondidos</p>}
              {!editavel && (
                <p className="text-xs text-muted-foreground">
                  Somente leitura: {ciclo.data && !ABERTO.includes(ciclo.data.status) ? "a coleta deste ciclo está fechada." : "você não está atribuído a este setor."}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant={modo === "um" ? "default" : "outline"} className="h-11 flex-1" onClick={() => setModo("um")}>
                  <SquareStack className="mr-1 h-4 w-4" />Uma por vez
                </Button>
                <Button variant={modo === "lista" ? "default" : "outline"} className="h-11 flex-1" onClick={() => { descarregar(); setModo("lista"); }}>
                  <List className="mr-1 h-4 w-4" />Lista
                </Button>
                <Button variant={verFiltros ? "secondary" : "outline"} className="h-11" onClick={() => setVerFiltros((v) => !v)} aria-label={verFiltros ? "Esconder filtros" : "Mostrar filtros"} aria-expanded={verFiltros}>
                  <Filter className="h-4 w-4" />{filtrando && <span className="ml-1 h-2 w-2 rounded-full bg-primary" />}
                </Button>
              </div>
              {verFiltros && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                  <Label htmlFor="filtro-dominio" className="text-xs">Domínio</Label>
                  <Select value={filtros.dominio || "todos"} onValueChange={(v) => setFiltros((f) => ({ ...f, dominio: v === "todos" ? "" : v }))}>
                    <SelectTrigger id="filtro-dominio" className="h-11"><SelectValue placeholder="Domínio" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os domínios</SelectItem>
                      {dominios.map(([c, n]) => <SelectItem key={c} value={c}>{n}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  </div>
                  <div className="space-y-1">
                  <Label htmlFor="filtro-status" className="text-xs">Status da resposta</Label>
                  <Select value={filtros.status || "todos"} onValueChange={(v) => setFiltros((f) => ({ ...f, status: v === "todos" ? "" : v }))}>
                    <SelectTrigger id="filtro-status" className="h-11"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os status</SelectItem>
                      <SelectItem value="pendente">Sem resposta</SelectItem>
                      {RESPONSE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  </div>
                  <div className="space-y-1">
                  <Label htmlFor="filtro-criticidade" className="text-xs">Criticidade</Label>
                  <Select value={filtros.criticidade || "todas"} onValueChange={(v) => setFiltros((f) => ({ ...f, criticidade: v === "todas" ? "" : v }))}>
                    <SelectTrigger id="filtro-criticidade" className="h-11"><SelectValue placeholder="Criticidade" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas as criticidades</SelectItem>
                      {Object.entries(CRITICALITY_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  </div>
                  {filtrando && (
                    <Button variant="ghost" className="h-11 self-end" onClick={() => setFiltros({ ...FILTROS_VAZIOS, ambiente: escopo })}>Limpar filtros</Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {!sync.online && <AvisoSemInternet online={false} />}

          {verFotos && (
            <Card>
              <CardContent className="p-3">
                <GaleriaFotos hospitalId={setor.data.hospital_id} cycleId={setor.data.cycle_id} sectorId={setor.data.id} phase="setor"
                  salas={salas} sala={escopo === "setor" ? null : escopo}
                  podeEnviar={editavel && pode("diagnosis.evidence.upload")} podeRevisar={pode("diagnosis.review")} titulo={`Fotos · ${nomeEscopo(escopo)}`} compacta />
              </CardContent>
            </Card>
          )}

          {visiveis.length === 0 ? (
            pEscopo.total === 0
              ? <EstadoVazio titulo={`${nomeEscopo(escopo)} sem itens`} texto="Esta sala não tem domínios marcados. Edite a sala e escolha o que será avaliado nela." />
              : <EstadoVazio titulo="Nenhum item com esses filtros" />
          ) : modo === "lista" ? (
            <ul className="divide-y rounded-2xl border bg-card">
              {visiveis.map((i) => {
                const e = estadoDe(i.resp.id);
                return (
                  <li key={i.resp.id}>
                    <button type="button" onClick={() => { setAtualId(i.resp.id); setModo("um"); }}
                      className={cn("flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50", i.resp.id === atualId && "bg-primary/5")}>
                      <StatusBadge status={i.rascunho.status} className="w-9 justify-center" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{i.req.question}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {i.req.code} · {CRITICALITY_LABEL[i.req.criticality]}
                        </span>
                      </span>
                      <PriorityBadge priority={prioridadeDe(i.rascunho)} />
                      {e.estado !== "salvo" && <EstadoItem estado={e.estado} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : atual && (
            <Card>
              <CardContent className="p-3 sm:p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  {escopo === "setor" ? <ClipboardList className="h-3.5 w-3.5" /> : <IconeSala tipo={salas.find((x) => x.id === escopo)?.environment_type ?? "outro"} className="h-3.5 w-3.5" />}
                  <span className="font-medium text-foreground">{nomeEscopo(escopo)}</span> · item {idx + 1} de {visiveis.length}
                </p>
                <EditorItem
                  key={atual.resp.id}
                  req={atual.req} resp={atual.resp} rascunho={atual.rascunho}
                  {...estadoDe(atual.resp.id)}
                  onChange={(d) => alterar(atual.resp.id, d)}
                  onEnviar={() => enviarItem(atual)}
                  turnos={ciclo.data?.shifts ?? []}
                  evidencias={evidPorItem.get(atual.resp.id) ?? []}
                  maxMb={maxMb} editavel={editavel} online={sync.online}
                  ambiente={atual.resp.cycle_environment_id ? nomeAmbiente.get(atual.resp.cycle_environment_id) : null}
                />
              </CardContent>
            </Card>
          )}

          {editavel && (
            <Button variant="outline" className="h-11 w-full" disabled={enviandoSetor} onClick={() => setConfirmar(true)}>
              {enviandoSetor ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
              Enviar setor para revisão técnica
            </Button>
          )}

          {modo === "um" && visiveis.length > 0 && (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-2 backdrop-blur supports-[backdrop-filter]:bg-background/80">
              <div className="mx-auto flex max-w-3xl items-center gap-2">
                <Button variant="outline" className="h-12 flex-1" disabled={idx === 0} onClick={() => irPara(-1)}>
                  <ChevronLeft className="mr-1 h-5 w-5" />Anterior
                </Button>
                <span className="num-display w-16 text-center text-sm">{idx + 1}/{visiveis.length}</span>
                {idx >= visiveis.length - 1 && proxEscopo ? (
                  <Button className="h-12 min-w-0 flex-1" onClick={() => trocarEscopo(proxEscopo)}>
                    <span className="truncate">Próxima: {nomeEscopo(proxEscopo)}</span><ChevronRight className="ml-1 h-5 w-5 shrink-0" />
                  </Button>
                ) : (
                  <Button className="h-12 flex-1" disabled={idx >= visiveis.length - 1} onClick={() => irPara(1)}>
                    Próximo<ChevronRight className="ml-1 h-5 w-5" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enviar o setor para revisão?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os itens precisam de resposta (use NO quando não observado) e as evidências obrigatórias precisam estar anexadas.
              Depois de aprovados na revisão, os itens não mudam mais pela coleta.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={enviarSetor}>Enviar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModuleShell>
  );
}
