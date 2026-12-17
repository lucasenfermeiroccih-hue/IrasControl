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
 * Lista de microrganismos de um exame. O Mapeamento de Precaução grava vários
 * num registro só ("ESBL | ERC"); aqui cada um vira um item, sem repetir.
 * Nunca devolve lista vazia.
 */
export function organismosDoExame(raw: string | null | undefined): string[] {
  // Separadores usados para gravar mais de um microrganismo no mesmo exame:
  // "|", " + ", ", " e " E " (maiúsculo, entre espaços). " / " fica como está,
  // porque faz parte de nomes como "ERC / KPC (...)".
  const partes = (raw ?? "")
    .split(/\||\s\+\s|,\s|\sE\s/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const unicos = [...new Set(partes)];
  return unicos.length ? unicos : [ORGANISMO_DESCONHECIDO];
}
