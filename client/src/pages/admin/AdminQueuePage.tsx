import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowUpDown, RotateCcw, Search } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import {
  CATEGORY_OPTIONS,
  formatCategory,
  formatDateTime,
  STATUS_OPTIONS,
  type Complaint,
  type ComplaintCategory,
  type ComplaintStatus,
  type Pagination,
  type Priority,
} from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

export function AdminQueuePage() {
  const { lastComplaintEvent } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [status, setStatus] = useState<ComplaintStatus | ''>(
    (searchParams.get('status') as ComplaintStatus) || ''
  );
  const [priority, setPriority] = useState<Priority | ''>('');
  const [category, setCategory] = useState<ComplaintCategory | ''>('');
  const [area, setArea] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get('overdue') === 'true');
  const [sortBy, setSortBy] = useState<'createdAt' | 'dueAt' | 'priority'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [areas, setAreas] = useState<string[]>([]);
  const [items, setItems] = useState<Complaint[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<{ areas: string[] }>('/api/complaints/areas')
      .then((res) => setAreas(res.areas))
      .catch(() => setAreas([]));
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '12');
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (category) params.set('category', category);
      if (area) params.set('area', area);
      if (overdueOnly) params.set('overdue', 'true');

      const data = await apiRequest<{ items: Complaint[]; pagination: Pagination }>(
        `/api/complaints?${params.toString()}`
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load complaint queue.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, search, status, priority, category, area, overdueOnly]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (lastComplaintEvent) void loadQueue();
  }, [lastComplaintEvent, loadQueue]);

  const resetFilters = () => {
    setSearch('');
    setStatus('');
    setPriority('');
    setCategory('');
    setArea('');
    setOverdueOnly(false);
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Complaint Queue</h1>
          <p className="text-sm text-muted-foreground">
            Search, filter, sort, verify, assign, and reject municipal complaints.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={resetFilters}>
          <RotateCcw className="h-4 w-4" /> Reset filters
        </Button>
      </div>

      {/* Filter toolbar */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search code, title, address…"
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
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value as Priority | '');
              setPage(1);
            }}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">All priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ComplaintCategory | '');
              setPage(1);
            }}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">All categories</option>
            {CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by area"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-6">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-input accent-teal"
              />
              Overdue only
            </label>

            <div className="ml-auto flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Sort by:</span>
              <select
                aria-label="Sort field"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'createdAt' | 'dueAt' | 'priority')}
                className="h-8 rounded-md border border-input bg-card px-2 text-xs"
              >
                <option value="createdAt">Created Date</option>
                <option value="dueAt">SLA Deadline</option>
                <option value="priority">Priority</option>
              </select>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sortOrder === 'asc' ? 'Asc' : 'Desc'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16">
          <Spinner label="Loading complaint queue" />
          <span className="ml-3 text-sm text-muted-foreground">Loading queue…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadQueue()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            No complaints match your current filters.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Category / Area</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority / SLA</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className={
                      item.isOverdue
                        ? 'bg-red-50/35 hover:bg-red-50/60'
                        : 'hover:bg-muted/35'
                    }
                  >
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-navy">
                        {item.trackingCode}
                      </p>
                      <p className="max-w-xs truncate font-medium text-foreground">{item.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-foreground">{formatCategory(item.category)}</p>
                      <p className="text-muted-foreground">{item.area}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="space-y-1 px-4 py-3">
                      <div>
                        <PriorityBadge priority={item.priority} />
                      </div>
                      <div>
                        <SlaBadge
                          dueAt={item.dueAt}
                          isOverdue={item.isOverdue}
                          status={item.status}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {item.assignedWorker?.name ?? (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" asChild>
                        <Link to={`/admin/complaints/${item.id}`}>Manage</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total records)
            </span>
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
        </>
      )}
    </div>
  );
}
