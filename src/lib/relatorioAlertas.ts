/**
 * Relatório mensal da Central de alertas por setor (dados para o PDF).
 *
 * Base: o histórico de vistos/resolvidos do mês (tabela alertas_tratativas) e,
 * quando o mês é o atual, os alertas pendentes no momento da emissão. O
 * relatório não traz nomes de pacientes: só setor, tipo, gravidade, responsável
 * e conduta. Funções puras, sem acesso ao banco.
 */
import { TIPOS_ALERTA, type AlertaClinico, type Gravidade, type TipoAlerta, type Tratativa } from "@/lib/alertasClinicos";

export const ROTULO_GRAVIDADE: Record<Gravidade, string> = { alta: "Crítico", media: "Atenção", info: "Informativo" };

/** Setor a partir do "local" do alerta ("UTI 2 · Leito 4" → "UTI 2"). */
export function setorDoLocal(local?: string | null): string {
  const s = (local || "").split("·")[0].trim();
  return s && !/^leito\b/i.test(s) ? s : "Sem setor";
}

/** "aaaa-mm" → primeiro dia do mês e primeiro dia do mês seguinte (datas locais). */
export function limitesDoMes(mes: string): { inicio: Date; fim: Date } {
  const [a, m] = mes.split("-").map(Number);
  return { inicio: new Date(a, m - 1, 1), fim: new Date(a, m, 1) };
}

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
};

const diaLocalIso = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface LinhaSetor {
  setor: string;
  resolvidos: number;
  alta: number;
  media: number;
  info: number;
  vistos: number;
  /** Pendentes no momento da emissão (null fora do mês atual) */
  pendentes: number | null;
  pendentesCriticos: number | null;
  /** Resolvidos / (resolvidos + pendentes), em % (null sem pendentes conhecidos) */
  taxa: number | null;
}

export interface DadosRelatorio {
  mes: string;
  comPendentes: boolean;
  totais: {
    resolvidos: number;
    porGravidade: Record<Gravidade, number>;
    vistos: number;
    pessoas: number;
    setores: number;
    pendentes: Record<Gravidade, number> & { total: number } | null;
    taxa: number | null;
  };
  porSetor: LinhaSetor[];
  porTipo: { tipo: TipoAlerta; rotulo: string; resolvidos: number; vistos: number; pendentes: number | null }[];
  equipe: { nome: string; resolvidos: number; criticos: number; vistos: number }[];
  condutas: { texto: string; qtd: number }[];
  /** Resolvidos por dia do mês (1..último dia) */
  porDia: { dia: number; resolvidos: number }[];
  criticos: { data: string; setor: string; titulo: string; tipo: string; responsavel: string; conduta: string }[];
}

const taxa = (resolvidos: number, pendentes: number | null) =>
  pendentes === null || resolvidos + pendentes === 0 ? null : Math.round((resolvidos / (resolvidos + pendentes)) * 100);

/**
 * Agrega o mês. `tratativas` pode trazer outros meses (são filtradas);
 * `pendentes` só entra quando informado (mês atual).
 */
export function montarRelatorio(mes: string, tratativas: Tratativa[], pendentes: AlertaClinico[] | null): DadosRelatorio {
  const { inicio, fim } = limitesDoMes(mes);
  const doMes = tratativas.filter((t) => {
    const d = new Date(t.created_at);
    return d >= inicio && d < fim;
  });
  const resolvidos = doMes.filter((t) => t.status === "resolvido");
  const vistos = doMes.filter((t) => t.status === "visto");

  const setores = new Map<string, LinhaSetor>();
  const linha = (setor: string) => {
    let l = setores.get(setor);
    if (!l) {
      l = { setor, resolvidos: 0, alta: 0, media: 0, info: 0, vistos: 0, pendentes: pendentes ? 0 : null, pendentesCriticos: pendentes ? 0 : null, taxa: null };
      setores.set(setor, l);
    }
    return l;
  };
  for (const t of resolvidos) {
    const l = linha(setorDoLocal(t.local));
    l.resolvidos++;
    l[t.gravidade]++;
  }
  for (const t of vistos) linha(setorDoLocal(t.local)).vistos++;
  for (const a of pendentes ?? []) {
    const l = linha(setorDoLocal(a.local));
    l.pendentes = (l.pendentes ?? 0) + 1;
    if (a.gravidade === "alta") l.pendentesCriticos = (l.pendentesCriticos ?? 0) + 1;
  }
  const porSetor = [...setores.values()]
    .map((l) => ({ ...l, taxa: taxa(l.resolvidos, l.pendentes) }))
    .sort((a, b) => (b.resolvidos + (b.pendentes ?? 0)) - (a.resolvidos + (a.pendentes ?? 0)) || a.setor.localeCompare(b.setor, "pt-BR"));

  const tipos = Object.keys(TIPOS_ALERTA) as TipoAlerta[];
  const porTipo = tipos.map((tipo) => ({
    tipo,
    rotulo: TIPOS_ALERTA[tipo].rotulo,
    resolvidos: resolvidos.filter((t) => t.tipo === tipo).length,
    vistos: vistos.filter((t) => t.tipo === tipo).length,
    pendentes: pendentes ? pendentes.filter((a) => a.tipo === tipo).length : null,
  })).filter((x) => x.resolvidos + x.vistos + (x.pendentes ?? 0) > 0)
    .sort((a, b) => b.resolvidos - a.resolvidos || (b.pendentes ?? 0) - (a.pendentes ?? 0));

  const pessoas = new Map<string, { nome: string; resolvidos: number; criticos: number; vistos: number }>();
  for (const t of doMes) {
    const nome = t.user_nome || "Sem nome";
    const p = pessoas.get(nome) ?? { nome, resolvidos: 0, criticos: 0, vistos: 0 };
    if (t.status === "resolvido") { p.resolvidos++; if (t.gravidade === "alta") p.criticos++; } else p.vistos++;
    pessoas.set(nome, p);
  }
  const equipe = [...pessoas.values()].sort((a, b) => b.resolvidos - a.resolvidos || b.criticos - a.criticos || a.nome.localeCompare(b.nome, "pt-BR"));

  const contagem = new Map<string, number>();
  for (const t of resolvidos) {
    for (const c of (t.observacao || "").split(";").map((x) => x.trim()).filter(Boolean)) {
      contagem.set(c, (contagem.get(c) ?? 0) + 1);
    }
  }
  const condutas = [...contagem].map(([texto, qtd]) => ({ texto, qtd }))
    .sort((a, b) => b.qtd - a.qtd || a.texto.localeCompare(b.texto, "pt-BR")).slice(0, 10);

  const ultimoDia = new Date(fim.getTime() - 86400000).getDate();
  const porDia = Array.from({ length: ultimoDia }, (_, i) => ({ dia: i + 1, resolvidos: 0 }));
  for (const t of resolvidos) {
    const d = Number(diaLocalIso(t.created_at).slice(8, 10));
    if (porDia[d - 1]) porDia[d - 1].resolvidos++;
  }

  const criticos = resolvidos.filter((t) => t.gravidade === "alta")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t) => ({
      data: diaLocalIso(t.created_at).split("-").reverse().join("/"),
      setor: setorDoLocal(t.local),
      titulo: t.titulo,
      tipo: TIPOS_ALERTA[t.tipo]?.rotulo ?? t.tipo,
      responsavel: t.user_nome || "Sem nome",
      conduta: t.observacao || "—",
    }));

  const porGravidade: Record<Gravidade, number> = { alta: 0, media: 0, info: 0 };
  for (const t of resolvidos) porGravidade[t.gravidade]++;
  const pend = pendentes
    ? { alta: 0, media: 0, info: 0, total: pendentes.length } as Record<Gravidade, number> & { total: number }
    : null;
  for (const a of pendentes ?? []) pend![a.gravidade]++;

  return {
    mes,
    comPendentes: !!pendentes,
    totais: {
      resolvidos: resolvidos.length,
      porGravidade,
      vistos: vistos.length,
      pessoas: pessoas.size,
      setores: porSetor.length,
      pendentes: pend,
      taxa: taxa(resolvidos.length, pend ? pend.total : null),
    },
    porSetor,
    porTipo,
    equipe,
    condutas,
    porDia,
    criticos,
  };
}
