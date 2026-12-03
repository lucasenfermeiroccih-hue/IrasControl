import { describe, expect, it } from "vitest";
import { backoff, MAX_BACKOFF_MS, MemoryStore, SyncQueue, type SendResult, type QueuedMutation } from "./queue";

function cenario(respostas: SendResult[]) {
  let agora = 1_000;
  const enviados: QueuedMutation[] = [];
  const fila = new SyncQueue(new MemoryStore(), async (m) => {
    enviados.push(m);
    return respostas.shift() ?? { type: "ok" };
  }, () => agora);
  return { fila, enviados, avancar: (ms: number) => { agora += ms; } };
}

describe("fila offline", () => {
  it("toda mutação leva mutation_id e é removida depois do envio", async () => {
    const { fila, enviados } = cenario([]);
    const m = await fila.enqueue("u1", "save_response", "r1", { response_id: "r1", status: "C" });
    expect(m.payload.mutation_id).toBe(m.id);
    await fila.flush("u1");
    expect(enviados).toHaveLength(1);
    expect((await fila.snapshot("u1")).pending).toBe(0);
  });

  it("edições do mesmo item offline viram uma só (a última)", async () => {
    const { fila, enviados } = cenario([]);
    await fila.enqueue("u1", "save_response", "r1", { status: "PC" });
    await fila.enqueue("u1", "save_response", "r1", { status: "NC" });
    await fila.enqueue("u1", "save_response", "r2", { status: "C" });
    await fila.flush("u1");
    expect(enviados.map((m) => m.payload.status)).toEqual(["NC", "C"]);
  });

  it("sem rede: espera crescente e mantém a ordem", async () => {
    const { fila, enviados, avancar } = cenario([{ type: "network", message: "offline" }]);
    await fila.enqueue("u1", "save_response", "r1", { status: "C" });
    await fila.enqueue("u1", "save_response", "r2", { status: "C" });
    await fila.flush("u1");
    expect(enviados).toHaveLength(1);           // parou no primeiro
    await fila.flush("u1");
    expect(enviados).toHaveLength(1);           // ainda na espera
    avancar(backoff(1));
    await fila.flush("u1");
    expect(enviados.map((m) => m.key)).toEqual(["r1", "r1", "r2"]);
    expect(enviados[0].id).toBe(enviados[1].id); // mesmo id no reenvio (idempotente no servidor)
  });

  it("espera crescente com teto", () => {
    expect(backoff(1)).toBe(1000);
    expect(backoff(2)).toBe(2000);
    expect(backoff(4)).toBe(8000);
    expect(backoff(30)).toBe(MAX_BACKOFF_MS);
  });

  it("erro de regra fica marcado; conflito nunca sobrescreve", async () => {
    const { fila } = cenario([{ type: "rejected", message: "NA exige justificativa" }, { type: "conflict", current: { version: 9 } }]);
    await fila.enqueue("u1", "save_response", "r1", { status: "NA" });
    await fila.enqueue("u1", "save_response", "r2", { status: "C", expected_version: 3 });
    await fila.flush("u1");
    const s = await fila.snapshot("u1");
    expect(s.byKey.r1).toEqual({ state: "error", message: "NA exige justificativa" });
    expect(s.byKey.r2.state).toBe("conflict");
    expect(s.pending).toBe(0);
    // nova edição do item em conflito não apaga o conflito
    await fila.enqueue("u1", "save_response", "r2", { status: "PC" });
    expect((await fila.list("u1")).filter((m) => m.key === "r2")).toHaveLength(2);
  });

  it("forçar o reenvio retira a versão esperada", async () => {
    const { fila, enviados } = cenario([{ type: "conflict", current: {} }]);
    const m = await fila.enqueue("u1", "save_response", "r1", { status: "C", expected_version: 2 });
    await fila.flush("u1");
    await fila.forceRetry(m.id);
    await fila.flush("u1");
    expect(enviados[1].payload.expected_version).toBeUndefined();
    expect((await fila.snapshot("u1")).conflicts).toBe(0);
  });

  it("exceção do envio conta como falha de rede", async () => {
    const fila = new SyncQueue(new MemoryStore(), async () => { throw new TypeError("Failed to fetch"); });
    await fila.enqueue("u1", "save_response", "r1", {});
    await fila.flush("u1");
    const [m] = await fila.list("u1");
    expect(m.attempts).toBe(1);
    expect(m.state).toBe("pending");
  });

  it("cada usuário só envia o que é seu; logout limpa", async () => {
    const { fila, enviados } = cenario([]);
    await fila.enqueue("u1", "save_response", "r1", {});
    await fila.enqueue("u2", "save_response", "r2", {});
    await fila.flush("u2");
    expect(enviados.map((m) => m.userId)).toEqual(["u2"]);
    await fila.purgeOtherUsers("u2");
    expect(await fila.list("u1")).toHaveLength(0);
    await fila.enqueue("u2", "save_response", "r3", {});
    await fila.clear();
    expect((await fila.snapshot()).pending).toBe(0);
  });

  it("envios concorrentes não duplicam", async () => {
    const { fila, enviados } = cenario([]);
    await fila.enqueue("u1", "save_response", "r1", {});
    await Promise.all([fila.flush("u1"), fila.flush("u1")]);
    expect(enviados).toHaveLength(1);
  });
});
