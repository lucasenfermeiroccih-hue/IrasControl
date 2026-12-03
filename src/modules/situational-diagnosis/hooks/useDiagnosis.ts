import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHospitalContext } from "@/hooks/useHospitalContext";
import { useAuthReady } from "@/hooks/useAuthReady";
import * as api from "../api";
import { filaColeta, ligarSincronizacao } from "../offline/sync";
import type { QueueSnapshot } from "../offline/queue";
import { normalizarLimites } from "../calculations/maturity";

export const chaves = {
  access: (h: string | null, c?: string | null) => ["diag", "access", h, c ?? null] as const,
  installation: (h: string | null) => ["diag", "inst", h] as const,
  cycles: (h: string | null) => ["diag", "cycles", h] as const,
  cycle: (c: string | null) => ["diag", "cycle", c] as const,
  sectors: (c: string | null) => ["diag", "sectors", c] as const,
  metrics: (c: string | null, f?: unknown) => ["diag", "metrics", c, f ?? null] as const,
  people: (h: string | null) => ["diag", "people", h] as const,
  templates: () => ["diag", "templates"] as const,
};

/** Hospital ativo + usuário. */
export function useDiagContext() {
  const { hospitalId, hospitalName } = useHospitalContext();
  const { user } = useAuthReady();
  return { hospitalId, hospitalName, userId: user?.id ?? null };
}

export function useAccess(cycleId?: string | null) {
  const { hospitalId } = useDiagContext();
  const q = useQuery({
    queryKey: chaves.access(hospitalId, cycleId),
    queryFn: () => api.getAccess(hospitalId!, cycleId),
    enabled: !!hospitalId,
    staleTime: 60_000,
  });
  const perms = useMemo(() => new Set(q.data?.permissions ?? []), [q.data]);
  return { ...q, access: q.data, pode: (p: string) => perms.has(p) };
}

export function useInstallation() {
  const { hospitalId } = useDiagContext();
  const q = useQuery({ queryKey: chaves.installation(hospitalId), queryFn: () => api.getInstallation(hospitalId!), enabled: !!hospitalId });
  const settings = (q.data?.settings ?? {}) as Record<string, unknown>;
  return {
    ...q,
    settings,
    maxMb: Number(settings.evidence_max_mb ?? 10) || 10,
    limites: normalizarLimites(settings.maturity),
  };
}

export function useCycles() {
  const { hospitalId } = useDiagContext();
  return useQuery({ queryKey: chaves.cycles(hospitalId), queryFn: () => api.listCycles(hospitalId!), enabled: !!hospitalId });
}

export function useCycleSectors(cycleId: string | null) {
  return useQuery({ queryKey: chaves.sectors(cycleId), queryFn: () => api.listCycleSectors(cycleId!), enabled: !!cycleId });
}

export function useMetrics(cycleId: string | null, filtros: { sector_ids?: string[]; domain_codes?: string[] } = {}) {
  return useQuery({ queryKey: chaves.metrics(cycleId, filtros), queryFn: () => api.getMetrics(cycleId!, filtros), enabled: !!cycleId });
}

export function usePeople() {
  const { hospitalId } = useDiagContext();
  const q = useQuery({ queryKey: chaves.people(hospitalId), queryFn: () => api.listPeople(hospitalId!), enabled: !!hospitalId, staleTime: 5 * 60_000 });
  const nomes = useMemo(() => new Map((q.data ?? []).map((p) => [p.user_id, p.full_name])), [q.data]);
  return { ...q, nome: (id: string | null | undefined) => (id ? nomes.get(id) ?? "—" : "—") };
}

const CHAVE_CICLO = "iras.diag.ciclo";
/**
 * Ciclo em foco nas telas (guardado por hospital no navegador). Sem escolha,
 * usa o ciclo em andamento mais recente.
 */
export function useCurrentCycle() {
  const { hospitalId } = useDiagContext();
  const cycles = useCycles();
  const [escolhido, setEscolhido] = useState<string | null>(() => {
    try { return hospitalId ? localStorage.getItem(`${CHAVE_CICLO}.${hospitalId}`) : null; } catch { return null; }
  });
  useEffect(() => {
    try { setEscolhido(hospitalId ? localStorage.getItem(`${CHAVE_CICLO}.${hospitalId}`) : null); } catch { /* sem armazenamento */ }
  }, [hospitalId]);
  const lista = cycles.data ?? [];
  const atual = lista.find((c) => c.id === escolhido)
    ?? lista.find((c) => !["draft", "planned", "closed", "archived"].includes(c.status))
    ?? lista.find((c) => c.status !== "archived")
    ?? null;
  const escolher = (id: string) => {
    setEscolhido(id);
    try { if (hospitalId) localStorage.setItem(`${CHAVE_CICLO}.${hospitalId}`, id); } catch { /* sem armazenamento */ }
  };
  return { cycles: lista, cycle: atual, cycleId: atual?.id ?? null, escolher, isLoading: cycles.isLoading, error: cycles.error };
}

/** Estado da fila offline (para o selo "salvo / pendente / erro"). */
export function useSyncStatus() {
  const { userId } = useDiagContext();
  const qc = useQueryClient();
  const [snap, setSnap] = useState<QueueSnapshot>({ pending: 0, errors: 0, conflicts: 0, byKey: {}, lastSyncAt: null });
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    ligarSincronizacao(() => userId);
    let vivo = true;
    void filaColeta.snapshot(userId ?? undefined).then((s) => vivo && setSnap(s));
    const off = filaColeta.subscribe((s) => {
      if (!vivo) return;
      setSnap((anterior) => {
        if (anterior.pending > 0 && s.pending === 0) void qc.invalidateQueries({ queryKey: ["diag"] });
        return s;
      });
    });
    const on = () => setOnline(true);
    const offl = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", offl);
    if (userId) void filaColeta.flush(userId);
    return () => { vivo = false; off(); window.removeEventListener("online", on); window.removeEventListener("offline", offl); };
  }, [userId, qc]);
  return { ...snap, online, sincronizar: () => (userId ? filaColeta.flush(userId) : Promise.resolve()) };
}
