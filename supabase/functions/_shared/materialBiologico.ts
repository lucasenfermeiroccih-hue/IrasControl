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

/**
 * Nomes dos microrganismos.
 *
 * O mesmo microrganismo chega escrito de várias formas: em maiúsculas
 * ("STAPHYLOCOCCUS CAPITIS"), com erro de digitação ("STAPHLOCOCCUS",
 * "URELYTICUS"), com o gênero trocado ("Staphylococcus agalactiae" é
 * Streptococcus) ou como sigla do Mapeamento de Precaução ("ERC" e
 * "ERC / KPC (...)" são a mesma coisa). Aqui cada um vira um nome único só para
 * mostrar e filtrar: o que foi digitado no banco não muda.
 */

/** Siglas de resistência que viram o nome completo usado no cadastro do exame. */
const RESISTENCIA: Record<string, string> = {
  ERC: "ERC / KPC (Enterobactéria resistente a carbapenêmicos)",
  "ERC / KPC": "ERC / KPC (Enterobactéria resistente a carbapenêmicos)",
  ESBL: "ESBL (Beta-lactamase de espectro estendido)",
  MRSA: "MRSA (Staphylococcus aureus resistente à meticilina)",
  VRE: "VRE (Enterococcus resistente à vancomicina)",
};

/** Siglas que ficam como estão (mais específicas que as de cima). */
const SIGLAS = new Set(["CRAB", "CRPA", "KPC", "KPC-KP", "ESBL-KP", "ESBL-EC"]);

/** Erros de digitação no gênero (em minúsculas, sem acento). */
const GENERO: Record<string, string> = {
  cndida: "candida",
  crypto: "cryptococcus",
  crytococcus: "cryptococcus",
  corynebacterim: "corynebacterium",
  satphylococcus: "staphylococcus",
  staohylococcus: "staphylococcus",
  staphlococcus: "staphylococcus",
  staphylo: "staphylococcus",
  staphylocccus: "staphylococcus",
  sthaphylococcus: "staphylococcus",
  stphylococcus: "staphylococcus",
  mummaliicoccus: "mammaliicoccus",
  trichosporum: "trichosporon",
  pseudiglutamicibacter: "pseudoglutamicibacter",
};

/**
 * Correções de gênero e espécie, pela chave "gênero espécie" (minúsculas, sem
 * acento, gênero já corrigido). Gênero trocado: agalactiae, pneumoniae,
 * anginosus, mitis, oralis, australis e dysgalactiae são Streptococcus;
 * epidermidis é Staphylococcus.
 */
const ESPECIE: Record<string, string> = {
  "staphylococcus agalactiae": "Streptococcus agalactiae",
  "staphylococcus pneumoniae": "Streptococcus pneumoniae",
  "staphylococcus psumoniae": "Streptococcus pneumoniae",
  "staphylococcus anginosus": "Streptococcus anginosus",
  "staphylococcus mitis": "Streptococcus mitis",
  "staphylococcus oralis": "Streptococcus oralis",
  "staphylococcus australis": "Streptococcus australis",
  "staphylococcus dyagalactiae": "Streptococcus dysgalactiae",
  "staphylococcus dysgalactiae": "Streptococcus dysgalactiae",
  "streptococcus epidermidis": "Staphylococcus epidermidis",
  "streptococcus salivarios": "Streptococcus salivarius",
  "staphylococcus urealyticus": "Staphylococcus ureilyticus",
  "staphylococcus urelyticus": "Staphylococcus ureilyticus",
  "staphylococcus ureilytivus": "Staphylococcus ureilyticus",
  "staphylococcus homimis": "Staphylococcus hominis",
  "staphylococcus legdunensis": "Staphylococcus lugdunensis",
  "staphylococcus lugduensis": "Staphylococcus lugdunensis",
  "staphylococcus lugdunesis": "Staphylococcus lugdunensis",
  "staphylococcus cugdunensis": "Staphylococcus lugdunensis",
  "staphylococcus sapropryticus": "Staphylococcus saprophyticus",
  "staphylococcus coprae": "Staphylococcus caprae",
  "aerococcus veridans": "Aerococcus viridans",
  "candida ciferii": "Candida ciferrii",
  "candida guillermondii": "Candida guilliermondii",
  "candida haemuloni": "Candida haemulonii",
  "corynebacterium atriatum": "Corynebacterium striatum",
  "corynebacterium aurimocosum": "Corynebacterium aurimucosum",
  "corynebacterium ssp": "Corynebacterium spp.",
  "corynebacterium spp": "Corynebacterium spp.",
  "trichosporon spp": "Trichosporon spp.",
  "trichosporon ssp": "Trichosporon spp.",
  "klebsiella aerogens": "Klebsiella aerogenes",
  "klebsiella azaenal": "Klebsiella ozaenae",
  "klebsiella pnm": "Klebsiella pneumoniae",
  "enterococcus gallinarium": "Enterococcus gallinarum",
  "enterobacter cloacea": "Enterobacter cloacae",
  "pseudomonas putidas": "Pseudomonas putida",
  "providencia stuart": "Providencia stuartii",
};

/** Só a espécie, sem o gênero. */
const SO_ESPECIE: Record<string, string> = {
  haemolyticus: "Staphylococcus haemolyticus",
  luteus: "Micrococcus luteus",
};

/** Palavras que, depois do nome, só dizem a subespécie (o resto é tirado). */
const RESTO_IGNORADO = new Set(["ssp", "subsp"]);

function chave(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ç/g, "c");
}

function maiusculaInicial(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Um nome (já separado dos outros) → lista de nomes padronizados. */
function padronizarUm(bruto: string): string[] {
  let texto = bruto.trim().replace(/^outros\s*:\s*/i, "").replace(/\s+/g, " ").trim();
  if (!texto) return [];

  // Sigla de resistência, curta ("ERC") ou com a explicação ("ERC / KPC (...)")
  const sigla = texto.replace(/\s*\(.*\)\s*$/, "").trim().toUpperCase();
  if (RESISTENCIA[sigla]) return [RESISTENCIA[sigla]];
  if (SIGLAS.has(sigla)) return [sigla];

  // Dois nomes num grupo do laboratório: "Staphylococcus MITIS / Staphylococcus ORALIS"
  if (texto.includes(" / ") && !texto.includes("(")) {
    const lados = texto.split(" / ").map(l => padronizarUm(l)[0]).filter(Boolean);
    const generos = new Set(lados.map(l => l.split(" ")[0]));
    if (lados.length > 1 && generos.size === 1) {
      return [`${lados[0]}/${lados.slice(1).map(l => l.split(" ").slice(1).join(" ")).join("/")}`];
    }
    return [lados.join(" / ")];
  }

  // Resistência escrita depois do nome: "ENTEROBACTER CLOACAE ESBL",
  // "Providencia stuart RESIST CARBAPENEMICOS"
  const extras: string[] = [];
  const resist = texto.search(/\s+resist\w*\s+(a\s+)?carbapen/i);
  if (resist > 0) {
    extras.push(RESISTENCIA.ERC);
    texto = texto.slice(0, resist);
  }
  const palavras = texto.split(" ");
  while (palavras.length > 1) {
    const ultima = palavras[palavras.length - 1].toUpperCase();
    if (RESISTENCIA[ultima]) extras.unshift(RESISTENCIA[ultima]);
    else if (SIGLAS.has(ultima)) extras.unshift(ultima);
    else break;
    palavras.pop();
  }

  const minusculas = palavras.map(p => chave(p));
  minusculas[0] = GENERO[minusculas[0]] ?? minusculas[0];
  // "Streptococcus dysgalactiae ssp dysgalactiae": fica só gênero e espécie.
  // "Enterobacter cloacae complexo" fica como está.
  const corte = minusculas.findIndex((p, i) => i >= 2 && RESTO_IGNORADO.has(p));
  if (corte !== -1) minusculas.splice(corte);

  let nome: string;
  if (minusculas.length === 1 && SO_ESPECIE[minusculas[0]]) {
    nome = SO_ESPECIE[minusculas[0]];
  } else if (ESPECIE[minusculas.join(" ")]) {
    nome = ESPECIE[minusculas.join(" ")];
  } else if (minusculas.length >= 2 && ESPECIE[`${minusculas[0]} ${minusculas[1]}`]) {
    // Mantém o que vem depois da espécie ("complexo")
    nome = [ESPECIE[`${minusculas[0]} ${minusculas[1]}`], ...minusculas.slice(2)].join(" ");
  } else {
    // Gênero com inicial maiúscula e o resto minúsculo; usa o texto original
    // para não perder acentos.
    const original = palavras.map(p => p.toLowerCase());
    original[0] = minusculas[0];
    nome = maiusculaInicial(original.slice(0, minusculas.length).join(" ")
      .replace(/\b(ssp|spp)\.?$/, "spp."));
  }
  return [nome, ...extras];
}

/** Nome padronizado de um microrganismo (o primeiro, se o texto tiver mais de um). */
export function nomeMicrorganismo(raw: string | null | undefined): string {
  return organismosDoExame(raw)[0];
}

/** Mesmo que nomeMicrorganismo, para UM nome já separado (nome usado no PR #50). */
export function nomePadraoOrganismo(raw: string): string {
  return padronizarUm(raw)[0] ?? raw.replace(/\s+/g, " ").trim();
}

/**
 * Lista de microrganismos de um exame, com os nomes padronizados. O Mapeamento
 * de Precaução grava vários num registro só ("ESBL | ERC"); aqui cada um vira
 * um item, sem repetir. Nunca devolve lista vazia.
 */
export function organismosDoExame(raw: string | null | undefined): string[] {
  // Separadores usados para gravar mais de um microrganismo no mesmo exame:
  // "|", " + ", ", " e " E " (maiúsculo, entre espaços). " / " fica como está,
  // porque faz parte de nomes como "ERC / KPC (...)".
  const partes = (raw ?? "")
    .split(/\||\s\+\s|,\s|\sE\s/)
    .flatMap(p => padronizarUm(p));
  const unicos = [...new Set(partes)];
  return unicos.length ? unicos : [ORGANISMO_DESCONHECIDO];
}
