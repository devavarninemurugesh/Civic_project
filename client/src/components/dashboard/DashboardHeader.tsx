import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardHeader({
  name,
  subtitle,
  quickActions,
}: {
  name: string;
  subtitle?: string;
  quickActions?: ReactNode;
}) {
  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const formattedDate = now.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Calendar className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
          <span>{formattedDate}</span>
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-navy sm:text-[26px]">
          {greeting}, {name}
        </h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>

      {quickActions && (
        <div className="flex flex-wrap items-center gap-2">{quickActions}</div>
      )}
    </div>
  );
}
