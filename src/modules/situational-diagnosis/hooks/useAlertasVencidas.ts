import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { refreshOverdue } from "../api";

/** Ciclos já conferidos nesta sessão (vale para todas as telas). */
const conferidos = new Set<string>();

/**
 * Ações vencidas viram alerta ao abrir Visão geral, Planos ou o Ciclo — uma
 * vez por ciclo na sessão. O servidor não duplica o alerta de uma ação que já
 * tem um (diagnosis_refresh_overdue_alerts).
 */
export function useAlertasVencidas(cycleId: string | null | undefined, podeVer: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!cycleId || !podeVer || conferidos.has(cycleId)) return;
    conferidos.add(cycleId);
    refreshOverdue(cycleId)
      .then((n) => { if (n > 0) void qc.invalidateQueries({ queryKey: ["diag"] }); })
      .catch(() => conferidos.delete(cycleId));
  }, [cycleId, podeVer, qc]);
}
