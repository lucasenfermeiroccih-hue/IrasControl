import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Camera, Download, FolderOpen, Printer, RefreshCw, Save, Stamp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { baixar } from "@/modules/situational-diagnosis/lib/xlsx";
import { gravar, rpc, useAcao, useCarimbo, useConfig, useFicha, useLista, useNvh, usePacientes } from "../api";
import { CamposFicha } from "../components/CamposFicha";
import { CarimboForm } from "../components/CarimboForm";
import { Carregando, NvhShell } from "../components/NvhShell";
import { SeletorPaciente } from "../components/PacienteDialog";
import { Busca, CampoForm, Falha, Lista, Selo, Texto, Vazio } from "../components/ui";
import { gerarFicha } from "../lib/fichaPdf";
import { imprimirPronto } from "../lib/imprimir";
import { DETECCAO, STATUS_ROTULO, STATUS_TOM } from "../lib/listas";
import { br, hoje, nomeSemana, semanaDe } from "../lib/semana";
import { carregarDesenho, completar, faltando, fichaPorId, FICHAS, PRAZO_ROTULO, preencherComuns } from "../lib/sinan";
import { acharAcidente, preencherDoAcidente, resumoAcidente } from "../lib/transitoSinan";
import type { Notificacao, Respostas } from "../types";

type Form = Pick<Notificacao, "patient_id" | "agravo_id" | "data_notificacao" | "data_sintomas" | "detectado_em" | "detectado_como" | "setor" | "numero_sinan" | "recibo" | "status" | "observacoes" | "cancelada_motivo" | "ccih" | "ccih_nota" | "prazo">;
const novoForm = (paciente: string | null, agravo: string): Form => ({
  patient_id: paciente, agravo_id: agravo, data_notificacao: hoje(), data_sintomas: null, detectado_em: new Date().toISOString(), detectado_como: null, setor: null,
  numero_sinan: null, recibo: null, status: "rascunho", observacoes: null, cancelada_motivo: null, ccih: false, ccih_nota: null, prazo: fichaPorId(agravo)?.prazo ?? "semanal",
});
const doBanco = (n: Notificacao): Form => ({ ...novoForm(n.patient_id, n.agravo_id), ...Object.fromEntries(Object.keys(novoForm(null, "")).map((k) => [k, n[k as keyof Notificacao]])) } as Form);
const localDe = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

export default function SinanFicha() {
  const { id } = useParams();
  const ficha = useFicha(id);
  const atual = id ? ficha.data ?? undefined : undefined;
  if (id && ficha.isError) return <NvhShell titulo="Ficha do SINAN"><Falha erro={ficha.error as Error} tentar={() => ficha.refetch()} /></NvhShell>;
  if (id && ficha.data === undefined) return <NvhShell titulo="Ficha do SINAN"><Carregando /></NvhShell>;
  if (id && !atual) return <NvhShell titulo="Ficha do SINAN"><Vazio titulo="Ficha não encontrada"><Button asChild variant="outline"><Link to="/nvh/fichas">Voltar</Link></Button></Vazio></NvhShell>;
  return <Editor key={id ?? "nova"} atual={atual} />;
}

function Editor({ atual }: { atual?: Notificacao }) {
  const { hospitalId, pode } = useNvh();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { data: config } = useConfig(); // undefined = ainda carregando
  const { data: carimbo } = useCarimbo();
  const pac = usePacientes();
  const [f, setF] = useState<Form>(() => (atual ? doBanco(atual) : { ...novoForm(sp.get("paciente"), sp.get("agravo") ?? ""), ...(/^\d{4}-\d{2}-\d{2}$/.test(sp.get("data") ?? "") ? { data_notificacao: sp.get("data")! } : {}) }));
  const [r, setR] = useState<Respostas>(atual?.respostas ?? {});
  const [sujo, setSujo] = useState(false);
  const ficha = fichaPorId(f.agravo_id);
  const paciente = f.patient_id ? pac.mapa.get(f.patient_id) : undefined;
  const des = useQuery({ queryKey: ["sinan-desenho", ficha?.arquivo], enabled: !!ficha, staleTime: Infinity, queryFn: () => carregarDesenho(ficha!.arquivo) });
  const d = des.data;
  const trava = !pode("edit") || atual?.status === "cancelada";
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setSujo(true); setF((a) => ({ ...a, [k]: v })); };
  const mudar = useCallback((k: string, v: string) => { setSujo(true); setR((a) => { const n = { ...a }; if (v) n[k] = v; else delete n[k]; return n; }); }, []);

  const tra = useLista("nvh_traffic");
  const acidente = useMemo(() => acharAcidente(tra.data ?? [], { paciente: f.patient_id, ficha: atual, link: sp.get("transito"), agravo_id: f.agravo_id, nome: atual?.agravo ?? sp.get("nome"), data: atual?.data_notificacao ?? f.data_notificacao }),
    [tra.data, f.patient_id, f.agravo_id, f.data_notificacao, atual, sp]);
  // ficha nova: a data e o relato do acidente entram sozinhos, e saem se o paciente for trocado
  const autoF = useRef<Pick<Form, "data_sintomas" | "observacoes">>({ data_sintomas: null, observacoes: null });
  useEffect(() => {
    if (atual || trava) return;
    const antes = autoF.current, novo = { data_sintomas: acidente?.ocorrencia ?? null, observacoes: acidente ? resumoAcidente(acidente) : null };
    autoF.current = novo;
    if (antes.data_sintomas === novo.data_sintomas && antes.observacoes === novo.observacoes) return;
    setSujo(true);
    setF((a) => ({ ...a, data_sintomas: !a.data_sintomas || a.data_sintomas === antes.data_sintomas ? novo.data_sintomas : a.data_sintomas, observacoes: !a.observacoes || a.observacoes === antes.observacoes ? novo.observacoes : a.observacoes }));
  }, [acidente, atual, trava]);

  // valores que vieram do cadastro acompanham o cadastro; o que foi digitado à mão fica
  const auto = useRef<Respostas>({});
  const comuns = useMemo(() => (d && ficha && config !== undefined && pac.data && (tra.data || tra.isError) ? { ...preencherComuns(d, { ficha, paciente, config, data_notificacao: f.data_notificacao, data_sintomas: f.data_sintomas, nomeAgravo: sp.get("nome") }), ...(acidente ? preencherDoAcidente(d, acidente, config) : {}) } : null), [d, tra.data, tra.isError, acidente, ficha, paciente, config, pac.data, f.data_notificacao, f.data_sintomas, sp]);
  useEffect(() => {
    if (!comuns || trava) return;
    const antes = auto.current;
    if (JSON.stringify(antes) === JSON.stringify(comuns)) return; // releitura sem novidade não repõe o que foi apagado
    auto.current = comuns;
    if (atual && !Object.keys(antes).length) return; // ficha guardada abre como foi salva
    setR((a) => {
      const n = { ...a };
      for (const k of new Set([...Object.keys(antes), ...Object.keys(comuns)])) if (!n[k] || n[k] === antes[k]) { if (comuns[k]) n[k] = comuns[k]; else delete n[k]; }
      return n;
    });
  }, [comuns, trava, atual]);

  useEffect(() => {
    if (!sujo) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    // trocar de aba no menu também perderia o que foi digitado
    const link = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href], [data-voltar]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || (a.href && (e.ctrlKey || e.metaKey || e.shiftKey || a.origin !== window.location.origin))) return;
      if (!window.confirm("Esta ficha tem mudanças não salvas. Sair e perder o que foi digitado?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", h);
    document.addEventListener("click", link, true);
    return () => { window.removeEventListener("beforeunload", h); document.removeEventListener("click", link, true); };
  }, [sujo]);

  const salvar = useAcao(async (extra: Partial<Form>) => {
    if (!ficha) throw new Error("Escolha a ficha");
    const dados = { ...f, ...extra };
    const campoAgravo = d?.campos.find((c) => c.comum === "agravo" && c.tipo === "texto");
    const nomeDoAgravo = (!ficha.cid && campoAgravo && r[campoAgravo.id]?.trim()) || ficha.nome;
    if (dados.status === "cancelada" && (dados.cancelada_motivo ?? "").trim().length < 5) throw new Error("Escreva o motivo do cancelamento");
    const n = await gravar("nvh_notifications", hospitalId!, { ...dados, agravo: nomeDoAgravo, cid: ficha.cid, arquivo: ficha.arquivo, respostas: r }, atual?.id);
    // a ficha já está salva: se só o vínculo falhar, avisa e segue
    if (acidente && acidente.notification_id !== n.id && n.status !== "cancelada") await gravar("nvh_traffic", hospitalId!, { notification_id: n.id }, acidente.id).catch(() => toast.warning("Ficha salva, mas sem vínculo com o acidente. Salve de novo."));
    return n;
  }, "Ficha salva");
  const gravarFicha = (extra: Partial<Form> = {}, depois?: (n: Notificacao) => void) => salvar.mutate(extra, {
    onSuccess: (n) => {
      setSujo(false); setF(doBanco(n)); setR(n.respostas);
      if (atual?.carimbo && !n.carimbo) toast.info("A ficha mudou: carimbe de novo");
      depois?.(n);
      if (!atual) nav(`/nvh/sinan/${n.id}`, { replace: true });
    },
  });
  const carimbar = useAcao((remover: boolean) => rpc("nvh_stamp", { p_id: atual!.id, p_remover: remover }), (_r) => "Carimbo atualizado");
  const [fotoAberta, setFotoAberta] = useState(false);
  // o carimbo vale para o que está guardado: salva antes, se algo mudou
  const assinar = () => (sujo ? gravarFicha({}, () => carimbar.mutate(false)) : carimbar.mutate(false));
  const pdf = useAcao(async (imprimir: boolean) => {
    const { bytes, nome } = await gerarFicha({ agravo_id: ficha!.id, arquivo: ficha!.arquivo, respostas: r, observacoes: f.observacoes, carimbo: sujo ? null : atual?.carimbo ?? null, data_notificacao: f.data_notificacao }, paciente?.nome, config?.unidade);
    if (!imprimir) baixar(bytes, nome, "application/pdf");
    else await imprimirPronto({ bytes, nome, titulo: ficha!.nome });
  });
  const falta = d ? faltando(d, r) : [];
  const saidas = <>
    <Button variant="outline" disabled={!d || pdf.isPending} onClick={() => pdf.mutate(false)}><Download className="mr-1 h-4 w-4" />PDF</Button>
    <Button variant="outline" disabled={!d || pdf.isPending} onClick={() => pdf.mutate(true)}><Printer className="mr-1 h-4 w-4" />Imprimir</Button>
    {!trava && <Button disabled={!ficha || !d || salvar.isPending} onClick={() => gravarFicha()}><Save className="mr-1 h-4 w-4" />Salvar</Button>}
  </>;
  const semana = f.data_notificacao ? semanaDe(f.data_notificacao) : null;

  return (
    <NvhShell titulo={ficha?.nome ?? "Nova ficha do SINAN"} descricao={ficha ? `${ficha.cid ? `CID ${ficha.cid} · ` : ""}Notificação ${PRAZO_ROTULO[f.prazo].toLowerCase()}${semana ? ` · ${nomeSemana(semana)}` : ""}` : "Escolha o agravo e o paciente"}
      acoes={<>
        <Button asChild variant="ghost"><Link to="/nvh/fichas"><FolderOpen className="mr-1 h-4 w-4" />Fichas salvas</Link></Button>
        {saidas}
      </>}>
      <section className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6">
        <CampoForm rotulo="Ficha do SINAN *" className="sm:col-span-3" dica={atual ? "Para trocar de agravo, cancele esta e abra outra ficha" : undefined}>
          <Busca disabled={!!atual || trava} valor={f.agravo_id || null} placeholder="Digite o agravo ou o CID" onChange={(v) => {
            const nova = fichaPorId(v); if (!nova || v === f.agravo_id) return;
            auto.current = {}; setR({}); setSujo(true); setF((a) => ({ ...a, agravo_id: v, prazo: nova.prazo }));
          }} opcoes={FICHAS.map((x) => ({ valor: x.id, rotulo: x.nome, detalhe: `${x.cid ? `CID ${x.cid} · ` : ""}${x.grupo} · ${PRAZO_ROTULO[x.prazo]}` }))} />
        </CampoForm>
        <CampoForm rotulo="Paciente *" className="sm:col-span-3"><SeletorPaciente disabled={trava} valor={f.patient_id} onChange={(v) => set("patient_id", v)} /></CampoForm>
        <CampoForm rotulo="Data da notificação *" className="sm:col-span-2" para="n-data" dica="Define a semana epidemiológica"><Texto id="n-data" tipo="date" valor={f.data_notificacao} disabled={trava} onChange={(v) => v && set("data_notificacao", v)} /></CampoForm>
        <CampoForm rotulo={d?.campos.find((c) => c.comum === "data_sintomas")?.rotulo ?? "Data dos primeiros sintomas"} className="sm:col-span-2" para="n-sint"><Texto id="n-sint" tipo="date" valor={f.data_sintomas} disabled={trava} onChange={(v) => set("data_sintomas", v || null)} /></CampoForm>
        <CampoForm rotulo="Prazo" className="sm:col-span-2" para="n-prazo" dica="Confirme na lista nacional vigente"><Lista id="n-prazo" valor={f.prazo} opcoes={Object.entries(PRAZO_ROTULO)} disabled={trava} onChange={(v) => v && set("prazo", v as Form["prazo"])} /></CampoForm>
        <CampoForm rotulo="Detectado em" className="sm:col-span-2" para="n-det" dica="O prazo conta da suspeita"><Texto id="n-det" tipo="datetime-local" valor={localDe(f.detectado_em)} disabled={trava} onChange={(v) => v && set("detectado_em", new Date(v).toISOString())} /></CampoForm>
        <CampoForm rotulo="Como foi detectado" className="sm:col-span-2" para="n-como"><Lista id="n-como" valor={f.detectado_como} opcoes={DETECCAO.map((x) => [x, x] as [string, string])} disabled={trava} onChange={(v) => set("detectado_como", v || null)} /></CampoForm>
        <CampoForm rotulo="Setor" className="sm:col-span-2" para="n-setor"><Texto id="n-setor" valor={f.setor} disabled={trava} onChange={(v) => set("setor", v || null)} /></CampoForm>
      </section>

      {ficha && !d && (des.isError ? <Vazio titulo="Não foi possível abrir a ficha" texto={(des.error as Error).message}><Button variant="outline" onClick={() => des.refetch()}>Tentar de novo</Button></Vazio> : <Carregando />)}
      {!ficha && <Vazio titulo="Escolha a ficha do SINAN" texto={`${FICHAS.length} agravos com a ficha oficial do Ministério da Saúde.`} />}
      {d && ficha && (
        <>
          {falta.length > 0 && <p className="rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-sm">Falta preencher: {falta.map((c) => c.rotulo).join(", ")}.</p>}
          {!trava && comuns && atual && (
            <Button variant="outline" size="sm" onClick={() => { setSujo(true); setR((a) => completar(a, comuns)); if (acidente) setF((a) => ({ ...a, data_sintomas: a.data_sintomas ?? acidente.ocorrencia, observacoes: a.observacoes ?? resumoAcidente(acidente) })); }}><RefreshCw className="mr-1 h-4 w-4" />Completar os vazios com o cadastro{acidente && " e o acidente"}</Button>
          )}
          {acidente && !atual && <p className="rounded-lg border bg-muted/50 px-3 py-2 text-sm">Preenchida com a ficha de trânsito de {br(acidente.ocorrencia)}. O que o SINAN não tem quadro para receber está nas observações. Confira antes de salvar.</p>}
          <CamposFicha desenho={d} valores={r} mudar={mudar} trava={trava} />
          <section className="rounded-xl border bg-card p-4">
            <CampoForm rotulo="Informações complementares e observações" para="n-obs" dica="Se não couber no quadro da ficha, sai em folha anexa"><Textarea id="n-obs" rows={4} disabled={trava} value={f.observacoes ?? ""} onChange={(e) => set("observacoes", e.target.value || null)} /></CampoForm>
          </section>
          <section className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6">
            <div className="flex flex-wrap items-center gap-2 sm:col-span-6">
              <h2 className="mr-auto font-semibold">Envio</h2>
              <Selo tom={STATUS_TOM[f.status]}>{STATUS_ROTULO[f.status]}</Selo>
              {atual?.carimbo ? <Selo tom="verde">Carimbada por {atual.carimbo.nome}</Selo> : <Selo tom="cinza">Sem carimbo</Selo>}
              {!trava && atual && (atual.carimbo
                ? <Button size="sm" variant="ghost" disabled={carimbar.isPending} onClick={() => carimbar.mutate(true)}>Retirar carimbo</Button>
                : <>
                  {carimbo && <Button size="sm" variant="outline" disabled={salvar.isPending || carimbar.isPending} onClick={assinar}><Stamp className="mr-1 h-4 w-4" />Carimbar com o meu</Button>}
                  <Button size="sm" variant="outline" disabled={salvar.isPending || carimbar.isPending} onClick={() => setFotoAberta(true)}><Camera className="mr-1 h-4 w-4" />{carimbo ? "Nova foto do carimbo" : "Fotografar meu carimbo"}</Button>
                </>)}
              {!trava && !atual && <span className="text-xs text-muted-foreground">Salve a ficha para carimbar</span>}
            </div>
            {atual?.carimbo?.imagem && <img src={atual.carimbo.imagem} alt={`Carimbo de ${atual.carimbo.nome}`} className="max-h-24 max-w-full rounded border bg-white p-2 sm:col-span-6" />}
            <CampoForm rotulo="Situação" className="sm:col-span-2" para="n-st"><Lista id="n-st" valor={f.status} opcoes={Object.entries(STATUS_ROTULO)} disabled={trava} onChange={(v) => v && set("status", v as Form["status"])} /></CampoForm>
            <CampoForm rotulo="Nº do SINAN" className="sm:col-span-2" para="n-num"><Texto id="n-num" valor={f.numero_sinan} disabled={trava} onChange={(v) => set("numero_sinan", v || null)} /></CampoForm>
            <CampoForm rotulo="Recebido por / protocolo" className="sm:col-span-2" para="n-rec"><Texto id="n-rec" valor={f.recibo} disabled={trava} onChange={(v) => set("recibo", v || null)} /></CampoForm>
            {f.status === "cancelada" && <CampoForm rotulo="Motivo do cancelamento *" className="sm:col-span-6" para="n-mot"><Texto id="n-mot" valor={f.cancelada_motivo} disabled={trava} onChange={(v) => set("cancelada_motivo", v || null)} /></CampoForm>}
            <label className="flex items-center gap-2 text-sm sm:col-span-6"><Checkbox checked={f.ccih} disabled={trava} onCheckedChange={(v) => set("ccih", v === true)} />Compartilhar o caso com a CCIH (nome, setor, agravo e recado)</label>
            {f.ccih && <CampoForm rotulo="Recado para a CCIH" className="sm:col-span-6" para="n-ccih"><Texto id="n-ccih" valor={f.ccih_nota} disabled={trava} placeholder="Ex.: precaução por gotículas, aguardando PCR" onChange={(v) => set("ccih_nota", v || null)} /></CampoForm>}
          </section>
          {/* folga no celular: o aviso de "Ficha salva" não cobre os botões */}
          <div className="flex flex-wrap items-center justify-end gap-2 pb-32 sm:pb-0">
            {sujo && !trava && <p className="mr-auto text-sm text-muted-foreground">Há mudanças não salvas{atual?.carimbo ? ". O carimbo só sai na ficha salva" : ""}</p>}
            {saidas}
          </div>
          <Dialog open={fotoAberta} onOpenChange={setFotoAberta}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Carimbo para assinar a ficha</DialogTitle>
                <DialogDescription>Fica guardado como o seu carimbo para as próximas fichas. As já carimbadas não mudam.</DialogDescription>
              </DialogHeader>
              <CarimboForm atual={carimbo} botao="Salvar e carimbar esta ficha" aoSalvar={() => { setFotoAberta(false); assinar(); }} />
            </DialogContent>
          </Dialog>
        </>
      )}
    </NvhShell>
  );
}
