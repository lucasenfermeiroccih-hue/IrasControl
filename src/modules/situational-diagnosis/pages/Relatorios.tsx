import { useEffect, useState } from "react";
import { FileDown, FileSpreadsheet, FileText, Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { getMetrics, listActions, listCycleRequirements, listEnvironments, listEvidences, listMembers, listResponses, listRisks, listValidations } from "../api";
import { listPhotos } from "../api-estrutura";
import { carregarFotos, escolherFotosNC, escolherFotosSetor } from "../lib/fotosRelatorio";
import { historicoDeCiclos } from "../api-gestao";
import { EstadoVazio, ModuleShell } from "../components/ModuleShell";
import {
  useAccess, useCurrentCycle, useCycleSectors, useDiagContext, useInstallation, usePeople,
} from "../hooks/useDiagnosis";
import {
  contextoPadrao, documentoParaAbas, montarRelatorio, RECORTES, TIPOS_RELATORIO,
  type DadosEntrega, type Documento, type Indicador, type FonteRelatorio, type TipoRelatorio,
} from "../lib/relatorios";
import { baixar, criarXlsx } from "../lib/xlsx";
import { hojeLocal } from "../lib/andamento";

const ENTREGA_VAZIA: DadosEntrega = { destinatario: "", responsavel: "", cargo: "", contexto: "" };
/** Os dados da entrega ficam só neste navegador, por ciclo (conveniência; não vão para o banco). */
const chaveEntrega = (cycleId: string) => `diag-entrega-${cycleId}`;
function lerEntrega(cycleId: string | null): DadosEntrega {
  if (!cycleId) return ENTREGA_VAZIA;
  try {
    const v = JSON.parse(localStorage.getItem(chaveEntrega(cycleId)) ?? "null");
    return v && typeof v === "object" ? { ...ENTREGA_VAZIA, ...v } : ENTREGA_VAZIA;
  } catch {
    return ENTREGA_VAZIA;
  }
}

function Cartoes({ itens }: { itens: Indicador[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {itens.map((i) => (
        <div key={i.rotulo} className={cn("rounded-lg border bg-primary/5 p-2", i.alerta && "border-rose-500")}>
          <p className={cn("text-lg font-bold leading-tight text-primary", i.alerta && "text-rose-600")}>{i.valor}</p>
          <p className="text-xs font-medium">{i.rotulo}</p>
          {i.detalhe && <p className="text-[11px] text-muted-foreground">{i.detalhe}</p>}
        </div>
      ))}
    </div>
  );
}

const celula = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString("pt-BR") : String(v));

export default function Relatorios() {
  const { hospitalName, userId } = useDiagContext();
  const { cycle, cycleId } = useCurrentCycle();
  const { pode } = useAccess(cycleId);
  const setores = useCycleSectors(cycleId);
  const pessoas = usePeople();
  const { limites } = useInstallation();
  const [tipo, setTipo] = useState<TipoRelatorio>("executivo");
  const [setorId, setSetorId] = useState<string>("");
  const [gerando, setGerando] = useState<"pdf" | "xlsx" | "previa" | null>(null);
  const [doc, setDoc] = useState<Documento | null>(null);
  const [entrega, setEntrega] = useState<DadosEntrega>(ENTREGA_VAZIA);
  const [fotosP0, setFotosP0] = useState(true);
  const [preenchendo, setPreenchendo] = useState(false);
  useEffect(() => { setEntrega(lerEntrega(cycleId)); }, [cycleId]);
  const mudarEntrega = (campo: keyof DadosEntrega, valor: string) => {
    setEntrega((e) => {
      const n = { ...e, [campo]: valor };
      try { if (cycleId) localStorage.setItem(chaveEntrega(cycleId), JSON.stringify(n)); } catch { /* sem armazenamento local */ }
      return n;
    });
    setDoc(null);
  };
  const info = TIPOS_RELATORIO.find((t) => t.id === tipo)!;

  const montar = async (comFotos = false): Promise<Documento | null> => {
    if (!cycle || !cycleId) return null;
    if (info.precisaSetor && !setorId) { toast.error("Escolha o setor do relatório"); return null; }
    const [metrics, risks, actions, reqs, validacoes] = await Promise.all([
      getMetrics(cycleId), listRisks(cycleId), listActions(cycleId), listCycleRequirements(cycleId), listValidations(cycleId),
    ]);
    const reqPorId = new Map(reqs.map((q) => [q.id, q]));
    const fonte: FonteRelatorio = {
      cycle: { code: cycle.code, name: cycle.name, status: cycle.status, starts_on: cycle.starts_on, ends_on: cycle.ends_on },
      metrics, risks, actions, sectors: setores.data ?? [], validacoes,
      referencias: reqs.map((q) => ({ code: q.code, reference: q.reference })),
      hoje: hojeLocal(), hospital: hospitalName, usuario: pessoas.nome(userId),
      geradoEm: new Date(), nome: pessoas.nome, limites, setorId: setorId || null,
    };
    if (tipo === "executivo") {
      fonte.entrega = { ...entrega, responsavel: entrega.responsavel.trim() || pessoas.nome(userId),
        cargo: entrega.cargo.trim() || "Coordenação da CCIH", destinatario: entrega.destinatario.trim() || "Direção" };
      const membros = await listMembers(cycleId);
      fonte.equipe = [...new Set(membros.map((x) => pessoas.nome(x.user_id)).filter((n) => n && n !== "—"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    }
    if (["infraestrutura", "assistencia", "higiene"].includes(tipo)) {
      const respostas = await listResponses(cycleId);
      const reqDaResposta = new Map(respostas.map((r) => [r.id, r.cycle_requirement_id]));
      fonte.dominioDoRisco = Object.fromEntries(risks.filter((k) => k.response_id).map((k) => {
        const q = reqPorId.get(reqDaResposta.get(k.response_id!) ?? "");
        return [k.id, q?.domain_code ?? ""];
      }));
    }
    if ((tipo === "setorial" && setorId) || tipo === "tecnico" || tipo === "executivo") {
      const [respostas, ambientes] = await Promise.all([
        listResponses(cycleId, tipo === "setorial" ? setorId : null), listEnvironments(cycleId)]);
      const nomeSala = new Map(ambientes.map((a) => [a.id, a.name]));
      fonte.salas = ambientes.length;
      const nomeSetor = new Map((setores.data ?? []).map((s) => [s.id, s.name]));
      const itens = respostas.map((r) => {
        const q = reqPorId.get(r.cycle_requirement_id);
        return { id: r.id, code: q?.code ?? "?", question: q?.question ?? "", domain_name: q?.domain_name ?? "", status: r.status,
          finding: r.finding, priority: r.priority, reference: q?.reference ?? null,
          sala: r.cycle_environment_id ? nomeSala.get(r.cycle_environment_id) ?? "Sala" : null,
          setor: tipo === "setorial" ? null : nomeSetor.get(r.cycle_sector_id) ?? "" };
      }).sort((a, b) => (a.setor ?? "").localeCompare(b.setor ?? "", "pt-BR") || (a.sala ?? "").localeCompare(b.sala ?? "", "pt-BR")
        || a.code.localeCompare(b.code, "pt-BR", { numeric: true }));
      if (tipo === "setorial") {
        fonte.itensSetor = itens;
        if (comFotos) {
          const [fotos, evid] = await Promise.all([listPhotos(cycleId, { sectorId: setorId }), listEvidences(cycleId, setorId)]);
          const salas = ambientes.filter((a) => a.cycle_sector_id === setorId);
          fonte.fotosSetor = await carregarFotos(escolherFotosSetor(fotos, salas));
          fonte.fotosNC = await carregarFotos(escolherFotosNC(evid, itens));
        }
      } else {
        fonte.itensCiclo = itens.filter((i) => i.status === "NC" || i.status === "PC" || i.status === "NO");
        if (tipo === "executivo" && comFotos && fotosP0) {
          // até 6 fotos-evidência de itens P0 (NC antes de PC), com o setor na legenda
          const p0 = itens.filter((i) => i.priority === "P0").map((i) => ({ ...i, sala: [i.setor, i.sala].filter(Boolean).join(" · ") }));
          if (p0.length) fonte.fotosP0 = await carregarFotos(escolherFotosNC(await listEvidences(cycleId), p0).slice(0, 6));
        }
      }
    }
    if (tipo === "comparacao") fonte.historico = await historicoDeCiclos(cycleId, metrics);
    return montarRelatorio(tipo, fonte);
  };

  const executar = async (modo: "pdf" | "xlsx" | "previa") => {
    setGerando(modo);
    try {
      const d = await montar(modo === "pdf");
      if (!d) return;
      setDoc(d);
      if (modo === "pdf") {
        const { gerarPdfDocumento } = await import("../lib/relatoriosPdf");
        const pdf = await gerarPdfDocumento(d);
        const mb = pdf.output("blob").size / 1048576;
        pdf.save(`${d.arquivo}.pdf`);
        const nFotos = d.secoes.reduce((n, s) => n + (s.fotos?.length ?? 0), 0);
        toast.success("PDF baixado", { description: `${mb.toFixed(1).replace(".", ",")} MB${nFotos ? ` · ${nFotos} foto(s)` : ""}` });
      } else if (modo === "xlsx") {
        baixar(criarXlsx(documentoParaAbas(d)), `${d.arquivo}.xlsx`);
        toast.success("Planilha baixada");
      }
    } catch (e) {
      toast.error("Não foi possível gerar o relatório", { description: (e as Error).message });
    } finally {
      setGerando(null);
    }
  };

  const podeExportar = pode("diagnosis.reports.export");

  const preencherContexto = async () => {
    if (!cycle || !cycleId) return;
    setPreenchendo(true);
    try {
      const [metrics, reqs, ambientes] = await Promise.all([getMetrics(cycleId), listCycleRequirements(cycleId), listEnvironments(cycleId)]);
      mudarEntrega("contexto", contextoPadrao({
        hospital: hospitalName, metrics, salas: ambientes.length,
        cycle: { code: cycle.code, name: cycle.name, status: cycle.status, starts_on: cycle.starts_on, ends_on: cycle.ends_on },
        referencias: reqs.map((q) => ({ code: q.code, reference: q.reference })),
        entrega: { ...entrega, responsavel: entrega.responsavel.trim() || pessoas.nome(userId), cargo: entrega.cargo.trim() || "Coordenação da CCIH" },
      }));
    } catch (e) {
      toast.error("Não foi possível montar o texto padrão", { description: (e as Error).message });
    } finally {
      setPreenchendo(false);
    }
  };

  return (
    <ModuleShell titulo="Relatórios" descricao="Os números vêm da mesma função do painel (diagnosis_metrics). Nenhum relatório contém dados de pacientes.">
      {!cycleId ? <EstadoVazio titulo="Nenhum ciclo" texto="Crie um ciclo para gerar relatórios." /> : !pode("diagnosis.reports.view") ? (
        <EstadoVazio titulo="Sem permissão para relatórios" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
          <div className="space-y-2">
            {TIPOS_RELATORIO.map((t) => (
              <button key={t.id} type="button" onClick={() => { setTipo(t.id); setDoc(null); }}
                className={cn("w-full rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/40",
                  tipo === t.id && "border-primary ring-2 ring-primary/25")}>
                <p className="font-medium">{t.titulo}</p>
                <p className="text-xs text-muted-foreground">{t.descricao}</p>
              </button>
            ))}
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{info.titulo}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{info.descricao}</p>
                {(tipo === "infraestrutura" || tipo === "assistencia" || tipo === "higiene") && (
                  <p className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">
                    Recorte: domínios de {RECORTES[tipo].rotulo}. A regra compara o nome do domínio (sem acento) com palavras-chave fixas.
                  </p>
                )}
                {tipo === "executivo" && (
                  <div className="space-y-3 rounded-lg border p-3">
                    <p className="text-sm font-medium">Dados da entrega</p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor="ent-dest">Destinatário</Label>
                        <Input id="ent-dest" value={entrega.destinatario} maxLength={120} placeholder="Ex.: Diretoria Geral"
                          onChange={(e) => mudarEntrega("destinatario", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor="ent-resp">Responsável pela entrega</Label>
                        <Input id="ent-resp" value={entrega.responsavel} maxLength={120} placeholder={pessoas.nome(userId)}
                          onChange={(e) => mudarEntrega("responsavel", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor="ent-cargo">Cargo</Label>
                        <Input id="ent-cargo" value={entrega.cargo} maxLength={120} placeholder="Coordenação da CCIH"
                          onChange={(e) => mudarEntrega("cargo", e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-xs" htmlFor="ent-ctx">Contexto e objetivo</Label>
                        <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 text-xs" disabled={preenchendo} onClick={() => void preencherContexto()}>
                          {preenchendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}Preencher com o texto padrão
                        </Button>
                      </div>
                      <Textarea id="ent-ctx" rows={7} value={entrega.contexto} maxLength={4000}
                        placeholder="Deixe em branco para usar o texto padrão (período, escopo, objetivo e normas do ciclo). Separe parágrafos com uma linha em branco."
                        onChange={(e) => mudarEntrega("contexto", e.target.value)} />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Checkbox checked={fotosP0} onCheckedChange={(v) => { setFotosP0(v === true); setDoc(null); }} />
                      Incluir no PDF até 6 fotos de evidência dos itens P0 (só fotos liberadas na revisão de privacidade)
                    </label>
                    <p className="text-[11px] text-muted-foreground">Estes dados ficam só neste navegador. Não escreva nomes de pacientes nem dados clínicos.</p>
                  </div>
                )}
                {info.precisaSetor && (
                  <div className="space-y-1">
                    <Label className="text-xs">Setor</Label>
                    <Select value={setorId} onValueChange={(v) => { setSetorId(v); setDoc(null); }}>
                      <SelectTrigger className="h-9 sm:w-72"><SelectValue placeholder="Escolha o setor" /></SelectTrigger>
                      <SelectContent>{(setores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void executar("previa")} disabled={!!gerando}>
                    {gerando === "previa" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileText className="mr-1 h-4 w-4" />}Pré-visualizar
                  </Button>
                  <Button onClick={() => void executar("pdf")} disabled={!!gerando || !podeExportar} title={podeExportar ? undefined : "Sem permissão para exportar"}>
                    {gerando === "pdf" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileDown className="mr-1 h-4 w-4" />}PDF
                  </Button>
                  <Button variant="secondary" onClick={() => void executar("xlsx")} disabled={!!gerando || !podeExportar}>
                    {gerando === "xlsx" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-1 h-4 w-4" />}Excel
                  </Button>
                </div>
              </CardContent>
            </Card>
            {doc && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{doc.titulo}</CardTitle>
                  <p className="text-xs text-muted-foreground">{doc.subtitulo}</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {doc.capa && (
                    <section className="space-y-3 rounded-lg border bg-muted/30 p-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Capa</p>
                        <p className="text-base font-semibold">{doc.capa.titulo}</p>
                        <p className="text-xs text-muted-foreground">{doc.capa.subtitulo}</p>
                      </div>
                      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                        {doc.capa.linhas.map(([k, v]) => (
                          <div key={k} className="flex gap-1"><dt className="text-muted-foreground">{k}:</dt><dd className="font-medium">{v}</dd></div>
                        ))}
                      </dl>
                      <Cartoes itens={doc.capa.indicadores} />
                    </section>
                  )}
                  {doc.secoes.map((s) => (
                    <section key={s.titulo} className="space-y-1.5">
                      <h3 className="text-sm font-semibold">{s.titulo}</h3>
                      {s.indicadores && <Cartoes itens={s.indicadores} />}
                      {s.paragrafos?.map((p, i) => <p key={i} className="text-sm text-muted-foreground">{p}</p>)}
                      {s.assinaturas && (
                        <div className="grid gap-4 pt-4 sm:grid-cols-2">
                          {s.assinaturas.map((a, i) => (
                            <div key={i} className="border-t border-foreground/60 pt-1 text-xs">
                              <p className="font-medium">{a.nome || "\u00a0"}</p>
                              <p className="text-muted-foreground">{a.cargo} · Data: ___/___/______</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {s.fotos && (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {s.fotos.slice(0, 8).map((f, i) => (
                            <figure key={i} className="overflow-hidden rounded-lg border">
                              <img src={f.dataUrl} alt={f.legenda} className="aspect-[4/3] w-full object-cover" />
                              <figcaption className="truncate px-1.5 py-1 text-[10px] text-muted-foreground">{f.legenda}</figcaption>
                            </figure>
                          ))}
                        </div>
                      )}
                      {s.tabela && (
                        <div className="overflow-x-auto rounded-lg border">
                          <table className="w-full text-xs">
                            <thead className="bg-muted/50"><tr>{s.tabela.colunas.map((c) => <th key={c} className="px-2 py-1 text-left font-medium">{c}</th>)}</tr></thead>
                            <tbody>
                              {s.tabela.linhas.slice(0, 40).map((l, i) => (
                                <tr key={i} className="border-t">{l.map((v, j) => <td key={j} className="px-2 py-1 align-top">{celula(v)}</td>)}</tr>
                              ))}
                            </tbody>
                          </table>
                          {s.tabela.linhas.length > 40 && <p className="p-2 text-xs text-muted-foreground">… {s.tabela.linhas.length - 40} linha(s) a mais no PDF/Excel.</p>}
                        </div>
                      )}
                    </section>
                  ))}
                  <p className="border-t pt-2 text-[11px] text-muted-foreground">{doc.rodape}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </ModuleShell>
  );
}
