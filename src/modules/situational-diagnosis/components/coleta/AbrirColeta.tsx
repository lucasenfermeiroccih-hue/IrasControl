import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Loader2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setCycleStatus } from "../../api";
import { BASE_ROUTE, CYCLE_STATUS_LABEL } from "../../constants";
import type { Cycle } from "../../types";

/**
 * Aviso + ação quando o ciclo ainda não está em coleta (rascunho ou
 * planejado): quem gerencia o ciclo abre a coleta aqui mesmo, o que congela
 * os requisitos e gera os itens de cada setor.
 */
export function AbrirColeta({ cycle, podeGerenciar }: { cycle: Cycle; podeGerenciar: boolean }) {
  const qc = useQueryClient();
  const [abrindo, setAbrindo] = useState(false);
  const preColeta = cycle.status === "draft" || cycle.status === "planned";

  const abrir = async () => {
    setAbrindo(true);
    try {
      if (cycle.status === "draft") await setCycleStatus(cycle.id, "planned");
      const r = await setCycleStatus(cycle.id, "in_progress");
      toast.success(`Coleta aberta: ${r.items?.total_items ?? 0} itens gerados`);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível abrir a coleta", { description: (e as Error).message });
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } finally {
      setAbrindo(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p>
        O ciclo <strong>{cycle.code}</strong> está em <strong>{CYCLE_STATUS_LABEL[cycle.status] ?? cycle.status}</strong>.
        {preColeta
          ? " Os itens para coletar só existem depois que a coleta é aberta."
          : " A coleta só fica aberta em coleta, revisão técnica ou validação com setores."}
      </p>
      {preColeta && (podeGerenciar ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void abrir()} disabled={abrindo}>
            {abrindo ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-1 h-4 w-4" />}
            Abrir a coleta agora
          </Button>
          <span className="text-xs text-muted-foreground">
            Precisa de ao menos um setor e de um avaliador ou coordenador na equipe ({" "}
            <Link className="underline" to={`${BASE_ROUTE}/ciclos/${cycle.id}`}>ver equipe</Link>).
          </span>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Peça ao coordenador do ciclo para abrir a coleta.</p>
      ))}
    </div>
  );
}
