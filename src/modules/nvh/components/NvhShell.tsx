import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { ErroTela } from "@/components/ErroTela";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { rpc, useAcao, useNvh } from "../api";

/** Moldura das telas do NVH: título, ativação e permissão. */
export function NvhShell({ titulo, descricao, acoes, children, ccih = false, painel = false }: {
  titulo: string; descricao?: string; acoes?: ReactNode; children: ReactNode; /** tela que a CCIH também abre */ ccih?: boolean; /** tela só de números, que a direção também abre */ painel?: boolean;
}) {
  const { hospitalId, acesso, pode } = useNvh();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const temAnterior = (window.history.state?.idx ?? 0) > 0; // aberta por link direto, volta para o painel
  const ativar = useAcao(() => rpc("nvh_install", { p_hospital: hospitalId }), "Módulo NVH ativado");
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
  else if (!pode("view") && !(ccih && pode("ccih")) && !(painel && pode("painel"))) corpo = <Aviso titulo={pode("painel") ? "Esta tela é do núcleo" : "Sem acesso ao NVH"} texto={pode("painel") ? "Seu acesso é aos painéis, só com números." : `Peça ao administrador a permissão “${painel ? "Ver os painéis do NVH" : "Ver o NVH"}” em Permissões.`}>
    {pode("painel") && <Button asChild><Link to="/nvh">Abrir os painéis</Link></Button>}{soCcih && <Button asChild variant="outline"><Link to="/nvh/ccih">Abrir os casos para a CCIH</Link></Button>}</Aviso>;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-3 py-4 sm:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          {(temAnterior || pathname !== "/nvh") && <Button data-voltar variant="outline" size="icon" className="shrink-0" aria-label="Voltar à página anterior" title="Voltar à página anterior" onClick={() => (temAnterior ? nav(-1) : nav("/nvh"))}><ArrowLeft className="h-4 w-4" /></Button>}
          <div className="min-w-0">
          <p className="label-mono text-[10px] text-muted-foreground">Núcleo de Vigilância Hospitalar</p>
          <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{titulo}</h1>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
          </div>
        </div>
        {corpo === children && acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </header>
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
