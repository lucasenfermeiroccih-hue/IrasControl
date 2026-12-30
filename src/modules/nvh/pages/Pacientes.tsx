import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLista, useNvh, usePacientes } from "../api";
import { NvhShell, Carregando } from "../components/NvhShell";
import { PacienteDialog } from "../components/PacienteDialog";
import { Falha, useParcial, Vazio } from "../components/ui";
import { br } from "../lib/semana";
import { idadeTexto } from "../lib/gal";
import { normalizar } from "../lib/sinan";
import type { Paciente } from "../types";

export default function Pacientes() {
  const { pode } = useNvh();
  const pac = usePacientes();
  const { data: nots = [] } = useLista("nvh_notifications");
  const { data: ams = [] } = useLista("nvh_samples");
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "";
  const [ed, setEd] = useState<Paciente | null | undefined>();
  const conta = useMemo(() => {
    const m = new Map<string, [number, number]>();
    for (const n of nots) if (n.patient_id && n.status !== "cancelada") { const c = m.get(n.patient_id) ?? [0, 0]; m.set(n.patient_id, [c[0] + 1, c[1]]); }
    for (const a of ams) if (!a.cancelada) { const c = m.get(a.patient_id) ?? [0, 0]; m.set(a.patient_id, [c[0], c[1] + 1]); }
    return m;
  }, [nots, ams]);
  const lista = useMemo(() => {
    const t = normalizar(q);
    return (pac.data ?? []).filter((p) => !t || normalizar([p.nome, p.prontuario, p.cns, p.mae].join(" ")).includes(t));
  }, [pac.data, q]);
  const { visiveis, mais } = useParcial(lista);
  return (
    <NvhShell titulo="Pacientes" descricao="Cadastro único: preenche SINAN, GAL e trânsito" acoes={pode("edit") && <Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Novo paciente</Button>}>
      <Input aria-label="Buscar paciente" placeholder="Buscar por nome, prontuário, cartão SUS ou mãe" value={q} onChange={(e) => setSp(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
      {pac.isError ? <Falha erro={pac.error as Error} tentar={() => pac.refetch()} /> : pac.isLoading ? <Carregando /> : lista.length === 0
        ? <Vazio titulo={q ? "Nenhum paciente encontrado" : "Nenhum paciente cadastrado"} texto="Cadastre aqui, na ficha do SINAN ou colando a planilha do GAL." />
        : (
          <ul className="divide-y rounded-xl border bg-card">
            {visiveis.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.nome}</p>
                  <p className="text-xs text-muted-foreground">{[p.prontuario && `pront. ${p.prontuario}`, p.nascimento ? `nasc. ${br(p.nascimento)}` : idadeTexto(p) && `idade ${idadeTexto(p)}`, p.municipio].filter(Boolean).join(" · ") || "Cadastro incompleto"}</p>
                </div>
                <div className="flex items-center gap-1 text-sm">
                  <Button asChild size="sm" variant="ghost"><Link to={`/nvh/fichas?q=${encodeURIComponent(p.nome)}`}>{conta.get(p.id)?.[0] ?? 0} SINAN</Link></Button>
                  <Button asChild size="sm" variant="ghost"><Link to={`/nvh/gal?q=${encodeURIComponent(p.nome)}`}>{conta.get(p.id)?.[1] ?? 0} {conta.get(p.id)?.[1] === 1 ? "exame" : "exames"}</Link></Button>
                  {pode("edit") && <><Button asChild size="sm" variant="outline"><Link to={`/nvh/sinan/nova?paciente=${p.id}`}>Notificar</Link></Button><Button size="sm" variant="outline" onClick={() => setEd(p)}>Editar</Button></>}
                </div>
              </li>
            ))}
          </ul>
        )}
      {mais}
      <PacienteDialog aberto={ed !== undefined} paciente={ed} onFechar={() => setEd(undefined)} />
    </NvhShell>
  );
}
