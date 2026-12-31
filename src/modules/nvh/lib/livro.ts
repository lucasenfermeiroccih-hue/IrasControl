/** Livro de agravos e de trauma: as mesmas colunas das planilhas do núcleo. */
import opcoes from "../data/sivs-opcoes.json";
import type { Aba, Celula } from "@/modules/situational-diagnosis/lib/xlsx";
import { br, deBr } from "./semana";
import { dataSerie, horaSerie, type AbaLida, type Valor } from "./planilha";
import { normalizar } from "./sinan";

export type Livro = "agravos" | "trauma";
export interface LinhaLivro {
  id: string; hospital_id: string; livro: Livro; data: string | null; epi_year: number; epi_week: number; paciente: string; prontuario: string | null; nascimento: string | null;
  idade: string | null; sexo: string | null; bairro: string | null; municipio: string | null; telefone: string | null; agravo: string; setor: string | null; sintomas: string | null;
  internacao: string | null; evolucao: string | null; destino: string | null; saida: string | null; observacao: string | null; dados: Record<string, string>;
  notification_id: string | null; excluido: boolean; excluido_motivo: string | null; lote: string | null;
}
type Fixo = "data" | "paciente" | "prontuario" | "nascimento" | "idade" | "sexo" | "bairro" | "municipio" | "telefone" | "agravo" | "setor" | "sintomas" | "internacao" | "evolucao" | "destino" | "saida" | "observacao";
export interface Coluna { k: string; titulo: string; tipo?: "data" | "hora" | "num"; dado?: boolean; acha: RegExp; curto?: string; opcoes?: string[] }
const f = (k: Fixo, titulo: string, acha: RegExp, x: Partial<Coluna> = {}): Coluna => ({ k, titulo, acha, ...x });
const d = (k: string, titulo: string, acha: RegExp, x: Partial<Coluna> = {}): Coluna => ({ k, titulo, acha, dado: true, ...x });
const SNI = ["SIM", "NÃO", "IGN"];

export const SETORES = ["CVE", "Médico", "Sala Lilás", "Assistente Social", "Hemoterapia", "Farmácia", "IST", "Psicologia", "Enfermagem"];
export const EVOLUCOES = ["Alta", "Óbito", "Transferência", "Internado", "Evasão"];
/** "semana" entra na planilha logo depois do paciente e é tratada à parte. */
export const COLUNAS_LIVRO: Record<Livro, Coluna[]> = {
  agravos: [
    f("data", "Dt de Notificação", /^dt de notif|^data da notif/, { tipo: "data", curto: "Data da notificação" }), f("paciente", "Paciente", /^paciente$/),
    f("agravo", "Agravo", /^agravo/), f("prontuario", "Bam ou Pront.", /^bam/, { curto: "BAM ou prontuário" }), f("internacao", "Dt da internação", /^dt da intern/, { tipo: "data", curto: "Data da internação" }),
    f("setor", "Setores", /^setor/, { curto: "Setor", opcoes: SETORES }), f("evolucao", "Evolução(Alta/ Obito/ transf;)", /^evolucao/, { curto: "Evolução", opcoes: EVOLUCOES }),
    f("destino", "Para onde foi transferido e/ou encaminhado na alta", /^para onde/, { curto: "Transferido ou encaminhado para" }), f("saida", "Dt saída", /^dt saida/, { tipo: "data", curto: "Data da saída" }),
    f("bairro", "Bairro", /^bairro/), f("municipio", "Cidade", /^cidade/), f("telefone", "Telefone", /^telefone/),
    f("sintomas", "Data 1º Sintoma e ou Acontecimento", /^data 1/, { tipo: "data", curto: "1º sintoma ou acontecimento" }), f("sexo", "Sexo", /^sexo/, { opcoes: ["M", "F", "I"] }),
    f("nascimento", "DT de Nasc.", /^dt de nasc/, { tipo: "data", curto: "Nascimento" }), f("idade", "Idade", /^idade/),
    d("exame", "Exame", /^exame/, { opcoes: ["Sim", "Não"] }), d("coleta", "Dt Coleta Laboratorial", /^dt coleta/, { tipo: "data", curto: "Data da coleta" }), d("resultado", "Resultado", /^resultado/), d("trm", "TRM", /^trm/),
    d("tb_hiv", "Tuberculose com HIV+", /^tuberculose com/, { opcoes: ["Positivo", "Negativo", "Não realizado", "Em andamento"] }),
    d("local_lesao", "Local da Lesão", /^local da lesao/), d("animal", "Animal", /^animal$/), d("animal_observavel", "Observação do Animal", /^observacao do animal/, { opcoes: ["Sim", "Não"] }),
    d("peso", "Peso(Kg)", /^peso/, { tipo: "num", curto: "Peso (kg)" }), d("soro", "Soro(Ml)", /^soro/, { tipo: "num", curto: "Soro (mL)" }), f("observacao", "Observação", /^observacao$/),
  ],
  trauma: [
    f("data", "data de atendimento", /^data de atend/, { tipo: "data", curto: "Data do atendimento" }), f("paciente", "Nome do Paciente", /^nome do paciente/), f("idade", "idade", /^idade/, { curto: "Idade" }),
    f("sexo", "sexo", /^sexo/, { curto: "Sexo", opcoes: ["M", "F", "I"] }), f("prontuario", "Nº do BAM/PRONT", /bam/, { curto: "BAM ou prontuário" }), f("agravo", "Tipo de ocorrência", /^tipo de ocorr/),
    d("chegada", "chegada", /^chegada/, { curto: "Chegada", opcoes: ["SAMU", "GSE", "PRÓPRIO", "ECO RIO", "CCR", "IGN"] }), d("equipamento", "EQUIPAMENTO DE SEGURANÇA", /^equipamento/, { curto: "Equipamento de segurança", opcoes: SNI }),
    d("alcool", "ALCOOL OU DROGAS", /^alcool/, { curto: "Álcool ou drogas", opcoes: SNI }), d("hora", "FASE DO DIA", /^fase do dia/, { tipo: "hora", curto: "Hora" }),
    d("internado", "INTERNAÇÃO", /^internacao/, { curto: "Internação", opcoes: [...SNI, "ÓBITO"] }), d("trabalho", "DURANTE O TRABALHO", /^durante o trab/, { curto: "Durante o trabalho", opcoes: SNI }),
    d("local", "LOCAL OCORRENCIA", /^local ocorr/, { curto: "Local da ocorrência" }), f("municipio", "MUNICÍPIO DE RESIDÊNCIA", /^municipio de resid/, { curto: "Município de residência" }), f("observacao", "Observação", /^obs/),
  ],
};
/** Colunas do soro: só fazem sentido no atendimento antirrábico. */
export const SO_RAIVA = ["local_lesao", "animal", "animal_observavel", "peso", "soro"];
export const SO_TB = ["trm", "tb_hiv"];
export const AGRAVO_RAIVA = "ATENDIMENTO ANTI-RÁBICO HUMANO";
export const AGRAVOS = ["ACIDENTE DE TRANSPORTES TERRESTRES", "VIOLÊNCIA INTERPESSOAL / AUTOPROVOCADA", "SÍNDROME RESPIRATÓRIA AGUDA GRAVE", AGRAVO_RAIVA, "SÍFILIS ADQUIRIDA", "TUBERCULOSE", "MENINGITE",
  "ACIDENTE DE TRABALHO C/ EXPOSIÇÃO À MATERIAL BIOLÓGICO", "ACIDENTE DE TRABALHO", "VIOLÊNCIA SEXUAL", "TENTATIVA DE SUICÍDIO", "AIDS", "AIDS GESTANTE", "AIDS (PACIENTES MENORES DE 13 ANOS)", "HEPATITES VIRAIS", "DENGUE/ CHIKUNGUNYA/ ZIKA",
  "ACIDENTES POR ANIMAIS PEÇONHENTOS", "LEPTOSPIROSE", "PAINEL GASTROINTESTINAL", "IMPETIGO", "HERPES ZOSTER", "MONKEYPOX", "ESCABIOSE", "CONJUNTIVITE", "INTOXICAÇÃO EXÓGENA", "HTLV-1", "VARICELA", "ESPOROTRICOSE", "CRIPTOCOCOSE",
  "SÍNDROME MÃO, PÉ E BOCA", "ASPERGILOSE", "COQUELUCHE", "GONORREIA", "SÍNDROME DE GUILLAIN-BARRÉ", "RUBÉOLA", "HISTOPLASMOSE", "PAROTIDITE", "MALÁRIA"];
export const OCORRENCIAS = ["MOTO", "MOTO/AUTO", "MOTO/MOTO", "MOTO/ANTEPARO", "MOTO/CAMINHÃO", "AUTOMÓVEL", "BICICLETA", "ATROPELAMENTO", "QUEDA", "AGRESSÃO FÍSICA", "PAF", "CAPOTAMENTO"];

const POR_NOME = new Map(AGRAVOS.map((a) => [normalizar(a), a]));
/** Junta as grafias do mesmo agravo, para a contagem não se dividir. */
export function agravoPadrao(s: string): string {
  const n = normalizar(s);
  if (/^acidente de tr\w*portes? terr/.test(n)) return AGRAVOS[0];
  if (/^acidente de trabalho.*exposi/.test(n)) return "ACIDENTE DE TRABALHO C/ EXPOSIÇÃO À MATERIAL BIOLÓGICO";
  if (/^aids.*gestante/.test(n)) return "AIDS GESTANTE";
  if (/^aids.*13/.test(n)) return "AIDS (PACIENTES MENORES DE 13 ANOS)";
  if (/^dengue|^chikung|^zika/.test(n)) return "DENGUE/ CHIKUNGUNYA/ ZIKA";
  if (/guill?i?a?i?n/.test(n)) return "SÍNDROME DE GUILLAIN-BARRÉ";
  if (/^mening/.test(n)) return "MENINGITE";
  if (/^htlv/.test(n)) return "HTLV-1";
  if (/anti.?rabico/.test(n)) return AGRAVO_RAIVA;
  if (/^violencia interp/.test(n)) return AGRAVOS[1];
  if (/^sindrome resp\w* aguda grave|^srag/.test(n)) return AGRAVOS[2];
  if (/^acidentes? por animais pec/.test(n)) return "ACIDENTES POR ANIMAIS PEÇONHENTOS";
  if (/^conjun?tivite/.test(n)) return "CONJUNTIVITE";
  if (/^sindrome mao/.test(n)) return "SÍNDROME MÃO, PÉ E BOCA";
  return POR_NOME.get(n) ?? s.replace(/\s+/g, " ").trim().toLocaleUpperCase("pt-BR");
}
export function ocorrenciaPadrao(s: string): string {
  const n = normalizar(s).replace(/\s*\/\s*/g, "/").replace(/\bbike\b/g, "bicicleta");
  if (/^atr\w*la(mento|da|do)$/.test(n)) return "ATROPELAMENTO";
  if (/^(ac\.?|acidente)( de)? (carro|auto\w*)$|^(carr?o|auto|automovel)$/.test(n)) return "AUTOMÓVEL";
  if (/^(ac\.?|acidente)( de)? bici/.test(n)) return "BICICLETA";
  if (/^(ac\.?|acidente)( de)? moto(cicleta)?$|^motocicleta$/.test(n)) return "MOTO";
  if (/^agressao/.test(n)) return "AGRESSÃO FÍSICA";
  return OCORRENCIAS.find((o) => normalizar(o) === n) ?? s.replace(/\s+/g, " ").trim().toLocaleUpperCase("pt-BR");
}
const CIDADES = new Map((opcoes as unknown as { municipios: [string, string][] }).municipios.map(([, r]) => [normalizar(r), r]));
export function cidadePadrao(s: string): string {
  const n = normalizar(s);
  return CIDADES.get(n) ?? (/^s(ao)? j\w* de m\w*r\w*ti$/.test(n) ? "São João de Meriti" : /^bel?ford ?roxo$|^blford roxo$/.test(n) ? "Belford Roxo" : /^qu?eimados$/.test(n) ? "Queimados" : s.replace(/\s+/g, " ").trim());
}
const setorPadrao = (s: string) => { const n = normalizar(s); return /^psic/.test(n) ? "Psicologia" : SETORES.find((x) => normalizar(x) === n) ?? s; };
const evolucaoPadrao = (s: string) => { const n = normalizar(s); return EVOLUCOES.find((x) => normalizar(x) === n) ?? s; };
/** Só o que quer dizer "não sei". "Não", "Assintomático" e "Acompanhante" informam algo e ficam guardados. */
const SEM = /^(s\/?|sem) ?(info|notif|inform)|^n info$|^-+$|^vazio$/;

export interface LinhaImportar {
  n: number; semana: number; data: string | null; paciente: string; agravo: string; dados: Record<string, string>; [k: string]: unknown;
}
export interface Leitura { aba: string; livro: Livro; linhas: LinhaImportar[]; semNome: number; datas: number; semanas: number }

/** Acha a linha de títulos e diz de qual livro é a aba (null = não é planilha do núcleo). */
export function reconhecer(l: Valor[][]): { livro: Livro; inicio: number; cols: (Coluna | "semana" | null)[] } | null {
  for (let i = 0; i < Math.min(5, l.length); i++) {
    const h = (l[i] ?? []).map((x) => normalizar(String(x ?? "")));
    for (const livro of ["agravos", "trauma"] as const) {
      const usadas = new Set<string>();
      const cols = h.map((t) => { if (livro === "agravos" && t === "semana") return "semana" as const; const c = t ? COLUNAS_LIVRO[livro].find((x) => !usadas.has(x.k) && x.acha.test(t)) : undefined; if (c) usadas.add(c.k); return c ?? null; });
      if (["data", "paciente", "agravo"].every((k) => usadas.has(k))) return { livro, inicio: i + 1, cols };
    }
  }
  return null;
}

/**
 * Converte a aba em linhas para gravar. A semana é a que o núcleo escreveu; sem
 * ela, a da data. Data impossível fica guardada como texto, nunca adivinhada.
 */
export function lerAba(aba: string, l: Valor[][], ano: number, semanaDaData: (iso: string) => { ano: number; semana: number }): Leitura | null {
  const r = reconhecer(l);
  if (!r) return null;
  const out: Leitura = { aba, livro: r.livro, linhas: [], semNome: 0, datas: 0, semanas: 0 };
  let ultima: string | null = null;
  for (const linha of l.slice(r.inicio)) {
    const x: LinhaImportar = { n: 1, semana: 0, data: null, paciente: "", agravo: "", dados: {} };
    r.cols.forEach((c, i) => {
      const v = linha[i];
      if (!c || v === null || v === undefined) return;
      if (c === "semana") { x.semana = Number(v) || 0; return; }
      let t: string | null = String(v).replace(/\s+/g, " ").trim();
      if (!t) return;
      if (c.tipo === "data") {
        const iso = typeof v === "number" ? dataSerie(v) : deBr(t);
        const a = iso ? Number(iso.slice(0, 4)) : 0;
        // ano digitado errado (2012, 5269…) não vira data
        const bom = iso && (c.k === "nascimento" ? a >= 1890 && a <= ano : a >= ano - 1 && a <= ano + 1);
        if (!bom) { if (!SEM.test(normalizar(t))) { x.dados[`${c.k}_texto`] = iso ? br(iso) : t; if (c.k === "data") out.datas++; } t = null; } else t = iso;
      } else if (c.tipo === "hora") t = typeof v === "number" ? horaSerie(v) : t;
      else if (c.tipo === "num") t = typeof v === "number" ? String(Math.round(v * 100) / 100) : SEM.test(normalizar(t)) ? null : t;
      else if (c.k === "agravo") t = r.livro === "agravos" ? agravoPadrao(t) : ocorrenciaPadrao(t);
      else if (c.k === "municipio" || c.k === "local") t = /^ign$/i.test(t) ? "IGN" : cidadePadrao(t);
      else if (c.k === "setor") t = setorPadrao(t);
      else if (c.k === "evolucao") t = evolucaoPadrao(t);
      else if (c.k === "chegada") t = /^igm?n?$/i.test(t) ? "IGN" : /^eco/i.test(t) ? "ECO RIO" : c.opcoes!.find((o) => normalizar(o) === normalizar(t!)) ?? t.toUpperCase();
      else if (c.k === "sexo") t = /^[mf]$/i.test(t) ? t.toUpperCase() : "I";
      else if (c.opcoes) { const n = normalizar(t); t = c.opcoes.find((o) => normalizar(o) === n) ?? t; }
      if (t === null) return;
      if (c.dado) x.dados[c.k] = t; else x[c.k] = t;
    });
    if (!x.data && !x.paciente && !x.agravo) continue; // linha vazia, só com fórmulas
    if (x.paciente.length < 2 || x.agravo.length < 2) { out.semNome++; continue; }
    const s = x.data ? semanaDaData(x.data) : ultima ? semanaDaData(ultima) : null;
    if (x.data) ultima = x.data;
    if (!(x.semana >= 1 && x.semana <= 53)) x.semana = s && s.ano === ano ? s.semana : s && s.ano < ano ? 1 : 52;
    else if (x.data && s && s.semana !== x.semana) out.semanas++;
    out.linhas.push(x);
  }
  return out;
}

/** Ano da planilha: o mais frequente na coluna da data. */
export function anoDaPlanilha(abas: Valor[][][]): number | null {
  const m = new Map<number, number>();
  for (const l of abas) {
    const r = reconhecer(l), i = r?.cols.findIndex((c) => c && c !== "semana" && c.k === "data") ?? -1;
    if (r) for (const x of l.slice(r.inicio)) { const v = x[i], a = Number((typeof v === "number" ? dataSerie(v) : typeof v === "string" ? deBr(v) : null)?.slice(0, 4)); if (a) m.set(a, (m.get(a) ?? 0) + 1); }
  }
  return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Ficha do SINAN de cada agravo do livro (sem ficha própria = notificação individual, com o nome). */
const FICHA: Record<string, string> = {
  [AGRAVOS[1]]: "violencia-interpessoal-autoprovocada", "VIOLÊNCIA SEXUAL": "violencia-interpessoal-autoprovocada", "TENTATIVA DE SUICÍDIO": "violencia-interpessoal-autoprovocada", [AGRAVO_RAIVA]: "atendimento-antirrabico",
  TUBERCULOSE: "tuberculose", MENINGITE: "meningite", "ACIDENTE DE TRABALHO C/ EXPOSIÇÃO À MATERIAL BIOLÓGICO": "drt-exposicao-a-material-biologico", "ACIDENTE DE TRABALHO": "drt-acidente-de-trabalho-grave",
  AIDS: "aids-adulto", "AIDS (PACIENTES MENORES DE 13 ANOS)": "aids-crianca", "AIDS GESTANTE": "gestante-hiv", "HEPATITES VIRAIS": "hepatites-virais", "DENGUE/ CHIKUNGUNYA/ ZIKA": "dengue",
  "ACIDENTES POR ANIMAIS PEÇONHENTOS": "acidente-por-animais-peconhentos", LEPTOSPIROSE: "leptospirose", "INTOXICAÇÃO EXÓGENA": "intoxicacao-exogena", COQUELUCHE: "coqueluche", "RUBÉOLA": "rubeola", "MALÁRIA": "malaria", "FEBRE MACULOSA": "febre-maculosa",
};
export const linkFicha = (l: Pick<LinhaLivro, "agravo" | "data">, paciente: string) =>
  `/nvh/sinan/nova?paciente=${paciente}&agravo=${FICHA[l.agravo] ?? `notificacoes&nome=${encodeURIComponent(l.agravo)}`}${l.data ? `&data=${l.data}` : ""}`;

/** O que o livro já sabe do acidente, nos códigos do formulário estadual. */
export function dadosTransito(l: LinhaLivro): Record<string, string> {
  const s = (v?: string) => ({ SIM: "AO01", "NÃO": "AO02", IGN: "AO03" })[v ?? ""] ?? "";
  const t = normalizar(`${l.livro === "trauma" ? l.agravo : l.observacao ?? ""}`);
  const meio = /atropel/.test(t) ? "AO01" : /^moto|de moto/.test(t) ? "AO03" : /^bici|de bici/.test(t) ? "AO04" : /^auto|de auto/.test(t) ? "AO02" : "";
  const out = { "184X2571": meio, "184X2570": meio === "AO01" ? "AO01" : "", "185X2581": /^\d\d:\d\d$/.test(l.dados.hora ?? "") ? l.dados.hora : "", "185X2587": s(l.dados.trabalho), "185X2588": s(l.dados.alcool),
    "185X2573": meio === "AO03" ? ({ SIM: "AO01", "NÃO": "AO02", IGN: "AO04" })[l.dados.equipamento ?? ""] ?? "" : "", "185X2582": l.dados.local && l.dados.local !== "IGN" ? l.dados.local : "",
    "185X2603": ({ Alta: "AO01", Internado: "AO02", "Óbito": "AO05", "Transferência": "AO03", "Evasão": "AO04" })[l.evolucao ?? ""] ?? ({ SIM: "AO02", "NÃO": "AO01", "ÓBITO": "AO05" })[l.dados.internado ?? ""] ?? "" };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}
export const eTransito = (l: Pick<LinhaLivro, "livro" | "agravo">) => l.livro === "agravos" ? l.agravo === AGRAVOS[0] : !/^(QUEDA$|AGRESS|PAF|QUEIMA|TENTATIVA|TRAUMA$)/.test(l.agravo);

/** Junta as abas: a mesma linha em duas abas vira uma, com os campos das duas. */
export function juntar(leituras: Leitura[]): LinhaImportar[] {
  const m = new Map<string, LinhaImportar>();
  for (const l of leituras) {
    const vistas = new Map<string, number>();
    for (const x of l.linhas) {
      const base = [x.data ?? x.dados.data_texto ?? "", x.paciente.toLowerCase(), x.prontuario ?? "", x.agravo.toUpperCase()].join("|");
      const n = (vistas.get(base) ?? 0) + 1; vistas.set(base, n);
      const k = `${base}|${n}`, a = m.get(k);
      if (!a) m.set(k, { ...x, n, dados: { ...x.dados } });
      else { for (const [c, v] of Object.entries(x)) if (c !== "dados" && (a[c] === undefined || a[c] === null)) a[c] = v; a.dados = { ...x.dados, ...a.dados }; }
    }
  }
  return [...m.values()];
}
export const lerAbas = (abas: AbaLida[], ano: number, semana: (iso: string) => { ano: number; semana: number }) => abas.map((a) => lerAba(a.nome, a.ler(), ano, semana)).filter((x): x is Leitura => !!x && x.linhas.length > 0);

/** De volta à planilha, com os mesmos títulos e na mesma ordem; data, hora e número saem como o Excel os entende. */
export function paraPlanilha(livro: Livro, linhas: LinhaLivro[], cols = COLUNAS_LIVRO[livro]): Celula[][] {
  const v = (l: LinhaLivro, c: Coluna): Celula => {
    const t = c.dado ? l.dados[c.k] : (l[c.k as Fixo] as string | null);
    if (c.tipo === "data") return t ? { dia: t.slice(0, 10) } : l.dados[`${c.k}_texto`] ?? "";
    if (c.tipo === "hora" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? "")) return { hora: t! };
    if ((c.tipo === "num" || c.k === "idade") && /^\d{1,6}([.,]\d+)?$/.test(t ?? "")) return Number(t!.replace(",", "."));
    return c.k === "municipio" ? (t ?? "").toLocaleUpperCase("pt-BR") : t ?? "";
  };
  const comSemana = (a: Celula[], s: Celula) => (livro === "agravos" ? [...a.slice(0, 2), s, ...a.slice(2)] : a);
  return [comSemana(cols.map((c) => c.titulo), "Semana"), ...linhas.map((l) => comSemana(cols.map((c) => v(l, c)), l.epi_week))];
}
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** Uma aba por mês, na ordem; o que não tem data vai para a última. */
export function porMes<T>(itens: T[], data: (x: T) => string | null | undefined): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const x of itens) { const k = data(x)?.slice(0, 7) ?? "~"; m.set(k, [...(m.get(k) ?? []), x]); }
  const anos = new Set([...m.keys()].filter((k) => k !== "~").map((k) => k.slice(0, 4)));
  return [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, l]) => [k === "~" ? "sem data" : `${MESES[Number(k.slice(5)) - 1]}${anos.size > 1 ? ` ${k.slice(0, 4)}` : ""}`, l]);
}
/** O arquivo como o núcleo o usa: agravos com as abas "Anual" e "Anti rabico"; trauma com uma aba por mês. */
export function abasDoLivro(livro: Livro, linhas: LinhaLivro[], nome = "Anual"): Aba[] {
  if (livro === "trauma") {
    const cols = COLUNAS_LIVRO.trauma.filter((c) => c.k !== "observacao" || linhas.some((l) => l.observacao));
    return porMes(linhas, (l) => l.data).map(([mes, l]) => ({ nome: mes, linhas: paraPlanilha(livro, l, cols) }));
  }
  const raiva = linhas.filter((l) => l.agravo === AGRAVO_RAIVA || SO_RAIVA.some((k) => l.dados[k]));
  return [{ nome, linhas: paraPlanilha(livro, linhas, COLUNAS_LIVRO.agravos.filter((c) => !SO_RAIVA.includes(c.k))) }, ...(raiva.length ? [{ nome: "Anti rabico", linhas: paraPlanilha(livro, raiva) }] : [])];
}

/** A linha da planilha é deste paciente? Mesmo nome, ou mesmo prontuário com o mesmo primeiro nome; nascimento diferente descarta. */
export function mesmaPessoa(p: { nome: string; prontuario: string | null; nascimento: string | null }, l: Pick<LinhaLivro, "paciente" | "prontuario" | "nascimento">): boolean {
  if (p.nascimento && l.nascimento && p.nascimento !== l.nascimento) return false;
  const a = normalizar(p.nome), b = normalizar(l.paciente);
  return a === b || (!!p.prontuario && p.prontuario.trim() === l.prontuario?.trim() && a.split(" ")[0] === b.split(" ")[0]);
}
