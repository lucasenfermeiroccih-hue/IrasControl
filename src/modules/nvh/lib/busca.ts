import type { PainelDados } from "../types";

/** Fontes de busca ativa que a vigilância hospitalar costuma percorrer. */
export const FONTES_BUSCA = ["Pronto-socorro", "Enfermarias", "UTI adulto", "UTI neonatal e pediátrica", "Maternidade", "Laboratório", "Farmácia", "SAME / arquivo", "Declarações de óbito", "Ambulatório"];
type Busca = PainelDados["busca"][number];
export const somaBusca = (bs: Busca[]) => ({ dias: new Set(bs.map((b) => b.data)).size, rodadas: bs.length, revisados: bs.reduce((n, b) => n + (b.revisados ?? 0), 0), achados: bs.reduce((n, b) => n + b.achados, 0), notificados: bs.reduce((n, b) => n + b.notificados, 0) });
export const porFonte = (bs: Busca[]) => [...new Set(bs.map((b) => b.fonte))].map((f) => ({ fonte: f, ...somaBusca(bs.filter((b) => b.fonte === f)) })).sort((a, b) => b.rodadas - a.rodadas || a.fonte.localeCompare(b.fonte, "pt-BR"));
