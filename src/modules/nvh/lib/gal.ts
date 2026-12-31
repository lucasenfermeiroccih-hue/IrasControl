import type { Amostra, Paciente } from "../types";
import { br, deBr, diasEntre, hoje, idadeEm } from "./semana";
import type { Aba, Celula } from "@/modules/situational-diagnosis/lib/xlsx";
import { porMes } from "./livro";
import { dataSerie, type AbaLida } from "./planilha";
import { normalizar } from "./sinan";

export const EXAMES = ["PAINEL VIRAL", "MENINGITE", "DENGUE", "CHIKUNGUNYA", "ZIKA", "LEPTOSPIROSE", "PAINEL GASTROINTESTINAL", "COVID-19", "INFLUENZA", "TUBERCULOSE", "SARAMPO", "COQUELUCHE", "HEPATITES", "FEBRE AMARELA", "HISTOPLASMOSE", "CRIPTOCOCOSE", "PARACOCCIDIOIDOMICOSE", "ASPERGILOSE", "VARICELA", "MONKEYPOX", "RUBÉOLA", "MALÁRIA", "FEBRE MACULOSA"];
export const REJEICOES = ["Amostra insuficiente", "Hemolisada", "Identificação divergente", "Sem requisição do GAL", "Temperatura inadequada", "Recipiente inadequado", "Fora do prazo", "Outro"];
export const DIAS_SEM_RESULTADO = 15;

export type Situacao = "cancelada" | "rejeitada" | "resultado" | "enviada" | "coletada" | "registrada";
export const SITUACAO: Record<Situacao, string> = { cancelada: "Cancelada", rejeitada: "Rejeitada", resultado: "Com resultado", enviada: "Aguardando resultado", coletada: "Aguardando envio", registrada: "Aguardando coleta" };
type Andamento = Pick<Amostra, "resultado" | "rejeitada_motivo" | "envio" | "coleta"> & { cancelada?: boolean };
export const situacao = (a: Andamento): Situacao => a.cancelada ? "cancelada" : a.resultado ? "resultado" : a.rejeitada_motivo ? "rejeitada" : a.envio ? "enviada" : a.coleta ? "coletada" : "registrada";
export const atrasada = (a: Andamento, hoje: string) => situacao(a) === "enviada" && !!a.envio && diasEntre(a.envio, hoje) > DIAS_SEM_RESULTADO;

const INTERNACAO = { internado: "Internado", ambulatorio: "Ambulatório", nao: "Não" } as const;
const DESFECHO = { alta: "Alta", obito: "Óbito", transferencia: "Transferência" } as const;
export const idadeTexto = (p?: Pick<Paciente, "idade" | "idade_unidade">) =>
  p?.idade == null ? "" : `${p.idade}${{ "1": " H", "2": " D", "3": " M" }[p.idade_unidade ?? "4"] ?? ""}`;

/** "3 meses", "46 anos": idade de hoje, por extenso. */
export const idadeDoPaciente = (p: Paciente) => {
  const i = p.nascimento ? idadeEm(p.nascimento, hoje()) : null;
  return i ? `${i.valor} ${{ "2": i.valor === 1 ? "dia" : "dias", "3": i.valor === 1 ? "mês" : "meses", "4": i.valor === 1 ? "ano" : "anos" }[i.unidade]}` : idadeTexto(p) && `${idadeTexto(p)}${p.idade_unidade === "4" || !p.idade_unidade ? " anos" : ""}`;
};

/** Mesmas colunas da planilha do núcleo, com as datas da amostra ao final. */
export const COLUNAS = ["Data da notificação", "Nº do GAL", "Nome do paciente", "Idade", "Município", "Endemias", "Internação", "Resultado", "Alta", "Obs", "Coleta", "Envio", "Liberação", "Situação"];
export const linhaPlanilha = (a: Amostra, p: Paciente | undefined, idade: string): string[] => [
  br(a.data_notificacao), a.gal ?? "", p?.nome ?? "", idade, a.municipio ?? p?.municipio ?? "", a.exame,
  a.internacao_data ? br(a.internacao_data) : a.internacao ? INTERNACAO[a.internacao] : "", a.resultado ?? "", br(a.alta),
  [a.desfecho ? DESFECHO[a.desfecho] : "", a.observacoes ?? ""].filter(Boolean).join(" · "), br(a.coleta), br(a.envio), br(a.liberacao), SITUACAO[situacao(a)]];

const TITULOS_LACEN = ["DATA DA NOTIFICAÇÃO", "N° DO GAL", "NOME DO PACIENTE", "IDADE", "MUNICÍPIO", "ENDEMIAS", "INTERNAÇÃO", "RESULTADO", "ALTA", "OBS"];
/** "1 Mês", "28 dias" ou só o número em anos, como na planilha do LACEN. */
const idadeLacen = (s: string): Celula => { const m = /^(\d+)(?: ([HDM]))?$/.exec(s); return !m ? s : !m[2] ? Number(m[1]) : `${m[1]} ${{ H: "horas", D: m[1] === "1" ? "dia" : "dias", M: m[1] === "1" ? "Mês" : "Meses" }[m[2] as "H"]}`; };
/** A planilha do LACEN como o núcleo a usa: as mesmas dez colunas, uma aba por mês. */
export function abasLacen(lista: { a: Amostra; p?: Paciente; idade: string }[]): Aba[] {
  const dia = (d: string | null): Celula => (d ? { dia: d.slice(0, 10) } : "");
  return porMes(lista, ({ a }) => a.data_notificacao).map(([nome, l]) => ({ nome, linhas: [TITULOS_LACEN, ...l.map(({ a, p, idade }): Celula[] => {
    const t = linhaPlanilha(a, p, idade), obs = a.observacoes ?? "", fim = a.desfecho ? DESFECHO[a.desfecho] : "";
    return [dia(a.data_notificacao), t[1], t[2], idadeLacen(idade), t[4].toLocaleUpperCase("pt-BR"), t[5], a.internacao_data ? dia(a.internacao_data) : t[6], t[7], dia(a.alta),
      fim && !normalizar(obs).includes(normalizar(fim).slice(0, 6)) ? t[9] : obs];
  })] }));
}

/** CSV para Excel em português; neutraliza célula que começaria como fórmula. */
export function criarCsv(linhas: string[][]): string {
  const cel = (s: string) => { const t = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return `\ufeff${linhas.map((l) => l.map(cel).join(";")).join("\r\n")}`;
}

export interface LinhaColada {
  linha: number; erro?: string; avisos: string[]; nome: string; idade: number | null; idade_unidade: string | null;
  amostra: Pick<Amostra, "data_notificacao" | "gal" | "exame" | "municipio" | "internacao" | "internacao_data" | "resultado" | "alta" | "desfecho" | "observacoes">;
}
/** Lê o que foi copiado da planilha (10 colunas, separadas por tabulação). */
export function lerColado(texto: string): LinhaColada[] {
  const out: LinhaColada[] = [];
  texto.split(/\r?\n/).forEach((bruta, i) => {
    const c = bruta.split("\t").map((s) => s.trim());
    if (!c.some(Boolean) || normalizar(c[2] ?? "").startsWith("nome")) return;
    const avisos: string[] = [], soltos: string[] = []; // o que não coube no campo vai para a observação, para não se perder
    const data = (s: string | undefined, rot: string) => { if (!s) return null; const d = deBr(s); if (!d) { avisos.push(`${rot} não entendida: "${s}"`); soltos.push(`${rot}: ${s}`); } return d; };
    const mi = /^(\d{1,3})\s*([a-zA-Z]*)/.exec(c[3] ?? "");
    const un = (mi?.[2] ?? "").toUpperCase();
    const inter = normalizar(c[6] ?? "");
    const interData = inter && !/^(amb|nao|sim|ist|n$)/.test(inter) ? data(c[6], "Internação") : null;
    const saida = normalizar(c[8] ?? ""), fimNaAlta = /obito|transf/.test(saida);
    const obs = [c[9], fimNaAlta && !/^(obito|transferencia)$/.test(saida) && c[8]].filter(Boolean).join(" · "), no = normalizar(`${obs} ${fimNaAlta ? saida : ""}`);
    const desfecho = /obito/.test(no) ? "obito" : /transf/.test(no) ? "transferencia" : /alta/.test(no) ? "alta" : null;
    const l: LinhaColada = {
      linha: i + 1, avisos, nome: (c[2] ?? "").replace(/\s+/g, " "), idade: mi ? Number(mi[1]) : null,
      idade_unidade: !mi ? null : un.startsWith("M") ? "3" : un.startsWith("D") ? "2" : un.startsWith("H") ? "1" : "4",
      amostra: {
        data_notificacao: data(c[0], "Data"), gal: c[1] || null, exame: (c[5] ?? "").toUpperCase(), municipio: c[4] || null,
        internacao: /^(amb|ist)/.test(inter) ? "ambulatorio" : inter.startsWith("nao") ? "nao" : interData || inter === "sim" ? "internado" : null, internacao_data: interData,
        resultado: c[7] || null, alta: fimNaAlta ? null : data(c[8], "Alta"), desfecho, observacoes: null,
      },
    };
    l.amostra.observacoes = [obs && normalizar(obs) !== desfecho ? obs : "", ...soltos].filter(Boolean).join(" · ") || null;
    if (l.nome.length < 3) l.erro = "Sem nome do paciente"; else if (!l.amostra.exame) l.erro = "Sem o exame (coluna Endemias)";
    out.push(l);
  });
  return out;
}

const TITULOS = [/notificacao/, /gal$/, /^nome/, /^idade/, /^municipio/, /^endemia/, /^internacao/, /^resultado/, /^alta/, /^obs/];
/** Abas mensais da planilha do LACEN no mesmo formato de "colar"; as abas de resumo ficam de fora. */
export function colarDoXlsx(abas: AbaLida[]): string {
  const out: string[] = [];
  for (const a of abas) {
    const l = a.ler();
    const i = l.slice(0, 5).findIndex((r) => { const h = r.map((x) => normalizar(String(x ?? ""))); return h.some((t) => TITULOS[2].test(t)) && h.some((t) => TITULOS[5].test(t)); });
    if (i < 0) continue;
    const h = l[i].map((x) => normalizar(String(x ?? "")));
    const cols = TITULOS.map((t) => h.findIndex((x) => t.test(x)));
    for (const r of l.slice(i + 1)) {
      const c = cols.map((k, j) => { const v = k < 0 ? null : r[k] ?? null; return typeof v === "number" && ([0, 6, 8].includes(j) || (j === 9 && v > 40000 && v < 60000)) ? br(dataSerie(v)) : String(v ?? "").replace(/\s+/g, " ").trim(); });
      // linha sem data: a aba diz o mês, e isso não pode se perder
      if (!c[0] && c[2] && a.nome !== "sem data") c[9] = [c[9], `Sem data (aba ${a.nome.trim()})`].filter(Boolean).join(" · ");
      if (c[2] || c[1]) out.push(c.join("\t"));
    }
  }
  return out.join("\n");
}
