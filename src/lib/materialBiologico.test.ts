import { describe, it, expect } from "vitest";
import { categorizarMaterial, materiaisDoExame, nomeMicrorganismo, nomePadraoOrganismo, ordenarMateriais, organismosDoExame, MATERIAL_NAO_INFORMADO } from "./materialBiologico";

describe("categorizarMaterial", () => {
  const casos: [string, string][] = [
    ["Swab, retal", "Swab retal"],
    ["Swab Retal", "Swab retal"],
    ["Swab retal", "Swab retal"],
    ["Swab, nasal", "Swab nasal"],
    ["Swab Nasal", "Swab nasal"],
    ["Swab, vaginal", "Swab vaginal"],
    ["Swab de Lesão", "Swab de lesão"],
    ["Swab", "Swab (outros)"],
    ["Hemocultura", "Sangue (hemocultura)"],
    ["Hemocultura/Sangue total", "Sangue (hemocultura)"],
    ["Hemocultura/Sangue fetal", "Sangue (hemocultura)"],
    ["Sangue", "Sangue (hemocultura)"],
    ["Sangue Arterial", "Sangue (hemocultura)"],
    ["Urina Jato médio", "Urina (urocultura)"],
    ["Urina Não-especificada", "Urina (urocultura)"],
    ["Urocultura", "Urina (urocultura)"],
    ["LCR", "Líquor (LCR)"],
    ["Fluido / Líquido cefalorraquidiano (líquor)", "Líquor (LCR)"],
    ["Secreção Traqueal", "Secreção traqueal"],
    ["Cultura de secreção traqueal", "Secreção traqueal"],
    ["Aspirado / traqueal", "Secreção traqueal"],
    ["Aspirado / transtraqueal", "Secreção traqueal"],
    ["Lavado Broncoalveolar", "Lavado broncoalveolar / brônquico"],
    ["Lavado brônquico", "Lavado broncoalveolar / brônquico"],
    ["Escarro", "Escarro / secreção pulmonar"],
    ["Secreção pulmonar", "Escarro / secreção pulmonar"],
    ["Fluido/Líquido respiratório", "Escarro / secreção pulmonar"],
    ["Tecido/Biópsia Pulmonar", "Tecido / biópsia / fragmento"],
    ["Tecido/Biópsia Osso", "Tecido / biópsia / fragmento"],
    ["Tecido/Biópsia tecidos moles / Biópsia / Tecidos moles", "Tecido / biópsia / fragmento"],
    ["Outros: FRAGMENTO OSSEO", "Tecido / biópsia / fragmento"],
    ["Outros: FRAG OSSEO", "Tecido / biópsia / fragmento"],
    ["Abcesso", "Abscesso"],
    ["Abscesso/ Pele/Partes Moles", "Abscesso"],
    ["Abscesso/ Ferida/ferimento", "Abscesso"],
    ["Outros: ABCESSO BOLSA ESCROTAL", "Abscesso"],
    ["Ponta de Cateter", "Ponta de cateter"],
    ["Ponta de Cateter/ Não especificado", "Ponta de cateter"],
    ["Cultura de ferida operatória", "Ferida / ferida operatória"],
    ["Outros: SEC FERIDA ", "Ferida / ferida operatória"],
    ["Outros: SECREÇÃO DE FERIDA OPERATORIA", "Ferida / ferida operatória"],
    ["Outros: PARTES MOLES", "Pele e partes moles"],
    ["Outros: PARTES MKOLES", "Pele e partes moles"],
    ["Outros: SECREÇÃO PARTES MOLES", "Pele e partes moles"],
    ["Líquidos", "Líquidos (pleural, abdominal, articular)"],
    ["Fluido/Líquido Abdômen", "Líquidos (pleural, abdominal, articular)"],
    ["Fluido/Líquido pleural (toracocentese)", "Líquidos (pleural, abdominal, articular)"],
    ["Fluido / Líquido articulação", "Líquidos (pleural, abdominal, articular)"],
    ["Lavado peritoneal", "Líquidos (pleural, abdominal, articular)"],
    ["Secreção, não especificada", "Secreção (outras)"],
    ["Secreção ouvido", "Secreção (outras)"],
    ["Outros: SECREÇÃO PURULENTA", "Secreção (outras)"],
    ["Aspirado/ Não especificado", "Outros"],
    ["Lavado, não especificado", "Outros"],
    ["Outro", "Outros"],
    ["Outros", "Outros"],
    ["Não especificada", MATERIAL_NAO_INFORMADO],
    ["", MATERIAL_NAO_INFORMADO],
  ];
  it.each(casos)("%s → %s", (entrada, esperado) => {
    expect(categorizarMaterial(entrada)).toBe(esperado);
  });
});

describe("materiaisDoExame", () => {
  it("separa materiais gravados juntos", () => {
    expect(materiaisDoExame("Swab Retal | Hemocultura")).toEqual(["Swab retal", "Sangue (hemocultura)"]);
    expect(materiaisDoExame("Swab Retal | LCR")).toEqual(["Swab retal", "Líquor (LCR)"]);
    expect(materiaisDoExame("Swab Retal | Líquidos")).toEqual(["Swab retal", "Líquidos (pleural, abdominal, articular)"]);
  });
  it("não repete a mesma categoria", () => {
    expect(materiaisDoExame("Hemocultura | Sangue")).toEqual(["Sangue (hemocultura)"]);
  });
  it("nunca devolve lista vazia", () => {
    expect(materiaisDoExame(null)).toEqual([MATERIAL_NAO_INFORMADO]);
    expect(materiaisDoExame(" | ")).toEqual([MATERIAL_NAO_INFORMADO]);
  });
});

describe("ordenarMateriais", () => {
  it("segue a ordem das categorias", () => {
    expect(ordenarMateriais(["Sangue (hemocultura)", "Swab retal", "Outros"])).toEqual(["Swab retal", "Sangue (hemocultura)", "Outros"]);
  });
});

describe("cópia para as edge functions", () => {
  it("é igual ao arquivo do app", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const raiz = path.resolve(__dirname, "../..");
    const app = fs.readFileSync(path.join(raiz, "src/lib/materialBiologico.ts"), "utf8");
    const edge = fs.readFileSync(path.join(raiz, "supabase/functions/_shared/materialBiologico.ts"), "utf8");
    expect(edge.split("\n").slice(3).join("\n")).toBe(app);
  });
});

const ERC = "ERC / KPC (Enterobactéria resistente a carbapenêmicos)";
const ESBL = "ESBL (Beta-lactamase de espectro estendido)";
const MRSA = "MRSA (Staphylococcus aureus resistente à meticilina)";
const VRE = "VRE (Enterococcus resistente à vancomicina)";

describe("organismosDoExame", () => {
  it("separa microrganismos gravados juntos", () => {
    expect(organismosDoExame("ESBL | ERC")).toEqual([ESBL, ERC]);
    expect(organismosDoExame("CRAB | KPC-KP")).toEqual(["CRAB", "KPC-KP"]);
  });
  it("tira repetidos e espaços", () => {
    expect(organismosDoExame(" KPC |KPC|  VRE ")).toEqual(["KPC", VRE]);
    expect(organismosDoExame("ERC | ERC / KPC (Enterobactéria resistente a carbapenêmicos)")).toEqual([ERC]);
  });
  it("mantém um microrganismo só", () => {
    expect(organismosDoExame("Klebsiella pneumoniae")).toEqual(["Klebsiella pneumoniae"]);
  });
  it("tira o 'Outros:' do Mapeamento de Precaução", () => {
    expect(organismosDoExame("ESBL | Outros: Candida auris")).toEqual([ESBL, "Candida auris"]);
    expect(organismosDoExame("ERC | Outros: PROTEUS MIRABILIS | ESBL")).toEqual([ERC, "Proteus mirabilis", ESBL]);
  });
  it("separa nomes unidos por +, vírgula ou E", () => {
    expect(organismosDoExame("Acinetobacter baumannii + Klebsiella pneumoniae")).toEqual(["Acinetobacter baumannii", "Klebsiella pneumoniae"]);
    expect(organismosDoExame("CANDIDA CIFERRII, ENTEROBACTER CLOACEA COMPLEXO")).toEqual(["Candida ciferrii", "Enterobacter cloacae complexo"]);
    expect(organismosDoExame("Klebsiella AEROGENS E Proteus HAUSERI")).toEqual(["Klebsiella aerogenes", "Proteus hauseri"]);
    expect(organismosDoExame(`${ESBL} + ${ERC}`)).toEqual([ESBL, ERC]);
  });
  it("junta o grupo do laboratório separado por barra", () => {
    expect(organismosDoExame("Staphylococcus hominis + Staphylococcus MITIS / Staphylococcus ORALIS"))
      .toEqual(["Staphylococcus hominis", "Streptococcus mitis/oralis"]);
    expect(organismosDoExame("STREPTOCOCCUS AUSTRALIS/MITIS")).toEqual(["Streptococcus australis/mitis"]);
  });
  it("vazio vira Desconhecido", () => {
    expect(organismosDoExame(null)).toEqual(["Desconhecido"]);
    expect(organismosDoExame(" | ")).toEqual(["Desconhecido"]);
  });
});

describe("nomeMicrorganismo", () => {
  const casos: [string, string][] = [
    // maiúsculas e minúsculas
    ["STAPHYLOCOCCUS CAPITIS", "Staphylococcus capitis"],
    ["staphylococcus capitis", "Staphylococcus capitis"],
    ["Staphylococcus  LUGDUNENSIS", "Staphylococcus lugdunensis"],
    // gênero trocado
    ["Staphylococcus AGALACTIAE", "Streptococcus agalactiae"],
    ["Staphylococcus PNEUMONIAE", "Streptococcus pneumoniae"],
    ["Staphylococcus PSUMONIAE", "Streptococcus pneumoniae"],
    ["Staphylococcus ANGINOSUS", "Streptococcus anginosus"],
    ["Staphylococcus AUSTRALIS", "Streptococcus australis"],
    ["Staphylococcus DYAGALACTIAE SSP DYSGALACTIAE", "Streptococcus dysgalactiae"],
    ["Streptococcus EPIDERMIDIS", "Staphylococcus epidermidis"],
    // erro de digitação no gênero
    ["SATPHYLOCOCCUS CAPITIS", "Staphylococcus capitis"],
    ["STAPHLOCOCCUS CAPITIS", "Staphylococcus capitis"],
    ["STAPHYLO CAPITIS", "Staphylococcus capitis"],
    ["Sthaphylococcus hominis", "Staphylococcus hominis"],
    ["Cndida guilliermondii", "Candida guilliermondii"],
    ["CRYPTO LAURENTII", "Cryptococcus laurentii"],
    ["crytococcus laurentii", "Cryptococcus laurentii"],
    ["MUMMALIICOCCUS SCIURI", "Mammaliicoccus sciuri"],
    ["TRICHOSPORUM ASAHII", "Trichosporon asahii"],
    // erro de digitação na espécie
    ["STAPHYLOCOCCUS URELYTICUS", "Staphylococcus ureilyticus"],
    ["Staphylococcus UREILYTIVUS", "Staphylococcus ureilyticus"],
    ["Staphylococcus ÇUGDUNENSIS", "Staphylococcus lugdunensis"],
    ["STAPHYLOCOCCUS HOMIMIS", "Staphylococcus hominis"],
    ["Staphylococcus SAPROPRYTICUS", "Staphylococcus saprophyticus"],
    ["aerococcus veridans", "Aerococcus viridans"],
    ["Corynebacterium ATRIATUM", "Corynebacterium striatum"],
    ["Corynebacterium SSP", "Corynebacterium spp."],
    ["KLEBSIELLA AZAENAL", "Klebsiella ozaenae"],
    ["HAEMOLYTICUS", "Staphylococcus haemolyticus"],
    ["LUTEUS", "Micrococcus luteus"],
    // Corynebacterium urealyticum é outra bactéria: não vira ureilyticus
    ["Corynebacterium UREALYTICUM", "Corynebacterium urealyticum"],
    // siglas de resistência
    ["ERC", ERC],
    ["MRSA", MRSA],
    ["ESBL-KP", "ESBL-KP"],
  ];
  it.each(casos)("%s → %s", (entrada, esperado) => {
    expect(nomeMicrorganismo(entrada)).toBe(esperado);
  });
  it("separa a resistência escrita depois do nome", () => {
    expect(organismosDoExame("Outros: ENTEROBACTER CLOACAE ESBL")).toEqual(["Enterobacter cloacae", ESBL]);
    expect(organismosDoExame("KLEBSIELLA PNM ESBL")).toEqual(["Klebsiella pneumoniae", ESBL]);
    expect(organismosDoExame("Outros: Providencia stuart RESIST CARBAPENEMICOS")).toEqual(["Providencia stuartii", ERC]);
  });
});

describe("nomePadraoOrganismo", () => {
  it("junta grafias do mesmo microrganismo", () => {
    for (const n of ["Staphylococcus CAPITIS", "STAPHYLOCOCCUS CAPITIS", "staphylococcus capitis", "STAPHLOCOCCUS CAPITIS", "STAPHYLO CAPITIS"]) {
      expect(nomePadraoOrganismo(n)).toBe("Staphylococcus capitis");
    }
    expect(nomePadraoOrganismo("Staphylococcus URELYTICUS")).toBe("Staphylococcus ureilyticus");
    expect(nomePadraoOrganismo("Corynebacterium SSP")).toBe("Corynebacterium spp.");
  });
  it("mantém siglas em maiúsculas", () => {
    expect(nomePadraoOrganismo("KPC-KP")).toBe("KPC-KP");
    expect(nomePadraoOrganismo("CRAB")).toBe("CRAB");
  });
  it("corrige o gênero trocado (pedido da CCIH)", () => {
    expect(nomePadraoOrganismo("Staphylococcus AGALACTIAE")).toBe("Streptococcus agalactiae");
  });
});
