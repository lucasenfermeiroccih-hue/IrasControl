import { supabase } from "@/integrations/supabase/client";
import { DiagnosisError, saveResponse, type SaveResponsePayload } from "../api";
import { EncryptedIdbStore } from "./idbStore";
import { MemoryStore, SyncQueue, type SendResult } from "./queue";

const ehFalhaDeRede = (e: unknown) => {
  const msg = String((e as Error)?.message ?? e);
  return e instanceof TypeError || /fetch|network|rede|Load failed|timeout/i.test(msg) || (typeof navigator !== "undefined" && !navigator.onLine);
};

async function enviar(payload: Record<string, unknown>): Promise<SendResult> {
  try {
    const r = await saveResponse(payload as unknown as SaveResponsePayload);
    if (r.ok) return { type: "ok", result: r };
    if (r.conflict) return { type: "conflict", current: r.current };
    return { type: "rejected", message: (r.errors ?? ["Não foi possível salvar"]).join("; ") };
  } catch (e) {
    if (e instanceof DiagnosisError && e.code && !ehFalhaDeRede(e)) return { type: "rejected", message: e.message };
    if (ehFalhaDeRede(e)) return { type: "network", message: (e as Error)?.message ?? "sem conexão" };
    return { type: "rejected", message: (e as Error)?.message ?? "erro" };
  }
}

const store = EncryptedIdbStore.disponivel() ? new EncryptedIdbStore() : new MemoryStore();

/** Fila única do aplicativo para a coleta em campo. */
export const filaColeta = new SyncQueue(store, (m) => enviar(m.payload));

let ligado = false;
/** Liga os gatilhos de sincronização e a limpeza no logout (uma vez). */
export function ligarSincronizacao(getUserId: () => string | null) {
  if (ligado || typeof window === "undefined") return;
  ligado = true;
  const tentar = () => { const u = getUserId(); if (u) void filaColeta.flush(u); };
  window.addEventListener("online", tentar);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tentar(); });
  window.setInterval(tentar, 20_000);
  supabase.auth.onAuthStateChange((evento, sessao) => {
    if (evento === "SIGNED_OUT") void filaColeta.clear();
    else if (sessao?.user?.id) void filaColeta.purgeOtherUsers(sessao.user.id);
  });
}
