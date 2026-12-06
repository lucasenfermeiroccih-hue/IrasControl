import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ImageOff, ImagePlus, Info, Loader2, RefreshCw, Save, ShieldAlert, ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { signedUrl } from "../../api";
import { listPhotos, updatePhoto, uploadPhoto } from "../../api-estrutura";
import type { CycleEnvironment, DiagnosisPhoto } from "../../types";
import { useSyncStatus } from "../../hooks/useDiagnosis";
import { AvisoPrivacidadeFoto } from "./AvisoPrivacidadeFoto";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const dataBR = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "");
const selectCls = "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
/** Fotos por envio: o resto do lote é avisado, nunca cortado em silêncio. */
export const LOTE_MAX = 10;
/** URL assinada de 1 h, renovada a cada 45 min enquanto a galeria está aberta. */
const URL_SEG = 3600;
const RENOVA_MS = 45 * 60 * 1000;

function useMiniaturas(fotos: DiagnosisPhoto[]) {
  return useQuery({
    queryKey: ["diag", "fotos-url", fotos.map((f) => f.id).join(",")],
    queryFn: async () => {
      const pares = await Promise.all(fotos.map(async (f) => {
        try { return [f.id, await signedUrl(f.storage_path, URL_SEG)] as const; } catch { return [f.id, ""] as const; }
      }));
      return new Map(pares);
    },
    enabled: fotos.length > 0,
    staleTime: RENOVA_MS,
    refetchInterval: RENOVA_MS,
  });
}

const PRIVACIDADE: Record<string, { rotulo: string; cls: string }> = {
  pending_review: { rotulo: "em revisão", cls: "bg-amber-500 text-white" },
  blocked: { rotulo: "bloqueada", cls: "bg-rose-600 text-white" },
};

/**
 * Fotos do setor (com sala opcional) ou de uma fase de uma ação (antes/depois).
 * As fotos são regravadas em JPEG sem metadados antes do envio. Não fotografe
 * pacientes, acompanhantes, pulseiras nem telas com dados de paciente.
 * Quem revisa libera ou bloqueia as fotos em revisão de privacidade; quem
 * envia corrige legenda e sala sem reenviar.
 */
export function GaleriaFotos({ hospitalId, cycleId, sectorId, phase, actionId, salas = [], podeEnviar, podeRevisar = false, titulo, compacta, sala: salaFixa }: {
  hospitalId: string; cycleId: string; sectorId: string | null; phase: "setor" | "antes" | "depois";
  actionId?: string | null; salas?: CycleEnvironment[]; podeEnviar: boolean; podeRevisar?: boolean; titulo?: string; compacta?: boolean;
  /** Só as fotos desta sala (null = só as do geral do setor); as fotos novas vão para ela. Sem a prop: todas. */
  sala?: string | null;
}) {
  const qc = useQueryClient();
  const { online } = useSyncStatus();
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [legenda, setLegenda] = useState("");
  const [sala, setSala] = useState("");
  const [pessoal, setPessoal] = useState(false);
  const [enviando, setEnviando] = useState(0);
  const [aberta, setAberta] = useState<DiagnosisPhoto | null>(null);
  const [aviso, setAviso] = useState<"camera" | "galeria" | null>(null);
  const [falhas, setFalhas] = useState<Set<string>>(new Set());
  const [edicao, setEdicao] = useState<{ legenda: string; sala: string }>({ legenda: "", sala: "" });
  const [ocupado, setOcupado] = useState(false);

  const chave = ["diag", "fotos", cycleId, phase, actionId ?? sectorId ?? "ciclo"];
  const fotos = useQuery({
    queryKey: chave,
    queryFn: async () => (await listPhotos(cycleId, actionId ? { actionId } : { sectorId }))
      .filter((f) => f.phase === phase),
  });
  const lista = (fotos.data ?? []).filter((f) => salaFixa === undefined || (f.cycle_environment_id ?? null) === salaFixa);
  const urls = useMiniaturas(lista);
  const nomeSala = new Map(salas.map((s) => [s.id, s.name]));
  const escolheSala = salas.length > 0 && phase === "setor";

  const recarregar = () => { setFalhas(new Set()); void urls.refetch(); };
  const falhou = (id: string) => setFalhas((f) => new Set(f).add(id));
  const urlDe = (id: string) => (falhas.has(id) ? "" : urls.data?.get(id) ?? "");

  const abrirFoto = (f: DiagnosisPhoto) => { setAberta(f); setEdicao({ legenda: f.caption ?? "", sala: f.cycle_environment_id ?? "" }); };

  const enviar = async (arquivos: FileList | null) => {
    const imagens = [...(arquivos ?? [])].filter((f) => f.type.startsWith("image/"));
    const files = imagens.slice(0, LOTE_MAX);
    if (files.length === 0) return;
    if (imagens.length > LOTE_MAX) {
      toast.warning(`Só as ${LOTE_MAX} primeiras de ${imagens.length} fotos vão neste envio`, { description: "Envie as outras em um novo lote." });
    }
    setEnviando(files.length);
    let ok = 0;
    for (const file of files) {
      try {
        const r = await uploadPhoto({ hospitalId, cycleId, sectorId, phase, actionId,
                                      environmentId: salaFixa !== undefined ? salaFixa : sala || null, file,
                                      caption: legenda.trim() || undefined, containsPersonalData: pessoal });
        if (!r.duplicate) ok += 1;
      } catch (e) {
        toast.error(`Não foi possível enviar ${file.name}`, { description: msg(e) });
      }
      setEnviando((n) => n - 1);
    }
    if (ok) toast.success(ok === 1 ? "Foto enviada" : `${ok} fotos enviadas`);
    setLegenda(""); setPessoal(false);
    if (camera.current) camera.current.value = "";
    if (galeria.current) galeria.current.value = "";
    await qc.invalidateQueries({ queryKey: ["diag", "fotos"] });
  };

  const alterar = async (f: DiagnosisPhoto, acao: "remove" | "release" | "block" | "caption") => {
    setOcupado(true);
    try {
      await updatePhoto(f.id, acao, acao === "caption"
        ? { caption: edicao.legenda.trim() || null, ...(escolheSala ? { cycle_environment_id: edicao.sala || null } : {}) } : {});
      toast.success(acao === "remove" ? "Foto removida" : acao === "release" ? "Foto liberada: entra no PDF e na análise de IA"
        : acao === "block" ? "Foto bloqueada: fica fora do PDF e da IA" : "Legenda e sala corrigidas");
      setAberta(null);
      await qc.invalidateQueries({ queryKey: ["diag", "fotos"] });
    } catch (e) {
      toast.error("Não foi possível alterar a foto", { description: msg(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="space-y-3">
      {titulo && <p className="text-sm font-medium">{titulo} <span className="text-muted-foreground">({lista.length})</span></p>}
      {phase === "setor" && (
        <p className="flex gap-1.5 rounded-lg bg-muted/60 p-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Estas fotos registram o setor e a sala. <strong>Não contam como evidência do item</strong>: para evidenciar uma NC, anexe a foto em “Evidências”, dentro do próprio item.</span>
        </p>
      )}

      {fotos.isLoading ? <Loader2 className="h-5 w-5 animate-spin" />
        : lista.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma foto ainda.</p>
        : (
          <>
            <div className={compacta ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"}>
              {lista.map((f) => {
                const url = urlDe(f.id);
                return (
                  <button key={f.id} type="button" onClick={() => abrirFoto(f)}
                    className="group relative overflow-hidden rounded-lg border bg-muted text-left focus:outline-none focus:ring-2 focus:ring-ring">
                    {url
                      ? <img src={url} alt={f.caption ?? "Foto"} className="aspect-[4/3] w-full object-cover" loading="lazy" onError={() => falhou(f.id)} />
                      : urls.isFetching
                        ? <div className="flex aspect-[4/3] items-center justify-center"><Loader2 className="h-4 w-4 animate-spin" /></div>
                        : <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 text-xs text-muted-foreground"><ImageOff className="h-4 w-4" />Não carregou</div>}
                    <span className="block truncate px-2 py-1 text-xs">
                      {f.caption || "Sem legenda"}
                      {f.cycle_environment_id && nomeSala.get(f.cycle_environment_id) ? ` · ${nomeSala.get(f.cycle_environment_id)}` : ""}
                    </span>
                    {PRIVACIDADE[f.privacy_status] && (
                      <Badge className={`absolute left-1 top-1 gap-1 border-0 px-1.5 ${PRIVACIDADE[f.privacy_status].cls}`}>
                        <ShieldAlert className="h-3 w-3" />{PRIVACIDADE[f.privacy_status].rotulo}
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
            {!urls.isFetching && lista.some((f) => !urlDe(f.id)) && (
              <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={recarregar}>
                <RefreshCw className="h-4 w-4" />Recarregar fotos
              </Button>
            )}
          </>
        )}

      {podeEnviar && (
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          <div className={escolheSala && salaFixa === undefined ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
            <Input value={legenda} maxLength={500} onChange={(e) => setLegenda(e.target.value)}
              placeholder={phase === "antes" ? "Legenda (ex.: piso com fissuras)" : phase === "depois" ? "Legenda (ex.: piso trocado)" : "Legenda (ex.: posto de enfermagem)"}
              aria-label="Legenda da foto" />
            {escolheSala && salaFixa === undefined && (
              <select className={selectCls} value={sala} onChange={(e) => setSala(e.target.value)} aria-label="Sala da foto">
                <option value="">Setor (sem sala)</option>
                {salas.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox checked={pessoal} onCheckedChange={(v) => setPessoal(v === true)} />
            A foto pode mostrar alguém ou dado pessoal (vai para revisão antes de aparecer)
          </label>
          <div className="flex flex-wrap gap-2">
            <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => enviar(e.target.files)} />
            <input ref={galeria} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => enviar(e.target.files)} />
            <Button type="button" size="sm" className="gap-1.5" disabled={enviando > 0 || !online} onClick={() => setAviso("camera")}>
              {enviando > 0 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}Tirar foto
            </Button>
            <Button type="button" size="sm" variant="outline" className="gap-1.5" disabled={enviando > 0 || !online} onClick={() => setAviso("galeria")}>
              <ImagePlus className="h-4 w-4" />Escolher da galeria
            </Button>
            {enviando > 0 && <span className="self-center text-xs text-muted-foreground">Enviando {enviando}…</span>}
          </div>
          {!online && <p className="text-xs font-medium text-amber-700">Sem internet: as fotos só sobem com sinal. Continue respondendo e envie as fotos onde houver internet, antes de enviar o setor.</p>}
          <p className="text-[11px] text-muted-foreground">Até {LOTE_MAX} fotos por envio. Não fotografe pacientes, acompanhantes, pulseiras nem telas com dados de paciente.</p>
        </div>
      )}

      <AvisoPrivacidadeFoto aberto={!!aviso} onAberto={(v) => { if (!v) setAviso(null); }}
        rotulo={aviso === "galeria" ? "Entendi, escolher as fotos" : "Entendi, abrir a câmera"}
        onConfirmar={() => { (aviso === "galeria" ? galeria : camera).current?.click(); setAviso(null); }} />

      <Dialog open={!!aberta} onOpenChange={(v) => { if (!v) setAberta(null); }}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{aberta?.caption || "Foto"}</DialogTitle></DialogHeader>
          {aberta && (
            <div className="space-y-3">
              {urlDe(aberta.id)
                ? <img src={urlDe(aberta.id)} alt={aberta.caption ?? "Foto"} className="max-h-[60vh] w-full rounded-lg object-contain" onError={() => falhou(aberta.id)} />
                : <Button type="button" variant="outline" className="gap-1.5" onClick={recarregar}><RefreshCw className="h-4 w-4" />Recarregar a foto</Button>}
              <p className="text-xs text-muted-foreground">
                {dataBR(aberta.taken_on ?? aberta.created_at)}
                {aberta.cycle_environment_id && nomeSala.get(aberta.cycle_environment_id) ? ` · ${nomeSala.get(aberta.cycle_environment_id)}` : ""}
                {PRIVACIDADE[aberta.privacy_status] ? ` · ${PRIVACIDADE[aberta.privacy_status].rotulo} (fora do PDF e da IA)` : ""}
              </p>

              {podeRevisar && aberta.privacy_status !== "ok" && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-50 p-2 text-xs dark:bg-amber-950/30">
                  <span className="flex-1">Confira se a foto não mostra pessoa nem dado de paciente.</span>
                  <Button size="sm" variant="outline" className="gap-1" disabled={ocupado} onClick={() => void alterar(aberta, "release")}>
                    <ShieldCheck className="h-4 w-4" />Liberar
                  </Button>
                  {aberta.privacy_status !== "blocked" && (
                    <Button size="sm" variant="outline" className="gap-1 text-rose-700" disabled={ocupado} onClick={() => void alterar(aberta, "block")}>
                      <ShieldX className="h-4 w-4" />Bloquear
                    </Button>
                  )}
                </div>
              )}

              {podeEnviar && (
                <div className="space-y-2 rounded-lg border p-2">
                  <div className={escolheSala ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
                    <div className="space-y-1">
                      <Label htmlFor="foto-legenda" className="text-xs">Legenda</Label>
                      <Input id="foto-legenda" value={edicao.legenda} maxLength={500} onChange={(e) => setEdicao({ ...edicao, legenda: e.target.value })} />
                    </div>
                    {escolheSala && (
                      <div className="space-y-1">
                        <Label htmlFor="foto-sala" className="text-xs">Sala</Label>
                        <select id="foto-sala" className={selectCls} value={edicao.sala} onChange={(e) => setEdicao({ ...edicao, sala: e.target.value })}>
                          <option value="">Setor (sem sala)</option>
                          {salas.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <Button size="sm" variant="outline" className="gap-1.5 text-destructive" disabled={ocupado} onClick={() => void alterar(aberta, "remove")}>
                      <Trash2 className="h-4 w-4" />Remover foto
                    </Button>
                    <Button size="sm" className="gap-1.5" disabled={ocupado
                      || (edicao.legenda.trim() === (aberta.caption ?? "") && edicao.sala === (aberta.cycle_environment_id ?? ""))}
                      onClick={() => void alterar(aberta, "caption")}>
                      {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar legenda e sala
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
