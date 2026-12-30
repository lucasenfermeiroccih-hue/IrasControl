import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { gravarConfig, useAcao, useCarimbo, useConfig, useNvh } from "../api";
import { CarimboForm } from "../components/CarimboForm";
import { Carregando, NvhShell } from "../components/NvhShell";
import { ibgeDe, MUNICIPIOS } from "../components/PacienteDialog";
import { CampoForm, Lista, Texto } from "../components/ui";
import { UFS } from "../lib/listas";
import type { Config } from "../types";

export default function Configuracoes() {
  const { hospitalId, hospitalName, pode } = useNvh();
  const cfg = useConfig(), car = useCarimbo();
  const [c, setC] = useState<Partial<Config>>({});
  useEffect(() => { if (cfg.data !== undefined) setC(cfg.data ?? { unidade: hospitalName, uf: "RJ" }); }, [cfg.data, hospitalName]);
  const salvarC = useAcao(() => gravarConfig({ hospital_id: hospitalId!, unidade: c.unidade || null, cnes: c.cnes || null, uf: c.uf || "RJ", municipio: c.municipio || null, municipio_ibge: ibgeDe(c.municipio) ?? c.municipio_ibge ?? null, email: c.email || null, gal_url: c.gal_url?.trim() || null }), "Dados da unidade salvos");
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
          <CarimboForm atual={car.data} />
        </section>}
      </div>}
    </NvhShell>
  );
}
