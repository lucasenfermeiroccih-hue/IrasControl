/**
 * Conferências e entregas do núcleo. Fontes: passagem de serviço da coordenação e o Manual de Normas e
 * Rotinas do núcleo (DC-MNL-SGQ-004 v01). `dia`: semanal = dias depois do domingo; do mês em diante = dia do mês.
 */
import type { Tarefa } from "../types";
import { semanaDe, somaDias } from "./semana";

export type Repete = Tarefa["repete"];
export const FREQUENCIAS: [Exclude<Repete, "nao">, string, string][] = [
  ["diaria", "Diária", "todo dia útil"], ["semanal", "Semanal", "toda semana"], ["mensal", "Mensal", "todo mês"],
  ["trimestral", "Trimestral", "a cada 3 meses"], ["semestral", "Semestral", "a cada 6 meses"], ["anual", "Anual", "todo ano"]];
export const OPCOES_REPETE = FREQUENCIAS.map(([k, r]) => [k, r] as [string, string]);
export const nomeRepete = (r: Repete) => FREQUENCIAS.find(([k]) => k === r)?.[1] ?? "";

export interface Conferencia { titulo: string; repete: Exclude<Repete, "nao">; dia?: number; detalhe?: string; link?: string }
export const CONFERENCIAS: Conferencia[] = [
  { repete: "diaria", titulo: "Conferir as comunicações feitas fora do horário do núcleo", detalhe: "Casos de notificação imediata: hora, meio e com quem falaram. Formalizar a ficha", link: "/nvh/sinan" },
  { repete: "diaria", titulo: "Recolher e triar os boletins da emergência pediátrica", detalhe: "Registrar recebidos, triados, com indício e devolvidos. O que sobrar é o primeiro do dia seguinte", link: "/nvh/busca" },
  { repete: "diaria", titulo: "Conferir a lista do filtro eletrônico da emergência adulto", detalhe: "Caso a caso, lendo o registro clínico antes de descartar", link: "/nvh/busca" },
  { repete: "diaria", titulo: "Tirar o censo e fazer a busca ativa nos setores", detalhe: "CTI 1, 2 e 3, UPO, emergência e enfermaria pediátrica, Centro de Trauma e sala vermelha, Clínica Médica, Cirúrgica 1 e 2, Ginecologia. Registrar também setor sem caso ou não visitado", link: "/nvh/busca" },
  { repete: "diaria", titulo: "Conferir os óbitos com a relação de casos notificados", detalhe: "Todos desde a última conferência. Registrar mesmo quando não houver óbito de interesse", link: "/nvh/busca" },
  { repete: "diaria", titulo: "Conferir exames pendentes e mudança de diagnóstico dos casos", detalhe: "Casos notificados em acompanhamento", link: "/nvh/gal" },
  { repete: "diaria", titulo: "Conferir as fichas preenchidas", detalhe: "Por quem não preencheu: campos essenciais, diagnóstico e agravo, identificação, semana epidemiológica e legibilidade", link: "/nvh/fichas" },
  { repete: "diaria", titulo: "Conferir amostras e documentos antes do envio ao LACEN", detalhe: "Identificação, documentos, acondicionamento, temperatura e validade. Registrar a rejeição", link: "/nvh/gal" },
  { repete: "diaria", titulo: "Informar à CCIH os casos transmissíveis por unidade", link: "/nvh/ccih" },

  { repete: "semanal", dia: 1, titulo: "Consultar resultados pendentes no GAL", link: "/nvh/gal" },
  { repete: "semanal", dia: 1, titulo: "Revisar os casos não encerrados", detalhe: "Prazo de encerramento, motivo da pendência e providência", link: "/nvh/fichas" },
  { repete: "semanal", dia: 2, titulo: "Conferir as fichas da semana com a relação de casos detectados", detalhe: "Acha a ficha preenchida que não foi enviada", link: "/nvh/semanas" },
  { repete: "semanal", dia: 2, titulo: "Fechar a semana e enviar a planilha epidemiológica ao Município e ao Estado", detalhe: "Durante o dia. Sem casos, vai a notificação negativa. Guardar o comprovante", link: "/nvh/semanas" },
  { repete: "semanal", dia: 2, titulo: "Conferir e organizar as fichas para a entrega de quarta", detalhe: "Véspera da entrega", link: "/nvh/fichas" },
  { repete: "semanal", dia: 3, titulo: "Entregar as fichas ao supervisor da Vigilância Municipal", detalhe: "Pela manhã. Levar a relação de remessa e colher o recibo" },
  { repete: "semanal", dia: 3, titulo: "Atualizar e enviar a planilha da RENAVEH", detalhe: "Durante o dia. Guardar o comprovante" },
  { repete: "semanal", dia: 4, titulo: "Digitar os acidentes de trânsito no formulário do Estado", link: "/nvh/transito" },
  { repete: "semanal", dia: 4, titulo: "Conferir comprovantes e segundas vias arquivadas", detalhe: "Remessa da semana, envios imediatos e notificação negativa" },
  { repete: "semanal", dia: 5, titulo: "Conferir materiais e insumos do LACEN e pedir reposição" },

  { repete: "mensal", dia: 3, titulo: "Conferir os contatos de emergência das vigilâncias e do laboratório", detalhe: "Telefone de plantão, e-mail e pessoa de referência. Registrar a conferência" },
  { repete: "mensal", dia: 5, titulo: "Conferir a completude de uma amostra de fichas", detalhe: "Ficha física com o registro digitado. O manual ainda não define o tamanho da amostra", link: "/nvh/fichas" },
  { repete: "mensal", dia: 7, titulo: "Fechar o mês e enviar os números à CCIH e ao NSP", detalhe: "Casos por agravo e setor, encerrados e pendentes, amostras, notificações tardias com a causa", link: "/nvh/relatorio" },
  { repete: "mensal", dia: 10, titulo: "Apresentar os indicadores e os casos não encerrados", link: "/nvh/relatorio" },
  { repete: "mensal", dia: 12, titulo: "Reunião do núcleo, com ata" },
  { repete: "mensal", dia: 14, titulo: "Reunião conjunta com a CCIH, com ata", detalhe: "Frequência sugerida: o manual ainda não a define" },

  { repete: "trimestral", dia: 8, titulo: "Conferir se mudou a lista de notificação compulsória ou os prazos", detalhe: "Também o calendário das semanas e as normas estaduais. Registrar mesmo “sem alteração”" },
  { repete: "trimestral", dia: 15, titulo: "Conferir a cobertura da capacitação em notificação", detalhe: "Por categoria e setor. Meta: 90% ou mais" },
  { repete: "semestral", dia: 18, titulo: "Capacitar as equipes da emergência adulto e pediátrica", detalhe: "Guardar a lista de presença" },
  { repete: "anual", dia: 5, titulo: "Conferir e trocar o calendário das semanas epidemiológicas", link: "/nvh/semanas" },
  { repete: "anual", dia: 20, titulo: "Capacitação anual em notificação compulsória", detalhe: "Núcleo, médicos, enfermagem, administrativo e laboratório. Guardar a lista de presença" },
];

const diaUtil = (d: string) => { const s = new Date(`${d}T12:00:00Z`).getUTCDay(); return s === 6 ? somaDias(d, 2) : s === 0 ? somaDias(d, 1) : d; };
/** Primeiro prazo de cada conferência, de hoje em diante. */
export function primeiroPrazo(c: Pick<Conferencia, "repete" | "dia">, hoje: string): string {
  if (c.repete === "diaria") return diaUtil(hoje);
  if (c.repete === "semanal") { const d = somaDias(semanaDe(hoje).inicio, c.dia ?? 1); return d < hoje ? somaDias(d, 7) : d; }
  const dia = String(c.dia ?? 5).padStart(2, "0"), este = diaUtil(`${hoje.slice(0, 7)}-${dia}`);
  if (este >= hoje) return este;
  const [a, m] = hoje.split("-").map(Number);
  return diaUtil(`${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-${dia}`);
}
