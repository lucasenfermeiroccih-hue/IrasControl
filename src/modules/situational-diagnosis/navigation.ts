import { BASE_ROUTE } from "./constants";

/** Submenu do módulo (mesma ordem do menu lateral). */
export const SUBMENU = [
  { to: BASE_ROUTE, rotulo: "Visão geral", fim: true },
  { to: `${BASE_ROUTE}/ciclos`, rotulo: "Ciclos" },
  { to: `${BASE_ROUTE}/coleta`, rotulo: "Coleta em campo" },
  { to: `${BASE_ROUTE}/revisao`, rotulo: "Revisão" },
  { to: `${BASE_ROUTE}/riscos`, rotulo: "Riscos" },
  { to: `${BASE_ROUTE}/planos`, rotulo: "Planos de ação" },
  { to: `${BASE_ROUTE}/relatorios`, rotulo: "Relatórios" },
  { to: `${BASE_ROUTE}/modelos`, rotulo: "Modelos e checklists" },
  { to: `${BASE_ROUTE}/configuracoes`, rotulo: "Configurações" },
];
