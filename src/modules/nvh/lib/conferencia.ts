/** Regras de conferência: o que está pendente ou não bate. */
import type { Amostra, Antirrabico, FichaResumo, Paciente, SemanaFechada, Tarefa, Transito } from "../types";
import { proximaDose } from "./antirrabico";
import { limiteEncerrar } from "./encerramento";
import { atrasada, DIAS_SEM_RESULTADO, situacao } from "./gal";
import { br, diasEntre, nomeSemana, semanaDe, somaDias } from "./semana";
import { normalizar } from "./sinan";

export type Nivel = "critico" | "atencao" | "revisar";
export interface Pendencia { id: string; nivel: Nivel; area: string; titulo: string; detalhe: string; para: string }
export interface Dados {
  pacientes: Paciente[]; notificacoes: FichaResumo[]; amostras: Amostra[]; transito: Transito[]; antirrabico: Antirrabico[];
  semanas: SemanaFechada[]; tarefas: Tarefa[];
}
export const HORAS_IMEDIATA = 4;

export function conferir(d: Dados, agora: Date, hoje: string): Pendencia[] {
  const out: Pendencia[] = [];
  const nome = new Map(d.pacientes.map((p) => [p.id, p.nome]));
  const add = (nivel: Nivel, area: string, id: string, titulo: string, detalhe: string, para: string) => out.push({ id: `${area}-${id}-${titulo}`, nivel, area, titulo, detalhe, para });

  for (const n of d.notificacoes) {
    if (n.status === "cancelada") continue;
    const quem = `${nome.get(n.patient_id ?? "") ?? "Sem paciente"} · ${n.agravo}`;
    const para = `/nvh/sinan/${n.id}`;
    if (n.status === "rascunho" || n.status === "pronta") {
      const h = Math.floor((agora.getTime() - new Date(n.detectado_em).getTime()) / 3_600_000);
      if (n.prazo === "imediato" && h >= HORAS_IMEDIATA) add("critico", "SINAN", n.id, `Imediata sem envio há ${h} h`, quem, para);
      else if (n.prazo !== "imediato" && h >= 48) add("atencao", "SINAN", n.id, "Ficha sem envio há mais de 48 h", quem, para);
    }
    if (n.status === "pronta" && !n.carimbo_nome) add("atencao", "SINAN", n.id, "Ficha pronta sem carimbo", quem, para);
    const limite = n.status === "encerrada" ? null : limiteEncerrar({ agravo_id: n.agravo_id, data: n.data_notificacao });
    if (limite && hoje > limite) add("atencao", "SINAN", n.id, "Investigação fora do prazo de encerramento", `${quem} · venceu em ${br(limite)}`, para);
    else if (limite && diasEntre(hoje, limite) <= 15) add("revisar", "SINAN", n.id, "Investigação perto do prazo de encerramento", `${quem} · encerrar até ${br(limite)}`, para);
    if (n.status === "enviada" && !n.recibo) add("revisar", "SINAN", n.id, "Enviada sem comprovante de recebimento", quem, para);
    if (!n.patient_id && !/surto|epizo|tracoma/.test(n.arquivo)) add("atencao", "SINAN", n.id, "Ficha sem paciente", quem, para);
    if (n.data_sintomas && n.data_sintomas > n.data_notificacao) add("critico", "SINAN", n.id, "Data do caso depois da notificação", `${quem} · ${br(n.data_sintomas)} > ${br(n.data_notificacao)}`, para);
    if (n.data_notificacao > hoje) add("critico", "SINAN", n.id, "Notificação com data futura", quem, para);
    const f = d.semanas.find((s) => s.epi_year === n.epi_year && s.epi_week === n.epi_week);
    if (f && n.created_at > f.fechada_em) add("atencao", "Semanas", n.id, "Notificação entrou depois da semana fechada", `${quem} · ${nomeSemana({ ano: n.epi_year, semana: n.epi_week })}`, para);
  }
  // mesma pessoa, mesmo agravo, em até 30 dias
  const grupos = new Map<string, FichaResumo[]>();
  for (const n of d.notificacoes) if (n.status !== "cancelada" && n.patient_id) grupos.set(`${n.patient_id}|${n.agravo_id}`, [...(grupos.get(`${n.patient_id}|${n.agravo_id}`) ?? []), n]);
  for (const g of grupos.values()) {
    g.sort((a, b) => a.data_notificacao.localeCompare(b.data_notificacao));
    for (let i = 1; i < g.length; i++) if (diasEntre(g[i - 1].data_notificacao, g[i].data_notificacao) <= 30)
      add("revisar", "SINAN", g[i].id, "Possível notificação duplicada", `${nome.get(g[i].patient_id!) ?? ""} · ${g[i].agravo}`, `/nvh/sinan/${g[i].id}`);
  }

  const doGal = new Map<string, Set<string>>();
  for (const a of d.amostras) {
    if (a.cancelada) continue;
    const quem = `${nome.get(a.patient_id) ?? ""} · ${a.exame}${a.gal ? ` · GAL ${a.gal}` : ""}`;
    const para = `/nvh/gal?id=${a.id}`;
    if (a.gal) doGal.set(a.gal, (doGal.get(a.gal) ?? new Set()).add(a.patient_id));
    if (a.envio && !a.gal) add("critico", "GAL", a.id, "Amostra enviada sem número do GAL", quem, para);
    if (atrasada(a, hoje)) add("atencao", "GAL", a.id, `Sem resultado há mais de ${DIAS_SEM_RESULTADO} dias`, `${quem} · enviada em ${br(a.envio)}`, para);
    if (situacao(a) === "coletada" && a.coleta && diasEntre(a.coleta, hoje) > 2) add("atencao", "GAL", a.id, "Coletada e não enviada", `${quem} · ${br(a.coleta)}`, para);
    if (situacao(a) === "rejeitada") add("atencao", "GAL", a.id, "Rejeitada: avaliar nova coleta", `${quem} · ${a.rejeitada_motivo}`, para);
    if (a.envio && !a.envio_recibo) add("revisar", "GAL", a.id, "Envio sem recibo", quem, para);
  }
  for (const [gal, ps] of doGal) if (ps.size > 1) add("critico", "GAL", gal, "Mesmo número do GAL em pacientes diferentes", `GAL ${gal} · ${[...ps].map((p) => nome.get(p)).join(", ")}`, `/nvh/gal?q=${encodeURIComponent(gal)}`);

  const porNome = new Map<string, Paciente[]>();
  for (const p of d.pacientes) if (!p.excluido) porNome.set(normalizar(p.nome), [...(porNome.get(normalizar(p.nome)) ?? []), p]);
  for (const g of porNome.values()) for (let i = 1; i < g.length; i++) {
    if (!g[0].nascimento || !g[i].nascimento || g[0].nascimento === g[i].nascimento) add("revisar", "Pacientes", g[i].id, "Possível cadastro repetido", g[i].nome, `/nvh/pacientes?q=${encodeURIComponent(g[i].nome)}`);
  }

  for (const t of d.transito) {
    if (t.excluido) continue;
    const quem = nome.get(t.patient_id) ?? "";
    if (!t.enviado_em) add("atencao", "Trânsito", t.id, "Não enviado ao formulário estadual", `${quem} · ${br(t.ocorrencia)}`, "/nvh/transito");
  }
  for (const r of d.antirrabico) {
    if (r.excluido) continue;
    const p = r.status === "em_andamento" ? proximaDose(r.doses) : null;
    if (p && p.prevista < hoje) add("critico", "Antirrábico", r.id, "Dose atrasada", `${nome.get(r.patient_id) ?? ""} · dia ${p.dia} previsto para ${br(p.prevista)}`, "/nvh/antirrabico");
    if (!r.notification_id) add("revisar", "Antirrábico", r.id, "Sem ficha do SINAN vinculada", nome.get(r.patient_id) ?? "", "/nvh/antirrabico");
  }
  const diarias = d.tarefas.filter((t) => t.repete === "diaria" && !t.feita_em && t.vence < hoje);
  if (diarias.length) add("atencao", "Rotina", "diarias", "Conferências do dia atrasadas", diarias.length === 1 ? diarias[0].titulo : `${diarias.length} conferências diárias por fazer`, "/nvh/rotina");
  for (const t of d.tarefas) if (t.repete !== "diaria" && !t.feita_em && t.vence < hoje) add("atencao", "Rotina", t.id, "Tarefa atrasada", `${t.titulo} · ${br(t.vence)}`, "/nvh/kanban?prazo=atrasada");

  // semanas encerradas nas últimas quatro, só depois que o núcleo começou a usar o módulo
  const datas = [...d.notificacoes.map((n) => n.created_at), ...d.semanas.map((s) => s.fechada_em)].sort();
  const inicioUso = datas[0]?.slice(0, 10);
  for (let k = 1; inicioUso && k <= 4; k++) {
    const s = semanaDe(somaDias(hoje, -7 * k));
    if (s.fim < inicioUso) break;
    const w = d.semanas.find((x) => x.epi_year === s.ano && x.epi_week === s.semana);
    const falta = w && [!w.municipio_em && "Município", !w.estado_em && "Estado"].filter(Boolean).join(" e ");
    if (falta) add("atencao", "Semanas", `${s.ano}-${s.semana}`, `Semana fechada, falta enviar: ${falta}`, nomeSemana(s), "/nvh/semanas");
    if (!w) add(k > 1 ? "critico" : "atencao", "Semanas", `${s.ano}-${s.semana}`, "Semana não fechada", `${nomeSemana(s)} · ${br(s.inicio)} a ${br(s.fim)}`, "/nvh/semanas");
  }
  const ordem = { critico: 0, atencao: 1, revisar: 2 };
  return out.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}
