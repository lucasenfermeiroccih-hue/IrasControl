import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ImagePlus, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { signedUrl } from "../../api";
import { listPhotos, updatePhoto, uploadPhoto } from "../../api-estrutura";
import type { CycleEnvironment, DiagnosisPhoto } from "../../types";
import { useSyncStatus } from "../../hooks/useDiagnosis";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const dataBR = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "");
const selectCls = "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** URLs assinadas (10 min) das fotos mostradas. */
function useMiniaturas(fotos: DiagnosisPhoto[]) {
  return useQuery({
    queryKey: ["diag", "fotos-url", fotos.map((f) => f.id).join(",")],
    queryFn: async () => {
      const pares = await Promise.all(fotos.map(async (f) => {
        try { return [f.id, await signedUrl(f.storage_path, 600)] as const; } catch { return [f.id, ""] as const; }
      }));
      return new Map(pares);
    },
    enabled: fotos.length > 0,
    staleTime: 8 * 60 * 1000,
  });
}

/**
 * Fotos do setor (com sala opcional) ou de uma fase de uma ação (antes/depois).
 * As fotos são regravadas em JPEG sem metadados antes do envio. Não fotografe
 * pacientes, acompanhantes, pulseiras nem telas com dados de paciente.
 */
export function GaleriaFotos({ hospitalId, cycleId, sectorId, phase, actionId, salas = [], podeEnviar, titulo, compacta, sala: salaFixa }: {
  hospitalId: string; cycleId: string; sectorId: string | null; phase: "setor" | "antes" | "depois";
  actionId?: string | null; salas?: CycleEnvironment[]; podeEnviar: boolean; titulo?: string; compacta?: boolean;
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

  const chave = ["diag", "fotos", cycleId, phase, actionId ?? sectorId ?? "ciclo"];
  const fotos = useQuery({
    queryKey: chave,
    queryFn: async () => (await listPhotos(cycleId, actionId ? { actionId } : { sectorId }))
      .filter((f) => f.phase === phase),
  });
  const lista = (fotos.data ?? []).filter((f) => salaFixa === undefined || (f.cycle_environment_id ?? null) === salaFixa);
  const urls = useMiniaturas(lista);
  const nomeSala = new Map(salas.map((s) => [s.id, s.name]));

  const enviar = async (arquivos: FileList | null) => {
    const files = [...(arquivos ?? [])].filter((f) => f.type.startsWith("image/")).slice(0, 10);
    if (files.length === 0) return;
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

  const remover = async (f: DiagnosisPhoto) => {
    try {
      await updatePhoto(f.id, "remove");
      toast.success("Foto removida");
      setAberta(null);
      await qc.invalidateQueries({ queryKey: ["diag", "fotos"] });
    } catch (e) {
      toast.error("Não foi possível remover", { description: msg(e) });
    }
  };

  return (
    <div className="space-y-3">
      {titulo && <p className="text-sm font-medium">{titulo} <span className="text-muted-foreground">({lista.length})</span></p>}

      {fotos.isLoading ? <Loader2 className="h-5 w-5 animate-spin" />
        : lista.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma foto ainda.</p>
        : (
          <div className={compacta ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"}>
            {lista.map((f) => (
              <button key={f.id} type="button" onClick={() => setAberta(f)}
                className="group relative overflow-hidden rounded-lg border bg-muted text-left focus:outline-none focus:ring-2 focus:ring-ring">
                {urls.data?.get(f.id)
                  ? <img src={urls.data.get(f.id)} alt={f.caption ?? "Foto"} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  : <div className="flex aspect-[4/3] items-center justify-center"><Loader2 className="h-4 w-4 animate-spin" /></div>}
                <span className="block truncate px-2 py-1 text-xs">
                  {f.caption || "Sem legenda"}
                  {f.cycle_environment_id && nomeSala.get(f.cycle_environment_id) ? ` · ${nomeSala.get(f.cycle_environment_id)}` : ""}
                </span>
                {f.privacy_status !== "ok" && (
                  <Badge variant="destructive" className="absolute left-1 top-1 gap-1 px-1.5"><ShieldAlert className="h-3 w-3" />privacidade</Badge>
                )}
              </button>
            ))}
          </div>
        )}

      {podeEnviar && (
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          <div className={salas.length > 0 && phase === "setor" && salaFixa === undefined ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
            <Input value={legenda} maxLength={500} onChange={(e) => setLegenda(e.target.value)}
              placeholder={phase === "antes" ? "Legenda (ex.: piso com fissuras)" : phase === "depois" ? "Legenda (ex.: piso trocado)" : "Legenda (ex.: posto de enfermagem)"}
              aria-label="Legenda da foto" />
            {salas.length > 0 && phase === "setor" && salaFixa === undefined && (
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
            <Button type="button" size="sm" className="gap-1.5" disabled={enviando > 0 || !online} onClick={() => camera.current?.click()}>
              {enviando > 0 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}Tirar foto
            </Button>
            <Button type="button" size="sm" variant="outline" className="gap-1.5" disabled={enviando > 0 || !online} onClick={() => galeria.current?.click()}>
              <ImagePlus className="h-4 w-4" />Escolher da galeria
            </Button>
            {enviando > 0 && <span className="self-center text-xs text-muted-foreground">Enviando {enviando}…</span>}
          </div>
          {!online && <p className="text-xs font-medium text-amber-700">Sem internet: as fotos só sobem com sinal. Continue respondendo e envie as fotos onde houver internet, antes de enviar o setor.</p>}
          <p className="text-[11px] text-muted-foreground">Não fotografe pacientes, acompanhantes, pulseiras nem telas com dados de paciente.</p>
        </div>
      )}

      <Dialog open={!!aberta} onOpenChange={(v) => { if (!v) setAberta(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{aberta?.caption || "Foto"}</DialogTitle></DialogHeader>
          {aberta && (
            <div className="space-y-2">
              {urls.data?.get(aberta.id) && <img src={urls.data.get(aberta.id)} alt={aberta.caption ?? "Foto"} className="max-h-[70vh] w-full rounded-lg object-contain" />}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {dataBR(aberta.taken_on ?? aberta.created_at)}
                  {aberta.cycle_environment_id && nomeSala.get(aberta.cycle_environment_id) ? ` · ${nomeSala.get(aberta.cycle_environment_id)}` : ""}
                </span>
                {podeEnviar && (
                  <Button size="sm" variant="outline" className="gap-1.5 text-destructive" onClick={() => remover(aberta)}>
                    <Trash2 className="h-4 w-4" />Remover foto
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
