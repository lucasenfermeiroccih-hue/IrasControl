import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuthReady } from "@/hooks/useAuthReady";
import { gravarCarimbo, gravarConfig, useAcao, useCarimbo, useConfig, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { ibgeDe, MUNICIPIOS } from "../components/PacienteDialog";
import { CampoForm, Lista, Texto } from "../components/ui";
import { UFS } from "../lib/listas";
import type { Carimbo, Config } from "../types";

/** Reduz a foto do carimbo e devolve PNG (mantém fundo transparente). */
async function lerImagem(arq: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(arq.type)) throw new Error("Use uma imagem PNG ou JPG");
  const bmp = await createImageBitmap(arq);
  for (const max of [600, 420, 300]) {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const u = c.toDataURL("image/png"); if (u.length <= 390_000) return u;
  }
  throw new Error("Imagem muito pesada: recorte só o carimbo");
}

export default function Configuracoes() {
  const { hospitalId, hospitalName, pode } = useNvh();
  const { user } = useAuthReady();
  const cfg = useConfig(), car = useCarimbo();
  const [c, setC] = useState<Partial<Config>>({}), [k, setK] = useState<Carimbo>({ nome: "", funcao: "", registro: null, imagem: null });
  useEffect(() => { if (cfg.data !== undefined) setC(cfg.data ?? { unidade: hospitalName, uf: "RJ" }); }, [cfg.data, hospitalName]);
  useEffect(() => { if (car.data) setK(car.data); }, [car.data]);
  const salvarC = useAcao(() => gravarConfig({ hospital_id: hospitalId!, unidade: c.unidade || null, cnes: c.cnes || null, uf: c.uf || "RJ", municipio: c.municipio || null, municipio_ibge: ibgeDe(c.municipio) ?? c.municipio_ibge ?? null, email: c.email || null, gal_url: c.gal_url?.trim() || null }), "Dados da unidade salvos");
  const salvarK = useAcao(() => gravarCarimbo(hospitalId!, user!.id, { nome: k.nome.trim(), funcao: k.funcao.trim(), registro: k.registro?.trim() || null, imagem: k.imagem }), "Carimbo salvo");
  const foto = useAcao(async (a: File) => { const imagem = await lerImagem(a); setK((x) => ({ ...x, imagem })); });
  const adm = pode("admin");
  const cnesRuim = !!c.cnes && !/^\d{7}$/.test(c.cnes), urlRuim = !!c.gal_url && !/^https?:\/\//.test(c.gal_url);
  return (
    <NvhShell titulo="Configurações" descricao="Dados que saem em toda ficha">
      {cfg.isLoading || car.isLoading ? <Carregando /> : <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Unidade notificadora</h2>
          <CampoForm rotulo="Nome da unidade" para="c-un"><Texto id="c-un" valor={c.unidade} disabled={!adm} onChange={(v) => setC({ ...c, unidade: v })} /></CampoForm>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm rotulo="CNES" para="c-cn" dica={cnesRuim ? "O CNES tem 7 números" : undefined}><Texto id="c-cn" inputMode="numeric" valor={c.cnes} disabled={!adm} onChange={(v) => setC({ ...c, cnes: v.replace(/\D/g, "") })} /></CampoForm>
            <CampoForm rotulo="UF" para="c-uf"><Lista id="c-uf" valor={c.uf} opcoes={UFS} disabled={!adm} onChange={(v) => setC({ ...c, uf: v, municipio: null })} /></CampoForm>
          </div>
          <CampoForm rotulo="Município" para="c-mu">{c.uf === "RJ" ? <Lista id="c-mu" valor={c.municipio} opcoes={MUNICIPIOS.map(([m]) => [m, m] as [string, string])} disabled={!adm} onChange={(v) => setC({ ...c, municipio: v })} /> : <Texto id="c-mu" valor={c.municipio} disabled={!adm} onChange={(v) => setC({ ...c, municipio: v })} />}</CampoForm>
          <CampoForm rotulo="E-mail do núcleo" para="c-em"><Texto id="c-em" tipo="email" valor={c.email} disabled={!adm} onChange={(v) => setC({ ...c, email: v })} /></CampoForm>
          <CampoForm rotulo="Endereço do GAL" para="c-ga" dica={urlRuim ? "Comece com https://" : "Cole o endereço que o núcleo usa: cria o botão “Abrir o GAL”"}><Texto id="c-ga" valor={c.gal_url} disabled={!adm} onChange={(v) => setC({ ...c, gal_url: v })} /></CampoForm>
          {adm ? <Button disabled={cnesRuim || urlRuim || salvarC.isPending} onClick={() => salvarC.mutate(undefined as never)}>Salvar unidade</Button> : <p className="text-xs text-muted-foreground">Só quem configura o NVH altera estes dados.</p>}
        </section>
        {pode("edit") && <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Meu carimbo</h2>
          <p className="text-sm text-muted-foreground">Só você vê e usa o seu carimbo. Ele é uma imagem na ficha impressa e não substitui a assinatura digital ICP-Brasil.</p>
          <CampoForm rotulo="Nome *" para="k-no"><Texto id="k-no" valor={k.nome} onChange={(v) => setK({ ...k, nome: v })} /></CampoForm>
          <div className="grid gap-3 sm:grid-cols-2"><CampoForm rotulo="Função *" para="k-fu"><Texto id="k-fu" valor={k.funcao} onChange={(v) => setK({ ...k, funcao: v })} /></CampoForm><CampoForm rotulo="Registro" para="k-rg"><Texto id="k-rg" valor={k.registro} placeholder="Ex.: COREN-RJ 000000" onChange={(v) => setK({ ...k, registro: v })} /></CampoForm></div>
          <CampoForm rotulo="Imagem do carimbo" para="k-im" dica="PNG com fundo transparente fica melhor. Sem imagem, sai nome, função e registro."><input id="k-im" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" onChange={(e) => { const a = e.target.files?.[0]; if (a) foto.mutate(a); e.target.value = ""; }} /></CampoForm>
          {k.imagem && <div className="flex items-end gap-2"><img src={k.imagem} alt="Prévia do carimbo" className="max-h-28 rounded border bg-white p-2" /><Button size="sm" variant="ghost" onClick={() => setK({ ...k, imagem: null })}>Remover</Button></div>}
          <Button disabled={k.nome.trim().length < 3 || !k.funcao.trim() || !user || salvarK.isPending} onClick={() => salvarK.mutate(undefined as never)}>Salvar carimbo</Button>
        </section>}
      </div>}
    </NvhShell>
  );
}
