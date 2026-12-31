import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import municipiosRj from "../data/municipios-rj.json";
import { buscarNoHospital, gravar, useAcao, useNvh, usePacientes } from "../api";
import { hoje, idadeEm } from "../lib/semana";
import { ESCOLARIDADE, GESTANTE, RACA, SEXO, UFS, ZONA } from "../lib/listas";
import { normalizar } from "../lib/sinan";
import type { Paciente } from "../types";
import { Busca, CampoForm, Lista, Texto } from "./ui";

export const MUNICIPIOS = municipiosRj as [string, string][];
export const ibgeDe = (nome?: string | null) => MUNICIPIOS.find(([m]) => normalizar(m) === normalizar(nome ?? ""))?.[1] ?? null;
type Form = Partial<Paciente>;

export function PacienteDialog({ aberto, paciente, nomeInicial, onFechar, onSalvo }: {
  aberto: boolean; paciente?: Paciente | null; nomeInicial?: string; onFechar: () => void; onSalvo?: (p: Paciente) => void;
}) {
  const { hospitalId } = useNvh();
  const pacientes = usePacientes();
  const [f, setF] = useState<Form>({});
  const [termo, setTermo] = useState("");
  useEffect(() => { if (aberto) { setF(paciente ?? { nome: nomeInicial ?? "", uf: "RJ" }); setTermo(""); } }, [aberto, paciente, nomeInicial]);
  const set = (k: keyof Paciente) => (v: string) => setF((a) => ({ ...a, [k]: v || null }));
  const achados = useQuery({ queryKey: ["nvh", hospitalId, "busca-hospital", termo], enabled: aberto && !!hospitalId && termo.trim().length >= 3, queryFn: () => buscarNoHospital(hospitalId!, termo) });
  const salvar = useAcao(async () => {
    const { id: _i, hospital_id: _h, created_at: _c, ...resto } = f as Paciente & Record<string, unknown>;
    const dados = Object.fromEntries(Object.entries(resto).filter(([k]) => !["created_by", "updated_at"].includes(k))) as Form;
    dados.nome = (f.nome ?? "").replace(/\s+/g, " ").trim();
    if (f.nascimento) { const i = idadeEm(f.nascimento, hoje()); dados.idade = i?.valor ?? null; dados.idade_unidade = i?.unidade ?? null; }
    else dados.idade_unidade = dados.idade == null ? null : dados.idade_unidade ?? "4";
    dados.municipio_ibge = f.uf === "RJ" ? ibgeDe(f.municipio) : f.municipio_ibge ?? null;
    return gravar("nvh_patients", hospitalId!, dados, paciente?.id);
  }, "Paciente salvo");
  const igual = !paciente && f.nome ? pacientes.ativos.find((p) => normalizar(p.nome) === normalizar(f.nome!)) : undefined;
  const invalido = (f.nome ?? "").trim().length < 3 || (!!f.nascimento && f.nascimento > hoje());

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{paciente ? "Editar paciente" : "Novo paciente"}</DialogTitle>
          <DialogDescription>Estes dados preenchem sozinhos o SINAN, o GAL e o formulário de trânsito.</DialogDescription>
        </DialogHeader>
        {!paciente && (
          <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
            <CampoForm rotulo={<><Search className="mr-1 inline h-3 w-3" />Trazer do cadastro do hospital (opcional)</>} para="busca-hosp">
              <Texto id="busca-hosp" valor={termo} onChange={setTermo} placeholder="Digite ao menos 3 letras do nome" />
            </CampoForm>
            {achados.data?.map((p) => (
              <button key={p.id} type="button" className="block w-full rounded-md border bg-background px-3 py-2 text-left text-sm hover:bg-accent"
                onClick={() => { setF((a) => ({ ...a, hospital_patient_id: p.id, nome: p.full_name, prontuario: p.medical_record, nascimento: p.birth_date?.slice(0, 10) ?? null, sexo: /^m/i.test(p.gender ?? "") ? "M" : /^f/i.test(p.gender ?? "") ? "F" : a.sexo ?? null })); setTermo(""); }}>
                {p.full_name} <span className="text-xs text-muted-foreground">{[p.medical_record && `pront. ${p.medical_record}`, p.sector].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
            {achados.data?.length === 0 && <p className="text-xs text-muted-foreground">Ninguém com esse nome no cadastro do hospital.</p>}
            {achados.isError && <p className="text-xs text-destructive">{(achados.error as Error).message}</p>}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-6">
          <CampoForm rotulo="Nome completo *" className="sm:col-span-4" para="p-nome"><Texto id="p-nome" valor={f.nome} onChange={(v) => setF((a) => ({ ...a, nome: v }))} /></CampoForm>
          <CampoForm rotulo="Prontuário" className="sm:col-span-2" para="p-pront"><Texto id="p-pront" valor={f.prontuario} onChange={set("prontuario")} /></CampoForm>
          <CampoForm rotulo="Nascimento" className="sm:col-span-2" para="p-nasc"><Texto id="p-nasc" tipo="date" valor={f.nascimento} onChange={set("nascimento")} /></CampoForm>
          {f.nascimento ? (
            <CampoForm rotulo="Idade" className="sm:col-span-2"><p className="flex h-10 items-center text-sm">{(() => { const i = idadeEm(f.nascimento, hoje()); return i ? `${i.valor} ${{ "2": "dia(s)", "3": "mês(es)", "4": "ano(s)" }[i.unidade]}` : "data futura"; })()}</p></CampoForm>
          ) : (
            <CampoForm rotulo="Idade (se não souber o nascimento)" className="sm:col-span-2" para="p-idade">
              <div className="flex gap-2">
                <Texto id="p-idade" inputMode="numeric" valor={f.idade?.toString()} onChange={(v) => setF((a) => ({ ...a, idade: v ? Number(v.replace(/\D/g, "").slice(0, 3)) : null }))} />
                <Lista valor={f.idade_unidade ?? "4"} opcoes={[["4", "anos"], ["3", "meses"], ["2", "dias"], ["1", "horas"]]} onChange={set("idade_unidade")} vazio="unidade" />
              </div>
            </CampoForm>
          )}
          <CampoForm rotulo="Sexo" className="sm:col-span-2" para="p-sexo"><Lista id="p-sexo" valor={f.sexo} opcoes={SEXO} onChange={(v) => setF((a) => ({ ...a, sexo: v || null, gestante: v === "M" ? "6" : a.gestante === "6" ? null : a.gestante }))} /></CampoForm>
          <CampoForm rotulo="Gestante" className="sm:col-span-2" para="p-gest"><Lista id="p-gest" valor={f.gestante} opcoes={GESTANTE} disabled={f.sexo === "M"} onChange={set("gestante")} /></CampoForm>
          <CampoForm rotulo="Raça/cor" className="sm:col-span-2" para="p-raca"><Lista id="p-raca" valor={f.raca} opcoes={RACA} onChange={set("raca")} /></CampoForm>
          <CampoForm rotulo="Escolaridade" className="sm:col-span-2" para="p-esc"><Lista id="p-esc" valor={f.escolaridade} opcoes={ESCOLARIDADE} onChange={set("escolaridade")} /></CampoForm>
          <CampoForm rotulo="Cartão SUS" className="sm:col-span-2" para="p-cns" dica={f.cns && f.cns.replace(/\D/g, "").length !== 15 ? "O cartão tem 15 números" : undefined}><Texto id="p-cns" inputMode="numeric" valor={f.cns} onChange={set("cns")} /></CampoForm>
          <CampoForm rotulo="Nome da mãe" className="sm:col-span-4" para="p-mae"><Texto id="p-mae" valor={f.mae} onChange={set("mae")} /></CampoForm>
          <CampoForm rotulo="Telefone (com DDD)" className="sm:col-span-2" para="p-tel"><Texto id="p-tel" inputMode="tel" valor={f.telefone} onChange={set("telefone")} /></CampoForm>
          <CampoForm rotulo="Ocupação" className="sm:col-span-4" para="p-ocup"><Texto id="p-ocup" valor={f.ocupacao} onChange={set("ocupacao")} /></CampoForm>
          <CampoForm rotulo="UF" className="sm:col-span-2" para="p-uf"><Lista id="p-uf" valor={f.uf} opcoes={UFS} onChange={set("uf")} /></CampoForm>
          <CampoForm rotulo="Município de residência" className="sm:col-span-4" para="p-mun">
            {f.uf === "RJ" ? <Lista id="p-mun" valor={MUNICIPIOS.find(([m]) => normalizar(m) === normalizar(f.municipio ?? ""))?.[0]} opcoes={MUNICIPIOS.map(([m]) => [m, m] as [string, string])} onChange={set("municipio")} />
              : <Texto id="p-mun" valor={f.municipio} onChange={set("municipio")} />}
          </CampoForm>
          <CampoForm rotulo="Bairro" className="sm:col-span-2" para="p-bai"><Texto id="p-bai" valor={f.bairro} onChange={set("bairro")} /></CampoForm>
          <CampoForm rotulo="Logradouro" className="sm:col-span-3" para="p-log"><Texto id="p-log" valor={f.logradouro} onChange={set("logradouro")} /></CampoForm>
          <CampoForm rotulo="Número" className="sm:col-span-1" para="p-num"><Texto id="p-num" valor={f.numero} onChange={set("numero")} /></CampoForm>
          <CampoForm rotulo="Complemento" className="sm:col-span-2" para="p-comp"><Texto id="p-comp" valor={f.complemento} onChange={set("complemento")} /></CampoForm>
          <CampoForm rotulo="Ponto de referência" className="sm:col-span-2" para="p-ref"><Texto id="p-ref" valor={f.referencia} onChange={set("referencia")} /></CampoForm>
          <CampoForm rotulo="Distrito" className="sm:col-span-2" para="p-dis"><Texto id="p-dis" valor={f.distrito} onChange={set("distrito")} /></CampoForm>
          <CampoForm rotulo="CEP" className="sm:col-span-2" para="p-cep"><Texto id="p-cep" inputMode="numeric" valor={f.cep} onChange={set("cep")} /></CampoForm>
          <CampoForm rotulo="Zona" className="sm:col-span-2" para="p-zona"><Lista id="p-zona" valor={f.zona} opcoes={ZONA} onChange={set("zona")} /></CampoForm>
          <CampoForm rotulo="País (se mora fora do Brasil)" className="sm:col-span-2" para="p-pais"><Texto id="p-pais" valor={f.pais} onChange={set("pais")} /></CampoForm>
          <CampoForm rotulo="Observações" className="sm:col-span-6" para="p-obs"><Textarea id="p-obs" rows={2} value={f.observacoes ?? ""} onChange={(e) => set("observacoes")(e.target.value)} /></CampoForm>
        </div>
        {igual && (
          <p className="rounded-md border border-amber-600/40 bg-amber-500/10 p-2 text-sm">
            Já existe um paciente com este nome.{" "}
            {onSalvo && <button type="button" className="font-medium underline" onClick={() => { onSalvo(igual); onFechar(); }}>Usar o cadastro existente</button>}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={invalido || salvar.isPending} onClick={() => salvar.mutate(undefined as never, { onSuccess: (p) => { onSalvo?.(p); onFechar(); } })}>Salvar paciente</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Lista suspensa de pacientes do NVH, com atalho para cadastrar. */
export function SeletorPaciente({ valor, onChange, disabled }: { valor: string | null; onChange: (id: string) => void; disabled?: boolean }) {
  const { ativos, mapa } = usePacientes();
  const atual = mapa.get(valor ?? ""), data = atual?.excluido ? [...ativos, atual] : ativos;
  const [novo, setNovo] = useState(false);
  return (
    <>
      <Busca disabled={disabled} valor={valor} onChange={onChange} placeholder="Escolha o paciente" vazio="Paciente não cadastrado"
        opcoes={data.map((p) => ({ valor: p.id, rotulo: p.nome, detalhe: [p.prontuario && `pront. ${p.prontuario}`, p.nascimento?.split("-").reverse().join("/"), p.municipio].filter(Boolean).join(" · ") }))}
        rodape={<Button type="button" size="sm" variant="secondary" className="w-full" onClick={() => setNovo(true)}>Cadastrar novo paciente</Button>} />
      <PacienteDialog aberto={novo} onFechar={() => setNovo(false)} onSalvo={(p) => onChange(p.id)} />
    </>
  );
}
