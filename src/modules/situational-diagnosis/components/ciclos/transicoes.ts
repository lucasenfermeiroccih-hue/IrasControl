/** Transições permitidas (espelho de public.diagnosis_set_cycle_status). */
export const TRANSICOES: Record<string, { para: string; rotulo: string; volta?: boolean }[]> = {
  draft: [{ para: "planned", rotulo: "Planejar" }],
  planned: [{ para: "in_progress", rotulo: "Abrir a coleta" }, { para: "draft", rotulo: "Voltar a rascunho", volta: true }],
  in_progress: [{ para: "technical_review", rotulo: "Encerrar coleta e ir à revisão técnica" }],
  technical_review: [{ para: "sector_validation", rotulo: "Enviar à validação dos setores" }, { para: "in_progress", rotulo: "Voltar à coleta", volta: true }],
  sector_validation: [{ para: "action_planning", rotulo: "Ir aos planos de ação" }, { para: "technical_review", rotulo: "Voltar à revisão", volta: true }],
  action_planning: [{ para: "closed", rotulo: "Encerrar o ciclo" }, { para: "sector_validation", rotulo: "Voltar à validação", volta: true }],
  closed: [{ para: "archived", rotulo: "Arquivar" }, { para: "in_progress", rotulo: "Reabrir (com motivo)", volta: true }],
  archived: [],
};

export const exigeMotivo = (de: string, para: string) => de === "closed" && para === "in_progress";
export const permissaoDaTransicao = (de: string, para: string) =>
  ["closed", "archived"].includes(para) || ["closed", "archived"].includes(de) ? "diagnosis.cycles.close" : "diagnosis.cycles.manage";
