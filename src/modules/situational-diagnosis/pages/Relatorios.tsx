import { useState } from "react";
import { FileDown, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { getMetrics, listActions, listCycleRequirements, listResponses, listRisks, listValidations } from "../api";
import { historicoDeCiclos } from "../api-gestao";
import { EstadoVazio, ModuleShell } from "../components/ModuleShell";
import {
  useAccess, useCurrentCycle, useCycleSectors, useDiagContext, useInstallation, usePeople,
} from "../hooks/useDiagnosis";
import {
  documentoParaAbas, montarRelatorio, RECORTES, TIPOS_RELATORIO, type Documento, type FonteRelatorio, type TipoRelatorio,
} from "../lib/relatorios";
import { baixar, criarXlsx } from "../lib/xlsx";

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
  const info = TIPOS_RELATORIO.find((t) => t.id === tipo)!;

  const montar = async (): Promise<Documento | null> => {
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
      hoje: new Date().toISOString().slice(0, 10), hospital: hospitalName, usuario: pessoas.nome(userId),
      geradoEm: new Date(), nome: pessoas.nome, limites, setorId: setorId || null,
    };
    if (["infraestrutura", "assistencia", "higiene"].includes(tipo)) {
      const respostas = await listResponses(cycleId);
      const reqDaResposta = new Map(respostas.map((r) => [r.id, r.cycle_requirement_id]));
      fonte.dominioDoRisco = Object.fromEntries(risks.filter((k) => k.response_id).map((k) => {
        const q = reqPorId.get(reqDaResposta.get(k.response_id!) ?? "");
        return [k.id, q?.domain_code ?? ""];
      }));
    }
    if (tipo === "setorial" && setorId) {
      const respostas = await listResponses(cycleId, setorId);
      fonte.itensSetor = respostas.map((r) => {
        const q = reqPorId.get(r.cycle_requirement_id);
        return { code: q?.code ?? "?", question: q?.question ?? "", domain_name: q?.domain_name ?? "", status: r.status, finding: r.finding, priority: r.priority };
      }).sort((a, b) => a.code.localeCompare(b.code));
    }
    if (tipo === "comparacao") fonte.historico = await historicoDeCiclos(cycleId, metrics);
    return montarRelatorio(tipo, fonte);
  };

  const executar = async (modo: "pdf" | "xlsx" | "previa") => {
    setGerando(modo);
    try {
      const d = await montar();
      if (!d) return;
      setDoc(d);
      if (modo === "pdf") {
        const { gerarPdfDocumento } = await import("../lib/relatoriosPdf");
        (await gerarPdfDocumento(d)).save(`${d.arquivo}.pdf`);
        toast.success("PDF baixado");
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
                  {doc.secoes.map((s) => (
                    <section key={s.titulo} className="space-y-1.5">
                      <h3 className="text-sm font-semibold">{s.titulo}</h3>
                      {s.paragrafos?.map((p, i) => <p key={i} className="text-sm text-muted-foreground">{p}</p>)}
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
