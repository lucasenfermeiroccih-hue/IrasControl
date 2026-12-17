import { describe, it, expect } from "vitest";
import { categorizarMaterial, materiaisDoExame, ordenarMateriais, organismosDoExame, nomePadraoOrganismo, nomePadraoSetor, MATERIAL_NAO_INFORMADO } from "./materialBiologico";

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
const VRE = "VRE (Enterococcus resistente à vancomicina)";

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
    expect(nomePadraoOrganismo("Outros: PROTEUS MIRABILIS ERC")).toBe("Proteus mirabilis ERC");
  });
  it("corrige gênero trocado só quando a espécie não existe no gênero escrito", () => {
    expect(nomePadraoOrganismo("Staphylococcus AGALACTIAE")).toBe("Streptococcus agalactiae");
    expect(nomePadraoOrganismo("Staphylococcus PSUMONIAE")).toBe("Streptococcus pneumoniae");
    expect(nomePadraoOrganismo("Streptococcus EPIDERMIDIS")).toBe("Staphylococcus epidermidis");
    expect(nomePadraoOrganismo("Staphylococcus DYAGALACTIAE SSP DYSGALACTIAE")).toBe("Streptococcus dysgalactiae subsp. dysgalactiae");
    expect(nomePadraoOrganismo("Corynebacterium ATRIATUM")).toBe("Corynebacterium striatum");
    expect(nomePadraoOrganismo("Staphylococcus ALBICANIS")).toBe("Staphylococcus albicanis");
    expect(nomePadraoOrganismo("Staphylococcus haemolyticus")).toBe("Staphylococcus haemolyticus");
  });
});

describe("organismosDoExame", () => {
  it("separa microrganismos gravados juntos", () => {
    expect(organismosDoExame("ESBL | ERC")).toEqual([ESBL, ERC]);
  });
  it("tira repetidos e espaços", () => {
    expect(organismosDoExame(" KPC |KPC|  VRE ")).toEqual(["KPC", VRE]);
  });
  it("mantém um microrganismo só", () => {
    expect(organismosDoExame("Klebsiella pneumoniae")).toEqual(["Klebsiella pneumoniae"]);
  });
  it("tira o prefixo 'Outros:'", () => {
    expect(organismosDoExame("ESBL | Outros: Candida auris")).toEqual([ESBL, "Candida auris"]);
  });
  it("sigla curta e nome completo do fenótipo contam como um só", () => {
    expect(organismosDoExame("ERC | ERC / KPC (Enterobactéria resistente a carbapenêmicos)")).toEqual([ERC]);
    expect(organismosDoExame("MRSA")).toEqual(["MRSA (Staphylococcus aureus resistente à meticilina)"]);
  });
  it("separa nomes unidos por +, vírgula ou E", () => {
    expect(organismosDoExame("Acinetobacter baumannii + Klebsiella pneumoniae")).toEqual(["Acinetobacter baumannii", "Klebsiella pneumoniae"]);
    expect(organismosDoExame("CANDIDA CIFERRII, ENTEROBACTER CLOACEA COMPLEXO")).toEqual(["Candida ciferrii", "Enterobacter cloacae complexo"]);
    expect(organismosDoExame("Klebsiella AEROGENS E Proteus HAUSERI")).toEqual(["Klebsiella aerogenes", "Proteus hauseri"]);
    expect(organismosDoExame("ESBL (Beta-lactamase de espectro estendido) + ERC / KPC (Enterobactéria resistente a carbapenêmicos)"))
      .toEqual([ESBL, ERC]);
  });
  it("não separa nomes com e minúsculo nem com barra", () => {
    expect(organismosDoExame("Staphylococcus hominis + Staphylococcus MITIS / Staphylococcus ORALIS"))
      .toEqual(["Staphylococcus hominis", "Streptococcus mitis / Streptococcus oralis"]);
  });
  it("separa espécie e fenótipo gravados juntos", () => {
    expect(organismosDoExame("ESBL-KP")).toEqual(["Klebsiella pneumoniae", ESBL]);
    expect(organismosDoExame("ESBL-EC")).toEqual(["Escherichia coli", ESBL]);
    expect(organismosDoExame("ERC | KPC-KP")).toEqual([ERC, "Klebsiella pneumoniae"]);
    expect(organismosDoExame("KLEBSIELLA PNM ESBL")).toEqual(["Klebsiella pneumoniae", ESBL]);
    expect(organismosDoExame("Outros: PROTEUS MIRABILIS ERC")).toEqual(["Proteus mirabilis", ERC]);
    expect(organismosDoExame("VRE | PROVIDENCIA | Outros: Providencia stuart RESIST CARBAPENEMICOS"))
      .toEqual(["VRE (Enterococcus resistente à vancomicina)", "Providencia", "Providencia stuartii", ERC]);
    expect(organismosDoExame("ERC / KPC")).toEqual([ERC]);
  });
  it("vazio vira Desconhecido", () => {
    expect(organismosDoExame(null)).toEqual(["Desconhecido"]);
    expect(organismosDoExame(" | ")).toEqual(["Desconhecido"]);
  });
});

describe("nomePadraoSetor", () => {
  it("junta o mesmo setor escrito de formas diferentes", () => {
    expect(nomePadraoSetor("Enfermaria Pediátrica")).toBe("Pediatria (Enfermaria)");
    expect(nomePadraoSetor("Pediatria(Enfermaria)")).toBe("Pediatria (Enfermaria)");
    expect(nomePadraoSetor("Pediatria Emergência")).toBe("Pediatria (Emergência)");
    expect(nomePadraoSetor("UTI 1 Adulto")).toBe("UTI 1");
    expect(nomePadraoSetor("Trauma ClínicoDentro")).toBe("Trauma Clínico Dentro");
  });
  it("mantém setores diferentes separados", () => {
    expect(nomePadraoSetor("Trauma Clínico Fora")).toBe("Trauma Clínico Fora");
    expect(nomePadraoSetor("Trauma Clínico")).toBe("Trauma Clínico");
    expect(nomePadraoSetor("Pediatria")).toBe("Pediatria");
    expect(nomePadraoSetor("UTI Neonatal")).toBe("UTI Neonatal");
  });
  it("vazio vira Não informado", () => {
    expect(nomePadraoSetor(null)).toBe("Não informado");
    expect(nomePadraoSetor("  ")).toBe("Não informado");
  });
});
