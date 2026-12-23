import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { loadHospitalLogos } from "@/lib/pdfLogoUtils";
import type { CtiPatientRow } from "@/lib/ctiIndicators";
import type { IndicatorDevice, IndicatorLabResult, IndicatorPrescription } from "@/lib/patient-indicators";
import {
  COLUNAS_PADRAO, LINHAS, sugerirSetor, totalDasUnidades, valoresDaUnidade,
  type CasoInfeccao, type ChaveLinha, type DadosFolha, type ValoresColuna,
} from "@/lib/denominadorGlobal";

export const MESES_DG = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Consulta sem a tipagem gerada (o caminho JSON investigation_data->classif estoura a inferência do TS). */
interface ConsultaCasos {
  select: (colunas: string) => ConsultaCasos;
  eq: (coluna: string, valor: string) => ConsultaCasos;
  order: (coluna: string) => ConsultaCasos;
  range: (de: number, ate: number) => Promise<{ data: CasoInfeccao[] | null; error: unknown }>;
}

/**
 * Estado do denominador global, compartilhado pela janela de conferência e
 * pelo relatório PDF da aba: mês, setor de cada coluna, correções feitas à
 * mão, casos de IRAS e logos. As correções valem só para a impressão e o
 * relatório (não alteram os registros) e são zeradas ao trocar o mês.
 */
export function useDenominadorGlobal(p: {
  hospitalId: string | null; hospitalName: string;
  patients: CtiPatientRow[]; devices: IndicatorDevice[]; prescriptions: IndicatorPrescription[]; labResults: IndicatorLabResult[];
  setores: string[]; mesInicial: number; anoInicial: number;
}) {
  const [mes, setMesBruto] = useState(p.mesInicial);
  const [ano, setAnoBruto] = useState(p.anoInicial);
  const [unidade, setUnidade] = useState(p.hospitalName || "");
  const [responsavel, setResponsavel] = useState("");
  const [mapa, setMapaBruto] = useState<Record<string, string | null>>({});
  const [ajustes, setAjustes] = useState<Record<string, number | null>>({});
  const [casos, setCasos] = useState<CasoInfeccao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erroCasos, setErroCasos] = useState<string | null>(null);
  const [logos, setLogos] = useState<{ hospital: string | null; scih: string[] }>({ hospital: null, scih: [] });

  // o mês acompanha o filtro da tela; trocar o mês zera as correções
  useEffect(() => { setMesBruto(p.mesInicial); setAnoBruto(p.anoInicial); setAjustes({}); }, [p.mesInicial, p.anoInicial]);
  useEffect(() => { setUnidade((u) => u || p.hospitalName || ""); }, [p.hospitalName]);
  // setor sugerido para cada coluna (só onde ainda não foi escolhido)
  useEffect(() => {
    // mantém o setor já escolhido se ele ainda existe; senão, sugere (a lista de setores chega depois dos pacientes)
    setMapaBruto((m) => Object.fromEntries(COLUNAS_PADRAO.map((c) => [c, m[c] && p.setores.includes(m[c]!) ? m[c] : sugerirSetor(c, p.setores)])));
  }, [p.setores]);

  useEffect(() => {
    if (!p.hospitalId) return;
    let cancelado = false;
    (async () => {
      setCarregando(true); setErroCasos(null);
      const [rCasos, rLogos] = await Promise.allSettled([
        fetchAllRows<CasoInfeccao>(() => (supabase as unknown as { from: (t: string) => ConsultaCasos })
          .from("infection_cases")
          .select("id, patient_id, infection_type, infection_site, classificacao, status, device_type, device_related, detection_date, classif:investigation_data->classif")
          .eq("hospital_id", p.hospitalId!)
          .order("id")),
        loadHospitalLogos(p.hospitalId!),
      ]);
      if (cancelado) return;
      if (rCasos.status === "fulfilled") setCasos(rCasos.value);
      else setErroCasos((rCasos.reason as Error)?.message ?? "erro ao ler os casos");
      if (rLogos.status === "fulfilled") {
        setLogos({ hospital: rLogos.value.hospitalLogo?.dataUrl ?? null, scih: rLogos.value.scihLogos.map((l) => l.dataUrl) });
      }
      setCarregando(false);
    })();
    return () => { cancelado = true; };
  }, [p.hospitalId]);

  const calculado = useMemo(() => {
    const fonte = { patients: p.patients, devices: p.devices, prescriptions: p.prescriptions, labResults: p.labResults, casos, mes, ano, today: new Date() };
    return COLUNAS_PADRAO.map((c) => valoresDaUnidade(fonte, mapa[c] ? [mapa[c]!] : []));
  }, [p.patients, p.devices, p.prescriptions, p.labResults, casos, mes, ano, mapa]);

  const valores: ValoresColuna[] = useMemo(() => calculado.map((v, i) => {
    const out = { ...v } as ValoresColuna;
    for (const l of LINHAS) {
      if (l.tipo !== "valor") continue;
      const k = `${COLUNAS_PADRAO[i]}|${l.chave}`;
      if (k in ajustes) out[l.chave] = ajustes[k];
    }
    // tempo médio acompanha saídas/paciente-dia corrigidos, se não foi corrigido à mão
    if (!(`${COLUNAS_PADRAO[i]}|tempoMedio` in ajustes)) {
      out.tempoMedio = out.saidas ? Math.round(((out.pacienteDia ?? 0) / out.saidas) * 10) / 10 : null;
    }
    return out;
  }), [calculado, ajustes]);
  const total = useMemo(() => totalDasUnidades(valores), [valores]);

  const ajustar = (col: string, chave: ChaveLinha, bruto: string) => {
    const k = `${col}|${chave}`;
    const original = calculado[COLUNAS_PADRAO.indexOf(col as (typeof COLUNAS_PADRAO)[number])]?.[chave] ?? null;
    const n = bruto === "" ? null : Number(bruto.replace(",", "."));
    if (n !== null && (Number.isNaN(n) || n < 0)) return;
    setAjustes((a) => {
      const novo = { ...a };
      if (n === original) delete novo[k]; else novo[k] = n;
      return novo;
    });
  };
  const nAjustes = Object.keys(ajustes).length;
  const mesAno = `${MESES_DG[mes]}/${ano}`;

  /** Dados para a folha (impressão e relatório). */
  const folha = (): DadosFolha => ({
    unidade: unidade.trim() || "—", mesAno, colunas: [...COLUNAS_PADRAO], valores, total, responsavel: responsavel.trim(), logos,
    geradoEm: `Gerado em ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${nAjustes ? ` · ${nAjustes} valor(es) corrigido(s) na conferência` : ""}`,
  });

  return {
    mes, ano, mesAno, unidade, responsavel, mapa, ajustes, nAjustes, valores, total, casos, carregando, erroCasos, logos,
    pendentes: calculado.reduce((s, v) => s + v.pendentes, 0),
    /** por coluna: pacientes do mês sem "Data Int. CTI" (contam zero paciente-dia e zero dispositivo-dia) */
    semEntrada: COLUNAS_PADRAO.map((c, i) => ({ coluna: c, n: calculado[i].semEntrada })).filter((x) => x.n > 0),
    setMes: (m: number) => { setMesBruto(m); setAjustes({}); },
    setAno: (a: number) => { setAnoBruto(a); setAjustes({}); },
    setColuna: (c: string, setor: string | null) => { setMapaBruto((m) => ({ ...m, [c]: setor })); setAjustes({}); },
    setUnidade, setResponsavel, ajustar, desfazer: () => setAjustes({}), folha,
  };
}

export type DenominadorGlobal = ReturnType<typeof useDenominadorGlobal>;
