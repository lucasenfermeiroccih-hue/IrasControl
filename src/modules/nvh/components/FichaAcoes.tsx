/** Ícones, visualização e exclusão iguais em Fichas salvas e Ficha de trânsito. */
import { useEffect, useMemo, useState } from "react";
import { Download, Printer, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { baixar } from "@/modules/situational-diagnosis/lib/xlsx";
import { imprimirPronto, type PdfPronto } from "../lib/imprimir";
import { CampoForm, Texto } from "./ui";

export function Icone({ nome, de, icone: I, className, ...p }: { nome: string; de: string; icone: LucideIcon; className?: string; disabled?: boolean; onClick: () => void }) {
  return <Button type="button" size="icon" variant="ghost" title={nome} aria-label={`${nome}: ${de}`} className={cn("h-10 w-10", className)} {...p}><I className="h-4 w-4" /></Button>;
}

export function VerPdf({ pdf, onFechar }: { pdf: PdfPronto | null; onFechar: () => void }) {
  const url = useMemo(() => (pdf ? URL.createObjectURL(new Blob([pdf.bytes as BlobPart], { type: "application/pdf" })) : null), [pdf]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <Dialog open={!!pdf} onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="flex h-[92dvh] max-w-5xl flex-col">
        <DialogHeader><DialogTitle className="pr-6">{pdf?.titulo}</DialogTitle><DialogDescription>Como a ficha sai no papel</DialogDescription></DialogHeader>
        {url && <iframe title="Ficha em PDF" src={url} className="min-h-0 w-full flex-1 rounded border" />}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => pdf && baixar(pdf.bytes, pdf.nome, "application/pdf")}><Download className="mr-1 h-4 w-4" />PDF</Button>
          <Button onClick={() => pdf && void imprimirPronto(pdf)}><Printer className="mr-1 h-4 w-4" />Imprimir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Pede o motivo. Monte com `key` do registro para começar vazio. */
export function ExcluirFicha({ texto, ocupado, onFechar, onExcluir, titulo = "Excluir esta ficha?", botao = "Excluir ficha", bloqueio }: { texto: string; titulo?: string; botao?: string; /** por que não dá para excluir agora */ bloqueio?: string; ocupado: boolean; onFechar: () => void; onExcluir: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{titulo}</DialogTitle><DialogDescription>{bloqueio ?? texto}</DialogDescription></DialogHeader>
        {!bloqueio && <CampoForm rotulo="Motivo *" para="x-mot"><Texto id="x-mot" valor={motivo} placeholder="Ex.: lançado em duplicidade" onChange={setMotivo} /></CampoForm>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onFechar}>Voltar</Button>
          {!bloqueio && <Button variant="destructive" disabled={motivo.trim().length < 5 || ocupado} onClick={() => onExcluir(motivo.trim())}>{botao}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
