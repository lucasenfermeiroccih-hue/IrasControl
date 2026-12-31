/** Leva para a ficha do SINAN o que já foi respondido na ficha de trânsito. */
import municipiosRj from "../data/municipios-rj.json";
import type { Config, Desenho, Notificacao, Respostas, Transito } from "../types";
import { br } from "./semana";
import { normalizar } from "./sinan";
import { nomeDaOpcao, PERGUNTAS } from "./sivs";

type Acidente = Pick<Transito, "dados" | "ocorrencia" | "atendimento">;
export const linkSinanTransito = (t: Pick<Transito, "id" | "patient_id" | "atendimento" | "dados">) =>
  `/nvh/sinan/nova?paciente=${t.patient_id}&agravo=${t.dados["185X2587"] === "AO01" ? DRT : "notificacoes&nome=Acidente%20de%20transporte%20terrestre"}&data=${t.atendimento}&transito=${t.id}`;
const DRT = "drt-acidente-de-trabalho-grave";

/** O acidente de que a ficha trata: o ligado a ela, o indicado no link ou o do mesmo paciente e dia. */
export function acharAcidente(lista: Transito[], x: { paciente: string | null; ficha?: Pick<Notificacao, "id"> | null; link?: string | null; agravo_id: string; nome?: string | null; data: string }): Transito | undefined {
  const dele = lista.filter((t) => !t.excluido && !!x.paciente && t.patient_id === x.paciente);
  const certo = dele.find((t) => (x.ficha ? t.notification_id === x.ficha.id : t.id === x.link));
  if (certo || (!x.ficha && x.link)) return certo;
  const deTransporte = /transporte|transito/.test(normalizar(x.nome ?? ""));
  const iguais = dele.filter((t) => !t.notification_id && (t.atendimento === x.data || t.ocorrencia === x.data) && (deTransporte || (x.agravo_id === DRT && t.dados["185X2587"] === "AO01")));
  return iguais.length === 1 ? iguais[0] : undefined;
}

const escolhida = (t: Acidente, cod: string) => {
  const v = t.dados[cod]?.trim();
  if (!v) return "";
  if (v === "-oth-") return t.dados[`${cod}other`]?.trim() ?? "";
  const q = PERGUNTAS.find((p) => p.cod === cod);
  if (q?.tipo === "marcas") return v.split(",").map((m) => q.opcoes!.find(([c]) => c === m)?.[1]).filter(Boolean).join(", ");
  return (q?.opcoes?.find(([c]) => c === v)?.[1] ?? v).replace(/^\d+- ?/, "").replace(/traumatizado/g, "traumatizado");
};

/** Tudo o que foi respondido, em texto: a ficha do SINAN não tem quadro para a maior parte. */
export function resumoAcidente(t: Acidente): string {
  const hora = t.dados["185X2581"], obs = t.dados["185X2604"]?.trim();
  const resto = PERGUNTAS.filter((q) => q.cod !== "185X2581" && q.cod !== "185X2604").flatMap((q) => { const v = escolhida(t, q.cod); return v ? [`${q.rotulo.replace(" (rua, rodovia, km)", "").replace(" (formulário estadual)", "")}${q.rotulo.endsWith("?") ? "" : ":"} ${v}`] : []; });
  return `${[`Acidente de trânsito em ${br(t.ocorrencia)}${hora ? `, às ${hora}` : ""}, atendido em ${br(t.atendimento)}`, ...resto, ...(obs ? [obs] : [])].map((x) => x.replace(/\.+$/, "")).join(". ")}.`;
}

/** Parte do corpo do formulário estadual -> código da ficha de acidente de trabalho. */
const PARTE: Record<string, string> = { AO01: "02", AO02: "02", AO03: "03", AO04: "11", AO05: "04", AO06: "05", AO07: "07", AO08: "08", AO09: "11", AO10: "11", AO12: "99" };

/** Quadros da ficha que o acidente responde. O que ele não diz com certeza fica em branco. */
export function preencherDoAcidente(d: Desenho, t: Acidente, c?: Config | null): Respostas {
  const g = t.dados, obito = g["185X2603"] === "AO05", internado = g["185X2603"] === "AO02";
  const hospital = { uf: c?.uf, municipio: c?.municipio, ibge: c?.municipio_ibge, unidade: c?.unidade, cnes: c?.cnes };
  const v: Record<string, string | null | undefined> = {};
  if (d.id === "notificacao-individual-v5") {
    Object.assign(v, { c4_2: obito ? "1" : g["185X2603"] === "AO01" ? "2" : "", c18_e1_2: escolhida(t, "181X2607") });
    if (internado) Object.assign(v, { c13_2: "1", c14_2: t.atendimento, c15_2: hospital.uf, c16_2: hospital.municipio, c16_e1_2: hospital.ibge, c17_2: hospital.unidade, c17_e1_2: hospital.cnes });
  } else if (d.id === "ficha-conclusao-v5") {
    Object.assign(v, { c40: { AO01: "1", AO02: "2", AO03: "9" }[g["185X2587"] ?? ""], c41: obito ? "2" : "" });
  } else if (d.id === "drt-acidente-trabalho-grave") {
    const [h, m] = (g["185X2581"] ?? "").split(":"), cidade = escolhida(t, "185X2584"), ibge = (municipiosRj as [string, string][]).find(([n]) => normalizar(n) === normalizar(cidade))?.[1];
    Object.assign(v, {
      c34: "2", c50_e1: h, c50_e2: m, c52: ibge ? "RJ" : "", c53: cidade, c53_e1: ibge,
      c58: "1", c59: t.atendimento, c60: hospital.uf, c61: hospital.municipio, c61_e1: hospital.ibge, c62: hospital.unidade, c62_e1: hospital.cnes,
      c63_1: PARTE[g["185X3056"] ?? ""], c65: internado ? "1" : "", c66: obito ? "5" : "",
    });
  }
  return Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => !!x[1]));
}
