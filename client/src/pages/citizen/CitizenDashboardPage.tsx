import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FilePlus2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { CitizenOverview } from '@/types/auth';
import {
  formatCategory,
  formatRelativeTime,
  type Complaint,
  type ComplaintStatus,
  type MapComplaint,
} from '@/types/complaint';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { StatCard } from '@/components/dashboard/StatCard';
import { ComplaintProgress } from '@/components/dashboard/ProgressBar';
import { MultiComplaintMap } from '@/components/ComplaintMap';
import { SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';

type CitizenFilter = 'ALL' | 'OPEN' | 'RESOLVED' | 'CLOSED';

const OPEN_STATUS_SET = new Set<ComplaintStatus>([
  'SUBMITTED',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'REOPENED',
]);

const FILTER_LABELS: Record<CitizenFilter, string> = {
  ALL: 'All complaints',
  OPEN: 'Open complaints',
  RESOLVED: 'Awaiting my confirmation',
  CLOSED: 'Closed complaints',
};

export function CitizenDashboardPage() {
  const { user } = useAuth();
  const { lastComplaintEvent } = useSocket();

  const [overview, setOverview] = useState<CitizenOverview | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [mapItems, setMapItems] = useState<MapComplaint[]>([]);
  const [activeFilter, setActiveFilter] = useState<CitizenFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, list, map] = await Promise.all([
        apiRequest<CitizenOverview>('/api/overview/citizen'),
        apiRequest<{ items: Complaint[] }>('/api/complaints?limit=25&sortBy=createdAt&sortOrder=desc'),
        apiRequest<{ items: MapComplaint[] }>('/api/complaints/map'),
      ]);
      setOverview(ov);
      setComplaints(list.items);
      setMapItems(map.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your dashboard.');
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

  const toggleFilter = (next: CitizenFilter) => {
    setActiveFilter((curr) => (curr === next ? 'ALL' : next));
  };

  const filteredComplaints = useMemo(() => {
    if (activeFilter === 'ALL') return complaints;
    if (activeFilter === 'OPEN') return complaints.filter((c) => OPEN_STATUS_SET.has(c.status));
    return complaints.filter((c) => c.status === activeFilter);
  }, [complaints, activeFilter]);

  const filteredMapItems = useMemo(() => {
    if (activeFilter === 'ALL') return mapItems;
    if (activeFilter === 'OPEN') return mapItems.filter((c) => OPEN_STATUS_SET.has(c.status));
    return mapItems.filter((c) => c.status === activeFilter);
  }, [mapItems, activeFilter]);

  const recentList = filteredComplaints.slice(0, 6);
  const counts = overview?.counts;

  return (
    <div className="space-y-6">
      {/* Greeting, Full Name, Today's Date + Quick Actions (Report Issue stays solely in top bar) */}
      <DashboardHeader
        name={user?.name ?? 'Citizen'}
        subtitle="Track your reported civic issues, SLA progress, and map locations in real time."
        quickActions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/citizen/complaints">View all complaints</Link>
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-20">
          <Spinner label="Loading citizen dashboard" />
          <span className="ml-3 text-sm text-muted-foreground">Loading your dashboard…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2 text-sm">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* Clickable Action Banner when resolved complaints await confirmation */}
          {counts && counts.awaitingConfirmation > 0 && activeFilter !== 'RESOLVED' && (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 text-sm text-amber-950">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  <strong>{counts.awaitingConfirmation}</strong> resolved complaint
                  {counts.awaitingConfirmation === 1 ? ' needs' : 's need'} your confirmation
                  (auto-closes after 7 days).
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="border-amber-400 bg-white text-amber-950 hover:bg-amber-100"
                onClick={() => setActiveFilter('RESOLVED')}
              >
                Show awaiting confirmation
              </Button>
            </div>
          )}

          {/* 4 Clickable Stat Cards — 2 per row on mobile, 4 per row on desktop */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              label="Total"
              value={counts?.total ?? 0}
              caption="All complaints filed"
              icon={ClipboardList}
              tone="navy"
              active={activeFilter === 'ALL'}
              onClick={() => setActiveFilter('ALL')}
            />
            <StatCard
              label="Open"
              value={counts?.open ?? 0}
              caption="Submitted to in progress"
              icon={Clock}
              tone="teal"
              active={activeFilter === 'OPEN'}
              onClick={() => toggleFilter('OPEN')}
            />
            <StatCard
              label="Awaiting my confirmation"
              value={counts?.awaitingConfirmation ?? 0}
              caption="Confirm fix or reopen (7d)"
              icon={CheckCircle2}
              tone="amber"
              active={activeFilter === 'RESOLVED'}
              onClick={() => toggleFilter('RESOLVED')}
            />
            <StatCard
              label="Closed"
              value={counts?.closed ?? 0}
              caption="Verified & completed"
              icon={ShieldCheck}
              tone="emerald"
              active={activeFilter === 'CLOSED'}
              onClick={() => toggleFilter('CLOSED')}
            />
          </div>

          {/* Below: Recent complaints with progress + Map */}
          <div className="grid gap-6 xl:grid-cols-5">
            {/* Recent Complaints with Progress */}
            <Card className="rounded-xl xl:col-span-3">
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b border-border pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base font-semibold text-navy">
                      Recent Complaints
                    </CardTitle>
                    {activeFilter !== 'ALL' && (
                      <Badge variant="teal" className="gap-1">
                        {FILTER_LABELS[activeFilter]}
                        <button
                          type="button"
                          onClick={() => setActiveFilter('ALL')}
                          aria-label="Clear filter"
                          className="ml-0.5 rounded-full hover:text-navy"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                  </div>
                  <CardDescription>
                    Live workflow progress across your {filteredComplaints.length} matching{' '}
                    {filteredComplaints.length === 1 ? 'report' : 'reports'}
                  </CardDescription>
                </div>
                {activeFilter !== 'ALL' && (
                  <Button variant="ghost" size="sm" onClick={() => setActiveFilter('ALL')}>
                    Clear filter
                  </Button>
                )}
              </CardHeader>

              <CardContent className="p-0">
                {recentList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                    <ClipboardList className="mb-3 h-9 w-9 text-muted-foreground/70" aria-hidden="true" />
                    <p className="text-sm font-semibold text-foreground">
                      {activeFilter === 'ALL'
                        ? 'No complaints reported yet'
                        : `No ${FILTER_LABELS[activeFilter].toLowerCase()}`}
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                      {activeFilter === 'ALL'
                        ? 'Use the Report Issue button in the top bar to pin a problem on the map and attach photos.'
                        : 'Select another stat card above or clear the filter to view your other reports.'}
                    </p>
                    {activeFilter === 'ALL' ? (
                      <Button asChild size="sm" className="mt-4">
                        <Link to="/citizen/report">
                          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                          Report your first issue
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => setActiveFilter('ALL')}
                      >
                        Show all complaints
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {recentList.map((item) => (
                      <Link
                        key={item.id}
                        to={`/citizen/complaints/${item.id}`}
                        className="block px-5 py-4 transition-colors hover:bg-muted/40"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-navy">
                                {item.trackingCode}
                              </span>
                              <StatusBadge status={item.status} />
                              <SlaBadge
                                dueAt={item.dueAt}
                                isOverdue={item.isOverdue}
                                status={item.status}
                              />
                            </div>
                            <div>
                              <p className="truncate text-sm font-semibold text-foreground">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {formatCategory(item.category)} &middot; {item.area} &middot;{' '}
                                {formatRelativeTime(item.createdAt)}
                                {item.assignedWorker
                                  ? ` · Assigned to ${item.assignedWorker.name}`
                                  : ''}
                              </p>
                            </div>
                            <ComplaintProgress status={item.status} className="max-w-lg pt-0.5" />
                          </div>
                          <ChevronRight
                            className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Citizen Map Panel */}
            <Card className="flex flex-col rounded-xl xl:col-span-2">
              <CardHeader className="border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-navy">
                  <MapPin className="h-4 w-4 text-teal" aria-hidden="true" />
                  My Issue Map
                </CardTitle>
                <CardDescription>
                  {filteredMapItems.length} pinned{' '}
                  {filteredMapItems.length === 1 ? 'location' : 'locations'} matching{' '}
                  {FILTER_LABELS[activeFilter].toLowerCase()}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col p-4">
                {filteredMapItems.length === 0 ? (
                  <div className="flex min-h-[300px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
                    <MapPin className="mb-2.5 h-8 w-8 text-muted-foreground/70" aria-hidden="true" />
                    <p className="text-sm font-medium text-foreground">No locations to display</p>
                    <p className="mt-1 max-w-[240px] text-xs text-muted-foreground">
                      Submitted complaints with map pins will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1">
                    <MultiComplaintMap
                      items={filteredMapItems}
                      getHref={(item) => `/citizen/complaints/${item.id}`}
                      height={420}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
