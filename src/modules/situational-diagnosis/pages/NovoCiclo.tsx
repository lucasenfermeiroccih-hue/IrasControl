import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ModuleShell } from "../components/ModuleShell";
import { useAccess, useCycles, useDiagContext, usePeople } from "../hooks/useDiagnosis";
import { createCycle, getTemplateContent, listTemplateSectors, listTemplates, setCycleStatus, type NewCyclePayload } from "../api";
import { listHospitalSectors } from "../api-ciclos";
import { BASE_ROUTE, CYCLE_ROLES, ENVIRONMENT_TYPES, ROLE_LABEL, SHIFTS, type CycleRole } from "../constants";
import { estimarItens } from "../components/ciclos/regras";
import { pendenciasDeAbertura } from "../lib/andamento";
import type { TemplateSector } from "../types";

const PASSOS = [
  "Identificação", "Modelo e versão", "Setores e ambientes", "Turnos e período",
  "Equipe e papéis", "Amostragem mínima", "Cronograma", "Revisão e ativação",
] as const;

interface SetorEscolhido {
  code: string; name: string; macrogroup: string | null; environmental_class: string | null; tags: string[];
  sector_id: string | null; is_pilot: boolean; scheduled_on: string; environments: { name: string; environment_type: string }[];
}
interface Membro { user_id: string; role: CycleRole; sector_code: string | null }
type Ativacao = "draft" | "planned" | "in_progress";

const PILOTO = ["UTI1", "EMERG", "LIMP"];
const PAPEL_COM_SETOR: CycleRole[] = ["evaluator", "manager"];
const msg = (e: unknown) => (e as Error)?.message ?? String(e);

export default function NovoCiclo() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hospitalId } = useDiagContext();
  const { pode, isLoading: carregandoAcesso } = useAccess();
  const ciclos = useCycles();
  const pessoas = usePeople();

  const [passo, setPasso] = useState(0);
  const [ident, setIdent] = useState({ code: "", name: "", objective: "", description: "", previous_cycle_id: "" });
  const [templateId, setTemplateId] = useState<string>("");
  const [setores, setSetores] = useState<SetorEscolhido[]>([]);
  const [busca, setBusca] = useState("");
  const [turnos, setTurnos] = useState<string[]>(["manha", "tarde"]);
  const [periodo, setPeriodo] = useState({ starts_on: "", ends_on: "" });
  const [membros, setMembros] = useState<Membro[]>([]);
  const [novoMembro, setNovoMembro] = useState<Membro>({ user_id: "", role: "evaluator", sector_code: null });
  const [amostra, setAmostra] = useState({ min_leitos: 3, min_observacoes: 5, pct_ambientes: 30, observacao: "" });
  const [ativacao, setAtivacao] = useState<Ativacao>("in_progress");
  const [salvando, setSalvando] = useState(false);
  const [cienteDasPendencias, setCiente] = useState(false);
  const [dataParaTodos, setDataParaTodos] = useState("");

  const templates = useQuery({ queryKey: ["diag", "templates"], queryFn: listTemplates });
  const publicados = (templates.data ?? []).filter((t) => t.status === "published" && (t.hospital_id === null || t.hospital_id === hospitalId));
  const conteudo = useQuery({ queryKey: ["diag", "template-content", templateId], queryFn: () => getTemplateContent(templateId), enabled: !!templateId });
  const setoresModelo = useQuery({ queryKey: ["diag", "template-sectors", templateId], queryFn: () => listTemplateSectors(templateId), enabled: !!templateId });
  const setoresHospital = useQuery({ queryKey: ["diag", "hospital-sectors", hospitalId], queryFn: () => listHospitalSectors(hospitalId!), enabled: !!hospitalId });

  const grupos = useMemo(() => new Map((conteudo.data?.groups ?? []).map((g) => [g.code, g.rule])), [conteudo.data]);
  const estimativa = (s: SetorEscolhido) => conteudo.data
    ? estimarItens(conteudo.data.requirements, grupos, s, s.environments.map((e) => e.environment_type), turnos) : 0;

  // A1/A3: o que falta antes de abrir a coleta (gestor, revisor, salas, data e itens por setor)
  const pendencias = pendenciasDeAbertura(
    setores.map((s) => ({ code: s.code, name: s.name, salas: s.environments.length, scheduled_on: s.scheduled_on || null,
                          itens: conteudo.data ? estimativa(s) : 1 })),
    membros,
  );

  const escolhido = (code: string) => setores.some((s) => s.code === code);
  const alternarSetor = (t: TemplateSector, piloto = false) => {
    setSetores((atual) => atual.some((s) => s.code === t.code)
      ? atual.filter((s) => s.code !== t.code)
      : [...atual, { code: t.code, name: t.name, macrogroup: t.macrogroup, environmental_class: t.environmental_class, tags: t.tags ?? [],
                     sector_id: null, is_pilot: piloto, scheduled_on: "", environments: [] }]);
  };
  const mudarSetor = (code: string, patch: Partial<SetorEscolhido>) =>
    setSetores((atual) => atual.map((s) => (s.code === code ? { ...s, ...patch } : s)));
  const selecionarPiloto = () => {
    const disponiveis = (setoresModelo.data ?? []).filter((t) => PILOTO.includes(t.code));
    if (disponiveis.length === 0) { toast.info("Este modelo não tem os setores piloto (UTI 1, Emergência, Higiene e Limpeza)"); return; }
    setSetores((atual) => {
      const novos = [...atual];
      for (const t of disponiveis) {
        const i = novos.findIndex((s) => s.code === t.code);
        if (i >= 0) novos[i] = { ...novos[i], is_pilot: true };
        else novos.push({ code: t.code, name: t.name, macrogroup: t.macrogroup, environmental_class: t.environmental_class, tags: t.tags ?? [],
                          sector_id: null, is_pilot: true, scheduled_on: "", environments: [] });
      }
      return novos;
    });
  };

  const erroDoPasso = (p: number): string | null => {
    switch (p) {
      case 0:
        if (!/^[A-Za-z0-9_.-]{2,40}$/.test(ident.code)) return "Código de 2 a 40 caracteres (letras, números, ponto, hífen ou sublinhado).";
        if ((ciclos.data ?? []).some((c) => c.code.toLowerCase() === ident.code.toLowerCase())) return "Já existe um ciclo com esse código.";
        if (ident.name.trim().length < 2) return "Informe o nome do ciclo.";
        return null;
      case 1: return templateId ? null : "Escolha o modelo publicado.";
      case 2:
        if (setores.length === 0) return "Inclua ao menos um setor.";
        for (const s of setores) for (const e of s.environments) if (!e.name.trim()) return `Dê nome a todos os ambientes de ${s.name}.`;
        return null;
      case 3:
        if (periodo.starts_on && periodo.ends_on && periodo.ends_on < periodo.starts_on) return "O fim do período é antes do início.";
        return null;
      case 4:
        for (const m of membros) if (PAPEL_COM_SETOR.includes(m.role) && !m.sector_code) return `${ROLE_LABEL[m.role]} precisa de um setor.`;
        return null;
      case 5:
        if ([amostra.min_leitos, amostra.min_observacoes].some((n) => !Number.isFinite(n) || n < 0)) return "Valores de amostragem não podem ser negativos.";
        if (amostra.pct_ambientes < 0 || amostra.pct_ambientes > 100) return "Percentual de ambientes entre 0 e 100.";
        return null;
      case 6:
        for (const s of setores) {
          if (!s.scheduled_on) continue;
          if ((periodo.starts_on && s.scheduled_on < periodo.starts_on) || (periodo.ends_on && s.scheduled_on > periodo.ends_on)) {
            return `A data de ${s.name} está fora do período do ciclo.`;
          }
        }
        return null;
      case 7:
        if (ativacao === "in_progress" && !membros.some((m) => m.role === "evaluator" || m.role === "coordinator")) return "Para abrir a coleta, inclua um avaliador ou um coordenador na equipe.";
        if (ativacao === "in_progress" && pendencias.total > 0 && !cienteDasPendencias) return "Confira as pendências de abertura e marque que está ciente para abrir a coleta.";
        return null;
      default: return null;
    }
  };

  const avancar = () => {
    const e = erroDoPasso(passo);
    if (e) { toast.error(e); return; }
    setPasso((p) => Math.min(p + 1, PASSOS.length - 1));
  };

  const adicionarMembro = () => {
    if (!novoMembro.user_id) { toast.error("Escolha a pessoa"); return; }
    if (PAPEL_COM_SETOR.includes(novoMembro.role) && !novoMembro.sector_code) { toast.error("Escolha o setor deste papel"); return; }
    const m: Membro = { ...novoMembro, sector_code: PAPEL_COM_SETOR.includes(novoMembro.role) ? novoMembro.sector_code : null };
    if (membros.some((x) => x.user_id === m.user_id && x.role === m.role && x.sector_code === m.sector_code)) { toast.info("Já incluído"); return; }
    setMembros((a) => [...a, m]);
  };

  const concluir = async () => {
    for (let p = 0; p < PASSOS.length; p++) {
      const e = erroDoPasso(p);
      if (e) { setPasso(p); toast.error(e); return; }
    }
    if (!hospitalId) return;
    setSalvando(true);
    const payload: NewCyclePayload = {
      hospital_id: hospitalId, template_id: templateId, code: ident.code.trim(), name: ident.name.trim(),
      objective: ident.objective.trim() || undefined, description: ident.description.trim() || undefined,
      starts_on: periodo.starts_on || null, ends_on: periodo.ends_on || null, shifts: turnos,
      sampling: { min_leitos: amostra.min_leitos, min_observacoes: amostra.min_observacoes, pct_ambientes: amostra.pct_ambientes,
                  observacao: amostra.observacao || undefined },
      schedule: setores.filter((s) => s.scheduled_on).map((s) => ({ sector_code: s.code, date: s.scheduled_on })),
      previous_cycle_id: ident.previous_cycle_id || null,
      sectors: setores.map((s) => ({
        code: s.code, name: s.name, macrogroup: s.macrogroup, environmental_class: s.environmental_class, tags: s.tags,
        sector_id: s.sector_id, scheduled_on: s.scheduled_on || null, is_pilot: s.is_pilot, environments: s.environments,
      })),
      members: membros.map((m) => ({ user_id: m.user_id, role: m.role, sector_code: m.sector_code })),
    };
    let cicloId: string | null = null;
    try {
      cicloId = await createCycle(payload);
      if (ativacao !== "draft") await setCycleStatus(cicloId, "planned");
      if (ativacao === "in_progress") {
        const r = await setCycleStatus(cicloId, "in_progress");
        toast.success(`Ciclo aberto para coleta: ${r.items?.total_items ?? 0} itens gerados`);
      } else {
        toast.success(ativacao === "planned" ? "Ciclo planejado" : "Ciclo salvo como rascunho");
      }
      await qc.invalidateQueries({ queryKey: ["diag"] });
      navigate(`${BASE_ROUTE}/ciclos/${cicloId}`);
    } catch (e) {
      toast.error(cicloId ? "Ciclo criado, mas a mudança de status falhou" : "Não foi possível criar o ciclo", { description: msg(e) });
      if (cicloId) { await qc.invalidateQueries({ queryKey: ["diag"] }); navigate(`${BASE_ROUTE}/ciclos/${cicloId}`); }
    } finally {
      setSalvando(false);
    }
  };

  if (!carregandoAcesso && !pode("diagnosis.cycles.create")) {
    return <ModuleShell titulo="Novo ciclo" semCiclo><p className="text-sm text-muted-foreground">Somente quem tem a permissão de criar ciclos acessa o assistente.</p></ModuleShell>;
  }

  const filtrados = (setoresModelo.data ?? []).filter((t) => {
    const b = busca.trim().toLowerCase();
    return !b || t.name.toLowerCase().includes(b) || t.code.toLowerCase().includes(b) || (t.macrogroup ?? "").toLowerCase().includes(b);
  });
  const totalEstimado = setores.reduce((s, x) => s + estimativa(x), 0);
  const modeloEscolhido = publicados.find((t) => t.id === templateId);

  return (
    <ModuleShell titulo="Novo ciclo" descricao={`Passo ${passo + 1} de ${PASSOS.length}: ${PASSOS[passo]}`} semCiclo largura="max-w-4xl">
      <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Etapas">
        {PASSOS.map((p, i) => (
          <li key={p}>
            <button type="button" onClick={() => { if (i < passo) setPasso(i); }}
              className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs",
                i === passo ? "border-primary bg-primary text-primary-foreground" : i < passo ? "border-primary/40 text-primary" : "text-muted-foreground")}>
              {i < passo ? <Check className="h-3 w-3" /> : <span className="font-mono">{i + 1}</span>}{p}
            </button>
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{PASSOS[passo]}</CardTitle>
          {passo === 1 && <CardDescription>Só versões publicadas. Ao ativar, os requisitos ficam congelados no ciclo: mudar o modelo depois não altera este ciclo.</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">
          {passo === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="codigo">Código</Label>
                <Input id="codigo" value={ident.code} placeholder="DS-2026-01" onChange={(e) => setIdent({ ...ident, code: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="nome">Nome</Label>
                <Input id="nome" value={ident.name} placeholder="Diagnóstico situacional 2026" onChange={(e) => setIdent({ ...ident, name: e.target.value })} /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="objetivo">Objetivo</Label>
                <Textarea id="objetivo" rows={2} value={ident.objective} onChange={(e) => setIdent({ ...ident, objective: e.target.value })} /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="descricao">Descrição / escopo</Label>
                <Textarea id="descricao" rows={2} value={ident.description} onChange={(e) => setIdent({ ...ident, description: e.target.value })} /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label>Ciclo anterior (para comparar a evolução)</Label>
                <Select value={ident.previous_cycle_id || "nenhum"} onValueChange={(v) => setIdent({ ...ident, previous_cycle_id: v === "nenhum" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Nenhum</SelectItem>
                    {(ciclos.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.code} · {c.name}</SelectItem>)}
                  </SelectContent>
                </Select></div>
            </div>
          )}

          {passo === 1 && (
            publicados.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum modelo publicado. Importe ou publique um modelo em “Modelos e checklists”.</p>
            ) : (
              <RadioGroup value={templateId} onValueChange={(v) => { setTemplateId(v); setSetores([]); }} className="gap-2">
                {publicados.map((t) => (
                  <Label key={t.id} htmlFor={`m-${t.id}`} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3", templateId === t.id && "border-primary bg-primary/5")}>
                    <RadioGroupItem id={`m-${t.id}`} value={t.id} className="mt-0.5" />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block font-medium">{t.name}</span>
                      <span className="block text-xs text-muted-foreground">{t.code} · versão {t.version} · {t.hospital_id ? "modelo do hospital" : "modelo global"}</span>
                      {templateId === t.id && conteudo.data && (
                        <span className="block text-xs text-muted-foreground">
                          {conteudo.data.domains.length} domínios · {conteudo.data.requirements.filter((r) => r.is_active).length} requisitos ativos · {setoresModelo.data?.length ?? 0} setores sugeridos
                        </span>
                      )}
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )
          )}

          {passo === 2 && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-8" placeholder="Buscar setor do modelo" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
                <Button type="button" variant="outline" className="gap-1.5" onClick={selecionarPiloto}>
                  <Sparkles className="h-4 w-4" /> Piloto: UTI, Emergência e Higiene
                </Button>
              </div>
              <div className="grid max-h-64 gap-1 overflow-y-auto rounded-xl border p-2 sm:grid-cols-2">
                {setoresModelo.isLoading && <p className="p-2 text-sm text-muted-foreground">Carregando setores do modelo…</p>}
                {filtrados.map((t) => (
                  <label key={t.code} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                    <Checkbox checked={escolhido(t.code)} onCheckedChange={() => alternarSetor(t)} />
                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{t.code}</span>
                  </label>
                ))}
              </div>
              <p className="text-sm font-medium">{setores.length} setor(es) no ciclo</p>
              <div className="space-y-2">
                {setores.map((s) => (
                  <div key={s.code} className="space-y-2 rounded-xl border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{s.name}</span>
                      <Badge variant="outline" className="font-mono">{s.code}</Badge>
                      {s.macrogroup && <Badge variant="secondary">{s.macrogroup}</Badge>}
                      <label className="ml-auto flex items-center gap-1.5 text-xs">
                        <Checkbox checked={s.is_pilot} onCheckedChange={(v) => mudarSetor(s.code, { is_pilot: v === true })} /> Piloto
                      </label>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remover ${s.name}`}
                        onClick={() => setSetores((a) => a.filter((x) => x.code !== s.code))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1"><Label className="text-xs">Vínculo com o cadastro de setores (opcional)</Label>
                        <Select value={s.sector_id ?? "nenhum"} onValueChange={(v) => mudarSetor(s.code, { sector_id: v === "nenhum" ? null : v })}>
                          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="nenhum">Sem vínculo</SelectItem>
                            {(setoresHospital.data ?? []).map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}
                          </SelectContent>
                        </Select></div>
                      <div className="text-xs text-muted-foreground sm:self-end">Itens estimados: <strong className="text-foreground">{estimativa(s)}</strong></div>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium">Ambientes ({s.environments.length})</p>
                      {s.environments.map((e, i) => (
                        <div key={i} className="flex gap-2">
                          <Input className="h-8" placeholder="Ex.: Leito 01" value={e.name}
                            onChange={(ev) => mudarSetor(s.code, { environments: s.environments.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)) })} />
                          <Select value={e.environment_type}
                            onValueChange={(v) => mudarSetor(s.code, { environments: s.environments.map((x, j) => (j === i ? { ...x, environment_type: v } : x)) })}>
                            <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>{Object.entries(ENVIRONMENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                          </Select>
                          <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Remover ambiente"
                            onClick={() => mudarSetor(s.code, { environments: s.environments.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      ))}
                      <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs"
                        onClick={() => mudarSetor(s.code, { environments: [...s.environments, { name: "", environment_type: "leito" }] })}>
                        <Plus className="h-3.5 w-3.5" /> Ambiente
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {passo === 3 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Turnos observados</Label>
                <div className="flex flex-wrap gap-3">
                  {Object.entries(SHIFTS).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-1.5 text-sm">
                      <Checkbox checked={turnos.includes(k)} onCheckedChange={(c) => setTurnos((a) => (c === true ? [...a, k] : a.filter((x) => x !== k)))} />{v}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Requisitos ligados a turnos só entram se o turno for observado.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="ini">Início</Label>
                  <Input id="ini" type="date" value={periodo.starts_on} onChange={(e) => setPeriodo({ ...periodo, starts_on: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="fim">Fim</Label>
                  <Input id="fim" type="date" value={periodo.ends_on} onChange={(e) => setPeriodo({ ...periodo, ends_on: e.target.value })} /></div>
              </div>
            </div>
          )}

          {passo === 4 && (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <Select value={novoMembro.user_id || undefined} onValueChange={(v) => setNovoMembro({ ...novoMembro, user_id: v })}>
                  <SelectTrigger aria-label="Pessoa"><SelectValue placeholder={pessoas.isLoading ? "Carregando…" : "Pessoa"} /></SelectTrigger>
                  <SelectContent>{(pessoas.data ?? []).map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}{p.email ? ` · ${p.email}` : ""}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={novoMembro.role} onValueChange={(v) => setNovoMembro({ ...novoMembro, role: v as CycleRole })}>
                  <SelectTrigger aria-label="Papel"><SelectValue /></SelectTrigger>
                  <SelectContent>{CYCLE_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={novoMembro.sector_code ?? "todos"} disabled={!PAPEL_COM_SETOR.includes(novoMembro.role)}
                  onValueChange={(v) => setNovoMembro({ ...novoMembro, sector_code: v === "todos" ? null : v })}>
                  <SelectTrigger aria-label="Setor"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">{PAPEL_COM_SETOR.includes(novoMembro.role) ? "Escolha o setor" : "Ciclo inteiro"}</SelectItem>
                    {setores.map((s) => <SelectItem key={s.code} value={s.code}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button type="button" onClick={adicionarMembro} className="gap-1"><Plus className="h-4 w-4" />Incluir</Button>
              </div>
              <p className="text-xs text-muted-foreground">Avaliador e gestor ficam restritos ao setor atribuído. Coordenador, revisor e leitor atuam no ciclo inteiro. O administrador do hospital já tem acesso total.</p>
              {membros.length === 0 ? <p className="text-sm text-muted-foreground">Ninguém incluído ainda.</p> : (
                <ul className="divide-y rounded-xl border">
                  {membros.map((m, i) => (
                    <li key={i} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">{pessoas.nome(m.user_id)}</span>
                      <Badge variant="secondary">{ROLE_LABEL[m.role]}</Badge>
                      {m.sector_code && <Badge variant="outline">{setores.find((s) => s.code === m.sector_code)?.name ?? m.sector_code}</Badge>}
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Remover" onClick={() => setMembros((a) => a.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {passo === 5 && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5"><Label htmlFor="leitos">Mínimo de leitos observados por setor</Label>
                <Input id="leitos" type="number" min={0} value={amostra.min_leitos} onChange={(e) => setAmostra({ ...amostra, min_leitos: Number(e.target.value) })} /></div>
              <div className="space-y-1.5"><Label htmlFor="obs">Mínimo de observações por processo</Label>
                <Input id="obs" type="number" min={0} value={amostra.min_observacoes} onChange={(e) => setAmostra({ ...amostra, min_observacoes: Number(e.target.value) })} /></div>
              <div className="space-y-1.5"><Label htmlFor="pct">% de ambientes avaliados</Label>
                <Input id="pct" type="number" min={0} max={100} value={amostra.pct_ambientes} onChange={(e) => setAmostra({ ...amostra, pct_ambientes: Number(e.target.value) })} /></div>
              <div className="space-y-1.5 sm:col-span-3"><Label htmlFor="obsam">Observações sobre a amostra</Label>
                <Textarea id="obsam" rows={2} value={amostra.observacao} onChange={(e) => setAmostra({ ...amostra, observacao: e.target.value })} /></div>
            </div>
          )}

          {passo === 6 && (
            <div className="space-y-2">
              {setores.map((s) => (
                <div key={s.code} className="flex flex-col gap-1 rounded-xl border p-2 sm:flex-row sm:items-center">
                  <span className="flex-1 text-sm">{s.name}{s.is_pilot && <Badge className="ml-2" variant="secondary">piloto</Badge>}</span>
                  <Input type="date" className="h-8 sm:w-44" aria-label={`Data de ${s.name}`} value={s.scheduled_on}
                    min={periodo.starts_on || undefined} max={periodo.ends_on || undefined}
                    onChange={(e) => mudarSetor(s.code, { scheduled_on: e.target.value })} />
                </div>
              ))}
              <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed p-2">
                <div className="space-y-1">
                  <Label htmlFor="data-todos" className="text-xs">Mesma data para os setores sem data</Label>
                  <Input id="data-todos" type="date" className="h-8 w-44" value={dataParaTodos} min={periodo.starts_on || undefined} max={periodo.ends_on || undefined}
                    onChange={(e) => setDataParaTodos(e.target.value)} />
                </div>
                <Button type="button" size="sm" variant="outline" disabled={!dataParaTodos}
                  onClick={() => setSetores((a) => a.map((s) => (s.scheduled_on ? s : { ...s, scheduled_on: dataParaTodos })))}>Aplicar</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Dê data a todos os setores: setor com data vencida e ainda não validado aparece como <strong>atrasado</strong> no ciclo.
                {setores.some((s) => !s.scheduled_on) && ` Sem data: ${setores.filter((s) => !s.scheduled_on).length} setor(es).`}
              </p>
            </div>
          )}

          {passo === 7 && (
            <div className="space-y-4">
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Ciclo</dt><dd className="font-medium">{ident.code} · {ident.name}</dd></div>
                <div><dt className="text-muted-foreground">Modelo</dt><dd className="font-medium">{modeloEscolhido ? `${modeloEscolhido.name} v${modeloEscolhido.version}` : "—"}</dd></div>
                <div><dt className="text-muted-foreground">Período</dt><dd>{periodo.starts_on || "—"} a {periodo.ends_on || "—"}</dd></div>
                <div><dt className="text-muted-foreground">Turnos</dt><dd>{turnos.map((t) => SHIFTS[t]).join(", ") || "Todos"}</dd></div>
                <div><dt className="text-muted-foreground">Equipe</dt><dd>{membros.length} pessoa(s)/papel(is)</dd></div>
                <div><dt className="text-muted-foreground">Itens estimados</dt><dd className="font-medium">{totalEstimado}</dd></div>
              </dl>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Setor</th><th className="p-2">Ambientes</th><th className="p-2 text-right">Itens</th></tr></thead>
                  <tbody>{setores.map((s) => (
                    <tr key={s.code} className="border-t"><td className="p-2">{s.name}</td><td className="p-2">{s.environments.length}</td><td className="p-2 text-right font-mono">{estimativa(s)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              {pendencias.total > 0 && (
                <div role="alert" className="space-y-2 rounded-xl border border-amber-500/60 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                  <p className="font-semibold">Pendências antes de abrir a coleta</p>
                  <ul className="list-disc space-y-1 pl-5 text-xs">
                    {pendencias.semItens.length > 0 && <li><strong>Sem itens de coleta ({pendencias.semItens.length}):</strong> {pendencias.semItens.join(", ")}. A coleta desses setores nasceria vazia: revise o setor e os ambientes.</li>}
                    {pendencias.semGestor.length > 0 && <li><strong>Sem gestor ({pendencias.semGestor.length}):</strong> {pendencias.semGestor.join(", ")}. Sem gestor, ninguém valida o setor.</li>}
                    {pendencias.semRevisor && <li><strong>Sem revisor técnico nem coordenador na equipe:</strong> ninguém aprova ou devolve os itens enviados.</li>}
                    {pendencias.semSalas.length > 0 && <li><strong>Sem salas ({pendencias.semSalas.length}):</strong> {pendencias.semSalas.join(", ")}. As salas podem ser cadastradas durante a vistoria.</li>}
                    {pendencias.semData.length > 0 && <li><strong>Sem data agendada ({pendencias.semData.length}):</strong> {pendencias.semData.join(", ")}.</li>}
                  </ul>
                  {ativacao === "in_progress" && (
                    <label className="flex items-center gap-2 text-xs font-medium">
                      <Checkbox checked={cienteDasPendencias} onCheckedChange={(v) => setCiente(v === true)} />
                      Estou ciente das pendências e quero abrir a coleta assim mesmo
                    </label>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label>Ao concluir</Label>
                <RadioGroup value={ativacao} onValueChange={(v) => setAtivacao(v as Ativacao)} className="gap-2">
                  {([["draft", "Salvar como rascunho", "Continua editável; nada é gerado."],
                     ["planned", "Planejar", "Fecha o escopo; a coleta é aberta depois."],
                     ["in_progress", "Abrir a coleta agora", "Congela os requisitos e gera os itens de cada setor/ambiente."]] as const).map(([v, t, d]) => (
                    <Label key={v} htmlFor={`a-${v}`} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2">
                      <RadioGroupItem id={`a-${v}`} value={v} className="mt-0.5" />
                      <span><span className="block text-sm font-medium">{t}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
                    </Label>
                  ))}
                </RadioGroup>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between gap-2">
        <Button type="button" variant="outline" disabled={passo === 0 || salvando} onClick={() => setPasso((p) => p - 1)} className="gap-1">
          <ChevronLeft className="h-4 w-4" /> Voltar
        </Button>
        {passo < PASSOS.length - 1 ? (
          <Button type="button" onClick={avancar} className="gap-1">Avançar <ChevronRight className="h-4 w-4" /></Button>
        ) : (
          <Button type="button" onClick={concluir} disabled={salvando} className="gap-1.5">
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Concluir
          </Button>
        )}
      </div>
    </ModuleShell>
  );
}
