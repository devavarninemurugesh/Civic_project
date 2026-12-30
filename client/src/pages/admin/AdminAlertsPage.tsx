import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, Play, RefreshCw } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import { formatCategory, formatDateTime, type Complaint } from '@/types/complaint';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/use-toast';

export function AdminAlertsPage() {
  const { lastComplaintEvent } = useSocket();
  const [items, setItems] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runningScan, setRunningScan] = useState(false);

  const loadOverdue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ items: Complaint[] }>('/api/admin/overdue');
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overdue complaints.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverdue();
  }, [loadOverdue]);

  useEffect(() => {
    if (lastComplaintEvent) void loadOverdue();
  }, [lastComplaintEvent, loadOverdue]);

  const runMaintenance = async () => {
    setRunningScan(true);
    try {
      const res = await apiRequest<{ overdueAlertedCount: number; autoClosedCount: number }>(
        '/api/admin/maintenance/run',
        { method: 'POST' }
      );
      toast({
        variant: 'success',
        title: 'SLA check completed',
        description: `New overdue alerts: ${res.overdueAlertedCount} · Auto-closed (7d+): ${res.autoClosedCount}`,
      });
      await loadOverdue();
    } catch {
      toast({ variant: 'destructive', title: 'Could not run SLA maintenance check' });
    } finally {
      setRunningScan(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Overdue Alerts</h1>
          <p className="text-sm text-muted-foreground">
            Open complaints past their SLA deadline. Admins are alerted once per deadline cycle.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/admin/notifications">
              <Bell className="h-4 w-4" /> All Notifications
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void loadOverdue()} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button size="sm" onClick={() => void runMaintenance()} disabled={runningScan}>
            <Play className="h-4 w-4" />
            {runningScan ? 'Checking…' : 'Run SLA Check Now'}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16">
          <Spinner label="Loading overdue complaints" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadOverdue()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <CheckCircle2 className="mb-3 h-8 w-8 text-emerald-700" />
            <p className="text-sm font-medium text-foreground">Zero overdue complaints</p>
            <p className="mt-1 text-xs text-muted-foreground">
              All open verified complaints are currently within their SLA window.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="border-l-4 border-l-red-600">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy">
                      {item.trackingCode}
                    </span>
                    <StatusBadge status={item.status} />
                    <PriorityBadge priority={item.priority} />
                    <Badge variant="destructive" className="gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      {item.overdueHours ?? 0}h overdue
                    </Badge>
                    {item.overdueAlertSentAt && <Badge variant="outline">Alert sent</Badge>}
                  </div>
                  <p className="text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatCategory(item.category)} &middot; {item.area} &middot; Due{' '}
                    {formatDateTime(item.dueAt)} &middot; Assigned:{' '}
                    {item.assignedWorker?.name ?? 'Unassigned'}
                  </p>
                </div>
                <Button size="sm" asChild>
                  <Link to={`/admin/complaints/${item.id}`}>Open Ticket</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
