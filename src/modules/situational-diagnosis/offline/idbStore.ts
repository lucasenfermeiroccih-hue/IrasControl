import type { QueueStore, QueuedMutation } from "./queue";

/**
 * Armazenamento da fila no IndexedDB, criptografado com AES-GCM.
 * A chave é gerada no aparelho como NÃO exportável e fica no próprio
 * IndexedDB (o navegador guarda o CryptoKey sem expor os bytes). O conteúdo
 * das respostas (achados, ações) nunca fica em texto puro no disco.
 * Logout/troca de usuário apaga o banco inteiro.
 */
const DB = "iras-diagnostico-offline";
const FILA = "fila";
const CHAVES = "chaves";

interface Registro { id: string; iv: Uint8Array; dados: ArrayBuffer }

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FILA, { keyPath: "id" });
      req.result.createObjectStore(CHAVES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function pedido<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export class EncryptedIdbStore implements QueueStore {
  private db: Promise<IDBDatabase> | null = null;
  private chave: Promise<CryptoKey> | null = null;

  static disponivel() {
    return typeof indexedDB !== "undefined" && typeof crypto !== "undefined" && !!crypto.subtle;
  }

  private banco() { return (this.db ??= abrir()); }

  private obterChave(): Promise<CryptoKey> {
    return (this.chave ??= (async () => {
      const db = await this.banco();
      const existente = await pedido(db.transaction(CHAVES).objectStore(CHAVES).get("fila")) as CryptoKey | undefined;
      if (existente) return existente;
      const nova = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await pedido(db.transaction(CHAVES, "readwrite").objectStore(CHAVES).put(nova, "fila"));
      return nova;
    })());
  }

  async getAll(): Promise<QueuedMutation[]> {
    const db = await this.banco();
    const regs = await pedido(db.transaction(FILA).objectStore(FILA).getAll()) as Registro[];
    if (regs.length === 0) return [];
    const chave = await this.obterChave();
    const dec = new TextDecoder();
    const saida: QueuedMutation[] = [];
    for (const r of regs) {
      try {
        const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: r.iv }, chave, r.dados);
        saida.push(JSON.parse(dec.decode(claro)) as QueuedMutation);
      } catch {
        // registro ilegível (chave trocada): descarta
        await pedido(db.transaction(FILA, "readwrite").objectStore(FILA).delete(r.id));
      }
    }
    return saida;
  }

  async put(m: QueuedMutation) {
    const chave = await this.obterChave();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const dados = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, new TextEncoder().encode(JSON.stringify(m)));
    const db = await this.banco();
    await pedido(db.transaction(FILA, "readwrite").objectStore(FILA).put({ id: m.id, iv, dados } satisfies Registro));
  }

  async delete(id: string) {
    const db = await this.banco();
    await pedido(db.transaction(FILA, "readwrite").objectStore(FILA).delete(id));
  }

  /** Apaga fila e chave (logout). */
  async clear() {
    if (this.db) (await this.db).close();
    this.db = null;
    this.chave = null;
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  }
}
