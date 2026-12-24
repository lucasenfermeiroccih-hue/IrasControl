import { AlertTriangle, ImageOff, Info, Loader2, Printer, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { COLUNAS_PADRAO, LINHAS, ORIGEM, fmtValor, htmlDaFolha } from "@/lib/denominadorGlobal";
import { MESES_DG, type DenominadorGlobal } from "@/hooks/useDenominadorGlobal";

const NENHUM = "__nenhum__";

/**
 * Denominador global das intensivas, já preenchido com os dados do sistema
 * para o mês escolhido. Cada célula pode ser conferida e corrigida antes de
 * imprimir; a correção vale para a impressão e para o relatório PDF da aba,
 * sem alterar os registros.
 */
export default function DenominadorGlobalDialog({ open, onOpenChange, dg, setores }: {
  open: boolean; onOpenChange: (v: boolean) => void; dg: DenominadorGlobal; setores: string[];
}) {
  const anos = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);
  const semLogos = !dg.carregando && !dg.logos.hospital && dg.logos.scih.length === 0;

  const imprimir = () => {
    const janela = window.open("", "_blank");
    if (!janela) { toast.error("O navegador bloqueou a janela de impressão. Permita pop-ups para este site."); return; }
    janela.document.write(htmlDaFolha(dg.folha()));
    janela.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Denominador global — intensivas</DialogTitle>
          <DialogDescription>
            Preenchido com os dados do sistema. Confira, corrija o que for preciso e imprima a folha. A mesma folha sai no relatório PDF desta aba.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="dg-unidade" className="text-xs">Unidade</Label>
            <Input id="dg-unidade" value={dg.unidade} maxLength={80} onChange={(e) => dg.setUnidade(e.target.value)} placeholder="Ex.: CTI adulto" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-mes" className="text-xs">Mês</Label>
            <Select value={String(dg.mes)} onValueChange={(v) => dg.setMes(Number(v))}>
              <SelectTrigger id="dg-mes"><SelectValue /></SelectTrigger>
              <SelectContent>{MESES_DG.map((m, i) => <SelectItem key={m} value={String(i)}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dg-ano" className="text-xs">Ano</Label>
            <Select value={String(dg.ano)} onValueChange={(v) => dg.setAno(Number(v))}>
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
                <Select value={dg.mapa[c] ?? NENHUM} onValueChange={(v) => dg.setColuna(c, v === NENHUM ? null : v)}>
                  <SelectTrigger id={`dg-col-${c}`} className={cn("h-9", !dg.mapa[c] && "border-amber-500")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NENHUM}>— sem setor —</SelectItem>
                    {setores.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-2 text-xs">
          <span className="font-medium">Logos da folha:</span>
          {dg.logos.hospital
            ? <img src={dg.logos.hospital} alt="Logo do hospital" className="h-8 max-w-[120px] object-contain" />
            : <span className="text-muted-foreground">sem logo do hospital</span>}
          {dg.logos.scih.slice(0, 3).map((s, i) => <img key={i} src={s} alt={`Logo SCIH ${i + 1}`} className="h-8 max-w-[80px] object-contain" />)}
          {dg.logos.scih.length === 0 && <span className="text-muted-foreground">sem logo da SCIH</span>}
          {semLogos && (
            <span className="flex items-center gap-1 text-amber-700"><ImageOff className="h-3.5 w-3.5" />Cadastre as logos em Configurações → Logos para saírem na folha.</span>
          )}
        </div>

        {dg.erroCasos && (
          <p className="flex gap-2 rounded-lg border border-rose-500/50 bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />Não foi possível ler os casos de IRAS ({dg.erroCasos}). As linhas de infecção ficaram em zero: confira e preencha à mão.
          </p>
        )}
        {dg.semEntrada.length > 0 && (
          <p className="flex gap-2 rounded-lg border border-amber-500/50 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {dg.semEntrada.map((x) => `${x.coluna}: ${x.n} paciente(s)`).join(" · ")} sem <strong>Data Int. CTI</strong> neste mês. Eles estão contando
              paciente-dia e dias de VM, CVC e SVD a partir da <strong>Data de Admissão</strong>. Confira e lance a Data Int. CTI na ficha (janela "Dados a corrigir" → Corrigir).
            </span>
          </p>
        )}
        {dg.pendentes > 0 && (
          <p className="flex gap-2 rounded-lg border border-amber-500/50 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {dg.pendentes} notificação(ões) deste mês ainda estão em triagem ou investigação e não entraram na contagem de IH. Conclua a investigação ou ajuste à mão.
          </p>
        )}

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/60 text-xs">
              <tr>
                <th className="w-[34%] px-2 py-1.5 text-left font-semibold">{dg.mesAno}</th>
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
                      const corrigido = `${c}|${l.chave}` in dg.ajustes;
                      const v = dg.valores[j][l.chave];
                      return (
                        <td key={c} className="px-1 py-0.5 text-center">
                          <input type="number" inputMode="decimal" min={0} step={l.chave === "tempoMedio" ? 0.1 : 1}
                            aria-label={`${l.rotulo.replace(" =", "")} — ${c}`} disabled={!dg.mapa[c]}
                            value={v === null ? "" : v}
                            onChange={(e) => dg.ajustar(c, l.chave, e.target.value)}
                            className={cn("h-8 w-full min-w-[56px] rounded-md border bg-background px-1 text-center font-mono text-sm tabular-nums disabled:opacity-40",
                              corrigido && "border-amber-500 bg-amber-50 dark:bg-amber-950/30")} />
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-center font-mono font-semibold tabular-nums">{fmtValor(l.chave, dg.total[l.chave])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="dg-resp" className="text-xs">Responsável pelo preenchimento (sai na linha de assinatura)</Label>
            <Input id="dg-resp" value={dg.responsavel} maxLength={80} onChange={(e) => dg.setResponsavel(e.target.value)} placeholder="Nome e função" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-1.5" disabled={dg.nAjustes === 0} onClick={dg.desfazer}>
              <RotateCcw className="h-4 w-4" />Desfazer correções{dg.nAjustes ? ` (${dg.nAjustes})` : ""}
            </Button>
            <Button className="gap-1.5" disabled={dg.carregando} onClick={imprimir}>
              {dg.carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}Imprimir folha
            </Button>
          </div>
        </div>

        <p className="flex gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Censo, desfechos e dispositivos seguem as regras do Dashboard de Indicadores Operacionais. Infecções vêm da Investigação de Casos:
            contam os casos confirmados ou encerrados detectados no mês (colonização, contaminação e surto ficam de fora; comunitários e importados vão
            para "INF. IMPORT."). Células em amarelo foram corrigidas à mão: valem para a impressão e para o relatório PDF, e são desfeitas ao trocar o mês.
          </span>
        </p>
      </DialogContent>
    </Dialog>
  );
}
