import type { ComplaintStatus } from '@/types/complaint';
import { cn } from '@/lib/utils';

const PROGRESS_META: Record<
  ComplaintStatus,
  { step: number; percent: number; label: string; barClass: string }
> = {
  SUBMITTED: { step: 1, percent: 18, label: 'Step 1 of 6 · Submitted', barClass: 'bg-slate-500' },
  VERIFIED: { step: 2, percent: 34, label: 'Step 2 of 6 · Verified', barClass: 'bg-navy' },
  ASSIGNED: { step: 3, percent: 52, label: 'Step 3 of 6 · Crew assigned', barClass: 'bg-teal' },
  IN_PROGRESS: { step: 4, percent: 72, label: 'Step 4 of 6 · Work in progress', barClass: 'bg-amber-600' },
  RESOLVED: { step: 5, percent: 88, label: 'Step 5 of 6 · Awaiting confirmation', barClass: 'bg-emerald-600' },
  CLOSED: { step: 6, percent: 100, label: 'Completed · Closed', barClass: 'bg-emerald-700' },
  REOPENED: { step: 2, percent: 40, label: 'Reopened · Pending reassignment', barClass: 'bg-red-600' },
  REJECTED: { step: 6, percent: 100, label: 'Closed · Rejected', barClass: 'bg-red-700' },
};

export function ComplaintProgress({ status, className }: { status: ComplaintStatus; className?: string }) {
  const meta = PROGRESS_META[status];

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{meta.label}</span>
        <span className="font-medium tabular-nums text-foreground">{meta.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={meta.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progress: ${meta.label}`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={cn('h-full rounded-full transition-all duration-300', meta.barClass)}
          style={{ width: `${meta.percent}%` }}
        />
      </div>
    </div>
  );
}
