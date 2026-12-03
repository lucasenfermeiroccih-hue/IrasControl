import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CYCLE_STATUS_LABEL, PRIORITY_INFO, RESPONSE_STATE_LABEL, SECTOR_STATUS_LABEL, STATUS_INFO,
  type Priority, type ResponseStatus,
} from "../constants";

const COR_STATUS: Record<ResponseStatus, string> = {
  C: "bg-emerald-600 text-white", PC: "bg-amber-500 text-amber-950", NC: "bg-rose-600 text-white",
  NA: "bg-slate-400 text-white", NO: "bg-violet-600 text-white",
};

export function StatusBadge({ status, className }: { status: ResponseStatus | null | undefined; className?: string }) {
  if (!status) return <Badge variant="outline" className={cn("font-mono", className)}>—</Badge>;
  return (
    <Badge className={cn("border-0 font-mono", COR_STATUS[status], className)} title={STATUS_INFO[status].label}>
      {status}
    </Badge>
  );
}

export function PriorityBadge({ priority, className }: { priority: Priority | null | undefined; className?: string }) {
  if (!priority) return null;
  return (
    <Badge className={cn("border-0 font-mono", PRIORITY_INFO[priority].classe, className)} title={PRIORITY_INFO[priority].descricao}>
      {priority}
    </Badge>
  );
}

const COR_CICLO: Record<string, string> = {
  draft: "bg-muted text-muted-foreground", planned: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100",
  in_progress: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100",
  technical_review: "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100",
  sector_validation: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  action_planning: "bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100",
  closed: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100", archived: "bg-slate-100 text-slate-500",
};
export function CycleStatusBadge({ status }: { status: string }) {
  return <Badge className={cn("border-0", COR_CICLO[status])}>{CYCLE_STATUS_LABEL[status] ?? status}</Badge>;
}

const COR_SETOR: Record<string, string> = {
  not_started: "bg-muted text-muted-foreground", collecting: COR_CICLO.in_progress, evidence_pending: COR_CICLO.sector_validation,
  review_pending: COR_CICLO.technical_review, returned: "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100",
  manager_validation: COR_CICLO.action_planning, validated: "bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-100",
  closed: COR_CICLO.closed,
};
export function SectorStatusBadge({ status }: { status: string }) {
  return <Badge className={cn("border-0", COR_SETOR[status])}>{SECTOR_STATUS_LABEL[status] ?? status}</Badge>;
}

export function StateBadge({ state }: { state: string }) {
  return <Badge variant="outline" className="text-[11px]">{RESPONSE_STATE_LABEL[state] ?? state}</Badge>;
}
