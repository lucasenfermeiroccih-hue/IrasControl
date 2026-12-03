import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, KeyRound, Loader2, Save, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ModuleShell } from "../components/ModuleShell";
import { useAccess, useDiagContext, useInstallation } from "../hooks/useDiagnosis";
import { updateSettings } from "../api";
import { ROLE_LABEL } from "../constants";
import { LIMITES_PADRAO, NIVEIS, maturidade, type LimitesMaturidade } from "../calculations/maturity";

/** O que cada papel do ciclo pode fazer (espelho de diagnosis_role_grants no servidor). */
const PAPEIS: { papel: keyof typeof ROLE_LABEL; pode: string[] }[] = [
  { papel: "admin", pode: ["Tudo no hospital: instalar, modelos, ciclos, encerrar e reabrir"] },
  { papel: "coordinator", pode: ["Gerenciar o ciclo e a equipe", "Coletar e anexar evidências", "Revisar", "Riscos e planos", "Exportar relatórios", "Encerrar o ciclo"] },
  { papel: "evaluator", pode: ["Coletar e anexar evidências só no setor atribuído", "Registrar riscos do setor", "Ver relatórios"] },
  { papel: "reviewer", pode: ["Aprovar, devolver e reclassificar respostas (com justificativa)", "Decidir privacidade das evidências", "Riscos e planos", "Exportar relatórios"] },
  { papel: "manager", pode: ["Validar o próprio setor (aceite, contestação, pendência)", "Ciência formal de P0", "Planos de ação do setor"] },
  { papel: "reader", pode: ["Ler painel e relatórios", "Exportar relatórios"] },
];

const pctParaTexto = (v: number) => String(Math.round(v * 100));

export default function Configuracoes() {
  const qc = useQueryClient();
  const { hospitalId } = useDiagContext();
  const { access } = useAccess();
  const inst = useInstallation();
  const admin = !!access?.admin;

  const [membrosVeem, setMembrosVeem] = useState(true);
  const [maxMb, setMaxMb] = useState(10);
  const [lim, setLim] = useState<LimitesMaturidade>(LIMITES_PADRAO);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!inst.data) return;
    setMembrosVeem(inst.settings.members_can_view !== false);
    setMaxMb(inst.maxMb);
    setLim(inst.limites);
  }, [inst.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const exemplo = maturidade({ conformidade: lim.gerenciado.conformidade, evidencia: lim.gerenciado.evidencia, p0Abertos: 0, p1Abertos: 0,
    eficaciaAcoes: lim.gerenciado.eficaciaAcoes, conformidadeAnterior: lim.gerenciado.conformidade - lim.otimizado.ganhoMinimoPp / 100 }, lim);

  const erro = (() => {
    if (!Number.isInteger(maxMb) || maxMb < 1 || maxMb > 50) return "Limite de evidência entre 1 e 50 MB.";
    if (!(lim.basico.conformidade <= lim.padronizado.conformidade && lim.padronizado.conformidade <= lim.gerenciado.conformidade)) return "A conformidade exigida deve crescer de um nível para o outro.";
    if (!(lim.basico.evidencia <= lim.padronizado.evidencia && lim.padronizado.evidencia <= lim.gerenciado.evidencia)) return "A evidência exigida deve crescer de um nível para o outro.";
    const todos = [lim.basico.conformidade, lim.basico.evidencia, lim.padronizado.conformidade, lim.padronizado.evidencia,
      lim.gerenciado.conformidade, lim.gerenciado.evidencia, lim.gerenciado.eficaciaAcoes];
    if (todos.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return "Percentuais entre 0 e 100.";
    if (!Number.isFinite(lim.otimizado.ganhoMinimoPp) || lim.otimizado.ganhoMinimoPp < 0) return "Ganho mínimo não pode ser negativo.";
    return null;
  })();

  const salvar = async () => {
    if (!hospitalId || !admin) return;
    if (erro) { toast.error(erro); return; }
    setSalvando(true);
    try {
      await updateSettings(hospitalId, { ...inst.settings, members_can_view: membrosVeem, evidence_max_mb: maxMb, maturity: lim });
      toast.success("Configurações salvas");
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) { toast.error("Não foi possível salvar", { description: (e as Error).message }); }
    finally { setSalvando(false); }
  };

  const campoPct = (rotulo: string, valor: number, set: (v: number) => void, id: string) => (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{rotulo}</Label>
      <div className="flex items-center gap-1">
        <Input id={id} type="number" min={0} max={100} className="h-8" disabled={!admin} value={pctParaTexto(valor)}
          onChange={(e) => set(Number(e.target.value) / 100)} />
        <span className="text-xs text-muted-foreground">%</span>
      </div>
    </div>
  );

  return (
    <ModuleShell titulo="Configurações" semCiclo largura="max-w-4xl"
      descricao={admin ? "Valem para todos os ciclos deste hospital." : "Somente o administrador do hospital altera estas configurações."}
      acoes={admin && (
        <Button size="sm" className="gap-1.5" onClick={() => void salvar()} disabled={salvando || !!erro}>
          {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar
        </Button>
      )}>
      {erro && admin && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">{erro}</p>}

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Acesso e evidências</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Label htmlFor="membros">Membros do hospital podem ver os resultados</Label>
              <p className="text-xs text-muted-foreground">Ligado: qualquer usuário vinculado ao hospital lê ciclos, painel e relatórios. Desligado: só quem está na equipe do ciclo; avaliador e gestor veem apenas o próprio setor.</p>
            </div>
            <Switch id="membros" checked={membrosVeem} disabled={!admin} onCheckedChange={setMembrosVeem} />
          </div>
          <div className="max-w-xs space-y-1">
            <Label htmlFor="maxmb">Tamanho máximo de cada evidência (MB)</Label>
            <Input id="maxmb" type="number" min={1} max={50} disabled={!admin} value={maxMb} onChange={(e) => setMaxMb(Number(e.target.value))} />
            <p className="text-xs text-muted-foreground">O servidor confere o limite (o bucket aceita até 10 MB por arquivo).</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Maturidade (5 níveis)</CardTitle>
          <CardDescription>Cada nível exige todos os critérios dele e dos anteriores. A fórmula é a mesma do painel e dos relatórios.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">2 · Básico</p>
              {campoPct("Conformidade mínima", lim.basico.conformidade, (v) => setLim({ ...lim, basico: { ...lim.basico, conformidade: v } }), "b-c")}
              {campoPct("Evidência mínima", lim.basico.evidencia, (v) => setLim({ ...lim, basico: { ...lim.basico, evidencia: v } }), "b-e")}</div>
            <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">3 · Padronizado</p>
              {campoPct("Conformidade mínima", lim.padronizado.conformidade, (v) => setLim({ ...lim, padronizado: { ...lim.padronizado, conformidade: v } }), "p-c")}
              {campoPct("Evidência mínima", lim.padronizado.evidencia, (v) => setLim({ ...lim, padronizado: { ...lim.padronizado, evidencia: v } }), "p-e")}
              <p className="text-xs text-muted-foreground">+ nenhum P0 aberto</p></div>
            <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">4 · Gerenciado</p>
              {campoPct("Conformidade mínima", lim.gerenciado.conformidade, (v) => setLim({ ...lim, gerenciado: { ...lim.gerenciado, conformidade: v } }), "g-c")}
              {campoPct("Evidência mínima", lim.gerenciado.evidencia, (v) => setLim({ ...lim, gerenciado: { ...lim.gerenciado, evidencia: v } }), "g-e")}
              {campoPct("Ações eficazes (das verificadas)", lim.gerenciado.eficaciaAcoes, (v) => setLim({ ...lim, gerenciado: { ...lim.gerenciado, eficaciaAcoes: v } }), "g-a")}
              <p className="text-xs text-muted-foreground">+ nenhum P0 ou P1 aberto</p></div>
          </div>
          <div className="max-w-xs space-y-1">
            <Label htmlFor="o-g">5 · Otimizado: melhora mínima sobre o ciclo anterior (pontos percentuais)</Label>
            <Input id="o-g" type="number" min={0} disabled={!admin} value={lim.otimizado.ganhoMinimoPp}
              onChange={(e) => setLim({ ...lim, otimizado: { ganhoMinimoPp: Number(e.target.value) } })} />
          </div>
          <div className="rounded-xl bg-muted/40 p-3 text-sm">
            <p className="mb-2 font-medium">Critérios em vigor</p>
            <ol className="space-y-1">
              <li><Badge variant="outline">1</Badge> {NIVEIS[0].nome}: ponto de partida (não atende ao nível 2)</li>
              {[2, 3, 4, 5].map((n) => (
                <li key={n}><Badge variant="outline">{n}</Badge> {NIVEIS[n - 1].nome}: {exemplo.criterios.filter((c) => c.nivel === n).map((c) => c.descricao).join(" · ")}</li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">P0 aberto mantém o setor no máximo no nível 2, mesmo com nota alta.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" />Papéis</CardTitle>
          <CardDescription>Atribuídos por ciclo na equipe. O servidor confere cada gravação; esconder botão não é a barreira.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            {PAPEIS.map((p) => (
              <div key={p.papel} className="rounded-xl border p-3 text-sm">
                <p className="font-medium">{ROLE_LABEL[p.papel]}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{p.pode.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">As 15 permissões <code className="text-xs">diagnosis.*</code> também estão no catálogo de permissões.</span>
            {admin && <Button asChild size="sm" variant="outline"><Link to="/admin/permissoes">Abrir permissões de usuários</Link></Button>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" />Privacidade</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>O diagnóstico avalia estrutura e processos. <strong>Não registre</strong> nome de paciente, prontuário, telefone, diagnóstico individual, pulseira, tela clínica identificável nem foto de paciente ou acompanhante.</p>
          <p className={cn("flex items-start gap-2 rounded-lg border p-2")}><Camera className="mt-0.5 h-4 w-4 shrink-0" />Antes da câmera o aplicativo mostra o aviso de privacidade. Fotos são reduzidas e perdem os metadados (GPS) antes do envio; podem ser excluídas na hora.</p>
          <p>Evidência marcada com possível dado pessoal fica <strong>em revisão</strong>: só o revisor a libera ou bloqueia, e ela não entra em relatórios enquanto isso.</p>
          <p className="text-xs text-muted-foreground">Arquivos ficam em armazenamento privado (sem link público), com acesso por link temporário de 2 minutos e hash SHA-256.</p>
        </CardContent>
      </Card>
    </ModuleShell>
  );
}
