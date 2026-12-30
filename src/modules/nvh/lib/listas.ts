import type { Opcao } from "../types";
export const SEXO: Opcao[] = [["M", "Masculino"], ["F", "Feminino"], ["I", "Ignorado"]];
export const GESTANTE: Opcao[] = [["1", "1º trimestre"], ["2", "2º trimestre"], ["3", "3º trimestre"], ["4", "Idade gestacional ignorada"], ["5", "Não"], ["6", "Não se aplica"], ["9", "Ignorado"]];
export const RACA: Opcao[] = [["1", "Branca"], ["2", "Preta"], ["3", "Amarela"], ["4", "Parda"], ["5", "Indígena"], ["9", "Ignorado"]];
export const ESCOLARIDADE: Opcao[] = [["0", "Analfabeto"], ["1", "1ª a 4ª série incompleta do EF"], ["2", "4ª série completa do EF"], ["3", "5ª a 8ª série incompleta do EF"],
  ["4", "Ensino fundamental completo"], ["5", "Ensino médio incompleto"], ["6", "Ensino médio completo"], ["7", "Superior incompleto"], ["8", "Superior completo"], ["9", "Ignorado"], ["10", "Não se aplica"]];
export const ZONA: Opcao[] = [["1", "Urbana"], ["2", "Rural"], ["3", "Periurbana"], ["9", "Ignorado"]];
export const UFS: Opcao[] = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ").map((u) => [u, u]);
export const STATUS_ROTULO = { rascunho: "Rascunho", pronta: "Pronta", enviada: "Enviada", encerrada: "Encerrada", cancelada: "Cancelada" } as const;
export const STATUS_TOM = { rascunho: "cinza", pronta: "azul", enviada: "verde", encerrada: "verde", cancelada: "vermelho" } as const;
export const DETECCAO = ["Busca ativa no setor", "Comunicação do setor", "Prontuário eletrônico", "Laboratório", "Comunicação da CCIH", "Declaração de óbito", "Outro"];
