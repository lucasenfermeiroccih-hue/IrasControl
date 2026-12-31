export type Prazo = "imediato" | "semanal" | "depende";
export interface Ficha { id: string; nome: string; cid: string | null; prazo: Prazo; grupo: string; arquivo: string; campos: number }

// ---- desenho da ficha (public/sinan/campos/*.json) -----------------------
export type Opcao = [codigo: string, rotulo: string];
export interface Extra { id: string; rotulo: string; casas?: number[]; x?: number; y: number; w?: number }
export interface Item { id: string; rotulo: string; caixa: [number, number]; par?: number; opcoes?: Opcao[] }
export interface Campo {
  id: string; n: number | null; rotulo: string; p: number; comum?: string;
  tipo: "texto" | "data" | "opcao" | "grupo" | "idade" | "quadros";
  /** Riscado ou já impresso na ficha oficial: não se preenche. */
  fixo?: boolean;
  x?: number; y?: number; w?: number; casas?: number[]; yc?: number;
  caixa?: [number, number]; par?: number; opcoes?: Opcao[] | null; itens?: Item[]; extras?: Extra[];
}
export interface Desenho {
  id: string; paginas: [number, number][]; campos: Campo[];
  carimbo: { p: number; assinatura: [number, number]; nome: [number, number] | null; unidade: [number, number] | null; funcao: [number, number] | null } | null;
  observacoes: { p: number; x: number; w: number; linhas: number[] } | null;
}
export type Respostas = Record<string, string>;

// ---- banco ---------------------------------------------------------------
export interface Config { hospital_id: string; unidade: string | null; cnes: string | null; uf: string; municipio: string | null; municipio_ibge: string | null; email: string | null; gal_url: string | null }
export interface Carimbo { nome: string; funcao: string; registro: string | null; imagem: string | null }
export interface Paciente {
  id: string; hospital_id: string; hospital_patient_id: string | null; nome: string; prontuario: string | null; nascimento: string | null;
  idade: number | null; idade_unidade: string | null; sexo: string | null; gestante: string | null; raca: string | null;
  escolaridade: string | null; cns: string | null; mae: string | null; telefone: string | null; ocupacao: string | null;
  uf: string | null; municipio: string | null; municipio_ibge: string | null; distrito: string | null; bairro: string | null;
  logradouro: string | null; numero: string | null; complemento: string | null; referencia: string | null; cep: string | null;
  zona: string | null; pais: string | null; observacoes: string | null; excluido: boolean; excluido_motivo: string | null; created_at: string;
}
export type StatusNotificacao = "rascunho" | "pronta" | "enviada" | "encerrada" | "cancelada";
export interface Notificacao {
  id: string; hospital_id: string; patient_id: string | null; agravo_id: string; agravo: string; cid: string | null; arquivo: string; prazo: Prazo;
  data_notificacao: string; data_sintomas: string | null; epi_year: number; epi_week: number; detectado_em: string; detectado_como: string | null;
  setor: string | null; status: StatusNotificacao; numero_sinan: string | null; enviada_em: string | null; recibo: string | null;
  encerrada_em: string | null; cancelada_motivo: string | null; respostas: Respostas; observacoes: string | null; carimbo: Carimbo | null;
  carimbada_por: string | null; carimbada_em: string | null; ccih: boolean; ccih_nota: string | null; ccih_ciente_em: string | null; ccih_retorno: string | null;
  created_at: string; updated_at: string;
}
export interface Amostra {
  id: string; hospital_id: string; patient_id: string; notification_id: string | null; data_notificacao: string | null; gal: string | null; exame: string;
  material: string | null; municipio: string | null; internacao: "internado" | "ambulatorio" | "nao" | null; internacao_data: string | null;
  coleta: string | null; envio: string | null; envio_recibo: string | null; liberacao: string | null; resultado: string | null; rejeitada_motivo: string | null;
  alta: string | null; desfecho: "alta" | "obito" | "transferencia" | null; observacoes: string | null; cancelada: boolean; created_at: string;
}
/** O que a lista de fichas traz: sem as respostas e sem a imagem do carimbo. */
export type FichaResumo = Omit<Notificacao, "respostas" | "carimbo"> & { carimbo_nome: string | null };
export interface Transito {
  id: string; hospital_id: string; patient_id: string; notification_id: string | null; ocorrencia: string; atendimento: string;
  dados: Record<string, string>; enviado_em: string | null; numero_estado: string | null; excluido: boolean; excluido_motivo: string | null; created_at: string;
}
export interface Dose { dia: number; prevista: string; aplicada: string | null }
export interface Antirrabico {
  id: string; hospital_id: string; patient_id: string; notification_id: string | null; exposicao: string; especie: string; tipo_exposicao: string | null;
  gravidade: "leve" | "grave" | null; animal_condicao: string | null; animal_observavel: boolean | null; conduta: string | null; doses: Dose[];
  local_lesao: string | null; peso: number | null; soro_ml: number | null; soro_em: string | null; unidade_sequencia: string | null; status: "em_andamento" | "concluido" | "suspenso" | "abandono" | "transferido"; observacoes: string | null; excluido: boolean; excluido_motivo: string | null; created_at: string;
}
export interface SemanaFechada { hospital_id: string; epi_year: number; epi_week: number; negativa: boolean; total: number; recibo: string | null; observacoes: string | null; fechada_em: string;
  municipio_em: string | null; municipio_recibo: string | null; estado_em: string | null; estado_recibo: string | null }
export interface Tarefa { id: string; hospital_id: string; titulo: string; detalhe: string | null; responsavel: string | null; vence: string; repete: "nao" | "diaria" | "semanal" | "mensal" | "trimestral" | "semestral" | "anual"; feita_em: string | null;
  etapa: "a_fazer" | "andamento" | "aguardando" | "feito"; prioridade: "baixa" | "normal" | "alta" | "urgente"; link: string | null }
export interface BuscaAtiva { id: string; hospital_id: string; data: string; fonte: string; revisados: number | null; achados: number; notificados: number; responsavel: string | null; observacao: string | null }
export interface Historico { id: number; tabela: string; registro_id: string; acao: string; campos: Record<string, unknown>; justificativa: string | null; user_id: string | null; created_at: string }

// ---- o que o servidor manda para os painéis: nada que identifique a pessoa ----
interface Anonimo { data: string; sexo: string | null; municipio: string | null; idade: number | null }
export interface PainelDados {
  inicio_uso: string | null;
  sinan: (Anonimo & Pick<Notificacao, "agravo" | "status" | "prazo" | "setor" | "detectado_como" | "detectado_em" | "enviada_em" | "ccih" | "agravo_id" | "encerrada_em"> & { carimbada: boolean })[];
  gal: (Anonimo & Pick<Amostra, "exame" | "internacao" | "desfecho" | "coleta" | "envio" | "liberacao" | "resultado" | "rejeitada_motivo"> & { local: string | null })[];
  transito: (Anonimo & { enviado: boolean; dados: Record<string, string> })[];
  antirrabico: (Anonimo & Pick<Antirrabico, "especie" | "tipo_exposicao" | "gravidade" | "animal_condicao" | "conduta" | "status" | "doses"> & { soro: boolean })[];
  semanas: { ano: number; semana: number; negativa: boolean; fechada: string; municipio: string | null; estado: string | null }[];
  busca: Pick<BuscaAtiva, "data" | "fonte" | "revisados" | "achados" | "notificados">[];
}
