import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, ExternalLink, Eye, FileUp, Link2, Loader2, ShieldAlert, ShieldCheck, ShieldX, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EVIDENCE_MIME } from "../../constants";
import { addLinkOrNote, signedUrl, updateEvidence, uploadEvidence } from "../../api";
import type { Evidence, Response } from "../../types";

const tamanho = (b: number | null) => (b ? (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`) : "");

async function abrirEvidencia(e: Evidence) {
  try {
    if (e.kind === "link" && e.url) { window.open(e.url, "_blank", "noopener,noreferrer"); return; }
    if (!e.storage_path) return;
    const url = await signedUrl(e.storage_path);
    window.open(url, "_blank", "noopener,noreferrer");
  } catch (err) {
    toast.error("Não foi possível abrir a evidência", { description: (err as Error).message });
  }
}

/** Uma linha de evidência (coleta e revisão). */
export function LinhaEvidencia({ e, onRemover, revisor = false }: { e: Evidence; onRemover?: () => void; revisor?: boolean }) {
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const Icone = e.kind === "photo" ? Camera : e.kind === "file" ? FileUp : e.kind === "link" ? Link2 : StickyNote;
  const privacidade = async (acao: "release" | "block") => {
    setOcupado(true);
    try {
      await updateEvidence(e.id, acao);
      toast.success(acao === "release" ? "Evidência liberada" : "Evidência bloqueada");
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (err) {
      toast.error("Não foi possível alterar", { description: (err as Error).message });
    } finally { setOcupado(false); }
  };
  return (
    <li className="flex items-start gap-2 rounded-xl border p-2 text-sm">
      <Icone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium">
          {e.kind === "note" ? e.description : e.kind === "link" ? e.url : e.file_name}
        </p>
        <p className="text-xs text-muted-foreground">
          {new Date(e.created_at).toLocaleString("pt-BR")} {tamanho(e.size_bytes)}
          {e.sha256 && <span className="font-mono" title={`SHA-256 ${e.sha256}`}> · {e.sha256.slice(0, 10)}…</span>}
          {e.kind !== "note" && e.description ? ` · ${e.description}` : ""}
        </p>
        {e.privacy_status !== "ok" && (
          <Badge variant="outline" className={e.privacy_status === "blocked" ? "border-rose-500 text-rose-700 dark:text-rose-300" : "border-amber-500 text-amber-700 dark:text-amber-300"}>
            <ShieldAlert className="mr-1 h-3 w-3" />
            {e.privacy_status === "blocked" ? "Bloqueada (dado pessoal)" : "Em revisão de privacidade"}
          </Badge>
        )}
        {revisor && e.privacy_status === "pending_review" && (
          <div className="mt-1 flex flex-wrap gap-1">
            <Button size="sm" variant="outline" className="h-8" disabled={ocupado} onClick={() => privacidade("release")}>
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />Liberar
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-rose-700" disabled={ocupado} onClick={() => privacidade("block")}>
              <ShieldX className="mr-1 h-3.5 w-3.5" />Bloquear
            </Button>
          </div>
        )}
      </div>
      {(e.kind === "photo" || e.kind === "file" || e.kind === "link") && (
        <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0" title="Abrir (link temporário de 2 minutos)" onClick={() => abrirEvidencia(e)}>
          {e.kind === "link" ? <ExternalLink className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      )}
      {onRemover && (
        <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0 text-rose-600" title="Excluir evidência" onClick={onRemover}>
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </li>
  );
}

/**
 * Evidências de um item na coleta: foto (com aviso obrigatório antes da
 * câmera), arquivo, link ou nota. Envio exige conexão.
 */
export function PainelEvidencias({ response, evidencias, maxMb, podeEnviar, online }: {
  response: Pick<Response, "id" | "hospital_id" | "cycle_id" | "cycle_sector_id">;
  evidencias: Evidence[];
  maxMb: number;
  podeEnviar: boolean;
  online: boolean;
}) {
  const qc = useQueryClient();
  const fotoRef = useRef<HTMLInputElement>(null);
  const arqRef = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState(false);
  const [pessoal, setPessoal] = useState(false);
  const [descricao, setDescricao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [texto, setTexto] = useState("");
  const [modoTexto, setModoTexto] = useState<"link" | "note" | null>(null);

  const recarregar = () => qc.invalidateQueries({ queryKey: ["diag"] });

  const enviar = async (f: File | undefined, kind: "photo" | "file") => {
    if (!f) return;
    setEnviando(true);
    try {
      const r = await uploadEvidence({ response, file: f, kind, description: descricao || undefined, containsPersonalData: pessoal, maxMb });
      toast.success(r.duplicate ? "Este arquivo já estava anexado a este item" : pessoal ? "Evidência enviada para revisão de privacidade" : "Evidência anexada");
      setDescricao(""); setPessoal(false);
      await recarregar();
    } catch (e) {
      toast.error("Não foi possível anexar", { description: (e as Error).message });
    } finally {
      setEnviando(false);
      if (fotoRef.current) fotoRef.current.value = "";
      if (arqRef.current) arqRef.current.value = "";
    }
  };

  const salvarTexto = async () => {
    if (!modoTexto) return;
    const v = texto.trim();
    if (modoTexto === "link" && !/^https:\/\//i.test(v)) { toast.error("O link precisa começar com https://"); return; }
    if (v.length < 3) { toast.error("Escreva o conteúdo"); return; }
    setEnviando(true);
    try {
      await addLinkOrNote(response.id, modoTexto, v);
      setTexto(""); setModoTexto(null);
      toast.success("Evidência registrada");
      await recarregar();
    } catch (e) {
      toast.error("Não foi possível registrar", { description: (e as Error).message });
    } finally { setEnviando(false); }
  };

  const remover = async (id: string) => {
    try {
      await updateEvidence(id, "remove");
      toast.success("Evidência excluída");
      await recarregar();
    } catch (e) {
      toast.error("Não foi possível excluir", { description: (e as Error).message });
    }
  };

  return (
    <div className="space-y-2">
      {evidencias.length > 0 ? (
        <ul className="space-y-1.5">
          {evidencias.map((e) => <LinhaEvidencia key={e.id} e={e} onRemover={podeEnviar ? () => remover(e.id) : undefined} />)}
        </ul>
      ) : <p className="text-sm text-muted-foreground">Nenhuma evidência neste item.</p>}

      {podeEnviar && !online && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          Sem conexão: as respostas continuam salvas no aparelho, mas fotos e arquivos só podem ser enviados com internet.
        </p>
      )}
      {podeEnviar && online && (
        <div className="space-y-2 rounded-xl border bg-muted/30 p-2">
          <Input placeholder="Descrição curta (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={300} className="h-11" />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <Checkbox checked={pessoal} onCheckedChange={(v) => setPessoal(v === true)} />
            Pode conter dado pessoal (vai para revisão de privacidade)
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => setAviso(true)}>
              {enviando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Camera className="mr-1 h-4 w-4" />}Foto
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => arqRef.current?.click()}>
              <FileUp className="mr-1 h-4 w-4" />Arquivo
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => setModoTexto("link")}>
              <Link2 className="mr-1 h-4 w-4" />Link
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => setModoTexto("note")}>
              <StickyNote className="mr-1 h-4 w-4" />Nota
            </Button>
          </div>
          {modoTexto && (
            <div className="space-y-2">
              <Label>{modoTexto === "link" ? "Link (https://…)" : "Nota de evidência (o que foi visto, sem identificar pessoas)"}</Label>
              {modoTexto === "link"
                ? <Input className="h-11" value={texto} onChange={(e) => setTexto(e.target.value)} inputMode="url" />
                : <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} />}
              <div className="flex gap-2">
                <Button className="h-11 flex-1" disabled={enviando} onClick={salvarTexto}>Salvar</Button>
                <Button className="h-11" variant="ghost" onClick={() => { setModoTexto(null); setTexto(""); }}>Cancelar</Button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">Foto, PDF, Word, Excel ou texto · até {maxMb} MB · fotos têm a localização (EXIF) removida.</p>
          <input ref={fotoRef} type="file" accept="image/*" capture="environment" className="hidden"
            onChange={(e) => enviar(e.target.files?.[0], "photo")} />
          <input ref={arqRef} type="file" accept={EVIDENCE_MIME.join(",")} className="hidden"
            onChange={(e) => enviar(e.target.files?.[0], "file")} />
        </div>
      )}

      <AlertDialog open={aviso} onOpenChange={setAviso}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-500" />Antes de fotografar</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Fotografe só o ambiente, o equipamento ou o documento institucional. <strong>Não</strong> fotografe:</p>
                <ul className="list-disc pl-5">
                  <li>paciente ou acompanhante;</li>
                  <li>pulseira de identificação;</li>
                  <li>prontuário, etiqueta ou prescrição;</li>
                  <li>tela de sistema clínico;</li>
                  <li>qualquer nome, rosto ou identificador.</li>
                </ul>
                <p>Se aparecer algo assim, exclua a foto na hora e tire outra.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={() => fotoRef.current?.click()}>Entendi, abrir a câmera</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
