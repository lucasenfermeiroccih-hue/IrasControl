import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { excluirBusca, gravar, useAcao, useLista, useNvh } from "../api";
import { Icone } from "../components/FichaAcoes";
import { Filtros } from "../components/filtros";
import { Carregando, NvhShell } from "../components/NvhShell";
import { CampoForm, Falha, Lista, Texto, useParcial, Vazio } from "../components/ui";
import { useFiltros } from "../components/useFiltros";
import { FONTES_BUSCA, somaBusca } from "../lib/busca";
import { PERIODOS, periodo } from "../lib/painel";
import { br, hoje } from "../lib/semana";
import type { BuscaAtiva as Busca } from "../types";

const nBr = (n: number) => n.toLocaleString("pt-BR");
const num = (s: string) => (/^\d{1,5}$/.test(s.trim()) ? Number(s) : null);
export default function BuscaAtiva() {
  const { pode, hospitalId } = useNvh(), q = useLista("nvh_rounds"), h = hoje();
  const { v, set, um } = useFiltros(), p = v("p") || "30d", [de, ate] = periodo(p, h, v("de"), v("ate"));
  const nova = (): Partial<Busca> => ({ data: h, fonte: "", revisados: null, achados: 0, notificados: 0, responsavel: null, observacao: null });
  const [f, setF] = useState<Partial<Busca>>(nova);
  const lista = (q.data ?? []).filter((b) => b.data >= de && b.data <= ate && (!v("fonte") || b.fonte === v("fonte"))), t = somaBusca(lista);
  const { visiveis, mais } = useParcial(lista);
  const salvar = useAcao(() => gravar("nvh_rounds", hospitalId!, { data: f.data, fonte: f.fonte!.trim(), revisados: f.revisados ?? null, achados: f.achados ?? 0, notificados: f.notificados ?? 0, responsavel: f.responsavel?.trim() || null, observacao: f.observacao?.trim() || null }, f.id), "Busca registrada");
  const apagar = useAcao((id: string) => excluirBusca(id), "Registro excluído");
  const fontes = [...new Set([...FONTES_BUSCA, ...(q.data ?? []).map((b) => b.fonte)])];
  const erro = !f.data ? "Informe a data" : f.data > h ? "A data não pode ser futura" : (f.fonte ?? "").trim().length < 2 ? "Informe onde procurou" : f.revisados != null && (f.achados ?? 0) > f.revisados ? "Os suspeitos não podem passar dos prontuários vistos" : (f.notificados ?? 0) > (f.achados ?? 0) ? "Os notificados não podem passar dos suspeitos" : null;
  return (
    <NvhShell titulo="Busca ativa" descricao="Onde o núcleo procurou casos hoje, quantos prontuários viu e o que encontrou">
      {pode("edit") && <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); if (!erro) salvar.mutate(undefined as never, { onSuccess: () => setF({ ...nova(), data: f.data, responsavel: f.responsavel }) }); }}>
        <CampoForm rotulo="Data *" className="sm:col-span-2" para="b-da"><Texto id="b-da" tipo="date" valor={f.data} onChange={(x) => setF({ ...f, data: x })} /></CampoForm>
        <CampoForm rotulo="Onde procurou *" className="sm:col-span-2" para="b-fo"><Texto id="b-fo" lista="b-fontes" valor={f.fonte} placeholder="Ex.: Pronto-socorro" onChange={(x) => setF({ ...f, fonte: x })} /><datalist id="b-fontes">{fontes.map((x) => <option key={x} value={x} />)}</datalist></CampoForm>
        <CampoForm rotulo="Quem fez" className="sm:col-span-2" para="b-re"><Texto id="b-re" valor={f.responsavel} onChange={(x) => setF({ ...f, responsavel: x })} /></CampoForm>
        <CampoForm rotulo="Prontuários ou exames vistos" className="sm:col-span-2" para="b-rv"><Texto id="b-rv" inputMode="numeric" valor={f.revisados == null ? "" : String(f.revisados)} onChange={(x) => setF({ ...f, revisados: num(x) })} /></CampoForm>
        <CampoForm rotulo="Suspeitos encontrados" className="sm:col-span-2" para="b-ac"><Texto id="b-ac" inputMode="numeric" valor={String(f.achados ?? 0)} onChange={(x) => setF({ ...f, achados: num(x) ?? 0 })} /></CampoForm>
        <CampoForm rotulo="Notificados" className="sm:col-span-2" para="b-no"><Texto id="b-no" inputMode="numeric" valor={String(f.notificados ?? 0)} onChange={(x) => setF({ ...f, notificados: num(x) ?? 0 })} /></CampoForm>
        <CampoForm rotulo="Observação" className="sm:col-span-4" para="b-ob"><Texto id="b-ob" valor={f.observacao} onChange={(x) => setF({ ...f, observacao: x })} /></CampoForm>
        <div className="flex items-end gap-2 sm:col-span-2">{f.id && <Button type="button" variant="outline" onClick={() => setF(nova())}>Cancelar</Button>}<Button type="submit" className="flex-1" disabled={!!erro || salvar.isPending}><Plus className="mr-1 h-4 w-4" />{f.id ? "Salvar" : "Registrar"}</Button></div>
        {erro && (f.fonte || (f.achados ?? 0) > 0) && <p role="alert" className="text-sm text-destructive sm:col-span-6">{erro}</p>}
      </form>}
      <Filtros algum={!!(v("p") || v("fonte"))} limpar={() => set({ p: "", fonte: "", de: "", ate: "" })}>
        <Lista valor={p} vazio="Período" opcoes={PERIODOS} onChange={(x) => set({ p: x === "30d" ? "" : x, de: x === "livre" ? de : "", ate: x === "livre" ? ate : "" })} />
        <Lista valor={v("fonte")} vazio="Todos os lugares" opcoes={fontes.map((x) => [x, x] as [string, string])} onChange={um("fonte")} />
        {p === "livre" && <><Texto tipo="date" valor={v("de")} onChange={um("de")} /><Texto tipo="date" valor={v("ate")} onChange={um("ate")} /></>}
      </Filtros>
      {q.isError ? <Falha erro={q.error as Error} tentar={() => q.refetch()} /> : q.isLoading ? <Carregando /> : !lista.length ? <Vazio titulo="Nenhuma busca no período" texto="Registre cada lugar visitado, mesmo quando nada foi encontrado: a busca sem achado também conta." /> : <>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{([["Dias com busca", t.dias], ["Prontuários ou exames vistos", t.revisados], ["Suspeitos encontrados", t.achados], ["Notificados", t.notificados]] as const).map(([r, n]) => <div key={r} className="flex flex-col-reverse justify-end rounded-xl border bg-card p-3"><dt className="text-xs text-muted-foreground">{r}</dt><dd className="num-display text-2xl">{nBr(n)}</dd></div>)}</dl>
        <ul className="divide-y rounded-xl border bg-card">{visiveis.map((b) => (
          <li key={b.id} className="flex items-center gap-2 px-4 py-2"><div className="min-w-0 flex-1"><p className="font-medium">{b.fonte}<span className="ml-2 text-sm font-normal text-muted-foreground">{br(b.data)}</span></p>
            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{[b.revisados != null && `${nBr(b.revisados)} vistos`, `${nBr(b.achados)} ${b.achados === 1 ? "suspeito" : "suspeitos"}`, `${nBr(b.notificados)} ${b.notificados === 1 ? "notificado" : "notificados"}`, b.responsavel, b.observacao].filter(Boolean).join(" · ")}</p></div>
            {pode("edit") && <span className="flex shrink-0"><Icone nome="Editar" de={`${b.fonte}, ${br(b.data)}`} icone={Pencil} onClick={() => { setF(b); document.getElementById("b-da")?.focus(); }} /><Icone nome="Excluir" de={`${b.fonte}, ${br(b.data)}`} icone={Trash2} className="text-destructive" disabled={apagar.isPending} onClick={() => window.confirm(`Excluir a busca de ${br(b.data)} em ${b.fonte}?`) && apagar.mutate(b.id)} /></span>}</li>))}</ul>{mais}</>}
    </NvhShell>
  );
}
