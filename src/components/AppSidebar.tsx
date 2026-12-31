import {
  LayoutDashboard, ClipboardCheck, Activity, Shield, Bell, FileText, Settings, Users, Microscope,
  Pill, HandMetal, MonitorCheck, Building2, ShoppingBag, Stethoscope, FlaskConical, BarChart3,
  FolderOpen, TrendingUp, Sparkles, Tag, ArrowLeftRight, Droplets, KanbanSquare, Package,
  ClipboardList, Puzzle, ExternalLink, ShieldCheck, ShieldAlert, HardHat, History, Baby, BookOpen,
  ChevronDown, Trophy, AlertTriangle, LineChart, ListChecks, Settings2, Smartphone, SearchCheck,
} from "lucide-react";
import { useNvh } from "@/modules/nvh/api";
import { NVH_MENU, NVH_PAINEIS } from "@/modules/nvh/navigation";
import { NavLink } from "@/components/NavLink";
import { Icone3D } from "@/components/Icone3D";
import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useEscopo } from "@/hooks/useEscopo";
import { useAuthReady } from "@/hooks/useAuthReady";
import { Button } from "@/components/ui/button";
import { clearAllSelectedHospitalIds, getSelectedHospitalId } from "@/lib/selectedHospital";
import { openGuardiaoWithSSO } from "@/lib/guardiaoSSO";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const publicSections = [
  {
    label: "Geral",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Alertas", url: "/alerts", icon: Bell },
      { title: "Conquistas", url: "/conquistas", icon: Trophy },
    ],
  },
  {
    label: "Auditorias",
    items: [
      { title: "Bundles CVC/SVD", url: "/audits/bundles/new", icon: ClipboardCheck },
      { title: "Higiene das Mãos", url: "/audits/hand-hygiene/new", icon: HandMetal },
      { title: "Vigilância de Processos", url: "/audits/infection-control/new", icon: MonitorCheck },
      { title: "Dispensers", url: "/audits/dispenser/new", icon: FlaskConical },
      { title: "Infraestrutura CTI", url: "/audits/infrastructure/cti/new", icon: Building2 },
      { title: "Exames/Culturas", url: "/audits/antimicrobial-sensitivity/new", icon: Microscope },
      { title: "Obras/Reformas", url: "/audits/construction/new", icon: HardHat },
    ],
  },
  {
    label: "Monitoramento",
    items: [
      { title: "Pacientes", url: "/patients/monitoring", icon: Stethoscope },
      { title: "Auditoria Pacientes", url: "/patients/audit-log", icon: History },
      { title: "Antimicrobianos", url: "/antimicrobials/monitoring", icon: Pill },
      { title: "Higiene", url: "/hygiene/monitoring", icon: Activity },
      { title: "Indicadores", url: "/indicadores/new", icon: TrendingUp },
      { title: "Indicadores ISC", url: "/indicadores-isc", icon: ClipboardCheck },
      { title: "Indicadores DDD", url: "/indicadores-ddd", icon: Pill },
      { title: "Consumo H.M", url: "/audits/hand-hygiene/consumption/new", icon: HandMetal },
      { title: "Precauções", url: "/precautions/monitoring", icon: Shield },
      { title: "Mapeamento", url: "/precautions/mapping", icon: Shield },
      { title: "Alertas Surto", url: "/precautions/alertas-surto", icon: ShieldAlert },
    ],
  },
  {
    label: "Dashboards",
    items: [
      { title: "Bundles", url: "/dashboard/bundles-compliance", icon: BarChart3 },
      { title: "Vig. Processos", url: "/dashboard/infection-control", icon: Shield },
      { title: "Higiene", url: "/hygiene/monitoring", icon: HandMetal },
      { title: "Dispensers", url: "/dashboard/dispenser", icon: FlaskConical },
      { title: "Estrutura CTI", url: "/dashboard/structure", icon: Building2 },
      { title: "Precaução", url: "/precautions/monitoring", icon: Shield },
      { title: "Antimicrobianos", url: "/antimicrobials/monitoring", icon: Pill },
      { title: "Indicadores", url: "/indicadores/dashboard", icon: TrendingUp },
      { title: "Dashboard ISC", url: "/dashboard-isc", icon: BarChart3 },
      { title: "Dashboard DDD", url: "/dashboard-ddd", icon: Pill },
      { title: "Exames/Culturas", url: "/dashboard/antimicrobial-sensitivity", icon: Microscope },
      { title: "Consumo Higiene", url: "/hygiene/consumption-dashboard", icon: Droplets },
      { title: "Indicadores Pacientes", url: "/patients/dashboard-indicators", icon: Stethoscope },
      { title: "Obras/Reformas", url: "/dashboard/construction", icon: HardHat },
    ],
  },
  {
    label: "Investigação",
    items: [
      { title: "Casos CCIH", url: "/cases/investigation", icon: FileText },
      { title: "Lab. Results", url: "/laboratory-results", icon: Microscope },
    ],
  },
  {
    label: "Relatórios",
    items: [
      { title: "Monitoramento Microorganismos", url: "/reports", icon: FileText },
      { title: "Analytics", url: "/reports/analytics", icon: BarChart3 },
      { title: "Formulários", url: "/forms", icon: FolderOpen },
    ],
  },
];

/** Tom (matiz HSL) dos ícones 3D por seção do menu. */
const MATIZ_SECAO: Record<string, number> = {
  Geral: 158, Auditorias: 199, Monitoramento: 346, Dashboards: 262, "Investigação": 24, "Relatórios": 42,
Qualidade: 142, Ferramentas: 222, "Diagnóstico Situacional": 174, "Vigilância (NVH)": 310, "Notificações ANVISA": 0, IA: 286,
  Admin: 215, Conta: 215,
};

const iaSections = [


  {
    label: "IA",

    items: [
      { title: "Biblioteca de Agentes", url: "/agentes", icon: Sparkles },
      { title: "Protocolos com IA", url: "/protocolos-ia", icon: BookOpen },
      { title: "Reuniões e Atas", url: "/reunioes-atas", icon: ClipboardList },
    ],
  },
];

const adminSection = {
  label: "Admin",
  items: [
    { title: "Super Admin", url: "/super-admin", icon: Shield },
    { title: "Usuários", url: "/admin/users", icon: Users },
    { title: "Permissões", url: "/admin/permissoes", icon: ShieldCheck },
    { title: "Configurações", url: "/admin/settings", icon: Settings },
    { title: "Gamificação da equipe", url: "/conquistas?aba=gestor", icon: Trophy },
    { title: "CRM", url: "/crm", icon: Users },
    { title: "Marketplace", url: "/marketplace", icon: ShoppingBag },
    { title: "Planos", url: "/planos", icon: Tag },
    { title: "Perfil", url: "/settings/profile", icon: Users },
  ],
};

const userOnlySection = {
  label: "Conta",
  items: [
    { title: "Perfil", url: "/settings/profile", icon: Users },
  ],
};

interface InstalledTool { tool_id: string; name: string; route: string; icon_name: string; }
const SIDEBAR_ICON_MAP: Record<string, React.ElementType> = {
  ClipboardList, Shield, Package, Puzzle, BarChart3, FileText, Microscope,
};

export function AppSidebar() {
  const { state, isMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isReady } = useAuthReady();
  const escopo = useEscopo();
  const [isAdmin, setIsAdmin] = useState(false);
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalType, setHospitalType] = useState("");
  const [multiHospital, setMultiHospital] = useState(false);
  const [installedTools, setInstalledTools] = useState<InstalledTool[]>([]);

  useEffect(() => {
    if (!isReady || !user) return;

    const check = async () => {
      const [{ data: isSuperAdmin }, { data: isHospitalAdmin }, { data: memberships }] = await Promise.all([
        supabase.rpc("has_role", { _user_id: user.id, _role: "super_admin" }),
        supabase.rpc("has_role", { _user_id: user.id, _role: "hospital_admin" }),
        supabase.from("hospital_users").select("hospital_id").eq("user_id", user.id),
      ]);
      setIsAdmin(!!isSuperAdmin || !!isHospitalAdmin);
      setMultiHospital((memberships || []).length > 1);

      const selectedId = getSelectedHospitalId(user.id);
      if (selectedId) {
        const { data: hosp } = await supabase.from("hospitals").select("name, type").eq("id", selectedId).maybeSingle();
        if (hosp) { setHospitalName(hosp.name); setHospitalType(hosp.type ?? ""); }

        const { data: installs } = await supabase
          .from("hospital_tool_installations")
          .select("tool_id, marketplace_tools(name, route, icon_name)")
          .eq("hospital_id", selectedId)
          .eq("is_active", true);
        if (installs) {
          setInstalledTools(installs.map((i: any) => ({
            tool_id: i.tool_id,
            name: i.marketplace_tools?.name ?? i.tool_id,
            route: i.marketplace_tools?.route ?? `/tools/${i.tool_id}`,
            icon_name: i.marketplace_tools?.icon_name ?? "Package",
          })));
        }
      }
    };
    check();
  }, [user, isReady]);

  const accountSection = isAdmin ? adminSection : userOnlySection;

  // Grupos recolhíveis — o estado é persistido no navegador
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem("iras.sidebar.openGroups");
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return { Geral: true };
  });

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [label]: !prev[label] };
      try { localStorage.setItem("iras.sidebar.openGroups", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const qualitySection = {
    label: "Qualidade",
    items: [
      { title: "Planos 5W2H", url: "/quality/5w2h", icon: ClipboardList },
      { title: "Kanban CCIH", url: "/kanban-ccih", icon: KanbanSquare },
    ],
  };

  // Diagnóstico Situacional instalado ganha seção própria com o submenu
  const diagnosticoInstalado = installedTools.some((t) => t.tool_id === "diagnostico-situacional");
  const diagnosticoSection = {
    label: "Diagnóstico Situacional",
    items: [
      { title: "Visão geral", url: "/diagnostico-situacional", icon: LineChart },
      { title: "Ciclos", url: "/diagnostico-situacional/ciclos", icon: ClipboardCheck },
      { title: "Coleta em campo", url: "/diagnostico-situacional/coleta", icon: Smartphone },
      { title: "Revisão técnica", url: "/diagnostico-situacional/revisao", icon: SearchCheck },
      { title: "Riscos", url: "/diagnostico-situacional/riscos", icon: AlertTriangle },
      { title: "Planos de ação", url: "/diagnostico-situacional/planos", icon: ListChecks },
      { title: "Relatórios", url: "/diagnostico-situacional/relatorios", icon: FileText },
      { title: "Modelos e checklists", url: "/diagnostico-situacional/modelos", icon: FolderOpen },
      { title: "Configurações", url: "/diagnostico-situacional/configuracoes", icon: Settings2 },
    ],
  };

  // NVH instalado também ganha seção própria
  const nvhInstalado = installedTools.some((t) => t.tool_id === "nvh");
  const { acesso: nvhAcesso, pode: podeNvh } = useNvh(nvhInstalado);
  // a direção tem só os painéis: o menu de trabalho do núcleo não aparece
  const soPaineis = !!nvhAcesso.data && podeNvh("painel") && !podeNvh("view");
  const nvhSection = { label: "Vigilância (NVH)", items: NVH_MENU };

  const toolsSection = {
    label: "Ferramentas",
    items: installedTools.filter((t) => t.tool_id !== "diagnostico-situacional" && t.tool_id !== "nvh").map((tool) => ({
      title: tool.name,
      url: tool.route,
      icon: SIDEBAR_ICON_MAP[tool.icon_name] ?? Package,
    })),
  };

  const anvisaSection = {
    label: "Notificações ANVISA",
    items: [
      { title: "Notificações", url: "/notificacoes", icon: Bell },
      { title: "Dashboard ANVISA", url: "/notificacoes/dashboard", icon: BarChart3 },
      { title: "Histórico", url: "/notificacoes/historico", icon: History },
    ],
  };

  const setAllGroups = (open: boolean) => {
    const labels = [
      ...publicSections.map((s) => s.label),
      qualitySection.label,
      diagnosticoSection.label,
      nvhSection.label,
      toolsSection.label,
      anvisaSection.label,
      ...iaSections.map((s) => s.label),
      accountSection.label,
    ];

    const next: Record<string, boolean> = {};
    labels.forEach((l) => { next[l] = open; });
    try { localStorage.setItem("iras.sidebar.openGroups", JSON.stringify(next)); } catch { /* ignore */ }
    setOpenGroups(next);
  };

  // com o NVH ativo, Dashboards ganha um painel para cada área do núcleo
  const comPaineis = (section: (typeof publicSections)[number]) => (nvhInstalado && section.label === "Dashboards" ? { ...section, items: [...section.items, ...NVH_PAINEIS] } : section);

  const renderSection = (section: { label: string; items: { title: string; url: string; icon: React.ElementType }[] }) => {
    const hasActive = section.items.some((i) => location.pathname === i.url);
    const isOpen = collapsed || (openGroups[section.label] ?? hasActive);

    return (
      <SidebarGroup key={section.label}>
        {!collapsed && (
          <SidebarGroupLabel
            asChild
            className="label-mono cursor-pointer select-none text-[10px] text-sidebar-foreground/45 hover:text-sidebar-primary"
          >
            <button type="button" onClick={() => toggleGroup(section.label)} className="flex w-full items-center justify-between">
              <span className="truncate">{section.label}</span>
              <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? "" : "-rotate-90"}`} />
            </button>
          </SidebarGroupLabel>
        )}
        {isOpen && (
          <SidebarGroupContent>
            <SidebarMenu>
              {section.items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={location.pathname === item.url} tooltip={item.title} className="h-9 group-data-[collapsible=icon]:!p-1">
                    <NavLink to={item.url} end={item.url === "/diagnostico-situacional" || item.url === "/nvh"} className="group/nav relative rounded-lg transition-colors duration-200 hover:bg-sidebar-accent/60" activeClassName="bg-sidebar-accent text-sidebar-primary font-medium shadow-[inset_2px_0_0_hsl(var(--sidebar-primary)),0_0_18px_-6px_hsl(var(--sidebar-primary)/0.45)]">
                      <Icone3D icon={item.icon} matiz={MATIZ_SECAO[section.label] ?? 158} ativo={location.pathname === item.url} className="mr-1" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        )}
      </SidebarGroup>
    );
  };


  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-3">
        <div className="flex items-center gap-2.5">
          <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 shadow-[0_0_20px_-2px_hsl(var(--sidebar-primary)/0.6)]">
            <Shield className="h-5 w-5 text-emerald-950" strokeWidth={2.4} />
            <span className="live-dot absolute -right-0.5 -top-0.5" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <span className="block font-display text-[17px] font-semibold tracking-tight text-sidebar-accent-foreground">
                IRAS<span className="text-sidebar-primary">Control</span>
              </span>
              <span className="label-mono block text-[9px] text-sidebar-foreground/50">{escopo === "nvh" ? "NVH" : "CCIH"} · vigilância ativa</span>
            </div>
          )}
        </div>
        {!collapsed && <div className="hairline-spectrum mt-3" />}
      </SidebarHeader>
      <SidebarContent>
        {!collapsed && (
          <div className="flex items-center gap-1 px-2 pt-1">
            <button
              type="button"
              onClick={() => setAllGroups(false)}
              className="flex-1 rounded-lg border border-sidebar-border px-2 py-1 text-[11px] text-sidebar-foreground/70 transition-colors hover:border-sidebar-primary/40 hover:bg-sidebar-accent/50"
            >
              Recolher tudo
            </button>
            <button
              type="button"
              onClick={() => setAllGroups(true)}
              className="flex-1 rounded-lg border border-sidebar-border px-2 py-1 text-[11px] text-sidebar-foreground/70 transition-colors hover:border-sidebar-primary/40 hover:bg-sidebar-accent/50"
            >
              Expandir tudo
            </button>
          </div>
        )}

        {/* Técnica do NVH: só o núcleo */}
        {escopo === "nvh" && <>{renderSection(nvhSection)}{renderSection({ label: "Dashboards", items: NVH_PAINEIS })}{renderSection(userOnlySection)}</>}

        {!!escopo && escopo !== "nvh" && <>
        {/* Geral → Relatórios */}
        {publicSections.map((s) => renderSection(comPaineis(s)))}



        {/* Maternidade — visível somente para hospitais do tipo maternidade */}
        {escopo === "total" && hospitalType === "maternidade" && (
          <SidebarGroup>
            <SidebarGroupLabel className="label-mono text-[10px] text-sidebar-foreground/45">Maternidade</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={location.pathname === "/maternidade"} className="h-9 group-data-[collapsible=icon]:!p-1">
                    <NavLink to="/maternidade" className="group/nav rounded-lg hover:bg-sidebar-accent/60" activeClassName="bg-sidebar-accent text-sidebar-primary font-medium shadow-[inset_2px_0_0_hsl(var(--sidebar-primary))]">
                      <Icone3D icon={Baby} matiz={326} ativo={location.pathname === "/maternidade"} className="mr-1" />
                      {!collapsed && <span>Módulo Maternidade</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Qualidade — acima de IA */}
        {renderSection(qualitySection)}

        {/* Diagnóstico Situacional (quando instalado) */}
        {escopo === "total" && diagnosticoInstalado && renderSection(diagnosticoSection)}

        {/* NVH (quando instalado) */}
        {nvhInstalado && !soPaineis && renderSection(nvhSection)}

        {/* Ferramentas instaladas */}
        {escopo === "total" && toolsSection.items.length > 0 && renderSection(toolsSection)}

        {/* Notificações ANVISA/PLACON */}
        {renderSection(anvisaSection)}


        {/* IA */}
        {iaSections.map(renderSection)}

        {/* Guardião Hospitalar */}
        {escopo === "total" && <SidebarGroup>
          <SidebarGroupLabel className="label-mono text-[10px] text-sidebar-foreground/45">Integrações</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => openGuardiaoWithSSO(getSelectedHospitalId(user?.id))}
                  className="group/nav h-9 w-full cursor-pointer hover:bg-sidebar-accent/50 group-data-[collapsible=icon]:!p-1"
                >
                  <Icone3D icon={ShieldCheck} matiz={150} className="mr-1" />
                  {!collapsed && (
                    <span className="flex items-center gap-1 truncate">
                      Guardião Hospitalar
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-50" />
                    </span>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>}

        {/* Admin / Conta */}
        {renderSection(accountSection)}
        </>}
      </SidebarContent>
      <SidebarFooter className="p-3 space-y-2">
        {multiHospital && (
          <Button
            size="sm"
            className="w-full justify-start text-xs bg-warning text-warning-foreground hover:bg-warning/90 border-0"
            onClick={() => {
              clearAllSelectedHospitalIds(user?.id);
              navigate("/select-hospital");
            }}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 mr-1.5 shrink-0" />
            {!collapsed && (
              <span className="truncate">
                {hospitalName ? `Trocar (${hospitalName})` : "Trocar Hospital"}
              </span>
            )}
          </Button>
        )}
        {!collapsed && (
          <p className="label-mono text-[9px] text-sidebar-foreground/40">© 2026 IRASControl</p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
