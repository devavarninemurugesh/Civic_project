import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronRight, ClipboardList, FilePlus2, Search } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import {
  formatCategory,
  formatRelativeTime,
  STATUS_OPTIONS,
  type Complaint,
  type ComplaintStatus,
  type Pagination,
} from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';

export function MyComplaintsPage() {
  const { lastComplaintEvent } = useSocket();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<Complaint[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [status, setStatus] = useState<ComplaintStatus | ''>(
    (searchParams.get('status') as ComplaintStatus) || ''
  );
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qSearch = searchParams.get('search') ?? '';
    const qStatus = (searchParams.get('status') as ComplaintStatus) || '';
    setSearch(qSearch);
    setStatus(qStatus);
    setPage(1);
  }, [searchParams]);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '10');
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);

      const data = await apiRequest<{ items: Complaint[]; pagination: Pagination }>(
        `/api/complaints?${params.toString()}`
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  useEffect(() => {
    if (lastComplaintEvent) void loadComplaints();
  }, [lastComplaintEvent, loadComplaints]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Complaints</h1>
          <p className="text-sm text-muted-foreground">
            Track status updates, SLA deadlines, and confirm completed repairs.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by tracking code, title, or area…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ComplaintStatus | '');
            setPage(1);
          }}
          className="h-10 rounded-md border border-input bg-card px-3 text-sm text-foreground sm:w-48"
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-14">
          <Spinner label="Loading complaints" />
          <span className="ml-3 text-sm text-muted-foreground">Loading your complaints…</span>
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
          <Button variant="outline" size="sm" onClick={() => void loadComplaints()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <ClipboardList className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No complaints found</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {search || status
                ? 'Try clearing your search or status filter.'
                : 'Spot a pothole, broken streetlight, or water leak? Submit your first report now.'}
            </p>
            {!search && !status && (
              <Button asChild className="mt-4" size="sm">
                <Link to="/citizen/report">
                  <FilePlus2 className="h-4 w-4" /> Report your first issue
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Link key={item.id} to={`/citizen/complaints/${item.id}`} className="block">
              <Card
                className={
                  item.status === 'RESOLVED'
                    ? 'border-emerald-300 transition-colors hover:border-teal'
                    : 'transition-colors hover:border-teal'
                }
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
                      {item.status === 'RESOLVED' && (
                        <Badge variant="success">Action needed: confirm fix</Badge>
                      )}
                    </div>
                    <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
                      {item.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {formatCategory(item.category)} &middot; {item.area} &middot;{' '}
                      {formatRelativeTime(item.createdAt)}
                      {item.assignedWorker ? ` · Assigned to ${item.assignedWorker.name}` : ''}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          ))}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <p className="text-xs text-muted-foreground">
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
