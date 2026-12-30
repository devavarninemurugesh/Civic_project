import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  LayoutDashboard,
  ListChecks,
  Map,
  Users,
} from 'lucide-react';
import { AppShell, type NavGroupConfig } from '@/components/layouts/AppShell';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { AdminOverview } from '@/types/auth';

export function AdminLayout() {
  const navigate = useNavigate();
  const { lastComplaintEvent } = useSocket();
  const [counts, setCounts] = useState({ open: 0, overdue: 0, workers: 0 });

  const loadCounts = useCallback(async () => {
    try {
      const ov = await apiRequest<AdminOverview>('/api/overview/admin');
      setCounts({
        open: ov.counts.openComplaints,
        overdue: ov.counts.overdueComplaints,
        workers: ov.counts.workerCount,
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
      label: 'Overview',
      items: [
        { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      label: 'Complaints',
      items: [
        {
          to: '/admin/queue',
          label: 'Complaint Queue',
          icon: ListChecks,
          badgeCount: counts.open,
          badgeTone: 'teal',
        },
        {
          to: '/admin/map',
          label: 'Issue Map',
          icon: Map,
        },
        {
          to: '/admin/alerts',
          label: 'Overdue Alerts',
          icon: AlertTriangle,
          badgeCount: counts.overdue,
          badgeTone: 'danger',
        },
      ],
    },
    {
      label: 'Workers',
      items: [
        {
          to: '/admin/workers',
          label: 'Field Workers',
          icon: Users,
          badgeCount: counts.workers,
          badgeTone: 'neutral',
        },
      ],
    },
    {
      label: 'Reports',
      items: [
        {
          to: '/admin/analytics',
          label: 'Analytics',
          icon: BarChart3,
        },
      ],
    },
  ];

  return (
    <AppShell
      roleLabel="Admin Console"
      navGroups={navGroups}
      searchPlaceholder="Search ticket code, title, area…"
      onSearchSubmit={(q) =>
        navigate(q ? `/admin/queue?search=${encodeURIComponent(q)}` : '/admin/queue')
      }
      primaryAction={{
        label: 'Triage Queue',
        to: '/admin/queue?status=SUBMITTED',
        icon: ListChecks,
      }}
      notificationsPath="/admin/notifications"
      storageKey="civicfix_admin_sidebar"
    />
  );
}
