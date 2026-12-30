import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import { STATUS_OPTIONS, type ComplaintStatus, type MapComplaint } from '@/types/complaint';
import { MultiComplaintMap } from '@/components/ComplaintMap';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

export function AdminMapPage() {
  const { lastComplaintEvent } = useSocket();
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [items, setItems] = useState<MapComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const data = await apiRequest<{ items: MapComplaint[] }>(`/api/complaints/map${qs}`);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load issue map.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadMap();
  }, [loadMap]);

  useEffect(() => {
    if (lastComplaintEvent) void loadMap();
  }, [lastComplaintEvent, loadMap]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">City Issue Map</h1>
          <p className="text-sm text-muted-foreground">
            Geographic view of {items.length} complaint{items.length === 1 ? '' : 's'} using
            OpenStreetMap.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter map by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ComplaintStatus | '')}
            className="h-9 rounded-md border border-input bg-card px-3 text-xs"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => void loadMap()} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#475569]" /> Submitted
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#172B4D]" /> Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#12766F]" /> Assigned
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#B45309]" /> In Progress
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#047857]" /> Resolved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" /> Overdue / Reopened
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-24">
          <Spinner label="Loading map markers" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadMap()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            No complaints match the selected filter.
          </CardContent>
        </Card>
      ) : (
        <MultiComplaintMap
          items={items}
          getHref={(item) => `/admin/complaints/${item.id}`}
          height={540}
        />
      )}
    </div>
  );
}
