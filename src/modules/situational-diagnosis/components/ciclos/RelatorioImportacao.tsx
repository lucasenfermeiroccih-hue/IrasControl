import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ImportReport } from "../../api";

const ENTIDADES: [keyof ImportReport, string][] = [
  ["domains", "Domínios"], ["sectors", "Setores sugeridos"], ["applicability_groups", "Grupos de aplicabilidade"], ["requirements", "Requisitos"],
];

/** Relatório da importação: inseridos/atualizados/ignorados e totais conferidos. */
export function RelatorioImportacao({ r }: { r: ImportReport }) {
  if (!r.ok) {
    return (
      <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/5 p-3 text-sm">
        <p className="flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300"><AlertTriangle className="h-4 w-4" />Importação recusada — nada foi gravado</p>
        <ul className="list-disc space-y-0.5 pl-5">{(r.errors ?? []).map((e, i) => <li key={i}>{e}</li>)}</ul>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-4 w-4" />{r.code} versão {r.version}: {r.template}{r.published ? " · publicado" : ""}
      </p>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr><th className="p-2">Entidade</th><th className="p-2 text-right">Inseridos</th><th className="p-2 text-right">Atualizados</th><th className="p-2 text-right">Ignorados</th></tr>
          </thead>
          <tbody>
            {ENTIDADES.map(([k, rotulo]) => {
              const v = r[k] as { inserted: number; updated: number; ignored: number } | undefined;
              return (
                <tr key={k} className="border-t"><td className="p-2">{rotulo}</td>
                  <td className="p-2 text-right font-mono">{v?.inserted ?? 0}</td><td className="p-2 text-right font-mono">{v?.updated ?? 0}</td>
                  <td className="p-2 text-right font-mono">{v?.ignored ?? 0}</td></tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {r.totals && (
        <p className="text-muted-foreground">
          Totais no modelo: {r.totals.domains} domínios · {r.totals.sectors} setores · {r.totals.requirements} requisitos ·{" "}
          {r.totals.applicability_groups} grupos · <strong className="text-foreground">{r.totals.sector_requirement_pairs}</strong> combinações setor × requisito.
        </p>
      )}
      <p className="text-xs text-muted-foreground">Importar de novo o mesmo arquivo não duplica nada (tudo aparece como ignorado).</p>
    </div>
  );
}
