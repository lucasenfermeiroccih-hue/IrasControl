import fichas from "../data/fichas.json";
import type { Campo, Config, Desenho, Ficha, Paciente, Respostas } from "../types";
import { idadeEm } from "./semana";

export const FICHAS = fichas as Ficha[];
export const fichaPorId = (id: string) => FICHAS.find((f) => f.id === id);
/** Fichas em que o agravo vem em branco (nas demais já está impresso no PDF). */
const GENERICAS = new Set(["notificacao-individual-v5", "ficha-conclusao-v5", "investigacao-surto-v5", "surto-dta-v5"]);
export const PRAZO_ROTULO = { imediato: "Imediata", semanal: "Semanal", depende: "Depende do caso" } as const;

const cacheDesenho = new Map<string, Promise<Desenho>>();
export function carregarDesenho(arquivo: string): Promise<Desenho> {
  let p = cacheDesenho.get(arquivo);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}sinan/campos/${arquivo}.json`).then((r) => {
      if (!r.ok) throw new Error("Não foi possível abrir o desenho da ficha");
      return r.json() as Promise<Desenho>;
    });
    p.catch(() => cacheDesenho.delete(arquivo));
    cacheDesenho.set(arquivo, p);
  }
  return p;
}

/** Campo já impresso na ficha: não se digita nem se escreve por cima. */
export const jaImpresso = (arquivo: string, c: Campo) =>
  !!c.fixo || (c.comum === "agravo" && c.tipo === "texto" && !GENERICAS.has(arquivo)) || (c.comum === "tipo_notificacao" && c.tipo === "texto");

/** Respostas que o cadastro do paciente e a unidade já respondem. */
export function preencherComuns(d: Desenho, ctx: {
  ficha: Ficha; paciente?: Paciente | null; config?: Config | null; data_notificacao: string; data_sintomas?: string | null; nomeAgravo?: string | null;
}): Respostas {
  const { ficha, paciente: p, config: c } = ctx;
  const idade = p?.nascimento ? idadeEm(p.nascimento, ctx.data_sintomas || ctx.data_notificacao)
    : p?.idade != null ? { valor: p.idade, unidade: p.idade_unidade ?? "4" } : null;
  const v: Record<string, string | null | undefined> = {
    tipo_notificacao: "2", // ficha de uso geral (sem CID): o agravo é digitado
    agravo: ficha.cid ? `${ficha.nome}   CID ${ficha.cid}` : ctx.nomeAgravo, data_notificacao: ctx.data_notificacao,
    data_sintomas: ctx.data_sintomas, data_investigacao: ctx.data_notificacao,
    uf_notificacao: c?.uf, municipio_notificacao: c?.municipio, unidade_nome: c?.unidade,
    paciente_nome: p?.nome, nascimento: p?.nascimento, sexo: p?.sexo, gestante: p?.gestante ?? (p?.sexo === "M" ? "6" : null), raca: p?.raca,
    escolaridade: p?.escolaridade, cns: p?.cns, mae_nome: p?.mae, uf: p?.uf, municipio: p?.municipio, distrito: p?.distrito, bairro: p?.bairro,
    logradouro: p?.logradouro, numero: p?.numero, complemento: p?.complemento, referencia: p?.referencia, cep: p?.cep, telefone: p?.telefone,
    zona: p?.zona, pais: p?.pais, ocupacao: p?.ocupacao,
  };
  const out: Respostas = {};
  for (const campo of d.campos) {
    if (!campo.comum || jaImpresso(ficha.arquivo, campo)) continue;
    // agravo com caixinha ("1 Dengue 2 Chikungunya") é escolha de quem notifica
    if (campo.comum === "agravo" && campo.tipo !== "texto") continue;
    if (campo.comum === "idade") {
      if (idade) { out[campo.id] = String(idade.valor); out[`${campo.id}_u`] = idade.unidade; }
      continue;
    }
    const valor = v[campo.comum];
    if (valor) out[campo.id] = valor;
    const codigo = campo.comum === "municipio_notificacao" ? c?.municipio_ibge : campo.comum === "municipio" ? p?.municipio_ibge
      : campo.comum === "unidade_nome" ? c?.cnes : null;
    const e = campo.extras?.find((x) => x.casas && /^c[oó]digo/i.test(x.rotulo));
    if (codigo && e?.casas) out[e.id] = codigo.slice(0, e.casas.length);
  }
  return out;
}

/** Une o cadastro ao que já foi digitado: só completa o que está vazio. */
export function completar(atual: Respostas, novo: Respostas): Respostas {
  const out = { ...atual };
  for (const [k, v] of Object.entries(novo)) if (!out[k]) out[k] = v;
  return out;
}

/** Bloco inicial, que toda ficha exige. */
const ESSENCIAIS = ["data_notificacao", "unidade_nome", "municipio_notificacao", "data_sintomas", "paciente_nome", "sexo", "idade", "municipio"];
/** Quais campos essenciais estão vazios (idade vale por nascimento). */
export function faltando(d: Desenho, r: Respostas): Campo[] {
  const nasc = d.campos.find((c) => c.comum === "nascimento");
  return d.campos.filter((c) => c.comum && ESSENCIAIS.includes(c.comum) && !jaImpresso(d.id, c) && !r[c.id]?.trim()
    && !(c.comum === "idade" && nasc && r[nasc.id]));
}

export const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
