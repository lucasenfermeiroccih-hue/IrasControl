import { useState } from "react";
import { Camera, FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { GaleriaFotos } from "./GaleriaFotos";
import { baixarRelatorioAntesDepois } from "../../lib/antesDepoisDados";
import type { ActionPlan, Cycle } from "../../types";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);

/** Fotos de antes e depois de uma ação, lado a lado, com o relatório em PDF. */
export function AntesDepois({ acao, ciclo, podeEnviar, nomeSetor, nomePessoa }: {
  acao: ActionPlan; ciclo: Pick<Cycle, "id" | "code" | "name">; podeEnviar: boolean;
  nomeSetor: (id: string | null) => string; nomePessoa: (a: ActionPlan) => string;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const relatorio = async () => {
    setGerando(true);
    try {
      const n = await baixarRelatorioAntesDepois({ ciclo, acoes: [acao], nomeSetor, nomePessoa });
      if (n === 0) toast.info("Envie ao menos uma foto de antes ou depois para gerar o relatório");
    } catch (e) {
      toast.error("Não foi possível gerar o relatório", { description: msg(e) });
    } finally {
      setGerando(false);
    }
  };
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Camera className="mr-1 h-3.5 w-3.5" />Antes e depois</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Antes e depois</DialogTitle>
          <DialogDescription>{acao.what}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-rose-600/30 p-3">
            <GaleriaFotos hospitalId={acao.hospital_id} cycleId={acao.cycle_id} sectorId={acao.cycle_sector_id} phase="antes"
              actionId={acao.id} podeEnviar={podeEnviar} titulo="Antes" compacta />
          </div>
          <div className="rounded-xl border border-emerald-600/30 p-3">
            <GaleriaFotos hospitalId={acao.hospital_id} cycleId={acao.cycle_id} sectorId={acao.cycle_sector_id} phase="depois"
              actionId={acao.id} podeEnviar={podeEnviar} titulo="Depois" compacta />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={relatorio} disabled={gerando} className="gap-1.5">
            {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}Relatório antes e depois (PDF)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
