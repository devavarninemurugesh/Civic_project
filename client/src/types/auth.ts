export type Role = 'CITIZEN' | 'WORKER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  department: string | null;
  area: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CitizenOverview {
  role: 'CITIZEN';
  counts: {
    total: number;
    open: number;
    awaitingConfirmation: number;
    closed: number;
    rejected: number;
    unreadNotifications: number;
  };
}

export interface WorkerOverview {
  role: 'WORKER';
  counts: {
    assigned: number;
    inProgress: number;
    resolved: number;
    overdue: number;
    unreadNotifications: number;
  };
}

export interface AdminOverview {
  role: 'ADMIN';
  counts: {
    totalComplaints: number;
    pendingVerification: number;
    openComplaints: number;
    overdueComplaints: number;
    resolvedComplaints: number;
    closedComplaints: number;
    reopenedComplaints: number;
    citizenCount: number;
    workerCount: number;
    unreadNotifications: number;
  };
}
