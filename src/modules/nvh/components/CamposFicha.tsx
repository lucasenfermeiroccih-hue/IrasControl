/** Desenha na tela os campos digitáveis de uma ficha do SINAN. */
import { memo } from "react";
import type { Campo, Desenho, Opcao, Respostas } from "../types";
import { jaImpresso } from "../lib/sinan";
import { CampoForm, Lista, Texto } from "./ui";

type Mudar = (id: string, v: string) => void;
const UNIDADE: Opcao[] = [["1", "Hora"], ["2", "Dia"], ["3", "Mês"], ["4", "Ano"]];
const ehData = (r: string) => /^data\b|: data\b/i.test(r);

const CampoFicha = memo(function CampoFicha({ c, valores, mudar, trava }: { c: Campo; valores: Respostas; mudar: Mudar; trava: boolean }) {
  const v = valores[c.id] ?? "";
  const rot = `${c.n ? `${c.n}. ` : ""}${c.rotulo}`;
  const complementos = c.extras?.map((x) => (
    <CampoForm key={x.id} rotulo={x.rotulo} para={x.id}>
      <Texto id={x.id} tipo={ehData(x.rotulo) && (!x.casas || x.casas.length >= 8) ? "date" : "text"} valor={valores[x.id]} disabled={trava} onChange={(t) => mudar(x.id, t)} />
    </CampoForm>
  ));
  if (c.tipo === "grupo" || c.tipo === "quadros") return (
    <fieldset className="space-y-2 rounded-lg border p-3 sm:col-span-6">
      <legend className="px-1 text-xs font-semibold">{rot}</legend>
      {!!c.itens?.length && <div className="grid gap-2 sm:grid-cols-3">
        {c.itens.map((i) => (
          <CampoForm key={i.id} rotulo={i.rotulo} para={i.id}>
            {(i.opcoes ?? c.opcoes)?.length ? <Lista id={i.id} codigo valor={valores[i.id]} opcoes={(i.opcoes ?? c.opcoes)!} vazio="—" disabled={trava} onChange={(t) => mudar(i.id, t)} />
              : <Texto id={i.id} valor={valores[i.id]} disabled={trava} placeholder="Código ou X" onChange={(t) => mudar(i.id, t.slice(0, 3))} />}
          </CampoForm>))}
      </div>}
      {!!complementos?.length && <div className="grid gap-2 sm:grid-cols-3">{complementos}</div>}
    </fieldset>
  );
  const largo = (c.w ?? 0) > 300 ? "sm:col-span-6" : (c.w ?? 0) > 170 ? "sm:col-span-3" : "sm:col-span-2";
  return (
    <div className={`${complementos?.length ? "sm:col-span-6" : largo} min-w-0 space-y-2`}>
      <CampoForm rotulo={rot} para={c.id}>
        {c.tipo === "data" ? <Texto id={c.id} tipo="date" valor={v} disabled={trava} onChange={(t) => mudar(c.id, t)} />
          : c.tipo === "opcao" && c.opcoes?.length ? <Lista id={c.id} codigo valor={v} opcoes={c.opcoes} disabled={trava} onChange={(t) => mudar(c.id, t)} />
          : c.tipo === "opcao" ? <Texto id={c.id} valor={v} disabled={trava} placeholder="Código" onChange={(t) => mudar(c.id, t.slice(0, 3))} />
          : c.tipo === "idade" ? (
            <div className="flex gap-2"><Texto id={c.id} inputMode="numeric" valor={v} disabled={trava} onChange={(t) => mudar(c.id, t.replace(/\D/g, "").slice(0, 3))} />
              <Lista valor={valores[`${c.id}_u`]} opcoes={UNIDADE} vazio="unidade" disabled={trava} onChange={(t) => mudar(`${c.id}_u`, t)} /></div>)
          : <Texto id={c.id} valor={v} disabled={trava} onChange={(t) => mudar(c.id, t)} />}
      </CampoForm>
      {!!complementos?.length && <div className="grid gap-2 sm:grid-cols-3">{complementos}</div>}
    </div>
  );
  // só redesenha quando muda algo deste campo
}, (a, b) => a.c === b.c && a.trava === b.trava && a.mudar === b.mudar
  && [a.c.id, `${a.c.id}_u`, ...(a.c.itens ?? []).map((i) => i.id), ...(a.c.extras ?? []).map((i) => i.id)].every((k) => a.valores[k] === b.valores[k]));

export function CamposFicha({ desenho, valores, mudar, trava }: { desenho: Desenho; valores: Respostas; mudar: Mudar; trava: boolean }) {
  const uteis = desenho.campos.filter((c) => !jaImpresso(desenho.id, c));
  const gerais = uteis.filter((c) => c.comum);
  const doAgravo = uteis.filter((c) => !c.comum);
  const preenchidos = (cs: Campo[]) => cs.filter((c) => valores[c.id] || c.itens?.some((i) => valores[i.id]) || c.extras?.some((i) => valores[i.id])).length;
  const bloco = (titulo: string, cs: Campo[], aberto: boolean) => cs.length > 0 && (
    <details key={titulo} open={aberto} className="rounded-xl border bg-card">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{titulo} <span className="font-normal text-muted-foreground">· {preenchidos(cs)} de {cs.length}</span></summary>
      <div className="grid gap-3 border-t p-4 sm:grid-cols-6">{cs.map((c) => <CampoFicha key={c.id} c={c} valores={valores} mudar={mudar} trava={trava} />)}</div>
    </details>
  );
  const paginas = [...new Set(doAgravo.map((c) => c.p))];
  return <div className="space-y-3">{bloco("Dados gerais e do paciente (vêm do cadastro)", gerais, false)}{paginas.map((p) => bloco(paginas.length > 1 ? `Dados do agravo: página ${p + 1}` : "Dados do agravo", doAgravo.filter((c) => c.p === p), true))}</div>;
}
