/**
 * Formulário estadual de acidentes de trânsito (SIVS/SES-RJ, LimeSurvey 293278).
 * O link abre o formulário já preenchido; quem notifica confere e envia lá.
 */
import opcoes from "../data/sivs-opcoes.json";
import type { Config, Paciente, Transito } from "../types";
import { idadeEm, utc } from "./semana";
import { normalizar } from "./sinan";

const O = opcoes as unknown as Record<string, [string, string][]>;
const BASE = "https://sivs-forms-lime.saude.rj.gov.br/index.php/293278?lang=pt-BR&newtest=Y";
const SIM_NAO: [string, string][] = [["AO01", "Sim"], ["AO02", "Não"], ["AO03", "Ignorado"]];
const ZONA: [string, string][] = [["AO01", "Urbana"], ["AO02", "Rural"], ["AO03", "Ignorado"]];

export interface Pergunta { cod: string; rotulo: string; tipo: "lista" | "texto" | "hora" | "marcas"; opcoes?: [string, string][] }
const q = (cod: string, rotulo: string, opcoesDe?: [string, string][]): Pergunta =>
  ({ cod, rotulo, tipo: opcoesDe || O[cod.slice(4)] ? "lista" : "texto", opcoes: opcoesDe ?? O[cod.slice(4)] });
/** O que se pergunta na tela (o resto sai do cadastro). */
export const PERGUNTAS: Pergunta[] = [
  q("181X2607", "Grupo do CID-10"), q("184X2570", "Tipo de vítima"), q("184X2571", "Meio de locomoção da vítima"),
  q("185X2577", "Outra parte envolvida"), q("185X2578", "Total de pessoas envolvidas"),
  q("185X2572", "Usava cinto de segurança?"), q("185X2573", "Usava capacete?"), q("185X2574", "Usava celular?"),
  q("185X2575", "Dispositivo de retenção para criança?"), q("185X2576", "Outro equipamento de segurança"),
  { cod: "185X2581", rotulo: "Hora da ocorrência", tipo: "hora" }, q("185X2582", "Local da ocorrência (rua, rodovia, km)"), q("185X2583", "Ponto de referência"),
  { cod: "185X3839", rotulo: "Proximidades", tipo: "marcas", opcoes: [["1", "Escolas"], ["2", "Bares/restaurantes"], ["3", "Comércio"], ["4", "Casas noturnas"], ["5", "Ponto turístico"], ["6", "Estabelecimentos religiosos"], ["9", "Ignorado"]] },
  q("185X2584", "Município da ocorrência", O.municipios), q("185X2585", "Bairro da ocorrência"), q("185X2586", "Zona da ocorrência", ZONA),
  q("185X2587", "Relacionado ao trabalho?", SIM_NAO), q("185X2588", "Suspeita de uso de álcool?", SIM_NAO), q("185X2590", "Suspeita de uso de drogas?", SIM_NAO),
  q("185X2591", "Natureza da lesão"), q("185X3056", "Parte do corpo atingida"), q("185X2603", "Evolução do caso"), q("182X3024", "Estado civil"),
  q("182X2561", "Escolaridade (formulário estadual)"), q("185X2604", "Observações"),
];

const cod = (lista: [string, string][], nome?: string | null) => (nome ? lista.find(([, r]) => normalizar(r) === normalizar(nome))?.[0] : undefined);
const data = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : undefined);

/** Todas as respostas do formulário estadual, pelo código da pergunta (usadas no link e no PDF). */
export function respostasSivs(t: Pick<Transito, "dados" | "ocorrencia" | "atendimento">, p: Paciente, c: Config | null, quem?: { nome: string; funcao: string } | null, hojeIso?: string): Record<string, string | undefined> {
  const idade = p.nascimento ? idadeEm(p.nascimento, t.atendimento) : p.idade != null ? { valor: p.idade, unidade: p.idade_unidade ?? "4" } : null;
  const gest = p.gestante ? (["1", "2", "3", "4"].includes(p.gestante) ? "AO01" : { "5": "AO02", "6": "AO03", "9": "AO04" }[p.gestante]) : p.sexo === "M" ? "AO03" : undefined;
  const unidade = c?.unidade ?? undefined;
  const v: Record<string, string | undefined> = {
    "181X2473": data(hojeIso ?? t.atendimento), "181X2484": cod(O.uf, c?.uf), "181X2485": cod(O.municipios, c?.municipio), "181X2486": unidade,
    "181X2487": c?.cnes ?? undefined, "181X2488": data(t.atendimento),
    "182X2554": p.nome, "182X2555": p.mae ?? undefined, "182X2556": data(p.nascimento), "182X2557": idade ? String(idade.valor) : undefined,
    "182X2558": idade ? `AO0${idade.unidade}` : undefined, "182X2559": p.sexo ? { M: "AO01", F: "AO02", I: "AO03" }[p.sexo] : undefined,
    "182X2560": p.raca ? { "1": "AO01", "2": "AO02", "3": "AO03", "4": "AO04", "5": "AO05", "9": "AO06" }[p.raca] : undefined,
    "182X2562": gest, "182X2563": p.ocupacao ?? undefined,
    "183X2564": cod(O.uf, p.uf), "183X2565": (p.uf === "RJ" ? cod(O.municipios, p.municipio) : undefined) ?? (p.municipio ? "-oth-" : undefined), "183X2565other": cod(O.municipios, p.municipio) && p.uf === "RJ" ? undefined : p.municipio ?? undefined, "183X2566": p.bairro ?? undefined,
    "183X2567": p.zona ? { "1": "AO01", "2": "AO02", "9": "AO03" }[p.zona] : undefined, "183X2568": p.telefone ?? undefined, "183X2569": p.pais ?? undefined,
    "185X2579": data(t.ocorrencia), "185X2580": `AO0${utc(t.ocorrencia).getUTCDay() + 1}`, "185X2605": data(hojeIso ?? t.atendimento),
    "186X2620": [c?.municipio, unidade].filter(Boolean).join(" / ") || undefined, "186X2621": c?.cnes ?? undefined,
    "186X2622": quem?.nome, "186X2623": quem?.funcao, "186X2624": c?.email ?? undefined,
  };
  for (const perg of PERGUNTAS) {
    const r = t.dados[perg.cod]?.trim();
    if (!r) continue;
    if (perg.tipo === "marcas") for (const m of r.split(",")) v[`${perg.cod}${m}`] = "Y";
    else v[perg.cod] = r;
    if (r === "-oth-" && t.dados[`${perg.cod}other`]) v[`${perg.cod}other`] = t.dados[`${perg.cod}other`];
  }
  return v;
}
export function linkSivs(...a: Parameters<typeof respostasSivs>): string {
  const v = respostasSivs(...a);
  v["183X2568"] = v["183X2568"]?.replace(/\D/g, ""); // lá o telefone só aceita números
  return BASE + Object.entries(v).filter(([, x]) => x).map(([k, x]) => `&293278X${k}=${encodeURIComponent(x!)}`).join("");
}
/** Número da opção no papel ("08- Traumatismo…" = 8); sem número, o próprio código. */
export const numeroDaOpcao = (pergunta: string, codigo: string) => { const r = O[pergunta.slice(4)]?.find(([c]) => c === codigo)?.[1]; const m = r && /^(\d+)-/.exec(r); return m ? String(Number(m[1])) : codigo; };
export const nomeDaOpcao = (pergunta: string, codigo?: string) => (pergunta.endsWith("2584") || pergunta.endsWith("2565") || pergunta.endsWith("2485") ? O.municipios : O[pergunta.slice(4)])?.find(([c]) => c === codigo)?.[1];
export const ufDoCodigo = (codigo?: string) => O.uf.find(([c]) => c === codigo)?.[1];
