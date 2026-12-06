import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, CheckSquare, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { saveAction } from "../../api";
import { listAiAnalyses, runAiAnalysis } from "../../api-estrutura";
import { PriorityBadge } from "../Badges";
import { useDiagContext, useMetrics } from "../../hooks/useDiagnosis";
import { ENQUADRAMENTO, SITUACAO_NORMA, acaoDaSugestao, prazoDaSugestao } from "../../lib/ia";
import type { CycleSector } from "../../types";
import { hojeLocal } from "../../lib/andamento";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

/**
 * Análise de IA do setor frente às normas (RDC, portarias, leis, NR) e plano
 * 5W2H sugerido. A análise é consultiva: não muda respostas nem riscos; as
 * ações só entram no plano quando alguém as aceita.
 */
export function AnaliseIA({ setor, podeAnalisar, podeCriarAcao }: { setor: CycleSector; podeAnalisar: boolean; podeCriarAcao: boolean }) {
  const qc = useQueryClient();
  const { userId } = useDiagContext();
  const [fotos, setFotos] = useState(true);
  const [rodando, setRodando] = useState(false);
  const [escolhidas, setEscolhidas] = useState<Set<number>>(new Set());
  const [criando, setCriando] = useState(false);
  const [criadas, setCriadas] = useState<Set<string>>(new Set());
  const analises = useQuery({ queryKey: ["diag", "ia", setor.id], queryFn: () => listAiAnalyses(setor.id), enabled: podeAnalisar });
  const ultima = analises.data?.[0];
  const r = ultima?.result;
  // a análise guarda quantos itens estavam respondidos; se o setor mudou desde então, ela está desatualizada
  const metricas = useMetrics(setor.cycle_id);
  const agora = metricas.data?.sectors.find((s) => s.id === setor.id);
  const desatualizada = !!ultima && !!agora && (agora.answered !== ultima.answered_items || agora.total !== ultima.total_items);

  const analisar = async () => {
    setRodando(true);
    try {
      await runAiAnalysis(setor.id, fotos);
      setEscolhidas(new Set());
      await qc.invalidateQueries({ queryKey: ["diag", "ia", setor.id] });
      toast.success("Análise pronta");
    } catch (e) {
      toast.error("A análise não foi concluída", { description: msg(e) });
    } finally {
      setRodando(false);
    }
  };

  const criarAcoes = async () => {
    if (!r || !ultima) return;
    setCriando(true);
    const hoje = hojeLocal();
    let ok = 0;
    for (const i of [...escolhidas].sort((a, b) => a - b)) {
      const s = r.acoes_5w2h[i];
      if (!s) continue;
      try {
        await saveAction(acaoDaSugestao(s, { hospital_id: setor.hospital_id, cycle_id: setor.cycle_id, cycle_sector_id: setor.id,
                                            setor: setor.name, hoje, userId }));
        ok += 1;
        setCriadas((c) => new Set(c).add(`${ultima.id}:${i}`));
      } catch (e) {
        toast.error(`Não foi possível criar: ${s.what.slice(0, 60)}`, { description: msg(e) });
      }
    }
    setCriando(false);
    setEscolhidas(new Set());
    if (ok) toast.success(ok === 1 ? "1 ação criada no plano (não iniciada)" : `${ok} ações criadas no plano (não iniciadas)`);
    await qc.invalidateQueries({ queryKey: ["diag"] });
  };

  if (!podeAnalisar) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2"><Bot className="h-4 w-4 text-violet-600" />Análise por IA: normas e legislação</span>
          <span className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              <Checkbox checked={fotos} onCheckedChange={(v) => setFotos(v === true)} />Incluir fotos do setor e das salas
            </label>
            <Button size="sm" className="gap-1.5" onClick={analisar} disabled={rodando}>
              {rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {rodando ? "Analisando (até 1 min)…" : ultima ? "Analisar de novo" : "Analisar com IA"}
            </Button>
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-xs text-muted-foreground">
          A IA lê as respostas, os achados, a referência de cada requisito e, se marcado, as fotos liberadas, e compara com RDCs da Anvisa,
          portarias do Ministério da Saúde, NR 32 e leis aplicáveis. É uma análise de apoio: não altera respostas, riscos nem status, e
          deve ser conferida pela equipe técnica.
        </p>

        {analises.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : !r ? (
          <p className="text-muted-foreground">Nenhuma análise ainda. Faça depois de responder os itens do setor.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn("border-0", ENQUADRAMENTO[r.enquadramento]?.cor)}>{ENQUADRAMENTO[r.enquadramento]?.rotulo ?? r.enquadramento}</Badge>
              <span className="text-xs text-muted-foreground">
                {quando(ultima.created_at)} · {ultima.answered_items} de {ultima.total_items} itens respondidos
                {r.fotos_analisadas ? ` · ${r.fotos_analisadas} fotos` : ""} · {ultima.model}
              </span>
              {desatualizada && agora && (
                <Badge variant="outline" className="border-amber-500 text-amber-700"
                  title={`Hoje o setor tem ${agora.answered} de ${agora.total} itens respondidos. Rode a análise de novo para incluir as respostas novas.`}>
                  Desatualizada: hoje {agora.answered} de {agora.total} respondidos
                </Badge>
              )}
            </div>
            <p>{r.resumo}</p>

            {r.normas.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="py-1">Norma</th><th>Situação</th><th>Comentário</th></tr>
                  </thead>
                  <tbody>
                    {r.normas.map((n) => (
                      <tr key={`${n.norma}-${n.tema}`} className="border-t align-top">
                        <td className="py-1.5 pr-2"><span className="font-medium">{n.norma}</span>{n.tema && <span className="block text-xs text-muted-foreground">{n.tema}</span>}</td>
                        <td className="py-1.5 pr-2"><Badge variant="outline" className={SITUACAO_NORMA[n.situacao]?.cor}>{SITUACAO_NORMA[n.situacao]?.rotulo ?? n.situacao}</Badge></td>
                        <td className="py-1.5">{n.comentario}{n.requisitos?.length ? <span className="block font-mono text-[11px] text-muted-foreground">{n.requisitos.join(", ")}</span> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              {r.lacunas_criticas.length > 0 && (
                <div>
                  <p className="mb-1 font-medium text-rose-700">Lacunas críticas</p>
                  <ul className="space-y-1">
                    {r.lacunas_criticas.map((l, i) => (
                      <li key={i}>• {l.requisito && <span className="font-mono text-xs">{l.requisito} </span>}{l.descricao}{l.norma && <span className="text-xs text-muted-foreground"> ({l.norma})</span>}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="space-y-3">
                {r.pontos_fortes.length > 0 && (
                  <div><p className="mb-1 font-medium text-emerald-700">Pontos fortes</p><ul className="space-y-1">{r.pontos_fortes.map((p, i) => <li key={i}>• {p}</li>)}</ul></div>
                )}
                {r.recomendacoes.length > 0 && (
                  <div><p className="mb-1 font-medium">Recomendações</p><ul className="space-y-1">{r.recomendacoes.map((p, i) => <li key={i}>• {p}</li>)}</ul></div>
                )}
              </div>
            </div>

            {r.acoes_5w2h.length > 0 && (
              <div className="space-y-2 rounded-xl border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">Plano 5W2H sugerido ({r.acoes_5w2h.length})</p>
                  {podeCriarAcao && (
                    <Button size="sm" variant="outline" className="gap-1.5" disabled={criando || escolhidas.size === 0} onClick={criarAcoes}>
                      {criando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}
                      Criar {escolhidas.size || ""} {escolhidas.size === 1 ? "ação" : "ações"} no plano
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">Marque as que a equipe aceita. Elas entram no plano como “não iniciadas”, para ajustar dono, prazo e custo.</p>
                <ul className="space-y-2">
                  {r.acoes_5w2h.map((a, i) => {
                    const feita = criadas.has(`${ultima.id}:${i}`);
                    return (
                      <li key={i} className={cn("rounded-lg border p-2", feita && "opacity-60")}>
                        <label className="flex items-start gap-2">
                          {podeCriarAcao && (
                            <Checkbox className="mt-0.5" disabled={feita} checked={escolhidas.has(i)} aria-label={`Aceitar: ${a.what}`}
                              onCheckedChange={(v) => setEscolhidas((s) => { const n = new Set(s); if (v === true) n.add(i); else n.delete(i); return n; })} />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 font-medium"><PriorityBadge priority={a.priority} />{a.what}{feita && <Badge variant="secondary">no plano</Badge>}</span>
                            <span className="mt-1 grid gap-x-4 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-2">
                              <span><strong className="text-foreground">Por quê:</strong> {a.why}{a.norma ? ` (${a.norma})` : ""}</span>
                              <span><strong className="text-foreground">Onde:</strong> {a.where || setor.name}</span>
                              <span><strong className="text-foreground">Quem:</strong> {a.who || "—"}</span>
                              <span><strong className="text-foreground">Quando:</strong> em até {prazoDaSugestao(a.when_days, a.priority)} dias</span>
                              <span><strong className="text-foreground">Como:</strong> {a.how}</span>
                              <span><strong className="text-foreground">Quanto:</strong> {a.how_much || "—"}</span>
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {r.limitacoes && <p className="text-xs text-muted-foreground"><strong>Limitações:</strong> {r.limitacoes}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
