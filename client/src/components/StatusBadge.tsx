import { AlertTriangle, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  formatDeadlineLabel,
  formatStatus,
  type ComplaintStatus,
  type Priority,
} from '@/types/complaint';

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case 'SUBMITTED':
      return <Badge variant="secondary">{formatStatus(status)}</Badge>;
    case 'VERIFIED':
      return <Badge variant="default">{formatStatus(status)}</Badge>;
    case 'ASSIGNED':
      return <Badge variant="teal">{formatStatus(status)}</Badge>;
    case 'IN_PROGRESS':
      return <Badge variant="warning">{formatStatus(status)}</Badge>;
    case 'RESOLVED':
      return <Badge variant="success">{formatStatus(status)}</Badge>;
    case 'CLOSED':
      return <Badge variant="outline">{formatStatus(status)}</Badge>;
    case 'REOPENED':
      return <Badge variant="destructive">{formatStatus(status)}</Badge>;
    case 'REJECTED':
      return <Badge variant="destructive">{formatStatus(status)}</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export function PriorityBadge({ priority }: { priority: Priority | null }) {
  if (!priority) {
    return <span className="text-xs text-muted-foreground">Unset</span>;
  }
  switch (priority) {
    case 'HIGH':
      return <Badge variant="destructive">High (24h)</Badge>;
    case 'MEDIUM':
      return <Badge variant="warning">Medium (72h)</Badge>;
    case 'LOW':
      return <Badge variant="secondary">Low (7d)</Badge>;
  }
}

export function SlaBadge({
  dueAt,
  isOverdue,
  status,
}: {
  dueAt: string | null;
  isOverdue: boolean;
  status: ComplaintStatus;
}) {
  if (!dueAt || status === 'CLOSED' || status === 'REJECTED' || status === 'RESOLVED') {
    return null;
  }
  const label = formatDeadlineLabel(dueAt, isOverdue);
  if (isOverdue) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
      <Clock className="h-3 w-3 text-teal" aria-hidden="true" />
      {label}
    </span>
  );
}
