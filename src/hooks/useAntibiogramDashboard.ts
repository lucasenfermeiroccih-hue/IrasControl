import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { emParalelo, fetchAllRows } from "@/lib/fetchAllRows";
import { useHospitalContext } from "./useHospitalContext";
import { materiaisDoExame, organismosDoExame, nomePadraoSetor } from "@/lib/materialBiologico";

export interface AntibiogramDashRecord {
  id: string;
  collectionDate: string;
  sampleId: string;
  sector: string;
  patientId: string;
  /** Microrganismo(s) em texto para exibição ("ESBL, ERC"). */
  organism: string;
  /** Microrganismos deste exame, um por item. Use esta lista em filtros e contagens. */
  organisms: string[];
  /** Material(is) já normalizado(s), em texto para exibição ("Swab retal, Sangue (hemocultura)"). */
  site: string;
  /** Categorias de material deste exame, uma por material. Use esta lista em filtros e contagens. */
  sites: string[];
  results: { antibiotic: string; method: string; value: string; sir: "S" | "I" | "R" }[];
  detectedPhenotypes: string[];
  mdr: boolean;
  createdAt: string;
}

// Simple phenotype detection based on organism + resistance patterns
function detectPhenotypes(organism: string, results: AntibiogramDashRecord["results"]): string[] {
  const phenotypes: string[] = [];
  const resistantAbs = results.filter(r => r.sir === "R").map(r => r.antibiotic.toLowerCase());

  if (organism.toLowerCase().includes("staphylococcus") && resistantAbs.some(a => a.includes("oxacilina"))) {
    phenotypes.push("MRSA");
  }
  if (organism.toLowerCase().includes("enterococcus") && resistantAbs.some(a => a.includes("vancomicina"))) {
    phenotypes.push("VRE");
  }
  if (organism.toLowerCase().includes("klebsiella") && resistantAbs.some(a => a.includes("meropenem") || a.includes("imipenem"))) {
    phenotypes.push("KPC");
  }
  if (resistantAbs.some(a => a.includes("ceftriaxona") || a.includes("cefepima")) &&
      !resistantAbs.some(a => a.includes("meropenem"))) {
    phenotypes.push("ESBL");
  }
  return phenotypes;
}

export function useAntibiogramDashboard() {
  const { hospitalId, loading: ctxLoading } = useHospitalContext();
  const [data, setData] = useState<AntibiogramDashRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => setRefreshKey(k => k + 1), []);

  useEffect(() => {
    if (!hospitalId) return;
    const fetchAll = async () => {
      setLoading(true);

      // 1. Paginate lab_results — sector now stored directly in the column
      const labResults: any[] = await fetchAllRows<any>(() => supabase
        .from("lab_results")
        .select("id, collection_date, sample_type, sample_material, organism, patient_id, status, created_at, notes, sector")
        .eq("hospital_id", hospitalId)
        .not("organism", "is", null)
        .order("collection_date", { ascending: false })
        .order("id")).catch(() => [] as any[]);

      if (labResults.length === 0) {
        setData([]);
        setLoading(false);
        return;
      }

      // 2. Paginate antibiogram_results in id-chunks
      // Em blocos de 200 exames, 4 blocos por vez (antes: um pedido de cada vez)
      const ids = labResults.map(r => r.id);
      const blocos: string[][] = [];
      for (let i = 0; i < ids.length; i += 200) blocos.push(ids.slice(i, i + 200));
      const abResults: any[] = (await emParalelo(blocos, 4, (chunk) => fetchAllRows<any>(() => supabase
        .from("antibiogram_results")
        .select("*")
        .in("lab_result_id", chunk)
        .order("id")).catch(() => [] as any[]))).flat();

      // 3. Fallback: for records still without sector, fetch from patients
      //    (handles records inserted before the trigger was added)
      const missingPatientIds = [
        ...new Set(
          labResults
            .filter(r => (!r.sector || r.sector === "") && r.patient_id)
            .map(r => r.patient_id as string)
        ),
      ];
      const patientMap: Record<string, string> = {};
      if (missingPatientIds.length > 0) {
        const blocosPac: string[][] = [];
        for (let i = 0; i < missingPatientIds.length; i += 200) blocosPac.push(missingPatientIds.slice(i, i + 200));
        const respostas = await emParalelo(blocosPac, 4, async (chunk) =>
          (await supabase.from("patients").select("id, sector").in("id", chunk)).data || []);
        for (const p of respostas.flat()) {
          if (p.sector) patientMap[p.id] = p.sector;
        }
      }

      // Index antibiogram results by lab id for O(1) lookup
      const abByLab: Record<string, any[]> = {};
      for (const r of abResults) {
        (abByLab[r.lab_result_id] ||= []).push(r);
      }

      const records: AntibiogramDashRecord[] = labResults.map(lab => {
        const results = (abByLab[lab.id] || []).map(r => ({
          antibiotic: r.antibiotic,
          method: r.notes || "Disco-difusão",
          value: r.mic_value ? String(r.mic_value) : "-",
          sir: r.sensitivity as "S" | "I" | "R",
        }));

        const organisms = organismosDoExame(lab.organism);
        const organism = organisms.join(", ");

        // Use stored sector column first; fallback to patient; final fallback to notes regex
        let sector: string = lab.sector || patientMap[lab.patient_id] || "";
        if (!sector) {
          // Legacy fallback: try to extract from notes (for records inserted before the trigger)
          const notes = lab.notes || "";
          const setorMatch = notes.match(/Setor:\s*([^|]+)/);
          sector = setorMatch ? setorMatch[1].trim() : "";
        }
        // Mesmo setor gravado com nomes diferentes ("Enfermaria Pediátrica" / "Pediatria (Enfermaria)")
        sector = nomePadraoSetor(sector);

        const sites = materiaisDoExame(lab.sample_material || lab.sample_type);

        const detectedPhenotypes = detectPhenotypes(organism, results);
        const notes = lab.notes || "";
        const mdrFromNotes = /MDR:\s*(sim|true)/i.test(notes);
        const mdr = mdrFromNotes || detectedPhenotypes.length > 0;

        return {
          id: lab.id,
          collectionDate: lab.collection_date,
          sampleId: lab.id.slice(0, 8).toUpperCase(),
          sector,
          patientId: lab.patient_id || "",
          organism,
          organisms,
          site: sites.join(", "),
          sites,
          results,
          detectedPhenotypes,
          mdr,
          createdAt: lab.created_at,
        };
      });

      setData(records);
      setLoading(false);
    };
    fetchAll();
  }, [hospitalId, refreshKey]);

  return { data, loading: loading || ctxLoading, hospitalId, refresh };
}
