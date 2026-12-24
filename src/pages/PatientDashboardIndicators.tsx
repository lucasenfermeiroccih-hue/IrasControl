import { useState, useMemo, useEffect, useRef } from "react";
import { LIST_PAGE_SIZE } from "@/lib/pagination";
import { useNavigate } from "react-router-dom";
import ChartActions from "@/components/ChartActions";
import DashboardAnalysisTabs, { AnalysisConfig } from "@/components/DashboardAnalysisTabs";
import InfectologistInsightsPanel from "@/components/InfectologistInsightsPanel";
import { ReferenceLine } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Users, BedDouble, Skull, HeartPulse, Syringe,
  Activity, ArrowUpFromLine, Stethoscope, Wind, Cable, Droplets, Loader2,
  Pill, Microscope, FileText, ArrowUp, ArrowDown, ArrowUpDown, ChevronLeft, Printer, Pencil, Check, RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import DashboardAIInsights from "@/components/DashboardAIInsights";
import MultiSelectFilter from "@/components/MultiSelectFilter";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { computeCtiIndicators, DATA_QUALITY_INFO, INFORMATIONAL_CODES, type DataQualityCode } from "@/lib/ctiIndicators";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  buildSpecialtyData,
  computeTreatmentIndicators,
  type ClinicalData,
  type IndicatorDevice,
  type IndicatorLabResult,
  type IndicatorPrescription,
} from "@/lib/patient-indicators";
import { DashboardPdfReport, type DashboardReportData } from "@/components/DashboardPdfReport";
import DenominadorGlobalDialog from "@/components/DenominadorGlobalDialog";
import { useDenominadorGlobal } from "@/hooks/useDenominadorGlobal";
import { corpoDaFolha, desenharFolhaPdf, type DadosFolha } from "@/lib/denominadorGlobal";
import { useHospitalContext } from "@/hooks/useHospitalContext";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { KpiCard3D } from "@/components/KpiCard3D";
import { Icone3D } from "@/components/Icone3D";
import { PainelAlertas } from "@/components/alertas/PainelAlertas";
import { alertasDoPaciente } from "@/lib/alertasClinicos";
import { useRegrasAlertas } from "@/hooks/useRegrasAlertas";
import { usePrecautionIndex, precaucoesDoMapa } from "@/hooks/usePrecautionIndex";
import { situacaoIsolamento } from "@/lib/precautionStatus";


const SPECIALTIES_DEFAULT = [
  "Clínica médica", "Cirurgia Geral", "Cirurgia Cardíaca",
  "Cirurgia Oftalmológica", "Neurocirurgia", "Cirurgia Vascular", "Cirurgia Ortopédica",
];

const SPECIALTIES_MATERNIDADE = [
  "Obstetrícia", "Ginecologia", "Neonatologia",
  "Centro Obstétrico", "Alojamento Conjunto", "UTI Neonatal", "UTI Materna",
];

const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const COLORS = [
  "hsl(168, 66%, 34%)", "hsl(210, 60%, 50%)", "hsl(340, 60%, 50%)",
  "hsl(45, 80%, 50%)", "hsl(270, 50%, 55%)", "hsl(120, 40%, 45%)",
  "hsl(20, 70%, 50%)",
];

interface PatientRow {
  id: string;
  full_name: string;
  sector: string | null;
  specialty: string | null;
  admission_date: string;
  icu_admission_date: string | null;
  discharge_date: string | null;
  status: string;
  discharge_type: string | null;
  clinical_data: ClinicalData | null;
  updated_at: string | null;
  medical_record: string | null;
}

interface PendingPatient {
  id: string;
  name: string;
  record: string;
  sector: string;
  items: { code: DataQualityCode; detail?: string }[];
}

const PatientDashboardIndicators = () => {
  const navigate = useNavigate();
  const { hospitalId, hospitalName, loading: ctxLoading } = useHospitalContext();
  const { index: precIndex } = usePrecautionIndex(hospitalId);
  const isMaternidade = (hospitalName || "").toLowerCase().includes("maternidade");
  const SPECIALTIES = isMaternidade ? SPECIALTIES_MATERNIDADE : SPECIALTIES_DEFAULT;
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const [year, setYear] = useState<string[]>([String(currentYear)]);
  const [month, setMonth] = useState<string[]>([String(currentMonth)]);
  const [unit, setUnit] = useState<string[]>([]);
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [devices, setDevices] = useState<IndicatorDevice[]>([]);
  const [prescriptions, setPrescriptions] = useState<IndicatorPrescription[]>([]);
  const [labResults, setLabResults] = useState<IndicatorLabResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendenciasOpen, setPendenciasOpen] = useState(false);
  const [denominadorOpen, setDenominadorOpen] = useState(false);
  // recarrega os dados (botão "Atualizar lista" das pendências) e marca as fichas já abertas para corrigir
  const [recarga, setRecarga] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const [abertosParaCorrigir, setAbertosParaCorrigir] = useState<Set<string>>(new Set());
  type SpecSortKey = "internacoes" | "percent";
  const [specSortKey, setSpecSortKey] = useState<SpecSortKey | null>(null);
  const [specSortDir, setSpecSortDir] = useState<"asc" | "desc">("desc");
  const toggleSpecSort = (k: SpecSortKey) => {
    if (specSortKey === k) setSpecSortDir(d => (d === "asc" ? "desc" : "asc"));
    else { setSpecSortKey(k); setSpecSortDir("desc"); }
  };

  // Alertas clínicos dos pacientes internados (mesma central do Monitoramento)
  const { regras: regrasAlertas } = useRegrasAlertas(hospitalId);
  const nomesPacientes = useMemo(() => new Map(patients.map(p => [p.id, p.full_name])), [patients]);
  const alertasClinicos = useMemo(() => patients
    .filter(p => p.status === "active")
    .flatMap(p => {
      const cd = (p.clinical_data || {}) as { labPanel?: unknown; dispInvasivos?: unknown; antibioticos?: { nome?: string; dataInicio?: string; dataFim?: string }[] };
      const precMapa = precaucoesDoMapa(precIndex, p.medical_record || "", p.full_name);
      const proprias = precIndex.porPaciente.get(p.id) ?? [];
      const isolamento = situacaoIsolamento({ ativo: true, labPanel: cd.labPanel, precaucoes: proprias, precaucoesMapa: precMapa });
      return alertasDoPaciente({
        id: p.id, nome: p.full_name, setor: p.sector || "", leito: "", internado: true,
        dataInternacao: p.admission_date, clinical: cd, isolamento,
        precaucoesRegistradas: proprias.length + precMapa.length,
      }, new Date(), regrasAlertas);
    }), [patients, precIndex, regrasAlertas]);

  // Refs e metas para ChartActions (export PDF/JPG, fullscreen, definir meta)
  const chartRefs = {
    specialty: useRef<HTMLDivElement>(null),
    outcomes: useRef<HTMLDivElement>(null),
    topAntibiotics: useRef<HTMLDivElement>(null),
    topOrganisms: useRef<HTMLDivElement>(null),
  };
  const [metas, setMetas] = useState<Record<string, number | undefined>>({});
  const setMeta = (key: string, val: number | undefined) =>
    setMetas(prev => ({ ...prev, [key]: val }));

  useEffect(() => {
    if (!hospitalId || ctxLoading) { setLoading(false); return; }
    let cancelled = false;
    (async () => {
      // 1ª carga: tela de carregamento; "Atualizar lista": recarrega em segundo plano, sem fechar a janela
      if (recarga === 0) setLoading(true); else setAtualizando(true);
      try {
        // Paginado: o Supabase devolve no máximo 1.000 linhas por consulta.
        const pts = await fetchAllRows<PatientRow>(() => supabase
          .from("patients")
          .select("id, full_name, sector, specialty, admission_date, icu_admission_date, discharge_date, status, discharge_type, clinical_data, updated_at, medical_record")
          .eq("hospital_id", hospitalId)
          .neq("source", "precaution_map")
          .order("id"));

        // patient_devices não tem hospital_id: busca em lotes de pacientes
        // para não estourar o tamanho da URL do filtro "in".
        const patIds = pts.map(p => p.id);
        const idChunks: string[][] = [];
        for (let i = 0; i < patIds.length; i += 150) idChunks.push(patIds.slice(i, i + 150));

        const [devChunks, rx, labs] = await Promise.all([
          Promise.all(idChunks.map(ids => fetchAllRows<IndicatorDevice>(() => supabase
            .from("patient_devices")
            .select("id, patient_id, device_type, insertion_date, removal_date")
            .in("patient_id", ids)
            .order("id")))),
          fetchAllRows<IndicatorPrescription>(() => supabase
            .from("antimicrobial_prescriptions")
            .select("id, start_date, patient_id, drug_name")
            .eq("hospital_id", hospitalId)
            .order("id")),
          fetchAllRows<IndicatorLabResult>(() => supabase
            .from("lab_results")
            .select("id, patient_id, organism, collection_date, result_date")
            .eq("hospital_id", hospitalId)
            .order("id")),
        ]);

        if (cancelled) return;
        setPatients(pts);
        setDevices(devChunks.flat());
        setPrescriptions(rx);
        setLabResults(labs);
      } catch (err: any) {
        console.error("Erro ao carregar indicadores:", err);
        if (!cancelled) toast.error("Erro ao carregar os dados dos indicadores: " + (err?.message || "tente novamente"));
      } finally {
        if (!cancelled) { setLoading(false); setAtualizando(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [hospitalId, ctxLoading, recarga]);

  const units = useMemo(() => {
    const set = new Set<string>();
    patients.forEach(p => { if (p.sector) set.add(p.sector); });
    return Array.from(set).sort();
  }, [patients]);

  // Denominador global: o mesmo estado (mês, setores, correções) na janela e no relatório PDF
  const dg = useDenominadorGlobal({
    hospitalId, hospitalName: hospitalName || "", patients, devices, prescriptions, labResults, setores: units,
    mesInicial: month.length ? Math.min(...month.map(Number)) : currentMonth,
    anoInicial: year.length ? Math.max(...year.map(Number)) : currentYear,
  });

  const filteredPatients = useMemo(
    () => unit.length === 0 ? patients : patients.filter(p => p.sector && unit.includes(p.sector)),
    [patients, unit]
  );

  const indicators = useMemo(() => {
    // Se nada selecionado, default = mês/ano atual (evita somar tudo indevidamente)
    const selectedMonths = month.length === 0 ? [currentMonth] : Array.from(new Set(month.map(Number))).sort((a, b) => a - b);
    const selectedYears = year.length === 0 ? [currentYear] : Array.from(new Set(year.map(Number))).sort((a, b) => a - b);
    // === Núcleo CTI: cálculo centralizado (src/lib/ctiIndicators.ts) ===
    // Baseado em icu_admission_date (entrada no CTI), com recorte mensal por dia
    // civil, censo inclusivo nas duas pontas e dedupe diário de dispositivos.
    // filteredPatients já está filtrado pela unidade selecionada → sectors: [].
    const cti = computeCtiIndicators(filteredPatients, {
      months: selectedMonths,
      years: selectedYears,
      sectors: [],
      today: new Date(),
    });
    // Internações = entradas no CTI no mês filtrado. Quem entrou em meses anteriores
    // não soma aqui (aparece à parte em carriedOver), mas seus dias no mês contam
    // no paciente-dia.
    const newAdmissions = cti.totals.newAdmissions;
    const specialtyData = buildSpecialtyData(
      cti.perPatient.filter(b => b.isNewAdmission).map(b => b.specialty),
      SPECIALTIES,
    );

    // Desfechos e paciente-dia vêm do módulo CTI (recorte mensal correto).
    const deaths = cti.totals.deaths;
    const discharges = cti.totals.discharges;
    const totalPatientDays = cti.totals.ctiPatientDays;

    // Dispositivo-dia (VM/SVD/CVC) — já recortado por CTI, mês e dedupe diário.
    const cvcDays = cti.totals.deviceDays.cvc;
    const svuDays = cti.totals.deviceDays.svu;
    const vmDays  = cti.totals.deviceDays.vm;

    // Conferência por paciente de cada dispositivo (apenas dias > 0).
    const deviceBreakdown = (type: "cvc" | "svu" | "vm") =>
      cti.perPatient
        .filter(b => b.deviceDays[type] > 0)
        .map(b => ({ id: b.id, name: b.name, days: b.deviceDays[type] }))
        .sort((a, b) => b.days - a.days);
    const cvcResult = { perPatient: deviceBreakdown("cvc") };
    const svuResult = { perPatient: deviceBreakdown("svu") };
    const vmResult  = { perPatient: deviceBreakdown("vm") };


    // Antimicrobianos, extubações e microrganismos — eventos do mês filtrado,
    // sem duplicar registros sincronizados entre a tabela e o cadastro.
    const { abCount, topAntibiotics, extubations, topOrganisms } = computeTreatmentIndicators({
      patients: filteredPatients,
      devices,
      prescriptions,
      labResults,
      months: selectedMonths,
      years: selectedYears,
    });

    const outcomeData = [
      { name: "Altas", value: discharges, color: "hsl(168, 66%, 34%)" },
      { name: "Óbitos", value: deaths, color: "hsl(0, 70%, 50%)" },
      { name: "Transferências", value: cti.totals.transfers, color: "hsl(45, 80%, 50%)" },
      { name: "Internados ao fim do período", value: cti.totals.stillAdmittedAtEnd, color: "hsl(210, 60%, 50%)" },
    ].filter(d => d.value > 0);

    // Pendências de cadastro que afetam o período filtrado, agrupadas por paciente.
    // Informativas (ex.: dispositivo inserido antes da entrada no CTI) não entram.
    const rowById = new Map(filteredPatients.map(p => [p.id, p]));
    const pendingById = new Map<string, PendingPatient>();
    const otherPeriodIds = new Set<string>();
    for (const f of cti.dataQuality) {
      if (INFORMATIONAL_CODES.includes(f.code)) continue;
      if (!f.inPeriod) { otherPeriodIds.add(f.patientId); continue; }
      const row = rowById.get(f.patientId);
      const g = pendingById.get(f.patientId) ?? {
        id: f.patientId, name: f.patientName, record: row?.medical_record || "", sector: row?.sector || "", items: [],
      };
      g.items.push({ code: f.code, detail: f.detail });
      pendingById.set(f.patientId, g);
    }
    const pendingPatients = Array.from(pendingById.values())
      .sort((a, b) => a.sector.localeCompare(b.sector) || a.name.localeCompare(b.name));
    const pendingOtherPeriods = Array.from(otherPeriodIds).filter(id => !pendingById.has(id)).length;
    const periodLabel = selectedYears
      .flatMap(y => selectedMonths.map(m => `${MONTHS[m]}/${y}`))
      .join(", ");

    return {
      pendingPatients, pendingOtherPeriods, periodLabel,
      specialtyData, deaths, discharges, totalPatientDays, cvcDays, svuDays, vmDays,
      cvcBreakdown: cvcResult.perPatient,
      svuBreakdown: svuResult.perPatient,
      vmBreakdown:  vmResult.perPatient,
      abCount, extubations, totalAdmitted: newAdmissions, newAdmissions, outcomeData, topAntibiotics, topOrganisms,
      carriedOver: cti.totals.carriedOver,
      transfers: cti.totals.transfers,
      activeInCti: cti.totals.activeInCti,
      dataQualitySummary: cti.dataQualitySummary,
      // Ativos sem atualização há mais de 30 dias que somam dias neste período
      // (provável alta não lançada no Monitoramento).
      staleActive: cti.dataQuality
        .filter(f => f.code === "STALE_ACTIVE")
        .map(f => ({ flag: f, row: cti.perPatient.find(b => b.id === f.patientId) }))
        .filter(({ row }) => !!row && row.ctiPatientDays > 0)
        .map(({ flag, row }) => ({
          id: flag.patientId,
          name: flag.patientName,
          sector: row!.sector,
          icuAdmission: row!.icuAdmission,
          lastUpdate: (flag.detail || "").replace("Ativo sem atualização desde ", ""),
          patientDays: row!.ctiPatientDays,
        })),
      conference: cti.perPatient,
    };
  }, [filteredPatients, devices, prescriptions, labResults, month, year, currentYear, currentMonth, SPECIALTIES]);

  // Conferência por paciente (CSV): admissão, alta, óbito, paciente-dia, VM/SVD/CVC-dia.
  const handleDownloadConference = () => {
    const header = ["Paciente", "Setor", "Especialidade", "Entrada CTI", "Saída", "Paciente-Dia", "Nova Admissão", "Alta", "Óbito", "Transferência", "VM-dia", "SVD-dia", "CVC-dia", "Inconsistências"];
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = indicators.conference
      .filter(b => b.ctiPatientDays > 0 || b.isNewAdmission || b.isDischarge || b.isDeath || b.isTransfer)
      .map(b => [b.name, b.sector || "", b.specialty || "", b.icuAdmission || "", b.discharge || "",
        b.ctiPatientDays, b.isNewAdmission ? "Sim" : "", b.isDischarge ? "Sim" : "", b.isDeath ? "Sim" : "",
        b.isTransfer ? "Sim" : "", b.deviceDays.vm, b.deviceDays.svu, b.deviceDays.cvc,
        Array.from(new Set(b.flags)).join("; ")].map(esc).join(","));
    const csv = "﻿" + [header.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `conferencia-cti-${(unit[0] || "todos")}-${(month.map(m => MONTHS[Number(m)]).join("_") || "mes")}-${year.join("_") || "ano"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || ctxLoading) return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Dashboard de Indicadores Operacionais</h1>
          <p className="text-muted-foreground">Dados do Monitoramento de Pacientes — internações, desfechos, dispositivos e antimicrobianos</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="default"
            size="sm"
            onClick={() => navigate("/quality/5w2h", { state: { prefill: {
              what: `Indicadores Operacionais: ${indicators.totalAdmitted} internações, ${indicators.deaths} óbitos, ${indicators.discharges} altas`,
              why: `Monitoramento dos indicadores assistenciais do período. ${indicators.totalPatientDays} pac-dia. Dispositivos: CVC ${indicators.cvcDays}d, VM ${indicators.vmDays}d, SVD ${indicators.svuDays}d. Antibióticos: ${indicators.abCount}.`,
              where: unit.length > 0 ? unit.join(", ") : "Todas as unidades",
              when: year.length > 0 ? year.join(", ") : "Período atual",
              who: "CCIH / Equipe Assistencial / Gestão Hospitalar",
              how: "Análise de indicadores operacionais, revisão de protocolos assistenciais, otimização do uso de dispositivos invasivos e antimicrobianos",
              howMuch: "Investimento em treinamentos, protocolos e monitoramento conforme orçamento hospitalar",
            }}})}
            className="gap-1.5"
          >
            <FileText className="h-4 w-4" /> Gerar Plano 5W2H
          </Button>
          <PdfReportButton
            folha={dg.folha}
            indicators={indicators}
            month={month}
            year={year}
            unit={unit}
          />
          <DashboardPdfReport data={{
            title: "Dashboard de Indicadores Operacionais",
            subtitle: "Internações, desfechos, paciente-dia, dispositivos invasivos e antimicrobianos",
            hospitalName: hospitalName || "Hospital",
            referenceNorm: "ANVISA RDC 07/2010 · NHSN CDC · OPS",
            context:
              "Este relatório apresenta os indicadores operacionais assistenciais do período selecionado: admissões hospitalares por especialidade, desfechos (altas e óbitos), paciente-dia total, dias de utilização de dispositivos invasivos (CVC, SVD/SVU, Ventilação Mecânica) e uso de antimicrobianos. Estes indicadores são essenciais para o monitoramento da qualidade assistencial e cálculo das taxas de IRAS associadas a dispositivos.",
            methodology:
              "Dados coletados do sistema de monitoramento de pacientes. Internações = entradas no CTI no período selecionado. Paciente-dia = censo diário no CTI dentro do período: conta o dia da entrada e não conta o dia da saída (entrada e saída no mesmo dia = 1). Dispositivo-dia segue a mesma regra: conta o dia da inserção e não conta o dia da retirada, apenas nos dias do período. Taxa de utilização = dispositivo-dia ÷ paciente-dia × 100.",
            kpis: [
              { label: "Total de Internações", value: String(indicators.totalAdmitted), sub: "entradas no CTI no período" },
              { label: "Pacientes-Dia Total", value: String(indicators.totalPatientDays), sub: "dias acumulados" },
              { label: "Óbitos", value: String(indicators.deaths), sub: "no período", status: indicators.deaths === 0 ? "ok" : "warning" },
              { label: "Altas", value: String(indicators.discharges), sub: "altas registradas" },
              { label: "Dias de CVC", value: String(indicators.cvcDays), sub: "cateter venoso central" },
              { label: "Dias de SVD/SVU", value: String(indicators.svuDays), sub: "sonda vesical" },
              { label: "Dias de VM", value: String(indicators.vmDays), sub: "ventilação mecânica" },
              { label: "Uso de ATB", value: String(indicators.abCount), sub: "registros de antimicrobiano" },
            ],
            extraTables: [
              ...(indicators.specialtyData && indicators.specialtyData.filter((s: any) => s.internacoes > 0).length > 0 ? [{
                title: "Internações por Especialidade",
                headers: ["Especialidade", "Internações"],
                rows: indicators.specialtyData
                  .filter((s: any) => s.internacoes > 0)
                  .sort((a: any, b: any) => b.internacoes - a.internacoes)
                  .map((s: any) => [s.fullName || s.name, String(s.internacoes)]),
              }] : []),
              ...(indicators.topAntibiotics && indicators.topAntibiotics.length > 0 ? [{
                title: "Antimicrobianos Mais Utilizados",
                headers: ["Antimicrobiano", "Registros"],
                rows: indicators.topAntibiotics.slice(0, 10).map((a: any) => [a.name, String(a.value)]),
              }] : []),
              ...(indicators.topOrganisms && indicators.topOrganisms.length > 0 ? [{
                title: "Microrganismos Identificados (Top 10)",
                headers: ["Microrganismo", "Ocorrências"],
                rows: indicators.topOrganisms.slice(0, 10).map((o: any) => [o.name, String(o.value)]),
              }] : []),
            ],
            discussion: [
              `No período analisado foram registradas ${indicators.totalAdmitted} internações, gerando ${indicators.totalPatientDays} paciente(s)-dia. Os desfechos incluem ${indicators.discharges} alta(s) e ${indicators.deaths} óbito(s). ${indicators.deaths > 0 ? "A taxa de mortalidade bruta é de " + (indicators.totalAdmitted > 0 ? ((indicators.deaths / indicators.totalAdmitted) * 100).toFixed(1) : 0) + "%." : "Nenhum óbito registrado no período."}`,
              `Dias de dispositivos invasivos: CVC ${indicators.cvcDays} dias, SVD/SVU ${indicators.svuDays} dias, VM ${indicators.vmDays} dias. O índice de utilização de dispositivos invasivos é um indicador-chave para o risco de IRAS associadas (ICSC-CVC, ITU-CA, PAV). Maior utilização exige vigilância intensificada dos bundles de prevenção.`,
              indicators.abCount > 0
                ? `Foram registrados ${indicators.abCount} uso(s) de antimicrobianos. O monitoramento do perfil de uso de antibióticos é fundamental para o programa de stewardship antimicrobiano e prevenção de resistência.`
                : "Nenhum registro de antimicrobiano no período. Verificar se os dados de dispensação estão sendo registrados corretamente.",
              `Os dados deste relatório devem ser correlacionados com os indicadores epidemiológicos de IRAS (taxas de infecção, letalidade) para avaliação completa da qualidade assistencial e segurança do paciente.`,
            ].join("\n"),
            recommendations: [
              indicators.cvcDays > 0 ? "Monitorar conformidade com bundle de CVC para prevenir ICSC-CVC — avaliar necessidade diária de manutenção do cateter." : "Registrar sistematicamente os dias de utilização de CVC para cálculo de densidade de incidência de ICSC.",
              indicators.svuDays > 0 ? "Avaliar diariamente a necessidade de SVD/SVU — checagem de critérios de retirada reduz ITU-CA." : "Implementar registro sistemático de dias de SVD para vigilância de ITU-CA.",
              indicators.vmDays > 0 ? "Aplicar bundle de prevenção de PAV (cabeceira 30-45°, higiene oral, avaliação diária de extubação)." : "Garantir registro dos dias de VM para cálculo de taxa de PAV quando aplicável.",
              "Correlacionar paciente-dia e dias de dispositivo com as taxas de IRAS calculadas no Dashboard de Indicadores Epidemiológicos.",
              "Realizar análise de prontuário dos óbitos relacionados a infecção para identificar oportunidades de melhoria.",
              "Apresentar estes indicadores na reunião mensal da CCIH e ao núcleo de qualidade hospitalar.",
            ],
            filenamePrefix: "indicadores-operacionais",
            anexos: [(() => { const folha = dg.folha(); return { titulo: `Denominador global — ${dg.mesAno}`, ...corpoDaFolha(folha), desenhar: (pdf: import("jspdf").jsPDF) => desenharFolhaPdf(pdf, folha) }; })()],
          }} />
          <MultiSelectFilter
            label="Unidade"
            placeholder="Todas as unidades"
            selected={unit}
            onChange={setUnit}
            options={units.map(u => ({ value: u, label: u }))}
            className="w-[180px]"
          />
          <MultiSelectFilter
            label="Mês"
            placeholder="Todos os meses"
            selected={month}
            onChange={setMonth}
            options={MONTHS.map((m, i) => ({ value: String(i), label: m }))}
            className="w-[200px]"
            showNav
          />
          <MultiSelectFilter
            label="Ano"
            placeholder="Todos os anos"
            selected={year}
            onChange={setYear}
            options={[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map(y => ({ value: String(y), label: String(y) }))}
            className="w-[120px]"
          />
        </div>
      </div>

      {patients.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Users className="mx-auto h-10 w-10 mb-3 opacity-50" />
            <p className="font-medium">Nenhum paciente cadastrado</p>
            <p className="text-sm mt-1">Cadastre pacientes em <strong>Monitoramento de Pacientes</strong> para visualizar os indicadores.</p>
          </CardContent>
        </Card>
      )}

      {patients.length > 0 && (
        <>
          <PainelAlertas alertas={alertasClinicos} contexto="dashboard-pacientes" titulo="Alertas dos pacientes internados"
            onAbrir={(id) => navigate(`/patients/monitoring?paciente=${id}`)}
            hospitalId={hospitalId} origem="dashboard" nomes={nomesPacientes} />

          <Card className="border-primary/30 bg-gradient-to-br from-primary/[0.08] to-transparent">
            <CardContent className="py-4 px-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Icone3D icon={ArrowUpFromLine} matiz={158} className="!h-12 !w-12 !rounded-2xl [&>svg]:!h-6 [&>svg]:!w-6" />
                <div>
                  <p className="text-sm text-muted-foreground font-medium">Número de Novas Admissões</p>
                  <p className="text-xs text-muted-foreground/80">
                    {month.length === 0 ? "Todos os meses" : month.length === 1 ? MONTHS[Number(month[0])] : `${month.length} meses`}
                    {" · "}
                    {year.length === 0 ? "Todos os anos" : year.join(", ")}
                    {unit.length > 0 ? ` · ${unit.length === 1 ? unit[0] : `${unit.length} unidades`}` : ""}
                  </p>
                  {indicators.carriedOver > 0 && (
                    <p className="text-xs text-muted-foreground/80 mt-0.5">
                      + {indicators.carriedOver} paciente(s) já no CTI desde meses anteriores — não somam nas internações, mas os dias deles neste período contam no paciente-dia.
                    </p>
                  )}
                </div>
              </div>
              <p className="num-display text-5xl text-primary">{indicators.newAdmissions}</p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            <KpiCard icon={Users} label="Internações" value={indicators.totalAdmitted} color="text-primary" />
            <KpiCard icon={BedDouble} label="Paciente-Dia" value={indicators.totalPatientDays} color="text-primary" />
            <KpiCard icon={Skull} label="Óbitos" value={indicators.deaths} color="text-destructive" />
            <KpiCard icon={HeartPulse} label="Altas" value={indicators.discharges} color="text-green-600" />
            <KpiCard icon={Wind} label="VM Pac-Dia" value={indicators.vmDays} color="text-blue-600" />
            <KpiCard icon={Cable} label="CVC Pac-Dia" value={indicators.cvcDays} color="text-amber-600" />
            <KpiCard icon={Droplets} label="SVD Pac-Dia" value={indicators.svuDays} color="text-purple-600" />
            <KpiCard icon={Syringe} label="Antibióticos" value={indicators.abCount} color="text-orange-600" />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="gap-1 text-sm px-3 py-1.5">
              <ArrowUpFromLine className="h-4 w-4 text-green-600" />
              Extubações (retirada de VM): <span className="font-bold">{indicators.extubations}</span>
            </Badge>
            <Badge variant="outline" className="gap-1 text-sm px-3 py-1.5">
              <ArrowUpFromLine className="h-4 w-4 text-sky-600 rotate-90" />
              Transferências: <span className="font-bold">{indicators.transfers}</span>
            </Badge>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleDownloadConference}>
              <FileText className="h-4 w-4" /> Conferência (CSV)
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => setDenominadorOpen(true)}
              title="Folha mensal do denominador global (UTI 1, UTI 2, UTI 3, UPO e total), já preenchida, para conferir e imprimir">
              <Printer className="h-4 w-4" /> Denominador global
            </Button>
            {indicators.pendingPatients.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 border-amber-400 text-amber-700 bg-amber-50 hover:bg-amber-100 hover:text-amber-800"
                onClick={() => setPendenciasOpen(true)}
                title="Ver quais pacientes têm dados a corrigir"
              >
                ⚠ {indicators.pendingPatients.length} paciente(s) com dados a corrigir neste período
              </Button>
            )}
          </div>

          <DenominadorGlobalDialog open={denominadorOpen} onOpenChange={setDenominadorOpen} dg={dg} setores={units} />

          <Dialog open={pendenciasOpen} onOpenChange={setPendenciasOpen}>
            <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
              <DialogHeader>
                <DialogTitle>Dados a corrigir — {indicators.periodLabel}</DialogTitle>
                <DialogDescription>
                  {indicators.pendingPatients.length} paciente(s) com cadastro incompleto ou inconsistente que afeta os indicadores deste período.
                  Use <strong>Corrigir</strong> para abrir a ficha do paciente numa aba nova, já em edição. Depois de salvar, volte aqui e clique em <strong>Atualizar lista</strong>.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end">
                <Button variant="outline" size="sm" className="gap-1.5" disabled={atualizando}
                  onClick={() => { setAbertosParaCorrigir(new Set()); setRecarga(r => r + 1); }}>
                  {atualizando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Atualizar lista
                </Button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background">
                    <tr className="text-left text-xs text-muted-foreground border-b">
                      <th className="py-2 pr-3 font-medium">Paciente</th>
                      <th className="py-2 pr-3 font-medium">Setor</th>
                      <th className="py-2 pr-3 font-medium">O que está errado</th>
                      <th className="py-2 pr-3 font-medium">O que fazer</th>
                      <th className="py-2 font-medium"><span className="sr-only">Corrigir</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {indicators.pendingPatients.map(pp => (
                      <tr key={pp.id} className="border-b align-top">
                        <td className="py-2 pr-3">
                          <div className="font-medium">{pp.name}</div>
                          {pp.record && <div className="text-xs text-muted-foreground">Pront. {pp.record}</div>}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">{pp.sector || "—"}</td>
                        <td className="py-2 pr-3">
                          <ul className="space-y-1">
                            {pp.items.map((it, i) => (
                              <li key={i}>
                                <span className="font-medium">{DATA_QUALITY_INFO[it.code].label}</span>
                                {it.detail && <span className="block text-xs text-muted-foreground">{it.detail}</span>}
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td className="py-2 pr-3 text-xs">
                          <ul className="space-y-1">
                            {Array.from(new Set(pp.items.map(it => it.code))).map(code => (
                              <li key={code}>{DATA_QUALITY_INFO[code].action}</li>
                            ))}
                          </ul>
                        </td>
                        <td className="py-2 text-right">
                          <Button asChild size="sm" variant={abertosParaCorrigir.has(pp.id) ? "outline" : "default"} className="gap-1.5 whitespace-nowrap">
                            <a href={`/patients/monitoring?paciente=${pp.id}`} target="_blank" rel="noopener noreferrer"
                              aria-label={`Corrigir a ficha de ${pp.name} no Monitoramento de Pacientes (abre em nova aba)`}
                              onClick={() => setAbertosParaCorrigir(prev => new Set(prev).add(pp.id))}>
                              {abertosParaCorrigir.has(pp.id) ? <><Check className="h-4 w-4" /> Aberto</> : <><Pencil className="h-4 w-4" /> Corrigir</>}
                            </a>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {indicators.pendingOtherPeriods > 0 && (
                <p className="text-xs text-muted-foreground pt-2 border-t">
                  Outros {indicators.pendingOtherPeriods} paciente(s) têm pendências só em outros meses — filtre esses meses para vê-los.
                </p>
              )}
            </DialogContent>
          </Dialog>

          {indicators.staleActive.length > 0 && (
            <Card className="border-amber-400 bg-amber-50/60 dark:bg-amber-950/20">
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-sm text-amber-800 dark:text-amber-300">
                    ⚠ {indicators.staleActive.length} paciente(s) ainda internado(s) no sistema, sem atualização há mais de 30 dias
                  </CardTitle>
                  <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1">
                    Eles somam {indicators.staleActive.reduce((s, r) => s + r.patientDays, 0)} paciente-dia neste período. Se já saíram, lance a alta no Monitoramento de Pacientes para corrigir os indicadores.
                  </p>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => navigate("/patients/monitoring")}>
                  Abrir Monitoramento
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-amber-300 text-left">
                        <th className="py-1.5 px-2 font-medium">Paciente</th>
                        <th className="py-1.5 px-2 font-medium">Setor</th>
                        <th className="py-1.5 px-2 font-medium">Entrada CTI</th>
                        <th className="py-1.5 px-2 font-medium">Última atualização</th>
                        <th className="py-1.5 px-2 font-medium text-right">Pac-dia no período</th>
                        <th className="py-1.5 px-2"><span className="sr-only">Corrigir</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {indicators.staleActive.map(r => (
                        <tr key={r.id} className="border-b border-amber-200 last:border-0">
                          <td className="py-1.5 px-2">{r.name}</td>
                          <td className="py-1.5 px-2">{r.sector || "—"}</td>
                          <td className="py-1.5 px-2">{r.icuAdmission ? r.icuAdmission.split("-").reverse().join("/") : "—"}</td>
                          <td className="py-1.5 px-2">{r.lastUpdate ? r.lastUpdate.split("-").reverse().join("/") : "—"}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{r.patientDays}</td>
                          <td className="py-1 px-2 text-right">
                            <Button asChild size="sm" variant="outline" className="h-7 gap-1 border-amber-400 bg-background px-2 text-xs">
                              <a href={`/patients/monitoring?paciente=${r.id}`} target="_blank" rel="noopener noreferrer"
                                aria-label={`Corrigir a ficha de ${r.name} no Monitoramento de Pacientes (abre em nova aba)`}>
                                <Pencil className="h-3.5 w-3.5" /> Corrigir
                              </a>
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card ref={chartRefs.specialty} className="lg:col-span-2">
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2 min-w-0">
                  <Stethoscope className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">Internações por Especialidade — {month.length === 0 ? "Todos os meses" : month.length === 1 ? MONTHS[Number(month[0])] : `${month.length} meses`} {year.length === 0 ? "" : year.join(", ")}</span>
                </CardTitle>
                <ChartActions
                  chartRef={chartRefs.specialty}
                  chartTitle="Internações por Especialidade"
                  metaValue={metas.specialty}
                  onMetaChange={v => setMeta("specialty", v)}
                />
              </CardHeader>
              <CardContent>
                {indicators.specialtyData.every(s => s.internacoes === 0) ? (
                  <p className="text-sm text-muted-foreground text-center py-12">Nenhuma internação registrada no período.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={indicators.specialtyData} margin={{ top: 10, right: 10, left: 0, bottom: 60 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" angle={-35} textAnchor="end" tick={{ fontSize: 11 }} interval={0} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip
                        formatter={(value: number) => [value, "Internações"]}
                        labelFormatter={(label: string) => {
                          const item = indicators.specialtyData.find(s => s.name === label);
                          return item?.fullName || label;
                        }}
                      />
                      {metas.specialty !== undefined && (
                        <ReferenceLine y={metas.specialty} stroke="hsl(168 66% 34%)" strokeDasharray="6 3" strokeWidth={2} label={{ value: `Meta: ${metas.specialty}`, position: "right", fontSize: 10, fill: "hsl(168 66% 34%)" }} />
                      )}
                      <Bar dataKey="internacoes" name="Internações" radius={[4, 4, 0, 0]}>
                        {indicators.specialtyData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card ref={chartRefs.outcomes}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2 min-w-0">
                  <Activity className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">Desfechos do Período</span>
                </CardTitle>
                <ChartActions chartRef={chartRefs.outcomes} chartTitle="Desfechos do Período" />
              </CardHeader>
              <CardContent>
                {indicators.outcomeData.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-12">Sem dados de desfechos.</p>
                ) : (() => {
                  const total = indicators.outcomeData.reduce((s: number, d: any) => s + (d.value || 0), 0) || 1;
                  return (
                    <>
                      <ResponsiveContainer width="100%" height={220}>
                        <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                          <Pie
                            data={indicators.outcomeData}
                            cx="50%"
                            cy="50%"
                            innerRadius="45%"
                            outerRadius="80%"
                            paddingAngle={2}
                            dataKey="value"
                            labelLine={false}
                            label={({ cx, cy, midAngle, innerRadius, outerRadius, percent, value }: any) => {
                              if (!percent || percent < 0.06) return null;
                              const RAD = Math.PI / 180;
                              const r = innerRadius + (outerRadius - innerRadius) * 0.55;
                              const x = cx + r * Math.cos(-midAngle * RAD);
                              const y = cy + r * Math.sin(-midAngle * RAD);
                              return (
                                <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600}>
                                  {value}
                                </text>
                              );
                            }}
                          >
                            {indicators.outcomeData.map((entry: any, index: number) => (
                              <Cell key={`pie-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v: number, n: string) => [`${v} (${((Number(v) / total) * 100).toFixed(1)}%)`, n]} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="grid grid-cols-1 gap-1.5 mt-2 px-1">
                        {indicators.outcomeData.map((entry: any, i: number) => {
                          const pct = ((entry.value / total) * 100).toFixed(1);
                          return (
                            <div key={i} className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-block w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: entry.color }} />
                                <span className="text-foreground truncate">{entry.name}</span>
                              </div>
                              <span className="text-muted-foreground tabular-nums shrink-0">
                                {entry.value} <span className="opacity-70">({pct}%)</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <UtilizationRateCard title="Taxa de Utilização de CVC" deviceDays={indicators.cvcDays} patientDays={indicators.totalPatientDays} icon={Cable} color="text-amber-600" />
            <UtilizationRateCard title="Taxa de Utilização de SVD" deviceDays={indicators.svuDays} patientDays={indicators.totalPatientDays} icon={Droplets} color="text-purple-600" />
            <UtilizationRateCard title="Taxa de Utilização de VM" deviceDays={indicators.vmDays} patientDays={indicators.totalPatientDays} icon={Wind} color="text-blue-600" />
          </div>

          <DeviceBreakdownCard
            cvcBreakdown={indicators.cvcBreakdown}
            svuBreakdown={indicators.svuBreakdown}
            vmBreakdown={indicators.vmBreakdown}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TopRankCard
              chartRef={chartRefs.topAntibiotics}
              metaValue={metas.topAntibiotics}
              onMetaChange={v => setMeta("topAntibiotics", v)}
              title="Top 15 Antibióticos Mais Utilizados"
              icon={Pill}
              iconColor="text-orange-600"
              data={indicators.topAntibiotics}
              barColor="hsl(20, 70%, 50%)"
              emptyText="Nenhum antibiótico registrado no período."
              valueLabel="Prescrições"
            />
            <TopRankCard
              chartRef={chartRefs.topOrganisms}
              metaValue={metas.topOrganisms}
              onMetaChange={v => setMeta("topOrganisms", v)}
              title="Top 15 Microrganismos (Painel Laboratorial)"
              icon={Microscope}
              iconColor="text-purple-600"
              data={indicators.topOrganisms}
              barColor="hsl(270, 50%, 55%)"
              emptyText="Nenhum microrganismo isolado no período."
              valueLabel="Isolados"
            />
          </div>

          <Card className="border-primary/20">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Insights Inteligentes (IA)
              </CardTitle>
              <DashboardAIInsights
                pageTitle="Dashboard de Indicadores Operacionais"
                generateInsights={() => {
                  const ins: string[] = [];
                  ins.push(`📊 ${indicators.totalAdmitted} pacientes admitidos no período selecionado.`);
                  ins.push(`💀 ${indicators.deaths} óbitos e ${indicators.discharges} altas registradas.`);
                  ins.push(`🛏️ Total de ${indicators.totalPatientDays} paciente-dia.`);
                  if (indicators.cvcDays > 0) ins.push(`💉 CVC: ${indicators.cvcDays} dias-dispositivo.`);
                  if (indicators.svuDays > 0) ins.push(`🔧 SVD: ${indicators.svuDays} dias-dispositivo.`);
                  if (indicators.vmDays > 0) ins.push(`🌬️ VM: ${indicators.vmDays} dias-dispositivo.`);
                  if (indicators.abCount > 0) ins.push(`💊 ${indicators.abCount} antimicrobianos utilizados no período.`);
                  if (indicators.extubations > 0) ins.push(`✅ ${indicators.extubations} extubações realizadas com sucesso.`);
                  if (indicators.topAntibiotics[0]) ins.push(`🥇 Antibiótico mais usado: ${indicators.topAntibiotics[0].name} (${indicators.topAntibiotics[0].value}x).`);
                  if (indicators.topOrganisms[0]) ins.push(`🦠 Microrganismo mais isolado: ${indicators.topOrganisms[0].name} (${indicators.topOrganisms[0].value}x).`);
                  return ins;
                }}
              />
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Clique em <strong>Insights IA</strong> para gerar análise inteligente do período. Use o botão <strong>Relatório PDF</strong> no topo para baixar um documento técnico completo gerado pela IA.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Detalhamento por Especialidade</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 px-3 font-medium">Especialidade</th>
                      <th className="text-center py-2 px-3 font-medium">
                        <button
                          onClick={() => toggleSpecSort("internacoes")}
                          className="inline-flex items-center gap-1 hover:text-primary mx-auto"
                        >
                          Internações
                          {specSortKey === "internacoes"
                            ? (specSortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                            : <ArrowUpDown className="h-3 w-3 opacity-50" />}
                        </button>
                      </th>
                      <th className="text-center py-2 px-3 font-medium">
                        <button
                          onClick={() => toggleSpecSort("percent")}
                          className="inline-flex items-center gap-1 hover:text-primary mx-auto"
                        >
                          % do Total
                          {specSortKey === "percent"
                            ? (specSortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                            : <ArrowUpDown className="h-3 w-3 opacity-50" />}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const rows = indicators.specialtyData.map((s, i) => ({ ...s, _color: COLORS[i % COLORS.length] }));
                      if (specSortKey) {
                        const dir = specSortDir === "asc" ? 1 : -1;
                        rows.sort((a, b) => (a.internacoes - b.internacoes) * dir);
                      }
                      return rows.map((s) => (
                        <tr key={s.fullName} className="border-b last:border-0 hover:bg-muted/50">
                          <td className="py-2 px-3 flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: s._color }} />
                            {s.fullName}
                          </td>
                          <td className="text-center py-2 px-3 font-semibold">{s.internacoes}</td>
                          <td className="text-center py-2 px-3 text-muted-foreground">
                            {indicators.totalAdmitted > 0 ? ((s.internacoes / indicators.totalAdmitted) * 100).toFixed(1) : "0.0"}%
                          </td>
                        </tr>
                      ));
                    })()}
                    <tr className="bg-muted/30 font-semibold">
                      <td className="py-2 px-3">Total</td>
                      <td className="text-center py-2 px-3">{indicators.totalAdmitted}</td>
                      <td className="text-center py-2 px-3">100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Infectologist AI Insights */}
      {patients.length > 0 && (
        <InfectologistInsightsPanel
          domain="Indicadores Operacionais"
          buildContext={() => [
            `Total de internações: ${indicators.totalAdmitted}`,
            `Óbitos: ${indicators.deaths} | Altas: ${indicators.discharges}`,
            `Total paciente-dia: ${indicators.totalPatientDays}`,
            `Dispositivos invasivos — CVC: ${indicators.cvcDays} dias, VM: ${indicators.vmDays} dias, SVD: ${indicators.svuDays} dias`,
            `Antibióticos utilizados: ${indicators.abCount}`,
            `Extubações bem-sucedidas: ${indicators.extubations}`,
            indicators.topAntibiotics.length > 0
              ? `Antibióticos mais usados: ${indicators.topAntibiotics.slice(0,3).map((a: any) => `${a.name} (${a.value}x)`).join(", ")}`
              : "",
            indicators.topOrganisms.length > 0
              ? `Microrganismos isolados: ${indicators.topOrganisms.slice(0,3).map((o: any) => `${o.name} (${o.value}x)`).join(", ")}`
              : "",
            `Filtros: unidade ${unit.length > 0 ? unit.join(",") : "todas"}, mês ${month.length > 0 ? month.join(",") : "todos"}, ano ${year.length > 0 ? year.join(",") : "todos"}`,
          ].filter(Boolean).join("\n")}
          contextKey={`${indicators.totalAdmitted}|${indicators.deaths}|${unit.join(",")}|${month.join(",")}|${year.join(",")}`}
        />
      )}

      {/* Analysis Tabs */}
      {patients.length > 0 && (
        <DashboardAnalysisTabs config={{
          domain: "Indicadores Operacionais",
          effectLabel: "Piora dos Indicadores Assistenciais",
          ishikawaCategories: [
            { name: "Método", items: ["Protocolos assistenciais desatualizados", "Ausência de checklist de segurança", "Rounds multidisciplinares irregulares", "Critérios de alta não padronizados"] },
            { name: "Máquina", items: ["Dispositivos invasivos sem manutenção", "Falta de monitores multiparamétricos", "Ventiladores sem calibração periódica", "Bombas de infusão inadequadas"] },
            { name: "Material", items: ["EPIs insuficientes para isolamento", "Cateteres de baixa qualidade", "Falta de curativos especializados", "Insumos críticos em falta"] },
            { name: "Mão de Obra", items: ["Sobrecarga da equipe de enfermagem", "Alta rotatividade de médicos", "Falta de especialistas disponíveis", "Treinamento insuficiente em procedimentos"] },
            { name: "Medida", items: ["Indicadores não analisados regularmente", "Subnotificação de eventos adversos", "Metas não comunicadas à equipe", "Ausência de benchmarking"] },
            { name: "Meio Ambiente", items: ["Superlotação nas UTIs", "Infraestrutura inadequada", "Falta de isolamentos individuais", "Layout desfavorável ao fluxo de trabalho"] },
          ],
          paretoData: [
            { name: "Sobrecarga de equipe", value: 35 },
            { name: "Protocolos desatualizados", value: 28 },
            { name: "Superlotação", value: 22 },
            { name: "Subnotificação", value: 18 },
            { name: "Falta de treinamento", value: 14 },
            { name: "Insumos críticos", value: 10 },
            { name: "Outros", value: 6 },
          ],
          swotData: {
            strengths: ["Sistema de monitoramento estruturado", "Equipe assistencial comprometida", "Dados operacionais registrados sistematicamente", "Suporte multidisciplinar disponível"],
            weaknesses: ["Sobrecarga da equipe assistencial", "Alta rotatividade de profissionais", "Monitoramento de dispositivos irregular", "Protocolos de alta nem sempre seguidos"],
            opportunities: ["Melhoria contínua dos protocolos assistenciais", "Treinamentos em segurança do paciente", "Implementação de rounds multiprofissionais", "Uso de tecnologia para monitoramento remoto"],
            threats: ["Pressão por redução de leitos", "Escassez de profissionais especializados", "Aumento da complexidade dos casos", "Restrições orçamentárias crescentes"],
          },
          risks: [
            { id: "r1", description: "Aumento da mortalidade hospitalar por falhas assistenciais", probability: 3, impact: 5 },
            { id: "r2", description: "Elevação do tempo médio de permanência por complicações", probability: 4, impact: 4 },
            { id: "r3", description: "Uso excessivo de dispositivos aumentando risco de IRAS", probability: 3, impact: 4 },
            { id: "r4", description: "Subnotificação comprometendo análise de qualidade", probability: 4, impact: 3 },
            { id: "r5", description: "Acreditação hospitalar em risco por indicadores ruins", probability: 2, impact: 5 },
          ],
          pdcaData: {
            plan: ["Revisar e atualizar protocolos assistenciais", "Definir metas de indicadores por unidade", "Implementar rounds multiprofissionais diários", "Criar comissão de revisão de óbitos"],
            do: ["Treinar equipes em protocolos de segurança", "Monitorar uso de dispositivos invasivos diariamente", "Otimizar critérios e processo de alta", "Implementar sistema de notificação de eventos adversos"],
            check: ["Analisar indicadores assistenciais mensalmente", "Auditar adesão aos protocolos nas unidades", "Revisar todos os óbitos e eventos adversos", "Comparar indicadores com benchmark nacional"],
            act: ["Ajustar protocolos baseado nos dados mensais", "Ampliar treinamentos nos setores com piores índices", "Escalar intervenções em situações críticas", "Propor mudanças estruturais se necessário"],
          },
          stats: {
            value: indicators.totalAdmitted,
            label: "Internações",
            issues: indicators.deaths,
            topIssue: "Óbitos",
            sector: unit.length > 0 ? unit[0] : "—",
          },
        } as AnalysisConfig} />
      )}
    </div>
  );
};

function DeviceBreakdownCard({
  cvcBreakdown, svuBreakdown, vmBreakdown,
}: {
  cvcBreakdown: Array<{ id: string; name: string; days: number }>;
  svuBreakdown: Array<{ id: string; name: string; days: number }>;
  vmBreakdown:  Array<{ id: string; name: string; days: number }>;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"cvc" | "svu" | "vm">("cvc");
  const DEV_PAGE_SIZE = LIST_PAGE_SIZE;
  const [devPage, setDevPage] = useState(1);
  useEffect(() => { setDevPage(1); }, [tab, cvcBreakdown, svuBreakdown, vmBreakdown]);

  const data = { cvc: cvcBreakdown, svu: svuBreakdown, vm: vmBreakdown };
  const labels = { cvc: "CVC", svu: "SVD", vm: "VM" };
  const totals = { cvc: cvcBreakdown.reduce((s, r) => s + r.days, 0), svu: svuBreakdown.reduce((s, r) => s + r.days, 0), vm: vmBreakdown.reduce((s, r) => s + r.days, 0) };
  const rows = data[tab].slice().sort((a, b) => b.days - a.days);
  const devTotalPages = Math.max(1, Math.ceil(rows.length / DEV_PAGE_SIZE));
  const devPageSafe = Math.min(devPage, devTotalPages);
  const pagedRows = rows.slice((devPageSafe - 1) * DEV_PAGE_SIZE, devPageSafe * DEV_PAGE_SIZE);

  return (
    <Card className="border-muted">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Detalhamento por Paciente — Dias de Dispositivo
          </span>
          <Button variant="ghost" size="sm" onClick={() => setOpen(v => !v)} className="h-7 text-xs">
            {open ? "Ocultar" : "Ver detalhes"}
          </Button>
        </CardTitle>
      </CardHeader>
      {open && (
        <CardContent>
          <div className="flex gap-2 mb-3">
            {(["cvc", "svu", "vm"] as const).map(k => (
              <Button
                key={k}
                variant={tab === k ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs gap-1"
                onClick={() => setTab(k)}
              >
                {labels[k]} — {totals[k]} dias
              </Button>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum paciente com {labels[tab]} no período.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-1.5 px-2 font-medium text-muted-foreground">Paciente</th>
                    <th className="py-1.5 px-2 font-medium text-muted-foreground text-right">Dias {labels[tab]}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map(r => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="py-1.5 px-2 truncate max-w-xs">{r.name}</td>
                      <td className="py-1.5 px-2 text-right font-semibold">{r.days}</td>
                    </tr>
                  ))}
                  <tr className="bg-muted/30 font-bold">
                    <td className="py-1.5 px-2">Total</td>
                    <td className="py-1.5 px-2 text-right">{totals[tab]}</td>
                  </tr>
                </tbody>
              </table>
              {rows.length > DEV_PAGE_SIZE && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-3 border-t mt-2">
                  <p className="text-xs text-muted-foreground">Mostrando {(devPageSafe - 1) * DEV_PAGE_SIZE + 1}–{Math.min(devPageSafe * DEV_PAGE_SIZE, rows.length)} de {rows.length}</p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-8" disabled={devPageSafe <= 1} onClick={() => setDevPage(p => Math.max(1, p - 1))}><ChevronLeft className="h-4 w-4" /> Anterior</Button>
                    <span className="text-xs text-muted-foreground px-1">Página {devPageSafe} de {devTotalPages}</span>
                    <Button variant="outline" size="sm" className="h-8" disabled={devPageSafe >= devTotalPages} onClick={() => setDevPage(p => Math.min(devTotalPages, p + 1))}>Próxima <ChevronLeft className="h-4 w-4 rotate-180" /></Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

/** Tom do ícone 3D a partir da cor usada antes (mantém o significado de cada indicador). */
const MATIZ_DA_COR: Record<string, number> = {
  "text-primary": 158, "text-destructive": 0, "text-green-600": 142, "text-blue-600": 215,
  "text-amber-600": 38, "text-purple-600": 270, "text-orange-600": 24,
};

function KpiCard({ icon, label, value, color }: { icon: React.ElementType; label: string; value: number; color: string }) {
  return <KpiCard3D icon={icon} matiz={MATIZ_DA_COR[color] ?? 158} rotulo={label} valor={value.toLocaleString("pt-BR")} />;
}

function UtilizationRateCard({ title, deviceDays, patientDays, icon: Icon, color }: {
  title: string; deviceDays: number; patientDays: number; icon: any; color: string;
}) {
  // Taxa de utilização = dispositivo-dia ÷ paciente-dia × 100
  const rate = patientDays > 0 ? ((deviceDays / patientDays) * 100).toFixed(1) : "0.0";
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Icon className={`h-4 w-4 ${color}`} />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl md:text-3xl font-bold">{rate}%</p>
        <p className="text-xs text-muted-foreground">dispositivo-dia ÷ paciente-dia</p>
        <div className="flex justify-between text-xs text-muted-foreground mt-2 pt-2 border-t">
          <span>Dispositivo-dia: {deviceDays}</span>
          <span>Paciente-dia: {patientDays}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function TopRankCard({ title, icon: Icon, iconColor, data, barColor, emptyText, valueLabel, chartRef, metaValue, onMetaChange }: {
  title: string;
  icon: any;
  iconColor: string;
  data: Array<{ name: string; value: number }>;
  barColor: string;
  emptyText: string;
  valueLabel: string;
  chartRef?: React.RefObject<HTMLDivElement>;
  metaValue?: number;
  onMetaChange?: (v: number | undefined) => void;
}) {
  const chartHeight = Math.max(280, data.length * 36);
  // Quebra labels longos em até 2 linhas para não sobrepor as barras
  const renderYTick = (props: any) => {
    const { x, y, payload } = props;
    const text = String(payload.value || "");
    const max = 22;
    const lines: string[] = [];
    if (text.length <= max) lines.push(text);
    else {
      const words = text.split(" ");
      let cur = "";
      for (const w of words) {
        if ((cur + " " + w).trim().length > max && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = (cur + " " + w).trim();
        }
        if (lines.length === 2) break;
      }
      if (cur && lines.length < 3) lines.push(cur.length > max ? cur.slice(0, max - 1) + "…" : cur);
    }
    const lineHeight = 12;
    const startY = -((lines.length - 1) * lineHeight) / 2;
    return (
      <g transform={`translate(${x},${y})`}>
        {lines.map((ln, i) => (
          <text key={i} x={-6} y={startY + i * lineHeight} dy={4} textAnchor="end" fontSize={10} fill="hsl(var(--muted-foreground))">
            {ln}
          </text>
        ))}
      </g>
    );
  };
  return (
    <Card ref={chartRef}>
      <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
        <CardTitle className="text-base flex items-center gap-2 min-w-0">
          <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
          <span className="truncate">{title}</span>
        </CardTitle>
        {chartRef && (
          <ChartActions
            chartRef={chartRef}
            chartTitle={title}
            metaValue={metaValue}
            onMetaChange={onMetaChange}
          />
        )}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">{emptyText}</p>
        ) : (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart data={data} layout="vertical" margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={renderYTick} width={150} interval={0} />
              <Tooltip formatter={(v: number) => [v, valueLabel]} />
              {metaValue !== undefined && (
                <ReferenceLine x={metaValue} stroke="hsl(168 66% 34%)" strokeDasharray="6 3" strokeWidth={2} label={{ value: `Meta: ${metaValue}`, position: "top", fontSize: 10, fill: "hsl(168 66% 34%)" }} />
              )}
              <Bar dataKey="value" name={valueLabel} fill={barColor} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function PdfReportButton({ indicators, month, year, unit, folha }: {
  /** folha do denominador global, anexada como última página do relatório da IA */
  folha?: () => DadosFolha;
  indicators: any;
  month: string[];
  year: string[];
  unit: string[];
}) {
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const monthsNames = month.length === 0 ? [] : month.map((m) => MONTHS[Number(m)]);
      const yearsNum = year.length === 0 ? [] : year.map((y) => Number(y));

      const payload = {
        pageTitle: "Dashboard de Indicadores Operacionais",
        filters: { months: monthsNames, years: yearsNum, units: unit },
        metrics: {
          totalAdmitted: indicators.totalAdmitted,
          totalPatientDays: indicators.totalPatientDays,
          deaths: indicators.deaths,
          discharges: indicators.discharges,
          cvcDays: indicators.cvcDays,
          svuDays: indicators.svuDays,
          vmDays: indicators.vmDays,
          abCount: indicators.abCount,
          extubations: indicators.extubations,
        },
        specialtyData: indicators.specialtyData.map((s: any) => ({
          fullName: s.fullName,
          internacoes: s.internacoes,
        })),
        topAntibiotics: indicators.topAntibiotics,
        topOrganisms: indicators.topOrganisms,
      };

      toast.info("Gerando relatório com IA...");
      const { data, error } = await supabase.functions.invoke("dashboard-pdf-report", {
        body: payload,
      });

      if (error) throw error;
      if (!data?.pdfBase64) throw new Error("Resposta inválida");

      // Decode base64 to blob and download
      const binary = atob(data.pdfBase64);
      let bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (folha) {
        try {
          const { anexarFolhaAoPdf } = await import("@/lib/denominadorPdf");
          bytes = await anexarFolhaAoPdf(bytes, folha());
        } catch (e) {
          console.error("Não foi possível anexar o denominador global:", e);
          toast.warning("O relatório saiu sem a folha do denominador global", { description: "Imprima a folha pelo botão Denominador global." });
        }
      }
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `relatorio-indicadores-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Relatório PDF gerado!");
    } catch (err: any) {
      console.error("PDF error:", err);
      const msg = err?.context?.statusCode === 429 || err?.message?.includes("429")
        ? "Limite de requisições. Tente novamente em alguns minutos."
        : err?.context?.statusCode === 402 || err?.message?.includes("402")
        ? "Créditos de IA esgotados."
        : err?.message || "Erro ao gerar PDF";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button variant="default" onClick={handleGenerate} disabled={loading} className="gap-2">
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
      Relatório PDF
    </Button>
  );
}

export default PatientDashboardIndicators;
