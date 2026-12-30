/** Peças pequenas usadas em todas as telas do NVH. */
import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, FileSpreadsheet, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { normalizar } from "../lib/sinan";
import type { Opcao } from "../types";

export const SELECT = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export function CampoForm({ rotulo, children, dica, className, para }: { rotulo: ReactNode; children: ReactNode; dica?: ReactNode; className?: string; para?: string }) {
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <Label htmlFor={para} className="text-xs font-medium">{rotulo}</Label>
      {children}
      {dica && <p className="text-[11px] text-muted-foreground">{dica}</p>}
    </div>
  );
}
/** Lista suspensa nativa: rápida mesmo com dezenas de campos na tela. */
export function Lista({ id, valor, opcoes, onChange, vazio = "Selecione", disabled, codigo }: {
  id?: string; valor: string | null | undefined; opcoes: readonly (Opcao | readonly [string, string])[]; onChange: (v: string) => void; vazio?: string; disabled?: boolean; codigo?: boolean;
}) {
  return (
    <select id={id} className={SELECT} value={valor ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{vazio}</option>
      {opcoes.map(([c, r]) => <option key={c} value={c}>{codigo ? `${c} · ${r}` : r}</option>)}
    </select>
  );
}
export function Texto({ id, valor, onChange, tipo = "text", disabled, lista, placeholder, inputMode }: {
  id?: string; valor: string | null | undefined; onChange: (v: string) => void; tipo?: string; disabled?: boolean; lista?: string; placeholder?: string; inputMode?: "numeric" | "tel";
}) {
  return <Input id={id} type={tipo} value={valor ?? ""} disabled={disabled} list={lista} placeholder={placeholder} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />;
}

export interface OpcaoBusca { valor: string; rotulo: string; detalhe?: string }
/** Lista suspensa com digitação (ficha do SINAN, paciente). */
export function Busca({ opcoes, valor, onChange, placeholder, vazio = "Nada encontrado", disabled, rodape }: {
  opcoes: OpcaoBusca[]; valor: string | null; onChange: (v: string) => void; placeholder: string; vazio?: string; disabled?: boolean; rodape?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const [q, setQ] = useState("");
  const achados = useMemo(() => {
    const t = normalizar(q).split(" ").filter(Boolean);
    return opcoes.filter((o) => { const n = normalizar(`${o.rotulo} ${o.detalhe ?? ""}`); return t.every((x) => n.includes(x)); }).slice(0, 80);
  }, [q, opcoes]);
  const atual = opcoes.find((o) => o.valor === valor);
  return (
    <Popover open={aberto} onOpenChange={(a) => { setAberto(a); if (!a) setQ(""); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={aberto} disabled={disabled} className="h-10 w-full justify-between font-normal">
          <span className={cn("truncate", !atual && "text-muted-foreground")}>{atual?.rotulo ?? placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,28rem)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={q} onValueChange={setQ} placeholder="Digite para buscar" />
          <CommandList>
            <CommandEmpty>{vazio}</CommandEmpty>
            {achados.map((o) => (
              <CommandItem key={o.valor} value={o.valor} onSelect={() => { onChange(o.valor); setAberto(false); }}>
                <Check className={cn("mr-2 h-4 w-4 shrink-0", o.valor === valor ? "opacity-100" : "opacity-0")} />
                <span className="min-w-0"><span className="block truncate">{o.rotulo}</span>{o.detalhe && <span className="block truncate text-xs text-muted-foreground">{o.detalhe}</span>}</span>
              </CommandItem>
            ))}
          </CommandList>
          {rodape && <div className="border-t p-2">{rodape}</div>}
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const TOM = {
  verde: "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", ambar: "border-amber-600/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  vermelho: "border-rose-600/40 bg-rose-500/10 text-rose-700 dark:text-rose-300", azul: "border-sky-600/40 bg-sky-500/10 text-sky-700 dark:text-sky-300", cinza: "bg-muted text-muted-foreground",
};
export const Selo = ({ tom, children }: { tom: keyof typeof TOM; children: ReactNode }) => <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", TOM[tom])}>{children}</span>;
export function Vazio({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed p-8 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground" /><p className="font-medium">{titulo}</p>
      {texto && <p className="max-w-md text-sm text-muted-foreground">{texto}</p>}{children}
    </div>
  );
}
export function Falha({ erro, tentar }: { erro: Error; tentar: () => void }) {
  return <Vazio titulo="Não foi possível carregar" texto={erro.message}><Button variant="outline" onClick={tentar}>Tentar de novo</Button></Vazio>;
}
export const VOLTA_LISTA = 200;
/** Mostra a lista em partes para não travar com milhares de linhas. */
export function useParcial<T>(itens: T[]) {
  const [n, setN] = useState(VOLTA_LISTA);
  return { visiveis: itens.slice(0, n), mais: itens.length > n ? <Button variant="ghost" className="w-full" onClick={() => setN(n + VOLTA_LISTA)}>Mostrar mais ({itens.length - n})</Button> : null };
}
export function EscolherXlsx({ nome, onArquivo, disabled }: { nome?: string; onArquivo: (f?: File) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 text-sm hover:bg-accent/50 focus-within:ring-2 focus-within:ring-ring", disabled && "pointer-events-none opacity-60")}>
      <FileSpreadsheet className="h-6 w-6 shrink-0 text-muted-foreground" /><span className="min-w-0 truncate">{nome || "Escolher a planilha (.xlsx)"}</span>
      <input type="file" className="sr-only" disabled={disabled} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => { onArquivo(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );
}
