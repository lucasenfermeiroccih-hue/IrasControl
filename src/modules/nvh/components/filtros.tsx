import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Linha de filtros; os campos se ajeitam na largura da tela. */
export const Filtros = ({ children, algum, limpar }: { children: ReactNode; algum?: boolean; limpar?: () => void }) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]" role="group" aria-label="Filtros">
    {children}{algum && limpar && <Button type="button" variant="ghost" onClick={limpar}><X className="mr-1 h-4 w-4" />Limpar filtros</Button>}
  </div>
);
