import { Activity, Ambulance, BookOpen, Car, CalendarDays, ClipboardList, FileBarChart, FileText, FolderOpen, FlaskConical, History, KanbanSquare, Radar, SearchCheck, Settings2, Share2, Syringe, Users, type LucideIcon } from "lucide-react";
export const NVH_MENU: { url: string; title: string; icon: LucideIcon }[] = [
  { url: "/nvh", title: "Painel NVH", icon: Activity },
  { url: "/nvh/livro", title: "Livro de agravos", icon: BookOpen },
  { url: "/nvh/pacientes", title: "Pacientes", icon: Users },
  { url: "/nvh/sinan", title: "SINAN", icon: FileText },
  { url: "/nvh/fichas", title: "Fichas salvas", icon: FolderOpen },
  { url: "/nvh/gal", title: "GAL / LACEN", icon: FlaskConical },
  { url: "/nvh/trauma", title: "Trauma", icon: Ambulance },
  { url: "/nvh/transito", title: "Ficha de trânsito", icon: Car },
  { url: "/nvh/antirrabico", title: "Antirrábico", icon: Syringe },
  { url: "/nvh/semanas", title: "Semanas epidemiológicas", icon: CalendarDays },
  { url: "/nvh/ccih", title: "Casos para a CCIH", icon: Share2 },
  { url: "/nvh/busca", title: "Busca ativa", icon: Radar },
  { url: "/nvh/kanban", title: "Kanban NVH", icon: KanbanSquare },
  { url: "/nvh/rotina", title: "Rotina do núcleo", icon: ClipboardList },
  { url: "/nvh/conferencia", title: "Conferência", icon: SearchCheck },
  { url: "/nvh/relatorio", title: "Relatório do núcleo", icon: FileBarChart },
  { url: "/nvh/historico", title: "Histórico", icon: History },
  { url: "/nvh/configuracoes", title: "Configurações NVH", icon: Settings2 },
];
/** Painéis por área: entram no menu Dashboards. O final do endereço é o `id` em lib/areas.ts. */
export const NVH_PAINEIS: typeof NVH_MENU = [
  { url: "/nvh", title: "NVH: Visão geral", icon: Activity },
  { url: "/nvh/dashboards/livro", title: "NVH: Agravos", icon: BookOpen },
  { url: "/nvh/dashboards/sinan", title: "NVH: SINAN", icon: FileText },
  { url: "/nvh/dashboards/gal", title: "NVH: GAL / LACEN", icon: FlaskConical },
  { url: "/nvh/dashboards/trauma", title: "NVH: Trauma", icon: Ambulance },
  { url: "/nvh/dashboards/transito", title: "NVH: Trânsito", icon: Car },
  { url: "/nvh/dashboards/antirrabico", title: "NVH: Antirrábico", icon: Syringe },
  { url: "/nvh/dashboards/semanas", title: "NVH: Semanas", icon: CalendarDays },
];
