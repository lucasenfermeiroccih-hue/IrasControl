import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { rpc, useAcao, useNvh } from "../api";
import { Carregando, NvhShell } from "../components/NvhShell";
import { Falha, Selo, Texto, Vazio } from "../components/ui";
import { br } from "../lib/semana";

interface Caso { id: string; paciente: string | null; prontuario: string | null; setor: string | null; agravo: string; cid: string | null; data_notificacao: string; status: string; nota: string | null; ciente_em: string | null; retorno: string | null }

export default function CasosCcih() {
  const { hospitalId, pode, acesso } = useNvh();
  const casos = useQuery({ queryKey: ["nvh", hospitalId, "ccih"], enabled: !!acesso.data?.installed && (pode("ccih") || pode("view")), queryFn: () => rpc<Caso[]>("nvh_ccih_cases", { p_hospital: hospitalId }) });
  const [ret, setRet] = useState<Record<string, string>>({});
  const ciente = useAcao((id: string) => rpc("nvh_ccih_ack", { p_id: id, p_retorno: ret[id] ?? null }), "Ciência registrada");
  return (
    <NvhShell ccih titulo="Casos para a CCIH" descricao="Casos que o NVH compartilhou, com o recado e a ciência da CCIH">
      {casos.isError ? <Falha erro={casos.error as Error} tentar={() => casos.refetch()} /> : !casos.data ? <Carregando /> : !casos.data.length ? <Vazio titulo="Nenhum caso compartilhado" texto="Na ficha do SINAN, marque “Compartilhar o caso com a CCIH”." /> : (
        <ul className="space-y-2">{casos.data.map((c) => (
          <li key={c.id} className="space-y-2 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-medium">{c.agravo}{c.cid ? ` (${c.cid})` : ""}</p><p className="text-sm text-muted-foreground">{[c.paciente ?? "Sem paciente", c.prontuario && `pront. ${c.prontuario}`, c.setor, br(c.data_notificacao)].filter(Boolean).join(" · ")}</p></div>
              <div className="flex items-center gap-2"><Selo tom={c.ciente_em ? "verde" : "ambar"}>{c.ciente_em ? `Ciente ${br(c.ciente_em)}` : "Aguarda ciência"}</Selo>{pode("view") && <Button asChild size="sm" variant="ghost"><Link to={`/nvh/sinan/${c.id}`}>Ficha</Link></Button>}</div>
            </div>
            {c.nota && <p className="text-sm">NVH: {c.nota}</p>}
            {c.retorno && <p className="text-sm">CCIH: {c.retorno}</p>}
            {!c.ciente_em && pode("ccih") && <div className="flex gap-2"><Texto valor={ret[c.id]} placeholder="Retorno ao NVH (opcional)" onChange={(v) => setRet((r) => ({ ...r, [c.id]: v }))} /><Button disabled={ciente.isPending} onClick={() => ciente.mutate(c.id)}>Dar ciência</Button></div>}
          </li>))}</ul>)}
    </NvhShell>
  );
}
