import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ErroTela } from "@/components/ErroTela";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, CloudOff, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CYCLE_STATUS_LABEL } from "../constants";
import { SUBMENU } from "../navigation";
import { installModule } from "../api";
import { useAccess, useCurrentCycle, useDiagContext, useSyncStatus } from "../hooks/useDiagnosis";


/** Selo de sincronização da coleta offline. */
export function SyncBadge({ compacto = false }: { compacto?: boolean }) {
  const s = useSyncStatus();
  const problema = s.errors + s.conflicts;
  let texto = "Tudo salvo";
  let cor = "text-emerald-700 dark:text-emerald-300 border-emerald-600/30";
  if (!s.online) { texto = s.pending ? `Offline · ${s.pending} na fila` : "Offline"; cor = "text-amber-700 dark:text-amber-300 border-amber-600/40"; }
  else if (s.pending) { texto = `${s.pending} pendente(s)`; cor = "text-sky-700 dark:text-sky-300 border-sky-600/40"; }
  if (problema) { texto = `${problema} com erro/conflito`; cor = "text-rose-700 dark:text-rose-300 border-rose-600/40"; }
  return (
    <button type="button" onClick={() => void s.sincronizar()} title={s.lastSyncAt ? `Última sincronização: ${new Date(s.lastSyncAt).toLocaleTimeString("pt-BR")}` : "Sincronizar agora"}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", cor)}>
      {!s.online ? <CloudOff className="h-3.5 w-3.5" /> : s.pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
      {!compacto && texto}
    </button>
  );
}

export function CycleSelector() {
  const { cycles, cycleId, escolher } = useCurrentCycle();
  if (cycles.length === 0) return null;
  return (
    <Select value={cycleId ?? undefined} onValueChange={escolher}>
      <SelectTrigger className="h-9 w-full sm:w-72" aria-label="Ciclo"><SelectValue placeholder="Escolha o ciclo" /></SelectTrigger>
      <SelectContent>
        {cycles.map((c) => (
          <SelectItem key={c.id} value={c.id}>{c.code} · {c.name} ({CYCLE_STATUS_LABEL[c.status] ?? c.status})</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Moldura comum das telas do módulo: título, ciclo em foco, sincronização,
 * submenu e a barreira de instalação/permissão.
 */
export function ModuleShell({ titulo, descricao, acoes, children, semCiclo = false, largura = "max-w-7xl" }: {
  titulo: string; descricao?: string; acoes?: ReactNode; children: ReactNode; semCiclo?: boolean; largura?: string;
}) {
  const { hospitalId } = useDiagContext();
  const location = useLocation();
  const { access, isLoading, refetch } = useAccess();
  const qc = useQueryClient();

  const conteudo = (() => {
    if (!hospitalId || isLoading) {
      return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
    }
    if (access && !access.installed) {
      return (
        <Card className="mx-auto max-w-xl">
          <CardContent className="space-y-3 p-6 text-center">
            <ClipboardCheck className="mx-auto h-10 w-10 text-primary" />
            <h2 className="text-lg font-semibold">Diagnóstico Situacional não está ativo neste hospital</h2>
            <p className="text-sm text-muted-foreground">
              O administrador do hospital ativa o módulo (também pelo Marketplace). Os dados ficam isolados por hospital.
            </p>
            {access.admin && (
              <Button onClick={async () => {
                try {
                  await installModule(hospitalId);
                  await refetch();
                  await qc.invalidateQueries({ queryKey: ["diag"] });
                  toast.success("Módulo ativado");
                } catch (e) { toast.error("Não foi possível ativar", { description: (e as Error).message }); }
              }}>Ativar o módulo</Button>
            )}
          </CardContent>
        </Card>
      );
    }
    if (access && !access.permissions.includes("diagnosis.view")) {
      return (
        <Card className="mx-auto max-w-xl"><CardContent className="space-y-2 p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="text-lg font-semibold">Sem acesso ao Diagnóstico Situacional</h2>
          <p className="text-sm text-muted-foreground">Peça ao coordenador para incluir você na equipe de um ciclo.</p>
        </CardContent></Card>
      );
    }
    return children;
  })();

  return (
    <div className={cn("mx-auto w-full space-y-4 px-3 py-4 sm:px-6", largura)}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="label-mono text-[10px] text-muted-foreground">Diagnóstico Situacional</p>
          <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{titulo}</h1>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!semCiclo && <CycleSelector />}
          <SyncBadge />
          {acoes}
        </div>
      </header>
      <nav aria-label="Seções do Diagnóstico Situacional" className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-xl border bg-muted/40 p-1">
          {SUBMENU.map((s) => (
            <NavLink key={s.to} to={s.to} end={s.fim}
              className={({ isActive }) => cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors",
                isActive ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {s.rotulo}
            </NavLink>
          ))}
        </div>
      </nav>
      <ErroTela chave={location.pathname}>{conteudo}</ErroTela>
    </div>
  );
}

export function EstadoVazio({ icone: Icone = ClipboardCheck, titulo, texto, acao }: {
  icone?: React.ElementType; titulo: string; texto?: string; acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed p-8 text-center">
      <Icone className="h-8 w-8 text-muted-foreground" />
      <p className="font-medium">{titulo}</p>
      {texto && <p className="max-w-md text-sm text-muted-foreground">{texto}</p>}
      {acao}
    </div>
  );
}
