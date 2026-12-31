/** O que o formulário estadual de trânsito exige e ainda não está em nenhum cadastro. */
import type { Carimbo, Config, Paciente, Transito } from "../types";
import { PERGUNTAS } from "./sivs";

export type CampoPaciente = "mae" | "nascimento" | "sexo" | "raca" | "gestante" | "ocupacao" | "uf" | "municipio" | "bairro" | "zona" | "telefone";
export type CampoUnidade = "unidade" | "cnes" | "municipio" | "email";
const PACIENTE: CampoPaciente[] = ["mae", "nascimento", "sexo", "raca", "gestante", "ocupacao", "uf", "municipio", "bairro", "zona", "telefone"];
const vazio = (v: unknown) => !String(v ?? "").trim();
/** Perguntas que o Estado deixa em branco. */
const OPCIONAIS = new Set(["185X3839", "185X3056", "185X2604"]);

export const faltaPaciente = (p?: Paciente | null): CampoPaciente[] => (p ? PACIENTE.filter((k) => vazio(p[k]) && !(k === "gestante" && p.sexo === "M")) : []);
export const faltaUnidade = (c?: Config | null): CampoUnidade[] => (["unidade", "cnes", "municipio", "email"] as const).filter((k) => vazio(c?.[k]));
export const faltaNotificador = (k?: Carimbo | null) => vazio(k?.nome) || vazio(k?.funcao);
export const faltaAcidente = (t: Pick<Transito, "dados">): string[] =>
  PERGUNTAS.filter((q) => !OPCIONAIS.has(q.cod) && (vazio(t.dados[q.cod]) || (t.dados[q.cod] === "-oth-" && vazio(t.dados[`${q.cod}other`])))).map((q) => q.rotulo);
