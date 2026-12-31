import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { gravar, gravarLivro, importarLivro, rpc, useAcao, useLotes, useNvh, usePacientes } from "../api";
import { AGRAVO_RAIVA, AGRAVOS, anoDaPlanilha, COLUNAS_LIVRO, dadosTransito, eTransito, lerAbas, linkFicha, OCORRENCIAS, SO_RAIVA, SO_TB, type Leitura, type LinhaLivro, type Livro } from "../lib/livro";
import { abrirXlsx } from "../lib/planilha";
import { br, hoje, idadeEm, nomeSemana, semanaDe } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import { CampoForm, EscolherXlsx, Lista, Texto } from "./ui";

type Form = Partial<LinhaLivro> & { dados: Record<string, string> };

export function LinhaDialog({ livro, linha, onFechar }: { livro: Livro; linha: LinhaLivro | null; onFechar: () => void }) {
  const { hospitalId, pode } = useNvh();
  const { data: pacientes } = usePacientes();
  const nav = useNavigate();
  const [f, setF] = useState<Form>(linha ?? { data: hoje(), dados: {} });
  const [motivo, setMotivo] = useState<string | null>(null);
  const trava = !pode("edit") || !!linha?.excluido;
  const daFicha = !!linha?.notification_id;
  const cols = COLUNAS_LIVRO[livro].filter((c) => (!SO_RAIVA.includes(c.k) || f.agravo === AGRAVO_RAIVA || f.dados[c.k]) && (!SO_TB.includes(c.k) || f.agravo === "TUBERCULOSE" || f.dados[c.k]));
  const valor = (k: string, dado?: boolean) => (dado ? f.dados[k] : (f as unknown as Record<string, string | null>)[k]) ?? "";
  const set = (k: string, dado?: boolean) => (v: string) => setF((a) => {
    if (!dado) return { ...a, [k]: v || null };
    const d = { ...a.dados }; if (v) d[k] = v; else delete d[k];
    return { ...a, dados: d };
  });
  const salvar = useAcao((extra: Partial<LinhaLivro>) => {
    const fixos = Object.fromEntries(COLUNAS_LIVRO[livro].filter((c) => !c.dado).map((c) => [c.k, valor(c.k).trim() || null]));
    const i = f.nascimento && f.data ? idadeEm(f.nascimento, f.data) : null;
    const idade = valor("idade").trim() || (i ? `${i.valor}${{ "2": " D", "3": " M", "4": "" }[i.unidade]}` : null);
    return gravarLivro(hospitalId!, { ...fixos, idade, livro, dados: f.dados, ...extra } as Partial<LinhaLivro>, linha?.id);
  }, "Livro atualizado");
  const outra = () => salvar.mutate({}, { onSuccess: () => { setF({ data: f.data, setor: f.setor, dados: {} }); document.getElementById("l-paciente")?.focus(); } });
  /** Usa o cadastro que já existe; nome igual com outro nascimento ou prontuário é outra pessoa. */
  const seguir = useAcao(async (para: "sinan" | "transito") => {
    const iguais = (pacientes ?? []).filter((p) => !p.excluido && normalizar(p.nome) === normalizar(linha!.paciente)
      && !(p.nascimento && linha!.nascimento && p.nascimento !== linha!.nascimento) && !(p.prontuario && linha!.prontuario && p.prontuario !== linha!.prontuario));
    if (iguais.length > 1) throw new Error("Há mais de um cadastro com este nome. Abra pela aba SINAN ou Trânsito e escolha o paciente certo.");
    const m = /^(\d{1,3})\s*([a-zA-Z]*)/.exec(linha!.idade ?? "");
    const id = iguais[0]?.id ?? (await gravar("nvh_patients", hospitalId!, { nome: linha!.paciente, prontuario: linha!.prontuario, nascimento: linha!.nascimento, sexo: linha!.sexo as "M" | "F" | "I" | null, bairro: linha!.bairro, municipio: linha!.municipio,
      telefone: linha!.telefone, uf: "RJ", ...(m && !linha!.nascimento ? { idade: Number(m[1]), idade_unidade: { M: "3", D: "2", H: "1" }[m[2][0]?.toUpperCase() ?? ""] ?? "4" } : {}) })).id;
    if (para === "sinan") nav(linkFicha(linha!, id));
    else nav("/nvh/transito", { state: { paciente: id, data: linha!.sintomas ?? linha!.data, atendimento: linha!.data, dados: dadosTransito(linha!) } });
  });
  const ok = f.data && (f.paciente ?? "").trim().length >= 2 && (f.agravo ?? "").trim().length >= 2;
  return (
    <Dialog open onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{linha ? linha.paciente : livro === "agravos" ? "Nova notificação no livro" : "Novo atendimento de trauma"}</DialogTitle>
          <DialogDescription>{f.data ? `${nomeSemana(linha && linha.data === f.data ? { ano: linha.epi_year, semana: linha.epi_week } : semanaDe(f.data))}, pela data ${livro === "agravos" ? "da notificação" : "do atendimento"}` : "Falta a data"}
            {daFicha && ". Esta linha veio da ficha do SINAN: data, paciente e agravo se corrigem na ficha"}{linha?.excluido && `. Retirada do livro: ${linha.excluido_motivo ?? "ficha cancelada"}`}</DialogDescription></DialogHeader>
        <form id="f-livro" className="grid gap-3 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); if (ok && !salvar.isPending) { if (linha) salvar.mutate({}, { onSuccess: onFechar }); else outra(); } }}>
          {cols.map((c) => {
            const t = trava || (daFicha && ["data", "paciente", "agravo"].includes(c.k)), id = `l-${c.k}`, v = valor(c.k, c.dado);
            const ops = c.opcoes ?? [], original = f.dados[`${c.k}_texto`];
            return (
              <CampoForm key={c.k} para={id} className={["paciente", "agravo", "destino", "observacao", "resultado"].includes(c.k) ? "sm:col-span-4" : "sm:col-span-2"} rotulo={`${c.curto ?? c.titulo}${["data", "paciente", "agravo"].includes(c.k) ? " *" : ""}`}
                dica={original && !v ? `Na planilha estava “${original}”` : undefined}>
                {c.opcoes && c.k !== "chegada" ? <Lista id={id} valor={v} disabled={t} opcoes={[...ops, ...(v && !ops.includes(v) ? [v] : [])].map((o) => [o, c.k === "sexo" ? { M: "Masculino", F: "Feminino", I: "Ignorado" }[o] ?? o : o] as [string, string])} onChange={set(c.k, c.dado)} />
                  : <Texto id={id} valor={v} disabled={t} tipo={c.tipo === "data" ? "date" : c.tipo === "hora" && /^(\d\d:\d\d)?$/.test(v) ? "time" : "text"} lista={c.k === "agravo" ? "l-agravos" : c.k === "chegada" ? "l-chegada" : undefined}
                    onChange={(x) => set(c.k, c.dado)(c.k === "agravo" ? x.toLocaleUpperCase("pt-BR") : x)} />}
              </CampoForm>);
          })}
          <datalist id="l-agravos">{(livro === "agravos" ? AGRAVOS : OCORRENCIAS).map((a) => <option key={a} value={a} />)}</datalist>
          <datalist id="l-chegada">{COLUNAS_LIVRO.trauma.find((c) => c.k === "chegada")!.opcoes!.map((a) => <option key={a} value={a} />)}</datalist>
        </form>
        {motivo !== null && <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3"><CampoForm rotulo="Por que retirar do livro?" para="l-mot" className="flex-1"><Texto id="l-mot" valor={motivo} onChange={setMotivo} placeholder="Ex.: linha repetida" /></CampoForm>
          <Button variant="destructive" disabled={motivo.trim().length < 5 || salvar.isPending} onClick={() => salvar.mutate({ excluido: true, excluido_motivo: motivo.trim() }, { onSuccess: onFechar })}>Retirar</Button></div>}
        <DialogFooter className="flex-wrap gap-2 sm:space-x-0">
          {linha && !trava && <>
            {!daFicha && motivo === null && <Button variant="ghost" className="sm:mr-auto" onClick={() => setMotivo("")}>Retirar do livro</Button>}
            {eTransito(linha) && linha.data && <Button variant="outline" disabled={seguir.isPending || !pacientes} onClick={() => seguir.mutate("transito")}>Ficha de trânsito</Button>}
            {livro === "agravos" && linha.data && (daFicha ? <Button variant="outline" onClick={() => nav(`/nvh/sinan/${linha.notification_id}`)}>Abrir a ficha</Button>
              : <Button variant="outline" disabled={seguir.isPending || !pacientes} onClick={() => seguir.mutate("sinan")}>Fazer SINAN</Button>)}</>}
          {linha?.excluido && !daFicha && pode("edit") && <Button variant="outline" disabled={salvar.isPending} onClick={() => salvar.mutate({ excluido: false, excluido_motivo: null }, { onSuccess: onFechar })}>Voltar ao livro</Button>}
          <Button variant="outline" onClick={onFechar}>Fechar</Button>
          {!trava && !linha && <Button variant="secondary" disabled={!ok || salvar.isPending} onClick={() => salvar.mutate({}, { onSuccess: onFechar })}>Salvar e fechar</Button>}
          {!trava && <Button type="submit" form="f-livro" disabled={!ok || salvar.isPending}>{linha ? "Salvar" : "Salvar e incluir outra"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImportarDialog({ livro, onFechar }: { livro: Livro; onFechar: (ano?: number) => void }) {
  const { hospitalId, pode } = useNvh();
  const lotes = useLotes(true);
  const [arq, setArq] = useState<{ nome: string; ano: number; abas: Leitura[] } | null>(null);
  const [lendo, setLendo] = useState(false);
  const [fora, setFora] = useState<string[]>([]);
  const [and, setAnd] = useState("");
  const abrir = async (file?: File) => {
    if (!file) return;
    setLendo(true); setArq(null); setFora([]);
    await new Promise((r) => setTimeout(r, 30)); // deixa o aviso aparecer antes da leitura
    try {
      const abas = abrirXlsx(new Uint8Array(await file.arrayBuffer())).map((a) => { const l = a.ler(); return { nome: a.nome, ler: () => l }; });
      const ano = anoDaPlanilha(abas.map((a) => a.ler())) ?? Number(hoje().slice(0, 4));
      const todas = lerAbas(abas, ano, semanaDe), minhas = todas.filter((l) => l.livro === livro);
      if (!minhas.length) throw new Error(todas.length ? `Esta é a planilha ${livro === "agravos" ? "de trauma: importe na aba Trauma" : "de agravos: importe na aba Livro de agravos"}.` : "Não achei as colunas do núcleo nesta planilha. A do LACEN entra pela aba GAL / LACEN.");
      setArq({ nome: file.name, ano, abas: minhas });
    } catch (e) { toast.error("Não foi possível ler o arquivo", { description: (e as Error).message }); }
    setLendo(false);
  };
  const usar = useMemo(() => (arq?.abas ?? []).filter((a) => !fora.includes(a.aba)), [arq, fora]);
  const soma = (k: "datas" | "semanas" | "semNome") => usar.reduce((n, a) => n + a[k], 0);
  const importar = useAcao(() => importarLivro(hospitalId!, livro, arq!.ano, usar, (n, t) => setAnd(`${n.toLocaleString("pt-BR")} de ${t.toLocaleString("pt-BR")}`)),
    (r) => `${r.novas.toLocaleString("pt-BR")} linhas novas, ${r.atualizadas.toLocaleString("pt-BR")} atualizadas`);
  const desfazer = useAcao((lote: string) => rpc<number>("nvh_book_undo", { p_hospital: hospitalId, p_lote: lote }), (n) => `${n} linha(s) retirada(s)`);
  const meus = (lotes.data ?? []).filter((l) => l.livro === livro);
  return (
    <Dialog open onOpenChange={(a) => !a && !importar.isPending && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Importar a planilha {livro === "agravos" ? "de agravos" : "de trauma"}</DialogTitle><DialogDescription>Importe quantas vezes quiser: linha que já entrou não se repete, e a que você corrigiu aqui não é trocada.</DialogDescription></DialogHeader>
        <EscolherXlsx nome={lendo ? "Lendo a planilha…" : arq?.nome} onArquivo={abrir} disabled={lendo || importar.isPending} />
        {arq && <div className="space-y-3 text-sm">
          <fieldset className="space-y-1"><legend className="mb-1 font-medium">Abas encontradas (ano {arq.ano})</legend>
            {arq.abas.map((a) => <label key={a.aba} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-primary" checked={!fora.includes(a.aba)} onChange={(e) => setFora((x) => (e.target.checked ? x.filter((y) => y !== a.aba) : [...x, a.aba]))} />{a.aba} · {a.linhas.length.toLocaleString("pt-BR")} linhas</label>)}</fieldset>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {soma("datas") > 0 && <li>{soma("datas")} linha(s) com data impossível entram sem data. Ache-as no filtro “Sem data”.</li>}
            {livro === "agravos" && soma("semanas") > 0 && <li>{soma("semanas").toLocaleString("pt-BR")} linha(s) têm semana diferente da calculada pela data. Fica a semana escrita na planilha.</li>}
            {soma("semNome") > 0 && <li>{soma("semNome")} linha(s) sem paciente ou sem agravo ficam de fora.</li>}
          </ul></div>}
        {meus.length > 0 && <div className="space-y-1 text-sm"><p className="font-medium">Importações feitas</p>
          <ul className="divide-y rounded-lg border">{meus.map((l) => <li key={l.lote} className="flex items-center justify-between gap-2 px-3 py-2"><span>{new Date(l.quando).toLocaleString("pt-BR")} · {l.linhas.toLocaleString("pt-BR")} linhas</span>
            {pode("admin") && <Button size="sm" variant="ghost" disabled={desfazer.isPending || importar.isPending} onClick={() => window.confirm(`Desfazer a importação de ${br(l.quando)}? As linhas que ela trouxe saem do livro, menos as já corrigidas ou com ficha.`) && desfazer.mutate(l.lote)}>Desfazer</Button>}</li>)}</ul></div>}
        <DialogFooter><Button variant="outline" disabled={importar.isPending} onClick={() => onFechar()}>Fechar</Button>
          <Button disabled={!usar.length || importar.isPending} onClick={() => importar.mutate(undefined as never, { onSuccess: () => onFechar(arq!.ano) })}>{importar.isPending ? `Importando ${and}…` : "Importar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
