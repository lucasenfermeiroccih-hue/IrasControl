/** Cartão do paciente: cadastro e tudo o que foi registrado dele, com imprimir, editar e excluir. */
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Car, Eye, FilePlus2, FileText, FlaskConical, Loader2, Pencil, Printer, RotateCcw, Syringe, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { gravar, useAcao, useLista, useLivroDoPaciente, useNvh, usePacientes, type Tabelas } from "../api";
import { RABIES_STATUS } from "../lib/areas";
import { proximaDose } from "../lib/antirrabico";
import { atrasada, idadeDoPaciente, situacao, SITUACAO } from "../lib/gal";
import { imprimirPronto } from "../lib/imprimir";
import { ESCOLARIDADE, GESTANTE, RACA, SEXO, STATUS_ROTULO, STATUS_TOM, ZONA } from "../lib/listas";
import { resumoPdf } from "../lib/resumoPdf";
import { br, hoje, nomeSemana } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import type { Opcao, Paciente } from "../types";
import { ExcluirFicha, Icone, VerPdf } from "./FichaAcoes";
import { PacienteDialog } from "./PacienteDialog";
import { Falha, Selo } from "./ui";
import { usePdfs } from "./usePdfs";

type Tipo = "sinan" | "livro" | "exame" | "transito" | "raiva";
type Tom = Parameters<typeof Selo>[0]["tom"];
interface Item { id: string; tipo: Tipo; data: string; titulo: string; detalhe: string; selo: string; tom: Tom; acoes: ReactNode }
const TIPO: Record<Tipo, { rotulo: string; um: string; icone: LucideIcon; cor: string }> = {
  sinan: { rotulo: "SINAN", um: "Ficha do SINAN", icone: FileText, cor: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  livro: { rotulo: "Notificações", um: "Linha do livro", icone: BookOpen, cor: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  exame: { rotulo: "Exames", um: "Exame", icone: FlaskConical, cor: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  transito: { rotulo: "Trânsito", um: "Acidente de trânsito", icone: Car, cor: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  raiva: { rotulo: "Antirrábico", um: "Atendimento antirrábico", icone: Syringe, cor: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
};
const nome = (l: readonly Opcao[], v?: string | null) => l.find(([c]) => c === v)?.[1] ?? "";
const cadastro = (p: Paciente): [string, string][] => [
  ["Prontuário", p.prontuario ?? ""], ["Nascimento", br(p.nascimento)], ["Idade", idadeDoPaciente(p)], ["Sexo", nome(SEXO, p.sexo)], ["Gestante", p.sexo === "M" ? "" : nome(GESTANTE, p.gestante)],
  ["Raça/cor", nome(RACA, p.raca)], ["Escolaridade", nome(ESCOLARIDADE, p.escolaridade)], ["Cartão SUS", p.cns ?? ""], ["Mãe", p.mae ?? ""], ["Telefone", p.telefone ?? ""], ["Ocupação", p.ocupacao ?? ""],
  ["Endereço", [[p.logradouro, p.numero].filter(Boolean).join(", "), p.complemento].filter(Boolean).join(" · ")], ["Bairro", p.bairro ?? ""], ["Município", [p.municipio, p.uf].filter(Boolean).join("/")], ["CEP", p.cep ?? ""], ["Zona", nome(ZONA, p.zona)],
  ["Referência", p.referencia ?? ""], ["Observações", p.observacoes ?? ""],
];

export function PacienteCartao({ paciente: p, excluindo = false, onFechar }: { paciente: Paciente; /** já abre perguntando se exclui */ excluindo?: boolean; onFechar: () => void }) {
  const { hospitalId, hospitalName, pode } = useNvh();
  const nav = useNavigate();
  const { ativos } = usePacientes();
  const nots = useLista("nvh_notifications"), ams = useLista("nvh_samples"), tra = useLista("nvh_traffic"), rai = useLista("nvh_rabies"), livro = useLivroDoPaciente(p);
  const pdfs = usePdfs();
  const [aba, setAba] = useState<Tipo | "">("");
  const [editar, setEditar] = useState(false);
  const [excluir, setExcluir] = useState<{ chave: string; texto: string; fazer: (m: string) => Promise<unknown> } | null>(null);
  const [sair, setSair] = useState(excluindo);
  const apagar = useAcao((m: string) => excluir!.fazer(m), "Registro excluído");
  const tirar = useAcao((m: string) => gravar("nvh_patients", hospitalId!, { excluido: true, excluido_motivo: m }, p.id), "Paciente excluído");
  const voltar = useAcao(() => gravar("nvh_patients", hospitalId!, { excluido: false }, p.id), "Paciente restaurado");
  const edita = pode("edit") && !p.excluido;

  const listas = [nots, ams, tra, rai, livro], falha = listas.find((q) => q.isError), pronto = listas.every((q) => q.data);
  const itens = useMemo<Item[]>(() => {
    if (!pronto) return [];
    const out: Item[] = [], h = hoje();
    const lixeira = <K extends keyof Tabelas>(tabela: K, id: string, de: string, texto: string, dados: (m: string) => Partial<Tabelas[K]> & { justificativa?: string }) => edita &&
      <Icone nome="Excluir" de={de} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => setExcluir({ chave: id, texto, fazer: (m) => gravar(tabela, hospitalId!, dados(m), id) })} />;
    const ocupado = pdfs.sinan.isPending || pdfs.transito.isPending;
    for (const n of nots.data!) if (n.patient_id === p.id && n.status !== "cancelada") out.push({ id: n.id, tipo: "sinan", data: n.data_notificacao, titulo: n.agravo, selo: STATUS_ROTULO[n.status], tom: STATUS_TOM[n.status],
      detalhe: [nomeSemana({ ano: n.epi_year, semana: n.epi_week }), n.setor, n.numero_sinan && `nº ${n.numero_sinan}`, n.carimbo_nome && `carimbada por ${n.carimbo_nome}`].filter(Boolean).join(" · "),
      acoes: <><Icone nome="Ver" de={n.agravo} icone={Eye} className="[@media(pointer:coarse)]:hidden" disabled={ocupado} onClick={() => pdfs.sinan.mutate({ n, modo: "ver" })} /><Icone nome="Imprimir" de={n.agravo} icone={Printer} disabled={ocupado} onClick={() => pdfs.sinan.mutate({ n, modo: "imprimir" })} />
        {edita && <Icone nome="Editar" de={n.agravo} icone={Pencil} onClick={() => nav(`/nvh/sinan/${n.id}`)} />}{lixeira("nvh_notifications", n.id, n.agravo, `${n.agravo}, ${br(n.data_notificacao)}. Ela sai do livro e das contagens e não pode voltar a ser editada.${["enviada", "encerrada"].includes(n.status) ? " Esta ficha já foi enviada: avise quem a recebeu." : ""}`, (m) => ({ status: "cancelada" as const, cancelada_motivo: m }))}</> });
    for (const a of ams.data!) if (a.patient_id === p.id && !a.cancelada) { const s = situacao(a); out.push({ id: a.id, tipo: "exame", data: a.data_notificacao ?? a.coleta ?? a.created_at.slice(0, 10), titulo: a.exame, selo: SITUACAO[s], tom: s === "resultado" ? "verde" : s === "rejeitada" || atrasada(a, h) ? "vermelho" : "ambar",
      detalhe: [a.gal && `GAL ${a.gal}`, a.material, a.coleta && `coleta ${br(a.coleta)}`, a.envio && `envio ${br(a.envio)}`, a.resultado && `resultado: ${a.resultado}`, a.rejeitada_motivo].filter(Boolean).join(" · "),
      acoes: <><Icone nome={edita ? "Editar" : "Abrir"} de={a.exame} icone={edita ? Pencil : Eye} onClick={() => nav(`/nvh/gal?id=${a.id}`)} />{lixeira("nvh_samples", a.id, a.exame, `Exame ${a.exame}${a.gal ? `, GAL ${a.gal}` : ""}. Ele fica como cancelado no GAL / LACEN.`, (m) => ({ cancelada: true, justificativa: m }))}</> }); }
    for (const t of tra.data!) if (t.patient_id === p.id && !t.excluido) { const de = `acidente de ${br(t.ocorrencia)}`; out.push({ id: t.id, tipo: "transito", data: t.ocorrencia, titulo: "Acidente de trânsito", selo: t.enviado_em ? "Enviado ao estado" : "Falta enviar ao estado", tom: t.enviado_em ? "verde" : "ambar",
      detalhe: [`atendimento ${br(t.atendimento)}`, t.numero_estado && `nº ${t.numero_estado}`].filter(Boolean).join(" · "),
      acoes: <><Icone nome="Ver" de={de} icone={Eye} className="[@media(pointer:coarse)]:hidden" disabled={ocupado} onClick={() => pdfs.transito.mutate({ t, modo: "ver" })} /><Icone nome="Imprimir" de={de} icone={Printer} disabled={ocupado} onClick={() => pdfs.transito.mutate({ t, modo: "imprimir" })} />
        {edita && <Icone nome="Editar" de={de} icone={Pencil} onClick={() => nav(`/nvh/transito?id=${t.id}`)} />}{lixeira("nvh_traffic", t.id, de, `Acidente de ${br(t.ocorrencia)}. A ficha sai da lista e não pode voltar a ser editada.${t.enviado_em ? " Ela já foi enviada ao Estado: avise a Secretaria." : ""}`, (m) => ({ excluido: true, excluido_motivo: m }))}</> }); }
    for (const r of rai.data!) if (r.patient_id === p.id && !r.excluido) { const d = r.status === "em_andamento" ? proximaDose(r.doses) : null; out.push({ id: r.id, tipo: "raiva", data: r.exposicao, titulo: `Antirrábico: ${r.especie}`, selo: d ? `Dia ${d.dia}: ${br(d.prevista)}` : RABIES_STATUS[r.status], tom: d ? (d.prevista < h ? "vermelho" : "azul") : "verde",
      detalhe: [r.tipo_exposicao, r.local_lesao, `${r.doses.filter((x) => x.aplicada).length} de ${r.doses.length} doses`, r.soro_ml && `soro ${r.soro_ml} mL`].filter(Boolean).join(" · "),
      acoes: <><Icone nome={edita ? "Editar" : "Abrir"} de={r.especie} icone={edita ? Pencil : Eye} onClick={() => nav(`/nvh/antirrabico?id=${r.id}`)} />{lixeira("nvh_rabies", r.id, r.especie, `Atendimento antirrábico, exposição em ${br(r.exposicao)}. Ele sai da lista e da Conferência.`, (m) => ({ excluido: true, excluido_motivo: m }))}</> }); }
    for (const l of livro.data!) out.push({ id: l.id, tipo: "livro", data: l.data ?? "", titulo: l.agravo, selo: l.evolucao ?? (l.livro === "trauma" ? "Trauma" : "Sem evolução"), tom: l.evolucao === "Óbito" ? "vermelho" : l.evolucao === "Alta" ? "verde" : "cinza",
      detalhe: [l.livro === "trauma" ? "livro do trauma" : "livro de agravos", l.setor, l.prontuario && `BAM/pront. ${l.prontuario}`, l.notification_id && "veio da ficha do SINAN", l.observacao].filter(Boolean).join(" · "),
      acoes: <Icone nome="Abrir no livro" de={l.agravo} icone={BookOpen} onClick={() => nav(`/nvh/${l.livro === "trauma" ? "trauma" : "livro"}?ano=${l.epi_year}&q=${encodeURIComponent(l.paciente)}`)} /> });
    return out.sort((a, b) => b.data.localeCompare(a.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, nots.data, ams.data, tra.data, rai.data, livro.data, p, edita, pdfs.sinan.isPending, pdfs.transito.isPending]);
  const n = (t: Tipo) => itens.filter((i) => i.tipo === t).length;
  const segura = itens.filter((i) => i.tipo !== "livro").length;
  const imprimir = useAcao(async () => {
    const bloco = (t: Tipo) => ({ titulo: `${TIPO[t].rotulo} (${n(t)})`, colunas: [["Data", 10], ["Registro", 28], ["Detalhes", 44], ["Situação", 18]] as [string, number][], linhas: itens.filter((i) => i.tipo === t).map((i) => [br(i.data), i.titulo, i.detalhe, i.selo]) });
    const bytes = await resumoPdf({ hospitalId: hospitalId!, hospitalName, titulo: p.nome, aviso: "Resumo do paciente no Núcleo de Vigilância Hospitalar. Contém dados pessoais de saúde: uso restrito (LGPD)",
      blocos: [{ titulo: "Cadastro", pares: cadastro(p).filter(([, v]) => v) }, ...(Object.keys(TIPO) as Tipo[]).map(bloco)] });
    await imprimirPronto({ bytes, titulo: p.nome, nome: `paciente-${normalizar(p.nome).replace(/[^a-z0-9]+/g, "-")}.pdf` });
  });
  const iniciais = p.nome.trim().split(/\s+/), dados = cadastro(p), repetido = !p.excluido && ativos.some((x) => x.id !== p.id && normalizar(x.nome) === normalizar(p.nome));
  const novo: [string, string, LucideIcon][] = [["SINAN", `/nvh/sinan/nova?paciente=${p.id}`, FileText], ["Exame", `/nvh/gal?paciente=${p.id}`, FlaskConical], ["Acidente", `/nvh/transito?paciente=${p.id}`, Car], ["Antirrábico", `/nvh/antirrabico?paciente=${p.id}`, Syringe]];
  const visiveis = itens.filter((i) => !aba || i.tipo === aba);
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="flex h-[100dvh] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:h-[94dvh] sm:w-[96vw]">
        <DialogHeader className="space-y-3 border-b bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-4 pr-12 text-left sm:p-6 sm:pr-14">
          <div className="flex items-center gap-4">
            <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-lg font-semibold text-primary-foreground shadow-lg">{`${iniciais[0][0]}${iniciais.length > 1 ? iniciais[iniciais.length - 1][0] : ""}`.toUpperCase()}</span>
            <div className="min-w-0">
              <DialogTitle className="break-words text-xl sm:text-2xl">{p.nome}</DialogTitle>
              <DialogDescription>{[idadeDoPaciente(p), nome(SEXO, p.sexo), p.prontuario && `prontuário ${p.prontuario}`, p.municipio].filter(Boolean).join(" · ") || "Cadastro incompleto"}</DialogDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {edita && novo.map(([r, para, I]) => <Button key={r} size="sm" variant="outline" aria-label={`Novo: ${r}`} onClick={() => nav(para)}><I className="mr-1 h-3.5 w-3.5" />+ {r}</Button>)}
            <span className="flex sm:ml-auto">
              <Icone nome="Imprimir tudo" de={p.nome} icone={imprimir.isPending ? Loader2 : Printer} className={imprimir.isPending ? "[&>svg]:animate-spin" : ""} disabled={!pronto || imprimir.isPending} onClick={() => imprimir.mutate(undefined as never)} />
              {edita && <><Icone nome="Editar cadastro" de={p.nome} icone={Pencil} onClick={() => setEditar(true)} /><Icone nome="Excluir paciente" de={p.nome} icone={Trash2} className="text-destructive hover:text-destructive" disabled={!pronto} onClick={() => setSair(true)} /></>}
            </span>
          </div>
          {p.excluido && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm"><span className="flex-1">Paciente excluído. Motivo: {p.excluido_motivo}</span>{pode("edit") && <Button size="sm" variant="outline" disabled={voltar.isPending} onClick={() => voltar.mutate(undefined as never)}><RotateCcw className="mr-1 h-3.5 w-3.5" />Restaurar</Button>}</div>}
          {repetido && <p className="text-sm text-amber-700 dark:text-amber-300">Há outro cadastro com este nome. Confira se é a mesma pessoa.</p>}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[1fr_20rem] lg:overflow-hidden">
          <section className="space-y-3 p-4 sm:p-6 lg:overflow-y-auto" aria-label="Registros do paciente">
            {falha ? <Falha erro={falha.error as Error} tentar={() => listas.forEach((q) => q.isError && void q.refetch())} /> : !pronto ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" /></div> : <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Tipo de registro">
                {(Object.keys(TIPO) as Tipo[]).map((t) => { const I = TIPO[t].icone; return (
                  <button key={t} type="button" aria-pressed={aba === t} onClick={() => setAba(aba === t ? "" : t)} className={cn("flex items-center gap-2.5 rounded-xl border bg-card p-2.5 text-left transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", aba === t && "border-primary ring-1 ring-primary")}>
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", TIPO[t].cor)}><I className="h-4 w-4" /></span>
                    <span className="min-w-0"><span className="block text-xl font-semibold leading-tight">{n(t)}</span><span className="block truncate text-xs text-muted-foreground">{TIPO[t].rotulo}</span></span>
                  </button>); })}
              </div>
              <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{aba ? TIPO[aba].rotulo : "Tudo, do mais recente ao mais antigo"}</h3>{aba && <Button size="sm" variant="ghost" onClick={() => setAba("")}>Ver tudo</Button>}</div>
              {!visiveis.length ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground"><FilePlus2 className="mx-auto mb-2 h-7 w-7" />{aba ? "Nenhum registro deste tipo." : "Nada registrado ainda. Use os botões acima para começar."}</p> : (
                <ul className="space-y-2">{visiveis.map((i) => { const I = TIPO[i.tipo].icone; return (
                  <li key={i.tipo + i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-3 py-2">
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", TIPO[i.tipo].cor)} title={TIPO[i.tipo].um}><I className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1 basis-44"><span className="block break-words font-medium">{i.titulo}</span><span className="block break-words text-xs text-muted-foreground">{[br(i.data) || "sem data", i.detalhe].filter(Boolean).join(" · ")}</span></span>
                    <Selo tom={i.tom}>{i.selo}</Selo><span className="ml-auto flex">{i.acoes}</span>
                  </li>); })}</ul>)}
              {n("livro") > 0 && (!aba || aba === "livro") && <p className="text-xs text-muted-foreground">As notificações vêm da planilha e são achadas pelo nome ou prontuário: confira se não é um homônimo.</p>}
            </>}
          </section>
          <aside className="border-t bg-muted/20 p-4 sm:p-6 lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Cadastro">
            <h3 className="mb-3 font-semibold">Cadastro</h3>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm lg:grid-cols-1">{dados.filter(([, v]) => v).map(([r, v]) => <div key={r} className="min-w-0"><dt className="text-xs text-muted-foreground">{r}</dt><dd className="break-words">{v}</dd></div>)}</dl>
            {dados.some(([r, v]) => !v && !["Gestante", "Referência", "Observações"].includes(r)) && <p className="mt-3 text-xs text-muted-foreground">Falta preencher: {dados.filter(([r, v]) => !v && !["Gestante", "Referência", "Observações"].includes(r)).map(([r]) => r.toLowerCase().replace("sus", "SUS").replace("cep", "CEP")).join(", ")}.</p>}
          </aside>
        </div>
        <PacienteDialog aberto={editar} paciente={p} onFechar={() => setEditar(false)} />
        <VerPdf pdf={pdfs.vendo} onFechar={() => pdfs.setVendo(null)} />
        {excluir && <ExcluirFicha key={excluir.chave} titulo="Excluir este registro?" botao="Excluir registro" texto={excluir.texto} ocupado={apagar.isPending} onFechar={() => setExcluir(null)} onExcluir={(m) => apagar.mutate(m, { onSuccess: () => setExcluir(null) })} />}
        {sair && pronto && <ExcluirFicha titulo="Excluir este paciente?" botao="Excluir paciente" ocupado={tirar.isPending} onFechar={() => setSair(false)} onExcluir={(m) => tirar.mutate(m, { onSuccess: () => { setSair(false); onFechar(); } })}
          texto={`${p.nome} sai da lista e das buscas. O cadastro fica em “Excluídos” e pode ser restaurado.`}
          bloqueio={segura ? `Este paciente tem ${segura} ${segura === 1 ? "registro ativo" : "registros ativos"} (SINAN, exame, trânsito ou antirrábico). Exclua cada um pela lixeira da linha antes de excluir o paciente, para nenhuma notificação ficar sem dono.` : undefined} />}
      </DialogContent>
    </Dialog>
  );
}
