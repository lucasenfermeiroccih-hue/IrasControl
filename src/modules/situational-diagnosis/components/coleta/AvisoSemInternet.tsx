import { WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Procedimento de coleta com sinal fraco. Só as respostas funcionam sem
 * internet; fotos, evidências, envio do setor, revisão e validação precisam de
 * conexão, e a página não abre sem internet depois de fechada.
 */
export function AvisoSemInternet({ online, compacto }: { online: boolean; compacto?: boolean }) {
  const passos = (
    <ol className="list-decimal space-y-0.5 pl-4">
      <li>Abra o ciclo com internet no início do dia e deixe esta aba aberta.</li>
      <li>Sem sinal, continue respondendo: as respostas ficam guardadas no aparelho.</li>
      <li>Fotos e evidências só sobem com sinal: envie onde houver internet, sempre antes de enviar o setor.</li>
      <li>Sem internet, nunca recarregue nem feche a aba no meio da coleta.</li>
    </ol>
  );
  if (!online) {
    return (
      <div role="status" className="flex gap-2 rounded-xl border border-amber-500/60 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold">Sem internet agora. As respostas continuam salvando no aparelho.</p>
          {passos}
        </div>
      </div>
    );
  }
  return (
    <details className={cn("rounded-xl border bg-card p-3 text-xs text-muted-foreground", compacto && "p-2")}>
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-foreground">
        <WifiOff className="h-3.5 w-3.5" />Como coletar onde não há sinal
      </summary>
      <div className="mt-2">{passos}</div>
    </details>
  );
}
