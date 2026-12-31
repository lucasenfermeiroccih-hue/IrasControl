import { useMemo, useState } from "react";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLista, useNvh, usePacientes } from "../api";
import { Icone } from "../components/FichaAcoes";
import { Filtros } from "../components/filtros";
import { useFiltros } from "../components/useFiltros";
import { NvhShell, Carregando } from "../components/NvhShell";
import { PacienteCartao } from "../components/PacienteCartao";
import { PacienteDialog } from "../components/PacienteDialog";
import { Falha, Lista, Selo, useParcial, Vazio } from "../components/ui";
import { idadeDoPaciente } from "../lib/gal";
import { SEXO } from "../lib/listas";
import { FAIXAS, faixa, opcoesDe } from "../lib/painel";
import { br, hoje } from "../lib/semana";
import { normalizar } from "../lib/sinan";
import type { Paciente } from "../types";

type Conta = Record<"sinan" | "exame" | "transito" | "raiva", number>;
const TEM = { sinan: "Com SINAN", exame: "Com exame", transito: "Com acidente de trânsito", raiva: "Com antirrábico" } as const;

export default function Pacientes() {
  const { pode } = useNvh();
  const pac = usePacientes();
  const nots = useLista("nvh_notifications"), ams = useLista("nvh_samples"), tra = useLista("nvh_traffic"), rai = useLista("nvh_rabies");
  const nav = useNavigate();
  const { v, set, um } = useFiltros();
  const q = v("q"), sx = v("sexo"), mu = v("municipio"), fx = v("faixa"), tem = v("tem");
  const aberto = pac.mapa.get(v("id"));
  const [ed, setEd] = useState<Paciente | null | undefined>();
  const conta = useMemo(() => {
    const m = new Map<string, Conta>();
    const mais = (id: string | null, k: keyof Conta) => { if (!id) return; const c = m.get(id) ?? { sinan: 0, exame: 0, transito: 0, raiva: 0 }; c[k]++; m.set(id, c); };
    for (const n of nots.data ?? []) if (n.status !== "cancelada") mais(n.patient_id, "sinan");
    for (const a of ams.data ?? []) if (!a.cancelada) mais(a.patient_id, "exame");
    for (const t of tra.data ?? []) if (!t.excluido) mais(t.patient_id, "transito");
    for (const r of rai.data ?? []) if (!r.excluido) mais(r.patient_id, "raiva");
    return m;
  }, [nots.data, ams.data, tra.data, rai.data]);
  const lista = useMemo(() => {
    const t = normalizar(q), h = hoje();
    return (pac.data ?? []).filter((p) => p.excluido === (tem === "excluidos") && (!sx || p.sexo === sx) && (!mu || p.municipio === mu) && (!fx || faixa(p, h) === fx)
      && (!(tem in TEM) || !!conta.get(p.id)?.[tem as keyof Conta]) && (tem !== "nada" || !conta.has(p.id))
      && (!t || normalizar([p.nome, p.prontuario, p.cns, p.mae].join(" ")).includes(t)));
  }, [pac.data, q, sx, mu, fx, tem, conta]);
  const { visiveis, mais } = useParcial(lista);
  const algum = !!(q || sx || mu || fx || tem), incluir = pode("edit") && <Button onClick={() => setEd(null)}><Plus className="mr-1 h-4 w-4" />Novo paciente</Button>;
  return (
    <NvhShell titulo="Pacientes" descricao="Clique no nome para abrir o cartão com tudo o que foi registrado do paciente" acoes={incluir}>
      <Input aria-label="Buscar paciente" placeholder="Buscar por nome, prontuário, cartão SUS ou mãe" value={q} onChange={(e) => set({ q: e.target.value })} />
      <Filtros algum={algum} limpar={() => set({ q: "", sexo: "", municipio: "", faixa: "", tem: "" })}>
        <Lista valor={tem} vazio="Todos os registros" opcoes={[...Object.entries(TEM), ["nada", "Sem nenhum registro"], ["excluidos", "Excluídos"]] as [string, string][]} onChange={um("tem")} />
        <Lista valor={sx} vazio="Todos os sexos" opcoes={SEXO} onChange={um("sexo")} />
        <Lista valor={fx} vazio="Todas as idades" opcoes={FAIXAS.map((f) => [f, f] as [string, string])} onChange={um("faixa")} />
        <Lista valor={mu} vazio="Todos os municípios" opcoes={opcoesDe((pac.data ?? []).map((p) => p.municipio))} onChange={um("municipio")} />
      </Filtros>
      {pac.isError ? <Falha erro={pac.error as Error} tentar={() => pac.refetch()} /> : pac.isLoading ? <Carregando /> : lista.length === 0
        ? <Vazio titulo={algum ? "Nenhum paciente com estes filtros" : "Nenhum paciente cadastrado"} texto={algum ? undefined : "Cadastre aqui, na ficha do SINAN ou colando a planilha do GAL."} />
        : <>
          <p className="text-sm text-muted-foreground">{lista.length.toLocaleString("pt-BR")} {lista.length === 1 ? "paciente" : "pacientes"}</p>
          <ul className="divide-y rounded-xl border bg-card">
            {visiveis.map((p) => { const c = conta.get(p.id); return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-accent/50">
                <button type="button" onClick={() => set({ id: p.id })} className="min-w-0 flex-1 basis-60 rounded py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="block truncate font-medium">{p.nome}</span>
                  <span className="block text-xs text-muted-foreground">{[p.prontuario && `pront. ${p.prontuario}`, p.nascimento && `nasc. ${br(p.nascimento)}`, idadeDoPaciente(p), p.municipio].filter(Boolean).join(" · ") || "Cadastro incompleto"}</span>
                </button>
                <span className="flex flex-wrap gap-1.5">
                  {!!c?.sinan && <Selo tom="azul">{c.sinan} SINAN</Selo>}{!!c?.exame && <Selo tom="cinza">{c.exame} {c.exame === 1 ? "exame" : "exames"}</Selo>}
                  {!!c?.transito && <Selo tom="ambar">{c.transito} trânsito</Selo>}{!!c?.raiva && <Selo tom="vermelho">{c.raiva} antirrábico</Selo>}{!c && <span className="text-xs text-muted-foreground">Sem registros</span>}
                </span>
                {pode("edit") && !p.excluido && <span className="ml-auto flex">
                  <Icone nome="Fazer SINAN" de={p.nome} icone={FileText} onClick={() => nav(`/nvh/sinan/nova?paciente=${p.id}`)} />
                  <Icone nome="Editar" de={p.nome} icone={Pencil} onClick={() => setEd(p)} />
                  <Icone nome="Excluir" de={p.nome} icone={Trash2} className="text-destructive hover:text-destructive" onClick={() => set({ id: p.id, excluir: "1" })} />
                </span>}
              </li>); })}
          </ul></>}
      {mais}
      <PacienteDialog aberto={ed !== undefined} paciente={ed} onFechar={() => setEd(undefined)} />
      {aberto && <PacienteCartao key={aberto.id} paciente={aberto} excluindo={!!v("excluir")} onFechar={() => set({ id: "", excluir: "" })} />}
    </NvhShell>
  );
}
