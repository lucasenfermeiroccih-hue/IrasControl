import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarRange, ChevronRight, ClipboardCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModuleShell, EstadoVazio } from "../components/ModuleShell";
import { CycleStatusBadge } from "../components/Badges";
import { useAccess, useCycles, useDiagContext } from "../hooks/useDiagnosis";
import { listTemplates, tabela, lista } from "../api";
import { BASE_ROUTE } from "../constants";

const data = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "—");

export default function Ciclos() {
  const navigate = useNavigate();
  const { hospitalId } = useDiagContext();
  const { pode } = useAccess();
  const cycles = useCycles();
  const templates = useQuery({ queryKey: ["diag", "templates"], queryFn: listTemplates });
  const setores = useQuery({
    queryKey: ["diag", "sector-count", hospitalId],
    enabled: !!hospitalId,
    queryFn: () => lista<{ cycle_id: string }>(tabela("diagnosis_cycle_sectors").select("cycle_id").eq("hospital_id", hospitalId)),
  });
  const contagem = new Map<string, number>();
  for (const s of setores.data ?? []) contagem.set(s.cycle_id, (contagem.get(s.cycle_id) ?? 0) + 1);
  const modelo = new Map((templates.data ?? []).map((t) => [t.id, t]));
  const lista_ = cycles.data ?? [];

  return (
    <ModuleShell titulo="Ciclos" descricao="Cada ciclo congela a versão do modelo e os requisitos no momento da ativação." semCiclo
      acoes={pode("diagnosis.cycles.create") && (
        <Button size="sm" className="gap-1.5" onClick={() => navigate(`${BASE_ROUTE}/ciclos/novo`)}>
          <Plus className="h-4 w-4" /> Novo ciclo
        </Button>
      )}>
      {cycles.isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Carregando ciclos…</p>
      ) : lista_.length === 0 ? (
        <EstadoVazio icone={ClipboardCheck} titulo="Nenhum ciclo ainda"
          texto="Crie o primeiro ciclo escolhendo o modelo, os setores, a equipe e o cronograma."
          acao={pode("diagnosis.cycles.create") && (
            <Button size="sm" onClick={() => navigate(`${BASE_ROUTE}/ciclos/novo`)}>Criar ciclo</Button>
          )} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {lista_.map((c) => {
            const t = modelo.get(c.template_id);
            return (
              <Link key={c.id} to={`${BASE_ROUTE}/ciclos/${c.id}`} className="group">
                <Card className="h-full transition-colors group-hover:border-primary/50">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-muted-foreground">{c.code}</p>
                        <p className="truncate font-semibold">{c.name}</p>
                      </div>
                      <CycleStatusBadge status={c.status} />
                    </div>
                    {c.objective && <p className="line-clamp-2 text-sm text-muted-foreground">{c.objective}</p>}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><CalendarRange className="h-3.5 w-3.5" />{data(c.starts_on)} – {data(c.ends_on)}</span>
                      <Badge variant="outline">{contagem.get(c.id) ?? 0} setor(es)</Badge>
                      {t && <Badge variant="outline">{t.code} v{t.version}</Badge>}
                      <ChevronRight className="ml-auto h-4 w-4 opacity-50 group-hover:opacity-100" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </ModuleShell>
  );
}
