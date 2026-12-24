import { describe, expect, it } from "vitest";
import type { CtiPatientRow } from "./ctiIndicators";
import {
  contaComoIh, dispositivoDoCaso, htmlDaFolha, LINHAS, sugerirSetor, topografiaDoCaso, totalDasUnidades, valoresDaUnidade,
  type CasoInfeccao, type FonteDenominador,
} from "./denominadorGlobal";

let seq = 0;
const pac = (o: Partial<CtiPatientRow> = {}): CtiPatientRow => {
  seq += 1;
  return {
    id: o.id ?? `p${seq}`, full_name: o.full_name ?? `Paciente ${seq}`, sector: o.sector ?? "UTI 1", specialty: null,
    admission_date: o.admission_date ?? o.icu_admission_date ?? "2026-11-01", icu_admission_date: o.icu_admission_date ?? null,
    discharge_date: o.discharge_date ?? null, status: o.status ?? "active", discharge_type: o.discharge_type ?? null,
    clinical_data: o.clinical_data ?? { dispInvasivos: {} }, updated_at: o.updated_at ?? "2026-11-30",
  };
};
const caso = (o: Partial<CasoInfeccao>): CasoInfeccao => ({
  id: `c${++seq}`, patient_id: null, infection_type: "IPCS-CVC", infection_site: null, classificacao: "IRAS confirmada",
  status: "confirmed", device_type: null, device_related: null, detection_date: "2026-11-10", classif: null, ...o,
});

describe("denominador global", () => {
  it("sugere o setor de cada coluna", () => {
    const setores = ["UTI 1 Adulto", "UTI 2 Adulto", "UTI-03", "Unidade Pós-Operatória", "UTI 10"];
    expect(sugerirSetor("UTI 1", setores)).toBe("UTI 1 Adulto");
    expect(sugerirSetor("UTI 2", setores)).toBe("UTI 2 Adulto");
    expect(sugerirSetor("UTI 3", setores)).toBe("UTI-03");
    expect(sugerirSetor("UPO", setores)).toBe("Unidade Pós-Operatória");
    expect(sugerirSetor("UTI 1", ["UTI 10"])).toBeNull();
  });

  it("classifica os casos: IH, dispositivo e topografia", () => {
    expect(contaComoIh(caso({}))).toBe(true);
    expect(contaComoIh(caso({ status: "investigating" }))).toBe(false);
    expect(contaComoIh(caso({ status: "discarded" }))).toBe(false);
    expect(contaComoIh(caso({ infection_type: "Colonização MR" }))).toBe(false);
    expect(contaComoIh(caso({ classif: { categoria: "Infecção comunitária" } }))).toBe(false);
    expect(dispositivoDoCaso(caso({ infection_type: "PAV" }))).toBe("vm");
    expect(dispositivoDoCaso(caso({ infection_type: "ITU-SVD" }))).toBe("svd");
    expect(dispositivoDoCaso(caso({ infection_type: "ISC" }))).toBeNull();
    expect(topografiaDoCaso(caso({ infection_type: "ITU-SVD" }))).toBe("infTu");
    expect(topografiaDoCaso(caso({ infection_type: "ISC" }))).toBe("infSc");
    expect(topografiaDoCaso(caso({ infection_type: "PAV" }))).toBe("infTr");
    expect(topografiaDoCaso(caso({ infection_type: "Outro", classif: { topografia: "Pele e partes moles" } }))).toBe("infPele");
    expect(topografiaDoCaso(caso({ infection_type: "Outro", infection_site: "Gastrointestinal" }))).toBe("infTgi");
    expect(topografiaDoCaso(caso({ infection_type: "Outro" }))).toBe("infOutros");
  });

  it("preenche a unidade com censo, desfechos, dispositivos, antibióticos e IRAS do mês", () => {
    const a = pac({ id: "a", icu_admission_date: "2026-10-28" }); // vem de outubro, segue internado
    const b = pac({ id: "b", icu_admission_date: "2026-11-05", discharge_date: "2026-11-15", status: "deceased", discharge_type: "Óbito",
      clinical_data: { dispInvasivos: { vmInsercao: "2026-11-05", vmRetirada: "2026-11-15" } } });
    const c = pac({ id: "c", icu_admission_date: "2026-11-10", discharge_date: "2026-11-20", status: "discharged", discharge_type: "Alta" });
    const outra = pac({ id: "x", sector: "UTI 2", icu_admission_date: "2026-11-02" });
    const f: FonteDenominador = {
      patients: [a, b, c, outra], devices: [], labResults: [],
      prescriptions: [{ id: "rx1", patient_id: "b", drug_name: "Meropenem", start_date: "2026-11-06" },
        { id: "rx2", patient_id: "a", drug_name: "Vancomicina", start_date: "2026-10-30" }],
      casos: [
        caso({ patient_id: "b", infection_type: "PAV", detection_date: "2026-11-09" }),
        caso({ patient_id: "b", infection_type: "IPCS-CVC", detection_date: "2026-11-12" }),
        caso({ patient_id: "a", infection_type: "ITU-SVD", status: "investigating", detection_date: "2026-11-11" }),
        caso({ patient_id: "c", infection_type: "Outro", classif: { categoria: "Infecção comunitária" }, detection_date: "2026-11-11" }),
        caso({ patient_id: "a", infection_type: "PAV", detection_date: "2026-10-30" }), // outro mês
        caso({ patient_id: "x", infection_type: "PAV", detection_date: "2026-11-09" }), // outra unidade
      ],
      mes: 10, ano: 2026, today: new Date(2026, 11, 2),
    };
    const v = valoresDaUnidade(f, ["UTI 1"]);
    expect(v.saidas).toBe(2);           // 1 óbito + 1 alta
    expect(v.obitosTotal).toBe(1);
    expect(v.pacienteExposto).toBe(3);  // a (1º dia) + b + c
    expect(v.pacienteDia).toBe(30 + 10 + 10);
    expect(v.ih).toBe(2);
    expect(v.pacientesComIh).toBe(1);
    expect(v.obitosComIh).toBe(1);
    expect(v.ihVm).toBe(1);
    expect(v.ihCvc).toBe(1);
    expect(v.infTr).toBe(1);
    expect(v.infCs).toBe(1);
    expect(v.infImportadas).toBe(1);
    expect(v.antibioticos).toBe(1);     // só o iniciado em novembro
    expect(v.vmDia).toBeGreaterThan(0);
    expect(v.tempoMedio).toBe(25);      // 50 paciente-dia ÷ 2 saídas
    expect(v.pendentes).toBe(1);
    expect(valoresDaUnidade(f, []).tempoMedio).toBeNull();
  });

  it("total soma as unidades e recalcula o tempo médio", () => {
    const base = Object.fromEntries(LINHAS.flatMap((l) => (l.tipo === "valor" ? [[l.chave, 0]] : [])));
    const u1 = { ...base, saidas: 4, pacienteDia: 40, ih: 2, tempoMedio: 10 } as never;
    const u2 = { ...base, saidas: 1, pacienteDia: 30, ih: 1, tempoMedio: 30 } as never;
    const t = totalDasUnidades([u1, u2]);
    expect(t.saidas).toBe(5);
    expect(t.ih).toBe(3);
    expect(t.tempoMedio).toBe(14); // 70 ÷ 5, não 10 + 30
  });

  it("folha impressa tem as linhas do formulário, sem nomes e com escape", () => {
    const base = Object.fromEntries(LINHAS.flatMap((l) => (l.tipo === "valor" ? [[l.chave, 0]] : []))) as never;
    const html = htmlDaFolha({ unidade: "CTI <Adulto>", mesAno: "Novembro/2026", colunas: ["UTI 1", "UTI 2", "UTI 3", "UPO"],
      valores: [base, base, base, base], total: base, geradoEm: "02/12/2026" });
    expect(html).toContain("DENOMINADOR GLOBAL");
    expect(html).toContain("CTI &lt;Adulto&gt;");
    expect(html).toContain("PROCEDIMENTO DIA");
    expect(html).toContain("TEMPO MÉDIO PERM. =");
    expect(html).toContain("size: A4 portrait");
    expect((html.match(/<tr/g) ?? []).length).toBe(LINHAS.length + 1);
  });
});

describe("denominador global — avisos e logos", () => {
  it("paciente sem Data Int. CTI conta a partir da Data de Admissão e é sinalizado", () => {
    const semData = pac({ id: "u1", sector: "UPO", admission_date: "2026-11-05", icu_admission_date: null,
      clinical_data: { dispInvasivos: { svuInsercao: "2026-11-05", cvcInsercao: "2026-11-05", vmInsercao: "2026-11-05" } } });
    const v = valoresDaUnidade({ patients: [semData], devices: [], prescriptions: [], labResults: [], casos: [], mes: 10, ano: 2026,
      today: new Date(2026, 11, 2) }, ["UPO"]);
    expect(v.pacienteDia).toBe(26); // 05 a 30/11
    expect(v.svdDia).toBe(26);
    expect(v.cvcDia).toBe(26);
    expect(v.vmDia).toBe(26);
    expect(v.pacienteExposto).toBe(1);
    expect(v.semEntrada).toBe(1);
  });

  it("folha leva as logos em data URL e ignora endereço externo", () => {
    const base = Object.fromEntries(LINHAS.flatMap((l) => (l.tipo === "valor" ? [[l.chave, 0]] : []))) as never;
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const html = htmlDaFolha({ unidade: "CTI", mesAno: "Novembro/2026", colunas: ["UTI 1"], valores: [base], total: base, geradoEm: "x",
      logos: { hospital: png, scih: ["https://exemplo.com/logo.png", png] } });
    expect(html).toContain('alt="Logo do hospital"');
    expect(html).not.toContain("exemplo.com");
    expect((html.match(/<img /g) ?? []).length).toBe(2);
  });
});
