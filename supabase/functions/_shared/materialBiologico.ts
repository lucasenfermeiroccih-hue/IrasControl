// CÓPIA de src/lib/materialBiologico.ts para as edge functions (Deno).
// Altere as duas juntas: o teste src/lib/materialBiologico.test.ts confere que são iguais.

/**
 * Normalização do material biológico dos exames/culturas.
 *
 * O mesmo material chega ao banco escrito de várias formas ("Swab, retal",
 * "Swab Retal", "Swab retal"...) e o Mapeamento de Precaução grava vários
 * materiais num só registro, separados por " | " ("Swab Retal | Hemocultura").
 * Sem tratamento, o painel de Exames/Culturas mostrava cada combinação como uma
 * categoria própria. Aqui cada texto vira uma lista de categorias únicas.
 */

export const MATERIAL_NAO_INFORMADO = "Não informado";

/** Categorias usadas no painel, na ordem em que aparecem nas regras abaixo. */
export const MATERIAL_CATEGORIAS = [
  "Swab retal",
  "Swab nasal",
  "Swab vaginal",
  "Swab de lesão",
  "Swab (outros)",
  "Sangue (hemocultura)",
  "Urina (urocultura)",
  "Líquor (LCR)",
  "Tecido / biópsia / fragmento",
  "Secreção traqueal",
  "Lavado broncoalveolar / brônquico",
  "Escarro / secreção pulmonar",
  "Abscesso",
  "Ponta de cateter",
  "Ferida / ferida operatória",
  "Pele e partes moles",
  "Líquidos (pleural, abdominal, articular)",
  "Secreção (outras)",
  "Outros",
  MATERIAL_NAO_INFORMADO,
] as const;

export type MaterialCategoria = (typeof MATERIAL_CATEGORIAS)[number];

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** Converte UM material (já separado) na sua categoria. */
export function categorizarMaterial(raw: string | null | undefined): MaterialCategoria {
  const t = semAcento(raw ?? "");
  if (!t) return MATERIAL_NAO_INFORMADO;

  if (/swab|zaragat/.test(t)) {
    if (/retal|anal/.test(t)) return "Swab retal";
    if (/nasal|nariz|narina/.test(t)) return "Swab nasal";
    if (/vagin/.test(t)) return "Swab vaginal";
    if (/lesao|ferida/.test(t)) return "Swab de lesão";
    return "Swab (outros)";
  }
  if (/hemocult|sangue/.test(t)) return "Sangue (hemocultura)";
  if (/urin|urocult/.test(t)) return "Urina (urocultura)";
  if (/\blcr\b|liquor|cefalorraq/.test(t)) return "Líquor (LCR)";
  if (/tecido|biopsia|fragment|\bfrag\b|osse[oa]|\bosso\b/.test(t)) return "Tecido / biópsia / fragmento";
  if (/traque/.test(t)) return "Secreção traqueal";
  if (/broncoalv|lavado bron[cq]/.test(t)) return "Lavado broncoalveolar / brônquico";
  if (/escarro|pulmonar|respirat/.test(t)) return "Escarro / secreção pulmonar";
  if (/abscesso|abcesso/.test(t)) return "Abscesso";
  if (/cateter/.test(t)) return "Ponta de cateter";
  if (/ferida/.test(t)) return "Ferida / ferida operatória";
  if (/partes\s*m/.test(t)) return "Pele e partes moles";
  if (/liquid|fluido|periton|ascit|pleural|articula/.test(t)) return "Líquidos (pleural, abdominal, articular)";
  if (/secrec/.test(t)) return "Secreção (outras)";
  if (/aspirado|lavado/.test(t)) return "Outros";
  if (/nao[\s-]*especific|nao informad/.test(t)) return MATERIAL_NAO_INFORMADO;
  return "Outros";
}

/**
 * Lista de categorias de um exame. Separa os materiais gravados juntos
 * ("Swab Retal | Hemocultura" → ["Swab retal", "Sangue (hemocultura)"]),
 * sem repetir categoria. Nunca devolve lista vazia.
 */
export function materiaisDoExame(raw: string | null | undefined): MaterialCategoria[] {
  const partes = (raw ?? "").split("|").map(p => p.trim()).filter(Boolean);
  const cats = [...new Set(partes.map(categorizarMaterial))];
  return cats.length ? cats : [MATERIAL_NAO_INFORMADO];
}

/** Ordena categorias na ordem clínica definida em MATERIAL_CATEGORIAS. */
export function ordenarMateriais(lista: string[]): string[] {
  const idx = (s: string) => {
    const i = (MATERIAL_CATEGORIAS as readonly string[]).indexOf(s);
    return i === -1 ? MATERIAL_CATEGORIAS.length : i;
  };
  return [...lista].sort((a, b) => idx(a) - idx(b) || a.localeCompare(b, "pt-BR"));
}

export const ORGANISMO_DESCONHECIDO = "Desconhecido";

/** Siglas de fenótipo gravadas curtas → nome usado no cadastro (src/data/microorganisms.ts). */
const FENOTIPO_NOME_COMPLETO: Record<string, string> = {
  ERC: "ERC / KPC (Enterobactéria resistente a carbapenêmicos)",
  "ERC / KPC": "ERC / KPC (Enterobactéria resistente a carbapenêmicos)",
  ESBL: "ESBL (Beta-lactamase de espectro estendido)",
  MRSA: "MRSA (Staphylococcus aureus resistente à meticilina)",
  VRE: "VRE (Enterococcus resistente à vancomicina)",
};

/** Siglas que ficam em maiúsculas dentro de um nome. */
const SIGLAS = new Set(["ERC", "ESBL", "KPC", "MRSA", "VRE", "CRAB", "CRPA", "CRE", "MDR", "MBL", "EC", "KP", "BK", "HIV", "HPV"]);

/**
 * Erros de digitação conhecidos (chave já em caixa padrão, em minúsculas) → nome certo.
 */
const GRAFIA_CORRETA: Record<string, string> = {
  "aerococcus veridans": "Aerococcus viridans",
  "candida ciferii": "Candida ciferrii",
  "candida guillermondii": "Candida guilliermondii",
  "cndida guilliermondii": "Candida guilliermondii",
  "corynebacterim coyleae": "Corynebacterium coyleae",
  "corynebacterium aurimocosum": "Corynebacterium aurimucosum",
  "crypto laurentii": "Cryptococcus laurentii",
  "crytococcus laurentii": "Cryptococcus laurentii",
  "enterobacter cloacea complexo": "Enterobacter cloacae complexo",
  "enterococcus gallinarium": "Enterococcus gallinarum",
  "klebsiella aerogens": "Klebsiella aerogenes",
  "klebsiella azaenal": "Klebsiella ozaenae",
  "mummaliicoccus sciuri": "Mammaliicoccus sciuri",
  "pseudiglutamicibacter cumminsii": "Pseudoglutamicibacter cumminsii",
  "pseudomonas putidas": "Pseudomonas putida",
  "satphylococcus capitis": "Staphylococcus capitis",
  "staphlococcus capitis": "Staphylococcus capitis",
  "staphylo capitis": "Staphylococcus capitis",
  "staphylocccus capitis": "Staphylococcus capitis",
  "staohylococcus arlettae": "Staphylococcus arlettae",
  "staphylococcus coprae": "Staphylococcus caprae",
  "staphylococcus çugdunensis": "Staphylococcus lugdunensis",
  "staphylococcus legdunensis": "Staphylococcus lugdunensis",
  "staphylococcus lugduensis": "Staphylococcus lugdunensis",
  "staphylococcus lugdunesis": "Staphylococcus lugdunensis",
  "staphylococcus homimis": "Staphylococcus hominis",
  "sthaphylococcus hominis": "Staphylococcus hominis",
  "staphylococcus sapropryticus": "Staphylococcus saprophyticus",
  "staphylococcus urealyticus": "Staphylococcus ureilyticus",
  "staphylococcus ureilytivus": "Staphylococcus ureilyticus",
  "staphylococcus urelyticus": "Staphylococcus ureilyticus",
  "stphylococcus ureilyticus": "Staphylococcus ureilyticus",
  "streptococcus salivarios": "Streptococcus salivarius",
  "trichosporum asahii": "Trichosporon asahii",
  "corynebacterium atriatum": "Corynebacterium striatum",
  "providencia stuart": "Providencia stuartii",
  "klebsiella pnm": "Klebsiella pneumoniae",
};

/**
 * Gênero trocado na digitação → nome certo. Só entram espécies que não existem
 * no gênero escrito (não há "Staphylococcus agalactiae"; é Streptococcus).
 * Casos duvidosos ficam fora desta lista até a CCIH decidir.
 */
const GENERO_CORRETO: Record<string, string> = {
  "staphylococcus agalactiae": "Streptococcus agalactiae",
  "staphylococcus pneumoniae": "Streptococcus pneumoniae",
  "staphylococcus psumoniae": "Streptococcus pneumoniae",
  "staphylococcus mitis": "Streptococcus mitis",
  "staphylococcus oralis": "Streptococcus oralis",
  "staphylococcus anginosus": "Streptococcus anginosus",
  "staphylococcus australis": "Streptococcus australis",
  "staphylococcus dyagalactiae subsp. dysgalactiae": "Streptococcus dysgalactiae subsp. dysgalactiae",
  "streptococcus epidermidis": "Staphylococcus epidermidis",
};

/**
 * Siglas que juntam espécie e fenótipo num nome só. No painel viram dois
 * itens: a espécie e o fenótipo (ESBL-KP → Klebsiella pneumoniae + ESBL).
 */
const SIGLA_ESPECIE_FENOTIPO: Record<string, [string, string]> = {
  "ESBL-KP": ["Klebsiella pneumoniae", "ESBL"],
  "ESBL-EC": ["Escherichia coli", "ESBL"],
  "KPC-KP": ["Klebsiella pneumoniae", "ERC"],
};

/** Fenótipo escrito no fim do nome da espécie ("Proteus mirabilis ERC"). */
const FENOTIPO_NO_FIM = /^(.+?)\s+(esbl|erc|kpc|resist(?:ente)?\s+(?:a\s+|aos\s+)?carbapen[eê]micos)$/i;

function caixaDeEspecie(trecho: string): string {
  const palavras = trecho.split(" ");
  return palavras
    .map((w, i) => {
      if (w.split("-").every(p => SIGLAS.has(p.toUpperCase())) && w === w.toUpperCase()) return w;
      const baixo = w.toLowerCase();
      if (/^s[sp]p\.?$/.test(baixo)) return i === palavras.length - 1 ? "spp." : "subsp.";
      return i === 0 ? baixo.charAt(0).toUpperCase() + baixo.slice(1) : baixo;
    })
    .join(" ");
}

/**
 * Nome padrão de UM microrganismo: tira o prefixo "Outros:", troca a sigla
 * curta de fenótipo pelo nome do cadastro ("ERC" → "ERC / KPC (...)"), põe na
 * caixa de espécie ("STAPHYLOCOCCUS CAPITIS" → "Staphylococcus capitis") e
 * corrige erros de digitação conhecidos.
 */
export function nomePadraoOrganismo(raw: string): string {
  let t = raw.replace(/\s+/g, " ").trim();
  t = t.replace(/^outros\s*:\s*/i, "").trim() || t;
  const sigla = t.toUpperCase();
  if (FENOTIPO_NOME_COMPLETO[sigla]) return FENOTIPO_NOME_COMPLETO[sigla];
  if (t.includes("(")) return t;
  return t
    .split(/\s\/\s/)
    .map(caixaDeEspecie)
    .map(n => {
      const k = n.toLowerCase();
      const grafia = GRAFIA_CORRETA[k] ?? n;
      return GENERO_CORRETO[grafia.toLowerCase()] ?? grafia;
    })
    .join(" / ");
}

/**
 * Um nome gravado pode trazer espécie e fenótipo juntos ("ESBL-KP",
 * "Klebsiella pnm ESBL", "Proteus mirabilis ERC"). Aqui eles viram itens
 * separados, cada um com o nome padrão.
 */
export function organismosDoNome(raw: string): string[] {
  let t = raw.replace(/\s+/g, " ").trim();
  t = t.replace(/^outros\s*:\s*/i, "").trim() || t;
  const par = SIGLA_ESPECIE_FENOTIPO[t.toUpperCase()];
  if (par) return par.map(nomePadraoOrganismo);
  if (!t.includes("(") && !FENOTIPO_NOME_COMPLETO[t.toUpperCase()]) {
    const m = t.match(FENOTIPO_NO_FIM);
    if (m) {
      const fen = /^(esbl)$/i.test(m[2]) ? "ESBL" : "ERC";
      return [nomePadraoOrganismo(m[1]), nomePadraoOrganismo(fen)];
    }
  }
  return [nomePadraoOrganismo(t)];
}

/**
 * Lista de microrganismos de um exame. O Mapeamento de Precaução grava vários
 * num registro só ("ESBL | ERC"); aqui cada um vira um item com nome padrão,
 * sem repetir. Nunca devolve lista vazia.
 */
export function organismosDoExame(raw: string | null | undefined): string[] {
  // Separadores usados para gravar mais de um microrganismo no mesmo exame:
  // "|", " + ", ", " e " E " (maiúsculo, entre espaços). " / " fica como está,
  // porque faz parte de nomes como "ERC / KPC (...)".
  const partes = (raw ?? "")
    .split(/\||\s\+\s|,\s|\sE\s/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .flatMap(organismosDoNome);
  const unicos = [...new Set(partes)];
  return unicos.length ? unicos : [ORGANISMO_DESCONHECIDO];
}

export const SETOR_NAO_INFORMADO = "Não informado";

/**
 * O mesmo setor aparece gravado com nomes diferentes ("Enfermaria Pediátrica"
 * e "Pediatria (Enfermaria)", "UTI 1 Adulto" e "UTI 1"). A chave compara sem
 * acento, espaço, parênteses ou caixa.
 */
const SETOR_PADRAO: Record<string, string> = {
  pediatriaenfermaria: "Pediatria (Enfermaria)",
  enfermariapediatrica: "Pediatria (Enfermaria)",
  pediatriaemergencia: "Pediatria (Emergência)",
  emergenciapediatrica: "Pediatria (Emergência)",
  uti1adulto: "UTI 1",
  uti2adulto: "UTI 2",
  uti3adulto: "UTI 3",
  traumaclinicodentro: "Trauma Clínico Dentro",
  traumaclinicofora: "Trauma Clínico Fora",
};

/** Nome padrão de um setor, para filtros e contagens. Vazio → "Não informado". */
export function nomePadraoSetor(raw: string | null | undefined): string {
  const t = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!t) return SETOR_NAO_INFORMADO;
  const chave = semAcento(t).replace(/[\s()]/g, "");
  return SETOR_PADRAO[chave] ?? t;
}
