import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

export function Campo({ id, rotulo, erro, ajuda, children, className }: {
  id: string; rotulo: string; erro?: string | null; ajuda?: string; children: ReactNode; className?: string;
}) {
  return (
    <div className={className ?? "space-y-1.5"}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {ajuda && !erro && <p className="text-[11px] text-muted-foreground">{ajuda}</p>}
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}
