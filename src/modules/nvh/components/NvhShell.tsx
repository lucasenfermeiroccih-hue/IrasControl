import { useEffect, useRef, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";
import { ErroTela } from "@/components/ErroTela";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { rpc, useAcao, useNvh } from "../api";
import { NVH_MENU } from "../navigation";

/** Moldura das telas do NVH: título, submenu, ativação e permissão. */
export function NvhShell({ titulo, descricao, acoes, children, ccih = false }: {
  titulo: string; descricao?: string; acoes?: ReactNode; children: ReactNode; /** tela que a CCIH também abre */ ccih?: boolean;
}) {
  const { hospitalId, acesso, pode } = useNvh();
  const { pathname } = useLocation();
  const ativar = useAcao(() => rpc("nvh_install", { p_hospital: hospitalId }), "Módulo NVH ativado");
  const abas = useRef<HTMLElement>(null);
  // no celular as abas rolam: a aba aberta fica sempre à vista
  useEffect(() => {
    const n = abas.current, a = n?.querySelector<HTMLElement>("[aria-current=page]");
    if (n && a) n.scrollLeft = a.offsetLeft - n.clientWidth / 2 + a.offsetWidth / 2;
  }, [pathname, acesso.data]);
  const soCcih = !pode("view") && pode("ccih");

  let corpo: ReactNode = children;
  if (acesso.isError) corpo = (
    <Aviso titulo="Não foi possível abrir o NVH" texto={(acesso.error as Error).message}><Button variant="outline" onClick={() => acesso.refetch()}>Tentar de novo</Button></Aviso>
  );
  else if (!acesso.data) corpo = <Carregando />;
  else if (!acesso.data.installed) corpo = (
    <Aviso titulo="O NVH não está ativo neste hospital" texto="O administrador do hospital ativa o módulo aqui ou pelo Marketplace.">
      {acesso.data.admin && <Button disabled={ativar.isPending} onClick={() => ativar.mutate(undefined as never)}>Ativar o módulo</Button>}
    </Aviso>
  );
  else if (!pode("view") && !(ccih && pode("ccih"))) corpo = <Aviso titulo="Sem acesso ao NVH" texto="Peça ao administrador a permissão “Ver o NVH” em Usuários e permissões." />;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-3 py-4 sm:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="label-mono text-[10px] text-muted-foreground">Núcleo de Vigilância Hospitalar</p>
          <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{titulo}</h1>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {corpo === children && acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </header>
      <nav ref={abas} aria-label="Seções do NVH" className="relative -mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 sm:w-auto sm:flex-wrap rounded-xl border bg-muted/40 p-1">
          {NVH_MENU.filter((m) => !soCcih || m.url === "/nvh/ccih").map((m) => (
            <NavLink key={m.url} to={m.url} end={m.url === "/nvh"} className={({ isActive }) => cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors",
              isActive ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {m.title.replace(" NVH", "")}
            </NavLink>
          ))}
        </div>
      </nav>
      <ErroTela chave={pathname}>{corpo}</ErroTela>
    </div>
  );
}

function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <Card className="mx-auto max-w-xl"><CardContent className="space-y-3 p-6 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="text-sm text-muted-foreground">{texto}</p>
      {children}
    </CardContent></Card>
  );
}
export const Carregando = () => <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" /></div>;
