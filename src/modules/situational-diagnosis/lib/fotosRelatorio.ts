/**
 * Fotos do PDF setorial: escolhe quais entram (limites por parte e por item),
 * baixa do armazenamento privado e comprime para o PDF não ficar pesado.
 * Fotos em revisão de privacidade ou bloqueadas nunca entram.
 */
import { supabase } from "@/integrations/supabase/client";
import { EVIDENCE_BUCKET } from "../constants";
import type { DiagnosisPhoto, Evidence } from "../types";
import type { FotoRelatorio } from "./relatorios";

export const LIMITE_FOTOS = { geral: 3, porSala: 2, porItem: 2, maxSetor: 18, maxItens: 10 } as const;

const dataBR = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

/** Escolhe as fotos do setor: até 3 do geral e até 2 por sala (no máximo 18), na ordem de envio. */
export function escolherFotosSetor(fotos: DiagnosisPhoto[], salas: { id: string; name: string }[]) {
  const ok = fotos.filter((f) => f.phase === "setor" && f.privacy_status === "ok" && !(f as { deleted_at?: string | null }).deleted_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const nomeSala = new Map(salas.map((s) => [s.id, s.name]));
  const geral = ok.filter((f) => !f.cycle_environment_id).slice(0, LIMITE_FOTOS.geral);
  const porSala = salas.flatMap((s) => ok.filter((f) => f.cycle_environment_id === s.id).slice(0, LIMITE_FOTOS.porSala));
  return [...geral, ...porSala].slice(0, LIMITE_FOTOS.maxSetor).map((f) => ({
    path: f.storage_path,
    legenda: [f.cycle_environment_id ? nomeSala.get(f.cycle_environment_id) ?? "Sala" : "Geral do setor", f.caption, dataBR(f.taken_on ?? f.created_at)]
      .filter(Boolean).join(" · "),
  }));
}

/** Escolhe as fotos-evidência dos itens NC/PC: até 2 por item, até 10 itens (NC antes de PC). */
export function escolherFotosNC(evid: Evidence[], itens: { id: string; code: string; status: string | null; sala?: string | null }[]) {
  const porItem = new Map<string, Evidence[]>();
  for (const e of evid) {
    if (e.kind !== "photo" || !e.storage_path || e.privacy_status !== "ok" || e.deleted_at) continue;
    porItem.set(e.response_id, [...(porItem.get(e.response_id) ?? []), e]);
  }
  return itens
    .filter((i) => (i.status === "NC" || i.status === "PC") && porItem.has(i.id))
    .sort((a, b) => (a.status === b.status ? a.code.localeCompare(b.code, "pt-BR", { numeric: true }) : a.status === "NC" ? -1 : 1))
    .slice(0, LIMITE_FOTOS.maxItens)
    .flatMap((i) => (porItem.get(i.id) ?? []).slice(0, LIMITE_FOTOS.porItem).map((e) => ({
      path: e.storage_path as string,
      legenda: [`${i.code} · ${i.status}`, i.sala || "Geral do setor", e.description, dataBR(e.created_at)].filter(Boolean).join(" · "),
    })));
}

/** Baixa e regrava em JPEG (lado maior até 800 px, qualidade 0,55). */
export async function comprimirParaPdf(path: string, ladoMax = 800, qualidade = 0.55): Promise<string | null> {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).download(path);
  if (error || !data) return null;
  try {
    const bmp = await createImageBitmap(data);
    const escala = Math.min(1, ladoMax / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * escala));
    canvas.height = Math.max(1, Math.round(bmp.height * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", qualidade);
  } catch {
    return null;
  }
}

/** Baixa e comprime as fotos escolhidas (até 4 ao mesmo tempo); as que falharem ficam de fora. */
export async function carregarFotos(escolhidas: { path: string; legenda: string }[]): Promise<FotoRelatorio[]> {
  const saida: (FotoRelatorio | null)[] = new Array(escolhidas.length).fill(null);
  let prox = 0;
  const trabalhar = async () => {
    while (prox < escolhidas.length) {
      const i = prox++;
      const url = await comprimirParaPdf(escolhidas[i].path);
      if (url) saida[i] = { dataUrl: url, legenda: escolhidas[i].legenda };
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, escolhidas.length) }, trabalhar));
  return saida.filter((f): f is FotoRelatorio => !!f);
}
