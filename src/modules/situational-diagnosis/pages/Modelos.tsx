import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CopyPlus, FileJson, FolderOpen, Globe2, Hospital, Loader2, Lock, Send, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { useAccess, useDiagContext } from "../hooks/useDiagnosis";
import { copyTemplate, getTemplateContent, importTemplate, listTemplateSectors, listTemplates, setTemplateStatus, type ImportReport } from "../api";
import { isSuperAdmin } from "../api-ciclos";
import { CRITICALITY_LABEL, type Criticality } from "../constants";
import { RelatorioImportacao } from "../components/ciclos/RelatorioImportacao";
import type { Template } from "../types";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const STATUS: Record<string, string> = { draft: "Rascunho", published: "Publicado", retired: "Retirado" };
const COR_CRIT: Record<string, string> = { critica: "bg-rose-600 text-white", alta: "bg-orange-500 text-white", media: "bg-amber-300 text-amber-950", baixa: "bg-slate-300 text-slate-900" };

export default function Modelos() {
  const qc = useQueryClient();
  const { hospitalId, userId } = useDiagContext();
  const { pode } = useAccess();
  const superAdmin = useQuery({ queryKey: ["diag", "super", userId], queryFn: () => isSuperAdmin(userId!), enabled: !!userId });
  const templates = useQuery({ queryKey: ["diag", "templates"], queryFn: listTemplates });
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [destino, setDestino] = useState<"hospital" | "global">("hospital");
  const [relatorio, setRelatorio] = useState<ImportReport | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<{ t: Template; status: "published" | "retired" } | null>(null);
  const [busca, setBusca] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);

  const lista = templates.data ?? [];
  const atual = lista.find((t) => t.id === selecionado) ?? lista[0] ?? null;
  const conteudo = useQuery({ queryKey: ["diag", "template-content", atual?.id], queryFn: () => getTemplateContent(atual!.id), enabled: !!atual });
  const setores = useQuery({ queryKey: ["diag", "template-sectors", atual?.id], queryFn: () => listTemplateSectors(atual!.id), enabled: !!atual });

  const ehSuper = superAdmin.data === true;
  const podeHospital = pode("diagnosis.templates.manage");
  const podeImportar = ehSuper || podeHospital;
  const podeGerenciar = (t: Template) => (t.hospital_id === null ? ehSuper : podeHospital);
  const alvo = () => (destino === "global" && ehSuper ? null : hospitalId);

  const porDominio = useMemo(() => {
    const d = conteudo.data;
    if (!d) return [];
    const b = busca.trim().toLowerCase();
    return d.domains.map((dom) => ({
      ...dom,
      reqs: d.requirements.filter((r) => r.domain_id === dom.id
        && (!b || r.question.toLowerCase().includes(b) || r.code.toLowerCase().includes(b) || (r.subdomain ?? "").toLowerCase().includes(b))),
    })).filter((x) => x.reqs.length > 0);
  }, [conteudo.data, busca]);

  const importar = async (payload: unknown) => {
    if (!podeImportar) return;
    setOcupado(true);
    try {
      const r = await importTemplate(payload, alvo(), true);
      setRelatorio(r);
      if (r.ok) {
        await qc.invalidateQueries({ queryKey: ["diag"] });
        if (r.template_id) setSelecionado(r.template_id);
      }
    } catch (e) {
      const m = msg(e);
      toast.error("Importação não concluída", {
        description: /nova versão/i.test(m)
          ? `${m}. A versão publicada é imutável: aumente "version" no arquivo para criar outra.`
          : /globais/i.test(m) ? "Só o administrador do sistema importa modelos globais; importe para este hospital." : m,
      });
    } finally {
      setOcupado(false);
    }
  };

  const lerArquivo = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast.error("Arquivo acima de 5 MB"); return; }
    try { await importar(JSON.parse(await f.text())); }
    catch { toast.error("Arquivo JSON inválido"); }
    finally { if (arquivo.current) arquivo.current.value = ""; }
  };

  const carregarHgni = async () => {
    const mod = await import("../data/modelo-hgni.json");
    await importar(mod.default);
  };

  const copiar = async (t: Template, para: string | null) => {
    try {
      const id = await copyTemplate(t.id, para);
      toast.success("Rascunho criado: revise e publique quando estiver pronto");
      await qc.invalidateQueries({ queryKey: ["diag"] });
      setSelecionado(id);
    } catch (e) { toast.error("Não foi possível copiar", { description: msg(e) }); }
  };

  const mudarStatus = async () => {
    if (!confirmar) return;
    try {
      await setTemplateStatus(confirmar.t.id, confirmar.status);
      toast.success(confirmar.status === "published" ? "Modelo publicado" : "Modelo retirado");
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) { toast.error("Não foi possível mudar o status", { description: msg(e) }); }
    setConfirmar(null);
  };

  return (
    <ModuleShell titulo="Modelos e checklists" semCiclo
      descricao="Versões publicadas são imutáveis. Cada ciclo congela os requisitos da versão usada; mudanças pedem nova versão."
      acoes={podeImportar && (
        <div className="flex flex-wrap gap-2">
          {ehSuper && (
            <Select value={destino} onValueChange={(v) => setDestino(v as "hospital" | "global")}>
              <SelectTrigger className="h-9 w-44" aria-label="Destino da importação"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="hospital">Para este hospital</SelectItem>
                <SelectItem value="global">Global (todos)</SelectItem>
              </SelectContent>
            </Select>
          )}
          <input ref={arquivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void lerArquivo(e.target.files?.[0])} />
          <Button size="sm" variant="outline" className="gap-1.5" disabled={ocupado} onClick={() => arquivo.current?.click()}>
            <Upload className="h-4 w-4" />Importar JSON
          </Button>
          <Button size="sm" className="gap-1.5" disabled={ocupado} onClick={() => void carregarHgni()}>
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileJson className="h-4 w-4" />}Modelo HGNI
          </Button>
        </div>
      )}>
      {templates.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p> : lista.length === 0 ? (
        <EstadoVazio icone={FolderOpen} titulo="Nenhum modelo disponível"
          texto={podeImportar ? "Importe o modelo HGNI (20 domínios, 50 setores, 145 requisitos) ou um arquivo JSON no formato iras-control/diagnosis-template@1." : "O administrador do hospital ainda não disponibilizou um modelo."} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="space-y-2">
            {lista.map((t) => (
              <button key={t.id} type="button" onClick={() => setSelecionado(t.id)}
                className={cn("w-full rounded-xl border p-3 text-left transition-colors hover:border-primary/50", atual?.id === t.id && "border-primary bg-primary/5")}>
                <div className="flex items-center gap-2">
                  {t.hospital_id ? <Hospital className="h-4 w-4 text-muted-foreground" /> : <Globe2 className="h-4 w-4 text-muted-foreground" />}
                  <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                  {t.status === "published" && <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="imutável" />}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <Badge variant="outline" className="font-mono">{t.code} v{t.version}</Badge>
                  <Badge variant={t.status === "published" ? "default" : "secondary"}>{STATUS[t.status]}</Badge>
                  <span className="text-muted-foreground">{t.hospital_id ? "deste hospital" : "global"}</span>
                </div>
              </button>
            ))}
          </div>

          {atual && (
            <Card>
              <CardHeader className="space-y-2 pb-3">
                <CardTitle className="text-base">{atual.name} · v{atual.version}</CardTitle>
                {atual.description && <p className="text-sm text-muted-foreground">{atual.description}</p>}
                {atual.source && <p className="text-xs text-muted-foreground">Fonte: {atual.source}</p>}
                <p className="text-xs text-muted-foreground">
                  {conteudo.data ? `${conteudo.data.domains.length} domínios · ${conteudo.data.requirements.length} requisitos · ` : ""}
                  {setores.data ? `${setores.data.length} setores sugeridos · ${conteudo.data?.groups.length ?? 0} grupos de aplicabilidade` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {podeGerenciar(atual) && atual.status !== "draft" && (
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void copiar(atual, atual.hospital_id)}><CopyPlus className="h-4 w-4" />Nova versão</Button>
                  )}
                  {atual.hospital_id === null && podeHospital && hospitalId && (
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void copiar(atual, hospitalId)}><Hospital className="h-4 w-4" />Cópia para este hospital</Button>
                  )}
                  {podeGerenciar(atual) && atual.status === "draft" && (
                    <Button size="sm" className="gap-1.5" onClick={() => setConfirmar({ t: atual, status: "published" })}><Send className="h-4 w-4" />Publicar</Button>
                  )}
                  {podeGerenciar(atual) && atual.status === "published" && (
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setConfirmar({ t: atual, status: "retired" })}><Archive className="h-4 w-4" />Retirar</Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Buscar requisito, código ou subdomínio" value={busca} onChange={(e) => setBusca(e.target.value)} />
                {conteudo.isLoading ? <p className="text-sm text-muted-foreground">Carregando requisitos…</p> : (
                  <Accordion type="multiple" className="w-full">
                    {porDominio.map((d) => (
                      <AccordionItem key={d.id} value={d.id}>
                        <AccordionTrigger className="text-left text-sm">
                          <span><span className="font-mono text-xs text-muted-foreground">{d.code}</span> {d.name} <span className="text-xs text-muted-foreground">({d.reqs.length})</span></span>
                        </AccordionTrigger>
                        <AccordionContent>
                          <ul className="space-y-2">
                            {d.reqs.map((r) => (
                              <li key={r.id} className={cn("rounded-lg border p-2 text-sm", !r.is_active && "opacity-50")}>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
                                  <Badge className={cn("border-0", COR_CRIT[r.criticality])}>{CRITICALITY_LABEL[r.criticality as Criticality] ?? r.criticality} · peso {r.weight}</Badge>
                                  {r.evidence_required && <Badge variant="outline">evidência obrigatória</Badge>}
                                  {r.applicability_code && <Badge variant="secondary" className="font-mono">{r.applicability_code}</Badge>}
                                  {!r.is_active && <Badge variant="outline">inativo</Badge>}
                                </div>
                                <p className="mt-1">{r.question}</p>
                                {r.how_to_verify && <p className="text-xs text-muted-foreground">Como verificar: {r.how_to_verify}</p>}
                                {r.reference && <p className="text-xs text-muted-foreground">Referência: {r.reference}</p>}
                              </li>
                            ))}
                          </ul>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={!!relatorio} onOpenChange={(o) => { if (!o) setRelatorio(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Relatório da importação</DialogTitle></DialogHeader>
          {relatorio && <RelatorioImportacao r={relatorio} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmar} onOpenChange={(o) => { if (!o) setConfirmar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmar?.status === "published" ? "Publicar modelo?" : "Retirar modelo?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar?.status === "published"
                ? "Depois de publicada, a versão não pode mais ser editada: correções viram uma nova versão. Ciclos novos poderão usá-la."
                : "Ciclos novos deixam de usar esta versão. Ciclos que já a usam continuam com os requisitos congelados."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void mudarStatus()}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModuleShell>
  );
}
