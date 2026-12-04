import {
  Armchair, Bath, BedDouble, BedSingle, Briefcase, ClipboardList, Coffee, DoorOpen, MoveHorizontal, Package, Recycle,
  Shirt, ShieldAlert, ShowerHead, SprayCan, Stethoscope, Syringe, Trees, Wrench, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ENVIRONMENT_TYPES } from "../../constants";

/** Ícone de cada tipo de sala. */
const ICONES: Record<string, LucideIcon> = {
  leito: BedSingle, enfermaria: BedDouble, posto: ClipboardList, expurgo: Recycle, dml: SprayCan, isolamento: ShieldAlert,
  deposito: Package, banheiro: Bath, sala_procedimento: Syringe, sala_tecnica: Wrench, consultorio: Stethoscope,
  sala_espera: Armchair, copa: Coffee, rouparia: Shirt, vestiario: ShowerHead, corredor: MoveHorizontal,
  area_externa: Trees, administrativo: Briefcase, outro: DoorOpen,
};

export function IconeSala({ tipo, className }: { tipo: string; className?: string }) {
  const Icone = ICONES[tipo] ?? DoorOpen;
  return <Icone className={cn("h-4 w-4 shrink-0", className)} aria-hidden />;
}

/** Escolha do tipo de sala por ícones (botões grandes, bons para o celular). */
export function TipoSalaPicker({ valor, onChange }: { valor: string; onChange: (tipo: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Tipo da sala" className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
      {Object.entries(ENVIRONMENT_TYPES).map(([tipo, rotulo]) => (
        <button key={tipo} type="button" role="radio" aria-checked={valor === tipo} onClick={() => onChange(tipo)}
          className={cn(
            "flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center text-[11px] leading-tight transition-colors",
            valor === tipo ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted/60",
          )}>
          <IconeSala tipo={tipo} className="h-5 w-5" />
          {rotulo}
        </button>
      ))}
    </div>
  );
}
