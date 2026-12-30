import { useMemo } from "react";
import { useLista } from "./api";
import { conferir } from "./lib/conferencia";
import { hoje } from "./lib/semana";

/** Reúne todos os dados do NVH e aplica as regras de conferência. */
export function usePendencias() {
  const p = useLista("nvh_patients"), n = useLista("nvh_notifications"), a = useLista("nvh_samples"), t = useLista("nvh_traffic"),
    r = useLista("nvh_rabies"), s = useLista("nvh_weeks"), k = useLista("nvh_tasks");
  const todas = [p, n, a, t, r, s, k];
  const itens = useMemo(() => (p.data && n.data && a.data && t.data && r.data && s.data && k.data
    ? conferir({ pacientes: p.data, notificacoes: n.data, amostras: a.data, transito: t.data, antirrabico: r.data, semanas: s.data, tarefas: k.data }, new Date(), hoje()) : null),
  [p.data, n.data, a.data, t.data, r.data, s.data, k.data]);
  return { itens, erro: todas.find((x) => x.isError)?.error as Error | undefined, tentar: () => todas.forEach((x) => x.isError && void x.refetch()), notificacoes: n.data, amostras: a.data };
}
