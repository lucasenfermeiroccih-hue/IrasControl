import { ShieldAlert } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Aviso obrigatório antes de abrir a câmera ou a galeria do aparelho: o que
 * nunca pode aparecer numa foto do diagnóstico. Usado nas evidências do item
 * e na galeria de fotos do setor/sala e do antes/depois.
 */
export function AvisoPrivacidadeFoto({ aberto, onAberto, onConfirmar, rotulo = "Entendi, abrir a câmera" }: {
  aberto: boolean; onAberto: (v: boolean) => void; onConfirmar: () => void; rotulo?: string;
}) {
  return (
    <AlertDialog open={aberto} onOpenChange={onAberto}>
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
          <AlertDialogAction className="h-11" onClick={onConfirmar}>{rotulo}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
