import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuthReady } from "@/hooks/useAuthReady";
import { gravarCarimbo, useAcao, useNvh } from "../api";
import { prepararCarimbo } from "../lib/carimbo";
import type { Carimbo } from "../types";
import { CampoForm, Texto } from "./ui";

/** Cadastro do carimbo de quem está logado, com foto. Usado em Configurações e na própria ficha. */
export function CarimboForm({ atual, botao = "Salvar carimbo", aoSalvar }: { atual: Carimbo | null | undefined; botao?: string; aoSalvar?: () => void }) {
  const { hospitalId } = useNvh();
  const { user } = useAuthReady();
  const [k, setK] = useState<Carimbo>(atual ?? { nome: "", funcao: "", registro: null, imagem: null });
  const [foto, setFoto] = useState<{ arq: Blob; giro: number; limpar: boolean } | null>(null);
  const [lendo, setLendo] = useState(false);
  const camera = useRef<HTMLInputElement>(null), galeria = useRef<HTMLInputElement>(null);
  useEffect(() => { if (atual) setK(atual); }, [atual]);
  const salvar = useAcao(() => gravarCarimbo(hospitalId!, user!.id, { nome: k.nome.trim(), funcao: k.funcao.trim(), registro: k.registro?.trim() || null, imagem: k.imagem }), "Carimbo salvo");
  const ler = async (f: { arq: Blob; giro: number; limpar: boolean }) => {
    setLendo(true);
    try { const imagem = await prepararCarimbo(f.arq, f); setK((x) => ({ ...x, imagem })); setFoto(f); }
    catch (e) { toast.error("Não foi possível usar a foto", { description: (e as Error).message }); }
    finally { setLendo(false); }
  };
  const escolher = (e: React.ChangeEvent<HTMLInputElement>) => { const arq = e.target.files?.[0]; if (arq) void ler({ arq, giro: 0, limpar: true }); e.target.value = ""; };
  return (
    <div className="space-y-3">
      <CampoForm rotulo="Nome *" para="k-no"><Texto id="k-no" valor={k.nome} onChange={(v) => setK({ ...k, nome: v })} /></CampoForm>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoForm rotulo="Função *" para="k-fu"><Texto id="k-fu" valor={k.funcao} onChange={(v) => setK({ ...k, funcao: v })} /></CampoForm>
        <CampoForm rotulo="Registro" para="k-rg"><Texto id="k-rg" valor={k.registro} placeholder="Ex.: COREN-RJ 000000" onChange={(v) => setK({ ...k, registro: v })} /></CampoForm>
      </div>
      <div className="space-y-2 rounded-lg border border-dashed p-3">
        <p className="text-xs font-medium">Foto do carimbo</p>
        <p className="text-xs text-muted-foreground">Carimbe uma folha branca, assine por cima se quiser e fotografe de perto, só o papel. O fundo sai sozinho. Sem foto, sai nome, função e registro.</p>
        {k.imagem && <img src={k.imagem} alt="Prévia do carimbo" className="max-h-32 max-w-full rounded border bg-white p-2" />}
        {/* só o celular abre a câmera por aqui; no computador o botão seria igual ao de escolher */}
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Câmera" onChange={escolher} />
        <input ref={galeria} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Arquivo de foto" onChange={escolher} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={lendo} className="hidden [@media(pointer:coarse)]:inline-flex" onClick={() => camera.current?.click()}><Camera className="mr-1 h-4 w-4" />Tirar foto</Button>
          <Button type="button" variant="outline" disabled={lendo} onClick={() => galeria.current?.click()}><ImageUp className="mr-1 h-4 w-4" />Escolher foto</Button>
          {foto && k.imagem && <Button type="button" variant="ghost" disabled={lendo} onClick={() => void ler({ ...foto, giro: (foto.giro + 1) % 4 })}><RotateCw className="mr-1 h-4 w-4" />Girar</Button>}
          {k.imagem && <Button type="button" variant="ghost" disabled={lendo} onClick={() => { setFoto(null); setK({ ...k, imagem: null }); }}>Remover</Button>}
        </div>
        {foto && k.imagem && <label className="flex items-center gap-2 text-sm"><Checkbox checked={foto.limpar} disabled={lendo} onCheckedChange={(v) => void ler({ ...foto, limpar: v === true })} />Tirar o fundo do papel</label>}
      </div>
      <Button disabled={k.nome.trim().length < 3 || !k.funcao.trim() || !user || lendo || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: () => aoSalvar?.() })}>{botao}</Button>
    </div>
  );
}
