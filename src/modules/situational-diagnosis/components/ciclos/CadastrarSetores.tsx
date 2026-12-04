import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { listTemplateSectors } from "../../api";
import { addCycleSectors, type NovoSetor } from "../../api-estrutura";
import type { CycleSector } from "../../types";

const msg = (e: unknown) => (e as Error)?.message ?? String(e);
const CLASSES = ["Crítica", "Semicrítica", "Não crítica", "Técnica", "Administrativa", "Externa"];

/** Botão "Cadastrar setores": inclui setores do modelo ou próprios num ciclo já criado. */
export function CadastrarSetores({ cycleId, templateId, status, existentes }: {
  cycleId: string; templateId: string; status: string; existentes: CycleSector[];
}) {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const vazio = { code: "", name: "", macrogroup: "", environmental_class: "", reference_code: "" };
  const [proprio, setProprio] = useState(vazio);
  const [salvando, setSalvando] = useState(false);
  const modelo = useQuery({ queryKey: ["diag", "template-sectors", templateId], queryFn: () => listTemplateSectors(templateId),
                            enabled: aberto && !!templateId });

  const codigos = useMemo(() => new Set(existentes.map((s) => s.code)), [existentes]);
  const disponiveis = useMemo(() => (modelo.data ?? []).filter((s) => !codigos.has(s.code)), [modelo.data, codigos]);
  const grupos = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const m = new Map<string, typeof disponiveis>();
    for (const s of disponiveis) {
      if (t && !`${s.name} ${s.code} ${s.macrogroup ?? ""}`.toLowerCase().includes(t)) continue;
      const g = s.macrogroup ?? "Sem macrogrupo";
      m.set(g, [...(m.get(g) ?? []), s]);
    }
    return [...m.entries()];
  }, [disponiveis, busca]);
  const macrogrupos = useMemo(() => [...new Set((modelo.data ?? []).map((s) => s.macrogroup).filter(Boolean))] as string[], [modelo.data]);

  const alternar = (code: string, v: boolean) => setMarcados((s) => { const n = new Set(s); if (v) n.add(code); else n.delete(code); return n; });
  const alternarGrupo = (codes: string[], v: boolean) => setMarcados((s) => {
    const n = new Set(s); codes.forEach((c) => (v ? n.add(c) : n.delete(c))); return n;
  });

  const enviar = async (setores: NovoSetor[]) => {
    setSalvando(true);
    try {
      const r = await addCycleSectors(cycleId, setores);
      toast.success(`${r.added} ${r.added === 1 ? "setor incluído" : "setores incluídos"}`, {
        description: r.items ? `${r.items.inserted} itens novos na coleta (${r.items.total_items} no ciclo)` : "Os itens são gerados quando a coleta abrir.",
      });
      setMarcados(new Set()); setProprio(vazio);
      await qc.invalidateQueries({ queryKey: ["diag"] });
      setAberto(false);
    } catch (e) {
      toast.error("Não foi possível incluir", { description: msg(e) });
    } finally {
      setSalvando(false);
    }
  };

  const doModelo = () => enviar(disponiveis.filter((s) => marcados.has(s.code)).map((s) => ({
    code: s.code, name: s.name, macrogroup: s.macrogroup, environmental_class: s.environmental_class, tags: s.tags,
  })));
  const codigoProprio = proprio.code.trim().toUpperCase().replace(/\s+/g, "_");
  const proprioInvalido = !codigoProprio || !proprio.name.trim() || codigos.has(codigoProprio) || !proprio.reference_code;
  const referencia = (modelo.data ?? []).find((s) => s.code === proprio.reference_code);
  const doProprio = () => enviar([{
    code: codigoProprio, name: proprio.name.trim(), reference_code: proprio.reference_code || null,
    macrogroup: proprio.macrogroup || referencia?.macrogroup || null,
    environmental_class: proprio.environmental_class || referencia?.environmental_class || null,
  }]);

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5"><Plus className="h-4 w-4" />Cadastrar setores</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cadastrar setores no ciclo</DialogTitle>
          <DialogDescription>
            {status === "in_progress"
              ? "A coleta já está aberta: os itens dos setores incluídos são gerados na hora."
              : "Os itens dos setores são gerados quando a coleta abrir."}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="modelo">
          <TabsList className="w-full">
            <TabsTrigger value="modelo" className="flex-1">Do modelo</TabsTrigger>
            <TabsTrigger value="proprio" className="flex-1">Setor próprio</TabsTrigger>
          </TabsList>

          <TabsContent value="modelo" className="space-y-3">
            <Input placeholder="Buscar setor" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar setor" />
            {modelo.isLoading ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
              : disponiveis.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Todos os setores do modelo já estão no ciclo.</p>
              : (
                <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
                  {grupos.map(([grupo, setores]) => {
                    const codes = setores.map((s) => s.code);
                    const todos = codes.every((c) => marcados.has(c));
                    return (
                      <fieldset key={grupo} className="rounded-lg border p-2">
                        <legend className="px-1 text-xs font-medium text-muted-foreground">{grupo}</legend>
                        <label className="flex items-center gap-2 px-1 py-1 text-xs font-medium">
                          <Checkbox checked={todos} onCheckedChange={(v) => alternarGrupo(codes, v === true)} />Marcar todos ({setores.length})
                        </label>
                        <div className="grid gap-1 sm:grid-cols-2">
                          {setores.map((s) => (
                            <label key={s.code} className="flex items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-muted/50">
                              <Checkbox checked={marcados.has(s.code)} onCheckedChange={(v) => alternar(s.code, v === true)} />
                              <span className="min-w-0 flex-1 truncate">{s.name}</span>
                              <span className="font-mono text-[11px] text-muted-foreground">{s.code}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
              )}
            <DialogFooter>
              <Button disabled={salvando || marcados.size === 0} onClick={doModelo} className="gap-1.5">
                {salvando && <Loader2 className="h-4 w-4 animate-spin" />}Incluir {marcados.size || ""} {marcados.size === 1 ? "setor" : "setores"}
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="proprio" className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ns-nome">Nome do setor</Label>
                <Input id="ns-nome" value={proprio.name} onChange={(e) => setProprio({ ...proprio, name: e.target.value })} placeholder="Ex.: Hemodiálise" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ns-codigo">Código</Label>
                <Input id="ns-codigo" value={proprio.code} onChange={(e) => setProprio({ ...proprio, code: e.target.value })} placeholder="Ex.: HEMODIAL" />
                {codigos.has(codigoProprio) && <p className="text-xs text-destructive">Já existe um setor com esse código.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ns-macro">Macrogrupo</Label>
                <Input id="ns-macro" list="ns-macros" value={proprio.macrogroup} onChange={(e) => setProprio({ ...proprio, macrogroup: e.target.value })} />
                <datalist id="ns-macros">{macrogrupos.map((m) => <option key={m} value={m} />)}</datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ns-classe">Classe ambiental</Label>
                <Input id="ns-classe" list="ns-classes" value={proprio.environmental_class} onChange={(e) => setProprio({ ...proprio, environmental_class: e.target.value })} />
                <datalist id="ns-classes">{CLASSES.map((m) => <option key={m} value={m} />)}</datalist>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ns-ref">Avaliar com os requisitos de</Label>
              <select id="ns-ref" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={proprio.reference_code} onChange={(e) => setProprio({ ...proprio, reference_code: e.target.value })}>
                <option value="">Escolha um setor do modelo</option>
                {(modelo.data ?? []).map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
              </select>
              <p className="text-xs text-muted-foreground">
                No modelo HGNI cada requisito vale para setores específicos. Escolha o setor do modelo mais parecido
                (ex.: Hemodiálise → UTI 1). Sem essa escolha, o setor fica sem itens do modelo.
              </p>
            </div>
            <DialogFooter>
              <Button disabled={salvando || proprioInvalido} onClick={doProprio} className="gap-1.5">
                {salvando && <Loader2 className="h-4 w-4 animate-spin" />}Incluir setor
              </Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
