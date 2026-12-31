/** O que cada painel do NVH mostra: números do topo, quadros e filtros. */
import { AlertTriangle, Ambulance, BedDouble, CheckCircle2, Clock, FileText, FlaskConical, HeartPulse, Send, ShieldAlert, Syringe, XCircle, type LucideIcon } from "lucide-react";
import type { Amostra, Antirrabico, FichaResumo, Paciente, SemanaFechada, Transito } from "../types";
import { proximaDose } from "./antirrabico";
import { atrasada, situacao, SITUACAO } from "./gal";
import { STATUS_ROTULO } from "./listas";
import { FAIXAS, faixa, type LinhaPainel } from "./painel";
import { diasEntre, semanaDe, somaDias } from "./semana";
import { PRAZO_ROTULO } from "./sinan";
import { nomeDaOpcao } from "./sivs";

export type AreaId = "livro" | "sinan" | "gal" | "trauma" | "transito" | "antirrabico" | "semanas";
export interface Kpi { rotulo: string; k: string; v: string; icon: LucideIcon; matiz: number; alerta?: boolean }
/** Quadro: chave, título e, quando há ordem natural, a ordem. */
export type Quadro = [k: string, titulo: string, ordem?: string[]];
export interface Area { id: AreaId; titulo: string; descricao: string; lista: string; unidade: string; kpis: Kpi[]; quadros: Quadro[] }

const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const PRAZOS = ["Até 3 dias", "4 a 7 dias", "8 a 15 dias", "Mais de 15 dias"];
const FECHOU = ["Até 3 dias", "4 a 7 dias", "Mais de 7 dias", "Não fechada"];
const PESSOA: Quadro[] = [["sexo", "Sexo"], ["faixa", "Faixa etária", FAIXAS], ["municipio", "Município de residência"]];
const k = (rotulo: string, k: string, v: string, icon: LucideIcon, matiz: number, alerta?: boolean): Kpi => ({ rotulo, k, v, icon, matiz, alerta });

export const AREAS: Area[] = [
  { id: "livro", titulo: "Livro de agravos", descricao: "Tudo o que foi notificado, pela data da notificação", lista: "/nvh/livro", unidade: "notificações",
    kpis: [k("Internados", "evolucao", "Internado", BedDouble, 199), k("Óbitos", "evolucao", "Óbito", HeartPulse, 0), k("Sem evolução", "evolucao", "Não informada", Clock, 42)],
    quadros: [["agravo", "Agravo"], ["evolucao", "Evolução"], ["setor", "Setor que notificou"], ...PESSOA, ["bairro", "Bairro"]] },
  { id: "sinan", titulo: "SINAN", descricao: "Fichas feitas no sistema, pela data da notificação", lista: "/nvh/fichas", unidade: "fichas",
    kpis: [k("Imediatas por enviar", "pendencia", "Imediata por enviar", AlertTriangle, 0, true), k("Outras por enviar", "pendencia", "Outra por enviar", FileText, 42), k("Sem carimbo", "carimbo", "Sem carimbo", ShieldAlert, 262)],
    quadros: [["agravo", "Agravo"], ["situacao", "Situação"], ["pendencia", "Envio"], ["prazo", "Prazo"], ["setor", "Setor"], ["como", "Como foi detectado"], ["carimbo", "Carimbo"], ["ccih", "CCIH"], ...PESSOA] },
  { id: "gal", titulo: "GAL / LACEN", descricao: "Exames enviados ao LACEN, pela data da notificação", lista: "/nvh/gal", unidade: "exames",
    kpis: [k("Aguardando resultado", "situacao", SITUACAO.enviada, FlaskConical, 262), k("Há mais de 15 dias", "atraso", "Há mais de 15 dias", AlertTriangle, 0, true), k("Com resultado", "situacao", SITUACAO.resultado, CheckCircle2, 142)],
    quadros: [["exame", "Exame"], ["situacao", "Situação"], ["resultado", "Resultado"], ["tempo", "Do envio até o resultado", [...PRAZOS, "Sem as duas datas"]], ["atraso", "Espera"], ["rejeicao", "Motivo da rejeição"], ["internacao", "Internação"], ["desfecho", "Desfecho"], ...PESSOA] },
  { id: "trauma", titulo: "Trauma", descricao: "Atendimentos do trauma, pela data do atendimento", lista: "/nvh/trauma", unidade: "atendimentos",
    kpis: [k("Internados", "internado", "SIM", BedDouble, 199), k("Óbitos", "internado", "ÓBITO", HeartPulse, 0), k("Trazidos pelo SAMU", "chegada", "SAMU", Ambulance, 24)],
    quadros: [["agravo", "Tipo de ocorrência"], ["periodo", "Período do dia", ["Madrugada (0h às 6h)", "Manhã (6h às 12h)", "Tarde (12h às 18h)", "Noite (18h às 24h)", "Não informado"]], ["chegada", "Como chegou"], ["internado", "Internação"], ["equipamento", "Equipamento de segurança"], ["alcool", "Álcool ou drogas"], ["trabalho", "Durante o trabalho"], ...PESSOA] },
  { id: "transito", titulo: "Acidentes de trânsito", descricao: "Fichas de acidente de transporte, pela data da ocorrência", lista: "/nvh/transito", unidade: "acidentes",
    kpis: [k("Falta enviar ao estado", "envio", "Falta enviar", Send, 42, true), k("Com internação", "evolucao", "Internação Hospitalar", BedDouble, 199), k("Óbitos", "evolucao", "Óbito", HeartPulse, 0)],
    quadros: [["envio", "Envio ao estado"], ["locomocao", "Meio de locomoção"], ["vitima", "Tipo de vítima"], ["outra", "Outra parte envolvida"], ["dia", "Dia da semana", DIAS], ["capacete", "Usava capacete"], ["cinto", "Usava cinto"], ["alcool", "Suspeita de álcool"], ["trabalho", "Relacionado ao trabalho"], ["lesao", "Natureza da lesão"], ["evolucao", "Evolução"], ["local", "Município da ocorrência"], ...PESSOA] },
  { id: "antirrabico", titulo: "Antirrábico", descricao: "Atendimentos antirrábicos, pela data da exposição", lista: "/nvh/antirrabico", unidade: "atendimentos",
    kpis: [k("Dose atrasada", "dose", "Dose atrasada", AlertTriangle, 0, true), k("Em andamento", "situacao", "Em andamento", Syringe, 199), k("Com soro", "soro", "Com soro", FlaskConical, 262)],
    quadros: [["situacao", "Situação"], ["dose", "Doses"], ["especie", "Animal"], ["exposicao", "Tipo de exposição"], ["gravidade", "Gravidade"], ["condicao", "Condição do animal"], ["conduta", "Conduta"], ["soro", "Soro"], ...PESSOA] },
  { id: "semanas", titulo: "Semanas epidemiológicas", descricao: "Fechamento e envio de cada semana ao Município e ao Estado", lista: "/nvh/semanas", unidade: "semanas",
    kpis: [k("Não fechadas", "situacao", "Não fechada", XCircle, 0, true), k("Falta o Município", "municipio", "Falta enviar", Send, 42), k("Falta o Estado", "estado", "Falta enviar", Send, 262)],
    quadros: [["situacao", "Situação"], ["municipio", "Envio ao Município"], ["estado", "Envio ao Estado"], ["tipo", "Tipo"], ["fechou", "Do fim da semana até o fechamento", FECHOU]] },
];
export const RABIES_STATUS = { em_andamento: "Em andamento", concluido: "Concluído", suspenso: "Suspenso", abandono: "Abandono", transferido: "Transferido" } as const;

type Mapa = Map<string, Paciente>;
const NI = "Não informado";
const pessoa = (p: Paciente | undefined, ref: string) => ({ sexo: p?.sexo === "M" ? "Masculino" : p?.sexo === "F" ? "Feminino" : NI, faixa: faixa(p, ref), municipio: p?.municipio?.trim().toUpperCase() || NI });

export const linhasSinan = (ns: FichaResumo[], m: Mapa): LinhaPainel[] => ns.filter((n) => n.status !== "cancelada").map((n) => {
  const falta = n.status === "rascunho" || n.status === "pronta";
  return { data: n.data_notificacao, d: { ...pessoa(m.get(n.patient_id ?? ""), n.data_notificacao), agravo: n.agravo, situacao: STATUS_ROTULO[n.status], prazo: PRAZO_ROTULO[n.prazo], setor: n.setor?.trim() || NI, como: n.detectado_como || NI,
    pendencia: !falta ? "Enviada" : n.prazo === "imediato" ? "Imediata por enviar" : "Outra por enviar", carimbo: n.carimbo_nome ? "Carimbada" : "Sem carimbo", ccih: n.ccih ? "Compartilhada" : "Não compartilhada" } };
});
export const linhasGal = (as: Amostra[], m: Mapa, hoje: string): LinhaPainel[] => as.filter((a) => !a.cancelada).map((a) => {
  const data = a.data_notificacao ?? a.coleta ?? a.created_at.slice(0, 10), t = a.envio && a.liberacao && a.liberacao >= a.envio ? diasEntre(a.envio, a.liberacao) : null, p = pessoa(m.get(a.patient_id), data);
  return { data, d: { ...p, municipio: a.municipio?.trim().toUpperCase() || p.municipio, exame: a.exame.toUpperCase(), situacao: SITUACAO[situacao(a)],
    atraso: atrasada(a, hoje) ? "Há mais de 15 dias" : situacao(a) === "enviada" ? "Até 15 dias" : "Não está esperando", rejeicao: a.rejeitada_motivo || "Não rejeitada",
    resultado: a.resultado?.trim().toUpperCase() || "Sem resultado", tempo: t == null ? "Sem as duas datas" : t <= 3 ? PRAZOS[0] : t <= 7 ? PRAZOS[1] : t <= 15 ? PRAZOS[2] : PRAZOS[3],
    internacao: a.internacao ? { internado: "Internado", ambulatorio: "Ambulatório", nao: "Não" }[a.internacao] : NI, desfecho: a.desfecho ? { alta: "Alta", obito: "Óbito", transferencia: "Transferência" }[a.desfecho] : NI } };
});
const semCodigo = (s?: string) => s?.replace(/^\d+-\s*/, "").replace(/:$/, "").trim();
export const linhasTransito = (ts: Transito[], m: Mapa): LinhaPainel[] => ts.filter((t) => !t.excluido).map((t) => {
  const r = (cod: string) => semCodigo(nomeDaOpcao(cod, t.dados[cod])) || NI, sn = (cod: string) => ({ AO01: "Sim", AO02: "Não", AO03: "Ignorado" })[t.dados[cod]] ?? NI;
  return { data: t.ocorrencia, d: { ...pessoa(m.get(t.patient_id), t.ocorrencia), envio: t.enviado_em ? "Enviado" : "Falta enviar", vitima: r("184X2570"), locomocao: r("184X2571"), outra: r("185X2577"), cinto: r("185X2572"), capacete: r("185X2573"),
    alcool: sn("185X2588"), trabalho: sn("185X2587"), lesao: r("185X2591"), evolucao: r("185X2603"), local: r("185X2584"), dia: DIAS[new Date(`${t.ocorrencia}T00:00:00Z`).getUTCDay()] } };
});
export const linhasRaiva = (rs: Antirrabico[], m: Mapa, hoje: string): LinhaPainel[] => rs.filter((r) => !r.excluido).map((r) => {
  const p = r.status === "em_andamento" ? proximaDose(r.doses) : null;
  return { data: r.exposicao, d: { ...pessoa(m.get(r.patient_id), r.exposicao), situacao: RABIES_STATUS[r.status], especie: r.especie, exposicao: r.tipo_exposicao || NI, gravidade: r.gravidade ? { leve: "Leve", grave: "Grave" }[r.gravidade] : NI,
    condicao: r.animal_condicao || NI, conduta: r.conduta || NI, soro: r.soro_ml ? "Com soro" : "Sem soro", dose: !p ? "Sem dose a fazer" : p.prevista < hoje ? "Dose atrasada" : "Em dia" } };
});
/** Uma linha por semana já terminada dentro do período. */
export function linhasSemanas(ws: SemanaFechada[], de: string, ate: string, hoje: string): LinhaPainel[] {
  const out: LinhaPainel[] = [];
  for (let s = semanaDe(de); s.inicio <= ate && s.fim < hoje; s = semanaDe(somaDias(s.inicio, 7))) {
    if (s.inicio < de) continue;
    const w = ws.find((x) => x.epi_year === s.ano && x.epi_week === s.semana), n = w ? diasEntre(s.fim, w.fechada_em.slice(0, 10)) : null;
    out.push({ data: s.inicio, d: { situacao: !w ? "Não fechada" : w.municipio_em && w.estado_em ? "Enviada" : "Fechada, falta enviar", municipio: w?.municipio_em ? "Enviada" : "Falta enviar", estado: w?.estado_em ? "Enviada" : "Falta enviar",
      tipo: !w ? "Não fechada" : w.negativa ? "Notificação negativa" : "Com casos", fechou: n == null ? FECHOU[3] : n <= 3 ? FECHOU[0] : n <= 7 ? FECHOU[1] : FECHOU[2] } });
  }
  return out;
}
