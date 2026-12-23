import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info, Loader2, Printer, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { CtiPatientRow } from "@/lib/ctiIndicators";
import type { IndicatorDevice, IndicatorLabResult, IndicatorPrescription } from "@/lib/patient-indicators";
import {
  COLUNAS_PADRAO, LINHAS, ORIGEM, fmtValor, htmlDaFolha, sugerirSetor, totalDasUnidades, valoresDaUnidade,
  type CasoInfeccao, type ChaveLinha, type ValoresColuna,
} from "@/lib/denominadorGlobal";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const NENHUM = "__nenhum__";
/** Consulta sem a tipagem gerada (o caminho JSON investigation_data->classif estoura a inferência do TS). */
interface ConsultaCasos {
  select: (colunas: string) => ConsultaCasos;
  eq: (coluna: string, valor: string) => ConsultaCasos;
  order: (coluna: string) => ConsultaCasos;
  range: (de: number, ate: number) => Promise<{ data: CasoInfeccao[] | null; error: unknown }>;
}

/**
 * Denominador global das intensivas, já preenchido com os dados do sistema
 * para o mês escolhido. Cada célula pode ser conferida e corrigida antes de
 * imprimir; a correção vale só para esta impressão (não altera os registros).
 */
export default function DenominadorGlobalDialog({
  open, onOpenChange, hospitalId, hospitalName, patients, devices, prescriptions, labResults, setores, mesInicial, anoInicial,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; hospitalId: string | null; hospitalName: string;
  patients: CtiPatientRow[]; devices: IndicatorDevice[]; prescriptions: IndicatorPrescription[]; labResults: IndicatorLabResult[];
  setores: string[]; mesInicial: number; anoInicial: number;
}) {
  const [mes, setMes] = useState(mesInicial);
  const [ano, setAno] = useState(anoInicial);
  const [unidade, setUnidade] = useState(hospitalName || "");
  const [responsavel, setResponsavel] = useState("");
  const [mapa, setMapa] = useState<Record<string, string | null>>({});
  const [ajustes, setAjustes] = useState<Record<string, number | null>>({});
  const [casos, setCasos] = useState<CasoInfeccao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erroCasos, setErroCasos] = useState<string | null>(null);

  // ao abrir: mês da tela e setores sugeridos para cada coluna
  useEffect(() => {
    if (!open) return;
    setMes(mesInicial); setAno(anoInicial); setAjustes({});
    setUnidade((u) => u || hospitalName || "");
    setMapa(Object.fromEntries(COLUNAS_PADRAO.map((c) => [c, sugerirSetor(c, setores)])));
  }, [open, mesInicial, anoInicial, setores, hospitalName]);

  // casos da Investigação de Casos (só os campos usados nas contagens)
  useEffect(() => {
    if (!open || !hospitalId) return;
    let cancelado = false;
    (async () => {
      setCarregando(true); setErroCasos(null);
      try {
        const rows = await fetchAllRows<CasoInfeccao>(() => (supabase as unknown as { from: (t: string) => ConsultaCasos })
          .from("infection_cases")
          .select("id, patient_id, infection_type, infection_site, classificacao, status, device_type, device_related, detection_date, classif:investigation_data->classif")
          .eq("hospital_id", hospitalId)
          .order("id"));
        if (!cancelado) setCasos(rows);
      } catch (e) {
        if (!cancelado) setErroCasos((e as Error)?.message ?? "erro ao ler os casos");
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();
    return () => { cancelado = true; };
  }, [open, hospitalId]);

  const calculado = useMemo(() => {
    const fonte = { patients, devices, prescriptions, labResults, casos, mes, ano, today: new Date() };
    return COLUNAS_PADRAO.map((c) => valoresDaUnidade(fonte, mapa[c] ? [mapa[c]!] : []));
  }, [patients, devices, prescriptions, labResults, casos, mes, ano, mapa]);

  const valores: ValoresColuna[] = calculado.map((v, i) => {
    const out = { ...v } as ValoresColuna;
    for (const l of LINHAS) {
      if (l.tipo !== "valor") continue;
      const k = `${COLUNAS_PADRAO[i]}|${l.chave}`;
      if (k in ajustes) out[l.chave] = ajustes[k];
    }
    // tempo médio acompanha saídas/paciente-dia corrigidos, se não foi corrigido à mão
    if (!(`${COLUNAS_PADRAO[i]}|tempoMedio` in ajustes)) {
      out.tempoMedio = out.saidas ? Math.round(((out.pacienteDia ?? 0) / out.saidas) * 10) / 10 : null;
    }
    return out;
  });
  const total = totalDasUnidades(valores);
  const pendentes = calculado.reduce((s, v) => s + v.pendentes, 0);
  const nAjustes = Object.keys(ajustes).length;
  const mesAno = `${MESES[mes]}/${ano}`;
  const anos = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);

  const ajustar = (col: string, chave: ChaveLinha, bruto: string) => {
    const k = `${col}|${chave}`;
    const original = calculado[COLUNAS_PADRAO.indexOf(col as never)]?.[chave] ?? null;
    const n = bruto === "" ? null : Number(bruto.replace(",", "."));
    if (n !== null && (Number.isNaN(n) || n < 0)) return;
    setAjustes((a) => {
      const novo = { ...a };
      if (n === original) delete novo[k]; else novo[k] = n;
      return novo;
    });
  };

  const imprimir = () => {
    const janela = window.open("", "_blank");
    if (!janela) { toast.error("O navegador bloqueou a janela de impressão. Permita pop-ups para este site."); return; }
    janela.document.write(htmlDaFolha({
      unidade: unidade.trim() || "—", mesAno, colunas: [...COLUNAS_PADRAO], valores, total, responsavel: responsavel.trim(),
      geradoEm: `Gerado em ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${nAjustes ? ` · ${nAjustes} valor(es) corrigido(s) na conferência` : ""}`,
    }));
    janela.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Denominador global — intensivas</DialogTitle>
          <DialogDescription>
            Preenchido com os dados do sistema. Confira, corrija o que for preciso e imprima a folha.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="dg-unidade" className="text-xs">Unidade</Label>
            <Input id="dg-unidade" value={unidade} maxLength={80} onChange={(e) => setUnidade(e.target.value)} placeholder="Ex.: CTI adulto" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-mes" className="text-xs">Mês</Label>
            <Select value={String(mes)} onValueChange={(v) => { setMes(Number(v)); setAjustes({}); }}>
              <SelectTrigger id="dg-mes"><SelectValue /></SelectTrigger>
              <SelectContent>{MESES.map((m, i) => <SelectItem key={m} value={String(i)}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-ano" className="text-xs">Ano</Label>
            <Select value={String(ano)} onValueChange={(v) => { setAno(Number(v)); setAjustes({}); }}>
              <SelectTrigger id="dg-ano"><SelectValue /></SelectTrigger>
              <SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium">Setor do cadastro de pacientes que alimenta cada coluna</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COLUNAS_PADRAO.map((c) => (
              <div key={c} className="space-y-1">
                <Label htmlFor={`dg-col-${c}`} className="text-[11px] text-muted-foreground">{c}</Label>
                <Select value={mapa[c] ?? NENHUM} onValueChange={(v) => { setMapa((m) => ({ ...m, [c]: v === NENHUM ? null : v })); setAjustes({}); }}>
                  <SelectTrigger id={`dg-col-${c}`} className={cn("h-9", !mapa[c] && "border-amber-500")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NENHUM}>— sem setor —</SelectItem>
                    {setores.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </div>

        {erroCasos && (
          <p className="flex gap-2 rounded-lg border border-rose-500/50 bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />Não foi possível ler os casos de IRAS ({erroCasos}). As linhas de infecção ficaram em zero: confira e preencha à mão.
          </p>
        )}
        {pendentes > 0 && (
          <p className="flex gap-2 rounded-lg border border-amber-500/50 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {pendentes} notificação(ões) deste mês ainda estão em triagem ou investigação e não entraram na contagem de IH. Conclua a investigação ou ajuste à mão.
          </p>
        )}

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/60 text-xs">
              <tr>
                <th className="w-[34%] px-2 py-1.5 text-left font-semibold">{mesAno}</th>
                {COLUNAS_PADRAO.map((c) => <th key={c} className="px-2 py-1.5 text-center font-semibold">{c}</th>)}
                <th className="px-2 py-1.5 text-center font-semibold">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {LINHAS.map((l, i) => {
                if (l.tipo === "vazia") return <tr key={i} className="h-2 border-t" />;
                if (l.tipo === "titulo") return <tr key={i} className="border-t bg-muted/30"><td colSpan={6} className="px-2 py-1 text-xs font-bold">{l.rotulo}</td></tr>;
                return (
                  <tr key={i} className="border-t">
                    <td className="px-2 py-1">
                      <span className={cn("text-xs", l.destaque && "font-bold")}>{l.rotulo}</span>
                      <span className="block text-[10px] leading-tight text-muted-foreground">{ORIGEM[l.chave]}</span>
                    </td>
                    {COLUNAS_PADRAO.map((c, j) => {
                      const corrigido = `${c}|${l.chave}` in ajustes;
                      const v = valores[j][l.chave];
                      return (
                        <td key={c} className="px-1 py-0.5 text-center">
                          <input type="number" inputMode="decimal" min={0} step={l.chave === "tempoMedio" ? 0.1 : 1}
                            aria-label={`${l.rotulo.replace(" =", "")} — ${c}`} disabled={!mapa[c]}
                            value={v === null ? "" : v}
                            onChange={(e) => ajustar(c, l.chave, e.target.value)}
                            className={cn("h-8 w-full min-w-[56px] rounded-md border bg-background px-1 text-center font-mono text-sm tabular-nums disabled:opacity-40",
                              corrigido && "border-amber-500 bg-amber-50 dark:bg-amber-950/30")} />
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-center font-mono font-semibold tabular-nums">{fmtValor(l.chave, total[l.chave])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="dg-resp" className="text-xs">Responsável pelo preenchimento (sai na linha de assinatura)</Label>
            <Input id="dg-resp" value={responsavel} maxLength={80} onChange={(e) => setResponsavel(e.target.value)} placeholder="Nome e função" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-1.5" disabled={nAjustes === 0} onClick={() => setAjustes({})}>
              <RotateCcw className="h-4 w-4" />Desfazer correções{nAjustes ? ` (${nAjustes})` : ""}
            </Button>
            <Button className="gap-1.5" disabled={carregando} onClick={imprimir}>
              {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}Imprimir folha
            </Button>
          </div>
        </div>

        <p className="flex gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Censo, desfechos e dispositivos seguem as regras do Dashboard de Indicadores Operacionais. Infecções vêm da Investigação de Casos:
            contam os casos confirmados ou encerrados detectados no mês (colonização, contaminação e surto ficam de fora; comunitários e importados vão
            para "INF. IMPORT."). Células em amarelo foram corrigidas à mão e valem só para esta impressão.
          </span>
        </p>
      </DialogContent>
    </Dialog>
  );
}
