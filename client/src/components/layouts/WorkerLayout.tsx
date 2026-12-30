import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, ClipboardCheck, LayoutDashboard, MapPin } from 'lucide-react';
import { AppShell, type NavGroupConfig } from '@/components/layouts/AppShell';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { WorkerOverview } from '@/types/auth';

export function WorkerLayout() {
  const navigate = useNavigate();
  const { unreadCount, lastComplaintEvent } = useSocket();
  const [counts, setCounts] = useState({ active: 0, overdue: 0, completed: 0 });

  const loadCounts = useCallback(async () => {
    try {
      const ov = await apiRequest<WorkerOverview>('/api/overview/worker');
      setCounts({
        active: ov.counts.assigned + ov.counts.inProgress,
        overdue: ov.counts.overdue,
        completed: ov.counts.resolved,
      });
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    if (lastComplaintEvent) void loadCounts();
  }, [lastComplaintEvent, loadCounts]);

  const navGroups: NavGroupConfig[] = [
    {
      label: 'Workspace',
      items: [
        { to: '/worker', label: 'Dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      label: 'Field Work',
      items: [
        {
          to: '/worker/tasks',
          label: 'My Tasks',
          icon: ClipboardCheck,
          badgeCount: counts.active,
          badgeTone: counts.overdue > 0 ? 'danger' : 'teal',
          matchActive: (pathname, search) =>
            pathname === '/worker/tasks' && !search.includes('status=RESOLVED') && !search.includes('status=CLOSED'),
        },
        {
          to: '/worker/tasks?status=RESOLVED',
          label: 'Completed',
          icon: CheckCircle2,
          badgeCount: counts.completed,
          badgeTone: 'neutral',
          matchActive: (pathname, search) =>
            pathname === '/worker/tasks' && (search.includes('status=RESOLVED') || search.includes('status=CLOSED')),
        },
        {
          to: '/worker/notifications',
          label: 'Alerts',
          icon: Bell,
          badgeCount: unreadCount,
          badgeTone: 'danger',
        },
      ],
    },
  ];

  return (
    <AppShell
      roleLabel="Field Worker"
      navGroups={navGroups}
      searchPlaceholder="Search assigned tasks…"
      onSearchSubmit={(q) =>
        navigate(q ? `/worker/tasks?search=${encodeURIComponent(q)}` : '/worker/tasks')
      }
      primaryAction={{
        label: 'Task Map',
        to: '/worker/map',
        icon: MapPin,
      }}
      notificationsPath="/worker/notifications"
      storageKey="civicfix_worker_sidebar"
    />
  );
}
