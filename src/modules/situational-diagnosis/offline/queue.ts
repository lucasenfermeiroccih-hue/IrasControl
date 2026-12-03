/**
 * Fila de sincronização da coleta em campo.
 *
 * - cada gravação vira uma mutação com id único (mutation_id), que o servidor
 *   usa para não aplicar duas vezes a mesma gravação (reenvio é seguro);
 * - várias edições do mesmo item enquanto offline viram uma só (a última);
 * - falha de rede → nova tentativa com espera crescente (1 s, 2 s, 4 s … até 5 min);
 * - erro de regra/permissão → fica marcada como "erro" para o usuário corrigir;
 * - versão diferente no servidor → "conflito": nunca sobrescreve em silêncio;
 * - o armazenamento é plugável (IndexedDB criptografado no navegador,
 *   memória nos testes) e é apagado no logout/troca de usuário.
 */
export type MutationKind = "save_response";
export type MutationState = "pending" | "error" | "conflict";

export interface QueuedMutation {
  id: string;                 // mutation_id
  userId: string;
  kind: MutationKind;
  key: string;                // agrupa edições do mesmo item (ex.: response_id)
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  state: MutationState;
  lastError?: string;
  serverCurrent?: unknown;    // versão do servidor quando há conflito
}

export interface QueueStore {
  getAll(): Promise<QueuedMutation[]>;
  put(m: QueuedMutation): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

export type SendResult =
  | { type: "ok"; result?: unknown }
  | { type: "conflict"; current: unknown }
  | { type: "rejected"; message: string }
  | { type: "network"; message: string };

export type Sender = (m: QueuedMutation) => Promise<SendResult>;

export const MAX_BACKOFF_MS = 5 * 60 * 1000;
export const backoff = (attempts: number) => Math.min(1000 * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);

export class MemoryStore implements QueueStore {
  private m = new Map<string, QueuedMutation>();
  async getAll() { return [...this.m.values()].map((x) => ({ ...x })); }
  async put(x: QueuedMutation) { this.m.set(x.id, { ...x }); }
  async delete(id: string) { this.m.delete(id); }
  async clear() { this.m.clear(); }
}

const novoId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

export interface QueueSnapshot {
  pending: number;
  errors: number;
  conflicts: number;
  byKey: Record<string, { state: MutationState; message?: string }>;
  lastSyncAt: number | null;
}

export class SyncQueue {
  private flushing: Promise<void> | null = null;
  private listeners = new Set<(s: QueueSnapshot) => void>();
  private lastSyncAt: number | null = null;

  constructor(private store: QueueStore, private sender: Sender, private now: () => number = Date.now) {}

  /** Enfileira (ou substitui a edição pendente do mesmo item). */
  async enqueue(userId: string, kind: MutationKind, key: string, payload: Record<string, unknown>): Promise<QueuedMutation> {
    const todas = await this.store.getAll();
    for (const antiga of todas) {
      if (antiga.key === key && antiga.kind === kind && antiga.userId === userId && antiga.state !== "conflict") {
        await this.store.delete(antiga.id);
      }
    }
    const id = novoId();
    const m: QueuedMutation = {
      id, userId, kind, key, payload: { ...payload, mutation_id: id }, createdAt: this.now(),
      attempts: 0, nextAttemptAt: 0, state: "pending",
    };
    await this.store.put(m);
    await this.emit();
    return m;
  }

  /** Envia o que estiver pronto, na ordem de criação. Uma execução por vez. */
  flush(userId: string): Promise<void> {
    if (!this.flushing) {
      this.flushing = this.run(userId).finally(() => { this.flushing = null; });
    }
    return this.flushing;
  }

  private async run(userId: string) {
    const fila = (await this.store.getAll())
      .filter((m) => m.userId === userId && m.state === "pending")
      .sort((a, b) => a.createdAt - b.createdAt);
    for (const m of fila) {
      if (m.nextAttemptAt > this.now()) break; // a mais antiga ainda espera: mantém a ordem
      let r: SendResult;
      try {
        r = await this.sender(m);
      } catch (e) {
        r = { type: "network", message: (e as Error)?.message ?? "falha de rede" };
      }
      if (r.type === "ok") {
        await this.store.delete(m.id);
        this.lastSyncAt = this.now();
      } else if (r.type === "conflict") {
        await this.store.put({ ...m, state: "conflict", serverCurrent: r.current, lastError: "O item mudou no servidor" });
      } else if (r.type === "rejected") {
        await this.store.put({ ...m, state: "error", lastError: r.message });
      } else {
        const attempts = m.attempts + 1;
        await this.store.put({ ...m, attempts, nextAttemptAt: this.now() + backoff(attempts), lastError: r.message });
        break; // sem rede: não adianta tentar os seguintes agora
      }
    }
    await this.emit();
  }

  /** Descarta uma mutação (ex.: usuário escolheu ficar com a versão do servidor). */
  async discard(id: string) { await this.store.delete(id); await this.emit(); }

  /** Reenvia ignorando a versão esperada (usuário escolheu manter a sua). */
  async forceRetry(id: string) {
    const m = (await this.store.getAll()).find((x) => x.id === id);
    if (!m) return;
    const payload = { ...m.payload };
    delete payload.expected_version;
    await this.store.put({ ...m, payload, state: "pending", attempts: 0, nextAttemptAt: 0, serverCurrent: undefined });
    await this.emit();
  }

  /** Apaga tudo (logout ou troca de usuário). */
  async clear() { await this.store.clear(); await this.emit(); }

  /** Remove itens de outro usuário que tenham ficado no aparelho. */
  async purgeOtherUsers(userId: string) {
    for (const m of await this.store.getAll()) if (m.userId !== userId) await this.store.delete(m.id);
    await this.emit();
  }

  async snapshot(userId?: string): Promise<QueueSnapshot> {
    const todas = (await this.store.getAll()).filter((m) => !userId || m.userId === userId);
    const byKey: QueueSnapshot["byKey"] = {};
    for (const m of todas) byKey[m.key] = { state: m.state, message: m.lastError };
    return {
      pending: todas.filter((m) => m.state === "pending").length,
      errors: todas.filter((m) => m.state === "error").length,
      conflicts: todas.filter((m) => m.state === "conflict").length,
      byKey,
      lastSyncAt: this.lastSyncAt,
    };
  }

  async list(userId: string) {
    return (await this.store.getAll()).filter((m) => m.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
  }

  subscribe(fn: (s: QueueSnapshot) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private async emit() {
    if (this.listeners.size === 0) return;
    const s = await this.snapshot();
    this.listeners.forEach((fn) => fn(s));
  }
}
