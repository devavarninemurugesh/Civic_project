import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ClipboardList, FilePlus2, LayoutDashboard } from 'lucide-react';
import { AppShell, type NavGroupConfig } from '@/components/layouts/AppShell';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { CitizenOverview } from '@/types/auth';

export function CitizenLayout() {
  const navigate = useNavigate();
  const { unreadCount, lastComplaintEvent } = useSocket();
  const [openCount, setOpenCount] = useState(0);

  const loadCounts = useCallback(async () => {
    try {
      const ov = await apiRequest<CitizenOverview>('/api/overview/citizen');
      setOpenCount(ov.counts.open);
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
        { to: '/citizen', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/citizen/report', label: 'Report Issue', icon: FilePlus2 },
      ],
    },
    {
      label: 'Tracking',
      items: [
        {
          to: '/citizen/complaints',
          label: 'My Complaints',
          icon: ClipboardList,
          badgeCount: openCount,
          badgeTone: 'teal',
        },
        {
          to: '/citizen/notifications',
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
      roleLabel="Citizen Portal"
      navGroups={navGroups}
      searchPlaceholder="Search your complaints…"
      onSearchSubmit={(q) =>
        navigate(q ? `/citizen/complaints?search=${encodeURIComponent(q)}` : '/citizen/complaints')
      }
      primaryAction={{
        label: 'Report Issue',
        to: '/citizen/report',
        icon: FilePlus2,
      }}
      notificationsPath="/citizen/notifications"
      storageKey="civicfix_citizen_sidebar"
    />
  );
}
