import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatTone = 'navy' | 'teal' | 'amber' | 'emerald' | 'red';

const TONE_ICON_CLASSES: Record<StatTone, string> = {
  navy: 'bg-slate-100 text-navy border-slate-200',
  teal: 'bg-teal-light text-teal border-teal/20',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
};

const TONE_ACTIVE_CLASSES: Record<StatTone, string> = {
  navy: 'border-navy ring-2 ring-navy/15',
  teal: 'border-teal ring-2 ring-teal/20',
  amber: 'border-amber-500 ring-2 ring-amber-200',
  emerald: 'border-emerald-600 ring-2 ring-emerald-200',
  red: 'border-red-600 ring-2 ring-red-200',
};

export interface StatCardProps {
  label: string;
  value: number | string;
  caption: string;
  icon: LucideIcon;
  tone?: StatTone;
  active?: boolean;
  onClick?: () => void;
}

export function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = 'navy',
  active = false,
  onClick,
}: StatCardProps) {
  const baseClass = cn(
    'flex w-full flex-col justify-between rounded-xl border bg-card p-4 text-left shadow-sm transition-all sm:p-5',
    active
      ? TONE_ACTIVE_CLASSES[tone]
      : 'border-border hover:border-teal/60 hover:shadow',
    onClick && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal'
  );

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground sm:text-[13px]">{label}</span>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:h-9 sm:w-9',
            TONE_ICON_CLASSES[tone]
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 space-y-0.5">
        <p className="text-2xl font-bold tracking-tight text-navy tabular-nums sm:text-3xl">
          {value}
        </p>
        <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{caption}</p>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
