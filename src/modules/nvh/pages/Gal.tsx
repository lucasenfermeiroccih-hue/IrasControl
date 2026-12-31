import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardPaste, Copy, ExternalLink, FileDown, FileSpreadsheet, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { baixar, criarXlsx } from "@/modules/situational-diagnosis/lib/xlsx";
import { gravar, gravarVarios, useAcao, useConfig, useLista, useNvh, usePacientes } from "../api";
import { Filtros } from "../components/filtros";
import { mesesDe, opcoesDe } from "../lib/painel";
import { Carregando, NvhShell } from "../components/NvhShell";
import { SeletorPaciente } from "../components/PacienteDialog";
import { CampoForm, EscolherXlsx, Falha, Lista, Selo, Texto, useParcial, Vazio } from "../components/ui";
import { abasLacen, atrasada, colarDoXlsx, COLUNAS, criarCsv, EXAMES, idadeTexto, lerColado, linhaPlanilha, REJEICOES, situacao, SITUACAO, type LinhaColada, type Situacao } from "../lib/gal";
import { exportarPdf } from "../lib/pdf";
import { abrirXlsx } from "../lib/planilha";
import { br, hoje, idadeEm } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import type { Amostra, Paciente } from "../types";

const TOM = { cancelada: "cinza", rejeitada: "vermelho", resultado: "verde", enviada: "ambar", coletada: "azul", registrada: "cinza" } as const;
const idadeDe = (p: Paciente | undefined, ref: string | null) => {
  if (!p) return "";
  const i = p.nascimento ? idadeEm(p.nascimento, ref ?? hoje()) : null;
  return i ? `${i.valor}${{ "2": " D", "3": " M", "4": "" }[i.unidade]}` : idadeTexto(p);
};

export default function Gal() {
  const { pode, hospitalId, hospitalName } = useNvh();
  const ams = useLista("nvh_samples");
  const { mapa } = usePacientes();
  const { data: config } = useConfig();
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "", st = sp.get("situacao") ?? "", ex = sp.get("exame") ?? "", idUrl = sp.get("id"), pacUrl = sp.get("paciente") ?? "", mes = sp.get("mes") ?? "", mun = sp.get("municipio") ?? "";
  const [ed, setEd] = useState<Amostra | null | undefined>();
  const [colar, setColar] = useState(false);
  const filtro = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  useEffect(() => { const a = idUrl && ams.data?.find((x) => x.id === idUrl); if (a) setEd(a); }, [idUrl, ams.data]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (pacUrl && pode("edit")) setEd(null); }, [pacUrl]);
  const munDe = (a: Amostra) => a.municipio ?? mapa.get(a.patient_id)?.municipio;
  const lista = useMemo(() => {
    const t = normalizar(q);
    return (ams.data ?? []).filter((a) => (!st ? !a.cancelada : st === "atrasada" ? atrasada(a, hoje()) : situacao(a) === st) && (!ex || a.exame === ex) && (!mes || !!a.data_notificacao?.startsWith(mes)) && (!mun || munDe(a) === mun)
      && (!t || normalizar([mapa.get(a.patient_id)?.nome, a.gal, a.exame, a.resultado].join(" ")).includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ams.data, q, st, ex, mes, mun, mapa.size]);
  const { visiveis, mais } = useParcial(lista);
  const linhas = () => lista.map((a) => linhaPlanilha(a, mapa.get(a.patient_id), idadeDe(mapa.get(a.patient_id), a.data_notificacao)));
  const expPdf = useAcao(() => exportarPdf({ hospitalId: hospitalId!, hospitalName, titulo: "Controle de amostras: GAL / LACEN", arquivo: `gal-${hoje()}.pdf`, linhas: linhas(),
    colunas: COLUNAS.map((title, i) => ({ title, weight: [9, 12, 18, 5, 10, 12, 9, 12, 8, 12, 8, 8, 8, 10][i] })) }));
  const copiar = (gal: string) => navigator.clipboard.writeText(gal).then(() => toast.success(`Número ${gal} copiado`), () => toast.error("O navegador não deixou copiar"));
  const fechar = () => { setEd(undefined); if (idUrl) filtro("id", ""); if (pacUrl) filtro("paciente", ""); };

  return (
    <NvhShell titulo="GAL / LACEN" descricao="Uma linha por exame. A mesma requisição pode ter vários exames, e o mesmo paciente várias requisições"
      acoes={<>
        {config?.gal_url && <Button asChild variant="outline"><a href={config.gal_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Abrir o GAL</a></Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" disabled={!lista.length}><FileDown className="mr-1 h-4 w-4" />Exportar</Button></DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => baixar(criarXlsx(abasLacen([...lista].sort((x, y) => (x.data_notificacao ?? "").localeCompare(y.data_notificacao ?? "")).map((a) => ({ a, p: mapa.get(a.patient_id), idade: idadeDe(mapa.get(a.patient_id), a.data_notificacao) })))), `lacen-${hoje()}.xlsx`)}>Planilha (igual à do núcleo)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => baixar(criarXlsx([{ nome: "GAL", linhas: [COLUNAS, ...linhas()] }]), `gal-${hoje()}.xlsx`)}>Planilha completa (coleta, envio e liberação)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => baixar(new TextEncoder().encode(criarCsv([COLUNAS, ...linhas()])), `gal-${hoje()}.csv`, "text/csv;charset=utf-8")}>CSV</DropdownMenuItem>
            <DropdownMenuItem onClick={() => expPdf.mutate(undefined as never)}>PDF</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {pode("edit") && <><Button variant="outline" onClick={() => setColar(true)}><ClipboardPaste className="mr-1 h-4 w-4" />Importar planilha</Button><Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Nova amostra</Button></>}
      </>}>
      <Input aria-label="Buscar amostra" placeholder="Buscar por paciente, nº do GAL, exame ou resultado" value={q} onChange={(e) => filtro("q", e.target.value)} />
      <Filtros algum={!!(q || st || ex || mes || mun)} limpar={() => setSp({}, { replace: true })}>
        <Lista valor={st} vazio="Todas (menos canceladas)" opcoes={[...Object.entries(SITUACAO), ["atrasada", "Sem resultado há mais de 15 dias"]] as [string, string][]} onChange={(v) => filtro("situacao", v)} />
        <Lista valor={ex} vazio="Todos os exames" opcoes={[...new Set((ams.data ?? []).map((a) => a.exame))].sort().map((e) => [e, e] as [string, string])} onChange={(v) => filtro("exame", v)} />
        <Lista valor={mes} vazio="Todos os meses" opcoes={mesesDe((ams.data ?? []).map((a) => a.data_notificacao))} onChange={(v) => filtro("mes", v)} />
        <Lista valor={mun} vazio="Todos os municípios" opcoes={opcoesDe((ams.data ?? []).map(munDe))} onChange={(v) => filtro("municipio", v)} />
      </Filtros>
      {ams.isError ? <Falha erro={ams.error as Error} tentar={() => ams.refetch()} /> : ams.isLoading ? <Carregando /> : lista.length === 0 ? <Vazio titulo="Nenhuma amostra" texto="Registre uma amostra ou importe a planilha que o núcleo já usa." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground"><tr>{["Data", "Nº do GAL", "Paciente", "Exame", "Coleta", "Envio", "Resultado", "Situação", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {visiveis.map((a) => {
                const p = mapa.get(a.patient_id); const s = situacao(a);
                return (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-3 py-2">{br(a.data_notificacao)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{a.gal ? <button type="button" className="inline-flex items-center gap-1 font-mono hover:underline" title="Copiar número" onClick={() => copiar(a.gal!)}>{a.gal}<Copy className="h-3 w-3" /></button> : <span className="text-muted-foreground">sem número</span>}</td>
                    <td className="px-3 py-2"><span className="font-medium">{p?.nome}</span><span className="block text-xs text-muted-foreground">{[idadeDe(p, a.data_notificacao), a.municipio ?? p?.municipio].filter(Boolean).join(" · ")}</span></td>
                    <td className="px-3 py-2">{a.exame}</td><td className="whitespace-nowrap px-3 py-2">{br(a.coleta)}</td><td className="whitespace-nowrap px-3 py-2">{br(a.envio)}</td>
                    <td className="px-3 py-2">{a.resultado}</td>
                    <td className="px-3 py-2"><Selo tom={atrasada(a, hoje()) ? "vermelho" : TOM[s as Situacao]}>{SITUACAO[s]}</Selo></td>
                    <td className="px-3 py-2 text-right"><Button size="sm" variant="ghost" onClick={() => setEd(a)}>{pode("edit") ? "Abrir" : "Ver"}</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {mais}
      {ed !== undefined && <AmostraDialog key={ed?.id ?? "nova"} amostra={ed} paciente={pacUrl} onFechar={fechar} />}
      {colar && <ColarDialog onFechar={() => setColar(false)} />}
    </NvhShell>
  );
}

function AmostraDialog({ amostra, paciente, onFechar }: { amostra: Amostra | null; paciente?: string; onFechar: () => void }) {
  const { hospitalId, pode } = useNvh();
  const { mapa } = usePacientes();
  const nots = useLista("nvh_notifications");
  const [f, setF] = useState<Partial<Amostra>>(amostra ?? { patient_id: paciente || undefined, data_notificacao: hoje(), exame: "", cancelada: false });
  const [outros, setOutros] = useState<string[]>([]);
  const [just, setJust] = useState("");
  const trava = !pode("edit") || !!amostra?.cancelada;
  const set = (k: keyof Amostra) => (v: string) => setF((a) => ({ ...a, [k]: v || null }));
  const mudou = (k: keyof Amostra) => !!amostra && (f[k] ?? null) !== (amostra[k] ?? null);
  const pede = !!amostra && ((amostra.gal && mudou("gal")) || (f.cancelada && !amostra.cancelada) || (amostra.resultado && (["resultado", "exame", "patient_id", "coleta", "envio", "liberacao"] as const).some(mudou)));
  const salvar = useAcao(async () => {
    const campos = ["patient_id", "notification_id", "data_notificacao", "gal", "exame", "material", "municipio", "internacao", "internacao_data", "coleta", "envio", "envio_recibo", "liberacao", "resultado", "rejeitada_motivo", "alta", "desfecho", "observacoes", "cancelada"] as const;
    const dados = Object.fromEntries(campos.map((k) => [k, f[k] ?? (k === "cancelada" ? false : null)])) as Partial<Amostra>;
    dados.exame = (f.exame ?? "").trim().toUpperCase(); dados.gal = f.gal?.trim() || null;
    if (!dados.municipio) dados.municipio = mapa.get(f.patient_id ?? "")?.municipio ?? null;
    if (dados.resultado && !dados.liberacao) dados.liberacao = hoje();
    if (amostra) return void (await gravar("nvh_samples", hospitalId!, { ...dados, ...(pede ? { justificativa: just } : {}) }, amostra.id));
    for (const exame of [dados.exame, ...outros]) await gravar("nvh_samples", hospitalId!, { ...dados, exame });
  }, amostra ? "Amostra atualizada" : "Amostra registrada");
  const datasRuins = (f.coleta && f.envio && f.envio < f.coleta) || (f.coleta && f.liberacao && f.liberacao < f.coleta);
  const fichas = (nots.data ?? []).filter((n) => n.patient_id === f.patient_id && n.status !== "cancelada");
  const ok = f.patient_id && f.exame?.trim() && !datasRuins && (!pede || just.trim().length >= 5);
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{amostra ? "Amostra" : "Nova amostra"}</DialogTitle><DialogDescription>Registre coleta, envio e liberação para acompanhar o resultado pelo número do GAL.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-6">
          <CampoForm rotulo="Paciente *" className="sm:col-span-4"><SeletorPaciente disabled={trava} valor={f.patient_id ?? null} onChange={(v) => setF((a) => ({ ...a, patient_id: v, notification_id: null, municipio: null }))} /></CampoForm>
          <CampoForm rotulo="Nº do GAL" className="sm:col-span-2" para="a-gal"><Texto id="a-gal" valor={f.gal} disabled={trava} onChange={set("gal")} /></CampoForm>
          <CampoForm rotulo="Exame (endemia) *" className="sm:col-span-3" para="a-ex"><Texto id="a-ex" lista="exames-gal" valor={f.exame} disabled={trava} onChange={(v) => setF((a) => ({ ...a, exame: v }))} /><datalist id="exames-gal">{EXAMES.map((e) => <option key={e} value={e} />)}</datalist></CampoForm>
          <CampoForm rotulo="Material" className="sm:col-span-3" para="a-mat"><Texto id="a-mat" valor={f.material} disabled={trava} placeholder="Ex.: swab, soro, líquor" onChange={set("material")} /></CampoForm>
          {!amostra && (
            <fieldset className="sm:col-span-6"><legend className="mb-1 text-xs font-medium">Outros exames na mesma requisição</legend>
              <div className="flex flex-wrap gap-1.5">{EXAMES.filter((e) => e !== f.exame?.trim().toUpperCase()).map((e) => (
                <button key={e} type="button" aria-pressed={outros.includes(e)} onClick={() => setOutros((o) => (o.includes(e) ? o.filter((x) => x !== e) : [...o, e]))}
                  className={`rounded-full border px-2.5 py-1 text-xs ${outros.includes(e) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>{e}</button>))}</div>
            </fieldset>)}
          <CampoForm rotulo="Data da notificação" className="sm:col-span-2" para="a-dn"><Texto id="a-dn" tipo="date" valor={f.data_notificacao} disabled={trava} onChange={set("data_notificacao")} /></CampoForm>
          <CampoForm rotulo="Ficha do SINAN" className="sm:col-span-4" para="a-fi"><Lista id="a-fi" valor={f.notification_id} vazio={fichas.length ? "Sem vínculo" : "Paciente sem ficha"} opcoes={fichas.map((n) => [n.id, `${n.agravo} · ${br(n.data_notificacao)}`] as [string, string])} disabled={trava} onChange={set("notification_id")} /></CampoForm>
          <CampoForm rotulo="Coleta" className="sm:col-span-2" para="a-co"><Texto id="a-co" tipo="date" valor={f.coleta} disabled={trava} onChange={set("coleta")} /></CampoForm>
          <CampoForm rotulo="Envio" className="sm:col-span-2" para="a-en"><Texto id="a-en" tipo="date" valor={f.envio} disabled={trava} onChange={set("envio")} /></CampoForm>
          <CampoForm rotulo="Recebido por (recibo)" className="sm:col-span-2" para="a-re"><Texto id="a-re" valor={f.envio_recibo} disabled={trava} onChange={set("envio_recibo")} /></CampoForm>
          <CampoForm rotulo="Resultado" className="sm:col-span-4" para="a-rs"><Texto id="a-rs" valor={f.resultado} disabled={trava} onChange={set("resultado")} /></CampoForm>
          <CampoForm rotulo="Liberação" className="sm:col-span-2" para="a-li"><Texto id="a-li" tipo="date" valor={f.liberacao} disabled={trava} onChange={set("liberacao")} /></CampoForm>
          <CampoForm rotulo="Rejeitada por" className="sm:col-span-2" para="a-rj"><Lista id="a-rj" valor={f.rejeitada_motivo} vazio="Não rejeitada" opcoes={REJEICOES.map((x) => [x, x] as [string, string])} disabled={trava} onChange={set("rejeitada_motivo")} /></CampoForm>
          <CampoForm rotulo="Internação" className="sm:col-span-2" para="a-in"><Lista id="a-in" valor={f.internacao} opcoes={[["internado", "Internado"], ["ambulatorio", "Ambulatório"], ["nao", "Não"]]} disabled={trava} onChange={set("internacao")} /></CampoForm>
          <CampoForm rotulo="Data da internação" className="sm:col-span-2" para="a-id"><Texto id="a-id" tipo="date" valor={f.internacao_data} disabled={trava || f.internacao !== "internado"} onChange={set("internacao_data")} /></CampoForm>
          <CampoForm rotulo="Desfecho" className="sm:col-span-2" para="a-de"><Lista id="a-de" valor={f.desfecho} opcoes={[["alta", "Alta"], ["obito", "Óbito"], ["transferencia", "Transferência"]]} disabled={trava} onChange={set("desfecho")} /></CampoForm>
          <CampoForm rotulo="Data da alta" className="sm:col-span-2" para="a-al"><Texto id="a-al" tipo="date" valor={f.alta} disabled={trava} onChange={set("alta")} /></CampoForm>
          <CampoForm rotulo="Município" className="sm:col-span-2" para="a-mu"><Texto id="a-mu" valor={f.municipio} disabled={trava} placeholder="Do cadastro" onChange={set("municipio")} /></CampoForm>
          <CampoForm rotulo="Observações" className="sm:col-span-6" para="a-ob"><Texto id="a-ob" valor={f.observacoes} disabled={trava} onChange={set("observacoes")} /></CampoForm>
          {datasRuins && <p className="text-sm text-destructive sm:col-span-6">Envio e liberação não podem ser antes da coleta.</p>}
          {pede && <CampoForm rotulo="Justificativa da correção *" className="sm:col-span-6" para="a-ju" dica="Fica no histórico"><Texto id="a-ju" valor={just} onChange={setJust} /></CampoForm>}
        </div>
        <DialogFooter>
          {amostra && !trava && <Button variant="ghost" className="mr-auto text-destructive" onClick={() => setF((a) => ({ ...a, cancelada: !a.cancelada }))}>{f.cancelada ? "Desfazer cancelamento" : "Cancelar amostra"}</Button>}
          <Button variant="outline" onClick={onFechar}>Fechar</Button>
          {!trava && <Button disabled={!ok || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: onFechar })}>{f.cancelada ? "Confirmar cancelamento" : "Salvar"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ColarDialog({ onFechar }: { onFechar: () => void }) {
  const { hospitalId } = useNvh();
  const pac = usePacientes();
  const ams = useLista("nvh_samples");
  const [texto, setTexto] = useState("");
  const linhas = useMemo(() => lerColado(texto), [texto]);
  const porNome = useMemo(() => { const m = new Map<string, Paciente[]>(); for (const p of pac.data ?? []) if (!p.excluido) m.set(normalizar(p.nome), [...(m.get(normalizar(p.nome)) ?? []), p]); return m; }, [pac.data]);
  const chaves = (nome: string, a: { gal: string | null; exame: string; data_notificacao: string | null }) => [
    ...(a.gal ? [`${a.gal}|${normalizar(a.exame)}`] : []), `${normalizar(nome)}|${a.data_notificacao}|${normalizar(a.exame)}|${a.gal ?? ""}`];
  const estado = useMemo((): { l: LinhaColada; entra: boolean; nota: string }[] => {
    const nomes = new Map((pac.data ?? []).map((p) => [p.id, p.nome]));
    const existe = new Set((ams.data ?? []).filter((a) => !a.cancelada).flatMap((a) => chaves(nomes.get(a.patient_id) ?? "", a)));
    return linhas.map((l) => {
      if (l.erro) return { l, entra: false, nota: l.erro };
      const k = chaves(l.nome, l.amostra);
      if (k.some((x) => existe.has(x))) return { l, entra: false, nota: "Já cadastrada" };
      k.forEach((x) => existe.add(x));
      const n = porNome.get(normalizar(l.nome))?.length ?? 0;
      if (n > 1) return { l, entra: false, nota: "Há mais de um paciente com este nome: registre à mão" };
      return { l, entra: true, nota: [n ? "Paciente já cadastrado" : "Paciente novo", ...l.avisos].join(" · ") };
    });
  }, [linhas, pac.data, ams.data, porNome]);
  const entram = estado.filter((e) => e.entra);
  const [lido, setLido] = useState("");
  const abrir = async (f?: File) => {
    if (!f) return;
    try {
      const t = colarDoXlsx(abrirXlsx(new Uint8Array(await f.arrayBuffer())));
      if (!t) throw new Error("Não achei as colunas do LACEN (Nº do GAL, Nome do paciente, Endemias…) nesta planilha.");
      setTexto(t); setLido(f.name);
    } catch (e) { toast.error("Não foi possível ler o arquivo", { description: (e as Error).message }); }
  };
  const importar = useAcao(async () => {
    let feitas = 0;
    try {
      const ids = new Map<string, string>();
      const novos = new Map<string, LinhaColada>();
      for (const { l } of entram) { const k = normalizar(l.nome), p = porNome.get(k)?.[0]; if (p) ids.set(k, p.id); else if (!novos.has(k)) novos.set(k, l); }
      for (const [k, p] of (await gravarVarios("nvh_patients", hospitalId!, [...novos.values()].map((l) => ({ nome: l.nome, idade: l.idade, idade_unidade: l.idade_unidade, municipio: l.amostra.municipio, uf: "RJ" })))).map((p) => [normalizar(p.nome), p] as const)) ids.set(k, p.id);
      for (let i = 0; i < entram.length; i += 200) feitas += (await gravarVarios("nvh_samples", hospitalId!, entram.slice(i, i + 200).map(({ l }) => ({ ...l.amostra, patient_id: ids.get(normalizar(l.nome))! })))).length;
    } catch (e) { throw new Error(`Entraram ${feitas} de ${entram.length}. Parou por: ${(e as Error).message} Pode importar de novo: as que já entraram são ignoradas.`); }
    return feitas;
  }, (n) => `${n} amostra(s) importada(s)`);
  return (
    <Dialog open onOpenChange={(a) => !a && !importar.isPending && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle>Importar a planilha do LACEN</DialogTitle><DialogDescription>Escolha o arquivo .xlsx (o sistema lê todas as abas dos meses) ou cole linhas copiadas do Excel nesta ordem: {COLUNAS.slice(0, 10).join(" · ")}.</DialogDescription></DialogHeader>
        <EscolherXlsx nome={lido} onArquivo={abrir} />
        <Textarea aria-label="Linhas da planilha" rows={6} className="font-mono text-xs" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Cole aqui (Ctrl+V)" />
        {estado.length > 0 && <p className="text-sm">{entram.length} entram · {estado.length - entram.length} ficam de fora · {entram.filter((e) => e.l.avisos.length).length} com data não entendida{estado.length > 300 ? ". A lista mostra as primeiras 300, com as que ficam de fora no alto." : ""}</p>}
        {estado.length > 0 && (
          <div className="max-h-72 overflow-auto rounded-lg border">
            <table className="w-full min-w-[40rem] text-xs"><thead className="sticky top-0 bg-muted text-left"><tr>{["", "Data", "GAL", "Paciente", "Exame", "Resultado", "O que acontece"].map((h) => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
              <tbody className="divide-y">{[...estado].sort((a, b) => Number(a.entra) - Number(b.entra)).slice(0, 300).map(({ l, entra, nota }) => (
                <tr key={l.linha} className={entra ? "" : "opacity-60"}><td className="px-2 py-1">{entra ? "✓" : "✕"}</td><td className="px-2 py-1">{br(l.amostra.data_notificacao)}</td><td className="px-2 py-1">{l.amostra.gal}</td><td className="px-2 py-1">{l.nome}</td><td className="px-2 py-1">{l.amostra.exame}</td><td className="px-2 py-1">{l.amostra.resultado}</td><td className="px-2 py-1">{nota}</td></tr>))}</tbody></table>
          </div>)}
        <DialogFooter>
          <Button variant="outline" disabled={importar.isPending} onClick={onFechar}>Fechar</Button>
          <Button disabled={!entram.length || !pac.data || !ams.data || importar.isPending} onClick={() => importar.mutate(undefined as never, { onSuccess: onFechar })}><FileSpreadsheet className="mr-1 h-4 w-4" />{importar.isPending ? "Importando…" : `Importar ${entram.length}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
