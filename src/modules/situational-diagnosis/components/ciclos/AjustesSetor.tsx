import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { listTemplateSectors } from "../../api";
import {
  listTemplateDomains, nomesEmSerie, removeCycleSector, removeEnvironment, saveEnvironment, updateCycleSector,
} from "../../api-estrutura";
import { ENVIRONMENT_TYPES, ROOM_DEFAULT_DOMAINS, SECTOR_ADJUSTABLE } from "../../constants";
import type { CycleEnvironment, CycleSector } from "../../types";
import { IconeSala, TipoSalaPicker } from "./TipoSala";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const selectCls = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

/** Editar nome, código, referência, data e piloto do setor; remover se não tiver nada registrado. */
export function EditarSetor({ setor, templateId }: { setor: CycleSector; templateId: string }) {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({
    name: setor.name, code: setor.code, reference_code: setor.reference_code ?? "", macrogroup: setor.macrogroup ?? "",
    environmental_class: setor.environmental_class ?? "", scheduled_on: setor.scheduled_on ?? "", is_pilot: setor.is_pilot,
  });
  const [salvando, setSalvando] = useState(false);
  const modelo = useQuery({ queryKey: ["diag", "template-sectors", templateId], queryFn: () => listTemplateSectors(templateId),
                            enabled: aberto && !!templateId });
  const estrutural = SECTOR_ADJUSTABLE.includes(setor.status);
  const doModelo = (modelo.data ?? []).some((s) => s.code === setor.code);

  const abrir = (v: boolean) => {
    if (v) setF({ name: setor.name, code: setor.code, reference_code: setor.reference_code ?? "", macrogroup: setor.macrogroup ?? "",
                  environmental_class: setor.environmental_class ?? "", scheduled_on: setor.scheduled_on ?? "", is_pilot: setor.is_pilot });
    setAberto(v);
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      const dados: Parameters<typeof updateCycleSector>[1] = { name: f.name.trim(), scheduled_on: f.scheduled_on || null, is_pilot: f.is_pilot };
      if (estrutural) {
        Object.assign(dados, { code: f.code.trim(), macrogroup: f.macrogroup.trim() || null,
                               environmental_class: f.environmental_class.trim() || null, reference_code: f.reference_code || null });
      }
      const r = await updateCycleSector(setor.id, dados);
      toast.success("Setor atualizado", {
        description: r.items ? `${r.items.inserted} itens novos, ${r.removed_items} itens não respondidos retirados` : undefined,
      });
      await qc.invalidateQueries({ queryKey: ["diag"] });
      setAberto(false);
    } catch (e) {
      toast.error("Não foi possível salvar", { description: msg(e) });
    } finally {
      setSalvando(false);
    }
  };

  const remover = async () => {
    try {
      await removeCycleSector(setor.id);
      toast.success("Setor removido do ciclo");
      await qc.invalidateQueries({ queryKey: ["diag"] });
      setAberto(false);
    } catch (e) {
      toast.error("Não foi possível remover", { description: msg(e) });
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Editar ${setor.name}`}><Pencil className="h-4 w-4" /></Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar setor</DialogTitle>
          <DialogDescription>
            {estrutural ? "Mudar código ou referência refaz os itens ainda não respondidos. O que já foi respondido fica."
              : "O setor já foi enviado para revisão: só nome, data e piloto podem mudar."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="es-nome">Nome</Label>
            <Input id="es-nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="es-codigo">Código</Label>
            <Input id="es-codigo" value={f.code} disabled={!estrutural} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="es-data">Data da coleta</Label>
            <Input id="es-data" type="date" value={f.scheduled_on} onChange={(e) => setF({ ...f, scheduled_on: e.target.value })} />
          </div>
          {!doModelo && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="es-ref">Avaliar com os requisitos de</Label>
              <select id="es-ref" className={selectCls} disabled={!estrutural} value={f.reference_code}
                onChange={(e) => setF({ ...f, reference_code: e.target.value })}>
                <option value="">Próprio código</option>
                {(modelo.data ?? []).map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="es-macro">Macrogrupo</Label>
            <Input id="es-macro" value={f.macrogroup} disabled={!estrutural} onChange={(e) => setF({ ...f, macrogroup: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="es-classe">Classe ambiental</Label>
            <Input id="es-classe" value={f.environmental_class} disabled={!estrutural} onChange={(e) => setF({ ...f, environmental_class: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch checked={f.is_pilot} onCheckedChange={(v) => setF({ ...f, is_pilot: v })} />Setor piloto
          </label>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="gap-1.5 text-destructive" disabled={!estrutural}><Trash2 className="h-4 w-4" />Remover do ciclo</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover {setor.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Só é possível remover um setor que ainda não tem respostas, fotos, riscos nem ações. Os itens vazios dele saem do ciclo.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={remover}>Remover</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button onClick={salvar} disabled={salvando || !f.name.trim() || !f.code.trim()} className="gap-1.5">
            {salvando && <Loader2 className="h-4 w-4 animate-spin" />}Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Domínios que se conferem sala a sala; os demais (gestão, documentos, processos) ficam no checklist geral do setor. */
const DOMINIOS_DE_SALA = ["D03", "D04", "D05", "D07", "D11", "D12", "D15", "D16"];

function Dominios({ lista, valor, onChange }: {
  lista: { code: string; name: string }[]; valor: string[]; onChange: (v: string[]) => void;
}) {
  const alternar = (code: string, v: boolean) => onChange(v ? [...new Set([...valor, code])] : valor.filter((c) => c !== code));
  const daSala = lista.filter((d) => DOMINIOS_DE_SALA.includes(d.code));
  const outros = lista.filter((d) => !DOMINIOS_DE_SALA.includes(d.code));
  const outrosMarcados = outros.filter((d) => valor.includes(d.code)).length;
  const item = (d: { code: string; name: string }) => (
    <label key={d.code} className="flex items-start gap-2 py-0.5 text-xs leading-snug">
      <Checkbox className="mt-0.5" checked={valor.includes(d.code)} onCheckedChange={(v) => alternar(d.code, v === true)} />
      <span><span className="font-mono text-muted-foreground">{d.code}</span> {d.name}</span>
    </label>
  );
  return (
    <div className="space-y-2 rounded-md border p-2">
      <p className="text-[11px] text-muted-foreground">Recomendados para conferir sala a sala:</p>
      <div className="grid gap-x-3 sm:grid-cols-2">{daSala.map(item)}</div>
      {outros.length > 0 && (
        <details className="text-xs" open={outrosMarcados > 0}>
          <summary className="cursor-pointer text-muted-foreground">
            Outros domínios ({outrosMarcados} marcados) — normalmente avaliados no checklist geral do setor
          </summary>
          <div className="mt-1 grid gap-x-3 sm:grid-cols-2">{outros.map(item)}</div>
        </details>
      )}
    </div>
  );
}

/** Salas do setor: cadastrar uma ou várias em série, escolher os domínios avaliados em cada uma, editar e remover. */
export function SalasDoSetor({ setor, salas, templateId, podeAjustar, gatilho }: {
  setor: CycleSector; salas: CycleEnvironment[]; templateId: string; podeAjustar: boolean; gatilho?: ReactNode;
}) {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const dominios = useQuery({ queryKey: ["diag", "template-domains", templateId], queryFn: () => listTemplateDomains(templateId),
                              enabled: aberto && !!templateId });
  const padrao = useMemo(() => ROOM_DEFAULT_DOMAINS.filter((d) => (dominios.data ?? []).some((x) => x.code === d)), [dominios.data]);
  const [nova, setNova] = useState({ name: "", environment_type: "leito", quantidade: 1, inicio: 1, domain_codes: null as string[] | null });
  const [editando, setEditando] = useState<CycleEnvironment | null>(null);
  const [salvando, setSalvando] = useState(false);
  const editavel = podeAjustar && SECTOR_ADJUSTABLE.includes(setor.status);
  const doms = nova.domain_codes ?? padrao;
  const nomeDominio = new Map((dominios.data ?? []).map((d) => [d.code, d.name]));
  const nomes = nova.quantidade > 1 ? nomesEmSerie(nova.name, nova.quantidade, nova.inicio) : nova.name.trim() ? [nova.name.trim()] : [];

  const incluir = async () => {
    if (nomes.length === 0) return;
    setSalvando(true);
    let feitas = 0;
    let itens = 0;
    try {
      for (const name of nomes) {
        const r = await saveEnvironment({ cycle_sector_id: setor.id, name, environment_type: nova.environment_type, domain_codes: doms });
        feitas += 1;
        itens = r.items?.inserted ? itens + r.items.inserted : itens;
      }
      toast.success(`${feitas} ${feitas === 1 ? "sala cadastrada" : "salas cadastradas"}`, {
        description: itens ? `${itens} itens novos na coleta` : "Os itens das salas são gerados quando a coleta abrir.",
      });
      setNova({ ...nova, name: "", quantidade: 1, inicio: 1 });
    } catch (e) {
      toast.error(feitas ? `${feitas} salas cadastradas; a seguinte falhou` : "Não foi possível cadastrar", { description: msg(e) });
    } finally {
      setSalvando(false);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    }
  };

  const salvarEdicao = async () => {
    if (!editando) return;
    setSalvando(true);
    try {
      const r = await saveEnvironment({ id: editando.id, name: editando.name, environment_type: editando.environment_type,
                                        domain_codes: editando.domain_codes ?? [], notes: editando.notes ?? null });
      toast.success("Sala atualizada", { description: r.items ? `${r.items.inserted} itens novos, ${r.removed_items} retirados` : undefined });
      setEditando(null);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível salvar a sala", { description: msg(e) });
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (s: CycleEnvironment) => {
    try {
      await removeEnvironment(s.id);
      toast.success(`${s.name} removida`);
      await qc.invalidateQueries({ queryKey: ["diag"] });
    } catch (e) {
      toast.error("Não foi possível remover", { description: msg(e) });
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => { setAberto(v); if (!v) setEditando(null); }}>
      <DialogTrigger asChild>
        {gatilho ?? <Button size="sm" variant="ghost" className="h-8 gap-1"><DoorOpen className="h-4 w-4" />Salas{salas.length > 0 && <Badge variant="secondary" className="h-5 px-1.5">{salas.length}</Badge>}</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Salas · {setor.name}</DialogTitle>
          <DialogDescription>
            Cada sala tem o próprio checklist, feito na coleta separado do geral do setor. Por padrão a sala confere
            estrutura física, controle de infecção, limpeza e resíduos.
          </DialogDescription>
        </DialogHeader>

        {salas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma sala cadastrada.</p> : (
          <ul className="divide-y rounded-lg border">
            {salas.map((s) => (
              <li key={s.id} className="space-y-2 px-3 py-2 text-sm">
                {editando?.id === s.id ? (
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input aria-label="Nome da sala" value={editando.name} onChange={(e) => setEditando({ ...editando, name: e.target.value })} />
                      <select aria-label="Tipo da sala" className={selectCls} value={editando.environment_type}
                        onChange={(e) => setEditando({ ...editando, environment_type: e.target.value })}>
                        {Object.entries(ENVIRONMENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                    <Dominios lista={dominios.data ?? []} valor={editando.domain_codes ?? []} onChange={(v) => setEditando({ ...editando, domain_codes: v })} />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditando(null)}>Cancelar</Button>
                      <Button size="sm" onClick={salvarEdicao} disabled={salvando || !editando.name.trim()}>Salvar sala</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <IconeSala tipo={s.environment_type} className="mt-0.5 h-5 w-5 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words font-medium leading-snug">{s.name}</span>
                        <Badge variant="outline" className="shrink-0 font-normal">{ENVIRONMENT_TYPES[s.environment_type] ?? s.environment_type}</Badge>
                      </div>
                      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground"
                        title={(s.domain_codes ?? []).map((d) => nomeDominio.get(d) ?? d).join(", ")}>
                        {(s.domain_codes ?? []).length
                          ? `${(s.domain_codes ?? []).length} ${(s.domain_codes ?? []).length === 1 ? "domínio" : "domínios"}: ${(s.domain_codes ?? []).join(" · ")}`
                          : "Sem domínios: edite para escolher o que avaliar nesta sala"}
                      </p>
                    </div>
                    {editavel && (
                      <div className="flex shrink-0 gap-1">
                        <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Editar ${s.name}`} onClick={() => setEditando(s)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Remover ${s.name}`} onClick={() => remover(s)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {editavel ? (
          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-medium">Cadastrar salas</p>
            <div className="space-y-1">
              <p className="text-xs font-medium">Tipo da sala</p>
              <TipoSalaPicker valor={nova.environment_type} onChange={(tipo) => setNova((n) => ({
                ...n, environment_type: tipo,
                name: !n.name.trim() || n.name.trim() === ENVIRONMENT_TYPES[n.environment_type] ? ENVIRONMENT_TYPES[tipo] ?? n.name : n.name,
              }))} />
            </div>
            <div className="grid grid-cols-[1fr_80px_80px] gap-2">
              <div className="space-y-1">
                <Label htmlFor="sala-nome" className="text-xs">{nova.quantidade > 1 ? "Nome base" : "Nome da sala"}</Label>
                <Input id="sala-nome" value={nova.name} placeholder={nova.quantidade > 1 ? "Leito" : "Leito 01"} onChange={(e) => setNova({ ...nova, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sala-qtd" className="text-xs">Quantas</Label>
                <Input id="sala-qtd" type="number" min={1} max={100} value={nova.quantidade}
                  onChange={(e) => setNova({ ...nova, quantidade: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sala-ini" className="text-xs">A partir de</Label>
                <Input id="sala-ini" type="number" min={1} value={nova.inicio} disabled={nova.quantidade < 2}
                  onChange={(e) => setNova({ ...nova, inicio: Math.max(1, Number(e.target.value) || 1) })} />
              </div>
            </div>
            {nomes.length > 1 && <p className="text-xs text-muted-foreground">Vai cadastrar: {nomes.slice(0, 4).join(", ")}{nomes.length > 4 ? ` … ${nomes.at(-1)}` : ""}</p>}
            <div className="space-y-1">
              <p className="text-xs font-medium">O que conferir nestas salas</p>
              <p className="text-[11px] text-muted-foreground">
                Cada sala tem checklist próprio, separado do geral do setor. Marque só o que muda de uma sala para outra;
                gestão, documentos e processos ficam no geral do setor.
              </p>
              {dominios.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dominios lista={dominios.data ?? []} valor={doms} onChange={(v) => setNova({ ...nova, domain_codes: v })} />}
            </div>
            <DialogFooter>
              <Button onClick={incluir} disabled={salvando || nomes.length === 0} className="gap-1.5">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {nomes.length > 1 ? `Cadastrar ${nomes.length} salas` : "Cadastrar sala"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {podeAjustar ? "O setor já foi enviado para revisão: as salas não mudam mais neste ciclo." : "Só quem gerencia o ciclo cadastra salas."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
