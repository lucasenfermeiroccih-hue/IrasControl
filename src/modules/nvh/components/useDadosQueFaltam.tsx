import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthReady } from "@/hooks/useAuthReady";
import { gravar, gravarCarimbo, gravarConfig, lerMeuNome, useCarimbo, useConfig, useNvh } from "../api";
import { faltaNotificador, faltaPaciente, faltaUnidade, type CampoPaciente, type CampoUnidade } from "../lib/faltas";
import { GESTANTE, RACA, SEXO, UFS, ZONA } from "../lib/listas";
import { hoje, idadeEm } from "../lib/semana";
import type { Paciente } from "../types";
import { ibgeDe, MUNICIPIOS } from "./PacienteDialog";
import { CampoForm, Lista, Texto } from "./ui";

const LISTAS = { sexo: SEXO, raca: RACA, gestante: GESTANTE, uf: UFS, zona: ZONA } as const;
const ROTULO: Record<CampoPaciente, string> = { mae: "Nome da mãe", nascimento: "Data de nascimento", sexo: "Sexo", raca: "Raça/cor", gestante: "Gestante", ocupacao: "Ocupação", uf: "UF onde mora", municipio: "Município onde mora", bairro: "Bairro onde mora", zona: "Zona onde mora", telefone: "Telefone (com DDD)" };
const ROTULO_UN: Record<CampoUnidade, string> = { unidade: "Nome da unidade", cnes: "CNES (7 números)", municipio: "Município da unidade", email: "E-mail do núcleo" };
const RJ = MUNICIPIOS.map(([m]) => [m, m] as [string, string]);

/** Campos vazios do paciente, da unidade e de quem notifica, para preencher sem sair da tela. Cada um é guardado no próprio cadastro. */
export function useDadosQueFaltam(paciente?: Paciente) {
  const { hospitalId, pode } = useNvh();
  const { user } = useAuthReady();
  const { data: config } = useConfig();
  const { data: carimbo } = useCarimbo();
  const [f, setF] = useState<Partial<Record<CampoPaciente, string>>>({});
  const [u, setU] = useState<Partial<Record<CampoUnidade, string>>>({});
  const [k, setK] = useState<{ nome?: string; funcao?: string; registro?: string }>({});
  useEffect(() => setF({}), [paciente?.id]);
  const dp = faltaPaciente(paciente), du = config === undefined ? [] : faltaUnidade(config), dn = carimbo !== undefined && faltaNotificador(carimbo);
  const meu = useQuery({ queryKey: ["meu-nome", user?.id], enabled: dn && !!user, staleTime: Infinity, queryFn: () => lerMeuNome(user!.id) });
  const nome = k.nome ?? (carimbo?.nome || meu.data || "");
  const cnesRuim = !!u.cnes && !/^\d{7}$/.test(u.cnes), nascRuim = !!f.nascimento && f.nascimento > hoje();
  const sexo = f.sexo ?? paciente?.sexo, uf = f.uf ?? paciente?.uf;
  const algum = Object.values(f).some(Boolean) || Object.values(u).some(Boolean) || (!!nome.trim() && !!k.funcao?.trim());

  const salvar = async () => {
    const novos = Object.fromEntries(Object.entries(f).filter(([, v]) => v?.trim()).map(([c, v]) => [c, v!.trim()])) as Partial<Paciente>;
    if (paciente && Object.keys(novos).length) {
      if (novos.sexo === "M") novos.gestante = "6";
      if (novos.municipio || novos.uf) novos.municipio_ibge = uf === "RJ" ? ibgeDe(novos.municipio ?? paciente.municipio) : null;
      const i = novos.nascimento ? idadeEm(novos.nascimento, hoje()) : null;
      if (i) Object.assign(novos, { idade: i.valor, idade_unidade: i.unidade });
      await gravar("nvh_patients", hospitalId!, novos, paciente.id);
      setF({});
    }
    if (pode("admin") && Object.values(u).some(Boolean)) {
      const municipio = u.municipio || config?.municipio || null;
      await gravarConfig({ hospital_id: hospitalId!, unidade: u.unidade?.trim() || config?.unidade || null, cnes: u.cnes || config?.cnes || null, uf: config?.uf ?? "RJ", municipio, municipio_ibge: ibgeDe(municipio) ?? config?.municipio_ibge ?? null, email: u.email?.trim() || config?.email || null, gal_url: config?.gal_url ?? null });
      setU({});
    }
    if (dn && user && nome.trim() && k.funcao?.trim()) {
      await gravarCarimbo(hospitalId!, user.id, { nome: nome.trim(), funcao: k.funcao.trim(), registro: k.registro?.trim() || carimbo?.registro || null, imagem: carimbo?.imagem ?? null });
      setK({});
    }
  };

  const bloco = (titulo: string, dica: string, campos: ReactNode) => <fieldset className="grid gap-3 rounded-lg border border-amber-600/40 bg-amber-500/5 p-3 sm:col-span-2 sm:grid-cols-2"><legend className="px-1 text-sm font-medium">{titulo}</legend><p className="text-xs text-muted-foreground sm:col-span-2">{dica}</p>{campos}</fieldset>;
  const campos = <>
    {dp.length > 0 && bloco("Falta no cadastro do paciente", "Fica guardado no cadastro e sai também no SINAN e no GAL.", dp.map((c) => (c === "gestante" && sexo === "M" ? null : (
      <CampoForm key={c} rotulo={ROTULO[c]} para={`f-${c}`} dica={c === "nascimento" && nascRuim ? "A data está no futuro" : undefined}>
        {c in LISTAS ? <Lista id={`f-${c}`} valor={f[c]} opcoes={LISTAS[c as keyof typeof LISTAS]} onChange={(v) => setF((a) => ({ ...a, [c]: v }))} />
          : c === "municipio" && uf === "RJ" ? <Lista id="f-municipio" valor={f.municipio} opcoes={RJ} onChange={(v) => setF((a) => ({ ...a, municipio: v }))} />
            : <Texto id={`f-${c}`} tipo={c === "nascimento" ? "date" : "text"} inputMode={c === "telefone" ? "tel" : undefined} valor={f[c]} onChange={(v) => setF((a) => ({ ...a, [c]: v }))} />}
      </CampoForm>))))}
    {du.length > 0 && bloco("Falta nos dados da unidade", pode("admin") ? "Preencha uma vez. Vale para todas as fichas do núcleo." : `Peça a quem configura o NVH: ${du.map((c) => ROTULO_UN[c]).join(", ")}.`, pode("admin") && du.map((c) => (
      <CampoForm key={c} rotulo={ROTULO_UN[c]} para={`u-${c}`} dica={c === "cnes" && cnesRuim ? "O CNES tem 7 números" : undefined}>
        {c === "municipio" ? <Lista id="u-municipio" valor={u.municipio} opcoes={RJ} onChange={(v) => setU((a) => ({ ...a, municipio: v }))} />
          : <Texto id={`u-${c}`} tipo={c === "email" ? "email" : "text"} inputMode={c === "cnes" ? "numeric" : undefined} valor={u[c]} onChange={(v) => setU((a) => ({ ...a, [c]: c === "cnes" ? v.replace(/\D/g, "") : v }))} />}
      </CampoForm>)))}
    {dn && bloco("Quem notifica", "Preencha uma vez. Vira o seu carimbo; a foto dele pode ser incluída depois.", <>
      <CampoForm rotulo="Nome do notificador" para="q-nome"><Texto id="q-nome" valor={nome} onChange={(v) => setK((a) => ({ ...a, nome: v }))} /></CampoForm>
      <CampoForm rotulo="Função" para="q-funcao"><Texto id="q-funcao" valor={k.funcao} placeholder="Ex.: Enfermeiro(a)" onChange={(v) => setK((a) => ({ ...a, funcao: v }))} /></CampoForm>
      <CampoForm rotulo="Registro (opcional)" para="q-reg"><Texto id="q-reg" valor={k.registro} placeholder="Ex.: COREN-RJ 000000" onChange={(v) => setK((a) => ({ ...a, registro: v }))} /></CampoForm>
    </>)}
  </>;
  return { campos, salvar, algum, invalido: cnesRuim || nascRuim, total: dp.length + du.length + (dn ? 1 : 0) };
}
