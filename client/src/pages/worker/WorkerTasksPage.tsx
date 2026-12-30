import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronRight, ClipboardCheck, MapPin } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import {
  formatCategory,
  formatDateTime,
  type Complaint,
  type ComplaintStatus,
} from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

const TABS: Array<{ value: ComplaintStatus | ''; label: string }> = [
  { value: '', label: 'All Tasks' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
];

export function WorkerTasksPage() {
  const { lastComplaintEvent } = useSocket();
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [items, setItems] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        sortBy: 'dueAt',
        sortOrder: 'asc',
        limit: '50',
      });
      if (status) params.set('status', status);
      const data = await apiRequest<{ items: Complaint[] }>(
        `/api/complaints?${params.toString()}`
      );
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (lastComplaintEvent) void loadTasks();
  }, [lastComplaintEvent, loadTasks]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Tasks</h1>
        <p className="text-sm text-muted-foreground">
          Sorted by SLA deadline so urgent repairs stay on top.
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setStatus(tab.value)}
            className={cn(
              'whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              status === tab.value
                ? 'border-teal bg-teal text-white'
                : 'border-border bg-card text-foreground hover:bg-muted'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-14">
          <Spinner label="Loading worker tasks" />
          <span className="ml-3 text-sm text-muted-foreground">Loading assigned tasks…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadTasks()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <ClipboardCheck className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No tasks in this view</p>
            <p className="mt-1 text-xs text-muted-foreground">
              New assignments from dispatch appear here automatically.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Link key={item.id} to={`/worker/complaints/${item.id}`} className="block">
              <Card
                className={cn(
                  'transition-colors hover:border-teal',
                  item.isOverdue && 'border-l-4 border-l-red-600'
                )}
              >
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-navy">
                        {item.trackingCode}
                      </span>
                      <StatusBadge status={item.status} />
                      <PriorityBadge priority={item.priority} />
                      <SlaBadge
                        dueAt={item.dueAt}
                        isOverdue={item.isOverdue}
                        status={item.status}
                      />
                    </div>
                    <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
                      {item.title}
                    </h2>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-teal" />
                        {item.address} ({item.area})
                      </span>
                      <span>&middot; {formatCategory(item.category)}</span>
                      {item.dueAt && <span>&middot; Due {formatDateTime(item.dueAt)}</span>}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
