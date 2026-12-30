import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Bell, CheckCheck, ClipboardCheck, Info, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import { formatRelativeTime, getDetailPath, type NotificationItem } from '@/types/complaint';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

export function NotificationsPage() {
  const { user } = useAuth();
  const { setUnreadCount, lastNotification } = useSocket();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/api/notifications'
      );
      setItems(data.items);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [setUnreadCount]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!lastNotification) return;
    setItems((prev) => {
      if (prev.some((n) => n.id === lastNotification.id)) return prev;
      return [lastNotification, ...prev];
    });
  }, [lastNotification]);

  const markAsRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      toast({ variant: 'destructive', title: 'Could not mark notification as read' });
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast({ variant: 'success', title: 'All alerts marked as read' });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to update notifications' });
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadTotal = items.filter((i) => !i.isRead).length;

  const getTypeIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'OVERDUE':
        return <AlertTriangle className="h-4 w-4 text-red-700" />;
      case 'ASSIGNMENT':
        return <ClipboardCheck className="h-4 w-4 text-teal" />;
      case 'STATUS_CHANGE':
        return <Info className="h-4 w-4 text-navy" />;
      default:
        return <Bell className="h-4 w-4 text-navy" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Real-time status, assignment, and SLA overdue alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadNotifications()} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          {unreadTotal > 0 && (
            <Button size="sm" onClick={() => void markAllRead()} disabled={markingAll}>
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-14">
          <Spinner label="Loading notifications" />
          <span className="ml-3 text-sm text-muted-foreground">Loading notifications…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadNotifications()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Bell className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">You're all caught up</p>
            <p className="mt-1 text-xs text-muted-foreground">
              New status changes, assignments, and overdue alerts appear here in real time.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <Card
              key={item.id}
              className={cn(
                'transition-colors',
                !item.isRead && 'border-l-4 border-l-teal bg-teal-light/20'
              )}
            >
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card">
                    {getTypeIcon(item.type)}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      {!item.isRead && <Badge variant="teal">New</Badge>}
                      {item.type === 'OVERDUE' && <Badge variant="destructive">Overdue</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">{item.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
                  {item.complaintId && user && (
                    <Button variant="outline" size="sm" asChild>
                      <Link to={getDetailPath(user.role, item.complaintId)}>View issue</Link>
                    </Button>
                  )}
                  {!item.isRead && (
                    <Button variant="ghost" size="sm" onClick={() => void markAsRead(item.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
