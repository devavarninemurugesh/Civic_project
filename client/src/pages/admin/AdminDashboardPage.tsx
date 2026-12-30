import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Map,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { AdminOverview } from '@/types/auth';
import { formatCategory, formatRelativeTime, type Complaint } from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function AdminDashboardPage() {
  const { lastComplaintEvent } = useSocket();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [pending, setPending] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, queue] = await Promise.all([
        apiRequest<AdminOverview>('/api/overview/admin'),
        apiRequest<{ items: Complaint[] }>('/api/complaints?limit=6&sortBy=createdAt&sortOrder=desc'),
      ]);
      setOverview(ov);
      setPending(queue.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin overview.');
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Command Center</h1>
          <p className="text-sm text-muted-foreground">
            Live municipal complaint triage, SLA monitoring, and field crew allocation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link to="/admin/queue">Open Queue</Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16">
          <Spinner label="Loading system overview" />
          <span className="ml-3 text-sm text-muted-foreground">Fetching live database counts…</span>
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
          {counts && counts.overdueComplaints > 0 && (
            <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-300 bg-red-50 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 text-sm text-red-900">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
                <span>
                  <strong>{counts.overdueComplaints}</strong> open complaint
                  {counts.overdueComplaints === 1 ? ' is' : 's are'} past the SLA deadline.
                </span>
              </div>
              <Button variant="destructive" size="sm" asChild>
                <Link to="/admin/alerts">Review overdue alerts</Link>
              </Button>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide">
                  Total Complaints
                  <ClipboardList className="h-4 w-4 text-navy" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{counts?.totalComplaints ?? 0}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {counts?.openComplaints ?? 0} currently open
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide">
                  Pending Verification
                  <Clock className="h-4 w-4 text-teal" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">
                  {counts?.pendingVerification ?? 0}
                </p>
                <Link to="/admin/queue?status=SUBMITTED" className="mt-1 inline-block text-xs font-medium text-teal hover:underline">
                  Triage now &rarr;
                </Link>
              </CardContent>
            </Card>
            <Card className={counts && counts.overdueComplaints > 0 ? 'border-red-300 bg-red-50/40' : ''}>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-red-800">
                  Overdue Open
                  <AlertTriangle className="h-4 w-4 text-red-700" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-red-800">{counts?.overdueComplaints ?? 0}</p>
                <Link to="/admin/alerts" className="mt-1 inline-block text-xs font-medium text-red-800 hover:underline">
                  View overdue &rarr;
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide">
                  Reopened Cases
                  <RotateCcw className="h-4 w-4 text-amber-700" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">
                  {counts?.reopenedComplaints ?? 0}
                </p>
                <Link to="/admin/queue?status=REOPENED" className="mt-1 inline-block text-xs font-medium text-teal hover:underline">
                  Reassign &rarr;
                </Link>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="text-base">Latest Incoming Complaints</CardTitle>
                  <CardDescription>Click any ticket to verify, assign, or reject</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/admin/queue">Full queue</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-border">
                  {pending.map((item) => (
                    <Link
                      key={item.id}
                      to={`/admin/complaints/${item.id}`}
                      className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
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
                        <p className="mt-1 truncate text-sm font-medium text-foreground">
                          {item.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatCategory(item.category)} &middot; {item.area} &middot;{' '}
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Operations Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-teal" /> Resolved
                    </span>
                    <span className="font-semibold">{counts?.resolvedComplaints ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <ShieldCheck className="h-4 w-4 text-emerald-700" /> Closed
                    </span>
                    <span className="font-semibold">{counts?.closedComplaints ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Users className="h-4 w-4 text-navy" /> Active Citizens
                    </span>
                    <span className="font-semibold">{counts?.citizenCount ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Wrench className="h-4 w-4 text-teal" /> Active Workers
                    </span>
                    <Badge variant="teal">{counts?.workerCount ?? 0}</Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <Button variant="outline" size="sm" asChild className="justify-start">
                    <Link to="/admin/map">
                      <Map className="h-4 w-4 text-teal" /> Open Issue Map
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild className="justify-start">
                    <Link to="/admin/workers">
                      <Users className="h-4 w-4 text-teal" /> Manage Workers &amp; Workload
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild className="justify-start">
                    <Link to="/admin/analytics">
                      <BarChart3 className="h-4 w-4 text-teal" /> View SLA Analytics
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
