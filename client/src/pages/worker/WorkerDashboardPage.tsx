import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Hammer,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { WorkerOverview } from '@/types/auth';
import type { Complaint } from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function WorkerDashboardPage() {
  const { user } = useAuth();
  const { lastComplaintEvent } = useSocket();
  const [overview, setOverview] = useState<WorkerOverview | null>(null);
  const [urgentTasks, setUrgentTasks] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, tasks] = await Promise.all([
        apiRequest<WorkerOverview>('/api/overview/worker'),
        apiRequest<{ items: Complaint[] }>('/api/complaints?sortBy=dueAt&sortOrder=asc&limit=6'),
      ]);
      setOverview(ov);
      setUrgentTasks(
        tasks.items.filter((t) => t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load worker summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastComplaintEvent) void loadData();
  }, [lastComplaintEvent, loadData]);

  const counts = overview?.counts;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="default" className="mb-2">
            Field Worker
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{user?.name}</h1>
          <p className="text-sm text-muted-foreground">
            {user?.department ?? 'Field Operations'} &middot; {user?.area ?? 'Assigned Zone'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-14">
          <Spinner label="Loading assigned tasks summary" />
          <span className="ml-3 text-sm text-muted-foreground">Loading your workload…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2 text-sm">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-700" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <ClipboardCheck className="h-3.5 w-3.5 text-navy" /> Assigned
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-1">
                <p className="text-2xl font-bold text-foreground">{counts?.assigned ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Hammer className="h-3.5 w-3.5 text-teal" /> In Progress
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-1">
                <p className="text-2xl font-bold text-foreground">{counts?.inProgress ?? 0}</p>
              </CardContent>
            </Card>
            <Card className={counts && counts.overdue > 0 ? 'border-red-300 bg-red-50/40' : ''}>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs text-red-800">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-700" /> Overdue
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-1">
                <p className="text-2xl font-bold text-red-800">{counts?.overdue ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" /> Resolved
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-1">
                <p className="text-2xl font-bold text-foreground">{counts?.resolved ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Bell className="h-3.5 w-3.5 text-navy" /> Unread Alerts
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-1">
                <p className="text-2xl font-bold text-foreground">
                  {counts?.unreadNotifications ?? 0}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle className="text-base">Priority Queue by Deadline</CardTitle>
                <CardDescription>Open assigned tasks requiring field action</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/worker/tasks">All tasks</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {urgentTasks.length === 0 ? (
                <div className="rounded-md border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  No open tasks assigned to you right now.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {urgentTasks.map((t) => (
                    <Link
                      key={t.id}
                      to={`/worker/complaints/${t.id}`}
                      className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-navy">
                            {t.trackingCode}
                          </span>
                          <StatusBadge status={t.status} />
                          <PriorityBadge priority={t.priority} />
                          <SlaBadge dueAt={t.dueAt} isOverdue={t.isOverdue} status={t.status} />
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-foreground">{t.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.address} ({t.area})
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
