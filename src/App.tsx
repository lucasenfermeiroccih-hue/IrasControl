import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Suspense } from "react";
import { ThemeProvider } from "next-themes";
import { Graficos3D } from "@/components/Graficos3D";
import { AvisoNovaVersao } from "@/components/AvisoNovaVersao";
import { ErroTela } from "@/components/ErroTela";
import { lazyPage } from "@/lib/lazyPage";
import { CarregandoTela } from "@/components/CarregandoTela";
import { AppLayout } from "./components/AppLayout.tsx";
import { RequireSuperAdmin } from "./components/RequireSuperAdmin.tsx";
import { RequireAdmin } from "./components/RequireAdmin.tsx";
import { RequireHospitalAccess } from "./components/RequireHospitalAccess.tsx";
const Index = lazyPage(() => import("./pages/Index.tsx"));
const DiagVisaoGeral = lazyPage(() => import("./modules/situational-diagnosis/pages/VisaoGeral.tsx"));
const DiagCiclos = lazyPage(() => import("./modules/situational-diagnosis/pages/Ciclos.tsx"));
const DiagNovoCiclo = lazyPage(() => import("./modules/situational-diagnosis/pages/NovoCiclo.tsx"));
const DiagCicloDetalhe = lazyPage(() => import("./modules/situational-diagnosis/pages/CicloDetalhe.tsx"));
const DiagSetorDetalhe = lazyPage(() => import("./modules/situational-diagnosis/pages/SetorDetalhe.tsx"));
const DiagColeta = lazyPage(() => import("./modules/situational-diagnosis/pages/Coleta.tsx"));
const DiagColetaSetor = lazyPage(() => import("./modules/situational-diagnosis/pages/ColetaSetor.tsx"));
const DiagRevisao = lazyPage(() => import("./modules/situational-diagnosis/pages/Revisao.tsx"));
const DiagRiscos = lazyPage(() => import("./modules/situational-diagnosis/pages/Riscos.tsx"));
const DiagPlanos = lazyPage(() => import("./modules/situational-diagnosis/pages/Planos.tsx"));
const DiagRelatorios = lazyPage(() => import("./modules/situational-diagnosis/pages/Relatorios.tsx"));
const DiagModelos = lazyPage(() => import("./modules/situational-diagnosis/pages/Modelos.tsx"));
const DiagConfiguracoes = lazyPage(() => import("./modules/situational-diagnosis/pages/Configuracoes.tsx"));
const NvhPainel = lazyPage(() => import("./modules/nvh/pages/Painel.tsx"));
const NvhPainelArea = lazyPage(() => import("./modules/nvh/pages/PainelArea.tsx"));
const NvhPacientes = lazyPage(() => import("./modules/nvh/pages/Pacientes.tsx"));
const NvhFichasSalvas = lazyPage(() => import("./modules/nvh/pages/FichasSalvas.tsx"));
const NvhSinanFicha = lazyPage(() => import("./modules/nvh/pages/SinanFicha.tsx"));
const NvhLivro = lazyPage(() => import("./modules/nvh/pages/Livro.tsx"));
const NvhGal = lazyPage(() => import("./modules/nvh/pages/Gal.tsx"));
const NvhTransito = lazyPage(() => import("./modules/nvh/pages/Transito.tsx"));
const NvhAntirrabicoPage = lazyPage(() => import("./modules/nvh/pages/AntirrabicoPage.tsx"));
const NvhSemanas = lazyPage(() => import("./modules/nvh/pages/Semanas.tsx"));
const NvhCasosCcih = lazyPage(() => import("./modules/nvh/pages/CasosCcih.tsx"));
const NvhRotina = lazyPage(() => import("./modules/nvh/pages/Rotina.tsx"));
const NvhKanban = lazyPage(() => import("./modules/nvh/pages/Kanban.tsx"));
const NvhBuscaAtiva = lazyPage(() => import("./modules/nvh/pages/BuscaAtiva.tsx"));
const NvhRelatorio = lazyPage(() => import("./modules/nvh/pages/Relatorio.tsx"));
const NvhConferencia = lazyPage(() => import("./modules/nvh/pages/Conferencia.tsx"));
const NvhHistorico = lazyPage(() => import("./modules/nvh/pages/Historico.tsx"));
const NvhConfiguracoes = lazyPage(() => import("./modules/nvh/pages/Configuracoes.tsx"));
const SelectHospital = lazyPage(() => import("./pages/SelectHospital.tsx"));
const Login = lazyPage(() => import("./pages/Login.tsx"));
const Register = lazyPage(() => import("./pages/Register.tsx"));
const ResetPassword = lazyPage(() => import("./pages/ResetPassword.tsx"));
const Pricing = lazyPage(() => import("./pages/Pricing.tsx"));
const Dashboard = lazyPage(() => import("./pages/Dashboard.tsx"));
const AuditBundlesNew = lazyPage(() => import("./pages/AuditBundlesNew.tsx"));
const AuditHandHygieneNew = lazyPage(() => import("./pages/AuditHandHygieneNew.tsx"));
const AuditInfectionControlNew = lazyPage(() => import("./pages/AuditInfectionControlNew.tsx"));
const AuditDispenserNew = lazyPage(() => import("./pages/AuditDispenserNew.tsx"));
const AuditCTINew = lazyPage(() => import("./pages/AuditCTINew.tsx"));
const AuditAntibiogramNew = lazyPage(() => import("./pages/AuditAntibiogramNew.tsx"));
const Reports = lazyPage(() => import("./pages/Reports.tsx"));
const CasesInvestigation = lazyPage(() => import("./pages/CasesInvestigation.tsx"));
const Alerts = lazyPage(() => import("./pages/Alerts.tsx"));
const LaboratoryResults = lazyPage(() => import("./pages/LaboratoryResults.tsx"));
const DashboardBundles = lazyPage(() => import("./pages/DashboardBundles.tsx"));
const DashboardInfectionControl = lazyPage(() => import("./pages/DashboardInfectionControl.tsx"));
const DashboardHygiene = lazyPage(() => import("./pages/DashboardHygiene.tsx"));
const DashboardDispenser = lazyPage(() => import("./pages/DashboardDispenser.tsx"));
const DashboardStructure = lazyPage(() => import("./pages/DashboardStructure.tsx"));
const DashboardPrecautions = lazyPage(() => import("./pages/DashboardPrecautions.tsx"));
const MapeamentoPrecaucao = lazyPage(() => import("./pages/MapeamentoPrecaucao.tsx"));
const AlertasSurto = lazyPage(() => import("./pages/AlertasSurto.tsx"));
const SCIHAuditModule = lazyPage(() => import("./pages/SCIHAuditModule.tsx"));
const DashboardAntimicrobials = lazyPage(() => import("./pages/DashboardAntimicrobials.tsx"));
const ReportsAnalytics = lazyPage(() => import("./pages/ReportsAnalytics.tsx"));
const Forms = lazyPage(() => import("./pages/Forms.tsx"));
const PatientsMonitoring = lazyPage(() => import("./pages/PatientsMonitoring.tsx"));
const AdminSettings = lazyPage(() => import("./pages/AdminSettings.tsx"));
const CRM = lazyPage(() => import("./pages/CRM.tsx"));
const Marketplace = lazyPage(() => import("./pages/Marketplace.tsx"));
const UserProfile = lazyPage(() => import("./pages/UserProfile.tsx"));
const SuperAdmin = lazyPage(() => import("./pages/SuperAdmin.tsx"));
const HospitalUsers = lazyPage(() => import("./pages/HospitalUsers.tsx"));
const IndicadoresNew = lazyPage(() => import("./pages/IndicadoresNew.tsx"));
const IndicadoresDashboard = lazyPage(() => import("./pages/IndicadoresDashboard.tsx"));
const IndicadoresISC = lazyPage(() => import("./pages/IndicadoresISC.tsx"));
const DashboardISC = lazyPage(() => import("./pages/DashboardISC.tsx"));
const IndicadoresDDD = lazyPage(() => import("./pages/IndicadoresDDD.tsx"));
const DashboardDDD = lazyPage(() => import("./pages/DashboardDDD.tsx"));
const DashboardAntibiogram = lazyPage(() => import("./pages/DashboardAntibiogram.tsx"));
const AgentLibrary = lazyPage(() => import("./pages/AgentLibrary.tsx"));
const AgentChat = lazyPage(() => import("./pages/AgentChat.tsx"));
const NotificacaoInvestigacaoCCIH = lazyPage(() => import("./pages/NotificacaoInvestigacaoCCIH.tsx"));
const CasesInvestigationAnalytics = lazyPage(() => import("./pages/CasesInvestigationAnalytics.tsx"));
const AuditHandHygieneConsumptionNew = lazyPage(() => import("./pages/AuditHandHygieneConsumptionNew.tsx"));
const HygieneConsumptionDashboard = lazyPage(() => import("./pages/HygieneConsumptionDashboard.tsx"));
const PatientDashboardIndicators = lazyPage(() => import("./pages/PatientDashboardIndicators.tsx"));
const KanbanCCIH = lazyPage(() => import("./pages/KanbanCCIH.tsx"));
const Conquistas = lazyPage(() => import("./pages/Conquistas.tsx"));
const AuditSectorNew = lazyPage(() => import("./pages/AuditSectorNew.tsx"));
const AuditConstructionNew = lazyPage(() => import("./pages/AuditConstructionNew.tsx"));
const DashboardConstruction = lazyPage(() => import("./pages/DashboardConstruction.tsx"));
const Planos5W2H = lazyPage(() => import("./pages/Planos5W2H.tsx"));
const NotificacoesPage = lazyPage(() => import("./pages/NotificacoesPage.tsx"));
const NotificacaoNew = lazyPage(() => import("./pages/NotificacaoNew.tsx"));
const NotificacoesHistory = lazyPage(() => import("./pages/NotificacoesHistory.tsx"));
const NotificacoesDashboard = lazyPage(() => import("./pages/NotificacoesDashboard.tsx"));
const NotFound = lazyPage(() => import("./pages/NotFound.tsx"));
const Maternidade = lazyPage(() => import("./pages/Maternidade.tsx"));
const MaternityDashboard = lazyPage(() => import("./pages/MaternityDashboard.tsx"));
const MaternityMonthlyForm = lazyPage(() => import("./pages/MaternityMonthlyForm.tsx"));
const MaternityActionPlan = lazyPage(() => import("./pages/MaternityActionPlan.tsx"));
const MaternityReport = lazyPage(() => import("./pages/MaternityReport.tsx"));
const ProtocolosIA = lazyPage(() => import("./pages/ProtocolosIA.tsx"));
const ReunioesMeetingsModule = lazyPage(() => import("./pages/ReunioesMeetingsModule.tsx"));
const PermissoesUsuarios = lazyPage(() => import("./pages/PermissoesUsuarios.tsx"));
const PatientAuditLog = lazyPage(() => import("./pages/PatientAuditLog.tsx"));

// Dados valem 1 min e não são rebuscados a cada vez que a janela volta ao foco
// (com o padrão, trocar de aba recarregava os painéis inteiros)
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } },
});

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="irascontrol-tema" disableTransitionOnChange>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Graficos3D />
      <BrowserRouter>
        <AvisoNovaVersao />
        <ErroTela>
        <Suspense fallback={<CarregandoTela />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/select-hospital" element={<SelectHospital />} />
          
          {/* Internal routes with sidebar layout */}
          <Route element={<RequireHospitalAccess />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/audits/bundles/new" element={<AuditBundlesNew />} />
              <Route path="/audits/hand-hygiene/new" element={<AuditHandHygieneNew />} />
              <Route path="/audits/infection-control/new" element={<AuditInfectionControlNew />} />
              <Route path="/audits/dispenser/new" element={<AuditDispenserNew />} />
              <Route path="/audits/infrastructure/cti/new" element={<AuditCTINew />} />
              <Route path="/audits/antimicrobial-sensitivity/new" element={<AuditAntibiogramNew />} />
              <Route path="/dashboard/bundles-compliance" element={<DashboardBundles />} />
              <Route path="/dashboard/infection-control" element={<DashboardInfectionControl />} />
              <Route path="/hygiene/monitoring" element={<DashboardHygiene />} />
              <Route path="/dashboard/dispenser" element={<DashboardDispenser />} />
              <Route path="/dashboard/structure" element={<DashboardStructure />} />
              <Route path="/precautions/monitoring" element={<DashboardPrecautions />} />
              <Route path="/precautions/mapping" element={<MapeamentoPrecaucao />} />
              <Route path="/precautions/alertas-surto" element={<AlertasSurto />} />
              <Route path="/tools/scih-audits" element={<SCIHAuditModule />} />
              <Route path="/antimicrobials/monitoring" element={<DashboardAntimicrobials />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/cases/investigation" element={<CasesInvestigation />} />
              <Route path="/cases/investigation/analytics" element={<CasesInvestigationAnalytics />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/laboratory-results" element={<LaboratoryResults />} />
              <Route path="/reports/analytics" element={<ReportsAnalytics />} />
              <Route path="/forms" element={<Forms />} />
              <Route path="/patients/dashboard-indicators" element={<PatientDashboardIndicators />} />
              <Route path="/patients/monitoring" element={<PatientsMonitoring />} />
              <Route path="/patients/audit-log" element={<PatientAuditLog />} />
              <Route element={<RequireAdmin />}>
                <Route path="/admin/settings" element={<AdminSettings />} />
                <Route path="/admin/users" element={<HospitalUsers />} />
                <Route path="/admin/permissoes" element={<PermissoesUsuarios />} />
                <Route path="/crm" element={<CRM />} />
                <Route path="/marketplace" element={<Marketplace />} />
                <Route path="/planos" element={<Pricing />} />
              </Route>
              <Route element={<RequireSuperAdmin />}>
                <Route path="/super-admin" element={<SuperAdmin />} />
              </Route>
              <Route path="/settings/profile" element={<UserProfile />} />
              <Route path="/indicadores/new" element={<IndicadoresNew />} />
              <Route path="/indicadores/dashboard" element={<IndicadoresDashboard />} />
              <Route path="/indicadores-isc" element={<IndicadoresISC />} />
              <Route path="/dashboard-isc" element={<DashboardISC />} />
              <Route path="/indicadores-ddd" element={<IndicadoresDDD />} />
              <Route path="/dashboard-ddd" element={<DashboardDDD />} />
              <Route path="/dashboard/antimicrobial-sensitivity" element={<DashboardAntibiogram />} />
              <Route path="/agentes" element={<AgentLibrary />} />
              <Route path="/chat/:agentId" element={<AgentChat />} />
              <Route path="/notificacao-investigacao-ccih" element={<NotificacaoInvestigacaoCCIH />} />
              <Route path="/audits/hand-hygiene/consumption/new" element={<AuditHandHygieneConsumptionNew />} />
              <Route path="/hygiene/consumption-dashboard" element={<HygieneConsumptionDashboard />} />
              <Route path="/kanban-ccih" element={<KanbanCCIH />} />
              <Route path="/conquistas" element={<Conquistas />} />
              <Route path="/quality/5w2h" element={<Planos5W2H />} />
              <Route path="/audits/sector/new" element={<AuditSectorNew />} />
              <Route path="/audits/construction/new" element={<AuditConstructionNew />} />
              <Route path="/dashboard/construction" element={<DashboardConstruction />} />
              <Route path="/notificacoes" element={<NotificacoesPage />} />
              <Route path="/notificacoes/nova/:typeId" element={<NotificacaoNew />} />
              <Route path="/notificacoes/:id/editar" element={<NotificacaoNew />} />
              <Route path="/notificacoes/historico" element={<NotificacoesHistory />} />
              <Route path="/notificacoes/dashboard" element={<NotificacoesDashboard />} />
              <Route path="/maternidade" element={<Maternidade />} />
              <Route path="/maternidade/dashboard" element={<MaternityDashboard />} />
              <Route path="/maternidade/lancamento" element={<MaternityMonthlyForm />} />
              <Route path="/maternidade/plano-acao" element={<MaternityActionPlan />} />
              <Route path="/maternidade/relatorio" element={<MaternityReport />} />
              <Route path="/protocolos-ia" element={<ProtocolosIA />} />
              <Route path="/reunioes-atas" element={<ReunioesMeetingsModule />} />
              <Route path="/diagnostico-situacional" element={<DiagVisaoGeral />} />
              <Route path="/diagnostico-situacional/ciclos" element={<DiagCiclos />} />
              <Route path="/diagnostico-situacional/ciclos/novo" element={<DiagNovoCiclo />} />
              <Route path="/diagnostico-situacional/ciclos/:cycleId" element={<DiagCicloDetalhe />} />
              <Route path="/diagnostico-situacional/ciclos/:cycleId/setores/:sectorId" element={<DiagSetorDetalhe />} />
              <Route path="/diagnostico-situacional/coleta" element={<DiagColeta />} />
              <Route path="/diagnostico-situacional/coleta/:sectorId" element={<DiagColetaSetor />} />
              <Route path="/diagnostico-situacional/revisao" element={<DiagRevisao />} />
              <Route path="/diagnostico-situacional/riscos" element={<DiagRiscos />} />
              <Route path="/diagnostico-situacional/planos" element={<DiagPlanos />} />
              <Route path="/diagnostico-situacional/relatorios" element={<DiagRelatorios />} />
              <Route path="/diagnostico-situacional/modelos" element={<DiagModelos />} />
              <Route path="/diagnostico-situacional/configuracoes" element={<DiagConfiguracoes />} />
              <Route path="/nvh" element={<NvhPainel />} />
              <Route path="/nvh/dashboards/:area" element={<NvhPainelArea />} />
              <Route path="/nvh/pacientes" element={<NvhPacientes />} />
              <Route path="/nvh/sinan" element={<NvhSinanFicha />} />
              <Route path="/nvh/fichas" element={<NvhFichasSalvas />} />
              <Route path="/nvh/sinan/nova" element={<NvhSinanFicha />} />
              <Route path="/nvh/sinan/:id" element={<NvhSinanFicha />} />
              <Route path="/nvh/livro" element={<NvhLivro key="agravos" livro="agravos" />} />
              <Route path="/nvh/trauma" element={<NvhLivro key="trauma" livro="trauma" />} />
              <Route path="/nvh/gal" element={<NvhGal />} />
              <Route path="/nvh/transito" element={<NvhTransito />} />
              <Route path="/nvh/antirrabico" element={<NvhAntirrabicoPage />} />
              <Route path="/nvh/semanas" element={<NvhSemanas />} />
              <Route path="/nvh/ccih" element={<NvhCasosCcih />} />
              <Route path="/nvh/rotina" element={<NvhRotina />} />
              <Route path="/nvh/kanban" element={<NvhKanban />} />
              <Route path="/nvh/busca" element={<NvhBuscaAtiva />} />
              <Route path="/nvh/relatorio" element={<NvhRelatorio />} />
              <Route path="/nvh/conferencia" element={<NvhConferencia />} />
              <Route path="/nvh/historico" element={<NvhHistorico />} />
              <Route path="/nvh/configuracoes" element={<NvhConfiguracoes />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </ErroTela>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
