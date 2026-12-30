import { Activity, Ambulance, BookOpen, Car, CalendarDays, ClipboardList, FileText, FolderOpen, FlaskConical, History, SearchCheck, Settings2, Share2, Syringe, Users, type LucideIcon } from "lucide-react";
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
  { url: "/nvh/rotina", title: "Rotina do núcleo", icon: ClipboardList },
  { url: "/nvh/conferencia", title: "Conferência", icon: SearchCheck },
  { url: "/nvh/historico", title: "Histórico", icon: History },
  { url: "/nvh/configuracoes", title: "Configurações NVH", icon: Settings2 },
];
