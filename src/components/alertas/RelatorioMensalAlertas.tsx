import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useHospitalContext } from "@/hooks/useHospitalContext";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { AlertaClinico, OrigemAlerta, Tratativa } from "@/lib/alertasClinicos";
import { limitesDoMes, montarRelatorio, nomeDoMes, type DadosRelatorio } from "@/lib/relatorioAlertas";

const mesAtual = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const TELA: Record<OrigemAlerta, string> = {
  monitoramento: "Monitoramento de Pacientes",
  mapa: "Mapa de Precaução",
  dashboard: "Monitoramento de Pacientes",
};

/**
 * Escolhe o mês e baixa o PDF do relatório de alertas por setor. Os pendentes
 * (situação atual) só entram quando o mês escolhido é o atual.
 */
export function RelatorioMensalAlertas({ hospitalId, pendentes, origem, onGerado }: {
  hospitalId: string;
  pendentes: AlertaClinico[];
  origem: OrigemAlerta;
  onGerado?: () => void;
}) {
  const { hospitalName } = useHospitalContext();
  const [mes, setMes] = useState(mesAtual());
  const [gerando, setGerando] = useState(false);
  const [resumo, setResumo] = useState<DadosRelatorio | null>(null);
  const atual = mes === mesAtual();

  const gerar = async () => {
    if (!/^\d{4}-\d{2}$/.test(mes)) { toast.error("Escolha o mês do relatório"); return; }
    setGerando(true);
    try {
      const { inicio, fim } = limitesDoMes(mes);
      const linhas = await fetchAllRows<Tratativa>(() => supabase.from("alertas_tratativas" as never)
        .select("*").eq("hospital_id", hospitalId)
        .gte("created_at", inicio.toISOString()).lt("created_at", fim.toISOString())
        .order("created_at").order("id"));
      const dados = montarRelatorio(mes, linhas, atual ? pendentes : null);
      const { gerarPdfRelatorioAlertas } = await import("@/lib/relatorioAlertasPdf");
      const doc = await gerarPdfRelatorioAlertas(dados, { hospital: hospitalName, pendentesDe: TELA[origem] });
      doc.save(`alertas-clinicos-${mes}.pdf`);
      setResumo(dados);
      toast.success(`Relatório de ${nomeDoMes(mes)} baixado`);
      onGerado?.();
    } catch (e) {
      toast.error("Não foi possível gerar o relatório", { description: (e as Error)?.message });
    } finally {
      setGerando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="mes-relatorio">Mês</Label>
        <Input id="mes-relatorio" type="month" value={mes} max={mesAtual()} onChange={(e) => { setMes(e.target.value); setResumo(null); }} />
      </div>
      <ul className="space-y-1 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
        <li>• Resolvidos e vistos por <strong className="text-foreground">setor</strong>, tipo de alerta e gravidade</li>
        <li>• Equipe, condutas mais registradas e lista dos alertas críticos resolvidos</li>
        <li>• {atual
          ? <>Pendentes agora e <strong className="text-foreground">taxa de resolução</strong> ({TELA[origem]})</>
          : "Mês encerrado: sem pendentes (a situação da época não fica guardada)"}</li>
        <li>• Sem nomes de pacientes, pronto para a reunião da CCIH</li>
      </ul>
      {resumo && (
        <p className="rounded-xl border border-primary/30 bg-primary/[0.06] px-3 py-2 text-sm">
          {nomeDoMes(resumo.mes)}: <strong>{resumo.totais.resolvidos}</strong> resolvidos
          ({resumo.totais.porGravidade.alta} críticos), {resumo.totais.vistos} vistos, {resumo.totais.setores} setor(es).
        </p>
      )}
      <Button className="w-full gap-2" onClick={gerar} disabled={gerando}>
        {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
        {gerando ? "Gerando…" : "Baixar PDF"}
      </Button>
    </div>
  );
}
